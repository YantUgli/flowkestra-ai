"use client";

import { useEffect } from "react";
import {
  ASSET_STATUS_META,
  BRIEF_STATUS_META,
  EVALUATION_STAGE_LABELS,
  EVALUATION_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
} from "@/api/mock";
import { sharedSwrStore } from "@/api/swr";
import type { DashboardRangeKey } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconSparkle } from "@/komponen/icons";
import { TransitionLink } from "@/komponen/TransitionLink";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

const RANGES: { key: DashboardRangeKey; label: string; caption: string }[] = [
  { key: "1d", label: "1 Hari", caption: "Hari ini" },
  { key: "7d", label: "7 Hari", caption: "Jendela campaign 7 hari" },
  { key: "30d", label: "30 Hari", caption: "Campaign Desember (§8.3)" },
  { key: "1y", label: "1 Tahun", caption: "Akumulasi tahun berjalan" },
];

export function BerandaView() {
  const {
    companyName,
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
    profile,
    salesMessage,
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
  const briefMeta = BRIEF_STATUS_META[currentBrief.status];
  const captionMeta = ASSET_STATUS_META[captionAsset.status];
  const salesMeta = ASSET_STATUS_META[salesMessage.status];
  const tofu = evaluation.tahap.find((item) => item.tahap === "TOFU");
  const openTasks = tasks.filter((t) => !t.selesai).length;
  const readyFollowUp = customers.filter((c) => c.segmen === "waktunya_beli").length;
  const activeRangeMeta =
    RANGES.find((r) => r.key === dashboardRange) ?? RANGES[2];

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Dashboard data campaign"
          description="Pantau ringkasan data dari 1 hari, 7 hari, 30 hari, hingga 1 tahun."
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

  const urgentItems = [
    currentBrief.hitungan.bagian_kosong.length > 0
      ? {
          id: "u-budget",
          title: "Anggaran campaign belum diisi",
          meta: `Brief ${currentBrief.isi.nama_campaign ?? "aktif"} versi ${currentBrief.versi}`,
          cta: "Lengkapi",
          href: "/brief",
          aiPrompt: null as string | null,
          tone: "alert" as const,
        }
      : null,
    captionAsset.status === "ditahan"
      ? {
          id: "u-caption",
          title: "Caption ditahan karena diskon tidak sesuai",
          meta: captionAsset.pelanggaran[0]?.pesan ?? "Perlu diperbaiki",
          cta: "Perbaiki AI",
          href: "/caption",
          aiPrompt: "Perbaiki draf caption agar sesuai diskon campaign 10%",
          tone: "alert" as const,
        }
      : null,
    tofu && tofu.status === "tidak_tercapai"
      ? {
          id: "u-reach",
          title: "Jangkauan campaign Desember belum mencapai target",
          meta: `${formatNumberId(tofu.hasil)} dari ${formatNumberId(tofu.target)} orang`,
          cta: "Lihat evaluasi",
          href: "/evaluasi",
          aiPrompt: null as string | null,
          tone: "plan" as const,
        }
      : null,
  ].filter((x): x is NonNullable<typeof x> => x !== null);

  const flowRows = [
    {
      label: "Strategi 4 tahap",
      detail: "Audit, Focus, Execute, Measure di halaman terpisah",
      status: "Siap disusun",
      tone: "plan" as const,
      href: "/strategi",
    },
    {
      label: "Profil bisnis",
      detail: `${profile.bagian.filter((b) => !b.nilai.startsWith("Belum diisi")).length} dari ${profile.bagian.length} terisi`,
      status: profile.status === "dikonfirmasi" ? "Terkonfirmasi" : "Draf",
      tone: profile.status === "dikonfirmasi" ? ("growth" as const) : ("neutral" as const),
      href: "/profil",
    },
    {
      label: `Brief ${currentBrief.isi.nama_campaign ?? "aktif"}`,
      detail: `Versi ${currentBrief.versi} · ${formatRupiah(currentBrief.hitungan.harga_promo)}`,
      status: briefMeta.label,
      tone: briefMeta.tone,
      href: "/brief",
    },
    {
      label: "Caption (TOFU)",
      detail: captionAsset.pelanggaran[0]?.pesan ?? `Diskon ${captionAsset.diskon_persen}%`,
      status: captionMeta.label,
      tone: captionMeta.tone,
      href: "/caption",
    },
    {
      label: "Pesan penjualan (BOFU)",
      detail: `Untuk ${salesMessage.pelanggan ?? "pelanggan"}`,
      status: salesMeta.label,
      tone: salesMeta.tone,
      href: "/penjualan",
    },
  ];

  /* Period-grounded metrics without fabricating time-series numbers */
  const renderPeriodSection = () => {
    if (dashboardRange === "1d") {
      return (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
            <Card flat className="flex items-center p-0 sm:p-0">
              <div className="grid w-full grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Pelanggan perlu follow-up
                  </p>
                  <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                    {readyFollowUp}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    Segmen waktunya beli lagi
                  </p>
                </div>
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Tugas tim terbuka
                  </p>
                  <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                    {openTasks}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    Marketing &amp; Sales
                  </p>
                </div>
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Tautan pelacakan aktif
                  </p>
                  <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                    {links.length}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    Kunjungan harian menunggu backend
                  </p>
                </div>
              </div>
            </Card>
            <Card dark className="flex flex-col justify-center p-5 sm:p-5">
              <p className="text-xs font-semibold tracking-[0.05em] text-[var(--fk-text-secondary)] uppercase">
                Omzet hari ini
              </p>
              <p className="mt-1 text-base font-semibold text-[var(--fk-text-primary)]">
                Belum tersambung
              </p>
              <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
                Impor CSV order harian untuk menampilkan angka 1 hari.
              </p>
            </Card>
          </div>
        </div>
      );
    }

    if (dashboardRange === "7d") {
      return (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
            <Card flat className="flex items-center p-0 sm:p-0">
              <div className="grid w-full grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Target reach 7 hari
                  </p>
                  <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                    {formatNumberId(currentBrief.isi.target_reach)}
                  </p>
                  <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    {currentBrief.isi.tanggal_mulai} s.d. {currentBrief.isi.tanggal_selesai}
                  </p>
                </div>
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Target klik WhatsApp
                  </p>
                  <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                    {formatNumberId(currentBrief.isi.target_klik_wa)}
                  </p>
                  <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    {currentBrief.isi.channel.join(", ")}
                  </p>
                </div>
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Target pesanan promo
                  </p>
                  <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                    {formatNumberId(currentBrief.isi.target_order)}
                  </p>
                  <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    Kode {currentBrief.isi.kode_promo} ({currentBrief.isi.diskon_persen}%)
                  </p>
                </div>
              </div>
            </Card>
            <Card dark className="flex flex-col justify-center p-5 sm:p-5">
              <p className="text-xs font-semibold tracking-[0.05em] text-[var(--fk-text-secondary)] uppercase">
                Harga promo 7 hari
              </p>
              <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
                {formatRupiah(currentBrief.hitungan.harga_promo)}
              </p>
              <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
                Campaign belum berjalan (draf v{currentBrief.versi}).
              </p>
            </Card>
          </div>
        </div>
      );
    }

    if (dashboardRange === "1y") {
      return (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
            <Card flat className="flex items-center p-0 sm:p-0">
              <div className="grid w-full grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Total reach tercatat
                  </p>
                  <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                    {formatNumberId(tofu?.hasil ?? null)}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    1 campaign selesai (Desember)
                  </p>
                </div>
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Total klik WA tercatat
                  </p>
                  <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                    {formatNumberId(
                      evaluation.tahap.find((t) => t.ukuran === "klik_wa")?.hasil ?? null,
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    Dari tautan /t/ promo
                  </p>
                </div>
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Total pesanan tercatat
                  </p>
                  <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                    {formatNumberId(
                      evaluation.tahap.find((t) => t.ukuran === "order")?.hasil ?? null,
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    Campaign berikutnya menunggu pelaksanaan
                  </p>
                </div>
              </div>
            </Card>
            <Card dark className="flex flex-col justify-center p-5 sm:p-5">
              <p className="text-xs font-semibold tracking-[0.05em] text-[var(--fk-text-secondary)] uppercase">
                Akumulasi omzet (1 tahun)
              </p>
              <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
                {formatRupiah(evaluation.omzet)}
              </p>
              <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
                Akumulasi 1 campaign tercatat (§8.3).
              </p>
            </Card>
          </div>
        </div>
      );
    }

    /* Default 30d: full December campaign breakdown with progress bars */
    return (
      <div className="space-y-6">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
          <Card flat className="flex items-center p-0 sm:p-0">
            <div className="grid w-full grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {evaluation.tahap.map((item) => {
                const info = EVALUATION_STAGE_LABELS[item.ukuran];
                const statusMeta = EVALUATION_STATUS_META[item.status];
                return (
                  <div key={item.tahap} className="px-5 py-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                        {item.tahap} · {info.judul}
                      </p>
                    </div>
                    <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                      {formatNumberId(item.hasil)}
                    </p>
                    <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                      Target {formatNumberId(item.target)} · {statusMeta.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card dark className="flex flex-col justify-center p-5 sm:p-5">
            <p className="text-xs font-semibold tracking-[0.05em] text-[var(--fk-text-secondary)] uppercase">
              Omzet 30 hari (§8.3)
            </p>
            <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
              {formatRupiah(evaluation.omzet)}
            </p>
            <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
              Dari 64 pesanan berkode promo.
            </p>
          </Card>
        </div>

        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--fk-border-default)] pb-4">
            <div>
              <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
                Capaian vs Target Funnel (30 Hari)
              </h2>
              <p className="mt-0.5 text-sm text-[var(--fk-text-secondary)]">
                Perbandingan TOFU, MOFU, dan BOFU pada data evaluasi Desember.
              </p>
            </div>
            <Button
              variant="secondary"
              className="min-h-[38px] px-3 text-xs"
              onClick={() =>
                runCopilotPrompt(
                  "/",
                  "Analisis bottleneck capaian 30 hari dashboard",
                )
              }
            >
              <IconSparkle className="h-3.5 w-3.5 text-[var(--fk-purple-text)]" />
              <span>Analisis bottleneck AI</span>
            </Button>
          </div>

          <div className="divide-y divide-[var(--fk-border-default)]">
            {evaluation.tahap.map((item) => {
              const info = EVALUATION_STAGE_LABELS[item.ukuran];
              const meta = EVALUATION_STATUS_META[item.status];
              const widthPercent =
                item.hasil !== null && item.target > 0
                  ? Math.min(100, Math.round((item.hasil / item.target) * 100))
                  : 0;
              const barColor =
                item.status === "tercapai"
                  ? "var(--fk-green-700)"
                  : item.status === "tidak_tercapai"
                    ? "var(--fk-red-600)"
                    : "var(--fk-blue-600)";
              return (
                <div key={item.tahap} className="py-3.5 first:pt-1 last:pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-[var(--fk-text-primary)]">
                      {item.tahap} · {info.judul}
                    </span>
                    <div className="flex items-center gap-2.5">
                      <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                        {formatNumberId(item.hasil)} / {formatNumberId(item.target)} {info.satuan}
                      </span>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                  </div>
                  <div
                    aria-hidden="true"
                    className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--fk-bg-subtle)]"
                  >
                    <div
                      className="h-full rounded-full transition-[width] duration-300 ease-out"
                      style={{ width: `${widthPercent}%`, backgroundColor: barColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    );
  };

  return (
    <>
      <PageHeader
        title={`Dashboard ${companyName}`}
        description="Ringkasan data performa dan status kesiapan campaign. Analisis 4 tahap tersedia terpisah di menu Strategi."
        actions={
          <>
            <TransitionLink
              href="/strategi"
              className="fk-interactive inline-flex min-h-[44px] items-center rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-4 text-sm font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)]"
            >
              Buka Strategi 4 Tahap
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
              <IconSparkle className="h-4 w-4" />
              <span>Bangun analisis AI</span>
            </Button>
          </>
        }
      />

      {!onboardingDone ? (
        <div className="mb-6 flex flex-col gap-3 rounded-[14px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-[var(--fk-text-primary)]">
            Lengkapi profil bisnis agar AI mengenal produk dan batas diskon Anda.
          </p>
          <Button variant="secondary" onClick={() => setOnboardingOpen(true)}>
            Setup bisnis
          </Button>
        </div>
      ) : null}

      {/* Concentric Time-Range Switcher: 1 Hari | 7 Hari | 30 Hari | 1 Tahun */}
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Rentang waktu data dashboard"
          className="fk-frame-outer inline-grid grid-cols-4 gap-1 border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)]"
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
                className={`fk-frame-inner fk-interactive min-h-[40px] whitespace-nowrap px-3 text-sm font-semibold ${
                  active
                    ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-card)]"
                    : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                }`}
              >
                {range.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
          Periode aktif: {activeRangeMeta.caption}
        </p>
      </div>

      {/* Period Metrics */}
      <div className="mb-6">{renderPeriodSection()}</div>

      {/* Inline AI Analysis Insight (appears right on Dashboard when built with AI) */}
      {dashboardAiNote ? (
        <Card className="mb-8 border-[var(--fk-purple-200)] bg-[var(--fk-purple-50)]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--fk-purple-text)]">
              <IconSparkle className="h-4 w-4" />
              <span>Analisis AI ({activeRangeMeta.label})</span>
            </div>
            <Badge tone="ai">Kanvas diperbarui</Badge>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[var(--fk-text-primary)]">
            {dashboardAiNote}
          </p>
        </Card>
      ) : null}

      {/* Needs Attention */}
      {urgentItems.length > 0 ? (
        <section aria-labelledby="perlu-tindakan-heading" className="mb-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2
              id="perlu-tindakan-heading"
              className="text-base font-bold text-[var(--fk-text-primary)]"
            >
              Perlu tindakan
            </h2>
          </div>
          <div className="divide-y divide-[var(--fk-border-default)] rounded-[16px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)]">
            {urgentItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--fk-text-primary)]">
                      {item.title}
                    </p>
                    <Badge tone={item.tone}>
                      {item.tone === "alert" ? "Segera" : "Tindak lanjut"}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-sm text-[var(--fk-text-secondary)]">
                    {item.meta}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {item.aiPrompt ? (
                    <Button
                      variant="ai"
                      className="min-h-[40px] px-3 text-xs"
                      onClick={() => runCopilotPrompt("/caption", item.aiPrompt!)}
                    >
                      <IconSparkle className="h-3.5 w-3.5" />
                      <span>{item.cta}</span>
                    </Button>
                  ) : (
                    <TransitionLink
                      href={item.href}
                      className="fk-interactive inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-4 text-sm font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)]"
                    >
                      {item.cta}
                    </TransitionLink>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Workspace Flow Status */}
      <section aria-labelledby="ringkasan-alur-heading">
        <h2
          id="ringkasan-alur-heading"
          className="mb-3 text-base font-bold text-[var(--fk-text-primary)]"
        >
          Status ruang kerja
        </h2>
        <div className="divide-y divide-[var(--fk-border-default)] rounded-[16px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)]">
          {flowRows.map((row) => (
            <TransitionLink
              key={row.label}
              href={row.href}
              className="fk-interactive flex flex-col gap-2 px-5 py-3.5 hover:bg-[var(--fk-bg-subtle)] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--fk-text-primary)]">
                  {row.label}
                </p>
                <p className="text-sm text-[var(--fk-text-secondary)]">{row.detail}</p>
              </div>
              <Badge tone={row.tone}>{row.status}</Badge>
            </TransitionLink>
          ))}
        </div>
      </section>
    </>
  );
}
