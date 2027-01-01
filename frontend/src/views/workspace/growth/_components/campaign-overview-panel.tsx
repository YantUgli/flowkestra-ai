import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { FormattedCardText } from "@/components/formatted-card-text.tsx";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Progress } from "@/components/ui/progress.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { buildCampaignPlanningPrompt } from "../_lib/campaign-planning-prompt.ts";

export type CanvasDocSummary = {
  _id: Id<"projectCanvasItems">;
  title: string;
  kind: "doc" | "board" | "web" | "code";
};

export type CampaignDeliverableItem = {
  id: string;
  title: string;
  folder: string;
  description: string;
  status: "pending" | "drafted" | "done";
  docId?: Id<"marketingDocs">;
  canvasItemId?: Id<"projectCanvasItems">;
  content?: string;
};

const FOLDER_LABELS: Record<string, string> = {
  positioning: "Positioning",
  icp: "ICP",
  offer: "Offer",
  messaging: "Messaging",
  campaign: "Campaign",
  content: "Content & Ads",
  funnel: "Funnel",
  other: "General",
};

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function resolveDeliverableDoc(
  canvasItems: CanvasDocSummary[] | undefined,
  deliverable: CampaignDeliverableItem,
): CanvasDocSummary | undefined {
  if (!canvasItems || canvasItems.length === 0) return undefined;
  if (deliverable.canvasItemId) {
    const byId = canvasItems.find((i) => i._id === deliverable.canvasItemId);
    if (byId) return byId;
  }
  const normalizedTitle = deliverable.title.trim().toLowerCase();
  return canvasItems.find((i) => i.title.trim().toLowerCase() === normalizedTitle);
}

function buildOverviewFieldAiPrompt({
  campaignName,
  fieldLabel,
  currentDraft,
  goal,
  offerSummary,
}: {
  campaignName: string;
  fieldLabel: "Primary Goal" | "Core Offer / Hook";
  currentDraft: string;
  goal: string;
  offerSummary: string;
}): string {
  const trimmed = currentDraft.trim();
  if (trimmed) {
    return [
      `Please review and polish my "${fieldLabel}" draft for campaign "${campaignName}":`,
      `"""`,
      trimmed.slice(0, 2000),
      `"""`,
      "",
      "Read my draft first, reflect its core idea in 1 short sentence, and suggest a clearer, tighter wording polish that keeps 100% of my meaning.",
      "Do NOT save automatically — finish with 2–4 numbered options so I can pick before updating the Campaign Overview.",
    ].join("\n");
  }
  const otherContext =
    fieldLabel === "Primary Goal" && offerSummary.trim()
      ? `Current Core Offer / Hook: ${offerSummary.trim()}`
      : fieldLabel === "Core Offer / Hook" && goal.trim()
        ? `Current Primary Goal: ${goal.trim()}`
        : null;
  return [
    `Please help me draft the "${fieldLabel}" for campaign "${campaignName}".`,
    otherContext,
    "Ground your suggestion in our Company Vault, Brand Voice, and Marketing Foundations. Give 2–3 crisp, plain-English options (1 recommended) and ask before updating the Campaign Overview.",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildDeliverableAiPrompt({
  campaignName,
  deliverable,
  currentDraft,
  goal,
  offerSummary,
}: {
  campaignName: string;
  deliverable: CampaignDeliverableItem;
  currentDraft: string;
  goal: string;
  offerSummary: string;
}): string {
  const trimmed = currentDraft.trim();
  const contextLines = [
    goal.trim() ? `Primary Goal: ${goal.trim()}` : null,
    offerSummary.trim() ? `Core Offer / Hook: ${offerSummary.trim()}` : null,
    deliverable.description.trim()
      ? `Deliverable scope: ${deliverable.description.trim()}`
      : null,
  ].filter((line): line is string => Boolean(line));

  if (trimmed) {
    return [
      `Please polish my draft for "${deliverable.title}" in campaign "${campaignName}":`,
      `"""`,
      trimmed.slice(0, 3000),
      `"""`,
      ...(contextLines.length > 0 ? ["", ...contextLines] : []),
      "",
      "Read my draft first, reflect the core idea in 1 short sentence, and suggest a concise wording polish that keeps 100% of my meaning.",
      "Clearly separate any optional new suggestion below your wording polish. Ask before saving and finish with 2–4 numbered choices.",
    ].join("\n");
  }

  return [
    `Please draft concise, ready-to-use copy for "${deliverable.title}" in campaign "${campaignName}".`,
    ...(contextLines.length > 0 ? ["", ...contextLines] : []),
    "",
    "Ground it in our Company Vault, Brand Voice, and the Campaign Overview above. Keep it practical and ready to paste into the deliverable card.",
  ].join("\n");
}

export function CampaignOverviewCard({
  title,
  hint,
  value,
  placeholder,
  canEdit,
  presentMode = false,
  onSave,
  onAskAi,
}: {
  title: string;
  hint: string;
  value: string;
  placeholder: string;
  canEdit: boolean;
  presentMode?: boolean;
  onSave?: (nextValue: string) => Promise<void>;
  onAskAi?: (latestDraft: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(value);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const draftRef = useRef(value);
  const lastSavedRef = useRef(value);
  const prevServerRef = useRef(value);
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const cancellingRef = useRef(false);

  useEffect(() => {
    if (value !== prevServerRef.current) {
      prevServerRef.current = value;
      if (!editing && !inFlightSaveRef.current) {
        draftRef.current = value;
        lastSavedRef.current = value;
      }
    }
  }, [value, editing]);

  useEffect(() => {
    if (editing && textareaRef.current) {
      const el = textareaRef.current;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [editing]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const flashSaved = useCallback(() => {
    setSavedNotice(true);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setSavedNotice(false);
      noticeTimerRef.current = null;
    }, 1800);
  }, []);

  const persistText = useCallback(
    async (textToSave: string): Promise<boolean> => {
      if (!canEdit || !onSave) return true;
      if (inFlightSaveRef.current) {
        await inFlightSaveRef.current;
      }
      if (textToSave === lastSavedRef.current) return true;
      setSaving(true);
      const promise = (async () => {
        try {
          await onSave(textToSave);
          lastSavedRef.current = textToSave;
          flashSaved();
          return true;
        } catch (error) {
          toast.error(getErrorMessage(error, `Could not save "${title}"`));
          return false;
        } finally {
          setSaving(false);
          inFlightSaveRef.current = null;
        }
      })();
      inFlightSaveRef.current = promise;
      return promise;
    },
    [canEdit, flashSaved, onSave, title],
  );

  const enterEdit = useCallback(() => {
    if (!canEdit || presentMode || !onSave) return;
    cancellingRef.current = false;
    setDraftText(value);
    draftRef.current = value;
    lastSavedRef.current = value;
    setEditing(true);
  }, [canEdit, onSave, presentMode, value]);

  const finishEdit = useCallback(async () => {
    if (cancellingRef.current) {
      cancellingRef.current = false;
      return;
    }
    const ok = await persistText(draftRef.current);
    if (ok) {
      setEditing(false);
    }
  }, [persistText]);

  const cancelEdit = useCallback(() => {
    cancellingRef.current = true;
    draftRef.current = lastSavedRef.current;
    setDraftText(lastSavedRef.current);
    setEditing(false);
  }, []);

  const handleAskAiClick = useCallback(async () => {
    if (!onAskAi) return;
    const latest =
      editing || draftRef.current !== lastSavedRef.current
        ? draftRef.current
        : value;
    if (editing || draftRef.current !== lastSavedRef.current) {
      await finishEdit();
    }
    onAskAi(latest);
  }, [editing, finishEdit, onAskAi, value]);

  const hasValue = value.trim().length > 0;
  const interactive = canEdit && !presentMode && Boolean(onSave);

  return (
    <article className="rounded-xl border border-border/80 bg-card p-4 transition-colors">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <h4 className="text-sm font-semibold tracking-tight text-foreground">
            {title}
          </h4>
          <p className="text-xs leading-snug text-muted-foreground">{hint}</p>
        </div>

        {!presentMode && (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {saving && (
              <span className="inline-flex items-center gap-1 pr-1 text-[11px] text-muted-foreground">
                <Spinner className="size-3" />
                <span>Saving…</span>
              </span>
            )}
            {!saving && savedNotice && (
              <span className="inline-flex items-center gap-0.5 pr-1 text-[11px] text-muted-foreground">
                <Check className="size-3 text-emerald-500" />
                <span>Saved</span>
              </span>
            )}

            {interactive && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={saving}
                onMouseDown={editing ? (e) => e.preventDefault() : undefined}
                onClick={() => (editing ? void finishEdit() : enterEdit())}
                className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                {editing ? (
                  <>
                    <Check className="size-3" />
                    <span>Done</span>
                  </>
                ) : (
                  <>
                    <Pencil className="size-3" />
                    <span>Edit</span>
                  </>
                )}
              </Button>
            )}

            {canEdit && onAskAi && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={saving}
                onMouseDown={editing ? (e) => e.preventDefault() : undefined}
                onClick={() => void handleAskAiClick()}
                className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-xs text-primary hover:bg-primary/10 hover:text-primary"
              >
                <Sparkles className="size-3" />
                <span>Ask AI</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {editing ? (
        <div className="space-y-1.5">
          <Textarea
            ref={textareaRef}
            value={draftText}
            placeholder={placeholder}
            aria-label={title}
            onChange={(e) => {
              const next = e.target.value;
              draftRef.current = next;
              setDraftText(next);
            }}
            onBlur={() => void finishEdit()}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                cancelEdit();
              }
            }}
            className="min-h-[84px] resize-y rounded-lg border-border/80 bg-background text-sm leading-relaxed focus-visible:border-primary/60 focus-visible:ring-primary/20"
          />
          <p className="text-[11px] text-muted-foreground/80">
            Saves automatically when you click away · Press Esc to cancel
          </p>
        </div>
      ) : hasValue ? (
        <FormattedCardText
          text={value}
          onEdit={interactive ? enterEdit : undefined}
          disabled={!interactive}
        />
      ) : interactive ? (
        <button
          type="button"
          onClick={enterEdit}
          className="w-full cursor-text rounded-lg border border-dashed border-border/80 bg-background/60 px-3 py-3 text-left text-xs leading-relaxed text-muted-foreground transition-colors hover:border-border hover:bg-foreground/5 hover:text-foreground/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {placeholder}
        </button>
      ) : (
        <p className="text-xs italic text-muted-foreground/75">Not defined yet.</p>
      )}
    </article>
  );
}

export function CampaignDeliverableCard({
  deliverable,
  matchedDoc,
  readOnly,
  busy = false,
  defaultExpanded = false,
  presentMode = false,
  onToggleDone,
  onSaveContent,
  onAskAi,
  onOpenFullDoc,
  onRemove,
}: {
  deliverable: CampaignDeliverableItem;
  matchedDoc?: CanvasDocSummary;
  readOnly: boolean;
  busy?: boolean;
  defaultExpanded?: boolean;
  presentMode?: boolean;
  onToggleDone?: (deliverable: CampaignDeliverableItem, checked: boolean) => void;
  onSaveContent?: (deliverableId: string, content: string) => Promise<void>;
  onAskAi?: (deliverable: CampaignDeliverableItem, latestContent: string) => void;
  onOpenFullDoc?: (
    deliverable: CampaignDeliverableItem,
    matchedDoc?: CanvasDocSummary,
  ) => void;
  onRemove?: (deliverableId: string) => Promise<void>;
}) {
  const serverContent = deliverable.content ?? "";
  const isDone = deliverable.status === "done";
  const words = countWords(serverContent);
  const hasContent = serverContent.trim().length > 0;

  const [expanded, setExpanded] = useState(defaultExpanded);
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(serverContent);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const draftRef = useRef(serverContent);
  const lastSavedRef = useRef(serverContent);
  const prevServerRef = useRef(serverContent);
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const cancellingRef = useRef(false);

  useEffect(() => {
    if (serverContent !== prevServerRef.current) {
      prevServerRef.current = serverContent;
      if (!editing && !inFlightSaveRef.current) {
        draftRef.current = serverContent;
        lastSavedRef.current = serverContent;
      }
    }
  }, [serverContent, editing]);

  useEffect(() => {
    if (editing && textareaRef.current) {
      const el = textareaRef.current;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [editing]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const flashSaved = useCallback(() => {
    setSavedNotice(true);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setSavedNotice(false);
      noticeTimerRef.current = null;
    }, 1800);
  }, []);

  const persistText = useCallback(
    async (textToSave: string): Promise<boolean> => {
      if (readOnly || presentMode || !onSaveContent) return true;
      if (inFlightSaveRef.current) {
        await inFlightSaveRef.current;
      }
      if (textToSave === lastSavedRef.current) return true;
      setSaving(true);
      const promise = (async () => {
        try {
          await onSaveContent(deliverable.id, textToSave);
          lastSavedRef.current = textToSave;
          flashSaved();
          return true;
        } catch (error) {
          toast.error(
            getErrorMessage(error, `Could not save "${deliverable.title}"`),
          );
          return false;
        } finally {
          setSaving(false);
          inFlightSaveRef.current = null;
        }
      })();
      inFlightSaveRef.current = promise;
      return promise;
    },
    [deliverable.id, deliverable.title, flashSaved, onSaveContent, presentMode, readOnly],
  );

  const enterEdit = useCallback(() => {
    if (readOnly || presentMode || !onSaveContent) return;
    cancellingRef.current = false;
    setExpanded(true);
    setDraftText(serverContent);
    draftRef.current = serverContent;
    lastSavedRef.current = serverContent;
    setEditing(true);
  }, [onSaveContent, presentMode, readOnly, serverContent]);

  const finishEdit = useCallback(async () => {
    if (cancellingRef.current) {
      cancellingRef.current = false;
      return;
    }
    const ok = await persistText(draftRef.current);
    if (ok) {
      setEditing(false);
    }
  }, [persistText]);

  const cancelEdit = useCallback(() => {
    cancellingRef.current = true;
    draftRef.current = lastSavedRef.current;
    setDraftText(lastSavedRef.current);
    setEditing(false);
  }, []);

  const handleToggleExpand = useCallback(() => {
    if (editing) {
      void finishEdit().then(() => setExpanded(false));
      return;
    }
    setExpanded((prev) => !prev);
  }, [editing, finishEdit]);

  const handleAskAiClick = useCallback(async () => {
    if (!onAskAi) return;
    const latest =
      editing || draftRef.current !== lastSavedRef.current
        ? draftRef.current
        : serverContent;
    if (editing || draftRef.current !== lastSavedRef.current) {
      await finishEdit();
    }
    onAskAi(deliverable, latest);
  }, [deliverable, editing, finishEdit, onAskAi, serverContent]);

  const statusText = isDone
    ? words > 0
      ? `Done · ${words} ${words === 1 ? "word" : "words"}`
      : "Done"
    : words > 0
      ? `Draft · ${words} ${words === 1 ? "word" : "words"}`
      : "Empty";

  const canInlineEdit = !readOnly && !presentMode && Boolean(onSaveContent);

  return (
    <article
      className={cn(
        "rounded-xl border border-border/80 bg-card transition-colors",
        expanded ? "border-border" : "hover:border-primary/35",
        isDone && "shadow-[inset_2.5px_0_0_#10b981]",
      )}
    >
      {/* Compact Header Row */}
      <div className="flex items-start gap-3 px-4 py-3.5">
        {!presentMode && onToggleDone && (
          <Checkbox
            aria-label={`Mark ${deliverable.title} done`}
            checked={isDone}
            disabled={readOnly || busy}
            onCheckedChange={(checked) => onToggleDone(deliverable, checked === true)}
            className="mt-0.5 shrink-0 cursor-pointer"
          />
        )}

        <button
          type="button"
          onClick={handleToggleExpand}
          aria-expanded={expanded}
          className="min-w-0 flex-1 cursor-pointer space-y-1 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <div className="flex flex-wrap items-center gap-2">
            <h4
              className={cn(
                "text-sm font-semibold tracking-tight",
                isDone ? "line-through text-muted-foreground" : "text-foreground",
              )}
            >
              {deliverable.title}
            </h4>
            <Badge
              variant="outline"
              className="h-5 px-1.5 text-[10px] font-normal text-muted-foreground"
            >
              {FOLDER_LABELS[deliverable.folder] ?? deliverable.folder}
            </Badge>
          </div>
          {deliverable.description && (
            <p
              className={cn(
                "text-xs leading-relaxed text-muted-foreground",
                !expanded && "truncate",
              )}
            >
              {deliverable.description}
            </p>
          )}
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <span
            className={cn(
              "hidden pr-1.5 text-[11px] font-medium whitespace-nowrap tabular-nums sm:inline",
              isDone
                ? "text-emerald-600 dark:text-emerald-400"
                : hasContent
                  ? "text-foreground/75"
                  : "text-muted-foreground/70",
            )}
          >
            {statusText}
          </span>

          {/* Show Ask AI on header row when collapsed; when expanded it lives in the bottom action row */}
          {!expanded && !presentMode && !readOnly && onAskAi && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => void handleAskAiClick()}
              className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-xs text-primary hover:bg-primary/10 hover:text-primary"
            >
              <Sparkles className="size-3" />
              <span>Ask AI</span>
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-expanded={expanded}
            aria-label={
              expanded ? `Collapse ${deliverable.title}` : `Expand ${deliverable.title}`
            }
            onClick={handleToggleExpand}
            className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
          >
            <span className="hidden sm:inline">{expanded ? "Collapse" : "Expand"}</span>
            {expanded ? (
              <ChevronUp className="size-3.5" />
            ) : (
              <ChevronDown className="size-3.5" />
            )}
          </Button>

          {!presentMode && !readOnly && onRemove && (
            <ConfirmDeleteButton
              itemType="deliverable"
              itemName={deliverable.title}
              title="Remove deliverable?"
              description={`Remove "${deliverable.title}" from this campaign's Suggested Deliverables? Any saved Canvas document will not be deleted.`}
              confirmLabel="Remove"
              ariaLabel={`Remove ${deliverable.title}`}
              onConfirm={() => onRemove(deliverable.id)}
              size="icon"
              variant="ghost"
              className="size-7 text-muted-foreground hover:text-destructive"
            />
          )}
        </div>
      </div>

      {/* Expandable Inline Body */}
      {expanded && (
        <div className="space-y-3 border-t border-border/60 px-4 pt-3.5 pb-3.5">
          {editing ? (
            <div className="space-y-1.5">
              <Textarea
                ref={textareaRef}
                value={draftText}
                placeholder="Write copy for this deliverable here…"
                aria-label={deliverable.title}
                onChange={(e) => {
                  const next = e.target.value;
                  draftRef.current = next;
                  setDraftText(next);
                }}
                onBlur={() => void finishEdit()}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    cancelEdit();
                  }
                }}
                className="min-h-[140px] resize-y rounded-lg border-border/80 bg-background text-sm leading-relaxed focus-visible:border-primary/60 focus-visible:ring-primary/20"
              />
              <p className="text-[11px] text-muted-foreground/80">
                Saves directly to this deliverable doc · Click away to save · Esc to cancel
              </p>
            </div>
          ) : hasContent ? (
            <FormattedCardText
              text={serverContent}
              onEdit={canInlineEdit ? enterEdit : undefined}
              disabled={!canInlineEdit}
            />
          ) : canInlineEdit ? (
            <button
              type="button"
              onClick={enterEdit}
              className="w-full cursor-text rounded-lg border border-dashed border-border/80 bg-background/60 px-3 py-4 text-left text-xs leading-relaxed text-muted-foreground transition-colors hover:border-border hover:bg-foreground/5 hover:text-foreground/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Click to write here, or click Ask AI to draft this deliverable…
            </button>
          ) : (
            <p className="text-xs italic text-muted-foreground/75">Not drafted yet.</p>
          )}

          {!presentMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2">
                {onOpenFullDoc && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={saving}
                    onMouseDown={editing ? (e) => e.preventDefault() : undefined}
                    onClick={() => {
                      if (editing) {
                        void finishEdit().then(() =>
                          onOpenFullDoc(deliverable, matchedDoc),
                        );
                      } else {
                        onOpenFullDoc(deliverable, matchedDoc);
                      }
                    }}
                    className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                  >
                    <ExternalLink className="size-3" />
                    <span>Open full doc</span>
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium tabular-nums text-muted-foreground sm:hidden">
                  {statusText}
                </span>

                {saving && (
                  <span className="inline-flex items-center gap-1 pr-1 text-[11px] text-muted-foreground">
                    <Spinner className="size-3" />
                    <span>Saving…</span>
                  </span>
                )}
                {!saving && savedNotice && (
                  <span className="inline-flex items-center gap-0.5 pr-1 text-[11px] text-muted-foreground">
                    <Check className="size-3 text-emerald-500" />
                    <span>Saved</span>
                  </span>
                )}

                {canInlineEdit && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={saving}
                    onMouseDown={editing ? (e) => e.preventDefault() : undefined}
                    onClick={() => (editing ? void finishEdit() : enterEdit())}
                    className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                  >
                    {editing ? (
                      <>
                        <Check className="size-3" />
                        <span>Done</span>
                      </>
                    ) : (
                      <>
                        <Pencil className="size-3" />
                        <span>Edit</span>
                      </>
                    )}
                  </Button>
                )}

                {!readOnly && onAskAi && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={saving}
                    onMouseDown={editing ? (e) => e.preventDefault() : undefined}
                    onClick={() => void handleAskAiClick()}
                    className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-xs text-primary hover:bg-primary/10 hover:text-primary"
                  >
                    <Sparkles className="size-3" />
                    <span>Ask AI</span>
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function CampaignPlanPresentContent({
  goal,
  offerSummary,
  deliverables,
}: {
  goal: string;
  offerSummary: string;
  deliverables: readonly CampaignDeliverableItem[];
}) {
  const doneCount = deliverables.filter((d) => d.status === "done").length;
  const progressPct =
    deliverables.length > 0 ? Math.round((doneCount / deliverables.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Campaign Overview Cards */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold tracking-tight text-foreground">
          Campaign Overview
        </h3>
        <div className="space-y-3">
          <CampaignOverviewCard
            title="Primary Goal"
            hint="What this campaign should achieve and how we measure success."
            value={goal}
            placeholder="Not defined yet."
            canEdit={false}
            presentMode
          />
          <CampaignOverviewCard
            title="Core Offer / Hook"
            hint="The main promise, incentive, or reason to act now."
            value={offerSummary}
            placeholder="Not defined yet."
            canEdit={false}
            presentMode
          />
        </div>
      </section>

      {/* Suggested Deliverables */}
      {deliverables.length > 0 && (
        <section className="space-y-3">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold tracking-tight text-foreground">
                Suggested Deliverables
              </h3>
              <span className="text-xs font-medium tabular-nums text-muted-foreground">
                {doneCount} of {deliverables.length} done · {progressPct}%
              </span>
            </div>
            <Progress value={progressPct} className="h-1.5" />
          </div>

          <div className="space-y-2.5">
            {deliverables.map((deliverable) => (
              <CampaignDeliverableCard
                key={deliverable.id}
                deliverable={deliverable}
                readOnly
                presentMode
                defaultExpanded={(deliverable.content ?? "").trim().length > 0}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function CampaignOverviewPanel({
  workspaceId,
  roomId,
  canvasItems,
  readOnly = false,
  onOpenCanvasDoc,
  onOpenOrCreateDeliverableDoc,
  onAskAssistantPrompt,
  onPlanWithAssistant,
  onCreateBlankDoc,
}: {
  workspaceId: Id<"workspaces">;
  roomId: Id<"rooms">;
  canvasItems?: CanvasDocSummary[];
  readOnly?: boolean;
  onOpenCanvasDoc: (canvasItemId: Id<"projectCanvasItems">) => void;
  onOpenOrCreateDeliverableDoc: (
    deliverable: CampaignDeliverableItem,
    matchedDoc?: CanvasDocSummary,
  ) => void | Promise<void>;
  onAskAssistantPrompt: (opts: {
    prompt: string;
    deliverableTitle?: string;
    canvasItemId?: Id<"projectCanvasItems">;
  }) => void | Promise<void>;
  onPlanWithAssistant: (prompt: string) => void;
  onCreateBlankDoc?: () => void;
}) {
  const campaign = useQuery(api.marketing.getCampaignByRoom, { workspaceId, roomId });
  const updateCampaignPlan = useMutation(api.marketing.updateCampaignPlan);
  const updateCampaignMetadata = useMutation(api.marketing.updateCampaignMetadata);
  const saveDeliverableContent = useMutation(api.marketing.saveDeliverableContent);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [addingOpen, setAddingOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [addingBusy, setAddingBusy] = useState(false);

  if (campaign === undefined) {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-4 px-4 py-8 md:px-8">
        <div className="space-y-3">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    );
  }

  if (campaign === null) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-muted-foreground">
        Campaign overview is unavailable.
      </div>
    );
  }

  const deliverables: CampaignDeliverableItem[] = campaign.proposedDeliverables;
  const isBlankPlan = deliverables.length === 0;
  const doneCount = deliverables.filter((d) => d.status === "done").length;
  const progressPct =
    deliverables.length > 0 ? Math.round((doneCount / deliverables.length) * 100) : 0;

  const matchedDeliverableDocIds = new Set<string>();
  for (const deliverable of deliverables) {
    const matched = resolveDeliverableDoc(canvasItems, deliverable);
    if (matched) matchedDeliverableDocIds.add(matched._id);
  }
  const extraDocs = (canvasItems ?? []).filter(
    (item) => item.kind === "doc" && !matchedDeliverableDocIds.has(item._id),
  );

  const handleSaveGoal = async (nextGoal: string) => {
    await updateCampaignMetadata({
      workspaceId,
      roomId,
      goal: nextGoal,
    });
  };

  const handleSaveOffer = async (nextOffer: string) => {
    await updateCampaignMetadata({
      workspaceId,
      roomId,
      offerSummary: nextOffer,
    });
  };

  const handleSaveDeliverableContent = async (
    deliverableId: string,
    content: string,
  ) => {
    await saveDeliverableContent({
      workspaceId,
      roomId,
      deliverableId,
      content,
    });
  };

  const handleToggleDone = async (
    deliverable: CampaignDeliverableItem,
    checked: boolean,
  ) => {
    if (readOnly) return;
    setBusyId(deliverable.id);
    try {
      await updateCampaignPlan({
        workspaceId,
        roomId,
        toggleDeliverableId: deliverable.id,
        toggleDone: checked,
      });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update deliverable"));
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveDeliverable = async (deliverableId: string) => {
    if (readOnly) return;
    try {
      await updateCampaignPlan({
        workspaceId,
        roomId,
        removeDeliverableId: deliverableId,
      });
      toast.success("Deliverable removed");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not remove deliverable"));
    }
  };

  const handleAddDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !newTitle.trim() || addingBusy) return;
    setAddingBusy(true);
    try {
      await updateCampaignPlan({
        workspaceId,
        roomId,
        addDeliverable: {
          title: newTitle.trim(),
          description: newDesc.trim() || "Custom campaign deliverable.",
          folder: "campaign",
        },
      });
      setNewTitle("");
      setNewDesc("");
      setAddingOpen(false);
      toast.success("Deliverable added to campaign overview");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not add deliverable"));
    } finally {
      setAddingBusy(false);
    }
  };

  const triggerPlanAssistant = (mode: "initial" | "refine") => {
    onPlanWithAssistant(
      buildCampaignPlanningPrompt({
        name: campaign.name,
        slug: campaign.slug,
        goal: campaign.goal,
        offerSummary: campaign.offerSummary,
        mode,
      }),
    );
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Section 1: Campaign Overview Cards (Primary Goal & Core Offer / Hook) */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold tracking-tight text-foreground">
            Campaign Overview
          </h3>

          <div className="space-y-3">
            <CampaignOverviewCard
              title="Primary Goal"
              hint="What this campaign should achieve and how we measure success."
              value={campaign.goal}
              placeholder="Click to write the goal, or click Ask AI to draft it…"
              canEdit={!readOnly}
              onSave={handleSaveGoal}
              onAskAi={(latestDraft) => {
                void onAskAssistantPrompt({
                  prompt: buildOverviewFieldAiPrompt({
                    campaignName: campaign.name,
                    fieldLabel: "Primary Goal",
                    currentDraft: latestDraft,
                    goal: campaign.goal,
                    offerSummary: campaign.offerSummary,
                  }),
                });
              }}
            />
            <CampaignOverviewCard
              title="Core Offer / Hook"
              hint="The main promise, incentive, or reason to act now."
              value={campaign.offerSummary}
              placeholder="Click to write the offer or hook, or click Ask AI to draft it…"
              canEdit={!readOnly}
              onSave={handleSaveOffer}
              onAskAi={(latestDraft) => {
                void onAskAssistantPrompt({
                  prompt: buildOverviewFieldAiPrompt({
                    campaignName: campaign.name,
                    fieldLabel: "Core Offer / Hook",
                    currentDraft: latestDraft,
                    goal: campaign.goal,
                    offerSummary: campaign.offerSummary,
                  }),
                });
              }}
            />
          </div>
        </section>

        {/* Section 2: Blank Plan Starter OR Compact Expandable Suggested Deliverables */}
        {isBlankPlan ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-card/40 px-6 py-12 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="size-5" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-base font-semibold text-foreground">
                Ready to plan this campaign
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Answer GIA in the chat on the right. Once your direction is
                locked, your tailored Suggested Deliverables cards will appear right here —
                no extra documents are created until you&apos;re ready.
              </p>
            </div>
            {!readOnly && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="cursor-pointer gap-1.5 rounded-lg text-xs"
                  onClick={() => triggerPlanAssistant("initial")}
                >
                  <Sparkles className="size-3.5 text-primary" />
                  <span>Plan with GIA</span>
                </Button>
                {onCreateBlankDoc && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="cursor-pointer gap-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground"
                    onClick={onCreateBlankDoc}
                  >
                    <FileText className="size-3.5" />
                    <span>New Blank Doc</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : (
          <section className="space-y-3">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold tracking-tight text-foreground">
                  Suggested Deliverables
                </h3>
                <span className="text-xs font-medium tabular-nums text-muted-foreground">
                  {doneCount} of {deliverables.length} done · {progressPct}%
                </span>
              </div>
              <Progress value={progressPct} className="h-1.5" />
            </div>

            <div className="space-y-2.5">
              {deliverables.map((deliverable) => {
                const matchedDoc = resolveDeliverableDoc(canvasItems, deliverable);
                return (
                  <CampaignDeliverableCard
                    key={deliverable.id}
                    deliverable={deliverable}
                    matchedDoc={matchedDoc}
                    readOnly={readOnly}
                    busy={busyId === deliverable.id}
                    onToggleDone={(d, checked) => void handleToggleDone(d, checked)}
                    onSaveContent={handleSaveDeliverableContent}
                    onAskAi={(d, latestContent) => {
                      void onAskAssistantPrompt({
                        deliverableTitle: d.title,
                        canvasItemId: matchedDoc?._id ?? d.canvasItemId,
                        prompt: buildDeliverableAiPrompt({
                          campaignName: campaign.name,
                          deliverable: d,
                          currentDraft: latestContent,
                          goal: campaign.goal,
                          offerSummary: campaign.offerSummary,
                        }),
                      });
                    }}
                    onOpenFullDoc={(d, doc) => void onOpenOrCreateDeliverableDoc(d, doc)}
                    onRemove={handleRemoveDeliverable}
                  />
                );
              })}
            </div>

            {!readOnly && (
              <div className="pt-1">
                {!addingOpen ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="cursor-pointer gap-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => setAddingOpen(true)}
                    >
                      <Plus className="size-3.5" />
                      <span>Add Deliverable</span>
                    </Button>
                    {onCreateBlankDoc && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="cursor-pointer gap-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground"
                        onClick={onCreateBlankDoc}
                      >
                        <FileText className="size-3.5" />
                        <span>New Blank Doc</span>
                      </Button>
                    )}
                  </div>
                ) : (
                  <form
                    onSubmit={handleAddDeliverable}
                    className="space-y-2.5 rounded-xl border bg-card/70 p-4"
                  >
                    <Input
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder={`${campaign.name} — Deliverable Title`}
                      aria-label="Deliverable title"
                      required
                    />
                    <Textarea
                      rows={2}
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      placeholder="What should this deliverable cover? (channel, goal, key CTA)"
                      aria-label="Deliverable description"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setAddingOpen(false);
                          setNewTitle("");
                          setNewDesc("");
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={addingBusy || !newTitle.trim()}
                      >
                        {addingBusy ? "Adding..." : "Add Deliverable"}
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </section>
        )}

        {/* Section 3: Extra Non-Deliverable Campaign Docs */}
        {extraDocs.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold tracking-tight text-foreground">
                Campaign Docs
              </h3>
              <span className="text-xs tabular-nums text-muted-foreground">
                {extraDocs.length} {extraDocs.length === 1 ? "doc" : "docs"}
              </span>
            </div>
            <div className="space-y-2">
              {extraDocs.map((doc) => (
                <button
                  key={doc._id}
                  type="button"
                  onClick={() => onOpenCanvasDoc(doc._id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border bg-card/75 px-4 py-2.5 text-left transition hover:border-primary/35 hover:bg-card"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <FileText className="size-4 shrink-0 text-primary" />
                    <span className="truncate text-xs font-medium text-foreground">
                      {doc.title}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
                    Open Doc
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
