import { defineTable } from "convex/server";
import { v } from "convex/values";

export const planIdValidator = v.union(
  v.literal("free"),
  v.literal("pro"),
  v.literal("team"),
  v.literal("enterprise"),
);
export const intervalValidator = v.union(v.literal("monthly"), v.literal("yearly"));

export const billingTables = {
  // No row means the Free plan.
  workspaceBilling: defineTable({
    workspaceId: v.id("workspaces"),
    plan: planIdValidator,
    interval: intervalValidator,
    cancelAtPeriodEnd: v.boolean(),
    // "admin" when the platform owner set the plan by hand.
    source: v.union(v.literal("self"), v.literal("admin")),
    updatedAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),
  // One row per workspace per UTC month, so quota checks never scan runs.
  usageCounters: defineTable({
    workspaceId: v.id("workspaces"),
    month: v.string(),
    messages: v.number(),
    proRuns: v.optional(v.number()),
    liteRuns: v.optional(v.number()),
  })
    .index("by_workspace_and_month", ["workspaceId", "month"])
    .index("by_month", ["month"]),
  // Per-run AI telemetry for /admin P50/P90 usage, retries, and Pro vs. Lite spend.
  aiRunTelemetry: defineTable({
    workspaceId: v.id("workspaces"),
    month: v.string(),
    tier: v.union(
      v.literal("lite"),
      v.literal("pro"),
      v.literal("image"),
      v.literal("voice"),
    ),
    model: v.string(),
    creditsCharged: v.number(),
    inputTokens: v.number(),
    outputTokens: v.number(),
    retries: v.number(),
    estimatedCostMicros: v.number(),
    fallbackToLite: v.boolean(),
    source: v.union(
      v.literal("chat"),
      v.literal("whatsapp"),
      v.literal("crm"),
      v.literal("image"),
    ),
    createdAt: v.string(),
  })
    .index("by_month", ["month"])
    .index("by_workspace_and_month", ["workspaceId", "month"]),
  // Zero-markup Meta WhatsApp pass-through ledger (kept separate from AI credits).
  metaPassThroughLedger: defineTable({
    workspaceId: v.id("workspaces"),
    month: v.string(),
    channelId: v.optional(v.id("whatsappChannels")),
    category: v.union(
      v.literal("service_free"),
      v.literal("utility"),
      v.literal("authentication"),
      v.literal("marketing"),
    ),
    messageCount: v.number(),
    metaCostCents: v.number(),
    markupCents: v.number(),
    createdAt: v.string(),
  })
    .index("by_month", ["month"])
    .index("by_workspace_and_month", ["workspaceId", "month"]),
  // Enterprise enquiries from the pricing page.
  salesLeads: defineTable({
    userId: v.id("users"),
    name: v.string(),
    email: v.string(),
    company: v.string(),
    teamSize: v.string(),
    message: v.string(),
  }).index("by_user", ["userId"]),
  // Peak-value double-sided AI credit referrals (+500 credits each, unlocked at 10 Won Deals or 50 Bookings).
  plgReferrals: defineTable({
    referrerWorkspaceId: v.id("workspaces"),
    referredWorkspaceId: v.id("workspaces"),
    bonusCredits: v.number(),
    status: v.union(v.literal("awarded")),
    createdAt: v.string(),
  })
    .index("by_referred", ["referredWorkspaceId"])
    .index("by_referrer", ["referrerWorkspaceId"]),
};
