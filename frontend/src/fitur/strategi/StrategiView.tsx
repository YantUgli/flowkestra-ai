"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE, STRATEGY_STAGE_META } from "@/api/mock";
import type { StrategyStageKey } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconTrash } from "@/komponen/icons";
import { MarkdownCanvas } from "@/komponen/MarkdownCanvas";
import { TransitionLink } from "@/komponen/TransitionLink";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

const STAGE_ORDER: StrategyStageKey[] = ["audit", "focus", "execute", "measure"];

const MARKDOWN_SNIPPETS = [
  { label: "H2", snippet: "\n## Subjudul baru\n" },
  { label: "Poin", snippet: "\n- Poin penting\n" },
  { label: "Checklist", snippet: "\n- [ ] Tugas baru\n" },
  {
    label: "Tabel",
    snippet:
      "\n| Kolom 1 | Kolom 2 |\n| --- | --- |\n| Data 1 | Data 2 |\n",
  },
];

export function StrategiView() {
  const {
    companyName,
    activeStrategyStage,
    setActiveStrategyStage,
    strategyBlocks,
    updateStrategyBlock,
    updateStrategyBlockMeta,
    deleteStrategyBlock,
    addStrategyBlock,
    lastAiEditedBlockId,
    setLastAiEditedBlockId,
    pushToast,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();

  const [newTitle, setNewTitle] = useState("");
  const [newFramework, setNewFramework] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingIds, setEditingIds] = useState<Record<string, boolean>>({});
  const blockRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const activeMeta = STRATEGY_STAGE_META[activeStrategyStage];
  const stageBlocks = strategyBlocks.filter((b) => b.tahap === activeStrategyStage);

  /* Highlight and scroll smoothly to whichever Notion block AI just built/edited */
  useEffect(() => {
    if (!lastAiEditedBlockId) return;
    const node = blockRefs.current[lastAiEditedBlockId];
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    const timer = window.setTimeout(() => {
      setLastAiEditedBlockId(null);
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [lastAiEditedBlockId, setLastAiEditedBlockId]);

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Strategi 4 Tahap"
          description="Audit, Focus, Execute, dan Measure dalam satu kanvas dokumen Markdown bersama AI."
        />
        <DataStateView
          mode={viewMode}
          title="strategi campaign"
          loadingLabel="tahapan strategi"
          emptyTitle="Belum ada dokumen strategi"
          emptyDescription="Tambahkan dokumen pertama atau minta Asisten AI di kanan menyusunnya."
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
    const createdId = addStrategyBlock(
      activeStrategyStage,
      newFramework || activeMeta.kerangka,
      newTitle,
      `## ${newTitle.trim()}\n\n- Tulis poin atau minta Asisten AI di kanan menyusun draf Markdown.`,
      "pengguna",
    );
    setEditingIds((prev) => ({ ...prev, [createdId]: false }));
    setNewTitle("");
    setNewFramework("");
    setShowAddForm(false);
  }

  function handleCopyStageMarkdown() {
    const compiled = stageBlocks
      .map((block) => `# ${block.judul}\n_${block.kerangka}_\n\n${block.isi}`)
      .join("\n\n---\n\n");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(compiled);
      pushToast(`Markdown tahap ${activeMeta.judul} disalin.`);
    }
  }

  return (
    <>
      <PageHeader
        title={`Strategi ${companyName}`}
        description="Beri perintah bebas ke Asisten AI di panel kanan. AI langsung membangun atau mengedit dokumen Markdown bergaya Notion di kanvas tengah tanpa menutup halaman."
        actions={
          <>
            <Button variant="secondary" onClick={handleCopyStageMarkdown}>
              Salin .md
            </Button>
            <Button
              variant="ai"
              onClick={() =>
                runCopilotPrompt(
                  "/strategi",
                  `Bangun draf lengkap tahap ${activeMeta.judul} dalam format Markdown rapi`,
                )
              }
            >
              <span>Bangun {activeMeta.judul} pakai AI</span>
            </Button>
          </>
        }
      />

      {/* Concentric 4-stage tab strip */}
      <div
        role="tablist"
        aria-label="Tahap strategi campaign"
        className="mb-5 grid grid-cols-2 gap-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-1 sm:grid-cols-4"
      >
        {STAGE_ORDER.map((stageKey) => {
          const meta = STRATEGY_STAGE_META[stageKey];
          const isActive = activeStrategyStage === stageKey;
          const blocksForStage = strategyBlocks.filter((b) => b.tahap === stageKey);
          const allTasks = blocksForStage.flatMap((b) =>
            b.isi.match(/^\s*[-*]\s+\[[ xX]\]/gm) ?? [],
          );
          const doneTasks = allTasks.filter((line) =>
            /\[[xX]\]/.test(line),
          ).length;
          return (
            <button
              key={stageKey}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveStrategyStage(stageKey)}
              className={`fk-interactive min-h-[48px] rounded-[6px] px-3 py-1.5 text-left ${
                isActive
                  ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                  : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-numeric text-xs font-medium text-[var(--fk-text-secondary)]">
                  0{meta.nomor}
                </span>
                <span className="font-numeric text-[11px] text-[var(--fk-text-secondary)]">
                  {allTasks.length > 0
                    ? `${doneTasks}/${allTasks.length} cek`
                    : `${blocksForStage.length} blok`}
                </span>
              </span>
              <span className="block text-sm font-semibold">{meta.judul}</span>
            </button>
          );
        })}
      </div>

      {/* Stage Workspace Header */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-[var(--fk-text-primary)]">
            {activeMeta.nomor}. {activeMeta.judul}
          </h2>
          <p className="mt-0.5 text-sm text-[var(--fk-text-secondary)]">
            {activeMeta.kerangka}. {activeMeta.deskripsi}
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => setShowAddForm((prev) => !prev)}
        >
          {showAddForm ? "Tutup form" : "+ Tambah blok Notion"}
        </Button>
      </div>

      {showAddForm ? (
        <Card flat className="mb-5">
          <form onSubmit={handleAddBlock} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="new-block-title" className="block text-sm font-semibold">
                Judul dokumen baru
              </label>
              <input
                id="new-block-title"
                type="text"
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Misalnya: Analisis pesaing lokal"
                className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
              />
            </div>
            <div>
              <label htmlFor="new-block-fw" className="block text-sm font-semibold">
                Label / Kerangka (opsional)
              </label>
              <input
                id="new-block-fw"
                type="text"
                value={newFramework}
                onChange={(event) => setNewFramework(event.target.value)}
                placeholder={activeMeta.kerangka}
                className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" variant="primary">
                Simpan blok dokumen
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* Notion-like Markdown Document Blocks */}
      <div className="space-y-4">
        {stageBlocks.map((block) => {
          const isEditing = Boolean(editingIds[block.id]);
          const isHighlighted = lastAiEditedBlockId === block.id;

          return (
            <div
              key={block.id}
              ref={(el) => {
                blockRefs.current[block.id] = el;
              }}
            >
              <Card
                className={`transition-colors duration-200 ${
                  isHighlighted
                    ? "border-[var(--fk-blue-600)] ring-1 ring-[var(--fk-blue-200)]"
                    : ""
                }`}
              >
                {/* Document Title & Mode Toolbar */}
                <div className="mb-4 flex flex-col gap-3 border-b border-[var(--fk-border-default)] pb-3.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`title-${block.id}`} className="sr-only">
                      Judul blok strategi
                    </label>
                    <input
                      id={`title-${block.id}`}
                      type="text"
                      value={block.judul}
                      onChange={(event) =>
                        updateStrategyBlockMeta(block.id, {
                          judul: event.target.value,
                        })
                      }
                      className="font-display w-full bg-transparent text-base font-bold text-[var(--fk-text-primary)] outline-none focus:rounded-[6px] focus:bg-[var(--fk-bg-subtle)] focus:px-2"
                    />
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-[var(--fk-text-secondary)]">
                        {block.kerangka}
                      </span>
                      {block.diubahOleh === "ai" ? (
                        <Badge tone="ai">
                          {isHighlighted ? "Baru diperbarui AI" : "Disusun AI (.md)"}
                        </Badge>
                      ) : block.diubahOleh === "pengguna" ? (
                        <Badge tone="neutral">Diedit manual</Badge>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <div
                      role="group"
                      aria-label={`Mode dokumen ${block.judul}`}
                      className="inline-flex rounded-[9px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
                    >
                      <button
                        type="button"
                        aria-pressed={!isEditing}
                        onClick={() =>
                          setEditingIds((prev) => ({ ...prev, [block.id]: false }))
                        }
                        className={`min-h-[32px] rounded-[7px] px-2.5 text-xs font-semibold ${
                          !isEditing
                            ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] shadow-xs"
                            : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                        }`}
                      >
                        Dokumen
                      </button>
                      <button
                        type="button"
                        aria-pressed={isEditing}
                        onClick={() =>
                          setEditingIds((prev) => ({ ...prev, [block.id]: true }))
                        }
                        className={`min-h-[32px] rounded-[7px] px-2.5 text-xs font-semibold ${
                          isEditing
                            ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] shadow-xs"
                            : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                        }`}
                      >
                        Edit .md
                      </button>
                    </div>

                    <Button
                      variant="secondary"
                      className="min-h-[34px] px-2.5 text-xs sm:min-h-[32px]"
                      onClick={() => {
                        setEditingIds((prev) => ({ ...prev, [block.id]: false }));
                        runCopilotPrompt(
                          "/strategi",
                          `Bangun ulang blok "${block.judul}" [blok:${block.id}]`,
                        );
                      }}
                    >
                      <span>Bangun AI</span>
                    </Button>

                    {stageBlocks.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => deleteStrategyBlock(block.id)}
                        aria-label={`Hapus blok ${block.judul}`}
                        title="Hapus blok"
                        className="fk-interactive inline-flex h-[34px] w-[34px] items-center justify-center rounded-[9px] border border-[var(--fk-border-default)] text-[var(--fk-text-secondary)] hover:border-[var(--fk-red-200)] hover:bg-[var(--fk-red-50)] hover:text-[var(--fk-red-700)]"
                      >
                        <IconTrash className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Either Interactive Rendered Notion Markdown OR Direct Markdown Source Editor */}
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1">
                        {MARKDOWN_SNIPPETS.map((tool) => (
                          <button
                            key={tool.label}
                            type="button"
                            onClick={() =>
                              updateStrategyBlock(
                                block.id,
                                `${block.isi}${tool.snippet}`,
                                "pengguna",
                              )
                            }
                            className="fk-interactive min-h-[30px] rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2 text-xs font-semibold text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                          >
                            + {tool.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingIds((prev) => ({ ...prev, [block.id]: false }))
                        }
                        className="text-xs font-semibold text-[var(--fk-blue-600)] hover:underline"
                      >
                        Lihat hasil Notion
                      </button>
                    </div>

                    <label htmlFor={`block-${block.id}`} className="sr-only">
                      Editor Markdown {block.judul}
                    </label>
                    <textarea
                      id={`block-${block.id}`}
                      rows={8}
                      value={block.isi}
                      onChange={(event) =>
                        updateStrategyBlock(block.id, event.target.value, "pengguna")
                      }
                      className="font-numeric w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5 text-[13px] leading-relaxed text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <MarkdownCanvas
                      markdown={block.isi}
                      onChange={(nextMd) =>
                        updateStrategyBlock(block.id, nextMd, "pengguna")
                      }
                      onRequestEdit={() =>
                        setEditingIds((prev) => ({ ...prev, [block.id]: true }))
                      }
                    />
                    <div className="flex items-center justify-end border-t border-[var(--fk-border-default)] pt-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingIds((prev) => ({ ...prev, [block.id]: true }))
                        }
                        className="text-xs font-semibold text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                      >
                        Sunting Markdown (.md)
                      </button>
                    </div>
                  </div>
                )}
              </Card>
            </div>
          );
        })}
      </div>

      {/* Navigation Footer */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-4 py-2.5">
        <TransitionLink
          href="/"
          className="fk-interactive inline-flex min-h-[40px] items-center rounded-[10px] px-3 text-sm font-medium text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
        >
          Kembali ke Dashboard data
        </TransitionLink>
        <TransitionLink
          href={activeMeta.tujuanRoute}
          className="fk-interactive inline-flex min-h-[40px] items-center rounded-[10px] px-3 text-sm font-semibold text-[var(--fk-blue-600)] hover:bg-[var(--fk-blue-50)]"
        >
          Lanjutkan ke {activeMeta.tujuanRoute.replace("/", "")}
        </TransitionLink>
      </div>
    </>
  );
}
