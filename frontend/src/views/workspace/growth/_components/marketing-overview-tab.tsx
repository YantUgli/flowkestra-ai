import { useEffect, useRef } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate } from "react-router-dom";
import { FolderKanban, Megaphone, TrendingUp } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  CalmOverviewCard,
  CalmOverviewShell,
  CalmOverviewSkeleton,
  CalmStatCard,
  type CalmOverviewRowItem,
  type CalmStatCardItem,
} from "@/components/calm-overview-layout.tsx";
import {
  getOverviewInitials,
  OVERVIEW_COUNT_FORMATTER,
} from "@/lib/calm-overview-utils.ts";
import MarketingOverviewBriefing, {
  type MarketingOverviewTabTarget,
} from "./marketing-overview-briefing.tsx";

function formatCount(value: number): string {
  return OVERVIEW_COUNT_FORMATTER.format(Number.isFinite(value) ? value : 0);
}

export default function MarketingOverviewTab({
  workspaceId,
  onOpenFoundations,
  onOpenStrategyRoom,
  onOpenCampaigns,
  onOpenTab,
}: {
  workspaceId: Id<"workspaces">;
  onOpenFoundations: () => void;
  onOpenStrategyRoom: () => void;
  onOpenCampaigns: () => void;
  onOpenTab: (tab: MarketingOverviewTabTarget) => void;
}) {
  const navigate = useNavigate();
  const overview = useQuery(api.marketing.getOverview, { workspaceId });
  const attribution = useQuery(api.crm.getRevenueAttributionSummary, {
    workspaceId,
  });
  const utmStats = useQuery(api.crm.getCampaignAttributionStats, {
    workspaceId,
  });
  const ensureProjects = useMutation(api.marketing.ensureMarketingProjects);
  const ensuredRef = useRef<string | null>(null);

  useEffect(() => {
    if (!overview || overview.evergreenRoomId || ensuredRef.current === workspaceId) return;
    ensuredRef.current = workspaceId;
    void ensureProjects({ workspaceId }).catch(() => {
      ensuredRef.current = null;
    });
  }, [overview, workspaceId, ensureProjects]);

  if (overview === undefined) {
    return (
      <div className="h-full overflow-auto">
        <CalmOverviewSkeleton railCount={4} />
      </div>
    );
  }

  const { doneCount, totalCount, progressPct } = overview.foundationsSummary;
  const currency = attribution?.currency ?? "USD";
  const bySource = attribution?.bySource ?? [];
  const broadcastRoiRows = (attribution?.broadcastRoi ?? []).filter(
    (row) => row.wonValue > 0 || row.repliedCount > 0,
  );
  const trackedCampaigns = utmStats ?? [];
  const captureCount = overview.metrics.formsCount + overview.metrics.linksCount;

  const railCards: CalmStatCardItem[] = [
    {
      key: "active-campaigns",
      onClick: onOpenCampaigns,
      value: formatCount(overview.activeCampaignsCount),
      label: "Active campaigns",
      pill: `of ${formatCount(overview.campaignsCount)}`,
      pillTone: overview.activeCampaignsCount > 0 ? "positive" : "neutral",
    },
    {
      key: "leads-won",
      value: formatCount(overview.metrics.leads),
      label: "Leads & won",
      pill: `${formatCount(overview.metrics.wonCount)} won · ${overview.metrics.conversionPct}%`,
      pillTone: overview.metrics.wonCount > 0 ? "positive" : "neutral",
      title:
        overview.metrics.demoLeadsCount > 0
          ? `Includes ${overview.metrics.demoLeadsCount} demo ${
              overview.metrics.demoLeadsCount === 1 ? "lead" : "leads"
            }`
          : undefined,
    },
    {
      key: "forms-links",
      onClick: () => onOpenTab("forms"),
      value: formatCount(captureCount),
      label: "Forms & links",
      pill: `${formatCount(overview.metrics.formsCount)}f · ${formatCount(overview.metrics.linksCount)}l`,
      pillTone: "neutral",
    },
    {
      key: "strategy-brand",
      onClick: onOpenStrategyRoom,
      value: `${progressPct}%`,
      label: "Strategy & brand",
      pill: `${formatCount(doneCount)}/${formatCount(totalCount)} active`,
      pillTone: progressPct >= 80 ? "positive" : "neutral",
    },
  ];

  const campaignRows: CalmOverviewRowItem[] = overview.recentCampaigns.map((c) => ({
    id: c._id,
    onClick: () => {
      if (c.roomId) {
        navigate(
          `/w/${workspaceId}/marketing?tab=campaigns&campaign=${encodeURIComponent(c.roomId)}`,
        );
      } else {
        onOpenCampaigns();
      }
    },
    initials: getOverviewInitials(c.name),
    title: c.name,
    summary: c.goal?.trim() || "Open campaign workspace & deliverables",
    badge: c.status,
    badgeClassName:
      c.status === "active"
        ? "border-emerald-500/35 bg-emerald-500/10 capitalize text-emerald-700 dark:text-emerald-300"
        : "capitalize",
    timestamp: `${c.docsCount} ${c.docsCount === 1 ? "doc" : "docs"}`,
  }));

  const resultRows: CalmOverviewRowItem[] = [
    ...bySource.map((row) => ({
      id: `${row.sourceType}:${row.sourceName}`,
      initials: getOverviewInitials(row.sourceName || row.sourceType),
      title: row.sourceName,
      summary: `${row.wonDeals}/${row.totalDeals} won`,
      badge: row.sourceType,
      badgeClassName: "capitalize",
      trailing: (
        <span className="text-xs font-semibold tabular-nums text-foreground">
          {currency} {row.wonValue.toLocaleString()}
        </span>
      ),
    })),
    ...trackedCampaigns.map((row) => {
      const conv = row.leads > 0 ? Math.round((row.wonCount / row.leads) * 100) : 0;
      return {
        id: row.key,
        initials: getOverviewInitials(row.utmCampaign || row.utmSource),
        title: row.utmCampaign,
        summary: `${row.leads} leads · ${conv}% won`,
        badge: row.utmSource,
        trailing: (
          <span className="text-xs font-semibold tabular-nums text-foreground">
            {currency} {row.wonRevenue.toLocaleString()}
          </span>
        ),
      };
    }),
    ...broadcastRoiRows.map((row) => {
      const replyPct =
        row.sentCount > 0
          ? Math.round((row.repliedCount / row.sentCount) * 100)
          : 0;
      return {
        id: `broadcast:${row.broadcastId}`,
        initials: getOverviewInitials(row.name || "WA"),
        title: row.name,
        summary: `${row.sentCount} sent · ${replyPct}% replied · ${row.wonDeals} won`,
        badge: "WA Broadcast",
        trailing: (
          <span className="text-xs font-semibold tabular-nums text-foreground">
            {currency} {row.wonValue.toLocaleString()}
          </span>
        ),
      };
    }),
  ];

  const attributionLoading = attribution === undefined || utmStats === undefined;

  return (
    <div className="h-full overflow-auto">
      <CalmOverviewShell
        eyebrow="Marketing"
        headline="Your marketing workspace today."
        rail={railCards.map((item) => (
          <CalmStatCard key={item.key} item={item} />
        ))}
      >
        {/* 1. AI Briefing First */}
        <MarketingOverviewBriefing
          workspaceId={workspaceId}
          onOpenPlaybook={onOpenFoundations}
          onOpenStrategyRoom={onOpenStrategyRoom}
          onOpenTab={onOpenTab}
        />

        {/* 2. Active Campaigns */}
        <CalmOverviewCard
          icon={FolderKanban}
          title="Active Campaigns"
          tone="primary"
          headerLinkLabel="View all"
          headerLinkOnClick={onOpenCampaigns}
          items={campaignRows}
          emptyState={
            <button
              type="button"
              onClick={onOpenCampaigns}
              className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-6 py-8 text-center transition-colors hover:bg-foreground/5"
            >
              <Megaphone className="size-5 text-muted-foreground/60" />
              <p className="text-xs font-semibold text-foreground">No campaigns yet</p>
              <p className="max-w-xs text-xs text-muted-foreground">
                Open Campaigns to launch your next promotion with GIA.
              </p>
            </button>
          }
        />

        {/* 3. Results & Top Sources */}
        <CalmOverviewCard
          icon={TrendingUp}
          title={
            attribution
              ? `Results & Top Sources · ${attribution.totalWonDeals} won`
              : "Results & Top Sources"
          }
          tone="emerald"
          headerLinkLabel="Forms & Links"
          headerLinkOnClick={() => onOpenTab("forms")}
          items={resultRows}
          emptyState={
            attributionLoading ? (
              <p className="py-6 text-center text-xs text-muted-foreground">Loading results…</p>
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-6 py-8 text-center">
                <TrendingUp className="size-5 text-muted-foreground/60" />
                <p className="text-xs font-semibold text-foreground">No won deals tracked yet</p>
                <p className="max-w-xs text-xs text-muted-foreground">
                  Winning Forms, WhatsApp links, and campaigns will appear here automatically.
                </p>
              </div>
            )
          }
          note={
            attribution && attribution.totalWonDeals > 0 ? (
              <p className="rounded-lg border border-border/60 bg-background/50 px-3 py-2 text-xs tabular-nums text-muted-foreground">
                Total won value:{" "}
                <span className="font-semibold text-foreground">
                  {currency} {attribution.totalWonValue.toLocaleString()}
                </span>
              </p>
            ) : undefined
          }
        />
      </CalmOverviewShell>
    </div>
  );
}
