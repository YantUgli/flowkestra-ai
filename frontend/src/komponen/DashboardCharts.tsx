"use client";

import { useSyncExternalStore } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  FunnelComparisonPoint,
  TrendPoint,
} from "@/api/dashboardMetrics";

const subscribeNoop = () => () => {};
const getClientTrue = () => true;
const getServerFalse = () => false;

interface TooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
  payload?: FunnelComparisonPoint;
}

function TrendTooltipContent({
  active,
  payload,
  label,
  seriesOneLabel,
  seriesTwoLabel,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  seriesOneLabel: string;
  seriesTwoLabel: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const first = payload[0];
  const second = payload[1];
  return (
    <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-elevated)] px-3 py-2 text-xs shadow-[var(--fk-shadow-float)]">
      <p className="font-semibold text-[var(--fk-text-primary)]">{label}</p>
      <div className="mt-1.5 space-y-1">
        {first ? (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[var(--fk-text-secondary)]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--fk-chart-series-1)" }}
              />
              {seriesOneLabel}
            </span>
            <span className="font-numeric font-medium text-[var(--fk-text-primary)]">
              {new Intl.NumberFormat("id-ID").format(first.value ?? 0)}
            </span>
          </div>
        ) : null}
        {second ? (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[var(--fk-text-secondary)]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--fk-chart-series-2)" }}
              />
              {seriesTwoLabel}
            </span>
            <span className="font-numeric font-medium text-[var(--fk-text-primary)]">
              {new Intl.NumberFormat("id-ID").format(second.value ?? 0)}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function FunnelTooltipContent({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const statusLabel =
    row.status === "tercapai"
      ? "Tercapai"
      : row.status === "tidak_tercapai"
        ? "Di bawah target"
        : "Belum dapat dinilai";
  return (
    <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-elevated)] px-3 py-2 text-xs shadow-[var(--fk-shadow-float)]">
      <p className="font-semibold text-[var(--fk-text-primary)]">{row.label}</p>
      <p className="font-numeric mt-1 text-[var(--fk-text-primary)]">
        {new Intl.NumberFormat("id-ID").format(row.hasil)} /{" "}
        {new Intl.NumberFormat("id-ID").format(row.target)} ({row.capaianPersen}%)
      </p>
      <p className="mt-0.5 text-[var(--fk-text-secondary)]">{statusLabel}</p>
    </div>
  );
}

export function TrendAreaChart({
  data,
  seriesOneLabel = "Klik WA",
  seriesTwoLabel = "Pesanan",
  heightClass = "h-[236px]",
}: {
  data: TrendPoint[];
  seriesOneLabel?: string;
  seriesTwoLabel?: string;
  heightClass?: string;
}) {
  const mounted = useSyncExternalStore(
    subscribeNoop,
    getClientTrue,
    getServerFalse,
  );

  if (!mounted) {
    return (
      <div
        className={`${heightClass} w-full animate-pulse rounded-[8px] bg-[var(--fk-bg-subtle)]`}
        aria-hidden="true"
      />
    );
  }

  return (
    <div className={`${heightClass} w-full min-w-0`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
        >
          <CartesianGrid
            stroke="var(--fk-chart-grid)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            padding={{ left: 6, right: 12 }}
            tick={{
              fill: "var(--fk-chart-axis)",
              fontSize: 11,
              fontFamily: "var(--font-jetbrains-mono), monospace",
            }}
          />
          <YAxis
            yAxisId="left"
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
            tick={{
              fill: "var(--fk-chart-series-1)",
              fontSize: 11,
              fontFamily: "var(--font-jetbrains-mono), monospace",
            }}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
            width={34}
            tick={{
              fill: "var(--fk-chart-series-2)",
              fontSize: 11,
              fontFamily: "var(--font-jetbrains-mono), monospace",
            }}
          />
          <Tooltip
            content={
              <TrendTooltipContent
                seriesOneLabel={seriesOneLabel}
                seriesTwoLabel={seriesTwoLabel}
              />
            }
          />
          <Area
            yAxisId="left"
            type="monotone"
            dataKey="klikWa"
            name={seriesOneLabel}
            isAnimationActive={false}
            stroke="var(--fk-chart-series-1)"
            strokeWidth={2}
            fill="var(--fk-chart-series-1)"
            fillOpacity={0.12}
            activeDot={{ r: 4, strokeWidth: 0, fill: "var(--fk-chart-series-1)" }}
          />
          <Area
            yAxisId="right"
            type="monotone"
            dataKey="order"
            name={seriesTwoLabel}
            isAnimationActive={false}
            stroke="var(--fk-chart-series-2)"
            strokeWidth={2}
            fill="var(--fk-chart-series-2)"
            fillOpacity={0.12}
            activeDot={{ r: 4, strokeWidth: 0, fill: "var(--fk-chart-series-2)" }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function FunnelTargetBarChart({
  data,
  heightClass = "h-[236px]",
}: {
  data: FunnelComparisonPoint[];
  heightClass?: string;
}) {
  const mounted = useSyncExternalStore(
    subscribeNoop,
    getClientTrue,
    getServerFalse,
  );

  if (!mounted) {
    return (
      <div
        className={`${heightClass} w-full animate-pulse rounded-[8px] bg-[var(--fk-bg-subtle)]`}
        aria-hidden="true"
      />
    );
  }

  const maxVal = Math.max(
    120,
    ...data.map((d) => Math.ceil(d.capaianPersen / 20) * 20),
  );

  return (
    <div className={`${heightClass} w-full min-w-0`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 10, left: -12, bottom: 0 }}
          barCategoryGap="28%"
        >
          <CartesianGrid
            stroke="var(--fk-chart-grid)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="tahap"
            interval={0}
            axisLine={false}
            tickLine={false}
            tick={{
              fill: "var(--fk-chart-axis)",
              fontSize: 12,
              fontWeight: 500,
            }}
          />
          <YAxis
            domain={[0, maxVal]}
            axisLine={false}
            tickLine={false}
            unit="%"
            tick={{
              fill: "var(--fk-chart-axis)",
              fontSize: 11,
              fontFamily: "var(--font-jetbrains-mono), monospace",
            }}
          />
          <Tooltip
            cursor={{ fill: "var(--fk-bg-subtle)", opacity: 0.55 }}
            content={<FunnelTooltipContent />}
          />
          <ReferenceLine
            y={100}
            stroke="var(--fk-chart-ref)"
            strokeWidth={1.5}
            strokeDasharray="4 4"
          />
          <Bar
            dataKey="capaianPersen"
            isAnimationActive={false}
            radius={[6, 6, 0, 0]}
            maxBarSize={56}
          >
            {data.map((entry) => {
              const fill =
                entry.status === "tercapai"
                  ? "var(--fk-chart-good)"
                  : entry.status === "tidak_tercapai"
                    ? "var(--fk-chart-bad)"
                    : "var(--fk-chart-muted)";
              return <Cell key={entry.tahap} fill={fill} />;
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface FinanceUnitPoint {
  label: string;
  nilai: number;
  warna: "promo" | "biaya" | "margin" | "rugi";
}

function FinanceTooltipContent({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: FinanceUnitPoint }[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const abs = Math.abs(row.nilai);
  const formatted = `${row.nilai < 0 ? "-" : ""}Rp${new Intl.NumberFormat("id-ID").format(abs)}`;
  return (
    <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-elevated)] px-3 py-2 text-xs shadow-[var(--fk-shadow-float)]">
      <p className="font-semibold text-[var(--fk-text-primary)]">{row.label}</p>
      <p className="font-numeric mt-1 text-[var(--fk-text-primary)]">{formatted}</p>
    </div>
  );
}

export function FinanceUnitBarChart({
  data,
  heightClass = "h-[220px]",
}: {
  data: FinanceUnitPoint[];
  heightClass?: string;
}) {
  const mounted = useSyncExternalStore(
    subscribeNoop,
    getClientTrue,
    getServerFalse,
  );

  if (!mounted) {
    return (
      <div
        className={`${heightClass} w-full animate-pulse rounded-[8px] bg-[var(--fk-bg-subtle)]`}
        aria-hidden="true"
      />
    );
  }

  return (
    <div className={`${heightClass} w-full min-w-0`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
          barCategoryGap="30%"
        >
          <CartesianGrid
            stroke="var(--fk-chart-grid)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            interval={0}
            axisLine={false}
            tickLine={false}
            tick={{
              fill: "var(--fk-chart-axis)",
              fontSize: 11,
            }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tickFormatter={(val: number) => `${Math.round(val / 1000)}rb`}
            tick={{
              fill: "var(--fk-chart-axis)",
              fontSize: 11,
              fontFamily: "var(--font-jetbrains-mono), monospace",
            }}
          />
          <Tooltip
            cursor={{ fill: "var(--fk-bg-subtle)", opacity: 0.5 }}
            content={<FinanceTooltipContent />}
          />
          <ReferenceLine y={0} stroke="var(--fk-border-strong)" />
          <Bar dataKey="nilai" radius={[4, 4, 0, 0]} maxBarSize={64}>
            {data.map((entry) => {
              const fill =
                entry.warna === "promo"
                  ? "var(--fk-chart-series-1)"
                  : entry.warna === "margin"
                    ? "var(--fk-chart-good)"
                    : entry.warna === "rugi"
                      ? "var(--fk-chart-bad)"
                      : "var(--fk-chart-muted)";
              return <Cell key={entry.label} fill={fill} />;
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface CashflowCategoryPoint {
  kategori: string;
  masuk: number;
  keluar: number;
}

function CashflowTooltipContent({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string }[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-elevated)] px-3 py-2 text-xs shadow-[var(--fk-shadow-float)]">
      <p className="font-semibold text-[var(--fk-text-primary)]">{label}</p>
      <div className="mt-1.5 space-y-1">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[var(--fk-text-secondary)]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-numeric font-medium text-[var(--fk-text-primary)]">
              Rp{new Intl.NumberFormat("id-ID").format(entry.value ?? 0)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CashflowCategoryChart({
  data,
  heightClass = "h-[230px]",
}: {
  data: CashflowCategoryPoint[];
  heightClass?: string;
}) {
  const mounted = useSyncExternalStore(
    subscribeNoop,
    getClientTrue,
    getServerFalse,
  );

  if (!mounted) {
    return (
      <div
        className={`${heightClass} w-full animate-pulse rounded-[8px] bg-[var(--fk-bg-subtle)]`}
        aria-hidden="true"
      />
    );
  }

  return (
    <div className={`${heightClass} w-full min-w-0`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
          barCategoryGap="24%"
        >
          <CartesianGrid
            stroke="var(--fk-chart-grid)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="kategori"
            interval={0}
            axisLine={false}
            tickLine={false}
            tickFormatter={(val: string) =>
              val.length > 13 ? `${val.slice(0, 12)}.` : val
            }
            tick={{
              fill: "var(--fk-chart-axis)",
              fontSize: 11,
            }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tickFormatter={(val: number) =>
              val >= 1000000 ? `${(val / 1000000).toFixed(1)}jt` : `${Math.round(val / 1000)}rb`
            }
            tick={{
              fill: "var(--fk-chart-axis)",
              fontSize: 11,
              fontFamily: "var(--font-jetbrains-mono), monospace",
            }}
          />
          <Tooltip
            cursor={{ fill: "var(--fk-bg-subtle)", opacity: 0.5 }}
            content={<CashflowTooltipContent />}
          />
          <Bar
            dataKey="masuk"
            name="Kas masuk"
            fill="var(--fk-chart-good)"
            radius={[4, 4, 0, 0]}
            maxBarSize={36}
          />
          <Bar
            dataKey="keluar"
            name="Kas keluar"
            fill="var(--fk-chart-bad)"
            radius={[4, 4, 0, 0]}
            maxBarSize={36}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
