import { defineTable } from "convex/server";
import { v } from "convex/values";

export const notificationKind = v.union(
  v.literal("human_handoff"),
  v.literal("trigger_approval"),
  v.literal("trigger_completed"),
  v.literal("memory_review"),
  v.literal("social_post_reminder"),
  v.literal("social_post_failed"),
);

export const notificationTables = {
  notifications: defineTable({
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    kind: notificationKind,
    title: v.string(),
    summary: v.string(),
    route: v.string(),
    agentId: v.optional(v.id("agents")),
    conversationId: v.optional(v.id("crmConversations")),
    triggerRunId: v.optional(v.id("triggerRuns")),
    readAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_workspace_and_user", ["workspaceId", "userId", "createdAt"])
    .index("by_workspace_and_conversation", ["workspaceId", "conversationId"]),
};
