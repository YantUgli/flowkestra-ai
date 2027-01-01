import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { ContactAvatar } from "./crm-shared-ui.tsx";
import {
  TICKET_CATEGORY_META,
  TICKET_PRIORITY_META,
  TicketSlaBadge,
  TicketSourceChip,
  TicketStagePill,
  type TicketCategory,
  type TicketPriority,
  type TicketStage,
} from "./ticket-shared-ui.tsx";

export default function TicketDetailDrawer({
  workspaceId,
  ticketId,
  onClose,
  onOpenChat,
  onOpenContact360,
  onAskCopilot,
  onRequestResolve,
}: {
  workspaceId: Id<"workspaces">;
  ticketId: Id<"crmTickets"> | null;
  onClose: () => void;
  onOpenChat: (contactId: Id<"crmContacts">) => void;
  onOpenContact360?: (contactId: Id<"crmContacts">) => void;
  onAskCopilot?: (prompt: string) => void;
  onRequestResolve?: (ticket: {
    _id: Id<"crmTickets">;
    ticketNumber: string;
    title: string;
    contactName: string;
    conversationId?: Id<"crmConversations">;
  }) => void;
}) {
  const data = useQuery(
    api.crm_tickets.getTicket,
    ticketId ? { workspaceId, ticketId } : "skip",
  );
  const membersData = useQuery(
    api.members.list,
    ticketId ? { workspaceId } : "skip",
  );

  const updateTicket = useMutation(api.crm_tickets.updateTicket);
  const moveTicketStage = useMutation(api.crm_tickets.moveTicketStage);
  const approveHumanReview = useMutation(api.crm_tickets.approveHumanReview);
  const deleteTicket = useMutation(api.crm_tickets.deleteTicket);

  const [titleDraft, setTitleDraft] = useState("");
  const [descDraft, setDescDraft] = useState("");
  const [resolutionDraft, setResolutionDraft] = useState("");
  const [approving, setApproving] = useState(false);
  const [savingText, setSavingText] = useState(false);

  const lastTicketIdRef = useRef<string | null>(null);
  useEffect(() => {
    const t = data?.ticket;
    if (!t) return;
    if (lastTicketIdRef.current !== t._id) {
      lastTicketIdRef.current = t._id;
      setTitleDraft(t.title);
      setDescDraft(t.description ?? "");
      setResolutionDraft(t.resolutionSummary ?? "");
    }
  }, [data?.ticket]);

  useEffect(() => {
    if (!ticketId) lastTicketIdRef.current = null;
  }, [ticketId]);

  const ticket = data?.ticket;
  const contact = data?.contact;
  const conversation = data?.conversation;
  const recentMessages = data?.recentMessages ?? [];

  const handleSaveDetails = async () => {
    if (!ticket) return;
    if (titleDraft.trim().length < 2) {
      toast.error("Ticket title is too short");
      return;
    }
    setSavingText(true);
    try {
      await updateTicket({
        workspaceId,
        ticketId: ticket._id,
        title: titleDraft.trim(),
        description: descDraft,
        resolutionSummary: resolutionDraft,
      });
      toast.success("Ticket details saved");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update ticket"));
    } finally {
      setSavingText(false);
    }
  };

  const handleStageChange = async (nextStage: TicketStage) => {
    if (!ticket) return;
    if (nextStage === "resolved" && onRequestResolve) {
      onRequestResolve({
        _id: ticket._id,
        ticketNumber: ticket.ticketNumber,
        title: ticket.title,
        contactName: contact?.name ?? "Customer",
        conversationId: conversation?._id,
      });
      return;
    }
    try {
      await moveTicketStage({
        workspaceId,
        ticketId: ticket._id,
        stage: nextStage,
      });
      toast.success(`Moved ${ticket.ticketNumber}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not move ticket"));
    }
  };

  const handleApproveReview = async () => {
    if (!ticket) return;
    setApproving(true);
    try {
      await approveHumanReview({
        workspaceId,
        ticketId: ticket._id,
      });
      toast.success(`Human review approved for ${ticket.ticketNumber}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not approve review"));
    } finally {
      setApproving(false);
    }
  };

  const handleDelete = async () => {
    if (!ticket) return;
    try {
      await deleteTicket({ workspaceId, ticketId: ticket._id });
      toast.success(`Deleted ${ticket.ticketNumber}`);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete ticket"));
    }
  };

  return (
    <Sheet open={Boolean(ticketId)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
      >
        <SheetTitle className="sr-only">
          {ticket ? `${ticket.ticketNumber} · ${ticket.title}` : "Support Ticket"}
        </SheetTitle>
        <SheetDescription className="sr-only">
          Support ticket details, SLA status, and customer context.
        </SheetDescription>

        {!data || !ticket ? (
          <div className="flex flex-1 items-center justify-center">
            <Spinner className="size-6" />
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="space-y-3 border-b bg-muted/20 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-xs">
                    {ticket.ticketNumber}
                  </Badge>
                  <TicketSlaBadge
                    slaDueAt={ticket.slaDueAt}
                    resolvedAt={ticket.resolvedAt}
                  />
                  <TicketSourceChip
                    source={ticket.source}
                    createdByAi={ticket.createdByAi}
                  />
                </div>
                {ticket.stage !== "resolved" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 cursor-pointer gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                    onClick={() => void handleStageChange("resolved")}
                  >
                    <CheckCircle2 className="size-3.5" />
                    <span>Resolve Ticket</span>
                  </Button>
                )}
              </div>

              <div className="space-y-1.5">
                <Input
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="h-8 border-transparent bg-transparent px-1.5 text-sm font-semibold hover:border-border focus-visible:border-input focus-visible:bg-background"
                />
              </div>

              {/* Quick selectors */}
              <div className="flex flex-wrap items-center gap-2">
                <TicketStagePill
                  stage={ticket.stage}
                  onChangeStage={handleStageChange}
                />

                <Select
                  value={ticket.priority}
                  onValueChange={(v) =>
                    void updateTicket({
                      workspaceId,
                      ticketId: ticket._id,
                      priority: v as TicketPriority,
                    })
                  }
                >
                  <SelectTrigger size="sm" className="h-7 w-auto gap-1 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(TICKET_PRIORITY_META) as TicketPriority[]).map(
                      (p) => (
                        <SelectItem key={p} value={p}>
                          {TICKET_PRIORITY_META[p].label}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>

                <Select
                  value={ticket.category}
                  onValueChange={(v) =>
                    void updateTicket({
                      workspaceId,
                      ticketId: ticket._id,
                      category: v as TicketCategory,
                    })
                  }
                >
                  <SelectTrigger size="sm" className="h-7 w-auto gap-1 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(TICKET_CATEGORY_META) as TicketCategory[]).map(
                      (c) => (
                        <SelectItem key={c} value={c}>
                          {TICKET_CATEGORY_META[c].label}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>

                <Select
                  value={ticket.assignedTo ? String(ticket.assignedTo) : "unassigned"}
                  onValueChange={(v) =>
                    void updateTicket({
                      workspaceId,
                      ticketId: ticket._id,
                      ...(v === "unassigned"
                        ? { clearAssignedTo: true }
                        : { assignedTo: v as Id<"users"> }),
                    })
                  }
                >
                  <SelectTrigger size="sm" className="h-7 w-auto gap-1 text-xs">
                    <User className="size-3 text-muted-foreground" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {(membersData?.members ?? []).map((m) => (
                      <SelectItem key={m.userId} value={m.userId}>
                        {m.name || m.email || "Member"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* Human Review Gate Banner */}
              {ticket.requiresHumanReview && ticket.stage !== "resolved" && (
                <div className="flex flex-col gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                      <ShieldAlert className="size-4" />
                      <span>Human Review Required (AI Paused)</span>
                    </div>
                    <p className="text-xs text-amber-800/90 dark:text-amber-200/90">
                      {ticket.reviewReason ??
                        "Escalation or refund request flagged for manual approval."}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={approving}
                    onClick={() => void handleApproveReview()}
                    className="shrink-0 cursor-pointer gap-1.5 bg-amber-600 text-white hover:bg-amber-700"
                  >
                    {approving ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <ShieldCheck className="size-3.5" />
                    )}
                    <span>Approve &amp; Clear Review</span>
                  </Button>
                </div>
              )}

              {/* Customer Card */}
              {contact && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ContactAvatar
                      name={contact.name}
                      source={contact.source}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {contact.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[contact.phone, contact.company]
                          .filter(Boolean)
                          .join(" · ") || "No phone/company"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {onOpenContact360 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 cursor-pointer gap-1 text-xs"
                        onClick={() => {
                          onClose();
                          onOpenContact360(contact._id);
                        }}
                      >
                        <ExternalLink className="size-3" />
                        <span>Contact 360°</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-7 cursor-pointer gap-1 text-xs"
                      onClick={() => {
                        onClose();
                        onOpenChat(contact._id);
                      }}
                    >
                      <MessageSquare className="size-3" />
                      <span>Open Chat</span>
                    </Button>
                  </div>
                </div>
              )}

              {/* Description & Resolution */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    Issue Description &amp; Notes
                  </Label>
                  <Textarea
                    rows={4}
                    value={descDraft}
                    onChange={(e) => setDescDraft(e.target.value)}
                    placeholder="Add context, order number, or investigation steps..."
                    className="text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    Resolution Summary
                  </Label>
                  <Textarea
                    rows={2}
                    value={resolutionDraft}
                    onChange={(e) => setResolutionDraft(e.target.value)}
                    placeholder="Record how this issue was solved..."
                    className="text-xs"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  {onAskCopilot && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="cursor-pointer gap-1.5 text-xs"
                      onClick={() => {
                        onAskCopilot(
                          `Review support ticket ${ticket.ticketNumber} ("${ticket.title}") for ${contact?.name ?? "customer"} (category: ${ticket.category}, priority: ${ticket.priority}) and draft a polite, helpful WhatsApp resolution reply for my approval.`,
                        );
                      }}
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      <span>Ask AI Co-Pilot to Draft Resolution</span>
                    </Button>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={savingText}
                    onClick={() => void handleSaveDetails()}
                    className="ml-auto cursor-pointer gap-1.5 text-xs"
                  >
                    {savingText && <Spinner className="size-3" />}
                    <span>Save Details</span>
                  </Button>
                </div>
              </div>

              {/* Conversation Peek */}
              {recentMessages.length > 0 && (
                <div className="space-y-2 border-t pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      Recent Conversation Peek
                    </span>
                    {contact && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenChat(contact._id);
                        }}
                        className="cursor-pointer text-[11px] font-medium text-primary hover:underline"
                      >
                        Reply in Inbox →
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5 rounded-lg border bg-muted/20 p-2.5">
                    {recentMessages.slice(-6).map((m) => {
                      const isInbound = m.direction === "inbound";
                      const isWhisper = m.direction === "whisper";
                      return (
                        <div
                          key={m._id}
                          className={`rounded-md px-2.5 py-1.5 text-xs ${
                            isWhisper
                              ? "border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-100"
                              : isInbound
                                ? "bg-background"
                                : "bg-primary/10 text-foreground"
                          }`}
                        >
                          <span className="mr-1.5 font-semibold">
                            {isWhisper
                              ? "Internal Note"
                              : isInbound
                                ? contact?.name ?? "Customer"
                                : m.senderName ?? "Team"}
                            :
                          </span>
                          <span className="whitespace-pre-wrap">
                            {m.content}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t bg-muted/10 px-5 py-3">
              <ConfirmDeleteButton
                title={`Delete ${ticket.ticketNumber}?`}
                description="This removes the support ticket permanently. The customer's CRM contact and chat history will stay intact."
                confirmLabel="Delete Ticket"
                onConfirm={handleDelete}
                size="sm"
                variant="ghost"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              />
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
