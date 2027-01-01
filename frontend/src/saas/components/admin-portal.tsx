import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Check,
  Coins,
  CreditCard,
  Eye,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { SignInButton } from "@/components/ui/signin.tsx";
import { AuthExperience } from "@/views/auth/page.tsx";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import {
  CategorizedPlatformSettingsTab,
  OverviewInsightsSection,
  PlanLimitsAccordion,
  type PlatformConfigCategory,
} from "./admin-sections.tsx";
import { AdminSidebar, type AdminSection } from "./admin-sidebar.tsx";
import { AdminGrowthChartsSection } from "./admin-charts.tsx";
import { BusinessesTab } from "./admin-businesses-tab.tsx";
import {
  AdminBuilderGapsTab,
  type BuilderGapStatusFilter,
} from "./admin-builder-gaps-tab.tsx";
import { AuditLogTab } from "./admin-audit-tab.tsx";
import { AdminPlanDialog, type AdminPlanDoc } from "./admin-plan-dialog.tsx";
import {
  AdminOrderDrawer,
  type AdminOrderRecord,
} from "./admin-order-drawer.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { formatOrderMoney } from "@/lib/format.ts";
import { cn } from "@/lib/utils.ts";

function getOrderInvoiceLabel(order: {
  _id: string;
  invoiceNumber?: string;
}): string {
  return order.invoiceNumber?.trim() || `#${order._id.slice(-8).toUpperCase()}`;
}

function formatOrderStatusLabel(status: AdminOrderRecord["status"]): string {
  switch (status) {
    case "pending_review":
      return "Pending review";
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    case "awaiting_payment":
      return "Awaiting payment";
  }
}

function getOrderStatusBadgeClass(status: AdminOrderRecord["status"]): string {
  switch (status) {
    case "pending_review":
      return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
    case "approved":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
    case "rejected":
      return "border-destructive/30 bg-destructive/10 text-destructive";
    case "awaiting_payment":
      return "border-border bg-muted/50 text-muted-foreground";
  }
}

function formatMoney(cents: number | null, symbol = "$"): string {
  if (cents === null) return "Custom";
  return formatOrderMoney(cents, symbol);
}

export default function SaasAdminPortal() {
  const access = useQuery(api.saas.admin.getAdminAccess, {});
  const claimAdmin = useMutation(api.saas.admin.claimInitialAdmin);
  const ensureSeeded = useMutation(api.saas.admin.ensureCatalogSeeded);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    if (access?.isAdmin) {
      void ensureSeeded({}).catch(() => {});
    }
  }, [access?.isAdmin, ensureSeeded]);

  if (access === undefined) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  if (!access.signedIn) {
    return <AuthExperience forcedMode="admin" />;
  }

  if (!access.isAdmin) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <ShieldCheck className="size-10 text-primary" />
        <h1 className="font-serif text-2xl font-semibold">Platform Super Admin</h1>
        {access.canClaimInitialAdmin ? (
          <>
            <p className="text-sm text-muted-foreground">
              No Platform Super Admin has been set up yet. Claim admin ownership for{" "}
              <span className="font-medium text-foreground">{access.email}</span> to manage plans,
              businesses, and billing approvals.
            </p>
            <Button
              disabled={claiming}
              onClick={async () => {
                setClaiming(true);
                try {
                  await claimAdmin({});
                  toast.success("Platform Super Admin activated!");
                } catch (err) {
                  toast.error(getErrorMessage(err, "Could not claim admin access"));
                } finally {
                  setClaiming(false);
                }
              }}
              className="cursor-pointer"
            >
              {claiming ? "Activating..." : "Claim Platform Super Admin"}
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Your account ({access.email ?? "unknown"}) does not have Platform Super Admin access.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button asChild variant="outline">
                <Link to="/">Back to App Panel</Link>
              </Button>
              <SignInButton
                variant="ghost"
                signOutText="Sign out & switch account"
              />
            </div>
          </>
        )}
      </div>
    );
  }

  return <AuthenticatedAdminShell />;
}

type BusinessesSubTab = "active" | "deleted";
type OrderStatusFilter = "all" | "pending_review" | "approved" | "rejected" | "awaiting_payment";
type PlansSubTab = "plans" | "packs";

const SECTION_LABELS: Record<AdminSection, string> = {
  overview: "Overview",
  businesses: "Businesses",
  orders: "Orders",
  plans: "Plans & Credits",
  "builder-gaps": "Builder Gaps",
  audit: "Activity Log",
  settings: "Platform Config",
};

const BUSINESSES_TABS: readonly BusinessesSubTab[] = ["active", "deleted"];
const ORDER_TABS: readonly OrderStatusFilter[] = [
  "all",
  "pending_review",
  "approved",
  "rejected",
  "awaiting_payment",
];
const PLANS_TABS: readonly PlansSubTab[] = ["plans", "packs"];
const BUILDER_GAP_TABS: readonly BuilderGapStatusFilter[] = [
  "open",
  "planned",
  "built",
  "verified",
  "dismissed",
  "all",
];
const SETTINGS_TABS: readonly PlatformConfigCategory[] = [
  "general",
  "ai",
  "payments",
  "secrets",
  "mail",
  "trial_rules",
];

function parseAdminSection(raw: string | null): AdminSection {
  if (raw === "config") return "settings";
  if (
    raw === "overview" ||
    raw === "businesses" ||
    raw === "orders" ||
    raw === "plans" ||
    raw === "builder-gaps" ||
    raw === "audit" ||
    raw === "settings"
  ) {
    return raw;
  }
  return "overview";
}

function getSectionDefaultTab(section: AdminSection): string | null {
  switch (section) {
    case "businesses":
      return "active";
    case "orders":
      return "all";
    case "plans":
      return "plans";
    case "builder-gaps":
      return "open";
    case "settings":
      return "general";
    default:
      return null;
  }
}

function parseSectionTab(section: AdminSection, raw: string | null): string | null {
  if (section === "businesses") {
    return raw && (BUSINESSES_TABS as readonly string[]).includes(raw) ? raw : "active";
  }
  if (section === "orders") {
    return raw && (ORDER_TABS as readonly string[]).includes(raw) ? raw : "all";
  }
  if (section === "plans") {
    return raw && (PLANS_TABS as readonly string[]).includes(raw) ? raw : "plans";
  }
  if (section === "builder-gaps") {
    return raw && (BUILDER_GAP_TABS as readonly string[]).includes(raw) ? raw : "open";
  }
  if (section === "settings") {
    return raw && (SETTINGS_TABS as readonly string[]).includes(raw) ? raw : "general";
  }
  return null;
}

function AuthenticatedAdminShell() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = parseAdminSection(searchParams.get("section"));
  const activeSubTab = parseSectionTab(activeSection, searchParams.get("tab"));

  const dashboard = useQuery(api.saas.admin.getDashboard, {});
  const builderGapOpenCount = useQuery(api.builder_gaps.getOpenCount, {});
  const businesses = useQuery(
    api.saas.admin.listBusinesses,
    activeSection === "businesses" ? {} : "skip",
  );
  const [orderDrawer, setOrderDrawer] = useState<{
    order: AdminOrderRecord;
    focusReject?: boolean;
  } | null>(null);
  const symbol = dashboard?.settings.currencySymbol ?? "$";
  const pendingApprovals = dashboard?.kpis.pendingApprovals ?? 0;
  const openBuilderGaps = builderGapOpenCount?.openCount ?? 0;
  const deletedBusinessesCount = businesses
    ? businesses.filter((b) => Boolean(b.deletedAt)).length
    : 0;

  const openOrderDrawer = (order: AdminOrderRecord, opts?: { focusReject?: boolean }) => {
    setOrderDrawer({ order, focusReject: opts?.focusReject });
  };

  const handleSelectSection = (section: AdminSection) => {
    const next = new URLSearchParams();
    if (section !== "overview") {
      next.set("section", section);
    }
    setSearchParams(next);
  };

  const handleSelectTab = (tab: string) => {
    const next = new URLSearchParams();
    if (activeSection !== "overview") {
      next.set("section", activeSection);
    }
    const defaultTab = getSectionDefaultTab(activeSection);
    if (tab && tab !== defaultTab) {
      next.set("tab", tab);
    }
    setSearchParams(next);
  };

  type SubTabItem = {
    id: string;
    label: string;
    count?: number;
    highlight?: boolean;
  };

  const subTabs: SubTabItem[] = (() => {
    switch (activeSection) {
      case "businesses":
        return [
          { id: "active", label: "Active" },
          { id: "deleted", label: "Deleted Accounts", count: deletedBusinessesCount },
        ];
      case "orders":
        return [
          { id: "all", label: "All" },
          {
            id: "pending_review",
            label: "Needs Review",
            count: pendingApprovals,
            highlight: true,
          },
          { id: "approved", label: "Approved" },
          { id: "rejected", label: "Rejected" },
          { id: "awaiting_payment", label: "Awaiting Payment" },
        ];
      case "plans":
        return [
          { id: "plans", label: "Subscription Plans" },
          { id: "packs", label: "Credit Packs" },
        ];
      case "builder-gaps":
        return [
          {
            id: "open",
            label: "Open",
            count: openBuilderGaps,
            highlight: true,
          },
          { id: "planned", label: "Planned" },
          { id: "built", label: "Built" },
          { id: "verified", label: "Verified" },
          { id: "dismissed", label: "Dismissed" },
          { id: "all", label: "All" },
        ];
      case "settings":
        return [
          { id: "general", label: "General" },
          { id: "ai", label: "AI & Routing" },
          { id: "payments", label: "Payments & Banks" },
          { id: "secrets", label: "API Keys" },
          { id: "mail", label: "Mail & Alerts" },
          { id: "trial_rules", label: "Trial & Rules" },
        ];
      default:
        return [];
    }
  })();

  const activeSectionContent = (() => {
    switch (activeSection) {
      case "overview":
        return (
          <OverviewTab
            dashboard={dashboard}
            symbol={symbol}
            onOpenAuditLog={() => handleSelectSection("audit")}
            onOpenOrder={openOrderDrawer}
          />
        );
      case "businesses":
        return (
          <BusinessesTab
            viewDeleted={activeSubTab === "deleted"}
            onViewDeletedChange={(next) => handleSelectTab(next ? "deleted" : "active")}
          />
        );
      case "orders":
        return (
          <OrdersTab
            symbol={symbol}
            statusFilter={(activeSubTab as OrderStatusFilter) || "all"}
            onOpenOrder={openOrderDrawer}
          />
        );
      case "plans":
        return (
          <PlansAndPacksTab
            symbol={symbol}
            activeSubTab={(activeSubTab as PlansSubTab) || "plans"}
          />
        );
      case "builder-gaps":
        return (
          <AdminBuilderGapsTab
            statusFilter={(activeSubTab as BuilderGapStatusFilter) || "open"}
          />
        );
      case "audit":
        return <AuditLogTab />;
      case "settings":
        return (
          <CategorizedPlatformSettingsTab
            category={(activeSubTab as PlatformConfigCategory) || "general"}
            onCategoryChange={handleSelectTab}
          />
        );
    }
  })();

  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <AdminSidebar
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        brandName={dashboard?.settings.brandName}
        pendingApprovals={pendingApprovals}
        openBuilderGaps={openBuilderGaps}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
        <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b bg-background px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <SidebarTrigger className="shrink-0 cursor-pointer" />
            <Separator orientation="vertical" className="h-4! shrink-0" />
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="truncate text-muted-foreground">Admin</span>
              <span className="shrink-0 select-none text-muted-foreground/45">/</span>
              <span className="truncate font-medium text-foreground">
                {SECTION_LABELS[activeSection]}
              </span>
            </nav>
          </div>
        </header>

        {subTabs.length > 0 && activeSubTab ? (
          <Tabs
            value={activeSubTab}
            onValueChange={handleSelectTab}
            className="flex min-h-0 flex-1 flex-col gap-0"
          >
            <div className="flex h-11 min-h-11 shrink-0 items-center gap-2 overflow-x-auto border-b bg-muted/15 px-4">
              <TabsList className="border-b-0 py-0">
                {subTabs.map((tab) => (
                  <TabsTrigger key={tab.id} value={tab.id}>
                    <span>{tab.label}</span>
                    {tab.count !== undefined && tab.count > 0 && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums",
                          tab.highlight
                            ? "bg-primary/15 text-primary"
                            : "bg-foreground/10 text-muted-foreground",
                        )}
                      >
                        {tab.count > 99 ? "99+" : tab.count}
                      </span>
                    )}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            <main className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto max-w-7xl p-4 sm:p-6">{activeSectionContent}</div>
            </main>
          </Tabs>
        ) : (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-7xl p-4 sm:p-6">{activeSectionContent}</div>
          </main>
        )}
      </div>

      <AdminOrderDrawer
        order={orderDrawer?.order ?? null}
        symbol={symbol}
        focusReject={orderDrawer?.focusReject}
        onClose={() => setOrderDrawer(null)}
      />
    </SidebarProvider>
  );
}

function OverviewTab({
  dashboard,
  symbol,
  onOpenAuditLog,
  onOpenOrder,
}: {
  dashboard: ReturnType<typeof useQuery<typeof api.saas.admin.getDashboard>>;
  symbol: string;
  onOpenAuditLog: () => void;
  onOpenOrder: (order: AdminOrderRecord, opts?: { focusReject?: boolean }) => void;
}) {
  const reviewOrder = useMutation(api.saas.admin.reviewOrder);
  const growthCharts = useQuery(api.saas.admin.getGrowthCharts, {});
  const telemetry = useQuery(api.saas.admin.getTelemetryOverview, {});
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!dashboard) return <Skeleton className="h-64 w-full rounded-xl" />;

  const { kpis, pendingOrders, expiringSoon, recentAuditLogs } = dashboard;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Monthly Recurring Revenue</CardDescription>
            <CardTitle className="text-2xl">{formatMoney(kpis.mrrCents, symbol)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            ARR: {formatMoney(kpis.arrCents, symbol)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Businesses</CardDescription>
            <CardTitle className="text-2xl">{kpis.totalBusinesses}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {kpis.activePaidBusinesses} paid · {kpis.trialingBusinesses} trialing
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Needs Attention</CardDescription>
            <CardTitle className="text-2xl">{kpis.pendingApprovals}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Pending bank transfer approvals
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Universal AI Credits</CardDescription>
            <CardTitle className="text-2xl">{kpis.totalCreditsBalance.toLocaleString()}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {kpis.totalCreditsSpent.toLocaleString()} spent lifetime
          </CardContent>
        </Card>
      </div>

      <AdminGrowthChartsSection charts={growthCharts} symbol={symbol} />

      <OverviewInsightsSection
        dashboard={dashboard}
        symbol={symbol}
        onSelectOrder={(order) => onOpenOrder(order)}
      />

      {/* AI Margin, Telemetry & Zero-Markup Meta Pass-Through */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">
            AI Margin &amp; Telemetry ({telemetry?.month ?? "This Month"})
          </h3>
          <Badge variant="outline" className="text-[10px]">
            {telemetry?.activeWorkspaces ?? 0} active workspaces · {telemetry?.totalRuns ?? 0} runs
          </Badge>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>P50 / P90 Workspace Usage</CardDescription>
              <CardTitle className="text-xl">
                {telemetry ? `${telemetry.p50Credits} / ${telemetry.p90Credits} cr` : "—"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {telemetry
                ? `Tokens P50/P90: ${telemetry.p50Tokens.toLocaleString()} / ${telemetry.p90Tokens.toLocaleString()}`
                : "Loading telemetry..."}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Pro vs. Light Spend</CardDescription>
              <CardTitle className="text-xl">
                {telemetry
                  ? `${formatMoney(telemetry.proSpendCents, symbol)} / ${formatMoney(telemetry.liteSpendCents, symbol)}`
                  : "—"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {telemetry
                ? `${telemetry.proRuns} Pro · ${telemetry.liteRuns} Light · ${telemetry.imageRuns} Image runs`
                : "Loading spend..."}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Retries &amp; Soft-Cap Fallbacks</CardDescription>
              <CardTitle className="text-xl">
                {telemetry ? `${telemetry.totalRetries} (${telemetry.retryRatePct}%)` : "—"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {telemetry
                ? `${telemetry.softCapFallbacks} auto-fallbacks to Light at cap`
                : "Loading retries..."}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Meta Pass-Through (0% Markup)</CardDescription>
              <CardTitle className="text-xl">
                {telemetry ? formatMoney(telemetry.metaPassThroughCents, symbol) : "—"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {telemetry
                ? `${telemetry.metaPassThroughMessages.toLocaleString()} msgs · Markup: ${formatMoney(telemetry.metaPassThroughMarkupCents, symbol)}`
                : "Loading pass-through..."}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pending Transfer Approvals</CardTitle>
            <CardDescription>Verify customer transfer proofs to activate plans or credits.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingOrders.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                No pending approvals right now.
              </p>
            ) : (
              pendingOrders.map((order) => (
                <div
                  key={order._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => onOpenOrder(order)}
                      className="flex flex-wrap items-center gap-1.5 text-left font-semibold hover:text-primary"
                    >
                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                        {getOrderInvoiceLabel(order)}
                      </span>
                      <span>
                        {order.workspaceName} ·{" "}
                        {order.kind === "plan"
                          ? `${order.planSnapshot?.name ?? order.planSlug} (${order.interval})`
                          : `+${order.creditsAmount?.toLocaleString()} credits`}
                      </span>
                    </button>
                    <p className="text-muted-foreground">
                      {formatMoney(order.amountCents, symbol)}
                      {order.referenceCode ? ` · Ref: ${order.referenceCode}` : ""}
                      {order.proofNote ? ` · "${order.proofNote}"` : ""}
                    </p>
                    {order.proofUrl && (
                      <a
                        href={order.proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        <Eye className="size-3" /> View Receipt
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      disabled={busyId === order._id}
                      onClick={async () => {
                        setBusyId(order._id);
                        try {
                          await reviewOrder({ orderId: order._id, decision: "approved" });
                          toast.success("Order approved & activated");
                        } catch (err) {
                          toast.error(getErrorMessage(err, "Could not approve order"));
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="h-7 cursor-pointer gap-1 text-xs"
                    >
                      <Check className="size-3" /> Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyId === order._id}
                      onClick={() => onOpenOrder(order, { focusReject: true })}
                      className="h-7 cursor-pointer gap-1 text-xs text-destructive"
                    >
                      <X className="size-3" /> Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Expiring Soon &amp; Audit Trail</CardTitle>
            <CardDescription>Subscriptions ending within 7 days and recent admin actions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {expiringSoon.length > 0 && (
              <div className="space-y-2">
                <p className="font-semibold text-amber-500">Expiring within 7 days</p>
                {expiringSoon.map((item) => (
                  <div key={item.workspaceId} className="flex items-center justify-between rounded border p-2">
                    <span>
                      {item.workspaceName} ({item.planSlug})
                    </span>
                    <span className="text-muted-foreground">
                      {new Date(item.endsAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">Recent Admin Activity</p>
                <button
                  type="button"
                  onClick={onOpenAuditLog}
                  className="cursor-pointer text-[11px] font-medium text-primary hover:underline"
                >
                  View all →
                </button>
              </div>
              {recentAuditLogs.length === 0 ? (
                <p className="text-muted-foreground">No admin actions recorded yet.</p>
              ) : (
                recentAuditLogs.slice(0, 6).map((log) => (
                  <div key={log._id} className="flex items-start justify-between gap-2 border-b pb-2 last:border-0">
                    <span className="text-foreground">{log.summary}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {new Date(log.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function PlansAndPacksTab({
  symbol,
  activeSubTab,
}: {
  symbol: string;
  activeSubTab: PlansSubTab;
}) {
  const catalog = useQuery(api.saas.admin.listCatalog, {});
  const deletePlan = useMutation(api.saas.admin.deletePlan);
  const upsertPack = useMutation(api.saas.admin.upsertCreditPack);
  const deletePack = useMutation(api.saas.admin.deleteCreditPack);

  const [planDialogState, setPlanDialogState] = useState<{ plan: AdminPlanDoc | null } | null>(
    null,
  );

  const [editingPack, setEditingPack] = useState<{
    packId?: Id<"saasCreditPacks">;
    name: string;
    credits: string;
    priceDollars: string;
    isActive: boolean;
    isPublic: boolean;
  } | null>(null);

  if (!catalog) return <Skeleton className="h-64 w-full rounded-xl" />;

  return (
    <div className="space-y-6">
      {activeSubTab === "plans" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Subscription Plans</h2>
              <p className="text-xs text-muted-foreground">
                Manage pricing, trial days, resource caps, and monthly included AI credits.
              </p>
            </div>
            <Button
              size="sm"
              className="cursor-pointer gap-1"
              onClick={() => setPlanDialogState({ plan: null })}
            >
              <Plus className="size-3.5" /> Add Plan
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {catalog.plans.map((p) => (
              <Card key={p._id} className="flex flex-col justify-between">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base">{p.name}</CardTitle>
                    {p.highlight && (
                      <Badge className="h-5 shrink-0 bg-primary/15 px-1.5 text-[10px] font-medium text-primary hover:bg-primary/15">
                        Popular
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <Badge
                      variant={p.isActive ? "secondary" : "outline"}
                      className="h-5 px-1.5 text-[10px] font-normal"
                    >
                      {p.isActive ? "Active" : "Hidden"}
                    </Badge>
                    <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal">
                      {p.isPublic ? "Public" : "Private"}
                    </Badge>
                  </div>
                  <CardDescription className="pt-1 text-xs">{p.tagline}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <p className="text-xl font-bold">
                    {formatMoney(p.monthlyCents, symbol)}
                    {p.monthlyCents !== null && (
                      <span className="text-xs font-normal text-muted-foreground">/mo</span>
                    )}
                  </p>
                  <div className="space-y-1 text-muted-foreground">
                    <p>{p.includedCredits.toLocaleString()} AI credits / mo</p>
                    <p>Trial: {p.trialDays} days</p>
                    <p>
                      Caps: {p.limits.agents ?? "∞"} agents · {p.limits.members ?? "∞"} seats
                    </p>
                  </div>
                  <PlanLimitsAccordion limits={p.limits} />
                  <div className="flex items-center justify-between border-t pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 cursor-pointer text-xs"
                      onClick={() => setPlanDialogState({ plan: p })}
                    >
                      Edit
                    </Button>
                    {p.slug !== "free" && (
                      <ConfirmDeleteButton
                        itemName={p.name}
                        itemType="subscription plan"
                        onConfirm={() => deletePlan({ planId: p._id })}
                      />
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {activeSubTab === "packs" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Universal Credit Top-Up Packs</h2>
              <p className="text-xs text-muted-foreground">
                One-time AI credit bundles customers can purchase anytime.
              </p>
            </div>
            <Button
              size="sm"
              className="cursor-pointer gap-1"
              onClick={() =>
                setEditingPack({
                  name: "",
                  credits: "2500",
                  priceDollars: "19",
                  isActive: true,
                  isPublic: true,
                })
              }
            >
              <Plus className="size-3.5" /> Add Credit Pack
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {catalog.creditPacks.map((pack) => (
              <Card key={pack._id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-1.5 text-sm">
                      <Coins className="size-4 text-primary" /> {pack.name}
                    </CardTitle>
                    <ConfirmDeleteButton
                      itemName={pack.name}
                      itemType="credit pack"
                      onConfirm={() => deletePack({ packId: pack._id })}
                    />
                  </div>
                </CardHeader>
                <CardContent className="flex items-center justify-between text-xs">
                  <div>
                    <p className="text-base font-bold">+{pack.credits.toLocaleString()} credits</p>
                    <p className="text-muted-foreground">{formatMoney(pack.priceCents, symbol)}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 cursor-pointer"
                    onClick={() =>
                      setEditingPack({
                        packId: pack._id,
                        name: pack.name,
                        credits: String(pack.credits),
                        priceDollars: String(pack.priceCents / 100),
                        isActive: pack.isActive,
                        isPublic: pack.isPublic,
                      })
                    }
                  >
                    Edit
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      <AdminPlanDialog
        open={planDialogState !== null}
        plan={planDialogState?.plan ?? null}
        symbol={symbol}
        defaultSortOrder={catalog.plans.length + 1}
        onOpenChange={(open) => {
          if (!open) setPlanDialogState(null);
        }}
      />

      {editingPack && (
        <Dialog open onOpenChange={(o) => !o && setEditingPack(null)}>
          <DialogContent className="max-w-sm bg-background">
            <DialogHeader>
              <DialogTitle>{editingPack.packId ? "Edit Credit Pack" : "Add Credit Pack"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <Label>Name</Label>
                <Input
                  value={editingPack.name}
                  onChange={(e) => setEditingPack({ ...editingPack, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Credits</Label>
                <Input
                  type="number"
                  value={editingPack.credits}
                  onChange={(e) => setEditingPack({ ...editingPack, credits: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Price ({symbol})</Label>
                <Input
                  type="number"
                  value={editingPack.priceDollars}
                  onChange={(e) => setEditingPack({ ...editingPack, priceDollars: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingPack(null)}>
                Cancel
              </Button>
              <Button
                className="cursor-pointer"
                onClick={async () => {
                  try {
                    await upsertPack({
                      packId: editingPack.packId,
                      name: editingPack.name,
                      credits: Number(editingPack.credits || 0),
                      priceCents: Math.round(Number(editingPack.priceDollars || 0) * 100),
                      isActive: editingPack.isActive,
                      isPublic: editingPack.isPublic,
                      sortOrder: catalog.creditPacks.length + 1,
                    });
                    toast.success("Credit pack saved");
                    setEditingPack(null);
                  } catch (err) {
                    toast.error(getErrorMessage(err, "Could not save credit pack"));
                  }
                }}
              >
                Save Pack
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function OrdersTab({
  symbol,
  statusFilter,
  onOpenOrder,
}: {
  symbol: string;
  statusFilter: OrderStatusFilter;
  onOpenOrder: (order: AdminOrderRecord, opts?: { focusReject?: boolean }) => void;
}) {
  const orders = useQuery(api.saas.admin.listOrders, {});
  const reviewOrder = useMutation(api.saas.admin.reviewOrder);
  const [typeFilter, setTypeFilter] = useState<"all" | "plan" | "credit_pack">("all");
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState<"all" | "7d" | "30d">("all");
  const [nowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!orders) return <Skeleton className="h-64 w-full rounded-xl" />;

  const q = search.trim().toLowerCase();
  const filtered = orders.filter((o) => {
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    if (typeFilter !== "all" && o.kind !== typeFilter) return false;
    if (dateRange !== "all") {
      const days = dateRange === "7d" ? 7 : 30;
      const cutoff = nowMs - days * 86_400_000;
      if (new Date(o.createdAt).getTime() < cutoff) return false;
    }
    if (!q) return true;
    return (
      o.workspaceName.toLowerCase().includes(q) ||
      o._id.toLowerCase().includes(q) ||
      (o.invoiceNumber ?? "").toLowerCase().includes(q) ||
      (o.referenceCode ?? "").toLowerCase().includes(q) ||
      (o.ownerEmail ?? "").toLowerCase().includes(q) ||
      (o.ownerName ?? "").toLowerCase().includes(q) ||
      (o.planSlug ?? "").toLowerCase().includes(q) ||
      (o.proofNote ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search invoice, ref, business, or owner..."
          className="h-8 w-full max-w-sm text-xs"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as typeof typeFilter)}>
            <SelectTrigger className="h-8 w-32 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="plan">Plans</SelectItem>
              <SelectItem value="credit_pack">Credit Packs</SelectItem>
            </SelectContent>
          </Select>
          <Select value={dateRange} onValueChange={(v) => setDateRange(v as typeof dateRange)}>
            <SelectTrigger className="h-8 w-32 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Time</SelectItem>
              <SelectItem value="7d">Last 7 Days</SelectItem>
              <SelectItem value="30d">Last 30 Days</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground tabular-nums">
            {filtered.length} {filtered.length === 1 ? "order" : "orders"}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        {filtered.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
            No orders match this filter.
          </p>
        ) : (
          filtered.map((order) => (
            <Card key={order._id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CreditCard className="size-3.5 shrink-0 text-primary" />
                    <button
                      type="button"
                      onClick={() => onOpenOrder(order)}
                      className="cursor-pointer rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground transition-colors hover:bg-foreground/10"
                    >
                      {getOrderInvoiceLabel(order)}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenOrder(order)}
                      className="cursor-pointer font-semibold hover:text-primary"
                    >
                      {order.workspaceName}
                    </button>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] font-medium",
                        getOrderStatusBadgeClass(order.status),
                      )}
                    >
                      {formatOrderStatusLabel(order.status)}
                    </Badge>
                    {order.referenceCode && (
                      <span className="rounded border border-border/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        Ref: {order.referenceCode}
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground">
                    {order.kind === "plan"
                      ? `Plan: ${order.planSnapshot?.name ?? order.planSlug ?? "Plan"}${
                          order.interval ? ` (${order.interval})` : ""
                        }`
                      : `Credit Top-Up: +${order.creditsAmount?.toLocaleString() ?? 0} credits`}{" "}
                    · {formatMoney(order.amountCents, symbol)} ·{" "}
                    {order.paymentMethod === "manual_transfer"
                      ? "Manual bank transfer"
                      : "Online gateway"}
                    {order.ownerEmail ? ` · ${order.ownerEmail}` : ""}
                    {order.proofNote ? ` · "${order.proofNote}"` : ""}
                  </p>
                  {order.proofUrl && (
                    <a
                      href={order.proofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      <Eye className="size-3" /> Open Transfer Receipt
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onOpenOrder(order)}
                    className="h-7 cursor-pointer text-xs"
                  >
                    View Details
                  </Button>
                  {order.status === "pending_review" && (
                    <>
                      <Button
                        size="sm"
                        disabled={busyId === order._id}
                        onClick={async () => {
                          setBusyId(order._id);
                          try {
                            await reviewOrder({ orderId: order._id, decision: "approved" });
                            toast.success("Order approved");
                          } catch (err) {
                            toast.error(getErrorMessage(err, "Could not approve"));
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="h-7 cursor-pointer gap-1"
                      >
                        <Check className="size-3" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyId === order._id}
                        onClick={() => onOpenOrder(order, { focusReject: true })}
                        className="h-7 cursor-pointer gap-1 text-destructive"
                      >
                        <X className="size-3" /> Reject
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
