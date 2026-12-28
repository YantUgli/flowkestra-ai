"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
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
  CopilotMessage,
  CustomerItem,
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

interface CanvasUndo {
  label: string;
  restore: () => void;
}

interface AppState {
  companyName: string;
  accounts: AccountInfo[];
  activeRole: Role;
  setActiveRole: (role: Role) => void;
  sisaProsesAi: number;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  profile: ProfileMock;
  toggleProfileConfirm: () => void;
  onboardingDone: boolean;
  onboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;
  completeOnboarding: (input: OnboardingInput) => void;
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
  lastCanvasUndo: CanvasUndo | null;
  undoLastAiEdit: () => void;
  runCopilotPrompt: (route: string, prompt: string) => void;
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
      teks: "Saya membaca memori Brand Contoh dan konteks menu yang sedang dibuka. Gunakan tombol cepat atau tulis instruksi untuk menyusun draf langsung di kanvas tengah. Tindakan persetujuan dan pengiriman tetap Anda lakukan sendiri.",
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
  if (route === "/") {
    const meta = STRATEGY_STAGE_META[stage];
    return `Dashboard (${meta.nomor}. ${meta.judul})`;
  }
  if (route.startsWith("/profil")) return "Memori & Automate AI";
  if (route.startsWith("/brief")) return "Brief & Kreatif";
  if (route.startsWith("/persetujuan")) return "Persetujuan Owner";
  if (route.startsWith("/tugas")) return "Tugas & Chat Peran";
  if (route.startsWith("/caption")) return "Caption (TOFU)";
  if (route.startsWith("/penjualan")) return "CRM & Penjualan (BOFU)";
  if (route.startsWith("/evaluasi")) return "Tautan & Evaluasi";
  if (route.startsWith("/finance")) return "Ruang Finance (Usulan PRD)";
  if (route.startsWith("/meeting")) return "Meeting Tim (Usulan PRD)";
  if (route.startsWith("/subagent")) return "Sub-Agent (Usulan PRD)";
  if (route.startsWith("/riwayat")) return "Riwayat Aktivitas";
  return "Ruang kerja";
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [companyName, setCompanyName] = useState<string>(MOCK_DEMO.perusahaan.nama);
  const [activeRole, setActiveRoleState] = useState<Role>("owner");
  const [viewMode, setViewMode] = useState<ViewMode>("normal");
  const [sisaProsesAi, setSisaProsesAi] = useState<number>(MOCK_DEMO.sisa_proses_ai);
  const [profile, setProfile] = useState<ProfileMock>(() => structuredClone(MOCK_PROFILE));
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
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
  const [lastCanvasUndo, setLastCanvasUndo] = useState<CanvasUndo | null>(null);
  const [logs, setLogs] = useState<LogItem[]>(() => structuredClone(MOCK_LOGS));
  const idCounterRef = useRef(100);

  const nextId = useCallback((prefix: string) => {
    idCounterRef.current += 1;
    return `${prefix}_${idCounterRef.current}`;
  }, []);

  const appendLog = useCallback(
    (kategori: LogItem["kategori"], aksi: string, role: Role) => {
      setLogs((prev) => [
        {
          id: nextId("log"),
          kategori,
          pelaku: ROLE_META[role].label,
          peran: role,
          aksi,
          waktu: "Simulasi lokal",
        },
        ...prev,
      ]);
    },
    [nextId],
  );

  const setActiveRole = useCallback((role: Role) => {
    setActiveRoleState(role);
  }, []);

  const toggleProfileConfirm = useCallback(() => {
    if (activeRole !== "owner") return;
    setProfile((prev) => {
      const nextStatus = prev.status === "dikonfirmasi" ? "draf" : "dikonfirmasi";
      return {
        ...prev,
        status: nextStatus,
        diperbarui_oleh: "Owner",
      };
    });
    appendLog(
      "profil",
      profile.status === "dikonfirmasi"
        ? "Mengembalikan status profil ke draf (simulasi lokal)."
        : "Mengonfirmasi profil perusahaan (simulasi lokal).",
      activeRole,
    );
  }, [activeRole, appendLog, profile.status]);

  const completeOnboarding = useCallback(
    (input: OnboardingInput) => {
      const cleanName = input.namaPerusahaan.trim() || companyName;
      const cleanUrl = input.punyaLandingPage ? input.urlHalaman.trim() : "";
      const sourceLabel = cleanUrl
        ? `Automate AI: ${cleanUrl} (simulasi)`
        : "Automate AI (input setup manual)";
      const nextStatus = activeRole === "owner" ? "dikonfirmasi" : "draf";

      setCompanyName(cleanName);
      setProfile((prev) => ({
        status: nextStatus,
        versi: prev.versi + 1,
        diperbarui_oleh: ROLE_META[activeRole].label,
        url_halaman: cleanUrl,
        bagian: prev.bagian.map((item) => {
          if (item.kunci === "nama") {
            return { ...item, nilai: cleanName, sumber: sourceLabel };
          }
          if (item.kunci === "produk" && input.produkUtama.trim()) {
            return { ...item, nilai: input.produkUtama.trim(), sumber: sourceLabel };
          }
          if (item.kunci === "pembeli_utama" && input.pembeliUtama.trim()) {
            return { ...item, nilai: input.pembeliUtama.trim(), sumber: sourceLabel };
          }
          if (item.kunci === "batas_diskon_persen" && input.batasDiskonPersen.trim()) {
            const cleaned = input.batasDiskonPersen.replace(/[^\d]/g, "");
            if (cleaned) {
              return { ...item, nilai: `${cleaned}%`, sumber: sourceLabel };
            }
          }
          if (item.kunci === "gaya_bahasa" && input.gayaBahasa.trim()) {
            return { ...item, nilai: input.gayaBahasa.trim(), sumber: sourceLabel };
          }
          if (item.kunci === "manfaat_boleh_diklaim" && input.manfaatBolehDiklaim.trim()) {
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
      }));

      setOnboardingDone(true);
      setOnboardingOpen(false);
      setCopilotMessages((prev) => [
        ...prev,
        {
          id: nextId("cp"),
          pengirim: "ai",
          agentNama: "Flowkestra Utama",
          konteksRoute: "/profil",
          teks: `Memori bisnis ${cleanName} diperbarui dari setup Automate AI.${
            nextStatus === "draf"
              ? " Karena peran aktif bukan Owner, profil disimpan sebagai draf untuk dikonfirmasi Owner di menu Profil."
              : " Profil sudah ditandai terkonfirmasi dan siap dipakai sebagai konteks AI."
          }`,
          langkahTool: [
            cleanUrl
              ? `Membaca tautan landing page ${cleanUrl} (simulasi lokal)`
              : "Menyimpan input bisnis manual",
            "Memperbarui memori perusahaan di halaman Profil",
          ],
          waktu: "Baru saja",
        },
      ]);
      appendLog(
        "profil",
        `Menjalankan setup Automate AI untuk ${cleanName} (${nextStatus}).`,
        activeRole,
      );
    },
    [activeRole, appendLog, companyName, nextId],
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
      setStrategyBlocks((prev) => [
        ...prev,
        {
          id: nextId("str"),
          tahap,
          kerangka: kerangka.trim() || "Catatan",
          judul: judul.trim() || "Dokumen kanvas baru",
          isi: isi.trim() || "Belum diisi.",
          diubahOleh,
        },
      ]);
      appendLog(
        "strategi",
        `Menambah dokumen kanvas tahap ${STRATEGY_STAGE_META[tahap].judul}: ${judul.trim() || "Catatan"}.`,
        activeRole,
      );
    },
    [activeRole, appendLog, nextId],
  );

  const fillBriefBudget = useCallback(
    (amount: number) => {
      if (activeRole !== "kreatif") {
        return { ok: false, error: "Hanya Tim Kreatif yang dapat mengubah draf brief." };
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: "Masukkan anggaran lebih dari 0 rupiah." };
      }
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
          teks: `Anggaran campaign diisi Rp${new Intl.NumberFormat("id-ID").format(Math.round(amount))}.`,
          waktu: "Simulasi lokal",
        },
      ]);
      appendLog("brief", "Melengkapi anggaran pada draf brief (simulasi lokal).", activeRole);
      return { ok: true };
    },
    [activeBriefIndex, activeRole, appendLog, nextId],
  );

  const submitBrief = useCallback(() => {
    const current = briefs[activeBriefIndex];
    if (!current) return { ok: false, error: "Brief tidak ditemukan." };
    if (activeRole !== "kreatif") {
      return { ok: false, error: "Hanya Tim Kreatif yang dapat mengajukan brief." };
    }
    if (!current.hitungan.bisa_diajukan) {
      return {
        ok: false,
        error: "Lengkapi anggaran sebelum meminta persetujuan.",
      };
    }
    if (current.status !== "draf" && current.status !== "perlu_revisi") {
      return {
        ok: false,
        error: "Hanya brief berstatus draf atau perlu revisi yang bisa diajukan.",
      };
    }
    setBriefs((prev) =>
      prev.map((b, idx) =>
        idx === activeBriefIndex ? { ...b, status: "diajukan", catatan: null } : b,
      ),
    );
    appendLog(
      "brief",
      `Mengajukan brief versi ${current.versi} ke Owner (simulasi lokal).`,
      activeRole,
    );
    return { ok: true };
  }, [activeBriefIndex, activeRole, appendLog, briefs]);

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
          error: "Brief belum diajukan. Tim Kreatif perlu mengajukan brief terlebih dahulu.",
        };
      }
      const trimmed = note.trim();
      if ((decision === "revisi" || decision === "tolak") && !trimmed) {
        return {
          ok: false,
          error: "Catatan wajib diisi saat meminta revisi atau menolak brief.",
        };
      }
      if (trimmed.length > 1000) {
        return { ok: false, error: "Catatan maksimal 1.000 karakter." };
      }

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
          ? "Menyetujui"
          : decision === "revisi"
            ? "Meminta revisi untuk"
            : "Menolak";
      appendLog("brief", `${label} brief versi ${current.versi} (simulasi lokal).`, activeRole);
      return { ok: true };
    },
    [activeBriefIndex, activeRole, appendLog, briefs],
  );

  const createNewBriefVersion = useCallback(() => {
    if (activeRole !== "kreatif") {
      return { ok: false, error: "Hanya Tim Kreatif yang dapat membuat versi brief baru." };
    }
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
    appendLog("brief", `Membuat draf brief versi ${nextVersion} (simulasi lokal).`, activeRole);
    return { ok: true };
  }, [activeRole, appendLog, briefs]);

  const toggleTask = useCallback(
    (id: string) => {
      const target = tasks.find((t) => t.id === id);
      if (!target) return;
      if (activeRole !== target.peran) return;
      setTasks((prev) =>
        prev.map((item) => (item.id === id ? { ...item, selesai: !item.selesai } : item)),
      );
      appendLog(
        "brief",
        `${target.selesai ? "Membuka kembali" : "Menyelesaikan"} tugas ${ROLE_META[target.peran].label} (simulasi lokal).`,
        activeRole,
      );
    },
    [activeRole, appendLog, tasks],
  );

  const sendRoleChat = useCallback(
    (role: "marketing" | "sales", text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setRoleChat((prev) => ({
        ...prev,
        [role]: [
          ...prev[role],
          {
            id: nextId("u"),
            pengirim: "pengguna",
            nama: ROLE_META[role].label,
            teks: trimmed,
            waktu: "Simulasi lokal",
          },
          {
            id: nextId("a"),
            pengirim: "ai",
            nama: "Flowkestra",
            teks: "Ini tampilan simulasi. Setelah tersambung ke backend, jawaban AI selalu mengacu pada profil terkonfirmasi dan brief aktif.",
            waktu: "Simulasi lokal",
          },
        ],
      }));
      setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
    },
    [nextId],
  );

  const updateCaption = useCallback(
    (isi: string, diskonPersen: number) => {
      const matchesMockCampaignDiscount = diskonPersen === MOCK_BRIEF_V1.isi.diskon_persen;
      const containsWrongTwenty = /20\s*%/.test(isi);
      const hasViolation = !matchesMockCampaignDiscount || containsWrongTwenty;

      setCaptionAsset((prev) => ({
        ...prev,
        isi,
        diskon_persen: diskonPersen,
        status: hasViolation ? "ditahan" : "lolos",
        pelanggaran: hasViolation
          ? [
              {
                aturan: "P-01",
                pesan: `Simulasi: diskon caption harus sama dengan diskon campaign (${MOCK_BRIEF_V1.isi.diskon_persen}%).`,
              },
            ]
          : [],
      }));
      appendLog(
        "aset",
        hasViolation
          ? "Memeriksa ulang caption: masih ditahan (simulasi lokal)."
          : "Memeriksa ulang caption: lolos pemeriksaan simulasi.",
        activeRole,
      );
    },
    [activeRole, appendLog],
  );

  const advanceCaptionStatus = useCallback(
    (status: "disetujui" | "dipakai") => {
      if (activeRole !== "marketing") {
        return { ok: false, error: "Hanya Tim Marketing yang dapat menyetujui caption." };
      }
      if (status === "disetujui" && captionAsset.status === "ditahan") {
        return { ok: false, error: "Caption yang masih ditahan tidak boleh disetujui (409)." };
      }
      if (status === "dipakai" && captionAsset.status !== "disetujui") {
        return {
          ok: false,
          error: "Setujui caption terlebih dahulu sebelum menandai dipakai.",
        };
      }
      setCaptionAsset((prev) => ({ ...prev, status }));
      appendLog(
        "aset",
        status === "disetujui"
          ? "Menyetujui caption (simulasi lokal)."
          : "Menandai caption sudah diunggah manual (simulasi lokal).",
        activeRole,
      );
      return { ok: true };
    },
    [activeRole, appendLog, captionAsset.status],
  );

  const approveSalesMessage = useCallback(() => {
    if (activeRole !== "sales") {
      return { ok: false, error: "Hanya Tim Sales yang dapat menyetujui pesan." };
    }
    setSalesMessage((prev) => ({ ...prev, status: "disetujui" }));
    appendLog("aset", "Menyetujui pesan penjualan untuk Dewi (simulasi lokal).", activeRole);
    return { ok: true };
  }, [activeRole, appendLog]);

  const markSalesMessageUsed = useCallback(() => {
    if (activeRole !== "sales") {
      return { ok: false, error: "Hanya Tim Sales yang dapat menandai pesan dikirim." };
    }
    if (salesMessage.status !== "disetujui") {
      return { ok: false, error: "Pesan harus disetujui sebelum ditandai dikirim." };
    }
    setSalesMessage((prev) => ({ ...prev, status: "dipakai" }));
    appendLog(
      "aset",
      "Menandai pesan Dewi sudah dikirim lewat WhatsApp (simulasi lokal).",
      activeRole,
    );
    return { ok: true };
  }, [activeRole, appendLog, salesMessage.status]);

  const addLink = useCallback(
    (kanal: string, tujuan: "whatsapp" | "halaman") => {
      if (activeRole !== "marketing") {
        return { ok: false, error: "Hanya Tim Marketing yang dapat membuat tautan campaign." };
      }
      const trimmed = kanal.trim();
      if (!trimmed) {
        return { ok: false, error: "Nama kanal wajib diisi." };
      }
      const slug = trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      if (!slug) return { ok: false, error: "Nama kanal tidak valid." };
      setLinks((prev) => [
        ...prev,
        {
          id: nextId("lnk"),
          kode: `glow-${slug}`,
          kanal: trimmed,
          tujuan,
          kunjungan: null,
        },
      ]);
      appendLog(
        "aset",
        `Membuat tautan campaign untuk kanal ${trimmed} (simulasi lokal).`,
        activeRole,
      );
      return { ok: true };
    },
    [activeRole, appendLog, nextId],
  );

  const generateEvaluationSummary = useCallback(() => {
    setEvaluation((prev) => ({
      ...prev,
      penjelasan:
        "Ringkasan simulasi dari angka §8.3: jangkauan konten (14.200) berada di bawah target (20.000), sedangkan klik WhatsApp (318 dari 300) dan pesanan (64 dari 60) tercapai dengan omzet Rp7.430.400. Fokus perbaikan campaign berikutnya ada pada jangkauan awal konten.",
    }));
    setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
    appendLog(
      "sistem",
      "Menyusun penjelasan evaluasi campaign Desember (simulasi lokal).",
      activeRole,
    );
  }, [activeRole, appendLog]);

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
      const id = nextId("agent");
      const newAgent: SubAgentItem = {
        id,
        nama,
        peranSasaran: input.peranSasaran,
        ringkasan: input.ringkasan.trim() || `Asisten khusus untuk ${nama}.`,
        aturan,
      };
      setSubAgents((prev) => [...prev, newAgent]);
      if (input.langsungPakai) {
        setActiveAgentId(id);
      }
      appendLog("subagent", `Membuat sub-agent ${nama} (usulan PRD, simulasi lokal).`, activeRole);
      return { ok: true };
    },
    [activeRole, appendLog, nextId],
  );

  const deleteSubAgent = useCallback(
    (id: string) => {
      const target = subAgents.find((a) => a.id === id);
      if (!target) return { ok: false, error: "Sub-agent tidak ditemukan." };
      if (target.bawaan) {
        return { ok: false, error: "Flowkestra Utama adalah agent bawaan dan tidak bisa dihapus." };
      }
      setSubAgents((prev) => prev.filter((a) => a.id !== id));
      if (activeAgentId === id) {
        setActiveAgentId("agent_utama");
      }
      appendLog("subagent", `Menghapus sub-agent ${target.nama} (simulasi lokal).`, activeRole);
      return { ok: true };
    },
    [activeAgentId, activeRole, appendLog, subAgents],
  );

  const sendMeetingMessage = useCallback(
    (teks: string) => {
      const trimmed = teks.trim();
      if (!trimmed) return;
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
      appendLog("meeting", "Mengirim pesan di rapat tim (usulan PRD, simulasi lokal).", activeRole);
    },
    [activeRole, appendLog, nextId],
  );

  const updateMeetingNotes = useCallback(
    (teks: string, by: "pengguna" | "ai" = "pengguna") => {
      setMeetingNotes(teks);
      if (by === "ai") {
        appendLog("meeting", "AI memperbarui notulen rapat di kanvas (simulasi lokal).", activeRole);
      }
    },
    [activeRole, appendLog],
  );

  const updateFinanceNote = useCallback(
    (patch: Partial<FinanceNote>) => {
      setFinanceNote((prev) => ({ ...prev, ...patch }));
      appendLog("finance", "Memperbarui catatan tinjauan Finance (usulan PRD).", activeRole);
    },
    [activeRole, appendLog],
  );

  const undoLastAiEdit = useCallback(() => {
    if (!lastCanvasUndo) return;
    lastCanvasUndo.restore();
    setCopilotMessages((prev) => [
      ...prev,
      {
        id: nextId("cp"),
        pengirim: "ai",
        agentNama:
          subAgents.find((a) => a.id === activeAgentId)?.nama ?? "Flowkestra Utama",
        konteksRoute: "/",
        teks: `Perubahan AI dibatalkan: ${lastCanvasUndo.label}.`,
        waktu: "Baru saja",
      },
    ]);
    setLastCanvasUndo(null);
  }, [activeAgentId, lastCanvasUndo, nextId, subAgents]);

  const runCopilotPrompt = useCallback(
    (route: string, prompt: string) => {
      const trimmed = prompt.trim();
      if (!trimmed) return;
      const lower = trimmed.toLowerCase();
      const agent =
        subAgents.find((a) => a.id === activeAgentId) ?? subAgents[0];
      const contextLabel = getRouteContextLabel(route, activeStrategyStage);

      const userEntry: CopilotMessage = {
        id: nextId("cp"),
        pengirim: "pengguna",
        agentNama: agent.nama,
        konteksRoute: route,
        teks: trimmed,
        waktu: "Baru saja",
      };

      const forbiddenMatch =
        /\b(setujui|approve|acc|kirim whatsapp|kirim wa|unggah otomatis|publish otomatis|posting otomatis)\b/.test(
          lower,
        );
      if (forbiddenMatch) {
        const reply: CopilotMessage = {
          id: nextId("cp"),
          pengirim: "ai",
          agentNama: agent.nama,
          konteksRoute: route,
          teks: "Saya tidak memiliki izin untuk menyetujui brief, mengirim WhatsApp, atau mengunggah konten otomatis. Sesuai prinsip produk, saya hanya menyiapkan draf di kanvas. Silakan klik tombol persetujuan atau pengiriman sendiri.",
          langkahTool: [
            `Membaca konteks ${contextLabel}`,
            "Menolak tindakan otomatis (wajib persetujuan manusia)",
          ],
          waktu: "Baru saja",
        };
        setCopilotMessages((prev) => [...prev, userEntry, reply]);
        return;
      }

      const ruleSnippet = agent.aturan.split(".")[0];
      let replyText = "";
      let steps: string[] = [
        `Membaca memori ${companyName} dan aturan ${agent.nama}`,
        `Memahami konteks menu ${contextLabel}`,
      ];

      if (route === "/") {
        const snapshot = structuredClone(strategyBlocks);
        const stageMeta = STRATEGY_STAGE_META[activeStrategyStage];
        const targetBlock = strategyBlocks.find((b) => b.tahap === activeStrategyStage);
        const draftByStage: Record<StrategyStageKey, string> = {
          audit: `Draf ${agent.nama} (Audit): Kekuatan saat ini adalah produk ${MOCK_BRIEF_V1.isi.produk} dengan harga normal Rp129.000 dan batas diskon 15%. Data pesaing dan permintaan pasar eksternal masih perlu dilengkapi dari riset tim. Aturan aktif: ${ruleSnippet}.`,
          focus: `Draf ${agent.nama} (Focus STP): Segmentasi utama perempuan 20-30 tahun dengan kulit kusam, ditambah pelanggan lama seperti Dewi (interval beli 32 hari). Posisi penawaran menekankan promo terukur 10% (kode GLOW10) tanpa klaim di luar profil. Aturan aktif: ${ruleSnippet}.`,
          execute: `Draf ${agent.nama} (Execute 4Ps + RACE): Gunakan harga promo Rp116.100 untuk periode 2027-01-18 s.d. 2027-01-25 di Instagram, TikTok, dan WhatsApp. Pastikan seluruh caption dan pesan melewati pemeriksaan diskon 10% sebelum disetujui manusia. Aturan aktif: ${ruleSnippet}.`,
          measure: `Draf ${agent.nama} (Measure & Iterate): Evaluasi Desember mencatat jangkauan 14.200/20.000 (tidak tercapai), klik WA 318/300 (tercapai), order 64/60 (tercapai), omzet Rp7.430.400. Fokus iterasi: perbaiki jangkauan konten TOFU. Biaya produksi masih belum diisi.`,
        };

        if (targetBlock) {
          updateStrategyBlock(targetBlock.id, draftByStage[activeStrategyStage], "ai");
          setLastCanvasUndo({
            label: `draf ${stageMeta.judul}`,
            restore: () => setStrategyBlocks(snapshot),
          });
          steps = [...steps, `Memperbarui kanvas "${targetBlock.judul}" (${stageMeta.judul})`];
          replyText = `Draf kanvas tahap ${stageMeta.nomor}. ${stageMeta.judul} sudah diperbarui memakai memori ${companyName} dan aturan ${agent.nama}. Anda dapat menyunting langsung atau klik Batalkan.`;
        } else {
          addStrategyBlock(
            activeStrategyStage,
            stageMeta.kerangka,
            `Catatan ${stageMeta.judul}`,
            draftByStage[activeStrategyStage],
            "ai",
          );
          setLastCanvasUndo({
            label: `tambah catatan ${stageMeta.judul}`,
            restore: () => setStrategyBlocks(snapshot),
          });
          steps = [...steps, `Menambah blok kanvas baru di tahap ${stageMeta.judul}`];
          replyText = `Blok kanvas baru berhasil ditambahkan pada tahap ${stageMeta.judul}.`;
        }
        appendLog(
          "strategi",
          `${agent.nama} menyusun draf kanvas tahap ${stageMeta.judul} (simulasi lokal).`,
          activeRole,
        );
      } else if (route.startsWith("/brief")) {
        const parsedAmount = extractBudgetFromPrompt(trimmed) ?? 2500000;
        if (lower.includes("anggaran") || lower.includes("budget") || extractBudgetFromPrompt(trimmed)) {
          if (activeRole === "kreatif") {
            const snapshot = structuredClone(briefs);
            const res = fillBriefBudget(parsedAmount);
            if (res.ok) {
              setLastCanvasUndo({
                label: "pengisian draf anggaran brief",
                restore: () => setBriefs(snapshot),
              });
              steps = [
                ...steps,
                `Mengisi draf anggaran Rp${new Intl.NumberFormat("id-ID").format(parsedAmount)} ke kanvas Brief`,
              ];
              replyText = `Anggaran draf brief sudah diisi Rp${new Intl.NumberFormat("id-ID").format(parsedAmount)}. Brief kini lengkap untuk Anda ajukan sendiri ke Owner.`;
            } else {
              replyText = res.error ?? "Anggaran belum bisa diisi.";
            }
          } else {
            steps = [...steps, "Memeriksa hak peran aktif (bukan Tim Kreatif)"];
            replyText = `Peran aktif Anda ${ROLE_META[activeRole].label}. Untuk mengubah draf brief di kanvas, ganti peran ke Tim Kreatif terlebih dahulu.`;
          }
        } else {
          replyText = `${agent.nama} membaca brief Serum Januari (versi ${briefs[activeBriefIndex]?.versi ?? 1}). Sebutkan nominal anggaran (mis. "isi anggaran 2500000") untuk mengedit kanvas brief secara langsung.`;
        }
      } else if (route.startsWith("/caption")) {
        const snapshot = structuredClone(captionAsset);
        const fixedText = "Diskon 10% khusus minggu ini! Pakai kode GLOW10";
        updateCaption(fixedText, 10);
        setLastCanvasUndo({
          label: "perbaikan draf caption ke 10%",
          restore: () => setCaptionAsset(snapshot),
        });
        steps = [
          ...steps,
          "Mencocokkan diskon caption terhadap brief aktif (10%)",
          "Memperbarui draf caption di kanvas dan memeriksa ulang",
        ];
        replyText = `Draf caption sudah diperbaiki ke diskon 10% (kode GLOW10) sehingga lolos pemeriksaan simulasi. Persetujuan tetap menunggu tombol Tim Marketing. Aturan aktif: ${ruleSnippet}.`;
      } else if (route.startsWith("/meeting")) {
        const snapshot = meetingNotes;
        const participants = [...new Set(meetingMessages.map((m) => m.pelaku))].join(", ");
        const latestPoints = meetingMessages
          .slice(-4)
          .map((m, i) => `${i + 1}. ${m.pelaku}: ${m.teks}`)
          .join("\n");
        const nextNotes = `Ringkasan otomatis oleh ${agent.nama}\nPeserta: ${participants}\n\n${latestPoints}\n\nTindak lanjut: keputusan akhir tetap dilakukan oleh peran berwenang.`;
        updateMeetingNotes(nextNotes, "ai");
        setLastCanvasUndo({
          label: "ringkasan notulen rapat",
          restore: () => setMeetingNotes(snapshot),
        });
        steps = [
          ...steps,
          `Membaca ${meetingMessages.length} pesan rapat lintas-role`,
          "Menulis ringkasan ke kanvas Notulen Rapat",
        ];
        replyText = `Ringkasan chat rapat sudah ditulis ke kanvas Notulen Rapat oleh ${agent.nama}.`;
      } else if (route.startsWith("/finance")) {
        const snapshot = structuredClone(financeNote);
        const budgetValue = briefs[activeBriefIndex]?.isi.anggaran_rupiah ?? null;
        const summary = `Tinjauan ${agent.nama}: Anggaran brief Serum Januari saat ini ${
          budgetValue ? `Rp${new Intl.NumberFormat("id-ID").format(budgetValue)}` : "belum diisi"
        }. Harga promo Rp116.100 dari harga normal Rp129.000 (diskon 10%, batas perusahaan 15%). Omzet campaign Desember Rp7.430.400. Biaya produksi per unit belum diisi sehingga margin kotor belum dapat dihitung.`;
        updateFinanceNote({ catatanAnggaran: summary });
        setLastCanvasUndo({
          label: "catatan tinjauan Finance",
          restore: () => setFinanceNote(snapshot),
        });
        steps = [
          ...steps,
          "Membaca angka brief aktif dan evaluasi Desember (§8.3)",
          "Memperbarui catatan tinjauan di kanvas Finance",
        ];
        replyText =
          "Catatan tinjauan anggaran sudah diperbarui di kanvas Finance berdasarkan angka §8.3, tanpa mengarang biaya produksi.";
      } else if (route.startsWith("/profil")) {
        setOnboardingOpen(true);
        steps = [...steps, "Membuka panduan setup Automate AI"];
        replyText =
          "Saya membuka wizard setup Automate AI agar Anda bisa melengkapi memori bisnis dan tautan landing page secara bertahap.";
      } else if (route.startsWith("/evaluasi")) {
        const snapshot = structuredClone(evaluation);
        generateEvaluationSummary();
        setLastCanvasUndo({
          label: "ringkasan evaluasi Desember",
          restore: () => setEvaluation(snapshot),
        });
        steps = [
          ...steps,
          "Membaca hasil evaluasi campaign Desember (§8.3)",
          "Menulis penjelasan evaluasi ke kanvas",
        ];
        replyText =
          "Penjelasan evaluasi campaign Desember sudah ditulis ke kanvas memakai angka §8.3.";
      } else {
        replyText = `${agent.nama} aktif di konteks ${contextLabel}. Aturan yang dipakai: ${ruleSnippet}. Pindah ke Dashboard, Brief, Caption, Meeting, Finance, atau Evaluasi untuk mencoba pengeditan draf langsung ke kanvas.`;
      }

      const aiEntry: CopilotMessage = {
        id: nextId("cp"),
        pengirim: "ai",
        agentNama: agent.nama,
        konteksRoute: route,
        teks: replyText,
        langkahTool: steps,
        waktu: "Baru saja",
      };

      setCopilotMessages((prev) => [...prev, userEntry, aiEntry]);
      setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
    },
    [
      activeAgentId,
      activeBriefIndex,
      activeRole,
      activeStrategyStage,
      addStrategyBlock,
      appendLog,
      briefs,
      captionAsset,
      companyName,
      evaluation,
      fillBriefBudget,
      financeNote,
      generateEvaluationSummary,
      meetingMessages,
      meetingNotes,
      nextId,
      strategyBlocks,
      subAgents,
      updateCaption,
      updateFinanceNote,
      updateMeetingNotes,
      updateStrategyBlock,
    ],
  );

  const resetDemo = useCallback(() => {
    setCompanyName(MOCK_DEMO.perusahaan.nama);
    setViewMode("normal");
    setSisaProsesAi(MOCK_DEMO.sisa_proses_ai);
    setProfile(structuredClone(MOCK_PROFILE));
    setOnboardingDone(false);
    setOnboardingOpen(false);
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
    setLastCanvasUndo(null);
    setLogs(structuredClone(MOCK_LOGS));
  }, []);

  const value = useMemo<AppState>(
    () => ({
      companyName,
      accounts: MOCK_DEMO.akun,
      activeRole,
      setActiveRole,
      sisaProsesAi,
      viewMode,
      setViewMode,
      profile,
      toggleProfileConfirm,
      onboardingDone,
      onboardingOpen,
      setOnboardingOpen,
      completeOnboarding,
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
      lastCanvasUndo,
      undoLastAiEdit,
      runCopilotPrompt,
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
      captionAsset,
      companyName,
      completeOnboarding,
      copilotMessages,
      createNewBriefVersion,
      createSubAgent,
      customers,
      decideBrief,
      deleteSubAgent,
      evaluation,
      fillBriefBudget,
      financeNote,
      generateEvaluationSummary,
      lastCanvasUndo,
      links,
      logs,
      markSalesMessageUsed,
      meetingMessages,
      meetingNotes,
      onboardingDone,
      onboardingOpen,
      profile,
      resetDemo,
      roleChat,
      runCopilotPrompt,
      salesMessage,
      sendMeetingMessage,
      sendRoleChat,
      setActiveRole,
      sisaProsesAi,
      strategyBlocks,
      streamSteps,
      subAgents,
      submitBrief,
      tasks,
      toggleProfileConfirm,
      toggleTask,
      undoLastAiEdit,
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
