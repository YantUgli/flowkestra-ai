import { useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  Clock,
  Layers,
  Megaphone,
  Plus,
  Rocket,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";
import {
  CUSTOMER_FOCUS_LABELS,
  formatShortRelativeTime,
  type StrategyCustomerType,
} from "../strategy-room/strategy-types.ts";

export type CampaignLauncherTemplate = {
  templateId?: Id<"campaignTemplates">;
  slug: string;
  title: string;
  summary: string;
  defaultGoal: string;
  speedLabel: string;
  recommendedStart?: boolean;
  pinned: boolean;
  isBuiltIn: boolean;
  deliverables: Array<{ title: string; folder: string; description: string }>;
};

export type CampaignLauncherBucket = "active" | "needs_plan" | "completed" | "archived";

export type CampaignLauncherItem = {
  _id: Id<"rooms">;
  name: string;
  utmCampaign: string;
  marketingCampaignId: Id<"marketingCampaigns"> | null;
  status: "active" | "archived";
  campaignStatus: "draft" | "active" | "completed" | null;
  bucket: CampaignLauncherBucket;
  cleanSnippet: string;
  deliverablesCount: number;
  deliverablesDoneCount: number;
  deliverablesDraftedCount: number;
  leadsCount: number;
  clicksCount: number;
  formSubmissionsCount: number;
  lastMessageAt: string;
};

export type CampaignLauncherRecommendation = {
  id: string;
  kind: "needs_plan" | "work_deliverables" | "finish_essentials";
  roomId?: Id<"rooms">;
  campaignName?: string;
  title: string;
  description: string;
  metaLabel: string;
  ctaLabel: string;
  targetTab?: "foundations";
};

export type CampaignLauncherData = {
  customerType: StrategyCustomerType;
  templates: CampaignLauncherTemplate[];
  campaigns: CampaignLauncherItem[];
  summary: {
    totalCount: number;
    activeCount: number;
    needsPlanCount: number;
    completedCount: number;
    archivedCount: number;
    essentialLiveCount: number;
    essentialTotalCount: number;
  };
  nextRecommendation: CampaignLauncherRecommendation | null;
};

type CampaignFilterId = "all" | CampaignLauncherBucket;

const QUICK_TRY_CHIPS = [
  {
    label: "Lead-gen sprint",
    goal: "Capture qualified leads quickly with one focused offer, landing page brief, lead form, and instant WhatsApp follow-up.",
  },
  {
    label: "New product launch",
    goal: "Introduce a new product or service clearly with positioning, hero landing page copy, announcements, and FAQ.",
  },
  {
    label: "Promo / holiday blast",
    goal: "Drive fast bookings or orders during a limited-time promotion with a teaser, main broadcast, and last-call reminder.",
  },
] as const;

const BUILT_IN_PLAYBOOK_ICONS: Readonly<Record<string, typeof Rocket>> = {
  lead_gen_sprint: Target,
  product_launch: Rocket,
  promo_blast: Megaphone,
  webinar_event: CalendarClock,
};

function formatTrackingBadge(campaign: CampaignLauncherItem): {
  label: string;
  tooltip: string;
  hasConversion: boolean;
} | null {
  const { leadsCount, clicksCount, formSubmissionsCount, utmCampaign } = campaign;
  if (leadsCount === 0 && clicksCount === 0 && formSubmissionsCount === 0) {
    return null;
  }

  const labelParts: string[] = [];
  if (leadsCount > 0) {
    labelParts.push(`${leadsCount} ${leadsCount === 1 ? "lead" : "leads"}`);
  }
  if (clicksCount > 0) {
    labelParts.push(`${clicksCount} ${clicksCount === 1 ? "click" : "clicks"}`);
  }
  if (labelParts.length === 0 && formSubmissionsCount > 0) {
    labelParts.push(
      `${formSubmissionsCount} ${formSubmissionsCount === 1 ? "submission" : "submissions"}`,
    );
  }

  const tooltipParts: string[] = [
    `${leadsCount} ${leadsCount === 1 ? "lead" : "leads"}`,
    `${clicksCount} ${clicksCount === 1 ? "click" : "clicks"}`,
    `${formSubmissionsCount} form ${formSubmissionsCount === 1 ? "submission" : "submissions"}`,
  ];

  return {
    label: labelParts.join(" · "),
    tooltip: `Tracked via utm_campaign=${utmCampaign}: ${tooltipParts.join(", ")}`,
    hasConversion: leadsCount > 0 || formSubmissionsCount > 0,
  };
}

function PlaybookCard({
  tpl,
  canEdit,
  launchingSlug,
  onLaunchTemplate,
  onDeleteTemplate,
}: {
  tpl: CampaignLauncherTemplate;
  canEdit: boolean;
  launchingSlug: string | null;
  onLaunchTemplate: (templateSlug: string) => Promise<void>;
  onDeleteTemplate: (templateId: Id<"campaignTemplates">) => Promise<void>;
}) {
  const isLaunching = launchingSlug === tpl.slug;
  const Icon = tpl.isBuiltIn ? (BUILT_IN_PLAYBOOK_ICONS[tpl.slug] ?? Rocket) : Layers;
  const deletableId = tpl.templateId;

  return (
    <div
      className={cn(
        "group relative flex flex-col justify-between rounded-xl border border-border/80 bg-card transition-colors hover:border-primary/60",
        tpl.recommendedStart && "shadow-[inset_2.5px_0_0_var(--primary)]",
      )}
    >
      {!tpl.isBuiltIn && deletableId && canEdit && (
        <div className="absolute top-3 right-3 z-10 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <ConfirmDeleteButton
            itemName={tpl.title}
            itemType="saved template"
            size="icon"
            className="size-7 cursor-pointer rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onConfirm={() => onDeleteTemplate(deletableId)}
          >
            <Trash2 className="size-3.5" />
          </ConfirmDeleteButton>
        </div>
      )}

      <button
        type="button"
        disabled={!canEdit || launchingSlug !== null}
        onClick={() => void onLaunchTemplate(tpl.slug)}
        className="flex h-full w-full cursor-pointer flex-col justify-between gap-3 rounded-xl p-4 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70"
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 pr-6 text-[11px]">
            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-foreground/[0.04] text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
              <Icon className="size-3.5" />
            </span>
            {tpl.recommendedStart && (
              <span className="rounded-full bg-primary/12 px-2 py-0.5 font-medium text-primary">
                Start here
              </span>
            )}
            {!tpl.isBuiltIn && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                Saved
              </span>
            )}
            {tpl.speedLabel && (
              <span className="rounded-full border border-border/70 bg-background px-2 py-0.5 text-muted-foreground">
                {tpl.speedLabel}
              </span>
            )}
          </div>

          <div className="space-y-1">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              {tpl.title}
            </h3>
            <p className="line-clamp-3 text-xs leading-snug text-muted-foreground">
              {tpl.summary}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border/50 pt-2.5 text-xs font-medium text-primary">
          <span className="inline-flex items-center gap-1.5">
            {isLaunching ? (
              <>
                <Spinner className="size-3" />
                <span>Opening campaign…</span>
              </>
            ) : (
              <>
                <span>Use Template</span>
                <ArrowRight className="size-3" />
              </>
            )}
          </span>
        </div>
      </button>
    </div>
  );
}

export type CampaignLauncherProps = {
  launcherData: CampaignLauncherData;
  canEdit: boolean;
  quickPlanning: boolean;
  launchingSlug: string | null;
  recommendationBusyId: string | null;
  onOpenBlankCampaign: () => void;
  onQuickPlanCampaign: (title: string, goal?: string) => Promise<void> | void;
  onRecommendationClick: (rec: CampaignLauncherRecommendation) => Promise<void> | void;
  onLaunchTemplate: (templateSlug: string) => Promise<void>;
  onDeleteTemplate: (templateId: Id<"campaignTemplates">) => Promise<void>;
  onOpenCampaign: (roomId: Id<"rooms">) => void;
  onDeleteCampaign: (roomId: Id<"rooms">, name: string) => Promise<void>;
};

export function CampaignLauncher({
  launcherData,
  canEdit,
  quickPlanning,
  launchingSlug,
  recommendationBusyId,
  onOpenBlankCampaign,
  onQuickPlanCampaign,
  onRecommendationClick,
  onLaunchTemplate,
  onDeleteTemplate,
  onOpenCampaign,
  onDeleteCampaign,
}: CampaignLauncherProps) {
  const [promptInput, setPromptInput] = useState("");
  const [activeFilter, setActiveFilter] = useState<CampaignFilterId>("all");

  const { summary, nextRecommendation, templates, campaigns } = launcherData;

  const effectiveFilter: CampaignFilterId =
    activeFilter === "archived" && summary.archivedCount === 0 ? "all" : activeFilter;

  const filteredCampaigns = useMemo(() => {
    if (effectiveFilter === "all") return campaigns;
    return campaigns.filter((c) => c.bucket === effectiveFilter);
  }, [campaigns, effectiveFilter]);

  const filterOptions = useMemo(() => {
    const items: Array<{ id: CampaignFilterId; label: string; count: number }> = [
      { id: "all", label: "All", count: summary.totalCount },
      { id: "active", label: "Active", count: summary.activeCount },
      { id: "needs_plan", label: "Needs Planning", count: summary.needsPlanCount },
      { id: "completed", label: "Completed", count: summary.completedCount },
    ];
    if (summary.archivedCount > 0) {
      items.push({ id: "archived", label: "Archived", count: summary.archivedCount });
    }
    return items;
  }, [summary]);

  const handleSubmitQuickPlan = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = promptInput.trim();
    if (!clean || !canEdit || quickPlanning) return;
    setPromptInput("");
    void onQuickPlanCampaign(clean);
  };

  const statusDotClass =
    summary.activeCount > 0
      ? "bg-emerald-500"
      : summary.needsPlanCount > 0
        ? "bg-amber-500"
        : "bg-muted-foreground/45";

  const statusSummaryParts = [
    `${summary.activeCount} Active`,
    `${summary.needsPlanCount} Needs Plan`,
    `${summary.completedCount} Completed`,
  ];
  const statusTooltip =
    summary.archivedCount > 0
      ? `${statusSummaryParts.join(" · ")} · ${summary.archivedCount} Archived`
      : statusSummaryParts.join(" · ");

  return (
    <div className="@container flex h-full flex-col overflow-hidden bg-background">
      {/* Calm Single-Row Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/60 px-4 md:px-6">
        <div
          className="hidden min-w-0 items-center gap-2 truncate py-1 text-xs font-medium text-muted-foreground @[540px]:inline-flex"
          title={statusTooltip}
        >
          <span className={cn("size-1.5 shrink-0 rounded-full", statusDotClass)} />
          <span className="truncate whitespace-nowrap tabular-nums">
            {statusSummaryParts.join(" · ")}
          </span>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!canEdit}
            onClick={onOpenBlankCampaign}
            className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs whitespace-nowrap"
          >
            <Plus className="size-3.5" />
            <span>Blank Campaign</span>
          </Button>
        </div>
      </header>

      {/* Scrollable Campaigns Home */}
      <div className="flex-1 overflow-auto p-4 md:p-6">
        <div className="mx-auto max-w-5xl space-y-6">
          {/* Hero: Quick Campaign Builder */}
          <section className="space-y-3.5 rounded-2xl border border-border/80 bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <h1 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                  What campaign would you like to launch?
                </h1>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Pick a starter campaign template below — or describe your idea
                  to open a new campaign and choose how you want to start.
                </p>
              </div>

              <span className="shrink-0 rounded-full border border-border/70 bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                {CUSTOMER_FOCUS_LABELS[launcherData.customerType]}
              </span>
            </div>

            <form
              onSubmit={handleSubmitQuickPlan}
              className="flex flex-wrap items-center gap-2 pt-0.5"
            >
              <Input
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                disabled={!canEdit || quickPlanning}
                placeholder="e.g. Launch a Q2 promo for our flagship package..."
                aria-label="Describe the campaign you want to launch"
                className="h-9 min-w-[220px] flex-1 rounded-xl border-border/80 bg-background text-xs focus-visible:border-primary/60"
              />
              <Button
                type="submit"
                size="sm"
                disabled={!canEdit || quickPlanning || promptInput.trim().length === 0}
                className="h-9 cursor-pointer gap-1.5 rounded-xl px-3.5 text-xs"
              >
                {quickPlanning ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Sparkles className="size-3.5" />
                )}
                <span>Plan Campaign</span>
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[11px] text-muted-foreground">Try:</span>
              {QUICK_TRY_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={!canEdit || quickPlanning}
                  onClick={() => setPromptInput(chip.goal)}
                  className="cursor-pointer rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
                >
                  &ldquo;{chip.label}&rdquo;
                </button>
              ))}
            </div>
          </section>

          {/* Single Calm Tip Banner */}
          {nextRecommendation ? (
            <section
              role="status"
              aria-label="Recommended next step"
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-4 py-3.5",
                nextRecommendation.kind === "needs_plan"
                  ? "shadow-[inset_2.5px_0_0_#f59e0b]"
                  : nextRecommendation.kind === "work_deliverables"
                    ? "shadow-[inset_2.5px_0_0_#10b981]"
                    : "shadow-[inset_2.5px_0_0_var(--primary)]",
              )}
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    nextRecommendation.kind === "needs_plan"
                      ? "bg-amber-500"
                      : nextRecommendation.kind === "work_deliverables"
                        ? "bg-emerald-500"
                        : "bg-primary",
                  )}
                />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold text-foreground sm:text-[13px]">
                    {nextRecommendation.title}
                  </p>
                  <p className="text-xs leading-snug text-muted-foreground">
                    {nextRecommendation.description}
                  </p>
                  <p className="pt-0.5 text-[11px] text-muted-foreground/80">
                    {nextRecommendation.metaLabel}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={recommendationBusyId !== null}
                onClick={() => void onRecommendationClick(nextRecommendation)}
                className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg text-xs"
              >
                {recommendationBusyId === nextRecommendation.id && (
                  <Spinner className="size-3" />
                )}
                <span>{nextRecommendation.ctaLabel}</span>
                <ArrowRight className="size-3" />
              </Button>
            </section>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-border/80 bg-card/60 px-4 py-2.5 text-xs shadow-[inset_2.5px_0_0_#10b981]">
              <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
              <span className="truncate font-medium text-foreground">
                All active campaigns are on track
              </span>
            </div>
          )}

          {/* Starter Campaign Templates */}
          <section className="space-y-3" aria-label="Starter Campaign Templates">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Rocket className="size-3.5 text-primary/80" />
                <h2 className="text-sm font-semibold tracking-tight text-foreground">
                  Starter Campaign Templates
                </h2>
              </div>
              <p className="text-xs text-muted-foreground">
                Start a campaign pre-loaded with a tailored deliverables
                checklist — or save any campaign as a reusable template.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 @[560px]:grid-cols-2 @[920px]:grid-cols-4">
              {templates.map((tpl) => (
                <PlaybookCard
                  key={tpl.templateId ?? tpl.slug}
                  tpl={tpl}
                  canEdit={canEdit}
                  launchingSlug={launchingSlug}
                  onLaunchTemplate={onLaunchTemplate}
                  onDeleteTemplate={onDeleteTemplate}
                />
              ))}
            </div>
          </section>

          {/* Full-Width Campaigns List */}
          <section className="space-y-3" aria-label="Campaigns">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold tracking-tight text-foreground">
                  Campaigns
                </h2>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {summary.totalCount}{" "}
                  {summary.totalCount === 1 ? "campaign" : "campaigns"}
                </span>
              </div>

              <div
                role="tablist"
                aria-label="Filter campaigns"
                className="flex flex-wrap items-center gap-1"
              >
                {filterOptions.map((option) => {
                  const isActive = effectiveFilter === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveFilter(option.id)}
                      className={cn(
                        "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        isActive
                          ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                          : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                      )}
                    >
                      <span>{option.label}</span>
                      <span className="text-[11px] tabular-nums opacity-75">
                        {option.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {campaigns.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border/80 bg-card/40 px-5 py-10 text-center">
                <p className="text-sm font-medium text-foreground">
                  No campaigns yet
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Launch a starter template above or describe your first
                  campaign idea to get started.
                </p>
              </div>
            ) : filteredCampaigns.length === 0 ? (
              <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-border/80 bg-card/40 px-5 py-8 text-center">
                <p className="text-xs text-muted-foreground">
                  No campaigns match this filter right now.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveFilter("all")}
                  className="h-8 cursor-pointer rounded-lg text-xs"
                >
                  Show all campaigns
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border/60 rounded-xl border border-border/80 bg-card">
                {filteredCampaigns.map((campaign) => {
                  const dotClass =
                    campaign.bucket === "active"
                      ? "bg-emerald-500"
                      : campaign.bucket === "needs_plan"
                        ? "bg-amber-500"
                        : campaign.bucket === "completed"
                          ? "bg-primary/60"
                          : "border-[1.5px] border-muted-foreground/45 bg-transparent";
                  const relativeTime = formatShortRelativeTime(
                    campaign.lastMessageAt,
                  );
                  const progressPct =
                    campaign.deliverablesCount > 0
                      ? Math.round(
                          (campaign.deliverablesDoneCount /
                            campaign.deliverablesCount) *
                            100,
                        )
                      : 0;
                  const tracking = formatTrackingBadge(campaign);

                  return (
                    <div
                      key={campaign._id}
                      className="group flex items-center justify-between gap-2 px-3.5 py-3 transition-colors hover:bg-foreground/[0.03]"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenCampaign(campaign._id)}
                        className="flex min-w-0 flex-1 cursor-pointer flex-col gap-2 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none @[680px]:flex-row @[680px]:items-center @[680px]:justify-between @[680px]:gap-4"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "mt-1.5 size-2 shrink-0 rounded-full",
                              dotClass,
                            )}
                          />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-semibold tracking-tight text-foreground">
                                {campaign.name}
                              </span>
                              {relativeTime && (
                                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground/80">
                                  <Clock className="size-3" />
                                  <span>{relativeTime}</span>
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-muted-foreground">
                              {campaign.cleanSnippet}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2 pl-4.5 @[680px]:pl-0">
                          {tracking && (
                            <span
                              title={tracking.tooltip}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums",
                                tracking.hasConversion
                                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                  : "bg-muted text-muted-foreground",
                              )}
                            >
                              <TrendingUp className="size-3 shrink-0" />
                              <span>{tracking.label}</span>
                            </span>
                          )}

                          {campaign.deliverablesCount > 0 ? (
                            <span className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                              <span className="h-1.5 w-14 overflow-hidden rounded-full bg-muted">
                                <span
                                  className="block h-full rounded-full bg-emerald-500 transition-all duration-300"
                                  style={{ width: `${progressPct}%` }}
                                />
                              </span>
                              <span>
                                {campaign.deliverablesDoneCount}/
                                {campaign.deliverablesCount} done
                              </span>
                            </span>
                          ) : campaign.bucket === "needs_plan" ? (
                            <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                              Needs planning
                            </span>
                          ) : null}
                        </div>
                      </button>

                      {canEdit && (
                        <div className="shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                          <ConfirmDeleteButton
                            itemName={campaign.name}
                            itemType="campaign"
                            title={`Delete "${campaign.name}"?`}
                            description="This permanently deletes this campaign along with its canvas docs, source files, memories, and chat history. This action cannot be undone."
                            confirmLabel="Delete campaign"
                            ariaLabel={`Delete ${campaign.name}`}
                            size="icon"
                            className="size-7 cursor-pointer rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            onConfirm={() =>
                              onDeleteCampaign(campaign._id, campaign.name)
                            }
                          >
                            <Trash2 className="size-3.5" />
                          </ConfirmDeleteButton>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
