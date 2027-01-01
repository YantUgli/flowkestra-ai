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
import { buildDecisionQueue } from "@/api/fase0Helpers";
import {
  EVALUATION_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
  ROLE_META,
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
import { TextDecode } from "@/komponen/motionPrimitives";
import { TransitionLink } from "@/komponen/TransitionLink";
import {
  Badge,
  Button,
  Card,
  DataStateView,
  MetricStrip,
  PageHeader,
  SectionHeader,
  SegmentedControl,
  StatusBanner,
} from "@/komponen/ui";

const RANGES: { key: DashboardRangeKey; label: string; caption: string }[] = [
  { key: "1d", label: "1 Hari", caption: "Antrean aktif hari ini" },
  { key: "7d", label: "7 Hari", caption: "Target draf campaign 7 hari" },
  { key: "30d", label: "30 Hari", caption: "Rekap campaign Desember" },
  { key: "1y", label: "1 Tahun", caption: "Akumulasi tahun berjalan" },
];

export function BerandaView() {
  const router = useRouter();
  const {
    apiMode,
    liveBusyLabel,
    liveQueueItems,
    activeBusiness,
    companyName,
    modelBisnis,
    setBusinessModel,
    activeRole,
    setActiveRole,
    mvpFocusMode,
    dashboardRange,
    setDashboardRange,
    dashboardAiNote,
    briefs,
    activeBriefIndex,
    captionAsset,
    customers,
    evaluation,
    links,
    profile,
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
  const decisionQueue = useMemo(
    () =>
      apiMode === "live" && liveQueueItems !== null
        ? liveQueueItems
        : buildDecisionQueue(activeBusiness, activeRole),
    [activeBusiness, activeRole, apiMode, liveQueueItems],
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
            heroNote: `Draf v${currentBrief.versi} · kode ${currentBrief.isi.kode_promo ?? "-"} (${currentBrief.isi.diskon_persen ?? 0}%).`,
            isNumericHero: true,
            metrics: [
              { label: "Target reach", value: formatNumberId(currentBrief.isi.target_reach), note: "7 hari" },
              { label: "Target klik WA", value: formatNumberId(currentBrief.isi.target_klik_wa), note: Array.isArray(currentBrief.isi.channel) && currentBrief.isi.channel.length > 0 ? currentBrief.isi.channel.join(", ") : "-" },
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
        title={`Beranda ${companyName}`}
        description="Antrean keputusan peran aktif, capaian funnel campaign, dan prioritas kerja hari ini."
        actions={
          <>
            {mvpFocusMode ? (
              <TransitionLink
                href="/brief"
                className="fk-interactive inline-flex h-10 items-center rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3.5 text-[13px] font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-secondary)] sm:h-9"
              >
                Buka Brief &amp; Peta
              </TransitionLink>
            ) : (
              <TransitionLink
                href="/strategi"
                className="fk-interactive inline-flex h-10 items-center rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3.5 text-[13px] font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-secondary)] sm:h-9"
              >
                Strategi 4 Tahap
              </TransitionLink>
            )}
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

      {apiMode === "live" && liveBusyLabel ? (
        <StatusBanner tone="info">{liveBusyLabel}</StatusBanner>
      ) : null}

      {/* Primary Focal Section: Decision Queue per active role (FR-22) */}
      <section aria-labelledby="antrean-keputusan-heading" className="mb-5">
        <Card>
          <SectionHeader
            title={`Antrean keputusan (${ROLE_META[activeRole].label})`}
            description="Setiap item menunggu tindakan manusia. AI tidak menyetujui brief atau membalas pelanggan otomatis."
            actions={
              <span
                role="status"
                aria-atomic="true"
                className="font-numeric inline-flex items-center whitespace-nowrap rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--fk-text-primary)]"
              >
                {decisionQueue.length} item menunggu
              </span>
            }
          />
          {decisionQueue.length === 0 ? (
            <p className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3.5 py-3 text-[13px] text-[var(--fk-text-secondary)]">
              Tidak ada keputusan yang menunggu untuk {ROLE_META[activeRole].label}. Periksa peta campaign atau ganti peran di menu bawah kiri untuk meninjau antrean tim lain.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--fk-border-default)]">
              {decisionQueue.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2.5 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={item.statusTone}>
                        <span className="whitespace-nowrap">{item.statusLabel}</span>
                      </Badge>
                      <span className="text-[13px] font-semibold text-[var(--fk-text-primary)]">
                        {item.judul}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--fk-text-secondary)]">
                      {item.alasan}
                    </p>
                  </div>
                  <TransitionLink
                    href={item.href}
                    className="fk-interactive inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3.5 text-xs font-semibold text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-subtle)] sm:min-h-[34px]"
                  >
                    {item.ctaLabel}
                  </TransitionLink>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      {profile.status !== "dikonfirmasi" ? (
        <StatusBanner
          tone="warning"
          action={
            <TransitionLink
              href="/profil"
              className="fk-interactive inline-flex h-8 items-center rounded-[var(--fk-radius-control)] border border-[var(--fk-amber-200)] bg-[var(--fk-bg-card)] px-3 text-xs font-medium text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
            >
              Lengkapi profil
            </TransitionLink>
          }
        >
          Profil bisnis masih berstatus draf. Lengkapi dan konfirmasi profil agar AI memakai data produk serta batas diskon terbaru.
        </StatusBanner>
      ) : null}

      {/* Uniform Segmented Controls */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <SegmentedControl
          label="Rentang waktu data dashboard"
          options={RANGES.map((r) => ({ key: r.key, label: r.label }))}
          value={dashboardRange}
          onChange={setDashboardRange}
        />

        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            label="Pilih model bisnis aktif"
            size="sm"
            options={(["b2c", "umkm", "b2b"] as BusinessModel[]).map((model) => ({
              key: model,
              label: BUSINESS_MODEL_META[model].singkat,
            }))}
            value={modelBisnis}
            onChange={setBusinessModel}
          />
          <span className="text-xs text-[var(--fk-text-secondary)]">
            {activeRangeMeta.caption}
          </span>
        </div>
      </div>

      {/* Unified KPI Metric Strip */}
      <MetricStrip
        className="mb-5"
        items={[
          {
            label: kpiSpec.heroLabel,
            value: kpiSpec.heroValue,
            note: kpiSpec.heroNote,
            tone: "highlight",
          },
          ...kpiSpec.metrics.map((metric) => ({
            label: metric.label,
            value: metric.value,
            note: metric.note,
          })),
        ]}
      />

      {/* Library-powered Analytics Grid (Recharts) */}
      <div className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <SectionHeader
            title={trendResult.title}
            description={trendResult.subtitle}
            actions={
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
            }
          />

          <TrendAreaChart
            data={trendResult.points}
            seriesOneLabel={dashboardRange === "1d" ? "Siap follow-up" : "Klik WA"}
            seriesTwoLabel={dashboardRange === "1d" ? "Tugas terbuka" : "Pesanan"}
          />
        </Card>

        <Card className="min-w-0">
          <SectionHeader
            title="Capaian vs target funnel (%)"
            description="Garis putus-putus menandai target 100% per tahap."
            actions={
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
            }
          />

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
            <TextDecode text={dashboardAiNote} />
          </p>
        </div>
      ) : null}

      {/* Role Feature Directory shown when full expansion mode is active */}
      {mvpFocusMode ? null : (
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
      )}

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
