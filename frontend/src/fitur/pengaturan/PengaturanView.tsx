"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { MOCK_ERROR_SAMPLE } from "@/api/mock";
import { searchRagSnippets } from "@/api/settingsRag";
import type {
  ChannelIntegrationItem,
  RagDocumentCategory,
  RagRetrievalMode,
} from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconClose, IconPlus } from "@/komponen/icons";
import { TransitionLink } from "@/komponen/TransitionLink";
import {
  Badge,
  Button,
  Card,
  DataStateView,
  PageHeader,
} from "@/komponen/ui";

type SettingsTabKey = "setup" | "rag" | "koneksi";

const SETTINGS_TABS: { key: SettingsTabKey; label: string }[] = [
  { key: "setup", label: "Setup AI & Tur" },
  { key: "rag", label: "RAG & Pengetahuan AI" },
  { key: "koneksi", label: "Koneksi Kanal & Iklan" },
];

const RAG_CATEGORY_LABELS: Record<RagDocumentCategory, string> = {
  produk: "Produk",
  sop: "SOP & Guardrail",
  brand: "Brand Voice",
  campaign: "Campaign",
  url: "Landing Page",
};

const SYNC_LABELS: Record<"15m" | "1j" | "harian", string> = {
  "15m": "Tiap 15 menit",
  "1j": "Tiap 1 jam",
  harian: "Sekali sehari",
};

function maskAccountId(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 6) return clean;
  return `${clean.slice(0, 4)}***${clean.slice(-3)}`;
}

export function PengaturanView() {
  const {
    activeBusiness,
    profile,
    onboardingDone,
    mvpFocusMode,
    toggleMvpFocusMode,
    setOnboardingOpen,
    startFeatureTour,
    ragSettings,
    ragDocuments,
    updateRagSettings,
    addRagDocument,
    toggleRagDocument,
    reindexRagDocuments,
    deleteRagDocument,
    integrations,
    connectIntegration,
    disconnectIntegration,
    syncIntegrationNow,
    addCustomIntegration,
    viewMode,
    setViewMode,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<SettingsTabKey>("setup");
  const tabRefs = useRef<Partial<Record<SettingsTabKey, HTMLButtonElement | null>>>({});

  /* RAG Sandbox query state */
  const [ragQuery, setRagQuery] = useState("aturan promo diskon");
  const [ragTestExecuted, setRagTestExecuted] = useState(false);

  /* Add RAG document dialog */
  const addDocDialogRef = useRef<HTMLDialogElement>(null);
  const [addDocOpen, setAddDocOpen] = useState(false);
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState<RagDocumentCategory>("produk");
  const [docContent, setDocContent] = useState("");
  const [docError, setDocError] = useState<string | null>(null);

  /* Configure channel integration dialog */
  const connectDialogRef = useRef<HTMLDialogElement>(null);
  const [editingIntegration, setEditingIntegration] =
    useState<ChannelIntegrationItem | null>(null);
  const [connAccountId, setConnAccountId] = useState("");
  const [connEndpoint, setConnEndpoint] = useState("");
  const [connSchedule, setConnSchedule] = useState<"15m" | "1j" | "harian">("1j");
  const [connError, setConnError] = useState<string | null>(null);

  /* Add custom integration dialog */
  const customIntDialogRef = useRef<HTMLDialogElement>(null);
  const [customIntOpen, setCustomIntOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customAccountId, setCustomAccountId] = useState("");
  const [customEndpoint, setCustomEndpoint] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = addDocDialogRef.current;
    if (!dialog) return;
    if (addDocOpen && !dialog.open) dialog.showModal();
    else if (!addDocOpen && dialog.open) dialog.close();
  }, [addDocOpen]);

  useEffect(() => {
    const dialog = connectDialogRef.current;
    if (!dialog) return;
    if (editingIntegration && !dialog.open) dialog.showModal();
    else if (!editingIntegration && dialog.open) dialog.close();
  }, [editingIntegration]);

  useEffect(() => {
    const dialog = customIntDialogRef.current;
    if (!dialog) return;
    if (customIntOpen && !dialog.open) dialog.showModal();
    else if (!customIntOpen && dialog.open) dialog.close();
  }, [customIntOpen]);

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Pengaturan"
          description="Konfigurasi memori bisnis AI, RAG pengetahuan, koneksi iklan, dan tutorial fitur."
        />
        <DataStateView
          mode={viewMode}
          title="pengaturan"
          loadingLabel="pengaturan ruang kerja"
          emptyTitle="Belum ada konfigurasi tambahan"
          emptyDescription="Mulai dengan Setup AI bertahap atau tambahkan dokumen RAG perusahaan."
          emptyActionLabel="Jalankan Setup AI"
          onEmptyAction={() => {
            setViewMode("normal");
            setOnboardingOpen(true);
          }}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % SETTINGS_TABS.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (index - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = SETTINGS_TABS.length - 1;
    else return;

    event.preventDefault();
    const targetTab = SETTINGS_TABS[nextIndex];
    if (!targetTab) return;
    setActiveTab(targetTab.key);
    tabRefs.current[targetTab.key]?.focus();
  }

  function handleOpenConnect(item: ChannelIntegrationItem) {
    setEditingIntegration(item);
    setConnAccountId(item.accountIdValue);
    setConnEndpoint(item.endpointUrl ?? "");
    setConnSchedule(item.sinkronJadwal);
    setConnError(null);
  }

  function handleSubmitConnect(event: FormEvent) {
    event.preventDefault();
    if (!editingIntegration) return;
    const res = connectIntegration(editingIntegration.id, {
      accountIdValue: connAccountId,
      endpointUrl: connEndpoint,
      sinkronJadwal: connSchedule,
    });
    if (!res.ok) {
      setConnError(res.error ?? "Gagal menghubungkan akun.");
      return;
    }
    setEditingIntegration(null);
    setConnError(null);
  }

  function handleSubmitCustomIntegration(event: FormEvent) {
    event.preventDefault();
    const res = addCustomIntegration({
      nama: customName,
      accountIdValue: customAccountId,
      endpointUrl: customEndpoint,
    });
    if (!res.ok) {
      setCustomError(res.error ?? "Gagal menambah koneksi kustom.");
      return;
    }
    setCustomName("");
    setCustomAccountId("");
    setCustomEndpoint("");
    setCustomError(null);
    setCustomIntOpen(false);
  }

  function handlePickRagFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!docTitle.trim()) setDocTitle(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string" && reader.result.trim()) {
        setDocContent(reader.result.slice(0, 6000));
      } else {
        setDocContent(
          `Ringkasan berkas ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB) untuk basis pengetahuan RAG ${activeBusiness.nama}.`,
        );
      }
    };
    reader.readAsText(file);
  }

  function handleSubmitAddDoc(event: FormEvent) {
    event.preventDefault();
    const res = addRagDocument({
      judul: docTitle,
      kategori: docCategory,
      konten: docContent,
    });
    if (!res.ok) {
      setDocError(res.error ?? "Gagal menambah sumber RAG.");
      return;
    }
    setDocTitle("");
    setDocContent("");
    setDocCategory("produk");
    setDocError(null);
    setAddDocOpen(false);
  }

  const ragHits = searchRagSnippets(ragQuery, ragDocuments, ragSettings);
  const activeRagCount = ragDocuments.filter((d) => d.aktif).length;
  const totalChunks = ragDocuments
    .filter((d) => d.aktif)
    .reduce((sum, d) => sum + d.jumlahChunk, 0);
  const connectedCount = integrations.filter((i) => i.status === "terhubung").length;

  return (
    <>
      <PageHeader
        title="Pengaturan"
        description={`Konfigurasi Setup AI, basis pengetahuan RAG, dan koneksi kanal iklan khusus untuk ${activeBusiness.nama}.`}
        actions={
          <>
            <Button variant="secondary" onClick={startFeatureTour}>
              Mulai Tutorial Fitur
            </Button>
            <Button variant="ai" onClick={() => setOnboardingOpen(true)}>
              <span>Setup AI bertahap</span>
            </Button>
          </>
        }
      />

      {/* Accessible single-row scrollable tablist */}
      <div
        role="tablist"
        aria-label="Kategori pengaturan"
        className="fk-scroll mb-6 flex gap-1 overflow-x-auto border-b border-[var(--fk-border-default)]"
      >
        {SETTINGS_TABS.map((tab, idx) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[tab.key] = el;
              }}
              id={`tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab.key)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`relative min-h-[44px] shrink-0 whitespace-nowrap px-4 py-2.5 text-sm font-semibold transition-colors ${
                selected
                  ? "text-[var(--fk-blue-700)] after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-[var(--fk-blue-600)] after:content-['']"
                  : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Setup AI & Feature Tour */}
      <div
        role="tabpanel"
        aria-labelledby="tab-setup"
        hidden={activeTab !== "setup"}
      >
        <div className="space-y-6">
          <Card flat>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                  Mode Fokus MVP (Demo 3 Menit)
                </h2>
                <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                  Sembunyikan sementara grup Ekspansi (Di luar MVP) dan tab berlabel Usulan agar layar hanya menampilkan alur inti PRD saat rekaman demo juri. Fitur tidak dihapus dan dapat dimunculkan lagi kapan saja.
                </p>
              </div>
              <Button
                variant={mvpFocusMode ? "primary" : "secondary"}
                aria-pressed={mvpFocusMode}
                onClick={toggleMvpFocusMode}
                className="shrink-0"
              >
                {mvpFocusMode ? "Aktif (MVP saja)" : "Aktifkan Mode Fokus"}
              </Button>
            </div>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
                    Pengenalan Perusahaan (Setup AI)
                  </h2>
                  <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
                    Panduan bertahap agar AI mengenali produk, target audiens, batas diskon,
                    dan kata yang dilarang.
                  </p>
                </div>
                <Badge tone={onboardingDone ? "growth" : "alert"}>
                  {onboardingDone ? "Lengkap" : "Perlu setup"}
                </Badge>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button variant="ai" onClick={() => setOnboardingOpen(true)}>
                  <span>
                    {onboardingDone ? "Ubah lewat Setup AI" : "Mulai Setup AI sekarang"}
                  </span>
                </Button>
                <TransitionLink
                  href="/profil"
                  className="fk-interactive inline-flex min-h-[44px] items-center rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3.5 text-sm font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)]"
                >
                  Lihat tabel profil
                </TransitionLink>
              </div>
            </Card>

            <Card>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
                    Tutorial Fitur Interaktif
                  </h2>
                  <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
                    Panduan langkah demi langkah ala tutorial gim (Next / Back) menelusuri
                    Dashboard, Strategi Notion, Sub-Agent, AI, dan Pengaturan.
                  </p>
                </div>
                <Badge tone={activeBusiness.tourDone ? "neutral" : "plan"}>
                  {activeBusiness.tourDone ? "Sudah dilihat" : "Baru"}
                </Badge>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button variant="primary" onClick={startFeatureTour}>
                  Mulai Tutorial (7 Langkah)
                </Button>
              </div>
            </Card>
          </div>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[var(--fk-text-primary)]">
                  Ringkasan Memori Aktif ({activeBusiness.nama})
                </h3>
                <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                  Status profil:{" "}
                  {profile.status === "dikonfirmasi"
                    ? "Terkonfirmasi Owner"
                    : "Draf menunggu konfirmasi"}
                </p>
              </div>
              <Badge tone="neutral">
                <span className="font-numeric">
                  {activeRagCount} sumber RAG · {connectedCount} kanal
                </span>
              </Badge>
            </div>

            <div className="mt-4 divide-y divide-[var(--fk-border-default)]">
              {profile.bagian.map((item) => {
                const isMissing = item.nilai.startsWith("Belum diisi");
                return (
                  <div
                    key={item.kunci}
                    className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--fk-text-primary)]">
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-sm text-[var(--fk-text-secondary)]">
                        {item.nilai}
                      </p>
                    </div>
                    <Badge tone={isMissing ? "alert" : "growth"}>
                      {isMissing ? "Perlu diisi" : "Tersedia"}
                    </Badge>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      {/* Tab 2: RAG & Knowledge Settings */}
      <div
        role="tabpanel"
        aria-labelledby="tab-rag"
        hidden={activeTab !== "rag"}
      >
        <div className="space-y-6">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--fk-border-default)] pb-4">
              <div>
                <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
                  Pengambilan Pengetahuan AI (RAG)
                </h2>
                <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
                  Saat aktif, Asisten AI mencari potongan informasi relevan dari dokumen{" "}
                  {activeBusiness.nama} sebelum menjawab atau menyusun kanvas.
                </p>
              </div>

              <label
                htmlFor="rag-enabled-switch"
                className="inline-flex min-h-[44px] items-center gap-3 rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3.5 py-2 text-sm font-semibold text-[var(--fk-text-primary)]"
              >
                <input
                  id="rag-enabled-switch"
                  type="checkbox"
                  role="switch"
                  aria-checked={ragSettings.aktif}
                  checked={ragSettings.aktif}
                  onChange={(e) => updateRagSettings({ aktif: e.target.checked })}
                  className="h-5 w-5 accent-[var(--fk-blue-600)]"
                />
                <span>{ragSettings.aktif ? "RAG Aktif" : "RAG Nonaktif"}</span>
              </label>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="rag-mode" className="block text-sm font-semibold">
                  Mode Retrieval
                </label>
                <select
                  id="rag-mode"
                  value={ragSettings.modeRetrieval}
                  onChange={(e) =>
                    updateRagSettings({
                      modeRetrieval: e.target.value as RagRetrievalMode,
                    })
                  }
                  className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                >
                  <option value="hibrida">Hibrida (Kata kunci + Semantik)</option>
                  <option value="semantik">Semantik (Makna konteks)</option>
                  <option value="kata_kunci">Kata Kunci Ketat</option>
                </select>
              </div>

              <div>
                <label htmlFor="rag-chunk" className="block text-sm font-semibold">
                  Ukuran Potongan (Chunk)
                </label>
                <select
                  id="rag-chunk"
                  value={String(ragSettings.ukuranChunkToken)}
                  onChange={(e) =>
                    updateRagSettings({
                      ukuranChunkToken: Number(e.target.value) as 300 | 500 | 800,
                    })
                  }
                  className="font-numeric mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                >
                  <option value="300">300 token (Presisi detail)</option>
                  <option value="500">500 token (Seimbang)</option>
                  <option value="800">800 token (Konteks luas)</option>
                </select>
              </div>

              <div>
                <label htmlFor="rag-topk" className="block text-sm font-semibold">
                  Jumlah Konteks (Top-K)
                </label>
                <select
                  id="rag-topk"
                  value={String(ragSettings.topK)}
                  onChange={(e) =>
                    updateRagSettings({ topK: Number(e.target.value) })
                  }
                  className="font-numeric mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                >
                  <option value="2">2 sumber teratas</option>
                  <option value="4">4 sumber teratas</option>
                  <option value="6">6 sumber teratas</option>
                  <option value="8">8 sumber teratas</option>
                </select>
              </div>

              <div>
                <label htmlFor="rag-overlap" className="block text-sm font-semibold">
                  Overlap Token
                </label>
                <select
                  id="rag-overlap"
                  value={String(ragSettings.overlapToken)}
                  onChange={(e) =>
                    updateRagSettings({ overlapToken: Number(e.target.value) })
                  }
                  className="font-numeric mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                >
                  <option value="40">40 token</option>
                  <option value="80">80 token</option>
                  <option value="120">120 token</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="rag-threshold" className="text-sm font-semibold">
                    Ambang Kemiripan Minimum
                  </label>
                  <span className="font-numeric rounded-[6px] bg-[var(--fk-bg-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--fk-text-primary)]">
                    {ragSettings.ambangKemiripan.toFixed(2)}
                  </span>
                </div>
                <input
                  id="rag-threshold"
                  type="range"
                  min={0.5}
                  max={0.9}
                  step={0.02}
                  value={ragSettings.ambangKemiripan}
                  onChange={(e) =>
                    updateRagSettings({ ambangKemiripan: Number(e.target.value) })
                  }
                  className="mt-3 w-full accent-[var(--fk-blue-600)]"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-3 border-t border-[var(--fk-border-default)] pt-4">
              <label className="inline-flex min-h-[40px] items-center gap-2 text-sm text-[var(--fk-text-primary)]">
                <input
                  type="checkbox"
                  checked={ragSettings.sertakanSitasi}
                  onChange={(e) =>
                    updateRagSettings({ sertakanSitasi: e.target.checked })
                  }
                  className="h-4 w-4 accent-[var(--fk-blue-600)]"
                />
                <span>Sertakan sitasi dokumen di jejak AI</span>
              </label>

              <label className="inline-flex min-h-[40px] items-center gap-2 text-sm text-[var(--fk-text-primary)]">
                <input
                  type="checkbox"
                  checked={ragSettings.prioritaskanStrategiTerbaru}
                  onChange={(e) =>
                    updateRagSettings({
                      prioritaskanStrategiTerbaru: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[var(--fk-blue-600)]"
                />
                <span>Prioritaskan blok Strategi Notion terbaru</span>
              </label>
            </div>
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[var(--fk-text-primary)]">
                  Basis Dokumen RAG
                </h3>
                <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                  <span className="font-numeric">{activeRagCount}</span> sumber aktif ·
                  total <span className="font-numeric">{totalChunks}</span> potongan siap
                  ditarik AI
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" onClick={reindexRagDocuments}>
                  Indeks Ulang
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    setDocError(null);
                    setAddDocOpen(true);
                  }}
                >
                  <IconPlus className="h-4 w-4" />
                  <span>Tambah Dokumen RAG</span>
                </Button>
              </div>
            </div>

            {ragDocuments.length === 0 ? (
              <p className="mt-4 rounded-[12px] border border-dashed border-[var(--fk-border-strong)] p-4 text-sm text-[var(--fk-text-secondary)]">
                Belum ada dokumen pengetahuan untuk {activeBusiness.nama}. Klik Tambah
                Dokumen RAG untuk mengunggah katalog, FAQ, atau SOP.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[var(--fk-border-default)]">
                {ragDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-[var(--fk-text-primary)]">
                          {doc.judul}
                        </p>
                        <Badge tone="neutral">
                          {RAG_CATEGORY_LABELS[doc.kategori]}
                        </Badge>
                        <Badge tone={doc.aktif ? "growth" : "neutral"}>
                          {doc.aktif ? "Aktif" : "Dijeda"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
                        {doc.ringkasan}
                      </p>
                      <p className="font-numeric mt-1 text-[11px] text-[var(--fk-text-secondary)]">
                        {doc.jumlahChunk} chunk · {doc.terakhirDiindeks}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => toggleRagDocument(doc.id)}
                      >
                        {doc.aktif ? "Jeda" : "Aktifkan"}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => deleteRagDocument(doc.id)}
                      >
                        Hapus
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <h3 className="text-base font-bold text-[var(--fk-text-primary)]">
              Uji Kueri RAG Langsung
            </h3>
            <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
              Simulasikan pertanyaan untuk melihat sumber mana yang akan ditarik oleh AI.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                aria-label="Kata kunci uji RAG"
                value={ragQuery}
                onChange={(e) => {
                  setRagQuery(e.target.value);
                  setRagTestExecuted(true);
                }}
                placeholder="Contoh: diskon produk atau klaim manfaat"
                className="min-h-[44px] flex-1 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
              />
              <Button variant="ai" onClick={() => setRagTestExecuted(true)}>
                Uji Tarik Konteks
              </Button>
            </div>

            {ragTestExecuted || ragQuery.trim() ? (
              <div className="mt-4 space-y-2">
                {!ragSettings.aktif ? (
                  <p className="text-sm text-[var(--fk-text-secondary)]">
                    RAG sedang nonaktif untuk perusahaan ini.
                  </p>
                ) : ragHits.length === 0 ? (
                  <p className="text-sm text-[var(--fk-text-secondary)]">
                    Tidak ada potongan yang melewati ambang kemiripan{" "}
                    <span className="font-numeric">
                      {ragSettings.ambangKemiripan.toFixed(2)}
                    </span>
                    . Coba turunkan ambang atau tambah dokumen terkait.
                  </p>
                ) : (
                  ragHits.map((hit) => (
                    <div
                      key={hit.docId}
                      className="rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--fk-text-primary)]">
                          {hit.judul}
                        </span>
                        <span className="font-numeric rounded-[6px] border border-[var(--fk-blue-200)] bg-[var(--fk-blue-50)] px-2 py-0.5 text-xs font-medium text-[var(--fk-blue-700)]">
                          Skor {hit.skor.toFixed(2)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--fk-text-secondary)]">
                        {hit.cuplikan}
                      </p>
                    </div>
                  ))
                )}
              </div>
            ) : null}
          </Card>
        </div>
      </div>

      {/* Tab 3: Channel & Ad Platform Integrations */}
      <div
        role="tabpanel"
        aria-labelledby="tab-koneksi"
        hidden={activeTab !== "koneksi"}
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Hubungkan Google Ads, Meta Ads, Analitik, atau Webhook API
              </p>
              <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Mode simulasi frontend: ID akun, izin data, dan endpoint disimpan lokal per
                bisnis sambil menunggu OAuth backend.
              </p>
            </div>
            <Button
              variant="primary"
              onClick={() => {
                setCustomError(null);
                setCustomIntOpen(true);
              }}
            >
              <IconPlus className="h-4 w-4" />
              <span>Tambah Koneksi Kustom</span>
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {integrations.map((item) => {
              const isConnected = item.status === "terhubung";
              return (
                <Card key={item.id} className="flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fk-text-secondary)]">
                          {item.kategori}
                        </span>
                        <h3 className="mt-0.5 text-base font-bold text-[var(--fk-text-primary)]">
                          {item.nama}
                        </h3>
                      </div>
                      <Badge tone={isConnected ? "growth" : "neutral"}>
                        {isConnected ? "Terhubung" : "Belum terhubung"}
                      </Badge>
                    </div>

                    <p className="mt-2 text-sm leading-relaxed text-[var(--fk-text-secondary)]">
                      {item.deskripsi}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.izinData.map((scope) => (
                        <span
                          key={scope}
                          className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2 py-0.5 text-[11px] font-medium text-[var(--fk-text-secondary)]"
                        >
                          {scope}
                        </span>
                      ))}
                    </div>

                    {isConnected ? (
                      <div className="mt-3 rounded-[10px] border border-[var(--fk-green-200)] bg-[var(--fk-green-50)] px-3 py-2 text-xs text-[var(--fk-green-text)]">
                        <p className="font-semibold">
                          ID Terhubung:{" "}
                          <span className="font-numeric">
                            {maskAccountId(item.accountIdValue)}
                          </span>
                        </p>
                        <p className="mt-0.5">
                          Jadwal: {SYNC_LABELS[item.sinkronJadwal]}
                          {item.terakhirSinkron ? ` · ${item.terakhirSinkron}` : ""}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-[var(--fk-border-default)] pt-3">
                    <Button
                      variant={isConnected ? "secondary" : "primary"}
                      onClick={() => handleOpenConnect(item)}
                    >
                      {isConnected ? "Atur koneksi" : "Hubungkan"}
                    </Button>
                    {isConnected ? (
                      <>
                        <Button
                          variant="secondary"
                          onClick={() => syncIntegrationNow(item.id)}
                        >
                          Sinkronkan
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => disconnectIntegration(item.id)}
                        >
                          Putuskan
                        </Button>
                      </>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dialog: Tambah Dokumen RAG */}
      <dialog
        ref={addDocDialogRef}
        aria-labelledby="add-rag-title"
        onCancel={(e) => {
          e.preventDefault();
          setAddDocOpen(false);
        }}
        onClick={(e) => {
          if (e.target === addDocDialogRef.current) setAddDocOpen(false);
        }}
        className="m-auto w-[min(540px,94dvw)] rounded-[14px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-0 text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-float)] backdrop:bg-[var(--fk-backdrop)]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--fk-border-default)] px-5 py-4">
          <h2 id="add-rag-title" className="text-lg font-bold">
            Tambah Dokumen Pengetahuan RAG
          </h2>
          <button
            type="button"
            onClick={() => setAddDocOpen(false)}
            aria-label="Tutup dialog tambah dokumen RAG"
            className="fk-hit-slop inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)]"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmitAddDoc} className="space-y-4 px-5 py-5">
          {docError ? (
            <div
              role="alert"
              className="rounded-[10px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-sm text-[var(--fk-red-700)]"
            >
              {docError}
            </div>
          ) : null}

          <div>
            <label htmlFor="rag-doc-file" className="block text-sm font-semibold">
              Unggah berkas teks / Markdown (opsional)
            </label>
            <input
              id="rag-doc-file"
              type="file"
              accept=".txt,.md,.csv,.json,.pdf"
              onChange={handlePickRagFile}
              className="mt-1.5 block w-full text-xs text-[var(--fk-text-secondary)] file:mr-3 file:min-h-[38px] file:rounded-[8px] file:border file:border-[var(--fk-border-default)] file:bg-[var(--fk-bg-secondary)] file:px-3 file:text-xs file:font-semibold file:text-[var(--fk-text-primary)]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rag-doc-title" className="block text-sm font-semibold">
                Judul sumber
              </label>
              <input
                id="rag-doc-title"
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Contoh: FAQ Promo Lebaran.md"
                className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="rag-doc-cat" className="block text-sm font-semibold">
                Kategori
              </label>
              <select
                id="rag-doc-cat"
                value={docCategory}
                onChange={(e) =>
                  setDocCategory(e.target.value as RagDocumentCategory)
                }
                className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm"
              >
                <option value="produk">Produk & Harga</option>
                <option value="sop">SOP & Guardrail</option>
                <option value="brand">Brand Voice</option>
                <option value="campaign">Arsip Campaign</option>
                <option value="url">Salinan Halaman Web</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rag-doc-body" className="block text-sm font-semibold">
              Isi pengetahuan yang diindeks
            </label>
            <textarea
              id="rag-doc-body"
              rows={5}
              value={docContent}
              onChange={(e) => setDocContent(e.target.value)}
              placeholder="Tempel ringkasan FAQ, aturan klaim, atau catatan campaign untuk dipecah menjadi potongan RAG..."
              className="mt-1.5 w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--fk-border-default)] pt-4">
            <Button variant="secondary" onClick={() => setAddDocOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan &amp; Indeks
            </Button>
          </div>
        </form>
      </dialog>

      {/* Dialog: Hubungkan Platform Iklan */}
      <dialog
        ref={connectDialogRef}
        aria-labelledby="connect-int-title"
        onCancel={(e) => {
          e.preventDefault();
          setEditingIntegration(null);
        }}
        onClick={(e) => {
          if (e.target === connectDialogRef.current) setEditingIntegration(null);
        }}
        className="m-auto w-[min(500px,94dvw)] rounded-[14px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-0 text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-float)] backdrop:bg-[var(--fk-backdrop)]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--fk-border-default)] px-5 py-4">
          <h2 id="connect-int-title" className="text-lg font-bold">
            {editingIntegration
              ? `Konfigurasi ${editingIntegration.nama}`
              : "Konfigurasi Koneksi"}
          </h2>
          <button
            type="button"
            onClick={() => setEditingIntegration(null)}
            aria-label="Tutup konfigurasi koneksi"
            className="fk-hit-slop inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)]"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmitConnect} className="space-y-4 px-5 py-5">
          {connError ? (
            <div
              role="alert"
              className="rounded-[10px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-sm text-[var(--fk-red-700)]"
            >
              {connError}
            </div>
          ) : null}

          <div>
            <label htmlFor="conn-acc-id" className="block text-sm font-semibold">
              {editingIntegration?.accountIdLabel ?? "ID Akun"}
            </label>
            <input
              id="conn-acc-id"
              type="text"
              value={connAccountId}
              onChange={(e) => setConnAccountId(e.target.value)}
              placeholder="Masukkan ID akun iklan atau properti"
              className="font-numeric mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm"
            />
          </div>

          {editingIntegration?.kode === "ga4" ||
          editingIntegration?.kode === "custom" ? (
            <div>
              <label htmlFor="conn-endpoint" className="block text-sm font-semibold">
                URL Situs / Endpoint Webhook
              </label>
              <input
                id="conn-endpoint"
                type="url"
                value={connEndpoint}
                onChange={(e) => setConnEndpoint(e.target.value)}
                placeholder="https://contoh.example/webhook"
                className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="conn-schedule" className="block text-sm font-semibold">
              Jadwal Sinkronisasi
            </label>
            <select
              id="conn-schedule"
              value={connSchedule}
              onChange={(e) =>
                setConnSchedule(e.target.value as "15m" | "1j" | "harian")
              }
              className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm"
            >
              <option value="15m">Tiap 15 menit</option>
              <option value="1j">Tiap 1 jam</option>
              <option value="harian">Sekali sehari</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--fk-border-default)] pt-4">
            <Button variant="secondary" onClick={() => setEditingIntegration(null)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan &amp; Hubungkan
            </Button>
          </div>
        </form>
      </dialog>

      {/* Dialog: Tambah Koneksi Kustom / Webhook */}
      <dialog
        ref={customIntDialogRef}
        aria-labelledby="custom-int-title"
        onCancel={(e) => {
          e.preventDefault();
          setCustomIntOpen(false);
        }}
        onClick={(e) => {
          if (e.target === customIntDialogRef.current) setCustomIntOpen(false);
        }}
        className="m-auto w-[min(500px,94dvw)] rounded-[14px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-0 text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-float)] backdrop:bg-[var(--fk-backdrop)]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--fk-border-default)] px-5 py-4">
          <h2 id="custom-int-title" className="text-lg font-bold">
            Tambah Koneksi Kustom / API
          </h2>
          <button
            type="button"
            onClick={() => setCustomIntOpen(false)}
            aria-label="Tutup tambah koneksi kustom"
            className="fk-hit-slop inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)]"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmitCustomIntegration} className="space-y-4 px-5 py-5">
          {customError ? (
            <div
              role="alert"
              className="rounded-[10px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-sm text-[var(--fk-red-700)]"
            >
              {customError}
            </div>
          ) : null}

          <div>
            <label htmlFor="custom-int-name" className="block text-sm font-semibold">
              Nama Platform / Kanal
            </label>
            <input
              id="custom-int-name"
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Contoh: Shopee Ads, HubSpot CRM, atau Webhook n8n"
              className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="custom-int-id" className="block text-sm font-semibold">
              ID Akun / Label Kunci
            </label>
            <input
              id="custom-int-id"
              type="text"
              value={customAccountId}
              onChange={(e) => setCustomAccountId(e.target.value)}
              placeholder="Contoh: shop_99182 atau token-simulasi"
              className="font-numeric mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="custom-int-url" className="block text-sm font-semibold">
              URL Webhook / Endpoint (opsional)
            </label>
            <input
              id="custom-int-url"
              type="url"
              value={customEndpoint}
              onChange={(e) => setCustomEndpoint(e.target.value)}
              placeholder="https://api.contoh.example/hooks/flowkestra"
              className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--fk-border-default)] pt-4">
            <Button variant="secondary" onClick={() => setCustomIntOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Tambahkan Koneksi
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
