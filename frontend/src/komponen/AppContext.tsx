"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createIdempotencyGuard } from "@/api/idempotency";
import {
  createFlowkestraClient,
  FlowkestraApiError,
  parseSseJson,
  type SseGagalPayload,
  type SseLangkahPayload,
  type SseMulaiPayload,
} from "@/api/client";
import type { CampaignMapStage, DecisionQueueItem } from "@/api/fase0Helpers";
import {
  formatLiveApiError,
  isLiveApiConfigured,
  mapApiAssetToUi,
  mapApiProfileToUi,
  mapApiQueueToDecisionItems,
  mapProductsToProfilePatch,
  mapProfileFieldPatchToApi,
} from "@/api/liveAdapter";
import {
  buildCampaignListItemFromSummary,
  buildEmptyLiveWorkspace,
  ensureLiveDemoSession,
  getRoleToken,
  hydrateLiveWorkspace,
  mapProcessStepsToUi,
  type LiveDemoSession,
} from "@/api/liveWorkspace";
import {
  INITIAL_BUSINESSES,
  INITIAL_SUBSCRIPTIONS,
  MOCK_DEMO,
  MOCK_STREAM_STEPS,
  ROLE_META,
  STRATEGY_STAGE_META,
} from "@/api/mock";
import {
  buildBlankBusinessWorkspace,
  extendIsoDate,
  makeInitials,
  PLAN_META,
  summarizeSubscriptions,
} from "@/api/subscriptions";
import {
  estimateChunkCount,
  FEATURE_TOUR_STEPS,
  searchRagSnippets,
} from "@/api/settingsRag";
import { checkAsset } from "@/api/assetChecker";
import {
  answerRoleQuestion,
  createEmptyBrief,
  parseBriefChatMessage,
  recomputeBriefCalculated,
} from "@/api/briefChatEngine";
import { generateAiLandingDraft } from "@/api/growthWorkbench";
import { calculateQuotationTotals, DEAL_STAGE_META } from "@/api/roleModules";
import {
  extractProfileFromUrl,
  formatAuditTimestamp,
  getMissingMandatoryProfileFields,
  parseOrderCsvText,
  parseReachCsvText,
} from "@/api/workspaceHelpers";
import type {
  AccountInfo,
  AssetItem,
  AuthSession,
  AutomationRulesState,
  BrandSwatch,
  BriefResponse,
  BusinessModel,
  BusinessWorkspace,
  CampaignItem,
  CampaignLinkItem,
  CashflowCategory,
  CashflowEntryItem,
  CashflowType,
  ChannelIntegrationItem,
  ChatMessage,
  ContentCalendarItem,
  ContentCalendarStatus,
  CopilotAudioAttachment,
  CopilotImageAttachment,
  CopilotMessage,
  CreativeAssetItem,
  CreativeAssetStatus,
  CsvImportReport,
  CustomerItem,
  CustomerSegment,
  DashboardRangeKey,
  DealStage,
  EvaluationResponse,
  FinanceNote,
  FinanceInvoiceItem,
  LandingPageDraft,
  LandingTemplateType,
  LeadWidgetConfig,
  LogItem,
  MeetingMessage,
  OnboardingInput,
  PlanTier,
  ProductCatalogItem,
  ProfileMock,
  PromoCodeItem,
  QuickReplyTemplate,
  RagDocumentCategory,
  RagDocumentItem,
  RagSettings,
  ReachImportReport,
  ResearchFindingItem,
  Role,
  SalesDealItem,
  SalesQuotationItem,
  StrategyBlock,
  StrategyStageKey,
  StreamStep,
  SubAgentItem,
  TaskItem,
  TenantSubscription,
  ViewMode,
  WaGatewayConfig,
  WaInboxThread,
} from "@/api/types";
import { buildAgenticStrategyAction } from "./StrategyAiAgent";
import { formatDurationSeconds } from "./copilotMedia";
import {
  computeNextThemePreference,
  notifyMotionSubscribers,
  notifyThemeSubscribers,
  persistMotionPreference,
  persistThemePreference,
  readStoredMotionPreference,
  readStoredThemePreference,
  readSystemDark,
  readSystemReducedMotion,
  resolveTheme,
  runThemeCircularReveal,
  subscribeMotionPreference,
  subscribeSystemDark,
  subscribeSystemReducedMotion,
  subscribeThemePreference,
  syncColorSchemeMeta,
  syncMotionDataset,
  type ResolvedTheme,
  type ThemePreference,
} from "./theme";
import { resolveMotionEnabled, type MotionPreference } from "./motionPhysics";

export interface ToastItem {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

interface AppState {
  apiMode: "live" | "demo";
  liveApiBaseUrl: string | null;
  liveConnecting: boolean;
  liveError: string | null;
  liveBusyLabel: string | null;
  liveQueueItems: DecisionQueueItem[] | null;
  liveMapStages: CampaignMapStage[] | null;
  liveProfileExtractSteps: StreamStep[];
  liveProfileExtractError: { kode: string; pesan: string } | null;
  clearLiveProfileExtractError: () => void;
  connectLiveDemo: (forceNew?: boolean) => Promise<void>;
  refreshLiveWorkspace: (preferredCampaignId?: string) => Promise<void>;
  switchToLocalDemo: () => void;
  generateTasksWithAi: () => Promise<{ ok: boolean; error?: string }>;
  generateCaptionWithAi: () => Promise<{ ok: boolean; error?: string }>;
  generateSalesMessageWithAi: (
    customerIds: string[],
  ) => Promise<{ ok: boolean; error?: string }>;
  openLiveWhatsAppLink: (
    assetId: string,
  ) => Promise<{ ok: boolean; url?: string; error?: string }>;
  businesses: BusinessWorkspace[];
  activeBusinessId: string;
  activeBusiness: BusinessWorkspace;
  switchBusiness: (businessId: string) => void;
  createBusiness: (input: {
    nama: string;
    industri: string;
    produkUtama: string;
    hargaNormalRupiah: number;
    batasDiskonPersen: number;
    modelBisnis?: BusinessModel;
    extraProducts?: { nama: string; hargaNormal: number; batasDiskonPersen: number }[];
  }) => { ok: boolean; error?: string; businessId?: string };
  products: ProductCatalogItem[];
  addProduct: (input: {
    nama: string;
    hargaNormal: number;
    batasDiskonPersen: number;
  }) => { ok: boolean; error?: string };
  updateProduct: (
    id: string,
    patch: { nama: string; hargaNormal: number; batasDiskonPersen: number },
  ) => { ok: boolean; error?: string };
  deleteProduct: (id: string) => { ok: boolean; error?: string };
  campaigns: CampaignItem[];
  activeCampaignId: string;
  selectCampaign: (campaignId: string) => void;
  createCampaign: (nama?: string) => { ok: boolean; error?: string; campaignId?: string };
  researchFindings: ResearchFindingItem[];
  lastCsvReport: CsvImportReport | null;
  lastReachReport: ReachImportReport | null;
  mvpFocusMode: boolean;
  toggleMvpFocusMode: () => void;
  modelBisnis: BusinessModel;
  setBusinessModel: (model: BusinessModel) => void;
  brandSwatches: BrandSwatch[];
  creativeAssets: CreativeAssetItem[];
  addCreativeAsset: (input: {
    judul: string;
    format: string;
    kanal: string;
    versi: string;
    catatanRevisi?: string;
  }) => { ok: boolean; error?: string };
  updateCreativeAssetStatus: (
    id: string,
    status: CreativeAssetStatus,
  ) => { ok: boolean; error?: string };
  contentCalendar: ContentCalendarItem[];
  addContentCalendarItem: (input: {
    tanggal: string;
    judul: string;
    kanal: ContentCalendarItem["kanal"];
    tahapFunnel: ContentCalendarItem["tahapFunnel"];
    format: string;
    catatan?: string;
  }) => { ok: boolean; error?: string };
  updateContentStatus: (id: string, status: ContentCalendarStatus) => void;
  deleteContentCalendarItem: (id: string) => void;
  promoCodes: PromoCodeItem[];
  addPromoCode: (input: {
    kode: string;
    nama: string;
    diskonPersen: number;
    minBelanjaRupiah: number;
    masaBerlaku: string;
  }) => { ok: boolean; error?: string };
  togglePromoCode: (id: string) => void;
  salesDeals: SalesDealItem[];
  addSalesDeal: (input: {
    judul: string;
    kontak: string;
    nilaiRupiah: number;
    targetTutup: string;
    catatan?: string;
  }) => { ok: boolean; error?: string };
  moveSalesDealStage: (id: string, tahap: DealStage) => void;
  deleteSalesDeal: (id: string) => void;
  salesQuotations: SalesQuotationItem[];
  addSalesQuotation: (input: {
    pelanggan: string;
    deskripsiItem: string;
    jumlahUnit: number;
    hargaSatuan: number;
    diskonPersen: number;
    ppnPersen: number;
    terminPembayaran: string;
    noPo?: string;
  }) => { ok: boolean; error?: string };
  convertQuotationToInvoice: (
    quotationId: string,
  ) => { ok: boolean; error?: string };
  quickReplies: QuickReplyTemplate[];
  invoices: FinanceInvoiceItem[];
  addInvoice: (input: {
    pelanggan: string;
    sumber: string;
    totalRupiah: number;
    termin: string;
    jatuhTempo: string;
  }) => { ok: boolean; error?: string };
  markInvoicePaid: (id: string) => void;
  cashflowEntries: CashflowEntryItem[];
  addCashflowEntry: (input: {
    tanggal: string;
    jenis: CashflowType;
    kategori: CashflowCategory;
    keterangan: string;
    nominalRupiah: number;
  }) => { ok: boolean; error?: string };
  deleteCashflowEntry: (id: string) => void;
  waGateway: WaGatewayConfig;
  updateWaGateway: (patch: Partial<WaGatewayConfig>) => void;
  waThreads: WaInboxThread[];
  sendWaThreadMessage: (
    threadId: string,
    teks: string,
  ) => { ok: boolean; error?: string };
  simulateIncomingWaMessage: (input: { nama: string; teks: string }) => void;
  createDealFromWaThread: (
    threadId: string,
  ) => { ok: boolean; error?: string };
  landingPage: LandingPageDraft;
  updateLandingPage: (patch: Partial<LandingPageDraft>) => void;
  regenerateLandingPageWithAi: (template?: LandingTemplateType) => void;
  leadWidget: LeadWidgetConfig;
  updateLeadWidget: (patch: Partial<LeadWidgetConfig>) => void;
  submitLeadFromWidget: (input: {
    nama: string;
    kontakWa: string;
    email?: string;
    perusahaan?: string;
    sumberLabel: string;
  }) => { ok: boolean; error?: string };
  automationRules: AutomationRulesState;
  toggleAutomationRule: (key: keyof AutomationRulesState) => void;
  companyName: string;
  accounts: AccountInfo[];
  activeRole: Role;
  setActiveRole: (role: Role) => void;
  sisaProsesAi: number;
  authSession: AuthSession;
  signInSession: (input: {
    email: string;
    namaPengguna?: string;
    modePortal: "workspace" | "admin";
    role?: Role;
    businessId?: string;
  }) => void;
  signUpPurchaseBusiness: (input: {
    namaPerusahaan: string;
    produkUtama: string;
    hargaNormalRupiah: number;
    batasDiskonPersen: number;
    email: string;
    paket: PlanTier;
  }) => { ok: boolean; error?: string };
  signOutSession: () => void;
  subscriptions: TenantSubscription[];
  confirmSubscriptionPayment: (subscriptionId: string) => void;
  extendSubscriptionDays: (subscriptionId: string, days: number) => void;
  markSubscriptionExpired: (subscriptionId: string) => void;
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  motionPreference: MotionPreference;
  motionEnabled: boolean;
  systemReducedMotion: boolean;
  setMotionPreference: (pref: MotionPreference) => void;
  setThemePreference: (
    pref: ThemePreference,
    origin?: { x: number; y: number },
  ) => void;
  toggleTheme: (origin?: { x: number; y: number }) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  toasts: ToastItem[];
  toast: ToastItem | null;
  dismissToast: (id?: string) => void;
  pushToast: (message: string, onUndo?: () => void, undoLabel?: string) => void;
  profile: ProfileMock;
  toggleProfileConfirm: () => { ok: boolean; error?: string };
  updateProfileField: (kunci: string, nilai: string) => { ok: boolean; error?: string };
  extractProfileFromUrlAction: (url: string) => { ok: boolean; error?: string };
  onboardingDone: boolean;
  onboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;
  completeOnboarding: (
    input: OnboardingInput,
    options?: { startTourAfter?: boolean },
  ) => void;
  tourDone: boolean;
  tourOpen: boolean;
  tourStepIndex: number;
  startFeatureTour: () => void;
  closeFeatureTour: (markDone?: boolean) => void;
  nextFeatureTourStep: () => void;
  prevFeatureTourStep: () => void;
  jumpFeatureTourStep: (index: number) => void;
  ragSettings: RagSettings;
  ragDocuments: RagDocumentItem[];
  updateRagSettings: (patch: Partial<RagSettings>) => void;
  addRagDocument: (input: {
    judul: string;
    kategori: RagDocumentCategory;
    konten: string;
  }) => { ok: boolean; error?: string };
  toggleRagDocument: (id: string) => void;
  reindexRagDocuments: () => void;
  deleteRagDocument: (id: string) => void;
  integrations: ChannelIntegrationItem[];
  connectIntegration: (
    id: string,
    input: {
      accountIdValue: string;
      endpointUrl?: string;
      sinkronJadwal: "15m" | "1j" | "harian";
    },
  ) => { ok: boolean; error?: string };
  disconnectIntegration: (id: string) => void;
  syncIntegrationNow: (id: string) => void;
  addCustomIntegration: (input: {
    nama: string;
    accountIdValue: string;
    endpointUrl?: string;
  }) => { ok: boolean; error?: string };
  dashboardRange: DashboardRangeKey;
  setDashboardRange: (range: DashboardRangeKey) => void;
  dashboardAiNote: string | null;
  briefAiFeasibility: string | null;
  lastAiEditedBlockId: string | null;
  setLastAiEditedBlockId: (id: string | null) => void;
  activeStrategyStage: StrategyStageKey;
  setActiveStrategyStage: (stage: StrategyStageKey) => void;
  strategyBlocks: StrategyBlock[];
  updateStrategyBlock: (
    id: string,
    isi: string,
    diubahOleh?: StrategyBlock["diubahOleh"],
  ) => void;
  updateStrategyBlockMeta: (
    id: string,
    patch: { judul?: string; kerangka?: string },
  ) => void;
  deleteStrategyBlock: (id: string) => void;
  addStrategyBlock: (
    tahap: StrategyStageKey,
    kerangka: string,
    judul: string,
    isi: string,
    diubahOleh?: StrategyBlock["diubahOleh"],
  ) => string;
  briefs: BriefResponse[];
  activeBriefIndex: number;
  setActiveBriefIndex: (index: number) => void;
  briefChat: ChatMessage[];
  streamSteps: StreamStep[];
  fillBriefBudget: (amount: number) => { ok: boolean; error?: string };
  updateBriefFields: (
    patch: Partial<BriefResponse["isi"]>,
  ) => { ok: boolean; error?: string };
  sendBriefChat: (teks: string) => void;
  submitBrief: () => { ok: boolean; error?: string };
  decideBrief: (
    decision: "setujui" | "revisi" | "tolak",
    note: string,
  ) => { ok: boolean; error?: string };
  createNewBriefVersion: () => { ok: boolean; error?: string };
  tasks: TaskItem[];
  toggleTask: (id: string) => void;
  addTask: (
    peran: "marketing" | "sales",
    judul: string,
  ) => { ok: boolean; error?: string };
  deleteTask: (id: string) => void;
  roleChat: Record<"marketing" | "sales", ChatMessage[]>;
  sendRoleChat: (role: "marketing" | "sales", text: string) => void;
  captionAsset: AssetItem;
  captionAssets: AssetItem[];
  activeCaptionId: string;
  selectCaptionAsset: (id: string) => void;
  createCaptionAsset: (label?: string) => { ok: boolean; error?: string };
  updateCaption: (isi: string, diskonPersen: number) => { ok: boolean; error?: string };
  advanceCaptionStatus: (
    status: "disetujui" | "dipakai",
  ) => { ok: boolean; error?: string };
  customers: CustomerItem[];
  addCustomer: (input: {
    nama: string;
    segmen: CustomerSegment;
    alasan: string;
    boleh_dihubungi: boolean;
  }) => { ok: boolean; error?: string };
  importCustomersCsv: (
    csvText: string,
    fileName?: string,
  ) => { ok: boolean; count?: number; error?: string };
  importReachCsv: (
    campaignId: string,
    csvText: string,
    fileName?: string,
  ) => { ok: boolean; totalReach?: number; error?: string };
  selectSalesCustomer: (
    customerId: string,
    options?: { useMaxSalesDiscount?: boolean },
  ) => { ok: boolean; error?: string };
  salesMessage: AssetItem;
  salesMessages: AssetItem[];
  activeSalesMessageId: string;
  selectSalesMessage: (id: string) => void;
  updateSalesMessage: (isi: string, diskonPersen: number) => { ok: boolean; error?: string };
  approveSalesMessage: () => { ok: boolean; error?: string };
  markSalesMessageUsed: () => { ok: boolean; error?: string };
  links: CampaignLinkItem[];
  addLink: (
    kanal: string,
    tujuan: "whatsapp" | "halaman",
    campaignId?: string,
  ) => { ok: boolean; error?: string };
  deleteLink: (id: string, campaignId?: string) => void;
  recordLinkClick: (campaignId: string, linkId: string) => void;
  evaluation: EvaluationResponse;
  generateEvaluationSummary: (campaignId?: string) => { ok: boolean; error?: string };
  subAgents: SubAgentItem[];
  activeAgentId: string;
  setActiveAgentId: (id: string) => void;
  createSubAgent: (input: {
    nama: string;
    peranSasaran: Role | "semua";
    ringkasan: string;
    aturan: string;
    langsungPakai?: boolean;
  }) => { ok: boolean; error?: string };
  updateSubAgent: (
    id: string,
    patch: {
      nama: string;
      peranSasaran: Role | "semua";
      ringkasan: string;
      aturan: string;
    },
  ) => { ok: boolean; error?: string };
  deleteSubAgent: (id: string) => { ok: boolean; error?: string };
  meetingMessages: MeetingMessage[];
  meetingNotes: string;
  sendMeetingMessage: (teks: string) => void;
  updateMeetingNotes: (teks: string, by?: "pengguna" | "ai") => void;
  financeNote: FinanceNote;
  updateFinanceNote: (patch: Partial<FinanceNote>) => void;
  copilotMessages: CopilotMessage[];
  runCopilotPrompt: (
    route: string,
    prompt: string,
    attachments?: {
      gambar?: CopilotImageAttachment[];
      suara?: CopilotAudioAttachment;
    },
  ) => void;
  clearCopilotChat: () => void;
  logs: LogItem[];
  resetDemo: () => void;
}

const AppContext = createContext<AppState | null>(null);

function cloneInitialBusinesses(): BusinessWorkspace[] {
  return structuredClone(INITIAL_BUSINESSES);
}

function cloneInitialSubscriptions(): TenantSubscription[] {
  return structuredClone(INITIAL_SUBSCRIPTIONS);
}

function createInitialSession(): AuthSession {
  return {
    sudahMasuk: true,
    email: "owner@brand-contoh.example",
    namaPengguna: "Pemilik Akun Contoh",
    modePortal: "workspace",
  };
}

function isBriefEditable(status: BriefResponse["status"]): boolean {
  return status === "draf" || status === "perlu_revisi";
}

function getApprovedBrief(briefs: BriefResponse[]): BriefResponse | null {
  return briefs.find((b) => b.status === "disetujui") ?? null;
}

function getProfileFieldText(profile: ProfileMock, key: string): string {
  return profile.bagian.find((b) => b.kunci === key)?.nilai ?? "";
}

function formatProductSummaryLine(products: ProductCatalogItem[]): string {
  if (products.length === 0) return "Belum diisi";
  return products
    .map(
      (p) =>
        `${p.nama} (Rp${new Intl.NumberFormat("id-ID").format(p.hargaNormal)}, maks ${p.batasDiskonPersen}%)`,
    )
    .join(", ");
}

function syncActiveCampaignFields(ws: BusinessWorkspace): BusinessWorkspace {
  const activeIdx = ws.campaigns.findIndex((c) => c.id === ws.activeCampaignId);
  if (activeIdx < 0) return ws;
  const activeCamp = ws.campaigns[activeIdx];
  const syncedCaptionAssets = ws.captionAssets.map((a) =>
    a.id === ws.captionAsset.id ? ws.captionAsset : a,
  );
  if (!syncedCaptionAssets.some((a) => a.id === ws.captionAsset.id)) {
    syncedCaptionAssets.unshift(ws.captionAsset);
  }
  const syncedSalesMessages = ws.salesMessages.map((m) =>
    m.id === ws.salesMessage.id ? ws.salesMessage : m,
  );
  if (!syncedSalesMessages.some((m) => m.id === ws.salesMessage.id)) {
    syncedSalesMessages.unshift(ws.salesMessage);
  }
  const updatedCamp: CampaignItem = {
    ...activeCamp,
    briefs: ws.briefs,
    activeBriefIndex: ws.activeBriefIndex,
    briefChat: ws.briefChat,
    researchFindings: ws.researchFindings,
    tasks: ws.tasks,
    captionAsset: ws.captionAsset,
    captionAssets: syncedCaptionAssets,
    activeCaptionId: ws.activeCaptionId,
    salesMessage: ws.salesMessage,
    salesMessages: syncedSalesMessages,
    activeSalesMessageId: ws.activeSalesMessageId,
    links: ws.links,
    lastReachReport: ws.lastReachReport,
  };
  const nextCampaigns = ws.campaigns.map((c, idx) =>
    idx === activeIdx ? updatedCamp : c,
  );
  return {
    ...ws,
    captionAssets: syncedCaptionAssets,
    salesMessages: syncedSalesMessages,
    campaigns: nextCampaigns,
  };
}

function readCompanyDiscountCap(profile: ProfileMock): number {
  const raw = getProfileFieldText(profile, "batas_diskon_persen");
  const num = Number(raw.replace(/[^\d]/g, ""));
  return Number.isFinite(num) && num >= 0 && num <= 100 ? num : 15;
}

function getRouteContextLabel(route: string, stage: StrategyStageKey): string {
  if (route === "/") return "Dashboard Data";
  if (route.startsWith("/strategi")) {
    const meta = STRATEGY_STAGE_META[stage];
    return `Strategi (${meta.nomor}. ${meta.judul})`;
  }
  if (route.startsWith("/profil")) return "Profil Bisnis";
  if (route.startsWith("/brief")) return "Brief & Kreatif";
  if (route.startsWith("/persetujuan")) return "Persetujuan";
  if (route.startsWith("/tugas")) return "Tugas & Chat";
  if (route.startsWith("/caption")) return "Caption";
  if (route.startsWith("/penjualan")) return "CRM & Penjualan";
  if (route.startsWith("/evaluasi")) return "Tautan & Evaluasi";
  if (route.startsWith("/finance")) return "Finance";
  if (route.startsWith("/meeting")) return "Meeting Tim";
  if (route.startsWith("/subagent")) return "Sub-Agent";
  if (route.startsWith("/pengaturan")) return "Pengaturan & RAG";
  if (route.startsWith("/admin")) return "Admin & Langganan";
  if (route.startsWith("/riwayat")) return "Riwayat";
  return "Ruang kerja";
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [businesses, setBusinesses] = useState<BusinessWorkspace[]>(
    cloneInitialBusinesses,
  );
  const [activeBusinessId, setActiveBusinessId] = useState<string>(
    INITIAL_BUSINESSES[0].id,
  );
  const [subscriptions, setSubscriptions] = useState<TenantSubscription[]>(
    cloneInitialSubscriptions,
  );
  const [authSession, setAuthSession] = useState<AuthSession>(createInitialSession);

  const [activeRole, setActiveRoleState] = useState<Role>("owner");
  const [viewMode, setViewMode] = useState<ViewMode>("normal");
  const [commandOpen, setCommandOpen] = useState(false);
  const [mvpFocusMode, setMvpFocusMode] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toast = toasts[0] ?? null;
  const [sisaProsesAi, setSisaProsesAi] = useState<number>(
    MOCK_DEMO.sisa_proses_ai,
  );
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(0);
  const [dashboardRange, setDashboardRange] = useState<DashboardRangeKey>("30d");
  const [dashboardAiNote, setDashboardAiNote] = useState<string | null>(null);
  const [briefAiFeasibility, setBriefAiFeasibility] = useState<string | null>(null);
  const [lastAiEditedBlockId, setLastAiEditedBlockId] = useState<string | null>(null);
  const [activeStrategyStage, setActiveStrategyStage] =
    useState<StrategyStageKey>("audit");
  const [streamSteps, setStreamSteps] = useState<StreamStep[]>(() =>
    structuredClone(MOCK_STREAM_STEPS),
  );

  const idCounterRef = useRef(200);
  const guardRef = useRef(createIdempotencyGuard(1000));
  const liveInitStartedRef = useRef(false);
  const liveApiBaseUrl = useMemo(() => {
    const raw = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");
    return raw.length > 0 ? raw : null;
  }, []);
  const [apiMode, setApiMode] = useState<"live" | "demo">("demo");
  const [liveSession, setLiveSession] = useState<LiveDemoSession | null>(null);
  const [liveConnecting, setLiveConnecting] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveBusyLabel, setLiveBusyLabel] = useState<string | null>(null);
  const [liveQueueItems, setLiveQueueItems] = useState<DecisionQueueItem[] | null>(null);
  const [liveMapStages, setLiveMapStages] = useState<CampaignMapStage[] | null>(null);
  const [liveProfileExtractSteps, setLiveProfileExtractSteps] = useState<StreamStep[]>([]);
  const [liveProfileExtractError, setLiveProfileExtractError] = useState<{
    kode: string;
    pesan: string;
  } | null>(null);

  const clearLiveProfileExtractError = useCallback(() => {
    setLiveProfileExtractError(null);
  }, []);

  const activeBusiness = useMemo(
    () => businesses.find((b) => b.id === activeBusinessId) ?? businesses[0],
    [activeBusinessId, businesses],
  );

  const themePreference = useSyncExternalStore(
    subscribeThemePreference,
    readStoredThemePreference,
    () => "system" as const,
  );
  const systemDark = useSyncExternalStore(
    subscribeSystemDark,
    readSystemDark,
    () => false,
  );
  const resolvedTheme = resolveTheme(themePreference, systemDark);

  const motionPreference = useSyncExternalStore(
    subscribeMotionPreference,
    readStoredMotionPreference,
    () => "full" as const,
  );
  const systemReducedMotion = useSyncExternalStore(
    subscribeSystemReducedMotion,
    readSystemReducedMotion,
    () => false,
  );
  const motionEnabled = resolveMotionEnabled(motionPreference, systemReducedMotion);

  useEffect(() => {
    syncMotionDataset(motionPreference);
  }, [motionPreference, systemReducedMotion]);

  const setThemePreference = useCallback(
    (pref: ThemePreference, origin?: { x: number; y: number }) => {
      runThemeCircularReveal({
        origin,
        applyDomUpdate: () => {
          persistThemePreference(pref);
          syncColorSchemeMeta(pref);
          notifyThemeSubscribers();
        },
      });
    },
    [],
  );

  const toggleTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      const nextPref = computeNextThemePreference(resolvedTheme, systemDark);
      setThemePreference(nextPref, origin);
    },
    [resolvedTheme, setThemePreference, systemDark],
  );

  const nextId = useCallback((prefix: string) => {
    idCounterRef.current += 1;
    return `${prefix}_${idCounterRef.current}`;
  }, []);

  const dismissToast = useCallback((id?: string) => {
    setToasts((prev) => {
      if (!id) return prev.slice(1);
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const pushToast = useCallback(
    (message: string, onUndo?: () => void, undoLabel = "Urungkan") => {
      const item: ToastItem = {
        id: nextId("toast"),
        message,
        undoLabel: onUndo ? undoLabel : undefined,
        onUndo,
      };
      setToasts((prev) => [item, ...prev].slice(0, 3));
    },
    [nextId],
  );

  const refreshLiveWorkspace = useCallback(
    async (
      preferredCampaignId?: string,
      sessionOverride?: LiveDemoSession,
      roleOverride?: Role,
    ) => {
      const sess = sessionOverride ?? liveSession;
      if (!sess) return;
      const role = roleOverride ?? activeRole;
      const targetCampId =
        preferredCampaignId !== undefined
          ? preferredCampaignId
          : activeBusiness.activeCampaignId;
      const data = await hydrateLiveWorkspace(sess, role, targetCampId || undefined);
      setLiveError(data.error);
      setLiveQueueItems(data.queueItems);
      setLiveMapStages(data.activeCampaignBundle?.mapStages ?? []);
      setBusinesses((prev) => {
        const template = prev[0] ?? INITIAL_BUSINESSES[0];
        const baseWs = buildEmptyLiveWorkspace(sess, template);
        const activeBundle = data.activeCampaignBundle?.campaign ?? null;
        const campaigns = data.campaignSummaries.map((sum) =>
          buildCampaignListItemFromSummary(sum, activeBundle),
        );
        const nextWs: BusinessWorkspace = {
          ...baseWs,
          nama: data.companyName,
          profile: data.profile,
          products: data.products,
          campaigns,
          activeCampaignId: activeBundle?.id ?? "",
          briefs: activeBundle?.briefs ?? baseWs.briefs,
          activeBriefIndex: 0,
          briefChat: activeBundle?.briefChat ?? [],
          researchFindings: activeBundle?.researchFindings ?? [],
          tasks: activeBundle?.tasks ?? [],
          captionAsset: activeBundle?.captionAsset ?? baseWs.captionAsset,
          captionAssets: activeBundle?.captionAssets ?? baseWs.captionAssets,
          activeCaptionId: activeBundle?.activeCaptionId ?? baseWs.activeCaptionId,
          salesMessage: activeBundle?.salesMessage ?? baseWs.salesMessage,
          salesMessages: activeBundle?.salesMessages ?? baseWs.salesMessages,
          activeSalesMessageId:
            activeBundle?.activeSalesMessageId ?? baseWs.activeSalesMessageId,
          customers: data.customers,
          links: activeBundle?.links ?? [],
          evaluation: activeBundle?.evaluation ?? baseWs.evaluation,
          logs: data.activeCampaignBundle?.logs ?? [],
        };
        return [nextWs];
      });
      setActiveBusinessId(sess.perusahaan.id);
      setSisaProsesAi(sess.sisaProsesAi);
    },
    [activeBusiness.activeCampaignId, activeRole, liveSession],
  );

  const connectLiveDemo = useCallback(
    async (forceNew = false) => {
      if (!liveApiBaseUrl) return;
      setLiveConnecting(true);
      setLiveError(null);
      try {
        const session = await ensureLiveDemoSession(liveApiBaseUrl, forceNew);
        setLiveSession(session);
        setApiMode("live");
        await refreshLiveWorkspace("", session, forceNew ? "owner" : activeRole);
        if (forceNew) {
          setActiveRoleState("owner");
          pushToast("Ruang demo live baru dibuat.");
        }
      } catch (err) {
        const formatted = formatLiveApiError(err);
        setLiveError(formatted.pesan);
        pushToast(formatted.pesan);
      } finally {
        setLiveConnecting(false);
      }
    },
    [activeRole, liveApiBaseUrl, pushToast, refreshLiveWorkspace],
  );

  const switchToLocalDemo = useCallback(() => {
    setApiMode("demo");
    setLiveQueueItems(null);
    setLiveMapStages(null);
    setLiveError(null);
    setBusinesses(cloneInitialBusinesses());
    setActiveBusinessId(INITIAL_BUSINESSES[0].id);
    setSisaProsesAi(MOCK_DEMO.sisa_proses_ai);
    pushToast("Beralih ke mode data contoh lokal.");
  }, [pushToast]);

  const recoverLiveProcess = useCallback(
    async (session: LiveDemoSession, role: Role, processId: string) => {
      try {
        const client = createFlowkestraClient({
          baseUrl: session.baseUrl,
          token: getRoleToken(session, role),
        });
        const proc = await client.getProcess(processId);
        return proc;
      } catch {
        return null;
      }
    },
    [],
  );

  useEffect(() => {
    if (!isLiveApiConfigured(liveApiBaseUrl ?? undefined)) return;
    if (liveInitStartedRef.current) return;
    liveInitStartedRef.current = true;
    void connectLiveDemo(false);
  }, [connectLiveDemo, liveApiBaseUrl]);

  const setMotionPreference = useCallback(
    (pref: MotionPreference) => {
      persistMotionPreference(pref);
      syncMotionDataset(pref);
      notifyMotionSubscribers();
      const label =
        pref === "full"
          ? "Animasi penuh diaktifkan di aplikasi."
          : pref === "reduced"
            ? "Gerak aplikasi dikurangi."
            : "Mode gerak mengikuti pengaturan perangkat.";
      pushToast(label);
    },
    [pushToast],
  );

  const updateActiveBusiness = useCallback(
    (updater: (current: BusinessWorkspace) => BusinessWorkspace) => {
      setBusinesses((prev) =>
        prev.map((item) =>
          item.id === activeBusiness.id
            ? syncActiveCampaignFields(updater(item))
            : item,
        ),
      );
    },
    [activeBusiness.id],
  );

  const appendLog = useCallback(
    (kategori: LogItem["kategori"], aksi: string, role: Role, campaignId?: string) => {
      const entry: LogItem = {
        id: nextId("log"),
        campaignId: campaignId ?? activeBusiness.activeCampaignId,
        kategori,
        pelaku: ROLE_META[role].label,
        peran: role,
        aksi,
        waktu: formatAuditTimestamp(),
      };
      updateActiveBusiness((ws) => ({
        ...ws,
        logs: [entry, ...ws.logs],
      }));
    },
    [activeBusiness.activeCampaignId, nextId, updateActiveBusiness],
  );

  const toggleMvpFocusMode = useCallback(() => {
    setMvpFocusMode((prev) => {
      const next = !prev;
      pushToast(
        next
          ? "Mode Fokus MVP aktif. Grup ekspansi & tab usulan disembunyikan sementara."
          : "Mode Fokus MVP dimatikan. Seluruh fitur ekspansi tampil kembali.",
      );
      return next;
    });
  }, [pushToast]);

  /* Multi-business actions */
  const switchBusiness = useCallback(
    (businessId: string) => {
      const target = businesses.find((b) => b.id === businessId);
      if (!target || target.id === activeBusiness.id) return;
      const prevId = activeBusiness.id;
      setActiveBusinessId(target.id);
      setDashboardAiNote(null);
      setBriefAiFeasibility(null);
      pushToast(`Berpindah ke perusahaan ${target.nama}.`, () => {
        setActiveBusinessId(prevId);
      });
    },
    [activeBusiness.id, businesses, pushToast],
  );

  const createBusiness = useCallback(
    (input: {
      nama: string;
      industri: string;
      produkUtama: string;
      hargaNormalRupiah: number;
      batasDiskonPersen: number;
      modelBisnis?: BusinessModel;
      extraProducts?: { nama: string; hargaNormal: number; batasDiskonPersen: number }[];
    }) => {
      const cleanName = input.nama.trim();
      if (!cleanName) {
        return { ok: false, error: "Nama perusahaan wajib diisi." };
      }
      if (!guardRef.current.tryAcquire(`create-biz:${cleanName}`)) {
        return { ok: true };
      }
      const prevBusinesses = structuredClone(businesses);
      const prevActiveId = activeBusiness.id;
      const newId = nextId("prs");
      const newWs = buildBlankBusinessWorkspace({
        id: newId,
        nama: cleanName,
        industri: input.industri,
        produkUtama: input.produkUtama,
        hargaNormalRupiah: input.hargaNormalRupiah,
        batasDiskonPersen: input.batasDiskonPersen,
        modelBisnis: input.modelBisnis,
        extraProducts: input.extraProducts,
      });

      setBusinesses((prev) => [...prev, newWs]);
      setActiveBusinessId(newId);
      setStreamSteps([]);
      setDashboardAiNote(null);
      setBriefAiFeasibility(null);
      setOnboardingOpen(true);
      pushToast(`Perusahaan ${cleanName} dibuat (profil draf, brief kosong).`, () => {
        setOnboardingOpen(false);
        setBusinesses(prevBusinesses);
        setActiveBusinessId(prevActiveId);
      });
      return { ok: true, businessId: newId };
    },
    [activeBusiness.id, businesses, nextId, pushToast],
  );

  const addProduct = useCallback(
    (input: { nama: string; hargaNormal: number; batasDiskonPersen: number }) => {
      if (activeRole !== "owner") {
        return { ok: false, error: "Hanya Owner yang dapat menambah katalog produk." };
      }
      const cleanName = input.nama.trim();
      if (!cleanName) return { ok: false, error: "Nama produk wajib diisi." };
      if (!Number.isFinite(input.hargaNormal) || input.hargaNormal <= 0) {
        return { ok: false, error: "Harga normal produk harus lebih dari Rp0." };
      }
      if (apiMode === "live" && liveSession) {
        const nextProducts: ProductCatalogItem[] = [
          ...activeBusiness.products,
          {
            id: nextId("prd_live"),
            nama: cleanName,
            hargaNormal: Math.round(input.hargaNormal),
            batasDiskonPersen: Math.round(input.batasDiskonPersen || 0),
          },
        ];
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "owner"),
        });
        setLiveBusyLabel("Menyimpan katalog produk...");
        void client
          .updateProfile(mapProductsToProfilePatch(nextProducts))
          .then(async () => {
            await refreshLiveWorkspace();
            pushToast(`Produk ${cleanName} ditambahkan.`);
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      if (
        !Number.isFinite(input.batasDiskonPersen) ||
        input.batasDiskonPersen < 0 ||
        input.batasDiskonPersen > 100
      ) {
        return { ok: false, error: "Baseline batas diskon harus antara 0% sampai 100%." };
      }
      const prevProducts = structuredClone(activeBusiness.products);
      const prevProfile = structuredClone(activeBusiness.profile);
      const newProd: ProductCatalogItem = {
        id: nextId("prd"),
        nama: cleanName,
        hargaNormal: Math.round(input.hargaNormal),
        batasDiskonPersen: Math.round(input.batasDiskonPersen),
      };
      updateActiveBusiness((ws) => {
        const nextProducts = [...ws.products, newProd];
        return {
          ...ws,
          products: nextProducts,
          profile: {
            ...ws.profile,
            versi: ws.profile.versi + 1,
            diperbarui_oleh: "Owner",
            bagian: ws.profile.bagian.map((f) =>
              f.kunci === "produk"
                ? {
                    ...f,
                    nilai: formatProductSummaryLine(nextProducts),
                    sumber: "Katalog produk Owner",
                  }
                : f,
            ),
          },
        };
      });
      appendLog(
        "profil",
        `Menambah produk ${cleanName} (Rp${new Intl.NumberFormat("id-ID").format(newProd.hargaNormal)}, maks diskon ${newProd.batasDiskonPersen}%).`,
        activeRole,
      );
      pushToast(`Produk ${cleanName} ditambahkan.`, () =>
        updateActiveBusiness((ws) => ({
          ...ws,
          products: prevProducts,
          profile: prevProfile,
        })),
      );
      return { ok: true };
    },
    [activeBusiness.products, activeBusiness.profile, activeRole, apiMode, appendLog, liveSession, nextId, pushToast, refreshLiveWorkspace, updateActiveBusiness],
  );

  const updateProduct = useCallback(
    (
      id: string,
      patch: { nama: string; hargaNormal: number; batasDiskonPersen: number },
    ) => {
      if (activeRole !== "owner") {
        return { ok: false, error: "Hanya Owner yang dapat menyunting katalog produk." };
      }
      const cleanName = patch.nama.trim();
      if (!cleanName) return { ok: false, error: "Nama produk wajib diisi." };
      if (apiMode === "live" && liveSession) {
        const nextProducts = activeBusiness.products.map((prod) =>
          prod.id === id
            ? {
                ...prod,
                nama: cleanName,
                hargaNormal: Math.round(patch.hargaNormal || 0),
                batasDiskonPersen: Math.round(patch.batasDiskonPersen || 0),
              }
            : prod,
        );
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "owner"),
        });
        setLiveBusyLabel("Menyimpan perubahan produk...");
        void client
          .updateProfile(mapProductsToProfilePatch(nextProducts))
          .then(async () => {
            await refreshLiveWorkspace();
            pushToast(`Produk ${cleanName} diperbarui.`);
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      if (!Number.isFinite(patch.hargaNormal) || patch.hargaNormal <= 0) {
        return { ok: false, error: "Harga normal produk harus lebih dari Rp0." };
      }
      if (
        !Number.isFinite(patch.batasDiskonPersen) ||
        patch.batasDiskonPersen < 0 ||
        patch.batasDiskonPersen > 100
      ) {
        return { ok: false, error: "Baseline batas diskon harus antara 0% sampai 100%." };
      }
      const prevProducts = structuredClone(activeBusiness.products);
      const prevProfile = structuredClone(activeBusiness.profile);
      updateActiveBusiness((ws) => {
        const nextProducts = ws.products.map((p) =>
          p.id === id
            ? {
                ...p,
                nama: cleanName,
                hargaNormal: Math.round(patch.hargaNormal),
                batasDiskonPersen: Math.round(patch.batasDiskonPersen),
              }
            : p,
        );
        return {
          ...ws,
          products: nextProducts,
          profile: {
            ...ws.profile,
            versi: ws.profile.versi + 1,
            diperbarui_oleh: "Owner",
            bagian: ws.profile.bagian.map((f) =>
              f.kunci === "produk"
                ? {
                    ...f,
                    nilai: formatProductSummaryLine(nextProducts),
                    sumber: "Katalog produk Owner",
                  }
                : f,
            ),
          },
        };
      });
      appendLog(
        "profil",
        `Memperbarui produk ${cleanName} (baseline diskon ${Math.round(patch.batasDiskonPersen)}%).`,
        activeRole,
      );
      pushToast(`Produk ${cleanName} diperbarui.`, () =>
        updateActiveBusiness((ws) => ({
          ...ws,
          products: prevProducts,
          profile: prevProfile,
        })),
      );
      return { ok: true };
    },
    [activeBusiness.products, activeBusiness.profile, activeRole, apiMode, appendLog, liveSession, pushToast, refreshLiveWorkspace, updateActiveBusiness],
  );

  const deleteProduct = useCallback(
    (id: string) => {
      if (activeRole !== "owner") {
        return { ok: false, error: "Hanya Owner yang dapat menghapus produk." };
      }
      if (activeBusiness.products.length <= 1) {
        return { ok: false, error: "Minimal harus ada 1 produk terdaftar pada perusahaan." };
      }
      const target = activeBusiness.products.find((p) => p.id === id);
      if (!target) return { ok: false, error: "Produk tidak ditemukan." };
      if (apiMode === "live" && liveSession) {
        const nextProducts = activeBusiness.products.filter((p) => p.id !== id);
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "owner"),
        });
        setLiveBusyLabel("Menghapus produk...");
        void client
          .updateProfile(mapProductsToProfilePatch(nextProducts))
          .then(async () => {
            await refreshLiveWorkspace();
            pushToast(`Produk ${target.nama} dihapus.`);
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      const prevProducts = structuredClone(activeBusiness.products);
      const prevProfile = structuredClone(activeBusiness.profile);
      updateActiveBusiness((ws) => {
        const nextProducts = ws.products.filter((p) => p.id !== id);
        return {
          ...ws,
          products: nextProducts,
          profile: {
            ...ws.profile,
            versi: ws.profile.versi + 1,
            diperbarui_oleh: "Owner",
            bagian: ws.profile.bagian.map((f) =>
              f.kunci === "produk"
                ? {
                    ...f,
                    nilai: formatProductSummaryLine(nextProducts),
                    sumber: "Katalog produk Owner",
                  }
                : f,
            ),
          },
        };
      });
      appendLog("profil", `Menghapus produk ${target.nama} dari katalog.`, activeRole);
      pushToast(`Produk ${target.nama} dihapus.`, () =>
        updateActiveBusiness((ws) => ({
          ...ws,
          products: prevProducts,
          profile: prevProfile,
        })),
      );
      return { ok: true };
    },
    [activeBusiness.products, activeBusiness.profile, activeRole, apiMode, appendLog, liveSession, pushToast, refreshLiveWorkspace, updateActiveBusiness],
  );

  const selectCampaign = useCallback(
    (campaignId: string) => {
      const target = activeBusiness.campaigns.find((c) => c.id === campaignId);
      if (!target || target.id === activeBusiness.activeCampaignId) return;
      if (apiMode === "live" && liveSession) {
        setLiveBusyLabel(`Memuat ${target.nama}...`);
        void refreshLiveWorkspace(campaignId)
          .then(() => pushToast(`Beralih ke campaign ${target.nama}.`))
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return;
      }
      setBusinesses((prev) =>
        prev.map((ws) => {
          if (ws.id !== activeBusiness.id) return ws;
          const synced = syncActiveCampaignFields(ws);
          const nextCamp = synced.campaigns.find((c) => c.id === campaignId);
          if (!nextCamp) return synced;
          return {
            ...synced,
            activeCampaignId: nextCamp.id,
            briefs: nextCamp.briefs,
            activeBriefIndex: nextCamp.activeBriefIndex,
            briefChat: nextCamp.briefChat,
            researchFindings: nextCamp.researchFindings,
            tasks: nextCamp.tasks,
            captionAsset: nextCamp.captionAsset,
            captionAssets: nextCamp.captionAssets,
            activeCaptionId: nextCamp.activeCaptionId,
            salesMessage: nextCamp.salesMessage,
            salesMessages: nextCamp.salesMessages,
            activeSalesMessageId: nextCamp.activeSalesMessageId,
            links: nextCamp.links,
            lastReachReport: nextCamp.lastReachReport,
            evaluation: nextCamp.evaluation.selesai
              ? nextCamp.evaluation
              : synced.evaluation,
          };
        }),
      );
      setStreamSteps(target.streamSteps);
      setBriefAiFeasibility(null);
      pushToast(`Beralih ke campaign ${target.nama}.`);
    },
    [activeBusiness.activeCampaignId, activeBusiness.campaigns, activeBusiness.id, apiMode, liveSession, pushToast, refreshLiveWorkspace],
  );

  const createCampaign = useCallback(
    (nama?: string) => {
      if (apiMode === "live" && liveSession) {
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, activeRole),
        });
        setLiveBusyLabel("Membuat campaign baru...");
        void (async () => {
          try {
            const created = await client.createCampaign(nama?.trim() || undefined);
            if (!created.brief_dikerjakan && !created.brief_aktif) {
              await client.createBriefVersion(created.id).catch(() => null);
            }
            await refreshLiveWorkspace(created.id);
            pushToast(`Campaign "${created.nama}" dibuat.`);
          } catch (err) {
            pushToast(formatLiveApiError(err).pesan);
          } finally {
            setLiveBusyLabel(null);
          }
        })();
        return { ok: true };
      }
      const cleanName =
        nama?.trim() || `Campaign ${activeBusiness.campaigns.length + 1} (Draf)`;
      const campaignId = nextId("cmp");
      const briefId = nextId("brf");
      const cap = readCompanyDiscountCap(activeBusiness.profile);
      const blankBrief = createEmptyBrief({
        id: briefId,
        campaignId,
        namaCampaign: nama?.trim() || null,
        batasDiskonPersen: cap,
      });
      const ts = formatAuditTimestamp();
      const blankCaption: AssetItem = {
        id: nextId("ast"),
        jenis: "caption",
        brief_id: briefId,
        brief_versi: 1,
        pelanggan: null,
        isi: "",
        diskon_persen: 0,
        status: "ditahan",
        pelanggaran: [
          {
            aturan: "P-08",
            pesan: "Brief campaign baru belum disetujui Owner.",
          },
        ],
      };
      const blankSalesMsg: AssetItem = {
        id: nextId("ast"),
        jenis: "pesan",
        brief_id: briefId,
        brief_versi: 1,
        pelanggan: null,
        isi: "",
        diskon_persen: 0,
        status: "ditahan",
        pelanggaran: [
          {
            aturan: "P-08",
            pesan: "Brief campaign baru belum disetujui Owner.",
          },
        ],
      };
      const newCampaign: CampaignItem = {
        id: campaignId,
        nama: cleanName,
        status: "draf",
        briefs: [blankBrief],
        activeBriefIndex: 0,
        briefChat: [
          {
            id: nextId("bc"),
            pengirim: "ai",
            nama: "Flowkestra",
            teks: `Draf brief kosong dibuat untuk ${cleanName}. Sebutkan produk, audiens, diskon, kode promo, kanal, tanggal, anggaran, dan target melalui chat. Saya tidak akan mengisi angka yang belum Anda sebut.`,
            waktu: ts,
          },
        ],
        streamSteps: [],
        researchFindings: [],
        tasks: [],
        captionAsset: blankCaption,
        captionAssets: [blankCaption],
        activeCaptionId: blankCaption.id,
        salesMessage: blankSalesMsg,
        salesMessages: [blankSalesMsg],
        activeSalesMessageId: blankSalesMsg.id,
        links: [],
        lastReachReport: null,
        evaluation: {
          campaign_id: campaignId,
          selesai: false,
          tahap: [
            { tahap: "TOFU", ukuran: "reach", target: 0, hasil: null, status: "belum_bisa_dinilai" },
            { tahap: "MOFU", ukuran: "klik_wa", target: 0, hasil: null, status: "belum_bisa_dinilai" },
            { tahap: "BOFU", ukuran: "order", target: 0, hasil: null, status: "belum_bisa_dinilai" },
          ],
          omzet: 0,
          penjelasan: null,
          saran: null,
        },
      };

      const prevCampaigns = structuredClone(activeBusiness.campaigns);
      const prevActiveCampId = activeBusiness.activeCampaignId;
      setBusinesses((prev) =>
        prev.map((ws) => {
          if (ws.id !== activeBusiness.id) return ws;
          const synced = syncActiveCampaignFields(ws);
          return {
            ...synced,
            campaigns: [...synced.campaigns, newCampaign],
            activeCampaignId: campaignId,
            briefs: newCampaign.briefs,
            activeBriefIndex: 0,
            briefChat: newCampaign.briefChat,
            researchFindings: [],
            tasks: [],
            captionAsset: newCampaign.captionAsset,
            captionAssets: newCampaign.captionAssets,
            activeCaptionId: newCampaign.activeCaptionId,
            salesMessage: newCampaign.salesMessage,
            salesMessages: newCampaign.salesMessages,
            activeSalesMessageId: newCampaign.activeSalesMessageId,
            links: [],
            lastReachReport: null,
          };
        }),
      );
      setStreamSteps([]);
      setBriefAiFeasibility(null);
      appendLog("brief", `Membuat campaign baru "${cleanName}" dengan brief v1 kosong.`, activeRole);
      pushToast(`Campaign "${cleanName}" dibuat dengan brief kosong.`, () =>
        updateActiveBusiness((ws) => ({
          ...ws,
          campaigns: prevCampaigns,
          activeCampaignId: prevActiveCampId,
        })),
      );
      return { ok: true, campaignId };
    },
    [
      activeBusiness.activeCampaignId,
      activeBusiness.campaigns,
      activeBusiness.id,
      activeBusiness.profile,
      activeRole,
      apiMode,
      appendLog,
      liveSession,
      nextId,
      pushToast,
      refreshLiveWorkspace,
      updateActiveBusiness,
    ],
  );

  /* Auth & subscription actions */
  const signInSession = useCallback(
    (input: {
      email: string;
      namaPengguna?: string;
      modePortal: "workspace" | "admin";
      role?: Role;
      businessId?: string;
    }) => {
      const cleanEmail = input.email.trim() || "pengguna@brand-contoh.example";
      setAuthSession({
        sudahMasuk: true,
        email: cleanEmail,
        namaPengguna:
          input.namaPengguna?.trim() ||
          (input.modePortal === "admin"
            ? "Admin Platform"
            : input.role
              ? ROLE_META[input.role].label
              : "Owner"),
        modePortal: input.modePortal,
      });
      if (input.modePortal === "workspace") {
        if (input.businessId && businesses.some((b) => b.id === input.businessId)) {
          setActiveBusinessId(input.businessId);
        }
        setActiveRoleState(input.role ?? "owner");
      }
      pushToast(
        input.modePortal === "admin"
          ? `Masuk ke Beranda Admin (${cleanEmail}).`
          : `Masuk ke beranda perusahaan sebagai ${ROLE_META[input.role ?? "owner"].label}.`,
      );
    },
    [businesses, pushToast],
  );

  const signUpPurchaseBusiness = useCallback(
    (input: {
      namaPerusahaan: string;
      produkUtama: string;
      hargaNormalRupiah: number;
      batasDiskonPersen: number;
      email: string;
      paket: PlanTier;
    }) => {
      const cleanName = input.namaPerusahaan.trim();
      const cleanEmail = input.email.trim();
      if (!cleanName) {
        return { ok: false, error: "Nama perusahaan wajib diisi." };
      }
      if (!cleanEmail || !cleanEmail.includes("@")) {
        return { ok: false, error: "Masukkan alamat email yang valid." };
      }
      if (!guardRef.current.tryAcquire(`signup:${cleanName}:${cleanEmail}`)) {
        return { ok: true };
      }

      const prevBusinesses = structuredClone(businesses);
      const prevActiveId = activeBusiness.id;
      const prevSubs = structuredClone(subscriptions);
      const prevSession = structuredClone(authSession);

      const newId = nextId("prs");
      const subId = nextId("sub");
      const plan = PLAN_META[input.paket];
      const newWs = buildBlankBusinessWorkspace({
        id: newId,
        nama: cleanName,
        industri: "Perusahaan baru (simulasi daftar)",
        produkUtama: input.produkUtama,
        hargaNormalRupiah: input.hargaNormalRupiah,
        batasDiskonPersen: input.batasDiskonPersen,
      });

      const newSub: TenantSubscription = {
        id: subId,
        businessId: newId,
        namaPerusahaan: cleanName,
        emailPemilik: cleanEmail,
        paket: input.paket,
        jumlahBisnisMaks: plan.maksBisnis,
        hargaBulananRupiah: plan.hargaBulananRupiah,
        status: "menunggu_verifikasi",
        kedaluwarsaPada: "2027-01-28",
        pembayaranTerakhirPada: null,
      };

      setBusinesses((prev) => [...prev, newWs]);
      setActiveBusinessId(newId);
      setSubscriptions((prev) => [newSub, ...prev]);
      setAuthSession({
        sudahMasuk: true,
        email: cleanEmail,
        namaPengguna: cleanName,
        modePortal: "workspace",
      });
      setActiveRoleState("owner");
      setDashboardAiNote(null);
      setBriefAiFeasibility(null);
      setOnboardingOpen(true);

      pushToast(
        `Akun & ruang kerja ${cleanName} siap (${plan.label}). Menunggu verifikasi bayar Admin.`,
        () => {
          setBusinesses(prevBusinesses);
          setActiveBusinessId(prevActiveId);
          setSubscriptions(prevSubs);
          setAuthSession(prevSession);
        },
      );
      return { ok: true };
    },
    [activeBusiness.id, authSession, businesses, nextId, pushToast, subscriptions],
  );

  const signOutSession = useCallback(() => {
    setAuthSession((prev) => ({ ...prev, sudahMasuk: false }));
    pushToast("Keluar dari sesi aktif.");
  }, [pushToast]);

  const confirmSubscriptionPayment = useCallback(
    (subscriptionId: string) => {
      if (!guardRef.current.tryAcquire(`sub-pay:${subscriptionId}`)) return;
      const prevSubs = structuredClone(subscriptions);
      const target = subscriptions.find((s) => s.id === subscriptionId);
      if (!target) return;

      const today = "2026-12-28";
      const baseExpiry =
        target.kedaluwarsaPada > today ? target.kedaluwarsaPada : today;
      const nextExpiry = extendIsoDate(baseExpiry, 30);

      setSubscriptions((prev) =>
        prev.map((item) =>
          item.id === subscriptionId
            ? {
                ...item,
                status: "aktif",
                pembayaranTerakhirPada: today,
                kedaluwarsaPada: nextExpiry,
              }
            : item,
        ),
      );
      pushToast(
        `Pembayaran ${target.namaPerusahaan} dikonfirmasi (aktif s.d. ${nextExpiry}).`,
        () => setSubscriptions(prevSubs),
      );
    },
    [pushToast, subscriptions],
  );

  const extendSubscriptionDays = useCallback(
    (subscriptionId: string, days: number) => {
      if (!guardRef.current.tryAcquire(`sub-ext:${subscriptionId}:${days}`)) {
        return;
      }
      const prevSubs = structuredClone(subscriptions);
      const target = subscriptions.find((s) => s.id === subscriptionId);
      if (!target) return;
      const nextExpiry = extendIsoDate(target.kedaluwarsaPada, days);

      setSubscriptions((prev) =>
        prev.map((item) =>
          item.id === subscriptionId
            ? { ...item, status: "aktif", kedaluwarsaPada: nextExpiry }
            : item,
        ),
      );
      pushToast(
        `Masa aktif ${target.namaPerusahaan} ditambah ${days} hari (${nextExpiry}).`,
        () => setSubscriptions(prevSubs),
      );
    },
    [pushToast, subscriptions],
  );

  const markSubscriptionExpired = useCallback(
    (subscriptionId: string) => {
      if (!guardRef.current.tryAcquire(`sub-exp:${subscriptionId}`)) return;
      const prevSubs = structuredClone(subscriptions);
      const target = subscriptions.find((s) => s.id === subscriptionId);
      if (!target) return;

      setSubscriptions((prev) =>
        prev.map((item) =>
          item.id === subscriptionId
            ? { ...item, status: "kedaluwarsa" }
            : item,
        ),
      );
      pushToast(`${target.namaPerusahaan} ditandai kedaluwarsa.`, () =>
        setSubscriptions(prevSubs),
      );
    },
    [pushToast, subscriptions],
  );

  const setActiveRole = useCallback(
    (role: Role) => {
      setActiveRoleState(role);
      pushToast(`Berpindah ke peran ${ROLE_META[role].label}.`);
      if (apiMode === "live" && liveSession) {
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, role),
        });
        void client
          .getQueue()
          .then((queue) => setLiveQueueItems(mapApiQueueToDecisionItems(queue, role)))
          .catch(() => {
            /* keep previous queue when offline */
          });
      }
    },
    [apiMode, liveSession, pushToast],
  );

  const toggleProfileConfirm = useCallback(() => {
    if (activeRole !== "owner") {
      return { ok: false, error: "Hanya Owner yang dapat mengonfirmasi profil perusahaan." };
    }
    if (apiMode === "live" && liveSession) {
      if (activeBusiness.profile.status === "dikonfirmasi") {
        pushToast("Sunting salah satu kolom profil untuk mengembalikan status ke draf.");
        return { ok: true };
      }
      const missingFields = getMissingMandatoryProfileFields(
        activeBusiness.profile,
        activeBusiness.products,
      );
      if (missingFields.length > 0) {
        return {
          ok: false,
          error: `PROFIL_BELUM_LENGKAP: Lengkapi kolom wajib terlebih dahulu (${missingFields.join(", ")}).`,
        };
      }
      const client = createFlowkestraClient({
        baseUrl: liveSession.baseUrl,
        token: getRoleToken(liveSession, "owner"),
      });
      setLiveBusyLabel("Mengonfirmasi profil perusahaan...");
      void client
        .confirmProfile()
        .then(async (updated) => {
          const mapped = mapApiProfileToUi(updated);
          updateActiveBusiness((ws) => ({
            ...ws,
            nama: updated.isi.nama?.trim() || ws.nama,
            profile: mapped.profile,
            products: mapped.products,
          }));
          await refreshLiveWorkspace();
          pushToast("Profil perusahaan dikonfirmasi di server.");
        })
        .catch((err) => {
          pushToast(formatLiveApiError(err).pesan);
        })
        .finally(() => setLiveBusyLabel(null));
      return { ok: true };
    }
    const nextStatus =
      activeBusiness.profile.status === "dikonfirmasi" ? "draf" : "dikonfirmasi";
    if (nextStatus === "dikonfirmasi") {
      const missingFields = getMissingMandatoryProfileFields(
        activeBusiness.profile,
        activeBusiness.products,
      );
      if (missingFields.length > 0) {
        return {
          ok: false,
          error: `PROFIL_BELUM_LENGKAP: Lengkapi kolom wajib terlebih dahulu (${missingFields.join(", ")}).`,
        };
      }
    }
    if (
      !guardRef.current.tryAcquire(
        `profile-confirm:${activeBusiness.id}:${activeBusiness.profile.status}`,
      )
    ) {
      return { ok: true };
    }
    const prevSnapshot = structuredClone(activeBusiness.profile);
    updateActiveBusiness((ws) => ({
      ...ws,
      profile: {
        ...ws.profile,
        status: nextStatus,
        diperbarui_oleh: "Owner",
      },
    }));
    appendLog(
      "profil",
      nextStatus === "dikonfirmasi"
        ? "Mengonfirmasi profil perusahaan."
        : "Mengembalikan status profil ke draf.",
      activeRole,
    );
    pushToast(
      nextStatus === "dikonfirmasi"
        ? "Profil perusahaan dikonfirmasi."
        : "Profil dikembalikan ke draf.",
      () =>
        updateActiveBusiness((ws) => ({
          ...ws,
          profile: prevSnapshot,
        })),
    );
    return { ok: true };
  }, [activeBusiness.id, activeBusiness.products, activeBusiness.profile, activeRole, apiMode, appendLog, liveSession, pushToast, refreshLiveWorkspace, updateActiveBusiness]);

  const updateProfileField = useCallback(
    (kunci: string, nilai: string) => {
      if (activeRole !== "owner") {
        return {
          ok: false,
          error: "Hanya Owner yang dapat memperbarui profil perusahaan.",
        };
      }
      const cleanVal = nilai.trim();
      if (!cleanVal) {
        return { ok: false, error: "Isian profil tidak boleh kosong." };
      }
      if (apiMode === "live" && liveSession) {
        const patch = mapProfileFieldPatchToApi(kunci, cleanVal);
        if (!patch) {
          return { ok: false, error: "Format isian profil belum valid." };
        }
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "owner"),
        });
        setLiveBusyLabel("Menyimpan profil...");
        void client
          .updateProfile(patch)
          .then(async (updated) => {
            const mapped = mapApiProfileToUi(updated);
            updateActiveBusiness((ws) => ({
              ...ws,
              nama: updated.isi.nama?.trim() || ws.nama,
              inisial: makeInitials(updated.isi.nama?.trim() || ws.nama),
              profile: mapped.profile,
              products: mapped.products,
            }));
            await refreshLiveWorkspace();
            pushToast("Profil perusahaan disimpan ke server.");
          })
          .catch((err) => {
            pushToast(formatLiveApiError(err).pesan);
          })
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      const prevSnapshot = structuredClone(activeBusiness.profile);
      const target = activeBusiness.profile.bagian.find((b) => b.kunci === kunci);
      updateActiveBusiness((ws) => ({
        ...ws,
        nama: kunci === "nama" ? cleanVal : ws.nama,
        inisial: kunci === "nama" ? makeInitials(cleanVal) : ws.inisial,
        profile: {
          ...ws.profile,
          versi: ws.profile.versi + 1,
          diperbarui_oleh: "Owner",
          bagian: ws.profile.bagian.map((item) =>
            item.kunci === kunci
              ? { ...item, nilai: cleanVal, sumber: "Sunting manual" }
              : item,
          ),
        },
      }));
      appendLog(
        "profil",
        `Memperbarui "${target?.label ?? kunci}" pada profil perusahaan.`,
        activeRole,
      );
      pushToast(`"${target?.label ?? kunci}" disimpan.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, profile: prevSnapshot })),
      );
      return { ok: true };
    },
    [activeBusiness.profile, activeRole, apiMode, appendLog, liveSession, pushToast, refreshLiveWorkspace, updateActiveBusiness],
  );

  const completeOnboarding = useCallback(
    (input: OnboardingInput, options?: { startTourAfter?: boolean }) => {
      if (
        !guardRef.current.tryAcquire(
          `onboarding:${activeBusiness.id}:${input.namaPerusahaan}`,
        )
      ) {
        return;
      }
      const prevWs = structuredClone(activeBusiness);
      const wasFirstOnboarding = !activeBusiness.onboardingDone;
      const cleanName = input.namaPerusahaan.trim() || activeBusiness.nama;
      const cleanUrl = input.punyaLandingPage ? input.urlHalaman.trim() : "";
      const sourceLabel = cleanUrl
        ? `Setup AI: ${cleanUrl}`
        : "Setup AI (manual)";
      const nextStatus = activeRole === "owner" ? "dikonfirmasi" : "draf";

      updateActiveBusiness((ws) => {
        const nextDocs = [...ws.ragDocuments];
        if (cleanUrl) {
          const urlSummary = `Landing page ${cleanUrl} untuk ${cleanName}: ${input.produkUtama.trim() || "Produk utama"}. Target pembeli: ${input.pembeliUtama.trim() || "-"}.`;
          const existingIdx = nextDocs.findIndex((d) => d.kategori === "url");
          const crawlDoc: RagDocumentItem = {
            id: existingIdx >= 0 ? nextDocs[existingIdx].id : `rag_url_${ws.id}`,
            judul: `Crawl Web (${cleanUrl})`,
            kategori: "url",
            ringkasan: "Penawaran & konteks produk dari landing page Setup AI.",
            konten: urlSummary,
            jumlahChunk: estimateChunkCount(
              urlSummary,
              ws.ragSettings.ukuranChunkToken,
              ws.ragSettings.overlapToken,
            ),
            aktif: true,
            terakhirDiindeks: "Baru diindeks dari Setup AI",
          };
          if (existingIdx >= 0) nextDocs[existingIdx] = crawlDoc;
          else nextDocs.unshift(crawlDoc);
        }

        return {
          ...ws,
          nama: cleanName,
          inisial: makeInitials(cleanName),
          onboardingDone: true,
          ragDocuments: nextDocs,
          profile: {
            status: nextStatus,
            versi: ws.profile.versi + 1,
            diperbarui_oleh: ROLE_META[activeRole].label,
            url_halaman: cleanUrl,
            bagian: ws.profile.bagian.map((item) => {
              if (item.kunci === "nama") return { ...item, nilai: cleanName, sumber: sourceLabel };
              if (item.kunci === "produk" && input.produkUtama.trim()) {
                return { ...item, nilai: input.produkUtama.trim(), sumber: sourceLabel };
              }
              if (item.kunci === "pembeli_utama" && input.pembeliUtama.trim()) {
                return { ...item, nilai: input.pembeliUtama.trim(), sumber: sourceLabel };
              }
              if (item.kunci === "batas_diskon_persen" && input.batasDiskonPersen.trim()) {
                const cleaned = input.batasDiskonPersen.replace(/[^\d]/g, "");
                if (cleaned) return { ...item, nilai: `${cleaned}%`, sumber: sourceLabel };
              }
              if (item.kunci === "gaya_bahasa" && input.gayaBahasa.trim()) {
                return { ...item, nilai: input.gayaBahasa.trim(), sumber: sourceLabel };
              }
              if (
                item.kunci === "manfaat_boleh_diklaim" &&
                input.manfaatBolehDiklaim.trim()
              ) {
                return {
                  ...item,
                  nilai: input.manfaatBolehDiklaim.trim(),
                  sumber: sourceLabel,
                };
              }
              if (item.kunci === "kata_terlarang" && input.kataTerlarang.trim()) {
                return { ...item, nilai: input.kataTerlarang.trim(), sumber: sourceLabel };
              }
              return item;
            }),
          },
        };
      });

      setOnboardingOpen(false);
      appendLog(
        "profil",
        `Memperbarui memori bisnis ${cleanName} (${nextStatus}).`,
        activeRole,
      );

      const shouldLaunchTour = options?.startTourAfter ?? wasFirstOnboarding;
      if (shouldLaunchTour) {
        setTourStepIndex(0);
        setTourOpen(true);
      }

      pushToast(
        shouldLaunchTour
          ? `Memori ${cleanName} tersimpan. Tutorial fitur siap dimulai.`
          : `Memori ${cleanName} disimpan.`,
        () => {
          setTourOpen(false);
          setBusinesses((prev) =>
            prev.map((item) => (item.id === prevWs.id ? prevWs : item)),
          );
        },
      );
    },
    [activeBusiness, activeRole, appendLog, pushToast, updateActiveBusiness],
  );

  const startFeatureTour = useCallback(() => {
    setTourStepIndex(0);
    setTourOpen(true);
  }, []);

  const closeFeatureTour = useCallback(
    (markDone = true) => {
      setTourOpen(false);
      if (markDone) {
        updateActiveBusiness((ws) => ({ ...ws, tourDone: true }));
      }
    },
    [updateActiveBusiness],
  );

  const nextFeatureTourStep = useCallback(() => {
    if (tourStepIndex < FEATURE_TOUR_STEPS.length - 1) {
      setTourStepIndex((prev) => prev + 1);
      return;
    }
    setTourOpen(false);
    updateActiveBusiness((ws) => ({ ...ws, tourDone: true }));
    pushToast("Tutorial fitur selesai. Anda bisa memulainya lagi dari menu Pengaturan.");
  }, [pushToast, tourStepIndex, updateActiveBusiness]);

  const prevFeatureTourStep = useCallback(() => {
    setTourStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const jumpFeatureTourStep = useCallback((index: number) => {
    setTourStepIndex(
      Math.max(0, Math.min(FEATURE_TOUR_STEPS.length - 1, index)),
    );
  }, []);

  const updateRagSettings = useCallback(
    (patch: Partial<RagSettings>) => {
      updateActiveBusiness((ws) => {
        const nextSettings = { ...ws.ragSettings, ...patch };
        const needsRechunk =
          patch.ukuranChunkToken !== undefined || patch.overlapToken !== undefined;
        return {
          ...ws,
          ragSettings: nextSettings,
          ragDocuments: needsRechunk
            ? ws.ragDocuments.map((doc) => ({
                ...doc,
                jumlahChunk: estimateChunkCount(
                  doc.konten,
                  nextSettings.ukuranChunkToken,
                  nextSettings.overlapToken,
                ),
              }))
            : ws.ragDocuments,
        };
      });
      pushToast("Pengaturan RAG AI diperbarui.");
    },
    [pushToast, updateActiveBusiness],
  );

  const addRagDocument = useCallback(
    (input: {
      judul: string;
      kategori: RagDocumentCategory;
      konten: string;
    }) => {
      const cleanTitle = input.judul.trim();
      const cleanContent = input.konten.trim();
      if (!cleanTitle || !cleanContent) {
        return { ok: false, error: "Judul dan isi dokumen RAG wajib diisi." };
      }
      const prevDocs = structuredClone(activeBusiness.ragDocuments);
      const doc: RagDocumentItem = {
        id: nextId("rag_doc"),
        judul: cleanTitle,
        kategori: input.kategori,
        ringkasan:
          cleanContent.length > 110
            ? `${cleanContent.slice(0, 107)}...`
            : cleanContent,
        konten: cleanContent,
        jumlahChunk: estimateChunkCount(
          cleanContent,
          activeBusiness.ragSettings.ukuranChunkToken,
          activeBusiness.ragSettings.overlapToken,
        ),
        aktif: true,
        terakhirDiindeks: "Baru ditambahkan",
      };
      updateActiveBusiness((ws) => ({
        ...ws,
        ragDocuments: [doc, ...ws.ragDocuments],
      }));
      appendLog("sistem", `Menambahkan sumber RAG "${cleanTitle}".`, activeRole);
      pushToast(`Dokumen RAG "${cleanTitle}" ditambahkan.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, ragDocuments: prevDocs })),
      );
      return { ok: true };
    },
    [
      activeBusiness.ragDocuments,
      activeBusiness.ragSettings.overlapToken,
      activeBusiness.ragSettings.ukuranChunkToken,
      activeRole,
      appendLog,
      nextId,
      pushToast,
      updateActiveBusiness,
    ],
  );

  const toggleRagDocument = useCallback(
    (id: string) => {
      updateActiveBusiness((ws) => ({
        ...ws,
        ragDocuments: ws.ragDocuments.map((doc) =>
          doc.id === id ? { ...doc, aktif: !doc.aktif } : doc,
        ),
      }));
    },
    [updateActiveBusiness],
  );

  const reindexRagDocuments = useCallback(() => {
    updateActiveBusiness((ws) => ({
      ...ws,
      ragDocuments: ws.ragDocuments.map((doc) =>
        doc.aktif
          ? {
              ...doc,
              jumlahChunk: estimateChunkCount(
                doc.konten,
                ws.ragSettings.ukuranChunkToken,
                ws.ragSettings.overlapToken,
              ),
              terakhirDiindeks: "Baru diindeks ulang",
            }
          : doc,
      ),
    }));
    appendLog("sistem", "Mengindeks ulang seluruh dokumen RAG aktif.", activeRole);
    pushToast("Indeks pengetahuan RAG diperbarui.");
  }, [activeRole, appendLog, pushToast, updateActiveBusiness]);

  const deleteRagDocument = useCallback(
    (id: string) => {
      const target = activeBusiness.ragDocuments.find((d) => d.id === id);
      if (!target) return;
      const prevDocs = structuredClone(activeBusiness.ragDocuments);
      updateActiveBusiness((ws) => ({
        ...ws,
        ragDocuments: ws.ragDocuments.filter((d) => d.id !== id),
      }));
      pushToast(`Sumber RAG "${target.judul}" dihapus.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, ragDocuments: prevDocs })),
      );
    },
    [activeBusiness.ragDocuments, pushToast, updateActiveBusiness],
  );

  const connectIntegration = useCallback(
    (
      id: string,
      input: {
        accountIdValue: string;
        endpointUrl?: string;
        sinkronJadwal: "15m" | "1j" | "harian";
      },
    ) => {
      const cleanId = input.accountIdValue.trim();
      if (!cleanId) {
        return { ok: false, error: "ID akun / kredensial koneksi wajib diisi." };
      }
      const target = activeBusiness.integrations.find((item) => item.id === id);
      if (!target) return { ok: false, error: "Integrasi tidak ditemukan." };

      const prevIntegrations = structuredClone(activeBusiness.integrations);
      updateActiveBusiness((ws) => ({
        ...ws,
        integrations: ws.integrations.map((item) =>
          item.id === id
            ? {
                ...item,
                status: "terhubung",
                accountIdValue: cleanId,
                endpointUrl: input.endpointUrl?.trim() || item.endpointUrl,
                sinkronJadwal: input.sinkronJadwal,
                terakhirSinkron: "Baru terhubung (simulasi)",
              }
            : item,
        ),
      }));
      appendLog("sistem", `Menghubungkan integrasi ${target.nama}.`, activeRole);
      pushToast(`${target.nama} berhasil dihubungkan.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, integrations: prevIntegrations })),
      );
      return { ok: true };
    },
    [activeBusiness.integrations, activeRole, appendLog, pushToast, updateActiveBusiness],
  );

  const disconnectIntegration = useCallback(
    (id: string) => {
      const target = activeBusiness.integrations.find((item) => item.id === id);
      if (!target) return;
      const prevIntegrations = structuredClone(activeBusiness.integrations);
      updateActiveBusiness((ws) => ({
        ...ws,
        integrations: ws.integrations.map((item) =>
          item.id === id
            ? { ...item, status: "belum_terhubung", terakhirSinkron: null }
            : item,
        ),
      }));
      appendLog("sistem", `Memutus koneksi ${target.nama}.`, activeRole);
      pushToast(`Koneksi ${target.nama} diputuskan.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, integrations: prevIntegrations })),
      );
    },
    [activeBusiness.integrations, activeRole, appendLog, pushToast, updateActiveBusiness],
  );

  const syncIntegrationNow = useCallback(
    (id: string) => {
      const target = activeBusiness.integrations.find((item) => item.id === id);
      if (!target || target.status !== "terhubung") return;
      updateActiveBusiness((ws) => ({
        ...ws,
        integrations: ws.integrations.map((item) =>
          item.id === id
            ? { ...item, terakhirSinkron: `${formatAuditTimestamp()} (sinkron)` }
            : item,
        ),
      }));
      pushToast(`Data ${target.nama} disinkronkan.`);
    },
    [activeBusiness.integrations, pushToast, updateActiveBusiness],
  );

  const addCustomIntegration = useCallback(
    (input: { nama: string; accountIdValue: string; endpointUrl?: string }) => {
      const cleanName = input.nama.trim();
      const cleanId = input.accountIdValue.trim();
      const cleanUrl = input.endpointUrl?.trim() ?? "";
      if (!cleanName) {
        return { ok: false, error: "Nama platform atau kanal wajib diisi." };
      }
      if (!cleanId && !cleanUrl) {
        return { ok: false, error: "Masukkan ID akun atau URL endpoint webhook." };
      }
      const prevIntegrations = structuredClone(activeBusiness.integrations);
      const customItem: ChannelIntegrationItem = {
        id: nextId("int_custom"),
        kode: "custom",
        nama: cleanName,
        kategori: "API Kustom",
        deskripsi:
          cleanUrl
            ? `Webhook / REST API kustom menuju ${cleanUrl}`
            : "Koneksi sumber data pihak ketiga khusus perusahaan.",
        status: "terhubung",
        accountIdLabel: "ID Akun / Token Kunci",
        accountIdValue: cleanId || cleanUrl,
        endpointUrl: cleanUrl || undefined,
        sinkronJadwal: "1j",
        izinData: ["Tarik metrik & event JSON", "Baca status kampanye"],
        terakhirSinkron: "Baru terhubung (simulasi)",
      };
      updateActiveBusiness((ws) => ({
        ...ws,
        integrations: [...ws.integrations, customItem],
      }));
      appendLog("sistem", `Menambahkan koneksi kustom ${cleanName}.`, activeRole);
      pushToast(`Koneksi ${cleanName} ditambahkan.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, integrations: prevIntegrations })),
      );
      return { ok: true };
    },
    [activeBusiness.integrations, activeRole, appendLog, nextId, pushToast, updateActiveBusiness],
  );

  const updateStrategyBlock = useCallback(
    (
      id: string,
      isi: string,
      diubahOleh: StrategyBlock["diubahOleh"] = "pengguna",
    ) => {
      updateActiveBusiness((ws) => ({
        ...ws,
        strategyBlocks: ws.strategyBlocks.map((block) =>
          block.id === id ? { ...block, isi, diubahOleh } : block,
        ),
      }));
    },
    [updateActiveBusiness],
  );

  const updateStrategyBlockMeta = useCallback(
    (id: string, patch: { judul?: string; kerangka?: string }) => {
      updateActiveBusiness((ws) => ({
        ...ws,
        strategyBlocks: ws.strategyBlocks.map((block) =>
          block.id === id
            ? {
                ...block,
                judul: patch.judul ?? block.judul,
                kerangka: patch.kerangka ?? block.kerangka,
                diubahOleh: "pengguna",
              }
            : block,
        ),
      }));
    },
    [updateActiveBusiness],
  );

  const deleteStrategyBlock = useCallback(
    (id: string) => {
      const target = activeBusiness.strategyBlocks.find((b) => b.id === id);
      if (!target) return;
      const prevBlocks = structuredClone(activeBusiness.strategyBlocks);
      updateActiveBusiness((ws) => ({
        ...ws,
        strategyBlocks: ws.strategyBlocks.filter((b) => b.id !== id),
      }));
      appendLog("strategi", `Menghapus blok ${target.judul}.`, activeRole);
      pushToast(`Blok "${target.judul}" dihapus.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, strategyBlocks: prevBlocks })),
      );
    },
    [activeBusiness.strategyBlocks, activeRole, appendLog, pushToast, updateActiveBusiness],
  );

  const addStrategyBlock = useCallback(
    (
      tahap: StrategyStageKey,
      kerangka: string,
      judul: string,
      isi: string,
      diubahOleh: StrategyBlock["diubahOleh"] = "pengguna",
    ) => {
      const prevBlocks = structuredClone(activeBusiness.strategyBlocks);
      const id = nextId("str");
      updateActiveBusiness((ws) => ({
        ...ws,
        strategyBlocks: [
          ...ws.strategyBlocks,
          {
            id,
            tahap,
            kerangka: kerangka.trim() || "Catatan",
            judul: judul.trim() || "Catatan baru",
            isi: isi.trim() || "Belum diisi.",
            diubahOleh,
          },
        ],
      }));
      appendLog(
        "strategi",
        `Menambah catatan ${STRATEGY_STAGE_META[tahap].judul}: ${judul.trim() || "Catatan"}.`,
        activeRole,
      );
      pushToast("Catatan ditambahkan ke kanvas.", () =>
        updateActiveBusiness((ws) => ({ ...ws, strategyBlocks: prevBlocks })),
      );
      return id;
    },
    [activeBusiness.strategyBlocks, activeRole, appendLog, nextId, pushToast, updateActiveBusiness],
  );

  const setActiveBriefIndex = useCallback(
    (index: number) => {
      updateActiveBusiness((ws) => ({ ...ws, activeBriefIndex: index }));
    },
    [updateActiveBusiness],
  );

  const fillBriefBudget = useCallback(
    (amount: number) => {
      if (activeRole !== "kreatif") {
        return { ok: false, error: "Hanya Tim Kreatif yang dapat mengubah draf brief." };
      }
      const current = activeBusiness.briefs[activeBusiness.activeBriefIndex];
      if (!current) return { ok: false, error: "Brief tidak ditemukan." };
      if (apiMode === "live" && liveSession) {
        if (!Number.isFinite(amount) || amount <= 0) {
          return { ok: false, error: "Anggaran harus berupa angka lebih dari Rp0." };
        }
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "kreatif"),
        });
        setLiveBusyLabel("Menyimpan anggaran brief...");
        void client
          .updateBrief(current.id, { anggaran_rupiah: Math.round(amount) })
          .then(async () => {
            await refreshLiveWorkspace(current.campaign_id);
            pushToast("Anggaran brief diperbarui.");
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      if (!isBriefEditable(current.status)) {
        return {
          ok: false,
          error: `Brief v${current.versi} berstatus "${current.status}" dan terkunci. Klik Buat versi baru untuk mengubahnya.`,
        };
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: "Masukkan anggaran lebih dari 0 rupiah." };
      }
      if (
        !guardRef.current.tryAcquire(
          `budget:${activeBusiness.id}:${activeBusiness.activeBriefIndex}:${Math.round(amount)}`,
        )
      ) {
        return { ok: true };
      }
      const prevBriefs = structuredClone(activeBusiness.briefs);
      const msgId = nextId("msg");
      const ts = formatAuditTimestamp();
      updateActiveBusiness((ws) => ({
        ...ws,
        briefs: ws.briefs.map((brief, idx) => {
          if (idx !== ws.activeBriefIndex) return brief;
          const nextIsi = { ...brief.isi, anggaran_rupiah: Math.round(amount) };
          return {
            ...brief,
            isi: nextIsi,
            hitungan: recomputeBriefCalculated(nextIsi, brief.hitungan.batas_diskon_persen),
          };
        }),
        briefChat: [
          ...ws.briefChat,
          {
            id: msgId,
            pengirim: "pengguna",
            nama: "Tim Kreatif",
            teks: `Anggaran diisi Rp${new Intl.NumberFormat("id-ID").format(Math.round(amount))}.`,
            waktu: ts,
          },
        ],
      }));
      appendLog("brief", `Melengkapi anggaran pada brief v${current.versi}.`, activeRole);
      pushToast("Anggaran brief disimpan.", () =>
        updateActiveBusiness((ws) => ({ ...ws, briefs: prevBriefs })),
      );
      return { ok: true };
    },
    [activeBusiness.activeBriefIndex, activeBusiness.briefs, activeBusiness.id, activeRole, apiMode, appendLog, liveSession, nextId, pushToast, refreshLiveWorkspace, updateActiveBusiness],
  );

  const updateBriefFields = useCallback(
    (patch: Partial<BriefResponse["isi"]>) => {
      if (activeRole !== "kreatif") {
        return {
          ok: false,
          error: "Hanya Tim Kreatif yang dapat menyunting draf brief.",
        };
      }
      const current = activeBusiness.briefs[activeBusiness.activeBriefIndex];
      if (apiMode === "live" && liveSession && current) {
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "kreatif"),
        });
        setLiveBusyLabel("Menyimpan perubahan brief...");
        void client
          .updateBrief(current.id, patch)
          .then(async () => {
            await refreshLiveWorkspace(current.campaign_id);
            pushToast("Draf brief disimpan ke server.");
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      if (!current) return { ok: false, error: "Brief tidak ditemukan." };
      if (!isBriefEditable(current.status)) {
        return {
          ok: false,
          error: `Brief v${current.versi} berstatus "${current.status}" dan terkunci. Klik Buat versi baru untuk mengubahnya.`,
        };
      }
      const nextIsi = { ...current.isi, ...patch };
      const cap = readCompanyDiscountCap(activeBusiness.profile);
      if (patch.produk) {
        const matched = activeBusiness.products.find(
          (p) => p.nama.toLowerCase() === patch.produk?.toLowerCase(),
        );
        if (matched) {
          nextIsi.produk = matched.nama;
          nextIsi.harga_normal = matched.hargaNormal;
        }
      }
      if (nextIsi.diskon_persen !== null && nextIsi.diskon_persen > cap) {
        return {
          ok: false,
          error: `Diskon campaign (${nextIsi.diskon_persen}%) melewati batas diskon perusahaan (${cap}%).`,
        };
      }
      if (
        nextIsi.diskon_sales_maks_persen !== null &&
        nextIsi.diskon_sales_maks_persen > cap
      ) {
        return {
          ok: false,
          error: `Batas diskon Sales (${nextIsi.diskon_sales_maks_persen}%) melewati batas diskon perusahaan (${cap}%).`,
        };
      }
      if (
        nextIsi.diskon_persen !== null &&
        nextIsi.diskon_sales_maks_persen !== null &&
        nextIsi.diskon_persen > nextIsi.diskon_sales_maks_persen
      ) {
        return {
          ok: false,
          error: `Diskon campaign (${nextIsi.diskon_persen}%) tidak boleh melebihi batas diskon Sales (${nextIsi.diskon_sales_maks_persen}%).`,
        };
      }
      const prevBriefs = structuredClone(activeBusiness.briefs);
      const nextCalc = recomputeBriefCalculated(nextIsi, cap);

      updateActiveBusiness((ws) => ({
        ...ws,
        briefs: ws.briefs.map((brief, idx) =>
          idx === ws.activeBriefIndex
            ? {
                ...brief,
                isi: nextIsi,
                hitungan: nextCalc,
              }
            : brief,
        ),
        campaigns: ws.campaigns.map((c) =>
          c.id === ws.activeCampaignId && nextIsi.nama_campaign
            ? { ...c, nama: nextIsi.nama_campaign }
            : c,
        ),
      }));
      appendLog("brief", `Menyunting detail brief versi ${current.versi}.`, activeRole);
      pushToast(`Perubahan brief v${current.versi} disimpan.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, briefs: prevBriefs })),
      );
      return { ok: true };
    },
    [activeBusiness.activeBriefIndex, activeBusiness.briefs, activeBusiness.products, activeBusiness.profile, activeRole, apiMode, appendLog, liveSession, pushToast, refreshLiveWorkspace, updateActiveBusiness],
  );

  const sendBriefChat = useCallback(
    (teks: string) => {
      const trimmed = teks.trim();
      if (!trimmed) return;
      if (apiMode === "live" && liveSession) {
        const campId = activeBusiness.activeCampaignId;
        if (!campId) {
          pushToast("Buat campaign terlebih dahulu sebelum mengirim chat.");
          return;
        }
        const ts = formatAuditTimestamp();
        const tempId = nextId("bc_u");
        updateActiveBusiness((ws) => ({
          ...ws,
          briefChat: [
            ...ws.briefChat,
            {
              id: tempId,
              pengirim: "pengguna",
              nama: ROLE_META[activeRole].label,
              teks: trimmed,
              waktu: ts,
            },
          ],
        }));
        setStreamSteps([]);
        setLiveBusyLabel("AI sedang memproses pesan...");
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, activeRole),
        });
        void (async () => {
          let activeProcessId: string | null = null;
          let streamFailed = false;
          try {
            await client.sendCampaignMessageStream(campId, trimmed, (ev) => {
              if (ev.event === "mulai") {
                const payload = parseSseJson<SseMulaiPayload>(ev.data);
                activeProcessId = payload?.proses_id ?? null;
              } else if (ev.event === "langkah") {
                const step = parseSseJson<SseLangkahPayload>(ev.data);
                if (step) {
                  setStreamSteps((prev) =>
                    [
                      ...prev.filter((item) => item.urutan !== step.urutan),
                      { urutan: step.urutan, nama: step.nama, ringkasan: step.ringkasan },
                    ].sort((a, b) => a.urutan - b.urutan),
                  );
                }
              } else if (ev.event === "gagal") {
                streamFailed = true;
                const fail = parseSseJson<SseGagalPayload>(ev.data);
                pushToast(
                  formatLiveApiError(
                    new FlowkestraApiError(500, {
                      kode: fail?.kode ?? "MODEL_GAGAL",
                      pesan: fail?.pesan ?? "AI belum bisa menjawab.",
                      rincian: [],
                    }),
                  ).pesan,
                );
              }
            });
            if (!streamFailed) {
              await refreshLiveWorkspace(campId);
            }
          } catch (err) {
            if (activeProcessId) {
              const proc = await recoverLiveProcess(
                liveSession,
                activeRole,
                activeProcessId,
              );
              if (proc?.langkah?.length) {
                setStreamSteps(mapProcessStepsToUi(proc.langkah));
              }
              if (proc?.galat) {
                pushToast(proc.galat.pesan);
                return;
              }
            }
            pushToast(formatLiveApiError(err).pesan);
          } finally {
            setLiveBusyLabel(null);
          }
        })();
        return;
      }
      const current = activeBusiness.briefs[activeBusiness.activeBriefIndex];
      const userId = nextId("bc_u");
      const aiId = nextId("bc_a");
      const ts = formatAuditTimestamp();

      if (!current) {
        updateActiveBusiness((ws) => ({
          ...ws,
          briefChat: [
            ...ws.briefChat,
            { id: userId, pengirim: "pengguna", nama: ROLE_META[activeRole].label, teks: trimmed, waktu: ts },
            { id: aiId, pengirim: "ai", nama: "Flowkestra", teks: "Belum ada brief aktif. Klik Buat campaign baru terlebih dahulu.", waktu: ts },
          ],
        }));
        return;
      }

      if (!isBriefEditable(current.status)) {
        updateActiveBusiness((ws) => ({
          ...ws,
          briefChat: [
            ...ws.briefChat,
            { id: userId, pengirim: "pengguna", nama: ROLE_META[activeRole].label, teks: trimmed, waktu: ts },
            {
              id: aiId,
              pengirim: "ai",
              nama: "Flowkestra",
              teks: `Brief v${current.versi} berstatus "${current.status}" sehingga terkunci dan tidak dapat diubah langsung. Klik Buat versi baru (v${activeBusiness.briefs[activeBusiness.briefs.length - 1].versi + 1}) agar perubahan Anda masuk sebagai draf baru.`,
              waktu: ts,
            },
          ],
        }));
        return;
      }

      if (activeRole !== "kreatif") {
        updateActiveBusiness((ws) => ({
          ...ws,
          briefChat: [
            ...ws.briefChat,
            { id: userId, pengirim: "pengguna", nama: ROLE_META[activeRole].label, teks: trimmed, waktu: ts },
            {
              id: aiId,
              pengirim: "ai",
              nama: "Flowkestra",
              teks: `Peran aktif Anda ${ROLE_META[activeRole].label}. Beralih ke Tim Kreatif untuk menyusun atau mengubah draf brief.`,
              waktu: ts,
            },
          ],
        }));
        return;
      }

      const parsed = parseBriefChatMessage({
        text: trimmed,
        brief: current,
        products: activeBusiness.products,
        companyDiscountCap: readCompanyDiscountCap(activeBusiness.profile),
        companyName: activeBusiness.nama,
      });

      if (parsed.streamSteps) setStreamSteps(parsed.streamSteps);

      updateActiveBusiness((ws) => ({
        ...ws,
        briefs: ws.briefs.map((b, idx) =>
          idx === ws.activeBriefIndex ? parsed.updatedBrief : b,
        ),
        researchFindings: parsed.researchFindings ?? ws.researchFindings,
        campaigns: ws.campaigns.map((c) =>
          c.id === ws.activeCampaignId
            ? {
                ...c,
                nama: parsed.updatedBrief.isi.nama_campaign ?? c.nama,
                streamSteps: parsed.streamSteps ?? c.streamSteps,
              }
            : c,
        ),
        briefChat: [
          ...ws.briefChat,
          { id: userId, pengirim: "pengguna", nama: ROLE_META[activeRole].label, teks: trimmed, waktu: ts },
          { id: aiId, pengirim: "ai", nama: "Flowkestra", teks: parsed.replyText, waktu: ts },
        ],
      }));
      if (parsed.changedFields.length > 0) {
        appendLog(
          "brief",
          `Memperbarui brief v${current.versi} lewat chat AI (${parsed.changedFields.length} kolom).`,
          activeRole,
        );
      }
      setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
    },
    [
      activeBusiness.activeBriefIndex,
      activeBusiness.activeCampaignId,
      activeBusiness.briefs,
      activeBusiness.nama,
      activeBusiness.products,
      activeBusiness.profile,
      activeRole,
      apiMode,
      appendLog,
      liveSession,
      nextId,
      pushToast,
      recoverLiveProcess,
      refreshLiveWorkspace,
      updateActiveBusiness,
    ],
  );

  const submitBrief = useCallback(() => {
    const current = activeBusiness.briefs[activeBusiness.activeBriefIndex];
    if (!current) return { ok: false, error: "Brief tidak ditemukan." };
    if (activeRole !== "kreatif") {
      return { ok: false, error: "Hanya Tim Kreatif yang dapat mengajukan brief." };
    }
    if (apiMode === "live" && liveSession) {
      const client = createFlowkestraClient({
        baseUrl: liveSession.baseUrl,
        token: getRoleToken(liveSession, "kreatif"),
      });
      setLiveBusyLabel("Mengajukan brief ke Owner...");
      void client
        .submitBrief(current.id)
        .then(async () => {
          await refreshLiveWorkspace(current.campaign_id);
          pushToast(`Brief v${current.versi} diajukan ke Owner.`);
        })
        .catch((err) => pushToast(formatLiveApiError(err).pesan))
        .finally(() => setLiveBusyLabel(null));
      return { ok: true };
    }
    if (!current.hitungan.bisa_diajukan) {
      return { ok: false, error: "Lengkapi anggaran sebelum meminta persetujuan." };
    }
    if (current.status !== "draf" && current.status !== "perlu_revisi") {
      return { ok: false, error: "Brief sudah diajukan atau selesai diputuskan." };
    }
    if (!guardRef.current.tryAcquire(`submit-brief:${current.id}`)) {
      return { ok: true };
    }
    const prevBriefs = structuredClone(activeBusiness.briefs);
    updateActiveBusiness((ws) => ({
      ...ws,
      briefs: ws.briefs.map((b, idx) =>
        idx === ws.activeBriefIndex ? { ...b, status: "diajukan", catatan: null } : b,
      ),
    }));
    appendLog("brief", `Mengajukan brief versi ${current.versi} ke Owner.`, activeRole);
    pushToast(`Brief versi ${current.versi} diajukan.`, () =>
      updateActiveBusiness((ws) => ({ ...ws, briefs: prevBriefs })),
    );
    return { ok: true };
  }, [activeBusiness.activeBriefIndex, activeBusiness.briefs, activeRole, apiMode, appendLog, liveSession, pushToast, refreshLiveWorkspace, updateActiveBusiness]);

  const decideBrief = useCallback(
    (decision: "setujui" | "revisi" | "tolak", note: string) => {
      const current = activeBusiness.briefs[activeBusiness.activeBriefIndex];
      if (!current) return { ok: false, error: "Brief tidak ditemukan." };
      if (activeRole !== "owner") {
        return { ok: false, error: "Hanya Owner yang dapat memutuskan brief." };
      }
      if (current.status !== "diajukan") {
        return { ok: false, error: "Brief belum diajukan oleh Tim Kreatif." };
      }
      const trimmed = note.trim();
      if ((decision === "revisi" || decision === "tolak") && !trimmed) {
        return {
          ok: false,
          error: "Catatan wajib diisi saat meminta revisi atau menolak.",
        };
      }
      if (apiMode === "live" && liveSession) {
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "owner"),
        });
        setLiveBusyLabel("Menyimpan keputusan Owner...");
        void client
          .decideBrief(current.id, {
            keputusan: decision,
            catatan: trimmed || undefined,
          })
          .then(async () => {
            await refreshLiveWorkspace(current.campaign_id);
            pushToast(`Keputusan brief v${current.versi} disimpan.`);
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      if (trimmed.length > 1000) {
        return { ok: false, error: "Catatan maksimal 1.000 karakter." };
      }
      if (!guardRef.current.tryAcquire(`decide:${current.id}:${decision}`)) {
        return { ok: true };
      }

      const prevBriefs = structuredClone(activeBusiness.briefs);
      const prevCaption = structuredClone(activeBusiness.captionAsset);
      const prevSalesMsg = structuredClone(activeBusiness.salesMessage);
      const prevTasks = structuredClone(activeBusiness.tasks);
      const nextStatus =
        decision === "setujui"
          ? "disetujui"
          : decision === "revisi"
            ? "perlu_revisi"
            : "ditolak";

      const isApproving = decision === "setujui";
      const approvedDisc = current.isi.diskon_persen ?? 0;
      const approvedCode = current.isi.kode_promo ?? "-";
      const approvedName = current.isi.nama_campaign ?? `Brief v${current.versi}`;

      updateActiveBusiness((ws) => {
        const nextBriefs = ws.briefs.map((b, idx) => {
          if (isApproving && b.status === "disetujui" && idx !== ws.activeBriefIndex) {
            return { ...b, status: "digantikan" as const };
          }
          if (idx !== ws.activeBriefIndex) return b;
          return {
            ...b,
            status: nextStatus as BriefResponse["status"],
            catatan: trimmed || null,
            diputuskan_oleh: "usr_owner_mock",
            diputuskan_pada: new Date().toISOString(),
          };
        });

        let nextCaption = ws.captionAsset;
        let nextCaptionAssets = ws.captionAssets;
        let nextSalesMsg = ws.salesMessage;
        let nextSalesMessages = ws.salesMessages;
        let nextTasks = ws.tasks;
        let nextCampaigns = ws.campaigns;

        if (isApproving) {
          const hadOlderApproved = ws.briefs.some(
            (b, idx) => b.status === "disetujui" && idx !== ws.activeBriefIndex,
          );
          if (hadOlderApproved || ws.captionAsset.brief_id !== current.id) {
            nextCaptionAssets = ws.captionAssets.map((asset) =>
              asset.status !== "dipakai" && asset.brief_id !== current.id
                ? { ...asset, status: "kedaluwarsa" as const }
                : asset,
            );
            nextSalesMessages = ws.salesMessages.map((msg) =>
              msg.status !== "dipakai" && msg.brief_id !== current.id
                ? { ...msg, status: "kedaluwarsa" as const }
                : msg,
            );
            if (ws.captionAsset.status !== "dipakai" && ws.captionAsset.brief_id !== current.id) {
              nextCaption = { ...ws.captionAsset, status: "kedaluwarsa" };
            }
            if (ws.salesMessage.status !== "dipakai" && ws.salesMessage.brief_id !== current.id) {
              nextSalesMsg = { ...ws.salesMessage, status: "kedaluwarsa" };
            }
          }
          // Sinkronkan tugas Marketing & Sales otomatis saat brief disetujui (FR-08)
          const generatedTasks: TaskItem[] = [
            {
              id: `${current.id}_t_mkt_1`,
              peran: "marketing",
              judul: `Susun caption ${approvedName} (diskon ${approvedDisc}%, kode ${approvedCode})`,
              selesai: false,
            },
            {
              id: `${current.id}_t_mkt_2`,
              peran: "marketing",
              judul: `Buat tautan pelacakan MOFU untuk ${approvedName}`,
              selesai: false,
            },
            {
              id: `${current.id}_t_sls_1`,
              peran: "sales",
              judul: `Siapkan pesan WhatsApp ${approvedName} (kode ${approvedCode}, maks Sales ${current.isi.diskon_sales_maks_persen ?? approvedDisc}%)`,
              selesai: false,
            },
          ];
          const existingIds = new Set(ws.tasks.map((t) => t.id));
          nextTasks = [
            ...generatedTasks.filter((t) => !existingIds.has(t.id)),
            ...ws.tasks,
          ];
          nextCampaigns = ws.campaigns.map((c) =>
            c.id === ws.activeCampaignId ? { ...c, status: "berjalan" as const } : c,
          );
        }

        return {
          ...ws,
          briefs: nextBriefs,
          captionAsset: nextCaption,
          captionAssets: nextCaptionAssets,
          salesMessage: nextSalesMsg,
          salesMessages: nextSalesMessages,
          tasks: nextTasks,
          campaigns: nextCampaigns,
        };
      });
      const label =
        decision === "setujui"
          ? "disetujui"
          : decision === "revisi"
            ? "diminta revisi"
            : "ditolak";
      appendLog(
        "brief",
        isApproving
          ? `Brief versi ${current.versi} disetujui (versi lama digantikan & tugas tim diperbarui).`
          : `Brief versi ${current.versi} ${label}.`,
        activeRole,
      );
      pushToast(`Brief versi ${current.versi} ${label}.`, () =>
        updateActiveBusiness((ws) => ({
          ...ws,
          briefs: prevBriefs,
          captionAsset: prevCaption,
          salesMessage: prevSalesMsg,
          tasks: prevTasks,
        })),
      );
      return { ok: true };
    },
    [
      activeBusiness.activeBriefIndex,
      activeBusiness.briefs,
      activeBusiness.captionAsset,
      activeBusiness.salesMessage,
      activeBusiness.tasks,
      activeRole,
      apiMode,
      appendLog,
      liveSession,
      pushToast,
      refreshLiveWorkspace,
      updateActiveBusiness,
    ],
  );

  const createNewBriefVersion = useCallback(() => {
    if (activeRole !== "kreatif") {
      return { ok: false, error: "Hanya Tim Kreatif yang dapat membuat versi baru." };
    }
    if (apiMode === "live" && liveSession && activeBusiness.activeCampaignId) {
      const client = createFlowkestraClient({
        baseUrl: liveSession.baseUrl,
        token: getRoleToken(liveSession, "kreatif"),
      });
      setLiveBusyLabel("Membuat versi brief baru...");
      void client
        .createBriefVersion(activeBusiness.activeCampaignId)
        .then(async () => {
          await refreshLiveWorkspace(activeBusiness.activeCampaignId);
          pushToast("Versi brief baru dibuat.");
        })
        .catch((err) => pushToast(formatLiveApiError(err).pesan))
        .finally(() => setLiveBusyLabel(null));
      return { ok: true };
    }
    if (
      !guardRef.current.tryAcquire(
        `new-version:${activeBusiness.id}:${activeBusiness.briefs.length}`,
      )
    ) {
      return { ok: true };
    }
    const prevBriefs = structuredClone(activeBusiness.briefs);
    const prevIdx = activeBusiness.activeBriefIndex;
    const latest = activeBusiness.briefs[activeBusiness.briefs.length - 1];
    if (!latest) return { ok: false, error: "Brief awal tidak ditemukan." };
    const nextVersion = latest.versi + 1;
    const copy: BriefResponse = {
      ...structuredClone(latest),
      id: `${activeBusiness.id}_brf_${nextVersion}`,
      versi: nextVersion,
      status: "draf",
      catatan: null,
      diputuskan_oleh: null,
      diputuskan_pada: null,
    };
    updateActiveBusiness((ws) => ({
      ...ws,
      briefs: [...ws.briefs, copy],
      activeBriefIndex: ws.briefs.length,
    }));
    appendLog("brief", `Membuat draf brief versi ${nextVersion}.`, activeRole);
    pushToast(`Draf versi ${nextVersion} dibuat.`, () =>
      updateActiveBusiness((ws) => ({
        ...ws,
        briefs: prevBriefs,
        activeBriefIndex: prevIdx,
      })),
    );
    return { ok: true };
  }, [activeBusiness.activeBriefIndex, activeBusiness.activeCampaignId, activeBusiness.briefs, activeBusiness.id, activeRole, apiMode, appendLog, liveSession, pushToast, refreshLiveWorkspace, updateActiveBusiness]);

  const toggleTask = useCallback(
    (id: string) => {
      const target = activeBusiness.tasks.find((t) => t.id === id);
      if (!target || activeRole !== target.peran) return;
      if (apiMode === "live" && liveSession) {
        const nextStatus = target.selesai ? "belum" : "selesai";
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, activeRole),
        });
        setLiveBusyLabel("Memperbarui status tugas...");
        void client
          .updateTaskStatus(id, nextStatus)
          .then(async () => {
            await refreshLiveWorkspace(activeBusiness.activeCampaignId);
            pushToast(
              nextStatus === "selesai" ? "Tugas ditandai selesai." : "Tugas dibuka kembali.",
            );
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return;
      }
      const prevTasks = structuredClone(activeBusiness.tasks);
      updateActiveBusiness((ws) => ({
        ...ws,
        tasks: ws.tasks.map((item) =>
          item.id === id ? { ...item, selesai: !item.selesai } : item,
        ),
      }));
      appendLog(
        "brief",
        `${target.selesai ? "Membuka kembali" : "Menyelesaikan"} tugas ${ROLE_META[target.peran].label}.`,
        activeRole,
      );
      pushToast(
        target.selesai ? "Tugas dibuka kembali." : "Tugas ditandai selesai.",
        () => updateActiveBusiness((ws) => ({ ...ws, tasks: prevTasks })),
      );
    },
    [activeBusiness.activeCampaignId, activeBusiness.tasks, activeRole, apiMode, appendLog, liveSession, pushToast, refreshLiveWorkspace, updateActiveBusiness],
  );

  const addTask = useCallback(
    (peran: "marketing" | "sales", judul: string) => {
      const clean = judul.trim();
      if (!clean) return { ok: false, error: "Judul tugas wajib diisi." };
      const prevTasks = structuredClone(activeBusiness.tasks);
      const id = nextId("tsk");
      updateActiveBusiness((ws) => ({
        ...ws,
        tasks: [{ id, peran, judul: clean, selesai: false }, ...ws.tasks],
      }));
      appendLog("brief", `Menambah tugas ${ROLE_META[peran].label}: ${clean}.`, activeRole);
      pushToast(`Tugas ditambahkan untuk ${ROLE_META[peran].label}.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, tasks: prevTasks })),
      );
      return { ok: true };
    },
    [activeBusiness.tasks, activeRole, appendLog, nextId, pushToast, updateActiveBusiness],
  );

  const deleteTask = useCallback(
    (id: string) => {
      const target = activeBusiness.tasks.find((t) => t.id === id);
      if (!target) return;
      const prevTasks = structuredClone(activeBusiness.tasks);
      updateActiveBusiness((ws) => ({
        ...ws,
        tasks: ws.tasks.filter((item) => item.id !== id),
      }));
      pushToast(`Tugas "${target.judul}" dihapus.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, tasks: prevTasks })),
      );
    },
    [activeBusiness.tasks, pushToast, updateActiveBusiness],
  );

  const sendRoleChat = useCallback(
    (role: "marketing" | "sales", text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (
        !guardRef.current.tryAcquire(
          `role-chat:${activeBusiness.id}:${role}:${trimmed}`,
        )
      ) {
        return;
      }
      const userMsgId = nextId("u");
      const aiMsgId = nextId("a");
      const ts = formatAuditTimestamp();
      const activeBrief =
        getApprovedBrief(activeBusiness.briefs) ??
        activeBusiness.briefs[activeBusiness.activeBriefIndex] ??
        activeBusiness.briefs[0] ??
        null;
      const answer = answerRoleQuestion({
        role,
        text: trimmed,
        companyName: activeBusiness.nama,
        profile: activeBusiness.profile,
        products: activeBusiness.products,
        brief: activeBrief,
      });
      updateActiveBusiness((ws) => ({
        ...ws,
        roleChat: {
          ...ws.roleChat,
          [role]: [
            ...ws.roleChat[role],
            {
              id: userMsgId,
              pengirim: "pengguna",
              nama: ROLE_META[role].label,
              teks: trimmed,
              waktu: ts,
            },
            {
              id: aiMsgId,
              pengirim: "ai",
              nama: "Flowkestra",
              teks: answer,
              waktu: ts,
            },
          ],
        },
      }));
      setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
    },
    [
      activeBusiness.activeBriefIndex,
      activeBusiness.briefs,
      activeBusiness.id,
      activeBusiness.nama,
      activeBusiness.products,
      activeBusiness.profile,
      nextId,
      updateActiveBusiness,
    ],
  );

  const updateCaption = useCallback(
    (isi: string, diskonPersen: number) => {
      if (activeRole !== "marketing") {
        return {
          ok: false,
          error: "Hanya Tim Marketing yang dapat menyunting dan memeriksa caption.",
        };
      }
      if (apiMode === "live" && liveSession) {
        const currentAsset = activeBusiness.captionAsset;
        if (!currentAsset || currentAsset.id.startsWith("ast_empty_")) {
          return {
            ok: false,
            error: "Belum ada draf caption. Klik Buat caption pakai AI terlebih dahulu.",
          };
        }
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "marketing"),
        });
        setLiveBusyLabel("Memeriksa caption ke server...");
        void client
          .updateAsset(currentAsset.id, { isi, diskon_persen: diskonPersen })
          .then(async (updated) => {
            const mapped = mapApiAssetToUi(updated);
            updateActiveBusiness((ws) => ({
              ...ws,
              captionAsset: mapped,
              captionAssets: ws.captionAssets.map((a) =>
                a.id === mapped.id ? mapped : a,
              ),
            }));
            await refreshLiveWorkspace(activeBusiness.activeCampaignId);
            pushToast(
              mapped.status === "ditahan"
                ? "Caption ditahan oleh pemeriksa server."
                : "Caption lolos pemeriksaan server.",
            );
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      if (
        !guardRef.current.tryAcquire(
          `caption:${activeBusiness.id}:${diskonPersen}:${isi}`,
        )
      ) {
        return { ok: true };
      }
      const prevSnapshot = structuredClone(activeBusiness.captionAsset);
      const refBrief =
        getApprovedBrief(activeBusiness.briefs) ??
        activeBusiness.briefs[activeBusiness.activeBriefIndex] ??
        activeBusiness.briefs[0] ??
        null;
      const forbiddenCsv = getProfileFieldText(activeBusiness.profile, "kata_terlarang");
      const violations = checkAsset({
        jenis: "caption",
        isi,
        diskonPersen,
        brief: refBrief,
        kataTerlarangCsv: forbiddenCsv,
        enforceApprovedBrief: true,
      });
      const hasViolation = violations.length > 0;

      updateActiveBusiness((ws) => ({
        ...ws,
        captionAsset: {
          ...ws.captionAsset,
          brief_id: refBrief?.id ?? ws.captionAsset.brief_id,
          brief_versi: refBrief?.versi ?? ws.captionAsset.brief_versi,
          isi,
          diskon_persen: diskonPersen,
          status: hasViolation ? "ditahan" : "lolos",
          pelanggaran: violations,
        },
      }));
      appendLog(
        "aset",
        hasViolation
          ? `Caption diperiksa ulang: ditahan (${violations.map((v) => v.aturan).join(", ")}).`
          : "Caption diperiksa ulang: lolos pemeriksaan.",
        activeRole,
      );
      pushToast(
        hasViolation
          ? `Caption ditahan (${[...new Set(violations.map((v) => v.aturan))].join(", ")}).`
          : "Caption lolos pemeriksaan.",
        () =>
          updateActiveBusiness((ws) => ({ ...ws, captionAsset: prevSnapshot })),
      );
      return { ok: true };
    },
    [
      activeBusiness.activeBriefIndex,
      activeBusiness.activeCampaignId,
      activeBusiness.briefs,
      activeBusiness.captionAsset,
      activeBusiness.id,
      activeBusiness.profile,
      activeRole,
      apiMode,
      appendLog,
      liveSession,
      pushToast,
      refreshLiveWorkspace,
      updateActiveBusiness,
    ],
  );

  const advanceCaptionStatus = useCallback(
    (status: "disetujui" | "dipakai") => {
      if (activeRole !== "marketing") {
        return {
          ok: false,
          error: "Hanya Tim Marketing yang dapat menyetujui caption.",
        };
      }
      if (apiMode === "live" && liveSession) {
        const currentAsset = activeBusiness.captionAsset;
        if (!currentAsset || currentAsset.id.startsWith("ast_empty_")) {
          return { ok: false, error: "Belum ada draf caption yang dapat diperbarui." };
        }
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "marketing"),
        });
        setLiveBusyLabel(
          status === "disetujui" ? "Menyetujui caption..." : "Menandai caption diunggah...",
        );
        const call =
          status === "disetujui"
            ? client.approveAsset(currentAsset.id)
            : client.markAssetUsed(currentAsset.id);
        void call
          .then(async () => {
            await refreshLiveWorkspace(activeBusiness.activeCampaignId);
            pushToast(
              status === "disetujui"
                ? "Caption disetujui."
                : "Caption ditandai sudah diunggah.",
            );
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      const approvedBrief = getApprovedBrief(activeBusiness.briefs);
      if (!approvedBrief) {
        return {
          ok: false,
          error:
            "Brief campaign aktif belum disetujui Owner. Ajukan dan setujui brief terlebih dahulu.",
        };
      }
      if (status === "disetujui" && activeBusiness.captionAsset.status === "ditahan") {
        return { ok: false, error: "Caption yang ditahan belum dapat disetujui." };
      }
      if (status === "dipakai" && activeBusiness.captionAsset.status !== "disetujui") {
        return { ok: false, error: "Setujui caption terlebih dahulu." };
      }
      if (
        !guardRef.current.tryAcquire(
          `caption-status:${activeBusiness.id}:${status}`,
        )
      ) {
        return { ok: true };
      }
      const prevSnapshot = structuredClone(activeBusiness.captionAsset);
      updateActiveBusiness((ws) => ({
        ...ws,
        captionAsset: { ...ws.captionAsset, status },
      }));
      appendLog(
        "aset",
        status === "disetujui"
          ? "Menyetujui caption."
          : "Menandai caption sudah diunggah.",
        activeRole,
      );
      pushToast(
        status === "disetujui"
          ? "Caption disetujui."
          : "Caption ditandai sudah diunggah.",
        () =>
          updateActiveBusiness((ws) => ({ ...ws, captionAsset: prevSnapshot })),
      );
      return { ok: true };
    },
    [
      activeBusiness.activeCampaignId,
      activeBusiness.briefs,
      activeBusiness.captionAsset,
      activeBusiness.id,
      activeRole,
      apiMode,
      appendLog,
      liveSession,
      pushToast,
      refreshLiveWorkspace,
      updateActiveBusiness,
    ],
  );

  const updateSalesMessage = useCallback(
    (isi: string, diskonPersen: number) => {
      if (activeRole !== "sales") {
        return {
          ok: false,
          error: "Hanya Tim Sales yang dapat menyunting pesan WhatsApp.",
        };
      }
      if (apiMode === "live" && liveSession) {
        const currentMsg = activeBusiness.salesMessage;
        if (!currentMsg || currentMsg.id.startsWith("ast_empty_")) {
          return {
            ok: false,
            error: "Belum ada draf pesan. Pilih pelanggan lalu buat pesan pakai AI.",
          };
        }
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "sales"),
        });
        setLiveBusyLabel("Memeriksa pesan ke server...");
        void client
          .updateAsset(currentMsg.id, { isi, diskon_persen: diskonPersen })
          .then(async (updated) => {
            const mapped = mapApiAssetToUi(updated);
            updateActiveBusiness((ws) => ({
              ...ws,
              salesMessage: mapped,
              salesMessages: ws.salesMessages.map((m) =>
                m.id === mapped.id ? mapped : m,
              ),
            }));
            await refreshLiveWorkspace(activeBusiness.activeCampaignId);
            pushToast(
              mapped.status === "ditahan"
                ? "Pesan ditahan oleh pemeriksa server."
                : "Pesan lolos pemeriksaan server.",
            );
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      const refBrief =
        getApprovedBrief(activeBusiness.briefs) ??
        activeBusiness.briefs[activeBusiness.activeBriefIndex] ??
        activeBusiness.briefs[0] ??
        null;
      const recipient = activeBusiness.customers.find(
        (c) => c.nama === activeBusiness.salesMessage.pelanggan,
      );
      const forbiddenCsv = getProfileFieldText(activeBusiness.profile, "kata_terlarang");
      const violations = checkAsset({
        jenis: "pesan",
        isi,
        diskonPersen,
        brief: refBrief,
        kataTerlarangCsv: forbiddenCsv,
        recipient: recipient
          ? { boleh_dihubungi: recipient.boleh_dihubungi, segmen: recipient.segmen }
          : undefined,
        enforceApprovedBrief: true,
      });
      const prevSnapshot = structuredClone(activeBusiness.salesMessage);
      const hasViolation = violations.length > 0;
      updateActiveBusiness((ws) => ({
        ...ws,
        salesMessage: {
          ...ws.salesMessage,
          brief_id: refBrief?.id ?? ws.salesMessage.brief_id,
          brief_versi: refBrief?.versi ?? ws.salesMessage.brief_versi,
          isi,
          diskon_persen: diskonPersen,
          status: hasViolation ? "ditahan" : "lolos",
          pelanggaran: violations,
        },
      }));
      appendLog(
        "aset",
        hasViolation
          ? `Pesan WhatsApp diperbarui dan ditahan (${violations.map((v) => v.aturan).join(", ")}).`
          : "Pesan WhatsApp diperbarui, status dikembalikan ke lolos pemeriksaan untuk persetujuan ulang.",
        activeRole,
      );
      pushToast(
        hasViolation
          ? `Pesan ditahan (${[...new Set(violations.map((v) => v.aturan))].join(", ")}).`
          : "Pesan diperbarui. Setujui ulang sebelum membuka WhatsApp.",
        () =>
          updateActiveBusiness((ws) => ({ ...ws, salesMessage: prevSnapshot })),
      );
      return { ok: true };
    },
    [
      activeBusiness.activeBriefIndex,
      activeBusiness.activeCampaignId,
      activeBusiness.briefs,
      activeBusiness.customers,
      activeBusiness.profile,
      activeBusiness.salesMessage,
      activeRole,
      apiMode,
      appendLog,
      liveSession,
      pushToast,
      refreshLiveWorkspace,
      updateActiveBusiness,
    ],
  );

  const approveSalesMessage = useCallback(() => {
    if (activeRole !== "sales") {
      return { ok: false, error: "Hanya Tim Sales yang dapat menyetujui pesan." };
    }
    if (apiMode === "live" && liveSession) {
      const currentMsg = activeBusiness.salesMessage;
      if (!currentMsg || currentMsg.id.startsWith("ast_empty_")) {
        return { ok: false, error: "Belum ada draf pesan untuk disetujui." };
      }
      const client = createFlowkestraClient({
        baseUrl: liveSession.baseUrl,
        token: getRoleToken(liveSession, "sales"),
      });
      setLiveBusyLabel("Menyetujui pesan WhatsApp...");
      void client
        .approveAsset(currentMsg.id)
        .then(async () => {
          await refreshLiveWorkspace(activeBusiness.activeCampaignId);
          pushToast("Pesan disetujui. Tautan WhatsApp siap dibuka manual.");
        })
        .catch((err) => pushToast(formatLiveApiError(err).pesan))
        .finally(() => setLiveBusyLabel(null));
      return { ok: true };
    }
    const approvedBrief = getApprovedBrief(activeBusiness.briefs);
    if (!approvedBrief) {
      return {
        ok: false,
        error:
          "Brief campaign aktif belum disetujui Owner. Setujui brief sebelum menyetujui pesan WhatsApp.",
      };
    }
    if (activeBusiness.salesMessage.status === "ditahan") {
      return {
        ok: false,
        error: "Pesan yang ditahan belum dapat disetujui. Perbaiki pelanggaran terlebih dahulu.",
      };
    }
    if (!guardRef.current.tryAcquire(`approve-msg:${activeBusiness.salesMessage.id}`)) {
      return { ok: true };
    }
    const prevSnapshot = structuredClone(activeBusiness.salesMessage);
    updateActiveBusiness((ws) => ({
      ...ws,
      salesMessage: { ...ws.salesMessage, status: "disetujui" },
    }));
    appendLog(
      "aset",
      `Menyetujui pesan penjualan untuk ${activeBusiness.salesMessage.pelanggan ?? "pelanggan"}.`,
      activeRole,
    );
    pushToast("Pesan disetujui. Tautan WhatsApp aktif.", () =>
      updateActiveBusiness((ws) => ({ ...ws, salesMessage: prevSnapshot })),
    );
    return { ok: true };
  }, [
    activeBusiness.activeCampaignId,
    activeBusiness.briefs,
    activeBusiness.salesMessage,
    activeRole,
    apiMode,
    appendLog,
    liveSession,
    pushToast,
    refreshLiveWorkspace,
    updateActiveBusiness,
  ]);

  const markSalesMessageUsed = useCallback(() => {
    if (activeRole !== "sales") {
      return {
        ok: false,
        error: "Hanya Tim Sales yang dapat menandai pesan dikirim.",
      };
    }
    if (apiMode === "live" && liveSession) {
      const currentMsg = activeBusiness.salesMessage;
      if (!currentMsg || currentMsg.id.startsWith("ast_empty_")) {
        return { ok: false, error: "Belum ada draf pesan untuk ditandai dikirim." };
      }
      const client = createFlowkestraClient({
        baseUrl: liveSession.baseUrl,
        token: getRoleToken(liveSession, "sales"),
      });
      setLiveBusyLabel("Menandai pesan dikirim...");
      void client
        .markAssetUsed(currentMsg.id)
        .then(async () => {
          await refreshLiveWorkspace(activeBusiness.activeCampaignId);
          pushToast("Pesan ditandai sudah dikirim manual.");
        })
        .catch((err) => pushToast(formatLiveApiError(err).pesan))
        .finally(() => setLiveBusyLabel(null));
      return { ok: true };
    }
    if (!getApprovedBrief(activeBusiness.briefs)) {
      return {
        ok: false,
        error: "Brief campaign aktif belum disetujui Owner.",
      };
    }
    if (activeBusiness.salesMessage.status !== "disetujui") {
      return { ok: false, error: "Setujui pesan terlebih dahulu." };
    }
    if (!guardRef.current.tryAcquire(`used-msg:${activeBusiness.salesMessage.id}`)) {
      return { ok: true };
    }
    const prevSnapshot = structuredClone(activeBusiness.salesMessage);
    updateActiveBusiness((ws) => ({
      ...ws,
      salesMessage: { ...ws.salesMessage, status: "dipakai" },
    }));
    appendLog("aset", "Menandai pesan penjualan sudah dikirim.", activeRole);
    pushToast("Pesan ditandai sudah dikirim.", () =>
      updateActiveBusiness((ws) => ({ ...ws, salesMessage: prevSnapshot })),
    );
    return { ok: true };
  }, [
    activeBusiness.activeCampaignId,
    activeBusiness.briefs,
    activeBusiness.salesMessage,
    activeRole,
    apiMode,
    appendLog,
    liveSession,
    pushToast,
    refreshLiveWorkspace,
    updateActiveBusiness,
  ]);

  const addCustomer = useCallback(
    (input: {
      nama: string;
      segmen: CustomerSegment;
      alasan: string;
      boleh_dihubungi: boolean;
    }) => {
      if (activeRole !== "sales" && activeRole !== "owner") {
        return {
          ok: false,
          error: "Hanya Tim Sales atau Owner yang dapat menambah pelanggan.",
        };
      }
      const cleanName = input.nama.trim();
      if (!cleanName) return { ok: false, error: "Nama pelanggan wajib diisi." };
      const prevCustomers = structuredClone(activeBusiness.customers);
      const newCustomer: CustomerItem = {
        id: nextId("cust"),
        nama: cleanName,
        segmen: input.segmen,
        alasan: input.alasan.trim() || "Ditambahkan manual di CRM",
        boleh_dihubungi: input.boleh_dihubungi,
      };
      updateActiveBusiness((ws) => ({
        ...ws,
        customers: [newCustomer, ...ws.customers],
      }));
      appendLog("aset", `Menambahkan pelanggan CRM ${cleanName}.`, activeRole);
      pushToast(`Pelanggan ${cleanName} ditambahkan.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, customers: prevCustomers })),
      );
      return { ok: true };
    },
    [activeBusiness.customers, activeRole, appendLog, nextId, pushToast, updateActiveBusiness],
  );

  const importCustomersCsv = useCallback(
    (csvText: string, fileName = "order.csv") => {
      if (activeRole !== "sales" && activeRole !== "owner") {
        return {
          ok: false,
          error: "Hanya Tim Sales atau Owner yang dapat mengimpor CSV order.",
        };
      }
      if (apiMode === "live" && liveSession) {
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "sales"),
        });
        setLiveBusyLabel("Mengimpor CSV order...");
        void client
          .importOrdersCsv(csvText)
          .then(async (res) => {
            await refreshLiveWorkspace(activeBusiness.activeCampaignId);
            pushToast(
              `Impor ${fileName}: ${res.baru} order baru, ${res.diperbarui} diperbarui, ${res.bermasalah.length} bermasalah.`,
            );
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      const parsed = parseOrderCsvText(csvText, fileName);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      const prevCustomers = structuredClone(activeBusiness.customers);
      const prevReport = activeBusiness.lastCsvReport;
      const appended: CustomerItem[] = parsed.customers.map((item) => ({
        ...item,
        id: nextId("cust"),
      }));
      updateActiveBusiness((ws) => ({
        ...ws,
        customers: [...appended, ...ws.customers],
        lastCsvReport: parsed.report ?? null,
      }));
      const promoInfo =
        parsed.report && parsed.report.promoSummary.length > 0
          ? ` (${parsed.report.promoSummary.length} kode promo, ${parsed.report.orderTersimpan} order)`
          : "";
      appendLog(
        "aset",
        `Mengimpor ${fileName}: ${appended.length} pelanggan${promoInfo}.`,
        activeRole,
      );
      pushToast(
        `${parsed.report?.orderTersimpan ?? appended.length} order & ${appended.length} pelanggan diimpor dari CSV.`,
        () =>
          updateActiveBusiness((ws) => ({
            ...ws,
            customers: prevCustomers,
            lastCsvReport: prevReport,
          })),
      );
      return { ok: true, count: appended.length };
    },
    [
      activeBusiness.activeCampaignId,
      activeBusiness.customers,
      activeBusiness.lastCsvReport,
      activeRole,
      apiMode,
      appendLog,
      liveSession,
      nextId,
      pushToast,
      refreshLiveWorkspace,
      updateActiveBusiness,
    ],
  );

  const selectCaptionAsset = useCallback(
    (id: string) => {
      const target = activeBusiness.captionAssets.find((a) => a.id === id);
      if (!target) return;
      updateActiveBusiness((ws) => ({
        ...ws,
        activeCaptionId: target.id,
        captionAsset: target,
      }));
    },
    [activeBusiness.captionAssets, updateActiveBusiness],
  );

  const createCaptionAsset = useCallback(
    (label?: string) => {
      if (activeRole !== "marketing") {
        return { ok: false, error: "Hanya Tim Marketing yang dapat membuat caption baru." };
      }
      const refBrief =
        getApprovedBrief(activeBusiness.briefs) ??
        activeBusiness.briefs[activeBusiness.activeBriefIndex] ??
        activeBusiness.briefs[0] ??
        null;
      const newId = nextId("ast_cap");
      const disc = refBrief?.isi.diskon_persen ?? 0;
      const code = refBrief?.isi.kode_promo ?? "";
      const starterText = label?.trim()
        ? `${label.trim()}: diskon ${disc}%${code ? ` pakai kode ${code}` : ""}.`
        : refBrief?.isi.produk
          ? `Cerita harian ${refBrief.isi.produk}! Diskon ${disc}%${code ? ` dengan kode ${code}` : ""}.`
          : "";
      const forbiddenCsv = getProfileFieldText(activeBusiness.profile, "kata_terlarang");
      const violations = checkAsset({
        jenis: "caption",
        isi: starterText,
        diskonPersen: disc,
        brief: refBrief,
        kataTerlarangCsv: forbiddenCsv,
        enforceApprovedBrief: true,
      });
      const asset: AssetItem = {
        id: newId,
        jenis: "caption",
        brief_id: refBrief?.id ?? "brf_draft",
        brief_versi: refBrief?.versi ?? 1,
        pelanggan: null,
        isi: starterText,
        diskon_persen: disc,
        status: violations.length > 0 ? "ditahan" : "lolos",
        pelanggaran: violations,
      };
      updateActiveBusiness((ws) => ({
        ...ws,
        captionAssets: [...ws.captionAssets, asset],
        activeCaptionId: asset.id,
        captionAsset: asset,
      }));
      appendLog("aset", `Membuat slot caption baru (${newId}).`, activeRole);
      pushToast(`Slot caption baru ditambahkan (${newId}).`);
      return { ok: true };
    },
    [
      activeBusiness.activeBriefIndex,
      activeBusiness.briefs,
      activeBusiness.profile,
      activeRole,
      appendLog,
      nextId,
      pushToast,
      updateActiveBusiness,
    ],
  );

  const selectSalesMessage = useCallback(
    (id: string) => {
      const target = activeBusiness.salesMessages.find((m) => m.id === id);
      if (!target) return;
      updateActiveBusiness((ws) => ({
        ...ws,
        activeSalesMessageId: target.id,
        salesMessage: target,
      }));
    },
    [activeBusiness.salesMessages, updateActiveBusiness],
  );

  const extractProfileFromUrlAction = useCallback(
    (url: string) => {
      if (activeRole !== "owner") {
        return { ok: false, error: "Hanya Owner yang dapat mengekstrak profil dari URL." };
      }
      if (apiMode === "live" && liveSession) {
        const trimmed = url.trim();
        if (!trimmed) {
          return { ok: false, error: "Masukkan URL halaman web HTTPS terlebih dahulu." };
        }
        setLiveProfileExtractError(null);
        setLiveProfileExtractSteps([]);
        setLiveBusyLabel("Membaca halaman web perusahaan...");
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "owner"),
        });
        void (async () => {
          let activeProcessId: string | null = null;
          let streamFailed = false;
          try {
            await client.extractProfileStream(trimmed, (ev) => {
              if (ev.event === "mulai") {
                const payload = parseSseJson<SseMulaiPayload>(ev.data);
                activeProcessId = payload?.proses_id ?? null;
              } else if (ev.event === "langkah") {
                const step = parseSseJson<SseLangkahPayload>(ev.data);
                if (step) {
                  setLiveProfileExtractSteps((prev) => [
                    ...prev.filter((item) => item.urutan !== step.urutan),
                    { urutan: step.urutan, nama: step.nama, ringkasan: step.ringkasan },
                  ].sort((a, b) => a.urutan - b.urutan));
                }
              } else if (ev.event === "gagal") {
                streamFailed = true;
                const fail = parseSseJson<SseGagalPayload>(ev.data);
                const formatted = formatLiveApiError(
                  new FlowkestraApiError(422, {
                    kode: fail?.kode ?? "HALAMAN_TIDAK_TERBACA",
                    pesan: fail?.pesan ?? "Halaman belum bisa dibaca.",
                    rincian: [],
                  }),
                );
                setLiveProfileExtractError(formatted);
                pushToast(formatted.pesan);
              }
            });
            if (!streamFailed) {
              await refreshLiveWorkspace();
              pushToast("Draf profil diekstrak. Periksa kolom bertanda perkiraan AI.");
            }
          } catch (err) {
            if (activeProcessId) {
              const proc = await recoverLiveProcess(liveSession, "owner", activeProcessId);
              if (proc?.langkah?.length) {
                setLiveProfileExtractSteps(mapProcessStepsToUi(proc.langkah));
              }
              if (proc?.galat) {
                const formatted = formatLiveApiError(
                  new FlowkestraApiError(422, {
                    kode: proc.galat.kode,
                    pesan: proc.galat.pesan,
                    rincian: [],
                  }),
                );
                setLiveProfileExtractError(formatted);
                pushToast(formatted.pesan);
                return;
              }
            }
            const formatted = formatLiveApiError(err);
            setLiveProfileExtractError(formatted);
            pushToast(formatted.pesan);
          } finally {
            setLiveBusyLabel(null);
          }
        })();
        return { ok: true };
      }
      const res = extractProfileFromUrl(url);
      if (!res.ok) return { ok: false, error: res.error };
      const prevProfile = structuredClone(activeBusiness.profile);
      const prevProducts = structuredClone(activeBusiness.products);
      updateActiveBusiness((ws) => {
        const nextProducts = res.products ?? ws.products;
        return {
          ...ws,
          products: nextProducts,
          profile: {
            ...ws.profile,
            status: "draf",
            versi: ws.profile.versi + 1,
            diperbarui_oleh: "Ekstraksi URL (draf)",
            url_halaman: res.normalizedUrl,
            bagian: ws.profile.bagian.map((field) => {
              const extracted = res.fields[field.kunci];
              if (!extracted) return field;
              return { ...field, nilai: extracted, sumber: res.sourceLabel };
            }),
          },
        };
      });
      appendLog(
        "profil",
        `Mengekstrak draf profil dari ${res.normalizedUrl} (status dikembalikan ke draf untuk tinjauan Owner).`,
        activeRole,
      );
      pushToast(
        `Draf profil diekstrak dari ${res.normalizedUrl}. Tinjau lalu konfirmasi ulang.`,
        () =>
          updateActiveBusiness((ws) => ({
            ...ws,
            profile: prevProfile,
            products: prevProducts,
          })),
      );
      return { ok: true };
    },
    [activeBusiness.products, activeBusiness.profile, activeRole, apiMode, appendLog, liveSession, pushToast, recoverLiveProcess, refreshLiveWorkspace, updateActiveBusiness],
  );

  const importReachCsv = useCallback(
    (campaignId: string, csvText: string, fileName = "reach.csv") => {
      if (activeRole !== "marketing" && activeRole !== "owner") {
        return {
          ok: false,
          error: "Hanya Tim Marketing atau Owner yang dapat mengimpor CSV reach.",
        };
      }
      if (apiMode === "live" && liveSession) {
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "marketing"),
        });
        setLiveBusyLabel("Mengimpor CSV reach...");
        void client
          .importMetricsCsv(campaignId, csvText)
          .then(async (res) => {
            await refreshLiveWorkspace(campaignId);
            pushToast(
              `Impor ${fileName}: ${res.baru} baris baru, ${res.diperbarui} diperbarui.`,
            );
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      const camp = activeBusiness.campaigns.find((c) => c.id === campaignId);
      if (!camp) return { ok: false, error: "Campaign tidak ditemukan." };
      const refBrief = getApprovedBrief(camp.briefs) ?? camp.briefs[0] ?? null;
      const parsed = parseReachCsvText(csvText, {
        start: refBrief?.isi.tanggal_mulai ?? null,
        end: refBrief?.isi.tanggal_selesai ?? null,
        fileName,
      });
      if (!parsed.ok || !parsed.report) {
        return { ok: false, error: parsed.error ?? "CSV reach tidak dapat dibaca." };
      }
      const prevCampaigns = structuredClone(activeBusiness.campaigns);
      const prevEval = structuredClone(activeBusiness.evaluation);
      const nextTahap = camp.evaluation.tahap.map((stage) => {
        if (stage.tahap !== "TOFU") return stage;
        const targetVal = stage.target > 0 ? stage.target : (refBrief?.isi.target_reach ?? 0);
        const status: EvaluationResponse["tahap"][number]["status"] =
          targetVal <= 0
            ? "belum_bisa_dinilai"
            : parsed.totalReach >= targetVal
              ? "tercapai"
              : "tidak_tercapai";
        return { ...stage, target: targetVal, hasil: parsed.totalReach, status };
      });
      const updatedEval: EvaluationResponse = {
        ...camp.evaluation,
        selesai: true,
        tahap: nextTahap,
        penjelasan: null,
        saran: null,
      };
      updateActiveBusiness((ws) => ({
        ...ws,
        lastReachReport:
          campaignId === ws.activeCampaignId ? (parsed.report ?? null) : ws.lastReachReport,
        evaluation:
          updatedEval.campaign_id === ws.evaluation.campaign_id ? updatedEval : ws.evaluation,
        campaigns: ws.campaigns.map((c) =>
          c.id === campaignId
            ? { ...c, evaluation: updatedEval, lastReachReport: parsed.report ?? null }
            : c,
        ),
      }));
      appendLog(
        "aset",
        `Mengimpor CSV reach ${fileName} pada ${camp.nama} (total periode: ${new Intl.NumberFormat("id-ID").format(parsed.totalReach)}).`,
        activeRole,
        campaignId,
      );
      pushToast(
        `Reach TOFU ${camp.nama} diperbarui (${new Intl.NumberFormat("id-ID").format(parsed.totalReach)}).`,
        () =>
          updateActiveBusiness((ws) => ({
            ...ws,
            campaigns: prevCampaigns,
            evaluation: prevEval,
          })),
      );
      return { ok: true, totalReach: parsed.totalReach };
    },
    [activeBusiness.campaigns, activeBusiness.evaluation, activeRole, apiMode, appendLog, liveSession, pushToast, refreshLiveWorkspace, updateActiveBusiness],
  );

  const recordLinkClick = useCallback(
    (campaignId: string, linkId: string) => {
      const camp = activeBusiness.campaigns.find((c) => c.id === campaignId);
      if (!camp) return;
      const targetLink = camp.links.find((l) => l.id === linkId);
      if (!targetLink) return;
      const nextLinks = camp.links.map((l) =>
        l.id === linkId ? { ...l, kunjungan: (l.kunjungan ?? 0) + 1 } : l,
      );
      const totalClicks = nextLinks.reduce((sum, l) => sum + (l.kunjungan ?? 0), 0);
      const refBrief = getApprovedBrief(camp.briefs) ?? camp.briefs[0] ?? null;
      const nextTahap = camp.evaluation.tahap.map((stage) => {
        if (stage.tahap !== "MOFU") return stage;
        const targetVal = stage.target > 0 ? stage.target : (refBrief?.isi.target_klik_wa ?? 0);
        const status: EvaluationResponse["tahap"][number]["status"] =
          targetVal <= 0
            ? "belum_bisa_dinilai"
            : totalClicks >= targetVal
              ? "tercapai"
              : "tidak_tercapai";
        return { ...stage, target: targetVal, hasil: totalClicks, status };
      });
      const updatedEval: EvaluationResponse = {
        ...camp.evaluation,
        selesai: true,
        tahap: nextTahap,
        penjelasan: null,
        saran: null,
      };
      updateActiveBusiness((ws) => ({
        ...ws,
        links: campaignId === ws.activeCampaignId ? nextLinks : ws.links,
        evaluation:
          updatedEval.campaign_id === ws.evaluation.campaign_id ? updatedEval : ws.evaluation,
        campaigns: ws.campaigns.map((c) =>
          c.id === campaignId ? { ...c, links: nextLinks, evaluation: updatedEval } : c,
        ),
      }));
      appendLog("aset", `Mencatat +1 kunjungan tautan /t/${targetLink.kode}.`, activeRole, campaignId);
      pushToast(`Kunjungan /t/${targetLink.kode} dicatat (total MOFU: ${totalClicks}).`);
    },
    [activeBusiness.campaigns, activeRole, appendLog, pushToast, updateActiveBusiness],
  );

  const selectSalesCustomer = useCallback(
    (customerId: string, options?: { useMaxSalesDiscount?: boolean }) => {
      const customer = activeBusiness.customers.find((c) => c.id === customerId);
      if (!customer) return { ok: false, error: "Pelanggan tidak ditemukan." };
      if (!customer.boleh_dihubungi) {
        return {
          ok: false,
          error: `${customer.nama} tidak mengizinkan dihubungi via WhatsApp.`,
        };
      }
      const brief =
        getApprovedBrief(activeBusiness.briefs) ??
        activeBusiness.briefs[activeBusiness.activeBriefIndex] ??
        activeBusiness.briefs[0] ??
        null;
      const campDisc = brief?.isi.diskon_persen ?? 0;
      const maxSalesDisc =
        brief?.isi.diskon_sales_maks_persen !== null &&
        brief?.isi.diskon_sales_maks_persen !== undefined
          ? Math.min(brief.isi.diskon_sales_maks_persen, brief.hitungan.batas_diskon_persen)
          : campDisc;
      const shouldUseMax =
        options?.useMaxSalesDiscount ?? customer.segmen === "lama_hilang";
      const disc = shouldUseMax ? maxSalesDisc : campDisc;
      const code = brief?.isi.kode_promo ?? "PROMO";
      const product = brief?.isi.produk ?? "produk kami";
      const segNote =
        customer.segmen === "lama_hilang"
          ? ` (penawaran khusus kembali maks ${disc}%)`
          : "";
      const draftText = `Halo ${customer.nama}, ada penawaran khusus ${product} diskon ${disc}%${segNote} dengan kode ${code}. Balas pesan ini jika ingin kami siapkan.`;
      const violations = checkAsset({
        jenis: "pesan",
        isi: draftText,
        diskonPersen: disc,
        brief,
        kataTerlarangCsv: getProfileFieldText(activeBusiness.profile, "kata_terlarang"),
        recipient: { boleh_dihubungi: customer.boleh_dihubungi, segmen: customer.segmen },
        enforceApprovedBrief: true,
      });
      const prevMsg = structuredClone(activeBusiness.salesMessage);
      updateActiveBusiness((ws) => {
        const existingSlot = ws.salesMessages.find(
          (m) => m.pelanggan === customer.nama,
        );
        const msgId = existingSlot?.id ?? nextId("ast_msg");
        const nextMsg: AssetItem = {
          id: msgId,
          jenis: "pesan",
          pelanggan: customer.nama,
          diskon_persen: disc,
          brief_id: brief?.id ?? ws.salesMessage.brief_id,
          brief_versi: brief?.versi ?? 1,
          status: violations.length > 0 ? "ditahan" : "lolos",
          pelanggaran: violations,
          isi: draftText,
        };
        const nextList = existingSlot
          ? ws.salesMessages.map((m) => (m.id === msgId ? nextMsg : m))
          : [...ws.salesMessages, nextMsg];
        return {
          ...ws,
          salesMessage: nextMsg,
          salesMessages: nextList,
          activeSalesMessageId: msgId,
        };
      });
      pushToast(
        `Draf pesan ${customer.nama} disiapkan (${disc}%${shouldUseMax ? ", maks Sales" : ", diskon campaign"}).`,
        () =>
          updateActiveBusiness((ws) => ({ ...ws, salesMessage: prevMsg })),
      );
      return { ok: true };
    },
    [
      activeBusiness.activeBriefIndex,
      activeBusiness.briefs,
      activeBusiness.customers,
      activeBusiness.profile,
      activeBusiness.salesMessage,
      nextId,
      pushToast,
      updateActiveBusiness,
    ],
  );

  const addLink = useCallback(
    (kanal: string, tujuan: "whatsapp" | "halaman", campaignId?: string) => {
      if (activeRole !== "marketing") {
        return {
          ok: false,
          error: "Hanya Tim Marketing yang dapat membuat tautan.",
        };
      }
      if (apiMode === "live" && liveSession) {
        const campId = campaignId ?? activeBusiness.activeCampaignId;
        if (!campId) return { ok: false, error: "Pilih campaign terlebih dahulu." };
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, "marketing"),
        });
        setLiveBusyLabel("Membuat tautan campaign...");
        void client
          .createLink(campId, { kanal, tujuan })
          .then(async () => {
            await refreshLiveWorkspace(campId);
            pushToast(`Tautan ${kanal} dibuat.`);
          })
          .catch((err) => pushToast(formatLiveApiError(err).pesan))
          .finally(() => setLiveBusyLabel(null));
        return { ok: true };
      }
      const targetCamp = campaignId
        ? activeBusiness.campaigns.find((c) => c.id === campaignId)
        : undefined;
      const briefsToCheck = targetCamp?.briefs ?? activeBusiness.briefs;
      if (!getApprovedBrief(briefsToCheck)) {
        return {
          ok: false,
          error:
            "Brief campaign aktif belum disetujui Owner. Setujui brief sebelum membuat tautan campaign.",
        };
      }
      const trimmed = kanal.trim();
      if (!trimmed) return { ok: false, error: "Nama kanal wajib diisi." };
      const slug = trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      if (!slug) return { ok: false, error: "Nama kanal tidak valid." };
      if (!guardRef.current.tryAcquire(`add-link:${activeBusiness.id}:${campaignId ?? "act"}:${slug}`)) {
        return { ok: true };
      }
      const prevLinks = structuredClone(targetCamp?.links ?? activeBusiness.links);
      const id = nextId("lnk");
      const newLink: CampaignLinkItem = {
        id,
        kode: `glow-${slug}`,
        kanal: trimmed,
        tujuan,
        kunjungan: null,
      };
      const resolvedCampId = targetCamp?.id ?? activeBusiness.activeCampaignId;
      updateActiveBusiness((ws) => ({
        ...ws,
        links: resolvedCampId === ws.activeCampaignId ? [...ws.links, newLink] : ws.links,
        campaigns: ws.campaigns.map((c) =>
          c.id === resolvedCampId ? { ...c, links: [...c.links, newLink] } : c,
        ),
      }));
      appendLog("aset", `Membuat tautan campaign untuk ${trimmed}.`, activeRole, resolvedCampId);
      pushToast(`Tautan /t/glow-${slug} dibuat.`, () =>
        updateActiveBusiness((ws) => ({
          ...ws,
          links: resolvedCampId === ws.activeCampaignId ? prevLinks : ws.links,
          campaigns: ws.campaigns.map((c) =>
            c.id === resolvedCampId ? { ...c, links: prevLinks } : c,
          ),
        })),
      );
      return { ok: true };
    },
    [
      activeBusiness.activeCampaignId,
      activeBusiness.briefs,
      activeBusiness.campaigns,
      activeBusiness.id,
      activeBusiness.links,
      activeRole,
      apiMode,
      appendLog,
      liveSession,
      nextId,
      pushToast,
      refreshLiveWorkspace,
      updateActiveBusiness,
    ],
  );

  const deleteLink = useCallback(
    (id: string, campaignId?: string) => {
      if (activeRole !== "marketing" && activeRole !== "owner") return;
      const resolvedCampId = campaignId ?? activeBusiness.activeCampaignId;
      const targetCamp = activeBusiness.campaigns.find((c) => c.id === resolvedCampId);
      const sourceLinks = targetCamp?.links ?? activeBusiness.links;
      const target = sourceLinks.find((l) => l.id === id);
      if (!target) return;
      const prevLinks = structuredClone(sourceLinks);
      const nextLinks = sourceLinks.filter((l) => l.id !== id);
      updateActiveBusiness((ws) => ({
        ...ws,
        links: resolvedCampId === ws.activeCampaignId ? nextLinks : ws.links,
        campaigns: ws.campaigns.map((c) =>
          c.id === resolvedCampId ? { ...c, links: nextLinks } : c,
        ),
      }));
      pushToast(`Tautan /t/${target.kode} dihapus.`, () =>
        updateActiveBusiness((ws) => ({
          ...ws,
          links: resolvedCampId === ws.activeCampaignId ? prevLinks : ws.links,
          campaigns: ws.campaigns.map((c) =>
            c.id === resolvedCampId ? { ...c, links: prevLinks } : c,
          ),
        })),
      );
    },
    [
      activeBusiness.activeCampaignId,
      activeBusiness.campaigns,
      activeBusiness.links,
      activeRole,
      pushToast,
      updateActiveBusiness,
    ],
  );

  const generateEvaluationSummary = useCallback(
    (campaignId?: string): { ok: boolean; error?: string } => {
      if (apiMode === "live" && liveSession) {
        const campId = campaignId ?? activeBusiness.activeCampaignId;
        if (!campId) return { ok: false, error: "Pilih campaign terlebih dahulu." };
        const client = createFlowkestraClient({
          baseUrl: liveSession.baseUrl,
          token: getRoleToken(liveSession, activeRole),
        });
        setLiveBusyLabel("Menyusun penjelasan evaluasi...");
        void (async () => {
          try {
            await client.explainEvaluationStream(campId, (ev) => {
              if (ev.event === "gagal") {
                const fail = parseSseJson<SseGagalPayload>(ev.data);
                pushToast(fail?.pesan ?? "Gagal menyusun penjelasan evaluasi.");
              }
            });
            await refreshLiveWorkspace(campId);
            pushToast("Penjelasan evaluasi diperbarui.");
          } catch (err) {
            pushToast(formatLiveApiError(err).pesan);
          } finally {
            setLiveBusyLabel(null);
          }
        })();
        return { ok: true };
      }
      const targetCamp = campaignId
        ? activeBusiness.campaigns.find((c) => c.id === campaignId)
        : undefined;
      const targetEval = targetCamp?.evaluation ?? activeBusiness.evaluation;
      const hasAnyData = targetEval.tahap.some((t) => t.hasil !== null);
      if (!hasAnyData) {
        return {
          ok: false,
          error:
            "Belum ada angka reach, klik WA, atau order pada campaign ini. Impor CSV reach/order terlebih dahulu.",
        };
      }
      if (!guardRef.current.tryAcquire(`eval-summary:${activeBusiness.id}:${targetEval.campaign_id}`)) {
        return { ok: true };
      }
      const prevEval = structuredClone(activeBusiness.evaluation);
      const prevCampaigns = structuredClone(activeBusiness.campaigns);
      const fmt = (n: number | null | undefined) =>
        n === null || n === undefined ? "belum ada data" : new Intl.NumberFormat("id-ID").format(n);
      const tofuStage = targetEval.tahap.find((t) => t.tahap === "TOFU");
      const mofuStage = targetEval.tahap.find((t) => t.tahap === "MOFU");
      const bofuStage = targetEval.tahap.find((t) => t.tahap === "BOFU");
      const summaryText = `Jangkauan TOFU ${fmt(tofuStage?.hasil)} dari target ${fmt(tofuStage?.target)} (${
        tofuStage?.status === "tercapai"
          ? "tercapai"
          : tofuStage?.status === "tidak_tercapai"
            ? "belum tercapai"
            : "belum bisa dinilai"
      }), klik WA MOFU ${fmt(mofuStage?.hasil)}/${fmt(mofuStage?.target)}, dan pesanan BOFU ${fmt(bofuStage?.hasil)}/${fmt(bofuStage?.target)} dengan omzet Rp${new Intl.NumberFormat("id-ID").format(targetEval.omzet)}.`;

      const saranParts: string[] = [];
      if (tofuStage?.status === "tidak_tercapai") {
        saranParts.push(
          "Perluas jangkauan TOFU dengan variasi hook video pendek, uji waktu unggah baru, dan tambah kanal distribusi organik.",
        );
      }
      if (mofuStage?.status === "tidak_tercapai") {
        saranParts.push(
          "Perjelas ajakan klik WhatsApp di caption dan tautkan langsung ke /t/kode per kanal.",
        );
      }
      if (bofuStage?.status === "tidak_tercapai") {
        saranParts.push(
          "Tinjau ulang kecepatan balasan Sales dan pastikan kode promo serta harga promo terlihat jelas pada pesan follow-up.",
        );
      }
      if (
        mofuStage?.status === "tercapai" &&
        bofuStage?.status === "tercapai"
      ) {
        saranParts.push(
          "Pertahankan struktur penawaran MOFU dan skrip penutupan BOFU karena rasio klik ke pesanan sudah melampaui target.",
        );
      }
      if (saranParts.length === 0) {
        saranParts.push(
          "Impor hasil reach konten dan CSV order berkode promo terlebih dahulu agar evaluasi dapat memberi rekomendasi yang terukur.",
        );
      }
      const nextEval: EvaluationResponse = {
        ...targetEval,
        penjelasan: summaryText,
        saran: saranParts.join(" "),
      };

      updateActiveBusiness((ws) => ({
        ...ws,
        evaluation:
          targetEval.campaign_id === ws.evaluation.campaign_id ? nextEval : ws.evaluation,
        campaigns: ws.campaigns.map((c) =>
          c.evaluation.campaign_id === targetEval.campaign_id
            ? { ...c, evaluation: nextEval }
            : c,
        ),
      }));
      setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
      appendLog(
        "sistem",
        `Menyusun penjelasan & saran evaluasi ${targetCamp?.nama ?? activeBusiness.nama}.`,
        activeRole,
      );
      pushToast("Ringkasan & saran evaluasi dibuat.", () =>
        updateActiveBusiness((ws) => ({
          ...ws,
          evaluation: prevEval,
          campaigns: prevCampaigns,
        })),
      );
      return { ok: true };
    },
    [
      activeBusiness.activeCampaignId,
      activeBusiness.campaigns,
      activeBusiness.evaluation,
      activeBusiness.id,
      activeBusiness.nama,
      activeRole,
      apiMode,
      appendLog,
      liveSession,
      pushToast,
      refreshLiveWorkspace,
      updateActiveBusiness,
    ],
  );

  const setActiveAgentId = useCallback(
    (id: string) => {
      updateActiveBusiness((ws) => ({ ...ws, activeAgentId: id }));
    },
    [updateActiveBusiness],
  );

  const createSubAgent = useCallback(
    (input: {
      nama: string;
      peranSasaran: Role | "semua";
      ringkasan: string;
      aturan: string;
      langsungPakai?: boolean;
    }) => {
      const nama = input.nama.trim();
      const aturan = input.aturan.trim();
      if (!nama) return { ok: false, error: "Nama sub-agent wajib diisi." };
      if (!aturan) return { ok: false, error: "Aturan kerja sub-agent wajib diisi." };
      if (
        !guardRef.current.tryAcquire(
          `subagent-create:${activeBusiness.id}:${nama}`,
        )
      ) {
        return { ok: true };
      }
      const prevAgents = structuredClone(activeBusiness.subAgents);
      const prevActive = activeBusiness.activeAgentId;
      const id = nextId("agent");
      updateActiveBusiness((ws) => ({
        ...ws,
        subAgents: [
          ...ws.subAgents,
          {
            id,
            nama,
            peranSasaran: input.peranSasaran,
            ringkasan: input.ringkasan.trim() || `Asisten khusus untuk ${nama}.`,
            aturan,
          },
        ],
        activeAgentId: input.langsungPakai ? id : ws.activeAgentId,
      }));
      appendLog("subagent", `Membuat sub-agent ${nama}.`, activeRole);
      pushToast(`Sub-agent ${nama} aktif.`, () =>
        updateActiveBusiness((ws) => ({
          ...ws,
          subAgents: prevAgents,
          activeAgentId: prevActive,
        })),
      );
      return { ok: true };
    },
    [activeBusiness.activeAgentId, activeBusiness.id, activeBusiness.subAgents, activeRole, appendLog, nextId, pushToast, updateActiveBusiness],
  );

  const updateSubAgent = useCallback(
    (
      id: string,
      patch: {
        nama: string;
        peranSasaran: Role | "semua";
        ringkasan: string;
        aturan: string;
      },
    ) => {
      const cleanName = patch.nama.trim();
      const cleanRules = patch.aturan.trim();
      if (!cleanName) return { ok: false, error: "Nama sub-agent wajib diisi." };
      if (!cleanRules) {
        return { ok: false, error: "Aturan kerja sub-agent wajib diisi." };
      }
      const prevAgents = structuredClone(activeBusiness.subAgents);
      updateActiveBusiness((ws) => ({
        ...ws,
        subAgents: ws.subAgents.map((agent) =>
          agent.id === id
            ? {
                ...agent,
                nama: cleanName,
                peranSasaran: patch.peranSasaran,
                ringkasan: patch.ringkasan.trim() || agent.ringkasan,
                aturan: cleanRules,
              }
            : agent,
        ),
      }));
      appendLog("subagent", `Memperbarui sub-agent ${cleanName}.`, activeRole);
      pushToast(`Sub-agent ${cleanName} diperbarui.`, () =>
        updateActiveBusiness((ws) => ({ ...ws, subAgents: prevAgents })),
      );
      return { ok: true };
    },
    [activeBusiness.subAgents, activeRole, appendLog, pushToast, updateActiveBusiness],
  );

  const deleteSubAgent = useCallback(
    (id: string) => {
      const target = activeBusiness.subAgents.find((a) => a.id === id);
      if (!target) return { ok: false, error: "Sub-agent tidak ditemukan." };
      if (target.bawaan) {
        return { ok: false, error: "Flowkestra Utama tidak bisa dihapus." };
      }
      const prevAgents = structuredClone(activeBusiness.subAgents);
      const prevActive = activeBusiness.activeAgentId;
      updateActiveBusiness((ws) => ({
        ...ws,
        subAgents: ws.subAgents.filter((a) => a.id !== id),
        activeAgentId:
          ws.activeAgentId === id ? "agent_utama" : ws.activeAgentId,
      }));
      appendLog("subagent", `Menghapus sub-agent ${target.nama}.`, activeRole);
      pushToast(`Sub-agent ${target.nama} dihapus.`, () =>
        updateActiveBusiness((ws) => ({
          ...ws,
          subAgents: prevAgents,
          activeAgentId: prevActive,
        })),
      );
      return { ok: true };
    },
    [activeBusiness.activeAgentId, activeBusiness.subAgents, activeRole, appendLog, pushToast, updateActiveBusiness],
  );

  const sendMeetingMessage = useCallback(
    (teks: string) => {
      const trimmed = teks.trim();
      if (!trimmed) return;
      if (
        !guardRef.current.tryAcquire(
          `meeting:${activeBusiness.id}:${activeRole}:${trimmed}`,
        )
      ) {
        return;
      }
      const id = nextId("mt");
      updateActiveBusiness((ws) => ({
        ...ws,
        meetingMessages: [
          ...ws.meetingMessages,
          {
            id,
            pelaku: ROLE_META[activeRole].label,
            peran: activeRole,
            teks: trimmed,
            waktu: formatAuditTimestamp(),
          },
        ],
      }));
      appendLog("meeting", "Mengirim pesan di rapat tim.", activeRole);
    },
    [activeBusiness.id, activeRole, appendLog, nextId, updateActiveBusiness],
  );

  const updateMeetingNotes = useCallback(
    (teks: string, by: "pengguna" | "ai" = "pengguna") => {
      updateActiveBusiness((ws) => ({ ...ws, meetingNotes: teks }));
      if (by === "ai") appendLog("meeting", "AI merangkum notulen rapat.", activeRole);
    },
    [activeRole, appendLog, updateActiveBusiness],
  );

  const updateFinanceNote = useCallback(
    (patch: Partial<FinanceNote>) => {
      updateActiveBusiness((ws) => ({
        ...ws,
        financeNote: { ...ws.financeNote, ...patch },
      }));
      appendLog("finance", "Memperbarui catatan tinjauan Finance.", activeRole);
    },
    [activeRole, appendLog, updateActiveBusiness],
  );

  const runCopilotPrompt = useCallback(
    (
      route: string,
      prompt: string,
      attachments?: {
        gambar?: CopilotImageAttachment[];
        suara?: CopilotAudioAttachment;
      },
    ) => {
      const trimmed = prompt.trim();
      const hasImages = Boolean(attachments?.gambar && attachments.gambar.length > 0);
      const hasAudio = Boolean(attachments?.suara);
      if (!trimmed && !hasImages && !hasAudio) return;

      const mediaKey = [
        ...(attachments?.gambar?.map((g) => g.id) ?? []),
        attachments?.suara?.id ?? "",
      ].join(",");
      if (
        !guardRef.current.tryAcquire(
          `copilot:${activeBusiness.id}:${route}:${trimmed}:${mediaKey}`,
        )
      ) {
        return;
      }

      const spokenText = attachments?.suara?.transkrip?.trim() ?? "";
      const effectivePrompt = trimmed || spokenText;
      const lower = effectivePrompt.toLowerCase();
      const agent =
        activeBusiness.subAgents.find(
          (a) => a.id === activeBusiness.activeAgentId,
        ) ?? activeBusiness.subAgents[0];
      const contextLabel = getRouteContextLabel(route, activeStrategyStage);

      const userDisplayText =
        trimmed ||
        (hasAudio && hasImages
          ? `Mengirim pesan suara (${formatDurationSeconds(attachments!.suara!.durasiDetik)}) dan ${attachments!.gambar!.length} gambar`
          : hasAudio
            ? `Mengirim pesan suara (${formatDurationSeconds(attachments!.suara!.durasiDetik)})`
            : `Mengirim ${attachments!.gambar!.length} gambar untuk ditinjau`);

      const userEntry: CopilotMessage = {
        id: nextId("cp"),
        pengirim: "pengguna",
        agentNama: agent.nama,
        konteksRoute: route,
        teks: userDisplayText,
        gambar: attachments?.gambar,
        suara: attachments?.suara,
        waktu: formatAuditTimestamp(),
      };

      const forbidden =
        /\b(setujui|approve|acc|kirim whatsapp|kirim wa|unggah otomatis|publish otomatis|posting otomatis)\b/.test(
          lower,
        );
      if (forbidden) {
        const denyEntry: CopilotMessage = {
          id: nextId("cp"),
          pengirim: "ai",
          agentNama: agent.nama,
          konteksRoute: route,
          teks: "Saya tidak dapat menyetujui brief, mengirim WhatsApp, atau mengunggah konten otomatis. Semua keputusan akhir tetap Anda lakukan lewat tombol di kanvas.",
          langkahTool: [
            `Membaca konteks ${contextLabel}`,
            "Menolak eksekusi otomatis (wajib manusia)",
          ],
          waktu: formatAuditTimestamp(),
        };
        updateActiveBusiness((ws) => ({
          ...ws,
          copilotMessages: [...ws.copilotMessages, userEntry, denyEntry],
        }));
        return;
      }

      const currentBrief =
        activeBusiness.briefs[activeBusiness.activeBriefIndex] ??
        activeBusiness.briefs[0];
      let replyText = "";
      const ragHits = searchRagSnippets(
        effectivePrompt,
        activeBusiness.ragDocuments,
        activeBusiness.ragSettings,
      );
      let steps: string[] = [
        `Membaca memori ${activeBusiness.nama}`,
        `Aturan: ${agent.nama}`,
        ...(activeBusiness.ragSettings.aktif && ragHits.length > 0
          ? [
              `RAG (${activeBusiness.ragSettings.modeRetrieval}, top-${activeBusiness.ragSettings.topK}): menarik ${ragHits.length} sumber (${ragHits.map((h) => h.judul).join(", ")})`,
            ]
          : []),
      ];
      if (hasImages && attachments?.gambar) {
        steps = [
          ...steps,
          `Menerima ${attachments.gambar.length} lampiran gambar (${attachments.gambar.map((g) => g.nama).join(", ")})`,
        ];
      }
      if (hasAudio && attachments?.suara) {
        steps = [
          ...steps,
          `Menerima pesan suara (${formatDurationSeconds(attachments.suara.durasiDetik)})`,
        ];
      }

      if (route === "/" && !hasImages && (!hasAudio || Boolean(spokenText))) {
        const prevNote = dashboardAiNote;
        const rangeLabels: Record<DashboardRangeKey, string> = {
          "1d": "1 Hari (Hari ini)",
          "7d": "7 Hari (Minggu aktif)",
          "30d": "30 Hari (Evaluasi terakhir)",
          "1y": "1 Tahun (Akumulasi tercatat)",
        };
        const openTasksCount = activeBusiness.tasks.filter((t) => !t.selesai).length;
        const readyFollowUp = activeBusiness.customers.filter(
          (c) => c.segmen === "waktunya_beli",
        ).length;
        const note = `Ringkasan ${agent.nama} (${activeBusiness.nama}, ${rangeLabels[dashboardRange]}): Brief aktif ${currentBrief?.isi.nama_campaign ?? "-"} (promo Rp${new Intl.NumberFormat("id-ID").format(currentBrief?.hitungan.harga_promo ?? 0)}), omzet tercatat Rp${new Intl.NumberFormat("id-ID").format(activeBusiness.evaluation.omzet)}, ${readyFollowUp} pelanggan siap follow-up, dan ${openTasksCount} tugas tim terbuka.`;
        setDashboardAiNote(note);
        steps = [...steps, `Menganalisis data ${rangeLabels[dashboardRange]}`];
        replyText = note;
        appendLog(
          "sistem",
          `Menjalankan analisis AI dashboard (${rangeLabels[dashboardRange]}).`,
          activeRole,
        );
        pushToast("Analisis AI dashboard diperbarui.", () =>
          setDashboardAiNote(prevNote),
        );
      } else if (
        route.startsWith("/strategi") &&
        !hasImages &&
        (!hasAudio || Boolean(spokenText))
      ) {
        const snapshot = structuredClone(activeBusiness.strategyBlocks);
        const plan = buildAgenticStrategyAction({
          prompt: effectivePrompt,
          activeStage: activeStrategyStage,
          blocks: activeBusiness.strategyBlocks,
          businessName: activeBusiness.nama,
          brief: currentBrief,
          evaluation: activeBusiness.evaluation,
          agentName: agent.nama,
          agentRules: agent.aturan,
        });

        setActiveStrategyStage(plan.targetStage);

        if (plan.operation === "add" && plan.newBlock) {
          const createdId = addStrategyBlock(
            plan.targetStage,
            plan.newBlock.kerangka,
            plan.newBlock.judul,
            plan.newBlock.isi,
            "ai",
          );
          setLastAiEditedBlockId(createdId);
        } else if (plan.targetBlockId && plan.updatedContent) {
          updateStrategyBlock(plan.targetBlockId, plan.updatedContent, "ai");
          setLastAiEditedBlockId(plan.targetBlockId);
        }

        const stageLabel = STRATEGY_STAGE_META[plan.targetStage].judul;
        steps = [...steps, ...plan.steps];
        replyText = plan.replyText;
        pushToast(`Kanvas ${stageLabel} diperbarui AI.`, () =>
          updateActiveBusiness((ws) => ({ ...ws, strategyBlocks: snapshot })),
        );
      } else if (
        route.startsWith("/profil") &&
        !hasImages &&
        (!hasAudio || Boolean(spokenText))
      ) {
        if (lower.includes("setup")) {
          setOnboardingOpen(true);
          steps = [...steps, "Membuka panduan setup bisnis"];
          replyText = "Panduan setup bisnis dibuka.";
        } else {
          const prevProfile = structuredClone(activeBusiness.profile);
          updateActiveBusiness((ws) => ({
            ...ws,
            profile: {
              ...ws.profile,
              versi: ws.profile.versi + 1,
              diperbarui_oleh: `${agent.nama} (draf)`,
              bagian: ws.profile.bagian.map((item) => {
                if (!item.nilai.startsWith("Belum diisi")) return item;
                if (item.kunci === "gaya_bahasa") {
                  return {
                    ...item,
                    nilai: "Ramah, ringkas, dan fokus manfaat utama produk",
                    sumber: `Draf AI (${agent.nama})`,
                  };
                }
                if (item.kunci === "manfaat_boleh_diklaim") {
                  return {
                    ...item,
                    nilai: `Membantu kebutuhan harian sesuai katalog ${ws.nama}`,
                    sumber: `Draf AI (${agent.nama})`,
                  };
                }
                if (item.kunci === "kata_terlarang") {
                  return {
                    ...item,
                    nilai: "klaim instan berlebihan, pasti sembuh, tanpa bukti",
                    sumber: `Draf AI (${agent.nama})`,
                  };
                }
                return item;
              }),
            },
          }));
          appendLog("profil", `Melengkapi draf profil dengan ${agent.nama}.`, activeRole);
          steps = [...steps, "Mengisi kolom profil deskriptif yang kosong"];
          replyText =
            "Gaya bahasa, manfaat boleh diklaim, dan kata terlarang dilengkapi sebagai draf.";
          pushToast("Draf profil dilengkapi AI.", () =>
            updateActiveBusiness((ws) => ({ ...ws, profile: prevProfile })),
          );
        }
      } else if (route.startsWith("/brief")) {
        if (!currentBrief) {
          replyText = "Belum ada brief aktif. Klik Buat campaign baru di halaman Brief.";
        } else if (!isBriefEditable(currentBrief.status)) {
          replyText = `Brief v${currentBrief.versi} berstatus "${currentBrief.status}" dan terkunci. Klik Buat versi baru untuk menyuntingnya.`;
        } else if (activeRole !== "kreatif") {
          replyText = `Peran aktif Anda ${ROLE_META[activeRole].label}. Pindah ke Tim Kreatif untuk menyusun atau mengubah draf brief.`;
        } else if (hasImages && !spokenText) {
          replyText = `${agent.nama} mencatat lampiran gambar sebagai referensi brief ${activeBusiness.nama}.`;
        } else {
          const parsed = parseBriefChatMessage({
            text: effectivePrompt,
            brief: currentBrief,
            products: activeBusiness.products,
            companyDiscountCap: readCompanyDiscountCap(activeBusiness.profile),
            companyName: activeBusiness.nama,
          });
          if (parsed.streamSteps) {
            setStreamSteps(parsed.streamSteps);
            steps = [...steps, ...parsed.streamSteps.map((s) => s.ringkasan)];
          }
          const prevBriefs = structuredClone(activeBusiness.briefs);
          updateActiveBusiness((ws) => ({
            ...ws,
            briefs: ws.briefs.map((b, idx) =>
              idx === ws.activeBriefIndex ? parsed.updatedBrief : b,
            ),
            researchFindings: parsed.researchFindings ?? ws.researchFindings,
            campaigns: ws.campaigns.map((c) =>
              c.id === ws.activeCampaignId
                ? {
                    ...c,
                    nama: parsed.updatedBrief.isi.nama_campaign ?? c.nama,
                    streamSteps: parsed.streamSteps ?? c.streamSteps,
                  }
                : c,
            ),
          }));
          if (parsed.changedFields.length > 0) {
            appendLog(
              "brief",
              `Memperbarui brief v${currentBrief.versi} lewat Asisten AI (${parsed.changedFields.length} kolom).`,
              activeRole,
            );
            pushToast("Draf brief diperbarui AI.", () =>
              updateActiveBusiness((ws) => ({ ...ws, briefs: prevBriefs })),
            );
          }
          replyText = parsed.replyText;
        }
      } else if (
        route.startsWith("/persetujuan") &&
        !hasImages &&
        (!hasAudio || Boolean(spokenText))
      ) {
        const prevNote = briefAiFeasibility;
        const summary = `Ringkasan kelayakan (${agent.nama}): Brief ${
          currentBrief?.isi.nama_campaign ?? "aktif"
        } v${currentBrief?.versi ?? 1} memakai diskon ${currentBrief?.isi.diskon_persen ?? 0}% (maks. Sales ${
          currentBrief?.isi.diskon_sales_maks_persen ?? 0
        }% vs batas ${currentBrief?.hitungan.batas_diskon_persen ?? 15}%). ${
          currentBrief && currentBrief.hitungan.bagian_kosong.length > 0
            ? `Belum lengkap: ${currentBrief.hitungan.bagian_kosong.join(", ")}.`
            : "Seluruh kolom wajib lengkap dan siap diputuskan Owner."
        }`;
        setBriefAiFeasibility(summary);
        steps = [...steps, "Memeriksa kelengkapan & batas diskon brief"];
        replyText = summary;
        pushToast("Ringkasan kelayakan brief disusun AI.", () =>
          setBriefAiFeasibility(prevNote),
        );
      } else if (
        route.startsWith("/tugas") &&
        !hasImages &&
        (!hasAudio || Boolean(spokenText))
      ) {
        const targetRole: "marketing" | "sales" =
          activeRole === "sales" ? "sales" : "marketing";
        const prevChat = structuredClone(activeBusiness.roleChat);
        const promoCode = currentBrief?.isi.kode_promo ?? "PROMO";
        const discount = currentBrief?.isi.diskon_persen ?? 10;
        const advice =
          targetRole === "marketing"
            ? `Prioritas Marketing (${activeBusiness.nama}): pastikan caption memakai diskon ${discount}% dan kode ${promoCode}, lalu siapkan tautan tracking.`
            : `Prioritas Sales (${activeBusiness.nama}): sapa pelanggan berizin aktif dengan diskon ${discount}% (${promoCode}) dan tunggu persetujuan sebelum kirim.`;
        const msgId = nextId("ai_tgs");
        updateActiveBusiness((ws) => ({
          ...ws,
          roleChat: {
            ...ws.roleChat,
            [targetRole]: [
              ...ws.roleChat[targetRole],
              {
                id: msgId,
                pengirim: "ai",
                nama: agent.nama,
                teks: advice,
                waktu: formatAuditTimestamp(),
              },
            ],
          },
        }));
        steps = [...steps, `Menambahkan prioritas ${ROLE_META[targetRole].label}`];
        replyText = advice;
        pushToast(`Prioritas ${ROLE_META[targetRole].label} ditambahkan AI.`, () =>
          updateActiveBusiness((ws) => ({ ...ws, roleChat: prevChat })),
        );
      } else if (route.startsWith("/caption")) {
        if (activeRole !== "marketing") {
          replyText = `Peran aktif Anda ${ROLE_META[activeRole].label}. Pindah ke Tim Marketing untuk mengubah caption.`;
        } else {
          const snapshot = structuredClone(activeBusiness.captionAsset);
          const refBrief = getApprovedBrief(activeBusiness.briefs) ?? currentBrief;
          const discount = refBrief?.isi.diskon_persen ?? 10;
          const code = refBrief?.isi.kode_promo ?? "GLOW10";
          updateCaption(
            `Diskon ${discount}% khusus minggu ini! Pakai kode ${code}`,
            discount,
          );
          steps = [...steps, `Menyesuaikan diskon ke ${discount}%`, "Memeriksa ulang aturan P-01 sampai P-08"];
          replyText =
            refBrief?.status === "disetujui"
              ? `Draf caption ${activeBusiness.nama} diperbaiki ke diskon ${discount}% (${code}) dan diperiksa ulang.`
              : `Draf caption diperbaiki ke ${discount}% (${code}), tetapi masih ditahan (P-08) sampai Owner menyetujui brief.`;
          pushToast("Caption diperbaiki AI.", () =>
            updateActiveBusiness((ws) => ({ ...ws, captionAsset: snapshot })),
          );
        }
      } else if (
        route.startsWith("/penjualan") &&
        !hasImages &&
        (!hasAudio || Boolean(spokenText))
      ) {
        if (activeRole !== "sales") {
          replyText = `Peran aktif Anda ${ROLE_META[activeRole].label}. Hanya Tim Sales yang dapat menyusun ulang pesan WhatsApp.`;
        } else {
          const prevMsg = structuredClone(activeBusiness.salesMessage);
          const refBrief = getApprovedBrief(activeBusiness.briefs) ?? currentBrief;
          const discount = refBrief?.isi.diskon_persen ?? 10;
          const code = refBrief?.isi.kode_promo ?? "GLOW10";
          const promoPrice = new Intl.NumberFormat("id-ID").format(
            refBrief?.hitungan.harga_promo ?? 116100,
          );
          const newText = `Halo ${activeBusiness.salesMessage.pelanggan ?? "pelanggan"}, ada promo ${activeBusiness.nama} diskon ${discount}% (kode ${code}, Rp${promoPrice}). Kabari kalau mau dibantu pesan ulang ya.`;
          const recipient = activeBusiness.customers.find(
            (c) => c.nama === activeBusiness.salesMessage.pelanggan,
          );
          const violations = checkAsset({
            jenis: "pesan",
            isi: newText,
            diskonPersen: discount,
            brief: refBrief ?? null,
            kataTerlarangCsv: getProfileFieldText(activeBusiness.profile, "kata_terlarang"),
            recipient: recipient
              ? { boleh_dihubungi: recipient.boleh_dihubungi, segmen: recipient.segmen }
              : undefined,
            enforceApprovedBrief: true,
          });
          updateActiveBusiness((ws) => ({
            ...ws,
            salesMessage: {
              ...ws.salesMessage,
              isi: newText,
              diskon_persen: discount,
              status: violations.length > 0 ? "ditahan" : "lolos",
              pelanggaran: violations,
            },
          }));
          appendLog(
            "aset",
            violations.length > 0
              ? `Menyusun ulang draf WhatsApp dengan ${agent.nama} (ditahan: ${violations.map((v) => v.aturan).join(", ")}).`
              : `Menyusun ulang draf WhatsApp dengan ${agent.nama}; status kembali ke lolos pemeriksaan.`,
            activeRole,
          );
          steps = [...steps, `Menyusun ulang draf WhatsApp (${discount}%, ${code})`, "Memeriksa ulang aturan P-01 sampai P-08"];
          replyText =
            violations.length > 0
              ? `Draf pesan diperbarui namun ditahan (${[...new Set(violations.map((v) => v.aturan))].join(", ")}).`
              : `Draf pesan diperbarui dan status dikembalikan ke lolos pemeriksaan. Setujui ulang sebelum membuka WhatsApp.`;
          pushToast("Draf pesan diperbarui (wajib disetujui ulang).", () =>
            updateActiveBusiness((ws) => ({ ...ws, salesMessage: prevMsg })),
          );
        }
      } else if (route.startsWith("/meeting")) {
        if (lower.includes("agenda")) {
          const prevMsgs = structuredClone(activeBusiness.meetingMessages);
          const id = nextId("mt_ai");
          updateActiveBusiness((ws) => ({
            ...ws,
            meetingMessages: [
              ...ws.meetingMessages,
              {
                id,
                pelaku: agent.nama,
                peran: "ai",
                teks: `Agenda usulan AI (${ws.nama}): (1) Finalisasi anggaran brief, (2) Pastikan materi mematuhi aturan promo, (3) Tinjau target reach.`,
                waktu: formatAuditTimestamp(),
              },
            ],
          }));
          steps = [...steps, "Menambahkan usulan agenda ke chat rapat"];
          replyText = "Agenda rapat ditambahkan AI.";
          pushToast("Agenda rapat ditambahkan AI.", () =>
            updateActiveBusiness((ws) => ({ ...ws, meetingMessages: prevMsgs })),
          );
        } else {
          const snapshot = activeBusiness.meetingNotes;
          const participants = [
            ...new Set(activeBusiness.meetingMessages.map((m) => m.pelaku)),
          ].join(", ");
          const points = activeBusiness.meetingMessages
            .slice(-4)
            .map((m, i) => `${i + 1}. ${m.pelaku}: ${m.teks}`)
            .join("\n");
          updateMeetingNotes(
            `Ringkasan ${agent.nama} (${activeBusiness.nama})\nPeserta: ${participants}\n\n${points}`,
            "ai",
          );
          steps = [
            ...steps,
            `Merangkum ${activeBusiness.meetingMessages.length} pesan ke notulen`,
          ];
          replyText = "Notulen rapat sudah diperbarui di kanvas tengah.";
          pushToast("Notulen rapat diperbarui AI.", () =>
            updateMeetingNotes(snapshot, "pengguna"),
          );
        }
      } else if (route.startsWith("/finance")) {
        const snapshot = structuredClone(activeBusiness.financeNote);
        const budgetValue = currentBrief?.isi.anggaran_rupiah ?? null;
        updateFinanceNote({
          catatanAnggaran: `Tinjauan ${agent.nama} (${activeBusiness.nama}): Anggaran brief ${
            budgetValue ? `Rp${new Intl.NumberFormat("id-ID").format(budgetValue)}` : "belum diisi"
          }. Omzet evaluasi Rp${new Intl.NumberFormat("id-ID").format(activeBusiness.evaluation.omzet)}.`,
        });
        steps = [...steps, "Menulis tinjauan anggaran ke kanvas Finance"];
        replyText = `Catatan Finance ${activeBusiness.nama} diperbarui.`;
        pushToast("Catatan Finance diperbarui AI.", () =>
          updateFinanceNote(snapshot),
        );
      } else if (route.startsWith("/evaluasi")) {
        if (lower.includes("kanal") || lower.includes("tautan")) {
          if (activeRole === "marketing") {
            const res = addLink("Instagram Story", "whatsapp");
            steps = [...steps, "Menambahkan usulan tautan Instagram Story"];
            replyText = res.ok
              ? "Tautan tracking /t/glow-instagram-story ditambahkan ke daftar MOFU."
              : (res.error ?? "Tautan gagal ditambahkan.");
          } else {
            steps = [...steps, "Membaca daftar tautan MOFU aktif"];
            replyText =
              "Sarankan Tim Marketing menambah tautan pelacakan untuk Instagram Story dan WhatsApp Broadcast.";
          }
        } else {
          generateEvaluationSummary();
          steps = [...steps, "Menulis penjelasan evaluasi"];
          replyText = `Penjelasan evaluasi ${activeBusiness.nama} sudah ditulis ke kanvas.`;
        }
      } else if (route.startsWith("/pengaturan")) {
        const activeDocs = activeBusiness.ragDocuments.filter((d) => d.aktif);
        const connectedChannels = activeBusiness.integrations
          .filter((i) => i.status === "terhubung")
          .map((i) => i.nama);
        steps = [
          ...steps,
          `Memeriksa ${activeDocs.length} dokumen RAG aktif & ${connectedChannels.length} koneksi kanal`,
        ];
        replyText = `Ringkasan Pengaturan (${activeBusiness.nama}): RAG ${activeBusiness.ragSettings.aktif ? `aktif (${activeBusiness.ragSettings.modeRetrieval}, ${activeDocs.length} sumber)` : "nonaktif"}; Koneksi aktif: ${connectedChannels.length > 0 ? connectedChannels.join(", ") : "belum ada"}. Sambungkan ID akun iklan atau kredensial secara manual di tab Koneksi Kanal.`;
      } else if (route.startsWith("/admin")) {
        const summary = summarizeSubscriptions(subscriptions);
        const expiringNames = subscriptions
          .filter(
            (s) =>
              s.status === "masa_tenggang" ||
              s.status === "kedaluwarsa" ||
              s.status === "menunggu_verifikasi",
          )
          .map((s) => `${s.namaPerusahaan} (${s.status.replace("_", " ")})`)
          .join(", ");
        steps = [...steps, `Memeriksa ${subscriptions.length} langganan pelanggan`];
        replyText = `Ringkasan tagihan (${agent.nama}): ${summary.aktif} aktif, ${summary.menungguBayar} menunggu verifikasi bayar, ${summary.perluTindakanExpired} mendekati/lewat masa berlaku. Prioritas tindak lanjut: ${expiringNames || "Semua aktif"}. Konfirmasi pembayaran tetap dilakukan manual oleh Admin.`;
      } else if (
        route.startsWith("/riwayat") &&
        !hasImages &&
        (!hasAudio || Boolean(spokenText))
      ) {
        const briefCount = activeBusiness.logs.filter(
          (l) => l.kategori === "brief",
        ).length;
        const assetCount = activeBusiness.logs.filter(
          (l) => l.kategori === "aset",
        ).length;
        steps = [
          ...steps,
          `Membaca ${activeBusiness.logs.length} entri riwayat ${activeBusiness.nama}`,
        ];
        replyText = `Ringkasan audit (${activeBusiness.nama}): tercatat ${activeBusiness.logs.length} aktivitas (${briefCount} brief, ${assetCount} aset).`;
      } else if (hasImages && attachments?.gambar) {
        const names = attachments.gambar.map((g) => g.nama).join(", ");
        replyText = `${agent.nama} menerima ${attachments.gambar.length} gambar (${names}) untuk ${activeBusiness.nama} (${contextLabel}). Pastikan visual patuh pada promo ${currentBrief?.isi.diskon_persen ?? 10}% dan kode ${currentBrief?.isi.kode_promo ?? "PROMO"}.`;
      } else if (hasAudio && attachments?.suara) {
        replyText = `Pesan suara (${formatDurationSeconds(attachments.suara.durasiDetik)}) diterima untuk ${activeBusiness.nama} (${contextLabel}).${
          spokenText
            ? ` Transkrip: "${spokenText}".`
            : " Transkripsi otomatis tersambung pada backend 3.x."
        }`;
      } else {
        replyText = `${agent.nama} membaca konteks ${activeBusiness.nama} (${contextLabel}). Gunakan tombol "Bangun pakai AI" di halaman ini atau kirim instruksi langsung.`;
      }

      const aiEntry: CopilotMessage = {
        id: nextId("cp"),
        pengirim: "ai",
        agentNama: agent.nama,
        konteksRoute: route,
        teks: replyText,
        langkahTool: steps,
        waktu: formatAuditTimestamp(),
      };

      updateActiveBusiness((ws) => ({
        ...ws,
        copilotMessages: [...ws.copilotMessages, userEntry, aiEntry],
      }));
      setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
    },
    [
      activeBusiness,
      activeRole,
      activeStrategyStage,
      addLink,
      addStrategyBlock,
      appendLog,
      briefAiFeasibility,
      dashboardAiNote,
      dashboardRange,
      generateEvaluationSummary,
      nextId,
      pushToast,
      subscriptions,
      updateActiveBusiness,
      updateCaption,
      updateFinanceNote,
      updateMeetingNotes,
      updateStrategyBlock,
    ],
  );

  const clearCopilotChat = useCallback(() => {
    const prevSnapshot = structuredClone(activeBusiness.copilotMessages);
    const resetMsg: CopilotMessage = {
      id: nextId("cp_reset"),
      pengirim: "ai",
      agentNama: "Flowkestra Utama",
      konteksRoute: "/",
      teks: `Percakapan baru untuk ${activeBusiness.nama} dimulai. Memori dan aturan Sub-Agent aktif tetap terjaga.`,
      waktu: "Siap",
    };
    updateActiveBusiness((ws) => ({
      ...ws,
      copilotMessages: [resetMsg],
    }));
    pushToast("Riwayat chat AI dibersihkan.", () =>
      updateActiveBusiness((ws) => ({ ...ws, copilotMessages: prevSnapshot })),
    );
  }, [activeBusiness.copilotMessages, activeBusiness.nama, nextId, pushToast, updateActiveBusiness]);

  const resetDemo = useCallback(() => {
    setBusinesses(cloneInitialBusinesses());
    setActiveBusinessId(INITIAL_BUSINESSES[0].id);
    setSubscriptions(cloneInitialSubscriptions());
    setAuthSession(createInitialSession());
    setViewMode("normal");
    setSisaProsesAi(MOCK_DEMO.sisa_proses_ai);
    setOnboardingOpen(false);
    setTourOpen(false);
    setTourStepIndex(0);
    setDashboardRange("30d");
    setDashboardAiNote(null);
    setBriefAiFeasibility(null);
    setActiveStrategyStage("audit");
    guardRef.current.reset();
    pushToast("Semua perusahaan & data contoh diulang ke kondisi awal.");
  }, [pushToast]);

  const setBusinessModel = useCallback(
    (model: BusinessModel) => {
      const prev = activeBusiness.modelBisnis;
      if (prev === model) return;
      updateActiveBusiness((cur) => ({
        ...cur,
        modelBisnis: model,
        logs: [
          {
            id: nextId("log"),
            kategori: "profil",
            pelaku: ROLE_META[activeRole].label,
            peran: activeRole,
            aksi: `Mengubah model bisnis menjadi ${model.toUpperCase()}.`,
            waktu: formatAuditTimestamp(),
          },
          ...cur.logs,
        ],
      }));
      pushToast(`Model bisnis diubah ke ${model.toUpperCase()}.`, () => {
        updateActiveBusiness((cur) => ({ ...cur, modelBisnis: prev }));
      });
    },
    [activeBusiness.modelBisnis, activeRole, nextId, pushToast, updateActiveBusiness],
  );

  const addCreativeAsset = useCallback(
    (input: {
      judul: string;
      format: string;
      kanal: string;
      versi: string;
      catatanRevisi?: string;
    }) => {
      if (activeRole !== "kreatif" && activeRole !== "owner") {
        return { ok: false, error: "Hanya Tim Kreatif atau Owner yang dapat menambah aset kreatif." };
      }
      const judul = input.judul.trim();
      if (!judul) {
        return { ok: false, error: "Judul aset kreatif wajib diisi." };
      }
      const newId = nextId("cr");
      const item: CreativeAssetItem = {
        id: newId,
        judul,
        format: input.format.trim() || "Feed 4:5",
        versi: input.versi.trim() || "v1",
        kanal: input.kanal.trim() || "Instagram",
        modelBisnis: activeBusiness.modelBisnis,
        status: "draf",
        catatanRevisi: input.catatanRevisi?.trim() || "Siap ditinjau kesesuaian brand.",
      };
      updateActiveBusiness((cur) => ({
        ...cur,
        creativeAssets: [item, ...cur.creativeAssets],
        logs: [
          {
            id: nextId("log"),
            kategori: "aset",
            pelaku: ROLE_META[activeRole].label,
            peran: activeRole,
            aksi: `Menambahkan aset kreatif "${judul}" (${item.versi}).`,
            waktu: formatAuditTimestamp(),
          },
          ...cur.logs,
        ],
      }));
      pushToast(`Aset "${judul}" ditambahkan.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          creativeAssets: cur.creativeAssets.filter((a) => a.id !== newId),
        }));
      });
      return { ok: true };
    },
    [activeBusiness.modelBisnis, activeRole, nextId, pushToast, updateActiveBusiness],
  );

  const updateCreativeAssetStatus = useCallback(
    (id: string, status: CreativeAssetStatus) => {
      if (status === "siap_pakai" && activeRole !== "owner") {
        return { ok: false, error: "Hanya Owner yang dapat menyetujui aset menjadi Siap pakai." };
      }
      if (activeRole !== "kreatif" && activeRole !== "owner") {
        return { ok: false, error: "Tindakan ini hanya untuk Tim Kreatif atau Owner." };
      }
      const target = activeBusiness.creativeAssets.find((a) => a.id === id);
      if (!target) return { ok: false, error: "Aset tidak ditemukan." };
      const prevStatus = target.status;
      updateActiveBusiness((cur) => ({
        ...cur,
        creativeAssets: cur.creativeAssets.map((a) =>
          a.id === id ? { ...a, status } : a,
        ),
        logs: [
          {
            id: nextId("log"),
            kategori: "aset",
            pelaku: ROLE_META[activeRole].label,
            peran: activeRole,
            aksi: `Mengubah status aset "${target.judul}" menjadi ${status.replace("_", " ")}.`,
            waktu: formatAuditTimestamp(),
          },
          ...cur.logs,
        ],
      }));
      pushToast(`Status "${target.judul}" diperbarui.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          creativeAssets: cur.creativeAssets.map((a) =>
            a.id === id ? { ...a, status: prevStatus } : a,
          ),
        }));
      });
      return { ok: true };
    },
    [activeBusiness.creativeAssets, activeRole, nextId, pushToast, updateActiveBusiness],
  );

  const addContentCalendarItem = useCallback(
    (input: {
      tanggal: string;
      judul: string;
      kanal: ContentCalendarItem["kanal"];
      tahapFunnel: ContentCalendarItem["tahapFunnel"];
      format: string;
      catatan?: string;
    }) => {
      if (activeRole !== "marketing" && activeRole !== "owner") {
        return { ok: false, error: "Hanya Tim Marketing atau Owner yang dapat menambah jadwal konten." };
      }
      const judul = input.judul.trim();
      if (!judul) return { ok: false, error: "Judul konten wajib diisi." };
      const newId = nextId("cc");
      const entry: ContentCalendarItem = {
        id: newId,
        tanggal: input.tanggal || "2027-01-25",
        judul,
        kanal: input.kanal,
        tahapFunnel: input.tahapFunnel,
        format: input.format.trim() || "Feed / Short",
        status: "ide",
        catatan: input.catatan?.trim() || "",
      };
      updateActiveBusiness((cur) => ({
        ...cur,
        contentCalendar: [entry, ...cur.contentCalendar],
      }));
      pushToast(`Konten "${judul}" ditambahkan ke kalender.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          contentCalendar: cur.contentCalendar.filter((c) => c.id !== newId),
        }));
      });
      return { ok: true };
    },
    [activeRole, nextId, pushToast, updateActiveBusiness],
  );

  const updateContentStatus = useCallback(
    (id: string, status: ContentCalendarStatus) => {
      const target = activeBusiness.contentCalendar.find((c) => c.id === id);
      if (!target) return;
      const prevStatus = target.status;
      updateActiveBusiness((cur) => ({
        ...cur,
        contentCalendar: cur.contentCalendar.map((c) =>
          c.id === id ? { ...c, status } : c,
        ),
      }));
      pushToast(`Status konten diperbarui.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          contentCalendar: cur.contentCalendar.map((c) =>
            c.id === id ? { ...c, status: prevStatus } : c,
          ),
        }));
      });
    },
    [activeBusiness.contentCalendar, pushToast, updateActiveBusiness],
  );

  const deleteContentCalendarItem = useCallback(
    (id: string) => {
      const target = activeBusiness.contentCalendar.find((c) => c.id === id);
      if (!target) return;
      const prev = activeBusiness.contentCalendar;
      updateActiveBusiness((cur) => ({
        ...cur,
        contentCalendar: cur.contentCalendar.filter((c) => c.id !== id),
      }));
      pushToast(`Konten "${target.judul}" dihapus.`, () => {
        updateActiveBusiness((cur) => ({ ...cur, contentCalendar: prev }));
      });
    },
    [activeBusiness.contentCalendar, pushToast, updateActiveBusiness],
  );

  const addPromoCode = useCallback(
    (input: {
      kode: string;
      nama: string;
      diskonPersen: number;
      minBelanjaRupiah: number;
      masaBerlaku: string;
    }) => {
      if (activeRole !== "marketing" && activeRole !== "owner") {
        return { ok: false, error: "Hanya Tim Marketing atau Owner yang dapat membuat kode promo." };
      }
      const kode = input.kode.trim().toUpperCase().replace(/\s+/g, "");
      const nama = input.nama.trim();
      const cap =
        (activeBusiness.briefs[activeBusiness.activeBriefIndex] ?? activeBusiness.briefs[0])
          ?.hitungan.batas_diskon_persen ?? 15;
      if (!kode || !nama) {
        return { ok: false, error: "Kode dan nama promo wajib diisi." };
      }
      if (input.diskonPersen < 0 || input.diskonPersen > cap) {
        return {
          ok: false,
          error: `Diskon ${input.diskonPersen}% melebihi batas diskon perusahaan (${cap}%).`,
        };
      }
      const newId = nextId("prm");
      const entry: PromoCodeItem = {
        id: newId,
        kode,
        nama,
        diskonPersen: Math.round(input.diskonPersen),
        minBelanjaRupiah: Math.max(0, Math.round(input.minBelanjaRupiah || 0)),
        targetModel: activeBusiness.modelBisnis,
        masaBerlaku: input.masaBerlaku || "2027-02-28",
        aktif: true,
      };
      updateActiveBusiness((cur) => ({
        ...cur,
        promoCodes: [entry, ...cur.promoCodes],
      }));
      pushToast(`Kode promo ${kode} ditambahkan.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          promoCodes: cur.promoCodes.filter((p) => p.id !== newId),
        }));
      });
      return { ok: true };
    },
    [activeBusiness.activeBriefIndex, activeBusiness.briefs, activeBusiness.modelBisnis, activeRole, nextId, pushToast, updateActiveBusiness],
  );

  const togglePromoCode = useCallback(
    (id: string) => {
      updateActiveBusiness((cur) => ({
        ...cur,
        promoCodes: cur.promoCodes.map((p) =>
          p.id === id ? { ...p, aktif: !p.aktif } : p,
        ),
      }));
    },
    [updateActiveBusiness],
  );

  const addSalesDeal = useCallback(
    (input: {
      judul: string;
      kontak: string;
      nilaiRupiah: number;
      targetTutup: string;
      catatan?: string;
    }) => {
      if (activeRole !== "sales" && activeRole !== "owner") {
        return { ok: false, error: "Hanya Tim Sales atau Owner yang dapat menambah deal pipeline." };
      }
      const judul = input.judul.trim();
      const kontak = input.kontak.trim();
      if (!judul || !kontak) {
        return { ok: false, error: "Judul peluang dan nama kontak wajib diisi." };
      }
      const newId = nextId("dl");
      const deal: SalesDealItem = {
        id: newId,
        judul,
        kontak,
        modelBisnis: activeBusiness.modelBisnis,
        nilaiRupiah: Math.max(0, Math.round(input.nilaiRupiah || 0)),
        tahap: "prospek",
        probabilitasPersen: DEAL_STAGE_META.prospek.probabilitas,
        targetTutup: input.targetTutup || "2027-01-31",
        catatan: input.catatan?.trim() || "",
      };
      updateActiveBusiness((cur) => ({
        ...cur,
        salesDeals: [deal, ...cur.salesDeals],
      }));
      pushToast(`Deal "${judul}" ditambahkan ke tahap Prospek.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          salesDeals: cur.salesDeals.filter((d) => d.id !== newId),
        }));
      });
      return { ok: true };
    },
    [activeBusiness.modelBisnis, activeRole, nextId, pushToast, updateActiveBusiness],
  );

  const moveSalesDealStage = useCallback(
    (id: string, tahap: DealStage) => {
      const target = activeBusiness.salesDeals.find((d) => d.id === id);
      if (!target) return;
      const prevTahap = target.tahap;
      const prevProb = target.probabilitasPersen;
      const nextProb = DEAL_STAGE_META[tahap].probabilitas;
      updateActiveBusiness((cur) => ({
        ...cur,
        salesDeals: cur.salesDeals.map((d) =>
          d.id === id ? { ...d, tahap, probabilitasPersen: nextProb } : d,
        ),
      }));
      pushToast(`Deal "${target.judul}" dipindahkan ke ${DEAL_STAGE_META[tahap].label}.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          salesDeals: cur.salesDeals.map((d) =>
            d.id === id ? { ...d, tahap: prevTahap, probabilitasPersen: prevProb } : d,
          ),
        }));
      });
    },
    [activeBusiness.salesDeals, pushToast, updateActiveBusiness],
  );

  const deleteSalesDeal = useCallback(
    (id: string) => {
      const target = activeBusiness.salesDeals.find((d) => d.id === id);
      if (!target) return;
      const prev = activeBusiness.salesDeals;
      updateActiveBusiness((cur) => ({
        ...cur,
        salesDeals: cur.salesDeals.filter((d) => d.id !== id),
      }));
      pushToast(`Deal "${target.judul}" dihapus.`, () => {
        updateActiveBusiness((cur) => ({ ...cur, salesDeals: prev }));
      });
    },
    [activeBusiness.salesDeals, pushToast, updateActiveBusiness],
  );

  const addSalesQuotation = useCallback(
    (input: {
      pelanggan: string;
      deskripsiItem: string;
      jumlahUnit: number;
      hargaSatuan: number;
      diskonPersen: number;
      ppnPersen: number;
      terminPembayaran: string;
      noPo?: string;
    }) => {
      if (activeRole !== "sales" && activeRole !== "owner") {
        return { ok: false, error: "Hanya Tim Sales atau Owner yang dapat membuat quotation." };
      }
      const pelanggan = input.pelanggan.trim();
      const deskripsiItem = input.deskripsiItem.trim();
      const cap =
        (activeBusiness.briefs[activeBusiness.activeBriefIndex] ?? activeBusiness.briefs[0])
          ?.hitungan.batas_diskon_persen ?? 15;
      if (!pelanggan || !deskripsiItem) {
        return { ok: false, error: "Pelanggan dan deskripsi item wajib diisi." };
      }
      if (input.diskonPersen < 0 || input.diskonPersen > cap) {
        return {
          ok: false,
          error: `Diskon ${input.diskonPersen}% melebihi batas diskon perusahaan (${cap}%).`,
        };
      }
      const newId = nextId("qt");
      const seq = String(activeBusiness.salesQuotations.length + 1).padStart(3, "0");
      const item: SalesQuotationItem = {
        id: newId,
        nomor: `QT-${activeBusiness.inisial}-${seq}`,
        pelanggan,
        modelBisnis: activeBusiness.modelBisnis,
        deskripsiItem,
        jumlahUnit: Math.max(1, Math.round(input.jumlahUnit || 1)),
        hargaSatuan: Math.max(0, Math.round(input.hargaSatuan || 0)),
        diskonPersen: Number(input.diskonPersen || 0),
        ppnPersen: Number(input.ppnPersen || 0),
        terminPembayaran: input.terminPembayaran.trim() || "Lunas di awal",
        noPo: input.noPo?.trim() || "-",
        status: "terkirim",
        dibuatPada: "2026-12-28",
      };
      updateActiveBusiness((cur) => ({
        ...cur,
        salesQuotations: [item, ...cur.salesQuotations],
      }));
      pushToast(`Penawaran ${item.nomor} dibuat untuk ${pelanggan}.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          salesQuotations: cur.salesQuotations.filter((q) => q.id !== newId),
        }));
      });
      return { ok: true };
    },
    [activeBusiness.activeBriefIndex, activeBusiness.briefs, activeBusiness.inisial, activeBusiness.modelBisnis, activeBusiness.salesQuotations.length, activeRole, nextId, pushToast, updateActiveBusiness],
  );

  const convertQuotationToInvoice = useCallback(
    (quotationId: string) => {
      if (activeRole !== "sales" && activeRole !== "owner" && activeRole !== "finance") {
        return { ok: false, error: "Tindakan ini hanya untuk Sales, Finance, atau Owner." };
      }
      const qt = activeBusiness.salesQuotations.find((q) => q.id === quotationId);
      if (!qt) return { ok: false, error: "Penawaran tidak ditemukan." };
      if (qt.status === "jadi_tagihan") {
        return { ok: false, error: "Penawaran ini sudah dikonversi ke tagihan." };
      }
      const totals = calculateQuotationTotals({
        jumlahUnit: qt.jumlahUnit,
        hargaSatuan: qt.hargaSatuan,
        diskonPersen: qt.diskonPersen,
        ppnPersen: qt.ppnPersen,
      });
      const invId = nextId("inv");
      const invSeq = 101 + activeBusiness.invoices.length;
      const newInv: FinanceInvoiceItem = {
        id: invId,
        nomor: `INV-${activeBusiness.inisial}-${invSeq}`,
        pelanggan: qt.pelanggan,
        sumber: qt.nomor,
        totalRupiah: totals.total,
        termin: qt.terminPembayaran,
        jatuhTempo: qt.terminPembayaran.includes("30") ? "2027-01-27" : "2027-01-04",
        status: "belum_bayar",
        dibayarPada: null,
      };
      const prevQuotes = activeBusiness.salesQuotations;
      const prevInvoices = activeBusiness.invoices;
      updateActiveBusiness((cur) => ({
        ...cur,
        salesQuotations: cur.salesQuotations.map((q) =>
          q.id === quotationId
            ? { ...q, status: "jadi_tagihan", invoiceId: invId }
            : q,
        ),
        invoices: [newInv, ...cur.invoices],
        logs: [
          {
            id: nextId("log"),
            kategori: "finance",
            pelaku: ROLE_META[activeRole].label,
            peran: activeRole,
            aksi: `Mengonversi penawaran ${qt.nomor} menjadi tagihan ${newInv.nomor}.`,
            waktu: formatAuditTimestamp(),
          },
          ...cur.logs,
        ],
      }));
      pushToast(`Tagihan ${newInv.nomor} dibuat dari ${qt.nomor} di Finance.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          salesQuotations: prevQuotes,
          invoices: prevInvoices,
        }));
      });
      return { ok: true };
    },
    [activeBusiness.inisial, activeBusiness.invoices, activeBusiness.salesQuotations, activeRole, nextId, pushToast, updateActiveBusiness],
  );

  const addInvoice = useCallback(
    (input: {
      pelanggan: string;
      sumber: string;
      totalRupiah: number;
      termin: string;
      jatuhTempo: string;
    }) => {
      if (activeRole !== "finance" && activeRole !== "owner") {
        return { ok: false, error: "Hanya Tim Finance atau Owner yang dapat menambah tagihan." };
      }
      const pelanggan = input.pelanggan.trim();
      if (!pelanggan || input.totalRupiah <= 0) {
        return { ok: false, error: "Nama pelanggan dan nominal tagihan wajib diisi." };
      }
      const newId = nextId("inv");
      const seq = 101 + activeBusiness.invoices.length;
      const item: FinanceInvoiceItem = {
        id: newId,
        nomor: `INV-${activeBusiness.inisial}-${seq}`,
        pelanggan,
        sumber: input.sumber.trim() || "Input manual Finance",
        totalRupiah: Math.round(input.totalRupiah),
        termin: input.termin.trim() || "Net-30",
        jatuhTempo: input.jatuhTempo || "2027-01-27",
        status: "belum_bayar",
        dibayarPada: null,
      };
      updateActiveBusiness((cur) => ({
        ...cur,
        invoices: [item, ...cur.invoices],
      }));
      pushToast(`Tagihan ${item.nomor} dibuat.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          invoices: cur.invoices.filter((i) => i.id !== newId),
        }));
      });
      return { ok: true };
    },
    [activeBusiness.inisial, activeBusiness.invoices.length, activeRole, nextId, pushToast, updateActiveBusiness],
  );

  const markInvoicePaid = useCallback(
    (id: string) => {
      const target = activeBusiness.invoices.find((i) => i.id === id);
      if (!target || target.status === "lunas") return;
      const prevInvoices = activeBusiness.invoices;
      const prevCashflow = activeBusiness.cashflowEntries;
      const autoLogCashflow = activeBusiness.automationRules.invoiceLunasKeArusKas;
      const cfId = nextId("cf");
      const cfEntry: CashflowEntryItem = {
        id: cfId,
        tanggal: "2026-12-28",
        jenis: "masuk",
        kategori: "Penjualan",
        keterangan: `Pelunasan ${target.nomor} (${target.pelanggan})`,
        nominalRupiah: target.totalRupiah,
      };
      updateActiveBusiness((cur) => ({
        ...cur,
        invoices: cur.invoices.map((i) =>
          i.id === id ? { ...i, status: "lunas", dibayarPada: "2026-12-28" } : i,
        ),
        cashflowEntries: autoLogCashflow
          ? [cfEntry, ...cur.cashflowEntries]
          : cur.cashflowEntries,
        logs: [
          {
            id: nextId("log"),
            kategori: "finance",
            pelaku: ROLE_META[activeRole].label,
            peran: activeRole,
            aksi: autoLogCashflow
              ? `Menandai lunas tagihan ${target.nomor} dan mencatat kas masuk.`
              : `Menandai lunas tagihan ${target.nomor}.`,
            waktu: formatAuditTimestamp(),
          },
          ...cur.logs,
        ],
      }));
      pushToast(
        autoLogCashflow
          ? `Tagihan ${target.nomor} lunas dan masuk ke Arus Kas.`
          : `Tagihan ${target.nomor} ditandai lunas.`,
        () => {
          updateActiveBusiness((cur) => ({
            ...cur,
            invoices: prevInvoices,
            cashflowEntries: prevCashflow,
          }));
        },
      );
    },
    [
      activeBusiness.automationRules.invoiceLunasKeArusKas,
      activeBusiness.cashflowEntries,
      activeBusiness.invoices,
      activeRole,
      nextId,
      pushToast,
      updateActiveBusiness,
    ],
  );

  const addCashflowEntry = useCallback(
    (input: {
      tanggal: string;
      jenis: CashflowType;
      kategori: CashflowCategory;
      keterangan: string;
      nominalRupiah: number;
    }) => {
      if (activeRole !== "finance" && activeRole !== "owner") {
        return { ok: false, error: "Hanya Tim Finance atau Owner yang dapat mencatat arus kas." };
      }
      const keterangan = input.keterangan.trim();
      if (!keterangan || input.nominalRupiah <= 0) {
        return { ok: false, error: "Keterangan dan nominal lebih dari 0 wajib diisi." };
      }
      const newId = nextId("cf");
      const entry: CashflowEntryItem = {
        id: newId,
        tanggal: input.tanggal || "2026-12-28",
        jenis: input.jenis,
        kategori: input.kategori,
        keterangan,
        nominalRupiah: Math.round(input.nominalRupiah),
      };
      updateActiveBusiness((cur) => ({
        ...cur,
        cashflowEntries: [entry, ...cur.cashflowEntries],
      }));
      pushToast(`Catatan arus kas "${keterangan}" disimpan.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          cashflowEntries: cur.cashflowEntries.filter((e) => e.id !== newId),
        }));
      });
      return { ok: true };
    },
    [activeRole, nextId, pushToast, updateActiveBusiness],
  );

  const deleteCashflowEntry = useCallback(
    (id: string) => {
      const target = activeBusiness.cashflowEntries.find((e) => e.id === id);
      if (!target) return;
      const prev = activeBusiness.cashflowEntries;
      updateActiveBusiness((cur) => ({
        ...cur,
        cashflowEntries: cur.cashflowEntries.filter((e) => e.id !== id),
      }));
      pushToast(`Catatan "${target.keterangan}" dihapus.`, () => {
        updateActiveBusiness((cur) => ({ ...cur, cashflowEntries: prev }));
      });
    },
    [activeBusiness.cashflowEntries, pushToast, updateActiveBusiness],
  );

  const updateWaGateway = useCallback(
    (patch: Partial<WaGatewayConfig>) => {
      updateActiveBusiness((cur) => ({
        ...cur,
        waGateway: { ...cur.waGateway, ...patch },
      }));
    },
    [updateActiveBusiness],
  );

  const sendWaThreadMessage = useCallback(
    (threadId: string, teks: string) => {
      if (activeRole !== "sales" && activeRole !== "owner") {
        return { ok: false, error: "Pengiriman balasan WhatsApp manual hanya untuk Tim Sales atau Owner." };
      }
      const clean = teks.trim();
      if (!clean) return { ok: false, error: "Tulis pesan balasan terlebih dahulu." };
      const msgId = nextId("wm");
      const nowLabel = formatAuditTimestamp();
      updateActiveBusiness((cur) => ({
        ...cur,
        waGateway: { ...cur.waGateway, lastEventAt: nowLabel },
        waThreads: cur.waThreads.map((t) =>
          t.id === threadId
            ? {
                ...t,
                belumDibaca: 0,
                pesan: [
                  ...t.pesan,
                  {
                    id: msgId,
                    arah: "keluar",
                    teks: clean,
                    waktu: nowLabel,
                    statusKirim: "terkirim_manual",
                  },
                ],
              }
            : t,
        ),
        logs: [
          {
            id: nextId("log"),
            kategori: "aset",
            pelaku: ROLE_META[activeRole].label,
            peran: activeRole,
            aksi: `Mengirim balasan WA manual lewat ${cur.waGateway.engine.toUpperCase()}.`,
            waktu: nowLabel,
          },
          ...cur.logs,
        ],
      }));
      pushToast(`Balasan manual dikirim (${activeBusiness.waGateway.engine === "waha" ? "POST /api/sendText" : activeBusiness.waGateway.engine === "evolution_api" ? "POST /message/sendText" : "Baileys sendMessage"}).`);
      return { ok: true };
    },
    [activeBusiness.waGateway.engine, activeRole, nextId, pushToast, updateActiveBusiness],
  );

  const simulateIncomingWaMessage = useCallback(
    (input: { nama: string; teks: string }) => {
      const nama = input.nama.trim() || "Prospek WA Baru";
      const teks = input.teks.trim() || "Halo, saya tertarik dengan promo di website.";
      const threadId = nextId("wa");
      const msgId = nextId("wm");
      const syncContact = activeBusiness.automationRules.waWebhookSinkronKontak;
      const existing = activeBusiness.waThreads.find(
        (t) => t.nama.toLowerCase() === nama.toLowerCase(),
      );
      const custId = nextId("plg");

      updateActiveBusiness((cur) => ({
        ...cur,
        waGateway: { ...cur.waGateway, lastEventAt: formatAuditTimestamp() },
        waThreads: existing
          ? cur.waThreads.map((t) =>
              t.id === existing.id
                ? {
                    ...t,
                    belumDibaca: t.belumDibaca + 1,
                    pesan: [
                      ...t.pesan,
                      {
                        id: msgId,
                        arah: "masuk",
                        teks,
                        waktu: formatAuditTimestamp(),
                        statusKirim: "diterima",
                      },
                    ],
                  }
                : t,
            )
          : [
              {
                id: threadId,
                nama,
                nomorMask: "+62 812-••••-8890",
                label: "Webhook Masuk",
                belumDibaca: 1,
                pesan: [
                  {
                    id: msgId,
                    arah: "masuk",
                    teks,
                    waktu: formatAuditTimestamp(),
                    statusKirim: "diterima",
                  },
                ],
              },
              ...cur.waThreads,
            ],
        customers:
          syncContact &&
          !cur.customers.some((c) => c.nama.toLowerCase() === nama.toLowerCase())
            ? [
                {
                  id: custId,
                  nama,
                  boleh_dihubungi: true,
                  segmen: "waktunya_beli",
                  alasan: "Sinkron otomatis dari webhook WhatsApp masuk",
                },
                ...cur.customers,
              ]
            : cur.customers,
        logs: [
          {
            id: nextId("log"),
            kategori: "sistem",
            pelaku: "Webhook WA",
            peran: "sistem",
            aksi: `Event message.received dari ${nama}${syncContact ? " (sinkron ke CRM)." : "."}`,
            waktu: formatAuditTimestamp(),
          },
          ...cur.logs,
        ],
      }));
      pushToast(`Pesan webhook masuk dari ${nama}.`);
    },
    [
      activeBusiness.automationRules.waWebhookSinkronKontak,
      activeBusiness.waThreads,
      nextId,
      pushToast,
      updateActiveBusiness,
    ],
  );

  const createDealFromWaThread = useCallback(
    (threadId: string) => {
      if (activeRole !== "sales" && activeRole !== "owner") {
        return { ok: false, error: "Hanya Tim Sales atau Owner yang dapat membuat deal dari chat WA." };
      }
      const thread = activeBusiness.waThreads.find((t) => t.id === threadId);
      if (!thread) return { ok: false, error: "Percakapan tidak ditemukan." };
      if (thread.dealId) return { ok: false, error: "Percakapan ini sudah memiliki deal di Kanban." };
      const dealId = nextId("dl");
      const currentBrief =
        activeBusiness.briefs[activeBusiness.activeBriefIndex] ?? activeBusiness.briefs[0];
      const estimatedVal = Math.max(
        100000,
        (currentBrief?.isi.harga_normal ?? 100000) *
          (activeBusiness.modelBisnis === "b2b" ? 5 : 2),
      );
      const prevDeals = activeBusiness.salesDeals;
      const prevThreads = activeBusiness.waThreads;
      const lastIncoming =
        [...thread.pesan].reverse().find((m) => m.arah === "masuk")?.teks ?? "";
      const newDeal: SalesDealItem = {
        id: dealId,
        judul: `Prospek WA: ${thread.nama}`,
        kontak: thread.nama,
        modelBisnis: activeBusiness.modelBisnis,
        nilaiRupiah: estimatedVal,
        tahap: "prospek",
        probabilitasPersen: DEAL_STAGE_META.prospek.probabilitas,
        targetTutup: "2027-01-31",
        catatan: lastIncoming,
        sumber: "whatsapp_inbox",
      };
      updateActiveBusiness((cur) => ({
        ...cur,
        salesDeals: [newDeal, ...cur.salesDeals],
        waThreads: cur.waThreads.map((t) =>
          t.id === threadId ? { ...t, dealId } : t,
        ),
      }));
      pushToast(`Deal "${newDeal.judul}" dibuat di Kanban.`, () => {
        updateActiveBusiness((cur) => ({
          ...cur,
          salesDeals: prevDeals,
          waThreads: prevThreads,
        }));
      });
      return { ok: true };
    },
    [
      activeBusiness.activeBriefIndex,
      activeBusiness.briefs,
      activeBusiness.modelBisnis,
      activeBusiness.salesDeals,
      activeBusiness.waThreads,
      activeRole,
      nextId,
      pushToast,
      updateActiveBusiness,
    ],
  );

  const updateLandingPage = useCallback(
    (patch: Partial<LandingPageDraft>) => {
      updateActiveBusiness((cur) => ({
        ...cur,
        landingPage: {
          ...cur.landingPage,
          ...patch,
          terakhirDiubahOleh: "pengguna",
        },
      }));
    },
    [updateActiveBusiness],
  );

  const regenerateLandingPageWithAi = useCallback(
    (template?: LandingTemplateType) => {
      const prev = activeBusiness.landingPage;
      const currentBrief =
        activeBusiness.briefs[activeBusiness.activeBriefIndex] ?? activeBusiness.briefs[0];
      const benefits =
        activeBusiness.profile.bagian.find((b) => b.kunci === "manfaat_boleh_diklaim")
          ?.nilai ?? "";
      const forbidden =
        activeBusiness.profile.bagian.find((b) => b.kunci === "kata_terlarang")
          ?.nilai ?? "";
      const nextDraft = generateAiLandingDraft({
        modelBisnis: activeBusiness.modelBisnis,
        companyName: activeBusiness.nama,
        mainProduct: currentBrief?.isi.produk ?? "Produk Utama",
        unitPrice: currentBrief?.isi.harga_normal ?? 100000,
        discountPct: currentBrief?.isi.diskon_persen ?? 10,
        promoCode: currentBrief?.isi.kode_promo ?? "PROMO10",
        audience: currentBrief?.isi.audiens ?? "",
        benefits,
        forbiddenTerms: forbidden,
        template: template ?? prev.template,
      });
      updateActiveBusiness((cur) => ({
        ...cur,
        landingPage: {
          ...nextDraft,
          pasangWidgetAktif: cur.landingPage.pasangWidgetAktif,
        },
        logs: [
          {
            id: nextId("log"),
            kategori: "aset",
            pelaku: "Flowkestra AI",
            peran: activeRole,
            aksi: `Menyusun ulang Landing Page AI (${nextDraft.template}).`,
            waktu: formatAuditTimestamp(),
          },
          ...cur.logs,
        ],
      }));
      pushToast("Draf landing page diperbarui AI sesuai memori bisnis.", () => {
        updateActiveBusiness((cur) => ({ ...cur, landingPage: prev }));
      });
    },
    [
      activeBusiness.activeBriefIndex,
      activeBusiness.briefs,
      activeBusiness.landingPage,
      activeBusiness.modelBisnis,
      activeBusiness.nama,
      activeBusiness.profile.bagian,
      activeRole,
      nextId,
      pushToast,
      updateActiveBusiness,
    ],
  );

  const updateLeadWidget = useCallback(
    (patch: Partial<LeadWidgetConfig>) => {
      updateActiveBusiness((cur) => ({
        ...cur,
        leadWidget: { ...cur.leadWidget, ...patch },
        landingPage:
          typeof patch.pasangDiLandingPage === "boolean"
            ? { ...cur.landingPage, pasangWidgetAktif: patch.pasangDiLandingPage }
            : cur.landingPage,
      }));
    },
    [updateActiveBusiness],
  );

  const submitLeadFromWidget = useCallback(
    (input: {
      nama: string;
      kontakWa: string;
      email?: string;
      perusahaan?: string;
      sumberLabel: string;
    }) => {
      const nama = input.nama.trim();
      const kontakWa = input.kontakWa.trim();
      if (!nama || !kontakWa) {
        return { ok: false, error: "Nama dan nomor WhatsApp wajib diisi." };
      }
      const prevCustomers = activeBusiness.customers;
      const prevDeals = activeBusiness.salesDeals;
      const prevCount = activeBusiness.leadWidget.jumlahLeadMasuk;
      const prevThreads = activeBusiness.waThreads;
      const autoDeal = activeBusiness.automationRules.widgetKeKanbanOtomatis;
      const targetStage = activeBusiness.leadWidget.targetTahapKanban;
      const currentBrief =
        activeBusiness.briefs[activeBusiness.activeBriefIndex] ?? activeBusiness.briefs[0];
      const estimatedVal = Math.max(
        100000,
        (currentBrief?.isi.harga_normal ?? 100000) *
          (activeBusiness.modelBisnis === "b2b" ? 5 : 1),
      );
      const displayLabel = input.perusahaan?.trim()
        ? `${nama} (${input.perusahaan.trim()})`
        : nama;
      const custId = nextId("plg");
      const dealId = nextId("dl");
      const threadId = nextId("wa");

      updateActiveBusiness((cur) => ({
        ...cur,
        leadWidget: {
          ...cur.leadWidget,
          jumlahLeadMasuk: cur.leadWidget.jumlahLeadMasuk + 1,
        },
        customers: [
          {
            id: custId,
            nama: displayLabel,
            boleh_dihubungi: true,
            segmen: "waktunya_beli",
            alasan: `Lead masuk dari ${input.sumberLabel}${input.email ? ` (${input.email})` : ""}`,
          },
          ...cur.customers,
        ],
        salesDeals: autoDeal
          ? [
              {
                id: dealId,
                judul: `Lead Widget: ${displayLabel}`,
                kontak: displayLabel,
                modelBisnis: cur.modelBisnis,
                nilaiRupiah: estimatedVal,
                tahap: targetStage,
                probabilitasPersen: DEAL_STAGE_META[targetStage].probabilitas,
                targetTutup: "2027-01-31",
                catatan: `Sumber: ${input.sumberLabel}`,
                sumber: "widget_lp",
              },
              ...cur.salesDeals,
            ]
          : cur.salesDeals,
        waThreads: [
          {
            id: threadId,
            nama: displayLabel,
            nomorMask: "+62 •••-••••-baru",
            label: "Widget LP",
            belumDibaca: 1,
            dealId: autoDeal ? dealId : undefined,
            pesan: [
              {
                id: nextId("wm"),
                arah: "masuk",
                teks: `Mengisi widget di ${input.sumberLabel}. Minta info promo / penawaran.`,
                waktu: formatAuditTimestamp(),
                statusKirim: "diterima",
              },
            ],
          },
          ...cur.waThreads,
        ],
        logs: [
          {
            id: nextId("log"),
            kategori: "sistem",
            pelaku: "Widget Lead",
            peran: "marketing",
            aksi: `Lead "${displayLabel}" dari ${input.sumberLabel} masuk ke CRM${autoDeal ? ` & Kanban (${DEAL_STAGE_META[targetStage].label}).` : "."}`,
            waktu: formatAuditTimestamp(),
          },
          ...cur.logs,
        ],
      }));
      pushToast(
        autoDeal
          ? `Lead ${displayLabel} masuk ke CRM, Inbox WA & Kanban (${DEAL_STAGE_META[targetStage].label})!`
          : `Lead ${displayLabel} masuk ke CRM & Inbox WA.`,
        () => {
          updateActiveBusiness((cur) => ({
            ...cur,
            customers: prevCustomers,
            salesDeals: prevDeals,
            waThreads: prevThreads,
            leadWidget: { ...cur.leadWidget, jumlahLeadMasuk: prevCount },
          }));
        },
      );
      return { ok: true };
    },
    [
      activeBusiness.activeBriefIndex,
      activeBusiness.automationRules.widgetKeKanbanOtomatis,
      activeBusiness.briefs,
      activeBusiness.customers,
      activeBusiness.leadWidget.jumlahLeadMasuk,
      activeBusiness.leadWidget.targetTahapKanban,
      activeBusiness.modelBisnis,
      activeBusiness.salesDeals,
      activeBusiness.waThreads,
      nextId,
      pushToast,
      updateActiveBusiness,
    ],
  );

  const toggleAutomationRule = useCallback(
    (key: keyof AutomationRulesState) => {
      if (activeRole !== "owner") {
        pushToast("Hanya Owner yang dapat mengubah aturan automasi.");
        return;
      }
      updateActiveBusiness((cur) => ({
        ...cur,
        automationRules: {
          ...cur.automationRules,
          [key]: !cur.automationRules[key],
        },
      }));
    },
    [activeRole, pushToast, updateActiveBusiness],
  );

  const generateTasksWithAi = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (apiMode !== "live" || !liveSession) {
      return { ok: false, error: "Fitur ini memerlukan koneksi API live." };
    }
    const approvedBrief = getApprovedBrief(activeBusiness.briefs);
    if (!approvedBrief) {
      return { ok: false, error: "Brief harus disetujui Owner terlebih dahulu." };
    }
    setLiveBusyLabel("AI sedang membagi tugas per peran...");
    const client = createFlowkestraClient({
      baseUrl: liveSession.baseUrl,
      token: getRoleToken(liveSession, activeRole),
    });
    try {
      let failure: string | null = null;
      await client.generateTasksFromBriefStream(approvedBrief.id, (ev) => {
        if (ev.event === "gagal") {
          const fail = parseSseJson<SseGagalPayload>(ev.data);
          failure = fail?.pesan ?? "Gagal membagi tugas.";
        }
      });
      if (failure) {
        pushToast(failure);
        return { ok: false, error: failure };
      }
      await refreshLiveWorkspace(approvedBrief.campaign_id);
      pushToast("Daftar tugas dibagi dari brief aktif.");
      return { ok: true };
    } catch (err) {
      const formatted = formatLiveApiError(err);
      pushToast(formatted.pesan);
      return { ok: false, error: formatted.pesan };
    } finally {
      setLiveBusyLabel(null);
    }
  }, [activeBusiness.briefs, activeRole, apiMode, liveSession, pushToast, refreshLiveWorkspace]);

  const generateCaptionWithAi = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (apiMode !== "live" || !liveSession) {
      return { ok: false, error: "Fitur ini memerlukan koneksi API live." };
    }
    const campId = activeBusiness.activeCampaignId;
    if (!campId) return { ok: false, error: "Pilih campaign terlebih dahulu." };
    setLiveBusyLabel("AI sedang membuat draf caption...");
    const client = createFlowkestraClient({
      baseUrl: liveSession.baseUrl,
      token: getRoleToken(liveSession, "marketing"),
    });
    try {
      let failure: string | null = null;
      await client.generateCaptionStream(campId, (ev) => {
        if (ev.event === "gagal") {
          const fail = parseSseJson<SseGagalPayload>(ev.data);
          failure = fail?.pesan ?? "Gagal membuat caption.";
        }
      });
      if (failure) {
        pushToast(failure);
        return { ok: false, error: failure };
      }
      await refreshLiveWorkspace(campId);
      pushToast("Draf caption dibuat dan diperiksa server.");
      return { ok: true };
    } catch (err) {
      const formatted = formatLiveApiError(err);
      pushToast(formatted.pesan);
      return { ok: false, error: formatted.pesan };
    } finally {
      setLiveBusyLabel(null);
    }
  }, [activeBusiness.activeCampaignId, apiMode, liveSession, pushToast, refreshLiveWorkspace]);

  const generateSalesMessageWithAi = useCallback(
    async (customerIds: string[]): Promise<{ ok: boolean; error?: string }> => {
      if (apiMode !== "live" || !liveSession) {
        return { ok: false, error: "Fitur ini memerlukan koneksi API live." };
      }
      const campId = activeBusiness.activeCampaignId;
      if (!campId) return { ok: false, error: "Pilih campaign terlebih dahulu." };
      if (customerIds.length === 0) {
        return { ok: false, error: "Pilih minimal satu pelanggan terlebih dahulu." };
      }
      setLiveBusyLabel("AI sedang membuat draf pesan WhatsApp...");
      const client = createFlowkestraClient({
        baseUrl: liveSession.baseUrl,
        token: getRoleToken(liveSession, "sales"),
      });
      try {
        let failure: string | null = null;
        await client.generateSalesMessageStream(campId, customerIds, (ev) => {
          if (ev.event === "gagal") {
            const fail = parseSseJson<SseGagalPayload>(ev.data);
            failure = fail?.pesan ?? "Gagal membuat pesan WhatsApp.";
          }
        });
        if (failure) {
          pushToast(failure);
          return { ok: false, error: failure };
        }
        await refreshLiveWorkspace(campId);
        pushToast("Draf pesan dibuat dan diperiksa server.");
        return { ok: true };
      } catch (err) {
        const formatted = formatLiveApiError(err);
        pushToast(formatted.pesan);
        return { ok: false, error: formatted.pesan };
      } finally {
        setLiveBusyLabel(null);
      }
    },
    [activeBusiness.activeCampaignId, apiMode, liveSession, pushToast, refreshLiveWorkspace],
  );

  const openLiveWhatsAppLink = useCallback(
    async (
      assetId: string,
    ): Promise<{ ok: boolean; url?: string; error?: string }> => {
      if (apiMode !== "live" || !liveSession) {
        return { ok: false, error: "Tautan WhatsApp server hanya aktif pada mode live." };
      }
      const client = createFlowkestraClient({
        baseUrl: liveSession.baseUrl,
        token: getRoleToken(liveSession, "sales"),
      });
      try {
        const res = await client.createWhatsAppLink(assetId);
        return { ok: true, url: res.url };
      } catch (err) {
        const formatted = formatLiveApiError(err);
        pushToast(formatted.pesan);
        return { ok: false, error: formatted.pesan };
      }
    },
    [apiMode, liveSession, pushToast],
  );

  const value = useMemo<AppState>(
    () => ({
      apiMode,
      liveApiBaseUrl,
      liveConnecting,
      liveError,
      liveBusyLabel,
      liveSession,
      liveQueueItems,
      liveMapStages,
      liveProfileExtractSteps,
      liveProfileExtractError,
      clearLiveProfileExtractError,
      connectLiveDemo,
      refreshLiveWorkspace,
      switchToLocalDemo,
      generateTasksWithAi,
      generateCaptionWithAi,
      generateSalesMessageWithAi,
      openLiveWhatsAppLink,
      businesses,
      activeBusinessId,
      activeBusiness,
      switchBusiness,
      createBusiness,
      products: activeBusiness.products,
      addProduct,
      updateProduct,
      deleteProduct,
      campaigns: activeBusiness.campaigns,
      activeCampaignId: activeBusiness.activeCampaignId,
      selectCampaign,
      createCampaign,
      researchFindings: activeBusiness.researchFindings,
      lastCsvReport: activeBusiness.lastCsvReport,
      lastReachReport: activeBusiness.lastReachReport,
      mvpFocusMode,
      toggleMvpFocusMode,
      modelBisnis: activeBusiness.modelBisnis,
      setBusinessModel,
      brandSwatches: activeBusiness.brandSwatches,
      creativeAssets: activeBusiness.creativeAssets,
      addCreativeAsset,
      updateCreativeAssetStatus,
      contentCalendar: activeBusiness.contentCalendar,
      addContentCalendarItem,
      updateContentStatus,
      deleteContentCalendarItem,
      promoCodes: activeBusiness.promoCodes,
      addPromoCode,
      togglePromoCode,
      salesDeals: activeBusiness.salesDeals,
      addSalesDeal,
      moveSalesDealStage,
      deleteSalesDeal,
      salesQuotations: activeBusiness.salesQuotations,
      addSalesQuotation,
      convertQuotationToInvoice,
      quickReplies: activeBusiness.quickReplies,
      invoices: activeBusiness.invoices,
      addInvoice,
      markInvoicePaid,
      cashflowEntries: activeBusiness.cashflowEntries,
      addCashflowEntry,
      deleteCashflowEntry,
      waGateway: activeBusiness.waGateway,
      updateWaGateway,
      waThreads: activeBusiness.waThreads,
      sendWaThreadMessage,
      simulateIncomingWaMessage,
      createDealFromWaThread,
      landingPage: activeBusiness.landingPage,
      updateLandingPage,
      regenerateLandingPageWithAi,
      leadWidget: activeBusiness.leadWidget,
      updateLeadWidget,
      submitLeadFromWidget,
      automationRules: activeBusiness.automationRules,
      toggleAutomationRule,
      companyName: activeBusiness.nama,
      accounts: apiMode === "live" && liveSession ? liveSession.akun : MOCK_DEMO.akun,
      activeRole,
      setActiveRole,
      sisaProsesAi,
      authSession,
      signInSession,
      signUpPurchaseBusiness,
      signOutSession,
      subscriptions,
      confirmSubscriptionPayment,
      extendSubscriptionDays,
      markSubscriptionExpired,
      themePreference,
      resolvedTheme,
      motionPreference,
      motionEnabled,
      systemReducedMotion,
      setMotionPreference,
      setThemePreference,
      toggleTheme,
      viewMode,
      setViewMode,
      commandOpen,
      setCommandOpen,
      toasts,
      toast,
      dismissToast,
      pushToast,
      profile: activeBusiness.profile,
      toggleProfileConfirm,
      updateProfileField,
      extractProfileFromUrlAction,
      onboardingDone: activeBusiness.onboardingDone,
      onboardingOpen,
      setOnboardingOpen,
      completeOnboarding,
      tourDone: activeBusiness.tourDone,
      tourOpen,
      tourStepIndex,
      startFeatureTour,
      closeFeatureTour,
      nextFeatureTourStep,
      prevFeatureTourStep,
      jumpFeatureTourStep,
      ragSettings: activeBusiness.ragSettings,
      ragDocuments: activeBusiness.ragDocuments,
      updateRagSettings,
      addRagDocument,
      toggleRagDocument,
      reindexRagDocuments,
      deleteRagDocument,
      integrations: activeBusiness.integrations,
      connectIntegration,
      disconnectIntegration,
      syncIntegrationNow,
      addCustomIntegration,
      dashboardRange,
      setDashboardRange,
      dashboardAiNote,
      briefAiFeasibility,
      lastAiEditedBlockId,
      setLastAiEditedBlockId,
      activeStrategyStage,
      setActiveStrategyStage,
      strategyBlocks: activeBusiness.strategyBlocks,
      updateStrategyBlock,
      updateStrategyBlockMeta,
      deleteStrategyBlock,
      addStrategyBlock,
      briefs: activeBusiness.briefs,
      activeBriefIndex: activeBusiness.activeBriefIndex,
      setActiveBriefIndex,
      briefChat: activeBusiness.briefChat,
      streamSteps,
      fillBriefBudget,
      updateBriefFields,
      sendBriefChat,
      submitBrief,
      decideBrief,
      createNewBriefVersion,
      tasks: activeBusiness.tasks,
      toggleTask,
      addTask,
      deleteTask,
      roleChat: activeBusiness.roleChat,
      sendRoleChat,
      captionAsset: activeBusiness.captionAsset,
      captionAssets: activeBusiness.captionAssets,
      activeCaptionId: activeBusiness.activeCaptionId,
      selectCaptionAsset,
      createCaptionAsset,
      updateCaption,
      advanceCaptionStatus,
      customers: activeBusiness.customers,
      addCustomer,
      importCustomersCsv,
      importReachCsv,
      selectSalesCustomer,
      salesMessage: activeBusiness.salesMessage,
      salesMessages: activeBusiness.salesMessages,
      activeSalesMessageId: activeBusiness.activeSalesMessageId,
      selectSalesMessage,
      updateSalesMessage,
      approveSalesMessage,
      markSalesMessageUsed,
      links: activeBusiness.links,
      addLink,
      deleteLink,
      recordLinkClick,
      evaluation: activeBusiness.evaluation,
      generateEvaluationSummary,
      subAgents: activeBusiness.subAgents,
      activeAgentId: activeBusiness.activeAgentId,
      setActiveAgentId,
      createSubAgent,
      updateSubAgent,
      deleteSubAgent,
      meetingMessages: activeBusiness.meetingMessages,
      meetingNotes: activeBusiness.meetingNotes,
      sendMeetingMessage,
      updateMeetingNotes,
      financeNote: activeBusiness.financeNote,
      updateFinanceNote,
      copilotMessages: activeBusiness.copilotMessages,
      runCopilotPrompt,
      clearCopilotChat,
      logs: activeBusiness.logs,
      resetDemo,
    }),
    [
      apiMode,
      liveApiBaseUrl,
      liveConnecting,
      liveError,
      liveBusyLabel,
      liveSession,
      liveQueueItems,
      liveMapStages,
      liveProfileExtractSteps,
      liveProfileExtractError,
      clearLiveProfileExtractError,
      connectLiveDemo,
      refreshLiveWorkspace,
      switchToLocalDemo,
      generateTasksWithAi,
      generateCaptionWithAi,
      generateSalesMessageWithAi,
      openLiveWhatsAppLink,
      activeBusiness,
      activeBusinessId,
      activeRole,
      activeStrategyStage,
      addLink,
      addStrategyBlock,
      advanceCaptionStatus,
      approveSalesMessage,
      authSession,
      briefAiFeasibility,
      businesses,
      clearCopilotChat,
      commandOpen,
      completeOnboarding,
      confirmSubscriptionPayment,
      createBusiness,
      addProduct,
      updateProduct,
      deleteProduct,
      selectCampaign,
      createCampaign,
      selectCaptionAsset,
      createCaptionAsset,
      selectSalesMessage,
      extractProfileFromUrlAction,
      importReachCsv,
      recordLinkClick,
      mvpFocusMode,
      toggleMvpFocusMode,
      updateSalesMessage,
      createNewBriefVersion,
      createSubAgent,
      dashboardAiNote,
      dashboardRange,
      decideBrief,
      deleteStrategyBlock,
      deleteSubAgent,
      dismissToast,
      extendSubscriptionDays,
      fillBriefBudget,
      generateEvaluationSummary,
      lastAiEditedBlockId,
      markSalesMessageUsed,
      markSubscriptionExpired,
      onboardingOpen,
      prevFeatureTourStep,
      pushToast,
      reindexRagDocuments,
      resetDemo,
      resolvedTheme,
      motionPreference,
      motionEnabled,
      systemReducedMotion,
      setMotionPreference,
      runCopilotPrompt,
      sendMeetingMessage,
      sendRoleChat,
      setActiveAgentId,
      setActiveBriefIndex,
      setActiveRole,
      setThemePreference,
      signInSession,
      signOutSession,
      signUpPurchaseBusiness,
      sisaProsesAi,
      startFeatureTour,
      streamSteps,
      submitBrief,
      subscriptions,
      switchBusiness,
      syncIntegrationNow,
      themePreference,
      toasts,
      toast,
      toggleProfileConfirm,
      toggleRagDocument,
      toggleTask,
      toggleTheme,
      tourOpen,
      tourStepIndex,
      updateCaption,
      updateFinanceNote,
      updateMeetingNotes,
      updateRagSettings,
      updateStrategyBlock,
      updateStrategyBlockMeta,
      viewMode,
      addCustomIntegration,
      addCustomer,
      addRagDocument,
      addTask,
      closeFeatureTour,
      connectIntegration,
      deleteLink,
      deleteRagDocument,
      deleteTask,
      disconnectIntegration,
      importCustomersCsv,
      jumpFeatureTourStep,
      nextFeatureTourStep,
      selectSalesCustomer,
      sendBriefChat,
      updateBriefFields,
      updateProfileField,
      updateSubAgent,
      setBusinessModel,
      addCreativeAsset,
      updateCreativeAssetStatus,
      addContentCalendarItem,
      updateContentStatus,
      deleteContentCalendarItem,
      addPromoCode,
      togglePromoCode,
      addSalesDeal,
      moveSalesDealStage,
      deleteSalesDeal,
      addSalesQuotation,
      convertQuotationToInvoice,
      addInvoice,
      markInvoicePaid,
      addCashflowEntry,
      deleteCashflowEntry,
      updateWaGateway,
      sendWaThreadMessage,
      simulateIncomingWaMessage,
      createDealFromWaThread,
      updateLandingPage,
      regenerateLandingPageWithAi,
      updateLeadWidget,
      submitLeadFromWidget,
      toggleAutomationRule,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppState(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppState harus dipakai di dalam AppProvider.");
  return ctx;
}
