import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  CalendarClock,
  Compass,
  FileDown,
  Link2,
  MoreHorizontal,
  Presentation,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  CYCLE_STAGE_LABELS,
  SCHEDULE_LABELS,
  computeSessionProgress,
  detectFocusMismatchInGroups,
  type StrategySessionCard,
  type StrategySessionGroup,
  type StrategySessionSchedule,
} from "@/convex/lib/strategy_sessions.ts";
import { PresentationOverlayShell } from "@/components/presentation-chrome.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  enterBrowserFullscreen,
  isEditableTarget,
} from "@/lib/presentation-sync.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { StrategyActivationDialog } from "./strategy-activation-dialog.tsx";
import { StrategySessionExportDialog } from "./strategy-session-export-dialog.tsx";
import {
  StrategyEditableField,
  StrategySessionPresentView,
  type StrategySaveState,
  type StrategySlide,
} from "./strategy-session-present-view.tsx";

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
import type { DocumentMetadataPatch } from "../shared/editable-document-header.tsx";
import type {
  ProfileAlignmentConflict,
  SessionActivationPreview,
  SessionPlaybookCardLink,
  StrategyCustomerType,
  StrategySessionDoc,
} from "./strategy-types.ts";

const PLAN_OVERVIEW_ID = "__plan_overview__";

const SCHEDULE_OPTIONS: readonly StrategySessionSchedule[] = [
  "manual",
  "weekly",
  "monthly",
  "quarterly",
];

const RAIL_CARD_BASE =
  "flex w-full min-w-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const RAIL_CARD_ACTIVE =
  "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15";
const RAIL_CARD_INACTIVE =
  "border-border/40 bg-card/50 text-foreground/90 hover:bg-accent/50";

type IndexedPlanCard = {
  card: StrategySessionCard;
  groupHeading: string;
  numberLabel: string;
};

function PlanOverviewCanvas({
  session,
  customerType,
  canEdit,
  undoEnabled,
  saveState,
  activationPreview,
  indexedCards,
  updatingSchedule,
  adaptingFocus,
  focusMismatch,
  onUpdateMetadata,
  onUpdateSchedule,
  onAdaptFocus,
  onJumpToCard,
  onDirtyChange,
}: {
  session: StrategySessionDoc;
  customerType: StrategyCustomerType;
  canEdit: boolean;
  undoEnabled: boolean;
  saveState: StrategySaveState;
  activationPreview?: SessionActivationPreview | null;
  indexedCards: readonly IndexedPlanCard[];
  updatingSchedule: boolean;
  adaptingFocus: boolean;
  focusMismatch: ReturnType<typeof detectFocusMismatchInGroups>;
  onUpdateMetadata: (patch: DocumentMetadataPatch) => Promise<boolean>;
  onUpdateSchedule: (next: StrategySessionSchedule) => Promise<void>;
  onAdaptFocus?: () => Promise<void>;
  onJumpToCard: (cardId: string) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const uid = useId();
  const progress = computeSessionProgress(session.groups);
  const stageLabel = CYCLE_STAGE_LABELS[session.cycleStage];
  const currentSchedule: StrategySessionSchedule = session.schedule ?? "manual";
  const isSynced = session.status === "synced";
  const focusShortLabel = customerType === "b2b" ? "B2B" : "B2C";
  const conflictingLabel =
    focusMismatch.conflictingSegment === "b2c"
      ? "B2C / consumer"
      : "B2B / business";

  const emptyCards = indexedCards.filter(
    (entry) => (entry.card.content ?? "").trim().length === 0,
  );
  const linkedCount = activationPreview?.counts.linkedCards ?? 0;

  const applyField = useCallback(
    (field: "title" | "reportSubtitle", value: string) => {
      void onUpdateMetadata({ [field]: value });
    },
    [onUpdateMetadata],
  );
  const { recordChange } = useStrategyUndoRedo<"title" | "reportSubtitle">(
    applyField,
    undoEnabled,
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

  const statusHint =
    saveState === "saving"
      ? "Saving..."
      : saveState === "saved"
        ? "Saved"
        : "Click outside to save · Ctrl+Z to undo";

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Header matching Campaigns Master Brief */}
      <div className="space-y-3 border-b border-border/60 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-card/60 text-primary">
              <Compass className="size-4" />
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {stageLabel} · {SCHEDULE_LABELS[currentSchedule]}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {canEdit && (
              <span className="hidden text-[11px] text-muted-foreground/80 @[420px]:inline">
                {statusHint}
              </span>
            )}
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3 text-xs">
              <span
                className={cn(
                  "size-2 rounded-full",
                  isSynced
                    ? "bg-emerald-500"
                    : progress.filled > 0
                      ? "bg-amber-500"
                      : "bg-muted-foreground/45",
                )}
              />
              <span>{isSynced ? "Active" : "Draft"}</span>
            </span>
          </div>
        </div>

        <div className="min-w-0">
          {canEdit ? (
            <StrategyEditableField
              multiline
              submitOnEnter
              rejectEmpty
              rows={1}
              maxLength={120}
              ariaLabel="Strategy plan title"
              value={session.title}
              onCommit={(next, prev) => commitField("title", next, prev)}
              onDirtyChange={onDirtyChange}
              className="resize-none text-xl leading-snug font-semibold tracking-tight text-foreground"
            />
          ) : (
            <h1 className="text-xl leading-snug font-semibold tracking-tight text-foreground [overflow-wrap:anywhere]">
              {session.title}
            </h1>
          )}
        </div>
      </div>

      {/* Optional Calm Focus-Mismatch Notice */}
      {focusMismatch.hasMismatch && canEdit && onAdaptFocus && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/60 px-3.5 py-2.5 text-xs shadow-[inset_2.5px_0_0_#f59e0b]"
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-medium text-foreground">
              Card instructions still mention {conflictingLabel} wording
            </p>
            <p className="text-muted-foreground">
              Your Settings focus is{" "}
              <strong className="font-medium text-foreground">
                {focusShortLabel} only
              </strong>
              . Refresh{" "}
              {focusMismatch.affectedCardCount === 1
                ? "this card's instructions"
                : `${focusMismatch.affectedCardCount} cards' instructions`}{" "}
              without touching your written notes.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={adaptingFocus}
            onClick={() => void onAdaptFocus()}
            className="h-7 shrink-0 cursor-pointer gap-1.5 px-2.5 text-xs"
          >
            {adaptingFocus ? (
              <Spinner className="size-3.5" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            <span>Adapt for {focusShortLabel}</span>
          </Button>
        </div>
      )}

      {/* Optional Calm Brand Memory Link Summary */}
      {activationPreview && linkedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-card/40 px-3.5 py-2.5 text-xs">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Link2 className="size-3.5 shrink-0 text-primary" />
            <p className="min-w-0 text-muted-foreground [overflow-wrap:anywhere]">
              {isSynced
                ? "Synced to Brand Memory"
                : "Draft — updates Brand Memory when marked Active"}
            </p>
          </div>
          <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
            {linkedCount} linked {linkedCount === 1 ? "card" : "cards"}
          </span>
        </div>
      )}

      {/* Calm Horizontal Divider Rows */}
      <div className="divide-y divide-border/60 text-xs">
        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[130px_1fr] @[420px]:gap-4">
          <label
            htmlFor={`${uid}-description`}
            className="pt-1.5 text-muted-foreground"
          >
            Description
          </label>
          {canEdit ? (
            <StrategyEditableField
              id={`${uid}-description`}
              multiline
              rows={2}
              maxLength={320}
              ariaLabel="Plan description"
              value={session.reportSubtitle ?? ""}
              placeholder="Add a short description for readers and PDF exports..."
              onCommit={(next, prev) =>
                commitField("reportSubtitle", next, prev)
              }
              onDirtyChange={onDirtyChange}
              className="rounded-xl px-2.5 py-1.5 -mx-2.5 text-xs leading-relaxed text-foreground hover:bg-muted/35 focus:border-border/70 focus:bg-muted/30"
            />
          ) : (
            <p className="py-1.5 leading-relaxed text-foreground/90 [overflow-wrap:anywhere]">
              {session.reportSubtitle?.trim() || "No description added yet."}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[130px_1fr] @[420px]:gap-4">
          <span className="text-muted-foreground">Working Summary</span>
          <p className="leading-relaxed text-foreground/90 [overflow-wrap:anywhere]">
            {session.summary?.trim() || "No summary provided."}
          </p>
        </div>

        {session.rationale?.trim() && (
          <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[130px_1fr] @[420px]:gap-4">
            <span className="text-muted-foreground">Why This Matters</span>
            <p className="leading-relaxed text-foreground/90 [overflow-wrap:anywhere]">
              {session.rationale.trim()}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[130px_1fr] @[420px]:gap-4">
          <span className="text-muted-foreground">Progress</span>
          <div className="min-w-0 space-y-2.5">
            <p className="font-medium text-foreground tabular-nums">
              {progress.filled} of {progress.total} cards filled
            </p>
            {emptyCards.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">
                  Jump straight to an empty card:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {emptyCards.map((entry) => (
                    <button
                      key={entry.card.cardId}
                      type="button"
                      onClick={() => onJumpToCard(entry.card.cardId)}
                      className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-border/60 bg-card/60 px-2 py-1 text-[11px] text-foreground/90 transition-colors hover:border-primary/50 hover:bg-accent/50"
                    >
                      <span className="shrink-0 text-[10px] font-semibold text-muted-foreground tabular-nums">
                        {entry.numberLabel}
                      </span>
                      <span className="truncate">{entry.card.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                All cards filled — ready to activate or present.
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[130px_1fr] @[420px]:gap-4">
          <span className="text-muted-foreground">Brand Memory</span>
          <div className="space-y-1 text-foreground/90">
            <p className="leading-relaxed">
              {isSynced
                ? "Synced to Brand Memory and active in Company Vault so your AI team can reference it."
                : "Draft — updates Brand Memory when marked Active in the top bar."}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {linkedCount === 0
                ? "No linked Brand Memory cards."
                : `${linkedCount} linked Brand Memory ${linkedCount === 1 ? "card" : "cards"}.`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 items-center gap-2 py-3.5 @[420px]:grid-cols-[130px_1fr] @[420px]:gap-4">
          <label
            htmlFor={`${uid}-cadence`}
            className="text-muted-foreground"
          >
            Cadence
          </label>
          <div className="flex items-center gap-2">
            <Select
              value={currentSchedule}
              disabled={!canEdit || updatingSchedule}
              onValueChange={(val) =>
                void onUpdateSchedule(val as StrategySessionSchedule)
              }
            >
              <SelectTrigger
                id={`${uid}-cadence`}
                aria-label="Plan recurring cadence"
                className="h-8 w-44 rounded-lg border-border/70 bg-card/60 text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SCHEDULE_OPTIONS.map((opt) => (
                  <SelectItem key={opt} value={opt} className="text-xs">
                    {SCHEDULE_LABELS[opt]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {updatingSchedule && <Spinner className="size-3.5 text-primary" />}
          </div>
        </div>
      </div>
    </div>
  );
}

function PlanCardCanvas({
  card,
  groupHeading,
  numberLabel,
  sessionSynced,
  canEdit,
  undoEnabled,
  saveState,
  playbookLink,
  cardConflicts,
  onSaveCard,
  onAskCardAi,
  onAskAlignCard,
  onDirtyChange,
}: {
  card: StrategySessionCard;
  groupHeading: string;
  numberLabel: string;
  sessionSynced: boolean;
  canEdit: boolean;
  undoEnabled: boolean;
  saveState: StrategySaveState;
  playbookLink?: SessionPlaybookCardLink;
  cardConflicts?: readonly ProfileAlignmentConflict[];
  onSaveCard: (cardId: string, content: string) => Promise<boolean>;
  onAskCardAi: (card: StrategySessionCard) => void;
  onAskAlignCard?: (
    card: StrategySessionCard,
    conflicts: readonly ProfileAlignmentConflict[],
  ) => void;
  onDirtyChange: (dirty: boolean) => void;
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
  const { recordChange } = useStrategyUndoRedo<"content">(
    applyField,
    undoEnabled,
  );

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

  const handleDirtyChange = useCallback(
    (dirty: boolean) => {
      setHasUnsaved(dirty);
      onDirtyChange(dirty);
    },
    [onDirtyChange],
  );

  const hasContent = (card.content ?? "").trim().length > 0;
  const hasConflicts = Boolean(cardConflicts && cardConflicts.length > 0);
  const status = getStrategyCardStatusMeta({
    card,
    sessionSynced,
    hasConflicts,
  });

  const handleAskClick = () => {
    onAskCardAi({ ...card, content: liveContentRef.current });
  };

  const helperText =
    saveState === "saving"
      ? "Saving..."
      : hasUnsaved
        ? "Click outside to save · Ctrl+Z to undo"
        : saveState === "saved"
          ? "Saved · Ctrl+Z to undo"
          : "Click outside to save · Ctrl+Z to undo";

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-sm font-semibold text-foreground tabular-nums">
            {numberLabel}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-lg leading-snug font-semibold tracking-tight text-foreground [overflow-wrap:anywhere]">
              {card.title}
            </h2>
            <p className="text-xs text-muted-foreground">{groupHeading}</p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3 text-xs">
            <span className={cn("size-2 rounded-full", status.dotClass)} />
            <span>{status.label}</span>
          </span>

          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {canEdit && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAskClick}
                className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
              >
                <Sparkles className="size-3 text-primary" />
                <span>Ask GIA</span>
              </Button>
            )}

            {hasConflicts && cardConflicts && canEdit && onAskAlignCard && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onAskAlignCard(card, cardConflicts)}
                className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
              >
                <Sparkles className="size-3 text-amber-500" />
                <span>Align with AI</span>
              </Button>
            )}

            {playbookLink && (
              <span
                title={`Brand Memory link: ${playbookLink.foundationCardTitle}`}
                className="inline-flex h-7 max-w-[200px] items-center gap-1 rounded-full border border-border/70 bg-card/50 px-2.5 text-[11px] text-muted-foreground"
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
        </div>
      </div>

      {/* Card Conflict Banner */}
      {hasConflicts && cardConflicts && (
        <div className="flex flex-wrap items-start gap-2 rounded-xl border border-border/70 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs shadow-[inset_2.5px_0_0_#f59e0b]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <div className="min-w-0 flex-1 space-y-1">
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
      )}

      {/* Card Purpose Hint */}
      {card.hint?.trim() && (
        <p className="text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
          {card.hint}
        </p>
      )}

      {/* Main Editable Block — Frameless Calm Surface */}
      <div className="min-w-0">
        {canEdit ? (
          <StrategyEditableField
            id={`${uid}-card-content`}
            multiline
            rows={8}
            ariaLabel={card.title}
            value={card.content ?? ""}
            placeholder={
              card.placeholder ||
              "Click to write notes for this card, or click Ask GIA to draft it together..."
            }
            onCommit={commitContent}
            onDirtyChange={handleDirtyChange}
            onLiveValueChange={(next) => {
              liveContentRef.current = next;
            }}
            className={cn(
              "min-h-[220px] rounded-xl border px-3.5 py-3 -mx-0 text-sm leading-relaxed text-foreground hover:bg-muted/35 focus:border-border/70 focus:bg-muted/30",
              hasContent
                ? "border-transparent bg-transparent"
                : "border-dashed border-border/60 bg-card/30",
            )}
          />
        ) : (
          <p className="min-h-[140px] text-sm leading-relaxed whitespace-pre-wrap text-foreground/90 [overflow-wrap:anywhere]">
            {hasContent ? card.content : "No notes written yet."}
          </p>
        )}
      </div>

      {/* Bottom Helper Row */}
      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3 text-xs text-muted-foreground">
          <button
            type="button"
            onClick={handleAskClick}
            className="cursor-pointer font-medium text-primary hover:underline"
          >
            Co-write with GIA →
          </button>
          <span className="text-[11px] text-muted-foreground/80">
            {helperText}
          </span>
        </div>
      )}
    </div>
  );
}

export type StrategySessionCanvasProps = {
  workspaceId: Id<"workspaces">;
  workspaceName: string;
  customerType: StrategyCustomerType;
  session: StrategySessionDoc;
  activationPreview?: SessionActivationPreview | null;
  canEdit: boolean;
  onBackToLauncher: () => void;
  onSaveCard: (cardId: string, content: string) => Promise<void>;
  onUpdateMetadata?: (patch: DocumentMetadataPatch) => Promise<void>;
  onSetSessionSynced: (synced: boolean) => Promise<void>;
  onUpdateSchedule: (schedule: StrategySessionSchedule) => Promise<void>;
  onSaveAsTemplate: (
    title?: string,
    schedule?: StrategySessionSchedule,
  ) => Promise<void>;
  onAdaptToCustomerFocus?: () => Promise<{
    customerType: StrategyCustomerType;
    updatedCardCount: number;
    removedCardCount: number;
    updatedSavedTemplate: boolean;
  }>;
  onAskCardAi: (card: StrategySessionCard) => void;
  onAskAlignCard?: (
    card: StrategySessionCard,
    conflicts: readonly ProfileAlignmentConflict[],
  ) => void;
  onAskAlignPlanConflicts?: (conflicts: ProfileAlignmentConflict[]) => void;
  onLaunchCampaign?: () => Promise<void>;
  presenting: boolean;
  onPresentingChange: (next: boolean) => void;
  presentationChatPanel?: React.ReactNode;
};

export function StrategySessionCanvas({
  workspaceId,
  workspaceName,
  customerType,
  session,
  activationPreview,
  canEdit,
  onBackToLauncher,
  onSaveCard,
  onUpdateMetadata,
  onSetSessionSynced,
  onUpdateSchedule,
  onSaveAsTemplate,
  onAdaptToCustomerFocus,
  onAskCardAi,
  onAskAlignCard,
  onAskAlignPlanConflicts,
  onLaunchCampaign,
  presenting,
  onPresentingChange,
  presentationChatPanel,
}: StrategySessionCanvasProps) {
  const [selectedId, setSelectedId] = useState<string>(PLAN_OVERVIEW_ID);
  const [presentSlideIndex, setPresentSlideIndex] = useState(0);
  const [saveState, setSaveState] = useState<StrategySaveState>("idle");
  const [hasUnsavedDraft, setHasUnsavedDraft] = useState(false);

  const [togglingSync, setTogglingSync] = useState(false);
  const [launchingCampaign, setLaunchingCampaign] = useState(false);
  const [activationDialogOpen, setActivationDialogOpen] = useState(false);
  const [updatingSchedule, setUpdatingSchedule] = useState(false);
  const [adaptingFocus, setAdaptingFocus] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [templateTitle, setTemplateTitle] = useState(session.title);
  const [templateSchedule, setTemplateSchedule] =
    useState<StrategySessionSchedule>(session.schedule ?? "manual");
  const [savingTemplate, setSavingTemplate] = useState(false);

  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const flashSaved = useCallback(() => {
    setSaveState("saved");
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setSaveState("idle");
      savedTimerRef.current = null;
    }, 2000);
  }, []);

  const handlePersistCard = useCallback(
    async (cardId: string, content: string): Promise<boolean> => {
      if (!canEdit) return false;
      setSaveState("saving");
      try {
        await onSaveCard(cardId, content);
        flashSaved();
        return true;
      } catch (error) {
        setSaveState("idle");
        toast.error(getErrorMessage(error, "Could not save card changes."));
        return false;
      }
    },
    [canEdit, flashSaved, onSaveCard],
  );

  const handlePersistMetadata = useCallback(
    async (patch: DocumentMetadataPatch): Promise<boolean> => {
      if (!canEdit || !onUpdateMetadata) return false;
      setSaveState("saving");
      try {
        await onUpdateMetadata(patch);
        flashSaved();
        return true;
      } catch (error) {
        setSaveState("idle");
        toast.error(getErrorMessage(error, "Could not save plan details."));
        return false;
      }
    },
    [canEdit, flashSaved, onUpdateMetadata],
  );

  const progress = useMemo(
    () => computeSessionProgress(session.groups),
    [session.groups],
  );
  const focusMismatch = useMemo(
    () => detectFocusMismatchInGroups(session.groups, customerType),
    [session.groups, customerType],
  );
  const slides = useMemo(
    () => buildStrategySlides(session.groups),
    [session.groups],
  );

  const { indexedCards, cardById, numberByCardId } = useMemo(() => {
    const list: IndexedPlanCard[] = [];
    const byId = new Map<string, IndexedPlanCard>();
    const nums = new Map<string, string>();
    let counter = 0;
    for (const group of session.groups) {
      for (const card of group.cards) {
        counter += 1;
        const numberLabel = String(counter).padStart(2, "0");
        const entry: IndexedPlanCard = {
          card,
          groupHeading: group.heading,
          numberLabel,
        };
        list.push(entry);
        byId.set(card.cardId, entry);
        nums.set(card.cardId, numberLabel);
      }
    }
    return { indexedCards: list, cardById: byId, numberByCardId: nums };
  }, [session.groups]);

  const playbookLinkByCardId = useMemo(() => {
    const map = new Map<string, SessionPlaybookCardLink>();
    for (const link of activationPreview?.playbookLinks ?? []) {
      map.set(link.cardId, link);
    }
    return map;
  }, [activationPreview]);

  const conflictsByCardId = useMemo(() => {
    const map = new Map<string, ProfileAlignmentConflict[]>();
    for (const conflict of activationPreview?.conflicts ?? []) {
      if (!conflict.cardId || conflict.field === "card_hint") continue;
      const list = map.get(conflict.cardId) ?? [];
      list.push(conflict);
      map.set(conflict.cardId, list);
    }
    return map;
  }, [activationPreview]);

  const effectiveSelectedId =
    selectedId === PLAN_OVERVIEW_ID || cardById.has(selectedId)
      ? selectedId
      : PLAN_OVERVIEW_ID;
  const selectedEntry =
    effectiveSelectedId !== PLAN_OVERVIEW_ID
      ? cardById.get(effectiveSelectedId) ?? null
      : null;

  const isSessionSynced = session.status === "synced";
  const currentSchedule: StrategySessionSchedule = session.schedule ?? "manual";
  const stageLabel = CYCLE_STAGE_LABELS[session.cycleStage];
  const focusShortLabel = customerType === "b2b" ? "B2B" : "B2C";

  const overviewDotClass = isSessionSynced
    ? "bg-emerald-500"
    : progress.filled > 0
      ? "bg-amber-500"
      : "bg-muted-foreground/45";

  const executeSetSessionSynced = useCallback(
    async (nextSynced: boolean) => {
      if (!canEdit || togglingSync) return;
      setTogglingSync(true);
      try {
        await onSetSessionSynced(nextSynced);
        if (nextSynced) {
          setActivationDialogOpen(false);
        }
      } catch (error) {
        toast.error(
          getErrorMessage(error, "Could not update plan status."),
        );
      } finally {
        setTogglingSync(false);
      }
    },
    [canEdit, onSetSessionSynced, togglingSync],
  );

  const handleToggleStatus = useCallback(async () => {
    if (!canEdit || togglingSync) return;
    if (!isSessionSynced) {
      if (progress.filled === 0) {
        toast.info("Write at least one note before marking this plan Active.");
        return;
      }
      setActivationDialogOpen(true);
      return;
    }
    await executeSetSessionSynced(false);
  }, [canEdit, executeSetSessionSynced, isSessionSynced, progress.filled, togglingSync]);

  const handleScheduleChange = async (next: StrategySessionSchedule) => {
    if (!canEdit || updatingSchedule || next === currentSchedule) return;
    setUpdatingSchedule(true);
    try {
      await onUpdateSchedule(next);
      toast.success(`Cadence updated to ${SCHEDULE_LABELS[next]}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update cadence."));
    } finally {
      setUpdatingSchedule(false);
    }
  };

  const handleOpenSaveDialog = () => {
    setTemplateTitle(session.title);
    setTemplateSchedule(currentSchedule);
    setSaveDialogOpen(true);
  };

  const handleConfirmSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || savingTemplate) return;
    setSavingTemplate(true);
    try {
      const cleanTitle = templateTitle.trim() || session.title;
      await onSaveAsTemplate(cleanTitle, templateSchedule);
      toast.success(`Saved "${cleanTitle}" as a reusable Strategy Framework`);
      setSaveDialogOpen(false);
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Could not save this plan as a framework."),
      );
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleAdaptFocus = async () => {
    if (!onAdaptToCustomerFocus || adaptingFocus || !canEdit) return;
    setAdaptingFocus(true);
    try {
      const res = await onAdaptToCustomerFocus();
      const targetLabel = res.customerType === "b2b" ? "B2B only" : "B2C only";
      if (res.updatedSavedTemplate) {
        toast.success(
          `Adapted card instructions for ${targetLabel} and refreshed your saved framework.`,
        );
      } else {
        toast.success(`Adapted card instructions for ${targetLabel}.`);
      }
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Could not adapt card instructions right now."),
      );
    } finally {
      setAdaptingFocus(false);
    }
  };

  const handleStartPresent = () => {
    if (effectiveSelectedId === PLAN_OVERVIEW_ID) {
      setPresentSlideIndex(0);
    } else {
      const idx = slides.findIndex(
        (s) => s.kind === "card" && s.card.cardId === effectiveSelectedId,
      );
      setPresentSlideIndex(idx >= 0 ? idx : 0);
    }
    void enterBrowserFullscreen();
    onPresentingChange(true);
  };

  const handleLaunchCampaign = useCallback(async () => {
    if (!onLaunchCampaign || launchingCampaign || !canEdit) return;
    setLaunchingCampaign(true);
    try {
      await onLaunchCampaign();
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Could not start a campaign from this plan."),
      );
    } finally {
      setLaunchingCampaign(false);
    }
  }, [canEdit, launchingCampaign, onLaunchCampaign]);

  const topBarSaveLabel =
    saveState === "saving"
      ? "Saving..."
      : hasUnsavedDraft
        ? "Click outside to save"
        : "Saved";

  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden">
      {/* 1. Calm Single SubTopBar (matching Campaigns Editor) */}
      <div className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-background px-3 py-1.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBackToLauncher}
            className="h-7 shrink-0 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            <span>Strategy Room</span>
          </Button>

          <button
            type="button"
            onClick={() => void handleToggleStatus()}
            disabled={!canEdit || togglingSync}
            title={
              isSessionSynced
                ? "Active in Company Vault. Click to switch back to Draft."
                : "Draft plan. Click to review and mark Active in Company Vault."
            }
            className="flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border bg-card px-2 text-[11px] transition-colors hover:bg-muted disabled:cursor-default disabled:opacity-70"
          >
            <span
              className={cn(
                "size-2 rounded-full",
                isSessionSynced ? "bg-emerald-500" : "bg-amber-500",
              )}
            />
            <span>
              {togglingSync
                ? "Updating…"
                : isSessionSynced
                  ? "Active"
                  : "Draft"}
            </span>
          </button>

          {canEdit && (
            <span
              className={cn(
                "text-[11px] text-muted-foreground",
                saveState === "saving" || hasUnsavedDraft
                  ? "inline"
                  : "hidden @[640px]:inline",
              )}
            >
              {topBarSaveLabel}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {session.cycleStage === "strategy" && onLaunchCampaign && canEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={launchingCampaign}
              onClick={() => void handleLaunchCampaign()}
              className="h-7 shrink-0 cursor-pointer gap-1.5 border-border/80 bg-card/80 px-2.5 text-xs font-medium text-foreground hover:bg-accent"
              title="Start a campaign pre-filled with this plan"
            >
              {launchingCampaign ? (
                <>
                  <Spinner className="size-3.5" />
                  <span>Starting…</span>
                </>
              ) : (
                <>
                  <span>Start a Campaign</span>
                  <ArrowRight className="size-3.5" />
                </>
              )}
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleStartPresent}
            className="h-7 shrink-0 cursor-pointer gap-1.5 px-2.5 text-xs"
            title="Present this strategy plan slide by slide"
          >
            <Presentation className="size-3.5 text-primary" />
            <span>Present</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setExportDialogOpen(true)}
            className="h-7 shrink-0 cursor-pointer gap-1.5 px-2.5 text-xs"
          >
            <FileDown className="size-3.5" />
            <span>Export</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 cursor-pointer"
                aria-label="More plan actions"
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {canEdit && (
                <DropdownMenuItem
                  onSelect={handleOpenSaveDialog}
                  className="cursor-pointer gap-2 text-xs"
                >
                  <BookmarkPlus className="size-3.5" />
                  <span>Save as Framework</span>
                </DropdownMenuItem>
              )}

              <DropdownMenuSub>
                <DropdownMenuSubTrigger
                  disabled={!canEdit || updatingSchedule}
                  className="cursor-pointer gap-2 text-xs"
                >
                  <CalendarClock className="size-3.5" />
                  <span>Cadence: {SCHEDULE_LABELS[currentSchedule]}</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-40">
                  <DropdownMenuRadioGroup
                    value={currentSchedule}
                    onValueChange={(val) =>
                      void handleScheduleChange(val as StrategySessionSchedule)
                    }
                  >
                    {SCHEDULE_OPTIONS.map((opt) => (
                      <DropdownMenuRadioItem
                        key={opt}
                        value={opt}
                        className="cursor-pointer text-xs"
                      >
                        {SCHEDULE_LABELS[opt]}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              {focusMismatch.hasMismatch && canEdit && onAdaptToCustomerFocus && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={adaptingFocus}
                    onSelect={() => void handleAdaptFocus()}
                    className="cursor-pointer gap-2 text-xs"
                  >
                    <RefreshCw className="size-3.5" />
                    <span>Adapt for {focusShortLabel}</span>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* 2. Two-Column Split */}
      <div className="flex min-h-0 flex-1 flex-col @[480px]:flex-row">
        {/* Shaded Left Rail */}
        <aside
          aria-label="Strategy Plan"
          className="flex max-h-72 w-full shrink-0 flex-col gap-3 overflow-y-auto border-b bg-muted/15 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[680px]:w-[336px] @[880px]:w-[352px] @[480px]:border-r @[480px]:border-b-0"
        >
          {/* Pinned Top Card: Plan Overview */}
          <div className="space-y-1.5">
            <p className="px-1.5 text-[11px] font-semibold text-muted-foreground">
              Strategy Plan
            </p>
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setHasUnsavedDraft(false);
                setSelectedId(PLAN_OVERVIEW_ID);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setHasUnsavedDraft(false);
                  setSelectedId(PLAN_OVERVIEW_ID);
                }
              }}
              className={cn(
                RAIL_CARD_BASE,
                effectiveSelectedId === PLAN_OVERVIEW_ID
                  ? RAIL_CARD_ACTIVE
                  : RAIL_CARD_INACTIVE,
              )}
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                  <Compass className="size-3.5" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-xs font-semibold text-foreground">
                      Plan Overview
                    </span>
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        overviewDotClass,
                      )}
                      title={isSessionSynced ? "Active" : "Draft"}
                    />
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {progress.filled}/{progress.total} filled · {stageLabel}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Grouped Plan Cards */}
          <div className="space-y-2 border-t pt-2.5">
            <div className="flex items-center justify-between px-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground">
                Plan Cards
              </span>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {progress.filled}/{progress.total} filled
              </span>
            </div>

            <div className="space-y-3">
              {session.groups.map((group, groupIdx) => (
                <div
                  key={`${group.heading}-${groupIdx}`}
                  className="space-y-1"
                >
                  <p className="px-1.5 text-xs font-semibold text-foreground">
                    {group.heading}
                  </p>
                  <div className="space-y-1">
                    {group.cards.map((card) => {
                      const isActive = card.cardId === effectiveSelectedId;
                      const numLabel = numberByCardId.get(card.cardId) ?? "01";
                      const cardConflicts = conflictsByCardId.get(card.cardId);
                      const status = getStrategyCardStatusMeta({
                        card,
                        sessionSynced: isSessionSynced,
                        hasConflicts: Boolean(
                          cardConflicts && cardConflicts.length > 0,
                        ),
                      });

                      return (
                        <div
                          key={card.cardId}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setHasUnsavedDraft(false);
                            setSelectedId(card.cardId);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setHasUnsavedDraft(false);
                              setSelectedId(card.cardId);
                            }
                          }}
                          className={cn(
                            RAIL_CARD_BASE,
                            isActive ? RAIL_CARD_ACTIVE : RAIL_CARD_INACTIVE,
                          )}
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-[11px] font-semibold text-foreground tabular-nums">
                              {numLabel}
                            </div>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="truncate text-xs font-semibold text-foreground">
                                  {card.title}
                                </span>
                                <span
                                  className={cn(
                                    "size-2 shrink-0 rounded-full",
                                    status.dotClass,
                                  )}
                                  title={status.label}
                                />
                              </div>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {status.label}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Calm Dark Right Canvas */}
        <main className="@container min-w-0 flex-1 overflow-y-auto bg-background p-5 sm:p-8">
          {effectiveSelectedId === PLAN_OVERVIEW_ID || !selectedEntry ? (
            <PlanOverviewCanvas
              key={`overview:${session._id}`}
              session={session}
              customerType={customerType}
              canEdit={canEdit}
              undoEnabled={!presenting}
              saveState={saveState}
              activationPreview={activationPreview}
              indexedCards={indexedCards}
              updatingSchedule={updatingSchedule}
              adaptingFocus={adaptingFocus}
              focusMismatch={focusMismatch}
              onUpdateMetadata={handlePersistMetadata}
              onUpdateSchedule={handleScheduleChange}
              onAdaptFocus={onAdaptToCustomerFocus ? handleAdaptFocus : undefined}
              onJumpToCard={(cardId) => {
                setHasUnsavedDraft(false);
                setSelectedId(cardId);
              }}
              onDirtyChange={setHasUnsavedDraft}
            />
          ) : (
            <PlanCardCanvas
              key={selectedEntry.card.cardId}
              card={selectedEntry.card}
              groupHeading={selectedEntry.groupHeading}
              numberLabel={selectedEntry.numberLabel}
              sessionSynced={isSessionSynced}
              canEdit={canEdit}
              undoEnabled={!presenting}
              saveState={saveState}
              playbookLink={playbookLinkByCardId.get(selectedEntry.card.cardId)}
              cardConflicts={conflictsByCardId.get(selectedEntry.card.cardId)}
              onSaveCard={handlePersistCard}
              onAskCardAi={onAskCardAi}
              onAskAlignCard={onAskAlignCard}
              onDirtyChange={setHasUnsavedDraft}
            />
          )}
        </main>
      </div>

      {/* Pre-Activation Alignment & Brand Memory Sync Review Dialog */}
      <StrategyActivationDialog
        open={activationDialogOpen}
        onOpenChange={setActivationDialogOpen}
        sessionTitle={session.title}
        preview={activationPreview}
        activating={togglingSync}
        onConfirmActivate={() => executeSetSessionSynced(true)}
        onAskAiToAlign={onAskAlignPlanConflicts}
      />

      {/* Save as Framework Dialog */}
      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Save as Strategy Framework</DialogTitle>
            <DialogDescription>
              Pin this structure to your Strategy Room so your team can run it
              again in one click anytime.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleConfirmSaveTemplate(e)}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="save-template-title">Framework name</Label>
              <Input
                id="save-template-title"
                value={templateTitle}
                onChange={(e) => setTemplateTitle(e.target.value)}
                placeholder="e.g., Monthly Pricing Review"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="save-template-schedule">Recurring cadence</Label>
              <Select
                value={templateSchedule}
                onValueChange={(val) =>
                  setTemplateSchedule(val as StrategySessionSchedule)
                }
              >
                <SelectTrigger
                  id="save-template-schedule"
                  className="w-full min-w-0 text-sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCHEDULE_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {SCHEDULE_LABELS[opt]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={savingTemplate}
                onClick={() => setSaveDialogOpen(false)}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingTemplate}
                className="cursor-pointer gap-1.5"
              >
                {savingTemplate && <Spinner className="size-3.5" />}
                <span>Save Framework</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modern Consulting Executive PDF Export Preview Modal */}
      <StrategySessionExportDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        customerType={customerType}
        session={session}
        canEdit={canEdit}
        onUpdateMetadata={onUpdateMetadata}
      />

      {/* Full-Screen Slide-by-Slide Editable Present Mode */}
      <PresentationOverlayShell
        open={presenting}
        onExit={() => onPresentingChange(false)}
        stageId={session.title}
        chatPanel={presentationChatPanel}
        slideCount={slides.length}
        slideIndex={presentSlideIndex}
        onChangeSlideIndex={setPresentSlideIndex}
        defaultChatOpen={false}
        onExportPdf={() => {
          onPresentingChange(false);
          setExportDialogOpen(true);
        }}
      >
        <StrategySessionPresentView
          session={session}
          slides={slides}
          slideIndex={presentSlideIndex}
          canEdit={canEdit}
          saveState={saveState}
          playbookLinkByCardId={playbookLinkByCardId}
          conflictsByCardId={conflictsByCardId}
          onUpdateMetadata={handlePersistMetadata}
          onSaveCard={handlePersistCard}
          onSelectSlide={setPresentSlideIndex}
          onAskCardAi={onAskCardAi}
          onAskAlignCard={onAskAlignCard}
        />
      </PresentationOverlayShell>
    </div>
  );
}
