import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { LifeBuoy, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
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
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  TICKET_CATEGORY_META,
  TICKET_PRIORITY_META,
  TICKET_STAGES,
  type TicketCategory,
  type TicketPriority,
  type TicketSource,
  type TicketStage,
} from "./ticket-shared-ui.tsx";

export default function CreateTicketDialog({
  workspaceId,
  open,
  onOpenChange,
  defaultContactId,
  defaultConversationId,
  defaultTitle,
  defaultDescription,
  defaultStage,
  defaultSource = "manual",
  lockContact = false,
  onCreated,
}: {
  workspaceId: Id<"workspaces">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultContactId?: Id<"crmContacts"> | null;
  defaultConversationId?: Id<"crmConversations"> | null;
  defaultTitle?: string;
  defaultDescription?: string;
  defaultStage?: TicketStage;
  defaultSource?: TicketSource;
  lockContact?: boolean;
  onCreated?: (ticketId: Id<"crmTickets">, ticketNumber: string) => void;
}) {
  const contacts = useQuery(
    api.crm.listContacts,
    open ? { workspaceId } : "skip",
  );
  const membersData = useQuery(
    api.members.list,
    open ? { workspaceId } : "skip",
  );
  const createTicket = useMutation(api.crm_tickets.createTicket);

  const [contactId, setContactId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [stage, setStage] = useState<TicketStage>("new");
  const [priority, setPriority] = useState<TicketPriority>("medium");
  const [category, setCategory] = useState<TicketCategory>("general");
  const [assignedTo, setAssignedTo] = useState<string>("unassigned");
  const [requiresHumanReview, setRequiresHumanReview] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setContactId(defaultContactId ? String(defaultContactId) : "");
    setTitle(defaultTitle ?? "");
    setDescription(defaultDescription ?? "");
    const nextStage = defaultStage ?? "new";
    setStage(nextStage);
    setPriority(nextStage === "escalated_human" ? "high" : "medium");
    setCategory("general");
    setAssignedTo("unassigned");
    setRequiresHumanReview(nextStage === "escalated_human");
  }, [
    open,
    defaultContactId,
    defaultTitle,
    defaultDescription,
    defaultStage,
  ]);

  const sortedContacts = useMemo(
    () =>
      (contacts ?? []).slice().sort((a, b) => a.name.localeCompare(b.name)),
    [contacts],
  );

  const handleCategoryChange = (val: TicketCategory) => {
    setCategory(val);
    if (val === "billing_refund") {
      setRequiresHumanReview(true);
      if (stage === "new") setStage("escalated_human");
      if (priority === "medium" || priority === "low") setPriority("high");
    }
  };

  const handleSubmit = async () => {
    const resolvedContactId = defaultContactId
      ? defaultContactId
      : (contactId as Id<"crmContacts"> | "");
    if (!resolvedContactId) {
      toast.error("Please select a customer contact");
      return;
    }
    if (title.trim().length < 2) {
      toast.error("Please enter a short summary of the issue");
      return;
    }
    setSaving(true);
    try {
      const res = await createTicket({
        workspaceId,
        contactId: resolvedContactId as Id<"crmContacts">,
        ...(defaultConversationId
          ? { conversationId: defaultConversationId }
          : {}),
        title: title.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        stage,
        priority,
        category,
        ...(assignedTo !== "unassigned"
          ? { assignedTo: assignedTo as Id<"users"> }
          : {}),
        source: defaultSource,
        requiresHumanReview,
      });
      toast.success(`Created ticket ${res.ticketNumber}`);
      onOpenChange(false);
      onCreated?.(res.ticketId, res.ticketNumber);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not create support ticket"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LifeBuoy className="size-4 text-primary" />
            <span>Create Support Ticket</span>
          </DialogTitle>
          <DialogDescription>
            Log a customer issue linked to their CRM profile without changing
            their sales stage.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="ticket-contact">Customer</Label>
            <Select
              value={contactId}
              onValueChange={setContactId}
              disabled={lockContact}
            >
              <SelectTrigger id="ticket-contact">
                <SelectValue placeholder="Choose customer contact..." />
              </SelectTrigger>
              <SelectContent>
                {sortedContacts.map((c) => (
                  <SelectItem key={c._id} value={c._id}>
                    {c.name}
                    {c.phone ? ` · ${c.phone}` : ""}
                    {c.company ? ` (${c.company})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ticket-title">Issue Summary</Label>
            <Input
              id="ticket-title"
              placeholder="e.g. Refund requested on duplicate invoice #408"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select
                value={category}
                onValueChange={(v) => handleCategoryChange(v as TicketCategory)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(TICKET_CATEGORY_META) as TicketCategory[]).map(
                    (k) => (
                      <SelectItem key={k} value={k}>
                        {TICKET_CATEGORY_META[k].label}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Priority &amp; Due Time</Label>
              <Select
                value={priority}
                onValueChange={(v) => setPriority(v as TicketPriority)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(TICKET_PRIORITY_META) as TicketPriority[]).map(
                    (k) => (
                      <SelectItem key={k} value={k}>
                        {TICKET_PRIORITY_META[k].label} (
                        {TICKET_PRIORITY_META[k].slaLabel})
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Stage</Label>
              <Select
                value={stage}
                onValueChange={(v) => setStage(v as TicketStage)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TICKET_STAGES.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Assign CS Rep</Label>
              <Select value={assignedTo} onValueChange={setAssignedTo}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {(membersData?.members ?? []).map((m) => (
                    <SelectItem key={m.userId} value={m.userId}>
                      {m.name || m.email || "Team Member"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ticket-desc">Details / Customer Context</Label>
            <Textarea
              id="ticket-desc"
              rows={3}
              placeholder="Paste order reference, customer message, or troubleshooting notes..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs">
            <Checkbox
              checked={requiresHumanReview}
              onCheckedChange={(v) => setRequiresHumanReview(Boolean(v))}
              className="mt-0.5"
            />
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                <ShieldAlert className="size-3.5 text-amber-600 dark:text-amber-400" />
                <span>Require human review before closing</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Recommended for refunds, billing adjustments, and complaints.
              </p>
            </div>
          </label>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={saving}
            className="cursor-pointer gap-1.5"
          >
            {saving && <Spinner className="size-3.5" />}
            <span>Create Ticket</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
