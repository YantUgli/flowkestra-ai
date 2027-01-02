import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

/**
 * Compact 1-click WhatsApp On/Off pill in the sidebar top bar to pause or resume
 * receiving inbound WhatsApp messages across the CRM Inbox.
 */
export default function WhatsappReceivingToggle({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const status = useQuery(api.crm.getWhatsappReceivingStatus, { workspaceId });
  const setWhatsappReceivingEnabled = useMutation(api.crm.setWhatsappReceivingEnabled);
  const [optimisticOnline, setOptimisticOnline] = useState<boolean | null>(null);
  const [toggling, setToggling] = useState(false);

  const serverOnline = status?.enabled ?? true;
  const isOnline = optimisticOnline ?? serverOnline;
  const loading = status === undefined;

  const handleToggle = async () => {
    if (loading || toggling) return;
    const nextEnabled = !isOnline;
    setOptimisticOnline(nextEnabled);
    setToggling(true);
    try {
      await setWhatsappReceivingEnabled({ workspaceId, enabled: nextEnabled });
      toast.success(
        nextEnabled
          ? "WhatsApp inbox On — receiving incoming messages."
          : "WhatsApp inbox Off — incoming messages paused.",
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update WhatsApp receiving status"));
    } finally {
      setOptimisticOnline(null);
      setToggling(false);
    }
  };

  if (!status?.connected) return null;

  const tooltipLabel = isOnline
    ? "WhatsApp inbox On — receiving chats (click to pause)"
    : "WhatsApp inbox Off — paused (click to resume)";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          role="switch"
          aria-checked={isOnline}
          aria-label={tooltipLabel}
          disabled={loading || toggling}
          onClick={() => void handleToggle()}
          className={cn(
            "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
            isOnline
              ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-600 hover:bg-emerald-500/18 dark:text-emerald-400"
              : "border-border/70 bg-muted/40 text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="size-3.5 shrink-0"
          >
            <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
            <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
          </svg>
          <span className="leading-none">{isOnline ? "On" : "Off"}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {tooltipLabel}
      </TooltipContent>
    </Tooltip>
  );
}
