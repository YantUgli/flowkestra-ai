import { ConvexError } from "convex/values";
import type { Doc, Id } from "../../_generated/dataModel";
import type { QueryCtx } from "../../_generated/server";
import { loadWorkspaceManagerInfo } from "../../agents";
import { getFunnelWorkspaceHelper } from "../../campaign_funnels";
import { getLiveFoundationsPromptBlock, matchCanvasItemForStage } from "../../foundations";
import { formatFullStrategySnapshot } from "../../strategy_report";
import { buildStrategyReferencesPromptBlock } from "../../strategy_references";
import { resolveRoomFacilitatorMode } from "../aifos_prompt";
import { isPlatformAdminUser } from "../../saas/auth";
import { pickConfig } from "../agent_config";
import { assertSameWorkspace } from "../auth";
import { resolveRuntimeInstructions } from "../gia";
import type { ChatMessage } from "../gateway";
import { getStageStepsForFocus, GROWTH_STAGE_MAP } from "../growth_checklist";
import { buildOnboardingSystemPrompt, buildTourSystemPrompt } from "../onboarding_script";
import { resolveTraits } from "../personality";
import { extractFirstCanvasImage } from "../project_context";
import { ROOM_LIMITS } from "../room_limits";
import { sanitizePagePath } from "../support_report";
import type {
  RoomRunActiveAgent,
  RoomRunBoardContext,
  RoomRunCampaignOverview,
  RoomRunFoundationStageContext,
  RoomRunOnboardingContext,
} from "./types";

export async function loadRunContext(ctx: QueryCtx, messageId: Id<"roomMessages">) {
  const message = await ctx.db.get("roomMessages", messageId);
  if (!message?.trace || message.status !== "pending" || message.sender.type !== "agent") return null;
  const room = await ctx.db.get("rooms", message.roomId);
  if (!room) return null;
  const rawContextRoom = message.contextRoomId
    ? await ctx.db.get("rooms", message.contextRoomId)
    : null;
  const contextRoom =
    rawContextRoom && rawContextRoom.workspaceId === room.workspaceId ? rawContextRoom : room;
  const activeContextRoomId = contextRoom._id;
  const workspace = await ctx.db.get("workspaces", room.workspaceId);
  if (!workspace || workspace.deletedAt || workspace.suspendedAt) return null;
  const selfId = message.sender.agentId;
  const history = await ctx.db
    .query("roomMessages")
    .withIndex("by_room_and_thread", (q) =>
      q.eq("roomId", message.roomId).eq("threadId", message.threadId),
    )
    .order("desc")
    .take(ROOM_LIMITS.contextMessages + 10);
  const visible = history
    .filter(
      (m) =>
        m._id !== message._id &&
        !m.compactedGroupId &&
        (m.messageKind === "compact_summary" || m.sender.type !== "system") &&
        (m.status === "done" || m.status === "stopped") &&
        m.content.trim().length > 0,
    )
    .slice(0, ROOM_LIMITS.contextMessages)
    .reverse();
  const agentIds = [
    ...new Set(visible.flatMap((m) => (m.sender.type === "agent" ? [m.sender.agentId] : []))),
  ];
  const names = new Map(
    (await Promise.all(agentIds.map((id) => ctx.db.get("agents", id))))
      .filter((a): a is Doc<"agents"> => a !== null)
      .map((a) => [a._id, a.name]),
  );
  const context: ChatMessage[] = visible.map((m) => {
    if (m.messageKind === "compact_summary") {
      return {
        role: "user",
        content: `[Compacted Earlier Summary — ${m.compactedLabel ?? "Earlier context"}]\n${m.content}`,
      };
    }
    const msgCtxId = m.contextRoomId ?? m.roomId;
    const fromDifferentRoom = msgCtxId !== activeContextRoomId;
    const otherLabel = m.contextRoomName || "different room";
    if (m.sender.type === "agent" && m.sender.agentId === selfId) {
      return {
        role: "assistant",
        content: fromDifferentRoom
          ? `[Earlier while viewing "${otherLabel}" — DO NOT treat as facts for "${contextRoom.name}"]\n${m.content}`
          : m.content,
      };
    }
    const name =
      m.sender.type === "user"
        ? m.sender.name
        : m.sender.type === "agent"
          ? (names.get(m.sender.agentId) ?? "Agent")
          : "GROWTH AGENT";
    const attachedAssetNote = m.attachedAssetUrl
      ? `\n\n[User Attached Image Asset — Ready to Embed Directly: fileName="${m.attachedAssetName ?? "uploaded-image.png"}", url="${m.attachedAssetUrl}"]`
      : "";
    const prefix = fromDifferentRoom
      ? `[Earlier while viewing different room "${otherLabel}" — DO NOT treat as facts for "${contextRoom.name}"] `
      : "";
    return { role: "user", content: `${prefix}[${name}]: ${m.content}${attachedAssetNote}` };
  });

  let canvasImageDataUrl: string | undefined;
  let activeBrowserUrl: string | undefined;
  const activeId = message.trace.project?.activeCanvasItemId;
  if (activeId) {
    const activeCanvas = await ctx.db.get("projectCanvasItems", activeId);
    if (activeCanvas?.roomId === activeContextRoomId && activeCanvas.kind === "doc") {
      canvasImageDataUrl = extractFirstCanvasImage(activeCanvas.content);
    } else if (activeCanvas?.roomId === activeContextRoomId && activeCanvas.kind === "web") {
      activeBrowserUrl = activeCanvas.url;
    }
  }

  const selfAgent = await ctx.db.get("agents", selfId);
  const distinctHumanUsers = new Set(
    visible.flatMap((m) => (m.sender.type === "user" ? [m.sender.userId] : [])),
  );
  const isMultiHumanRoom =
    distinctHumanUsers.size > 1 || (room?.participantUserIds?.length ?? 0) > 1;
  const latestHumanMsg = [...visible].reverse().find((m) => m.sender.type === "user");
  const latestHumanWithAsset = [...visible]
    .reverse()
    .find((m) => m.sender.type === "user" && Boolean(m.attachedAssetUrl));
  const hasExplicitMention = Boolean(latestHumanMsg?.mentionedAgentIds.includes(selfId));
  const integrationConfig = selfAgent
    ? {
        workspaceId: selfAgent.workspaceId,
        agentId: selfAgent._id,
        slugs: selfAgent.integrations,
        isProjectAgent: selfAgent.scope === "project",
      }
    : undefined;
  const actingUserId = message.trace.company?.userId;
  const actingUserDoc = actingUserId ? await ctx.db.get("users", actingUserId) : null;
  const isPlatformAdmin = actingUserDoc
    ? await isPlatformAdminUser(ctx, actingUserDoc)
    : false;

  let campaignOverview: RoomRunCampaignOverview | undefined;
  if (contextRoom.marketingKind === "campaign") {
    let camp = contextRoom.marketingCampaignId
      ? await ctx.db.get("marketingCampaigns", contextRoom.marketingCampaignId)
      : null;
    if (!camp) {
      const workspaceCampaigns = await ctx.db
        .query("marketingCampaigns")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", contextRoom.workspaceId))
        .take(150);
      camp = workspaceCampaigns.find((c) => c.roomId === contextRoom._id) ?? null;
    }
    if (camp && camp.workspaceId === contextRoom.workspaceId) {
      const funnelWs = await getFunnelWorkspaceHelper(
        ctx,
        contextRoom.workspaceId,
        contextRoom._id,
      );
      campaignOverview = {
        campaignId: camp._id,
        name: funnelWs?.name ?? camp.name,
        slug: funnelWs?.slug ?? camp.slug,
        goal: funnelWs?.masterBrief.goal ?? camp.goal,
        offerSummary: funnelWs?.masterBrief.offer ?? camp.offerSummary,
        proposedDeliverables: camp.proposedDeliverables.map((d) => ({
          id: d.id,
          title: d.title,
          folder: d.folder,
          description: d.description,
          status: d.status,
        })),
        ...(funnelWs
          ? {
              blueprintKey: funnelWs.blueprintKey,
              blueprintLabel: funnelWs.blueprintLabel,
              masterBrief: funnelWs.masterBrief,
              funnelSteps: funnelWs.funnelSteps.map((stage) => ({
                id: stage.id,
                label: stage.label,
                cards: stage.cards.map((card) => ({
                  id: card.id,
                  code: card.code,
                  title: card.title,
                  assetKind: card.assetKind,
                  toolLabel: card.toolLabel,
                  status: card.status,
                  goal: card.goal,
                  hook: card.hook,
                  cta: card.cta,
                  linkedAssetTitle: card.linkedAssetTitle,
                  wiredUrl: card.wiredUrl,
                })),
              })),
              readiness: funnelWs.readiness,
              metrics: funnelWs.metrics,
              diagnosis: funnelWs.diagnosis,
            }
          : {}),
      };
    }
  }

  const activeThread = message.threadId
    ? await ctx.db.get("projectThreads", message.threadId)
    : null;
  const threadAreaKey = activeThread?.areaKey;
  let foundationStageContext: RoomRunFoundationStageContext | undefined;
  if (
    contextRoom.marketingKind === "evergreen" &&
    threadAreaKey?.startsWith("foundation:") &&
    threadAreaKey !== "foundation:home"
  ) {
    const stageId = threadAreaKey.slice("foundation:".length);
    const stage = GROWTH_STAGE_MAP.get(stageId);
    if (stage && stage.scopes.includes("evergreen")) {
      const [checklistRow, roomCanvas] = await Promise.all([
        ctx.db
          .query("growthChecklistItems")
          .withIndex("by_workspace_scope_item", (q) =>
            q
              .eq("workspaceId", contextRoom.workspaceId)
              .eq("scopeKey", "business")
              .eq("itemId", stage.id),
          )
          .unique(),
        ctx.db
          .query("projectCanvasItems")
          .withIndex("by_room", (q) => q.eq("roomId", contextRoom._id))
          .take(100),
      ]);
      const matchedCanvas = matchCanvasItemForStage(
        roomCanvas,
        stage,
        checklistRow?.docTitle,
      );
      const workspaceCustomerType = workspace.customerType ?? "both";
      foundationStageContext = {
        stageId: stage.id,
        title: stage.title,
        generalRemarks: stage.generalRemarks,
        deliverables: stage.deliverables,
        steps: getStageStepsForFocus(stage, workspaceCustomerType),
        docTitle: matchedCanvas?.title ?? checklistRow?.docTitle ?? stage.title,
        status: checklistRow?.status ?? "todo",
      };
    }
  }

  const liveFoundationsBlock =
    contextRoom.marketingKind === "campaign"
      ? await getLiveFoundationsPromptBlock(ctx, contextRoom.workspaceId)
      : "";
  let strategySnapshotBlock = "";
  if (contextRoom.marketingKind === "evergreen") {
    const includeSnapshot =
      threadAreaKey === "strategy:report" || !threadAreaKey?.startsWith("foundation:");
    const includeReferences = !threadAreaKey?.startsWith("briefs:");
    const [latestReport, wsSettings, referencesBlock] = await Promise.all([
      includeSnapshot
        ? ctx.db
            .query("marketingStrategyReports")
            .withIndex("by_workspace", (q) => q.eq("workspaceId", contextRoom.workspaceId))
            .order("desc")
            .first()
        : Promise.resolve(null),
      includeSnapshot
        ? ctx.db
            .query("workspaceSettings")
            .withIndex("by_workspace", (q) => q.eq("workspaceId", contextRoom.workspaceId))
            .unique()
        : Promise.resolve(null),
      includeReferences
        ? buildStrategyReferencesPromptBlock(ctx, contextRoom.workspaceId)
        : Promise.resolve(""),
    ]);
    const snapshotBlock = includeSnapshot
      ? formatFullStrategySnapshot(latestReport, {
          workspaceName: workspace.name,
          billingCompanyName: wsSettings?.billingCompanyName,
          customerType: workspace.customerType ?? "both",
          industry: workspace.industry,
        })
      : "";
    strategySnapshotBlock = [snapshotBlock, referencesBlock].filter(Boolean).join("\n\n");
  }

  const boardContext: RoomRunBoardContext = {
    roomId: contextRoom._id,
    feedRoomId: message.roomId,
    threadId: message.threadId,
    threadAreaKey,
    workspaceId: contextRoom.workspaceId ?? message.trace.project?.workspaceId,
    actingUserId,
    isPlatformAdmin,
    roomKind: contextRoom.roomKind,
    appSlug: contextRoom.appSlug,
    marketingKind: contextRoom.marketingKind,
    marketingCampaignId: contextRoom.marketingCampaignId ?? campaignOverview?.campaignId,
    campaignOverview,
    foundationStageContext,
    liveFoundationsBlock,
    strategySnapshotBlock,
    activeCanvasItemId: activeId,
    agentId: selfId,
    agentName: selfAgent?.name ?? "Agent",
    agentColor: selfAgent?.color ?? "vermilion",
    handoffOwner: selfAgent?.handoffOwner ?? "",
    escalateWhen: selfAgent?.escalateWhen ?? [],
    isGia: selfAgent?.systemRole === "gia",
    customerType: workspace.customerType ?? "both",
    isProjectAgent: selfAgent?.scope === "project",
    isLounge: contextRoom.roomKind === "lounge",
    facilitatorMode: resolveRoomFacilitatorMode(contextRoom),
    isMultiHumanRoom,
    hasExplicitMention,
    instructionAgentId: message.trace.project?.instructionAgentId,
    canPushToCenterPane: message.canPushToCenterPane !== false,
    buildTargetTab: message.buildTargetTab,
    originatingLandingDraft: message.originatingLandingDraft,
    hasPresentationBoard: message.hasPresentationBoard,
    canAct: message.canAct !== false,
    activeBrowserUrl,
    pagePath: sanitizePagePath(message.pageUrl),
    pageTitle: message.pageTitle,
    workspaceName: workspace.name,
    latestAttachedAssetUrl: latestHumanWithAsset?.attachedAssetUrl,
    latestAttachedAssetStorageId: latestHumanWithAsset?.attachedAssetStorageId,
  };

  const instructionAgentDoc = boardContext.instructionAgentId
    ? await ctx.db.get("agents", boardContext.instructionAgentId)
    : null;
  const activeAgent: RoomRunActiveAgent | undefined =
    instructionAgentDoc && instructionAgentDoc.workspaceId === room?.workspaceId
      ? (() => {
          const cfg = pickConfig(instructionAgentDoc);
          return {
            id: instructionAgentDoc._id,
            name: instructionAgentDoc.name,
            config: {
              activeTab: boardContext.buildTargetTab,
              name: instructionAgentDoc.name,
              roleTitle: cfg.roleTitle ?? "",
              outcome: cfg.outcome ?? "",
              handoffOwner: cfg.handoffOwner ?? "",
              managerUserId: cfg.managerUserId,
              description: cfg.description,
              instructions: cfg.instructions,
              skills: cfg.skills ?? [],
              traits: resolveTraits(cfg.traits),
              integrations: cfg.integrations ?? [],
              guardrails: cfg.guardrails ?? [],
              starterPrompts: cfg.starterPrompts,
              model: cfg.model,
              tags: cfg.tags,
              maxRunsPerDay: cfg.maxRunsPerDay,
              maxStepsPerRun: cfg.maxStepsPerRun,
              useWorkspaceDefaults: cfg.useWorkspaceDefaults ?? false,
              enabled: cfg.enabled,
            },
          };
        })()
      : undefined;

  let onboarding: RoomRunOnboardingContext | undefined;
  const isTourCapableRoom = room?.roomKind === "meeting" || room?.roomKind === "app";
  if (actingUserId && room && isTourCapableRoom) {
    const [onboardingProgress, membership, workspaceDoc] = await Promise.all([
      ctx.db
        .query("onboardingProgress")
        .withIndex("by_workspace_and_user", (q) =>
          q.eq("workspaceId", room.workspaceId).eq("userId", actingUserId),
        )
        .unique(),
      ctx.db
        .query("workspaceMembers")
        .withIndex("by_workspace_and_user", (q) =>
          q.eq("workspaceId", room.workspaceId).eq("userId", actingUserId),
        )
        .unique(),
      ctx.db.get("workspaces", room.workspaceId),
    ]);
    const isAdmin = membership?.role === "owner" || membership?.role === "admin";
    const mode: "company_admin" | "member_personal" = isAdmin
      ? "company_admin"
      : "member_personal";
    const draft = onboardingProgress?.guidedDraft as Record<string, unknown> | undefined;
    const tourByRoomValues =
      draft?.tourThreadsByRoom &&
      typeof draft.tourThreadsByRoom === "object" &&
      !Array.isArray(draft.tourThreadsByRoom)
        ? Object.values(draft.tourThreadsByRoom as Record<string, unknown>)
        : [];
    const isActiveTourThread =
      Boolean(draft?.tourActive) &&
      (!message.threadId ||
        message.threadId === draft?.officeTourThreadId ||
        message.threadId === draft?.meetingTourThreadId ||
        message.threadId === draft?.tourThreadId ||
        tourByRoomValues.includes(message.threadId));

    if (room.roomKind === "meeting" && onboardingProgress?.guidedStatus === "in_progress") {
      onboarding = {
        active: true,
        tourActive: false,
        isAdmin,
        mode,
        userId: actingUserId,
        workspaceId: room.workspaceId,
        promptBlock: buildOnboardingSystemPrompt({
          companyName: workspaceDoc?.name ?? "your company",
          isAdmin,
          draft,
        }),
      };
    } else if (isActiveTourThread) {
      onboarding = {
        active: false,
        tourActive: true,
        isAdmin,
        mode,
        userId: actingUserId,
        workspaceId: room.workspaceId,
        promptBlock: buildTourSystemPrompt({
          companyName: workspaceDoc?.name ?? "your company",
          isAdmin,
          currentRoute:
            typeof draft?.tourRoute === "string" ? draft.tourRoute : undefined,
          stopIndex:
            typeof draft?.tourStopIndex === "number" ? draft.tourStopIndex : undefined,
        }),
      };
    }
  }

  return {
    trace: message.trace,
    context,
    canvasImageDataUrl,
    integrationConfig,
    boardContext,
    activeAgent,
    onboarding,
  };
}

export async function listWorkspaceAgentsForRun(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
) {
  const agents = await ctx.db
    .query("agents")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(100);
  return agents.map((a) => ({
    id: a._id,
    name: a.name,
    roleTitle: a.roleTitle ?? "",
    outcome: a.outcome ?? "",
    handoffOwner: a.handoffOwner ?? "",
    managerUserId: a.managerUserId ?? null,
    description: a.description,
    color: a.color,
    systemRole: a.systemRole ?? null,
    scope: a.scope ?? "workspace",
    enabled: a.enabled,
    model: a.model,
    tags: a.tags,
    integrations: a.integrations ?? [],
    skills: (a.skills ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      enabled: s.enabled,
    })),
    latestVersion: a.latestVersion ?? null,
  }));
}

export async function readWorkspaceAgentDetail(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  agentId: Id<"agents">,
) {
  const agent = await ctx.db.get("agents", agentId);
  if (!agent) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Agent not found" });
  }
  assertSameWorkspace(workspaceId, agent.workspaceId, "Agent");
  const [rules, triggers, channels, improvements, checks, managerInfo, chatbots] =
    await Promise.all([
      ctx.db
        .query("companyRules")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .take(50),
      ctx.db
        .query("agentTriggers")
        .withIndex("by_agent", (q) => q.eq("agentId", agent._id))
        .collect(),
      ctx.db
        .query("whatsappChannels")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .collect(),
      ctx.db
        .query("agentImprovements")
        .withIndex("by_agent", (q) => q.eq("agentId", agent._id))
        .order("desc")
        .take(15),
      ctx.db
        .query("competencyChecks")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .take(100),
      loadWorkspaceManagerInfo(ctx, workspaceId, agent.managerUserId),
      ctx.db
        .query("crmChatbotWidgets")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .take(50),
    ]);
  const failingChecksCount = checks.filter(
    (c) => c.agentId === agent._id && c.lastStatus === "fail",
  ).length;
  const activeCompanyRuleTitles = rules.filter((r) => r.enabled).map((r) => r.title);
  const workspaceChannels = channels.filter(
    (c) => (c.scope ?? (c.agentId ? "agent" : "workspace")) === "workspace",
  );
  return {
    id: agent._id,
    name: agent.name,
    roleTitle: agent.roleTitle ?? "",
    outcome: agent.outcome ?? "",
    handoffOwner: agent.handoffOwner ?? "",
    managerUserId: agent.managerUserId ?? null,
    manager: managerInfo.manager,
    description: agent.description,
    duties: agent.duties ?? [],
    canDoAlone: agent.canDoAlone ?? [],
    escalateWhen: agent.escalateWhen ?? [],
    color: agent.color,
    systemRole: agent.systemRole ?? null,
    scope: agent.scope ?? "workspace",
    enabled: agent.enabled,
    model: agent.model,
    useWorkspaceDefaults: agent.useWorkspaceDefaults ?? false,
    maxRunsPerDay: agent.maxRunsPerDay,
    maxStepsPerRun: agent.maxStepsPerRun,
    starterPrompts: agent.starterPrompts,
    tags: agent.tags,
    instructions: resolveRuntimeInstructions(agent, agent.instructions),
    personality: resolveTraits(agent.traits),
    guardrails: (agent.guardrails ?? []).map((g) => ({
      id: g.id,
      name: g.name,
      rule: g.rule,
      enabled: g.enabled,
    })),
    integrations: agent.integrations ?? [],
    skills: (agent.skills ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      enabled: s.enabled,
      instructions: s.instructions,
    })),
    triggers: triggers.map((t) => ({
      id: t._id,
      name: t.name,
      kind: t.kind,
      slug: t.slug,
      summary: t.summary,
      schedulePreset: t.schedulePreset ?? null,
      enabled: t.enabled,
      safetyMode: t.safetyMode ?? "approval",
    })),
    channels: workspaceChannels.map((ch) => {
      const defaultId = ch.defaultAgentId ?? ch.agentId;
      const allowedIds = ch.allowedAgentIds ?? [];
      return {
        channelId: ch._id,
        name: ch.label || ch.displayName || ch.phoneNumber || "Workspace WhatsApp",
        status: ch.status,
        routingMode: ch.routingMode ?? "single",
        hasAccess: defaultId === agent._id || allowedIds.includes(agent._id),
        isDefaultLead: defaultId === agent._id,
      };
    }),
    assignedDocIds: agent.assignedDocIds ?? ("all_company_vault" as const),
    assignedSopIds: agent.assignedSopIds ?? ("all_company_vault" as const),
    assignedTemplateIds: agent.assignedTemplateIds ?? ("all_company_vault" as const),
    linkedChatbots: chatbots
      .filter((bot) => bot.agentId === agent._id)
      .map((bot) => ({
        id: bot._id,
        name: bot.name,
        enabled: bot.status === "active",
      })),
    activeCompanyRuleTitles,
    failingChecksCount,
    recentImprovements: improvements.map((imp) => ({
      id: imp._id,
      title: imp.title,
      targetField: imp.targetField,
      status: imp.status,
      appliedAutomatically: Boolean(imp.appliedAutomatically),
      sourceLabel: imp.sourceLabel ?? imp.sourceKind ?? "Scheduled Review",
      evidenceSnippet: imp.evidenceSnippet ?? null,
      rationale: imp.rationale,
      createdAt: imp.createdAt,
      resolvedAt: imp.resolvedAt ?? null,
      revertedAt: imp.revertedAt ?? null,
    })),
  };
}
