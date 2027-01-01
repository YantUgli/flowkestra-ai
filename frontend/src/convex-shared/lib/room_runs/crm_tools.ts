import { internal } from "../../_generated/api";
import { MANAGE_BOOKING_CALENDAR_TOOL_NAME } from "../booking_agent_tools";
import { sanitizeDesignCrmAutomationArgs } from "../crm_automation_tools";
import {
  CRM_COPILOT_TOOL_NAMES,
  parseFollowTab,
  parseProposalActionType,
} from "../crm_copilot_tools";
import type { RoomToolDispatchResult, RoomToolHandlerContext } from "./types";

export async function handleCrmTool(
  toolCtx: RoomToolHandlerContext,
  name: string,
  rawArguments: string,
): Promise<RoomToolDispatchResult> {
  const { ctx, messageId, boardContext, emitToolProgress } = toolCtx;

  if (name === CRM_COPILOT_TOOL_NAMES.inspect && boardContext.workspaceId) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for crm_inspect.";
    }
    const scope = typeof parsed.scope === "string" ? parsed.scope : "overview";
    const result = await ctx.runQuery(internal.crm_copilot.inspectCrmInternal, {
      workspaceId: boardContext.workspaceId,
      scope,
      ...(typeof parsed.search === "string" ? { search: parsed.search } : {}),
      ...(typeof parsed.stageId === "string" ? { stageId: parsed.stageId } : {}),
      ...(typeof parsed.statusFilter === "string" ? { statusFilter: parsed.statusFilter } : {}),
      ...(typeof parsed.contactId === "string" ? { contactId: parsed.contactId } : {}),
      ...(typeof parsed.conversationId === "string"
        ? { conversationId: parsed.conversationId }
        : {}),
      ...(typeof parsed.limit === "number" ? { limit: parsed.limit } : {}),
    });
    await ctx.runMutation(internal.crm_copilot.appendStepInternal, {
      messageId,
      label: `Inspected CRM ${scope.replace(/_/g, " ")}`,
      ...(typeof parsed.search === "string" && parsed.search.trim()
        ? { detail: `Filter: "${parsed.search.trim()}"` }
        : {}),
      status: "done",
    });
    return JSON.stringify(result);
  }

  if (name === CRM_COPILOT_TOOL_NAMES.followScreen && boardContext.workspaceId) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for crm_follow_screen.";
    }
    const tab = parseFollowTab(parsed.tab);
    if (!tab) {
      return "Invalid tab. Choose overview, suite, inbox, pipeline, contacts, bookings, links, forms, broadcasts, automations, approvals, catalog, or settings.";
    }
    const broadcastRaw =
      parsed.broadcastDraft && typeof parsed.broadcastDraft === "object"
        ? (parsed.broadcastDraft as Record<string, unknown>)
        : undefined;
    const rawFollowUpSteps = Array.isArray(broadcastRaw?.followUpSteps)
      ? broadcastRaw.followUpSteps
          .filter((s): s is Record<string, unknown> => typeof s === "object" && s !== null)
          .slice(0, 5)
          .map((s) => ({
            delayHours:
              typeof s.delayHours === "number" && Number.isFinite(s.delayHours)
                ? Math.max(1, Math.min(720, Math.round(s.delayHours)))
                : 24,
            messageTemplate:
              typeof s.messageTemplate === "string" ? s.messageTemplate.slice(0, 2000) : "",
          }))
          .filter((s) => s.messageTemplate.trim().length > 0)
      : [];
    const broadcastDraft = broadcastRaw
      ? {
          ...(typeof broadcastRaw.name === "string"
            ? { name: broadcastRaw.name.slice(0, 120) }
            : {}),
          ...(typeof broadcastRaw.targetStageId === "string"
            ? { targetStageId: broadcastRaw.targetStageId.slice(0, 60) }
            : {}),
          ...(typeof broadcastRaw.targetTag === "string"
            ? { targetTag: broadcastRaw.targetTag.slice(0, 40) }
            : {}),
          ...(typeof broadcastRaw.messageTemplate === "string"
            ? { messageTemplate: broadcastRaw.messageTemplate.slice(0, 2000) }
            : {}),
          ...(rawFollowUpSteps.length > 0 ? { followUpSteps: rawFollowUpSteps } : {}),
        }
      : undefined;
    const rotatorDesignRaw =
      parsed.rotatorDesignDraft && typeof parsed.rotatorDesignDraft === "object"
        ? (parsed.rotatorDesignDraft as Record<string, unknown>)
        : null;
    const rotatorDesignDraft = rotatorDesignRaw
      ? {
          ...(typeof rotatorDesignRaw.useCustomCode === "boolean"
            ? { useCustomCode: rotatorDesignRaw.useCustomCode }
            : {}),
          ...(typeof rotatorDesignRaw.customBubbleHtml === "string"
            ? { customBubbleHtml: rotatorDesignRaw.customBubbleHtml.slice(0, 8000) }
            : {}),
          ...(typeof rotatorDesignRaw.customHtml === "string"
            ? { customHtml: rotatorDesignRaw.customHtml.slice(0, 12000) }
            : {}),
          ...(typeof rotatorDesignRaw.customCss === "string"
            ? { customCss: rotatorDesignRaw.customCss.slice(0, 8000) }
            : {}),
          ...(rotatorDesignRaw.embedStyle === "floating_bubble" ||
          rotatorDesignRaw.embedStyle === "inline_card"
            ? {
                embedStyle: rotatorDesignRaw.embedStyle as "floating_bubble" | "inline_card",
              }
            : {}),
          ...(rotatorDesignRaw.position === "bottom_right" ||
          rotatorDesignRaw.position === "bottom_left"
            ? {
                position: rotatorDesignRaw.position as "bottom_right" | "bottom_left",
              }
            : {}),
          ...(typeof rotatorDesignRaw.brandName === "string"
            ? { brandName: rotatorDesignRaw.brandName.slice(0, 80) }
            : {}),
          ...(typeof rotatorDesignRaw.greetingTitle === "string"
            ? { greetingTitle: rotatorDesignRaw.greetingTitle.slice(0, 100) }
            : {}),
          ...(typeof rotatorDesignRaw.greetingMessage === "string"
            ? { greetingMessage: rotatorDesignRaw.greetingMessage.slice(0, 300) }
            : {}),
          ...(typeof rotatorDesignRaw.ctaLabel === "string"
            ? { ctaLabel: rotatorDesignRaw.ctaLabel.slice(0, 40) }
            : {}),
          ...(typeof rotatorDesignRaw.accentColor === "string"
            ? { accentColor: rotatorDesignRaw.accentColor.slice(0, 16) }
            : {}),
          ...(rotatorDesignRaw.surfaceTone === "light" ||
          rotatorDesignRaw.surfaceTone === "dark" ||
          rotatorDesignRaw.surfaceTone === "warm"
            ? {
                surfaceTone: rotatorDesignRaw.surfaceTone as "light" | "dark" | "warm",
              }
            : {}),
        }
      : undefined;
    const res = await ctx.runMutation(internal.crm_copilot.setFollowDirectiveInternal, {
      messageId,
      workspaceId: boardContext.workspaceId,
      tab,
      ...(typeof parsed.contactId === "string" ? { contactId: parsed.contactId } : {}),
      ...(typeof parsed.conversationId === "string"
        ? { conversationId: parsed.conversationId }
        : {}),
      ...(typeof parsed.search === "string" ? { search: parsed.search } : {}),
      ...(typeof parsed.highlightLabel === "string"
        ? { highlightLabel: parsed.highlightLabel }
        : {}),
      ...(typeof parsed.draftReply === "string" ? { draftReply: parsed.draftReply } : {}),
      ...(broadcastDraft ? { broadcastDraft } : {}),
      ...(rotatorDesignDraft ? { rotatorDesignDraft } : {}),
      ...(typeof parsed.stepSummary === "string" ? { stepSummary: parsed.stepSummary } : {}),
    });
    return res.ok
      ? `Synced center pane to ${tab}${typeof parsed.draftReply === "string" && parsed.draftReply.trim() ? " with unsent draft in Inbox composer" : ""}.`
      : `Could not sync screen: ${res.error}`;
  }

  if (name === CRM_COPILOT_TOOL_NAMES.createInternalNote && boardContext.workspaceId) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for crm_create_internal_note.";
    }
    const kind = parsed.kind === "whisper" ? "whisper" : "task";
    const res = await ctx.runMutation(internal.crm_copilot.executeInternalNoteInternal, {
      messageId,
      workspaceId: boardContext.workspaceId,
      roomId: boardContext.roomId,
      agentId: boardContext.agentId,
      agentName: boardContext.agentName,
      ...(boardContext.actingUserId ? { userId: boardContext.actingUserId } : {}),
      kind,
      ...(typeof parsed.conversationId === "string"
        ? { conversationId: parsed.conversationId }
        : {}),
      ...(typeof parsed.contactId === "string" ? { contactId: parsed.contactId } : {}),
      ...(typeof parsed.title === "string" ? { title: parsed.title } : {}),
      body: typeof parsed.body === "string" ? parsed.body : "",
      ...(typeof parsed.dueAt === "string" ? { dueAt: parsed.dueAt } : {}),
    });
    return res.ok
      ? `Executed immediately: created ${kind === "whisper" ? "internal Whisper note" : "CRM follow-up task"}.`
      : `Failed to create ${kind}: ${res.error}`;
  }

  if (name === CRM_COPILOT_TOOL_NAMES.proposeAction && boardContext.workspaceId) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for crm_propose_action.";
    }
    const actionType = parseProposalActionType(parsed.actionType);
    if (!actionType) return "Unsupported actionType.";
    const title =
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim().slice(0, 90)
        : actionType.replace(/_/g, " ");
    const summary =
      typeof parsed.summary === "string" && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 240)
        : title;
    await ctx.runMutation(internal.crm_copilot.addCrmProposalInternal, {
      messageId,
      actionType,
      title,
      summary,
      payloadJson: JSON.stringify(parsed),
    });
    return `Staged 1-click Approval card "${title}" in chat. Waiting for human confirmation before modifying CRM or messaging customers.`;
  }

  if (name === MANAGE_BOOKING_CALENDAR_TOOL_NAME && boardContext.workspaceId) {
    if (!boardContext.actingUserId) {
      return "Cannot execute booking calendar changes without an identified workspace member.";
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for manage_booking_calendar.";
    }
    const action = typeof parsed.action === "string" ? parsed.action : "booking";
    await emitToolProgress(`Updating Booking Calendar (${action.replace(/_/g, " ")})...`);
    try {
      const res = await ctx.runMutation(internal.crm_bookings.agentManageBookingInternal, {
        workspaceId: boardContext.workspaceId,
        actingUserId: boardContext.actingUserId,
        payloadJson: rawArguments,
      });
      await ctx.runMutation(internal.crm_copilot.appendStepInternal, {
        messageId,
        label:
          action === "save_slot_or_program"
            ? `Saved calendar ${String((res as { kind?: string }).kind ?? "slot").replace(/_/g, " ")}: ${(res as { title?: string }).title ?? ""}`
            : action === "create_booking"
              ? `Scheduled booking for ${(res as { customerName?: string }).customerName ?? "customer"}`
              : action === "create_booking_link"
                ? (res as { updated?: boolean }).updated
                  ? `Updated link ${(res as { urlPath?: string }).urlPath ?? ""}`
                  : `Created link ${(res as { urlPath?: string }).urlPath ?? ""}`
                : action === "update_booking_link"
                  ? `Updated link ${(res as { urlPath?: string }).urlPath ?? ""}`
                  : action === "reschedule_booking"
                    ? `Rescheduled booking for ${(res as { customerName?: string }).customerName ?? "customer"}`
                    : action === "update_booking_status"
                      ? `Marked booking ${(res as { status?: string }).status ?? "updated"} for ${(res as { customerName?: string }).customerName ?? "customer"}`
                      : action === "toggle_blocked_date"
                        ? `${(res as { blocked?: boolean }).blocked ? "Blocked" : "Unblocked"} ${(res as { date?: string }).date ?? "date"}`
                        : `Updated check-in for ${(res as { customerName?: string }).customerName ?? "attendee"}`,
        status: "done",
      });
      return JSON.stringify(res);
    } catch (err) {
      return `Booking calendar action failed: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (
    name === "design_crm_automation" &&
    boardContext.workspaceId &&
    boardContext.canAct
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for design_crm_automation.";
    }
    const patch = sanitizeDesignCrmAutomationArgs(parsed);
    if (!patch) {
      return "No valid CRM automation properties were provided.";
    }
    let savedId: string | undefined;
    if (patch.action === "save" && patch.name && patch.instructions) {
      const saveRes = await ctx.runMutation(
        internal.crm_automations.upsertAutomationFromCopilot,
        {
          workspaceId: boardContext.workspaceId,
          ...(boardContext.actingUserId ? { userId: boardContext.actingUserId } : {}),
          ...(patch.automationId ? { automationId: patch.automationId } : {}),
          name: patch.name,
          ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
          ...(patch.agentId ? { agentId: patch.agentId } : {}),
          ...(patch.conversationMode ? { conversationMode: patch.conversationMode } : {}),
          ...(patch.safetyMode ? { safetyMode: patch.safetyMode } : {}),
          ...(patch.triggerType ? { triggerType: patch.triggerType } : {}),
          ...(patch.scheduleFrequency ? { scheduleFrequency: patch.scheduleFrequency } : {}),
          ...(patch.scheduleTime ? { scheduleTime: patch.scheduleTime } : {}),
          ...(patch.scheduleWeekday !== undefined
            ? { scheduleWeekday: patch.scheduleWeekday }
            : {}),
          ...(patch.scheduleEveryHours !== undefined
            ? { scheduleEveryHours: patch.scheduleEveryHours }
            : {}),
          ...(patch.timezoneOffsetMinutes !== undefined
            ? { timezoneOffsetMinutes: patch.timezoneOffsetMinutes }
            : {}),
          ...(patch.noReplyHours !== undefined ? { noReplyHours: patch.noReplyHours } : {}),
          ...(patch.targetStageId !== undefined
            ? { targetStageId: patch.targetStageId }
            : {}),
          ...(patch.triggerKeywords !== undefined
            ? { triggerKeywords: patch.triggerKeywords }
            : {}),
          ...(patch.cooldownHours !== undefined
            ? { cooldownHours: patch.cooldownHours }
            : {}),
          ...(patch.actionPrepareQuote !== undefined
            ? { actionPrepareQuote: patch.actionPrepareQuote }
            : {}),
          ...(patch.actionQuoteTemplateId !== undefined
            ? { actionQuoteTemplateId: patch.actionQuoteTemplateId }
            : {}),
          ...(patch.actionMoveStageId !== undefined
            ? { actionMoveStageId: patch.actionMoveStageId }
            : {}),
          ...(patch.actionAddLabel !== undefined
            ? { actionAddLabel: patch.actionAddLabel }
            : {}),
          instructions: patch.instructions,
          ...(patch.postToRightChat !== undefined
            ? { postToRightChat: patch.postToRightChat }
            : {}),
          ...(patch.sendTeamDigest !== undefined
            ? { sendTeamDigest: patch.sendTeamDigest }
            : {}),
          ...(patch.teamPhones ? { teamPhones: patch.teamPhones } : {}),
        },
      );
      if (!saveRes.ok) {
        return `Could not save CRM automation: ${saveRes.error}`;
      }
      savedId = saveRes.automationId;
      patch.automationId = savedId;
    } else if (patch.action === "save") {
      return "Cannot save automation yet: both 'name' and 'instructions' are required. Use action='draft' while collecting details.";
    }

    await ctx.runMutation(internal.rooms.setDirectPush, {
      messageId,
      kind: "build_patch",
      targetTab: "crm-automations",
      title: patch.name || "CRM Automation",
      content: JSON.stringify(patch),
    });

    return savedId
      ? `Saved CRM automation "${patch.name}" (${savedId}) and synced the Automations Center Pane.`
      : `Updated live CRM automation draft in the Center Pane (${patch.summary ?? patch.name ?? "draft"}). Ask any missing questions or save when ready.`;
  }

  return undefined;
}
