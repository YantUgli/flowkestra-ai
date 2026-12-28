"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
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
} from "@/api/mock";
import type {
  AccountInfo,
  AssetItem,
  BriefResponse,
  CampaignLinkItem,
  ChatMessage,
  CustomerItem,
  EvaluationResponse,
  LogItem,
  ProfileMock,
  Role,
  StreamStep,
  TaskItem,
  ViewMode,
} from "@/api/types";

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
  advanceCaptionStatus: (status: "disetujui" | "dipakai") => { ok: boolean; error?: string };
  customers: CustomerItem[];
  salesMessage: AssetItem;
  approveSalesMessage: () => { ok: boolean; error?: string };
  markSalesMessageUsed: () => { ok: boolean; error?: string };
  links: CampaignLinkItem[];
  addLink: (kanal: string, tujuan: "whatsapp" | "halaman") => { ok: boolean; error?: string };
  evaluation: EvaluationResponse;
  generateEvaluationSummary: () => void;
  logs: LogItem[];
  resetDemo: () => void;
}

const AppContext = createContext<AppState | null>(null);

function cloneInitialBriefs(): BriefResponse[] {
  return [structuredClone(MOCK_BRIEF_V1)];
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [activeRole, setActiveRoleState] = useState<Role>("owner");
  const [viewMode, setViewMode] = useState<ViewMode>("normal");
  const [sisaProsesAi, setSisaProsesAi] = useState<number>(MOCK_DEMO.sisa_proses_ai);
  const [profile, setProfile] = useState<ProfileMock>(() => structuredClone(MOCK_PROFILE));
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
  const [logs, setLogs] = useState<LogItem[]>(() => structuredClone(MOCK_LOGS));

  const appendLog = useCallback((kategori: LogItem["kategori"], aksi: string, role: Role) => {
    setLogs((prev) => [
      {
        id: `log_${Date.now()}_${prev.length + 1}`,
        kategori,
        pelaku: ROLE_META[role].label,
        peran: role,
        aksi,
        waktu: "Simulasi lokal",
      },
      ...prev,
    ]);
  }, []);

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
          id: `msg_${Date.now()}`,
          pengirim: "pengguna",
          nama: "Tim Kreatif",
          teks: `Anggaran campaign diisi Rp${new Intl.NumberFormat("id-ID").format(Math.round(amount))}.`,
          waktu: "Simulasi lokal",
        },
      ]);
      appendLog("brief", "Melengkapi anggaran pada draf brief (simulasi lokal).", activeRole);
      return { ok: true };
    },
    [activeBriefIndex, activeRole, appendLog],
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
      return { ok: false, error: "Hanya brief berstatus draf atau perlu revisi yang bisa diajukan." };
    }
    setBriefs((prev) =>
      prev.map((b, idx) =>
        idx === activeBriefIndex ? { ...b, status: "diajukan", catatan: null } : b,
      ),
    );
    appendLog("brief", `Mengajukan brief versi ${current.versi} ke Owner (simulasi lokal).`, activeRole);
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
            id: `u_${Date.now()}`,
            pengirim: "pengguna",
            nama: ROLE_META[role].label,
            teks: trimmed,
            waktu: "Simulasi lokal",
          },
          {
            id: `a_${Date.now() + 1}`,
            pengirim: "ai",
            nama: "Flowkestra",
            teks: "Ini tampilan simulasi. Setelah tersambung ke backend, jawaban AI selalu mengacu pada profil terkonfirmasi dan brief aktif.",
            waktu: "Simulasi lokal",
          },
        ],
      }));
      setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
    },
    [],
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
        return { ok: false, error: "Setujui caption terlebih dahulu sebelum menandai dipakai." };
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
    appendLog("aset", "Menandai pesan Dewi sudah dikirim lewat WhatsApp (simulasi lokal).", activeRole);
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
      const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (!slug) return { ok: false, error: "Nama kanal tidak valid." };
      setLinks((prev) => [
        ...prev,
        {
          id: `lnk_${Date.now()}`,
          kode: `glow-${slug}`,
          kanal: trimmed,
          tujuan,
          kunjungan: null,
        },
      ]);
      appendLog("aset", `Membuat tautan campaign untuk kanal ${trimmed} (simulasi lokal).`, activeRole);
      return { ok: true };
    },
    [activeRole, appendLog],
  );

  const generateEvaluationSummary = useCallback(() => {
    setEvaluation((prev) => ({
      ...prev,
      penjelasan:
        "Ringkasan simulasi dari angka §8.3: jangkauan konten (14.200) berada di bawah target (20.000), sedangkan klik WhatsApp (318 dari 300) dan pesanan (64 dari 60) tercapai dengan omzet Rp7.430.400. Fokus perbaikan campaign berikutnya ada pada jangkauan awal konten.",
    }));
    setSisaProsesAi((prev) => (prev > 0 ? prev - 1 : 0));
    appendLog("sistem", "Menyusun penjelasan evaluasi campaign Desember (simulasi lokal).", activeRole);
  }, [activeRole, appendLog]);

  const resetDemo = useCallback(() => {
    setViewMode("normal");
    setSisaProsesAi(MOCK_DEMO.sisa_proses_ai);
    setProfile(structuredClone(MOCK_PROFILE));
    setBriefs(cloneInitialBriefs());
    setActiveBriefIndex(0);
    setBriefChat(structuredClone(MOCK_BRIEF_CHAT));
    setTasks(structuredClone(MOCK_TASKS));
    setRoleChat(structuredClone(MOCK_ROLE_CHAT));
    setCaptionAsset(structuredClone(MOCK_CAPTION_ASSET));
    setSalesMessage(structuredClone(MOCK_SALES_MESSAGE));
    setLinks(structuredClone(MOCK_LINKS));
    setEvaluation(structuredClone(MOCK_EVALUATION_DEC));
    setLogs(structuredClone(MOCK_LOGS));
  }, []);

  const value = useMemo<AppState>(
    () => ({
      companyName: MOCK_DEMO.perusahaan.nama,
      accounts: MOCK_DEMO.akun,
      activeRole,
      setActiveRole,
      sisaProsesAi,
      viewMode,
      setViewMode,
      profile,
      toggleProfileConfirm,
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
      logs,
      resetDemo,
    }),
    [
      activeBriefIndex,
      activeRole,
      addLink,
      advanceCaptionStatus,
      approveSalesMessage,
      briefChat,
      briefs,
      captionAsset,
      createNewBriefVersion,
      customers,
      decideBrief,
      evaluation,
      fillBriefBudget,
      generateEvaluationSummary,
      links,
      logs,
      markSalesMessageUsed,
      profile,
      resetDemo,
      roleChat,
      salesMessage,
      sendRoleChat,
      setActiveRole,
      sisaProsesAi,
      streamSteps,
      submitBrief,
      tasks,
      toggleProfileConfirm,
      toggleTask,
      updateCaption,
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
