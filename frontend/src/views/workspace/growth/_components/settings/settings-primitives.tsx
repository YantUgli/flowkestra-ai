import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils.ts";
import { CALM_CARD_CLASS } from "../crm-shared-ui.tsx";

export type ScopeTone =
  | "company_default"
  | "override"
  | "shared"
  | "channel"
  | "crm_default";

const SCOPE_TONE_CLASSES: Record<ScopeTone, string> = {
  company_default:
    "border-border/80 bg-muted/50 text-muted-foreground",
  override:
    "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  shared:
    "border-border/75 bg-muted/40 text-muted-foreground",
  channel:
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  crm_default:
    "border-border/75 bg-background/60 text-muted-foreground",
};

/** Quiet scope indicator pill showing Company Default, Override, Shared, or Channel ownership. */
export function ScopeBadge({
  tone,
  label,
  to,
  title,
  className,
}: {
  tone: ScopeTone;
  label: string;
  to?: string;
  title?: string;
  className?: string;
}) {
  const pill = (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-none tracking-tight transition-colors",
        SCOPE_TONE_CLASSES[tone],
        to && "hover:border-foreground/25 hover:text-foreground",
        className,
      )}
    >
      <span>{label}</span>
      {to && <ArrowUpRight className="size-3 opacity-70" />}
    </span>
  );

  if (to) {
    return (
      <Link to={to} className="inline-flex shrink-0">
        {pill}
      </Link>
    );
  }
  return pill;
}

/** Calm Executive section surface card with optional scope badge and header action. */
export function SettingsSectionCard({
  title,
  description,
  icon,
  scopeBadge,
  headerRight,
  children,
  bodyClassName,
}: {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  scopeBadge?: ReactNode;
  headerRight?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
}) {
  return (
    <section className={CALM_CARD_CLASS}>
      <header className="flex flex-col gap-2 border-b border-border/60 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {icon && <span className="text-muted-foreground">{icon}</span>}
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              {title}
            </h2>
            {scopeBadge}
          </div>
          {description && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {headerRight && (
          <div className="flex shrink-0 items-center gap-2">{headerRight}</div>
        )}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/** Calm horizontal setting row placed inside `divide-y divide-border/60`. */
export function SettingsRow({
  title,
  description,
  badge,
  children,
  align = "center",
  className,
}: {
  title: string;
  description?: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
  align?: "center" | "start";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:justify-between sm:gap-6",
        align === "center" ? "sm:items-center" : "sm:items-start",
        className,
      )}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-foreground">{title}</span>
          {badge}
        </div>
        {description && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
