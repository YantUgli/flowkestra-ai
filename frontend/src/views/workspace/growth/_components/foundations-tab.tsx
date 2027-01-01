import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useExitAutosave } from "@/hooks/use-exit-autosave.ts";
import { ArrowLeft, Check, ChevronDown, ChevronRight, Presentation, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import {
  splitFoundationCardsForFocus,
  type FoundationCardDef,
  type FoundationCustomerType,
} from "@/convex/lib/foundation_cards.ts";
import {
  CORE_FOUNDATION_STAGE_IDS,
  getEvergreenStagesByCategory,
  getStageStepsForFocus,
  type FoundationCategoryId,
  type GrowthStageDef,
} from "@/convex/lib/growth_checklist.ts";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import NotionBlockEditor from "@/components/lazy-notion-block-editor.tsx";
import MarkdownContent from "@/components/markdown-content.tsx";
import { PresentationOverlayShell } from "@/components/presentation-chrome.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { formatUpdatedLabel } from "./crm-shared-helpers.ts";
import FoundationCardsPanel, { type FoundationCardRow } from "./foundation-cards-panel.tsx";

export type FoundationsTabProps = {
  workspaceId: Id<"workspaces">;
  room: { _id: Id<"rooms">; name: string; status?: "active" | "archived" } | undefined | null;
  canvasItems: Doc<"projectCanvasItems">[] | undefined;
  selectedStageId: string | null;
  onSelectStage: (stageId: string | null) => void;
  onAskGrowthAssistant: (
    stageId: string,
    prompt: string,
    opts?: { hiddenFromFeed?: boolean },
  ) => Promise<void> | void;
  onActiveCanvasChange?: (canvasItemId: Id<"projectCanvasItems"> | undefined) => void;
  presentationChatPanel?: React.ReactNode;
  onPresentingChange?: (presenting: boolean) => void;
};

type StageUiStatus = "synced" | "draft" | "todo";

const CORE_FOUNDATION_STAGE_ID_SET = new Set<string>(CORE_FOUNDATION_STAGE_IDS);

const GENERIC_STARTER_TITLES = new Set([
  "brand & growth foundations",
  "foundations",
  "untitled document",
]);

const RAIL_CATEGORY_LABELS: Record<FoundationCategoryId, { label: string; badge?: string }> = {
  discovery: { label: "1. Discovery", badge: "Start First" },
  core_foundations: { label: "2. Core Foundations", badge: "Essentials" },
  channels_sales: { label: "3. Channels & Sales" },
  retention_scale: { label: "4. Retention & Scale" },
};

const FOUNDATION_SYNC_DESTINATIONS = [
  "Strategy Room",
  "Company Vault",
  "Campaigns",
  "Pages & Social",
  "AI Employees",
] as const;

function resolveMatchedDoc(
  canvasItems: Doc<"projectCanvasItems">[] | undefined,
  stage: GrowthStageDef,
  savedDocTitle?: string,
): Doc<"projectCanvasItems"> | undefined {
  if (!canvasItems || canvasItems.length === 0) return undefined;
  const docItems = canvasItems.filter((item) => item.kind === "doc");
  if (docItems.length === 0) return undefined;

  // 1. Canonical stage link always wins.
  const canonical = docItems.find((item) => item.foundationStageId === stage.id);
  if (canonical) return canonical;

  // 2. Saved docTitle from checklist item.
  const targetTitle = savedDocTitle?.trim().toLowerCase();
  if (targetTitle) {
    const bySavedTitle = docItems.find(
      (item) =>
        (!item.foundationStageId || item.foundationStageId === stage.id) &&
        item.title.trim().toLowerCase() === targetTitle,
    );
    if (bySavedTitle) return bySavedTitle;
  }

  // 3. Stage title match.
  const stageTitleLower = stage.title.toLowerCase();
  const byStageTitle = docItems.find(
    (item) =>
      (!item.foundationStageId || item.foundationStageId === stage.id) &&
      item.title.toLowerCase().includes(stageTitleLower),
  );
  if (byStageTitle) return byStageTitle;

  // 4. Keyword fallback (never hijack generic starter stubs or docs linked to another stage).
  return docItems.find((item) => {
    if (item.foundationStageId && item.foundationStageId !== stage.id) return false;
    const lower = item.title.trim().toLowerCase();
    if (GENERIC_STARTER_TITLES.has(lower)) return false;
    return stage.docKeywords.some((kw) => lower.includes(kw));
  });
}

function extractCleanSnippet(
  content: string | undefined,
  fallbackNote: string | undefined,
  stageTitle: string,
): string | null {
  const stageLower = stageTitle.trim().toLowerCase();
  if (content && content.trim().length > 0) {
    const lines = content.replace(/\r\n/g, "\n").split("\n");
    for (const rawLine of lines) {
      const cleaned = rawLine
        .replace(/<[^>]+>/g, " ")
        .replace(/^#{1,6}\s+/, "")
        .replace(/^[-*+•]\s+/, "")
        .replace(/^\d+[.)]\s+/, "")
        .replace(/^>\s+/, "")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/__([^_]+)__/g, "$1")
        .replace(/\*([^*]+)\*/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
      if (!cleaned || /^[-*_]{3,}$/.test(cleaned)) continue;
      if (cleaned.toLowerCase() === stageLower) continue;
      if (cleaned.length < 4) continue;
      return cleaned.slice(0, 120);
    }
  }
  const note = fallbackNote?.replace(/\s+/g, " ").trim();
  if (note && note.length >= 4) {
    return note.slice(0, 120);
  }
  return null;
}

function FoundationDocEditor({
  doc,
  stageTitle,
  archived,
  onSaveStateChange,
  onRegisterFlush,
}: {
  doc: Doc<"projectCanvasItems">;
  stageTitle: string;
  archived: boolean;
  onSaveStateChange: (state: "idle" | "unsaved" | "saving" | "saved") => void;
  onRegisterFlush: (fn: (() => Promise<void>) | null) => void;
}) {
  const updateItem = useMutation(api.projects.updateCanvasItem);

  const {
    editorValue,
    saveState: exitState,
    handleChange,
    flushSave,
    handleBlurCapture,
  } = useExitAutosave({
    serverValue: doc.content,
    entityKey: doc._id,
    disabled: archived,
    saveErrorMessage: "Could not save Foundation",
    onSave: async (nextContent) => {
      await updateItem({
        itemId: doc._id,
        title: doc.title,
        content: nextContent,
      });
    },
  });

  useEffect(() => {
    if (exitState === "saving") onSaveStateChange("saving");
    else if (exitState === "dirty" || exitState === "error") onSaveStateChange("unsaved");
    else onSaveStateChange("saved");
  }, [exitState, onSaveStateChange]);

  useEffect(() => {
    onRegisterFlush(async () => {
      await flushSave();
    });
    return () => {
      onRegisterFlush(null);
    };
  }, [onRegisterFlush, flushSave]);

  return (
    <div
      className="min-h-[360px] overflow-hidden rounded-xl border bg-card shadow-xs"
      onBlurCapture={handleBlurCapture}
    >
      <NotionBlockEditor
        frameless
        fullWidth
        value={editorValue}
        disabled={archived}
        registerBridge
        quoteSourceLabel={stageTitle}
        onChange={handleChange}
      />
    </div>
  );
}

export default function FoundationsTab({
  workspaceId,
  room,
  canvasItems,
  selectedStageId,
  onSelectStage,
  onAskGrowthAssistant,
  onActiveCanvasChange,
  presentationChatPanel,
  onPresentingChange,
}: FoundationsTabProps) {
  const state = useQuery(
    api.growth_checklist.getState,
    room ? { workspaceId, roomId: room._id } : "skip",
  );
  const briefing = useQuery(api.foundations.getFoundationsBriefing, { workspaceId });
  const cardOverview = useQuery(api.foundations.getFoundationCardOverview, { workspaceId });
  const stageCardsData = useQuery(
    api.foundations.getFoundationCardsForStageQuery,
    selectedStageId ? { workspaceId, stageId: selectedStageId } : "skip",
  );
  const ensureFoundationDoc = useMutation(api.foundations.ensureFoundationDoc);
  const setFoundationLive = useMutation(api.foundations.setFoundationLive);

  const [togglingLive, setTogglingLive] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "unsaved" | "saving" | "saved">("idle");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [manualWriteStageIds, setManualWriteStageIds] = useState<Set<string>>(() => new Set());
  const [startingManualForId, setStartingManualForId] = useState<string | null>(null);
  const [askingActionKey, setAskingActionKey] = useState<string | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<
    Partial<Record<FoundationCategoryId, boolean>>
  >({});

  const flushEditorRef = useRef<(() => Promise<void>) | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const prevSelectedStageRef = useRef<string | null>(null);

  const registerFlush = useCallback((fn: (() => Promise<void>) | null) => {
    flushEditorRef.current = fn;
  }, []);

  const flashNotice = useCallback((text: string) => {
    setStatusNotice(text);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setStatusNotice(null);
      noticeTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    onPresentingChange?.(presenting);
    return () => {
      onPresentingChange?.(false);
    };
  }, [onPresentingChange, presenting]);

  const docCanvasItems = useMemo(
    () => (canvasItems ?? []).filter((item) => item.kind === "doc"),
    [canvasItems],
  );

  const effectiveCustomerType: FoundationCustomerType =
    stageCardsData?.customerType ?? cardOverview?.customerType ?? state?.customerType ?? "both";

  const categoryGroups = useMemo(() => {
    if (!state) return [];
    return getEvergreenStagesByCategory(state.customerType);
  }, [state]);

  const stageMetaById = useMemo(() => {
    const map = new Map<
      string,
      {
        stage: GrowthStageDef;
        categoryId: FoundationCategoryId;
        categoryLabel: string;
        matchedDoc: Doc<"projectCanvasItems"> | undefined;
        hasContent: boolean;
        status: StageUiStatus;
        isEssential: boolean;
        snippet: string | null;
        updatedIso: string | undefined;
        syncedCardCount: number | undefined;
        filledCardCount: number | undefined;
        totalVisibleCards: number | undefined;
      }
    >();
    if (!state) return map;

    for (const group of categoryGroups) {
      const catMeta = RAIL_CATEGORY_LABELS[group.category.id];
      for (const stage of group.stages) {
        const saved = state.itemsById[stage.id];
        const matchedDoc = resolveMatchedDoc(docCanvasItems, stage, saved?.docTitle);
        const hasContent = Boolean(matchedDoc && matchedDoc.content.trim().length > 0);
        const cardOv = cardOverview?.stages[stage.id];
        const status: StageUiStatus = cardOv
          ? cardOv.status
          : saved?.status === "done"
            ? "synced"
            : saved?.status === "in_progress" || hasContent
              ? "draft"
              : "todo";
        const isEssential =
          stage.foundationCategory === "discovery" || CORE_FOUNDATION_STAGE_ID_SET.has(stage.id);
        const snippet =
          status === "todo"
            ? null
            : extractCleanSnippet(matchedDoc?.content, saved?.note, stage.title);
        const updatedIso = matchedDoc?.updatedAt ?? saved?.updatedAt;

        map.set(stage.id, {
          stage,
          categoryId: group.category.id,
          categoryLabel: catMeta.label,
          matchedDoc,
          hasContent,
          status,
          isEssential,
          snippet,
          updatedIso,
          syncedCardCount: cardOv?.syncedCount,
          filledCardCount: cardOv?.filledCount,
          totalVisibleCards: cardOv?.totalVisible,
        });
      }
    }
    return map;
  }, [state, categoryGroups, docCanvasItems, cardOverview]);

  const selectedMeta = selectedStageId ? (stageMetaById.get(selectedStageId) ?? null) : null;
  const selectedCanvasId = selectedMeta?.matchedDoc?._id;

  useEffect(() => {
    onActiveCanvasChange?.(selectedStageId ? selectedCanvasId : undefined);
  }, [onActiveCanvasChange, selectedStageId, selectedCanvasId]);

  useEffect(() => {
    if (selectedStageId && selectedStageId !== prevSelectedStageRef.current && selectedMeta) {
      const catId = selectedMeta.categoryId;
      setExpandedCategories((prev) => (prev[catId] === true ? prev : { ...prev, [catId]: true }));
    }
    prevSelectedStageRef.current = selectedStageId;
  }, [selectedStageId, selectedMeta]);

  const toggleCategoryExpanded = useCallback(
    (categoryId: FoundationCategoryId, currentExpanded: boolean) => {
      setExpandedCategories((prev) => ({
        ...prev,
        [categoryId]: !currentExpanded,
      }));
    },
    [],
  );

  const handleSelectStageItem = useCallback(
    (nextStageId: string | null) => {
      setSaveState("idle");
      setStatusNotice(null);
      setPresenting(false);
      setMobileRailOpen(false);
      onSelectStage(nextStageId);
    },
    [onSelectStage],
  );

  const handleTriggerAssistant = useCallback(
    async (
      stageId: string,
      prompt: string,
      actionKey: string,
      opts?: { hiddenFromFeed?: boolean },
    ) => {
      if (askingActionKey) return;
      setAskingActionKey(actionKey);
      try {
        await onAskGrowthAssistant(stageId, prompt, opts);
      } finally {
        setAskingActionKey(null);
      }
    },
    [askingActionKey, onAskGrowthAssistant],
  );

  const handleWriteManually = useCallback(
    async (stageId: string) => {
      if (startingManualForId || room?.status === "archived") return;
      setStartingManualForId(stageId);
      try {
        await ensureFoundationDoc({ workspaceId, stageId });
        setManualWriteStageIds((prev) => {
          const next = new Set(prev);
          next.add(stageId);
          return next;
        });
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not open editor for this Foundation"));
      } finally {
        setStartingManualForId(null);
      }
    },
    [startingManualForId, room?.status, ensureFoundationDoc, workspaceId],
  );

  const handleToggleLive = useCallback(
    async (nextLive: boolean) => {
      if (!selectedMeta || togglingLive || room?.status === "archived") return;
      setTogglingLive(true);
      try {
        if (flushEditorRef.current) {
          await flushEditorRef.current();
        }
        await setFoundationLive({
          workspaceId,
          stageId: selectedMeta.stage.id,
          live: nextLive,
          ...(selectedMeta.matchedDoc ? { canvasItemId: selectedMeta.matchedDoc._id } : {}),
        });
        flashNotice(nextLive ? "Active ✓" : "Moved to Draft");
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not update card status"));
      } finally {
        setTogglingLive(false);
      }
    },
    [selectedMeta, togglingLive, room?.status, setFoundationLive, workspaceId, flashNotice],
  );

  if (room === undefined || (room !== null && state === undefined)) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-11 shrink-0 items-center justify-between border-b px-4">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="space-y-3 border-b bg-muted/15 p-3 lg:w-[340px] lg:shrink-0 lg:border-r lg:border-b-0">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-8 w-full rounded-lg" />
            ))}
          </div>
          <div className="flex-1 p-6 md:p-8">
            <div className="mx-auto max-w-[700px] space-y-5">
              <Skeleton className="h-40 w-full rounded-xl" />
              <Skeleton className="h-56 w-full rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (room === null || !state) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-muted-foreground">
        Loading Marketing Foundations...
      </div>
    );
  }

  const isArchived = room.status === "archived";

  const applicableMetas = Array.from(stageMetaById.values()).filter(
    (m) => (state.itemsById[m.stage.id]?.status ?? "todo") !== "na",
  );
  const useCardRollup = Boolean(cardOverview);
  const syncedCount = useCardRollup
    ? applicableMetas.filter((m) => m.status === "synced").length
    : (briefing?.summary.liveCount ??
      applicableMetas.filter((m) => m.status === "synced").length);
  const draftingCount = useCardRollup
    ? applicableMetas.filter((m) => m.status === "draft").length
    : (briefing?.summary.draftingCount ??
      applicableMetas.filter((m) => m.status === "draft").length);
  const totalCount = useCardRollup
    ? applicableMetas.length
    : (briefing?.summary.totalCount ?? applicableMetas.length);
  const todoCount = Math.max(0, totalCount - syncedCount - draftingCount);
  const essentialSyncedCount = useCardRollup
    ? applicableMetas.filter((m) => m.isEssential && m.status === "synced").length
    : (briefing?.summary.essentialLiveCount ??
      applicableMetas.filter((m) => m.isEssential && m.status === "synced").length);
  const essentialTotalCount = useCardRollup
    ? applicableMetas.filter((m) => m.isEssential).length
    : (briefing?.summary.essentialTotalCount ??
      applicableMetas.filter((m) => m.isEssential).length);

  const selectedStageCardsSplit = selectedMeta
    ? splitFoundationCardsForFocus(selectedMeta.stage.id, effectiveCustomerType)
    : { visible: [], hidden: [] };
  const selectedHasCardDefs =
    selectedStageCardsSplit.visible.length + selectedStageCardsSplit.hidden.length > 0;
  const activeStageCards: FoundationCardRow[] | undefined =
    selectedMeta && stageCardsData && stageCardsData.stageId === selectedMeta.stage.id
      ? stageCardsData.cards
      : undefined;
  const activeCardRowsByKey = new Map<string, FoundationCardRow>();
  for (const row of activeStageCards ?? []) {
    activeCardRowsByKey.set(row.cardKey, row);
  }
  const canPresent = Boolean(selectedMeta && (selectedHasCardDefs || selectedMeta.hasContent));

  const selectedCardSyncedCount = selectedMeta && activeStageCards
    ? selectedStageCardsSplit.visible.filter(
        (def) => activeCardRowsByKey.get(def.cardKey)?.status === "synced",
      ).length
    : selectedMeta?.syncedCardCount;
  const selectedCardTotalCount = selectedMeta && selectedHasCardDefs
    ? selectedStageCardsSplit.visible.length
    : selectedMeta?.totalVisibleCards;

  const selectedIsSynced = selectedMeta?.status === "synced";
  const selectedStatusLabel = selectedIsSynced
    ? "Active"
    : selectedMeta?.status === "draft"
      ? "Draft"
      : "Not started";
  const selectedDotClass = selectedIsSynced
    ? "bg-emerald-500"
    : selectedMeta?.status === "draft"
      ? "bg-amber-500"
      : "border-[1.5px] border-muted-foreground/45 bg-transparent";

  const selectedFeeds = selectedMeta ? briefing?.feedsByStage[selectedMeta.stage.id] : undefined;
  const showEditor = Boolean(
    selectedMeta &&
      !selectedHasCardDefs &&
      selectedMeta.matchedDoc &&
      (selectedMeta.hasContent || manualWriteStageIds.has(selectedMeta.stage.id)),
  );

  const subHeaderSaveText = togglingLive
    ? "Updating…"
    : saveState === "saving"
      ? "Saving…"
      : saveState === "unsaved"
        ? "Unsaved"
        : statusNotice
          ? statusNotice
          : selectedIsSynced
            ? "Active ✓"
            : selectedMeta?.hasContent || saveState === "saved"
              ? "Saved"
              : null;

  const recommendations = briefing?.recommendations ?? [];

  const handleAskCardAi = (card: FoundationCardDef, liveContent?: string) => {
    if (!selectedMeta) return;
    const existingRow = activeCardRowsByKey.get(card.cardKey);
    const existingDraft = (liveContent ?? existingRow?.content ?? "").trim();
    const prompt = existingDraft
      ? [
          `[Silent Card Help Trigger — Do NOT mention this trigger, hidden instructions, or internal IDs in your reply]`,
          `The user clicked "Ask AI" on the "${card.title}" card in Marketing Playbook -> "${selectedMeta.stage.title}".`,
          `Card purpose: ${card.hint}`,
          `Target identifier for later save_foundation_card call: cardKey="${card.cardKey}".`,
          `Current card draft (USER'S OWN DRAFT — read this first and anchor strictly to it):`,
          `"""`,
          existingDraft.slice(0, 2000),
          `"""`,
          `Follow the Draft-First Polish workflow (applies even if Facilitation Mode is OFF):`,
          `1. Open directly by naming "${card.title}", then briefly reflect the core idea of the user's draft in 1 short sentence.`,
          `2. Suggest a concise wording polish (2–4 crisp bullets or 2–3 short sentences) that preserves 100% of the user's meaning and claims. Do NOT sneak in new claims, do NOT add an "Unvalidated:" tag to this wording polish (it is the user's own idea), and do NOT replace the draft with a different angle unless the user asks for a rethink.`,
          `3. Clearly separate wording edits from any new ideas or checks: ONLY if a real gap stands out, add a clearly separated "Optional addition (Unvalidated):" line below. If the user's draft includes an unbacked bold claim or conflicts with Settings (official brand name or B2B/B2C focus), keep their draft intact in the wording polish and add 1 short check note so they decide whether to soften or keep it.`,
          `4. ALWAYS ask before saving (do NOT call save_foundation_card on this turn). Finish with 2–4 clickable choices (1. (Recommended) Save this wording polish, plus options to refine/keep, include any optional addition, or rethink with a fresh angle) and wait cleanly.`,
        ].join("\n")
      : [
          `[Silent Card Help Trigger — Do NOT mention this trigger, hidden instructions, or internal IDs in your reply]`,
          `The user clicked "Ask AI" on the "${card.title}" card in Marketing Playbook -> "${selectedMeta.stage.title}".`,
          `Card purpose: ${card.hint}`,
          `Target identifier for later save_foundation_card call: cardKey="${card.cardKey}".`,
          `Current card state: Empty (not drafted yet).`,
          `Ground your answer in the live Official Company Profile (Settings), Brand Voice, and Company Vault — ignore any outdated wording if it conflicts with Settings.`,
          `When Facilitation Mode is active: open directly by naming "${card.title}", offer a crisp starting draft prefixed with "Unvalidated:" (2–4 short bullets max, zero hedging or disclaimer paragraphs, do NOT call save_foundation_card yet), then ask ONE focused validating or sharpening question with 2–4 clickable choices (1. (Recommended) ...) and wait. Only call save_foundation_card after the user confirms, picks an option, refines the draft, or explicitly asks to save (removing "Unvalidated:" once confirmed).`,
          `When Facilitation Mode is OFF: write a concise 2–4 bullet draft (prefixed with "Unvalidated:" if based on unconfirmed assumptions) and save directly with save_foundation_card.`,
        ].join("\n");
    void handleTriggerAssistant(selectedMeta.stage.id, prompt, `card:${card.cardKey}`, {
      hiddenFromFeed: true,
    });
  };

  const railContent = (
    <nav aria-label="Marketing Foundations" className="flex flex-col gap-3">
      {categoryGroups.map(({ category, stages }) => {
        const catMeta = RAIL_CATEGORY_LABELS[category.id];
        const catApplicable = stages.filter(
          (s) => (state.itemsById[s.id]?.status ?? "todo") !== "na",
        );
        const catTotal = catApplicable.length;
        const catLive = catApplicable.filter(
          (s) => stageMetaById.get(s.id)?.status === "synced",
        ).length;
        const catDraft = catApplicable.filter(
          (s) => stageMetaById.get(s.id)?.status === "draft",
        ).length;
        const isComplete = catTotal > 0 && catLive === catTotal;
        const isExpanded = expandedCategories[category.id] ?? category.defaultExpanded;
        const isPriorityCard = category.id === "discovery" || category.id === "core_foundations";
        const progressPct = catTotal > 0 ? Math.round((catLive / catTotal) * 100) : 0;

        return (
          <section
            key={category.id}
            aria-label={catMeta.label}
            className={cn(
              "overflow-hidden rounded-xl border transition-colors",
              isExpanded || isPriorityCard
                ? "border-border/80 bg-card/85"
                : "border-border/60 bg-card/45 hover:border-border/80",
            )}
          >
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => toggleCategoryExpanded(category.id, isExpanded)}
              className="group flex w-full cursor-pointer flex-col gap-1.5 px-3 py-2.5 text-left transition-colors hover:bg-foreground/[0.03] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {isExpanded ? (
                    <ChevronDown className="size-3.5 shrink-0 text-muted-foreground/60 transition-opacity group-hover:text-foreground" />
                  ) : (
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/80 transition-colors group-hover:text-foreground" />
                  )}
                  <span className="truncate text-[13px] font-semibold tracking-tight text-foreground">
                    {catMeta.label}
                  </span>
                  {catMeta.badge && !isComplete && (
                    <span className="shrink-0 rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                      {catMeta.badge}
                    </span>
                  )}
                  {isComplete && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                      <Check className="size-2.5" />
                      <span>Active</span>
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {!isExpanded && catDraft > 0 && (
                    <span
                      className="inline-flex items-center gap-1 text-[10.5px] font-medium text-amber-600 dark:text-amber-400"
                      title={`${catDraft} drafting`}
                    >
                      <span className="size-1.5 rounded-full bg-amber-500" />
                      <span>{catDraft} drafting</span>
                    </span>
                  )}
                  <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                    {catLive}/{catTotal}
                  </span>
                </div>
              </div>

              <p className="line-clamp-2 pl-5 text-[11px] leading-snug text-muted-foreground">
                {category.description}
              </p>

              {(isPriorityCard || catLive > 0 || isExpanded) && (
                <div className="mt-0.5 pl-5">
                  <div className="h-1 w-full overflow-hidden rounded-full bg-muted/80">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-300",
                        isComplete ? "bg-emerald-500" : "bg-primary/70",
                      )}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </button>

            {isExpanded && (
              <div className="flex flex-col gap-0.5 border-t border-border/50 p-1.5">
                {stages.map((stage) => {
                  const meta = stageMetaById.get(stage.id);
                  if (!meta) return null;
                  const isSelected = selectedStageId === stage.id;
                  const isTodo = meta.status === "todo";
                  const dotClass =
                    meta.status === "synced"
                      ? "bg-emerald-500"
                      : meta.status === "draft"
                        ? "bg-amber-500"
                        : "border-[1.5px] border-muted-foreground/45 bg-transparent";
                  const statusTooltip =
                    meta.status === "synced"
                      ? "Active"
                      : meta.status === "draft"
                        ? "Draft"
                        : "Not started";

                  return (
                    <button
                      key={stage.id}
                      type="button"
                      aria-current={isSelected ? "page" : undefined}
                      onClick={() => handleSelectStageItem(stage.id)}
                      className={cn(
                        "flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        isSelected
                          ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                          : "hover:bg-foreground/5",
                      )}
                    >
                      <span
                        title={statusTooltip}
                        aria-label={statusTooltip}
                        className={cn("mt-1.5 size-2 shrink-0 rounded-full", dotClass)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "truncate text-xs leading-snug",
                              isSelected
                                ? "font-semibold text-foreground"
                                : isTodo
                                  ? "font-normal text-muted-foreground"
                                  : "font-medium text-foreground",
                            )}
                          >
                            {stage.title}
                          </span>
                          {meta.totalVisibleCards !== undefined && (
                            <span
                              className={cn(
                                "shrink-0 text-[10.5px] font-medium tabular-nums",
                                meta.status === "synced"
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-muted-foreground/80",
                              )}
                            >
                              {meta.syncedCardCount ?? 0}/{meta.totalVisibleCards}
                            </span>
                          )}
                        </span>
                        {!isTodo && meta.snippet && (
                          <span className="mt-0.5 block truncate text-[11px] leading-tight text-muted-foreground/80">
                            {meta.snippet}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </nav>
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      {/* Sub-header Strip */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b bg-background px-4">
        {!selectedMeta ? (
          <>
            <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                <strong className="font-semibold tabular-nums text-foreground">{syncedCount}</strong>{" "}
                Active
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground">
                <span className="size-1.5 rounded-full bg-amber-500" />
                <strong className="font-semibold tabular-nums text-foreground">
                  {draftingCount}
                </strong>{" "}
                Draft
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground">
                <span className="size-1.5 rounded-full bg-muted-foreground/45" />
                <strong className="font-semibold tabular-nums text-foreground">{todoCount}</strong>{" "}
                To Do
              </span>
            </div>
            <div className="shrink-0 text-[11.5px] text-muted-foreground tabular-nums">
              <span className="hidden sm:inline">Campaign Essentials: </span>
              <span className="sm:hidden">Essentials: </span>
              <strong className="font-semibold text-foreground">
                {essentialSyncedCount}/{essentialTotalCount}
              </strong>
            </div>
          </>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-2.5">
              {selectedHasCardDefs ? (
                <span className="inline-flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                  <span className={cn("size-1.5 shrink-0 rounded-full", selectedDotClass)} />
                  <span className="truncate font-medium text-foreground">
                    {selectedMeta.categoryLabel}
                  </span>
                  {selectedCardTotalCount !== undefined && (
                    <span className="hidden shrink-0 tabular-nums text-[11.5px] text-muted-foreground sm:inline">
                      · {selectedCardSyncedCount ?? 0}/{selectedCardTotalCount} Active
                    </span>
                  )}
                </span>
              ) : (
                <>
                  <label
                    className={cn(
                      "inline-flex items-center gap-2 select-none",
                      isArchived ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                    )}
                    title="Mark Active to feed this playbook everywhere and lock it from re-scans"
                  >
                    <Switch
                      checked={selectedIsSynced}
                      disabled={isArchived || togglingLive}
                      onCheckedChange={(checked) => void handleToggleLive(checked)}
                      aria-label={`Toggle ${selectedMeta.stage.title} Active status`}
                      className="cursor-pointer data-[state=checked]:bg-emerald-500"
                    />
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <span className={cn("size-1.5 shrink-0 rounded-full", selectedDotClass)} />
                      <span>{selectedStatusLabel}</span>
                    </span>
                  </label>

                  {subHeaderSaveText && (
                    <span className="hidden items-center gap-1 text-[11.5px] text-muted-foreground/80 sm:inline-flex">
                      {saveState === "saving" || togglingLive ? (
                        <Spinner className="size-3" />
                      ) : null}
                      <span>{subHeaderSaveText}</span>
                    </span>
                  )}
                </>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => handleSelectStageItem(null)}
                className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />
                <span className="hidden sm:inline">Foundations Home</span>
                <span className="sm:hidden">Home</span>
              </Button>
              {canPresent && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPresenting(true)}
                  className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs hover:bg-foreground/5"
                >
                  <Presentation className="size-3.5 text-primary" />
                  <span>Present</span>
                </Button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Master-Detail Split Body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Mobile Collapsible Rail Toggle */}
        <div className="shrink-0 border-b bg-muted/15 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileRailOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-medium text-foreground hover:bg-foreground/5"
          >
            <span className="flex min-w-0 items-center gap-2">
              {mobileRailOpen ? (
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
              )}
              <span className="truncate">
                {selectedMeta ? selectedMeta.stage.title : `All ${totalCount} Foundations`}
              </span>
            </span>
            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
              {syncedCount}/{totalCount} Active
            </span>
          </button>
          {mobileRailOpen && (
            <div className="max-h-72 overflow-y-auto border-t px-3 py-3">{railContent}</div>
          )}
        </div>

        {/* Desktop Calm Left Rail (4 Priority Category Cards) */}
        <aside className="hidden overflow-y-auto border-r bg-muted/15 p-3 lg:block lg:w-[340px] lg:shrink-0">
          {railContent}
        </aside>

        {/* Middle-Right Home OR Selected Document Detail */}
        <section className="min-w-0 flex-1 overflow-y-auto bg-background">
          <div className="mx-auto w-full max-w-[700px] px-5 py-6 md:px-8 md:py-7">
            {!selectedMeta ? (
              <div className="space-y-5">
                {/* GIA's Briefing Card */}
                {briefing !== undefined &&
                  (recommendations.length === 0 ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl border bg-card/60 px-4 py-2.5">
                      <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                        <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
                        <span className="truncate font-medium text-foreground">
                          All Campaign Essentials are Active and up to date
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                        {syncedCount}/{totalCount} Active
                      </span>
                    </div>
                  ) : (
                    <section
                      aria-label="GIA's Briefing"
                      className="@container space-y-3 rounded-xl border bg-card/80 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <Sparkles className="size-3.5 shrink-0 text-primary/80" />
                          <h2 className="truncate text-sm font-medium text-foreground">
                            GIA&apos;s Briefing
                          </h2>
                          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                            {recommendations.length}
                          </span>
                        </div>
                        <span className="hidden shrink-0 text-[11px] text-muted-foreground @[400px]:inline">
                          Updated automatically
                        </span>
                      </div>

                      <div className="space-y-2">
                        {recommendations.map((rec) => {
                          const dotColor =
                            rec.kind === "finish_draft"
                              ? "bg-amber-500"
                              : rec.kind === "start_essential"
                                ? "bg-primary"
                                : "bg-muted-foreground/60";
                          const metaLabel =
                            rec.kind === "finish_draft"
                              ? "Drafting · Campaign Essential"
                              : rec.kind === "start_essential"
                                ? "Not started · Campaign Essential"
                                : "Active · Worth a quick check";
                          const actionKey = `brief:${rec.id}`;
                          const isBusy = askingActionKey === actionKey;

                          return (
                            <div
                              key={rec.id}
                              className="flex flex-col justify-between gap-3 rounded-lg border border-border/60 bg-background/50 px-3.5 py-2.5 transition-colors hover:border-border @[440px]:flex-row @[440px]:items-start"
                            >
                              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                <span
                                  className={cn("mt-1.5 size-2 shrink-0 rounded-full", dotColor)}
                                  aria-hidden="true"
                                />
                                <div className="min-w-0 space-y-0.5">
                                  <p className="text-xs font-medium text-foreground sm:text-[13px]">
                                    {rec.title}
                                  </p>
                                  <p className="text-xs leading-relaxed text-muted-foreground">
                                    {rec.description}
                                  </p>
                                  <p className="pt-0.5 text-[11px] text-muted-foreground/80">
                                    {metaLabel}
                                  </p>
                                </div>
                              </div>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={askingActionKey !== null || isArchived}
                                onClick={() =>
                                  void handleTriggerAssistant(
                                    rec.stageId,
                                    rec.suggestedAction,
                                    actionKey,
                                  )
                                }
                                className="h-7 shrink-0 cursor-pointer gap-1.5 self-start px-2.5 text-xs font-medium hover:bg-foreground/5"
                              >
                                {isBusy && <Spinner className="size-3" />}
                                <span>{rec.ctaLabel}</span>
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}

                {/* Ultra-Minimal Marketing Foundations Welcome Card */}
                <section
                  aria-label="About Marketing Foundations"
                  className="rounded-xl border bg-card/60 px-5 py-4"
                >
                  <div className="space-y-1.5">
                    <h1 className="font-serif text-lg font-semibold tracking-tight text-foreground">
                      Marketing Foundations
                    </h1>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Your company&apos;s shared marketing truth — positioning, offers, funnels,
                      and brand voice kept together as living playbooks.
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-3 text-[11px]">
                    <span className="font-medium text-muted-foreground">Active cards feed:</span>
                    {FOUNDATION_SYNC_DESTINATIONS.map((dest) => (
                      <span
                        key={dest}
                        className="rounded-full border border-border/70 bg-background/70 px-2.5 py-0.5 font-medium text-foreground/90"
                      >
                        {dest}
                      </span>
                    ))}
                  </div>
                </section>
              </div>
            ) : selectedHasCardDefs ? (
              <FoundationCardsPanel
                key={selectedMeta.stage.id}
                workspaceId={workspaceId}
                stageId={selectedMeta.stage.id}
                stageTitle={selectedMeta.stage.title}
                stageSubtitle={selectedMeta.stage.generalRemarks}
                categoryLabel={selectedMeta.categoryLabel}
                customerType={effectiveCustomerType}
                cards={activeStageCards}
                feedsDestinations={selectedFeeds?.destinations ?? ["Company Vault"]}
                assignedAgentCount={selectedFeeds?.assignedAgentCount ?? 0}
                archived={isArchived}
                askingActionKey={askingActionKey}
                onAskCardAi={handleAskCardAi}
                legacyDoc={
                  selectedMeta.matchedDoc && selectedMeta.hasContent
                    ? {
                        title: selectedMeta.matchedDoc.title,
                        content: selectedMeta.matchedDoc.content,
                      }
                    : null
                }
              />
            ) : (
              <div>
                {/* Clean Selected Document Header (fallback for non-card stages) */}
                <header className="mb-4 flex items-start justify-between gap-3 border-b pb-4">
                  <div className="min-w-0">
                    <h1 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                      {selectedMeta.stage.title}
                    </h1>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{selectedMeta.categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {formatUpdatedLabel(
                          selectedMeta.updatedIso,
                          selectedMeta.status === "synced" ? "draft" : selectedMeta.status,
                        )}
                      </span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      selectedIsSynced
                        ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                        : selectedMeta.status === "draft"
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    <span className={cn("size-1.5 rounded-full", selectedDotClass)} />
                    <span>{selectedStatusLabel}</span>
                  </span>
                </header>

                {/* Quiet Live Wiring Strip */}
                <div
                  className={cn(
                    "mb-5 flex flex-wrap items-center gap-1.5 rounded-xl border px-3 py-2 text-xs",
                    selectedIsSynced
                      ? "border-emerald-500/30 bg-emerald-500/[0.06]"
                      : "border-border bg-muted/35",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 font-semibold",
                      selectedIsSynced
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-muted-foreground",
                    )}
                  >
                    {selectedIsSynced && <Check className="size-3.5" />}
                    <span>{selectedIsSynced ? "Active in:" : "Active cards feed:"}</span>
                  </span>
                  {(selectedFeeds?.destinations ?? ["Company Vault"]).map((dest) => (
                    <span
                      key={dest}
                      className={cn(
                        "rounded-full border bg-card px-2 py-0.5 text-[11px] font-medium",
                        selectedIsSynced ? "text-foreground" : "text-muted-foreground opacity-80",
                      )}
                    >
                      {dest}
                    </span>
                  ))}
                  {selectedFeeds && selectedFeeds.assignedAgentCount > 0 && (
                    <span
                      className={cn(
                        "rounded-full border bg-card px-2 py-0.5 text-[11px] font-medium",
                        selectedIsSynced ? "text-foreground" : "text-muted-foreground opacity-80",
                      )}
                    >
                      + {selectedFeeds.assignedAgentCount} AI{" "}
                      {selectedFeeds.assignedAgentCount === 1 ? "Agent" : "Agents"}
                    </span>
                  )}
                </div>

                {/* Living Document Editor OR Calm Dashed Starter Card */}
                {showEditor && selectedMeta.matchedDoc ? (
                  <FoundationDocEditor
                    key={`${selectedMeta.matchedDoc._id}:${
                      selectedMeta.matchedDoc.updatedBy === "agent"
                        ? selectedMeta.matchedDoc.updatedAt
                        : "user"
                    }`}
                    doc={selectedMeta.matchedDoc}
                    stageTitle={selectedMeta.stage.title}
                    archived={isArchived}
                    onSaveStateChange={setSaveState}
                    onRegisterFlush={registerFlush}
                  />
                ) : (
                  <div className="rounded-xl border border-dashed border-border bg-card p-6">
                    <h2 className="text-[15px] font-semibold text-foreground">
                      Start your {selectedMeta.stage.title}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      No need to write from scratch. GIA will build this living
                      playbook with you across these key areas:
                    </p>

                    <div className="mt-4 mb-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {getStageStepsForFocus(selectedMeta.stage, effectiveCustomerType).map(
                        (step) => (
                          <div
                            key={step}
                            className="flex items-center gap-2 rounded-lg border bg-muted/35 px-3 py-2 text-xs text-muted-foreground"
                          >
                            <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground/45" />
                            <span className="min-w-0 leading-snug">{step}</span>
                          </div>
                        ),
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isArchived || askingActionKey !== null}
                        onClick={() =>
                          void handleTriggerAssistant(
                            selectedMeta.stage.id,
                            `Let's build ${selectedMeta.stage.title} together — interview me one simple question at a time.`,
                            `interview:${selectedMeta.stage.id}`,
                          )
                        }
                        className="h-8 cursor-pointer gap-1.5 px-3 text-xs"
                      >
                        {askingActionKey === `interview:${selectedMeta.stage.id}` ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <Sparkles className="size-3.5" />
                        )}
                        <span>Start guided interview</span>
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isArchived || askingActionKey !== null}
                        onClick={() =>
                          void handleTriggerAssistant(
                            selectedMeta.stage.id,
                            `Auto-draft a starting version of ${selectedMeta.stage.title} from our Company Vault.`,
                            `autodraft:${selectedMeta.stage.id}`,
                          )
                        }
                        className="h-8 cursor-pointer gap-1.5 px-3 text-xs hover:bg-foreground/5"
                      >
                        {askingActionKey === `autodraft:${selectedMeta.stage.id}` && (
                          <Spinner className="size-3.5" />
                        )}
                        <span>Auto-draft from Company Vault</span>
                      </Button>

                      {!isArchived && (
                        <button
                          type="button"
                          disabled={startingManualForId !== null}
                          onClick={() => void handleWriteManually(selectedMeta.stage.id)}
                          className="ml-1 inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:opacity-50"
                        >
                          {startingManualForId === selectedMeta.stage.id && (
                            <Spinner className="size-3" />
                          )}
                          <span>or write manually</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Presentation Mode Overlay — interactive meeting-room view with all cards lined up + slide-in chat */}
      {canPresent && selectedMeta && (
        <PresentationOverlayShell
          open={presenting}
          onExit={() => setPresenting(false)}
          chatPanel={presentationChatPanel}
          defaultChatOpen={Boolean(presentationChatPanel)}
          defaultZoom={130}
        >
          <div className="w-full px-6 py-10 md:px-10">
            {selectedHasCardDefs ? (
              <FoundationCardsPanel
                key={`present:${selectedMeta.stage.id}`}
                workspaceId={workspaceId}
                stageId={selectedMeta.stage.id}
                stageTitle={selectedMeta.stage.title}
                stageSubtitle={selectedMeta.stage.generalRemarks}
                categoryLabel={selectedMeta.categoryLabel}
                customerType={effectiveCustomerType}
                cards={activeStageCards}
                feedsDestinations={selectedFeeds?.destinations ?? ["Company Vault"]}
                assignedAgentCount={selectedFeeds?.assignedAgentCount ?? 0}
                archived={isArchived}
                askingActionKey={askingActionKey}
                onAskCardAi={handleAskCardAi}
                legacyDoc={
                  selectedMeta.matchedDoc && selectedMeta.hasContent
                    ? {
                        title: selectedMeta.matchedDoc.title,
                        content: selectedMeta.matchedDoc.content,
                      }
                    : null
                }
              />
            ) : (
              <>
                <div className="mb-6 flex items-start justify-between gap-4 border-b pb-5">
                  <div>
                    <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                      Marketing Foundations · {selectedMeta.categoryLabel}
                    </p>
                    <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-foreground">
                      {selectedMeta.stage.title}
                    </h1>
                  </div>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
                      selectedIsSynced
                        ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                        : "bg-amber-500/15 text-amber-600 dark:text-amber-400",
                    )}
                  >
                    <span className={cn("size-2 rounded-full", selectedDotClass)} />
                    <span>{selectedStatusLabel}</span>
                  </span>
                </div>
                {selectedMeta.matchedDoc ? (
                  <MarkdownContent
                    text={selectedMeta.matchedDoc.content}
                    className="space-y-3.5 text-base leading-relaxed"
                  />
                ) : null}
              </>
            )}
          </div>
        </PresentationOverlayShell>
      )}
    </div>
  );
}
