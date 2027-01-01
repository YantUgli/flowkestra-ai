import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { BellRing, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  ACTION_INBOX_API,
  NOTIFICATIONS_API,
  normalizeWorkspaceRoute,
  type NotificationItem,
} from "@/lib/milestone2-api.ts";
import { cn } from "@/lib/utils.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet.tsx";
import { ActionInboxItemList } from "./action-inbox-list.tsx";

function isSafeInternalRoute(route: string | undefined): route is string {
  if (!route) return false;
  const trimmed = route.trim();
  if (!trimmed) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return false;
  if (trimmed.startsWith("//")) return false;
  return true;
}

function formatAlertTime(timestampMs: number): string {
  const diffSec = Math.round((Date.now() - timestampMs) / 1000);
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(new Date(timestampMs));
}

/** Slide-over Action Inbox drawer triggered from the TopBar Bell icon. */
export default function ActionInboxSheet({
  open,
  onOpenChange,
  workspaceId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
}) {
  const navigate = useNavigate();
  const [markingAll, setMarkingAll] = useState(false);

  const pendingData = useQuery(
    ACTION_INBOX_API.listPending,
    open ? { workspaceId } : "skip",
  );
  const notifications = useQuery(
    NOTIFICATIONS_API.listMine,
    open ? { workspaceId } : "skip",
  );
  const markRead = useMutation(NOTIFICATIONS_API.markRead);
  const markAllRead = useMutation(NOTIFICATIONS_API.markAllRead);

  const alertItems = notifications ?? [];
  const unreadAlerts = alertItems.filter((item) => !item.readAt).length;
  const pendingTotal =
    pendingData?.counts?.total ?? pendingData?.items.length ?? 0;

  const handleOpenRoute = (route: string) => {
    if (!isSafeInternalRoute(route)) return;
    onOpenChange(false);
    navigate(normalizeWorkspaceRoute(workspaceId, route));
  };

  const handleAlertClick = async (item: NotificationItem) => {
    if (!item.readAt) {
      try {
        await markRead({ notificationId: item._id });
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not mark alert as read"));
      }
    }
    if (isSafeInternalRoute(item.route)) {
      handleOpenRoute(item.route);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadAlerts === 0) return;
    setMarkingAll(true);
    try {
      await markAllRead({ workspaceId });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not mark alerts as read"));
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full max-w-[min(32rem,100vw)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(32rem,calc(100vw-1rem))]"
      >
        <SheetHeader className="border-b px-4 py-3.5 pr-10">
          <div className="flex items-center gap-2">
            <SheetTitle className="text-base">Action Inbox</SheetTitle>
            {pendingTotal > 0 && (
              <Badge variant="secondary" className="h-5 px-1.5 text-xs">
                {pendingTotal}
              </Badge>
            )}
          </div>
          <SheetDescription>
            Review and approve items your team or AI agents prepared before they
            go out.
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto p-4 [scrollbar-gutter:stable]">
          {alertItems.length > 0 && (
            <section
              aria-labelledby="action-inbox-my-alerts-heading"
              className="space-y-2 rounded-lg border bg-card/60 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <BellRing
                    className="size-3.5 text-primary"
                    aria-hidden="true"
                  />
                  <h2
                    id="action-inbox-my-alerts-heading"
                    className="text-xs font-semibold uppercase tracking-wide text-foreground"
                  >
                    My Alerts
                  </h2>
                  {unreadAlerts > 0 && (
                    <Badge
                      variant="secondary"
                      className="h-4 px-1.5 text-[10px] tabular-nums"
                    >
                      {unreadAlerts}
                    </Badge>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={markingAll || unreadAlerts === 0}
                  onClick={() => void handleMarkAllRead()}
                  className="h-6 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <CheckCheck className="size-3" aria-hidden="true" />
                  <span>Mark all read</span>
                </Button>
              </div>

              <ul className="space-y-1.5">
                {alertItems.map((item) => {
                  const isUnread = !item.readAt;
                  return (
                    <li key={String(item._id)}>
                      <button
                        type="button"
                        onClick={() => void handleAlertClick(item)}
                        className={cn(
                          "flex w-full cursor-pointer items-start gap-2 rounded-md border px-2.5 py-2 text-left transition-colors hover:bg-accent/50",
                          isUnread
                            ? "border-primary/30 bg-primary/5"
                            : "border-border/70 bg-background/70 opacity-80",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "mt-1.5 size-1.5 shrink-0 rounded-full",
                            isUnread ? "bg-primary" : "bg-transparent",
                          )}
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={cn(
                                "min-w-0 break-words text-xs leading-snug [overflow-wrap:anywhere]",
                                isUnread
                                  ? "font-semibold text-foreground"
                                  : "font-medium text-foreground/85",
                              )}
                            >
                              {item.title}
                            </p>
                            <span className="shrink-0 text-[10px] text-muted-foreground">
                              {formatAlertTime(item.createdAt)}
                            </span>
                          </div>
                          {item.summary && (
                            <p className="line-clamp-2 break-words text-[11px] leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                              {item.summary}
                            </p>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <ActionInboxItemList
            workspaceId={workspaceId}
            scope="all"
            enableHistory
            showBulkActions
            onOpenRoute={handleOpenRoute}
            externalPendingData={pendingData}
            useExternalPendingData
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
