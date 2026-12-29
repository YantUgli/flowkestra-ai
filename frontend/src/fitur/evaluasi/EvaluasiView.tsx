"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { buildFunnelComparisonData } from "@/api/dashboardMetrics";
import {
  EVALUATION_STAGE_LABELS,
  EVALUATION_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
} from "@/api/mock";
import type { CampaignLinkItem } from "@/api/types";
import { SAMPLE_REACH_CSV } from "@/api/workspaceHelpers";
import { useAppState } from "@/komponen/AppContext";
import { FunnelTargetBarChart } from "@/komponen/DashboardCharts";
import { DataTable } from "@/komponen/DataTable";
import { IconCheck, IconCopy, IconTrash } from "@/komponen/icons";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

export function EvaluasiView() {
  const {
    activeBusiness,
    activeRole,
    campaigns,
    links,
    addLink,
    deleteLink,
    recordLinkClick,
    importReachCsv,
    evaluation,
    generateEvaluationSummary,
    pushToast,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [kanalDraft, setKanalDraft] = useState("");
  const [tujuanDraft, setTujuanDraft] = useState<"whatsapp" | "halaman">("whatsapp");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [reachFileLabel, setReachFileLabel] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const defaultEvalCamp =
    campaigns.find((c) => c.evaluation.selesai)?.id ?? campaigns[0]?.id ?? "";
  const [selectedCampId, setSelectedCampId] = useState(defaultEvalCamp);

  const activeCamp =
    campaigns.find((c) => c.id === selectedCampId) ??
    campaigns.find((c) => c.evaluation.selesai) ??
    campaigns[0];
  const activeEval = activeCamp?.evaluation ?? evaluation;
  const activeCampLinks = activeCamp?.links ?? links;
  const activeReachReport = activeCamp?.lastReachReport ?? null;

  const canManageLinks = activeRole === "marketing" || activeRole === "owner";
  const isOwner = activeRole === "owner";

  const funnelData = useMemo(
    () =>
      buildFunnelComparisonData({
        ...activeBusiness,
        evaluation: activeEval,
      }),
    [activeBusiness, activeEval],
  );

  const tofuHasil = activeEval.tahap.find((t) => t.tahap === "TOFU")?.hasil ?? 0;
  const mofuHasil = activeEval.tahap.find((t) => t.tahap === "MOFU")?.hasil ?? 0;
  const bofuStage = activeEval.tahap.find((t) => t.tahap === "BOFU");
  const bofuHasil = bofuStage?.hasil ?? 0;

  const tofuToMofuPct =
    tofuHasil > 0 ? ((mofuHasil / tofuHasil) * 100).toFixed(2) : "0.00";
  const mofuToBofuPct =
    mofuHasil > 0 ? ((bofuHasil / mofuHasil) * 100).toFixed(1) : "0.0";
  const aov = bofuHasil > 0 ? Math.round(activeEval.omzet / bofuHasil) : 0;

  const linkColumns = useMemo<ColumnDef<CampaignLinkItem, unknown>[]>(
    () => [
      {
        accessorKey: "kanal",
        header: "Kanal",
        cell: ({ row }) => (
          <span className="font-medium text-[var(--fk-text-primary)]">
            {row.original.kanal}
          </span>
        ),
      },
      {
        accessorKey: "kode",
        header: "Kode tautan",
        cell: ({ row }) => (
          <span className="font-numeric text-[var(--fk-text-primary)]">
            /t/{row.original.kode}
          </span>
        ),
      },
      {
        accessorKey: "tujuan",
        header: "Tujuan",
        cell: ({ row }) => (
          <span className="text-[var(--fk-text-secondary)]">
            {row.original.tujuan === "whatsapp" ? "WhatsApp" : "Halaman promo"}
          </span>
        ),
      },
      {
        accessorKey: "kunjungan",
        header: "Kunjungan",
        cell: ({ row }) => (
          <span className="font-numeric text-[var(--fk-text-primary)]">
            {formatNumberId(row.original.kunjungan)}
          </span>
        ),
      },
      {
        id: "aksi",
        header: "Aksi",
        enableSorting: false,
        cell: ({ row }) => {
          const link = row.original;
          const isCopied = copiedCode === link.kode;
          return (
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="secondary"
                className="min-h-[30px] px-2.5 text-xs sm:min-h-[28px]"
                onClick={() => {
                  if (activeCamp) recordLinkClick(activeCamp.id, link.id);
                }}
              >
                +1 Kunjungan
              </Button>
              <Button
                variant="secondary"
                className="min-h-[30px] gap-1 px-2.5 text-xs sm:min-h-[28px]"
                onClick={() => {
                  const url = `/t/${link.kode}`;
                  if (typeof navigator !== "undefined" && navigator.clipboard) {
                    void navigator.clipboard.writeText(url);
                  }
                  setCopiedCode(link.kode);
                  pushToast(`Tautan ${url} disalin.`);
                  setTimeout(() => setCopiedCode(null), 1600);
                }}
              >
                {isCopied ? (
                  <IconCheck className="h-3.5 w-3.5 text-[var(--fk-green-text)]" />
                ) : (
                  <IconCopy className="h-3.5 w-3.5" />
                )}
                {isCopied ? "Disalin" : "Salin URL"}
              </Button>
              {canManageLinks ? (
                <Button
                  variant="ghost"
                  className="min-h-[30px] px-2 text-xs text-[var(--fk-red-700)] hover:bg-[var(--fk-red-50)] sm:min-h-[28px]"
                  aria-label={`Hapus tautan ${link.kanal}`}
                  onClick={() => deleteLink(link.id, activeCamp?.id)}
                >
                  <IconTrash className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [activeCamp, canManageLinks, copiedCode, deleteLink, pushToast, recordLinkClick],
  );

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Tautan & Evaluasi"
          description="Pantau tautan per kanal serta bandingkan target dengan hasil setiap tahap."
        />
        <DataStateView
          mode={viewMode}
          title="tautan dan evaluasi"
          loadingLabel="evaluasi campaign Desember"
          emptyTitle="Belum ada hasil evaluasi"
          emptyDescription="Impor reach dan order berkode promo untuk melihat perbandingan target dengan hasil."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  function handleAddLink(event: FormEvent) {
    event.preventDefault();
    const res = addLink(kanalDraft, tujuanDraft, activeCamp?.id);
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal membuat tautan.");
      return;
    }
    setErrorText(null);
    setKanalDraft("");
  }

  function handleReachFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !activeCamp) return;
    setReachFileLabel(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      const res = importReachCsv(activeCamp.id, content, file.name);
      setErrorText(res.ok ? null : (res.error ?? "CSV reach gagal dibaca."));
    };
    reader.readAsText(file, "utf-8");
    event.target.value = "";
  }

  function handleLoadSampleReachCsv() {
    if (!activeCamp) return;
    setReachFileLabel("contoh-reach.csv");
    const res = importReachCsv(activeCamp.id, SAMPLE_REACH_CSV, "contoh-reach.csv");
    setErrorText(res.ok ? null : (res.error ?? "Contoh CSV reach gagal dimuat."));
  }

  function handleGenerateSummary() {
    const res = generateEvaluationSummary(activeCamp?.id);
    setErrorText(res.ok ? null : (res.error ?? "Gagal menyusun ringkasan evaluasi."));
  }

  return (
    <>
      <PageHeader
        title="Tautan & Evaluasi"
        description="Rasio konversi funnel, nilai rata-rata pesanan (AOV), saran evaluasi AI, dan tautan pelacakan per kanal."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Pilih campaign untuk evaluasi"
              value={activeCamp?.id ?? ""}
              onChange={(e) => setSelectedCampId(e.target.value)}
              className="min-h-[36px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-[13px] font-medium text-[var(--fk-text-primary)]"
            >
              {campaigns.map((camp) => (
                <option key={camp.id} value={camp.id}>
                  {camp.nama} ({camp.evaluation.selesai ? "Selesai" : camp.status})
                </option>
              ))}
            </select>
            <Button
              variant="ai"
              disabled={!isOwner}
              onClick={handleGenerateSummary}
            >
              Buat ringkasan AI
            </Button>
          </div>
        }
      />

      {errorText ? (
        <div
          role="alert"
          className="mb-5 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-4 py-2.5 text-[13px] text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      <Card flat className="mb-5 p-0 sm:p-0">
        <div className="grid grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              Konversi TOFU ke MOFU
            </p>
            <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
              {tofuToMofuPct}%
            </p>
            <p className="font-numeric mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
              {formatNumberId(mofuHasil)} klik dari {formatNumberId(tofuHasil)} reach
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              Konversi MOFU ke BOFU
            </p>
            <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
              {mofuToBofuPct}%
            </p>
            <p className="font-numeric mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
              {formatNumberId(bofuHasil)} order dari {formatNumberId(mofuHasil)} klik WA
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              Rata-rata nilai order (AOV)
            </p>
            <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
              {formatRupiah(aov)}
            </p>
            <p className="font-numeric mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
              Omzet {formatRupiah(activeEval.omzet)} / {formatNumberId(bofuHasil)} order
            </p>
          </div>
        </div>
      </Card>

      <div className="space-y-5">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]">
          <Card className="min-w-0">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                  Target vs hasil {activeCamp?.nama ?? "campaign"} (%)
                </h2>
                <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                  {activeEval.campaign_id} · Status: {activeEval.selesai ? "Selesai" : "Berjalan"}
                </p>
              </div>
            </div>

            <FunnelTargetBarChart data={funnelData} heightClass="h-[220px]" />

            <div className="mt-4 divide-y divide-[var(--fk-border-default)] border-t border-[var(--fk-border-default)]">
              {activeEval.tahap.map((item) => {
                const meta = EVALUATION_STATUS_META[item.status];
                const info = EVALUATION_STAGE_LABELS[item.ukuran];
                return (
                  <div
                    key={item.tahap}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]"
                  >
                    <div>
                      <span className="font-numeric mr-2 text-xs text-[var(--fk-text-secondary)]">
                        {item.tahap}
                      </span>
                      <span className="font-medium text-[var(--fk-text-primary)]">
                        {info.judul}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                        {formatNumberId(item.hasil)} / {formatNumberId(item.target)} {info.satuan}
                      </span>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="space-y-4">
            <Card dark>
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Omzet {activeCamp?.nama ?? "campaign"}
              </p>
              <p className="font-numeric mt-1.5 text-2xl font-medium text-[var(--fk-text-primary)]">
                {bofuStage?.hasil === null || bofuStage?.hasil === undefined
                  ? "Belum ada order diimpor"
                  : formatRupiah(activeEval.omzet)}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--fk-text-secondary)]">
                {bofuStage?.hasil === null || bofuStage?.hasil === undefined
                  ? "Nilai omzet 0 dibedakan dari penjualan nol. Impor CSV order di halaman CRM & Pesan WA."
                  : "Dihitung dari order berkode promo pada laporan evaluasi."}
              </p>
            </Card>

            <Card flat>
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Ringkasan evaluasi
              </h2>
              {activeEval.penjelasan ? (
                <div className="mt-2.5 space-y-3 text-[13px]">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fk-text-secondary)]">
                      Penjelasan hasil
                    </p>
                    <p className="mt-1 leading-relaxed text-[var(--fk-text-primary)]">
                      {activeEval.penjelasan}
                    </p>
                  </div>
                  {activeEval.saran ? (
                    <div className="border-t border-[var(--fk-border-default)] pt-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fk-text-secondary)]">
                        Saran langkah berikutnya
                      </p>
                      <p className="mt-1 leading-relaxed text-[var(--fk-text-primary)]">
                        {activeEval.saran}
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--fk-text-secondary)]">
                  {isOwner
                    ? "Klik Buat ringkasan AI di atas untuk menyusun penjelasan dan saran langkah berikutnya dari angka evaluasi."
                    : "Ganti peran ke Owner untuk membuat ringkasan AI."}
                </p>
              )}
            </Card>
          </div>
        </div>

        <Card flat>
          <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
            Impor CSV Reach (TOFU)
          </h2>
          <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
            Format kolom: tanggal (YYYY-MM-DD), reach. Jika satu tanggal muncul dua kali, nilai terbesar dipakai (sesuai catatan 6.2).
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="csv-reach-input"
              className={`fk-interactive inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3.5 text-[13px] font-medium text-[var(--fk-text-primary)] ${
                canManageLinks ? "cursor-pointer hover:bg-[var(--fk-bg-subtle)]" : "opacity-60"
              }`}
            >
              Pilih berkas CSV reach
            </label>
            <input
              id="csv-reach-input"
              type="file"
              accept=".csv,text/csv"
              disabled={!canManageLinks}
              onChange={handleReachFileChange}
              className="sr-only"
            />
            <Button
              variant="secondary"
              disabled={!canManageLinks}
              onClick={handleLoadSampleReachCsv}
            >
              Muat contoh CSV reach
            </Button>
            <span className="text-xs text-[var(--fk-text-secondary)]">
              {reachFileLabel ? `Terakhir diimpor: ${reachFileLabel}` : "Belum ada CSV reach diimpor."}
            </span>
          </div>

          {activeReachReport ? (
            <div className="mt-3 space-y-2 border-t border-[var(--fk-border-default)] pt-3 text-xs">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-2.5">
                  <p className="text-[var(--fk-text-secondary)]">Baru</p>
                  <p className="font-numeric mt-0.5 text-base font-semibold">{activeReachReport.baru}</p>
                </div>
                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-2.5">
                  <p className="text-[var(--fk-text-secondary)]">Diperbarui (max)</p>
                  <p className="font-numeric mt-0.5 text-base font-semibold">{activeReachReport.diperbarui}</p>
                </div>
                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-2.5">
                  <p className="text-[var(--fk-text-secondary)]">Di luar periode</p>
                  <p className="font-numeric mt-0.5 text-base font-semibold">{activeReachReport.diLuarPeriode}</p>
                </div>
                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-2.5">
                  <p className="text-[var(--fk-text-secondary)]">Reach periode</p>
                  <p className="font-numeric mt-0.5 text-base font-semibold">
                    {formatNumberId(activeReachReport.totalReachPeriode)}
                  </p>
                </div>
              </div>
              {activeReachReport.bermasalah.length > 0 ? (
                <p className="text-[var(--fk-red-700)]">
                  Baris bermasalah: {activeReachReport.bermasalah.map((b) => `b${b.baris} (${b.alasan})`).join(", ")}
                </p>
              ) : null}
            </div>
          ) : null}
        </Card>

        <Card>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Tautan campaign (MOFU) · {activeCamp?.nama ?? "Campaign"}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Kunjungan dicatat lewat jalur /t/kode sebelum pengunjung diarahkan ke tujuan.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                {activeCampLinks.length} tautan
              </span>
              <Button
                variant="secondary"
                className="min-h-[34px] px-3 text-xs sm:min-h-[32px]"
                onClick={() =>
                  runCopilotPrompt(
                    "/evaluasi",
                    "Usulkan tautan kanal tambahan di MOFU",
                  )
                }
              >
                Usulkan tautan AI
              </Button>
            </div>
          </div>

          <DataTable
            data={activeCampLinks}
            columns={linkColumns}
            caption="Daftar tautan campaign per kanal"
            searchPlaceholder="Cari kanal atau kode tautan..."
            exportFilename="flowkestra-tautan.csv"
            exportHeaders={["Kanal", "Kode", "Tujuan", "Kunjungan"]}
            exportRow={(row) => [
              row.kanal,
              `/t/${row.kode}`,
              row.tujuan === "whatsapp" ? "WhatsApp" : "Halaman promo",
              row.kunjungan ?? 0,
            ]}
          />

          <form
            onSubmit={handleAddLink}
            className="mt-4 flex flex-col gap-2 border-t border-[var(--fk-border-default)] pt-4 sm:flex-row"
          >
            <label htmlFor="new-link-channel" className="sr-only">
              Nama kanal baru
            </label>
            <input
              id="new-link-channel"
              type="text"
              value={kanalDraft}
              onChange={(event) => setKanalDraft(event.target.value)}
              disabled={!canManageLinks}
              placeholder="Contoh: YouTube Shorts"
              className="min-h-[40px] min-w-0 flex-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
            />
            <label htmlFor="new-link-dest" className="sr-only">
              Tujuan tautan
            </label>
            <select
              id="new-link-dest"
              value={tujuanDraft}
              onChange={(event) =>
                setTujuanDraft(event.target.value as "whatsapp" | "halaman")
              }
              disabled={!canManageLinks}
              className="min-h-[40px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="halaman">Halaman promo</option>
            </select>
            <Button type="submit" variant="secondary" disabled={!canManageLinks}>
              Buat tautan
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
