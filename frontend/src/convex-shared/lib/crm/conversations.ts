import { ConvexError, type Infer } from "convex/values";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import type { crmConversationMode, crmConversationStatus } from "../../schema/crm";
import { requireEditorRole, requireMember } from "../auth";
import { assertNotSuspended } from "../billing";
import { cleanText } from "../validation";
import {
  sanitizeInteractivePayload,
  type InteractiveMessagePayload,
} from "../whatsapp_interactive";
import { resolveChannelRole } from "../whatsapp_rules";
import { assertRepCanAccessContact } from "./contacts";
import {
  defaultMediaPlaceholder,
  sanitizeMediaFileName,
  validateMediaFile,
  type MediaKind,
} from "./media_rules";
import {
  isConversationHiddenFromInbox,
} from "./campaign_capture_rules";
import {
  assertSameWorkspace,
  mergeUnifiedTags,
  normalizePhone,
} from "./shared";
import { scheduleIdleAiReview } from "./whatsapp_sync";

async function assertRepCanAccessConversation(
  ctx: Pick<QueryCtx, "db">,
  conversation: Doc<"crmConversations">,
  membership: Pick<Doc<"workspaceMembers">, "role" | "userId">,
): Promise<Doc<"crmContacts"> | null> {
  const contact = await ctx.db.get("crmContacts", conversation.contactId);
  await assertRepCanAccessContact(
    ctx,
    conversation.workspaceId,
    membership,
    contact ? contact.assignedTo : conversation.assignedTo,
  );
  return contact;
}

export async function listConversationsHandler(
  ctx: QueryCtx,
  args: {
    workspaceId: Id<"workspaces">;
    status?: Infer<typeof crmConversationStatus>;
    mode?: Infer<typeof crmConversationMode>;
  },
) {
  const { membership } = await requireMember(ctx, args.workspaceId);
  const settings = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .unique();
  const isRestrictedRep =
    Boolean(settings?.restrictSalesToAssigned) &&
    (membership.role === "member" || membership.role === "viewer");
  let conversations = await ctx.db
    .query("crmConversations")
    .withIndex("by_workspace_and_last_message", (q) =>
      q.eq("workspaceId", args.workspaceId),
    )
    .order("desc")
    .take(200);

  if (args.status) {
    conversations = conversations.filter((c) => c.status === args.status);
  }
  if (args.mode) {
    conversations = conversations.filter((c) => c.mode === args.mode);
  }
  conversations = conversations.filter((c) => !isConversationHiddenFromInbox(c));

  const uniqueChannelIds = Array.from(new Set(conversations.map((c) => c.channelId)));
  const [contacts, channelDocs] = await Promise.all([
    Promise.all(conversations.map((c) => ctx.db.get("crmContacts", c.contactId))),
    Promise.all(uniqueChannelIds.map((id) => ctx.db.get("whatsappChannels", id))),
  ]);
  const channelById = new Map<Id<"whatsappChannels">, Doc<"whatsappChannels">>();
  for (const ch of channelDocs) {
    if (ch && ch.workspaceId === args.workspaceId) {
      channelById.set(ch._id, ch);
    }
  }

  const mapped = conversations.map((conv, idx) => {
    const contact = contacts[idx];
    const channel = channelById.get(conv.channelId);
    return {
      ...conv,
      channelLabel: channel?.label ?? "Company WhatsApp",
      channelDepartment: channel?.department,
      channelRole: resolveChannelRole(channel?.channelRole),
      channelStatus: channel?.status,
      contact: contact
        ? {
            _id: contact._id,
            name: contact.name,
            phone: contact.phone,
            company: contact.company,
            stageId: contact.stageId,
            pipelineId: contact.pipelineId,
            assignedTo: contact.assignedTo,
            assignedOperatorName: contact.assignedOperatorName,
            source: contact.source,
            email: contact.email,
            dealValue: contact.dealValue,
            currency: contact.currency,
            notes: contact.notes,
            tags: mergeUnifiedTags(contact.tags, conv.labels),
            isDemo: contact.isDemo,
          }
        : null,
    };
  });
  if (isRestrictedRep) {
    return mapped.filter((c) => c.contact?.assignedTo === membership.userId);
  }
  return mapped;
}

export async function getInboxAttentionCountHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
): Promise<number> {
  const { membership } = await requireMember(ctx, args.workspaceId);
  const [settings, conversations] = await Promise.all([
    ctx.db
      .query("crmSettings")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .unique(),
    ctx.db
      .query("crmConversations")
      .withIndex("by_workspace_and_last_message", (q) =>
        q.eq("workspaceId", args.workspaceId),
      )
      .order("desc")
      .take(200),
  ]);
  const attention = conversations.filter(
    (c) =>
      !c.archived &&
      !isConversationHiddenFromInbox(c) &&
      (c.unreadCount > 0 || c.status === "needs_human"),
  );
  const isRestrictedRep =
    Boolean(settings?.restrictSalesToAssigned) &&
    (membership.role === "member" || membership.role === "viewer");
  if (!isRestrictedRep || attention.length === 0) {
    return attention.length;
  }
  const contacts = await Promise.all(
    attention.map((c) => ctx.db.get("crmContacts", c.contactId)),
  );
  return contacts.filter((c) => c?.assignedTo === membership.userId).length;
}

export async function getConversationHandler(
  ctx: QueryCtx,
  args: {
    conversationId: Id<"crmConversations">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const conversation = assertSameWorkspace(
    await ctx.db.get("crmConversations", args.conversationId),
    args.workspaceId,
    "Conversation",
  );
  const { membership } = await requireMember(ctx, conversation.workspaceId);
  const contact = await assertRepCanAccessConversation(
    ctx,
    conversation,
    membership,
  );

  const [channel, messages] = await Promise.all([
    ctx.db.get("whatsappChannels", conversation.channelId),
    ctx.db
      .query("crmMessages")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", conversation._id),
      )
      .order("asc")
      .take(250),
  ]);

  const messagesWithMedia = await Promise.all(
    messages.map(async (msg) => ({
      ...msg,
      mediaUrl: msg.mediaStorageId
        ? await ctx.storage.getUrl(msg.mediaStorageId)
        : null,
    })),
  );

  return {
    conversation,
    contact: contact
      ? {
          ...contact,
          tags: mergeUnifiedTags(contact.tags, conversation.labels),
        }
      : null,
    channel: channel
      ? {
          _id: channel._id,
          label: channel.label,
          department: channel.department,
          channelRole: resolveChannelRole(channel.channelRole),
          phoneNumber: channel.phoneNumber,
          status: channel.status,
        }
      : null,
    messages: messagesWithMedia,
  };
}

export async function markConversationReadHandler(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"crmConversations">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const conversation = assertSameWorkspace(
    await ctx.db.get("crmConversations", args.conversationId),
    args.workspaceId,
    "Conversation",
  );
  const { membership } = await requireEditorRole(ctx, conversation.workspaceId);
  await assertNotSuspended(ctx, conversation.workspaceId);
  await assertRepCanAccessConversation(ctx, conversation, membership);
  await ctx.db.patch("crmConversations", conversation._id, {
    unreadCount: 0,
    updatedAt: new Date().toISOString(),
  });
  return null;
}

export async function markConversationUnreadHandler(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"crmConversations">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const conversation = assertSameWorkspace(
    await ctx.db.get("crmConversations", args.conversationId),
    args.workspaceId,
    "Conversation",
  );
  const { membership } = await requireEditorRole(ctx, conversation.workspaceId);
  await assertNotSuspended(ctx, conversation.workspaceId);
  await assertRepCanAccessConversation(ctx, conversation, membership);
  await ctx.db.patch("crmConversations", conversation._id, {
    unreadCount: Math.max(1, conversation.unreadCount),
    updatedAt: new Date().toISOString(),
  });
  return null;
}

export async function assignConversationHandler(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"crmConversations">;
    workspaceId?: Id<"workspaces">;
    assignedTo?: Id<"users">;
  },
) {
  const conversation = assertSameWorkspace(
    await ctx.db.get("crmConversations", args.conversationId),
    args.workspaceId,
    "Conversation",
  );
  const { membership } = await requireEditorRole(ctx, conversation.workspaceId);
  await assertNotSuspended(ctx, conversation.workspaceId);
  await assertRepCanAccessConversation(ctx, conversation, membership);
  const nowIso = new Date().toISOString();
  await ctx.db.patch("crmConversations", conversation._id, {
    assignedTo: args.assignedTo,
    updatedAt: nowIso,
  });
  await ctx.db.patch("crmContacts", conversation.contactId, {
    assignedTo: args.assignedTo,
    updatedAt: nowIso,
  });
  return { conversationId: conversation._id, assignedTo: args.assignedTo ?? null };
}

export async function deleteConversationHandler(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"crmConversations">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const conversation = assertSameWorkspace(
    await ctx.db.get("crmConversations", args.conversationId),
    args.workspaceId,
    "Conversation",
  );
  const { membership } = await requireEditorRole(ctx, conversation.workspaceId);
  await assertNotSuspended(ctx, conversation.workspaceId);
  await assertRepCanAccessConversation(ctx, conversation, membership);

  const messages = await ctx.db
    .query("crmMessages")
    .withIndex("by_conversation", (q) =>
      q.eq("conversationId", conversation._id),
    )
    .collect();
  for (const msg of messages) {
    await ctx.db.delete("crmMessages", msg._id);
  }
  await ctx.db.delete("crmConversations", conversation._id);
  return null;
}

export async function setConversationModeHandler(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"crmConversations">;
    mode: Infer<typeof crmConversationMode>;
    workspaceId?: Id<"workspaces">;
  },
) {
  const conversation = assertSameWorkspace(
    await ctx.db.get("crmConversations", args.conversationId),
    args.workspaceId,
    "Conversation",
  );
  const { membership } = await requireEditorRole(ctx, conversation.workspaceId);
  await assertNotSuspended(ctx, conversation.workspaceId);
  await assertRepCanAccessConversation(ctx, conversation, membership);

  const patch: Partial<Doc<"crmConversations">> = {
    mode: args.mode,
    updatedAt: new Date().toISOString(),
  };
  if (args.mode === "ai") {
    patch.routedAgentId = undefined;
    if (conversation.status === "needs_human") {
      patch.status = "open";
      patch.escalationReason = undefined;
    }
  }

  await ctx.db.patch("crmConversations", conversation._id, patch);
  return conversation._id;
}

export async function setConversationStatusHandler(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"crmConversations">;
    status: Infer<typeof crmConversationStatus>;
    workspaceId?: Id<"workspaces">;
  },
) {
  const conversation = assertSameWorkspace(
    await ctx.db.get("crmConversations", args.conversationId),
    args.workspaceId,
    "Conversation",
  );
  const { membership } = await requireEditorRole(ctx, conversation.workspaceId);
  await assertNotSuspended(ctx, conversation.workspaceId);
  await assertRepCanAccessConversation(ctx, conversation, membership);

  await ctx.db.patch("crmConversations", conversation._id, {
    status: args.status,
    ...(args.status === "closed" ? { routedAgentId: undefined } : {}),
    updatedAt: new Date().toISOString(),
  });
  return conversation._id;
}

export async function sendHumanReplyHandler(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"crmConversations">;
    content: string;
    workspaceId?: Id<"workspaces">;
    externalMessageId?: string;
    deliveryStatus?: "queued" | "sent" | "delivered" | "read" | "failed";
    deliveryError?: string;
    replyToMessageId?: Id<"crmMessages">;
    replyToPreview?: string;
    mediaStorageId?: Id<"_storage">;
    mediaMimeType?: string;
    mediaFileName?: string;
    mediaSizeBytes?: number;
    mediaKind?: MediaKind;
    interactivePayload?: InteractiveMessagePayload;
  },
) {
  const conversation = assertSameWorkspace(
    await ctx.db.get("crmConversations", args.conversationId),
    args.workspaceId,
    "Conversation",
  );
  const { user, membership } = await requireEditorRole(
    ctx,
    conversation.workspaceId,
  );
  await assertNotSuspended(ctx, conversation.workspaceId);
  const contact = await assertRepCanAccessConversation(
    ctx,
    conversation,
    membership,
  );

  let mediaPatch: {
    mediaStorageId: Id<"_storage">;
    mediaMimeType: string;
    mediaFileName?: string;
    mediaSizeBytes: number;
    mediaKind: MediaKind;
  } | null = null;
  let content: string;

  let interactivePatch: InteractiveMessagePayload | undefined;
  if (args.interactivePayload) {
    const sanitizedInteractive = sanitizeInteractivePayload(args.interactivePayload);
    if (!sanitizedInteractive.ok) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: sanitizedInteractive.error,
      });
    }
    interactivePatch = {
      ...sanitizedInteractive.payload,
      ...(typeof args.interactivePayload.fallbackTextUsed === "boolean"
        ? { fallbackTextUsed: args.interactivePayload.fallbackTextUsed }
        : {}),
    };
  }

  if (args.mediaStorageId) {
    const metadata = await ctx.db.system.get("_storage", args.mediaStorageId);
    if (!metadata) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Uploaded attachment was not found. Please try uploading again.",
      });
    }
    const validation = validateMediaFile({
      mimeType: args.mediaMimeType || metadata.contentType || "",
      fileName: args.mediaFileName,
      sizeBytes: metadata.size,
    });
    if (!validation.ok) {
      throw new ConvexError({ code: "BAD_REQUEST", message: validation.error });
    }
    if (args.mediaKind && args.mediaKind !== validation.kind) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Attachment type does not match its file format.",
      });
    }
    const cleanFileName = sanitizeMediaFileName(args.mediaFileName);
    mediaPatch = {
      mediaStorageId: args.mediaStorageId,
      mediaMimeType: validation.mimeType,
      ...(cleanFileName ? { mediaFileName: cleanFileName } : {}),
      mediaSizeBytes: metadata.size,
      mediaKind: validation.kind,
    };
    const trimmed = args.content.trim();
    content = trimmed
      ? cleanText(trimmed, "Reply", { min: 1, max: 4000 })
      : defaultMediaPlaceholder(validation.kind, cleanFileName);
  } else if (interactivePatch && !args.content.trim()) {
    content = interactivePatch.body;
  } else {
    content = cleanText(args.content, "Reply", { min: 1, max: 4000 });
  }

  const nowIso = new Date().toISOString();

  const messageId = await ctx.db.insert("crmMessages", {
    workspaceId: conversation.workspaceId,
    conversationId: conversation._id,
    direction: "outbound_human",
    senderUserId: user._id,
    senderName: user.name ?? user.email ?? "Teammate",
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
    ...(mediaPatch ?? {}),
    ...(interactivePatch ? { interactivePayload: interactivePatch } : {}),
    createdAt: nowIso,
  });

  await ctx.db.patch("crmConversations", conversation._id, {
    mode: "manual",
    status: "open",
    inboxVisibility: "inbox",
    campaignCaptureReason: undefined,
    unreadCount: 0,
    lastMessageAt: nowIso,
    lastMessagePreview: content.slice(0, 120),
    escalationReason: undefined,
    updatedAt: nowIso,
  });

  await scheduleIdleAiReview(ctx, conversation._id, nowIso);

  if (contact) {
    await ctx.db.patch("crmContacts", contact._id, {
      lastContactedAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return messageId;
}

export async function addWhisperNoteHandler(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"crmConversations">;
    content: string;
    workspaceId?: Id<"workspaces">;
  },
) {
  const conversation = assertSameWorkspace(
    await ctx.db.get("crmConversations", args.conversationId),
    args.workspaceId,
    "Conversation",
  );
  const { user, membership } = await requireEditorRole(
    ctx,
    conversation.workspaceId,
  );
  await assertNotSuspended(ctx, conversation.workspaceId);
  await assertRepCanAccessConversation(ctx, conversation, membership);

  const content = cleanText(args.content, "Whisper note", {
    min: 1,
    max: 4000,
  });
  const nowIso = new Date().toISOString();

  const messageId = await ctx.db.insert("crmMessages", {
    workspaceId: conversation.workspaceId,
    conversationId: conversation._id,
    direction: "whisper",
    senderUserId: user._id,
    senderName: user.name ?? user.email ?? "Teammate",
    content,
    createdAt: nowIso,
  });

  await ctx.db.patch("crmConversations", conversation._id, {
    updatedAt: nowIso,
  });

  return messageId;
}

export async function startContactConversationHandler(
  ctx: MutationCtx,
  args: {
    contactId: Id<"crmContacts">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const contact = assertSameWorkspace(
    await ctx.db.get("crmContacts", args.contactId),
    args.workspaceId,
    "Contact",
  );
  const { membership } = await requireEditorRole(ctx, contact.workspaceId);
  await assertNotSuspended(ctx, contact.workspaceId);
  await assertRepCanAccessContact(
    ctx,
    contact.workspaceId,
    membership,
    contact.assignedTo,
  );

  const existing = await ctx.db
    .query("crmConversations")
    .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
    .first();
  if (existing) {
    if (isConversationHiddenFromInbox(existing)) {
      await ctx.db.patch("crmConversations", existing._id, {
        inboxVisibility: "inbox",
        campaignCaptureReason: undefined,
        updatedAt: new Date().toISOString(),
      });
    }
    return existing._id;
  }

  const nowIso = new Date().toISOString();
  const channels = await ctx.db
    .query("whatsappChannels")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", contact.workspaceId))
    .take(10);
  const preferredChannel =
    channels.find((c) => c.status === "connected") ?? channels[0];

  let channelId = preferredChannel?._id;
  if (!channelId) {
    channelId = await ctx.db.insert("whatsappChannels", {
      workspaceId: contact.workspaceId,
      scope: "workspace",
      label: "Main WhatsApp",
      status: "disconnected",
      autoReplyEnabled: false,
      ignoreGroups: true,
      dailyLimitEnabled: true,
      dailyLimitCount: 50,
      dailySentCount: 0,
      scheduleEnabled: false,
      activeDays: [1, 2, 3, 4, 5, 6],
      startHour: 9,
      endHour: 18,
      timezoneOffsetMinutes: 420,
      updatedAt: nowIso,
    });
  }

  const phoneDigits = normalizePhone(contact.phone);
  const externalJid = phoneDigits
    ? `${phoneDigits}@s.whatsapp.net`
    : `contact:${contact._id}`;

  return await ctx.db.insert("crmConversations", {
    workspaceId: contact.workspaceId,
    contactId: contact._id,
    channelId,
    externalJid,
    mode: "manual",
    status: "open",
    inboxVisibility: "inbox",
    ...(contact.assignedTo ? { assignedTo: contact.assignedTo } : {}),
    ...(contact.assignedOperatorName
      ? { assignedOperatorName: contact.assignedOperatorName }
      : {}),
    ...(contact.assignedOperatorPhone
      ? { assignedOperatorPhone: contact.assignedOperatorPhone }
      : {}),
    unreadCount: 0,
    lastMessageAt: nowIso,
    lastMessagePreview: contact.notes?.slice(0, 120),
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

export async function promoteConversationToInboxHandler(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"crmConversations">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const conversation = assertSameWorkspace(
    await ctx.db.get("crmConversations", args.conversationId),
    args.workspaceId,
    "Conversation",
  );
  const { membership } = await requireEditorRole(ctx, conversation.workspaceId);
  await assertNotSuspended(ctx, conversation.workspaceId);
  await assertRepCanAccessConversation(ctx, conversation, membership);

  const nowIso = new Date().toISOString();
  if (isConversationHiddenFromInbox(conversation)) {
    await ctx.db.patch("crmConversations", conversation._id, {
      inboxVisibility: "inbox",
      campaignCaptureReason: undefined,
      updatedAt: nowIso,
    });
    return { promoted: true, conversationId: conversation._id };
  }
  return { promoted: false, conversationId: conversation._id };
}

export async function getCopilotContextHandler(
  ctx: QueryCtx,
  args: { conversationId: Id<"crmConversations"> },
) {
  const conversation = await ctx.db.get(
    "crmConversations",
    args.conversationId,
  );
  if (!conversation) {
    throw new ConvexError({
      code: "NOT_FOUND",
      message: "Conversation not found",
    });
  }
  const { membership } = await requireMember(ctx, conversation.workspaceId);
  await assertNotSuspended(ctx, conversation.workspaceId);
  const contact = await assertRepCanAccessConversation(
    ctx,
    conversation,
    membership,
  );

  const messages = await ctx.db
    .query("crmMessages")
    .withIndex("by_conversation", (q) =>
      q.eq("conversationId", conversation._id),
    )
    .order("desc")
    .take(20);

  return {
    workspaceId: conversation.workspaceId,
    conversation,
    contact,
    messages: messages.reverse(),
  };
}

export async function getCopilotContextSystemInternalHandler(
  ctx: QueryCtx,
  args: { conversationId: Id<"crmConversations"> },
) {
  const conversation = await ctx.db.get(
    "crmConversations",
    args.conversationId,
  );
  if (!conversation) {
    return null;
  }
  await assertNotSuspended(ctx, conversation.workspaceId);

  const [contact, messages] = await Promise.all([
    ctx.db.get("crmContacts", conversation.contactId),
    ctx.db
      .query("crmMessages")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", conversation._id),
      )
      .order("desc")
      .take(20),
  ]);
  if (!contact) {
    return null;
  }

  return {
    workspaceId: conversation.workspaceId,
    conversation,
    contact,
    messages: messages.reverse(),
  };
}
