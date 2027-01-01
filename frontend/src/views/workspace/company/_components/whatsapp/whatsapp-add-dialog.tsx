import { useState } from "react";
import { useMutation } from "convex/react";
import { Shield, Sparkles, User, Users } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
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
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import {
  CHANNEL_ROLE_OPTIONS,
  type ChannelRole,
  type WorkspaceAgentItem,
} from "./whatsapp-shared.ts";

type WhatsappAddDialogProps = {
  workspaceId: Id<"workspaces">;
  agents: WorkspaceAgentItem[];
  usedCount: number;
  maxChannels: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (channelId: Id<"whatsappChannels">) => void;
};

export default function WhatsappAddDialog({
  workspaceId,
  agents,
  usedCount,
  maxChannels,
  open,
  onOpenChange,
  onCreated,
}: WhatsappAddDialogProps) {
  const createChannel = useMutation(api.channels.createWorkspaceWhatsAppChannel);

  const [label, setLabel] = useState("");
  const [role, setRole] = useState<ChannelRole>("crm");
  const [department, setDepartment] = useState("");
  const [routingMode, setRoutingMode] = useState<"single" | "team">("team");
  const [defaultAgentId, setDefaultAgentId] = useState("");
  const [creating, setCreating] = useState(false);

  const atLimit = usedCount >= maxChannels;
  const resolvedAgentId =
    defaultAgentId ||
    agents.find((a) => a.systemRole === "gia")?._id ||
    agents[0]?._id ||
    "";

  const resetForm = () => {
    setLabel("");
    setRole("crm");
    setDepartment("");
    setRoutingMode("team");
    setDefaultAgentId("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || creating || atLimit) return;
    setCreating(true);
    try {
      const id = await createChannel({
        workspaceId,
        label: label.trim(),
        channelRole: role,
        department: department.trim() || undefined,
        routingMode,
        defaultAgentId: resolvedAgentId
          ? (resolvedAgentId as Id<"agents">)
          : undefined,
        timezoneOffsetMinutes: -new Date().getTimezoneOffset(),
      });
      toast.success(
        role === "internal"
          ? "Internal Team line created — connect it with QR to pick approved groups."
          : role === "backup"
            ? "Standby Backup line created — connect anytime so it's ready."
            : "Customer CRM line created — connect it with QR or Meta Cloud API.",
      );
      resetForm();
      onOpenChange(false);
      onCreated(id);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not add WhatsApp number"));
    } finally {
      setCreating(false);
    }
  };

  const roleIcon = (value: ChannelRole) => {
    if (value === "crm") return <Sparkles className="size-4 text-emerald-500" />;
    if (value === "backup") return <Shield className="size-4 text-amber-500" />;
    return <Users className="size-4 text-violet-500" />;
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!creating) {
          onOpenChange(next);
          if (!next) resetForm();
        }
      }}
    >
      <DialogContent className="max-w-lg bg-background">
        <DialogHeader>
          <DialogTitle>Add WhatsApp Number</DialogTitle>
          <DialogDescription>
            Choose a clear role and optional department label. You can connect up
            to {maxChannels} company numbers ({usedCount} of {maxChannels} used).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="wa-add-label" className="text-xs font-medium">
              Line Name
            </Label>
            <Input
              id="wa-add-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={
                role === "internal"
                  ? "e.g. Internal Team Hub"
                  : role === "backup"
                    ? "e.g. Standby Backup Number"
                    : "e.g. Main Sales Hotline"
              }
              maxLength={60}
              disabled={creating || atLimit}
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium">What is this number for?</Label>
            <div className="space-y-2">
              {CHANNEL_ROLE_OPTIONS.map((opt) => {
                const selected = role === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={creating || atLimit}
                    onClick={() => setRole(opt.value)}
                    className={cn(
                      "flex w-full cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                      selected
                        ? "border-primary/40 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                        : "bg-background hover:bg-foreground/5",
                      "disabled:cursor-not-allowed disabled:opacity-60",
                    )}
                  >
                    <span className="mt-0.5 shrink-0">{roleIcon(opt.value)}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">{opt.label}</p>
                      <p
                        className={cn(
                          "mt-0.5 text-[11px]",
                          selected
                            ? "text-sidebar-accent-foreground/80"
                            : "text-muted-foreground",
                        )}
                      >
                        {opt.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="wa-add-department" className="text-xs font-medium">
                Department (Optional)
              </Label>
              <Input
                id="wa-add-department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Sales, Support, Ops"
                maxLength={40}
                disabled={creating || atLimit}
              />
            </div>

            {agents.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="wa-add-agent" className="text-xs font-medium">
                  {routingMode === "team" ? "Front-Desk Lead" : "Assigned Agent"}
                </Label>
                <Select
                  value={resolvedAgentId}
                  onValueChange={setDefaultAgentId}
                  disabled={creating || atLimit}
                >
                  <SelectTrigger id="wa-add-agent" className="h-9 text-xs">
                    <SelectValue placeholder="Choose agent" />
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
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Who answers?</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={creating || atLimit}
                onClick={() => setRoutingMode("team")}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors",
                  routingMode === "team"
                    ? "border-primary/40 bg-sidebar-accent font-medium text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                    : "hover:bg-foreground/5",
                )}
              >
                <Users className="size-3.5 shrink-0" />
                <span>Front-Desk Team</span>
              </button>
              <button
                type="button"
                disabled={creating || atLimit}
                onClick={() => setRoutingMode("single")}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors",
                  routingMode === "single"
                    ? "border-primary/40 bg-sidebar-accent font-medium text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                    : "hover:bg-foreground/5",
                )}
              >
                <User className="size-3.5 shrink-0" />
                <span>Single Agent</span>
              </button>
            </div>
          </div>

          {atLimit && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              Maximum {maxChannels} numbers reached. Remove an unused line before
              adding another.
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={creating}
              onClick={() => onOpenChange(false)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!label.trim() || creating || atLimit}
              className="cursor-pointer gap-1.5"
            >
              {creating && <Spinner className="size-3.5" />}
              <span>Add Number</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
