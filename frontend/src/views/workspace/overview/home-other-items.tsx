import { useState } from "react";
import { Link } from "react-router-dom";
import type { FunctionReturnType } from "convex/server";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  LifeBuoy,
  ShieldAlert,
  Sparkles,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { cn } from "@/lib/utils.ts";

type BusinessOverview = FunctionReturnType<typeof api.overview.getBusinessOverview>;
type BriefingData = FunctionReturnType<typeof api.workforce_advisor.listBriefing>;

const COUNT_FORMATTER_ID = new Intl.NumberFormat("id-ID");
const DATE_FORMATTER_ID = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatCountId(value: number): string {
  return COUNT_FORMATTER_ID.format(Number.isFinite(value) ? value : 0);
}

function formatDateIdShort(value: string | number | undefined | null): string {
  if (value === undefined || value === null || value === "") return "";
  const parsed = typeof value === "number" ? value : Date.parse(value);
  if (Number.isNaN(parsed)) return "";
  return DATE_FORMATTER_ID.format(new Date(parsed));
}

const APPROVAL_KIND_LABELS: Record<
  "quotation_send" | "invoice_send" | "letter_send" | "discount_override",
  string
> = {
  quotation_send: "Penawaran",
  invoice_send: "Invoice",
  letter_send: "Surat",
  discount_override: "Diskon",
};

const TICKET_PRIORITY_LABELS: Record<"urgent" | "high" | "medium" | "low", string> = {
  urgent: "Mendesak",
  high: "Tinggi",
  medium: "Sedang",
  low: "Rendah",
};

const TICKET_PRIORITY_CLASSES: Record<"urgent" | "high" | "medium" | "low", string> = {
  urgent: "border-destructive/40 bg-destructive/10 text-destructive",
  high: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  medium: "border-border bg-muted text-foreground",
  low: "border-border bg-muted text-muted-foreground",
};

interface OtherRow {
  id: string;
  to: string;
  title: string;
  summary: string;
  meta?: string;
  badge?: string;
  badgeClassName?: string;
}

interface OtherCard {
  key: string;
  icon: LucideIcon;
  title: string;
  headerLinkTo: string;
  headerLinkLabel: string;
  items: OtherRow[];
  note?: string;
}

interface SummaryLink {
  key: string;
  label: string;
  to: string;
}

function buildOtherCards(
  wsId: Id<"workspaces">,
  overview: BusinessOverview,
  briefing: BriefingData | undefined,
): OtherCard[] {
  const { salesOps, governanceAlerts } = overview;
  const cards: OtherCard[] = [];

  const openBriefingItems = briefing?.openItems ?? [];
  if (openBriefingItems.length > 0) {
    cards.push({
      key: "gia-briefing",
      icon: Sparkles,
      title: `Saran GIA · ${formatCountId(openBriefingItems.length)}`,
      headerLinkTo: `/w/${wsId}/agents`,
      headerLinkLabel: "Asisten AI",
      items: openBriefingItems.map((item) => ({
        id: item._id,
        to: `/w/${wsId}/agents`,
        title: item.title,
        summary: item.summary,
        meta: formatDateIdShort(item.updatedAt),
      })),
    });
  }

  if (salesOps && salesOps.pendingApprovalsCount > 0) {
    cards.push({
      key: "approvals",
      icon: FileCheck2,
      title: `Menunggu keputusan · ${formatCountId(salesOps.pendingApprovalsCount)}`,
      headerLinkTo: `/w/${wsId}/sales-ops?tab=approvals`,
      headerLinkLabel: "Penjualan",
      items: salesOps.recentApprovals.map((item) => ({
        id: item._id,
        to: `/w/${wsId}/sales-ops?tab=approvals`,
        title: `${APPROVAL_KIND_LABELS[item.kind]} · ${item.title}`,
        summary: `${item.customerName} · diminta oleh ${item.requestedBy}`,
        meta: formatDateIdShort(item.createdAt),
      })),
    });
  }

  if (salesOps && salesOps.openTicketsCount > 0) {
    const hasExtra =
      salesOps.overdueTicketsCount > 0 || salesOps.humanReviewTicketsCount > 0;
    cards.push({
      key: "tickets",
      icon: LifeBuoy,
      title: `Tiket bantuan · ${formatCountId(salesOps.openTicketsCount)}`,
      headerLinkTo: `/w/${wsId}/sales-ops?tab=pipeline&view=tickets`,
      headerLinkLabel: "Penjualan",
      items: salesOps.urgentTickets.map((ticket) => ({
        id: ticket._id,
        to: `/w/${wsId}/sales-ops?tab=pipeline&view=tickets`,
        title: `#${ticket.ticketNumber} · ${ticket.title}`,
        summary: `Tenggat ${formatDateIdShort(ticket.slaDueAt) || "—"}`,
        badge: TICKET_PRIORITY_LABELS[ticket.priority],
        badgeClassName: TICKET_PRIORITY_CLASSES[ticket.priority],
      })),
      note: hasExtra
        ? `${formatCountId(salesOps.overdueTicketsCount)} melewati tenggat · ${formatCountId(salesOps.humanReviewTicketsCount)} menunggu tinjauan tim`
        : undefined,
    });
  }

  if (salesOps && salesOps.pendingStageSuggestionsCount > 0) {
    cards.push({
      key: "stage-suggestions",
      icon: Workflow,
      title: `Saran GIA · ${formatCountId(salesOps.pendingStageSuggestionsCount)} tahap penjualan`,
      headerLinkTo: `/w/${wsId}/sales-ops?tab=pipeline`,
      headerLinkLabel: "Penjualan",
      items: [
        {
          id: "stage-suggestions-row",
          to: `/w/${wsId}/sales-ops?tab=pipeline`,
          title: "Saran pemindahan tahap penjualan",
          summary: `${formatCountId(salesOps.pendingStageSuggestionsCount)} pembaruan tahap siap ditinjau.`,
          badge: `${formatCountId(salesOps.pendingStageSuggestionsCount)} menunggu`,
        },
      ],
    });
  }

  const auditAlertCount =
    governanceAlerts.flaggedCount + governanceAlerts.failedChecksCount;
  if (auditAlertCount > 0) {
    const auditRows: OtherRow[] = governanceAlerts.recentFlagged.map((flag) => ({
      id: flag._id,
      to: `/w/${wsId}/governance`,
      title: flag.agentName,
      summary: flag.summary,
      badge: flag.outcome,
      badgeClassName: "border-destructive/40 bg-destructive/10 text-destructive",
    }));
    if (governanceAlerts.failedChecksCount > 0) {
      auditRows.push({
        id: "failed-checks",
        to: `/w/${wsId}/governance`,
        title: "Pemeriksaan akurasi gagal",
        summary: `${formatCountId(governanceAlerts.failedChecksCount)} pemeriksaan perlu ditinjau.`,
        badge: `${formatCountId(governanceAlerts.failedChecksCount)} gagal`,
        badgeClassName:
          "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
      });
    }
    cards.push({
      key: "guardrail-alerts",
      icon: ShieldAlert,
      title: `Peringatan · ${formatCountId(auditAlertCount)}`,
      headerLinkTo: `/w/${wsId}/governance`,
      headerLinkLabel: "Pemeriksaan",
      items: auditRows,
    });
  }

  return cards;
}

function buildSummaryLinks(
  wsId: Id<"workspaces">,
  overview: BusinessOverview,
): SummaryLink[] {
  const { salesOps, pendingPromotions } = overview;
  const links: SummaryLink[] = [];

  if (salesOps) {
    const activeChats =
      salesOps.needsHumanCount + salesOps.unreadConversationsCount;
    if (activeChats > 0) {
      links.push({
        key: "chats",
        label: `${formatCountId(activeChats)} chat aktif`,
        to: `/w/${wsId}/sales-ops?tab=inbox`,
      });
    }
    if (salesOps.waitingAutomationRunsCount > 0) {
      links.push({
        key: "flows",
        label: `${formatCountId(salesOps.waitingAutomationRunsCount)} alur terjeda`,
        to: `/w/${wsId}/sales-ops?tab=automations`,
      });
    }
  }

  if (pendingPromotions.count > 0) {
    links.push({
      key: "memory",
      label: `${formatCountId(pendingPromotions.count)} tinjauan memori`,
      to: `/w/${wsId}/knowledge?tab=memory&view=review`,
    });
  }

  return links;
}

function OtherItemCard({ card }: { card: OtherCard }) {
  const [expanded, setExpanded] = useState(false);
  const Icon = card.icon;
  const defaultVisibleCount = 2;
  const visibleItems = expanded
    ? card.items
    : card.items.slice(0, defaultVisibleCount);
  const hiddenCount = Math.max(0, card.items.length - defaultVisibleCount);

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4 text-card-foreground">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-foreground">
            <Icon className="size-3.5" aria-hidden="true" />
          </span>
          <p className="truncate text-sm font-medium text-foreground">
            {card.title}
          </p>
        </div>
        <Link
          to={card.headerLinkTo}
          className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <span>{card.headerLinkLabel}</span>
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      <ul className="divide-y">
        {visibleItems.map((item) => (
          <li key={item.id}>
            <Link
              to={item.to}
              className="flex flex-wrap items-start justify-between gap-2 py-2 text-xs transition-colors hover:text-foreground sm:flex-nowrap"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-foreground break-words">
                    {item.title}
                  </span>
                  {item.badge && (
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-4 shrink-0 px-1.5 text-[10px] font-medium",
                        item.badgeClassName,
                      )}
                    >
                      {item.badge}
                    </Badge>
                  )}
                </div>
                <p className="text-muted-foreground break-words">
                  {item.summary}
                </p>
              </div>
              {item.meta && (
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {item.meta}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>

      {card.note && (
        <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          {card.note}
        </p>
      )}

      {hiddenCount > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>
              {expanded
                ? "Tampilkan lebih sedikit"
                : `Lihat ${formatCountId(hiddenCount)} lainnya`}
            </span>
            {expanded ? (
              <ChevronUp className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      )}
    </div>
  );
}

export function HomeOtherItems({
  wsId,
  overview,
  briefing,
  showEmptyWhenNone = false,
}: {
  wsId: Id<"workspaces">;
  overview: BusinessOverview;
  briefing: BriefingData | undefined;
  showEmptyWhenNone?: boolean;
}) {
  const cards = buildOtherCards(wsId, overview, briefing);
  const links = buildSummaryLinks(wsId, overview);

  if (cards.length === 0 && links.length === 0) {
    if (!showEmptyWhenNone) return null;
    return (
      <section className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
        Belum ada yang perlu dikerjakan.
      </section>
    );
  }

  return (
    <section className="space-y-3" aria-labelledby="home-other-heading">
      <h2 id="home-other-heading" className="text-base font-semibold text-foreground">
        Perlu dilihat juga
      </h2>
      {cards.map((card) => (
        <OtherItemCard key={card.key} card={card} />
      ))}
      {links.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border bg-card/50 px-4 py-2.5 text-xs text-muted-foreground">
          {links.map((entry, idx) => (
            <span key={entry.key} className="inline-flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true">·</span>}
              <Link
                to={entry.to}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                {entry.label}
              </Link>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
