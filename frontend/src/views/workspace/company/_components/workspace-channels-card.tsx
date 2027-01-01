import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  ChevronRight,
  MessageSquare,
  Plus,
  QrCode,
  Users,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { IntegrationActionCard } from "@/components/integration-action-card.tsx";
import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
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
import { getErrorMessage } from "@/lib/errors.ts";
import { CHANNELS } from "../../agent/_lib/channel-catalog.ts";
import WhatsAppChannelDialog from "../../agent/_components/channels/whatsapp-channel-dialog.tsx";

export default function WorkspaceChannelsCard({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const data = useQuery(api.channels.listWorkspaceChannels, { workspaceId });
  const createChannel = useMutation(api.channels.createWorkspaceWhatsAppChannel);

  const [addOpen, setAddOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("Main Support Hotline");
  const [newMode, setNewMode] = useState<"single" | "team">("team");
  const [newDefaultAgentId, setNewDefaultAgentId] = useState<string>("");
  const [creating, setCreating] = useState(false);
  const [activeChannelId, setActiveChannelId] = useState<Id<"whatsappChannels"> | null>(null);
  const [upcomingOpen, setUpcomingOpen] = useState(false);

  const canManage = data?.myRole === "owner" || data?.myRole === "admin";
  const agents = data?.agents ?? [];
  const agentNameById = new Map(agents.map((a) => [a._id, a.name]));
  const channels = data?.channels ?? [];
  const workspaceChannels = channels.filter((c) => c.scope === "workspace");
  const liveChannels = CHANNELS.filter((c) => c.availability === "live");
  const comingSoonChannels = CHANNELS.filter((c) => c.availability !== "live");

  const defaultFrontDeskId =
    newDefaultAgentId ||
    agents.find((a) => a.systemRole === "gia")?.["_id"] ||
    agents[0]?.["_id"] ||
    "";

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || creating) return;
    setCreating(true);
    try {
      const id = await createChannel({
        workspaceId,
        label: newLabel.trim(),
        routingMode: newMode,
        defaultAgentId: defaultFrontDeskId
          ? (defaultFrontDeskId as Id<"agents">)
          : undefined,
        timezoneOffsetMinutes: -new Date().getTimezoneOffset(),
      });
      setAddOpen(false);
      setNewLabel("Main Support Hotline");
      setActiveChannelId(id);
      toast.success("Company WhatsApp line created — connect with QR anytime.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not create channel"));
    } finally {
      setCreating(false);
    }
  };

  const describeRouting = (ch: (typeof channels)[number]) => {
    const primaryName = ch.defaultAgentId
      ? agentNameById.get(ch.defaultAgentId) ?? "Unassigned"
      : "Unassigned";
    if (ch.routingMode === "team") {
      const specCount = ch.allowedAgentIds.length;
      return specCount > 0
        ? `Team: ${primaryName} + ${specCount} specialist${specCount === 1 ? "" : "s"}`
        : `Front-Desk: ${primaryName}`;
    }
    return `Dedicated: ${primaryName}`;
  };

  return (
    <section className="space-y-4 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <MessageSquare className="size-4 text-primary" />
            Company Channels
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Connect WhatsApp once for your company, then route each line to a specialist or Front-Desk Team.
          </p>
        </div>
        {canManage && (
          <Button
            type="button"
            size="sm"
            onClick={() => setAddOpen(true)}
            className="h-8 shrink-0 cursor-pointer gap-1.5 text-xs"
          >
            <Plus className="size-3.5" />
            <span>Add Company WhatsApp Line</span>
          </Button>
        )}
      </div>

      {data === undefined ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <div className="space-y-4">
          {workspaceChannels.length > 0 ? (
            <div className="space-y-2">
              {workspaceChannels.map((ch) => (
                <button
                  key={ch._id}
                  type="button"
                  onClick={() => setActiveChannelId(ch._id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border bg-background/60 p-3 text-left transition-colors hover:border-primary/50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <IntegrationIcon slug="whatsapp" className="size-8" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">{ch.label}</span>
                        {ch.status === "connected" ? (
                          <Badge className="bg-emerald-600 text-[10px] text-white">
                            Connected
                          </Badge>
                        ) : ch.status === "qr_ready" ? (
                          <Badge variant="secondary" className="gap-1 text-[10px]">
                            <QrCode className="size-2.5" /> Scan QR
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            Disconnected
                          </Badge>
                        )}
                        {!ch.autoReplyEnabled && (
                          <Badge variant="outline" className="text-[10px] text-amber-600 dark:text-amber-400">
                            Paused
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {ch.phoneNumber ? `${ch.phoneNumber} · ` : ""}
                        {describeRouting(ch)}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              ))}
            </div>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {liveChannels.map((c) => (
                <IntegrationActionCard
                  key={c.slug}
                  slug={c.slug}
                  title={c.name}
                  description={c.description}
                  className="bg-background/60"
                  connected={false}
                  actionLabel={canManage ? "Connect" : "Admin"}
                  ariaLabel="Connect WhatsApp Line"
                  onAction={canManage ? () => setAddOpen(true) : undefined}
                />
              ))}
            </div>
          )}

          {/* Upcoming / Coming Soon Channels (Progressive Disclosure) */}
          {comingSoonChannels.length > 0 && (
            <Collapsible
              open={upcomingOpen}
              onOpenChange={setUpcomingOpen}
              className="border-t pt-4"
            >
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-md py-1 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ChevronRight
                      className={`size-3.5 transition-transform ${
                        upcomingOpen ? "rotate-90 text-foreground" : "text-muted-foreground/80"
                      }`}
                    />
                    <span>Upcoming channels ({comingSoonChannels.length})</span>
                  </span>
                  {!upcomingOpen && (
                    <span className="text-[11px] font-normal text-muted-foreground/80">
                      Instagram, Messenger, Telegram &amp; more
                    </span>
                  )}
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-3">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {comingSoonChannels.map((c) => (
                    <div key={c.slug} className="space-y-1">
                      <IntegrationActionCard
                        slug={c.slug}
                        title={c.name}
                        description={c.description}
                        className="bg-muted/30 opacity-60"
                        badge={
                          <Badge variant="outline" className="text-[10px]">
                            Coming Soon
                          </Badge>
                        }
                        disabled
                        actionLabel="Coming Soon"
                      />
                      {c.availability === "tool_only" && (
                        <p className="px-1 text-[11px] text-muted-foreground">
                          App tool available in Integrations
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>
      )}

      {/* Add Company WhatsApp Line Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Company WhatsApp Line</DialogTitle>
            <DialogDescription>
              Name this phone line and choose whether one specialist answers it or your Front-Desk leads.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-channel-label" className="text-xs font-medium">
                Line Name
              </Label>
              <Input
                id="new-channel-label"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="e.g. Main Support Hotline"
                maxLength={60}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Routing Mode</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewMode("single")}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-left text-xs ${
                    newMode === "single"
                      ? "border-primary bg-primary/10 font-medium"
                      : "hover:border-primary/40"
                  }`}
                >
                  <User className="size-3.5 text-primary" />
                  Single Agent
                </button>
                <button
                  type="button"
                  onClick={() => setNewMode("team")}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-left text-xs ${
                    newMode === "team"
                      ? "border-primary bg-primary/10 font-medium"
                      : "hover:border-primary/40"
                  }`}
                >
                  <Users className="size-3.5 text-primary" />
                  Team / Front-Desk
                </button>
              </div>
            </div>

            {agents.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="new-channel-agent" className="text-xs font-medium">
                  {newMode === "team" ? "Default Front-Desk Agent" : "Assigned Agent"}
                </Label>
                <Select value={defaultFrontDeskId} onValueChange={setNewDefaultAgentId}>
                  <SelectTrigger id="new-channel-agent" className="h-8 text-xs">
                    <SelectValue placeholder="Choose agent" />
                  </SelectTrigger>
                  <SelectContent>
                    {agents.map((a) => (
                      <SelectItem key={a._id} value={a._id} className="text-xs">
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddOpen(false)}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!newLabel.trim() || creating}
                className="cursor-pointer"
              >
                {creating && <Spinner className="size-3.5" />}
                Create &amp; Pair QR
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {activeChannelId && (
        <WhatsAppChannelDialog
          channelId={activeChannelId}
          workspaceId={workspaceId}
          canManage={canManage}
          open={Boolean(activeChannelId)}
          onClose={() => setActiveChannelId(null)}
          onDeleted={() => setActiveChannelId(null)}
        />
      )}
    </section>
  );
}
