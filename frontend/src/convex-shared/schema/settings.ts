import { defineTable } from "convex/server";
import { v } from "convex/values";

export const notificationPrefs = v.object({
  productUpdates: v.boolean(),
  usageAlerts: v.boolean(),
  memberActivity: v.boolean(),
  weeklyDigest: v.boolean(),
});

export const settingsTables = {
  // Account-level preferences, one row per user.
  userSettings: defineTable({
    userId: v.id("users"),
    displayName: v.optional(v.string()),
    timezone: v.optional(v.string()),
    language: v.string(),
    density: v.union(v.literal("comfortable"), v.literal("compact")),
    avatarColor: v.string(),
    notifications: notificationPrefs,
    adaptToPersonalStyle: v.optional(v.boolean()),
    pendingEmail: v.optional(v.string()),
    pendingEmailCodeHash: v.optional(v.string()),
    pendingEmailExpiresAt: v.optional(v.number()),
  }).index("by_user", ["userId"]),
  // Defaults applied to agents created in a workspace.
  workspaceSettings: defineTable({
    workspaceId: v.id("workspaces"),
    defaultModel: v.union(v.literal("lite"), v.literal("pro")),
    defaultMaxRunsPerDay: v.number(),
    defaultMaxStepsPerRun: v.number(),
    billingCompanyName: v.optional(v.string()),
    billingEmail: v.optional(v.string()),
    billingTaxId: v.optional(v.string()),
    billingAddress: v.optional(v.string()),
    businessWhatsapp: v.optional(v.string()),
    enabledModules: v.optional(
      v.object({
        marketing: v.boolean(),
        creativeSocial: v.optional(v.boolean()),
        salesOps: v.boolean(),
        backOffice: v.boolean(),
        lounge: v.optional(v.boolean()),
      }),
    ),
    enabledTabs: v.optional(
      v.object({
        marketing: v.optional(
          v.object({
            overview: v.optional(v.boolean()),
            foundations: v.optional(v.boolean()),
            briefs: v.optional(v.boolean()),
            campaigns: v.optional(v.boolean()),
            links: v.optional(v.boolean()),
            forms: v.optional(v.boolean()),
            chatbots: v.optional(v.boolean()),
            broadcasts: v.optional(v.boolean()),
          }),
        ),
        creativeSocial: v.optional(
          v.object({
            landing: v.optional(v.boolean()),
            social: v.optional(v.boolean()),
            calendar: v.optional(v.boolean()),
            documents: v.optional(v.boolean()),
          }),
        ),
        salesOps: v.optional(
          v.object({
            overview: v.optional(v.boolean()),
            inbox: v.optional(v.boolean()),
            pipeline: v.optional(v.boolean()),
            contacts: v.optional(v.boolean()),
            bookings: v.optional(v.boolean()),
            automations: v.optional(v.boolean()),
            approvals: v.optional(v.boolean()),
            catalog: v.optional(v.boolean()),
            settings: v.optional(v.boolean()),
          }),
        ),
      }),
    ),
    /** Areas whose one-time GIA first-visit welcome has been dismissed or handled. */
    dismissedAreaGuides: v.optional(v.array(v.string())),
  }).index("by_workspace", ["workspaceId"]),
};
