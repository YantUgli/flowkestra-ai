import { useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Link, useParams } from "react-router-dom";
import {
  ArrowUpRight,
  Brain,
  CheckCircle2,
  ChevronRight,
  FileCheck2,
  FolderKanban,
  LifeBuoy,
  Receipt,
  ShieldAlert,
  Sparkles,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { formatCurrencyAmount } from "@/convex/lib/crm_form_calc.ts";
import { DEFAULT_SECTION } from "@/lib/agent-nav.ts";
import { useAuth } from "@/hooks/use-auth.ts";
import { cn } from "@/lib/utils.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";
import {
  CalmBellStrip,
  CalmOverviewCard,
  CalmOverviewShell,
  CalmOverviewSkeleton,
  CalmStatCard,
  type CalmCardTone,
  type CalmOverviewRowItem,
  type CalmStatCardItem,
} from "@/components/calm-overview-layout.tsx";
import {
  formatOverviewRelativeTime,
  getOverviewGreeting,
  getOverviewInitials,
  OVERVIEW_COUNT_FORMATTER,
} from "@/lib/calm-overview-utils.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import {
  getErrorMessage,
  getQueueItemPath,
  getQueueKindLabel,
} from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import type { QueueItem } from "@/live/types.ts";
import { useLiveResource, useLiveSession } from "@/live/use-live.ts";
import { LiveErrorState } from "@/views/live/components/live-page-shell.tsx";
import TopBar from "../_components/top-bar.tsx";

type BusinessOverview = FunctionReturnType<typeof api.overview.getBusinessOverview>;
type BriefingData = FunctionReturnType<typeof api.workforce_advisor.listBriefing>;

const DATETIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

function formatCount(value: number): string {
  return OVERVIEW_COUNT_FORMATTER.format(Number.isFinite(value) ? value : 0);
}

function formatMoney(amount: number, currency?: string | null): string {
  return formatCurrencyAmount(Number.isFinite(amount) ? amount : 0, currency?.trim() || "IDR");
}

function formatDateTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "—";
  return DATETIME_FORMATTER.format(new Date(parsed));
}

function formatShortDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "—";
  return SHORT_DATE_FORMATTER.format(new Date(parsed));
}

const APPROVAL_KIND_LABELS: Record<
  "quotation_send" | "invoice_send" | "letter_send" | "discount_override",
  string
> = {
  quotation_send: "Quotation",
  invoice_send: "Invoice",
  letter_send: "Letter",
  discount_override: "Discount",
};

const TICKET_PRIORITY_CLASSES: Record<"urgent" | "high" | "medium" | "low", string> = {
  urgent: "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300",
  high: "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  medium: "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300",
  low: "border-border bg-muted text-muted-foreground",
};

const DOC_STATUS_LABELS: Record<string, string> = {
  waiting_approval: "Waiting approval",
  sent: "Sent",
  accepted: "Accepted",
  paid: "Paid",
  draft: "Draft",
  rejected: "Rejected",
  expired: "Expired",
};

const CALM_ACTION_BUTTON_CLASS =
  "h-7 cursor-pointer gap-1.5 px-2.5 text-xs font-medium hover:bg-foreground/5";

function buildRailCards(
  wsId: Id<"workspaces">,
  overview: BusinessOverview,
  queueCount: number,
  queueFailed: boolean,
): CalmStatCardItem[] {
  const { agents, team, credits, salesOps, marketing, backOffice } = overview;
  const items: CalmStatCardItem[] = [];

  if (salesOps !== null) {
    items.push(
      {
        key: "open-pipeline",
        to: `/w/${wsId}/sales-ops?tab=pipeline`,
        value: formatMoney(salesOps.openPipelineValue, salesOps.currency),
        label: "Open pipeline",
        pill: `${formatCount(salesOps.openDealsCount)} ${salesOps.openDealsCount === 1 ? "deal" : "deals"}`,
        pillTone: salesOps.openDealsCount > 0 ? "positive" : "neutral",
      },
      {
        key: "closed-won",
        to: `/w/${wsId}/sales-ops?tab=pipeline`,
        value: formatMoney(salesOps.wonValue, salesOps.currency),
        label: "Closed won",
        pill: `${formatCount(salesOps.wonDealsCount)} won`,
        pillTone: "neutral",
      },
      {
        key: "upcoming-bookings",
        to: `/w/${wsId}/sales-ops?tab=bookings`,
        value: formatCount(salesOps.upcomingBookingsCount),
        label: "Upcoming bookings",
        pill: `${formatCount(salesOps.totalContacts)} contacts`,
        pillTone: "neutral",
      },
    );
  } else if (marketing !== null) {
    items.push(
      {
        key: "active-campaigns",
        to: `/w/${wsId}/marketing?tab=campaigns`,
        value: formatCount(marketing.activeCampaignsCount),
        label: "Active campaigns",
        pill: `${formatCount(marketing.formSubmissionsCount)} leads`,
        pillTone: marketing.formSubmissionsCount > 0 ? "positive" : "neutral",
      },
      {
        key: "human-staff",
        to: `/w/${wsId}/settings?tab=team`,
        value: formatCount(team.total),
        label: team.total === 1 ? "Team member" : "Team members",
        pill: `${formatCount(team.ownersAdmins)} ${team.ownersAdmins === 1 ? "admin" : "admins"}`,
        pillTone: "neutral",
      },
    );
  }

  if (salesOps !== null || backOffice !== null || queueCount > 0) {
    const waitingCount =
      (salesOps?.pendingApprovalsCount ?? 0) +
      (backOffice?.waitingApprovalDocsCount ?? 0) +
      queueCount;
    const pill = queueFailed
      ? "Not loaded"
      : queueCount > 0
        ? `${formatCount(waitingCount)} pending`
        : waitingCount === 0
          ? "All clear"
          : salesOps && backOffice && backOffice.waitingApprovalDocsCount > 0
            ? `${formatCount(backOffice.waitingApprovalDocsCount)} ${backOffice.waitingApprovalDocsCount === 1 ? "doc" : "docs"}`
            : `${formatCount(waitingCount)} pending`;

    items.push({
      key: "waiting-approvals",
      to:
        queueCount > 0 || queueFailed
          ? `/w/${wsId}/live/persetujuan`
          : salesOps
            ? `/w/${wsId}/sales-ops?tab=approvals`
            : `/w/${wsId}/back-office`,
      value: queueFailed ? "—" : formatCount(waitingCount),
      label: "Waiting approval",
      pill,
      pillTone: waitingCount > 0 || queueFailed ? "warning" : "positive",
    });
  }

  items.push(
    {
      key: "ai-agents",
      to: `/w/${wsId}/agents`,
      value: formatCount(agents.enabled),
      label: "Active AI agents",
      pill: `${formatCount(agents.runsToday)} ${agents.runsToday === 1 ? "run" : "runs"} today`,
      pillTone: "neutral",
    },
    {
      key: "credits",
      to: `/w/${wsId}/settings?tab=billing`,
      value: formatCount(credits.balance),
      label: "AI credits left",
      pill: credits.planSlug.toUpperCase(),
      pillTone: credits.balance > 0 ? "neutral" : "warning",
    },
  );

  return items.slice(0, 6);
}

function buildBellSummaryLinks(
  wsId: Id<"workspaces">,
  overview: BusinessOverview,
): Array<{ key: string; label: string; to: string }> {
  const { salesOps, pendingPromotions } = overview;
  const links: Array<{ key: string; label: string; to: string }> = [];

  if (salesOps) {
    const activeChats = salesOps.needsHumanCount + salesOps.unreadConversationsCount;
    if (activeChats > 0) {
      links.push({
        key: "chats",
        label: `${formatCount(activeChats)} active ${activeChats === 1 ? "chat" : "chats"}`,
        to: `/w/${wsId}/sales-ops?tab=inbox`,
      });
    }
    if (salesOps.waitingAutomationRunsCount > 0) {
      links.push({
        key: "flows",
        label: `${formatCount(salesOps.waitingAutomationRunsCount)} paused ${salesOps.waitingAutomationRunsCount === 1 ? "flow" : "flows"}`,
        to: `/w/${wsId}/sales-ops?tab=automations`,
      });
    }
  }

  if (pendingPromotions.count > 0) {
    links.push({
      key: "memory",
      label: `${formatCount(pendingPromotions.count)} memory ${pendingPromotions.count === 1 ? "review" : "reviews"}`,
      to: `/w/${wsId}/knowledge?tab=memory&view=review`,
    });
  }

  return links;
}

function buildActionCards(
  wsId: Id<"workspaces">,
  overview: BusinessOverview,
  briefing: BriefingData | undefined,
  queue: QueueItem[],
): Array<{
  key: string;
  icon: LucideIcon;
  title: string;
  tone: CalmCardTone;
  headerLinkTo: string;
  headerLinkLabel: string;
  items: CalmOverviewRowItem[];
  note?: ReactNode;
}> {
  const { salesOps, governanceAlerts } = overview;
  const cards: Array<{
    key: string;
    icon: LucideIcon;
    title: string;
    tone: CalmCardTone;
    headerLinkTo: string;
    headerLinkLabel: string;
    items: CalmOverviewRowItem[];
    note?: ReactNode;
  }> = [];

  if (queue.length > 0) {
    const approvalsPath = `/w/${wsId}/live/persetujuan`;
    cards.push({
      key: "campaign-queue",
      icon: FileCheck2,
      title: `${formatCount(queue.length)} pekerjaan menunggu tindakan Anda`,
      tone: "amber",
      headerLinkTo: approvalsPath,
      headerLinkLabel: "Persetujuan",
      items: queue.map((item) => ({
        id: `${item.jenis}-${item.id}`,
        to: getQueueItemPath(wsId, item) ?? approvalsPath,
        initials: getOverviewInitials(item.judul),
        title: item.judul,
        summary: item.alasan,
        badge: getQueueKindLabel(item.jenis),
      })),
    });
  }

  // 1. AI Briefing first
  const openBriefingItems = briefing?.openItems ?? [];
  if (openBriefingItems.length > 0) {
    cards.push({
      key: "gia-briefing",
      icon: Sparkles,
      title: `GIA's Briefing · ${formatCount(openBriefingItems.length)} ${openBriefingItems.length === 1 ? "suggestion" : "suggestions"}`,
      tone: "emerald",
      headerLinkTo: `/w/${wsId}/agents`,
      headerLinkLabel: "AI Team",
      items: openBriefingItems.map((item) => ({
        id: item._id,
        to: `/w/${wsId}/agents`,
        initials: getOverviewInitials(item.agentName || item.title),
        title: item.title,
        summary: item.summary,
        timestamp: formatOverviewRelativeTime(item.updatedAt),
      })),
    });
  }

  // 2. Important items NOT already in the top-right Bell
  if (salesOps && salesOps.pendingApprovalsCount > 0) {
    cards.push({
      key: "approvals",
      icon: FileCheck2,
      title: `Review ${formatCount(salesOps.pendingApprovalsCount)} ${salesOps.pendingApprovalsCount === 1 ? "approval" : "approvals"} waiting for sign-off`,
      tone: "amber",
      headerLinkTo: `/w/${wsId}/sales-ops?tab=approvals`,
      headerLinkLabel: "Approvals",
      items: salesOps.recentApprovals.map((item) => ({
        id: item._id,
        to: `/w/${wsId}/sales-ops?tab=approvals`,
        initials: getOverviewInitials(item.customerName || item.title),
        title: `${APPROVAL_KIND_LABELS[item.kind]} · ${item.title}`,
        summary: `${item.customerName} · requested by ${item.requestedBy}`,
        timestamp: formatOverviewRelativeTime(item.createdAt),
      })),
    });
  }

  if (salesOps && salesOps.openTicketsCount > 0) {
    cards.push({
      key: "tickets",
      icon: LifeBuoy,
      title: `Check ${formatCount(salesOps.openTicketsCount)} open support ${salesOps.openTicketsCount === 1 ? "ticket" : "tickets"}`,
      tone: salesOps.overdueTicketsCount > 0 ? "rose" : "amber",
      headerLinkTo: `/w/${wsId}/sales-ops?tab=pipeline&view=tickets`,
      headerLinkLabel: "Tickets",
      items: salesOps.urgentTickets.map((ticket) => ({
        id: ticket._id,
        to: `/w/${wsId}/sales-ops?tab=pipeline&view=tickets`,
        initials: `#${ticket.ticketNumber.slice(-2)}`,
        title: `#${ticket.ticketNumber} · ${ticket.title}`,
        summary: `Due ${formatShortDate(ticket.slaDueAt)}`,
        badge: ticket.priority,
        badgeClassName: cn("capitalize", TICKET_PRIORITY_CLASSES[ticket.priority]),
      })),
      note:
        salesOps.overdueTicketsCount > 0 || salesOps.humanReviewTicketsCount > 0 ? (
          <p className="rounded-lg border border-border/60 bg-background/50 px-3 py-2 text-xs text-muted-foreground">
            {formatCount(salesOps.overdueTicketsCount)} overdue ·{" "}
            {formatCount(salesOps.humanReviewTicketsCount)} waiting for human review
          </p>
        ) : undefined,
    });
  }

  if (salesOps && salesOps.pendingStageSuggestionsCount > 0) {
    cards.push({
      key: "stage-suggestions",
      icon: Workflow,
      title: `Review ${formatCount(salesOps.pendingStageSuggestionsCount)} pipeline stage ${salesOps.pendingStageSuggestionsCount === 1 ? "suggestion" : "suggestions"}`,
      tone: "primary",
      headerLinkTo: `/w/${wsId}/sales-ops?tab=pipeline`,
      headerLinkLabel: "Pipeline",
      items: [
        {
          id: "stage-suggestions-row",
          to: `/w/${wsId}/sales-ops?tab=pipeline`,
          initials: "AI",
          title: "AI deal stage move suggestions",
          summary: `${formatCount(salesOps.pendingStageSuggestionsCount)} deal updates suggested for your review.`,
          badge: `${formatCount(salesOps.pendingStageSuggestionsCount)} pending`,
        },
      ],
    });
  }

  const auditAlertCount = governanceAlerts.flaggedCount + governanceAlerts.failedChecksCount;
  if (auditAlertCount > 0) {
    const auditRows: CalmOverviewRowItem[] = governanceAlerts.recentFlagged.map((flag) => ({
      id: flag._id,
      to: `/w/${wsId}/governance`,
      initials: getOverviewInitials(flag.agentName),
      title: flag.agentName,
      summary: flag.summary,
      badge: flag.outcome,
      badgeClassName: "border-rose-500/40 bg-rose-500/15 capitalize text-rose-700 dark:text-rose-300",
    }));
    if (governanceAlerts.failedChecksCount > 0) {
      auditRows.push({
        id: "failed-checks",
        to: `/w/${wsId}/governance`,
        initials: "QA",
        title: "Failed accuracy checks",
        summary: `${formatCount(governanceAlerts.failedChecksCount)} checks need a quick review.`,
        badge: `${formatCount(governanceAlerts.failedChecksCount)} failed`,
        badgeClassName: "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300",
      });
    }
    cards.push({
      key: "guardrail-alerts",
      icon: ShieldAlert,
      title: `Review ${formatCount(auditAlertCount)} guardrail ${auditAlertCount === 1 ? "alert" : "alerts"}`,
      tone: governanceAlerts.flaggedCount > 0 ? "rose" : "amber",
      headerLinkTo: `/w/${wsId}/governance`,
      headerLinkLabel: "Audits",
      items: auditRows,
    });
  }

  return cards;
}

export default function BusinessOverviewPage() {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces"> | undefined;
  const { user } = useAuth();
  const session = useLiveSession();
  const room = session?.perusahaan.id === wsId ? session : null;
  const overview = useQuery(
    api.overview.getBusinessOverview,
    wsId ? { workspaceId: wsId } : "skip",
  );
  const briefing = useQuery(
    api.workforce_advisor.listBriefing,
    wsId ? { workspaceId: wsId } : "skip",
  );
  const queueResource = useLiveResource<QueueItem[]>(
    () => (room ? liveClient().getQueue() : Promise.resolve([])),
    [room?.perusahaan.id, room?.peran],
  );

  const [detailsOpen, setDetailsOpen] = useState(false);

  const displayName = user?.profile.name?.trim() || "";
  const firstName = displayName.split(/\s+/)[0] || "";
  const queueError = room ? queueResource.error : null;
  const queueItems = room && !queueError ? (queueResource.data ?? []) : [];
  const queueLoading = room !== null && queueResource.data === null && !queueError;
  const actionCards =
    wsId && overview !== undefined
      ? buildActionCards(wsId, overview, briefing, queueItems)
      : [];
  const bellLinks =
    wsId && overview !== undefined ? buildBellSummaryLinks(wsId, overview) : [];
  const railCards =
    wsId && overview !== undefined
      ? buildRailCards(wsId, overview, queueItems.length, queueError !== null)
      : [];
  const allCaughtUp =
    overview !== undefined &&
    queueError === null &&
    actionCards.length === 0 &&
    bellLinks.length === 0;

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Business Overview" />
      <div className="flex-1 overflow-auto">
        {!wsId || overview === undefined || queueLoading ? (
          <CalmOverviewSkeleton railCount={6} />
        ) : (
          <CalmOverviewShell
            eyebrow={getOverviewGreeting(firstName)}
            headline={
              allCaughtUp
                ? "You\u2019re all caught up today."
                : "Here\u2019s where to start today."
            }
            rail={railCards.map((item) => (
              <CalmStatCard key={item.key} item={item} />
            ))}
          >
            {queueError && (
              <LiveErrorState
                message={getErrorMessage(queueError)}
                onRetry={queueResource.reload}
              />
            )}
            {allCaughtUp ? (
              <section className="space-y-4 rounded-xl border bg-card p-6">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
                    <CheckCircle2 className="size-4.5" />
                  </span>
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold text-foreground">
                      Nothing urgent waiting right now
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      No pending approvals, handoffs, or guardrail alerts. Your AI team is running
                      smoothly.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {overview.marketing !== null && (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className={CALM_ACTION_BUTTON_CLASS}
                    >
                      <Link to={`/w/${wsId}/marketing`}>Open Marketing</Link>
                    </Button>
                  )}
                  {overview.salesOps !== null && (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className={CALM_ACTION_BUTTON_CLASS}
                    >
                      <Link to={`/w/${wsId}/sales-ops`}>Open Sales &amp; Ops</Link>
                    </Button>
                  )}
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className={CALM_ACTION_BUTTON_CLASS}
                  >
                    <Link to={`/w/${wsId}/agents`}>Open AI Team</Link>
                  </Button>
                </div>
              </section>
            ) : (
              <>
                {actionCards.map((card) => (
                  <CalmOverviewCard
                    key={card.key}
                    icon={card.icon}
                    title={card.title}
                    tone={card.tone}
                    headerLinkTo={card.headerLinkTo}
                    headerLinkLabel={card.headerLinkLabel}
                    items={card.items}
                    note={card.note}
                  />
                ))}
                <CalmBellStrip links={bellLinks} />
              </>
            )}

            <Collapsible
              open={detailsOpen}
              onOpenChange={setDetailsOpen}
              className="border-t pt-4"
            >
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2 text-xs text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <ChevronRight
                      className={cn(
                        "size-3.5 transition-transform",
                        detailsOpen && "rotate-90",
                      )}
                    />
                    <span>More workspace details</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Pipeline stages · Bookings · Documents · Active agents
                  </span>
                </button>
              </CollapsibleTrigger>

              <CollapsibleContent className="pt-4">
                <div
                  className={cn(
                    "grid grid-cols-1 gap-6",
                    (overview.salesOps !== null || overview.backOffice !== null) &&
                      "xl:grid-cols-2",
                  )}
                >
                  {(overview.salesOps !== null || overview.backOffice !== null) && (
                    <SalesBookingsAndBackOfficeCard wsId={wsId} overview={overview} />
                  )}
                  <WorkforceAndReliabilityCard wsId={wsId} overview={overview} />
                </div>
              </CollapsibleContent>
            </Collapsible>
          </CalmOverviewShell>
        )}
      </div>
    </div>
  );
}

function SalesBookingsAndBackOfficeCard({
  wsId,
  overview,
}: {
  wsId: Id<"workspaces">;
  overview: BusinessOverview;
}) {
  const { salesOps, backOffice } = overview;
  const maxStageCount = salesOps
    ? Math.max(1, ...salesOps.stageCounts.map((s) => s.count))
    : 1;

  return (
    <Card className="gap-5 py-5">
      <CardHeader className="px-6 pb-0">
        <CardTitle className="text-base font-semibold">
          {salesOps ? "Pipeline, Bookings & Documents" : "Back Office Commercial Documents"}
        </CardTitle>
        <CardDescription className="text-xs">
          Live deal progression, scheduled meetings, and billing documents
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 px-6">
        {salesOps && (
          <>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Sales Pipeline Stages
                </h3>
                <Link
                  to={`/w/${wsId}/sales-ops?tab=pipeline`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Open pipeline
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </div>
              {salesOps.stageCounts.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  No pipeline stages configured yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {salesOps.stageCounts.map((stage) => {
                    const widthPct = Math.round((stage.count / maxStageCount) * 100);
                    return (
                      <div key={stage.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: stage.color || "#64748b" }}
                            />
                            <span className="truncate font-medium text-foreground">
                              {stage.name}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2 tabular-nums text-muted-foreground">
                            <span>{formatCount(stage.count)}</span>
                            {stage.value > 0 && (
                              <span>· {formatMoney(stage.value, salesOps.currency)}</span>
                            )}
                          </div>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${stage.count > 0 ? Math.max(6, widthPct) : 0}%`,
                              backgroundColor: stage.color || "hsl(var(--primary))",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2.5 border-t pt-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Upcoming Confirmed Bookings ({formatCount(salesOps.upcomingBookingsCount)})
                </h3>
                <Link
                  to={`/w/${wsId}/sales-ops?tab=bookings`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  View bookings
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </div>
              {salesOps.upcomingBookings.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  No upcoming confirmed bookings scheduled.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {salesOps.upcomingBookings.map((booking) => (
                    <Link
                      key={booking._id}
                      to={`/w/${wsId}/sales-ops?tab=bookings`}
                      className="flex items-center justify-between gap-3 rounded-lg border bg-background/60 px-3 py-2 text-xs transition-colors hover:border-border hover:bg-background"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate font-medium text-foreground">
                          {booking.customerName}
                        </p>
                        <p className="truncate text-muted-foreground">
                          {formatDateTime(booking.startAt)}
                          {booking.bookingPageName ? ` · ${booking.bookingPageName}` : ""}
                        </p>
                      </div>
                      {booking.dealAmount !== null && booking.dealAmount > 0 && (
                        <span className="shrink-0 font-medium tabular-nums text-foreground">
                          {formatMoney(
                            booking.dealAmount,
                            booking.currency ?? salesOps.currency,
                          )}
                        </span>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {backOffice && (
          <div className={cn("space-y-3", salesOps && "border-t pt-4")}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Receipt className="size-3.5" />
                Back Office Documents
              </h3>
              <Link
                to={`/w/${wsId}/back-office`}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Open Back Office
                <ArrowUpRight className="size-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border bg-muted/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">Waiting approval</p>
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {formatCount(backOffice.waitingApprovalDocsCount)}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">Sent / Unpaid</p>
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {formatCount(backOffice.sentOrUnpaidDocsCount)}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">Unpaid total</p>
                <p className="truncate text-sm font-semibold tabular-nums text-foreground">
                  {formatMoney(backOffice.unpaidTotalValue, backOffice.currency)}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">Unsynced won deals</p>
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {formatCount(backOffice.unsyncedWonDealsCount)}
                </p>
              </div>
            </div>

            {backOffice.recentDocs.length > 0 && (
              <div className="space-y-1.5">
                {backOffice.recentDocs.map((doc) => (
                  <Link
                    key={doc._id}
                    to={`/w/${wsId}/back-office`}
                    className="flex items-center justify-between gap-3 rounded-lg border bg-background/60 px-3 py-2 text-xs transition-colors hover:border-border hover:bg-background"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate font-medium text-foreground">
                        <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">
                          {doc.docNumber}
                        </span>
                        {doc.title}
                      </p>
                      <p className="truncate text-muted-foreground">
                        {doc.customerName} · {DOC_STATUS_LABELS[doc.status] ?? doc.status}
                      </p>
                    </div>
                    <span className="shrink-0 font-medium tabular-nums text-foreground">
                      {formatMoney(doc.total, doc.currency)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function WorkforceAndReliabilityCard({
  wsId,
  overview,
}: {
  wsId: Id<"workspaces">;
  overview: BusinessOverview;
}) {
  const { agents, office, governanceAlerts } = overview;

  return (
    <Card className="flex flex-col justify-between gap-5 py-5">
      <div className="space-y-5">
        <CardHeader className="px-6 pb-0">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base font-semibold">
              Workforce &amp; AI Reliability
            </CardTitle>
            <Link
              to={`/w/${wsId}/agents`}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              View roster
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <CardDescription className="text-xs">
            Most active workspace agents today and Company Vault health
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-2 px-6">
          {agents.topAgents.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-6 text-center">
              <p className="text-xs text-muted-foreground">No workspace agents hired yet.</p>
              <Button variant="link" size="sm" asChild className="mt-1 h-auto p-0 text-xs">
                <Link to={`/w/${wsId}/agents`}>Visit Agents Roster</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {agents.topAgents.map((agent) => (
                <Link
                  key={agent._id}
                  to={`/w/${wsId}/agents/${agent._id}/${DEFAULT_SECTION}`}
                  className="group flex items-center justify-between gap-3 rounded-lg border bg-background/60 px-3 py-2.5 transition-colors hover:border-border hover:bg-background"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AgentAvatar
                      name={agent.name}
                      color={agent.color}
                      size="sm"
                      isGia={agent.systemRole === "gia"}
                    />
                    <span className="truncate text-xs font-medium text-foreground">
                      {agent.name}
                    </span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      {agent.model === "pro" ? "Pro" : "Light"}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {formatCount(agent.runsToday)} {agent.runsToday === 1 ? "run" : "runs"} today
                    </span>
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        agent.enabled
                          ? "bg-emerald-500 ring-2 ring-emerald-500/20"
                          : "bg-muted-foreground/40",
                      )}
                      aria-label={agent.enabled ? "Enabled" : "Disabled"}
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </div>

      <div className="px-6">
        <div className="grid grid-cols-1 gap-2.5 border-t pt-4 sm:grid-cols-3">
          <Link
            to={`/w/${wsId}/rooms`}
            className="group rounded-lg border bg-muted/30 px-3 py-2.5 transition-colors hover:border-border hover:bg-muted/50"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <FolderKanban className="size-3.5" />
                Project Suites
              </span>
              <ArrowUpRight className="size-3 opacity-60 group-hover:opacity-100" />
            </div>
            <p className="pt-1 text-base font-semibold tabular-nums text-foreground">
              {formatCount(office.activeProjectSuitesCount)}
            </p>
          </Link>

          <Link
            to={`/w/${wsId}/knowledge`}
            className="group rounded-lg border bg-muted/30 px-3 py-2.5 transition-colors hover:border-border hover:bg-muted/50"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Brain className="size-3.5" />
                Knowledge Docs
              </span>
              <ArrowUpRight className="size-3 opacity-60 group-hover:opacity-100" />
            </div>
            <p className="pt-1 text-base font-semibold tabular-nums text-foreground">
              {formatCount(office.knowledgeDocsCount)}
            </p>
          </Link>

          <Link
            to={`/w/${wsId}/governance`}
            className="group rounded-lg border bg-muted/30 px-3 py-2.5 transition-colors hover:border-border hover:bg-muted/50"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5" />
                AI Accuracy Rate
              </span>
              <ArrowUpRight className="size-3 opacity-60 group-hover:opacity-100" />
            </div>
            <p className="pt-1 text-base font-semibold tabular-nums text-foreground">
              {governanceAlerts.accuracyRatePct !== null
                ? `${governanceAlerts.accuracyRatePct}%`
                : "No checks yet"}
            </p>
          </Link>
        </div>
      </div>
    </Card>
  );
}
