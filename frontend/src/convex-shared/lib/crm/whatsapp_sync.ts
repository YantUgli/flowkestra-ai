import { internal } from "../../_generated/api";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import { autoTriageInboundTicket } from "../../crm_tickets";
import { requireAdminRole } from "../auth";
import { assertNotSuspended } from "../billing";
import { redactContactInfo } from "../handoff_tool";
import {
  sanitizeInteractivePayload,
  type InteractiveMessagePayload,
} from "../whatsapp_interactive";
import {
  DEFAULT_CAMPAIGN_TRIGGER_KEYWORDS,
  isCampaignTriggerMessage,
  isConversationHiddenFromInbox,
} from "./campaign_capture_rules";
import { ensureWorkspaceDefaults } from "./settings_catalog";
import {
  assertSameWorkspace,
  DELIVERY_RANK,
  detectOptInKeyword,
  detectOptOutKeyword,
  jidToPhone,
  normalizePhone,
} from "./shared";

export const AI_REVIEW_IDLE_DELAY_MS = 3 * 60 * 60 * 1000;

export async function scheduleIdleAiReview(
  ctx: MutationCtx,
  conversationId: Id<"crmConversations">,
  expectedLastMessageAt: string,
) {
  const scheduledFor = Date.now() + AI_REVIEW_IDLE_DELAY_MS;
  await ctx.db.patch("crmConversations", conversationId, {
    aiReviewScheduledFor: scheduledFor,
  });
  await ctx.scheduler.runAfter(
    AI_REVIEW_IDLE_DELAY_MS,
    internal.crm_ai.generateIdleAiReview,
    { conversationId, expectedLastMessageAt },
  );
}

export async function executeSlaReassignmentForWorkspace(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
): Promise<{ reassigned: number }> {
  const settings = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .unique();
  const slaMinutes = settings?.slaReassignMinutes ?? 0;
  if (slaMinutes <= 0) {
    return { reassigned: 0 };
  }

  const members = await ctx.db
    .query("workspaceMembers")
    .withIndex("by_workspace_and_user", (q) => q.eq("workspaceId", workspaceId))
    .take(100);
  const eligible = members.filter((m) => m.role !== "viewer");
  if (eligible.length === 0) return { reassigned: 0 };

  const cutoffMs = Date.now() - slaMinutes * 60_000;
  const contacts = await ctx.db
    .query("crmContacts")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(500);

  let reassigned = 0;
  let cursor = 0;
  const nowIso = new Date().toISOString();

  for (const contact of contacts) {
    if (contact.stageId !== "new_lead") continue;
    const updatedMs = Date.parse(contact.updatedAt);
    if (!Number.isFinite(updatedMs) || updatedMs > cutoffMs) continue;

    let nextMember = eligible[cursor % eligible.length]!;
    if (eligible.length > 1 && nextMember.userId === contact.assignedTo) {
      cursor += 1;
      nextMember = eligible[cursor % eligible.length]!;
    }
    cursor += 1;

    await ctx.db.patch("crmContacts", contact._id, {
      assignedTo: nextMember.userId,
      notes: [
        contact.notes,
        `[SLA ${slaMinutes}m] Auto-reassigned for speed-to-lead follow-up.`,
      ]
        .filter(Boolean)
        .join("\n\n")
        .slice(0, 4000),
      updatedAt: nowIso,
    });
    reassigned += 1;
  }

  return { reassigned };
}

export async function runSlaReassignmentHandler(
  ctx: MutationCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireAdminRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  return await executeSlaReassignmentForWorkspace(ctx, args.workspaceId);
}

export async function tickSlaReassignmentsHandler(ctx: MutationCtx) {
  const allSettings = await ctx.db.query("crmSettings").take(200);
  let totalReassigned = 0;
  for (const s of allSettings) {
    if ((s.slaReassignMinutes ?? 0) <= 0) continue;
    const ws = await ctx.db.get("workspaces", s.workspaceId);
    if (!ws || ws.deletedAt || ws.suspendedAt) continue;
    const res = await executeSlaReassignmentForWorkspace(ctx, s.workspaceId);
    totalReassigned += res.reassigned;
  }
  return { totalReassigned };
}

export async function recordInboundFromWhatsAppHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    channelId: Id<"whatsappChannels">;
    externalJid: string;
    senderPhone?: string;
    senderName?: string;
    content: string;
    ctwaFreeUntil?: number;
    routedAgentId?: Id<"agents">;
    interactiveReplyId?: string;
  },
) {
  await assertNotSuspended(ctx, args.workspaceId);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const content = args.content.slice(0, 4000);
  const lowerJid = args.externalJid.toLowerCase();
  const lidDigits = lowerJid.endsWith("@lid")
    ? normalizePhone((args.externalJid.split("@")[0] ?? "").split(":")[0])
    : undefined;
  const phone = jidToPhone(args.externalJid, args.senderPhone);
  const { pipeline, settings } = await ensureWorkspaceDefaults(
    ctx,
    args.workspaceId,
  );

  let conversation = await ctx.db
    .query("crmConversations")
    .withIndex("by_channel_and_jid", (q) =>
      q.eq("channelId", args.channelId).eq("externalJid", args.externalJid),
    )
    .first();

  let contactByPhone: Doc<"crmContacts"> | null = null;
  if (phone) {
    contactByPhone = await ctx.db
      .query("crmContacts")
      .withIndex("by_workspace_and_phone", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("phone", phone),
      )
      .first();
  }

  let conversationContact: Doc<"crmContacts"> | null = conversation
    ? await ctx.db.get("crmContacts", conversation.contactId)
    : null;
  if (
    conversationContact &&
    conversationContact.workspaceId !== args.workspaceId
  ) {
    conversationContact = null;
  }

  let createdContact = false;
  let contact: Doc<"crmContacts"> | null =
    contactByPhone ?? conversationContact;

  // Self-heal an existing @lid-corrupted contact when the real phone is now resolved.
  if (
    conversationContact &&
    phone &&
    (!conversationContact.phone ||
      (lidDigits && conversationContact.phone === lidDigits))
  ) {
    if (!contactByPhone || contactByPhone._id === conversationContact._id) {
      const cleanedSenderName = args.senderName?.trim().slice(0, 120);
      const shouldFixName =
        Boolean(cleanedSenderName) &&
        (conversationContact.name === lidDigits ||
          conversationContact.name === args.externalJid ||
          conversationContact.name === `+${lidDigits}`);
      await ctx.db.patch("crmContacts", conversationContact._id, {
        phone,
        ...(shouldFixName ? { name: cleanedSenderName } : {}),
        updatedAt: nowIso,
      });
      contact = (await ctx.db.get("crmContacts", conversationContact._id))!;
    } else {
      contact = contactByPhone;
    }
  }

  if (!contact) {
    createdContact = true;
    const displayName =
      args.senderName?.trim().slice(0, 120) ||
      phone ||
      args.externalJid.slice(0, 120);
    const contactId = await ctx.db.insert("crmContacts", {
      workspaceId: args.workspaceId,
      name: displayName,
      ...(phone ? { phone } : {}),
      pipelineId: pipeline._id,
      stageId: pipeline.stages[0]?.id ?? "new_lead",
      tags: [],
      source: "whatsapp",
      lastContactedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    contact = (await ctx.db.get("crmContacts", contactId))!;
  } else {
    const cleanedSenderName = args.senderName?.trim().slice(0, 120);
    const shouldUpdateName =
      Boolean(cleanedSenderName) &&
      (contact.name === phone ||
        contact.name === args.externalJid ||
        (lidDigits !== undefined && contact.name === lidDigits));
    const shouldFillMissingPhone =
      Boolean(phone) &&
      (!contact.phone || (lidDigits !== undefined && contact.phone === lidDigits));
    await ctx.db.patch("crmContacts", contact._id, {
      ...(shouldUpdateName ? { name: cleanedSenderName } : {}),
      ...(shouldFillMissingPhone ? { phone } : {}),
      lastContactedAt: nowIso,
      updatedAt: nowIso,
    });
    contact = (await ctx.db.get("crmContacts", contact._id))!;
  }

  // Match rotator lead ownership for new or unassigned inbound WhatsApp conversations.
  type MatchedAttribution = {
    clickId?: Id<"crmRotatorClicks">;
    rotatorId: Id<"crmRotatorLinks">;
    rotatorName: string;
    operatorName: string;
    operatorPhone: string;
    operatorUserId?: Id<"users">;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    utmSummary?: string;
  };
  let matchedAttribution: MatchedAttribution | null = null;
  const isUnassigned = !conversation?.assignedTo && !conversation?.assignedOperatorName && !contact.assignedTo && !contact.assignedOperatorName;

  if (isUnassigned) {
    const fiveMinAgoIso = new Date(Date.now() - 5 * 60_000).toISOString();
    const recentClicks = await ctx.db
      .query("crmRotatorClicks")
      .withIndex("by_workspace_and_created", (q) =>
        q.eq("workspaceId", args.workspaceId).gte("createdAt", fiveMinAgoIso),
      )
      .order("desc")
      .take(25);
    const unmatchedClicks = recentClicks.filter((c) => !c.matchedContactId);

    const matchesOperatorName = (opName: string): boolean => {
      const cleaned = opName.trim();
      if (cleaned.length < 2) return false;
      const escaped = cleaned.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(content);
    };

    const exactClick = unmatchedClicks.find((c) => matchesOperatorName(c.operatorName));
    const pickedClick = exactClick ?? unmatchedClicks[0];

    if (pickedClick) {
      const rotatorDoc = await ctx.db.get("crmRotatorLinks", pickedClick.rotatorId);
      const utmParts = [
        pickedClick.utmSource ? `source: ${pickedClick.utmSource}` : "",
        pickedClick.utmMedium ? `medium: ${pickedClick.utmMedium}` : "",
        pickedClick.utmCampaign ? `campaign: ${pickedClick.utmCampaign}` : "",
      ].filter(Boolean);
      matchedAttribution = {
        clickId: pickedClick._id,
        rotatorId: pickedClick.rotatorId,
        rotatorName: rotatorDoc?.name ?? "Rotator Link",
        operatorName: pickedClick.operatorName,
        operatorPhone: pickedClick.operatorPhone,
        operatorUserId: pickedClick.operatorUserId,
        ...(pickedClick.utmSource ? { utmSource: pickedClick.utmSource } : {}),
        ...(pickedClick.utmMedium ? { utmMedium: pickedClick.utmMedium } : {}),
        ...(pickedClick.utmCampaign ? { utmCampaign: pickedClick.utmCampaign } : {}),
        ...(utmParts.length > 0 ? { utmSummary: `Rotator (${utmParts.join(", ")})` } : {}),
      };
    } else {
      // Fallback: match active rotator operator name in message (e.g. "Hi Nico, ...") even after 5m.
      const rotators = await ctx.db
        .query("crmRotatorLinks")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .take(50);
      const matchingChannelRotators = rotators
        .filter((r) => r.status === "active")
        .sort(
          (a, b) =>
            Number(b.companyChannelId === args.channelId) -
            Number(a.companyChannelId === args.channelId),
        );
      for (const r of matchingChannelRotators) {
        const op = r.operators.find(
          (o) => o.active !== false && matchesOperatorName(o.name),
        );
        if (op) {
          matchedAttribution = {
            rotatorId: r._id,
            rotatorName: r.name,
            operatorName: op.name,
            operatorPhone: op.phone,
            operatorUserId: op.userId,
          };
          break;
        }
      }
    }

    if (matchedAttribution) {
      if (matchedAttribution.clickId) {
        await ctx.db.patch("crmRotatorClicks", matchedAttribution.clickId, {
          matchedContactId: contact._id,
        });
      }
      const nextNotes = matchedAttribution.utmSummary
        ? [contact.notes, matchedAttribution.utmSummary]
            .filter((p): p is string => Boolean(p && p.trim()))
            .join("\n")
            .slice(0, 4000)
        : contact.notes;
      await ctx.db.patch("crmContacts", contact._id, {
        ...(matchedAttribution.operatorUserId
          ? { assignedTo: matchedAttribution.operatorUserId }
          : {}),
        assignedOperatorName: matchedAttribution.operatorName,
        assignedOperatorPhone: matchedAttribution.operatorPhone,
        ...(!contact.sourceRotatorId
          ? {
              sourceRotatorId: matchedAttribution.rotatorId,
              sourceRotatorName: matchedAttribution.rotatorName,
            }
          : {}),
        ...(!contact.utmSource && matchedAttribution.utmSource
          ? { utmSource: matchedAttribution.utmSource }
          : {}),
        ...(!contact.utmMedium && matchedAttribution.utmMedium
          ? { utmMedium: matchedAttribution.utmMedium }
          : {}),
        ...(!contact.utmCampaign && matchedAttribution.utmCampaign
          ? { utmCampaign: matchedAttribution.utmCampaign }
          : {}),
        ...(nextNotes !== contact.notes ? { notes: nextNotes } : {}),
        updatedAt: nowIso,
      });
      contact = (await ctx.db.get("crmContacts", contact._id))!;
    }
  }

  const cleanedInteractiveReplyId =
    args.interactiveReplyId?.trim().slice(0, 256) || undefined;
  const isCallRequestNow = cleanedInteractiveReplyId === "call_request_now";
  const lowerContent = content.toLowerCase();
  const matchedKeyword = settings.escalationKeywords.find(
    (kw) => kw.length > 0 && lowerContent.includes(kw.toLowerCase()),
  );
  const escalated = Boolean(matchedKeyword) || isCallRequestNow;
  const escalationReason = isCallRequestNow
    ? "Customer requested a phone call"
    : matchedKeyword
      ? `Matched keyword: ${matchedKeyword}`
      : undefined;

  const campaignCaptureEnabled = settings.campaignCaptureEnabled ?? true;
  const campaignTriggerKeywords =
    settings.campaignTriggerKeywords ?? DEFAULT_CAMPAIGN_TRIGGER_KEYWORDS;
  const captureCheck = campaignCaptureEnabled
    ? isCampaignTriggerMessage({
        text: content,
        interactiveReplyId: cleanedInteractiveReplyId,
        triggerKeywords: campaignTriggerKeywords,
        escalated,
      })
    : { isCampaignTrigger: false as const };

  const assignedTo = matchedAttribution?.operatorUserId ?? conversation?.assignedTo ?? contact.assignedTo;
  const assignedOperatorName =
    matchedAttribution?.operatorName ?? conversation?.assignedOperatorName ?? contact.assignedOperatorName;
  const assignedOperatorPhone =
    matchedAttribution?.operatorPhone ?? conversation?.assignedOperatorPhone ?? contact.assignedOperatorPhone;

  if (!conversation) {
    const mode = escalated ? ("manual" as const) : ("ai" as const);
    const status = escalated ? ("needs_human" as const) : ("open" as const);
    const keepQuiet = captureCheck.isCampaignTrigger && !escalated;
    const convId = await ctx.db.insert("crmConversations", {
      workspaceId: args.workspaceId,
      contactId: contact._id,
      channelId: args.channelId,
      externalJid: args.externalJid,
      mode,
      status,
      inboxVisibility: keepQuiet ? "campaign_only" : "inbox",
      ...(keepQuiet && captureCheck.reason
        ? { campaignCaptureReason: captureCheck.reason }
        : {}),
      ...(assignedTo ? { assignedTo } : {}),
      ...(assignedOperatorName ? { assignedOperatorName } : {}),
      ...(assignedOperatorPhone ? { assignedOperatorPhone } : {}),
      unreadCount: keepQuiet ? 0 : 1,
      lastMessageAt: nowIso,
      lastMessagePreview: content.slice(0, 120),
      lastInboundAt: nowMs,
      ...(args.ctwaFreeUntil ? { ctwaFreeUntil: args.ctwaFreeUntil } : {}),
      ...(args.routedAgentId ? { routedAgentId: args.routedAgentId } : {}),
      escalationReason: escalated ? escalationReason : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    conversation = (await ctx.db.get("crmConversations", convId))!;
  } else {
    const nextMode = escalated ? ("manual" as const) : conversation.mode;
    const nextStatus = escalated
      ? ("needs_human" as const)
      : conversation.status === "closed"
        ? ("open" as const)
        : conversation.status;
    const wasCampaignOnly = isConversationHiddenFromInbox(conversation);
    const stayCampaignOnly =
      wasCampaignOnly && captureCheck.isCampaignTrigger && !escalated;
    const promoteToInbox = wasCampaignOnly && !stayCampaignOnly;

    await ctx.db.patch("crmConversations", conversation._id, {
      ...(conversation.contactId !== contact._id
        ? { contactId: contact._id }
        : {}),
      mode: nextMode,
      status: nextStatus,
      ...(stayCampaignOnly
        ? {
            inboxVisibility: "campaign_only" as const,
            ...(captureCheck.reason
              ? { campaignCaptureReason: captureCheck.reason }
              : {}),
          }
        : promoteToInbox
          ? {
              inboxVisibility: "inbox" as const,
              campaignCaptureReason: undefined,
            }
          : {}),
      ...(matchedAttribution
        ? {
            ...(assignedTo ? { assignedTo } : {}),
            ...(assignedOperatorName ? { assignedOperatorName } : {}),
            ...(assignedOperatorPhone ? { assignedOperatorPhone } : {}),
          }
        : {}),
      unreadCount: stayCampaignOnly ? 0 : conversation.unreadCount + 1,
      lastMessageAt: nowIso,
      lastMessagePreview: content.slice(0, 120),
      lastInboundAt: nowMs,
      ...(args.ctwaFreeUntil ? { ctwaFreeUntil: args.ctwaFreeUntil } : {}),
      ...(args.routedAgentId &&
      conversation.status !== "needs_human" &&
      conversation.status !== "closed"
        ? { routedAgentId: args.routedAgentId }
        : {}),
      ...(escalated && escalationReason ? { escalationReason } : {}),
      updatedAt: nowIso,
    });
    conversation = (await ctx.db.get("crmConversations", conversation._id))!;
  }

  await ctx.db.insert("crmMessages", {
    workspaceId: args.workspaceId,
    conversationId: conversation._id,
    direction: "inbound",
    senderName: args.senderName?.trim().slice(0, 120),
    content,
    ...(cleanedInteractiveReplyId
      ? { interactiveReplyId: cleanedInteractiveReplyId }
      : {}),
    createdAt: nowIso,
  });

  const triageResult = await autoTriageInboundTicket(ctx, {
    workspaceId: args.workspaceId,
    contactId: contact._id,
    conversationId: conversation._id,
    messageText: content,
    source: "whatsapp",
    escalationKeywords: settings.escalationKeywords,
  });

  if (
    triageResult?.requiresHumanReview &&
    (conversation.status !== "needs_human" ||
      conversation.mode !== "manual" ||
      isConversationHiddenFromInbox(conversation))
  ) {
    const promoteOnTicket = isConversationHiddenFromInbox(conversation);
    await ctx.db.patch("crmConversations", conversation._id, {
      mode: "manual",
      status: "needs_human",
      ...(promoteOnTicket
        ? {
            inboxVisibility: "inbox" as const,
            campaignCaptureReason: undefined,
            unreadCount: Math.max(1, conversation.unreadCount),
          }
        : {}),
      escalationReason:
        conversation.escalationReason ??
        triageResult.reviewReason ??
        `Ticket ${triageResult.ticketNumber} requires human review`,
      updatedAt: nowIso,
    });
    conversation = (await ctx.db.get("crmConversations", conversation._id))!;
  }

  // Build operator WhatsApp notification(s) (sent strictly to operator notification number; never shown to customers).
  const operatorNotifications: Array<{ phone: string; text: string }> = [];
  let notifyPhone = assignedOperatorPhone;
  if (!notifyPhone && assignedTo) {
    const member = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace_and_user", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("userId", assignedTo),
      )
      .unique();
    notifyPhone = normalizePhone(member?.phoneNumber);
  }
  if (!notifyPhone && isCallRequestNow) {
    const members = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace_and_user", (q) =>
        q.eq("workspaceId", args.workspaceId),
      )
      .take(50);
    const adminMember =
      members.find(
        (m) =>
          (m.role === "owner" || m.role === "admin") &&
          normalizePhone(m.phoneNumber) &&
          normalizePhone(m.phoneNumber) !== phone,
      ) ??
      members.find(
        (m) =>
          normalizePhone(m.phoneNumber) &&
          normalizePhone(m.phoneNumber) !== phone,
      );
    notifyPhone = normalizePhone(adminMember?.phoneNumber);
  }

  const previewSnippet = content.slice(0, 160);
  const customerLabel = `${contact.name}${phone ? ` (+${phone})` : ""}`;
  if (notifyPhone && notifyPhone !== phone) {
    if (isCallRequestNow) {
      operatorNotifications.push({
        phone: notifyPhone,
        text: `📞 Call Request: ${customerLabel} tapped 'Call me now'. Please call or check your GROWTH AGENT Inbox.`,
      });
    } else if (matchedAttribution) {
      operatorNotifications.push({
        phone: notifyPhone,
        text: `🔔 New Lead Assigned (${matchedAttribution.rotatorName}): ${customerLabel}\n"${previewSnippet}"\nReply in your GROWTH AGENT Inbox.`,
      });
    } else if (escalated) {
      operatorNotifications.push({
        phone: notifyPhone,
        text: `⚠️ Escalation Alert (${customerLabel}): "${previewSnippet}" (Keyword: ${matchedKeyword}). Please check your GROWTH AGENT Inbox.`,
      });
    }
  }

  const optOutMatch = detectOptOutKeyword(content);
  const optInMatch = !optOutMatch ? detectOptInKeyword(content) : null;
  let isOptedOut = Boolean(contact.optedOut);
  let optOutReply: string | undefined;

  if (optOutMatch) {
    isOptedOut = true;
    await ctx.db.patch("crmContacts", contact._id, {
      optedOut: true,
      optedOutAt: nowIso,
      optOutReason: `Keyword: ${optOutMatch}`,
      updatedAt: nowIso,
    });
    contact = (await ctx.db.get("crmContacts", contact._id))!;
    optOutReply =
      "You have been unsubscribed and won't receive further automated messages. Reply START anytime to opt back in.";
  } else if (isOptedOut && optInMatch) {
    isOptedOut = false;
    await ctx.db.patch("crmContacts", contact._id, {
      optedOut: false,
      optedOutAt: undefined,
      optOutReason: undefined,
      updatedAt: nowIso,
    });
    contact = (await ctx.db.get("crmContacts", contact._id))!;
  }

  // Phase 3 broadcast reply attribution (within 30 days of sentAt, real non-opt-out reply).
  if (!isOptedOut) {
    const thirtyDaysAgoMs = nowMs - 30 * 24 * 60 * 60 * 1000;
    const recipientRows = await ctx.db
      .query("crmBroadcastRecipients")
      .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
      .take(10);
    const eligibleRecipient = recipientRows
      .filter((row) => {
        if (row.workspaceId !== args.workspaceId) return false;
        if (row.status !== "sent" || row.repliedAt || !row.sentAt) return false;
        const sentMs = Date.parse(row.sentAt);
        return Number.isFinite(sentMs) && sentMs >= thirtyDaysAgoMs;
      })
      .sort((a, b) => Date.parse(b.sentAt!) - Date.parse(a.sentAt!))[0];
    if (eligibleRecipient) {
      await ctx.db.patch("crmBroadcastRecipients", eligibleRecipient._id, {
        repliedAt: nowIso,
        updatedAt: nowIso,
      });
      const parentBroadcast = await ctx.db.get(
        "crmBroadcasts",
        eligibleRecipient.broadcastId,
      );
      if (parentBroadcast && parentBroadcast.workspaceId === args.workspaceId) {
        await ctx.db.patch("crmBroadcasts", parentBroadcast._id, {
          repliedCount: (parentBroadcast.repliedCount ?? 0) + 1,
          updatedAt: nowIso,
        });
      }
    }
  }

  const shouldAiReply =
    !isOptedOut &&
    conversation.mode === "ai" &&
    conversation.status !== "needs_human" &&
    conversation.status !== "closed";

  // Stop any active timed follow-up sequences for this contact on reply or opt-out.
  const activeEnrollments = await ctx.db
    .query("crmSequenceEnrollments")
    .withIndex("by_contact_and_status", (q) =>
      q.eq("contactId", contact._id).eq("status", "active"),
    )
    .take(25);
  for (const enr of activeEnrollments) {
    await ctx.db.patch("crmSequenceEnrollments", enr._id, {
      status: isOptedOut ? "opted_out" : "replied",
      updatedAt: nowIso,
    });
  }

  await ctx.scheduler.runAfter(0, internal.crm_automations.fireEventAutomations, {
    workspaceId: args.workspaceId,
    triggerType: "inbound_message",
    contactId: contact._id,
    conversationId: conversation._id,
  });
  if (createdContact) {
    await ctx.scheduler.runAfter(0, internal.crm_automations.fireEventAutomations, {
      workspaceId: args.workspaceId,
      triggerType: "new_lead",
      contactId: contact._id,
      conversationId: conversation._id,
    });
    await ctx.scheduler.runAfter(0, internal.trigger_runner.dispatchAppEventTriggers, {
      workspaceId: args.workspaceId,
      sourceSlug: "growth-agent",
      eventType: "New CRM Lead",
      sourceEvent: "New CRM Lead",
      payloadJson: JSON.stringify({
        event: "new_crm_lead",
        contactId: contact._id,
        conversationId: conversation._id,
        name: redactContactInfo(contact.name).slice(0, 120),
        stageId: contact.stageId,
        source: "whatsapp",
        createdAt: nowIso,
      }),
      idempotencyKey: `new_crm_lead:${contact._id}`,
    });
  }

  await scheduleIdleAiReview(ctx, conversation._id, nowIso);

  return {
    conversationId: conversation._id,
    contactId: contact._id,
    shouldAiReply,
    escalated,
    optedOut: isOptedOut,
    ...(optOutReply ? { optOutReply } : {}),
    operatorNotifications,
  };
}

export async function recordOutboundAiFromWhatsAppHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    conversationId: Id<"crmConversations">;
    agentId?: Id<"agents">;
    agentName?: string;
    content: string;
    externalMessageId?: string;
    deliveryStatus?: "queued" | "sent" | "delivered" | "read" | "failed";
    deliveryError?: string;
    replyToMessageId?: Id<"crmMessages">;
    replyToPreview?: string;
    interactivePayload?: InteractiveMessagePayload;
  },
) {
  const conversation = assertSameWorkspace(
    await ctx.db.get("crmConversations", args.conversationId),
    args.workspaceId,
    "Conversation",
  );
  await assertNotSuspended(ctx, conversation.workspaceId);
  const nowIso = new Date().toISOString();
  const content = args.content.slice(0, 4000);
  let interactivePatch: InteractiveMessagePayload | undefined;
  if (args.interactivePayload) {
    const sanitizedInteractive = sanitizeInteractivePayload(args.interactivePayload);
    if (sanitizedInteractive.ok) {
      interactivePatch = {
        ...sanitizedInteractive.payload,
        ...(typeof args.interactivePayload.fallbackTextUsed === "boolean"
          ? { fallbackTextUsed: args.interactivePayload.fallbackTextUsed }
          : {}),
      };
    }
  }

  const messageId = await ctx.db.insert("crmMessages", {
    workspaceId: conversation.workspaceId,
    conversationId: conversation._id,
    direction: "outbound_ai",
    senderAgentId: args.agentId,
    senderName: args.agentName?.trim().slice(0, 120),
    content,
    ...(args.externalMessageId
      ? { externalMessageId: args.externalMessageId.slice(0, 200) }
      : {}),
    ...(args.deliveryStatus ? { deliveryStatus: args.deliveryStatus } : {}),
    ...(args.deliveryError
      ? { deliveryError: args.deliveryError.slice(0, 300) }
      : {}),
    ...(args.replyToMessageId
      ? { replyToMessageId: args.replyToMessageId }
      : {}),
    ...(args.replyToPreview
      ? { replyToPreview: args.replyToPreview.slice(0, 140) }
      : {}),
    ...(interactivePatch ? { interactivePayload: interactivePatch } : {}),
    createdAt: nowIso,
  });

  await ctx.db.patch("crmConversations", conversation._id, {
    lastMessageAt: nowIso,
    lastMessagePreview: content.slice(0, 120),
    updatedAt: nowIso,
  });

  await scheduleIdleAiReview(ctx, conversation._id, nowIso);

  return messageId;
}

export async function saveConversationAiReviewInternalHandler(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"crmConversations">;
    aiReview: string;
  },
) {
  const conv = await ctx.db.get("crmConversations", args.conversationId);
  if (!conv) return null;
  const cleaned = args.aiReview
    .replace(/[*_`#>-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 260);
  if (!cleaned) return null;
  const nowIso = new Date().toISOString();
  await ctx.db.patch("crmConversations", conv._id, {
    aiReview: cleaned,
    aiReviewUpdatedAt: nowIso,
    aiReviewScheduledFor: undefined,
    updatedAt: nowIso,
  });
  return { updated: true };
}

export async function updateMessageDeliveryStatusHandler(
  ctx: MutationCtx,
  args: {
    crmMessageId?: Id<"crmMessages">;
    externalMessageId?: string;
    status: "queued" | "sent" | "delivered" | "read" | "failed";
    error?: string;
  },
) {
  let msg: Doc<"crmMessages"> | null = null;
  if (args.crmMessageId) {
    msg = await ctx.db.get("crmMessages", args.crmMessageId);
  } else if (args.externalMessageId) {
    msg = await ctx.db
      .query("crmMessages")
      .withIndex("by_external_id", (q) =>
        q.eq("externalMessageId", args.externalMessageId),
      )
      .first();
  }
  if (!msg) return { updated: false };

  const nowIso = new Date().toISOString();
  const currentRank = DELIVERY_RANK[msg.deliveryStatus ?? "queued"] ?? 0;
  const nextRank = DELIVERY_RANK[args.status] ?? 0;

  if (args.status === "failed") {
    if (msg.deliveryStatus === "delivered" || msg.deliveryStatus === "read") {
      return { updated: false };
    }
    await ctx.db.patch("crmMessages", msg._id, {
      ...(args.externalMessageId && !msg.externalMessageId
        ? { externalMessageId: args.externalMessageId.slice(0, 200) }
        : {}),
      deliveryStatus: "failed",
      ...(args.error ? { deliveryError: args.error.slice(0, 300) } : {}),
    });
    return { updated: true };
  }

  const shouldAdvance = nextRank > currentRank || !msg.deliveryStatus;
  const patch: Partial<Doc<"crmMessages">> = {};
  if (args.externalMessageId && !msg.externalMessageId) {
    patch.externalMessageId = args.externalMessageId.slice(0, 200);
  }
  if (shouldAdvance) {
    patch.deliveryStatus = args.status;
    if (args.status === "delivered" && !msg.deliveredAt) {
      patch.deliveredAt = nowIso;
    }
    if (args.status === "read") {
      if (!msg.deliveredAt) patch.deliveredAt = nowIso;
      if (!msg.readAt) patch.readAt = nowIso;
    }
  }

  if (Object.keys(patch).length > 0) {
    await ctx.db.patch("crmMessages", msg._id, patch);
    return { updated: true };
  }
  return { updated: false };
}
