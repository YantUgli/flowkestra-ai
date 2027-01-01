import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate } from "react-router-dom";
import { RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { useRightPane } from "../../_lib/use-right-pane.ts";
import { useOptionalWorkspaceEditorBridge } from "../../_lib/workspace-editor-bridge-core.ts";

export type MarketingOverviewTabTarget =
  | "foundations"
  | "briefs"
  | "campaigns"
  | "forms"
  | "links"
  | "broadcasts"
  | "chatbots";

type MarketingOverviewBriefingProps = {
  workspaceId: Id<"workspaces">;
  onOpenPlaybook: () => void;
  onOpenStrategyRoom: () => void;
  onOpenTab: (tab: MarketingOverviewTabTarget) => void;
};

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

const SEVERITY_DOT_CLASSES: Record<"high" | "medium" | "low", string> = {
  high: "bg-amber-500",
  medium: "bg-primary",
  low: "bg-muted-foreground/50",
};

const DEFAULT_VISIBLE_COUNT = 3;

function formatCheckedTime(iso: string | null, nowMs: number): string | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return null;
  const diffMs = Math.max(0, nowMs - parsed);
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return "Checked just now";
  if (diffMins < 60) return `Checked ${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Checked ${diffHours}h ago`;
  return `Checked ${SHORT_DATE_FORMATTER.format(new Date(parsed))}`;
}

function findRightPaneComposer(): HTMLTextAreaElement | null {
  if (typeof document === "undefined") return null;
  return document.querySelector<HTMLTextAreaElement>(
    '[data-right-pane] textarea, aside textarea, [data-slot="sheet-content"] textarea',
  );
}

function prefillTextarea(composer: HTMLTextAreaElement, text: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  setter?.call(composer, text);
  composer.dispatchEvent(new Event("input", { bubbles: true }));
  composer.focus();
  composer.setSelectionRange(text.length, text.length);
}

export default function MarketingOverviewBriefing({
  workspaceId,
  onOpenPlaybook,
  onOpenStrategyRoom,
  onOpenTab,
}: MarketingOverviewBriefingProps) {
  const navigate = useNavigate();
  const rightPane = useRightPane();
  const bridge = useOptionalWorkspaceEditorBridge();

  const briefing = useQuery(api.marketing_advisor.listBriefing, { workspaceId });
  const refreshBriefing = useMutation(api.marketing_advisor.refreshBriefing);
  const dismissRecommendation = useMutation(api.marketing_advisor.dismissRecommendation);

  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [initialScanDoneForWs, setInitialScanDoneForWs] = useState<string | null>(null);

  const initialScanRef = useRef<string | null>(null);
  const parkTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (parkTimerRef.current !== null) {
        window.clearTimeout(parkTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!briefing?.needsInitialScan) return;
    if (initialScanRef.current === workspaceId) return;
    initialScanRef.current = workspaceId;

    void refreshBriefing({ workspaceId })
      .catch(() => {
        // Ignore viewer role write refusals cleanly.
      })
      .finally(() => {
        setNowMs(Date.now());
        setInitialScanDoneForWs(workspaceId);
      });
  }, [briefing?.needsInitialScan, workspaceId, refreshBriefing]);

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refreshBriefing({ workspaceId });
      setNowMs(Date.now());
      setInitialScanDoneForWs(workspaceId);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not check marketing health right now"));
    } finally {
      setRefreshing(false);
    }
  }, [refreshing, refreshBriefing, workspaceId]);

  const parkPromptInGrowthChat = useCallback(
    (prompt: string) => {
      const cleaned = prompt.trim();
      rightPane?.setOpen(true);
      if (!cleaned) return;

      if (parkTimerRef.current !== null) {
        window.clearTimeout(parkTimerRef.current);
        parkTimerRef.current = null;
      }

      let attempts = 0;
      const tryFill = () => {
        const composer = findRightPaneComposer();
        if (composer) {
          prefillTextarea(composer, cleaned);
          parkTimerRef.current = null;
          return;
        }
        attempts += 1;
        if (attempts < 12) {
          parkTimerRef.current = window.setTimeout(tryFill, 80);
        } else {
          parkTimerRef.current = null;
          bridge?.addQuote({
            sourceLabel: "GIA's Briefing",
            text: cleaned,
          });
        }
      };

      parkTimerRef.current = window.setTimeout(tryFill, 60);
    },
    [rightPane, bridge],
  );

  const handleDismiss = useCallback(
    async (recommendationId: Id<"marketingRecommendations">) => {
      if (busyItemId) return;
      setBusyItemId(recommendationId);
      try {
        await dismissRecommendation({ recommendationId });
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not dismiss suggestion"));
      } finally {
        setBusyItemId(null);
      }
    },
    [busyItemId, dismissRecommendation],
  );

  if (briefing === undefined) {
    return null;
  }

  const checkedLabel = formatCheckedTime(briefing.lastCheckedAt, nowMs);

  if (briefing.openItems.length === 0) {
    if (!briefing.allHealthy && initialScanDoneForWs !== workspaceId) {
      return null;
    }

    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border bg-card/50 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
          <span className="truncate font-medium text-foreground">
            Marketing looks healthy
          </span>
          {checkedLabel && (
            <span className="hidden shrink-0 text-[11px] text-muted-foreground sm:inline">
              · {checkedLabel}
            </span>
          )}
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={refreshing}
          onClick={() => void handleRefresh()}
          title="Check marketing health now"
          aria-label="Check marketing health now"
          className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
        </Button>
      </div>
    );
  }

  const visibleItems = expanded
    ? briefing.openItems
    : briefing.openItems.slice(0, DEFAULT_VISIBLE_COUNT);
  const remainingCount = Math.max(0, briefing.openItems.length - DEFAULT_VISIBLE_COUNT);

  return (
    <section
      aria-label="GIA's Briefing"
      className="space-y-3 rounded-xl border bg-card/80 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="size-3.5 shrink-0 text-primary/80" />
          <h2 className="truncate text-sm font-medium text-foreground">
            GIA&apos;s Briefing
          </h2>
          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            {briefing.openItems.length}
          </span>
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={refreshing}
          onClick={() => void handleRefresh()}
          title="Check marketing health now"
          aria-label="Check marketing health now"
          className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
        </Button>
      </div>

      <div className="space-y-2">
        {visibleItems.map((item) => {
          const isBusy = busyItemId === item._id;

          const handlePrimaryAction = () => {
            if (item.targetRoomId && item.targetTab === "campaigns") {
              navigate(
                `/w/${workspaceId}/marketing?tab=campaigns&campaign=${encodeURIComponent(item.targetRoomId)}`,
              );
              return;
            }
            if (item.kind === "core_essentials") {
              onOpenPlaybook();
              return;
            }
            if (item.kind === "strategy_scan") {
              onOpenStrategyRoom();
              return;
            }
            if (item.targetTab) {
              onOpenTab(item.targetTab);
              return;
            }
            parkPromptInGrowthChat(item.suggestedPrompt || item.title);
          };

          return (
            <div
              key={item._id}
              className="group flex items-start justify-between gap-3 rounded-lg border border-border/60 bg-background/50 px-3.5 py-2.5 transition-colors hover:border-border"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    SEVERITY_DOT_CLASSES[item.severity],
                  )}
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-medium text-foreground sm:text-sm">
                    {item.title}
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.summary}
                  </p>
                  {item.evidence && (
                    <p className="text-[11px] text-muted-foreground/80">
                      {item.evidence}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1 pt-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busyItemId !== null}
                  onClick={handlePrimaryAction}
                  className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs font-medium hover:bg-foreground/5"
                >
                  {isBusy && <Spinner className="size-3" />}
                  <span>{item.actionLabel}</span>
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={busyItemId !== null}
                  onClick={() => void handleDismiss(item._id)}
                  title="Dismiss suggestion"
                  aria-label={`Dismiss ${item.title}`}
                  className="size-7 cursor-pointer text-muted-foreground opacity-0 transition-opacity hover:bg-foreground/5 hover:text-foreground group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {remainingCount > 0 && (
        <div className="pt-0.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="cursor-pointer text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {expanded ? "Show less" : `Show ${remainingCount} more`}
          </button>
        </div>
      )}
    </section>
  );
}
