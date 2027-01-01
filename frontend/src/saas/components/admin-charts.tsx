import { useId } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { type useQuery } from "convex/react";
import { type api } from "@/convex/_generated/api.js";
import { Badge } from "@/components/ui/badge.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { formatOrderMoney } from "@/lib/format.ts";

export type AdminGrowthChartsData = NonNullable<
  ReturnType<typeof useQuery<typeof api.saas.admin.getGrowthCharts>>
>;

export type DailyCreditBurnPoint = {
  date: string;
  label: string;
  credits: number;
  runs: number;
};

type TooltipPayloadItem = {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
};

type CustomTooltipProps = {
  active?: boolean;
  label?: string | number;
  payload?: TooltipPayloadItem[];
};

function formatCompactNumber(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(Math.round(value));
}

function formatCompactMoney(cents: number, symbol: string): string {
  return `${symbol}${formatCompactNumber(cents / 100)}`;
}

function formatDeltaBadge(deltaPct: number | null): {
  label: string;
  className: string;
} {
  if (deltaPct === null) {
    return {
      label: "New",
      className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    };
  }
  if (deltaPct > 0) {
    return {
      label: `+${deltaPct}%`,
      className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    };
  }
  if (deltaPct < 0) {
    return {
      label: `−${Math.abs(deltaPct)}%`,
      className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    };
  }
  return {
    label: "0%",
    className: "border-border bg-muted/50 text-muted-foreground",
  };
}

function RevenueTooltip({
  active,
  label,
  payload,
  symbol,
}: CustomTooltipProps & { symbol: string }) {
  if (!active || !payload || payload.length === 0) return null;
  const planItem = payload.find((item) => item.dataKey === "planCents");
  const topupItem = payload.find((item) => item.dataKey === "topupCents");
  const planCents = Number(planItem?.value ?? 0);
  const topupCents = Number(topupItem?.value ?? 0);
  const totalCents = planCents + topupCents;

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-sm">
      <p className="mb-1.5 font-medium">{String(label ?? "")}</p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full bg-primary" />
            Plans
          </span>
          <span className="font-medium tabular-nums">{formatOrderMoney(planCents, symbol)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full bg-emerald-500" />
            Credit top-ups
          </span>
          <span className="font-medium tabular-nums">{formatOrderMoney(topupCents, symbol)}</span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border pt-1">
          <span className="text-muted-foreground">Total</span>
          <span className="font-semibold tabular-nums">{formatOrderMoney(totalCents, symbol)}</span>
        </div>
      </div>
    </div>
  );
}

function GrowthTooltip({ active, label, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0] as TooltipPayloadItem & {
    payload?: { newCount?: number; totalBusinesses?: number };
  };
  const total = Number(point.payload?.totalBusinesses ?? point.value ?? 0);
  const added = Number(point.payload?.newCount ?? 0);

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-sm">
      <p className="mb-1.5 font-medium">{String(label ?? "")}</p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full bg-primary" />
            Total businesses
          </span>
          <span className="font-semibold tabular-nums">{total.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">New that day</span>
          <span className="font-medium tabular-nums">+{added.toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
}

function CreditBurnTooltip({ active, label, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0] as TooltipPayloadItem & {
    payload?: { credits?: number; runs?: number };
  };
  const credits = Number(point.payload?.credits ?? point.value ?? 0);
  const runs = Number(point.payload?.runs ?? 0);

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-sm">
      <p className="mb-1.5 font-medium">{String(label ?? "")}</p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full bg-amber-500" />
            Credits used
          </span>
          <span className="font-semibold tabular-nums">{credits.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">AI runs</span>
          <span className="font-medium tabular-nums">{runs.toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
}

function ChartEmptyState({ message, height }: { message: string; height: number }) {
  return (
    <div
      className="flex items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 px-4 text-center text-xs text-muted-foreground"
      style={{ height }}
    >
      {message}
    </div>
  );
}

export function AdminGrowthChartsSection({
  charts,
  symbol,
}: {
  charts: AdminGrowthChartsData | undefined;
  symbol: string;
}) {
  const uid = useId().replace(/:/g, "");
  const growthGradientId = `growth-fill-${uid}`;
  const burnGradientId = `burn-fill-${uid}`;

  if (charts === undefined) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-[104px] w-full rounded-xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-[300px] w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const { dailyRevenue, customerGrowth, dailyCreditBurn, monthMetrics } = charts;
  const deltaBadge = formatDeltaBadge(monthMetrics.revenueDeltaPct);

  const totalRevenue30d = dailyRevenue.reduce((sum, d) => sum + d.totalCents, 0);
  const newBusinesses30d = customerGrowth.reduce((sum, d) => sum + d.newCount, 0);
  const latestBusinesses = customerGrowth[customerGrowth.length - 1]?.totalBusinesses ?? 0;
  const totalCredits30d = dailyCreditBurn.reduce((sum, d) => sum + d.credits, 0);
  const totalRuns30d = dailyCreditBurn.reduce((sum, d) => sum + d.runs, 0);

  return (
    <div className="space-y-4">
      {/* Month-over-Month Metrics Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>This Month vs. Last Month</CardDescription>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-2xl tabular-nums">
                {formatOrderMoney(monthMetrics.revenueThisMonthCents, symbol)}
              </CardTitle>
              <Badge variant="outline" className={`h-5 px-1.5 text-[10px] font-medium ${deltaBadge.className}`}>
                {deltaBadge.label}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Last month: {formatOrderMoney(monthMetrics.revenueLastMonthCents, symbol)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Avg Revenue / Paid Business</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {formatOrderMoney(monthMetrics.avgRevenuePerBusinessCents, symbol)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Monthly average across active paid plans
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Churn Rate</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{monthMetrics.churnRatePct}%</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {monthMetrics.churnedThisMonth}{" "}
            {monthMetrics.churnedThisMonth === 1 ? "business" : "businesses"} ended this month
          </CardContent>
        </Card>
      </div>

      {/* 30-Day Growth Charts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="min-w-0">
          <CardHeader className="pb-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="text-sm">Daily Revenue</CardTitle>
                <CardDescription className="text-xs">Last 30 days · approved orders</CardDescription>
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums">
                {formatOrderMoney(totalRevenue30d, symbol)}
              </span>
            </div>
            <div className="flex items-center gap-3 pt-1 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-primary" /> Plans
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500" /> Credit top-ups
              </span>
            </div>
          </CardHeader>
          <CardContent className="min-w-0 pt-1">
            {totalRevenue30d === 0 ? (
              <ChartEmptyState message="No approved revenue in the last 30 days." height={220} />
            ) : (
              <div className="h-[220px] w-full min-w-0">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={dailyRevenue} margin={{ top: 8, right: 6, left: -8, bottom: 0 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="var(--border)"
                      strokeOpacity={0.6}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      tickLine={false}
                      axisLine={false}
                      width={48}
                      tickFormatter={(v: number) => formatCompactMoney(v, symbol)}
                    />
                    <Tooltip
                      cursor={{ fill: "var(--muted)", opacity: 0.35 }}
                      content={<RevenueTooltip symbol={symbol} />}
                    />
                    <Bar
                      dataKey="planCents"
                      name="Plans"
                      stackId="revenue"
                      fill="var(--primary)"
                      isAnimationActive={false}
                      maxBarSize={18}
                    />
                    <Bar
                      dataKey="topupCents"
                      name="Credit top-ups"
                      stackId="revenue"
                      fill="#10b981"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={false}
                      maxBarSize={18}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="pb-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="text-sm">Customer Growth</CardTitle>
                <CardDescription className="text-xs">Total businesses over 30 days</CardDescription>
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums">
                {latestBusinesses.toLocaleString()}
              </span>
            </div>
            <p className="pt-1 text-[11px] text-muted-foreground">
              +{newBusinesses30d.toLocaleString()} new in the last 30 days
            </p>
          </CardHeader>
          <CardContent className="min-w-0 pt-1">
            {latestBusinesses === 0 ? (
              <ChartEmptyState message="No businesses created yet." height={220} />
            ) : (
              <div className="h-[220px] w-full min-w-0">
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={customerGrowth} margin={{ top: 8, right: 6, left: -8, bottom: 0 }}>
                    <defs>
                      <linearGradient id={growthGradientId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="var(--border)"
                      strokeOpacity={0.6}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      tickLine={false}
                      axisLine={false}
                      width={40}
                      tickFormatter={(v: number) => formatCompactNumber(v)}
                    />
                    <Tooltip content={<GrowthTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="totalBusinesses"
                      name="Total businesses"
                      stroke="var(--primary)"
                      strokeWidth={2}
                      fill={`url(#${growthGradientId})`}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="pb-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="text-sm">Daily AI Credit Burn</CardTitle>
                <CardDescription className="text-xs">Credits spent across all businesses</CardDescription>
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums">
                {totalCredits30d.toLocaleString()} cr
              </span>
            </div>
            <p className="pt-1 text-[11px] text-muted-foreground">
              {totalRuns30d.toLocaleString()} {totalRuns30d === 1 ? "AI run" : "AI runs"} in the last 30 days
            </p>
          </CardHeader>
          <CardContent className="min-w-0 pt-1">
            {totalCredits30d === 0 && totalRuns30d === 0 ? (
              <ChartEmptyState message="No AI credit usage in the last 30 days." height={220} />
            ) : (
              <div className="h-[220px] w-full min-w-0">
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={dailyCreditBurn} margin={{ top: 8, right: 6, left: -8, bottom: 0 }}>
                    <defs>
                      <linearGradient id={burnGradientId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.24} />
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="var(--border)"
                      strokeOpacity={0.6}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                      tickFormatter={(v: number) => formatCompactNumber(v)}
                    />
                    <Tooltip content={<CreditBurnTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="credits"
                      name="Credits used"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      fill={`url(#${burnGradientId})`}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function BusinessCreditBurnChart({
  dailyCreditBurn,
  totalCredits30d,
  totalRuns30d,
}: {
  dailyCreditBurn: DailyCreditBurnPoint[];
  totalCredits30d: number;
  totalRuns30d: number;
}) {
  const uid = useId().replace(/:/g, "");
  const gradientId = `biz-burn-fill-${uid}`;

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-sm">Daily AI Credit Burn (30 Days)</CardTitle>
            <CardDescription className="text-xs">
              Daily credits spent by this business&apos;s AI agents and automations.
            </CardDescription>
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            <strong className="text-foreground">{totalCredits30d.toLocaleString()}</strong> credits ·{" "}
            {totalRuns30d.toLocaleString()} {totalRuns30d === 1 ? "run" : "runs"}
          </p>
        </div>
      </CardHeader>
      <CardContent className="min-w-0 pt-1">
        {totalCredits30d === 0 && totalRuns30d === 0 ? (
          <ChartEmptyState
            message="No AI credit usage recorded for this business in the last 30 days."
            height={200}
          />
        ) : (
          <div className="h-[200px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={dailyCreditBurn} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--border)"
                  strokeOpacity={0.6}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                  tickFormatter={(v: number) => formatCompactNumber(v)}
                />
                <Tooltip content={<CreditBurnTooltip />} />
                <Area
                  type="monotone"
                  dataKey="credits"
                  name="Credits used"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  fill={`url(#${gradientId})`}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
