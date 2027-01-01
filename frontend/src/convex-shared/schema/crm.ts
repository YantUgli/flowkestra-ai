import { defineTable } from "convex/server";
import { v } from "convex/values";

export const crmStageValidator = v.object({
  id: v.string(),
  name: v.string(),
  color: v.string(),
  order: v.number(),
});

export const crmContactFieldType = v.union(
  v.literal("text"),
  v.literal("number"),
  v.literal("date"),
  v.literal("select"),
  v.literal("url"),
);

export const crmContactFieldDefinitionValidator = v.object({
  key: v.string(),
  label: v.string(),
  type: crmContactFieldType,
  options: v.optional(v.array(v.string())),
  required: v.optional(v.boolean()),
  order: v.number(),
});

export const crmContactSource = v.union(
  v.literal("whatsapp"),
  v.literal("manual"),
  v.literal("import"),
  v.literal("form"),
  v.literal("chatbot"),
);

export const crmRotatorMode = v.union(
  v.literal("round_robin"),
  v.literal("random"),
  v.literal("sequential"),
);

export const crmIntakeStatus = v.union(
  v.literal("active"),
  v.literal("paused"),
);

export const crmRotatorTrackingValidator = v.object({
  enabled: v.boolean(),
  triggerEvent: v.optional(v.string()),
  gtmContainerId: v.optional(v.string()),
  gtmContainerIds: v.optional(v.array(v.string())),
  metaPixelId: v.optional(v.string()),
  metaPixelIds: v.optional(v.array(v.string())),
  metaAccessToken: v.optional(v.string()),
  testEventCode: v.optional(v.string()),
  tiktokPixelIds: v.optional(v.array(v.string())),
  openMetaEvents: v.optional(v.array(v.string())),
  openGtmEnabled: v.optional(v.boolean()),
  openTiktokEvents: v.optional(v.array(v.string())),
  convertMetaEvents: v.optional(v.array(v.string())),
  convertGtmEnabled: v.optional(v.boolean()),
  convertTiktokEvents: v.optional(v.array(v.string())),
});

export const crmRotatorOperatorValidator = v.object({
  id: v.optional(v.string()),
  userId: v.optional(v.id("users")),
  name: v.string(),
  phone: v.string(),
  active: v.optional(v.boolean()),
  weight: v.optional(v.number()),
  avatarStorageId: v.optional(v.id("_storage")),
  roleLabel: v.optional(v.string()),
});

export const crmRotatorWidgetDesignValidator = v.object({
  embedStyle: v.optional(
    v.union(v.literal("floating_bubble"), v.literal("inline_card")),
  ),
  position: v.optional(
    v.union(v.literal("bottom_right"), v.literal("bottom_left")),
  ),
  avatarType: v.optional(
    v.union(v.literal("preset"), v.literal("upload")),
  ),
  avatarPreset: v.optional(
    v.union(
      v.literal("concierge"),
      v.literal("whatsapp"),
      v.literal("headset"),
      v.literal("sparkles"),
    ),
  ),
  avatarStorageId: v.optional(v.id("_storage")),
  brandName: v.optional(v.string()),
  greetingTitle: v.optional(v.string()),
  greetingMessage: v.optional(v.string()),
  ctaLabel: v.optional(v.string()),
  accentColor: v.optional(v.string()),
  surfaceTone: v.optional(
    v.union(v.literal("light"), v.literal("dark"), v.literal("warm")),
  ),
  showOnlineDot: v.optional(v.boolean()),
  showOperatorAvatars: v.optional(v.boolean()),
  bubbleLayout: v.optional(v.union(v.literal("single"), v.literal("team_stack"))),
  showRepLabels: v.optional(v.boolean()),
  bubbleAnimation: v.optional(
    v.union(
      v.literal("none"),
      v.literal("pulse_ring"),
      v.literal("float"),
      v.literal("soft_glow"),
    ),
  ),
  designNotes: v.optional(v.string()),
  useCustomCode: v.optional(v.boolean()),
  customBubbleHtml: v.optional(v.string()),
  customHtml: v.optional(v.string()),
  customCss: v.optional(v.string()),
});

export const crmFormFieldType = v.union(
  v.literal("text"),
  v.literal("email"),
  v.literal("phone"),
  v.literal("textarea"),
  v.literal("select"),
  v.literal("radio"),
  v.literal("checkbox"),
  v.literal("number"),
  v.literal("slider"),
  v.literal("date"),
  v.literal("datetime"),
  v.literal("url"),
  v.literal("file"),
);

export const crmFormFieldMapTo = v.union(
  v.literal("name"),
  v.literal("phone"),
  v.literal("email"),
  v.literal("company"),
  v.literal("notes"),
  v.literal("none"),
);

export const crmFormPricingMode = v.union(
  v.literal("none"),
  v.literal("fixed_option"),
  v.literal("per_unit"),
  v.literal("multiplier"),
);

export const crmFormAfterSubmitAction = v.union(
  v.literal("message"),
  v.literal("redirect"),
  v.literal("whatsapp"),
);

export const crmLeadFormFieldValidator = v.object({
  id: v.string(),
  label: v.string(),
  type: crmFormFieldType,
  required: v.boolean(),
  startNewStep: v.optional(v.boolean()),
  placeholder: v.optional(v.string()),
  options: v.optional(v.array(v.string())),
  mapTo: v.optional(crmFormFieldMapTo),
  helpText: v.optional(v.string()),
  defaultValue: v.optional(v.union(v.string(), v.number())),
  min: v.optional(v.number()),
  max: v.optional(v.number()),
  step: v.optional(v.number()),
  unitLabel: v.optional(v.string()),
  pricingMode: v.optional(crmFormPricingMode),
  unitPrice: v.optional(v.number()),
  optionPrices: v.optional(v.record(v.string(), v.number())),
});

export const crmFormDesignValidator = v.object({
  mode: v.optional(v.union(v.literal("form"), v.literal("quote_calculator"))),
  layout: v.optional(
    v.union(v.literal("centered"), v.literal("split_hero"), v.literal("compact")),
  ),
  formLayout: v.optional(v.union(v.literal("single"), v.literal("multi_step"))),
  nextButtonText: v.optional(v.string()),
  backButtonText: v.optional(v.string()),
  accentColor: v.optional(v.string()),
  surfaceTone: v.optional(
    v.union(v.literal("light"), v.literal("dark"), v.literal("warm")),
  ),
  badgeText: v.optional(v.string()),
  heroHighlight: v.optional(v.string()),
  currency: v.optional(v.string()),
  basePrice: v.optional(v.number()),
  estimateLabel: v.optional(v.string()),
  estimateRangePercent: v.optional(v.number()),
  depositPercent: v.optional(v.number()),
  showBreakdown: v.optional(v.boolean()),
  designNotes: v.optional(v.string()),
  useCustomCode: v.optional(v.boolean()),
  customHtml: v.optional(v.string()),
  customCss: v.optional(v.string()),
});

export const crmConversationMode = v.union(
  v.literal("ai"),
  v.literal("manual"),
);

export const crmConversationStatus = v.union(
  v.literal("open"),
  v.literal("needs_human"),
  v.literal("closed"),
);

export const crmMessageDirection = v.union(
  v.literal("inbound"),
  v.literal("outbound_ai"),
  v.literal("outbound_human"),
  v.literal("whisper"),
);

export const crmMediaKind = v.union(
  v.literal("image"),
  v.literal("pdf"),
  v.literal("document"),
  v.literal("audio"),
  v.literal("video"),
);

export const crmStageSuggestionStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("dismissed"),
);

export const crmTicketStage = v.union(
  v.literal("new"),
  v.literal("ai_investigating"),
  v.literal("waiting_customer"),
  v.literal("escalated_human"),
  v.literal("resolved"),
);

export const crmTicketPriority = v.union(
  v.literal("urgent"),
  v.literal("high"),
  v.literal("medium"),
  v.literal("low"),
);

export const crmTicketCategory = v.union(
  v.literal("billing_refund"),
  v.literal("delivery"),
  v.literal("technical"),
  v.literal("complaint"),
  v.literal("general"),
);

export const crmTicketSource = v.union(
  v.literal("whatsapp"),
  v.literal("chatbot"),
  v.literal("manual"),
  v.literal("ai_copilot"),
);

export const crmBroadcastStatus = v.union(
  v.literal("draft"),
  v.literal("queued"),
  v.literal("sending"),
  v.literal("paused"),
  v.literal("completed"),
  v.literal("stopped"),
  v.literal("failed"),
);

export const crmBroadcastPauseReason = v.union(
  v.literal("user"),
  v.literal("daily_limit"),
  v.literal("channel_offline"),
);

export const crmBroadcastRecipientStatus = v.union(
  v.literal("pending"),
  v.literal("sending"),
  v.literal("sent"),
  v.literal("failed"),
  v.literal("skipped"),
);

export const crmInteractivePayloadValidator = v.object({
  kind: v.union(v.literal("buttons"), v.literal("list")),
  header: v.optional(v.string()),
  body: v.string(),
  footer: v.optional(v.string()),
  buttons: v.optional(
    v.array(
      v.object({
        id: v.string(),
        title: v.string(),
      }),
    ),
  ),
  listButtonText: v.optional(v.string()),
  sections: v.optional(
    v.array(
      v.object({
        title: v.optional(v.string()),
        rows: v.array(
          v.object({
            id: v.string(),
            title: v.string(),
            description: v.optional(v.string()),
          }),
        ),
      }),
    ),
  ),
  fallbackTextUsed: v.optional(v.boolean()),
});

export const crmAutomationTriggerType = v.union(
  v.literal("schedule"),
  v.literal("new_lead"),
  v.literal("inbound_message"),
  v.literal("no_reply_hours"),
  v.literal("stage_changed"),
);

export const crmAutomationFrequency = v.union(
  v.literal("hourly"),
  v.literal("daily"),
  v.literal("weekly"),
  v.literal("custom_hours"),
);

export const crmAutomationConversationMode = v.union(
  v.literal("new"),
  v.literal("same"),
);

export const crmAutomationSafetyMode = v.union(
  v.literal("approval"),
  v.literal("auto"),
);

export const crmAutomationRunStatus = v.union(
  v.literal("running"),
  v.literal("completed"),
  v.literal("waiting_approval"),
  v.literal("failed"),
);

export const crmAutomationApprovalStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("dismissed"),
  v.literal("executed"),
  v.literal("failed"),
);

export const crmCalendarSlotKind = v.union(
  v.literal("open_slot"),
  v.literal("class_program"),
  v.literal("blocked"),
);

export const crmCalendarSlotRecurrence = v.union(
  v.literal("single"),
  v.literal("weekly"),
);

export const crmChatbotAvatarCharacter = v.union(
  v.literal("nova"),
  v.literal("aria"),
  v.literal("koda"),
  v.literal("pulse"),
  v.literal("pixel"),
  v.literal("upload"),
);

export const crmChatbotDesignValidator = v.object({
  avatarCharacter: crmChatbotAvatarCharacter,
  avatarStorageId: v.optional(v.id("_storage")),
  animateAvatar: v.boolean(),
  brandName: v.optional(v.string()),
  subtitle: v.optional(v.string()),
  accentColor: v.string(),
  surfaceTone: v.union(
    v.literal("light"),
    v.literal("warm"),
    v.literal("dark"),
  ),
  position: v.union(v.literal("bottom_right"), v.literal("bottom_left")),
  launcherLabel: v.optional(v.string()),
  showOnlineDot: v.boolean(),
});

export const crmTables = {
  crmPipelines: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    stages: v.array(crmStageValidator),
    isDefault: v.boolean(),
    createdAt: v.string(),
    updatedAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),

  crmCompanies: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    normalizedName: v.string(),
    domain: v.optional(v.string()),
    industry: v.optional(v.string()),
    size: v.optional(v.string()),
    website: v.optional(v.string()),
    phone: v.optional(v.string()),
    address: v.optional(v.string()),
    notes: v.optional(v.string()),
    tags: v.array(v.string()),
    assignedTo: v.optional(v.id("users")),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_normalized", ["workspaceId", "normalizedName"])
    .index("by_workspace_and_domain", ["workspaceId", "domain"]),

  crmContacts: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    company: v.optional(v.string()),
    companyId: v.optional(v.id("crmCompanies")),
    pipelineId: v.id("crmPipelines"),
    stageId: v.string(),
    dealValue: v.optional(v.number()),
    currency: v.optional(v.string()),
    tags: v.array(v.string()),
    customFields: v.optional(v.record(v.string(), v.string())),
    notes: v.optional(v.string()),
    assignedTo: v.optional(v.id("users")),
    assignedOperatorName: v.optional(v.string()),
    assignedOperatorPhone: v.optional(v.string()),
    source: crmContactSource,
    sourceFormId: v.optional(v.id("crmLeadForms")),
    sourceFormName: v.optional(v.string()),
    sourceRotatorId: v.optional(v.id("crmRotatorLinks")),
    sourceRotatorName: v.optional(v.string()),
    lastBroadcastId: v.optional(v.id("crmBroadcasts")),
    lastBroadcastName: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    wonAt: v.optional(v.string()),
    attributedToBrainAt: v.optional(v.string()),
    optedOut: v.optional(v.boolean()),
    optedOutAt: v.optional(v.string()),
    optOutReason: v.optional(v.string()),
    consentAudit: v.optional(
      v.object({
        serviceAccepted: v.boolean(),
        marketingAccepted: v.boolean(),
        crossBorderAccepted: v.boolean(),
        capturedAt: v.string(),
        regulation: v.string(),
      }),
    ),
    isDemo: v.optional(v.boolean()),
    lastContactedAt: v.optional(v.string()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_phone", ["workspaceId", "phone"])
    .index("by_workspace_and_company", ["workspaceId", "companyId"])
    .index("by_pipeline_and_stage", ["pipelineId", "stageId"]),

  crmConversations: defineTable({
    workspaceId: v.id("workspaces"),
    contactId: v.id("crmContacts"),
    channelId: v.id("whatsappChannels"),
    externalJid: v.string(),
    mode: crmConversationMode,
    status: crmConversationStatus,
    assignedTo: v.optional(v.id("users")),
    assignedOperatorName: v.optional(v.string()),
    assignedOperatorPhone: v.optional(v.string()),
    unreadCount: v.number(),
    lastMessageAt: v.string(),
    lastMessagePreview: v.optional(v.string()),
    /** Epoch ms of most recent customer inbound WhatsApp message (for Meta 24h Customer Service Window). */
    lastInboundAt: v.optional(v.number()),
    /** Epoch ms when 72h Click-to-WhatsApp Ad Free Entry Window expires. */
    ctwaFreeUntil: v.optional(v.number()),
    /** Quiet Campaign Capture Gate: "campaign_only" stays hidden from Inbox until a real conversation starts. */
    inboxVisibility: v.optional(
      v.union(v.literal("inbox"), v.literal("campaign_only")),
    ),
    campaignCaptureReason: v.optional(v.string()),
    routedAgentId: v.optional(v.id("agents")),
    escalationReason: v.optional(v.string()),
    handoffSummary: v.optional(v.string()),
    handoffStepsTaken: v.optional(v.array(v.string())),
    handoffAgentId: v.optional(v.id("agents")),
    handoffManagerUserId: v.optional(v.id("users")),
    handoffRequestedAt: v.optional(v.number()),
    handoffResolvedAt: v.optional(v.number()),
    handoffResolvedBy: v.optional(v.id("users")),
    handoffOutcome: v.optional(v.union(v.literal("claimed"), v.literal("returned_to_ai"))),
    labels: v.optional(v.array(v.string())),
    aiReview: v.optional(v.string()),
    aiReviewUpdatedAt: v.optional(v.string()),
    aiReviewScheduledFor: v.optional(v.number()),
    archived: v.optional(v.boolean()),
    muted: v.optional(v.boolean()),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace_and_last_message", ["workspaceId", "lastMessageAt"])
    .index("by_workspace_and_status", ["workspaceId", "status"])
    .index("by_channel_and_jid", ["channelId", "externalJid"])
    .index("by_contact", ["contactId"]),

  crmMessages: defineTable({
    workspaceId: v.id("workspaces"),
    conversationId: v.id("crmConversations"),
    direction: crmMessageDirection,
    senderUserId: v.optional(v.id("users")),
    senderAgentId: v.optional(v.id("agents")),
    senderName: v.optional(v.string()),
    content: v.string(),
    externalMessageId: v.optional(v.string()),
    deliveryStatus: v.optional(
      v.union(
        v.literal("queued"),
        v.literal("sent"),
        v.literal("delivered"),
        v.literal("read"),
        v.literal("failed"),
      ),
    ),
    deliveryError: v.optional(v.string()),
    deliveredAt: v.optional(v.string()),
    readAt: v.optional(v.string()),
    starred: v.optional(v.boolean()),
    reactions: v.optional(
      v.array(
        v.object({
          emoji: v.string(),
          by: v.string(),
        }),
      ),
    ),
    replyToMessageId: v.optional(v.id("crmMessages")),
    replyToPreview: v.optional(v.string()),
    forwardedFrom: v.optional(v.string()),
    mediaStorageId: v.optional(v.id("_storage")),
    mediaMimeType: v.optional(v.string()),
    mediaFileName: v.optional(v.string()),
    mediaSizeBytes: v.optional(v.number()),
    mediaKind: v.optional(crmMediaKind),
    transcriptText: v.optional(v.string()),
    transcriptStatus: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("done"),
        v.literal("failed"),
      ),
    ),
    interactivePayload: v.optional(crmInteractivePayloadValidator),
    interactiveReplyId: v.optional(v.string()),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_workspace", ["workspaceId"])
    .index("by_external_id", ["externalMessageId"]),

  crmQuickReplies: defineTable({
    workspaceId: v.id("workspaces"),
    shortcut: v.string(),
    title: v.string(),
    body: v.string(),
    createdAt: v.string(),
    updatedAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),

  crmTasks: defineTable({
    workspaceId: v.id("workspaces"),
    contactId: v.optional(v.id("crmContacts")),
    title: v.string(),
    description: v.optional(v.string()),
    dueAt: v.optional(v.string()),
    completed: v.boolean(),
    completedAt: v.optional(v.string()),
    assignedTo: v.optional(v.id("users")),
    createdBy: v.id("users"),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_contact", ["contactId"]),

  crmSettings: defineTable({
    workspaceId: v.id("workspaces"),
    escalationKeywords: v.array(v.string()),
    campaignCaptureEnabled: v.optional(v.boolean()),
    campaignTriggerKeywords: v.optional(v.array(v.string())),
    autoCreateContacts: v.boolean(),
    defaultCurrency: v.string(),
    deviceAlertEnabled: v.optional(v.boolean()),
    deviceAlertNumbers: v.optional(v.array(v.string())),
    deviceAlertWaitSeconds: v.optional(v.number()),
    deviceAlertCooldownMinutes: v.optional(v.number()),
    lastDeviceAlertAt: v.optional(v.string()),
    broadcastIntervalSeconds: v.optional(v.number()),
    broadcastJitterEnabled: v.optional(v.boolean()),
    broadcastDailyLimitEnabled: v.optional(v.boolean()),
    broadcastDailyLimit: v.optional(v.number()),
    broadcastDailySentCount: v.optional(v.number()),
    broadcastSentDay: v.optional(v.string()),
    restrictSalesToAssigned: v.optional(v.boolean()),
    slaReassignMinutes: v.optional(v.number()),
    metaPixelId: v.optional(v.string()),
    ga4MeasurementId: v.optional(v.string()),
    tiktokPixelId: v.optional(v.string()),
    webhookUrl: v.optional(v.string()),
    whatsappReceivingEnabled: v.optional(v.boolean()),
    tagDefinitions: v.optional(
      v.array(
        v.object({
          name: v.string(),
          color: v.string(),
        }),
      ),
    ),
    contactFieldDefinitions: v.optional(
      v.array(crmContactFieldDefinitionValidator),
    ),
    updatedAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),

  crmStageSuggestions: defineTable({
    workspaceId: v.id("workspaces"),
    contactId: v.id("crmContacts"),
    conversationId: v.optional(v.id("crmConversations")),
    fromStageId: v.string(),
    toStageId: v.string(),
    confidence: v.optional(v.number()),
    reason: v.string(),
    status: crmStageSuggestionStatus,
    resolvedBy: v.optional(v.id("users")),
    resolvedAt: v.optional(v.string()),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace_and_status", ["workspaceId", "status"])
    .index("by_contact", ["contactId"]),

  crmBroadcasts: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    channelId: v.optional(v.id("whatsappChannels")),
    templateId: v.optional(v.id("crmTemplates")),
    messageTemplate: v.string(),
    targetStageId: v.optional(v.string()),
    targetTag: v.optional(v.string()),
    recipientCount: v.number(),
    excludedOptOutCount: v.optional(v.number()),
    sentCount: v.number(),
    failedCount: v.number(),
    status: crmBroadcastStatus,
    intervalSeconds: v.optional(v.number()),
    randomJitter: v.optional(v.boolean()),
    pauseReason: v.optional(crmBroadcastPauseReason),
    resumeAt: v.optional(v.number()),
    nextRunAt: v.optional(v.number()),
    startedAt: v.optional(v.string()),
    repliedCount: v.optional(v.number()),
    freeWindowCount: v.optional(v.number()),
    paidTemplateCount: v.optional(v.number()),
    estimatedMetaCostCents: v.optional(v.number()),
    lastError: v.optional(v.string()),
    roiSavedToBrainAt: v.optional(v.string()),
    followUpSteps: v.optional(
      v.array(
        v.object({
          id: v.string(),
          delayHours: v.number(),
          messageTemplate: v.string(),
        }),
      ),
    ),
    createdBy: v.id("users"),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
    completedAt: v.optional(v.string()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_status", ["status"]),

  crmBroadcastRecipients: defineTable({
    workspaceId: v.id("workspaces"),
    broadcastId: v.id("crmBroadcasts"),
    contactId: v.id("crmContacts"),
    phone: v.string(),
    contactName: v.string(),
    contactCompany: v.optional(v.string()),
    initialStageId: v.string(),
    freeWindowActive: v.boolean(),
    status: crmBroadcastRecipientStatus,
    attempts: v.number(),
    nextAttemptAt: v.optional(v.number()),
    externalMessageId: v.optional(v.string()),
    error: v.optional(v.string()),
    sentAt: v.optional(v.string()),
    repliedAt: v.optional(v.string()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_broadcast_and_status", ["broadcastId", "status"])
    .index("by_broadcast", ["broadcastId"])
    .index("by_contact", ["contactId"])
    .index("by_workspace", ["workspaceId"]),

  crmInteractivePresets: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    kind: v.union(v.literal("buttons"), v.literal("list")),
    header: v.optional(v.string()),
    body: v.string(),
    footer: v.optional(v.string()),
    buttons: v.optional(
      v.array(
        v.object({
          id: v.string(),
          title: v.string(),
        }),
      ),
    ),
    listButtonText: v.optional(v.string()),
    sections: v.optional(
      v.array(
        v.object({
          title: v.optional(v.string()),
          rows: v.array(
            v.object({
              id: v.string(),
              title: v.string(),
              description: v.optional(v.string()),
            }),
          ),
        }),
      ),
    ),
    createdBy: v.optional(v.id("users")),
    createdAt: v.string(),
    updatedAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),

  crmTemplates: defineTable({
    workspaceId: v.id("workspaces"),
    channelId: v.optional(v.id("whatsappChannels")),
    name: v.string(),
    category: v.union(
      v.literal("marketing"),
      v.literal("utility"),
      v.literal("service"),
    ),
    language: v.string(),
    body: v.string(),
    variables: v.array(v.string()),
    status: v.union(
      v.literal("draft"),
      v.literal("approved"),
      v.literal("synced"),
    ),
    externalTemplateId: v.optional(v.string()),
    metaTemplateId: v.optional(v.string()),
    metaStatus: v.optional(
      v.union(
        v.literal("APPROVED"),
        v.literal("PENDING"),
        v.literal("REJECTED"),
        v.literal("PAUSED"),
        v.literal("DISABLED"),
      ),
    ),
    rejectionReason: v.optional(v.string()),
    lastSyncedAt: v.optional(v.string()),
    isDemo: v.optional(v.boolean()),
    createdBy: v.optional(v.id("users")),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_name", ["workspaceId", "name"]),

  crmRotatorLinks: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    slug: v.string(),
    mode: crmRotatorMode,
    status: crmIntakeStatus,
    companyChannelId: v.optional(v.id("whatsappChannels")),
    companyPhone: v.optional(v.string()),
    operators: v.array(crmRotatorOperatorValidator),
    messageTemplate: v.optional(v.string()),
    widgetDesign: v.optional(crmRotatorWidgetDesignValidator),
    tracking: v.optional(crmRotatorTrackingValidator),
    nextOperatorIndex: v.number(),
    clicks: v.number(),
    isDemo: v.optional(v.boolean()),
    createdBy: v.optional(v.id("users")),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_slug", ["slug"]),

  crmRotatorClicks: defineTable({
    workspaceId: v.id("workspaces"),
    rotatorId: v.id("crmRotatorLinks"),
    operatorId: v.optional(v.string()),
    operatorName: v.string(),
    operatorPhone: v.string(),
    operatorUserId: v.optional(v.id("users")),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    matchedContactId: v.optional(v.id("crmContacts")),
    createdAt: v.string(),
  }).index("by_workspace_and_created", ["workspaceId", "createdAt"]),

  crmLeadForms: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    slug: v.string(),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    status: crmIntakeStatus,
    pipelineId: v.id("crmPipelines"),
    stageId: v.string(),
    fields: v.array(crmLeadFormFieldValidator),
    design: v.optional(crmFormDesignValidator),
    submitButtonText: v.optional(v.string()),
    afterSubmitAction: crmFormAfterSubmitAction,
    successMessage: v.optional(v.string()),
    redirectUrl: v.optional(v.string()),
    whatsappNumber: v.optional(v.string()),
    whatsappMessageTemplate: v.optional(v.string()),
    whatsappChannelId: v.optional(v.id("whatsappChannels")),
    assigneeMode: v.optional(v.union(v.literal("none"), v.literal("rotator"))),
    rotationMode: v.optional(
      v.union(v.literal("round_robin"), v.literal("random")),
    ),
    operators: v.optional(v.array(crmRotatorOperatorValidator)),
    nextOperatorIndex: v.optional(v.number()),
    notifyAgentWhatsapp: v.optional(v.boolean()),
    tracking: v.optional(crmRotatorTrackingValidator),
    embedMode: v.optional(
      v.union(v.literal("form_only"), v.literal("full_page")),
    ),
    embedAutoResize: v.optional(v.boolean()),
    tags: v.optional(v.array(v.string())),
    unbundledConsent: v.optional(
      v.object({
        enabled: v.boolean(),
        requireServiceConsent: v.boolean(),
        serviceConsentLabel: v.optional(v.string()),
        marketingConsentEnabled: v.boolean(),
        marketingConsentLabel: v.optional(v.string()),
        crossBorderConsentEnabled: v.boolean(),
        crossBorderConsentLabel: v.optional(v.string()),
      }),
    ),
    hideWatermark: v.optional(v.boolean()),
    submissionsCount: v.number(),
    isDemo: v.optional(v.boolean()),
    createdBy: v.optional(v.id("users")),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_slug", ["slug"]),

  crmFormSessions: defineTable({
    workspaceId: v.id("workspaces"),
    formId: v.id("crmLeadForms"),
    formName: v.string(),
    formSlug: v.string(),
    sessionToken: v.string(),
    status: v.union(
      v.literal("started"),
      v.literal("abandoned"),
      v.literal("submitted"),
    ),
    stepReached: v.number(),
    totalSteps: v.number(),
    leadName: v.optional(v.string()),
    leadPhone: v.optional(v.string()),
    leadEmail: v.optional(v.string()),
    partialValues: v.optional(v.record(v.string(), v.string())),
    contactId: v.optional(v.id("crmContacts")),
    assignedTo: v.optional(v.id("users")),
    assignedOperatorName: v.optional(v.string()),
    assignedOperatorPhone: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    consentAudit: v.optional(
      v.object({
        serviceAccepted: v.boolean(),
        marketingAccepted: v.boolean(),
        crossBorderAccepted: v.boolean(),
        capturedAt: v.string(),
        regulation: v.string(),
      }),
    ),
    startedAt: v.string(),
    lastActiveAt: v.string(),
    submittedAt: v.optional(v.string()),
  })
    .index("by_workspace_and_active", ["workspaceId", "lastActiveAt"])
    .index("by_form_and_token", ["formId", "sessionToken"]),

  crmAutomations: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    enabled: v.boolean(),
    agentId: v.optional(v.id("agents")),
    conversationMode: crmAutomationConversationMode,
    safetyMode: crmAutomationSafetyMode,
    triggerType: crmAutomationTriggerType,
    scheduleFrequency: v.optional(crmAutomationFrequency),
    scheduleTime: v.optional(v.string()),
    scheduleWeekday: v.optional(v.number()),
    scheduleEveryHours: v.optional(v.number()),
    timezoneOffsetMinutes: v.optional(v.number()),
    noReplyHours: v.optional(v.number()),
    targetStageId: v.optional(v.string()),
    conditionField: v.optional(v.string()),
    conditionOp: v.optional(v.string()),
    conditionValue: v.optional(v.string()),
    deterministicAction: v.optional(v.string()),
    deterministicTarget: v.optional(v.string()),
    triggerKeywords: v.optional(v.string()),
    cooldownHours: v.optional(v.number()),
    actionPrepareQuote: v.optional(v.boolean()),
    actionQuoteTemplateId: v.optional(v.id("companyDocTemplates")),
    actionMoveStageId: v.optional(v.string()),
    actionAddLabel: v.optional(v.string()),
    instructions: v.string(),
    postToRightChat: v.boolean(),
    sendTeamDigest: v.boolean(),
    teamPhones: v.optional(v.array(v.string())),
    lastRunAt: v.optional(v.string()),
    lastRunStatus: v.optional(crmAutomationRunStatus),
    lastRunSummary: v.optional(v.string()),
    nextRunAt: v.optional(v.string()),
    runCount: v.number(),
    isDemo: v.optional(v.boolean()),
    createdBy: v.optional(v.id("users")),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_enabled", ["enabled"]),

  crmAutomationRuns: defineTable({
    workspaceId: v.id("workspaces"),
    automationId: v.id("crmAutomations"),
    automationName: v.string(),
    agentId: v.optional(v.id("agents")),
    agentName: v.optional(v.string()),
    triggerReason: v.string(),
    status: crmAutomationRunStatus,
    summary: v.string(),
    actionsTaken: v.array(
      v.object({
        kind: v.string(),
        label: v.string(),
        detail: v.optional(v.string()),
        status: v.union(
          v.literal("done"),
          v.literal("queued_approval"),
          v.literal("approved"),
          v.literal("dismissed"),
          v.literal("failed"),
        ),
      }),
    ),
    pendingApprovals: v.optional(
      v.array(
        v.object({
          id: v.string(),
          actionType: v.union(
            v.literal("send_whatsapp_reply"),
            v.literal("move_stage"),
            v.literal("create_broadcast"),
          ),
          title: v.string(),
          summary: v.string(),
          contactId: v.optional(v.id("crmContacts")),
          conversationId: v.optional(v.id("crmConversations")),
          stageId: v.optional(v.string()),
          messageText: v.optional(v.string()),
          broadcastName: v.optional(v.string()),
          status: crmAutomationApprovalStatus,
          resolvedAt: v.optional(v.string()),
          error: v.optional(v.string()),
        }),
      ),
    ),
    contextNotes: v.optional(v.string()),
    handledConversations: v.optional(
      v.array(
        v.object({
          conversationId: v.id("crmConversations"),
          lastMessageAt: v.string(),
        }),
      ),
    ),
    createdAt: v.string(),
    completedAt: v.optional(v.string()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_automation", ["automationId"]),

  crmWhatsappOutbox: defineTable({
    workspaceId: v.id("workspaces"),
    channelId: v.optional(v.id("whatsappChannels")),
    phone: v.string(),
    text: v.string(),
    kind: v.union(
      v.literal("team_digest"),
      v.literal("automation_reply"),
      v.literal("sequence_followup"),
    ),
    status: v.union(v.literal("pending"), v.literal("sent"), v.literal("failed")),
    error: v.optional(v.string()),
    createdAt: v.string(),
    sentAt: v.optional(v.string()),
  })
    .index("by_status", ["status"])
    .index("by_workspace", ["workspaceId"]),

  crmSequenceEnrollments: defineTable({
    workspaceId: v.id("workspaces"),
    broadcastId: v.id("crmBroadcasts"),
    contactId: v.id("crmContacts"),
    channelId: v.optional(v.id("whatsappChannels")),
    phone: v.string(),
    nextStepIndex: v.number(),
    nextRunAt: v.string(),
    status: v.union(
      v.literal("active"),
      v.literal("completed"),
      v.literal("replied"),
      v.literal("opted_out"),
      v.literal("cancelled"),
    ),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_status_and_next_run", ["status", "nextRunAt"])
    .index("by_contact_and_status", ["contactId", "status"])
    .index("by_broadcast", ["broadcastId"]),

  crmCatalogItems: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    category: v.optional(v.string()),
    price: v.number(),
    currency: v.string(),
    depositPercent: v.optional(v.number()),
    description: v.optional(v.string()),
    brochureUrl: v.optional(v.string()),
    active: v.boolean(),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),

  crmBookingPages: defineTable({
    workspaceId: v.id("workspaces"),
    pageType: v.optional(v.union(v.literal("appointment"), v.literal("program"))),
    name: v.string(),
    slug: v.string(),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    durationMinutes: v.number(),
    bufferMinutes: v.number(),
    workingDays: v.array(v.number()),
    startTime: v.string(),
    endTime: v.string(),
    blockedDates: v.optional(v.array(v.string())),
    timezoneOffsetMinutes: v.number(),
    locationType: v.union(
      v.literal("in_person"),
      v.literal("google_meet"),
      v.literal("whatsapp_call"),
    ),
    locationLabel: v.optional(v.string()),
    syncGoogleCalendar: v.boolean(),
    accentColor: v.optional(v.string()),
    pipelineId: v.optional(v.id("crmPipelines")),
    stageId: v.optional(v.string()),
    whatsappNumber: v.optional(v.string()),
    status: crmIntakeStatus,
    hideWatermark: v.optional(v.boolean()),
    bookingsCount: v.number(),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_slug", ["slug"]),

  crmCalendarSlots: defineTable({
    workspaceId: v.id("workspaces"),
    kind: crmCalendarSlotKind,
    title: v.string(),
    recurrence: crmCalendarSlotRecurrence,
    date: v.optional(v.string()),
    endDate: v.optional(v.string()),
    allDay: v.optional(v.boolean()),
    daysOfWeek: v.optional(v.array(v.number())),
    untilDate: v.optional(v.string()),
    startTime: v.string(),
    endTime: v.string(),
    capacity: v.optional(v.number()),
    bookingPageId: v.optional(v.id("crmBookingPages")),
    catalogItemId: v.optional(v.id("crmCatalogItems")),
    price: v.optional(v.number()),
    currency: v.optional(v.string()),
    autoTag: v.optional(v.string()),
    moveToStageId: v.optional(v.string()),
    hostName: v.optional(v.string()),
    locationLabel: v.optional(v.string()),
    notes: v.optional(v.string()),
    color: v.optional(v.string()),
    status: crmIntakeStatus,
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_date", ["workspaceId", "date"]),

  crmBookings: defineTable({
    workspaceId: v.id("workspaces"),
    bookingPageId: v.optional(v.id("crmBookingPages")),
    bookingPageName: v.optional(v.string()),
    calendarSlotId: v.optional(v.id("crmCalendarSlots")),
    contactId: v.optional(v.id("crmContacts")),
    assignedTo: v.optional(v.id("users")),
    customerName: v.string(),
    customerPhone: v.optional(v.string()),
    customerEmail: v.optional(v.string()),
    notes: v.optional(v.string()),
    startAt: v.string(),
    endAt: v.string(),
    allDay: v.optional(v.boolean()),
    rescheduledFrom: v.optional(v.string()),
    locationLabel: v.optional(v.string()),
    checkedIn: v.optional(v.boolean()),
    checkedInAt: v.optional(v.string()),
    dealAmount: v.optional(v.number()),
    currency: v.optional(v.string()),
    status: v.union(
      v.literal("confirmed"),
      v.literal("completed"),
      v.literal("cancelled"),
    ),
    googleEventId: v.optional(v.string()),
    googleEventLink: v.optional(v.string()),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_start", ["workspaceId", "startAt"])
    .index("by_page_and_start", ["bookingPageId", "startAt"])
    .index("by_calendar_slot_and_start", ["calendarSlotId", "startAt"]),

  crmChatbotWidgets: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    slug: v.string(),
    agentId: v.optional(v.id("agents")),
    status: crmIntakeStatus,
    welcomeMessage: v.string(),
    proactiveGreeting: v.optional(v.string()),
    proactiveDelaySeconds: v.optional(v.number()),
    starterPrompts: v.optional(v.array(v.string())),
    leadCaptureEnabled: v.boolean(),
    whatsappHandoffPhone: v.optional(v.string()),
    design: crmChatbotDesignValidator,
    sessionCount: v.number(),
    messageCount: v.number(),
    leadCount: v.number(),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_slug", ["slug"]),

  crmChatbotSessions: defineTable({
    workspaceId: v.id("workspaces"),
    chatbotId: v.id("crmChatbotWidgets"),
    sessionToken: v.string(),
    visitorName: v.optional(v.string()),
    visitorEmail: v.optional(v.string()),
    visitorPhone: v.optional(v.string()),
    contactId: v.optional(v.id("crmContacts")),
    messages: v.array(
      v.object({
        id: v.string(),
        role: v.union(v.literal("user"), v.literal("assistant")),
        content: v.string(),
        createdAt: v.string(),
      }),
    ),
    visitorMessageCount: v.number(),
    lastMessageAt: v.string(),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    createdAt: v.string(),
  })
    .index("by_chatbot", ["chatbotId", "lastMessageAt"])
    .index("by_workspace", ["workspaceId", "lastMessageAt"])
    .index("by_chatbot_and_token", ["chatbotId", "sessionToken"]),

  crmTickets: defineTable({
    workspaceId: v.id("workspaces"),
    ticketNumber: v.string(),
    contactId: v.id("crmContacts"),
    conversationId: v.optional(v.id("crmConversations")),
    title: v.string(),
    description: v.optional(v.string()),
    stage: v.union(
      v.literal("new"),
      v.literal("ai_investigating"),
      v.literal("waiting_customer"),
      v.literal("escalated_human"),
      v.literal("resolved"),
    ),
    priority: v.union(
      v.literal("urgent"),
      v.literal("high"),
      v.literal("medium"),
      v.literal("low"),
    ),
    category: v.union(
      v.literal("billing_refund"),
      v.literal("delivery"),
      v.literal("technical"),
      v.literal("complaint"),
      v.literal("general"),
    ),
    assignedTo: v.optional(v.id("users")),
    source: v.union(
      v.literal("whatsapp"),
      v.literal("chatbot"),
      v.literal("manual"),
      v.literal("ai_copilot"),
    ),
    createdByAi: v.boolean(),
    requiresHumanReview: v.boolean(),
    reviewReason: v.optional(v.string()),
    reviewedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.string()),
    resolutionSummary: v.optional(v.string()),
    slaDueAt: v.string(),
    resolvedAt: v.optional(v.string()),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_stage", ["workspaceId", "stage"])
    .index("by_contact", ["contactId"])
    .index("by_conversation", ["conversationId"]),
};
