import { defineTable } from "convex/server";
import { v } from "convex/values";
import { MAX_WHATSAPP_WORKSPACE_CHANNELS } from "../lib/whatsapp_rules";

export { MAX_WHATSAPP_WORKSPACE_CHANNELS };

export const whatsappStatus = v.union(
  v.literal("disconnected"),
  v.literal("qr_ready"),
  v.literal("connected"),
  v.literal("error"),
);

export const channelScope = v.union(
  v.literal("workspace"),
  v.literal("agent"),
);

export const channelRoutingMode = v.union(
  v.literal("single"),
  v.literal("team"),
);

export const channelRole = v.union(
  v.literal("crm"),
  v.literal("backup"),
  v.literal("internal"),
);

export const historyImportStatus = v.union(
  v.literal("pending_choice"),
  v.literal("importing"),
  v.literal("completed"),
  v.literal("skipped"),
  v.literal("unavailable"),
);

export const whatsappTransportMode = v.union(
  v.literal("qr"),
  v.literal("meta_cloud"),
  v.literal("meta_coexistence"),
);

export const channelTables = {
  whatsappChannels: defineTable({
    workspaceId: v.id("workspaces"),
    /** Legacy / dedicated agent owner (optional for workspace-owned channels). */
    agentId: v.optional(v.id("agents")),
    scope: v.optional(channelScope),
    label: v.optional(v.string()),
    /** Role of this WhatsApp line: crm (default), backup (standby), or internal (team Q&A & groups). */
    channelRole: v.optional(channelRole),
    /** Short department label such as "Sales", "Support", or "Operations" (max 40 chars). */
    department: v.optional(v.string()),
    /** Marks the workspace's primary Customer CRM WhatsApp line. */
    isPrimary: v.optional(v.boolean()),
    /** Opt-in silent history import status and counters for newly paired CRM/backup lines. */
    historyImportStatus: v.optional(historyImportStatus),
    historyImportWindowDays: v.optional(v.number()),
    historyImportCount: v.optional(v.number()),
    historyImportChatsCount: v.optional(v.number()),
    lastHistoryImportAt: v.optional(v.string()),
    historyBufferCount: v.optional(v.number()),
    routingMode: v.optional(channelRoutingMode),
    defaultAgentId: v.optional(v.id("agents")),
    allowedAgentIds: v.optional(v.array(v.id("agents"))),
    status: whatsappStatus,
    phoneNumber: v.optional(v.string()),
    displayName: v.optional(v.string()),
    qrDataUrl: v.optional(v.string()),
    lastError: v.optional(v.string()),
    autoReplyEnabled: v.boolean(),
    ignoreGroups: v.boolean(),
    dailyLimitEnabled: v.boolean(),
    dailyLimitCount: v.number(),
    dailySentCount: v.number(),
    dailySentDay: v.optional(v.string()),
    scheduleEnabled: v.boolean(),
    activeDays: v.array(v.number()),
    startHour: v.number(),
    endHour: v.number(),
    timezoneOffsetMinutes: v.number(),
    teamPhoneNumbers: v.optional(v.array(v.string())),
    /** WhatsApp connection mode: qr (default Baileys), meta_cloud (Official Meta Cloud API), or meta_coexistence. */
    transportMode: v.optional(whatsappTransportMode),
    metaPhoneNumberId: v.optional(v.string()),
    metaWabaId: v.optional(v.string()),
    metaAccessToken: v.optional(v.string()),
    metaVerifyToken: v.optional(v.string()),
    /** Meta Cost Optimizer: merge multi-paragraph AI responses into 1 clean WhatsApp bubble. */
    consolidateReplies: v.optional(v.boolean()),
    /** Meta 2026 Ancillary Bot Guardrails: restrict WhatsApp AI replies to scoped business tasks + handoff. */
    ancillaryGuardrailsEnabled: v.optional(v.boolean()),
    /** Phase 5: opt-in toggle allowing GIA to attach quick-reply buttons on Official Meta lines. */
    interactiveRepliesEnabled: v.optional(v.boolean()),
    isDemo: v.optional(v.boolean()),
    updatedAt: v.string(),
  })
    .index("by_agent", ["agentId"])
    .index("by_workspace", ["workspaceId"]),
  whatsappGroups: defineTable({
    workspaceId: v.id("workspaces"),
    channelId: v.id("whatsappChannels"),
    groupJid: v.string(),
    subject: v.string(),
    participantCount: v.optional(v.number()),
    /** Default-OFF allowlist toggle; AI only replies in enabled groups when @mentioned. */
    enabled: v.boolean(),
    lastMessageAt: v.optional(v.string()),
    updatedAt: v.string(),
  })
    .index("by_channel", ["channelId"])
    .index("by_channel_and_jid", ["channelId", "groupJid"])
    .index("by_workspace", ["workspaceId"]),
  whatsappChatReports: defineTable({
    workspaceId: v.id("workspaces"),
    channelId: v.optional(v.id("whatsappChannels")),
    departmentFilter: v.optional(v.string()),
    title: v.string(),
    rangePreset: v.optional(
      v.union(
        v.literal("30d"),
        v.literal("60d"),
        v.literal("90d"),
        v.literal("custom"),
      ),
    ),
    startDate: v.string(),
    endDate: v.string(),
    conversationCount: v.number(),
    messageCount: v.number(),
    executiveSummary: v.string(),
    topQuestions: v.array(
      v.object({
        question: v.string(),
        count: v.number(),
        example: v.optional(v.string()),
      }),
    ),
    objections: v.array(
      v.object({
        theme: v.string(),
        impact: v.optional(v.string()),
        example: v.optional(v.string()),
      }),
    ),
    buyingSignals: v.array(
      v.object({
        theme: v.string(),
        example: v.optional(v.string()),
      }),
    ),
    trendsAndMentions: v.array(
      v.object({
        topic: v.string(),
        detail: v.string(),
      }),
    ),
    sentimentNote: v.optional(v.string()),
    suggestedTraining: v.array(
      v.object({
        id: v.string(),
        kind: v.union(
          v.literal("faq"),
          v.literal("objection_reply"),
          v.literal("playbook"),
        ),
        title: v.string(),
        content: v.string(),
        sentToMemory: v.optional(v.boolean()),
      }),
    ),
    savedDocId: v.optional(v.id("knowledgeDocs")),
    createdBy: v.id("users"),
    createdAt: v.string(),
  }).index("by_workspace_and_created", ["workspaceId", "createdAt"]),
  agentChannelOverrides: defineTable({
    workspaceId: v.id("workspaces"),
    channelId: v.id("whatsappChannels"),
    agentId: v.id("agents"),
    scheduleEnabled: v.optional(v.boolean()),
    activeDays: v.optional(v.array(v.number())),
    startHour: v.optional(v.number()),
    endHour: v.optional(v.number()),
    dailyLimitEnabled: v.optional(v.boolean()),
    dailyLimitCount: v.optional(v.number()),
    dailySentCount: v.optional(v.number()),
    dailySentDay: v.optional(v.string()),
    updatedAt: v.string(),
  })
    .index("by_channel_and_agent", ["channelId", "agentId"])
    .index("by_agent", ["agentId"])
    .index("by_channel", ["channelId"])
    .index("by_workspace", ["workspaceId"]),
  whatsappMessages: defineTable({
    channelId: v.id("whatsappChannels"),
    agentId: v.id("agents"),
    workspaceId: v.id("workspaces"),
    remoteJid: v.string(),
    senderName: v.optional(v.string()),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    status: v.union(
      v.literal("received"),
      v.literal("replied"),
      v.literal("skipped"),
      v.literal("error"),
    ),
    note: v.optional(v.string()),
    createdAt: v.string(),
  })
    .index("by_channel", ["channelId"])
    .index("by_channel_and_jid", ["channelId", "remoteJid"]),
  whatsappApprovalTokens: defineTable({
    workspaceId: v.id("workspaces"),
    channelId: v.id("whatsappChannels"),
    code: v.string(),
    sourceKind: v.union(
      v.literal("document_approval"),
      v.literal("automation_proposal"),
      v.literal("stage_suggestion"),
      v.literal("brain_promotion"),
      v.literal("trigger_proposal"),
      v.literal("human_handoff"),
    ),
    sourceId: v.string(),
    subItemId: v.optional(v.string()),
    requiredRole: v.union(v.literal("editor"), v.literal("admin")),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected"),
      v.literal("expired"),
      v.literal("cancelled"),
    ),
    expiresAt: v.number(),
    resolvedByUserId: v.optional(v.id("users")),
    resolvedByPhone: v.optional(v.string()),
    resolvedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_workspace_and_code", ["workspaceId", "code"])
    .index("by_source", ["sourceKind", "sourceId"])
    .index("by_workspace_and_status", ["workspaceId", "status"]),
};
