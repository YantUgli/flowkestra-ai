import { defineTable } from "convex/server";
import { v } from "convex/values";

export const documentTables = {
  companyBrandKit: defineTable({
    workspaceId: v.id("workspaces"),
    companyName: v.string(),
    tagline: v.optional(v.string()),
    logoUrl: v.optional(v.string()),
    logoLightStorageId: v.optional(v.id("_storage")),
    logoLightUrl: v.optional(v.string()),
    logoDarkStorageId: v.optional(v.id("_storage")),
    logoDarkUrl: v.optional(v.string()),
    address: v.optional(v.string()),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    website: v.optional(v.string()),
    taxId: v.optional(v.string()),
    bankDetails: v.optional(v.string()),
    signatureName: v.optional(v.string()),
    signatureTitle: v.optional(v.string()),
    accentColor: v.optional(v.string()),
    brandVoiceTone: v.optional(
      v.union(
        v.literal("friendly"),
        v.literal("professional"),
        v.literal("casual"),
        v.literal("executive"),
      ),
    ),
    brandVoiceNotes: v.optional(v.string()),
    updatedAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),

  companyDocTemplates: defineTable({
    workspaceId: v.id("workspaces"),
    kind: v.union(
      v.literal("quotation"),
      v.literal("invoice"),
      v.literal("letter"),
      v.literal("proposal"),
    ),
    name: v.string(),
    prefix: v.string(),
    currency: v.string(),
    taxRate: v.number(),
    validityDays: v.number(),
    headerTitle: v.string(),
    introText: v.string(),
    termsText: v.string(),
    footerNote: v.string(),
    coverMessageTemplate: v.string(),
    isDefault: v.boolean(),
    updatedAt: v.string(),

    // Visual Document Studio fields (all optional, draft/published isolated)
    designHtml: v.optional(v.string()),
    designCss: v.optional(v.string()),
    designGoogleFonts: v.optional(v.array(v.string())),
    layoutPreset: v.optional(v.string()),
    designStatus: v.optional(
      v.union(
        v.literal("classic"),
        v.literal("draft"),
        v.literal("published"),
      ),
    ),
    publishedHtml: v.optional(v.string()),
    publishedCss: v.optional(v.string()),
    publishedGoogleFonts: v.optional(v.array(v.string())),
    sampleMergeValues: v.optional(
      v.array(
        v.object({
          key: v.string(),
          value: v.string(),
        }),
      ),
    ),
    draftUpdatedAt: v.optional(v.string()),
    publishedAt: v.optional(v.string()),
    publishedBy: v.optional(v.string()),
  }).index("by_workspace", ["workspaceId"]),

  businessDocuments: defineTable({
    workspaceId: v.id("workspaces"),
    docNumber: v.string(),
    kind: v.union(
      v.literal("quotation"),
      v.literal("invoice"),
      v.literal("letter"),
      v.literal("proposal"),
    ),
    templateId: v.optional(v.id("companyDocTemplates")),
    contactId: v.optional(v.id("crmContacts")),
    conversationId: v.optional(v.id("crmConversations")),
    customerName: v.string(),
    customerPhone: v.optional(v.string()),
    customerEmail: v.optional(v.string()),
    customerCompany: v.optional(v.string()),
    title: v.string(),
    items: v.array(
      v.object({
        name: v.string(),
        qty: v.number(),
        unitPrice: v.number(),
        total: v.number(),
        unit: v.optional(v.string()),
      }),
    ),
    bodyText: v.optional(v.string()),
    currency: v.string(),
    subtotal: v.number(),
    discount: v.number(),
    taxRate: v.number(),
    taxAmount: v.number(),
    total: v.number(),
    validUntil: v.optional(v.string()),
    status: v.union(
      v.literal("draft"),
      v.literal("waiting_approval"),
      v.literal("sent"),
      v.literal("accepted"),
      v.literal("paid"),
      v.literal("rejected"),
      v.literal("expired"),
    ),
    draftedBy: v.string(),
    approvedBy: v.optional(v.string()),
    approvedAt: v.optional(v.string()),
    sentAt: v.optional(v.string()),
    sourceKind: v.optional(
      v.union(
        v.literal("inbox_auto"),
        v.literal("inbox_manual"),
        v.literal("back_office"),
      ),
    ),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_contact", ["workspaceId", "contactId"])
    .index("by_workspace_conversation", ["workspaceId", "conversationId"]),

  approvalQueueItems: defineTable({
    workspaceId: v.id("workspaces"),
    kind: v.union(
      v.literal("quotation_send"),
      v.literal("invoice_send"),
      v.literal("letter_send"),
      v.literal("discount_override"),
    ),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected"),
    ),
    title: v.string(),
    summary: v.string(),
    documentId: v.optional(v.id("businessDocuments")),
    conversationId: v.optional(v.id("crmConversations")),
    contactId: v.optional(v.id("crmContacts")),
    customerName: v.string(),
    customerPhone: v.optional(v.string()),
    draftMessage: v.string(),
    requestedBy: v.string(),
    sourceRoute: v.optional(v.string()),
    reviewedBy: v.optional(v.string()),
    reviewedAt: v.optional(v.string()),
    rejectionReason: v.optional(v.string()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace_status", ["workspaceId", "status"])
    .index("by_workspace_conversation", ["workspaceId", "conversationId"]),
};
