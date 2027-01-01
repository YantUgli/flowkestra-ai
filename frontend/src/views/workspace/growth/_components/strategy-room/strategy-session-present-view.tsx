import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  Compass,
  Link2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  CYCLE_STAGE_LABELS,
  SCHEDULE_LABELS,
  computeSessionProgress,
  type StrategySessionCard,
  type StrategySessionGroup,
  type StrategySessionSchedule,
} from "@/convex/lib/strategy_sessions.ts";
import { Button } from "@/components/ui/button.tsx";
import { isEditableTarget } from "@/lib/presentation-sync.ts";
import { cn } from "@/lib/utils.ts";
import type {
  ProfileAlignmentConflict,
  SessionPlaybookCardLink,
  StrategySessionDoc,
} from "./strategy-types.ts";

export type StrategySaveState = "idle" | "saving" | "saved";

export type StrategySlide =
  | { kind: "overview" }
  | {
      kind: "card";
      groupHeading: string;
      numberLabel: string;
      card: StrategySessionCard;
    };

function buildStrategySlides(
  groups: readonly StrategySessionGroup[],
): StrategySlide[] {
  const slides: StrategySlide[] = [{ kind: "overview" }];
  let counter = 0;
  for (const group of groups) {
    for (const card of group.cards) {
      counter += 1;
      slides.push({
        kind: "card",
        groupHeading: group.heading,
        numberLabel: String(counter).padStart(2, "0"),
        card,
      });
    }
  }
  return slides;
}

function getStrategyCardStatusMeta({
  card,
  sessionSynced,
  hasConflicts,
}: {
  card: StrategySessionCard;
  sessionSynced: boolean;
  hasConflicts: boolean;
}): { dotClass: string; label: string } {
  const hasContent = (card.content ?? "").trim().length > 0;
  if (hasConflicts) {
    return { dotClass: "bg-amber-500", label: "Conflict" };
  }
  if (hasContent && sessionSynced) {
    return { dotClass: "bg-emerald-500", label: "Synced" };
  }
  if (hasContent) {
    return { dotClass: "bg-amber-500", label: "Filled" };
  }
  return { dotClass: "bg-muted-foreground/45", label: "Empty" };
}

type HistoryEntry<T extends string> = {
  field: T;
  prevValue: string;
  nextValue: string;
};

/**
 * View/slide-level Undo / Redo stack for saved edits after clicking outside a field.
 * While actively typing inside an input/textarea, native browser Ctrl+Z / Ctrl+Y runs untouched.
 */
function useStrategyUndoRedo<T extends string>(
  onApply: (field: T, value: string) => void,
  enabled = true,
) {
  const undoStackRef = useRef<HistoryEntry<T>[]>([]);
  const redoStackRef = useRef<HistoryEntry<T>[]>([]);
  const onApplyRef = useRef(onApply);

  useEffect(() => {
    onApplyRef.current = onApply;
  }, [onApply]);

  const recordChange = useCallback(
    (field: T, prevValue: string, nextValue: string) => {
      if (prevValue === nextValue) return;
      undoStackRef.current.push({ field, prevValue, nextValue });
      if (undoStackRef.current.length > 50) {
        undoStackRef.current.shift();
      }
      redoStackRef.current = [];
    },
    [],
  );

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const key = e.key.toLowerCase();

      if (key === "z" && !e.shiftKey) {
        const entry = undoStackRef.current.pop();
        if (!entry) return;
        e.preventDefault();
        redoStackRef.current.push(entry);
        onApplyRef.current(entry.field, entry.prevValue);
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        const entry = redoStackRef.current.pop();
        if (!entry) return;
        e.preventDefault();
        undoStackRef.current.push(entry);
        onApplyRef.current(entry.field, entry.nextValue);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);

  return { recordChange };
}

const DEFAULT_EDITABLE_CLASS =
  "block w-full min-w-0 cursor-text rounded-lg border border-transparent bg-transparent px-2 py-1 -mx-2 outline-none transition-colors [overflow-wrap:anywhere] placeholder:text-muted-foreground/60 hover:bg-muted/35 focus:border-primary/50 focus:bg-muted/40";

/**
 * Native uncontrolled input/textarea:
 * - Zero autosave while typing (preserves 100% native browser Ctrl+Z / Ctrl+Y undo stack)
 * - Auto-saves cleanly the moment you click outside (`onBlur`)
 * - Syncs external live updates (from GIA or Undo/Redo) whenever not focused
 * - Press Escape while focused to blur & save without exiting full-screen presentation
 * - Press Enter on single-line titles to blur & save
 */
export function StrategyEditableField({
  value,
  ariaLabel,
  placeholder,
  className,
  multiline = false,
  submitOnEnter = false,
  rows = 3,
  id,
  maxLength,
  rejectEmpty = false,
  onCommit,
  onDirtyChange,
  onLiveValueChange,
}: {
  value: string;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  multiline?: boolean;
  submitOnEnter?: boolean;
  rows?: number;
  id?: string;
  maxLength?: number;
  rejectEmpty?: boolean;
  onCommit: (nextValue: string, prevValue: string) => void | Promise<boolean>;
  onDirtyChange?: (dirty: boolean) => void;
  onLiveValueChange?: (nextValue: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isFocusedRef = useRef(false);
  const committedRef = useRef(value);

  useEffect(() => {
    committedRef.current = value;
    if (isFocusedRef.current) return;
    const el = multiline ? textareaRef.current : inputRef.current;
    if (el && el.value !== value) {
      el.value = value;
    }
  }, [value, multiline]);

  const handleFocus = () => {
    isFocusedRef.current = true;
    const el = multiline ? textareaRef.current : inputRef.current;
    committedRef.current = value;
    if (el) {
      onDirtyChange?.(el.value !== value);
      onLiveValueChange?.(el.value);
    }
  };

  const handleChange = (nextVal: string) => {
    onDirtyChange?.(nextVal !== committedRef.current);
    onLiveValueChange?.(nextVal);
  };

  const handleBlur = (currentVal: string) => {
    isFocusedRef.current = false;
    onDirtyChange?.(false);
    const el = multiline ? textareaRef.current : inputRef.current;
    const prev = committedRef.current;
    const normalized = rejectEmpty ? currentVal.trim() : currentVal;

    if (rejectEmpty && !normalized) {
      if (el) el.value = prev;
      onLiveValueChange?.(prev);
      return;
    }

    if (normalized !== prev) {
      committedRef.current = normalized;
      if (el && el.value !== normalized) {
        el.value = normalized;
      }
      onLiveValueChange?.(normalized);
      const result = onCommit(normalized, prev);
      if (result && typeof (result as Promise<boolean>).then === "function") {
        void (result as Promise<boolean>).then((ok) => {
          if (!ok) {
            committedRef.current = prev;
            if (!isFocusedRef.current && el) {
              el.value = prev;
            }
            onLiveValueChange?.(prev);
          }
        });
      }
    }
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.blur();
    } else if ((!multiline || submitOnEnter) && e.key === "Enter") {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  if (multiline) {
    return (
      <textarea
        ref={textareaRef}
        id={id}
        rows={rows}
        maxLength={maxLength}
        defaultValue={value}
        aria-label={ariaLabel}
        placeholder={placeholder}
        onFocus={handleFocus}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={(e) => handleBlur(e.target.value)}
        onKeyDown={handleKeyDown}
        className={cn(
          DEFAULT_EDITABLE_CLASS,
          "field-sizing-content",
          submitOnEnter ? "resize-none" : "resize-y",
          className,
        )}
      />
    );
  }

  return (
    <input
      ref={inputRef}
      id={id}
      type="text"
      maxLength={maxLength}
      defaultValue={value}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onFocus={handleFocus}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={(e) => handleBlur(e.target.value)}
      onKeyDown={handleKeyDown}
      className={cn(DEFAULT_EDITABLE_CLASS, className)}
    />
  );
}

function getFieldStatusText(
  saveState: StrategySaveState,
  hasUnsaved: boolean,
  idleLabel = "Click outside to save · Ctrl+Z to undo",
): string {
  if (saveState === "saving") return "Saving...";
  if (hasUnsaved) return "Click outside to save · Ctrl+Z to undo";
  if (saveState === "saved") return "Saved";
  return idleLabel;
}

function OverviewPresentSlide({
  session,
  slides,
  canEdit,
  saveState,
  playbookLinkByCardId,
  conflictsByCardId,
  onUpdateMetadata,
  onSelectSlide,
}: {
  session: StrategySessionDoc;
  slides: readonly StrategySlide[];
  canEdit: boolean;
  saveState: StrategySaveState;
  playbookLinkByCardId: ReadonlyMap<string, SessionPlaybookCardLink>;
  conflictsByCardId: ReadonlyMap<string, ProfileAlignmentConflict[]>;
  onUpdateMetadata: (patch: {
    title?: string;
    reportSubtitle?: string;
  }) => Promise<boolean>;
  onSelectSlide: (idx: number) => void;
}) {
  const [hasUnsaved, setHasUnsaved] = useState(false);

  const applyField = useCallback(
    (field: "title" | "reportSubtitle", value: string) => {
      void onUpdateMetadata({ [field]: value });
    },
    [onUpdateMetadata],
  );
  const { recordChange } = useStrategyUndoRedo<"title" | "reportSubtitle">(
    applyField,
    true,
  );

  const commitField = useCallback(
    async (
      field: "title" | "reportSubtitle",
      nextValue: string,
      prevValue: string,
    ): Promise<boolean> => {
      const ok = await onUpdateMetadata({ [field]: nextValue });
      if (ok) {
        recordChange(field, prevValue, nextValue);
      }
      return ok;
    },
    [onUpdateMetadata, recordChange],
  );

  const progress = computeSessionProgress(session.groups);
  const stageLabel = CYCLE_STAGE_LABELS[session.cycleStage];
  const currentSchedule: StrategySessionSchedule = session.schedule ?? "manual";
  const isSynced = session.status === "synced";
  const statusHint = getFieldStatusText(
    saveState,
    hasUnsaved,
    "Click any card to jump to its slide",
  );

  const slideIndexByCardId = new Map<string, { idx: number; numberLabel: string }>();
  slides.forEach((slide, idx) => {
    if (slide.kind === "card") {
      slideIndexByCardId.set(slide.card.cardId, {
        idx,
        numberLabel: slide.numberLabel,
      });
    }
  });

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-7 px-6 pt-14 pb-10 sm:px-10 sm:pt-16">
      <div className="space-y-3 border-b border-border/70 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Compass className="size-4 shrink-0 text-primary" />
            <span>Strategy Plan</span>
            <span>·</span>
            <span>{stageLabel}</span>
            <span>·</span>
            <span>{SCHEDULE_LABELS[currentSchedule]}</span>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canEdit && (
              <span className="text-[11px] text-muted-foreground/80">
                {statusHint}
              </span>
            )}
            <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-border/70 bg-card/70 px-2.5 text-[11px] font-medium text-foreground">
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  isSynced
                    ? "bg-emerald-500"
                    : progress.filled > 0
                      ? "bg-amber-500"
                      : "bg-muted-foreground/45",
                )}
              />
              <span>
                {isSynced ? "Active" : "Draft"} · {progress.filled}/
                {progress.total}
              </span>
            </span>
          </div>
        </div>

        {canEdit ? (
          <>
            <StrategyEditableField
              multiline
              submitOnEnter
              rejectEmpty
              rows={1}
              maxLength={120}
              ariaLabel="Strategy plan title"
              value={session.title}
              onCommit={(next, prev) => commitField("title", next, prev)}
              onDirtyChange={setHasUnsaved}
              className="max-h-[2.7em] overflow-y-auto text-3xl leading-tight font-bold tracking-tight text-foreground sm:text-4xl"
            />
            <StrategyEditableField
              multiline
              rows={2}
              maxLength={320}
              ariaLabel="Strategy plan description"
              value={session.reportSubtitle ?? ""}
              placeholder="Add a short description for readers and exports..."
              onCommit={(next, prev) =>
                commitField("reportSubtitle", next, prev)
              }
              onDirtyChange={setHasUnsaved}
              className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg"
            />
          </>
        ) : (
          <>
            <h1 className="line-clamp-2 text-3xl leading-tight font-bold tracking-tight text-foreground [overflow-wrap:anywhere] sm:text-4xl">
              {session.title}
            </h1>
            {session.reportSubtitle?.trim() && (
              <p className="max-w-3xl text-base leading-relaxed text-muted-foreground [overflow-wrap:anywhere] sm:text-lg">
                {session.reportSubtitle}
              </p>
            )}
          </>
        )}
      </div>

      {(session.summary?.trim() || session.rationale?.trim()) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {session.summary?.trim() && (
            <div className="min-w-0 space-y-1.5 rounded-2xl border border-border/70 bg-card/60 p-4">
              <p className="text-xs font-semibold text-muted-foreground">
                Working Summary
              </p>
              <p className="text-sm leading-relaxed text-foreground/90 [overflow-wrap:anywhere]">
                {session.summary}
              </p>
            </div>
          )}
          {session.rationale?.trim() && (
            <div className="min-w-0 space-y-1.5 rounded-2xl border border-border/70 bg-card/60 p-4 shadow-[inset_2.5px_0_0_var(--primary)]">
              <p className="text-xs font-semibold text-muted-foreground">
                Why This Matters
              </p>
              <p className="text-sm leading-relaxed text-foreground/90 [overflow-wrap:anywhere]">
                {session.rationale}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Plan Map Grid — click any card to jump directly to its slide */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-muted-foreground">
            Plan Map (click any card to jump to its slide)
          </p>
          <span className="text-xs text-muted-foreground tabular-nums">
            {progress.filled} of {progress.total} filled
          </span>
        </div>

        <div className="space-y-4">
          {session.groups.map((group, groupIdx) => (
            <div key={`${group.heading}-${groupIdx}`} className="space-y-2">
              <p className="text-xs font-semibold text-foreground">
                {group.heading}
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {group.cards.map((card) => {
                  const slideMeta = slideIndexByCardId.get(card.cardId);
                  const numLabel = slideMeta?.numberLabel ?? "01";
                  const cardConflicts = conflictsByCardId.get(card.cardId);
                  const hasConflicts = Boolean(
                    cardConflicts && cardConflicts.length > 0,
                  );
                  const status = getStrategyCardStatusMeta({
                    card,
                    sessionSynced: isSynced,
                    hasConflicts,
                  });
                  const playbookLink = playbookLinkByCardId.get(card.cardId);
                  const targetIdx = slideMeta?.idx ?? -1;

                  return (
                    <button
                      key={card.cardId}
                      type="button"
                      onClick={() => targetIdx >= 0 && onSelectSlide(targetIdx)}
                      className="flex min-w-0 cursor-pointer flex-col gap-2 overflow-hidden rounded-xl border border-border/70 bg-card/70 p-3.5 text-left transition-colors hover:border-primary/50 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-border/60 bg-background/80 text-[10px] font-semibold text-foreground tabular-nums">
                          {numLabel}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span
                            className={cn(
                              "size-2 shrink-0 rounded-full",
                              status.dotClass,
                            )}
                          />
                          <span>{status.label}</span>
                        </span>
                      </div>

                      <p className="line-clamp-2 min-w-0 text-sm leading-snug font-semibold text-foreground [overflow-wrap:anywhere]">
                        {card.title}
                      </p>

                      {playbookLink && (
                        <p className="truncate text-[11px] text-muted-foreground">
                          Brand Memory: {playbookLink.foundationCardTitle}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CardPresentSlide({
  sessionSynced,
  groupHeading,
  numberLabel,
  card,
  canEdit,
  saveState,
  playbookLink,
  cardConflicts,
  onSaveCard,
  onAskCardAi,
  onAskAlignCard,
}: {
  sessionSynced: boolean;
  groupHeading: string;
  numberLabel: string;
  card: StrategySessionCard;
  canEdit: boolean;
  saveState: StrategySaveState;
  playbookLink?: SessionPlaybookCardLink;
  cardConflicts?: readonly ProfileAlignmentConflict[];
  onSaveCard: (cardId: string, content: string) => Promise<boolean>;
  onAskCardAi: (card: StrategySessionCard) => void;
  onAskAlignCard?: (
    card: StrategySessionCard,
    conflicts: readonly ProfileAlignmentConflict[],
  ) => void;
}) {
  const uid = useId();
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const liveContentRef = useRef(card.content ?? "");

  useEffect(() => {
    liveContentRef.current = card.content ?? "";
  }, [card.content]);

  const applyField = useCallback(
    (_field: "content", value: string) => {
      liveContentRef.current = value;
      void onSaveCard(card.cardId, value);
    },
    [card.cardId, onSaveCard],
  );
  const { recordChange } = useStrategyUndoRedo<"content">(applyField, true);

  const commitContent = useCallback(
    async (nextValue: string, prevValue: string): Promise<boolean> => {
      const ok = await onSaveCard(card.cardId, nextValue);
      if (ok) {
        recordChange("content", prevValue, nextValue);
      }
      return ok;
    },
    [card.cardId, onSaveCard, recordChange],
  );

  const hasConflicts = Boolean(cardConflicts && cardConflicts.length > 0);
  const status = getStrategyCardStatusMeta({
    card,
    sessionSynced,
    hasConflicts,
  });
  const statusHint = getFieldStatusText(saveState, hasUnsaved);

  const handleAskClick = () => {
    onAskCardAi({ ...card, content: liveContentRef.current });
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 pt-14 pb-10 sm:px-10 sm:pt-16">
      <div className="space-y-3 border-b border-border/70 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-border/70 bg-card/70 text-[11px] font-semibold text-foreground tabular-nums">
              {numberLabel}
            </span>
            <span className="truncate font-medium text-foreground/85">
              {groupHeading}
            </span>
            {playbookLink && (
              <span
                title={`Brand Memory link: ${playbookLink.foundationCardTitle}`}
                className="inline-flex min-w-0 max-w-[220px] items-center gap-1 rounded-full border border-border/70 bg-card/60 px-2 py-0.5 text-[11px] text-muted-foreground"
              >
                {playbookLink.actionOnActivate === "protected_active" ? (
                  <ShieldCheck className="size-3 shrink-0 text-emerald-500/80" />
                ) : (
                  <Link2 className="size-3 shrink-0 text-muted-foreground/80" />
                )}
                <span className="truncate">
                  {playbookLink.foundationCardTitle}
                </span>
              </span>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canEdit && (
              <span className="text-[11px] text-muted-foreground/80">
                {statusHint}
              </span>
            )}
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/70 px-2.5 text-xs">
              <span className={cn("size-2 rounded-full", status.dotClass)} />
              <span>{status.label}</span>
            </span>
            {canEdit && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAskClick}
                className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
              >
                <Sparkles className="size-3.5 text-primary" />
                <span>Ask GIA</span>
              </Button>
            )}
          </div>
        </div>

        <h2 className="line-clamp-2 text-3xl leading-tight font-bold tracking-tight text-foreground [overflow-wrap:anywhere]">
          {card.title}
        </h2>
        {card.hint?.trim() && (
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
            {card.hint}
          </p>
        )}
      </div>

      {hasConflicts && cardConflicts && (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border/70 bg-amber-500/[0.06] px-4 py-3 text-xs shadow-[inset_2.5px_0_0_#f59e0b]">
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
            <div className="min-w-0 space-y-1">
              {cardConflicts.map((conflict, idx) => (
                <p
                  key={`${conflict.kind}-${idx}`}
                  className="leading-snug text-muted-foreground [overflow-wrap:anywhere]"
                >
                  <span className="font-medium text-foreground">
                    {conflict.sourceLabel}:
                  </span>{" "}
                  {conflict.message}
                </p>
              ))}
            </div>
          </div>
          {canEdit && onAskAlignCard && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onAskAlignCard(card, cardConflicts)}
              className="h-7 shrink-0 cursor-pointer gap-1.5 px-2.5 text-xs"
            >
              <Sparkles className="size-3 text-amber-500" />
              <span>Align with AI</span>
            </Button>
          )}
        </div>
      )}

      <div className="min-w-0 space-y-2 rounded-2xl border border-border/70 bg-card/80 p-5">
        <label
          htmlFor={`${uid}-content`}
          className="block text-xs font-semibold text-muted-foreground"
        >
          Card Notes &amp; Draft
        </label>
        {canEdit ? (
          <StrategyEditableField
            id={`${uid}-content`}
            multiline
            rows={8}
            ariaLabel={card.title}
            value={card.content ?? ""}
            placeholder={
              card.placeholder ||
              "Click to write notes for this card, or click Ask GIA to draft it together..."
            }
            onCommit={commitContent}
            onDirtyChange={setHasUnsaved}
            onLiveValueChange={(next) => {
              liveContentRef.current = next;
            }}
            className="min-h-[240px] text-base leading-relaxed text-foreground"
          />
        ) : (
          <p className="min-h-[160px] text-base leading-relaxed whitespace-pre-wrap text-foreground/90 [overflow-wrap:anywhere]">
            {(card.content ?? "").trim() || "No notes written yet."}
          </p>
        )}
      </div>

      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <button
            type="button"
            onClick={handleAskClick}
            className="cursor-pointer font-medium text-primary hover:underline"
          >
            Co-write with GIA →
          </button>
          <span className="text-[11px] text-muted-foreground/80">
            Click outside to save · Ctrl+Z to undo
          </span>
        </div>
      )}
    </div>
  );
}

export type StrategySessionPresentViewProps = {
  session: StrategySessionDoc;
  slides?: readonly StrategySlide[];
  slideIndex: number;
  canEdit: boolean;
  saveState: StrategySaveState;
  playbookLinkByCardId: ReadonlyMap<string, SessionPlaybookCardLink>;
  conflictsByCardId: ReadonlyMap<string, ProfileAlignmentConflict[]>;
  onUpdateMetadata: (patch: {
    title?: string;
    reportSubtitle?: string;
  }) => Promise<boolean>;
  onSaveCard: (cardId: string, content: string) => Promise<boolean>;
  onSelectSlide: (idx: number) => void;
  onAskCardAi: (card: StrategySessionCard) => void;
  onAskAlignCard?: (
    card: StrategySessionCard,
    conflicts: readonly ProfileAlignmentConflict[],
  ) => void;
};

export function StrategySessionPresentView({
  session,
  slides: providedSlides,
  slideIndex,
  canEdit,
  saveState,
  playbookLinkByCardId,
  conflictsByCardId,
  onUpdateMetadata,
  onSaveCard,
  onSelectSlide,
  onAskCardAi,
  onAskAlignCard,
}: StrategySessionPresentViewProps) {
  const slides = providedSlides ?? buildStrategySlides(session.groups);
  const safeIdx = Math.max(0, Math.min(slides.length - 1, slideIndex));
  const current = slides[safeIdx] ?? slides[0];

  if (!current || current.kind === "overview") {
    return (
      <OverviewPresentSlide
        session={session}
        slides={slides}
        canEdit={canEdit}
        saveState={saveState}
        playbookLinkByCardId={playbookLinkByCardId}
        conflictsByCardId={conflictsByCardId}
        onUpdateMetadata={onUpdateMetadata}
        onSelectSlide={onSelectSlide}
      />
    );
  }

  return (
    <CardPresentSlide
      key={current.card.cardId}
      sessionSynced={session.status === "synced"}
      groupHeading={current.groupHeading}
      numberLabel={current.numberLabel}
      card={current.card}
      canEdit={canEdit}
      saveState={saveState}
      playbookLink={playbookLinkByCardId.get(current.card.cardId)}
      cardConflicts={conflictsByCardId.get(current.card.cardId)}
      onSaveCard={onSaveCard}
      onAskCardAi={onAskCardAi}
      onAskAlignCard={onAskAlignCard}
    />
  );
}
