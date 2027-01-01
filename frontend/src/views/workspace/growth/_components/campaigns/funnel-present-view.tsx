import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { FunnelIcon } from "@/components/funnel-icon.tsx";
import type {
  CampaignMasterBrief,
  FunnelMetricsSummary,
} from "@/convex/lib/campaign_funnel.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { isEditableTarget } from "@/lib/presentation-sync.ts";
import { cn } from "@/lib/utils.ts";
import type { EnrichedFunnelCard, EnrichedFunnelStage } from "./funnel-rail.tsx";
import { buildFunnelSlides } from "./funnel-slides.ts";

const PRESENT_FIELD_CLASS =
  "block w-full cursor-text rounded-lg border border-transparent bg-transparent px-2 py-1 -mx-2 outline-none transition-colors placeholder:text-muted-foreground/60 hover:bg-muted/35 focus:border-primary/50 focus:bg-muted/40";

function formatMoney(amount: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `$${Math.round(amount).toLocaleString()}`;
  }
}

type HistoryEntry<T extends string> = {
  field: T;
  prevValue: string;
  nextValue: string;
};

/**
 * Slide-level Undo / Redo stack for saved edits after clicking outside a field.
 * While actively typing inside an input/textarea, native browser Ctrl+Z / Ctrl+Y runs untouched.
 */
function useSlideUndoRedo<T extends string>(
  onApply: (field: T, value: string) => void,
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
    const onKeyDown = (e: KeyboardEvent) => {
      // Inside a focused input/textarea, let the browser's native Ctrl+Z / Ctrl+Y handle edits!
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
  }, []);

  return { recordChange };
}

/**
 * Native uncontrolled input/textarea for Present Mode:
 * - Zero autosave while typing (preserves 100% native browser Ctrl+Z / Ctrl+Y undo stack)
 * - Auto-saves cleanly the moment you click outside (`onBlur`)
 * - Syncs external live updates (from GIA or teammates) whenever not focused
 * - Press Escape while focused to blur & save without exiting full-screen presentation
 */
function PresentEditableInput({
  value,
  ariaLabel,
  placeholder,
  className,
  multiline = false,
  submitOnEnter = false,
  rows = 3,
  id,
  onCommit,
  onDirtyChange,
}: {
  value: string;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  multiline?: boolean;
  submitOnEnter?: boolean;
  rows?: number;
  id?: string;
  onCommit: (nextValue: string, prevValue: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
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
    }
  };

  const handleInput = (nextVal: string) => {
    onDirtyChange?.(nextVal !== committedRef.current);
  };

  const handleBlur = (currentVal: string) => {
    isFocusedRef.current = false;
    onDirtyChange?.(false);
    const prev = committedRef.current;
    if (currentVal !== prev) {
      committedRef.current = currentVal;
      onCommit(currentVal, prev);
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
        defaultValue={value}
        aria-label={ariaLabel}
        placeholder={placeholder}
        onFocus={handleFocus}
        onChange={(e) => handleInput(e.target.value)}
        onBlur={(e) => handleBlur(e.target.value)}
        onKeyDown={handleKeyDown}
        className={cn(
          PRESENT_FIELD_CLASS,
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
      defaultValue={value}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onFocus={handleFocus}
      onChange={(e) => handleInput(e.target.value)}
      onBlur={(e) => handleBlur(e.target.value)}
      onKeyDown={handleKeyDown}
      className={cn(PRESENT_FIELD_CLASS, className)}
    />
  );
}

type MasterSavePatch = {
  name?: string;
  goal?: string;
  audience?: string;
  offer?: string;
  guardrails?: string;
  timeline?: string;
  budget?: string;
  owner?: string;
  dueDate?: string;
};

type CardSavePatch = {
  title?: string;
  goal?: string;
  hook?: string;
  draftBrief?: string;
  cta?: string;
  owner?: string;
  dueDate?: string;
};

function MasterPresentSlide({
  campaignName,
  blueprintLabel,
  utmSlug,
  masterBrief,
  stages,
  metrics,
  viewMode,
  canEdit,
  saveState,
  slides,
  onSaveMaster,
  onSelectSlide,
}: {
  campaignName: string;
  blueprintLabel: string;
  utmSlug: string;
  masterBrief: CampaignMasterBrief;
  stages: EnrichedFunnelStage[];
  metrics: FunnelMetricsSummary;
  viewMode: "build" | "results";
  canEdit: boolean;
  saveState: "saved" | "saving";
  slides: ReturnType<typeof buildFunnelSlides>;
  onSaveMaster?: (patch: MasterSavePatch) => void;
  onSelectSlide: (idx: number) => void;
}) {
  const uid = useId();
  const [hasUnsaved, setHasUnsaved] = useState(false);

  const applyField = useCallback(
    (field: keyof MasterSavePatch, value: string) => {
      onSaveMaster?.({ [field]: value });
    },
    [onSaveMaster],
  );
  const { recordChange } = useSlideUndoRedo<keyof MasterSavePatch>(applyField);

  const commitField = useCallback(
    (field: keyof MasterSavePatch, nextValue: string, prevValue: string) => {
      recordChange(field, prevValue, nextValue);
      onSaveMaster?.({ [field]: nextValue });
    },
    [onSaveMaster, recordChange],
  );

  const statusText =
    saveState === "saving"
      ? "Saving..."
      : hasUnsaved
        ? "Click outside to save · Ctrl+Z to undo"
        : "Click any card to edit";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 pt-14 pb-8 sm:px-10 sm:pt-16">
      <div className="space-y-3 border-b pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <FunnelIcon className="size-4 text-primary" />
            <span>Master Campaign Brief</span>
            <span>·</span>
            <span>{blueprintLabel}</span>
            <span>·</span>
            <span
              title="Automatically counts which leads, chats, and sales come from this campaign."
              className="rounded-md border border-border/60 bg-card/60 px-1.5 py-0.5 text-[11px]"
            >
              Tracking tag: {utmSlug}
            </span>
          </div>
          {canEdit && (
            <span className="text-[11px] text-muted-foreground/80">
              {statusText}
            </span>
          )}
        </div>

        {canEdit ? (
          <>
            <PresentEditableInput
              multiline
              submitOnEnter
              rows={1}
              ariaLabel="Campaign name"
              value={campaignName}
              onCommit={(next, prev) => commitField("name", next, prev)}
              onDirtyChange={setHasUnsaved}
              className="max-h-[2.7em] overflow-y-auto text-3xl leading-tight font-bold tracking-tight sm:text-4xl"
            />
            <PresentEditableInput
              multiline
              rows={2}
              ariaLabel="Campaign goal"
              value={masterBrief.goal}
              placeholder="Define the goal for this campaign..."
              onCommit={(next, prev) => commitField("goal", next, prev)}
              onDirtyChange={setHasUnsaved}
              className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg"
            />
          </>
        ) : (
          <>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {campaignName}
            </h1>
            <p className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {masterBrief.goal || "Define the goal for this campaign."}
            </p>
          </>
        )}
      </div>

      {viewMode === "results" && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border bg-card p-4">
            <div className="text-2xl font-bold">
              {metrics.viewsOrClicks.toLocaleString()}
            </div>
            <div className="text-xs text-muted-foreground">Visits / clicks</div>
          </div>
          <div
            className="rounded-2xl border bg-card p-4"
            title="Short promo replies (like YES or INFO) stay in Quiet Capture so they don't clutter your main Inbox."
          >
            <div className="text-2xl font-bold">
              {metrics.promoOnlyReplies} / {metrics.realInboxChats}
            </div>
            <div className="text-xs text-muted-foreground">
              Quick replies vs. real chats
            </div>
          </div>
          <div className="rounded-2xl border bg-card p-4">
            <div className="text-2xl font-bold">{metrics.dealsCount}</div>
            <div className="text-xs text-muted-foreground">Qualified deals</div>
          </div>
          <div className="rounded-2xl border bg-card p-4">
            <div className="text-2xl font-bold text-primary">
              {formatMoney(metrics.wonRevenue, metrics.currency)}
            </div>
            <div className="text-xs text-muted-foreground">Closed won</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 rounded-2xl border bg-card p-5">
          <label
            htmlFor={`${uid}-offer`}
            className="block text-xs font-semibold text-muted-foreground"
          >
            Core Offer &amp; Angle
          </label>
          {canEdit ? (
            <PresentEditableInput
              id={`${uid}-offer`}
              multiline
              rows={3}
              ariaLabel="Core offer and angle"
              value={masterBrief.offer}
              placeholder="What is the promise or bonus?"
              onCommit={(next, prev) => commitField("offer", next, prev)}
              onDirtyChange={setHasUnsaved}
              className="text-sm leading-relaxed text-foreground"
            />
          ) : (
            <p className="text-sm leading-relaxed text-foreground">
              {masterBrief.offer || "—"}
            </p>
          )}
        </div>

        <div className="space-y-1.5 rounded-2xl border bg-card p-5">
          <label
            htmlFor={`${uid}-audience`}
            className="block text-xs font-semibold text-muted-foreground"
          >
            Target Audience
          </label>
          {canEdit ? (
            <PresentEditableInput
              id={`${uid}-audience`}
              multiline
              rows={3}
              ariaLabel="Target audience"
              value={masterBrief.audience}
              placeholder="Who are we trying to reach?"
              onCommit={(next, prev) => commitField("audience", next, prev)}
              onDirtyChange={setHasUnsaved}
              className="text-sm leading-relaxed text-foreground"
            />
          ) : (
            <p className="text-sm leading-relaxed text-foreground">
              {masterBrief.audience || "—"}
            </p>
          )}
        </div>

        <div className="space-y-1.5 rounded-2xl border bg-card p-5">
          <label
            htmlFor={`${uid}-guardrails`}
            className="block text-xs font-semibold text-muted-foreground"
          >
            Tone &amp; Guardrails
          </label>
          {canEdit ? (
            <PresentEditableInput
              id={`${uid}-guardrails`}
              multiline
              rows={3}
              ariaLabel="Tone and guardrails"
              value={masterBrief.guardrails}
              placeholder="Voice rules and guardrails..."
              onCommit={(next, prev) => commitField("guardrails", next, prev)}
              onDirtyChange={setHasUnsaved}
              className="text-sm leading-relaxed text-foreground"
            />
          ) : (
            <p className="text-sm leading-relaxed text-foreground">
              {masterBrief.guardrails || "—"}
            </p>
          )}
        </div>

        <div className="space-y-2 rounded-2xl border bg-card p-5">
          <p className="text-xs font-semibold text-muted-foreground">
            Timeline, Budget &amp; Lead
          </p>
          {canEdit ? (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-3">
                <PresentEditableInput
                  ariaLabel="Campaign timeline"
                  value={masterBrief.timeline}
                  placeholder="Timeline..."
                  onCommit={(next, prev) => commitField("timeline", next, prev)}
                  onDirtyChange={setHasUnsaved}
                  className="text-sm text-foreground"
                />
                <PresentEditableInput
                  ariaLabel="Campaign budget"
                  value={masterBrief.budget}
                  placeholder="Budget..."
                  onCommit={(next, prev) => commitField("budget", next, prev)}
                  onDirtyChange={setHasUnsaved}
                  className="text-sm text-foreground"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <PresentEditableInput
                  ariaLabel="Campaign lead"
                  value={masterBrief.owner}
                  placeholder="Lead / owner..."
                  onCommit={(next, prev) => commitField("owner", next, prev)}
                  onDirtyChange={setHasUnsaved}
                  className="text-xs text-muted-foreground"
                />
                <PresentEditableInput
                  ariaLabel="Kickoff date"
                  value={masterBrief.dueDate}
                  placeholder="Kickoff date..."
                  onCommit={(next, prev) => commitField("dueDate", next, prev)}
                  onDirtyChange={setHasUnsaved}
                  className="text-xs text-muted-foreground"
                />
              </div>
            </div>
          ) : (
            <>
              <p className="text-sm leading-relaxed text-foreground">
                {masterBrief.timeline || "—"} · {masterBrief.budget || "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                Lead: {masterBrief.owner || "In-house"}
                {masterBrief.dueDate ? ` · Kickoff ${masterBrief.dueDate}` : ""}
              </p>
            </>
          )}
        </div>
      </div>

      {/* Visual 4-Stage Funnel Overview */}
      <div className="space-y-3">
        <p className="text-xs font-semibold text-muted-foreground">
          Funnel Map (click any card to jump to its slide)
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {stages.map((stage) => (
            <div
              key={stage.id}
              className="space-y-2 rounded-2xl border bg-muted/20 p-3.5"
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>{stage.label}</span>
                <ArrowRight className="size-3.5 text-muted-foreground" />
              </div>
              <div className="space-y-1.5">
                {stage.cards.map((card) => {
                  const targetIdx = slides.findIndex(
                    (s) => s.kind === "card" && s.card?.id === card.id,
                  );
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => targetIdx >= 0 && onSelectSlide(targetIdx)}
                      className="w-full cursor-pointer rounded-xl border bg-card p-2.5 text-left transition-colors hover:border-primary/60"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-xs font-medium">
                          {card.title}
                        </span>
                        <span
                          className={cn(
                            "size-2 shrink-0 rounded-full",
                            card.status === "live"
                              ? "bg-emerald-500"
                              : card.status === "brief_sent"
                                ? "bg-primary"
                                : card.status === "draft"
                                  ? "bg-amber-500"
                                  : "bg-muted-foreground/50",
                          )}
                        />
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {card.toolLabel}
                      </p>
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
  campaignName,
  stageLabel,
  card,
  canEdit,
  saveState,
  onSaveCard,
  onAskGia,
}: {
  campaignName: string;
  stageLabel: string;
  card: EnrichedFunnelCard;
  canEdit: boolean;
  saveState: "saved" | "saving";
  onSaveCard?: (cardId: string, patch: CardSavePatch) => void;
  onAskGia: (prompt: string) => void;
}) {
  const uid = useId();
  const [hasUnsaved, setHasUnsaved] = useState(false);

  const applyField = useCallback(
    (field: keyof CardSavePatch, value: string) => {
      onSaveCard?.(card.id, { [field]: value });
    },
    [card.id, onSaveCard],
  );
  const { recordChange } = useSlideUndoRedo<keyof CardSavePatch>(applyField);

  const commitField = useCallback(
    (field: keyof CardSavePatch, nextValue: string, prevValue: string) => {
      recordChange(field, prevValue, nextValue);
      onSaveCard?.(card.id, { [field]: nextValue });
    },
    [card.id, onSaveCard, recordChange],
  );

  const statusText =
    saveState === "saving"
      ? "Saving..."
      : hasUnsaved
        ? "Click outside to save · Ctrl+Z to undo"
        : "Saved";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 pt-14 pb-8 sm:px-10 sm:pt-16">
      <div className="space-y-3 border-b pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline" className="text-[11px]">
              {stageLabel}
            </Badge>
            <span>{card.toolLabel}</span>
            <span>·</span>
            <span className="truncate">{campaignName}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {canEdit && (
              <span className="text-[11px] text-muted-foreground/80">
                {statusText}
              </span>
            )}
            <Badge variant="secondary" className="text-xs capitalize">
              {card.status.replace("_", " ")}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                onAskGia(
                  `We are presenting "${card.title}" (${stageLabel}) for "${campaignName}". Give us one sharp suggestion to make the hook and CTA convert better.`,
                )
              }
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              <Sparkles className="size-3.5 text-primary" />
              <span>Ask GIA</span>
            </Button>
          </div>
        </div>
        {canEdit ? (
          <PresentEditableInput
            multiline
            submitOnEnter
            rows={1}
            ariaLabel="Card title"
            value={card.title}
            onCommit={(next, prev) => commitField("title", next, prev)}
            onDirtyChange={setHasUnsaved}
            className="max-h-[2.7em] overflow-y-auto text-3xl leading-tight font-bold tracking-tight"
          />
        ) : (
          <h2 className="line-clamp-2 text-3xl leading-tight font-bold tracking-tight">
            {card.title}
          </h2>
        )}
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5 rounded-2xl border bg-card p-5">
          <label
            htmlFor={`${uid}-goal`}
            className="block text-xs font-semibold text-muted-foreground"
          >
            Goal
          </label>
          {canEdit ? (
            <PresentEditableInput
              id={`${uid}-goal`}
              multiline
              rows={2}
              ariaLabel="Card goal"
              value={card.goal}
              placeholder="What job does this step do?"
              onCommit={(next, prev) => commitField("goal", next, prev)}
              onDirtyChange={setHasUnsaved}
              className="text-base leading-relaxed text-foreground"
            />
          ) : (
            <p className="text-base leading-relaxed">{card.goal || "—"}</p>
          )}
        </div>

        <div className="space-y-1.5 rounded-2xl border bg-card p-5">
          <label
            htmlFor={`${uid}-hook`}
            className="block text-xs font-semibold text-muted-foreground"
          >
            Hook / Headline
          </label>
          {canEdit ? (
            <PresentEditableInput
              id={`${uid}-hook`}
              multiline
              rows={2}
              ariaLabel="Hook or headline"
              value={card.hook}
              placeholder="Opening line or main headline..."
              onCommit={(next, prev) => commitField("hook", next, prev)}
              onDirtyChange={setHasUnsaved}
              className="text-xl font-semibold leading-snug text-foreground"
            />
          ) : (
            <p className="text-xl font-semibold leading-snug">
              {card.hook || "—"}
            </p>
          )}
        </div>

        <div className="space-y-2 rounded-2xl border bg-card p-5">
          <label
            htmlFor={`${uid}-brief`}
            className="block text-xs font-semibold text-muted-foreground"
          >
            Draft Copy &amp; Brief
          </label>
          {canEdit ? (
            <PresentEditableInput
              id={`${uid}-brief`}
              multiline
              rows={6}
              ariaLabel="Draft copy and brief"
              value={card.draftBrief}
              placeholder="Write draft copy, talking points, or creative notes together..."
              onCommit={(next, prev) => commitField("draftBrief", next, prev)}
              onDirtyChange={setHasUnsaved}
              className="text-sm leading-relaxed text-foreground"
            />
          ) : (
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
              {card.draftBrief || "No copy or brief written yet."}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5 overflow-hidden rounded-2xl border bg-card p-4">
            <label
              htmlFor={`${uid}-cta`}
              className="block text-xs font-semibold text-muted-foreground"
            >
              CTA
            </label>
            {canEdit ? (
              <PresentEditableInput
                id={`${uid}-cta`}
                ariaLabel="Call to action"
                value={card.cta}
                placeholder="Call to action..."
                onCommit={(next, prev) => commitField("cta", next, prev)}
                onDirtyChange={setHasUnsaved}
                className="text-sm font-medium text-foreground"
              />
            ) : (
              <p className="text-sm font-medium [overflow-wrap:anywhere]">{card.cta || "—"}</p>
            )}
            {card.wiredUrl && (
              <p className="font-mono text-[11px] text-emerald-600 [overflow-wrap:anywhere] dark:text-emerald-400">
                Wired → {card.wiredUrl}
              </p>
            )}
          </div>
          <div className="min-w-0 space-y-1.5 overflow-hidden rounded-2xl border bg-card p-4">
            <p className="text-xs font-semibold text-muted-foreground">
              Asset &amp; Owner
            </p>
            <p className="text-sm font-medium [overflow-wrap:anywhere]">
              {(card.linkedAssetTitle || card.externalUrl || "Not linked yet").replace(
                /^Tracking utm:/i,
                "Tracking tag:",
              )}
            </p>
            {canEdit ? (
              <div className="grid grid-cols-2 gap-3 pt-0.5">
                <PresentEditableInput
                  ariaLabel="Card owner"
                  value={card.owner}
                  placeholder="Owner..."
                  onCommit={(next, prev) => commitField("owner", next, prev)}
                  onDirtyChange={setHasUnsaved}
                  className="text-xs text-muted-foreground"
                />
                <PresentEditableInput
                  ariaLabel="Due date"
                  value={card.dueDate}
                  placeholder="Due date..."
                  onCommit={(next, prev) => commitField("dueDate", next, prev)}
                  onDirtyChange={setHasUnsaved}
                  className="text-xs text-muted-foreground"
                />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Owner: {card.owner || "Unassigned"}
                {card.dueDate ? ` · Due ${card.dueDate}` : ""}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function FunnelPresentView({
  campaignName,
  blueprintLabel,
  utmSlug,
  masterBrief,
  stages,
  metrics,
  viewMode,
  slideIndex,
  canEdit = false,
  saveState = "saved",
  onSaveMaster,
  onSaveCard,
  onSelectSlide,
  onAskGia,
}: {
  campaignName: string;
  blueprintLabel: string;
  utmSlug: string;
  masterBrief: CampaignMasterBrief;
  stages: EnrichedFunnelStage[];
  metrics: FunnelMetricsSummary;
  viewMode: "build" | "results";
  slideIndex: number;
  canEdit?: boolean;
  saveState?: "saved" | "saving";
  onSaveMaster?: (patch: MasterSavePatch) => void;
  onSaveCard?: (cardId: string, patch: CardSavePatch) => void;
  onSelectSlide: (idx: number) => void;
  onAskGia: (prompt: string) => void;
}) {
  const slides = buildFunnelSlides(stages);
  const current =
    slides[Math.max(0, Math.min(slides.length - 1, slideIndex))] ?? slides[0];

  if (current.kind === "master") {
    return (
      <MasterPresentSlide
        campaignName={campaignName}
        blueprintLabel={blueprintLabel}
        utmSlug={utmSlug}
        masterBrief={masterBrief}
        stages={stages}
        metrics={metrics}
        viewMode={viewMode}
        canEdit={canEdit}
        saveState={saveState}
        slides={slides}
        onSaveMaster={onSaveMaster}
        onSelectSlide={onSelectSlide}
      />
    );
  }

  const card = current.card!;
  return (
    <CardPresentSlide
      key={card.id}
      campaignName={campaignName}
      stageLabel={current.stageLabel ?? "Funnel Step"}
      card={card}
      canEdit={canEdit}
      saveState={saveState}
      onSaveCard={onSaveCard}
      onAskGia={onAskGia}
    />
  );
}
