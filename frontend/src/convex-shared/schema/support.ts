import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";

export const supportReportKind = v.union(v.literal("bug"), v.literal("request"));
export type SupportReportKind = Infer<typeof supportReportKind>;

export const supportReportSeverity = v.union(
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
);
export type SupportReportSeverity = Infer<typeof supportReportSeverity>;

export const supportReportDraftStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("dismissed"),
);
export type SupportReportDraftStatus = Infer<typeof supportReportDraftStatus>;

export const supportAttachment = v.object({
  id: v.string(),
  storageId: v.id("_storage"),
  name: v.string(),
  contentType: v.string(),
  sizeBytes: v.number(),
  createdAt: v.number(),
});
export type SupportAttachment = Infer<typeof supportAttachment>;

export const supportReportDraft = v.object({
  id: v.string(),
  kind: supportReportKind,
  title: v.string(),
  summary: v.string(),
  stepsOrContext: v.optional(v.string()),
  pagePath: v.optional(v.string()),
  pageTitle: v.optional(v.string()),
  workspaceName: v.optional(v.string()),
  severity: v.optional(supportReportSeverity),
  screenshotUrl: v.optional(v.string()),
  screenshotStorageId: v.optional(v.id("_storage")),
  markdownBlock: v.string(),
  agentId: v.optional(v.id("agents")),
  agentName: v.optional(v.string()),
  status: supportReportDraftStatus,
  createdAt: v.number(),
  resolvedAt: v.optional(v.string()),
});
export type SupportReportDraft = Infer<typeof supportReportDraft>;

export const supportTables = {
  supportFeedbackDocs: defineTable({
    userId: v.id("users"),
    content: v.string(),
    entryCount: v.number(),
    attachments: v.optional(v.array(supportAttachment)),
    updatedAt: v.number(),
    lastAppendedAt: v.optional(v.number()),
  }).index("by_user", ["userId"]),

  supportFeedbackArchives: defineTable({
    userId: v.id("users"),
    title: v.string(),
    content: v.string(),
    entryCount: v.number(),
    attachments: v.optional(v.array(supportAttachment)),
    archivedAt: v.number(),
  }).index("by_user_and_archived_at", ["userId", "archivedAt"]),
};
