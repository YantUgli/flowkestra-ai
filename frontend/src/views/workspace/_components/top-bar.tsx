import { Fragment, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery } from "convex/react";
import { Bell, PanelRightOpen } from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ACTION_INBOX_API, NOTIFICATIONS_API } from "@/lib/milestone2-api.ts";
import { SidebarTrigger } from "@/components/ui/sidebar.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";
import { useRightPane } from "../_lib/use-right-pane.ts";
import ActionInboxSheet from "./action-inbox-sheet.tsx";

export type TopBarBreadcrumbItem = {
  label: string;
  to?: string;
  onClick?: () => void;
  badge?: string;
};

export function TopBarBreadcrumb({ items }: { items: TopBarBreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        const content = (
          <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
            <span className="truncate">{item.label}</span>
            {item.badge && (
              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                {item.badge}
              </span>
            )}
          </span>
        );
        return (
          <Fragment key={`${idx}-${item.label}`}>
            {idx > 0 && (
              <span className="shrink-0 select-none text-muted-foreground/45">/</span>
            )}
            {item.to && !isLast ? (
              <Link
                to={item.to}
                className="min-w-0 truncate text-muted-foreground transition-colors hover:text-foreground"
              >
                {content}
              </Link>
            ) : item.onClick && !isLast ? (
              <button
                type="button"
                onClick={item.onClick}
                className="min-w-0 cursor-pointer truncate text-muted-foreground transition-colors hover:text-foreground"
              >
                {content}
              </button>
            ) : (
              <span
                className={cn(
                  "min-w-0 truncate",
                  isLast ? "font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                {content}
              </span>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}

export function SubTopBar({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-11 min-h-11 shrink-0 items-center justify-between gap-2 border-b bg-muted/15 px-3 py-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

export default function TopBar({
  title,
  children,
  moreMenu,
  hideGlobalToggle = false,
}: {
  title: React.ReactNode;
  children?: React.ReactNode;
  moreMenu?: React.ReactNode;
  hideGlobalToggle?: boolean;
}) {
  const location = useLocation();
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces"> | undefined;
  const rightPane = useRightPane();
  const pendingCount = useQuery(
    ACTION_INBOX_API.getPendingCount,
    wsId ? { workspaceId: wsId } : "skip",
  );
  const unreadNotifCount = useQuery(
    NOTIFICATIONS_API.getUnreadCount,
    wsId ? { workspaceId: wsId } : "skip",
  );
  const [inboxOpen, setInboxOpen] = useState(false);

  const isLounge = location.pathname.endsWith("/lounge");
  const showReopenToggle = !hideGlobalToggle && !isLounge && Boolean(rightPane && !rightPane.open);
  const pendingTotal =
    (pendingCount?.total ?? 0) + (unreadNotifCount?.count ?? 0);
  const pendingBadge = pendingTotal > 99 ? "99+" : String(pendingTotal);

  return (
    <header className="@container/topbar flex h-12 shrink-0 items-center gap-2 overflow-hidden border-b px-3">
      <SidebarTrigger className="shrink-0 cursor-pointer" />
      <Separator orientation="vertical" className="h-4! shrink-0" />
      <div className="min-w-0 flex-1 truncate text-sm font-medium">
        {typeof title === "string" ? <TopBarBreadcrumb items={[{ label: title }]} /> : title}
      </div>
      {children}
      {wsId && (
        <Button
          type="button"
          size="icon"
          variant="ghost"
          onClick={() => setInboxOpen(true)}
          aria-label="Open Action Inbox"
          title="Action Inbox"
          className="relative h-7 w-7 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
        >
          <Bell className="size-4" aria-hidden="true" />
          {pendingTotal > 0 && (
            <span className="absolute -top-0.5 -right-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground tabular-nums">
              {pendingBadge}
            </span>
          )}
        </Button>
      )}
      {moreMenu}
      {showReopenToggle && rightPane && (
        <Button
          type="button"
          size="icon"
          variant="ghost"
          onClick={() => rightPane.setOpen(true)}
          aria-pressed={rightPane.open}
          aria-label="Open right sidebar"
          title="Open right sidebar (Ctrl+.)"
          className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
        >
          <PanelRightOpen className="size-4" />
        </Button>
      )}
      {wsId && (
        <ActionInboxSheet
          open={inboxOpen}
          onOpenChange={setInboxOpen}
          workspaceId={wsId}
        />
      )}
    </header>
  );
}
