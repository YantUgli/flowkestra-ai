import { useState } from "react";
import { useAction, useMutation } from "convex/react";
import {
  Check,
  CheckCircle2,
  Clock,
  Navigation,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

export type CrmStepItem = {
  id: string;
  label: string;
  detail?: string;
  status: "done" | "waiting_approval" | "approved" | "dismissed";
};

export type CrmFollowDirectiveItem = {
  id: string;
  tab:
    | "overview"
    | "suite"
    | "foundations"
    | "strategy"
    | "playbooks"
    | "briefs"
    | "campaigns"
    | "landing"
    | "social"
    | "inbox"
    | "pipeline"
    | "contacts"
    | "bookings"
    | "links"
    | "forms"
    | "chatbots"
    | "broadcasts"
    | "automations"
    | "approvals"
    | "catalog"
    | "settings";
  pipelineView?: "sales" | "tickets";
  contactId?: string;
  conversationId?: string;
  search?: string;
  highlightLabel?: string;
  draftReply?: string;
  broadcastDraft?: {
    name?: string;
    targetStageId?: string;
    targetTag?: string;
    messageTemplate?: string;
    followUpSteps?: Array<{ delayHours: number; messageTemplate: string }>;
  };
  rotatorDesignDraft?: {
    useCustomCode?: boolean;
    customBubbleHtml?: string;
    customHtml?: string;
    customCss?: string;
    embedStyle?: "floating_bubble" | "inline_card";
    position?: "bottom_right" | "bottom_left";
    brandName?: string;
    greetingTitle?: string;
    greetingMessage?: string;
    ctaLabel?: string;
    accentColor?: string;
    surfaceTone?: "light" | "dark" | "warm";
  };
  status: "pending" | "applied";
};

export type CrmProposalItem = {
  id: string;
  actionType:
    | "move_stage"
    | "update_contact"
    | "send_whatsapp_reply"
    | "upsert_rotator_link"
    | "create_broadcast"
    | "create_ticket"
    | "update_ticket_stage"
    | "manage_tag";
  title: string;
  summary: string;
  payloadJson: string;
  status: "pending" | "approved" | "dismissed";
  error?: string;
  resolvedByName?: string;
  resolvedAt?: string;
};

const ACTION_TYPE_LABELS: Record<CrmProposalItem["actionType"], string> = {
  move_stage: "Pipeline Move",
  update_contact: "Update Contact",
  send_whatsapp_reply: "Send WhatsApp",
  upsert_rotator_link: "Rotator Link",
  create_broadcast: "Broadcast Draft",
  create_ticket: "Create Ticket",
  update_ticket_stage: "Update Ticket",
  manage_tag: "Manage Tag",
};

export default function CrmCopilotCard({
  messageId,
  steps,
  followDirective,
  proposals,
  onJumpToDirective,
  hideSteps = false,
}: {
  messageId: Id<"roomMessages">;
  steps?: CrmStepItem[];
  followDirective?: CrmFollowDirectiveItem;
  proposals?: CrmProposalItem[];
  onJumpToDirective?: (directive: CrmFollowDirectiveItem) => void;
  hideSteps?: boolean;
}) {
  const resolveProposal = useMutation(api.crm_copilot.resolveCrmProposal);
  const updateMessageDelivery = useMutation(
    api.crm_inbox_plus.updateForwardedMessageDelivery,
  );
  const sendViaGateway = useAction(api.channels.sendViaGateway);
  const [busyId, setBusyId] = useState<string | null>(null);

  const hasSteps = Boolean(!hideSteps && steps && steps.length > 0);
  const hasProposals = Boolean(proposals && proposals.length > 0);
  if (!hasSteps && !followDirective && !hasProposals) return null;

  const handleResolve = async (
    proposal: CrmProposalItem,
    decision: "approve" | "dismiss",
  ) => {
    setBusyId(proposal.id);
    try {
      const res = await resolveProposal({
        messageId,
        proposalId: proposal.id,
        decision,
      });

      if (decision === "dismiss") {
        toast.info(`Skipped: ${proposal.title}`);
        return;
      }

      let gatewayError: string | null = null;
      if (res.sendViaGateway) {
        const gw = res.sendViaGateway;
        try {
          const gatewayRes = await sendViaGateway({
            channelId: gw.channelId,
            workspaceId: gw.workspaceId,
            ...(gw.agentId ? { agentId: gw.agentId } : {}),
            phone: gw.phone,
            text: gw.text,
          });
          if (!gatewayRes.ok) {
            gatewayError =
              gatewayRes.error || "WhatsApp Gateway returned an error.";
            if (gw.messageId && gw.workspaceId) {
              await updateMessageDelivery({
                workspaceId: gw.workspaceId,
                messageId: gw.messageId,
                deliveryStatus: "failed",
                deliveryError: gatewayError,
              }).catch(() => {});
            }
          } else if (gw.messageId && gw.workspaceId) {
            await updateMessageDelivery({
              workspaceId: gw.workspaceId,
              messageId: gw.messageId,
              deliveryStatus: "sent",
              ...(typeof gatewayRes.messageId === "string" && gatewayRes.messageId
                ? { externalMessageId: gatewayRes.messageId }
                : {}),
            }).catch(() => {});
          }
        } catch (gatewayErr) {
          gatewayError = getErrorMessage(
            gatewayErr,
            "WhatsApp Gateway is offline — could not deliver message.",
          );
          if (gw.messageId && gw.workspaceId) {
            await updateMessageDelivery({
              workspaceId: gw.workspaceId,
              messageId: gw.messageId,
              deliveryStatus: "failed",
              deliveryError: gatewayError,
            }).catch(() => {});
          }
        }
      }

      if (res.followDirective && onJumpToDirective) {
        onJumpToDirective({
          id: `approved-${proposal.id}`,
          tab: res.followDirective.tab,
          pipelineView: res.followDirective.pipelineView,
          contactId: res.followDirective.contactId,
          conversationId: res.followDirective.conversationId,
          highlightLabel: res.followDirective.highlightLabel,
          status: "applied",
        });
      }

      if (gatewayError) {
        toast.error(
          `Approved & saved in CRM, but WhatsApp delivery failed: ${gatewayError}`,
        );
      } else {
        toast.success(`Approved: ${proposal.title}`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not complete action"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mt-2 space-y-2">
      {/* Live Action Feed */}
      {hasSteps && (
        <div className="rounded-lg border bg-background/70 px-3 py-2 text-xs">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-muted-foreground">
            <span>CRM Action Feed</span>
            {followDirective && onJumpToDirective && (
              <button
                type="button"
                onClick={() => onJumpToDirective(followDirective)}
                className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/10"
              >
                <Navigation className="size-3" />
                <span>
                  {followDirective.highlightLabel
                    ? `Focus ${followDirective.highlightLabel}`
                    : `Open ${followDirective.tab === "pipeline" && followDirective.pipelineView === "tickets" ? "tickets" : followDirective.tab}`}
                </span>
              </button>
            )}
          </div>
          <div className="space-y-1">
            {steps!.map((step) => (
              <div key={step.id} className="flex items-start gap-2">
                {step.status === "waiting_approval" ? (
                  <Clock className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
                ) : step.status === "dismissed" ? (
                  <XCircle className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                ) : (
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
                )}
                <div className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "font-medium",
                      step.status === "dismissed" && "text-muted-foreground line-through",
                    )}
                  >
                    {step.label}
                  </span>
                  {step.detail && (
                    <span className="ml-1.5 text-[11px] text-muted-foreground">
                      · {step.detail}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Standalone Follow-Me chip when there are no steps */}
      {!hasSteps && followDirective && onJumpToDirective && (
        <button
          type="button"
          onClick={() => onJumpToDirective(followDirective)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background/80 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10"
        >
          <Navigation className="size-3" />
          <span>
            {followDirective.highlightLabel
              ? `Show ${followDirective.highlightLabel} in ${followDirective.tab === "pipeline" && followDirective.pipelineView === "tickets" ? "tickets" : followDirective.tab}`
              : `Open ${followDirective.tab === "pipeline" && followDirective.pipelineView === "tickets" ? "tickets" : followDirective.tab}`}
          </span>
        </button>
      )}

      {/* 1-Click Approval Gate Cards */}
      {hasProposals &&
        proposals!.map((proposal) => {
          const busy = busyId === proposal.id;
          return (
            <div
              key={proposal.id}
              className={cn(
                "space-y-2 rounded-lg border p-3 text-xs",
                proposal.status === "pending"
                  ? "border-amber-500/40 bg-amber-500/5"
                  : proposal.status === "approved"
                    ? "border-emerald-500/35 bg-emerald-500/5"
                    : "border-border bg-muted/30 opacity-80",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="gap-1 text-[10px]">
                      <ShieldCheck className="size-2.5 text-primary" />
                      {ACTION_TYPE_LABELS[proposal.actionType]}
                    </Badge>
                    <span className="font-semibold text-foreground">
                      {proposal.title}
                    </span>
                  </div>
                  <p className="text-muted-foreground">{proposal.summary}</p>
                </div>

                {proposal.status !== "pending" && (
                  <Badge
                    variant={proposal.status === "approved" ? "default" : "secondary"}
                    className="shrink-0 capitalize"
                  >
                    {proposal.status === "approved" ? "Approved" : "Skipped"}
                  </Badge>
                )}
              </div>

              {proposal.status === "pending" ? (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleResolve(proposal, "approve")}
                    className="h-7 cursor-pointer gap-1 text-xs"
                  >
                    {busy ? (
                      <Spinner className="size-3" />
                    ) : (
                      <Check className="size-3" />
                    )}
                    <span>Approve & Run</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void handleResolve(proposal, "dismiss")}
                    className="h-7 cursor-pointer gap-1 text-xs text-muted-foreground"
                  >
                    <X className="size-3" />
                    <span>Skip</span>
                  </Button>
                </div>
              ) : (
                proposal.resolvedByName && (
                  <p className="text-[11px] text-muted-foreground">
                    {proposal.status === "approved" ? "Approved" : "Skipped"} by{" "}
                    {proposal.resolvedByName}
                  </p>
                )
              )}
            </div>
          );
        })}
    </div>
  );
}
