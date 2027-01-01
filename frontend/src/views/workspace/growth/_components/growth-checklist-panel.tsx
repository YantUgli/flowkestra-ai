import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { CheckCircle2, ChevronDown, ChevronRight, FileText, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  FOUNDATION_CATEGORIES,
  getEvergreenStagesByCategory,
  getStageStepsForFocus,
  getStagesForScope,
  type FoundationCategoryId,
  type GrowthChecklistStatus,
  type GrowthStageDef,
} from "@/convex/lib/growth_checklist.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Progress } from "@/components/ui/progress.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

const STATUS_BADGE_CLASS: Record<GrowthChecklistStatus, string> = {
  todo: "border-border bg-muted/40 text-muted-foreground hover:bg-muted",
  in_progress: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300",
  done: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
  na: "border-border/60 bg-muted/20 text-muted-foreground/70",
};

type CanvasDocSummary = {
  _id: Id<"projectCanvasItems">;
  title: string;
  kind: "doc" | "board" | "web" | "code";
};

function resolveMatchedDoc(
  canvasItems: CanvasDocSummary[] | undefined,
  stage: GrowthStageDef,
  savedDocTitle?: string,
): CanvasDocSummary | undefined {
  if (!canvasItems || canvasItems.length === 0) return undefined;
  const targetTitle = savedDocTitle?.trim().toLowerCase();
  return (
    (targetTitle
      ? canvasItems.find((item) => item.title.trim().toLowerCase() === targetTitle)
      : undefined) ??
    canvasItems.find((item) => {
      const lower = item.title.toLowerCase();
      return (
        lower.includes(stage.title.toLowerCase()) ||
        stage.docKeywords.some((kw) => lower.includes(kw))
      );
    })
  );
}

function buildStagePrompt(
  stage: GrowthStageDef,
  scopeKind: "evergreen" | "campaign",
  scopeLabel: string,
  scopeKey: string,
  docTitle: string,
  customerType: "b2b" | "b2c" | "both",
): string {
  const focus =
    scopeKind === "campaign"
      ? `Campaign "${scopeLabel}"`
      : `Marketing Foundations (company-wide)`;
  const remarks = scopeKind === "campaign" ? stage.campaignRemarks : stage.generalRemarks;
  const stepsList = getStageStepsForFocus(stage, customerType)
    .map((s, idx) => `${idx + 1}. ${s}`)
    .join("\n");
  return [
    `Let's work on the "${stage.title}" stage (${stage.id}) for ${focus}.`,
    `Focus: ${remarks}`,
    `Active center document: "${docTitle}" (target deliverable: ${stage.deliverables}).`,
    ``,
    `Please guide me step by step — ask ONE focused question at a time (with numbered multiple-choice recommendations when helpful) covering these complete steps:`,
    stepsList,
    ``,
    `First check what we already have in Company Brain & this room so you don't re-ask known details. As we progress, update this stage's progressPct & status via growth_checklist_update (scopeKey: "${scopeKey}") and draft the deliverable directly into "${docTitle}" on the Canvas when ready.`,
  ].join("\n");
}

export default function GrowthChecklistPanel({
  workspaceId,
  roomId,
  canvasItems,
  readOnly = false,
  onSeeDocument,
  onAskAssistant,
}: {
  workspaceId: Id<"workspaces">;
  roomId?: Id<"rooms">;
  canvasItems?: CanvasDocSummary[];
  readOnly?: boolean;
  onSeeDocument?: (
    stage: GrowthStageDef,
    savedDocTitle?: string,
    matchedCanvasId?: Id<"projectCanvasItems">,
  ) => void;
  onAskAssistant?: (
    promptText: string,
    meta?: {
      stage: GrowthStageDef;
      scopeKey: string;
      scopeKind: "evergreen" | "campaign";
      scopeLabel: string;
      currentStatus: GrowthChecklistStatus;
      savedDocTitle?: string;
    },
  ) => void | Promise<void>;
}) {
  const state = useQuery(
    api.growth_checklist.getState,
    roomId ? { workspaceId, roomId } : { workspaceId, scopeKey: "business" },
  );
  const updateItem = useMutation(api.growth_checklist.updateItem);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [expandedCats, setExpandedCats] = useState<Record<FoundationCategoryId, boolean>>(() => ({
    discovery: true,
    core_foundations: true,
    channels_sales: FOUNDATION_CATEGORIES.find((c) => c.id === "channels_sales")?.defaultExpanded ?? false,
    retention_scale: FOUNDATION_CATEGORIES.find((c) => c.id === "retention_scale")?.defaultExpanded ?? false,
  }));

  const stages = useMemo(() => {
    if (!state) return [];
    return getStagesForScope(state.scopeKind, state.customerType);
  }, [state]);

  const categorizedGroups = useMemo(() => {
    if (!state || state.scopeKind !== "evergreen") return [];
    const groups = getEvergreenStagesByCategory(state.customerType);
    const result: Array<{
      category: (typeof groups)[number]["category"];
      items: Array<{ stage: GrowthStageDef; displayNumber: number }>;
    }> = [];
    let counter = 1;
    for (const g of groups) {
      result.push({
        category: g.category,
        items: g.stages.map((stage) => ({ stage, displayNumber: counter++ })),
      });
    }
    return result;
  }, [state]);

  if (state === undefined) {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-3 p-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    );
  }

  const handleStatusChange = async (stageId: string, status: GrowthChecklistStatus) => {
    if (readOnly) return;
    setSavingId(stageId);
    try {
      await updateItem({
        workspaceId,
        scopeKey: state.scopeKey,
        itemId: stageId,
        status,
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update stage status"));
    } finally {
      setSavingId(null);
    }
  };

  const applicableStages = stages.filter((s) => (state.itemsById[s.id]?.status ?? "todo") !== "na");
  const doneCount = applicableStages.filter((s) => state.itemsById[s.id]?.status === "done").length;
  const overallPct =
    applicableStages.length > 0
      ? Math.round(
          applicableStages.reduce((acc, s) => {
            const saved = state.itemsById[s.id];
            if (!saved) return acc;
            return acc + (saved.status === "done" ? 100 : (saved.progressPct ?? 0));
          }, 0) / applicableStages.length,
        )
      : 0;

  const campaignEssentialStages = stages.filter(
    (s) =>
      (s.foundationCategory === "discovery" || s.foundationCategory === "core_foundations") &&
      (state.itemsById[s.id]?.status ?? "todo") !== "na",
  );
  const campaignEssentialDoneCount = campaignEssentialStages.filter(
    (s) => state.itemsById[s.id]?.status === "done",
  ).length;
  const isCampaignReady =
    campaignEssentialStages.length > 0 &&
    campaignEssentialDoneCount === campaignEssentialStages.length;

  const renderStageCard = (stage: GrowthStageDef, displayNumber: number) => {
    const saved = state.itemsById[stage.id];
    const status = saved?.status ?? "todo";
    const pct = saved?.progressPct ?? 0;
    const isSaving = savingId === stage.id;
    const remarks =
      state.scopeKind === "campaign" ? stage.campaignRemarks : stage.generalRemarks;
    const matchedDoc = resolveMatchedDoc(canvasItems, stage, saved?.docTitle);
    const triggerAssistant = () => {
      if (!onAskAssistant || readOnly) return;
      const docTitle =
        saved?.docTitle ||
        `${state.scopeKind === "campaign" ? state.scopeLabel : "Foundations"} — ${stage.title}`;
      void onAskAssistant(
        buildStagePrompt(
          stage,
          state.scopeKind,
          state.scopeLabel,
          state.scopeKey,
          docTitle,
          state.customerType,
        ),
        {
          stage,
          scopeKey: state.scopeKey,
          scopeKind: state.scopeKind,
          scopeLabel: state.scopeLabel,
          currentStatus: status,
          savedDocTitle: saved?.docTitle,
        },
      );
    };

    return (
      <div
        key={stage.id}
        className={`rounded-xl border bg-card px-4 py-3.5 transition hover:border-primary/35 ${
          status === "na" ? "opacity-60" : ""
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-5 shrink-0 items-center rounded border bg-muted/60 px-1.5 font-mono text-[10px] font-semibold tabular-nums text-muted-foreground">
                {String(displayNumber).padStart(2, "0")}
              </span>
              <h3 className="text-sm font-semibold text-foreground">{stage.title}</h3>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">{remarks}</p>
            <p className="text-[11px] text-muted-foreground/80">
              <span className="font-medium text-foreground/75">Deliverable:</span>{" "}
              {saved?.docTitle || stage.deliverables}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <Badge
              variant="outline"
              title="Stage completion percentage"
              className="h-7 px-2 text-[11px] font-semibold tabular-nums"
            >
              {status === "na" ? "N/A" : `${pct}%`}
            </Badge>

            {matchedDoc && onSeeDocument ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                title={`Open ${matchedDoc.title} in Canvas`}
                aria-label={`Open document for ${stage.title}`}
                className="h-7 cursor-pointer gap-1 border-emerald-500/40 bg-emerald-500/10 px-2 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                onClick={() => onSeeDocument(stage, matchedDoc.title, matchedDoc._id)}
              >
                <CheckCircle2 className="size-3" />
                <span>Open Doc</span>
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={readOnly || !onAskAssistant}
                title="No document yet — click to draft this deliverable with GIA"
                aria-label={`Draft document for ${stage.title}`}
                className="h-7 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                onClick={triggerAssistant}
              >
                <FileText className="size-3" />
                <span>Draft</span>
              </Button>
            )}

            <Select
              disabled={readOnly || isSaving}
              value={status}
              onValueChange={(next) =>
                void handleStatusChange(stage.id, next as GrowthChecklistStatus)
              }
            >
              <SelectTrigger
                size="sm"
                aria-label={`Status for ${stage.title}`}
                className={`h-7 w-auto min-w-[96px] cursor-pointer px-2 text-[11px] font-medium ${STATUS_BADGE_CLASS[status]}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todo" className="text-xs">To Do</SelectItem>
                <SelectItem value="in_progress" className="text-xs">In Progress</SelectItem>
                <SelectItem value="done" className="text-xs">Done</SelectItem>
                <SelectItem value="na" className="text-xs">N/A</SelectItem>
              </SelectContent>
            </Select>

            {onAskAssistant && !readOnly && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                title="Ask GIA to facilitate this stage"
                aria-label={`Ask GIA about ${stage.title}`}
                className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                onClick={triggerAssistant}
              >
                <Sparkles className="size-3 text-primary" />
                <span className="hidden sm:inline">Ask GIA</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <h2 className="font-serif text-2xl font-semibold tracking-tight">
                {state.scopeKind === "campaign" ? `${state.scopeLabel} — Overview` : "Foundations"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {state.scopeKind === "campaign"
                  ? "Walk through each campaign stage calmly — click Ask Assistant to facilitate step-by-step or open your deliverable document."
                  : "Complete Discovery and Core Foundations first to become Campaign-Ready, then expand channels and scale playbooks as you grow."}
              </p>
            </div>
            {state.scopeKind === "evergreen" && (
              <Badge
                variant="outline"
                className={
                  isCampaignReady
                    ? "gap-1 border-emerald-500/40 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-300"
                    : "gap-1 border-primary/35 bg-primary/5 text-[11px] text-primary"
                }
              >
                {isCampaignReady ? (
                  <>
                    <CheckCircle2 className="size-3" />
                    Campaign-Ready ({campaignEssentialDoneCount}/{campaignEssentialStages.length})
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3" />
                    {campaignEssentialDoneCount}/{campaignEssentialStages.length} Campaign Essentials
                  </>
                )}
              </Badge>
            )}
          </div>
          <div className="space-y-1.5 rounded-xl border bg-card/60 px-4 py-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">Overall Progress</span>
              <span className="font-semibold tabular-nums text-muted-foreground">
                {doneCount} of {applicableStages.length} stages done · {overallPct}%
              </span>
            </div>
            <Progress value={overallPct} className="h-1.5" />
          </div>
        </div>

        {state.scopeKind === "evergreen" ? (
          <div className="space-y-5">
            {categorizedGroups.map(({ category, items }) => {
              const isOpen = expandedCats[category.id];
              const applicableInCat = items.filter(
                ({ stage }) => (state.itemsById[stage.id]?.status ?? "todo") !== "na",
              );
              const doneInCat = applicableInCat.filter(
                ({ stage }) => state.itemsById[stage.id]?.status === "done",
              ).length;

              return (
                <section key={category.id} className="space-y-2.5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpandedCats((prev) => ({
                        ...prev,
                        [category.id]: !prev[category.id],
                      }))
                    }
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border bg-muted/25 px-4 py-3 text-left transition hover:border-primary/40 hover:bg-muted/40"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      {isOpen ? (
                        <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {category.order}. {category.title}
                          </span>
                          {category.badge && (
                            <Badge variant="secondary" className="text-[10px]">
                              {category.badge}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{category.description}</p>
                      </div>
                    </div>
                    <Badge variant="outline" className="shrink-0 text-[11px] tabular-nums">
                      {doneInCat}/{applicableInCat.length} done
                    </Badge>
                  </button>

                  {isOpen && (
                    <div className="space-y-2.5 pl-1 sm:pl-3">
                      {items.map(({ stage, displayNumber }) =>
                        renderStageCard(stage, displayNumber),
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {stages.map((stage, idx) => renderStageCard(stage, idx + 1))}
          </div>
        )}
      </div>
    </div>
  );
}
