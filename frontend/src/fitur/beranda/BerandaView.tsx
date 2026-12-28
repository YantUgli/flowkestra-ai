"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import {
  buildDashboardActionRows,
  buildFunnelComparisonData,
  buildPeriodTrendSeries,
  type DashboardActionRow,
} from "@/api/dashboardMetrics";
import {
  EVALUATION_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
} from "@/api/mock";
import {
  BUSINESS_MODEL_META,
  ROLE_FEATURE_DIRECTORY,
} from "@/api/roleModules";
import { sharedSwrStore } from "@/api/swr";
import type { BusinessModel, DashboardRangeKey } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import {
  FunnelTargetBarChart,
  TrendAreaChart,
} from "@/komponen/DashboardCharts";
import { DataTable } from "@/komponen/DataTable";
import { TransitionLink } from "@/komponen/TransitionLink";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

const RANGES: { key: DashboardRangeKey; label: string; caption: string }[] = [
  { key: "1d", label: "1 Hari", caption: "Antrean aktif hari ini" },
  { key: "7d", label: "7 Hari", caption: "Target draf campaign 7 hari" },
  { key: "30d", label: "30 Hari", caption: "Campaign Desember (§8.3)" },
  { key: "1y", label: "1 Tahun", caption: "Akumulasi tahun berjalan" },
];

export function BerandaView() {
  const router = useRouter();
  const {
    activeBusiness,
    companyName,
    modelBisnis,
    setBusinessModel,
    activeRole,
    setActiveRole,
    dashboardRange,
    setDashboardRange,
    dashboardAiNote,
    briefs,
    activeBriefIndex,
    captionAsset,
    customers,
    evaluation,
    links,
    onboardingDone,
    setOnboardingOpen,
    tasks,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();

  useEffect(() => {
    sharedSwrStore.set("dashboard:summary", {
      range: dashboardRange,
      briefId: briefs[activeBriefIndex]?.id,
      captionStatus: captionAsset.status,
      omzet: evaluation.omzet,
    });
    void sharedSwrStore.revalidate("dashboard:summary", async () => ({
      range: dashboardRange,
      briefId: briefs[activeBriefIndex]?.id,
      captionStatus: captionAsset.status,
      omzet: evaluation.omzet,
    }));
  }, [
    activeBriefIndex,
    briefs,
    captionAsset.status,
    dashboardRange,
    evaluation.omzet,
  ]);

  const currentBrief = briefs[activeBriefIndex] ?? briefs[0];
  const tofu = evaluation.tahap.find((item) => item.tahap === "TOFU");
  const mofu = evaluation.tahap.find((item) => item.tahap === "MOFU");
  const bofu = evaluation.tahap.find((item) => item.tahap === "BOFU");
  const openTasks = tasks.filter((t) => !t.selesai).length;
  const readyFollowUp = customers.filter((c) => c.segmen === "waktunya_beli").length;
  const activeRangeMeta =
    RANGES.find((r) => r.key === dashboardRange) ?? RANGES[2];

  const trendResult = useMemo(
    () => buildPeriodTrendSeries(activeBusiness, dashboardRange),
    [activeBusiness, dashboardRange],
  );
  const funnelData = useMemo(
    () => buildFunnelComparisonData(activeBusiness),
    [activeBusiness],
  );
  const actionRows = useMemo(
    () => buildDashboardActionRows(activeBusiness),
    [activeBusiness],
  );

  const columns = useMemo<ColumnDef<DashboardActionRow, unknown>[]>(
    () => [
      {
        accessorKey: "item",
        header: "Item",
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="font-medium text-[var(--fk-text-primary)]">
              {row.original.item}
            </p>
            <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
              {row.original.keterangan}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "tahap",
        header: "Tahap",
        cell: ({ row }) => (
          <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
            {row.original.tahap}
          </span>
        ),
      },
      {
        accessorKey: "statusLabel",
        header: "Status",
        cell: ({ row }) => (
          <Badge tone={row.original.statusTone}>{row.original.statusLabel}</Badge>
        ),
      },
      {
        id: "aksi",
        header: "Aksi",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          if (item.aiPrompt) {
            return (
              <Button
                variant="ai"
                className="min-h-[34px] px-3 py-1 text-xs sm:min-h-[32px]"
                onClick={() => runCopilotPrompt("/caption", item.aiPrompt!)}
              >
                {item.ctaLabel}
              </Button>
            );
          }
          return (
            <TransitionLink
              href={item.href}
              className="fk-interactive inline-flex min-h-[34px] items-center rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-subtle)] sm:min-h-[32px]"
            >
              {item.ctaLabel}
            </TransitionLink>
          );
        },
      },
    ],
    [runCopilotPrompt],
  );

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title={`Dashboard ${companyName}`}
          description="Performa campaign, capaian funnel, dan prioritas kerja hari ini."
        />
        <DataStateView
          mode={viewMode}
          title="dashboard campaign"
          loadingLabel="data dashboard campaign"
          emptyTitle="Belum ada data periode yang tercatat"
          emptyDescription="Mulai setup bisnis atau impor riwayat order untuk melihat ringkasan performa."
          emptyActionLabel="Setup bisnis"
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

  /* Primary metric + 3 compact secondary rail values grounded strictly in active workspace */
  const kpiSpec =
    dashboardRange === "1d"
      ? {
          heroLabel: "Omzet hari ini",
          heroValue: "Belum terhubung",
          heroNote: "Impor CSV order harian untuk merekam penjualan 1 hari.",
          isNumericHero: false,
          metrics: [
            { label: "Siap follow-up", value: String(readyFollowUp), note: "Waktunya beli lagi" },
            { label: "Tugas terbuka", value: String(openTasks), note: "Marketing & Sales" },
            { label: "Tautan aktif", value: String(links.length), note: "Jalur pelacakan /t/" },
          ],
        }
      : dashboardRange === "7d"
        ? {
            heroLabel: "Harga promo brief aktif",
            heroValue: formatRupiah(currentBrief.hitungan.harga_promo),
            heroNote: `Draf v${currentBrief.versi} · kode ${currentBrief.isi.kode_promo} (${currentBrief.isi.diskon_persen}%).`,
            isNumericHero: true,
            metrics: [
              { label: "Target reach", value: formatNumberId(currentBrief.isi.target_reach), note: "7 hari" },
              { label: "Target klik WA", value: formatNumberId(currentBrief.isi.target_klik_wa), note: currentBrief.isi.channel.join(", ") },
              { label: "Target pesanan", value: formatNumberId(currentBrief.isi.target_order), note: "Berbasis kode promo" },
            ],
          }
        : dashboardRange === "1y"
          ? {
              heroLabel: "Akumulasi omzet (tahun ini)",
              heroValue: formatRupiah(evaluation.omzet),
              heroNote: "Tercatat dari 1 campaign selesai (Desember).",
              isNumericHero: true,
              metrics: [
                { label: "Total reach", value: formatNumberId(tofu?.hasil ?? null), note: "Q4 tercatat" },
                { label: "Total klik WA", value: formatNumberId(mofu?.hasil ?? null), note: "Tautan /t/ promo" },
                { label: "Total pesanan", value: formatNumberId(bofu?.hasil ?? null), note: "64 kode terpakai" },
              ],
            }
          : {
              heroLabel: "Omzet campaign 30 hari",
              heroValue: formatRupiah(evaluation.omzet),
              heroNote: `${formatNumberId(bofu?.hasil ?? null)} dari ${formatNumberId(bofu?.target ?? null)} pesanan target · ${EVALUATION_STATUS_META[bofu?.status ?? "tercapai"].label}.`,
              isNumericHero: true,
              metrics: [
                { label: "TOFU · Reach", value: formatNumberId(tofu?.hasil ?? null), note: `Target ${formatNumberId(tofu?.target ?? null)}` },
                { label: "MOFU · Klik WA", value: formatNumberId(mofu?.hasil ?? null), note: `Target ${formatNumberId(mofu?.target ?? null)}` },
                { label: "Tugas terbuka", value: String(openTasks), note: `${readyFollowUp} follow-up siap` },
              ],
            };

  return (
    <>
      <PageHeader
        title={`Dashboard ${companyName}`}
        description="Performa campaign, capaian funnel, dan prioritas kerja hari ini."
        actions={
          <>
            <TransitionLink
              href="/strategi"
              className="fk-interactive inline-flex min-h-[44px] items-center rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3.5 text-[13px] font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-subtle)] sm:min-h-[36px]"
            >
              Strategi 4 Tahap
            </TransitionLink>
            <Button
              variant="ai"
              onClick={() =>
                runCopilotPrompt(
                  "/",
                  `Analisis data dashboard periode ${activeRangeMeta.label}`,
                )
              }
            >
              Analisis AI
            </Button>
          </>
        }
      />

      {!onboardingDone ? (
        <div className="mb-5 flex flex-col gap-3 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] text-[var(--fk-text-primary)]">
            Profil bisnis belum dikonfirmasi. Lengkapi memori agar AI membaca produk dan batas diskon Anda.
          </p>
          <Button variant="primary" onClick={() => setOnboardingOpen(true)}>
            Setup bisnis
          </Button>
        </div>
      ) : null}

      {/* Compact segmented period control + B2C/UMKM/B2B model switcher */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Rentang waktu data dashboard"
          className="inline-flex rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
        >
          {RANGES.map((range) => {
            const active = dashboardRange === range.key;
            return (
              <button
                key={range.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setDashboardRange(range.key)}
                className={`fk-interactive min-h-[34px] whitespace-nowrap rounded-[6px] px-3 text-[13px] font-medium ${
                  active
                    ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                    : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                }`}
              >
                {range.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Pilih model bisnis aktif"
            className="inline-flex rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
          >
            {(["b2c", "umkm", "b2b"] as BusinessModel[]).map((model) => {
              const active = modelBisnis === model;
              return (
                <button
                  key={model}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBusinessModel(model)}
                  className={`fk-interactive min-h-[30px] whitespace-nowrap rounded-[6px] px-2.5 text-xs font-semibold ${
                    active
                      ? "bg-[var(--fk-blue-600)] text-white"
                      : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                  }`}
                >
                  {BUSINESS_MODEL_META[model].singkat}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[var(--fk-text-secondary)]">
            {activeRangeMeta.caption}
          </p>
        </div>
      </div>

      <p className="mb-4 text-xs text-[var(--fk-text-secondary)]">
        <strong className="font-semibold text-[var(--fk-text-primary)]">
          {BUSINESS_MODEL_META[modelBisnis].label}:
        </strong>{" "}
        {BUSINESS_MODEL_META[modelBisnis].fokusUtama}
      </p>

      {/* Asymmetric metric strip: 1 hero focus metric + 3 hairline-separated secondary values */}
      <Card flat className="mb-5 p-0 sm:p-0">
        <div className="grid divide-y divide-[var(--fk-border-default)] 2xl:grid-cols-12 2xl:divide-x 2xl:divide-y-0">
          <div className="flex flex-col justify-center bg-[var(--fk-bg-highlight)] px-4 py-3.5 sm:px-5 2xl:col-span-5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              {kpiSpec.heroLabel}
            </p>
            <p
              className={`mt-1 whitespace-nowrap tracking-tight text-[var(--fk-text-primary)] ${
                kpiSpec.isNumericHero
                  ? "font-numeric text-2xl font-medium sm:text-[26px]"
                  : "text-xl font-semibold"
              }`}
            >
              {kpiSpec.heroValue}
            </p>
            <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
              {kpiSpec.heroNote}
            </p>
          </div>
          <div className="grid grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0 2xl:col-span-7">
            {kpiSpec.metrics.map((metric) => (
              <div key={metric.label} className="flex flex-col justify-center px-4 py-3.5 sm:px-5">
                <p className="whitespace-nowrap text-xs font-medium text-[var(--fk-text-secondary)]">
                  {metric.label}
                </p>
                <p className="font-numeric mt-1 whitespace-nowrap text-xl font-medium text-[var(--fk-text-primary)]">
                  {metric.value}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
                  {metric.note}
                </p>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Library-powered Analytics Grid (Recharts) */}
      <div className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                {trendResult.title}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                {trendResult.subtitle}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[var(--fk-text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: "var(--fk-chart-series-1)" }}
                />
                {dashboardRange === "1d" ? "Follow-up" : "Klik WA"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: "var(--fk-chart-series-2)" }}
                />
                {dashboardRange === "1d" ? "Tugas" : "Pesanan"}
              </span>
            </div>
          </div>

          <TrendAreaChart
            data={trendResult.points}
            seriesOneLabel={dashboardRange === "1d" ? "Siap follow-up" : "Klik WA"}
            seriesTwoLabel={dashboardRange === "1d" ? "Tugas terbuka" : "Pesanan"}
          />
        </Card>

        <Card className="min-w-0">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Capaian vs target funnel (%)
              </h2>
              <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Garis putus-putus menandai target 100% per tahap.
              </p>
            </div>
            <Button
              variant="ghost"
              className="min-h-[30px] shrink-0 px-2 py-1 text-xs sm:min-h-[30px]"
              onClick={() =>
                runCopilotPrompt(
                  "/",
                  "Analisis bottleneck capaian 30 hari dashboard",
                )
              }
            >
              Analisis AI
            </Button>
          </div>

          <FunnelTargetBarChart data={funnelData} />

          <div className="font-numeric mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--fk-border-default)] pt-2.5 text-[11px] text-[var(--fk-text-secondary)]">
            {funnelData.map((row) => (
              <span key={row.tahap}>
                {row.tahap}: {formatNumberId(row.hasil)}/{formatNumberId(row.target)} (
                {row.capaianPersen}%)
              </span>
            ))}
          </div>
        </Card>
      </div>

      {/* Inline AI Analysis Callout */}
      {dashboardAiNote ? (
        <div
          role="status"
          className="mb-6 rounded-[10px] border border-[var(--fk-border-strong)] bg-[var(--fk-bg-highlight)] px-4 py-3"
        >
          <p className="text-xs font-semibold text-[var(--fk-text-primary)]">
            Catatan analisis AI ({activeRangeMeta.label})
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--fk-text-secondary)]">
            {dashboardAiNote}
          </p>
        </div>
      ) : null}

      {/* Role Feature Directory so every user discovers all B2C/UMKM/B2B tools at a glance */}
      <section aria-labelledby="peta-peran-heading" className="mb-6">
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="peta-peran-heading"
              className="text-sm font-semibold text-[var(--fk-text-primary)]"
            >
              Peta Fitur per Peran ({BUSINESS_MODEL_META[modelBisnis].singkat})
            </h2>
            <p className="text-xs text-[var(--fk-text-secondary)]">
              Klik Buka modul untuk langsung berpindah ke ruang kerja peran yang dipilih.
            </p>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
          {ROLE_FEATURE_DIRECTORY.map((entry) => {
            const isCurrent = activeRole === entry.role;
            return (
              <Card
                key={entry.role}
                className={`flex flex-col justify-between p-4 sm:p-4 ${
                  isCurrent ? "border-[var(--fk-blue-600)] bg-[var(--fk-bg-highlight)]" : ""
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                      {entry.label}
                    </h3>
                    {isCurrent ? <Badge tone="plan">Aktif</Badge> : null}
                  </div>
                  <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
                    {entry.ringkasan}
                  </p>
                  <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--fk-text-primary)]">
                    {entry.fitur.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
                <div className="mt-3.5 pt-2">
                  <Button
                    variant={isCurrent ? "primary" : "secondary"}
                    className="min-h-[32px] w-full text-xs sm:min-h-[30px]"
                    onClick={() => {
                      setActiveRole(entry.role);
                      router.push(entry.href);
                    }}
                  >
                    Buka modul {entry.label}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Sortable & Filterable Operational Table (@tanstack/react-table) */}
      <section aria-labelledby="operasional-heading">
        <div className="mb-2.5">
          <h2
            id="operasional-heading"
            className="text-sm font-semibold text-[var(--fk-text-primary)]"
          >
            Prioritas &amp; status ruang kerja
          </h2>
          <p className="text-xs text-[var(--fk-text-secondary)]">
            Klik judul kolom untuk mengurutkan atau saring item berdasarkan nama dan tahap.
          </p>
        </div>
        <DataTable
          data={actionRows}
          columns={columns}
          caption="Tabel prioritas tindakan dan status modul ruang kerja"
          searchPlaceholder="Cari item, tahap, atau status..."
          exportFilename="flowkestra-dashboard.csv"
          exportHeaders={["Item", "Keterangan", "Tahap", "Status"]}
          exportRow={(row) => [
            row.item,
            row.keterangan,
            row.tahap,
            row.statusLabel,
          ]}
        />
      </section>
    </>
  );
}
