"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  ASSET_STATUS_META,
  BRIEF_STATUS_META,
  EVALUATION_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
  ROLE_META,
  STRATEGY_STAGE_META,
} from "@/api/mock";
import type { StrategyStageKey } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

const STAGE_ORDER: StrategyStageKey[] = ["audit", "focus", "execute", "measure"];

export function BerandaView() {
  const {
    companyName,
    activeRole,
    activeStrategyStage,
    setActiveStrategyStage,
    strategyBlocks,
    updateStrategyBlock,
    addStrategyBlock,
    briefs,
    activeBriefIndex,
    captionAsset,
    evaluation,
    logs,
    onboardingDone,
    setOnboardingOpen,
    profile,
    salesMessage,
    sisaProsesAi,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();

  const [newTitle, setNewTitle] = useState("");
  const [newFramework, setNewFramework] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);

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
          description="Kerja bareng AI dalam 4 tahap strategi: Audit, Focus, Execute, dan Measure & Iterate."
        />
        <DataStateView
          mode={viewMode}
          title="dashboard campaign"
          loadingLabel="dashboard dan kanvas strategi"
          emptyTitle="Belum ada dokumen kanvas"
          emptyDescription="Mulai setup bisnis bersama Automate AI atau tambahkan blok kanvas pertama."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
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
      "Belum diisi. Sunting langsung di sini atau minta AI di panel kanan mengisi drafnya.",
      "pengguna",
    );
    setNewTitle("");
    setNewFramework("");
    setShowAddForm(false);
  }

  const demoFlowStages = [
    {
      step: "1",
      title: "Profil perusahaan",
      detail: `${profile.bagian.filter((b) => !b.nilai.startsWith("Belum diisi")).length} dari ${profile.bagian.length} informasi terisi (acuan contoh §8.3)`,
      statusLabel: profile.status === "dikonfirmasi" ? "Dikonfirmasi" : "Draf",
      tone: profile.status === "dikonfirmasi" ? ("growth" as const) : ("neutral" as const),
      href: "/profil",
      cta: "Profil",
    },
    {
      step: "2",
      title: `Brief: ${currentBrief.isi.nama_campaign ?? "Tanpa nama"} (v${currentBrief.versi})`,
      detail:
        currentBrief.hitungan.bagian_kosong.length > 0
          ? "Anggaran belum diisi sehingga belum bisa diajukan ke Owner."
          : `Anggaran ${formatRupiah(currentBrief.isi.anggaran_rupiah)}, harga promo ${formatRupiah(currentBrief.hitungan.harga_promo)}.`,
      statusLabel: briefMeta.label,
      tone: briefMeta.tone,
      href: "/brief",
      cta: "Brief",
    },
    {
      step: "3",
      title: "Persetujuan Owner",
      detail:
        currentBrief.status === "disetujui"
          ? `Brief versi ${currentBrief.versi} sudah disetujui.`
          : "Tim Marketing dan Sales menunggu brief berstatus disetujui.",
      statusLabel: currentBrief.status === "diajukan" ? "Perlu keputusan" : briefMeta.label,
      tone: currentBrief.status === "diajukan" ? ("plan" as const) : briefMeta.tone,
      href: "/persetujuan",
      cta: "Tinjau",
    },
    {
      step: "4",
      title: "Caption konten (TOFU)",
      detail:
        captionAsset.status === "ditahan"
          ? captionAsset.pelanggaran[0]?.pesan ?? "Ada pelanggaran aturan brief."
          : "Caption sudah sesuai aturan diskon campaign.",
      statusLabel: captionMeta.label,
      tone: captionMeta.tone,
      href: "/caption",
      cta: "Caption",
    },
    {
      step: "5",
      title: "Pesan penjualan (BOFU)",
      detail: `Pesan untuk ${salesMessage.pelanggan ?? "pelanggan"} dengan diskon ${salesMessage.diskon_persen}%.`,
      statusLabel: salesMeta.label,
      tone: salesMeta.tone,
      href: "/penjualan",
      cta: "Sales",
    },
    {
      step: "6",
      title: "Evaluasi campaign Desember",
      detail: tofu
        ? `Jangkauan ${formatNumberId(tofu.hasil)} / ${formatNumberId(tofu.target)}. Omzet ${formatRupiah(evaluation.omzet)}.`
        : `Omzet ${formatRupiah(evaluation.omzet)}.`,
      statusLabel: tofu ? EVALUATION_STATUS_META[tofu.status].label : "Selesai",
      tone: tofu ? EVALUATION_STATUS_META[tofu.status].tone : ("neutral" as const),
      href: "/evaluasi",
      cta: "Evaluasi",
    },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard campaign"
        description={`Kanvas kerja bersama AI untuk ${companyName}. Pilih tahap strategi di bawah atau minta Asisten AI di panel kanan mengisi drafnya.`}
        actions={
          <Link
            href={ROLE_META[activeRole].berandaUtama}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-[12px] bg-[var(--fk-green-700)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--fk-green-800)]"
          >
            Buka ruang {ROLE_META[activeRole].label}
          </Link>
        }
      />

      {!onboardingDone ? (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-[#DDD6FE] bg-[var(--fk-purple-50)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-[var(--fk-purple-600)]">
                Setup Automate AI belum dijalankan
              </p>
              <Badge tone="ai">Langkah awal</Badge>
            </div>
            <p className="mt-1 text-sm text-[var(--fk-text-primary)]">
              Lengkapi nama perusahaan, tautan landing page (jika ada), produk, dan batas
              diskon agar AI menyimpan memori bisnis di semua menu.
            </p>
          </div>
          <Button variant="ai" onClick={() => setOnboardingOpen(true)}>
            Mulai setup AI
          </Button>
        </div>
      ) : null}

      {/* 4 Strategy Stage Selector */}
      <div
        role="tablist"
        aria-label="Tahap strategi campaign"
        className="mb-6 grid gap-2.5 sm:grid-cols-2 2xl:grid-cols-4"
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
              className={`min-h-[76px] rounded-[14px] border p-3.5 text-left transition-colors ${
                isActive
                  ? "border-[var(--fk-blue-600)] bg-[var(--fk-blue-50)]"
                  : "border-[var(--fk-border-default)] bg-white hover:bg-[var(--fk-bg-secondary)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-numeric text-xs font-semibold text-[var(--fk-blue-700)]">
                  Tahap {meta.nomor}
                </span>
                {stageKey !== "execute" && stageKey !== "measure" ? (
                  <span className="rounded-full border border-[var(--fk-border-default)] bg-white px-2 py-0.5 text-[10px] font-semibold text-[var(--fk-text-secondary)]">
                    Usulan PRD
                  </span>
                ) : null}
              </div>
              <p className="mt-1 font-display text-base font-bold text-[var(--fk-text-primary)]">
                {meta.judul}
              </p>
              <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">{meta.kerangka}</p>
            </button>
          );
        })}
      </div>

      {/* Active Strategy Canvas */}
      <Card className="mb-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-[var(--fk-text-primary)]">
                {activeMeta.nomor}. {activeMeta.judul}: {activeMeta.kerangka}
              </h2>
              <Badge tone="neutral">Usulan PRD</Badge>
            </div>
            <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
              {activeMeta.deskripsi}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ai"
              onClick={() =>
                runCopilotPrompt(
                  "/",
                  `Susun draf analisis tahap ${activeMeta.judul} di kanvas tengah`,
                )
              }
            >
              Isi draf dengan AI
            </Button>
            <Button
              variant="secondary"
              onClick={() => setShowAddForm((prev) => !prev)}
            >
              {showAddForm ? "Tutup form" : "Tambah dokumen"}
            </Button>
          </div>
        </div>

        {showAddForm ? (
          <form
            onSubmit={handleAddBlock}
            className="mb-5 grid gap-3 rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-4 sm:grid-cols-2"
          >
            <div>
              <label htmlFor="new-block-title" className="block text-xs font-semibold">
                Judul dokumen kanvas
              </label>
              <input
                id="new-block-title"
                type="text"
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Contoh: Analisis pesaing lokal"
                className="mt-1 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-block-fw" className="block text-xs font-semibold">
                Kerangka (opsional)
              </label>
              <input
                id="new-block-fw"
                type="text"
                value={newFramework}
                onChange={(event) => setNewFramework(event.target.value)}
                placeholder={activeMeta.kerangka}
                className="mt-1 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-white px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" variant="primary">
                Tambahkan ke kanvas
              </Button>
            </div>
          </form>
        ) : null}

        <div className="space-y-4">
          {stageBlocks.map((block) => (
            <div
              key={block.id}
              className="rounded-[14px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-4"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[var(--fk-text-secondary)]">
                    {block.kerangka}
                  </p>
                  <label
                    htmlFor={`block-${block.id}`}
                    className="text-sm font-bold text-[var(--fk-text-primary)]"
                  >
                    {block.judul}
                  </label>
                </div>
                <Badge
                  tone={
                    block.diubahOleh === "ai"
                      ? "ai"
                      : block.diubahOleh === "pengguna"
                        ? "plan"
                        : "neutral"
                  }
                >
                  {block.diubahOleh === "ai"
                    ? "Diubah AI"
                    : block.diubahOleh === "pengguna"
                      ? "Diubah Anda"
                      : "Data contoh"}
                </Badge>
              </div>
              <textarea
                id={`block-${block.id}`}
                rows={3}
                value={block.isi}
                onChange={(event) => updateStrategyBlock(block.id, event.target.value, "pengguna")}
                className="w-full rounded-[10px] border border-[var(--fk-border-default)] bg-white p-3 text-sm leading-relaxed text-[var(--fk-text-primary)]"
              />
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--fk-border-default)] pt-4 text-sm">
          <p className="text-[var(--fk-text-secondary)]">
            Lanjutkan eksekusi teknis tahap ini di halaman terkait:
          </p>
          <Link
            href={activeMeta.tujuanRoute}
            className="inline-flex min-h-[44px] items-center rounded-[12px] border border-[var(--fk-border-default)] bg-white px-4 font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
          >
            Buka {activeMeta.tujuanRoute.replace("/", "") || "halaman"}
          </Link>
        </div>
      </Card>

      {/* Core MVP Flow + Active Role Summary */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
                Alur demo inti Flowkestra (PRD Lampiran A)
              </h2>
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Keenam tahap wajib di bawah ini sudah selaras dengan rancangan backend.
              </p>
            </div>
            <Badge tone="plan">6 tahap MVP</Badge>
          </div>
          <ol className="divide-y divide-[var(--fk-border-default)]">
            {demoFlowStages.map((item) => (
              <li
                key={item.step}
                className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="font-numeric mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] text-xs font-medium"
                  >
                    {item.step}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-sans text-sm font-semibold text-[var(--fk-text-primary)]">
                        {item.title}
                      </h3>
                      <Badge tone={item.tone}>{item.statusLabel}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                      {item.detail}
                    </p>
                  </div>
                </div>
                <Link
                  href={item.href}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--fk-border-default)] bg-white px-3 text-xs font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
                >
                  {item.cta}
                </Link>
              </li>
            ))}
          </ol>
        </Card>

        <div className="min-w-0 space-y-6">
          <Card dark>
            <p className="text-xs font-semibold tracking-[0.06em] text-[var(--fk-deep-ink-muted)] uppercase">
              Peran aktif
            </p>
            <h2 className="mt-1.5 text-xl font-bold text-white">
              {ROLE_META[activeRole].label}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#CBD5E1]">
              {ROLE_META[activeRole].ringkasan}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--fk-deep-ink-border)] pt-3">
              <div>
                <dt className="text-xs text-[var(--fk-deep-ink-muted)]">Kuota AI</dt>
                <dd className="font-numeric mt-0.5 text-lg font-medium text-white">
                  {sisaProsesAi}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--fk-deep-ink-muted)]">Harga promo</dt>
                <dd className="font-numeric mt-0.5 text-lg font-medium text-white">
                  {formatRupiah(currentBrief.hitungan.harga_promo)}
                </dd>
              </div>
            </dl>
          </Card>

          <Card>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--fk-text-primary)]">
                Aktivitas terbaru
              </h2>
              <Link
                href="/riwayat"
                className="text-xs font-semibold text-[var(--fk-blue-600)] hover:underline"
              >
                Semua
              </Link>
            </div>
            <ul className="space-y-2.5">
              {logs.slice(0, 3).map((entry) => (
                <li
                  key={entry.id}
                  className="border-b border-[var(--fk-border-default)] pb-2.5 last:border-0 last:pb-0"
                >
                  <p className="text-xs leading-relaxed text-[var(--fk-text-primary)]">
                    {entry.aksi}
                  </p>
                  <p className="font-numeric mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
                    {entry.pelaku} · {entry.waktu}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
