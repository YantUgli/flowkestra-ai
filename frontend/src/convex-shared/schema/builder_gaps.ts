import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";

export const builderGapModule = v.union(
  v.literal("landing_page_studio"),
  v.literal("strategy_room"),
  v.literal("social_studio"),
  v.literal("forms_studio"),
  v.literal("crm_inbox"),
  v.literal("automations"),
  v.literal("meeting_room"),
  v.literal("agents_studio"),
  v.literal("back_office"),
  v.literal("other"),
);
export type BuilderGapModule = Infer<typeof builderGapModule>;

export const builderGapSeverity = v.union(
  v.literal("critical"),
  v.literal("high"),
  v.literal("medium"),
);
export type BuilderGapSeverity = Infer<typeof builderGapSeverity>;

export const builderGapStatus = v.union(
  v.literal("open"),
  v.literal("planned"),
  v.literal("built"),
  v.literal("verified"),
  v.literal("dismissed"),
);
export type BuilderGapStatus = Infer<typeof builderGapStatus>;

/** Lightweight inline card preview attached to a room message when an agent logs a gap. */
export const builderGapRefValidator = v.object({
  ticketId: v.id("builderGapTickets"),
  title: v.string(),
  module: builderGapModule,
  severity: builderGapSeverity,
  missingCapability: v.string(),
  status: builderGapStatus,
  createdAt: v.number(),
});
export type BuilderGapRef = Infer<typeof builderGapRefValidator>;

export const builderGapTables = {
  builderGapTickets: defineTable({
    workspaceId: v.optional(v.id("workspaces")),
    workspaceName: v.optional(v.string()),
    roomId: v.optional(v.id("rooms")),
    messageId: v.optional(v.id("roomMessages")),
    reportedByUserId: v.id("users"),
    reportedByAgentId: v.optional(v.id("agents")),
    reportedByAgentName: v.string(),
    title: v.string(),
    module: builderGapModule,
    severity: builderGapSeverity,
    status: builderGapStatus,
    screenPath: v.optional(v.string()),
    screenTitle: v.optional(v.string()),
    userGoal: v.string(),
    whatAgentTried: v.string(),
    missingCapability: v.string(),
    suggestedFix: v.optional(v.string()),
    devNotes: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    resolvedAt: v.optional(v.number()),
  })
    .index("by_status_and_updated", ["status", "updatedAt"])
    .index("by_module_and_created", ["module", "createdAt"])
    .index("by_created", ["createdAt"]),
};
