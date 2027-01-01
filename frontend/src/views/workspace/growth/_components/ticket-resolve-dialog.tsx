import { useEffect, useMemo, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { CheckCircle2, Send } from "lucide-react";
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
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export type ResolveTicketTarget = {
  _id: Id<"crmTickets">;
  ticketNumber: string;
  title: string;
  contactName: string;
  conversationId?: Id<"crmConversations">;
};

export default function TicketResolveDialog({
  workspaceId,
  target,
  onClose,
  onResolved,
}: {
  workspaceId: Id<"workspaces">;
  target: ResolveTicketTarget | null;
  onClose: () => void;
  onResolved?: () => void;
}) {
  const ticketData = useQuery(
    api.crm_tickets.getTicket,
    target ? { workspaceId, ticketId: target._id } : "skip",
  );
  const channelsData = useQuery(
    api.channels.listWorkspaceChannels,
    target ? { workspaceId } : "skip",
  );
  const moveTicketStage = useMutation(api.crm_tickets.moveTicketStage);
  const sendHumanReply = useMutation(api.crm.sendHumanReply);
  const sendViaGateway = useAction(api.channels.sendViaGateway);

  const [resolutionSummary, setResolutionSummary] = useState("");
  const [wrapUpMessage, setWrapUpMessage] = useState("");
  const [busyMode, setBusyMode] = useState<"silent" | "whatsapp" | null>(null);

  useEffect(() => {
    if (!target) return;
    setResolutionSummary("");
    const firstName = target.contactName.trim().split(/\s+/)[0] || "there";
    setWrapUpMessage(
      `Hi ${firstName}, good news — your support request (${target.ticketNumber}) has been resolved. Please let us know if you need any further help!`,
    );
  }, [target]);

  const channelMap = useMemo(() => {
    const map = new Map<
      Id<"whatsappChannels">,
      NonNullable<typeof channelsData>["channels"][number]
    >();
    for (const ch of channelsData?.channels ?? []) {
      map.set(ch._id, ch);
    }
    return map;
  }, [channelsData]);

  const activeConversation = ticketData?.conversation ?? null;
  const activeContact = ticketData?.contact ?? null;
  const canSendChat = Boolean(activeConversation?._id);

  const handleResolve = async (sendFollowUp: boolean) => {
    if (!target) return;
    setBusyMode(sendFollowUp ? "whatsapp" : "silent");
    try {
      await moveTicketStage({
        workspaceId,
        ticketId: target._id,
        stage: "resolved",
        ...(resolutionSummary.trim()
          ? { resolutionSummary: resolutionSummary.trim() }
          : {}),
      });

      if (sendFollowUp && activeConversation && wrapUpMessage.trim()) {
        const text = wrapUpMessage.trim();
        let gatewayNotice: string | null = null;
        let externalMessageId: string | undefined;
        let deliveryStatus: "sent" | "failed" | undefined;
        const linkedChannel = channelMap.get(activeConversation.channelId);
        const targetPhone =
          activeContact?.phone || activeConversation.externalJid || "";

        if (activeConversation.channelId && targetPhone && !linkedChannel?.isDemo) {
          try {
            const res = await sendViaGateway({
              channelId: activeConversation.channelId,
              workspaceId,
              ...(linkedChannel?.agentId
                ? { agentId: linkedChannel.agentId }
                : {}),
              phone: targetPhone,
              text,
            });
            if (!res.ok) {
              gatewayNotice =
                res.error ||
                "WhatsApp Gateway returned an error — wrap-up saved in CRM only.";
              deliveryStatus = "failed";
            } else {
              if (typeof res.messageId === "string" && res.messageId) {
                externalMessageId = res.messageId;
              }
              deliveryStatus = "sent";
            }
          } catch (err) {
            gatewayNotice = getErrorMessage(
              err,
              "WhatsApp Gateway offline — wrap-up saved in CRM only.",
            );
            deliveryStatus = "failed";
          }
        }

        await sendHumanReply({
          conversationId: activeConversation._id,
          content: text,
          workspaceId,
          ...(externalMessageId ? { externalMessageId } : {}),
          ...(deliveryStatus ? { deliveryStatus } : {}),
          ...(gatewayNotice ? { deliveryError: gatewayNotice } : {}),
        });

        if (gatewayNotice) {
          toast.warning(`${target.ticketNumber} resolved · ${gatewayNotice}`);
        } else {
          toast.success(`${target.ticketNumber} resolved & wrap-up sent`);
        }
      } else {
        toast.success(`${target.ticketNumber} marked resolved`);
      }

      onClose();
      onResolved?.();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not resolve ticket"));
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-emerald-500" />
            <span>Resolve {target?.ticketNumber}</span>
          </DialogTitle>
          <DialogDescription>
            Record how the issue was fixed and optionally send a closing
            WhatsApp update to {target?.contactName}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="resolve-summary">
              Internal Resolution Summary (optional)
            </Label>
            <Textarea
              id="resolve-summary"
              rows={2}
              placeholder="e.g. Issued invoice correction and confirmed credit receipt."
              value={resolutionSummary}
              onChange={(e) => setResolutionSummary(e.target.value)}
            />
          </div>

          {canSendChat && (
            <div className="space-y-1.5">
              <Label htmlFor="resolve-whatsapp">
                WhatsApp Wrap-Up Message (optional)
              </Label>
              <Textarea
                id="resolve-whatsapp"
                rows={3}
                value={wrapUpMessage}
                onChange={(e) => setWrapUpMessage(e.target.value)}
              />
            </div>
          )}
        </div>

        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            disabled={Boolean(busyMode)}
            onClick={onClose}
          >
            Cancel
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(busyMode)}
              onClick={() => void handleResolve(false)}
              className="cursor-pointer gap-1.5"
            >
              {busyMode === "silent" && <Spinner className="size-3.5" />}
              <span>Resolve Silently</span>
            </Button>
            {canSendChat && (
              <Button
                type="button"
                disabled={Boolean(busyMode) || !wrapUpMessage.trim()}
                onClick={() => void handleResolve(true)}
                className="cursor-pointer gap-1.5"
              >
                {busyMode === "whatsapp" ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Send className="size-3.5" />
                )}
                <span>Resolve &amp; Send Wrap-Up</span>
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
