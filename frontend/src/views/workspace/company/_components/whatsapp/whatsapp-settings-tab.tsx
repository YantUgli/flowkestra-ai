import { useState } from "react";
import { useQuery } from "convex/react";
import { Tabs as TabsPrimitive } from "radix-ui";
import { ChevronRight, FileBarChart2, Plus } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { cn } from "@/lib/utils.ts";
import { CHANNELS } from "../../../agent/_lib/channel-catalog.ts";
import WhatsappAddDialog from "./whatsapp-add-dialog.tsx";
import WhatsappConnectionPanel from "./whatsapp-connection-panel.tsx";
import WhatsappHistoryInsightsPanel from "./whatsapp-history-insights-panel.tsx";
import WhatsappRoutingGroupsPanel from "./whatsapp-routing-groups-panel.tsx";
import WhatsappSafetyPanel from "./whatsapp-safety-panel.tsx";
import {
  describeRouting,
  getRoleBadgeInfo,
  getStatusInfo,
} from "./whatsapp-shared.ts";

type DetailTab = "connection" | "routing" | "safety" | "history";

const DETAIL_TABS: Array<{ value: DetailTab; label: string }> = [
  { value: "connection", label: "Connection" },
  { value: "routing", label: "Routing & Groups" },
  { value: "safety", label: "Safety & Hours" },
  { value: "history", label: "History & Insights" },
];

export default function WhatsappSettingsTab({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const data = useQuery(api.channels.listWorkspaceChannels, { workspaceId });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>("connection");
  const [addOpen, setAddOpen] = useState(false);
  const [upcomingOpen, setUpcomingOpen] = useState(false);
  const [insightsOnlyView, setInsightsOnlyView] = useState(false);

  const canManage = data?.myRole === "owner" || data?.myRole === "admin";
  const canEdit = canManage || data?.myRole === "member";
  const agents = data?.agents ?? [];
  const agentNameById = new Map(agents.map((a) => [a._id, a.name]));
  const maxChannels = data?.maxChannels ?? 4;
  const usedCount = data?.usedCount ?? 0;
  const atLimit = usedCount >= maxChannels;

  const workspaceChannels = (data?.channels ?? []).filter(
    (c) => c.scope === "workspace",
  );
  const crmEligibleChannels = workspaceChannels.filter(
    (c) => c.channelRole !== "internal",
  );
  const comingSoonChannels = CHANNELS.filter((c) => c.availability !== "live");

  const defaultChannel =
    workspaceChannels.find((c) => c.isPrimary) ?? workspaceChannels[0] ?? null;
  const selectedChannel = insightsOnlyView
    ? null
    : (workspaceChannels.find((c) => c._id === selectedId) ?? defaultChannel);

  const detail = useQuery(
    api.channels.getChannel,
    selectedChannel ? { channelId: selectedChannel._id } : "skip",
  );

  if (data === undefined) {
    return (
      <div className="@container">
        <div className="flex flex-col gap-5 @[880px]:flex-row">
          <Skeleton className="h-44 w-full @[880px]:h-64 @[880px]:w-68" />
          <Skeleton className="h-96 flex-1" />
        </div>
      </div>
    );
  }

  const upcomingChannelsBlock =
    comingSoonChannels.length > 0 ? (
      <Collapsible
        open={upcomingOpen}
        onOpenChange={setUpcomingOpen}
        className="border-t pt-3"
      >
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md py-1 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span className="inline-flex items-center gap-1.5">
              <ChevronRight
                className={cn(
                  "size-3.5 transition-transform",
                  upcomingOpen && "rotate-90 text-foreground",
                )}
              />
              <span>Upcoming channels ({comingSoonChannels.length})</span>
            </span>
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="grid grid-cols-1 gap-1.5 pt-2 @[520px]:grid-cols-2 @[880px]:grid-cols-1">
          {comingSoonChannels.map((c) => (
            <div
              key={c.slug}
              className="flex items-center gap-2 rounded-lg border bg-muted/20 px-2.5 py-1.5 text-xs opacity-65"
            >
              <IntegrationIcon slug={c.slug} className="size-5 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              <span className="text-[10px] text-muted-foreground">Soon</span>
            </div>
          ))}
        </CollapsibleContent>
      </Collapsible>
    ) : null;

  return (
    <div className="@container">
      <div className="flex flex-col gap-5 @[880px]:flex-row @[880px]:items-start">
        {/* Left Column (stacks neatly on narrow/split-pane widths) */}
        <aside className="w-full shrink-0 space-y-3 @[880px]:w-68">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">
                Numbers ({usedCount} / {maxChannels})
              </h2>
              <p className="text-[11px] text-muted-foreground">
                {atLimit
                  ? `Maximum ${maxChannels} numbers reached`
                  : "Connect customer, backup & team lines"}
              </p>
            </div>
            {canManage && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={atLimit}
                title={
                  atLimit
                    ? `Maximum ${maxChannels} numbers reached`
                    : "Add a WhatsApp number"
                }
                onClick={() => setAddOpen(true)}
                className="h-8 shrink-0 cursor-pointer gap-1 rounded-lg border-border/80 bg-card px-2.5 text-xs hover:bg-foreground/5"
              >
                <Plus className="size-3.5" />
                <span>Add Number</span>
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-1.5 @[520px]:grid-cols-2 @[880px]:grid-cols-1">
          {workspaceChannels.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-muted/10 px-4 py-6 text-center">
              <p className="text-xs font-medium">No WhatsApp numbers yet</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Add your first number to reply to customers or host internal team
                groups.
              </p>
              {canManage && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setAddOpen(true)}
                  className="mt-3 h-8 cursor-pointer gap-1.5 rounded-lg border-border/80 bg-card text-xs hover:bg-foreground/5"
                >
                  <Plus className="size-3.5" />
                  <span>Add First Number</span>
                </Button>
              )}
            </div>
          ) : (
            workspaceChannels.map((ch) => {
              const active = !insightsOnlyView && selectedChannel?._id === ch._id;
              const roleBadge = getRoleBadgeInfo(ch.channelRole, ch.isPrimary);
              const statusInfo = getStatusInfo(ch.status);
              const importReady =
                ch.channelRole === "crm" &&
                ch.historyImportStatus === "pending_choice";

              return (
                <button
                  key={ch._id}
                  type="button"
                  onClick={() => {
                    setInsightsOnlyView(false);
                    setSelectedId(ch._id);
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors",
                    active
                      ? "border-primary/30 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                      : "border-border/70 bg-card hover:bg-foreground/5",
                  )}
                >
                  <IntegrationIcon slug="whatsapp" className="mt-0.5 size-7 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">
                        {ch.label}
                      </span>
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          statusInfo.dotClass,
                        )}
                        title={statusInfo.label}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <Badge
                        variant="outline"
                        className={cn(
                          "px-1.5 py-0 text-[10px] font-medium",
                          roleBadge.className,
                        )}
                      >
                        {roleBadge.label}
                      </Badge>
                      {ch.department && (
                        <Badge
                          variant="outline"
                          className="px-1.5 py-0 text-[10px] font-normal text-muted-foreground"
                        >
                          {ch.department}
                        </Badge>
                      )}
                      {!ch.autoReplyEnabled && (
                        <span className="text-[10px] text-amber-600 dark:text-amber-400">
                          Paused
                        </span>
                      )}
                    </div>

                    <p
                      className={cn(
                        "truncate text-[11px]",
                        active
                          ? "text-sidebar-accent-foreground/75"
                          : "text-muted-foreground",
                      )}
                    >
                      {ch.phoneNumber ? `${ch.phoneNumber} · ` : ""}
                      {statusInfo.label}
                      {ch.channelRole === "internal" &&
                      ch.approvedGroupsCount > 0
                        ? ` · ${ch.approvedGroupsCount} group${ch.approvedGroupsCount === 1 ? "" : "s"}`
                        : ""}
                    </p>

                    {importReady && (
                      <p className="text-[10px] font-medium text-primary">
                        ● Recent chats ready to import
                      </p>
                    )}
                  </div>
                </button>
              );
            })
          )}

          {/* Standalone Chat Insights entry */}
          <button
            type="button"
            onClick={() => setInsightsOnlyView(true)}
            className={cn(
              "flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition-colors @[880px]:mt-0.5",
              insightsOnlyView
                ? "border-primary/30 bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                : "border-border/70 bg-card text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
            )}
          >
            <FileBarChart2 className="size-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="truncate font-medium">Chat Insights Reports</p>
              <p
                className={cn(
                  "truncate text-[10px] font-normal",
                  insightsOnlyView
                    ? "text-sidebar-accent-foreground/75"
                    : "text-muted-foreground",
                )}
              >
                Summaries &amp; AI training items
              </p>
            </div>
          </button>
        </div>

        {/* Upcoming channels in left rail on 2-column desktop layouts */}
        {upcomingChannelsBlock && (
          <div className="hidden @[880px]:block">{upcomingChannelsBlock}</div>
        )}
      </aside>

      {/* Right Column: Detail Panel */}
      <section className="min-w-0 flex-1">
        {!canManage && (
          <p className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            Only workspace Owners and Admins can pair numbers, change roles, or
            edit routing and group allowlists.
          </p>
        )}

        {selectedChannel ? (
          <div className="space-y-4">
            {/* Single calm header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <IntegrationIcon
                  slug="whatsapp"
                  className="size-9 shrink-0"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-base font-semibold">
                      {selectedChannel.label}
                    </h2>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] font-medium",
                        getRoleBadgeInfo(
                          selectedChannel.channelRole,
                          selectedChannel.isPrimary,
                        ).className,
                      )}
                    >
                      {
                        getRoleBadgeInfo(
                          selectedChannel.channelRole,
                          selectedChannel.isPrimary,
                        ).label
                      }
                    </Badge>
                    {selectedChannel.department && (
                      <Badge
                        variant="outline"
                        className="text-[10px] font-normal text-muted-foreground"
                      >
                        {selectedChannel.department}
                      </Badge>
                    )}
                  </div>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          getStatusInfo(selectedChannel.status).dotClass,
                        )}
                      />
                      <span
                        className={getStatusInfo(selectedChannel.status).textClass}
                      >
                        {getStatusInfo(selectedChannel.status).label}
                      </span>
                    </span>
                    {selectedChannel.phoneNumber && (
                      <span>· {selectedChannel.phoneNumber}</span>
                    )}
                    <span>
                      · {describeRouting(selectedChannel, agentNameById)}
                    </span>
                    <span>
                      · Auto-reply{" "}
                      {selectedChannel.autoReplyEnabled ? "On" : "Off"}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Flat underline tabs */}
            <TabsPrimitive.Root
              value={detailTab}
              onValueChange={(next) => setDetailTab(next as DetailTab)}
            >
              <TabsPrimitive.List
                aria-label="WhatsApp line settings"
                className="flex w-full items-center gap-5 overflow-x-auto border-b border-border/70"
              >
                {DETAIL_TABS.map((tab) => (
                  <TabsPrimitive.Trigger
                    key={tab.value}
                    value={tab.value}
                    className="relative shrink-0 cursor-pointer border-b-2 border-transparent pb-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-foreground"
                  >
                    {tab.label}
                  </TabsPrimitive.Trigger>
                ))}
              </TabsPrimitive.List>

              <TabsPrimitive.Content value="connection" className="pt-4 outline-none">
                <WhatsappConnectionPanel
                  key={selectedChannel._id}
                  channel={selectedChannel}
                  detail={detail}
                  canManage={canManage}
                  onDeleted={() => {
                    setSelectedId(null);
                    setDetailTab("connection");
                  }}
                />
              </TabsPrimitive.Content>

              <TabsPrimitive.Content value="routing" className="pt-4 outline-none">
                <WhatsappRoutingGroupsPanel
                  key={selectedChannel._id}
                  channel={selectedChannel}
                  agents={agents}
                  canManage={canManage}
                />
              </TabsPrimitive.Content>

              <TabsPrimitive.Content value="safety" className="pt-4 outline-none">
                <WhatsappSafetyPanel
                  key={selectedChannel._id}
                  channel={selectedChannel}
                  canManage={canManage}
                />
              </TabsPrimitive.Content>

              <TabsPrimitive.Content value="history" className="pt-4 outline-none">
                <WhatsappHistoryInsightsPanel
                  workspaceId={workspaceId}
                  selectedChannel={selectedChannel}
                  detail={detail}
                  crmEligibleChannels={crmEligibleChannels}
                  canManage={canManage}
                  canEdit={canEdit}
                />
              </TabsPrimitive.Content>
            </TabsPrimitive.Root>
          </div>
        ) : (
          <div className="space-y-4">
            {!insightsOnlyView && workspaceChannels.length === 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-5">
                <div className="space-y-0.5">
                  <h2 className="text-base font-semibold">
                    Connect your first WhatsApp number
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Add up to {maxChannels} lines across Customer CRM, Standby
                    Backup, and Internal Team groups.
                  </p>
                </div>
                {canManage && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setAddOpen(true)}
                    className="cursor-pointer gap-1.5"
                  >
                    <Plus className="size-3.5" />
                    <span>Add Number</span>
                  </Button>
                )}
              </div>
            )}
            <WhatsappHistoryInsightsPanel
              workspaceId={workspaceId}
              selectedChannel={null}
              detail={null}
              crmEligibleChannels={crmEligibleChannels}
              canManage={canManage}
              canEdit={canEdit}
            />
          </div>
        )}
      </section>

      {/* Upcoming channels at the bottom on 1-column layouts so WhatsApp stays grouped */}
      {upcomingChannelsBlock && (
        <div className="@[880px]:hidden">{upcomingChannelsBlock}</div>
      )}

      <WhatsappAddDialog
        workspaceId={workspaceId}
        agents={agents}
        usedCount={usedCount}
        maxChannels={maxChannels}
        open={addOpen}
        onOpenChange={setAddOpen}
        onCreated={(id) => {
          setInsightsOnlyView(false);
          setSelectedId(id);
          setDetailTab("connection");
        }}
      />
      </div>
    </div>
  );
}
