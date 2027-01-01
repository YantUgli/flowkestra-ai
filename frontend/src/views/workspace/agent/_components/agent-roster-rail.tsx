import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { cn } from "@/lib/utils.ts";

export type AgentRosterRailItem = {
  _id: Id<"agents">;
  name: string;
  color: string;
  enabled: boolean;
  roleTitle?: string;
  description?: string;
  systemRole?: string | null;
  dutiesSummary?: Array<{ id: string; title: string }>;
};

export type AgentRosterRailProps = {
  agents: AgentRosterRailItem[] | undefined;
  activeAgentId?: Id<"agents"> | null;
  loadingAgentId?: Id<"agents"> | null;
  onSelect: (agentId: Id<"agents">) => void;
  onHover?: (agentId: Id<"agents">) => void;
  getHref: (agentId: Id<"agents">) => string;
  headerLink?: { label: string; to: string };
  title?: string;
  className?: string;
};

export default function AgentRosterRail({
  agents,
  activeAgentId = null,
  loadingAgentId = null,
  onSelect,
  onHover,
  getHref,
  headerLink,
  title = "Your AI Team",
  className,
}: AgentRosterRailProps) {
  return (
    <nav
      aria-label={title}
      className={cn("flex w-full min-w-0 flex-col gap-2", className)}
    >
      {headerLink && (
        <Link
          to={headerLink.to}
          className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
        >
          <ArrowLeft className="size-3.5 shrink-0" />
          <span className="truncate">{headerLink.label}</span>
        </Link>
      )}

      <p className="px-2 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
        {title}
      </p>

      {agents === undefined ? (
        <div className="flex flex-col gap-1.5" aria-busy="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex items-start gap-2.5 rounded-lg border border-transparent px-2.5 py-2"
            >
              <Skeleton className="size-8 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      ) : agents.length === 0 ? (
        <p className="px-2 py-3 text-xs text-muted-foreground">No teammates yet.</p>
      ) : (
        <div className="flex max-h-64 flex-col gap-1.5 overflow-y-auto pr-0.5 lg:max-h-none lg:overflow-visible lg:pr-0">
          {agents.map((item) => {
            const isActive = item._id === activeAgentId;
            const dutyCount = item.dutiesSummary?.length ?? 0;
            const roleText = item.roleTitle?.trim();
            const subtitle =
              (roleText && roleText.toLowerCase() !== item.name.trim().toLowerCase()
                ? roleText
                : item.description?.trim()) ||
              roleText ||
              "AI teammate";
            const statusLabel = item.enabled ? "Active" : "Paused";

            return (
              <Link
                key={item._id}
                to={getHref(item._id)}
                aria-current={isActive ? "page" : undefined}
                onMouseEnter={() => onHover?.(item._id)}
                onFocus={() => onHover?.(item._id)}
                onClick={(e) => {
                  if (
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  e.preventDefault();
                  onSelect(item._id);
                }}
                className={cn(
                  "flex w-full min-w-0 items-start gap-2.5 overflow-hidden rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "border-primary/50 bg-primary/10 text-foreground shadow-xs ring-1 ring-primary/15"
                    : "border-transparent bg-transparent text-foreground/85 hover:bg-accent/45 hover:text-foreground",
                  loadingAgentId === item._id && "opacity-70",
                )}
              >
                <AgentAvatar
                  name={item.name}
                  color={item.color}
                  size="md"
                  isGia={item.systemRole === "gia"}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-xs font-semibold leading-tight">
                      {item.name}
                    </span>
                    <span
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        item.enabled ? "bg-emerald-500" : "bg-muted-foreground/50",
                      )}
                      aria-label={statusLabel}
                      title={statusLabel}
                    />
                  </div>
                  <p className="line-clamp-2 pt-0.5 text-[11px] leading-snug text-muted-foreground">
                    {subtitle}
                  </p>
                  {dutyCount > 0 && (
                    <span className="mt-1 inline-block rounded bg-background/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {dutyCount} {dutyCount === 1 ? "duty" : "duties"}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </nav>
  );
}
