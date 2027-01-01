import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  ChevronUp,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import {
  OVERVIEW_CLOCK_FORMATTER,
  OVERVIEW_DATE_FORMATTER,
} from "@/lib/calm-overview-utils.ts";
import { cn } from "@/lib/utils.ts";

export type CalmCardTone = "amber" | "rose" | "primary" | "emerald";

const TONE_ICON_BOX: Record<CalmCardTone, string> = {
  amber: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300",
  rose: "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300",
  primary: "border-border bg-muted/60 text-foreground",
  emerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
};

export type CalmOverviewRowItem = {
  id: string;
  to?: string;
  onClick?: () => void;
  initials: string;
  title: string;
  summary: string;
  timestamp?: string;
  trailing?: ReactNode;
  badge?: string;
  badgeClassName?: string;
};

export type CalmStatCardItem = {
  key: string;
  to?: string;
  onClick?: () => void;
  value: string;
  label: string;
  pill?: string;
  pillTone?: "neutral" | "positive" | "warning";
  title?: string;
};

export function CalmOverviewShell({
  eyebrow,
  headline,
  statusText,
  dateText,
  children,
  rail,
  className,
}: {
  eyebrow: string;
  headline: string;
  statusText?: string;
  dateText?: string;
  children: ReactNode;
  rail: ReactNode;
  className?: string;
}) {
  const now = new Date();
  const resolvedDate = dateText ?? OVERVIEW_DATE_FORMATTER.format(now);
  const resolvedClock = statusText ?? `Live · ${OVERVIEW_CLOCK_FORMATTER.format(now)}`;

  return (
    <div className={cn("@container w-full min-w-0 overflow-x-hidden", className)}>
      <div className="min-w-0 space-y-5 p-4 md:p-6">
        <header className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">{eyebrow}</p>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              {resolvedClock}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="font-serif text-3xl font-normal tracking-tight text-foreground">
              {headline}
            </h1>
            <p className="text-xs font-semibold text-foreground">{resolvedDate}</p>
          </div>
        </header>

        <div className="flex min-w-0 flex-col gap-4 @[520px]:flex-row @[520px]:items-start @3xl:gap-6">
          <div className="min-w-0 flex-1 space-y-4">{children}</div>
          <aside
            aria-label="Key summary metrics"
            className="w-full shrink-0 @[520px]:w-36 @4xl:w-40"
          >
            <div className="grid grid-cols-2 gap-2.5 @[520px]:flex @[520px]:flex-col">
              {rail}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

export function CalmOverviewSkeleton({ railCount = 5 }: { railCount?: number }) {
  return (
    <div className="@container w-full min-w-0 overflow-x-hidden">
      <div className="min-w-0 space-y-5 p-4 md:p-6">
        <div className="space-y-2.5">
          <Skeleton className="h-3.5 w-44" />
          <Skeleton className="h-9 w-80 max-w-full" />
        </div>
        <div className="flex min-w-0 flex-col gap-4 @[520px]:flex-row @[520px]:items-start @3xl:gap-6">
          <div className="min-w-0 flex-1 space-y-4">
            <Skeleton className="h-52 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
          <div className="grid w-full shrink-0 grid-cols-2 gap-2.5 @[520px]:flex @[520px]:w-36 @[520px]:flex-col @4xl:w-40">
            {Array.from({ length: railCount }).map((_, idx) => (
              <Skeleton key={idx} className="h-[88px] w-full rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CalmOverviewCard({
  icon: Icon,
  title,
  tone = "primary",
  headerLinkTo,
  headerLinkOnClick,
  headerLinkLabel,
  items,
  emptyState,
  note,
  defaultVisibleCount = 2,
}: {
  icon: LucideIcon;
  title: string;
  tone?: CalmCardTone;
  headerLinkTo?: string;
  headerLinkOnClick?: () => void;
  headerLinkLabel?: string;
  items: CalmOverviewRowItem[];
  emptyState?: ReactNode;
  note?: ReactNode;
  defaultVisibleCount?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const visibleItems = expanded ? items : items.slice(0, defaultVisibleCount);
  const hiddenCount = Math.max(0, items.length - defaultVisibleCount);

  return (
    <section className="space-y-4 rounded-xl border bg-card p-5 text-card-foreground">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg border",
              TONE_ICON_BOX[tone],
            )}
          >
            <Icon className="size-4" />
          </span>
          <h2 className="truncate text-sm font-semibold text-foreground">{title}</h2>
        </div>
        {headerLinkLabel && headerLinkTo && (
          <Link
            to={headerLinkTo}
            className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>{headerLinkLabel}</span>
            <ArrowUpRight className="size-3.5" />
          </Link>
        )}
        {headerLinkLabel && !headerLinkTo && headerLinkOnClick && (
          <button
            type="button"
            onClick={headerLinkOnClick}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>{headerLinkLabel}</span>
            <ArrowUpRight className="size-3.5" />
          </button>
        )}
      </div>

      {items.length === 0 ? (
        emptyState
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const inner = (
              <>
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-xs font-semibold text-foreground ring-1 ring-border/70">
                    {item.initials}
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <p className="min-w-0 truncate text-xs font-semibold text-foreground">
                        {item.title}
                      </p>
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
                    <p className="truncate text-xs text-muted-foreground">{item.summary}</p>
                  </div>
                </div>
                {item.trailing ? (
                  <div className="shrink-0 pt-0.5 text-right">{item.trailing}</div>
                ) : (
                  item.timestamp && (
                    <span className="shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">
                      {item.timestamp}
                    </span>
                  )
                )}
              </>
            );

            if (item.to) {
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  className="group flex items-start justify-between gap-3 rounded-lg px-1.5 py-1 transition-colors hover:bg-foreground/5"
                >
                  {inner}
                </Link>
              );
            }
            if (item.onClick) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="group flex w-full cursor-pointer items-start justify-between gap-3 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-foreground/5"
                >
                  {inner}
                </button>
              );
            }
            return (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-lg px-1.5 py-1"
              >
                {inner}
              </div>
            );
          })}
        </div>
      )}

      {note}

      {hiddenCount > 0 && (
        <div className="flex justify-end pt-0.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>{expanded ? "Show less" : `Show ${hiddenCount} more`}</span>
            {expanded ? (
              <ChevronUp className="size-3.5" />
            ) : (
              <ChevronDown className="size-3.5" />
            )}
          </button>
        </div>
      )}
    </section>
  );
}

export function CalmStatCard({ item }: { item: CalmStatCardItem }) {
  const pillClass =
    item.pillTone === "positive"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      : item.pillTone === "warning"
        ? "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300"
        : "border-border bg-muted/60 text-muted-foreground";

  const content = (
    <>
      <p className="truncate text-xl font-semibold leading-tight tracking-tight tabular-nums text-foreground">
        {item.value}
      </p>
      <span className="text-xs leading-snug text-muted-foreground">{item.label}</span>
      {item.pill && (
        <span
          className={cn(
            "inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-[10px] font-medium tabular-nums",
            pillClass,
          )}
        >
          {item.pill}
        </span>
      )}
    </>
  );

  const sharedClass =
    "group flex flex-col justify-center gap-1 rounded-xl border bg-card px-3.5 py-3 text-left text-card-foreground transition-colors hover:border-border/80 hover:bg-foreground/[0.03]";

  if (item.to) {
    return (
      <Link to={item.to} title={item.title} className={sharedClass}>
        {content}
      </Link>
    );
  }
  if (item.onClick) {
    return (
      <button
        type="button"
        title={item.title}
        onClick={item.onClick}
        className={cn(sharedClass, "w-full cursor-pointer")}
      >
        {content}
      </button>
    );
  }
  return (
    <div title={item.title} className={sharedClass}>
      {content}
    </div>
  );
}

export function CalmBellStrip({
  links,
}: {
  links: Array<{ key: string; label: string; to?: string; onClick?: () => void }>;
}) {
  if (links.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border bg-card/50 px-4 py-2.5 text-xs text-muted-foreground">
      <Bell className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        {links.map((entry, idx) => (
          <span key={entry.key} className="inline-flex items-center gap-1.5">
            {idx > 0 && <span aria-hidden="true">·</span>}
            {entry.to ? (
              <Link
                to={entry.to}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                {entry.label}
              </Link>
            ) : entry.onClick ? (
              <button
                type="button"
                onClick={entry.onClick}
                className="cursor-pointer font-medium text-foreground underline-offset-4 hover:underline"
              >
                {entry.label}
              </button>
            ) : (
              <span className="font-medium text-foreground">{entry.label}</span>
            )}
          </span>
        ))}
      </span>
      <span>— check the Bell in the top right.</span>
    </div>
  );
}
