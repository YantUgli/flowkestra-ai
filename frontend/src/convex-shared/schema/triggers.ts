import { defineTable } from "convex/server";
import { v } from "convex/values";

export const triggerTables = {
  agentTriggers: defineTable({
    workspaceId: v.id("workspaces"),
    agentId: v.id("agents"),
    slug: v.string(),
    kind: v.union(v.literal("scheduled"), v.literal("webhook"), v.literal("app")),
    name: v.string(),
    summary: v.string(),
    eventType: v.optional(v.string()),
    schedulePreset: v.optional(v.string()),
    timezone: v.optional(v.string()),
    message: v.string(),
    webhookSecret: v.optional(v.string()),
    enabled: v.boolean(),
    lastRunAt: v.optional(v.number()),
    nextRunAt: v.optional(v.number()),
    lastRunStatus: v.optional(
      v.union(
        v.literal("running"),
        v.literal("completed"),
        v.literal("waiting_approval"),
        v.literal("failed"),
        v.literal("skipped"),
      ),
    ),
    lastRunSummary: v.optional(v.string()),
    runCount: v.optional(v.number()),
    dailyRunDay: v.optional(v.string()),
    dailyRunCount: v.optional(v.number()),
    rateWindowMinute: v.optional(v.number()),
    rateWindowCount: v.optional(v.number()),
    safetyMode: v.optional(v.union(v.literal("approval"), v.literal("auto"))),
    notifyOnComplete: v.optional(v.boolean()),
    notifyManagerWhatsApp: v.optional(v.boolean()),
    createdBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_agent", ["agentId"])
    .index("by_workspace", ["workspaceId"])
    .index("by_enabled_and_next_run", ["enabled", "nextRunAt"])
    .index("by_workspace_and_kind", ["workspaceId", "kind"]),

  triggerRuns: defineTable({
    workspaceId: v.id("workspaces"),
    triggerId: v.id("agentTriggers"),
    agentId: v.id("agents"),
    triggerName: v.string(),
    kind: v.union(v.literal("scheduled"), v.literal("webhook"), v.literal("app")),
    sourceEvent: v.string(),
    status: v.union(
      v.literal("running"),
      v.literal("completed"),
      v.literal("waiting_approval"),
      v.literal("failed"),
      v.literal("skipped"),
    ),
    summary: v.string(),
    outputPreview: v.optional(v.string()),
    payloadDigest: v.optional(v.string()),
    idempotencyKey: v.optional(v.string()),
    creditsCharged: v.optional(v.number()),
    pendingProposal: v.optional(
      v.object({
        actionType: v.union(
          v.literal("send_whatsapp_team"),
          v.literal("post_room_message"),
          v.literal("create_crm_task"),
        ),
        title: v.string(),
        summary: v.string(),
        content: v.string(),
        targetPhone: v.optional(v.string()),
        roomId: v.optional(v.id("rooms")),
        contactId: v.optional(v.id("crmContacts")),
        resolvedBy: v.optional(v.id("users")),
        resolvedAt: v.optional(v.number()),
        decision: v.optional(v.union(v.literal("approved"), v.literal("rejected"))),
        rejectionReason: v.optional(v.string()),
      }),
    ),
    error: v.optional(v.string()),
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_trigger", ["triggerId", "startedAt"])
    .index("by_workspace", ["workspaceId", "startedAt"])
    .index("by_workspace_and_status", ["workspaceId", "status"])
    .index("by_trigger_idempotency", ["triggerId", "idempotencyKey"]),
};
