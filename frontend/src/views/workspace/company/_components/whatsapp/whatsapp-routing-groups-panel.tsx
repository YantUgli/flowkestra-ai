import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { Info, RefreshCw, User, Users } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import type {
  WorkspaceAgentItem,
  WorkspaceChannelItem,
} from "./whatsapp-shared.ts";

type WhatsappRoutingGroupsPanelProps = {
  channel: WorkspaceChannelItem;
  agents: WorkspaceAgentItem[];
  canManage: boolean;
};

export default function WhatsappRoutingGroupsPanel({
  channel,
  agents,
  canManage,
}: WhatsappRoutingGroupsPanelProps) {
  const updateConfig = useMutation(api.channels.updateChannelConfig);
  const toggleGroup = useMutation(api.channels.toggleChannelGroup);
  const refreshGroups = useAction(api.channels.refreshChannelGroups);

  const isInternal = channel.channelRole === "internal";
  const isQr = channel.transportMode === "qr";
  const isMetaChannel =
    channel.transportMode === "meta_cloud" ||
    channel.transportMode === "meta_coexistence";

  const groups = useQuery(
    api.channels.listChannelGroups,
    isInternal ? { channelId: channel._id } : "skip",
  );

  const [routingMode, setRoutingMode] = useState<"single" | "team">(
    channel.routingMode,
  );
  const [defaultAgentId, setDefaultAgentId] = useState(
    channel.defaultAgentId ?? "",
  );
  const [allowedAgentIds, setAllowedAgentIds] = useState<Id<"agents">[]>(
    channel.allowedAgentIds,
  );
  const [interactiveRepliesEnabled, setInteractiveRepliesEnabled] = useState(
    Boolean(channel.interactiveRepliesEnabled),
  );
  const [savingRouting, setSavingRouting] = useState(false);
  const [refreshingGroups, setRefreshingGroups] = useState(false);
  const [togglingGroupId, setTogglingGroupId] = useState<string | null>(null);

  const normalizedAllowed =
    routingMode === "team"
      ? allowedAgentIds.filter((id) => id !== defaultAgentId).sort()
      : [];
  const baselineAllowed = [...channel.allowedAgentIds].sort();
  const routingDirty =
    routingMode !== channel.routingMode ||
    defaultAgentId !== (channel.defaultAgentId ?? "") ||
    interactiveRepliesEnabled !== Boolean(channel.interactiveRepliesEnabled) ||
    JSON.stringify(normalizedAllowed) !== JSON.stringify(baselineAllowed);

  const toggleAllowedAgent = (agentId: Id<"agents">) => {
    setAllowedAgentIds((prev) =>
      prev.includes(agentId)
        ? prev.filter((id) => id !== agentId)
        : [...prev, agentId],
    );
  };

  const handleSaveRouting = async () => {
    if (!canManage || savingRouting) return;
    setSavingRouting(true);
    try {
      await updateConfig({
        channelId: channel._id,
        routingMode,
        defaultAgentId: defaultAgentId
          ? (defaultAgentId as Id<"agents">)
          : undefined,
        allowedAgentIds:
          routingMode === "team"
            ? allowedAgentIds.filter((id) => id !== defaultAgentId)
            : [],
        autoReplyEnabled: channel.autoReplyEnabled,
        ignoreGroups: isInternal ? false : channel.ignoreGroups,
        dailyLimitEnabled: channel.dailyLimitEnabled,
        dailyLimitCount: channel.dailyLimitCount,
        scheduleEnabled: channel.scheduleEnabled,
        activeDays: channel.activeDays,
        startHour: channel.startHour,
        endHour: channel.endHour,
        timezoneOffsetMinutes: -new Date().getTimezoneOffset(),
        interactiveRepliesEnabled,
      });
      toast.success("Agent routing saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save routing"));
    } finally {
      setSavingRouting(false);
    }
  };

  const handleRefreshGroups = async () => {
    if (!canManage || refreshingGroups) return;
    setRefreshingGroups(true);
    try {
      const res = await refreshGroups({ channelId: channel._id });
      if (!res.ok) {
        toast.error(res.error || "Could not refresh WhatsApp groups.");
      } else {
        toast.success(
          res.count === 0
            ? "No WhatsApp groups found on this line yet."
            : `Synced ${res.count} WhatsApp group${res.count === 1 ? "" : "s"}.`,
        );
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not refresh WhatsApp groups"));
    } finally {
      setRefreshingGroups(false);
    }
  };

  const handleToggleGroup = async (
    groupId: Id<"whatsappGroups">,
    enabled: boolean,
  ) => {
    if (!canManage) return;
    setTogglingGroupId(groupId);
    try {
      await toggleGroup({ channelId: channel._id, groupId, enabled });
      toast.success(enabled ? "Group enabled for @mentions" : "Group turned off");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update group setting"));
    } finally {
      setTogglingGroupId(null);
    }
  };

  const enabledGroupsCount = (groups ?? []).filter((g) => g.enabled).length;

  return (
    <div className="space-y-4">
      <div className="space-y-4 rounded-xl border bg-card p-5">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Agent Routing</h3>
          <p className="text-xs text-muted-foreground">
            Choose whether one agent answers this number or a Front-Desk agent
            leads and hands off to specialists.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 @[480px]:grid-cols-2">
          <button
            type="button"
            disabled={!canManage}
            onClick={() => setRoutingMode("single")}
            className={cn(
              "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-left transition-colors",
              routingMode === "single"
                ? "border-primary/40 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                : "bg-background hover:bg-foreground/5",
              "disabled:cursor-not-allowed disabled:opacity-60",
            )}
          >
            <User className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="text-xs font-semibold">Single Agent</p>
              <p
                className={cn(
                  "mt-0.5 text-[11px]",
                  routingMode === "single"
                    ? "text-sidebar-accent-foreground/80"
                    : "text-muted-foreground",
                )}
              >
                One dedicated agent replies to every message on this line.
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={!canManage}
            onClick={() => setRoutingMode("team")}
            className={cn(
              "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-left transition-colors",
              routingMode === "team"
                ? "border-primary/40 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                : "bg-background hover:bg-foreground/5",
              "disabled:cursor-not-allowed disabled:opacity-60",
            )}
          >
            <Users className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="text-xs font-semibold">Front-Desk Team</p>
              <p
                className={cn(
                  "mt-0.5 text-[11px]",
                  routingMode === "team"
                    ? "text-sidebar-accent-foreground/80"
                    : "text-muted-foreground",
                )}
              >
                Lead agent answers first; teammates can call specialists by name.
              </p>
            </div>
          </button>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="wa-routing-default-agent" className="text-xs font-medium">
            {routingMode === "team" ? "Default Front-Desk Agent" : "Assigned Agent"}
          </Label>
          <Select
            value={defaultAgentId}
            disabled={!canManage}
            onValueChange={(val) => {
              setDefaultAgentId(val);
              setAllowedAgentIds((prev) => prev.filter((id) => id !== val));
            }}
          >
            <SelectTrigger id="wa-routing-default-agent" className="h-9 max-w-sm text-xs">
              <SelectValue placeholder="Choose an agent" />
            </SelectTrigger>
            <SelectContent>
              {agents.map((a) => (
                <SelectItem key={a._id} value={a._id} className="text-xs">
                  {a.name}
                  {!a.enabled ? " (Paused)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {routingMode === "team" && (
          <div className="space-y-2 border-t pt-4">
            <div>
              <Label className="text-xs font-medium">Allowed Specialists</Label>
              <p className="text-[11px] text-muted-foreground">
                Verified teammates (or anyone in an approved group) can call these
                specialists directly by name.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-1.5 @[480px]:grid-cols-2">
              {agents
                .filter((a) => a._id !== defaultAgentId)
                .map((a) => {
                  const checked = allowedAgentIds.includes(a._id);
                  return (
                    <label
                      key={a._id}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors",
                        checked
                          ? "border-primary/40 bg-sidebar-accent/70 font-medium"
                          : "bg-background hover:bg-foreground/5",
                        !canManage && "cursor-not-allowed opacity-60",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canManage}
                        onChange={() => toggleAllowedAgent(a._id)}
                        className="size-3.5 accent-primary"
                      />
                      <span className="truncate">{a.name}</span>
                      {!a.enabled && (
                        <span className="ml-auto text-[10px] text-muted-foreground">
                          Paused
                        </span>
                      )}
                    </label>
                  );
                })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-start justify-between gap-3 border-t pt-4">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <Label
                htmlFor="wa-interactive-replies-toggle"
                className="cursor-pointer text-xs font-medium"
              >
                Allow GIA to send quick-reply buttons
              </Label>
              {!isMetaChannel && (
                <span className="text-[11px] text-muted-foreground">
                  Available in Official Meta mode
                </span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Lets GIA attach up to 3 tappable buttons on Official Meta Cloud &amp;
              Coexistence lines. Automatically falls back to plain text on QR lines.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span
              className={cn(
                "text-xs",
                interactiveRepliesEnabled
                  ? "font-medium text-emerald-700 dark:text-emerald-400"
                  : "text-muted-foreground",
              )}
            >
              {interactiveRepliesEnabled ? "On" : "Off"}
            </span>
            <Switch
              id="wa-interactive-replies-toggle"
              checked={interactiveRepliesEnabled}
              disabled={!canManage}
              onCheckedChange={setInteractiveRepliesEnabled}
            />
          </div>
        </div>

        {canManage && (
          <div className="flex justify-end border-t pt-4">
            <Button
              type="button"
              size="sm"
              disabled={!routingDirty || savingRouting}
              onClick={() => void handleSaveRouting()}
              className="cursor-pointer gap-1.5"
            >
              {savingRouting && <Spinner className="size-3.5" />}
              <span>Save Routing</span>
            </Button>
          </div>
        )}
      </div>

      {isInternal ? (
        <div className="space-y-4 rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold">Approved WhatsApp Groups</h3>
                {isQr && groups !== undefined && (
                  <Badge variant="outline" className="text-[10px] font-normal">
                    {enabledGroupsCount} enabled
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Only toggled-ON groups are answered. Anyone in an approved group can
                @mention the AI or call an agent by name — sensitive actions stay
                blocked.
              </p>
            </div>
            {isQr && canManage && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={refreshingGroups || channel.status !== "connected"}
                onClick={() => void handleRefreshGroups()}
                className="h-8 shrink-0 cursor-pointer gap-1.5 text-xs"
              >
                <RefreshCw
                  className={cn("size-3.5", refreshingGroups && "animate-spin")}
                />
                <span>Refresh Groups</span>
              </Button>
            )}
          </div>

          {!isQr ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              <Info className="mt-0.5 size-4 shrink-0" />
              <div className="space-y-1">
                <p className="font-medium">
                  Group @mention only works with QR / Linked Device mode
                </p>
                <p className="text-[11px] opacity-90">
                  Official Meta Cloud API does not support regular WhatsApp groups.
                  Switch this line to <strong>QR / Linked Device</strong> under the{" "}
                  <strong>Connection</strong> tab to pick approved team groups.
                </p>
              </div>
            </div>
          ) : channel.status !== "connected" ? (
            <p className="rounded-lg border bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground">
              Connect this line with QR first, then click{" "}
              <strong>Refresh Groups</strong> to pull your WhatsApp groups.
            </p>
          ) : groups === undefined ? (
            <Skeleton className="h-24 w-full" />
          ) : groups.length === 0 ? (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
              No groups synced yet. Make sure this WhatsApp number has joined your
              team group, then click <strong>Refresh Groups</strong>.
            </p>
          ) : (
            <div className="divide-y rounded-lg border">
              {groups.map((grp) => (
                <div
                  key={grp._id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{grp.subject}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {typeof grp.participantCount === "number"
                        ? `${grp.participantCount} member${grp.participantCount === 1 ? "" : "s"}`
                        : "WhatsApp group"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={cn(
                        "text-xs",
                        grp.enabled
                          ? "font-medium text-emerald-700 dark:text-emerald-400"
                          : "text-muted-foreground",
                      )}
                    >
                      {grp.enabled ? "On" : "Off"}
                    </span>
                    <Switch
                      checked={grp.enabled}
                      disabled={!canManage || togglingGroupId === grp._id}
                      onCheckedChange={(checked) =>
                        void handleToggleGroup(grp._id, checked)
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-xl border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            Customer CRM and Standby Backup lines keep group chats separate from
            customer records. To let your staff @mention AI inside WhatsApp groups,
            switch a line&apos;s role to <strong>Internal Team</strong> in the{" "}
            <strong>Connection</strong> tab.
          </p>
        </div>
      )}
    </div>
  );
}
