import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { IntegrationIcon } from "@/components/integration-icon.tsx";

type Props = {
  slug: string;
  title: string;
  description: string;
  badge?: ReactNode;
  connected?: boolean;
  disabled?: boolean;
  actionLabel?: string;
  ariaLabel?: string;
  onAction?: () => void;
  actionElement?: ReactNode;
  className?: string;
};

/** Unified 2-column card with title/description on the left and original app icon + Connect/Connected below on the right. */
export function IntegrationActionCard({
  slug,
  title,
  description,
  badge,
  connected = false,
  disabled = false,
  actionLabel,
  ariaLabel,
  onAction,
  actionElement,
  className = "bg-card",
}: Props) {
  const label = actionLabel ?? (connected ? "Connected" : "Connect");

  return (
    <div className={`flex items-center gap-3 rounded-lg border p-3 ${className}`}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="truncate text-sm font-medium">{title}</p>
          {badge}
        </div>
        <p className="line-clamp-2 text-xs text-muted-foreground">{description}</p>
      </div>
      {actionElement ?? (
        onAction ? (
          <button
            type="button"
            disabled={disabled}
            onClick={onAction}
            aria-label={ariaLabel ?? (connected ? `${title} connected` : `Connect ${title}`)}
            className={`flex w-18 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 transition-colors ${
              connected
                ? "cursor-pointer border-emerald-500/40 bg-emerald-500/10 text-emerald-500 hover:border-emerald-500/70 disabled:cursor-default disabled:opacity-90"
                : "cursor-pointer border-border/80 bg-background/70 text-foreground hover:border-primary/60 hover:bg-accent disabled:opacity-50"
            }`}
          >
            <IntegrationIcon slug={slug} className="size-7" />
            <span className="inline-flex items-center gap-0.5 text-[10px] font-medium leading-none">
              {connected && <Check className="size-2.5" />}
              {label}
            </span>
          </button>
        ) : (
          <div className="flex w-18 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-border/60 bg-background/50 px-1.5 py-1.5 opacity-80">
            <IntegrationIcon slug={slug} className="size-7" />
            <span className="text-[10px] font-medium leading-none text-muted-foreground">
              {label}
            </span>
          </div>
        )
      )}
    </div>
  );
}
