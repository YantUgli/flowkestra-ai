import { defineTable } from "convex/server";
import { v } from "convex/values";

export const blueprintTables = {
  workspaceBlueprints: defineTable({
    workspaceId: v.id("workspaces"),
    createdBy: v.id("users"),
    sourceSummary: v.string(),
    blueprintJson: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("applied"),
      v.literal("dismissed"),
    ),
    appliedSections: v.optional(v.array(v.string())),
    createdAt: v.string(),
    updatedAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),
};
