import { defineTable } from "convex/server";
import { v } from "convex/values";

export const marketingCampaignStatus = v.union(
  v.literal("draft"),
  v.literal("active"),
  v.literal("completed"),
);

export const funnelStageIdValidator = v.union(
  v.literal("attract"),
  v.literal("capture"),
  v.literal("nurture"),
  v.literal("convert"),
);

export const funnelAssetKindValidator = v.union(
  v.literal("social_post"),
  v.literal("landing_page"),
  v.literal("lead_form"),
  v.literal("rotator_link"),
  v.literal("broadcast"),
  v.literal("chatbot"),
  v.literal("quiet_capture"),
  v.literal("pipeline"),
  v.literal("external_ad"),
);

export const funnelCardStatusValidator = v.union(
  v.literal("not_started"),
  v.literal("draft"),
  v.literal("brief_sent"),
  v.literal("live"),
);

export const campaignMasterBriefValidator = v.object({
  goal: v.string(),
  audience: v.string(),
  offer: v.string(),
  guardrails: v.string(),
  timeline: v.string(),
  budget: v.string(),
  owner: v.string(),
  dueDate: v.string(),
  briefStatus: v.union(v.literal("draft"), v.literal("sent")),
  briefSentAt: v.optional(v.string()),
  linkedBriefId: v.optional(v.id("marketingBriefs")),
});

export const funnelCardValidator = v.object({
  id: v.string(),
  code: v.string(),
  title: v.string(),
  assetKind: funnelAssetKindValidator,
  toolLabel: v.string(),
  status: funnelCardStatusValidator,
  goal: v.string(),
  hook: v.string(),
  draftBrief: v.string(),
  cta: v.string(),
  owner: v.string(),
  dueDate: v.string(),
  briefSentAt: v.optional(v.string()),
  linkedBriefId: v.optional(v.id("marketingBriefs")),
  linkedAssetId: v.optional(v.string()),
  linkedAssetTitle: v.optional(v.string()),
  linkedAssetSlug: v.optional(v.string()),
  linkedAssetMode: v.optional(
    v.union(
      v.literal("live_shared"),
      v.literal("campaign_owned"),
      v.literal("external"),
    ),
  ),
  externalUrl: v.optional(v.string()),
  wiredToCardId: v.optional(v.string()),
  wiredUrl: v.optional(v.string()),
});

export const funnelStageValidator = v.object({
  id: funnelStageIdValidator,
  label: v.string(),
  cards: v.array(funnelCardValidator),
});

export const campaignDeliverableStatus = v.union(
  v.literal("pending"),
  v.literal("drafted"),
  v.literal("done"),
);

export const marketingDocFolder = v.union(
  v.literal("positioning"),
  v.literal("icp"),
  v.literal("offer"),
  v.literal("messaging"),
  v.literal("campaign"),
  v.literal("content"),
  v.literal("funnel"),
  v.literal("other"),
);

export const strategySourceBadge = v.union(
  v.literal("website"),
  v.literal("docs"),
  v.literal("ai_research"),
  v.literal("user_input"),
  v.literal("needs_confirm"),
);

export const strategySectionKeyValidator = v.union(
  v.literal("businessSummary"),
  v.literal("marketCompetitors"),
  v.literal("icpOffer"),
  v.literal("canvas"),
  v.literal("channelsQuickWins"),
);

export const strategyBusinessSummaryValidator = v.object({
  headline: v.string(),
  oneLiner: v.string(),
  coreOffer: v.string(),
  standoutAngle: v.string(),
  brandVoiceTags: v.array(v.string()),
  sources: v.array(strategySourceBadge),
  needsConfirm: v.boolean(),
});

export const strategyMarketCompetitorsValidator = v.object({
  marketSnapshot: v.string(),
  competitors: v.array(
    v.object({
      name: v.string(),
      positioning: v.string(),
      weakSpot: v.string(),
      yourOpening: v.string(),
      url: v.optional(v.string()),
    }),
  ),
  biggestOpportunity: v.string(),
  sources: v.array(strategySourceBadge),
  needsConfirm: v.boolean(),
});

export const strategyIcpOfferValidator = v.object({
  primaryBuyer: v.string(),
  roleOrProfile: v.string(),
  mainPain: v.string(),
  dreamOutcome: v.string(),
  corePromise: v.string(),
  objections: v.array(v.string()),
  sources: v.array(strategySourceBadge),
  needsConfirm: v.boolean(),
});

export const strategyCanvasValidator = v.object({
  valueProp: v.string(),
  customerSegments: v.string(),
  channels: v.string(),
  customerRelationships: v.string(),
  revenueStreams: v.string(),
  keyResources: v.string(),
  keyActivities: v.string(),
  keyPartners: v.string(),
  costStructure: v.string(),
  sources: v.array(strategySourceBadge),
  needsConfirm: v.boolean(),
});

export const strategyChannelsQuickWinsValidator = v.object({
  topChannels: v.array(
    v.object({
      channel: v.string(),
      whyItFits: v.string(),
      firstMove: v.string(),
    }),
  ),
  quickWins: v.array(
    v.object({
      title: v.string(),
      effort: v.union(v.literal("quick"), v.literal("medium")),
      impact: v.string(),
      nextStep: v.string(),
    }),
  ),
  sources: v.array(strategySourceBadge),
  needsConfirm: v.boolean(),
});

export const marketingBriefType = v.union(
  v.literal("landing_page"),
  v.literal("pitch_deck"),
  v.literal("social_posts"),
  v.literal("blog_article"),
  v.literal("youtube_script"),
  v.literal("campaign_broadcast"),
  v.literal("custom"),
);

export const briefSourceKind = v.union(
  v.literal("template"),
  v.literal("ai_custom"),
  v.literal("strategy_handoff"),
  v.literal("legacy_form"),
);

export const briefCardSegment = v.union(
  v.literal("all"),
  v.literal("b2b"),
  v.literal("b2c"),
);

export const briefTemplateCardValidator = v.object({
  cardId: v.string(),
  title: v.string(),
  hint: v.string(),
  placeholder: v.optional(v.string()),
  foundationCardKey: v.optional(v.string()),
  segment: v.optional(briefCardSegment),
});

export const briefTemplateGroupValidator = v.object({
  heading: v.string(),
  hint: v.string(),
  cards: v.array(briefTemplateCardValidator),
});

export const briefCardValidator = v.object({
  cardId: v.string(),
  title: v.string(),
  hint: v.string(),
  placeholder: v.optional(v.string()),
  content: v.string(),
  foundationCardKey: v.optional(v.string()),
  segment: v.optional(briefCardSegment),
  prefilledFromFoundation: v.optional(v.boolean()),
});

export const briefGroupValidator = v.object({
  heading: v.string(),
  hint: v.string(),
  cards: v.array(briefCardValidator),
});

export const marketingBriefStatus = v.union(
  v.literal("draft"),
  v.literal("ready_for_creative"),
  v.literal("sent"),
);

export const marketingBriefContentValidator = v.object({
  headline: v.string(),
  hook: v.string(),
  targetReader: v.string(),
  keyPoints: v.array(v.string()),
  sections: v.array(
    v.object({
      heading: v.string(),
      body: v.string(),
    }),
  ),
  cta: v.string(),
  creativeNotes: v.string(),
});

export const socialCanvasElementValidator = v.object({
  id: v.string(),
  kind: v.union(
    v.literal("text"),
    v.literal("pill"),
    v.literal("shape"),
    v.literal("image"),
  ),
  role: v.optional(
    v.union(
      v.literal("eyebrow"),
      v.literal("headline"),
      v.literal("body"),
      v.literal("cta"),
      v.literal("handle"),
      v.literal("custom"),
    ),
  ),
  x: v.number(),
  y: v.number(),
  width: v.number(),
  height: v.number(),
  rotation: v.optional(v.number()),
  opacity: v.optional(v.number()),
  locked: v.optional(v.boolean()),
  text: v.optional(v.string()),
  fontFamily: v.optional(v.string()),
  fontSize: v.optional(v.number()),
  fontWeight: v.optional(v.string()),
  fontStyle: v.optional(v.string()),
  textDecoration: v.optional(v.string()),
  uppercase: v.optional(v.boolean()),
  textAlign: v.optional(
    v.union(v.literal("left"), v.literal("center"), v.literal("right")),
  ),
  color: v.optional(v.string()),
  backgroundColor: v.optional(v.string()),
  borderColor: v.optional(v.string()),
  borderRadius: v.optional(v.number()),
  shapeType: v.optional(
    v.union(v.literal("rect"), v.literal("circle"), v.literal("line")),
  ),
  imageStorageId: v.optional(v.id("_storage")),
});

export const landingCanvasElementValidator = v.object({
  id: v.string(),
  kind: v.union(
    v.literal("text"),
    v.literal("button"),
    v.literal("shape"),
    v.literal("image"),
    v.literal("form_embed"),
    v.literal("whatsapp_cta"),
    v.literal("faq_list"),
  ),
  role: v.optional(v.string()),
  x: v.number(),
  y: v.number(),
  width: v.number(),
  height: v.number(),
  rotation: v.optional(v.number()),
  opacity: v.optional(v.number()),
  locked: v.optional(v.boolean()),
  text: v.optional(v.string()),
  fontFamily: v.optional(v.string()),
  fontSize: v.optional(v.number()),
  fontWeight: v.optional(v.string()),
  fontStyle: v.optional(v.string()),
  textDecoration: v.optional(v.string()),
  uppercase: v.optional(v.boolean()),
  textAlign: v.optional(
    v.union(v.literal("left"), v.literal("center"), v.literal("right")),
  ),
  lineHeight: v.optional(v.number()),
  letterSpacing: v.optional(v.number()),
  textEffect: v.optional(
    v.union(
      v.literal("none"),
      v.literal("shadow"),
      v.literal("lift"),
      v.literal("glow"),
      v.literal("outline"),
    ),
  ),
  animate: v.optional(
    v.union(
      v.literal("none"),
      v.literal("fade_up"),
      v.literal("zoom_in"),
      v.literal("slide_left"),
    ),
  ),
  color: v.optional(v.string()),
  backgroundColor: v.optional(v.string()),
  borderColor: v.optional(v.string()),
  borderRadius: v.optional(v.number()),
  shapeType: v.optional(
    v.union(
      v.literal("rect"),
      v.literal("circle"),
      v.literal("pill"),
      v.literal("line"),
    ),
  ),
  imageStorageId: v.optional(v.id("_storage")),
  href: v.optional(v.string()),
  formSlug: v.optional(v.string()),
  whatsappSlug: v.optional(v.string()),
  faqItems: v.optional(
    v.array(
      v.object({
        q: v.string(),
        a: v.string(),
      }),
    ),
  ),
});

export const landingSectionValidator = v.object({
  id: v.string(),
  name: v.string(),
  hidden: v.optional(v.boolean()),
  locked: v.optional(v.boolean()),
  heightPx: v.optional(v.number()),
  backgroundColor: v.string(),
  backgroundGradient: v.optional(v.string()),
  backgroundImageStorageId: v.optional(v.id("_storage")),
  overlayOpacity: v.optional(v.number()),
  elements: v.array(landingCanvasElementValidator),
});

export const socialContentPillarValidator = v.union(
  v.literal("tips"),
  v.literal("promo"),
  v.literal("proof"),
  v.literal("bts"),
  v.literal("engagement"),
);

export const socialEvergreenIntervalValidator = v.union(
  v.literal(30),
  v.literal(60),
  v.literal(90),
);

export const socialPostMetricsValidator = v.object({
  reach: v.optional(v.number()),
  likes: v.optional(v.number()),
  comments: v.optional(v.number()),
  saves: v.optional(v.number()),
  shares: v.optional(v.number()),
  clicks: v.optional(v.number()),
  recordedAt: v.string(),
});

export const socialRemindersConfigValidator = v.object({
  enabled: v.boolean(),
  leadMinutes: v.union(v.literal(15), v.literal(30), v.literal(60)),
  inAppBell: v.boolean(),
  whatsappEnabled: v.boolean(),
  emailEnabled: v.boolean(),
  recipientUserId: v.optional(v.id("users")),
});

export const marketingTables = {
  marketingCampaigns: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    slug: v.string(),
    reportSubtitle: v.optional(v.string()),
    goal: v.optional(v.string()),
    offerSummary: v.optional(v.string()),
    status: marketingCampaignStatus,
    roomId: v.optional(v.id("rooms")),
    proposedDeliverables: v.array(
      v.object({
        id: v.string(),
        title: v.string(),
        folder: marketingDocFolder,
        description: v.string(),
        status: campaignDeliverableStatus,
        docId: v.optional(v.id("marketingDocs")),
        canvasItemId: v.optional(v.id("projectCanvasItems")),
      }),
    ),
    planUpdatedAt: v.optional(v.string()),
    funnelBlueprint: v.optional(v.string()),
    masterBrief: v.optional(campaignMasterBriefValidator),
    funnelSteps: v.optional(v.array(funnelStageValidator)),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_slug", ["workspaceId", "slug"]),

  marketingDocs: defineTable({
    workspaceId: v.id("workspaces"),
    campaignId: v.optional(v.id("marketingCampaigns")),
    folder: marketingDocFolder,
    title: v.string(),
    content: v.string(),
    summary: v.optional(v.string()),
    status: v.union(v.literal("draft"), v.literal("active"), v.literal("archived")),
    foundationStageId: v.optional(v.string()),
    foundationCanvasItemId: v.optional(v.id("projectCanvasItems")),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_campaign", ["campaignId"]),

  growthChecklistItems: defineTable({
    workspaceId: v.id("workspaces"),
    scopeKey: v.string(),
    itemId: v.string(),
    status: v.union(
      v.literal("todo"),
      v.literal("in_progress"),
      v.literal("done"),
      v.literal("na"),
    ),
    progressPct: v.optional(v.number()),
    docTitle: v.optional(v.string()),
    note: v.optional(v.string()),
    linkUrl: v.optional(v.string()),
    updatedBy: v.optional(v.union(v.id("users"), v.literal("agent"))),
    isDemo: v.optional(v.boolean()),
    updatedAt: v.string(),
  })
    .index("by_workspace_and_scope", ["workspaceId", "scopeKey"])
    .index("by_workspace_scope_item", ["workspaceId", "scopeKey", "itemId"]),

  foundationCards: defineTable({
    workspaceId: v.id("workspaces"),
    stageId: v.string(),
    cardKey: v.string(),
    content: v.string(),
    status: v.union(v.literal("draft"), v.literal("synced")),
    sourceKind: v.optional(
      v.union(
        v.literal("manual"),
        v.literal("strategy_room"),
        v.literal("ai_framework"),
        v.literal("vault_migration"),
      ),
    ),
    updatedBy: v.optional(
      v.union(v.id("users"), v.literal("agent"), v.literal("strategy_sync")),
    ),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_stage", ["workspaceId", "stageId"])
    .index("by_workspace_and_card", ["workspaceId", "cardKey"]),

  socialPosts: defineTable({
    workspaceId: v.id("workspaces"),
    title: v.string(),
    platform: v.union(
      v.literal("instagram"),
      v.literal("tiktok"),
      v.literal("facebook"),
      v.literal("linkedin"),
    ),
    format: v.union(
      v.literal("single"),
      v.literal("carousel"),
      v.literal("reel_cover"),
      v.literal("story"),
    ),
    status: v.union(
      v.literal("idea"),
      v.literal("draft"),
      v.literal("needs_review"),
      v.literal("approved"),
      v.literal("scheduled"),
      v.literal("published"),
      v.literal("failed"),
    ),
    scheduledAt: v.optional(v.string()),
    publishedAt: v.optional(v.string()),
    reviewNote: v.optional(v.string()),
    reviewedByName: v.optional(v.string()),
    reviewedAt: v.optional(v.string()),
    campaignId: v.optional(v.id("marketingCampaigns")),
    templateId: v.string(),
    customTemplateId: v.optional(v.id("socialCustomTemplates")),
    styleRefId: v.optional(v.id("socialStyleReferences")),
    caption: v.string(),
    hashtags: v.array(v.string()),
    videoScript: v.optional(v.string()),
    slides: v.array(
      v.object({
        id: v.string(),
        eyebrow: v.optional(v.string()),
        headline: v.string(),
        body: v.optional(v.string()),
        cta: v.optional(v.string()),
        imageStorageId: v.optional(v.id("_storage")),
        backgroundColor: v.string(),
        textColor: v.string(),
        accentColor: v.string(),
        layout: v.string(),
        overlayOpacity: v.optional(v.number()),
        elements: v.optional(v.array(socialCanvasElementValidator)),
      }),
    ),
    brandHandle: v.optional(v.string()),
    aspectRatio: v.union(
      v.literal("1:1"),
      v.literal("4:5"),
      v.literal("9:16"),
      v.literal("16:9"),
    ),
    contentPillar: v.optional(socialContentPillarValidator),
    firstComment: v.optional(v.string()),
    evergreenEnabled: v.optional(v.boolean()),
    evergreenIntervalDays: v.optional(socialEvergreenIntervalValidator),
    evergreenSourcePostId: v.optional(v.id("socialPosts")),
    evergreenCycle: v.optional(v.number()),
    evergreenNextQueuedAt: v.optional(v.string()),
    publishError: v.optional(v.string()),
    publishAttempts: v.optional(v.number()),
    lastPublishAttemptAt: v.optional(v.string()),
    externalPostUrl: v.optional(v.string()),
    reminderSentFor: v.optional(v.string()),
    overdueAlertSentFor: v.optional(v.string()),
    metrics: v.optional(socialPostMetricsValidator),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_schedule", ["workspaceId", "scheduledAt"])
    .index("by_status", ["status"]),

  socialPostingPlans: defineTable({
    workspaceId: v.id("workspaces"),
    timezone: v.optional(v.string()),
    weeklyTargets: v.object({
      instagram: v.number(),
      tiktok: v.number(),
      facebook: v.number(),
      linkedin: v.number(),
    }),
    pillarMix: v.object({
      tips: v.number(),
      promo: v.number(),
      proof: v.number(),
      bts: v.number(),
      engagement: v.number(),
    }),
    preferredHours: v.optional(
      v.object({
        instagram: v.array(v.string()),
        tiktok: v.array(v.string()),
        facebook: v.array(v.string()),
        linkedin: v.array(v.string()),
      }),
    ),
    reminders: v.optional(socialRemindersConfigValidator),
    updatedAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),

  socialReviewLinks: defineTable({
    workspaceId: v.id("workspaces"),
    title: v.string(),
    tokenHash: v.string(),
    tokenPrefix: v.string(),
    campaignId: v.optional(v.id("marketingCampaigns")),
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
    includeIdeas: v.boolean(),
    expiresAt: v.string(),
    revokedAt: v.optional(v.string()),
    createdBy: v.id("users"),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_token_hash", ["tokenHash"]),

  socialCustomTemplates: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    category: v.string(),
    replacesBuiltInId: v.optional(v.string()),
    imageStorageId: v.id("_storage"),
    defaultBackgroundColor: v.string(),
    defaultTextColor: v.string(),
    defaultAccentColor: v.string(),
    elements: v.optional(v.array(socialCanvasElementValidator)),
    aspectRatio: v.union(
      v.literal("1:1"),
      v.literal("4:5"),
      v.literal("9:16"),
      v.literal("16:9"),
    ),
    createdAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),

  socialStyleReferences: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    sourceType: v.union(v.literal("pinterest_url"), v.literal("upload")),
    sourceUrl: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    palette: v.object({
      backgroundColor: v.string(),
      textColor: v.string(),
      accentColor: v.string(),
    }),
    vibe: v.string(),
    typographyStyle: v.string(),
    layoutNotes: v.string(),
    createdAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),

  landingPages: defineTable({
    workspaceId: v.id("workspaces"),
    title: v.string(),
    slug: v.string(),
    status: v.union(v.literal("draft"), v.literal("published")),
    renderMode: v.optional(v.union(v.literal("canva"), v.literal("html"))),
    htmlContent: v.optional(v.string()),
    cssContent: v.optional(v.string()),
    googleFonts: v.optional(v.array(v.string())),
    referenceUrl: v.optional(v.string()),
    referenceMode: v.optional(v.union(v.literal("style"), v.literal("clone"))),
    floatingOverlays: v.optional(v.array(landingCanvasElementValidator)),
    campaignId: v.optional(v.id("marketingCampaigns")),
    templateId: v.optional(v.string()),
    referenceImageStorageId: v.optional(v.id("_storage")),
    seoTitle: v.optional(v.string()),
    seoDescription: v.optional(v.string()),
    ogImageStorageId: v.optional(v.id("_storage")),
    ogImageUrl: v.optional(v.string()),
    faviconStorageId: v.optional(v.id("_storage")),
    faviconUrl: v.optional(v.string()),
    showNavigation: v.optional(v.boolean()),
    resizeInMobile: v.optional(v.boolean()),
    accentColor: v.string(),
    floatingChatbotSlug: v.optional(v.string()),
    floatingWhatsappSlug: v.optional(v.string()),
    sections: v.array(landingSectionValidator),
    publishedSnapshot: v.optional(
      v.object({
        title: v.string(),
        slug: v.string(),
        htmlContent: v.optional(v.string()),
        cssContent: v.optional(v.string()),
        accentColor: v.string(),
        publishedAt: v.string(),
      }),
    ),
    versionSnapshots: v.optional(
      v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          createdAt: v.string(),
          title: v.string(),
          htmlContent: v.optional(v.string()),
          cssContent: v.optional(v.string()),
          googleFonts: v.optional(v.array(v.string())),
          accentColor: v.string(),
        }),
      ),
    ),
    viewsCount: v.optional(v.number()),
    publishedAt: v.optional(v.string()),
    isDemo: v.optional(v.boolean()),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_slug", ["slug"]),

  marketingStrategyReports: defineTable({
    workspaceId: v.id("workspaces"),
    roomId: v.optional(v.id("rooms")),
    status: v.union(
      v.literal("empty"),
      v.literal("scanning"),
      v.literal("draft"),
      v.literal("approved"),
    ),
    sourceWebsiteUrl: v.optional(v.string()),
    sourceSocialHandle: v.optional(v.string()),
    sourceVaultDocIds: v.optional(v.array(v.id("knowledgeDocs"))),
    sourceUploadedDocs: v.optional(
      v.array(
        v.object({
          title: v.string(),
          text: v.string(),
        }),
      ),
    ),
    quickAnswers: v.optional(
      v.object({
        whatYouSell: v.string(),
        whoBuys: v.string(),
        brandTone: v.string(),
      }),
    ),
    lastScannedAt: v.optional(v.string()),
    lastScanError: v.optional(v.string()),
    scanProgressLabel: v.optional(v.string()),
    reportUpdatedAt: v.optional(v.string()),
    businessSummary: v.optional(strategyBusinessSummaryValidator),
    marketCompetitors: v.optional(strategyMarketCompetitorsValidator),
    icpOffer: v.optional(strategyIcpOfferValidator),
    canvas: v.optional(strategyCanvasValidator),
    channelsQuickWins: v.optional(strategyChannelsQuickWinsValidator),
    syncedFoundationStages: v.optional(v.array(v.string())),
    lockedSections: v.optional(v.array(strategySectionKeyValidator)),
    statusBeforeScan: v.optional(
      v.union(v.literal("empty"), v.literal("draft"), v.literal("approved")),
    ),
    createdAt: v.string(),
    updatedAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),

  marketingBriefs: defineTable({
    workspaceId: v.id("workspaces"),
    briefType: marketingBriefType,
    templateSlug: v.optional(v.string()),
    title: v.string(),
    summary: v.optional(v.string()),
    reportSubtitle: v.optional(v.string()),
    rationale: v.optional(v.string()),
    goalPrompt: v.string(),
    targetAudience: v.optional(v.string()),
    toneOverride: v.optional(v.string()),
    status: marketingBriefStatus,
    sourceKind: v.optional(briefSourceKind),
    sourceSessionId: v.optional(v.id("strategySessions")),
    usedStrategyReport: v.boolean(),
    contextSources: v.array(v.string()),
    groups: v.optional(v.array(briefGroupValidator)),
    content: marketingBriefContentValidator,
    createdBy: v.optional(v.union(v.id("users"), v.literal("agent"))),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_type", ["workspaceId", "briefType"])
    .index("by_workspace_and_updated", ["workspaceId", "updatedAt"]),

  /** Reusable custom Client Brief formats saved inside Briefs (kept separate from Strategy Room). */
  briefTemplates: defineTable({
    workspaceId: v.id("workspaces"),
    slug: v.string(),
    title: v.string(),
    summary: v.string(),
    briefType: marketingBriefType,
    pinned: v.boolean(),
    isBuiltIn: v.boolean(),
    groups: v.array(briefTemplateGroupValidator),
    createdBy: v.optional(v.union(v.id("users"), v.literal("agent"))),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_slug", ["workspaceId", "slug"]),

  /** Reusable custom Campaign launch playbooks saved inside Campaigns (isolated from Strategy Room & Briefs). */
  campaignTemplates: defineTable({
    workspaceId: v.id("workspaces"),
    slug: v.string(),
    title: v.string(),
    summary: v.string(),
    defaultGoal: v.optional(v.string()),
    pinned: v.boolean(),
    isBuiltIn: v.boolean(),
    deliverables: v.array(
      v.object({
        title: v.string(),
        folder: marketingDocFolder,
        description: v.string(),
      }),
    ),
    createdBy: v.optional(v.union(v.id("users"), v.literal("agent"))),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_slug", ["workspaceId", "slug"]),

  /** Proactive GIA marketing health & priority briefing (zero-token signal scanner). */
  marketingRecommendations: defineTable({
    workspaceId: v.id("workspaces"),
    dedupKey: v.string(),
    kind: v.union(
      v.literal("strategy_scan"),
      v.literal("core_essentials"),
      v.literal("campaign_plan"),
      v.literal("campaign_progress"),
      v.literal("briefs_review"),
      v.literal("capture_channels"),
      v.literal("scale_winner"),
    ),
    severity: v.union(v.literal("high"), v.literal("medium"), v.literal("low")),
    title: v.string(),
    summary: v.string(),
    evidence: v.string(),
    targetTab: v.optional(
      v.union(
        v.literal("foundations"),
        v.literal("briefs"),
        v.literal("campaigns"),
        v.literal("forms"),
        v.literal("links"),
        v.literal("broadcasts"),
        v.literal("chatbots"),
      ),
    ),
    targetRoomId: v.optional(v.id("rooms")),
    actionLabel: v.string(),
    suggestedPrompt: v.optional(v.string()),
    status: v.union(v.literal("open"), v.literal("accepted"), v.literal("dismissed")),
    createdAt: v.string(),
    updatedAt: v.string(),
    resolvedAt: v.optional(v.string()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_dedup", ["workspaceId", "dedupKey"]),

  /** Saved & built-in 1-click Strategy Room playbooks with optional recurring loop schedules. */
  strategyTemplates: defineTable({
    workspaceId: v.id("workspaces"),
    slug: v.string(),
    title: v.string(),
    summary: v.string(),
    cycleStage: v.union(
      v.literal("research"),
      v.literal("strategy"),
      v.literal("creation"),
      v.literal("execution"),
      v.literal("reporting"),
    ),
    scope: v.union(v.literal("company"), v.literal("campaign")),
    schedule: v.union(
      v.literal("manual"),
      v.literal("weekly"),
      v.literal("monthly"),
      v.literal("quarterly"),
    ),
    nextRunAt: v.optional(v.number()),
    lastRunAt: v.optional(v.string()),
    pinned: v.boolean(),
    isBuiltIn: v.boolean(),
    groups: v.array(
      v.object({
        heading: v.string(),
        hint: v.string(),
        cards: v.array(
          v.object({
            cardId: v.string(),
            title: v.string(),
            hint: v.string(),
            placeholder: v.optional(v.string()),
            foundationCardKey: v.optional(v.string()),
            memoryKind: v.optional(
              v.union(
                v.literal("decision"),
                v.literal("client_fact"),
                v.literal("preference"),
                v.literal("constraint"),
              ),
            ),
            segment: v.optional(
              v.union(v.literal("all"), v.literal("b2b"), v.literal("b2c")),
            ),
          }),
        ),
      }),
    ),
    createdBy: v.optional(v.union(v.id("users"), v.literal("agent"))),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_and_slug", ["workspaceId", "slug"])
    .index("by_schedule_next_run", ["schedule", "nextRunAt"]),

  /** Live & past Strategy Room Session Canvases (from starter buttons, AI custom mixes, or scheduled runs). */
  strategySessions: defineTable({
    workspaceId: v.id("workspaces"),
    templateSlug: v.optional(v.string()),
    title: v.string(),
    summary: v.string(),
    reportSubtitle: v.optional(v.string()),
    rationale: v.optional(v.string()),
    cycleStage: v.union(
      v.literal("research"),
      v.literal("strategy"),
      v.literal("creation"),
      v.literal("execution"),
      v.literal("reporting"),
    ),
    scope: v.union(v.literal("company"), v.literal("campaign")),
    campaignRoomId: v.optional(v.id("rooms")),
    sourceKind: v.union(
      v.literal("template"),
      v.literal("ai_custom"),
      v.literal("scheduled"),
    ),
    schedule: v.optional(
      v.union(
        v.literal("manual"),
        v.literal("weekly"),
        v.literal("monthly"),
        v.literal("quarterly"),
      ),
    ),
    status: v.union(v.literal("draft"), v.literal("synced"), v.literal("archived")),
    groups: v.array(
      v.object({
        heading: v.string(),
        hint: v.string(),
        cards: v.array(
          v.object({
            cardId: v.string(),
            title: v.string(),
            hint: v.string(),
            placeholder: v.optional(v.string()),
            content: v.string(),
            status: v.union(v.literal("draft"), v.literal("synced")),
            foundationCardKey: v.optional(v.string()),
            memoryKind: v.optional(
              v.union(
                v.literal("decision"),
                v.literal("client_fact"),
                v.literal("preference"),
                v.literal("constraint"),
              ),
            ),
            segment: v.optional(
              v.union(v.literal("all"), v.literal("b2b"), v.literal("b2c")),
            ),
            prefilledFromFoundation: v.optional(v.boolean()),
          }),
        ),
      }),
    ),
    createdBy: v.optional(
      v.union(v.id("users"), v.literal("agent"), v.literal("scheduler")),
    ),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_workspace_and_updated", ["workspaceId", "updatedAt"])
    .index("by_workspace_and_template", ["workspaceId", "templateSlug"]),

  /** Isolated external websites and uploaded files for Strategy Room guidance only (never written to Playbook or Vault). */
  strategyReferences: defineTable({
    workspaceId: v.id("workspaces"),
    kind: v.union(v.literal("website"), v.literal("file")),
    title: v.string(),
    sourceUrl: v.optional(v.string()),
    fileName: v.optional(v.string()),
    fileSize: v.optional(v.number()),
    summary: v.string(),
    content: v.string(),
    status: v.union(v.literal("scanning"), v.literal("ready"), v.literal("error")),
    errorMessage: v.optional(v.string()),
    createdBy: v.optional(v.id("users")),
    createdAt: v.string(),
    updatedAt: v.string(),
  }).index("by_workspace", ["workspaceId"]),
};
