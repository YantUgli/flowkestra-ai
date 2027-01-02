import { useState } from "react";
import { Link } from "react-router-dom";
import type { FunctionReturnType } from "convex/server";
import {
  ArrowUpRight,
  Brain,
  CheckCircle2,
  ChevronRight,
  FolderKanban,
  Receipt,
} from "lucide-react";
import type { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { formatCurrencyAmount } from "@/convex/lib/crm_form_calc.ts";
import { DEFAULT_SECTION } from "@/lib/agent-nav.ts";
import { cn } from "@/lib/utils.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";
import {
  CalmStatCard,
  type CalmStatCardItem,
} from "@/components/calm-overview-layout.tsx";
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

type BusinessOverview = FunctionReturnType<typeof api.overview.getBusinessOverview>;

const COUNT_FORMATTER_ID = new Intl.NumberFormat("id-ID");
const DATETIME_FORMATTER_ID = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function formatCountId(value: number): string {
  return COUNT_FORMATTER_ID.format(Number.isFinite(value) ? value : 0);
}

function formatMoney(amount: number, currency?: string | null): string {
  return formatCurrencyAmount(
    Number.isFinite(amount) ? amount : 0,
    currency?.trim() || "IDR",
  );
}

function formatDateTimeId(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "—";
  return DATETIME_FORMATTER_ID.format(new Date(parsed));
}

const DOC_STATUS_LABELS: Record<string, string> = {
  waiting_approval: "Menunggu keputusan",
  sent: "Terkirim",
  accepted: "Diterima",
  paid: "Dibayar",
  draft: "Draf",
  rejected: "Ditolak",
  expired: "Kedaluwarsa",
};

function buildStatCards(
  wsId: Id<"workspaces">,
  overview: BusinessOverview,
): CalmStatCardItem[] {
  const { agents, team, credits, salesOps, marketing, backOffice } = overview;
  const items: CalmStatCardItem[] = [];

  if (salesOps !== null) {
    items.push(
      {
        key: "open-pipeline",
        to: `/w/${wsId}/sales-ops?tab=pipeline`,
        value: formatMoney(salesOps.openPipelineValue, salesOps.currency),
        label: "Calon pembelian",
        pill: `${formatCountId(salesOps.openDealsCount)} transaksi`,
        pillTone: salesOps.openDealsCount > 0 ? "positive" : "neutral",
      },
      {
        key: "closed-won",
        to: `/w/${wsId}/sales-ops?tab=pipeline`,
        value: formatMoney(salesOps.wonValue, salesOps.currency),
        label: "Terjual",
        pill: `${formatCountId(salesOps.wonDealsCount)} terjual`,
        pillTone: "neutral",
      },
      {
        key: "upcoming-bookings",
        to: `/w/${wsId}/sales-ops?tab=bookings`,
        value: formatCountId(salesOps.upcomingBookingsCount),
        label: "Booking mendatang",
        pill: `${formatCountId(salesOps.totalContacts)} Kontak`,
        pillTone: "neutral",
      },
    );
  } else if (marketing !== null) {
    items.push(
      {
        key: "active-campaigns",
        to: `/w/${wsId}/marketing?tab=campaigns`,
        value: formatCountId(marketing.activeCampaignsCount),
        label: "Campaign aktif",
        pill: `${formatCountId(marketing.formSubmissionsCount)} prospek`,
        pillTone: marketing.formSubmissionsCount > 0 ? "positive" : "neutral",
      },
      {
        key: "human-staff",
        to: `/w/${wsId}/settings?tab=team`,
        value: formatCountId(team.total),
        label: "Anggota tim",
        pill: `${formatCountId(team.ownersAdmins)} admin`,
        pillTone: "neutral",
      },
    );
  }

  if (salesOps !== null || backOffice !== null) {
    const waitingCount =
      (salesOps?.pendingApprovalsCount ?? 0) +
      (backOffice?.waitingApprovalDocsCount ?? 0);
    const pill =
      waitingCount === 0
        ? "Aman"
        : salesOps && backOffice && backOffice.waitingApprovalDocsCount > 0
          ? `${formatCountId(backOffice.waitingApprovalDocsCount)} Dokumen`
          : `${formatCountId(waitingCount)} menunggu`;

    items.push({
      key: "waiting-approvals",
      to: salesOps
        ? `/w/${wsId}/sales-ops?tab=approvals`
        : `/w/${wsId}/back-office`,
      value: formatCountId(waitingCount),
      label: "Menunggu keputusan",
      pill,
      pillTone: waitingCount > 0 ? "warning" : "positive",
    });
  }

  items.push(
    {
      key: "ai-agents",
      to: `/w/${wsId}/agents`,
      value: formatCountId(agents.enabled),
      label: "Asisten AI aktif",
      pill: `${formatCountId(agents.runsToday)} proses hari ini`,
      pillTone: "neutral",
    },
    {
      key: "credits",
      to: `/w/${wsId}/settings?tab=billing`,
      value: formatCountId(credits.balance),
      label: "Kredit AI tersisa",
      pill: credits.planSlug.toUpperCase(),
      pillTone: credits.balance > 0 ? "neutral" : "warning",
    },
  );

  return items.slice(0, 6);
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
      <CardHeader className="px-5 pb-0 sm:px-6">
        <CardTitle className="text-base font-semibold">
          {salesOps ? "Penjualan, Booking & Dokumen" : "Penawaran & invoice"}
        </CardTitle>
        <CardDescription className="text-xs">
          Perkembangan transaksi, jadwal pertemuan, dan dokumen tagihan
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 px-5 sm:px-6">
        {salesOps && (
          <>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Tahap penjualan
                </h3>
                <Link
                  to={`/w/${wsId}/sales-ops?tab=pipeline`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Buka Penjualan
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
              {salesOps.stageCounts.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  Belum ada tahap penjualan yang diatur.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {salesOps.stageCounts.map((stage) => {
                    const widthPct = Math.round(
                      (stage.count / maxStageCount) * 100,
                    );
                    return (
                      <div key={stage.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{
                                backgroundColor: stage.color || "#64748b",
                              }}
                            />
                            <span className="truncate font-medium text-foreground">
                              {stage.name}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2 tabular-nums text-muted-foreground">
                            <span>{formatCountId(stage.count)}</span>
                            {stage.value > 0 && (
                              <span>
                                · {formatMoney(stage.value, salesOps.currency)}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${stage.count > 0 ? Math.max(6, widthPct) : 0}%`,
                              backgroundColor:
                                stage.color || "hsl(var(--primary))",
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Booking mendatang ({formatCountId(salesOps.upcomingBookingsCount)})
                </h3>
                <Link
                  to={`/w/${wsId}/sales-ops?tab=bookings`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Lihat booking
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
              {salesOps.upcomingBookings.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  Belum ada booking mendatang yang terkonfirmasi.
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
                          {formatDateTimeId(booking.startAt)}
                          {booking.bookingPageName
                            ? ` · ${booking.bookingPageName}`
                            : ""}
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Receipt className="size-3.5" aria-hidden="true" />
                Dokumen
              </h3>
              <Link
                to={`/w/${wsId}/back-office`}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Buka Penawaran &amp; invoice
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border bg-muted/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">
                  Menunggu keputusan
                </p>
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {formatCountId(backOffice.waitingApprovalDocsCount)}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">
                  Belum dibayar
                </p>
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {formatCountId(backOffice.sentOrUnpaidDocsCount)}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">
                  Total belum dibayar
                </p>
                <p className="truncate text-sm font-semibold tabular-nums text-foreground">
                  {formatMoney(backOffice.unpaidTotalValue, backOffice.currency)}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">
                  Penjualan belum tercatat
                </p>
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {formatCountId(backOffice.unsyncedWonDealsCount)}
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
                        {doc.customerName} ·{" "}
                        {DOC_STATUS_LABELS[doc.status] ?? doc.status}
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
        <CardHeader className="px-5 pb-0 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base font-semibold">
              Asisten AI &amp; Keandalan
            </CardTitle>
            <Link
              to={`/w/${wsId}/agents`}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Lihat daftar
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          <CardDescription className="text-xs">
            Asisten AI paling aktif hari ini dan ringkasan ruang kerja
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-2 px-5 sm:px-6">
          {agents.topAgents.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-6 text-center">
              <p className="text-xs text-muted-foreground">
                Belum ada Asisten AI yang diaktifkan.
              </p>
              <Button
                variant="link"
                size="sm"
                asChild
                className="mt-1 h-auto p-0 text-xs"
              >
                <Link to={`/w/${wsId}/agents`}>Buka Asisten AI</Link>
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
                      {agent.model === "pro" ? "Pro" : "Ringan"}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {formatCountId(agent.runsToday)} proses hari ini
                    </span>
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        agent.enabled
                          ? "bg-emerald-500 ring-2 ring-emerald-500/20"
                          : "bg-muted-foreground/40",
                      )}
                      aria-label={agent.enabled ? "Aktif" : "Nonaktif"}
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </div>

      <div className="px-5 sm:px-6">
        <div className="grid grid-cols-1 gap-2.5 border-t pt-4 sm:grid-cols-3">
          <Link
            to={`/w/${wsId}/rooms`}
            className="group rounded-lg border bg-muted/30 px-3 py-2.5 transition-colors hover:border-border hover:bg-muted/50"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <FolderKanban className="size-3.5" aria-hidden="true" />
                Proyek
              </span>
              <ArrowUpRight className="size-3 opacity-60 group-hover:opacity-100" aria-hidden="true" />
            </div>
            <p className="pt-1 text-base font-semibold tabular-nums text-foreground">
              {formatCountId(office.activeProjectSuitesCount)}
            </p>
          </Link>

          <Link
            to={`/w/${wsId}/knowledge`}
            className="group rounded-lg border bg-muted/30 px-3 py-2.5 transition-colors hover:border-border hover:bg-muted/50"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Brain className="size-3.5" aria-hidden="true" />
                Dokumen &amp; aturan
              </span>
              <ArrowUpRight className="size-3 opacity-60 group-hover:opacity-100" aria-hidden="true" />
            </div>
            <p className="pt-1 text-base font-semibold tabular-nums text-foreground">
              {formatCountId(office.knowledgeDocsCount)}
            </p>
          </Link>

          <Link
            to={`/w/${wsId}/governance`}
            className="group rounded-lg border bg-muted/30 px-3 py-2.5 transition-colors hover:border-border hover:bg-muted/50"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Akurasi AI
              </span>
              <ArrowUpRight className="size-3 opacity-60 group-hover:opacity-100" aria-hidden="true" />
            </div>
            <p className="pt-1 text-base font-semibold tabular-nums text-foreground">
              {governanceAlerts.accuracyRatePct !== null
                ? `${governanceAlerts.accuracyRatePct}%`
                : "Belum ada pemeriksaan"}
            </p>
          </Link>
        </div>
      </div>
    </Card>
  );
}

export function HomeDetails({
  wsId,
  overview,
  defaultOpen,
}: {
  wsId: Id<"workspaces">;
  overview: BusinessOverview;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const statCards = buildStatCards(wsId, overview);

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="border-t pt-4">
      <h2>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="flex items-center gap-1.5">
              <ChevronRight
                className={cn(
                  "size-4 transition-transform",
                  open && "rotate-90",
                )}
                aria-hidden="true"
              />
              <span>Rincian usaha</span>
            </span>
          </button>
        </CollapsibleTrigger>
      </h2>

      <CollapsibleContent className="space-y-4 pt-3">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {statCards.map((item) => (
            <CalmStatCard key={item.key} item={item} />
          ))}
        </div>

        {(overview.salesOps !== null || overview.backOffice !== null) && (
          <SalesBookingsAndBackOfficeCard wsId={wsId} overview={overview} />
        )}
        <WorkforceAndReliabilityCard wsId={wsId} overview={overview} />
      </CollapsibleContent>
    </Collapsible>
  );
}
