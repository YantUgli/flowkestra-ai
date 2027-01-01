import { FunnelIcon } from "@/components/funnel-icon.tsx";
import type {
  CampaignMasterBrief,
  FunnelCardStatus,
  FunnelMetricsSummary,
  FunnelStage,
} from "@/convex/lib/campaign_funnel.ts";
import { cn } from "@/lib/utils.ts";

export const MASTER_BRIEF_SELECTION_ID = "__master_brief__";

export type EnrichedFunnelCard = FunnelStage["cards"][number] & {
  sharedCampaignCount?: number;
  assetExists?: boolean;
};

export type EnrichedFunnelStage = Omit<FunnelStage, "cards"> & {
  cards: EnrichedFunnelCard[];
};

function statusDotClass(status: FunnelCardStatus | "sent" | "draft"): string {
  switch (status) {
    case "live":
      return "bg-emerald-500";
    case "brief_sent":
    case "sent":
      return "bg-primary";
    case "draft":
      return "bg-amber-500";
    default:
      return "bg-muted-foreground/50";
  }
}

function statusText(status: FunnelCardStatus): string {
  switch (status) {
    case "live":
      return "Live";
    case "brief_sent":
      return "Brief Sent";
    case "draft":
      return "Draft";
    default:
      return "Not Started";
  }
}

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

function getStageMetricSummary(
  stageId: FunnelStage["id"],
  metrics: FunnelMetricsSummary,
): string {
  switch (stageId) {
    case "attract":
      return `${metrics.viewsOrClicks.toLocaleString()} visits`;
    case "capture":
      return `${metrics.formSubmissions.toLocaleString()} leads`;
    case "nurture":
      return `${metrics.promoOnlyReplies} quick replies · ${metrics.realInboxChats} chats`;
    case "convert":
      return `${metrics.dealsCount} deals · ${formatMoney(metrics.wonRevenue, metrics.currency)}`;
  }
}

function getCardMetricSummary(
  card: EnrichedFunnelCard,
  metrics: FunnelMetricsSummary,
): string {
  switch (card.assetKind) {
    case "landing_page":
      return `${metrics.landingViews.toLocaleString()} views`;
    case "lead_form":
      return `${metrics.formSubmissions.toLocaleString()} submissions`;
    case "rotator_link":
      return `${metrics.viewsOrClicks.toLocaleString()} clicks`;
    case "quiet_capture":
      return `${metrics.promoOnlyReplies} quick replies · ${metrics.realInboxChats} chats`;
    case "broadcast":
      return `${metrics.broadcastSent} sent · ${metrics.broadcastReplies} replies`;
    case "pipeline":
      return `${metrics.dealsCount} deals · ${formatMoney(metrics.wonRevenue, metrics.currency)}`;
    default:
      return statusText(card.status);
  }
}

export function FunnelRail({
  campaignName,
  utmSlug,
  campaignStatus,
  masterBrief,
  stages,
  metrics,
  readiness,
  viewMode,
  selectedId,
  onSelect,
}: {
  campaignName: string;
  utmSlug: string;
  campaignStatus: "draft" | "active" | "completed";
  masterBrief: CampaignMasterBrief;
  stages: EnrichedFunnelStage[];
  metrics: FunnelMetricsSummary;
  readiness: { ready: number; total: number };
  viewMode: "build" | "results";
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const isMasterActive = selectedId === MASTER_BRIEF_SELECTION_ID;
  const masterDot =
    campaignStatus === "active"
      ? "live"
      : masterBrief.briefStatus === "sent"
        ? "sent"
        : "draft";

  return (
    <aside
      aria-label="Campaign funnel steps"
      className="flex max-h-72 w-full shrink-0 flex-col gap-3 overflow-y-auto border-b bg-muted/15 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[680px]:w-[336px] @[880px]:w-[352px] @[480px]:border-r @[480px]:border-b-0"
    >
      {/* Pinned Top Card: The Campaign Itself (Master Campaign Brief) */}
      <div className="space-y-1.5">
        <p className="px-1.5 text-[11px] font-semibold text-muted-foreground">
          Campaign Overview
        </p>
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelect(MASTER_BRIEF_SELECTION_ID)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelect(MASTER_BRIEF_SELECTION_ID);
            }
          }}
          className={cn(
            "flex w-full min-w-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            isMasterActive
              ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
              : "border-border/40 bg-card/50 text-foreground/90 hover:bg-accent/50",
          )}
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
              <FunnelIcon className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate text-xs font-semibold text-foreground">
                  {campaignName}
                </span>
                <span
                  className={cn("size-2 shrink-0 rounded-full", statusDotClass(masterDot))}
                  title={campaignStatus === "active" ? "Live" : masterBrief.briefStatus === "sent" ? "Brief Sent" : "Draft"}
                />
              </div>
              <p
                className="truncate text-[11px] text-muted-foreground"
                title={
                  viewMode === "results"
                    ? undefined
                    : "Automatically counts which leads, chats, and sales come from this campaign."
                }
              >
                {viewMode === "results"
                  ? `${metrics.dealsCount} deals · ${formatMoney(metrics.wonRevenue, metrics.currency)} won`
                  : `Campaign Brief · Tracking tag: ${utmSlug}`}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Vertical Funnel Steps */}
      <div className="space-y-1.5 border-t pt-2.5">
        <div className="flex items-center justify-between px-1.5">
          <span className="text-[11px] font-semibold text-muted-foreground">
            Funnel Steps
          </span>
          <span className="text-[11px] text-muted-foreground">
            {readiness.ready}/{readiness.total} ready
          </span>
        </div>

        <div className="space-y-1">
          {stages.map((stage, stageIdx) => (
            <div key={stage.id} className="space-y-1">
              {stageIdx > 0 && (
                <div
                  aria-hidden="true"
                  className="py-0.5 text-center text-xs text-muted-foreground/70 select-none"
                >
                  ↓
                </div>
              )}
              <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
                <span className="text-xs font-semibold text-foreground">
                  {stage.label}
                </span>
                {viewMode === "results" && (
                  <span className="truncate text-[11px] text-muted-foreground">
                    {getStageMetricSummary(stage.id, metrics)}
                  </span>
                )}
              </div>

              <div className="space-y-1">
                {stage.cards.map((card) => {
                  const isActive = card.id === selectedId;
                  return (
                    <div
                      key={card.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelect(card.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelect(card.id);
                        }
                      }}
                      className={cn(
                        "flex w-full min-w-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        isActive
                          ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                          : "border-border/40 bg-card/50 text-foreground/90 hover:bg-accent/50",
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-[11px] font-semibold text-foreground">
                          {card.code}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="truncate text-xs font-semibold text-foreground">
                              {card.title}
                            </span>
                            <span
                              className={cn(
                                "size-2 shrink-0 rounded-full",
                                statusDotClass(card.status),
                              )}
                              title={statusText(card.status)}
                            />
                          </div>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {viewMode === "results"
                              ? getCardMetricSummary(card, metrics)
                              : `${statusText(card.status)} · ${card.toolLabel}`}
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
  );
}
