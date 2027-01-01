import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { Forward, Plus, Star, Zap } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export function QuickRepliesDialog({
  workspaceId,
  open,
  onClose,
}: {
  workspaceId: Id<"workspaces">;
  open: boolean;
  onClose: () => void;
}) {
  const quickReplies = useQuery(
    api.crm_inbox_plus.listQuickReplies,
    open ? { workspaceId } : "skip",
  );
  const upsertQuickReply = useMutation(api.crm_inbox_plus.upsertQuickReply);
  const deleteQuickReply = useMutation(api.crm_inbox_plus.deleteQuickReply);

  const [shortcut, setShortcut] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shortcut.trim() || !title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      await upsertQuickReply({
        workspaceId,
        shortcut: shortcut.trim(),
        title: title.trim(),
        body: body.trim(),
      });
      setShortcut("");
      setTitle("");
      setBody("");
      toast.success("Quick reply saved");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save quick reply"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto bg-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="size-4 text-primary" />
            <span>Quick Replies (Type / in chat)</span>
          </DialogTitle>
          <DialogDescription>
            Save reusable snippets like /thanks, /price, or /location and insert them in 1 second.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-2.5 rounded-lg border p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">Shortcut</Label>
              <Input
                placeholder="/thanks"
                value={shortcut}
                onChange={(e) => setShortcut(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Title</Label>
              <Input
                placeholder="Thank you note"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Message</Label>
            <Textarea
              rows={2}
              placeholder="Thank you for reaching out! How can we help today?"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="text-xs"
            />
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={saving || !shortcut.trim() || !title.trim() || !body.trim()}
            className="cursor-pointer gap-1.5"
          >
            <Plus className="size-3.5" />
            {saving ? "Saving..." : "Add Quick Reply"}
          </Button>
        </form>

        <div className="space-y-2">
          {(quickReplies ?? []).length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No quick replies yet. Add your first snippet above.
            </p>
          ) : (
            (quickReplies ?? []).map((qr) => (
              <div
                key={qr._id}
                className="flex items-start justify-between gap-2 rounded-lg border p-2.5 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="secondary" className="font-mono text-[10px]">
                      /{qr.shortcut}
                    </Badge>
                    <span className="font-semibold">{qr.title}</span>
                  </div>
                  <p className="line-clamp-2 text-muted-foreground">{qr.body}</p>
                </div>
                <ConfirmDeleteButton
                  itemName={`/${qr.shortcut}`}
                  itemType="quick reply"
                  size="icon"
                  variant="ghost"
                  className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-destructive"
                  onConfirm={async () => {
                    await deleteQuickReply({ quickReplyId: qr._id, workspaceId });
                    toast.success("Quick reply deleted");
                  }}
                />
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function StarredMessagesDialog({
  workspaceId,
  open,
  onClose,
  onJumpToConversation,
}: {
  workspaceId: Id<"workspaces">;
  open: boolean;
  onClose: () => void;
  onJumpToConversation: (convId: Id<"crmConversations">) => void;
}) {
  const starred = useQuery(
    api.crm_inbox_plus.listStarredMessages,
    open ? { workspaceId } : "skip",
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[80vh] max-w-lg overflow-y-auto bg-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Star className="size-4 text-amber-500" />
            <span>Starred Messages</span>
          </DialogTitle>
          <DialogDescription>
            Important customer messages bookmarked by your team.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {(starred ?? []).length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No starred messages yet. Hover over any message bubble and click the Star icon.
            </p>
          ) : (
            (starred ?? []).map((m) => (
              <button
                key={m._id}
                type="button"
                onClick={() => {
                  onJumpToConversation(m.conversationId);
                  onClose();
                }}
                className="w-full cursor-pointer rounded-lg border p-3 text-left text-xs transition-colors hover:border-primary/40"
              >
                <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {m.senderName ?? (m.direction === "inbound" ? "Customer" : "Team")}
                  </span>
                  <span>{new Date(m.createdAt).toLocaleString()}</span>
                </div>
                <p className="line-clamp-3 whitespace-pre-wrap">{m.content}</p>
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ForwardMessageDialog({
  workspaceId,
  sourceMessageId,
  conversations,
  onClose,
}: {
  workspaceId: Id<"workspaces">;
  sourceMessageId: Id<"crmMessages"> | null;
  conversations: Array<{
    _id: Id<"crmConversations">;
    externalJid: string;
    contact: { name: string } | null;
  }>;
  onClose: () => void;
}) {
  const forwardMessage = useMutation(api.crm_inbox_plus.forwardMessageToConversation);
  const updateForwardedDelivery = useMutation(
    api.crm_inbox_plus.updateForwardedMessageDelivery,
  );
  const sendViaGateway = useAction(api.channels.sendViaGateway);
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <Dialog
      open={Boolean(sourceMessageId)}
      onOpenChange={(o) => !o && !busyId && onClose()}
    >
      <DialogContent className="max-h-[75vh] max-w-md overflow-y-auto bg-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Forward className="size-4 text-primary" />
            <span>Forward Message</span>
          </DialogTitle>
          <DialogDescription>
            Choose a conversation to forward this message into.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          {conversations.map((c) => {
            const recipientLabel = c.contact?.name ?? c.externalJid;
            return (
            <button
              key={c._id}
              type="button"
              disabled={busyId !== null}
              onClick={async () => {
                if (!sourceMessageId) return;
                setBusyId(c._id);
                try {
                  const forwarded = await forwardMessage({
                    sourceMessageId,
                    targetConversationId: c._id,
                    workspaceId,
                  });

                  if (forwarded.isDemo) {
                    await updateForwardedDelivery({
                      workspaceId,
                      messageId: forwarded.messageId,
                      deliveryStatus: "sent",
                    });
                    toast.success(`Forwarded to ${recipientLabel} (demo)`);
                    onClose();
                    return;
                  }

                  const targetPhone = forwarded.phone || forwarded.externalJid;
                  if (!forwarded.channelId || !targetPhone) {
                    const reason =
                      "No WhatsApp channel or phone number is linked to this conversation.";
                    await updateForwardedDelivery({
                      workspaceId,
                      messageId: forwarded.messageId,
                      deliveryStatus: "failed",
                      deliveryError: reason,
                    });
                    toast.error(
                      `Saved in CRM, but WhatsApp delivery failed: ${reason}`,
                    );
                    onClose();
                    return;
                  }

                  try {
                    const gatewayRes = await sendViaGateway({
                      channelId: forwarded.channelId,
                      workspaceId,
                      ...(forwarded.agentId ? { agentId: forwarded.agentId } : {}),
                      phone: targetPhone,
                      text: forwarded.content,
                    });

                    if (!gatewayRes.ok) {
                      const reason =
                        gatewayRes.error || "WhatsApp Gateway returned an error.";
                      await updateForwardedDelivery({
                        workspaceId,
                        messageId: forwarded.messageId,
                        deliveryStatus: "failed",
                        deliveryError: reason,
                      });
                      toast.error(
                        `Saved in CRM, but WhatsApp delivery failed: ${reason}`,
                      );
                      onClose();
                      return;
                    }

                    await updateForwardedDelivery({
                      workspaceId,
                      messageId: forwarded.messageId,
                      deliveryStatus: "sent",
                      ...(typeof gatewayRes.messageId === "string" && gatewayRes.messageId
                        ? { externalMessageId: gatewayRes.messageId }
                        : {}),
                    });
                    toast.success(`Forwarded to ${recipientLabel}`);
                    onClose();
                  } catch (gatewayErr) {
                    const reason = getErrorMessage(
                      gatewayErr,
                      "WhatsApp Gateway is offline — could not deliver message.",
                    );
                    await updateForwardedDelivery({
                      workspaceId,
                      messageId: forwarded.messageId,
                      deliveryStatus: "failed",
                      deliveryError: reason,
                    }).catch(() => {});
                    toast.error(
                      `Saved in CRM, but WhatsApp delivery failed: ${reason}`,
                    );
                    onClose();
                  }
                } catch (err) {
                  toast.error(getErrorMessage(err, "Could not forward message"));
                } finally {
                  setBusyId(null);
                }
              }}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left text-xs hover:border-primary/40 disabled:opacity-60"
            >
              <span className="truncate font-medium">{recipientLabel}</span>
              <span className="text-[11px] text-primary">
                {busyId === c._id ? "Sending..." : "Forward"}
              </span>
            </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
