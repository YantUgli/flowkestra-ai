"use client";

import { useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE, STRATEGY_STAGE_META } from "@/api/mock";
import type { StrategyStageKey } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconSparkle } from "@/komponen/icons";
import { TransitionLink } from "@/komponen/TransitionLink";
import { Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

const STAGE_ORDER: StrategyStageKey[] = ["audit", "focus", "execute", "measure"];

export function StrategiView() {
  const {
    companyName,
    activeStrategyStage,
    setActiveStrategyStage,
    strategyBlocks,
    updateStrategyBlock,
    addStrategyBlock,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();

  const [newTitle, setNewTitle] = useState("");
  const [newFramework, setNewFramework] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);

  const activeMeta = STRATEGY_STAGE_META[activeStrategyStage];
  const stageBlocks = strategyBlocks.filter((b) => b.tahap === activeStrategyStage);

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Strategi 4 Tahap"
          description="Audit, Focus, Execute, dan Measure dalam satu kanvas kerja bersama AI."
        />
        <DataStateView
          mode={viewMode}
          title="strategi campaign"
          loadingLabel="tahapan strategi"
          emptyTitle="Belum ada catatan strategi"
          emptyDescription="Tambahkan analisis pertama untuk mulai menyusun strategi campaign."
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
      "Belum diisi. Sunting langsung di sini atau klik Bangun blok dengan AI.",
      "pengguna",
    );
    setNewTitle("");
    setNewFramework("");
    setShowAddForm(false);
  }

  return (
    <>
      <PageHeader
        title={`Strategi ${companyName}`}
        description="Pisahkan analisis strategi dari angka harian. Pilih tahap di bawah, lalu bangun atau perkuat tiap blok langsung bersama Asisten AI."
        actions={
          <Button
            variant="ai"
            onClick={() =>
              runCopilotPrompt(
                "/strategi",
                `Bangun draf lengkap tahap ${activeMeta.judul} di kanvas strategi`,
              )
            }
          >
            <IconSparkle className="h-4 w-4" />
            <span>Bangun {activeMeta.judul} pakai AI</span>
          </Button>
        }
      />

      {/* Concentric 4-stage tab strip */}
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

      {/* Active stage canvas */}
      <Card>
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
            {showAddForm ? "Tutup form" : "Tambah blok catatan"}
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
                Simpan blok catatan
              </Button>
            </div>
          </form>
        ) : null}

        <div className="divide-y divide-[var(--fk-border-default)]">
          {stageBlocks.map((block) => (
            <div key={block.id} className="py-5 first:pt-1 last:pb-1">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <label
                    htmlFor={`block-${block.id}`}
                    className="block text-sm font-bold text-[var(--fk-text-primary)]"
                  >
                    {block.judul}
                  </label>
                  <span className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    {block.diubahOleh === "ai"
                      ? `Disusun AI · ${block.kerangka}`
                      : block.diubahOleh === "pengguna"
                        ? `Diedit manual · ${block.kerangka}`
                        : block.kerangka}
                  </span>
                </div>

                <Button
                  variant="secondary"
                  className="min-h-[36px] px-3 text-xs"
                  onClick={() =>
                    runCopilotPrompt(
                      "/strategi",
                      `Bangun ulang blok "${block.judul}" [blok:${block.id}]`,
                    )
                  }
                >
                  <IconSparkle className="h-3.5 w-3.5 text-[var(--fk-purple-text)]" />
                  <span>Bangun blok dengan AI</span>
                </Button>
              </div>

              <textarea
                id={`block-${block.id}`}
                rows={4}
                value={block.isi}
                onChange={(event) =>
                  updateStrategyBlock(block.id, event.target.value, "pengguna")
                }
                className="w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5 text-sm leading-relaxed text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
              />
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--fk-border-default)] pt-4">
          <TransitionLink
            href="/"
            className="fk-interactive inline-flex min-h-[44px] items-center rounded-[10px] px-3 text-sm font-medium text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
          >
            Kembali ke Dashboard data
          </TransitionLink>
          <TransitionLink
            href={activeMeta.tujuanRoute}
            className="fk-interactive inline-flex min-h-[44px] items-center rounded-[10px] px-3 text-sm font-semibold text-[var(--fk-blue-600)] hover:bg-[var(--fk-blue-50)]"
          >
            Lanjutkan ke {activeMeta.tujuanRoute.replace("/", "")}
          </TransitionLink>
        </div>
      </Card>
    </>
  );
}
