import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";
import { assistantProposal, directPushPayload } from "./assistant";
import { builderGapRefValidator } from "./builder_gaps";
import { supportReportDraft } from "./support";
import {
  memoryAccessScope,
  memoryAlternative,
  memoryKind,
  memoryLifecycleStatus,
} from "./knowledge";
import { runTrace } from "./test_chat";

export const uiActionType = v.union(
  v.literal("click"),
  v.literal("type"),
  v.literal("toggle"),
  v.literal("select"),
  v.literal("scroll"),
  v.literal("navigate"),
  v.literal("hover"),
  v.literal("press_key"),
);
export type UiActionType = Infer<typeof uiActionType>;

export const uiActionStep = v.object({
  id: v.string(),
  action: uiActionType,
  targetId: v.optional(v.string()),
  targetLabel: v.string(),
  value: v.optional(v.string()),
  path: v.optional(v.string()),
  thought: v.optional(v.string()),
  destructive: v.optional(v.boolean()),
});
export type UiActionStep = Infer<typeof uiActionStep>;

export const uiActionPlanStatus = v.union(
  v.literal("proposed"),
  v.literal("approved"),
  v.literal("cancelled"),
  v.literal("completed"),
  v.literal("stopped"),
);
export type UiActionPlanStatus = Infer<typeof uiActionPlanStatus>;

export const uiActionPlanMode = v.union(
  v.literal("execute"),
  v.literal("inspect"),
);
export type UiActionPlanMode = Infer<typeof uiActionPlanMode>;

export const uiActionPlan = v.object({
  id: v.string(),
  summary: v.string(),
  mode: v.optional(uiActionPlanMode),
  steps: v.array(uiActionStep),
  requiresApproval: v.boolean(),
  status: uiActionPlanStatus,
  agentId: v.optional(v.id("agents")),
  agentName: v.optional(v.string()),
  agentColor: v.optional(v.string()),
  completedSteps: v.optional(v.number()),
  error: v.optional(v.string()),
  createdAt: v.optional(v.number()),
  executedAt: v.optional(v.string()),
  resolvedAt: v.optional(v.string()),
  resolvedByName: v.optional(v.string()),
  screenId: v.optional(v.string()),
  chainId: v.optional(v.string()),
  isMine: v.optional(v.boolean()),
});
export type UiActionPlan = Infer<typeof uiActionPlan>;

export const projectStatus = v.union(v.literal("active"), v.literal("archived"));
export const projectOwnerType = v.union(v.literal("client"), v.literal("internal"));
export const canvasItemKind = v.union(v.literal("doc"), v.literal("code"), v.literal("web"), v.literal("board"));
export const projectDocItemKind = v.union(
  v.literal("source_doc"),
  v.literal("canvas_doc"),
  v.literal("canvas_pdf"),
  v.literal("board_pdf"),
  v.literal("board_doc"),
  v.literal("board_state"),
  v.literal("web_snapshot"),
  v.literal("web_pdf"),
  v.literal("browser_state"),
  v.literal("code_snapshot"),
  v.literal("agent_blueprint"),
);
export const projectStage = v.union(
  v.literal("discovery"),
  v.literal("proposal"),
  v.literal("negotiation"),
  v.literal("delivery"),
  v.literal("completed"),
);

export const integrationRequestValidator = v.object({
  id: v.string(),
  kind: v.union(
    v.literal("connect_workspace_provider"),
    v.literal("connect_agent_provider"),
    v.literal("grant_agent_slug"),
    v.literal("reconnect_provider"),
  ),
  provider: v.string(),
  providerLabel: v.string(),
  slug: v.string(),
  slugLabel: v.string(),
  agentId: v.id("agents"),
  agentName: v.string(),
  isProjectAgent: v.boolean(),
  reason: v.optional(v.string()),
  status: v.union(
    v.literal("pending"),
    v.literal("resolved"),
    v.literal("dismissed"),
  ),
});
export type IntegrationRequest = Infer<typeof integrationRequestValidator>;

export const guidedPopupModeValidator = v.union(
  v.literal("workspace_setup"),
  v.literal("interview"),
  v.literal("guided_tour"),
  v.literal("custom_guide"),
);
export type GuidedPopupMode = Infer<typeof guidedPopupModeValidator>;

export const guidedPopupStepValidator = v.object({
  title: v.string(),
  description: v.string(),
  route: v.optional(v.string()),
  actionLabel: v.optional(v.string()),
});
export type GuidedPopupStep = Infer<typeof guidedPopupStepValidator>;

export const guidedPopupDirectiveValidator = v.object({
  id: v.string(),
  mode: guidedPopupModeValidator,
  title: v.string(),
  subtitle: v.optional(v.string()),
  initialPrompt: v.optional(v.string()),
  steps: v.optional(v.array(guidedPopupStepValidator)),
  status: v.union(v.literal("pending"), v.literal("applied")),
});
export type GuidedPopupDirective = Infer<typeof guidedPopupDirectiveValidator>;

export const stagedBlueprintRefValidator = v.object({
  id: v.string(),
  blueprintId: v.id("workspaceBlueprints"),
  title: v.string(),
  summary: v.string(),
  detectedIndustry: v.string(),
  highlights: v.array(v.string()),
  status: v.union(
    v.literal("pending"),
    v.literal("applied"),
    v.literal("dismissed"),
  ),
});
export type StagedBlueprintRef = Infer<typeof stagedBlueprintRefValidator>;

export const onboardingTryActionKindValidator = v.union(
  v.literal("scan_business"),
  v.literal("billing_act_demo"),
  v.literal("meeting_text_block"),
  v.literal("invite_highlight"),
  v.literal("ga_html_card"),
  v.literal("present_demo"),
);
export type OnboardingTryActionKind = Infer<typeof onboardingTryActionKindValidator>;

export const onboardingStepCardValidator = v.object({
  stepKey: v.string(),
  stopIndex: v.number(),
  totalStops: v.number(),
  canGoBack: v.boolean(),
  isFinal: v.boolean(),
  tryActionKind: v.optional(onboardingTryActionKindValidator),
  tryLabel: v.optional(v.string()),
  samplePrompt: v.optional(v.string()),
});
export type OnboardingStepCard = Infer<typeof onboardingStepCardValidator>;

export const agentCreationStepValidator = v.union(
  v.literal("what_when"),
  v.literal("extra_rules"),
  v.literal("completed"),
);

export const agentCreationCardValidator = v.object({
  wizardId: v.string(),
  step: agentCreationStepValidator,
  stepIndex: v.number(),
  totalSteps: v.number(),
  exampleValue: v.string(),
  draftWhatWhen: v.optional(v.string()),
  draftExtraRules: v.optional(v.string()),
  createdAgentId: v.optional(v.id("agents")),
  createdAgentName: v.optional(v.string()),
  completedAt: v.optional(v.string()),
});
export type AgentCreationCard = Infer<typeof agentCreationCardValidator>;

export const roomMessageStatus = v.union(
  v.literal("pending"),
  v.literal("streaming"),
  v.literal("done"),
  v.literal("stopped"),
  v.literal("error"),
  // The agent chose to stay silent; hidden from the room.
  v.literal("skipped"),
);

export const roomSender = v.union(
  v.object({ type: v.literal("user"), userId: v.id("users"), name: v.string() }),
  v.object({ type: v.literal("agent"), agentId: v.id("agents") }),
  // Notices from the platform, e.g. a hand-off chain was stopped by a safeguard.
  v.object({ type: v.literal("system") }),
);

export const roomTables = {
  rooms: defineTable({
    workspaceId: v.id("workspaces"),
    roomKind: v.optional(
      v.union(
        v.literal("project"),
        v.literal("meeting"),
        v.literal("lounge"),
        v.literal("app"),
      ),
    ),
    appSlug: v.optional(v.string()),
    marketingKind: v.optional(v.union(v.literal("evergreen"), v.literal("campaign"))),
    marketingCampaignId: v.optional(v.id("marketingCampaigns")),
    utmCampaign: v.optional(v.string()),
    name: v.string(),
    description: v.optional(v.string()),
    agenda: v.optional(v.string()),
    participantsNote: v.optional(v.string()),
    groundingPrompt: v.optional(v.string()),
    facilitatorMode: v.optional(v.boolean()),
    notesMarkdown: v.optional(v.string()),
    notesUpdatedAt: v.optional(v.number()),
    ownerType: v.optional(projectOwnerType),
    department: v.optional(v.string()),
    clientName: v.optional(v.string()),
    primaryContact: v.optional(v.string()),
    stage: v.optional(projectStage),
    linkedSopIds: v.optional(v.array(v.id("sops"))),
    status: v.optional(projectStatus),
    archivedAt: v.optional(v.string()),
    participantAgentIds: v.array(v.id("agents")),
    loungeRosterVersion: v.optional(v.number()),
    leadAgentId: v.optional(v.id("agents")),
    participantUserIds: v.optional(v.array(v.id("users"))),
    currentPresenter: v.optional(
      v.union(
        v.object({ type: v.literal("user"), userId: v.id("users"), name: v.string() }),
        v.object({ type: v.literal("agent"), agentId: v.id("agents"), name: v.string() }),
      ),
    ),
    briefCanvasItemId: v.optional(v.id("projectCanvasItems")),
    briefThreadId: v.optional(v.id("projectThreads")),
    briefContent: v.optional(v.string()),
    roomBriefMarkdown: v.optional(v.string()),
    roomKnowledgeMarkdown: v.optional(v.string()),
    roomKnowledgeUpdatedAt: v.optional(v.number()),
    isolationMode: v.optional(v.union(v.literal("hub"), v.literal("isolated_client"))),
    librarianLastProcessedAt: v.optional(v.number()),
    pendingRuleProposals: v.optional(
      v.array(
        v.object({
          id: v.string(),
          title: v.string(),
          ruleMarkdown: v.string(),
          reason: v.optional(v.string()),
          createdAt: v.string(),
          status: v.union(
            v.literal("pending"),
            v.literal("accepted"),
            v.literal("dismissed"),
          ),
        }),
      ),
    ),
    lastActiveCanvasItemId: v.optional(v.id("projectCanvasItems")),
    customFolders: v.optional(
      v.array(
        v.object({
          slug: v.string(),
          name: v.string(),
          createdAt: v.number(),
        }),
      ),
    ),
    isDemo: v.optional(v.boolean()),
    createdBy: v.id("users"),
    lastMessageAt: v.string(),
  }).index("by_workspace_and_last_message", ["workspaceId", "lastMessageAt"]),
  // Multiple chat threads inside a single project (like ChatGPT Projects).
  projectThreads: defineTable({
    roomId: v.id("rooms"),
    workspaceId: v.id("workspaces"),
    title: v.string(),
    titleSource: v.optional(v.union(v.literal("default"), v.literal("auto"), v.literal("manual"))),
    status: projectStatus,
    pinned: v.optional(v.boolean()),
    areaKey: v.optional(v.string()),
    activeSubjectKey: v.optional(v.string()),
    followAcrossPages: v.optional(v.boolean()),
    archivedAt: v.optional(v.string()),
    leadAgentId: v.optional(v.id("agents")),
    isDemo: v.optional(v.boolean()),
    createdBy: v.id("users"),
    lastMessageAt: v.string(),
  })
    .index("by_room_and_last_message", ["roomId", "lastMessageAt"])
    .index("by_room_and_area", ["roomId", "areaKey"]),
  roomMessages: defineTable({
    roomId: v.id("rooms"),
    threadId: v.optional(v.id("projectThreads")),
    contextRoomId: v.optional(v.id("rooms")),
    contextRoomName: v.optional(v.string()),
    contextScopeType: v.optional(
      v.union(v.literal("hub"), v.literal("campaign"), v.literal("client")),
    ),
    sender: roomSender,
    content: v.string(),
    mentionedAgentIds: v.array(v.id("agents")),
    status: roomMessageStatus,
    error: v.optional(v.string()),
    // 0 for human messages; +1 for every agent hand-off step.
    depth: v.number(),
    hiddenFromFeed: v.optional(v.boolean()),
    messageKind: v.optional(v.union(v.literal("chat"), v.literal("compact_summary"))),
    compactedGroupId: v.optional(v.string()),
    compactedLabel: v.optional(v.string()),
    compactedCount: v.optional(v.number()),
    compactedAt: v.optional(v.string()),
    trace: v.optional(runTrace),
    instructionDraft: v.optional(
      v.object({
        agentId: v.id("agents"),
        title: v.string(),
        markdown: v.string(),
        status: v.union(v.literal("pending"), v.literal("applied"), v.literal("dismissed")),
      }),
    ),
    directPush: v.optional(directPushPayload),
    canPushToCenterPane: v.optional(v.boolean()),
    buildTargetTab: v.optional(v.string()),
    originatingLandingDraft: v.optional(
      v.object({
        pageId: v.optional(v.string()),
        title: v.string(),
        slug: v.string(),
        returnPath: v.string(),
      }),
    ),
    hasPresentationBoard: v.optional(v.boolean()),
    canAct: v.optional(v.boolean()),
    pageUrl: v.optional(v.string()),
    pageTitle: v.optional(v.string()),
    supportReportDraft: v.optional(supportReportDraft),
    builderGapRefs: v.optional(v.array(builderGapRefValidator)),
    onboardingStepCard: v.optional(onboardingStepCardValidator),
    agentCreationCard: v.optional(agentCreationCardValidator),
    proposals: v.optional(v.array(assistantProposal)),
    integrationRequests: v.optional(v.array(integrationRequestValidator)),
    stagedBlueprintRef: v.optional(stagedBlueprintRefValidator),
    workspaceNavDirective: v.optional(
      v.object({
        id: v.string(),
        page: v.string(),
        route: v.string(),
        label: v.string(),
        status: v.union(v.literal("pending"), v.literal("applied")),
      }),
    ),
    guidedPopupDirective: v.optional(guidedPopupDirectiveValidator),
    crmSteps: v.optional(
      v.array(
        v.object({
          id: v.string(),
          label: v.string(),
          detail: v.optional(v.string()),
          status: v.union(
            v.literal("done"),
            v.literal("waiting_approval"),
            v.literal("approved"),
            v.literal("dismissed"),
          ),
        }),
      ),
    ),
    crmFollowDirective: v.optional(
      v.object({
        id: v.string(),
        tab: v.union(
          v.literal("overview"),
          v.literal("suite"),
          v.literal("foundations"),
          v.literal("briefs"),
          v.literal("campaigns"),
          v.literal("landing"),
          v.literal("social"),
          v.literal("inbox"),
          v.literal("pipeline"),
          v.literal("contacts"),
          v.literal("bookings"),
          v.literal("links"),
          v.literal("forms"),
          v.literal("chatbots"),
          v.literal("broadcasts"),
          v.literal("automations"),
          v.literal("approvals"),
          v.literal("catalog"),
          v.literal("settings"),
        ),
        pipelineView: v.optional(v.union(v.literal("sales"), v.literal("tickets"))),
        contactId: v.optional(v.string()),
        conversationId: v.optional(v.string()),
        search: v.optional(v.string()),
        highlightLabel: v.optional(v.string()),
        draftReply: v.optional(v.string()),
        broadcastDraft: v.optional(
          v.object({
            name: v.optional(v.string()),
            targetStageId: v.optional(v.string()),
            targetTag: v.optional(v.string()),
            messageTemplate: v.optional(v.string()),
            followUpSteps: v.optional(
              v.array(
                v.object({
                  delayHours: v.number(),
                  messageTemplate: v.string(),
                }),
              ),
            ),
          }),
        ),
        rotatorDesignDraft: v.optional(
          v.object({
            useCustomCode: v.optional(v.boolean()),
            customBubbleHtml: v.optional(v.string()),
            customHtml: v.optional(v.string()),
            customCss: v.optional(v.string()),
            embedStyle: v.optional(
              v.union(v.literal("floating_bubble"), v.literal("inline_card")),
            ),
            position: v.optional(
              v.union(v.literal("bottom_right"), v.literal("bottom_left")),
            ),
            brandName: v.optional(v.string()),
            greetingTitle: v.optional(v.string()),
            greetingMessage: v.optional(v.string()),
            ctaLabel: v.optional(v.string()),
            accentColor: v.optional(v.string()),
            surfaceTone: v.optional(
              v.union(v.literal("light"), v.literal("dark"), v.literal("warm")),
            ),
          }),
        ),
        status: v.union(v.literal("pending"), v.literal("applied")),
      }),
    ),
    crmProposals: v.optional(
      v.array(
        v.object({
          id: v.string(),
          actionType: v.union(
            v.literal("move_stage"),
            v.literal("update_contact"),
            v.literal("send_whatsapp_reply"),
            v.literal("upsert_rotator_link"),
            v.literal("create_broadcast"),
            v.literal("create_ticket"),
            v.literal("update_ticket_stage"),
            v.literal("manage_tag"),
          ),
          title: v.string(),
          summary: v.string(),
          payloadJson: v.string(),
          status: v.union(
            v.literal("pending"),
            v.literal("approved"),
            v.literal("dismissed"),
          ),
          error: v.optional(v.string()),
          resolvedByName: v.optional(v.string()),
          resolvedAt: v.optional(v.string()),
        }),
      ),
    ),
    uiActionPlan: v.optional(uiActionPlan),
    attachedAssetStorageId: v.optional(v.id("_storage")),
    attachedAssetName: v.optional(v.string()),
    attachedAssetUrl: v.optional(v.string()),
    generatedArtworks: v.optional(
      v.array(
        v.object({
          id: v.string(),
          storageId: v.id("_storage"),
          prompt: v.string(),
          title: v.optional(v.string()),
          aspectRatio: v.string(),
          model: v.string(),
          appliedTo: v.optional(v.string()),
        }),
      ),
    ),
    isDemo: v.optional(v.boolean()),
  })
    .index("by_room", ["roomId"])
    .index("by_room_and_thread", ["roomId", "threadId"])
    .index("by_context_room", ["contextRoomId"]),
  // One row per agent run, so the per-minute cap is checked without scanning messages.
  roomRuns: defineTable({
    roomId: v.id("rooms"),
    agentId: v.id("agents"),
    messageId: v.id("roomMessages"),
    parentMessageId: v.optional(v.id("roomMessages")),
    depth: v.number(),
    createdAt: v.string(),
  }).index("by_room_and_created", ["roomId", "createdAt"]),
  // Project-scoped source documents (strictly isolated to one project/room).
  projectDocs: defineTable({
    roomId: v.id("rooms"),
    workspaceId: v.id("workspaces"),
    title: v.string(),
    sourceUrl: v.optional(v.string()),
    storageId: v.optional(v.id("_storage")),
    fileName: v.optional(v.string()),
    mimeType: v.optional(v.string()),
    fileSize: v.optional(v.number()),
    summary: v.optional(v.string()),
    folder: v.optional(v.string()),
    itemKind: v.optional(projectDocItemKind),
    sourceCanvasItemId: v.optional(v.id("projectCanvasItems")),
    agentBundleJson: v.optional(v.string()),
    boardSnapshotJson: v.optional(v.string()),
    browserSnapshotJson: v.optional(v.string()),
    charCount: v.number(),
    chunkCount: v.number(),
    isDemo: v.optional(v.boolean()),
  }).index("by_room", ["roomId"]),
  projectDocChunks: defineTable({
    roomId: v.id("rooms"),
    docId: v.id("projectDocs"),
    title: v.string(),
    text: v.string(),
  })
    .index("by_doc", ["docId"])
    .index("by_room", ["roomId"])
    .searchIndex("search_text", { searchField: "text", filterFields: ["roomId"] }),
  // Project-scoped memory notes shared by all agents in this project until archived/deleted.
  projectMemories: defineTable({
    roomId: v.id("rooms"),
    workspaceId: v.id("workspaces"),
    text: v.string(),
    kind: v.optional(memoryKind),
    status: v.optional(memoryLifecycleStatus),
    rationale: v.optional(v.string()),
    alternatives: v.optional(v.array(memoryAlternative)),
    validFrom: v.optional(v.string()),
    validUntil: v.optional(v.string()),
    reviewAfter: v.optional(v.string()),
    supersededAt: v.optional(v.string()),
    supersededBy: v.optional(v.id("projectMemories")),
    confidence: v.optional(v.number()),
    sourceQuote: v.optional(v.string()),
    accessScope: v.optional(memoryAccessScope),
    retractedReason: v.optional(v.string()),
    retractedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.string()),
    updatedAt: v.optional(v.string()),
    source: v.optional(v.union(v.literal("agent"), v.literal("user"), v.literal("auto"))),
    agentName: v.optional(v.string()),
    isDemo: v.optional(v.boolean()),
  }).index("by_room", ["roomId"]),
  // Multi-tab workspace canvas items (live docs, code + preview, web references).
  projectCanvasItems: defineTable({
    roomId: v.id("rooms"),
    workspaceId: v.id("workspaces"),
    kind: canvasItemKind,
    title: v.string(),
    content: v.string(),
    previousContent: v.optional(v.string()),
    language: v.optional(v.string()),
    url: v.optional(v.string()),
    sourceDocId: v.optional(v.id("projectDocs")),
    foundationStageId: v.optional(v.string()),
    updatedAt: v.string(),
    updatedBy: v.optional(v.union(v.literal("user"), v.literal("agent"))),
    agentName: v.optional(v.string()),
    lastThreadId: v.optional(v.id("projectThreads")),
    isDemo: v.optional(v.boolean()),
  })
    .index("by_room", ["roomId"])
    .index("by_workspace", ["workspaceId"]),
  // Approval-gated agent edit proposals for Document tabs (Code tabs remain automatic).
  canvasProposals: defineTable({
    roomId: v.id("rooms"),
    workspaceId: v.id("workspaces"),
    messageId: v.id("roomMessages"),
    targetItemId: v.optional(v.id("projectCanvasItems")),
    agentName: v.string(),
    title: v.string(),
    content: v.string(),
    mode: v.union(v.literal("replace"), v.literal("append")),
    status: v.union(v.literal("pending"), v.literal("applied"), v.literal("dismissed")),
    createdAt: v.string(),
  })
    .index("by_room", ["roomId"])
    .index("by_message", ["messageId"]),
  // Approval-gated promotion of Internal project docs or decisions into main Company Knowledge/Memory.
  companyPromotionRequests: defineTable({
    workspaceId: v.id("workspaces"),
    roomId: v.id("rooms"),
    roomName: v.string(),
    kind: v.union(v.literal("doc"), v.literal("memory")),
    sourceId: v.string(),
    title: v.string(),
    content: v.string(),
    memoryKind: v.optional(memoryKind),
    rationale: v.optional(v.string()),
    alternatives: v.optional(v.array(memoryAlternative)),
    validFrom: v.optional(v.string()),
    validUntil: v.optional(v.string()),
    reviewAfter: v.optional(v.string()),
    accessScope: v.optional(memoryAccessScope),
    department: v.optional(v.string()),
    sourceQuote: v.optional(v.string()),
    confidence: v.optional(v.number()),
    conflictMemoryId: v.optional(v.id("companyMemories")),
    conflictStatement: v.optional(v.string()),
    requestedBy: v.id("users"),
    requestedByName: v.string(),
    status: v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected")),
    reviewedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.string()),
    createdAt: v.string(),
  })
    .index("by_workspace_and_status", ["workspaceId", "status"])
    .index("by_room", ["roomId"]),
  projectBoardBlocks: defineTable({
    roomId: v.id("rooms"),
    canvasItemId: v.id("projectCanvasItems"),
    workspaceId: v.id("workspaces"),
    presenter: v.union(
      v.object({ type: v.literal("user"), userId: v.id("users"), name: v.string() }),
      v.object({ type: v.literal("agent"), agentId: v.id("agents"), name: v.string() }),
    ),
    title: v.string(),
    kind: v.union(v.literal("markdown"), v.literal("html"), v.literal("image")),
    content: v.string(),
    imageDataUrl: v.optional(v.string()),
    fileStorageId: v.optional(v.id("_storage")),
    fileMimeType: v.optional(v.string()),
    annotationsJson: v.optional(v.string()),
    isDemo: v.optional(v.boolean()),
    createdAt: v.number(),
  })
    .index("by_canvas_item", ["canvasItemId"])
    .index("by_room", ["roomId"]),
  // QR-paired private coaching links scoped strictly to one room while Facilitation Mode is active.
  facilitatorLinks: defineTable({
    roomId: v.id("rooms"),
    workspaceId: v.id("workspaces"),
    createdBy: v.id("users"),
    token: v.string(),
    revokedAt: v.optional(v.number()),
    lastPhoneSeenAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_room", ["roomId"])
    .index("by_token", ["token"]),
  // Private facilitator-only messages & briefs (never returned by main roomQueries).
  facilitatorMessages: defineTable({
    roomId: v.id("rooms"),
    threadId: v.optional(v.id("projectThreads")),
    workspaceId: v.id("workspaces"),
    sender: v.union(
      v.object({
        type: v.literal("facilitator"),
        userId: v.optional(v.id("users")),
        name: v.string(),
      }),
      v.object({
        type: v.literal("agent"),
        agentId: v.id("agents"),
        agentName: v.string(),
        agentColor: v.optional(v.string()),
      }),
      v.object({ type: v.literal("system") }),
    ),
    kind: v.union(v.literal("brief"), v.literal("whisper"), v.literal("reply")),
    category: v.optional(
      v.union(
        v.literal("observation"),
        v.literal("tension"),
        v.literal("suggestion"),
        v.literal("summary"),
        v.literal("general"),
      ),
    ),
    deliveryMode: v.optional(v.union(v.literal("private"), v.literal("spoken_to_room"))),
    linkedRoomMessageId: v.optional(v.id("roomMessages")),
    status: v.union(
      v.literal("pending"),
      v.literal("streaming"),
      v.literal("done"),
      v.literal("error"),
    ),
    content: v.string(),
    suggestedPrompts: v.optional(v.array(v.string())),
    error: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_room", ["roomId"])
    .index("by_room_and_thread", ["roomId", "threadId"]),
};
