import {
  createFlowkestraClient,
  FlowkestraApiError,
  type CampaignApiResponse,
  type CampaignSummaryApi,
  type LinkApiResponse,
  type ProcessStepApi,
} from "./client.ts";
import {
  createEmptyLiveProfile,
  formatLiveApiError,
  LIVE_DEMO_SESSION_STORAGE_KEY,
  mapApiAssetToUi,
  mapApiFindingsToUi,
  mapApiLinksToUi,
  mapApiLogsToUi,
  mapApiMessagesToUi,
  mapApiProfileToUi,
  mapApiQueueToDecisionItems,
  mapApiStageCardsToUi,
  mapApiTasksToUi,
} from "./liveAdapter.ts";
import type {
  CampaignMapStage,
  DecisionQueueItem,
} from "./fase0Helpers.ts";
import type {
  AccountInfo,
  AssetItem,
  BriefResponse,
  BusinessWorkspace,
  CampaignItem,
  CustomerItem,
  EvaluationResponse,
  ProductCatalogItem,
  ProfileMock,
  Role,
  StreamStep,
} from "./types.ts";

export interface LiveDemoSession {
  baseUrl: string;
  perusahaan: { id: string; nama: string };
  akun: AccountInfo[];
  sisaProsesAi: number;
}

export interface HydratedLiveData {
  profile: ProfileMock;
  products: ProductCatalogItem[];
  companyName: string;
  campaigns: CampaignItem[];
  activeCampaignId: string;
  customers: CustomerItem[];
  queueItems: DecisionQueueItem[];
  mapStages: CampaignMapStage[];
  activeBrief: BriefResponse | null;
}

const VALID_DEMO_ROLES = new Set<Role>(["owner", "kreatif", "marketing", "sales"]);

export function getRoleToken(
  session: LiveDemoSession | null,
  role: Role,
): string | null {
  if (!session) return null;
  const exact = session.akun.find((acc) => acc.peran === role);
  if (exact?.token) return exact.token;
  if (role === "finance") {
    return session.akun.find((acc) => acc.peran === "owner")?.token ?? null;
  }
  return session.akun[0]?.token ?? null;
}

export function getOwnerToken(session: LiveDemoSession | null): string | null {
  return getRoleToken(session, "owner");
}

export function readStoredLiveSession(baseUrl: string): LiveDemoSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LIVE_DEMO_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LiveDemoSession>;
    if (
      !parsed ||
      typeof parsed.baseUrl !== "string" ||
      parsed.baseUrl.replace(/\/+$/, "") !== baseUrl.replace(/\/+$/, "") ||
      !parsed.perusahaan?.id ||
      !Array.isArray(parsed.akun) ||
      parsed.akun.length === 0
    ) {
      return null;
    }
    return {
      baseUrl: parsed.baseUrl.replace(/\/+$/, ""),
      perusahaan: parsed.perusahaan,
      akun: parsed.akun.filter(
        (acc) => acc && VALID_DEMO_ROLES.has(acc.peran) && typeof acc.token === "string",
      ),
      sisaProsesAi:
        typeof parsed.sisaProsesAi === "number" ? parsed.sisaProsesAi : 40,
    };
  } catch {
    return null;
  }
}

export function persistLiveSession(session: LiveDemoSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!session) {
      window.localStorage.removeItem(LIVE_DEMO_SESSION_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      LIVE_DEMO_SESSION_STORAGE_KEY,
      JSON.stringify(session),
    );
  } catch {
    /* ignore storage quota errors */
  }
}

let inFlightDemoPromise: Promise<LiveDemoSession> | null = null;

export async function ensureLiveDemoSession(
  baseUrl: string,
  forceNew = false,
): Promise<LiveDemoSession> {
  const normalized = baseUrl.replace(/\/+$/, "");
  const client = createFlowkestraClient({ baseUrl: normalized });

  if (!forceNew) {
    const cached = readStoredLiveSession(normalized);
    if (cached) {
      const token = getOwnerToken(cached);
      if (token) {
        try {
          await client.getMe(token);
          return cached;
        } catch (err) {
          if (err instanceof FlowkestraApiError && err.status === 401) {
            persistLiveSession(null);
          } else {
            throw err;
          }
        }
      }
    }
  }

  if (inFlightDemoPromise && !forceNew) {
    return inFlightDemoPromise;
  }

  const run = async (): Promise<LiveDemoSession> => {
    const demo = await client.createDemo();
    const session: LiveDemoSession = {
      baseUrl: normalized,
      perusahaan: demo.perusahaan,
      akun: demo.akun,
      sisaProsesAi: demo.sisa_proses_ai,
    };
    persistLiveSession(session);
    return session;
  };

  inFlightDemoPromise = run().finally(() => {
    inFlightDemoPromise = null;
  });
  return inFlightDemoPromise;
}

export function createPlaceholderBrief(
  campaignId = "cmp_live_empty",
  companyCap = 15,
): BriefResponse {
  return {
    id: `brf_empty_${campaignId}`,
    campaign_id: campaignId,
    versi: 1,
    status: "draf",
    isi: {
      nama_campaign: null,
      tujuan: null,
      audiens: null,
      produk: null,
      harga_normal: null,
      diskon_persen: null,
      diskon_sales_maks_persen: null,
      kode_promo: null,
      channel: [],
      anggaran_rupiah: null,
      tanggal_mulai: null,
      tanggal_selesai: null,
      target_reach: null,
      target_klik_wa: null,
      target_order: null,
    },
    hitungan: {
      harga_promo: null,
      batas_diskon_persen: companyCap,
      bagian_kosong: [
        "nama_campaign",
        "tujuan",
        "audiens",
        "produk",
        "harga_normal",
        "diskon_persen",
        "diskon_sales_maks_persen",
        "kode_promo",
        "channel",
        "anggaran_rupiah",
        "tanggal_mulai",
        "tanggal_selesai",
        "target_reach",
        "target_klik_wa",
        "target_order",
      ],
      bisa_diajukan: false,
    },
    catatan: null,
    diputuskan_oleh: null,
    diputuskan_pada: null,
  };
}

export function createPlaceholderAsset(
  jenis: "caption" | "pesan",
  briefId = "brf_empty",
  briefVersi = 1,
): AssetItem {
  return {
    id: `ast_empty_${jenis}`,
    jenis,
    brief_id: briefId,
    brief_versi: briefVersi,
    pelanggan: null,
    isi: "",
    diskon_persen: 0,
    status: "ditahan",
    pelanggaran: [
      {
        aturan: "P-08",
        pesan:
          jenis === "caption"
            ? "Belum ada caption. Buat draf caption pakai AI setelah brief disetujui Owner."
            : "Belum ada pesan WhatsApp. Pilih pelanggan lalu buat draf pesan pakai AI.",
      },
    ],
  };
}

export function createPlaceholderEvaluation(
  campaignId = "cmp_live_empty",
): EvaluationResponse {
  return {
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
  };
}

export function buildEmptyLiveWorkspace(
  session: LiveDemoSession,
  template: BusinessWorkspace,
): BusinessWorkspace {
  const placeholderBrief = createPlaceholderBrief("cmp_live_none", 0);
  const emptyCap = createPlaceholderAsset("caption", placeholderBrief.id, 1);
  const emptyMsg = createPlaceholderAsset("pesan", placeholderBrief.id, 1);
  return {
    ...template,
    id: session.perusahaan.id,
    nama: session.perusahaan.nama,
    inisial: session.perusahaan.nama
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "FK",
    profile: createEmptyLiveProfile(),
    products: [],
    campaigns: [],
    activeCampaignId: "",
    briefs: [placeholderBrief],
    activeBriefIndex: 0,
    briefChat: [],
    researchFindings: [],
    tasks: [],
    captionAsset: emptyCap,
    captionAssets: [emptyCap],
    activeCaptionId: emptyCap.id,
    salesMessage: emptyMsg,
    salesMessages: [emptyMsg],
    activeSalesMessageId: emptyMsg.id,
    customers: [],
    links: [],
    evaluation: createPlaceholderEvaluation("cmp_live_none"),
    logs: [],
    lastCsvReport: null,
    lastReachReport: null,
  };
}

export function mapProcessStepsToUi(steps: ProcessStepApi[]): StreamStep[] {
  return steps.map((step) => ({
    urutan: step.urutan,
    nama: step.nama,
    ringkasan: step.ringkasan,
  }));
}

export function normalizeBriefResponse(
  brief: BriefResponse,
  fallbackCap = 0,
): BriefResponse {
  return {
    ...brief,
    isi: {
      ...brief.isi,
      channel: Array.isArray(brief.isi?.channel) ? brief.isi.channel : [],
    },
    hitungan: {
      ...brief.hitungan,
      batas_diskon_persen:
        brief.hitungan?.batas_diskon_persen ?? fallbackCap,
      bagian_kosong: Array.isArray(brief.hitungan?.bagian_kosong)
        ? brief.hitungan.bagian_kosong
        : [],
      bisa_diajukan: Boolean(brief.hitungan?.bisa_diajukan),
      harga_promo: brief.hitungan?.harga_promo ?? null,
    },
  };
}

export async function fetchLiveCampaignBundle(
  session: LiveDemoSession,
  activeRole: Role,
  campaignId: string,
  allSummaries: CampaignSummaryApi[],
  companyCap: number,
): Promise<{
  campaign: CampaignItem;
  mapStages: CampaignMapStage[];
  logs: ReturnType<typeof mapApiLogsToUi>;
}> {
  const token = getRoleToken(session, activeRole);
  const client = createFlowkestraClient({ baseUrl: session.baseUrl, token });

  const detailRes = await client.getCampaign(campaignId);
  const hasApprovedBrief = detailRes.brief_aktif !== null;
  const canReadMessages =
    activeRole === "kreatif" ||
    activeRole === "marketing" ||
    activeRole === "sales";
  const canReadAssets = activeRole === "marketing" || activeRole === "sales";

  const [
    messagesRes,
    findingsRes,
    assetsRes,
    tasksRes,
    linksRes,
    evalRes,
    mapRes,
    logsRes,
  ] = await Promise.all([
    canReadMessages
      ? client.listMessages(campaignId).catch(() => [])
      : Promise.resolve([]),
    client.listFindings(campaignId).catch(() => []),
    canReadAssets
      ? client.listAssets(campaignId).catch(() => [])
      : Promise.resolve([]),
    client.listTasks(campaignId).catch(() => []),
    client.listLinks(campaignId).catch(() => [] as LinkApiResponse[]),
    hasApprovedBrief
      ? client
          .getEvaluation(campaignId)
          .catch(() => createPlaceholderEvaluation(campaignId))
      : Promise.resolve(createPlaceholderEvaluation(campaignId)),
    hasApprovedBrief
      ? client.getCampaignMap(campaignId).catch(() => [])
      : Promise.resolve([]),
    client.listCampaignLog(campaignId).catch(() => []),
  ]);

  const briefs: BriefResponse[] = [];
  if (detailRes.brief_dikerjakan) {
    briefs.push(normalizeBriefResponse(detailRes.brief_dikerjakan, companyCap));
  }
  if (
    detailRes.brief_aktif &&
    !briefs.some((item) => item.id === detailRes.brief_aktif?.id)
  ) {
    briefs.push(normalizeBriefResponse(detailRes.brief_aktif, companyCap));
  }
  if (briefs.length === 0 && detailRes.brief_terakhir) {
    try {
      const latest = await client.getBrief(detailRes.brief_terakhir.id);
      briefs.push(normalizeBriefResponse(latest, companyCap));
    } catch {
      /* fallback below */
    }
  }
  if (briefs.length === 0) {
    briefs.push(createPlaceholderBrief(campaignId, companyCap));
  }

  const mappedAssets = assetsRes.map(mapApiAssetToUi);
  const captions = mappedAssets.filter((item) => item.jenis === "caption");
  const messages = mappedAssets.filter((item) => item.jenis === "pesan");
  const activeBrief = briefs[0];
  const captionAsset =
    captions[0] ?? createPlaceholderAsset("caption", activeBrief.id, activeBrief.versi);
  const salesMessage =
    messages[0] ?? createPlaceholderAsset("pesan", activeBrief.id, activeBrief.versi);

  const summary = allSummaries.find((s) => s.id === campaignId);
  const status: CampaignItem["status"] = evalRes.selesai
    ? "selesai"
    : detailRes.brief_aktif
      ? "berjalan"
      : "draf";

  const campaign: CampaignItem = {
    id: detailRes.id,
    nama: detailRes.nama || summary?.nama || "Campaign",
    status,
    briefs,
    activeBriefIndex: 0,
    briefChat: mapApiMessagesToUi(messagesRes),
    streamSteps: [],
    researchFindings: mapApiFindingsToUi(findingsRes),
    tasks: mapApiTasksToUi(tasksRes),
    captionAsset,
    captionAssets: captions.length > 0 ? captions : [captionAsset],
    activeCaptionId: captionAsset.id,
    salesMessage,
    salesMessages: messages.length > 0 ? messages : [salesMessage],
    activeSalesMessageId: salesMessage.id,
    links: mapApiLinksToUi(linksRes),
    evaluation: evalRes,
    lastReachReport: null,
  };

  return {
    campaign,
    mapStages: mapApiStageCardsToUi(mapRes),
    logs: mapApiLogsToUi(logsRes, campaignId),
  };
}

export async function hydrateLiveWorkspace(
  session: LiveDemoSession,
  activeRole: Role,
  preferredCampaignId?: string,
): Promise<{
  profile: ProfileMock;
  products: ProductCatalogItem[];
  companyName: string;
  campaignSummaries: CampaignSummaryApi[];
  activeCampaignBundle: Awaited<ReturnType<typeof fetchLiveCampaignBundle>> | null;
  customers: CustomerItem[];
  queueItems: DecisionQueueItem[];
  error: string | null;
}> {
  const token = getRoleToken(session, activeRole);
  const client = createFlowkestraClient({ baseUrl: session.baseUrl, token });

  let profile = createEmptyLiveProfile();
  let products: ProductCatalogItem[] = [];
  let companyName = session.perusahaan.nama;
  let companyCap = 0;

  try {
    const apiProfile = await client.getProfile();
    const mapped = mapApiProfileToUi(apiProfile);
    profile = mapped.profile;
    products = mapped.products;
    companyCap = apiProfile.isi.batas_diskon_persen ?? 0;
    if (apiProfile.isi.nama?.trim()) {
      companyName = apiProfile.isi.nama.trim();
    }
  } catch (err) {
    if (
      err instanceof FlowkestraApiError &&
      (err.status === 404 || err.kode === "PROFIL_TIDAK_DITEMUKAN")
    ) {
      profile = createEmptyLiveProfile();
      products = [];
    } else {
      return {
        profile,
        products,
        companyName,
        campaignSummaries: [],
        activeCampaignBundle: null,
        customers: [],
        queueItems: [],
        error: formatLiveApiError(err).pesan,
      };
    }
  }

  const [campaignSummaries, customers, queueRaw] = await Promise.all([
    client.listCampaigns().catch(() => [] as CampaignSummaryApi[]),
    activeRole === "sales"
      ? client.listCustomers().catch(() => [] as CustomerItem[])
      : Promise.resolve([] as CustomerItem[]),
    client.getQueue().catch(() => []),
  ]);

  const targetCampaignId =
    preferredCampaignId &&
    campaignSummaries.some((item) => item.id === preferredCampaignId)
      ? preferredCampaignId
      : campaignSummaries[0]?.id ?? "";

  let activeCampaignBundle: Awaited<ReturnType<typeof fetchLiveCampaignBundle>> | null =
    null;
  if (targetCampaignId) {
    activeCampaignBundle = await fetchLiveCampaignBundle(
      session,
      activeRole,
      targetCampaignId,
      campaignSummaries,
      companyCap,
    );
  }

  return {
    profile,
    products,
    companyName,
    campaignSummaries,
    activeCampaignBundle,
    customers,
    queueItems: mapApiQueueToDecisionItems(queueRaw, activeRole),
    error: null,
  };
}

export function buildCampaignListItemFromSummary(
  summary: CampaignSummaryApi,
  activeBundle: CampaignItem | null,
): CampaignItem {
  if (activeBundle && activeBundle.id === summary.id) {
    return activeBundle;
  }
  const placeholderBrief = createPlaceholderBrief(summary.id, 0);
  const emptyCap = createPlaceholderAsset("caption", placeholderBrief.id, 1);
  const emptyMsg = createPlaceholderAsset("pesan", placeholderBrief.id, 1);
  return {
    id: summary.id,
    nama: summary.nama,
    status: "draf",
    briefs: [placeholderBrief],
    activeBriefIndex: 0,
    briefChat: [],
    streamSteps: [],
    researchFindings: [],
    tasks: [],
    captionAsset: emptyCap,
    captionAssets: [emptyCap],
    activeCaptionId: emptyCap.id,
    salesMessage: emptyMsg,
    salesMessages: [emptyMsg],
    activeSalesMessageId: emptyMsg.id,
    links: [],
    evaluation: createPlaceholderEvaluation(summary.id),
    lastReachReport: null,
  };
}

export function applyCampaignDetailBriefs(
  detail: CampaignApiResponse,
  existing: BriefResponse[],
): BriefResponse[] {
  const next: BriefResponse[] = [];
  if (detail.brief_dikerjakan) next.push(detail.brief_dikerjakan);
  if (detail.brief_aktif && !next.some((b) => b.id === detail.brief_aktif?.id)) {
    next.push(detail.brief_aktif);
  }
  return next.length > 0 ? next : existing;
}
