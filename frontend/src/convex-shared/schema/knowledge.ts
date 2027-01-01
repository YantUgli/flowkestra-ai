import { defineTable } from "convex/server";
import { v } from "convex/values";

export const docVisibility = v.union(v.literal("internal"), v.literal("external"));

export const memoryAccessScope = v.union(
  v.literal("private"),
  v.literal("restricted"),
  v.literal("team"),
  v.literal("org"),
);

export const memoryLifecycleStatus = v.union(
  v.literal("proposed"),
  v.literal("active"),
  v.literal("superseded"),
  v.literal("retracted"),
  v.literal("expired"),
);

export const memoryAlternative = v.object({
  option: v.string(),
  reasonRejected: v.string(),
});

export const memoryKind = v.union(
  v.literal("decision"),
  v.literal("client_fact"),
  v.literal("preference"),
  v.literal("constraint"),
  v.literal("procedure"),
  v.literal("open_question"),
);

export const knowledgeTables = {
  // Document metadata only. The text lives in knowledgeChunks so list queries stay small.
  knowledgeDocs: defineTable({
    workspaceId: v.id("workspaces"),
    title: v.string(),
    storageId: v.optional(v.id("_storage")),
    fileName: v.optional(v.string()),
    mimeType: v.optional(v.string()),
    fileSize: v.optional(v.number()),
    summary: v.optional(v.string()),
    visibility: v.optional(docVisibility),
    accessScope: v.optional(memoryAccessScope),
    department: v.optional(v.string()),
    sourceRoomId: v.optional(v.id("rooms")),
    charCount: v.number(),
    chunkCount: v.number(),
    isDemo: v.optional(v.boolean()),
    content: v.optional(v.string()),
    icon: v.optional(v.string()),
    isFavorite: v.optional(v.boolean()),
    updatedAt: v.optional(v.string()),
    sourceKind: v.optional(
      v.union(
        v.literal("manual"),
        v.literal("foundation"),
        v.literal("strategy_report"),
        v.literal("strategy_session"),
      ),
    ),
    foundationStageId: v.optional(v.string()),
    foundationRoomId: v.optional(v.id("rooms")),
    foundationCanvasItemId: v.optional(v.id("projectCanvasItems")),
    strategySectionKey: v.optional(v.string()),
    strategySessionId: v.optional(v.id("strategySessions")),
    promotedModule: v.optional(v.string()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_foundation", ["workspaceId", "foundationStageId"])
    .index("by_workspace_and_strategy", ["workspaceId", "strategySectionKey"])
    .index("by_workspace_and_session", ["workspaceId", "strategySessionId"]),
  knowledgeChunks: defineTable({
    workspaceId: v.id("workspaces"),
    docId: v.id("knowledgeDocs"),
    title: v.string(),
    text: v.string(),
    visibility: v.optional(docVisibility),
    accessScope: v.optional(memoryAccessScope),
    /** Composite "${workspaceId}:${visibility}" key for atomic pre-filtered vector search. */
    vectorKey: v.optional(v.string()),
    embedding: v.optional(v.array(v.float64())),
  })
    .index("by_doc", ["docId"])
    .index("by_workspace", ["workspaceId"])
    .searchIndex("search_text", { searchField: "text", filterFields: ["workspaceId"] })
    .searchIndex("search_text_by_visibility", {
      searchField: "text",
      filterFields: ["workspaceId", "visibility"],
    })
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: 1536,
      filterFields: ["workspaceId", "vectorKey"],
    }),
  // Agent-specific reference files (searchable alongside company knowledge).
  agentDocs: defineTable({
    workspaceId: v.id("workspaces"),
    agentId: v.id("agents"),
    title: v.string(),
    storageId: v.optional(v.id("_storage")),
    fileName: v.optional(v.string()),
    mimeType: v.optional(v.string()),
    fileSize: v.optional(v.number()),
    summary: v.optional(v.string()),
    visibility: v.optional(docVisibility),
    accessScope: v.optional(memoryAccessScope),
    department: v.optional(v.string()),
    sourceRoomId: v.optional(v.id("rooms")),
    charCount: v.number(),
    chunkCount: v.number(),
  })
    .index("by_agent", ["agentId"])
    .index("by_workspace", ["workspaceId"]),
  agentChunks: defineTable({
    workspaceId: v.id("workspaces"),
    agentId: v.id("agents"),
    docId: v.id("agentDocs"),
    title: v.string(),
    text: v.string(),
    visibility: v.optional(docVisibility),
  })
    .index("by_doc", ["docId"])
    .searchIndex("search_text", { searchField: "text", filterFields: ["agentId"] })
    .searchIndex("search_text_by_visibility", {
      searchField: "text",
      filterFields: ["agentId", "visibility"],
    }),
  // Short facts an agent chose to keep. Ordered by _creationTime, oldest first.
  agentMemories: defineTable({
    workspaceId: v.id("workspaces"),
    agentId: v.id("agents"),
    text: v.string(),
    kind: v.optional(memoryKind),
    status: v.optional(memoryLifecycleStatus),
    rationale: v.optional(v.string()),
    alternatives: v.optional(v.array(memoryAlternative)),
    validFrom: v.optional(v.string()),
    validUntil: v.optional(v.string()),
    reviewAfter: v.optional(v.string()),
    supersededAt: v.optional(v.string()),
    supersededBy: v.optional(v.id("agentMemories")),
    confidence: v.optional(v.number()),
    sourceRoomName: v.optional(v.string()),
    sourceQuote: v.optional(v.string()),
    retractedReason: v.optional(v.string()),
    retractedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.string()),
    accessScope: v.optional(memoryAccessScope),
    updatedAt: v.optional(v.string()),
  })
    .index("by_agent", ["agentId"])
    .index("by_workspace", ["workspaceId"]),
  // Personal preferences & notes for one logged-in user inside one company.
  userMemories: defineTable({
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    text: v.string(),
    kind: v.optional(memoryKind),
    status: v.optional(memoryLifecycleStatus),
    validFrom: v.optional(v.string()),
    validUntil: v.optional(v.string()),
    reviewAfter: v.optional(v.string()),
    supersededAt: v.optional(v.string()),
    supersededBy: v.optional(v.id("userMemories")),
    updatedAt: v.optional(v.string()),
  }).index("by_workspace_and_user", ["workspaceId", "userId"]),
  knowledgeSettings: defineTable({
    workspaceId: v.id("workspaces"),
    ragEnabled: v.boolean(),
    topK: v.number(),
    memoryEnabled: v.boolean(),
    maxMemories: v.number(),
    reviewDaysDecision: v.optional(v.number()),
    reviewDaysFact: v.optional(v.number()),
    reviewDaysPreference: v.optional(v.number()),
    autoActivateConfidence: v.optional(v.number()),
  }).index("by_workspace", ["workspaceId"]),
  // Approved company-wide memories & decisions (inherited by Internal/Department projects).
  companyMemories: defineTable({
    workspaceId: v.id("workspaces"),
    text: v.string(),
    kind: v.optional(memoryKind),
    status: v.optional(memoryLifecycleStatus),
    rationale: v.optional(v.string()),
    alternatives: v.optional(v.array(memoryAlternative)),
    validFrom: v.optional(v.string()),
    validUntil: v.optional(v.string()),
    reviewAfter: v.optional(v.string()),
    sourceRoomId: v.optional(v.id("rooms")),
    sourceRoomName: v.optional(v.string()),
    sourceSessionKey: v.optional(v.string()),
    sourceQuote: v.optional(v.string()),
    confidence: v.optional(v.number()),
    accessScope: v.optional(memoryAccessScope),
    department: v.optional(v.string()),
    decidedByName: v.optional(v.string()),
    supersededAt: v.optional(v.string()),
    supersededBy: v.optional(v.id("companyMemories")),
    retractedReason: v.optional(v.string()),
    retractedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.string()),
    approvedBy: v.optional(v.id("users")),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.optional(v.string()),
    embedding: v.optional(v.array(v.float64())),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_status", ["workspaceId", "status"])
    .index("by_workspace_and_session_key", ["workspaceId", "sourceSessionKey"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: 1536,
      filterFields: ["workspaceId", "status"],
    }),
};
