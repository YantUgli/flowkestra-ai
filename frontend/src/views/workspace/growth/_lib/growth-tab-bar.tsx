import {
  Bot,
  CalendarCheck2,
  CalendarDays,
  FileSignature,
  FileText,
  Kanban,
  LayoutDashboard,
  LayoutTemplate,
  Link2,
  Megaphone,
  MessageSquare,
  Package,
  Palette,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { FunnelIcon } from "@/components/funnel-icon.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import type { SalesOpsTabKey } from "@/lib/workspace-editions.ts";
import type { GrowthTab } from "./growth-tabs.ts";

export function TabPanelSkeleton() {
  return (
    <div className="space-y-4 p-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-44 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

export function ChatPanelSkeleton() {
  return (
    <div className="space-y-3 p-4">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

export function GrowthTabBar({
  allowedTabs,
  getSalesOpsLabel,
  inboxAttentionCount,
  pendingApprovalsCount,
}: {
  allowedTabs: ReadonlySet<GrowthTab>;
  getSalesOpsLabel: (tab: SalesOpsTabKey) => string;
  inboxAttentionCount: number;
  pendingApprovalsCount: number;
}) {
  return (
    <div className="flex h-11 min-h-11 min-w-0 shrink-0 items-center justify-between border-b bg-muted/15 px-4">
      <TabsList className="w-full min-w-0 overflow-x-auto overflow-y-hidden border-b-0 py-0 pr-4">
        {allowedTabs.has("overview") && (
          <TabsTrigger value="overview" className="shrink-0 cursor-pointer gap-1.5">
            <LayoutDashboard className="size-3.5" />
            <span>Overview</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("foundations") && (
          <TabsTrigger value="foundations" className="shrink-0 cursor-pointer gap-1.5">
            <Sparkles className="size-3.5" />
            <span>Strategy Room</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("campaigns") && (
          <TabsTrigger value="campaigns" className="shrink-0 cursor-pointer gap-1.5">
            <FunnelIcon className="size-3.5" />
            <span>Campaigns</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("landing") && (
          <TabsTrigger value="landing" className="shrink-0 cursor-pointer gap-1.5">
            <LayoutTemplate className="size-3.5" />
            <span>Landing Pages</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("social") && (
          <TabsTrigger value="social" className="shrink-0 cursor-pointer gap-1.5">
            <Palette className="size-3.5" />
            <span>Media Studio</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("calendar") && (
          <TabsTrigger value="calendar" className="shrink-0 cursor-pointer gap-1.5">
            <CalendarDays className="size-3.5" />
            <span>Posting Calendar</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("documents") && (
          <TabsTrigger value="documents" className="shrink-0 cursor-pointer gap-1.5">
            <FileSignature className="size-3.5" />
            <span>Documents</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("inbox") && (
          <TabsTrigger value="inbox" className="shrink-0 cursor-pointer gap-1.5">
            <MessageSquare className="size-3.5" />
            <span>{getSalesOpsLabel("inbox")}</span>
            {inboxAttentionCount > 0 && (
              <Badge
                variant="secondary"
                className="h-4 min-w-4 justify-center px-1 text-[10px] font-semibold"
              >
                {inboxAttentionCount}
              </Badge>
            )}
          </TabsTrigger>
        )}
        {allowedTabs.has("pipeline") && (
          <TabsTrigger value="pipeline" className="shrink-0 cursor-pointer gap-1.5">
            <Kanban className="size-3.5" />
            <span>{getSalesOpsLabel("pipeline")}</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("contacts") && (
          <TabsTrigger value="contacts" className="shrink-0 cursor-pointer gap-1.5">
            <Users className="size-3.5" />
            <span>{getSalesOpsLabel("contacts")}</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("links") && (
          <TabsTrigger value="links" className="shrink-0 cursor-pointer gap-1.5">
            <Link2 className="size-3.5" />
            <span>Links</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("forms") && (
          <TabsTrigger value="forms" className="shrink-0 cursor-pointer gap-1.5">
            <FileText className="size-3.5" />
            <span>Forms</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("chatbots") && (
          <TabsTrigger value="chatbots" className="shrink-0 cursor-pointer gap-1.5">
            <Bot className="size-3.5" />
            <span>AI Chatbot</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("bookings") && (
          <TabsTrigger value="bookings" className="shrink-0 cursor-pointer gap-1.5">
            <CalendarCheck2 className="size-3.5" />
            <span>{getSalesOpsLabel("bookings")}</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("broadcasts") && (
          <TabsTrigger value="broadcasts" className="shrink-0 cursor-pointer gap-1.5">
            <Megaphone className="size-3.5" />
            <span>Broadcasts</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("automations") && (
          <TabsTrigger value="automations" className="shrink-0 cursor-pointer gap-1.5">
            <Zap className="size-3.5" />
            <span>{getSalesOpsLabel("automations")}</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("approvals") && (
          <TabsTrigger value="approvals" className="shrink-0 cursor-pointer gap-1.5">
            <ShieldCheck className="size-3.5" />
            <span>Approvals</span>
            {pendingApprovalsCount > 0 && (
              <Badge
                variant="outline"
                className="h-4 min-w-4 justify-center border-amber-500/40 bg-amber-500/15 px-1 text-[10px] font-semibold text-amber-600 dark:text-amber-300"
              >
                {pendingApprovalsCount}
              </Badge>
            )}
          </TabsTrigger>
        )}
        {allowedTabs.has("catalog") && (
          <TabsTrigger value="catalog" className="shrink-0 cursor-pointer gap-1.5">
            <Package className="size-3.5" />
            <span>{getSalesOpsLabel("catalog")}</span>
          </TabsTrigger>
        )}
        {allowedTabs.has("settings") && (
          <TabsTrigger value="settings" className="shrink-0 cursor-pointer gap-1.5">
            <Settings className="size-3.5" />
            <span>{getSalesOpsLabel("settings" as SalesOpsTabKey)}</span>
          </TabsTrigger>
        )}
      </TabsList>
    </div>
  );
}
