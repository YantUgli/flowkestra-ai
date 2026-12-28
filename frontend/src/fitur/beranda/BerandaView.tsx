"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  ASSET_STATUS_META,
  BRIEF_STATUS_META,
  EVALUATION_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
  STRATEGY_STAGE_META,
} from "@/api/mock";
import { sharedSwrStore } from "@/api/swr";
import type { StrategyStageKey } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { TransitionLink } from "@/komponen/TransitionLink";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

const STAGE_ORDER: StrategyStageKey[] = ["audit", "focus", "execute", "measure"];

export function BerandaView() {
  const {
    companyName,
    activeStrategyStage,
    setActiveStrategyStage,
    strategyBlocks,
    updateStrategyBlock,
    addStrategyBlock,
    briefs,
    activeBriefIndex,
    captionAsset,
    evaluation,
    onboardingDone,
    setOnboardingOpen,
    profile,
    salesMessage,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();

  const [newTitle, setNewTitle] = useState("");
  const [newFramework, setNewFramework] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);

  /* Stale-while-revalidate snapshot warm-up for fast repeat visits */
  useEffect(() => {
    sharedSwrStore.set("dashboard:summary", {
      briefId: briefs[activeBriefIndex]?.id,
      captionStatus: captionAsset.status,
      omzet: evaluation.omzet,
    });
    void sharedSwrStore.revalidate("dashboard:summary", async () => ({
      briefId: briefs[activeBriefIndex]?.id,
      captionStatus: captionAsset.status,
      omzet: evaluation.omzet,
    }));
  }, [activeBriefIndex, briefs, captionAsset.status, evaluation.omzet]);

  const currentBrief = briefs[activeBriefIndex] ?? briefs[0];
  const briefMeta = BRIEF_STATUS_META[currentBrief.status];
  const captionMeta = ASSET_STATUS_META[captionAsset.status];
  const salesMeta = ASSET_STATUS_META[salesMessage.status];
  const tofu = evaluation.tahap.find((item) => item.tahap === "TOFU");
  const activeMeta = STRATEGY_STAGE_META[activeStrategyStage];
  const stageBlocks = strategyBlocks.filter((b) => b.tahap === activeStrategyStage);

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Dashboard campaign"
          description="Pilih tahap kerja di bawah untuk menyusun strategi, brief, dan evaluasi bersama AI."
        />
        <DataStateView
          mode={viewMode}
          title="dashboard campaign"
          loadingLabel="dashboard campaign"
          emptyTitle="Belum ada dokumen kanvas"
          emptyDescription="Mulai setup profil bisnis agar AI mengenal produk dan batas diskon Anda."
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

  function handleAddBlock(event: FormEvent) {
    event.preventDefault();
    if (!newTitle.trim()) return;
    addStrategyBlock(
      activeStrategyStage,
      newFramework || activeMeta.kerangka,
      newTitle,
      "Belum diisi. Sunting langsung di sini atau minta AI di panel kanan.",
      "pengguna",
    );
    setNewTitle("");
    setNewFramework("");
    setShowAddForm(false);
  }

  const urgentItems = [
    currentBrief.hitungan.bagian_kosong.length > 0
      ? {
          id: "u-budget",
          title: "Anggaran campaign belum diisi",
          meta: `Brief ${currentBrief.isi.nama_campaign ?? "aktif"} versi ${currentBrief.versi}`,
          cta: "Lengkapi",
          href: "/brief",
          tone: "alert" as const,
        }
      : null,
    captionAsset.status === "ditahan"
      ? {
          id: "u-caption",
          title: "Caption ditahan karena diskon tidak sesuai",
          meta: captionAsset.pelanggaran[0]?.pesan ?? "Perlu diperbaiki",
          cta: "Perbaiki",
          href: "/caption",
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
          tone: "plan" as const,
        }
      : null,
  ].filter((x): x is NonNullable<typeof x> => x !== null);

  const flowRows = [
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
      label: "Persetujuan Owner",
      detail:
        currentBrief.status === "disetujui"
          ? "Siap dijalankan Marketing & Sales"
          : "Menunggu pengajuan dan keputusan",
      status: currentBrief.status === "diajukan" ? "Perlu keputusan" : briefMeta.label,
      tone: currentBrief.status === "diajukan" ? ("plan" as const) : briefMeta.tone,
      href: "/persetujuan",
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
    {
      label: "Evaluasi Desember",
      detail: `Omzet ${formatRupiah(evaluation.omzet)}`,
      status: tofu ? EVALUATION_STATUS_META[tofu.status].label : "Selesai",
      tone: tofu ? EVALUATION_STATUS_META[tofu.status].tone : ("neutral" as const),
      href: "/evaluasi",
    },
  ];

  return (
    <>
      <PageHeader
        title={`Campaign ${companyName}`}
        description="Empat tahap strategi terhubung ke kanvas kerja dan Asisten AI di panel kanan."
        actions={
          <Button
            variant="primary"
            onClick={() =>
              runCopilotPrompt(
                "/",
                `Susun draf analisis tahap ${activeMeta.judul} di kanvas tengah`,
              )
            }
          >
            Isi draf {activeMeta.judul}
          </Button>
        }
      />

      {/* Quiet single-row setup reminder */}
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

      {/* Concentric 4-stage tab strip (outer 16px, pad 6px, inner 10px) */}
      <div
        role="tablist"
        aria-label="Tahap strategi campaign"
        className="fk-frame-outer mb-6 grid grid-cols-2 gap-1 border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] sm:grid-cols-4"
      >
        {STAGE_ORDER.map((stageKey) => {
          const meta = STRATEGY_STAGE_META[stageKey];
          const isActive = activeStrategyStage === stageKey;
          return (
            <button
              key={stageKey}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveStrategyStage(stageKey)}
              className={`fk-frame-inner fk-interactive min-h-[48px] px-3 py-2 text-left ${
                isActive
                  ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-card)]"
                  : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
              }`}
            >
              <span className="font-numeric block text-xs font-medium text-[var(--fk-text-secondary)]">
                0{meta.nomor}
              </span>
              <span className="block text-sm font-semibold">{meta.judul}</span>
            </button>
          );
        })}
      </div>

      {/* Main enlarged canvas (single clean surface separated by spacing & thin rules) */}
      <Card className="mb-8">
        <div className="mb-5 flex flex-col gap-3 border-b border-[var(--fk-border-default)] pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-[var(--fk-text-primary)]">
              {activeMeta.nomor}. {activeMeta.judul}
            </h2>
            <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
              {activeMeta.kerangka}. {activeMeta.deskripsi}
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => setShowAddForm((prev) => !prev)}
          >
            {showAddForm ? "Tutup form" : "Tambah catatan"}
          </Button>
        </div>

        {showAddForm ? (
          <form
            onSubmit={handleAddBlock}
            className="mb-6 grid gap-3 border-b border-[var(--fk-border-default)] pb-5 sm:grid-cols-2"
          >
            <div>
              <label htmlFor="new-block-title" className="block text-sm font-semibold">
                Judul catatan
              </label>
              <input
                id="new-block-title"
                type="text"
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Misalnya: Analisis pesaing lokal"
                className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-sm text-[var(--fk-text-primary)]"
              />
            </div>
            <div>
              <label htmlFor="new-block-fw" className="block text-sm font-semibold">
                Kerangka (opsional)
              </label>
              <input
                id="new-block-fw"
                type="text"
                value={newFramework}
                onChange={(event) => setNewFramework(event.target.value)}
                placeholder={activeMeta.kerangka}
                className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-sm text-[var(--fk-text-primary)]"
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" variant="primary">
                Simpan catatan
              </Button>
            </div>
          </form>
        ) : null}

        <div className="divide-y divide-[var(--fk-border-default)]">
          {stageBlocks.map((block) => (
            <div key={block.id} className="py-5 first:pt-1 last:pb-1">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={`block-${block.id}`}
                  className="text-sm font-bold text-[var(--fk-text-primary)]"
                >
                  {block.judul}
                </label>
                <span className="text-xs font-medium text-[var(--fk-text-secondary)]">
                  {block.diubahOleh === "ai"
                    ? "Disusun AI"
                    : block.diubahOleh === "pengguna"
                      ? "Diedit"
                      : block.kerangka}
                </span>
              </div>
              <textarea
                id={`block-${block.id}`}
                rows={4}
                value={block.isi}
                onChange={(event) => updateStrategyBlock(block.id, event.target.value, "pengguna")}
                className="w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5 text-sm leading-relaxed text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
              />
            </div>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-end border-t border-[var(--fk-border-default)] pt-4">
          <TransitionLink
            href={activeMeta.tujuanRoute}
            className="fk-interactive inline-flex min-h-[44px] items-center rounded-[10px] px-3 text-sm font-semibold text-[var(--fk-blue-600)] hover:bg-[var(--fk-blue-50)]"
          >
            Lanjutkan ke {activeMeta.tujuanRoute.replace("/", "")}
          </TransitionLink>
        </div>
      </Card>

      {/* What needs attention right now (highlight sticks out) */}
      {urgentItems.length > 0 ? (
        <section aria-labelledby="perlu-tindakan-heading" className="mb-8">
          <h2
            id="perlu-tindakan-heading"
            className="mb-3 text-base font-bold text-[var(--fk-text-primary)]"
          >
            Perlu tindakan
          </h2>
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
                <TransitionLink
                  href={item.href}
                  className="fk-interactive inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-4 text-sm font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)]"
                >
                  {item.cta}
                </TransitionLink>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Clean campaign status list (fewer boxes, calm alignment) */}
      <section aria-labelledby="ringkasan-alur-heading">
        <h2
          id="ringkasan-alur-heading"
          className="mb-3 text-base font-bold text-[var(--fk-text-primary)]"
        >
          Status alur campaign
        </h2>
        <div className="divide-y divide-[var(--fk-border-default)] rounded-[16px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)]">
          {flowRows.map((row) => (
            <TransitionLink
              key={row.label}
              href={row.href}
              className="fk-interactive flex flex-col gap-2 px-5 py-3.5 hover:bg-[var(--fk-bg-secondary)] sm:flex-row sm:items-center sm:justify-between"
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
