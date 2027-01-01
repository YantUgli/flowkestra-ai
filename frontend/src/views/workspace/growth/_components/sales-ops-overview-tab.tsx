import { useState } from "react";
import { useQuery } from "convex/react";
import {
  ArrowUpRight,
  CalendarCheck2,
  CheckCircle2,
  ChevronRight,
  FileCheck2,
  Kanban,
  LifeBuoy,
  Package,
  Radio,
  Workflow,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { formatCurrencyAmount } from "@/convex/lib/crm_form_calc.ts";
import type { SalesOpsTabKey } from "@/lib/workspace-editions.ts";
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
  getOverviewInitials,
  OVERVIEW_COUNT_FORMATTER,
} from "@/lib/calm-overview-utils.ts";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { cn } from "@/lib/utils.ts";
import { CALM_CARD_CLASS } from "./crm-shared-ui.tsx";

const DATETIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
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

function normalizeApprovalTitle(raw: string): string {
  return raw
    .replace(/^\[Demo\]\s+Send\s+(?:\[Demo\]\s+)+/i, "[Demo] Send ")
    .replace(/^(?:\[Demo\]\s+){2,}/i, "[Demo] ");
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

export default function SalesOpsOverviewTab({
  workspaceId,
  allowedTabs,
  getLabel,
  onNavigateTab,
  onOpenConversation,
  onOpenTickets,
  onOpenTicket,
}: {
  workspaceId: Id<"workspaces">;
  allowedTabs: Set<string>;
  getLabel: (key: SalesOpsTabKey) => string;
  onNavigateTab: (tab: SalesOpsTabKey | "approvals") => void;
  onOpenConversation: (conversationId: Id<"crmConversations">, contactId: Id<"crmContacts">) => void;
  onOpenTickets: () => void;
  onOpenTicket: (ticketId: Id<"crmTickets">) => void;
}) {
  const overview = useQuery(api.overview.getSalesOpsOverview, { workspaceId });
  const [detailsOpen, setDetailsOpen] = useState(false);

  const canInbox = allowedTabs.has("inbox");
  const canPipeline = allowedTabs.has("pipeline");
  const canContacts = allowedTabs.has("contacts");
  const canBookings = allowedTabs.has("bookings");
  const canAutomations = allowedTabs.has("automations");
  const canCatalog = allowedTabs.has("catalog");
  const canSettings = allowedTabs.has("settings");

  if (overview === undefined) {
    return (
      <div className="h-full overflow-auto">
        <CalmOverviewSkeleton railCount={5} />
      </div>
    );
  }

  const {
    inbox,
    pipeline,
    tickets,
    bookings,
    approvals,
    automations,
    tasks,
    catalog,
    channels,
    currency,
    serverNowIso,
  } = overview;

  const inboxWaitingCount = inbox.needsHumanCount + inbox.unreadConversationsCount;
  const maxStageCount = Math.max(1, ...pipeline.stageCounts.map((s) => s.count));

  // Right compact 3-row scorecard cards
  const railCards: CalmStatCardItem[] = [];
  if (canPipeline) {
    railCards.push({
      key: "open-pipeline",
      onClick: () => onNavigateTab("pipeline"),
      value: formatMoney(pipeline.openPipelineValue, currency),
      label: `Open ${getLabel("pipeline").toLowerCase()}`,
      pill: `${pipeline.winRatePct}% win`,
      pillTone: pipeline.openDealsCount > 0 ? "positive" : "neutral",
    });
  }
  if (canInbox) {
    railCards.push({
      key: "inbox-queue",
      onClick: () => onNavigateTab("inbox"),
      value: formatCount(inboxWaitingCount),
      label: `${getLabel("inbox")} waiting`,
      pill:
        inbox.needsHumanCount > 0
          ? `${formatCount(inbox.needsHumanCount)} handoff`
          : `${formatCount(inbox.openConversationsCount)} open`,
      pillTone: inbox.needsHumanCount > 0 ? "warning" : "neutral",
    });
  }
  if (canPipeline) {
    railCards.push({
      key: "tickets",
      onClick: onOpenTickets,
      value: formatCount(tickets.openTicketsCount),
      label: "Support tickets",
      pill:
        tickets.overdueTicketsCount > 0
          ? `${formatCount(tickets.overdueTicketsCount)} overdue`
          : tickets.openTicketsCount === 0
            ? "All clear"
            : `${formatCount(tickets.humanReviewTicketsCount)} escalated`,
      pillTone:
        tickets.overdueTicketsCount > 0
          ? "warning"
          : tickets.openTicketsCount === 0
            ? "positive"
            : "neutral",
    });
  }
  if (canBookings || canContacts) {
    railCards.push({
      key: "bookings-contacts",
      onClick: () => onNavigateTab(canBookings ? "bookings" : "contacts"),
      value: formatCount(canBookings ? bookings.upcomingBookingsCount : pipeline.totalContacts),
      label: canBookings ? getLabel("bookings") : getLabel("contacts"),
      pill: `${formatCount(pipeline.totalContacts)} contacts`,
      pillTone: "neutral",
    });
  }
  railCards.push({
    key: "approvals",
    onClick: () => onNavigateTab("approvals"),
    value: formatCount(approvals.pendingApprovalsCount),
    label: "Waiting approval",
    pill: approvals.pendingApprovalsCount > 0 ? `${formatCount(approvals.pendingApprovalsCount)} pending` : "All clear",
    pillTone: approvals.pendingApprovalsCount > 0 ? "warning" : "positive",
  });

  // Left priority cards (items NOT already covered by the top-right Bell)
  const actionCards: Array<{
    key: string;
    icon: LucideIcon;
    title: string;
    tone: CalmCardTone;
    headerLinkLabel: string;
    headerLinkOnClick: () => void;
    items: CalmOverviewRowItem[];
    note?: string;
  }> = [];

  if (approvals.pendingApprovalsCount > 0) {
    actionCards.push({
      key: "approvals",
      icon: FileCheck2,
      title: `Review ${formatCount(approvals.pendingApprovalsCount)} ${approvals.pendingApprovalsCount === 1 ? "approval" : "approvals"} waiting for sign-off`,
      tone: "amber",
      headerLinkLabel: "Approvals",
      headerLinkOnClick: () => onNavigateTab("approvals"),
      items: approvals.recentApprovals.map((item) => ({
        id: item._id,
        onClick: () => onNavigateTab("approvals"),
        initials: getOverviewInitials(item.customerName || item.title),
        title: `${APPROVAL_KIND_LABELS[item.kind]} · ${normalizeApprovalTitle(item.title)}`,
        summary: `${item.customerName} · ${item.summary}`,
        timestamp: formatOverviewRelativeTime(item.createdAt),
      })),
    });
  }

  if (canPipeline && tickets.openTicketsCount > 0) {
    actionCards.push({
      key: "tickets",
      icon: LifeBuoy,
      title: `Check ${formatCount(tickets.openTicketsCount)} open support ${tickets.openTicketsCount === 1 ? "ticket" : "tickets"}`,
      tone: tickets.overdueTicketsCount > 0 ? "rose" : "amber",
      headerLinkLabel: "Tickets",
      headerLinkOnClick: onOpenTickets,
      items: tickets.urgentTickets.map((ticket) => {
        const isOverdue = Boolean(ticket.slaDueAt && ticket.slaDueAt < serverNowIso);
        return {
          id: ticket._id,
          onClick: () => onOpenTicket(ticket._id),
          initials: `#${ticket.ticketNumber.slice(-2)}`,
          title: `#${ticket.ticketNumber} · ${ticket.title}`,
          summary: `${ticket.stage.replaceAll("_", " ")}${isOverdue ? " · Overdue" : ""}`,
          badge: ticket.priority,
          badgeClassName: cn("capitalize", TICKET_PRIORITY_CLASSES[ticket.priority]),
        };
      }),
      note:
        tickets.overdueTicketsCount > 0 || tickets.humanReviewTicketsCount > 0
          ? `${formatCount(tickets.overdueTicketsCount)} overdue · ${formatCount(tickets.humanReviewTicketsCount)} waiting for human review`
          : undefined,
    });
  }

  const followUpRows: CalmOverviewRowItem[] = [];
  if (canPipeline && pipeline.pendingStageSuggestionsCount > 0) {
    followUpRows.push({
      id: "stage-suggestions",
      onClick: () => onNavigateTab("pipeline"),
      initials: "AI",
      title: "AI stage move suggestions",
      summary: `Review ${formatCount(pipeline.pendingStageSuggestionsCount)} recommended ${getLabel("pipeline").toLowerCase()} updates.`,
      badge: `${formatCount(pipeline.pendingStageSuggestionsCount)} pending`,
    });
  }
  if ((canContacts || canPipeline) && tasks.overdueCount > 0) {
    followUpRows.push({
      id: "overdue-tasks",
      onClick: () => onNavigateTab(canContacts ? "contacts" : "pipeline"),
      initials: "FU",
      title: `${formatCount(tasks.overdueCount)} overdue customer follow-up ${tasks.overdueCount === 1 ? "task" : "tasks"}`,
      summary: `${formatCount(tasks.openCount)} total open follow-ups.`,
      badge: "Overdue",
      badgeClassName: "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300",
    });
  }
  if (followUpRows.length > 0) {
    actionCards.push({
      key: "follow-ups",
      icon: Workflow,
      title: `Review ${formatCount(followUpRows.length)} sales follow-up ${followUpRows.length === 1 ? "item" : "items"}`,
      tone: "primary",
      headerLinkLabel: canPipeline ? getLabel("pipeline") : getLabel("contacts"),
      headerLinkOnClick: () => onNavigateTab(canPipeline ? "pipeline" : "contacts"),
      items: followUpRows,
    });
  }

  // Quiet single-line Bell strip for items already notified via the top-right Bell
  const bellLinks: Array<{ key: string; label: string; onClick: () => void }> = [];
  if (canInbox && inboxWaitingCount > 0) {
    const firstConv = inbox.recentConversations[0];
    bellLinks.push({
      key: "handoffs",
      label: `${formatCount(inboxWaitingCount)} active ${inboxWaitingCount === 1 ? "chat" : "chats"}`,
      onClick: () => {
        if (firstConv) onOpenConversation(firstConv._id, firstConv.contactId);
        else onNavigateTab("inbox");
      },
    });
  }
  if (canAutomations && automations.waitingRunsCount > 0) {
    bellLinks.push({
      key: "automations",
      label: `${formatCount(automations.waitingRunsCount)} paused ${automations.waitingRunsCount === 1 ? "flow" : "flows"}`,
      onClick: () => onNavigateTab("automations"),
    });
  }

  const allCaughtUp = actionCards.length === 0 && bellLinks.length === 0;

  return (
    <div className="h-full overflow-auto">
      <CalmOverviewShell
        eyebrow={
          overview.restrictedToAssigned
            ? "Sales & Operations · Assigned View"
            : "Sales & Operations"
        }
        headline={
          allCaughtUp ? "Sales & Ops is all caught up." : "Command Center"
        }
        rail={railCards.map((item) => (
          <CalmStatCard key={item.key} item={item} />
        ))}
      >
        {allCaughtUp ? (
          <section className="flex items-start gap-3 rounded-xl border bg-card p-6">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
              <CheckCircle2 className="size-4.5" />
            </span>
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-foreground">
                Nothing urgent waiting right now
              </h2>
              <p className="text-xs text-muted-foreground">
                No approvals, handoffs, SLA alerts, or overdue follow-ups in this view.
              </p>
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
                headerLinkLabel={card.headerLinkLabel}
                headerLinkOnClick={card.headerLinkOnClick}
                items={card.items}
                note={
                  card.note ? (
                    <p className="rounded-lg border border-border/60 bg-background/50 px-3 py-2 text-xs text-muted-foreground">
                      {card.note}
                    </p>
                  ) : undefined
                }
              />
            ))}
            <CalmBellStrip links={bellLinks} />
          </>
        )}

        {/* Collapsed Detailed Operations Pulse */}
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
                <span>More sales details</span>
              </span>
              <span className="text-xs text-muted-foreground">
                Pipeline stages · Bookings · Automations · Catalog · Channels
              </span>
            </button>
          </CollapsibleTrigger>

          <CollapsibleContent className="pt-4">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {canPipeline && (
                <div className={cn(CALM_CARD_CLASS, "flex min-w-0 flex-col justify-between overflow-hidden")}>
                  <div className="flex items-center justify-between gap-2 border-b border-border/70 px-5 py-3.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <Kanban className="size-4 shrink-0 text-muted-foreground" />
                      <h2 className="truncate text-sm font-semibold text-foreground">
                        {pipeline.primaryPipelineName || getLabel("pipeline")} Progression
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateTab("pipeline")}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <span>Open board</span>
                      <ArrowUpRight className="size-3.5" />
                    </button>
                  </div>

                  <div className="space-y-3 p-5">
                    {pipeline.stageCounts.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border/70 px-3 py-6 text-center text-xs text-muted-foreground">
                        No pipeline stages configured yet.
                      </p>
                    ) : (
                      pipeline.stageCounts.map((stage) => {
                        const widthPct = Math.round((stage.count / maxStageCount) * 100);
                        return (
                          <div key={stage.id} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className="size-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: stage.color || "#64748b" }}
                                />
                                <span className="truncate font-medium text-foreground">
                                  {stage.name}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2 tabular-nums text-muted-foreground">
                                <span>{formatCount(stage.count)}</span>
                                {stage.value > 0 && (
                                  <span>· {formatMoney(stage.value, currency)}</span>
                                )}
                              </div>
                            </div>
                            <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${stage.count > 0 ? Math.max(5, widthPct) : 0}%`,
                                  backgroundColor: stage.color || "var(--foreground)",
                                }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}

                    <button
                      type="button"
                      onClick={onOpenTickets}
                      className="mt-2 flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/50 px-3 py-2 text-left text-xs transition-colors hover:border-foreground/20 hover:bg-muted/40"
                    >
                      <div className="flex items-center gap-2">
                        <LifeBuoy className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="font-medium text-foreground">Support Tickets SLA</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums text-muted-foreground">
                        <span>{formatCount(tickets.openTicketsCount)} open</span>
                        <span>·</span>
                        <span>{formatCount(tickets.humanReviewTicketsCount)} escalated</span>
                        <span>·</span>
                        <span
                          className={
                            tickets.overdueTicketsCount > 0
                              ? "font-medium text-rose-500 dark:text-rose-400"
                              : ""
                          }
                        >
                          {formatCount(tickets.overdueTicketsCount)} overdue
                        </span>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              <div className={cn(CALM_CARD_CLASS, "flex min-w-0 flex-col justify-between overflow-hidden")}>
                <div className="flex items-center justify-between gap-2 border-b border-border/70 px-5 py-3.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <CalendarCheck2 className="size-4 shrink-0 text-muted-foreground" />
                    <h2 className="truncate text-sm font-semibold text-foreground">
                      {canBookings ? `Upcoming ${getLabel("bookings")}` : "Systems & Channels"}
                    </h2>
                  </div>
                  {canBookings && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab("bookings")}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <span>Calendar</span>
                      <ArrowUpRight className="size-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between space-y-4 p-5">
                  {canBookings &&
                    (bookings.upcomingBookings.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => onNavigateTab("bookings")}
                        className="w-full cursor-pointer rounded-lg border border-dashed border-border/70 px-4 py-5 text-center transition-colors hover:border-foreground/25 hover:bg-muted/30"
                      >
                        <p className="text-xs font-medium text-foreground">
                          No upcoming confirmed bookings
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Open {getLabel("bookings")} to manage availability or booking links.
                        </p>
                      </button>
                    ) : (
                      <div className="divide-y divide-border/60 rounded-lg border border-border/70 bg-background/40">
                        {bookings.upcomingBookings.map((booking) => (
                          <button
                            key={booking._id}
                            type="button"
                            onClick={() => onNavigateTab("bookings")}
                            className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-muted/40"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="truncate font-medium text-foreground">
                                {booking.customerName}
                              </p>
                              <p className="truncate text-muted-foreground">
                                {booking.bookingPageName || "Scheduled session"} ·{" "}
                                {formatDateTime(booking.startAt)}
                              </p>
                            </div>
                            {typeof booking.dealAmount === "number" && booking.dealAmount > 0 && (
                              <span className="shrink-0 font-medium text-foreground tabular-nums">
                                {formatMoney(booking.dealAmount, booking.currency || currency)}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    ))}

                  <div className="grid grid-cols-1 gap-2 border-t border-border/70 pt-4 sm:grid-cols-2 xl:grid-cols-3">
                    {canAutomations && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab("automations")}
                        className="min-w-0 cursor-pointer rounded-lg border border-border/70 bg-background/50 p-3 text-left transition-colors hover:border-foreground/25 hover:bg-muted/40"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                          <Zap className="size-3 shrink-0" />
                          <span className="truncate">{getLabel("automations")}</span>
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-foreground tabular-nums">
                          {formatCount(automations.activeCount)} / {formatCount(automations.totalCount)}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">active flows</p>
                      </button>
                    )}

                    {canCatalog && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab("catalog")}
                        className="min-w-0 cursor-pointer rounded-lg border border-border/70 bg-background/50 p-3 text-left transition-colors hover:border-foreground/25 hover:bg-muted/40"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                          <Package className="size-3 shrink-0" />
                          <span className="truncate">{getLabel("catalog")}</span>
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-foreground tabular-nums">
                          {formatCount(catalog.activeCount)}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          of {formatCount(catalog.totalCount)} active
                        </p>
                      </button>
                    )}

                    {canSettings && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab("settings")}
                        className="min-w-0 cursor-pointer rounded-lg border border-border/70 bg-background/50 p-3 text-left transition-colors hover:border-foreground/25 hover:bg-muted/40"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                          <Radio className="size-3 shrink-0" />
                          <span className="truncate">Channels</span>
                        </div>
                        <p className="mt-1.5 flex items-center gap-1.5 truncate text-sm font-semibold text-foreground">
                          <span
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              channels.whatsappReceivingEnabled ? "bg-emerald-400" : "bg-amber-400",
                            )}
                          />
                          <span>{channels.whatsappReceivingEnabled ? "Receiving" : "Paused"}</span>
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          Calendar: {channels.googleCalendarConnected ? "Synced" : "Not linked"}
                        </p>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>
      </CalmOverviewShell>
    </div>
  );
}
