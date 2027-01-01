import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "convex/react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Pencil,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  splitFoundationCardsForFocus,
  type FoundationCardDef,
  type FoundationCardStatus,
  type FoundationCustomerType,
} from "@/convex/lib/foundation_cards.ts";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { FormattedCardText } from "@/components/formatted-card-text.tsx";
import MarkdownContent from "@/components/markdown-content.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

export type FoundationCardRow = {
  cardKey: string;
  content: string;
  status: FoundationCardStatus;
  sourceKind?: string;
  updatedAt?: string;
};

export type FoundationCardsPanelProps = {
  workspaceId: Id<"workspaces">;
  stageId: string;
  stageTitle: string;
  stageSubtitle?: string;
  categoryLabel: string;
  customerType: FoundationCustomerType;
  cards: FoundationCardRow[] | undefined;
  feedsDestinations: readonly string[];
  assignedAgentCount: number;
  archived: boolean;
  askingActionKey: string | null;
  onAskCardAi: (card: FoundationCardDef, liveContent?: string) => void;
  legacyDoc?: { title: string; content: string } | null;
  onRegisterCardFlush?: (fn: (() => Promise<void>) | null) => void;
};

const CUSTOMER_FOCUS_LABELS: Record<FoundationCustomerType, string> = {
  b2b: "Showing: B2B",
  b2c: "Showing: B2C",
  both: "Showing: Both (B2B & B2C)",
};

const BASE_CARD_FEEDS = ["Strategy Room", "Company Vault", "Campaigns"] as const;

const SYNCED_ON_TOOLTIP =
  "Active across Strategy Room, Company Vault, Campaigns & AI team (locked from re-scans)";
const SYNCED_OFF_TOOLTIP =
  "Mark Active to feed this card everywhere and lock it from re-scans";

function FoundationSingleCard({
  workspaceId,
  def,
  row,
  isHiddenSegment,
  archived,
  askingActionKey,
  onAskCardAi,
  onRegisterFlush,
}: {
  workspaceId: Id<"workspaces">;
  def: FoundationCardDef;
  row: FoundationCardRow | undefined;
  isHiddenSegment: boolean;
  archived: boolean;
  askingActionKey: string | null;
  onAskCardAi: (card: FoundationCardDef, liveContent?: string) => void;
  onRegisterFlush: (cardKey: string, fn: (() => Promise<void>) | null) => void;
}) {
  const saveCard = useMutation(api.foundations.saveFoundationCard);
  const setCardSynced = useMutation(api.foundations.setFoundationCardSynced);

  const serverContent = row?.content ?? "";
  const isSynced = row?.status === "synced";
  const actionKey = `card:${def.cardKey}`;
  const isAsking = askingActionKey === actionKey;

  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(serverContent);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [toggling, setToggling] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const draftRef = useRef(serverContent);
  const lastSavedRef = useRef(serverContent);
  const prevServerContentRef = useRef(serverContent);
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const cancellingRef = useRef(false);

  useEffect(() => {
    if (serverContent !== prevServerContentRef.current) {
      prevServerContentRef.current = serverContent;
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
      const len = el.value.length;
      el.setSelectionRange(len, len);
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
      if (archived) return true;
      if (inFlightSaveRef.current) {
        await inFlightSaveRef.current;
      }
      if (textToSave === lastSavedRef.current) {
        return true;
      }
      setSaving(true);
      const promise = (async () => {
        try {
          await saveCard({
            workspaceId,
            cardKey: def.cardKey,
            content: textToSave,
            sourceKind: "manual",
          });
          lastSavedRef.current = textToSave;
          flashSaved();
          return true;
        } catch (error) {
          toast.error(getErrorMessage(error, `Could not save "${def.title}"`));
          return false;
        } finally {
          setSaving(false);
          inFlightSaveRef.current = null;
        }
      })();
      inFlightSaveRef.current = promise;
      return promise;
    },
    [archived, def.cardKey, def.title, flashSaved, saveCard, workspaceId],
  );

  const flushDraft = useCallback(async (): Promise<void> => {
    if (!editing && draftRef.current === lastSavedRef.current) return;
    await persistText(draftRef.current);
  }, [editing, persistText]);

  useEffect(() => {
    onRegisterFlush(def.cardKey, flushDraft);
    return () => onRegisterFlush(def.cardKey, null);
  }, [def.cardKey, flushDraft, onRegisterFlush]);

  const enterEdit = useCallback(() => {
    if (archived) return;
    cancellingRef.current = false;
    setDraftText(serverContent);
    draftRef.current = serverContent;
    lastSavedRef.current = serverContent;
    setEditing(true);
  }, [archived, serverContent]);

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
    const latestContent =
      editing || draftRef.current !== lastSavedRef.current
        ? draftRef.current
        : serverContent;
    if (editing || draftRef.current !== lastSavedRef.current) {
      await finishEdit();
    }
    onAskCardAi(def, latestContent);
  }, [def, editing, finishEdit, onAskCardAi, serverContent]);

  const handleToggleSynced = useCallback(
    async (nextSynced: boolean) => {
      if (archived || toggling) return;
      setToggling(true);
      try {
        if (editing || draftRef.current !== lastSavedRef.current) {
          const savedOk = await persistText(draftRef.current);
          if (!savedOk) return;
        }
        const effectiveContent =
          editing || lastSavedRef.current !== serverContent
            ? draftRef.current
            : serverContent;
        if (nextSynced && effectiveContent.trim().length === 0) {
          toast.info("Add a short note to this card before marking it Active.");
          return;
        }
        await setCardSynced({
          workspaceId,
          cardKey: def.cardKey,
          synced: nextSynced,
        });
        if (editing) {
          setEditing(false);
        }
        flashSaved();
      } catch (error) {
        toast.error(getErrorMessage(error, `Could not update "${def.title}"`));
      } finally {
        setToggling(false);
      }
    },
    [
      archived,
      def.cardKey,
      def.title,
      editing,
      flashSaved,
      persistText,
      serverContent,
      setCardSynced,
      toggling,
      workspaceId,
    ],
  );

  const segmentHiddenLabel =
    def.segment === "b2b" ? "B2B only · hidden" : "B2C only · hidden";

  return (
    <article
      className={cn(
        "rounded-xl border bg-card p-4 transition-colors",
        isHiddenSegment
          ? "border-dashed border-border/80 bg-muted/20 opacity-75"
          : isSynced
            ? "border-border/80 shadow-[inset_2.5px_0_0_#10b981]"
            : "border-border/80",
      )}
    >
      {/* Card Header */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              {def.title}
            </h2>
            {isHiddenSegment && (
              <span className="inline-flex shrink-0 items-center rounded-full border border-dashed border-border bg-muted/60 px-2 py-0 text-[10px] font-medium text-muted-foreground">
                {segmentHiddenLabel}
              </span>
            )}
          </div>
          <p className="text-xs leading-snug text-muted-foreground">{def.hint}</p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {(saving || toggling) && (
            <span className="inline-flex items-center gap-1 pr-1 text-[11px] text-muted-foreground">
              <Spinner className="size-3" />
              <span>{toggling ? "Updating…" : "Saving…"}</span>
            </span>
          )}
          {!saving && !toggling && savedNotice && (
            <span className="inline-flex items-center gap-0.5 pr-1 text-[11px] text-muted-foreground">
              <Check className="size-3 text-emerald-500" />
              <span>Saved</span>
            </span>
          )}

          {!archived && (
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

          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={archived || saving || askingActionKey !== null}
            onMouseDown={editing ? (e) => e.preventDefault() : undefined}
            onClick={() => void handleAskAiClick()}
            className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-xs text-primary hover:bg-primary/10 hover:text-primary"
          >
            {isAsking ? (
              <Spinner className="size-3" />
            ) : (
              <Sparkles className="size-3" />
            )}
            <span>Ask AI</span>
          </Button>

          <label
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors select-none",
              archived || toggling
                ? "cursor-not-allowed opacity-65"
                : "cursor-pointer",
              isSynced
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-border/70 bg-background/70 text-muted-foreground hover:text-foreground",
            )}
            title={isSynced ? SYNCED_ON_TOOLTIP : SYNCED_OFF_TOOLTIP}
          >
            <Switch
              size="sm"
              checked={isSynced}
              disabled={archived || toggling}
              onCheckedChange={(checked) => void handleToggleSynced(checked)}
              aria-label={`Toggle ${def.title} Active status`}
              className="cursor-pointer data-[state=checked]:bg-emerald-500"
            />
            <span>{isSynced ? "Active" : "Draft"}</span>
          </label>
        </div>
      </div>

      {/* Card Body: Read state or inline edit */}
      {editing ? (
        <div className="space-y-1.5">
          <Textarea
            ref={textareaRef}
            value={draftText}
            disabled={archived}
            placeholder={def.placeholder}
            aria-label={def.title}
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
            className="min-h-[96px] resize-y rounded-lg border-border/80 bg-background text-sm leading-relaxed focus-visible:border-primary/60 focus-visible:ring-primary/20"
          />
          <p className="text-[11px] text-muted-foreground/80">
            Saves automatically when you click away · Press Esc to cancel changes
          </p>
        </div>
      ) : serverContent.trim().length > 0 ? (
        <FormattedCardText
          text={serverContent}
          onEdit={enterEdit}
          disabled={archived}
        />
      ) : (
        <button
          type="button"
          disabled={archived}
          onClick={enterEdit}
          className={cn(
            "w-full rounded-lg border border-dashed border-border/80 bg-background/60 px-3 py-3 text-left text-xs leading-relaxed text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            archived
              ? "cursor-default"
              : "cursor-text hover:border-border hover:bg-foreground/5 hover:text-foreground/80",
          )}
        >
          {def.placeholder}
        </button>
      )}
    </article>
  );
}

export default function FoundationCardsPanel({
  workspaceId,
  stageId,
  stageTitle,
  stageSubtitle,
  categoryLabel,
  customerType,
  cards,
  feedsDestinations,
  assignedAgentCount,
  archived,
  askingActionKey,
  onAskCardAi,
  legacyDoc,
  onRegisterCardFlush,
}: FoundationCardsPanelProps) {
  const [showHidden, setShowHidden] = useState(false);
  const [legacyOpen, setLegacyOpen] = useState(false);
  const flushersRef = useRef<Map<string, () => Promise<void>>>(new Map());

  const registerCardFlush = useCallback(
    (cardKey: string, fn: (() => Promise<void>) | null) => {
      if (fn) {
        flushersRef.current.set(cardKey, fn);
      } else {
        flushersRef.current.delete(cardKey);
      }
    },
    [],
  );

  useEffect(() => {
    if (!onRegisterCardFlush) return;
    onRegisterCardFlush(async () => {
      const fns = Array.from(flushersRef.current.values());
      await Promise.all(fns.map((fn) => fn()));
    });
    return () => {
      onRegisterCardFlush(null);
    };
  }, [onRegisterCardFlush]);

  const { visible, hidden } = useMemo(
    () => splitFoundationCardsForFocus(stageId, customerType),
    [stageId, customerType],
  );

  const cardsByKey = useMemo(() => {
    const map = new Map<string, FoundationCardRow>();
    for (const row of cards ?? []) {
      map.set(row.cardKey, row);
    }
    return map;
  }, [cards]);

  const visibleTotal = visible.length;
  const visibleSyncedCount = useMemo(
    () => visible.filter((def) => cardsByKey.get(def.cardKey)?.status === "synced").length,
    [visible, cardsByKey],
  );
  const visibleFilledCount = useMemo(
    () =>
      visible.filter((def) => {
        const row = cardsByKey.get(def.cardKey);
        return Boolean(row && row.content.trim().length > 0);
      }).length,
    [visible, cardsByKey],
  );

  const allSynced = visibleTotal > 0 && visibleSyncedCount === visibleTotal;
  const hasAnyProgress = visibleFilledCount > 0 || visibleSyncedCount > 0;
  const statusPillText = allSynced
    ? `All Active (${visibleSyncedCount}/${visibleTotal})`
    : hasAnyProgress
      ? `${visibleSyncedCount}/${visibleTotal} Active`
      : "Not started";
  const statusDotClass = allSynced
    ? "bg-emerald-500"
    : hasAnyProgress
      ? "bg-amber-500"
      : "border-[1.5px] border-muted-foreground/45 bg-transparent";

  const feedPills = useMemo(() => {
    const set = new Set<string>(BASE_CARD_FEEDS);
    for (const dest of feedsDestinations) {
      const clean = dest.trim();
      if (clean && !/^company vault/i.test(clean)) {
        set.add(clean);
      }
    }
    return Array.from(set);
  }, [feedsDestinations]);

  const hasLegacyContent = Boolean(legacyDoc && legacyDoc.content.trim().length > 0);

  return (
    <div>
      {/* Calm Stage Header */}
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="font-serif text-xl font-semibold tracking-tight text-foreground">
            {stageTitle}
          </h1>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {stageSubtitle || categoryLabel}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums",
            allSynced
              ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
              : hasAnyProgress
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                : "bg-muted text-muted-foreground",
          )}
        >
          <span className={cn("size-1.5 rounded-full", statusDotClass)} />
          <span>{statusPillText}</span>
        </span>
      </header>

      {/* Quiet Feeds & Focus Filter Strip */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/25 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-muted-foreground">Active cards feed:</span>
          {feedPills.map((dest) => (
            <span
              key={dest}
              className="rounded-full border border-border/70 bg-card px-2 py-0.5 text-[11px] font-medium text-foreground/85"
            >
              {dest}
            </span>
          ))}
          {assignedAgentCount > 0 && (
            <span className="rounded-full border border-border/70 bg-card px-2 py-0.5 text-[11px] font-medium text-foreground/85">
              + {assignedAgentCount} AI {assignedAgentCount === 1 ? "Agent" : "Agents"}
            </span>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <span className="rounded-full border border-border/70 bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            {CUSTOMER_FOCUS_LABELS[customerType]}
          </span>
          {hidden.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setShowHidden((prev) => !prev)}
              className="h-6 cursor-pointer gap-1 rounded-full px-2 text-[11px] font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            >
              {showHidden ? (
                <EyeOff className="size-3" />
              ) : (
                <Eye className="size-3" />
              )}
              <span>
                {showHidden
                  ? `Hide skipped (${hidden.length})`
                  : `Show hidden (${hidden.length})`}
              </span>
            </Button>
          )}
        </div>
      </div>

      {/* Cards Stack */}
      {cards === undefined ? (
        <div className="space-y-3">
          {visible.slice(0, 4).map((def) => (
            <Skeleton key={def.cardKey} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((def) => (
            <FoundationSingleCard
              key={def.cardKey}
              workspaceId={workspaceId}
              def={def}
              row={cardsByKey.get(def.cardKey)}
              isHiddenSegment={false}
              archived={archived}
              askingActionKey={askingActionKey}
              onAskCardAi={onAskCardAi}
              onRegisterFlush={registerCardFlush}
            />
          ))}

          {showHidden && hidden.length > 0 && (
            <div className="space-y-3 pt-2">
              {hidden.map((def) => (
                <FoundationSingleCard
                  key={def.cardKey}
                  workspaceId={workspaceId}
                  def={def}
                  row={cardsByKey.get(def.cardKey)}
                  isHiddenSegment
                  archived={archived}
                  askingActionKey={askingActionKey}
                  onAskCardAi={onAskCardAi}
                  onRegisterFlush={registerCardFlush}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Quiet Collapsible Legacy Document Fallback (Zero Data Loss) */}
      {hasLegacyContent && legacyDoc && (
        <section className="mt-6 rounded-xl border border-border/70 bg-muted/15">
          <button
            type="button"
            aria-expanded={legacyOpen}
            onClick={() => setLegacyOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              {legacyOpen ? (
                <ChevronDown className="size-3.5 shrink-0" />
              ) : (
                <ChevronRight className="size-3.5 shrink-0" />
              )}
              <span className="truncate">View previous document</span>
            </span>
            {legacyDoc.title && (
              <span className="max-w-[200px] truncate text-[11px] font-normal text-muted-foreground/80">
                {legacyDoc.title}
              </span>
            )}
          </button>
          {legacyOpen && (
            <div className="border-t border-border/60 bg-card/70 px-4 py-4">
              <MarkdownContent
                text={legacyDoc.content}
                className="space-y-3 text-sm leading-relaxed"
              />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
