"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createIdempotencyGuard } from "@/api/idempotency";
import { formatDurationSeconds } from "./copilotMedia";
import {
  computeNextThemePreference,
  notifyThemeSubscribers,
  persistThemePreference,
  readStoredThemePreference,
  readSystemDark,
  resolveTheme,
  runThemeCircularReveal,
  subscribeSystemDark,
  subscribeThemePreference,
  syncColorSchemeMeta,
  type ResolvedTheme,
  type ThemePreference,
} from "./theme";
import {
  INITIAL_FINANCE_NOTE,
  INITIAL_MEETING_MESSAGES,
  INITIAL_MEETING_NOTES,
  INITIAL_STRATEGY_BLOCKS,
  INITIAL_SUBAGENTS,
  MOCK_BRIEF_CHAT,
  MOCK_BRIEF_V1,
  MOCK_CAPTION_ASSET,
  MOCK_CUSTOMERS,
  MOCK_DEMO,
  MOCK_EVALUATION_DEC,
  MOCK_LINKS,
  MOCK_LOGS,
  MOCK_PROFILE,
  MOCK_ROLE_CHAT,
  MOCK_SALES_MESSAGE,
  MOCK_STREAM_STEPS,
  MOCK_TASKS,
  ROLE_META,
  STRATEGY_STAGE_META,
} from "@/api/mock";
import type {
  AccountInfo,
  AssetItem,
  BriefResponse,
  CampaignLinkItem,
  ChatMessage,
  CopilotAudioAttachment,
  CopilotImageAttachment,
  CopilotMessage,
  CustomerItem,
  DashboardRangeKey,
  EvaluationResponse,
  FinanceNote,
  LogItem,
  MeetingMessage,
  OnboardingInput,
  ProfileMock,
  Role,
  StrategyBlock,
  StrategyStageKey,
  StreamStep,
  SubAgentItem,
  TaskItem,
  ViewMode,
} from "@/api/types";

export interface ToastItem {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

interface AppState {
  companyName: string;
  accounts: AccountInfo[];
  activeRole: Role;
  setActiveRole: (role: Role) => void;
  sisaProsesAi: number;
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setThemePreference: (
    pref: ThemePreference,
    origin?: { x: number; y: number },
  ) => void;
  toggleTheme: (origin?: { x: number; y: number }) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  toast: ToastItem | null;
  dismissToast: () => void;
  pushToast: (message: string, onUndo?: () => void, undoLabel?: string) => void;
  profile: ProfileMock;
  toggleProfileConfirm: () => void;
  onboardingDone: boolean;
  onboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;
  completeOnboarding: (input: OnboardingInput) => void;
  dashboardRange: DashboardRangeKey;
  setDashboardRange: (range: DashboardRangeKey) => void;
  dashboardAiNote: string | null;
  briefAiFeasibility: string | null;
  activeStrategyStage: StrategyStageKey;
  setActiveStrategyStage: (stage: StrategyStageKey) => void;
  strategyBlocks: StrategyBlock[];
  updateStrategyBlock: (
    id: string,
    isi: string,
    diubahOleh?: StrategyBlock["diubahOleh"],
  ) => void;
  addStrategyBlock: (
    tahap: StrategyStageKey,
    kerangka: string,
    judul: string,
    isi: string,
    diubahOleh?: StrategyBlock["diubahOleh"],
  ) => void;
  briefs: BriefResponse[];
  activeBriefIndex: number;
  setActiveBriefIndex: (index: number) => void;
  briefChat: ChatMessage[];
  streamSteps: StreamStep[];
  fillBriefBudget: (amount: number) => { ok: boolean; error?: string };
  submitBrief: () => { ok: boolean; error?: string };
  decideBrief: (
    decision: "setujui" | "revisi" | "tolak",
    note: string,
  ) => { ok: boolean; error?: string };
  createNewBriefVersion: () => { ok: boolean; error?: string };
  tasks: TaskItem[];
  toggleTask: (id: string) => void;
  roleChat: Record<"marketing" | "sales", ChatMessage[]>;
  sendRoleChat: (role: "marketing" | "sales", text: string) => void;
  captionAsset: AssetItem;
  updateCaption: (isi: string, diskonPersen: number) => void;
  advanceCaptionStatus: (
    status: "disetujui" | "dipakai",
  ) => { ok: boolean; error?: string };
  customers: CustomerItem[];
  salesMessage: AssetItem;
  approveSalesMessage: () => { ok: boolean; error?: string };
  markSalesMessageUsed: () => { ok: boolean; error?: string };
  links: CampaignLinkItem[];
  addLink: (
    kanal: string,
    tujuan: "whatsapp" | "halaman",
  ) => { ok: boolean; error?: string };
  evaluation: EvaluationResponse;
  generateEvaluationSummary: () => void;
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

function cloneInitialBriefs(): BriefResponse[] {
  return [structuredClone(MOCK_BRIEF_V1)];
}

function createInitialCopilotMessages(): CopilotMessage[] {
  return [
    {
      id: "cp_init",
      pengirim: "ai",
      agentNama: "Flowkestra Utama",
      konteksRoute: "/",
      teks: "Saya mengikuti konteks halaman yang Anda buka dan memori perusahaan aktif. Minta saya menyusun draf di kanvas. Keputusan setujui, kirim, atau unggah tetap Anda klik sendiri.",
      waktu: "Siap",
    },
  ];
}

function extractBudgetFromPrompt(text: string): number | null {
  const match = text.match(/(\d[\d.\s]{2,})/);
  if (!match) return null;
  const digits = match[1].replace(/[^\d]/g, "");
  const num = Number(digits);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num);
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
  if (route.startsWith("/riwayat")) return "Riwayat";
  return "Ruang kerja";
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [companyName, setCompanyName] = useState<string>(MOCK_DEMO.perusahaan.nama);
  const [activeRole, setActiveRoleState] = useState<Role>("owner");
  const [viewMode, setViewMode] = useState<ViewMode>("normal");
  const [commandOpen, setCommandOpen] = useState(false);
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [sisaProsesAi, setSisaProsesAi] = useState<number>(MOCK_DEMO.sisa_proses_ai);
  const [profile, setProfile] = useState<ProfileMock>(() => structuredClone(MOCK_PROFILE));
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [dashboardRange, setDashboardRange] = useState<DashboardRangeKey>("30d");
  const [dashboardAiNote, setDashboardAiNote] = useState<string | null>(null);
  const [briefAiFeasibility, setBriefAiFeasibility] = useState<string | null>(null);
  const [activeStrategyStage, setActiveStrategyStage] = useState<StrategyStageKey>("audit");
  const [strategyBlocks, setStrategyBlocks] = useState<StrategyBlock[]>(() =>
    structuredClone(INITIAL_STRATEGY_BLOCKS),
  );
  const [briefs, setBriefs] = useState<BriefResponse[]>(cloneInitialBriefs);
  const [activeBriefIndex, setActiveBriefIndex] = useState(0);
  const [briefChat, setBriefChat] = useState<ChatMessage[]>(() =>
    structuredClone(MOCK_BRIEF_CHAT),
  );
  const [streamSteps] = useState<StreamStep[]>(() => structuredClone(MOCK_STREAM_STEPS));
  const [tasks, setTasks] = useState<TaskItem[]>(() => structuredClone(MOCK_TASKS));
  const [roleChat, setRoleChat] = useState<Record<"marketing" | "sales", ChatMessage[]>>(() =>
    structuredClone(MOCK_ROLE_CHAT),
  );
  const [captionAsset, setCaptionAsset] = useState<AssetItem>(() =>
    structuredClone(MOCK_CAPTION_ASSET),
  );
  const [customers] = useState<CustomerItem[]>(() => structuredClone(MOCK_CUSTOMERS));
  const [salesMessage, setSalesMessage] = useState<AssetItem>(() =>
    structuredClone(MOCK_SALES_MESSAGE),
  );
  const [links, setLinks] = useState<CampaignLinkItem[]>(() => structuredClone(MOCK_LINKS));
  const [evaluation, setEvaluation] = useState<EvaluationResponse>(() =>
    structuredClone(MOCK_EVALUATION_DEC),
  );
  const [subAgents, setSubAgents] = useState<SubAgentItem[]>(() =>
    structuredClone(INITIAL_SUBAGENTS),
  );
  const [activeAgentId, setActiveAgentId] = useState<string>("agent_utama");
  const [meetingMessages, setMeetingMessages] = useState<MeetingMessage[]>(() =>
    structuredClone(INITIAL_MEETING_MESSAGES),
  );
  const [meetingNotes, setMeetingNotes] = useState<string>(INITIAL_MEETING_NOTES);
  const [financeNote, setFinanceNote] = useState<FinanceNote>(() =>
    structuredClone(INITIAL_FINANCE_NOTE),
  );
  const [copilotMessages, setCopilotMessages] = useState<CopilotMessage[]>(
    createInitialCopilotMessages,
  );
  const [logs, setLogs] = useState<LogItem[]>(() => structuredClone(MOCK_LOGS));

  const idCounterRef = useRef(100);
  const guardRef = useRef(createIdempotencyGuard(1000));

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

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const pushToast = useCallback(
    (message: string, onUndo?: () => void, undoLabel = "Urungkan") => {
      setToast({
        id: nextId("toast"),
        message,
        undoLabel: onUndo ? undoLabel : undefined,
        onUndo,
      });
    },
    [nextId],
  );

  const appendLog = useCallback(
    (kategori: LogItem["kategori"], aksi: string, role: Role) => {
      setLogs((prev) => [
        {
          id: nextId("log"),
          kategori,
          pelaku: ROLE_META[role].label,
          peran: role,
          aksi,
          waktu: "Baru saja",
        },
        ...prev,
      ]);
    },
    [nextId],
  );

  const setActiveRole = useCallback(
    (role: Role) => {
      setActiveRoleState(role);
      pushToast(`Berpindah ke peran ${ROLE_META[role].label}.`);
    },
    [pushToast],
  );

  const toggleProfileConfirm = useCallback(() => {
    if (activeRole !== "owner") return;
    if (!guardRef.current.tryAcquire(`profile-confirm:${profile.status}`)) return;
    const prevSnapshot = structuredClone(profile);
    const nextStatus = profile.status === "dikonfirmasi" ? "draf" : "dikonfirmasi";
    setProfile((prev) => ({
      ...prev,
      status: nextStatus,
      diperbarui_oleh: "Owner",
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
      () => setProfile(prevSnapshot),
    );
  }, [activeRole, appendLog, profile, pushToast]);

  const completeOnboarding = useCallback(
    (input: OnboardingInput) => {
      if (!guardRef.current.tryAcquire(`onboarding:${input.namaPerusahaan}`)) return;
      const prevCompany = companyName;
      const prevProfile = structuredClone(profile);
      const prevDone = onboardingDone;

      const cleanName = input.namaPerusahaan.trim() || companyName;
      const cleanUrl = input.punyaLandingPage ? input.urlHalaman.trim() : "";
      const sourceLabel = cleanUrl
        ? `Setup AI: ${cleanUrl}`
        : "Setup AI (manual)";
      const nextStatus = activeRole === "owner" ? "dikonfirmasi" : "draf";

      setCompanyName(cleanName);
      setProfile((prev) => ({
        status: nextStatus,
        versi: prev.versi + 1,
        diperbarui_oleh: ROLE_META[activeRole].label,
        url_halaman: cleanUrl,
        bagian: prev.bagian.map((item) => {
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
          if (item.kunci === "manfaat_boleh_diklaim" && input.manfaatBolehDiklaim.trim()) {
            return { ...item, nilai: input.manfaatBolehDiklaim.trim(), sumber: sourceLabel };
          }
          if (item.kunci === "kata_terlarang" && input.kataTerlarang.trim()) {
            return { ...item, nilai: input.kataTerlarang.trim(), sumber: sourceLabel };
          }
          return item;
        }),
      }));

      setOnboardingDone(true);
      setOnboardingOpen(false);
      appendLog("profil", `Memperbarui memori bisnis ${cleanName} (${nextStatus}).`, activeRole);
      pushToast(`Memori ${cleanName} disimpan.`, () => {
        setCompanyName(prevCompany);
        setProfile(prevProfile);
        setOnboardingDone(prevDone);
      });
    },
    [activeRole, appendLog, companyName, onboardingDone, profile, pushToast],
  );

  const updateStrategyBlock = useCallback(
    (id: string, isi: string, diubahOleh: StrategyBlock["diubahOleh"] = "pengguna") => {
      setStrategyBlocks((prev) =>
        prev.map((block) => (block.id === id ? { ...block, isi, diubahOleh } : block)),
      );
    },
    [],
  );

  const addStrategyBlock = useCallback(
    (
      tahap: StrategyStageKey,
      kerangka: string,
      judul: string,
      isi: string,
      diubahOleh: StrategyBlock["diubahOleh"] = "pengguna",
    ) => {
      const prevSnapshot = structuredClone(strategyBlocks);
      const id = nextId("str");
      setStrategyBlocks((prev) => [
        ...prev,
        {
          id,
          tahap,
          kerangka: kerangka.trim() || "Catatan",
          judul: judul.trim() || "Catatan baru",
          isi: isi.trim() || "Belum diisi.",
          diubahOleh,
        },
      ]);
      appendLog(
        "strategi",
        `Menambah catatan ${STRATEGY_STAGE_META[tahap].judul}: ${judul.trim() || "Catatan"}.`,
        activeRole,
      );
      pushToast("Catatan ditambahkan ke kanvas.", () => setStrategyBlocks(prevSnapshot));
    },
    [activeRole, appendLog, nextId, pushToast, strategyBlocks],
  );

  const fillBriefBudget = useCallback(
    (amount: number) => {
      if (activeRole !== "kreatif") {
        return { ok: false, error: "Hanya Tim Kreatif yang dapat mengubah draf brief." };
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: "Masukkan anggaran lebih dari 0 rupiah." };
      }
      if (!guardRef.current.tryAcquire(`budget:${activeBriefIndex}:${Math.round(amount)}`)) {
        return { ok: true };
      }
      const prevBriefs = structuredClone(briefs);
      setBriefs((prev) =>
        prev.map((brief, idx) => {
          if (idx !== activeBriefIndex) return brief;
          const remaining = brief.hitungan.bagian_kosong.filter(
            (field) => field !== "anggaran_rupiah",
          );
          return {
            ...brief,
            isi: { ...brief.isi, anggaran_rupiah: Math.round(amount) },
            hitungan: {
              ...brief.hitungan,
              bagian_kosong: remaining,
              bisa_diajukan: remaining.length === 0,
            },
          };
        }),
      );
      setBriefChat((prev) => [
        ...prev,
        {
          id: nextId("msg"),
          pengirim: "pengguna",
          nama: "Tim Kreatif",
          teks: `Anggaran diisi Rp${new Intl.NumberFormat("id-ID").format(Math.round(amount))}.`,
          waktu: "Baru saja",
        },
      ]);
      appendLog("brief", "Melengkapi anggaran pada draf brief.", activeRole);
      pushToast("Anggaran brief disimpan.", () => setBriefs(prevBriefs));
      return { ok: true };
    },
    [activeBriefIndex, activeRole, appendLog, briefs, nextId, pushToast],
  );

  const submitBrief = useCallback(() => {
    const current = briefs[activeBriefIndex];
    if (!current) return { ok: false, error: "Brief tidak ditemukan." };
    if (activeRole !== "kreatif") {
      return { ok: false, error: "Hanya Tim Kreatif yang dapat mengajukan brief." };
    }
    if (!current.hitungan.bisa_diajukan) {
      return { ok: false, error: "Lengkapi anggaran sebelum meminta persetujuan." };
    }
    if (current.status !== "draf" && current.status !== "perlu_revisi") {
      return { ok: false, error: "Brief sudah diajukan atau selesai diputuskan." };
    }
    if (!guardRef.current.tryAcquire(`submit-brief:${current.id}`)) return { ok: true };
    const prevBriefs = structuredClone(briefs);
    setBriefs((prev) =>
      prev.map((b, idx) =>
        idx === activeBriefIndex ? { ...b, status: "diajukan", catatan: null } : b,
      ),
    );
    appendLog("brief", `Mengajukan brief versi ${current.versi} ke Owner.`, activeRole);
    pushToast(`Brief versi ${current.versi} diajukan.`, () => setBriefs(prevBriefs));
    return { ok: true };
  }, [activeBriefIndex, activeRole, appendLog, briefs, pushToast]);

  const decideBrief = useCallback(
    (decision: "setujui" | "revisi" | "tolak", note: string) => {
      const current = briefs[activeBriefIndex];
      if (!current) return { ok: false, error: "Brief tidak ditemukan." };
      if (activeRole !== "owner") {
        return { ok: false, error: "Hanya Owner yang dapat memutuskan brief." };
      }
      if (current.status !== "diajukan") {
        return {
          ok: false,
          error: "Brief belum diajukan oleh Tim Kreatif.",
        };
      }
      const trimmed = note.trim();
      if ((decision === "revisi" || decision === "tolak") && !trimmed) {
        return {
          ok: false,
          error: "Catatan wajib diisi saat meminta revisi atau menolak.",
        };
      }
      if (trimmed.length > 1000) {
        return { ok: false, error: "Catatan maksimal 1.000 karakter." };
      }
      if (!guardRef.current.tryAcquire(`decide:${current.id}:${decision}`)) return { ok: true };

      const prevBriefs = structuredClone(briefs);
      const nextStatus =
        decision === "setujui"
          ? "disetujui"
          : decision === "revisi"
            ? "perlu_revisi"
            : "ditolak";

      setBriefs((prev) =>
        prev.map((b, idx) => {
          if (decision === "setujui" && b.status === "disetujui" && idx !== activeBriefIndex) {
            return { ...b, status: "digantikan" };
          }
          if (idx !== activeBriefIndex) return b;
          return {
            ...b,
            status: nextStatus,
            catatan: trimmed || null,
            diputuskan_oleh: "usr_owner_mock",
            diputuskan_pada: new Date().toISOString(),
          };
        }),
      );
      const label =
        decision === "setujui"
          ? "disetujui"
          : decision === "revisi"
            ? "diminta revisi"
            : "ditolak";
      appendLog("brief", `Brief versi ${current.versi} ${label}.`, activeRole);
      pushToast(`Brief versi ${current.versi} ${label}.`, () => setBriefs(prevBriefs));
      return { ok: true };
    },
    [activeBriefIndex, activeRole, appendLog, briefs, pushToast],
  );

  const createNewBriefVersion = useCallback(() => {
    if (activeRole !== "kreatif") {
      return { ok: false, error: "Hanya Tim Kreatif yang dapat membuat versi baru." };
    }
    if (!guardRef.current.tryAcquire(`new-version:${briefs.length}`)) return { ok: true };
    const prevBriefs = structuredClone(briefs);
    const prevIdx = activeBriefIndex;
    const latest = briefs[briefs.length - 1];
    if (!latest) return { ok: false, error: "Brief awal tidak ditemukan." };
    const nextVersion = latest.versi + 1;
    const copy: BriefResponse = {
      ...structuredClone(latest),
      id: `brf_${nextVersion}`,
      versi: nextVersion,
      status: "draf",
      catatan: null,
      diputuskan_oleh: null,
      diputuskan_pada: null,
    };
    setBriefs((prev) => [...prev, copy]);
    setActiveBriefIndex(briefs.length);
    appendLog("brief", `Membuat draf brief versi ${nextVersion}.`, activeRole);
    pushToast(`Draf versi ${nextVersion} dibuat.`, () => {
      setBriefs(prevBriefs);
      setActiveBriefIndex(prevIdx);
    });
    return { ok: true };
  }, [activeBriefIndex, activeRole, appendLog, briefs, pushToast]);

  const toggleTask = useCallback(
    (id: string) => {
      const target = tasks.find((t) => t.id === id);
      if (!target || activeRole !== target.peran) return;
      const prevTasks = structuredClone(tasks);
      setTasks((prev) =>
        prev.map((item) => (item.id === id ? { ...item, selesai: !item.selesai } : item)),
      );
      appendLog(
        "brief",
        `${target.selesai ? "Membuka kembali" : "Menyelesaikan"} tugas ${ROLE_META[target.peran].label}.`,
        activeRole,
      );
      pushToast(
        target.selesai ? "Tugas dibuka kembali." : "Tugas ditandai selesai.",
        () => setTasks(prevTasks),
      );
    },
    [activeRole, appendLog, pushToast, tasks],
  );

  const sendRoleChat = useCallback(
    (role: "marketing" | "sales", text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (!guardRef.current.tryAcquire(`role-chat:${role}:${trimmed}`)) return;
      setRoleChat((prev) => ({
        ...prev,
        [role]: [
          ...prev[role],
          {
            id: nextId("u"),
            pengirim: "pengguna",
            nama: ROLE_META[role].label,
            teks: trimmed,
            waktu: "Baru saja",
          },
          {
            id: nextId("a"),
            pengirim: "ai",
            nama: "Flowkestra",
            teks: "Tercatat. Saat tersambung ke backend, jawaban mengacu pada profil terkonfirmasi dan brief aktif.",
            waktu: "Baru saja",
          },
        ],
      }));
      setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
    },
    [nextId],
  );

  const updateCaption = useCallback(
    (isi: string, diskonPersen: number) => {
      if (!guardRef.current.tryAcquire(`caption:${diskonPersen}:${isi}`)) return;
      const prevSnapshot = structuredClone(captionAsset);
      const matches = diskonPersen === MOCK_BRIEF_V1.isi.diskon_persen;
      const containsWrongTwenty = /20\s*%/.test(isi);
      const hasViolation = !matches || containsWrongTwenty;

      setCaptionAsset((prev) => ({
        ...prev,
        isi,
        diskon_persen: diskonPersen,
        status: hasViolation ? "ditahan" : "lolos",
        pelanggaran: hasViolation
          ? [
              {
                aturan: "P-01",
                pesan: `Diskon caption harus sama dengan diskon campaign (${MOCK_BRIEF_V1.isi.diskon_persen}%).`,
              },
            ]
          : [],
      }));
      appendLog(
        "aset",
        hasViolation
          ? "Caption diperiksa ulang: masih ditahan."
          : "Caption diperiksa ulang: lolos pemeriksaan.",
        activeRole,
      );
      pushToast(
        hasViolation ? "Caption masih ditahan (P-01)." : "Caption lolos pemeriksaan.",
        () => setCaptionAsset(prevSnapshot),
      );
    },
    [activeRole, appendLog, captionAsset, pushToast],
  );

  const advanceCaptionStatus = useCallback(
    (status: "disetujui" | "dipakai") => {
      if (activeRole !== "marketing") {
        return { ok: false, error: "Hanya Tim Marketing yang dapat menyetujui caption." };
      }
      if (status === "disetujui" && captionAsset.status === "ditahan") {
        return { ok: false, error: "Caption yang ditahan belum dapat disetujui." };
      }
      if (status === "dipakai" && captionAsset.status !== "disetujui") {
        return { ok: false, error: "Setujui caption terlebih dahulu." };
      }
      if (!guardRef.current.tryAcquire(`caption-status:${status}`)) return { ok: true };
      const prevSnapshot = structuredClone(captionAsset);
      setCaptionAsset((prev) => ({ ...prev, status }));
      appendLog(
        "aset",
        status === "disetujui" ? "Menyetujui caption." : "Menandai caption sudah diunggah.",
        activeRole,
      );
      pushToast(
        status === "disetujui" ? "Caption disetujui." : "Caption ditandai sudah diunggah.",
        () => setCaptionAsset(prevSnapshot),
      );
      return { ok: true };
    },
    [activeRole, appendLog, captionAsset, pushToast],
  );

  const approveSalesMessage = useCallback(() => {
    if (activeRole !== "sales") {
      return { ok: false, error: "Hanya Tim Sales yang dapat menyetujui pesan." };
    }
    if (!guardRef.current.tryAcquire(`approve-msg:${salesMessage.id}`)) return { ok: true };
    const prevSnapshot = structuredClone(salesMessage);
    setSalesMessage((prev) => ({ ...prev, status: "disetujui" }));
    appendLog("aset", "Menyetujui pesan penjualan untuk Dewi.", activeRole);
    pushToast("Pesan disetujui. Tautan WhatsApp aktif.", () =>
      setSalesMessage(prevSnapshot),
    );
    return { ok: true };
  }, [activeRole, appendLog, pushToast, salesMessage]);

  const markSalesMessageUsed = useCallback(() => {
    if (activeRole !== "sales") {
      return { ok: false, error: "Hanya Tim Sales yang dapat menandai pesan dikirim." };
    }
    if (salesMessage.status !== "disetujui") {
      return { ok: false, error: "Setujui pesan terlebih dahulu." };
    }
    if (!guardRef.current.tryAcquire(`used-msg:${salesMessage.id}`)) return { ok: true };
    const prevSnapshot = structuredClone(salesMessage);
    setSalesMessage((prev) => ({ ...prev, status: "dipakai" }));
    appendLog("aset", "Menandai pesan Dewi sudah dikirim.", activeRole);
    pushToast("Pesan ditandai sudah dikirim.", () => setSalesMessage(prevSnapshot));
    return { ok: true };
  }, [activeRole, appendLog, pushToast, salesMessage]);

  const addLink = useCallback(
    (kanal: string, tujuan: "whatsapp" | "halaman") => {
      if (activeRole !== "marketing") {
        return { ok: false, error: "Hanya Tim Marketing yang dapat membuat tautan." };
      }
      const trimmed = kanal.trim();
      if (!trimmed) return { ok: false, error: "Nama kanal wajib diisi." };
      const slug = trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      if (!slug) return { ok: false, error: "Nama kanal tidak valid." };
      if (!guardRef.current.tryAcquire(`add-link:${slug}`)) return { ok: true };
      const prevLinks = structuredClone(links);
      setLinks((prev) => [
        ...prev,
        { id: nextId("lnk"), kode: `glow-${slug}`, kanal: trimmed, tujuan, kunjungan: null },
      ]);
      appendLog("aset", `Membuat tautan campaign untuk ${trimmed}.`, activeRole);
      pushToast(`Tautan /t/glow-${slug} dibuat.`, () => setLinks(prevLinks));
      return { ok: true };
    },
    [activeRole, appendLog, links, nextId, pushToast],
  );

  const generateEvaluationSummary = useCallback(() => {
    if (!guardRef.current.tryAcquire("eval-summary")) return;
    const prevEval = structuredClone(evaluation);
    setEvaluation((prev) => ({
      ...prev,
      penjelasan:
        "Jangkauan konten (14.200) masih di bawah target (20.000), sedangkan klik WhatsApp (318 dari 300) dan pesanan (64 dari 60) tercapai dengan omzet Rp7.430.400. Fokus perbaikan berikutnya ada pada jangkauan awal konten.",
    }));
    setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
    appendLog("sistem", "Menyusun penjelasan evaluasi campaign Desember.", activeRole);
    pushToast("Ringkasan evaluasi dibuat.", () => setEvaluation(prevEval));
  }, [activeRole, appendLog, evaluation, pushToast]);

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
      if (!guardRef.current.tryAcquire(`subagent-create:${nama}`)) return { ok: true };
      const prevAgents = structuredClone(subAgents);
      const prevActive = activeAgentId;
      const id = nextId("agent");
      setSubAgents((prev) => [
        ...prev,
        {
          id,
          nama,
          peranSasaran: input.peranSasaran,
          ringkasan: input.ringkasan.trim() || `Asisten khusus untuk ${nama}.`,
          aturan,
        },
      ]);
      if (input.langsungPakai) setActiveAgentId(id);
      appendLog("subagent", `Membuat sub-agent ${nama}.`, activeRole);
      pushToast(`Sub-agent ${nama} aktif.`, () => {
        setSubAgents(prevAgents);
        setActiveAgentId(prevActive);
      });
      return { ok: true };
    },
    [activeAgentId, activeRole, appendLog, nextId, pushToast, subAgents],
  );

  const deleteSubAgent = useCallback(
    (id: string) => {
      const target = subAgents.find((a) => a.id === id);
      if (!target) return { ok: false, error: "Sub-agent tidak ditemukan." };
      if (target.bawaan) {
        return { ok: false, error: "Flowkestra Utama tidak bisa dihapus." };
      }
      const prevAgents = structuredClone(subAgents);
      const prevActive = activeAgentId;
      setSubAgents((prev) => prev.filter((a) => a.id !== id));
      if (activeAgentId === id) setActiveAgentId("agent_utama");
      appendLog("subagent", `Menghapus sub-agent ${target.nama}.`, activeRole);
      pushToast(`Sub-agent ${target.nama} dihapus.`, () => {
        setSubAgents(prevAgents);
        setActiveAgentId(prevActive);
      });
      return { ok: true };
    },
    [activeAgentId, activeRole, appendLog, pushToast, subAgents],
  );

  const sendMeetingMessage = useCallback(
    (teks: string) => {
      const trimmed = teks.trim();
      if (!trimmed) return;
      if (!guardRef.current.tryAcquire(`meeting:${activeRole}:${trimmed}`)) return;
      setMeetingMessages((prev) => [
        ...prev,
        {
          id: nextId("mt"),
          pelaku: ROLE_META[activeRole].label,
          peran: activeRole,
          teks: trimmed,
          waktu: "Baru saja",
        },
      ]);
      appendLog("meeting", "Mengirim pesan di rapat tim.", activeRole);
    },
    [activeRole, appendLog, nextId],
  );

  const updateMeetingNotes = useCallback(
    (teks: string, by: "pengguna" | "ai" = "pengguna") => {
      setMeetingNotes(teks);
      if (by === "ai") appendLog("meeting", "AI merangkum notulen rapat.", activeRole);
    },
    [activeRole, appendLog],
  );

  const updateFinanceNote = useCallback(
    (patch: Partial<FinanceNote>) => {
      setFinanceNote((prev) => ({ ...prev, ...patch }));
      appendLog("finance", "Memperbarui catatan tinjauan Finance.", activeRole);
    },
    [activeRole, appendLog],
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
      if (!guardRef.current.tryAcquire(`copilot:${route}:${trimmed}:${mediaKey}`)) {
        return;
      }

      const spokenText = attachments?.suara?.transkrip?.trim() ?? "";
      const effectivePrompt = trimmed || spokenText;
      const lower = effectivePrompt.toLowerCase();
      const agent = subAgents.find((a) => a.id === activeAgentId) ?? subAgents[0];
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
        waktu: "Baru saja",
      };

      const forbidden =
        /\b(setujui|approve|acc|kirim whatsapp|kirim wa|unggah otomatis|publish otomatis|posting otomatis)\b/.test(
          lower,
        );
      if (forbidden) {
        setCopilotMessages((prev) => [
          ...prev,
          userEntry,
          {
            id: nextId("cp"),
            pengirim: "ai",
            agentNama: agent.nama,
            konteksRoute: route,
            teks: "Saya tidak dapat menyetujui brief, mengirim WhatsApp, atau mengunggah konten otomatis. Semua keputusan akhir tetap Anda lakukan lewat tombol di kanvas.",
            langkahTool: [
              `Membaca konteks ${contextLabel}`,
              "Menolak eksekusi otomatis (wajib manusia)",
            ],
            waktu: "Baru saja",
          },
        ]);
        return;
      }

      const ruleSnippet = agent.aturan.split(".")[0];
      let replyText = "";
      let steps: string[] = [`Membaca memori ${companyName}`, `Aturan: ${agent.nama}`];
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
          "30d": "30 Hari (Campaign Desember §8.3)",
          "1y": "1 Tahun (Akumulasi tercatat)",
        };
        const currentBrief = briefs[activeBriefIndex] ?? briefs[0];
        const openTasksCount = tasks.filter((t) => !t.selesai).length;
        const readyFollowUp = customers.filter((c) => c.segmen === "waktunya_beli").length;

        const insightsByRange: Record<DashboardRangeKey, string> = {
          "1d": `Ringkasan ${agent.nama} untuk ${rangeLabels["1d"]}: Belum ada telemetri klik/omzet harian tersambung. Fokus operasional hari ini: ${
            currentBrief.hitungan.bagian_kosong.length > 0
              ? "lengkapi anggaran brief versi 1, "
              : ""
          }${
            captionAsset.status === "ditahan"
              ? "perbaiki caption yang ditahan (P-01), "
              : ""
          }${readyFollowUp} pelanggan siap follow-up, dan ${openTasksCount} tugas tim masih terbuka.`,
          "7d": `Ringkasan ${agent.nama} untuk ${rangeLabels["7d"]}: Campaign Serum Januari berjalan 7 hari (2027-01-18 s.d. 2027-01-25) dengan harga promo Rp116.100 (diskon 10%, kode GLOW10). Target 7 hari: 20.000 jangkauan, 300 klik WA, dan 60 pesanan. Pastikan caption & brief selesai sebelum periode dimulai.`,
          "30d": `Ringkasan ${agent.nama} untuk ${rangeLabels["30d"]}: Omzet tercatat Rp7.430.400. Klik WA (318/300) dan pesanan (64/60) tercapai, tetapi jangkauan konten (14.200/20.000) masih kurang 5.800 orang. Rekomendasi: perbaiki hook konten TOFU di kanvas Strategi sebelum campaign Januari dimulai.`,
          "1y": `Ringkasan ${agent.nama} untuk ${rangeLabels["1y"]}: Saat ini baru 1 campaign selesai tercatat dalam 1 tahun (Desember: omzet Rp7.430.400, 64 pesanan, 318 klik WA). Setelah campaign Serum Januari selesai, perbandingan antar-bulan akan terhitung otomatis.`,
        };

        const note = insightsByRange[dashboardRange];
        setDashboardAiNote(note);
        steps = [...steps, `Menganalisis data periode ${rangeLabels[dashboardRange]}`];
        replyText = note;
        appendLog(
          "sistem",
          `Menjalankan analisis AI dashboard periode ${rangeLabels[dashboardRange]}.`,
          activeRole,
        );
        pushToast("Analisis AI dashboard diperbarui.", () => setDashboardAiNote(prevNote));
      } else if (
        route.startsWith("/strategi") &&
        !hasImages &&
        (!hasAudio || Boolean(spokenText))
      ) {
        const snapshot = structuredClone(strategyBlocks);
        const stageMeta = STRATEGY_STAGE_META[activeStrategyStage];
        const blockMatch = effectivePrompt.match(/\[blok:([^\]]+)\]/);
        const targetedBlock = blockMatch
          ? strategyBlocks.find((b) => b.id === blockMatch[1])
          : undefined;
        const targetBlock =
          targetedBlock ?? strategyBlocks.find((b) => b.tahap === activeStrategyStage);

        const drafts: Record<StrategyStageKey, string> = {
          audit: `Draf ${agent.nama} (Audit): Produk ${MOCK_BRIEF_V1.isi.produk} (Rp129.000), batas diskon perusahaan 15%. Data pesaing dan biaya produksi perlu dilengkapi tim agar margin terhitung. ${ruleSnippet}.`,
          focus: `Draf ${agent.nama} (Focus STP): Sasaran perempuan 20-30 tahun dengan kulit kusam dan pelanggan ulang seperti Dewi (interval 32 hari). Penawaran utama: promo 10% kode GLOW10. ${ruleSnippet}.`,
          execute: `Draf ${agent.nama} (Execute): Harga promo Rp116.100 periode 2027-01-18 s.d. 2027-01-25 di Instagram, TikTok, dan WhatsApp. Wajib lolos cek diskon 10% sebelum diunggah. ${ruleSnippet}.`,
          measure: `Draf ${agent.nama} (Measure): Desember mencatat reach 14.200/20.000 (belum tercapai), klik WA 318/300 (tercapai), order 64/60 (tercapai), omzet Rp7.430.400. Fokus: perbaiki jangkauan awal konten.`,
        };

        if (targetBlock) {
          const nextContent = targetedBlock
            ? `[Diperkuat ${agent.nama}] ${drafts[targetBlock.tahap]}`
            : drafts[activeStrategyStage];
          updateStrategyBlock(targetBlock.id, nextContent, "ai");
          steps = [...steps, `Memperbarui blok "${targetBlock.judul}"`];
          replyText = `Blok "${targetBlock.judul}" pada tahap ${stageMeta.judul} sudah dibangun AI di kanvas tengah.`;
        } else {
          addStrategyBlock(
            activeStrategyStage,
            stageMeta.kerangka,
            `Catatan ${stageMeta.judul}`,
            drafts[activeStrategyStage],
            "ai",
          );
          steps = [...steps, `Menambah blok ${stageMeta.judul}`];
          replyText = `Blok baru tahap ${stageMeta.judul} ditambahkan AI ke kanvas tengah.`;
        }
        pushToast(`Kanvas ${stageMeta.judul} diubah AI.`, () =>
          setStrategyBlocks(snapshot),
        );
      } else if (route.startsWith("/profil") && !hasImages && (!hasAudio || Boolean(spokenText))) {
        if (lower.includes("setup")) {
          setOnboardingOpen(true);
          steps = [...steps, "Membuka panduan setup bisnis"];
          replyText = "Panduan setup bisnis dibuka untuk memperbarui memori perusahaan.";
        } else {
          const prevProfile = structuredClone(profile);
          setProfile((prev) => ({
            ...prev,
            versi: prev.versi + 1,
            diperbarui_oleh: `${agent.nama} (draf)`,
            bagian: prev.bagian.map((item) => {
              if (!item.nilai.startsWith("Belum diisi")) return item;
              if (item.kunci === "gaya_bahasa") {
                return {
                  ...item,
                  nilai: "Ramah, ringkas, dan fokus manfaat harian kulit",
                  sumber: `Draf AI (${agent.nama})`,
                };
              }
              if (item.kunci === "manfaat_boleh_diklaim") {
                return {
                  ...item,
                  nilai: "Membantu menjaga kelembapan kulit kusam dan tampak lebih cerah terawat",
                  sumber: `Draf AI (${agent.nama})`,
                };
              }
              if (item.kunci === "kata_terlarang") {
                return {
                  ...item,
                  nilai: "pasti sembuh, permanen, pemutih instan, tanpa risiko",
                  sumber: `Draf AI (${agent.nama})`,
                };
              }
              return item;
            }),
          }));
          appendLog("profil", `Melengkapi draf profil dengan ${agent.nama}.`, activeRole);
          steps = [...steps, "Mengisi 3 kolom profil deskriptif yang kosong"];
          replyText =
            "Gaya bahasa, manfaat boleh diklaim, dan kata terlarang dilengkapi sebagai draf. Nomor WhatsApp bisnis tetap perlu diisi manual jika diperlukan.";
          pushToast("Draf profil dilengkapi AI.", () => setProfile(prevProfile));
        }
      } else if (route.startsWith("/brief")) {
        const parsedAmount = extractBudgetFromPrompt(effectivePrompt) ?? 2500000;
        if (
          lower.includes("anggaran") ||
          lower.includes("budget") ||
          lower.includes("optimalkan") ||
          extractBudgetFromPrompt(effectivePrompt)
        ) {
          if (activeRole === "kreatif") {
            const snapshot = structuredClone(briefs);
            const res = fillBriefBudget(parsedAmount);
            if (res.ok) {
              steps = [
                ...steps,
                `Mengisi anggaran Rp${new Intl.NumberFormat("id-ID").format(parsedAmount)}`,
              ];
              replyText = `Anggaran diisi Rp${new Intl.NumberFormat("id-ID").format(parsedAmount)}. Brief siap Anda ajukan ke Owner.`;
              pushToast("Anggaran brief diisi AI.", () => setBriefs(snapshot));
            } else {
              replyText = res.error ?? "Anggaran belum dapat diisi.";
            }
          } else {
            replyText = `Peran aktif Anda ${ROLE_META[activeRole].label}. Pindah ke Tim Kreatif (lewat menu kiri bawah) untuk mengubah anggaran brief.`;
          }
        } else if (hasImages) {
          replyText = `${agent.nama} mencatat lampiran gambar sebagai referensi visual brief. Pastikan materi tetap mengacu harga promo Rp116.100, diskon 10%, dan kode GLOW10.`;
        } else {
          replyText = `${agent.nama} siap membantu brief Serum Januari. Tulis nominal anggaran (mis. "isi anggaran 2500000") untuk mengedit kanvas.`;
        }
      } else if (route.startsWith("/persetujuan") && !hasImages && (!hasAudio || Boolean(spokenText))) {
        const prevNote = briefAiFeasibility;
        const current = briefs[activeBriefIndex] ?? briefs[0];
        const summary = `Ringkasan kelayakan (${agent.nama}): Brief ${
          current.isi.nama_campaign ?? "aktif"
        } v${current.versi} memakai diskon ${current.isi.diskon_persen ?? 0}% (maks. Sales ${
          current.isi.diskon_sales_maks_persen ?? 0
        }% vs batas perusahaan ${current.hitungan.batas_diskon_persen}%). ${
          current.hitungan.bagian_kosong.length > 0
            ? `Masih ada bagian belum lengkap: ${current.hitungan.bagian_kosong.join(", ")}.`
            : "Seluruh kolom wajib lengkap dan siap diputuskan Owner."
        } Keputusan tetap di tangan Owner.`;
        setBriefAiFeasibility(summary);
        steps = [...steps, "Memeriksa kelengkapan & batas diskon brief"];
        replyText = summary;
        pushToast("Ringkasan kelayakan brief disusun AI.", () =>
          setBriefAiFeasibility(prevNote),
        );
      } else if (route.startsWith("/tugas") && !hasImages && (!hasAudio || Boolean(spokenText))) {
        const targetRole: "marketing" | "sales" =
          activeRole === "sales" ? "sales" : "marketing";
        const prevChat = structuredClone(roleChat);
        const advice =
          targetRole === "marketing"
            ? "Prioritas Marketing (AI): 1) Pastikan caption memakai diskon 10% + kode GLOW10 agar lolos P-01, 2) Siapkan tautan tracking Instagram & TikTok sebelum jadwal mulai."
            : "Prioritas Sales (AI): 1) Hubungi Dewi (waktunya beli lagi, izin aktif) dengan promo 10% kode GLOW10, 2) Jangan mengirim otomatis sebelum pesan disetujui di halaman Penjualan.";
        setRoleChat((prev) => ({
          ...prev,
          [targetRole]: [
            ...prev[targetRole],
            {
              id: nextId("ai_tgs"),
              pengirim: "ai",
              nama: agent.nama,
              teks: advice,
              waktu: "Baru saja",
            },
          ],
        }));
        steps = [...steps, `Menambahkan prioritas ke ruang ${ROLE_META[targetRole].label}`];
        replyText = advice;
        pushToast(`Prioritas tugas ${ROLE_META[targetRole].label} ditambahkan AI.`, () =>
          setRoleChat(prevChat),
        );
      } else if (route.startsWith("/caption")) {
        const snapshot = structuredClone(captionAsset);
        updateCaption("Diskon 10% khusus minggu ini! Pakai kode GLOW10", 10);
        steps = [...steps, "Menyesuaikan diskon ke 10%", "Memeriksa ulang aturan"];
        replyText =
          "Draf caption diperbaiki ke diskon 10% (GLOW10) dan lolos pemeriksaan. Persetujuan tetap dilakukan Tim Marketing.";
        pushToast("Caption diperbaiki AI.", () => setCaptionAsset(snapshot));
      } else if (route.startsWith("/penjualan") && !hasImages && (!hasAudio || Boolean(spokenText))) {
        const prevMsg = structuredClone(salesMessage);
        setSalesMessage((prev) => ({
          ...prev,
          isi: `Halo ${prev.pelanggan ?? "Dewi"}, stok Serum Contoh 30 ml biasanya habis sekitar 32 hari. Selama 2027-01-18 s.d. 2027-01-25 Anda bisa memakai kode GLOW10 untuk diskon 10% (Rp116.100 dari Rp129.000). Kabari kalau mau dibantu pesan ulang ya.`,
          status: prev.status === "dipakai" ? "lolos" : prev.status,
        }));
        appendLog("aset", `Memperbarui draf pesan follow-up Dewi dengan ${agent.nama}.`, activeRole);
        steps = [...steps, "Menyusun ulang draf WhatsApp Dewi (10%, GLOW10)"];
        replyText =
          "Draf pesan follow-up untuk Dewi diperbarui sesuai brief aktif. Pengiriman tetap dilakukan manual setelah disetujui Tim Sales.";
        pushToast("Draf pesan follow-up diperbarui AI.", () => setSalesMessage(prevMsg));
      } else if (route.startsWith("/meeting")) {
        if (lower.includes("agenda")) {
          const prevMsgs = structuredClone(meetingMessages);
          setMeetingMessages((prev) => [
            ...prev,
            {
              id: nextId("mt_ai"),
              pelaku: agent.nama,
              peran: "ai",
              teks: "Agenda usulan AI: (1) Kunci anggaran Serum Januari bersama Tim Kreatif & Finance, (2) Pastikan caption 10% lolos P-01, (3) Rencana naikkan reach TOFU di atas 20.000.",
              waktu: "Baru saja",
            },
          ]);
          steps = [...steps, "Menambahkan usulan agenda ke chat rapat"];
          replyText = "Agenda rapat ditambahkan AI ke ruang diskusi tim.";
          pushToast("Agenda rapat ditambahkan AI.", () => setMeetingMessages(prevMsgs));
        } else {
          const snapshot = meetingNotes;
          const participants = [...new Set(meetingMessages.map((m) => m.pelaku))].join(", ");
          const points = meetingMessages
            .slice(-4)
            .map((m, i) => `${i + 1}. ${m.pelaku}: ${m.teks}`)
            .join("\n");
          updateMeetingNotes(
            `Ringkasan ${agent.nama}\nPeserta: ${participants}\n\n${points}`,
            "ai",
          );
          steps = [...steps, `Merangkum ${meetingMessages.length} pesan ke notulen`];
          replyText = "Notulen rapat sudah diperbarui di kanvas tengah.";
          pushToast("Notulen rapat diperbarui AI.", () => setMeetingNotes(snapshot));
        }
      } else if (route.startsWith("/finance")) {
        const snapshot = structuredClone(financeNote);
        const budgetValue = briefs[activeBriefIndex]?.isi.anggaran_rupiah ?? null;
        updateFinanceNote({
          catatanAnggaran: `Tinjauan ${agent.nama}: Anggaran brief ${
            budgetValue ? `Rp${new Intl.NumberFormat("id-ID").format(budgetValue)}` : "belum diisi"
          }. Harga promo Rp116.100 (normal Rp129.000, batas diskon 15%). Omzet Desember Rp7.430.400. Biaya produksi per unit belum diisi.`,
        });
        steps = [...steps, "Menulis tinjauan anggaran ke kanvas Finance"];
        replyText = "Catatan tinjauan Finance diperbarui tanpa mengarang biaya produksi.";
        pushToast("Catatan Finance diperbarui AI.", () => setFinanceNote(snapshot));
      } else if (route.startsWith("/evaluasi")) {
        if (lower.includes("kanal") || lower.includes("tautan")) {
          if (activeRole === "marketing") {
            const res = addLink("Instagram Story", "whatsapp");
            steps = [...steps, "Menambahkan usulan tautan Instagram Story"];
            replyText = res.ok
              ? "Tautan tracking /t/glow-instagram-story ditambahkan ke daftar MOFU."
              : (res.error ?? "Tautan sudah ada atau gagal ditambahkan.");
          } else {
            steps = [...steps, "Membaca daftar tautan MOFU aktif"];
            replyText =
              "Untuk menaikkan jangkauan (14.200/20.000), sarankan Tim Marketing menambah tautan /t/ untuk Instagram Story dan WhatsApp Broadcast.";
          }
        } else {
          generateEvaluationSummary();
          steps = [...steps, "Menulis penjelasan evaluasi Desember"];
          replyText = "Penjelasan evaluasi campaign Desember sudah ditulis ke kanvas.";
        }
      } else if (route.startsWith("/riwayat") && !hasImages && (!hasAudio || Boolean(spokenText))) {
        const briefCount = logs.filter((l) => l.kategori === "brief").length;
        const assetCount = logs.filter((l) => l.kategori === "aset").length;
        steps = [...steps, `Membaca ${logs.length} entri riwayat aktivitas`];
        replyText = `Ringkasan audit (${agent.nama}): tercatat ${logs.length} aktivitas (${briefCount} terkait brief, ${assetCount} terkait aset/persetujuan). Semua persetujuan kritis tetap dilakukan manual sesuai NFR-01.`;
      } else if (hasImages && attachments?.gambar) {
        const names = attachments.gambar.map((g) => g.nama).join(", ");
        replyText = `${agent.nama} menerima ${attachments.gambar.length} gambar (${names}) pada konteks ${contextLabel}. Menurut aturan aktif (${ruleSnippet}), pastikan materi memuat diskon 10%, harga promo Rp116.100, serta kode GLOW10. Analisis isi gambar oleh model AI aktif saat tersambung ke backend.`;
      } else if (hasAudio && attachments?.suara) {
        replyText = `Pesan suara (${formatDurationSeconds(attachments.suara.durasiDetik)}) diterima pada konteks ${contextLabel}.${
          spokenText
            ? ` Transkrip: "${spokenText}".`
            : " Transkripsi suara oleh AI terhubung pada tugas backend."
        }`;
      } else {
        replyText = `${agent.nama} membaca konteks ${contextLabel}. Gunakan tombol "Bangun pakai AI" di halaman ini atau kirim instruksi langsung.`;
      }

      setCopilotMessages((prev) => [
        ...prev,
        userEntry,
        {
          id: nextId("cp"),
          pengirim: "ai",
          agentNama: agent.nama,
          konteksRoute: route,
          teks: replyText,
          langkahTool: steps,
          waktu: "Baru saja",
        },
      ]);
      setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
    },
    [
      activeAgentId,
      activeBriefIndex,
      activeRole,
      activeStrategyStage,
      addLink,
      addStrategyBlock,
      appendLog,
      briefAiFeasibility,
      briefs,
      captionAsset,
      companyName,
      customers,
      dashboardAiNote,
      dashboardRange,
      fillBriefBudget,
      financeNote,
      generateEvaluationSummary,
      logs,
      meetingMessages,
      meetingNotes,
      nextId,
      profile,
      pushToast,
      roleChat,
      salesMessage,
      strategyBlocks,
      subAgents,
      tasks,
      updateCaption,
      updateFinanceNote,
      updateMeetingNotes,
      updateStrategyBlock,
    ],
  );

  const clearCopilotChat = useCallback(() => {
    const prevSnapshot = structuredClone(copilotMessages);
    setCopilotMessages(createInitialCopilotMessages());
    pushToast("Riwayat chat AI dibersihkan.", () =>
      setCopilotMessages(prevSnapshot),
    );
  }, [copilotMessages, pushToast]);

  const resetDemo = useCallback(() => {
    setCompanyName(MOCK_DEMO.perusahaan.nama);
    setViewMode("normal");
    setSisaProsesAi(MOCK_DEMO.sisa_proses_ai);
    setProfile(structuredClone(MOCK_PROFILE));
    setOnboardingDone(false);
    setOnboardingOpen(false);
    setDashboardRange("30d");
    setDashboardAiNote(null);
    setBriefAiFeasibility(null);
    setActiveStrategyStage("audit");
    setStrategyBlocks(structuredClone(INITIAL_STRATEGY_BLOCKS));
    setBriefs(cloneInitialBriefs());
    setActiveBriefIndex(0);
    setBriefChat(structuredClone(MOCK_BRIEF_CHAT));
    setTasks(structuredClone(MOCK_TASKS));
    setRoleChat(structuredClone(MOCK_ROLE_CHAT));
    setCaptionAsset(structuredClone(MOCK_CAPTION_ASSET));
    setSalesMessage(structuredClone(MOCK_SALES_MESSAGE));
    setLinks(structuredClone(MOCK_LINKS));
    setEvaluation(structuredClone(MOCK_EVALUATION_DEC));
    setSubAgents(structuredClone(INITIAL_SUBAGENTS));
    setActiveAgentId("agent_utama");
    setMeetingMessages(structuredClone(INITIAL_MEETING_MESSAGES));
    setMeetingNotes(INITIAL_MEETING_NOTES);
    setFinanceNote(structuredClone(INITIAL_FINANCE_NOTE));
    setCopilotMessages(createInitialCopilotMessages());
    setLogs(structuredClone(MOCK_LOGS));
    guardRef.current.reset();
    pushToast("Data contoh diulang ke kondisi awal.");
  }, [pushToast]);

  const value = useMemo<AppState>(
    () => ({
      companyName,
      accounts: MOCK_DEMO.akun,
      activeRole,
      setActiveRole,
      sisaProsesAi,
      themePreference,
      resolvedTheme,
      setThemePreference,
      toggleTheme,
      viewMode,
      setViewMode,
      commandOpen,
      setCommandOpen,
      toast,
      dismissToast,
      pushToast,
      profile,
      toggleProfileConfirm,
      onboardingDone,
      onboardingOpen,
      setOnboardingOpen,
      completeOnboarding,
      dashboardRange,
      setDashboardRange,
      dashboardAiNote,
      briefAiFeasibility,
      activeStrategyStage,
      setActiveStrategyStage,
      strategyBlocks,
      updateStrategyBlock,
      addStrategyBlock,
      briefs,
      activeBriefIndex,
      setActiveBriefIndex,
      briefChat,
      streamSteps,
      fillBriefBudget,
      submitBrief,
      decideBrief,
      createNewBriefVersion,
      tasks,
      toggleTask,
      roleChat,
      sendRoleChat,
      captionAsset,
      updateCaption,
      advanceCaptionStatus,
      customers,
      salesMessage,
      approveSalesMessage,
      markSalesMessageUsed,
      links,
      addLink,
      evaluation,
      generateEvaluationSummary,
      subAgents,
      activeAgentId,
      setActiveAgentId,
      createSubAgent,
      deleteSubAgent,
      meetingMessages,
      meetingNotes,
      sendMeetingMessage,
      updateMeetingNotes,
      financeNote,
      updateFinanceNote,
      copilotMessages,
      runCopilotPrompt,
      clearCopilotChat,
      logs,
      resetDemo,
    }),
    [
      activeAgentId,
      activeBriefIndex,
      activeRole,
      activeStrategyStage,
      addLink,
      addStrategyBlock,
      advanceCaptionStatus,
      approveSalesMessage,
      briefChat,
      briefs,
      briefAiFeasibility,
      captionAsset,
      clearCopilotChat,
      commandOpen,
      companyName,
      completeOnboarding,
      copilotMessages,
      createNewBriefVersion,
      createSubAgent,
      customers,
      dashboardAiNote,
      dashboardRange,
      decideBrief,
      deleteSubAgent,
      dismissToast,
      evaluation,
      fillBriefBudget,
      financeNote,
      generateEvaluationSummary,
      links,
      logs,
      markSalesMessageUsed,
      meetingMessages,
      meetingNotes,
      onboardingDone,
      onboardingOpen,
      profile,
      pushToast,
      resetDemo,
      roleChat,
      runCopilotPrompt,
      salesMessage,
      sendMeetingMessage,
      sendRoleChat,
      setActiveRole,
      setThemePreference,
      sisaProsesAi,
      strategyBlocks,
      streamSteps,
      subAgents,
      submitBrief,
      tasks,
      themePreference,
      resolvedTheme,
      toast,
      toggleProfileConfirm,
      toggleTask,
      toggleTheme,
      updateCaption,
      updateFinanceNote,
      updateMeetingNotes,
      updateStrategyBlock,
      viewMode,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppState(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppState harus dipakai di dalam AppProvider.");
  return ctx;
}
