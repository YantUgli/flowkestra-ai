import { defineTable } from "convex/server";
import { v } from "convex/values";

export const improvementTarget = v.union(
  v.literal("instructions"),
  v.literal("guardrail"),
  v.literal("skill"),
);

export const improvementStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("dismissed"),
);

export const improvementSourceKind = v.union(
  v.literal("accuracy_check"),
  v.literal("whatsapp_chat"),
  v.literal("test_chat"),
  v.literal("trigger_failure"),
  v.literal("lineage_block"),
  v.literal("manual_flag"),
  v.literal("scheduled_review"),
);

export const workforceRecommendationKind = v.union(
  v.literal("review_fix"),
  v.literal("hire_specialist"),
  v.literal("activate_paused"),
  v.literal("attach_vault"),
  v.literal("tune_capacity"),
);

export const workforceRecommendationStatus = v.union(
  v.literal("open"),
  v.literal("accepted"),
  v.literal("dismissed"),
);

export const ontologyTables = {
  /** Per-contact communication profile & bonding memory (e.g. WhatsApp senders). */
  contactProfiles: defineTable({
    workspaceId: v.id("workspaces"),
    agentId: v.id("agents"),
    remoteJid: v.string(),
    displayName: v.optional(v.string()),
    preferredLanguage: v.optional(v.string()),
    communicationStyle: v.optional(v.string()),
    summary: v.string(),
    interactionCount: v.number(),
    lastInteractionAt: v.string(),
  })
    .index("by_agent_and_jid", ["agentId", "remoteJid"])
    .index("by_workspace", ["workspaceId"]),

  /** Per-agent self-improvement settings & automated fix log. */
  autoImproveSettings: defineTable({
    workspaceId: v.id("workspaces"),
    agentId: v.id("agents"),
    enabled: v.boolean(),
    requireApproval: v.boolean(),
    frequency: v.union(v.literal("Daily"), v.literal("Weekly"), v.literal("Monthly")),
    lastAnalyzedAt: v.optional(v.string()),
    lastAutoHealScheduledAt: v.optional(v.number()),
  }).index("by_agent", ["agentId"]),

  agentImprovements: defineTable({
    workspaceId: v.id("workspaces"),
    agentId: v.id("agents"),
    title: v.string(),
    rationale: v.string(),
    targetField: improvementTarget,
    proposedContent: v.string(),
    skillDescription: v.optional(v.string()),
    status: improvementStatus,
    sourceKind: v.optional(improvementSourceKind),
    sourceLabel: v.optional(v.string()),
    evidenceSnippet: v.optional(v.string()),
    severity: v.optional(v.union(v.literal("high"), v.literal("medium"), v.literal("low"))),
    sourceRefId: v.optional(v.string()),
    appliedAutomatically: v.optional(v.boolean()),
    previousSnapshot: v.optional(v.string()),
    createdAt: v.string(),
    resolvedAt: v.optional(v.string()),
    revertedAt: v.optional(v.string()),
  })
    .index("by_agent", ["agentId"])
    .index("by_workspace", ["workspaceId"]),

  /** Proactive GIA workforce & health recommendations (zero-token signal scanner). */
  workforceRecommendations: defineTable({
    workspaceId: v.id("workspaces"),
    dedupKey: v.string(),
    kind: workforceRecommendationKind,
    severity: v.union(v.literal("high"), v.literal("medium"), v.literal("low")),
    title: v.string(),
    summary: v.string(),
    evidence: v.string(),
    targetAgentId: v.optional(v.id("agents")),
    improvementId: v.optional(v.id("agentImprovements")),
    actionLabel: v.string(),
    suggestedPrompt: v.optional(v.string()),
    status: workforceRecommendationStatus,
    createdAt: v.string(),
    updatedAt: v.string(),
    resolvedAt: v.optional(v.string()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_dedup", ["workspaceId", "dedupKey"]),
};
