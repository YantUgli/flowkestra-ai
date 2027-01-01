import { ConvexError, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import type { pageContext } from "../../schema/page_context";
import { requireRoomAccess } from "../auth";
import { isPlatformAdminUser } from "../../saas/auth";
import { resolveRoomFacilitatorMode } from "../aifos_prompt";
import {
  assertNotSuspended,
  consumeCapabilityCredits,
  getPlanId,
} from "../billing";
import { isGia } from "../gia";
import { findTourStopIndex, getTourStops } from "../onboarding_script";
import { cleanPageContext } from "../page_context";
import { canGenerateArtwork } from "../plans";
import {
  detectLeadTransferRequest,
  expandAgentAliases,
  parseMentionsWithAliases,
  pickDefaultRoomLeader,
} from "../room_lead";
import { ROOM_LIMITS } from "../room_limits";
import { dispatchRuns } from "../room_orchestrator";
import { parseLoungeAddressed } from "../room_prompt";
import { cleanUiSnapshot } from "../ui_snapshot";
import { cleanText } from "../validation";

export async function listRoomMessages(
  ctx: QueryCtx,
  args: { roomId: Id<"rooms">; threadId?: Id<"projectThreads"> },
) {
  const { user } = await requireRoomAccess(ctx, args.roomId);
  const viewerIsPlatformAdmin = await isPlatformAdminUser(ctx, user);
  const latest = await ctx.db
    .query("roomMessages")
    .withIndex("by_room_and_thread", (q) =>
      q.eq("roomId", args.roomId).eq("threadId", args.threadId),
    )
    .order("desc")
    .take(ROOM_LIMITS.messagesListed);
  const agentIds = [
    ...new Set(latest.flatMap((m) => (m.sender.type === "agent" ? [m.sender.agentId] : []))),
  ];
  const agents = new Map(
    (await Promise.all(agentIds.map((id) => ctx.db.get("agents", id))))
      .filter((a): a is Doc<"agents"> => a !== null)
      .map((a) => [a._id, a]),
  );
  return await Promise.all(
    latest
      .filter((m) => m.status !== "skipped" && !m.hiddenFromFeed)
      .reverse()
      .map(async (m) => {
        const agent = m.sender.type === "agent" ? agents.get(m.sender.agentId) : undefined;
        const senderName =
          m.sender.type === "user"
            ? m.sender.name
            : m.sender.type === "agent"
              ? (agent?.name ?? "Removed agent")
              : "GROWTH AGENT";
        const resolvedArtworks = m.generatedArtworks?.length
          ? await Promise.all(
              m.generatedArtworks.map(async (art) => ({
                ...art,
                url: await ctx.storage.getUrl(art.storageId),
              })),
            )
          : undefined;
        return {
          _id: m._id,
          _creationTime: m._creationTime,
          contextRoomId: m.contextRoomId,
          contextRoomName: m.contextRoomName,
          contextScopeType: m.contextScopeType,
          senderType: m.sender.type,
          senderUserId: m.sender.type === "user" ? m.sender.userId : undefined,
          senderName,
          senderColor: agent?.color ?? "vermilion",
          content: m.content,
          status: m.status,
          error: m.error,
          depth: m.depth,
          mentionedAgentIds: m.mentionedAgentIds,
          trace: m.trace,
          instructionDraft: m.instructionDraft,
          directPush: m.directPush,
          crmSteps: m.crmSteps,
          crmFollowDirective: m.crmFollowDirective,
          crmProposals: m.crmProposals,
          proposals: m.proposals,
          integrationRequests: m.integrationRequests,
          stagedBlueprintRef: m.stagedBlueprintRef,
          workspaceNavDirective: m.workspaceNavDirective,
          guidedPopupDirective: m.guidedPopupDirective,
          uiActionPlan: m.uiActionPlan,
          supportReportDraft: m.supportReportDraft,
          builderGapRefs: viewerIsPlatformAdmin ? m.builderGapRefs : undefined,
          onboardingStepCard: m.onboardingStepCard,
          agentCreationCard: m.agentCreationCard,
          generatedArtworks: resolvedArtworks,
          messageKind: m.messageKind,
          compactedGroupId: m.compactedGroupId,
          compactedLabel: m.compactedLabel,
          compactedCount: m.compactedCount,
          compactedAt: m.compactedAt,
        };
      }),
  );
}

export async function generateChatAssetUploadUrl(
  ctx: MutationCtx,
  args: { roomId: Id<"rooms"> },
) {
  const { room } = await requireRoomAccess(ctx, args.roomId);
  await assertNotSuspended(ctx, room.workspaceId);
  return await ctx.storage.generateUploadUrl();
}

export interface SendRoomMessageArgs {
  roomId: Id<"rooms">;
  threadId?: Id<"projectThreads">;
  contextRoomId?: Id<"rooms">;
  content: string;
  pageContext?: Infer<typeof pageContext>;
  uiSnapshot?: string;
  activeCanvasItemId?: Id<"projectCanvasItems">;
  userEditedCanvas?: boolean;
  imageDataUrl?: string;
  attachedAssetStorageId?: Id<"_storage">;
  attachedAssetName?: string;
  loungeLocale?: string;
  canPushToCenterPane?: boolean;
  buildTargetTab?: string;
  originatingLandingDraft?: {
    pageId?: string;
    title: string;
    slug: string;
    returnPath: string;
  };
  hasPresentationBoard?: boolean;
  canAct?: boolean;
  reasoningMode?: boolean;
  hiddenFromFeed?: boolean;
}

function resolveContextScopeType(contextRoom: Doc<"rooms">): "hub" | "campaign" | "client" {
  const isIsolatedContext =
    contextRoom.isolationMode === "isolated_client" ||
    (contextRoom.isolationMode !== "hub" &&
      contextRoom.ownerType === "client" &&
      (contextRoom.roomKind ?? "project") === "project");
  return contextRoom.marketingKind === "campaign"
    ? "campaign"
    : isIsolatedContext
      ? "client"
      : "hub";
}

async function resolveTourTargetAgent(
  ctx: MutationCtx,
  room: Doc<"rooms">,
  userId: Id<"users">,
  threadId: Id<"projectThreads">,
  enabledParticipants: Doc<"agents">[],
): Promise<Id<"agents">[]> {
  const [onboardingProgress, membership] = await Promise.all([
    ctx.db
      .query("onboardingProgress")
      .withIndex("by_workspace_and_user", (q) =>
        q.eq("workspaceId", room.workspaceId).eq("userId", userId),
      )
      .unique(),
    ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace_and_user", (q) =>
        q.eq("workspaceId", room.workspaceId).eq("userId", userId),
      )
      .unique(),
  ]);
  const draft = onboardingProgress?.guidedDraft as Record<string, unknown> | undefined;
  if (
    draft?.tourActive !== true ||
    typeof draft.meetingTourThreadId !== "string" ||
    threadId !== draft.meetingTourThreadId
  ) {
    return [];
  }
  const isAdmin = membership?.role === "owner" || membership?.role === "admin";
  const tourVariant: "admin" | "member" =
    draft.tourVariant === "member" || !isAdmin ? "member" : "admin";
  const stops = getTourStops(tourVariant === "admin");
  const rawIdx =
    typeof draft.tourStopIndex === "number" && Number.isFinite(draft.tourStopIndex)
      ? draft.tourStopIndex
      : findTourStopIndex(stops, typeof draft.tourRoute === "string" ? draft.tourRoute : "");
  const safeIdx = Math.min(stops.length - 1, Math.max(0, Math.round(rawIdx)));
  const stop = stops[safeIdx];
  if (stop) {
    const gia = enabledParticipants.find((a) => isGia(a));
    return gia ? [gia._id] : [];
  }
  return [];
}

async function resolveUnmentionedTargetAgents(
  ctx: MutationCtx,
  opts: {
    room: Doc<"rooms">;
    contextRoom: Doc<"rooms">;
    threadId?: Id<"projectThreads">;
    prevContextRoomId?: Id<"rooms">;
    participants: Doc<"agents">[];
    enabledParticipants: Doc<"agents">[];
    validStoredLead: Doc<"agents"> | null;
  },
): Promise<Id<"agents">[]> {
  const {
    room,
    contextRoom,
    threadId,
    prevContextRoomId,
    participants,
    enabledParticipants,
    validStoredLead,
  } = opts;
  const participantIds = new Set(enabledParticipants.map((a) => a._id));
  const contextChanged = prevContextRoomId && prevContextRoomId !== contextRoom._id;
  const contextRoomAgents = enabledParticipants.filter((a) =>
    contextRoom.participantAgentIds.includes(a._id),
  );

  if (room.roomKind === "lounge") {
    // Lounge exception: pick a random enabled agent who is NOT the last agent who spoke.
    const recent = await ctx.db
      .query("roomMessages")
      .withIndex("by_room_and_thread", (q) =>
        q.eq("roomId", room._id).eq("threadId", threadId),
      )
      .order("desc")
      .take(30);
    const lastAgentMsg = recent.find(
      (m) =>
        m.sender.type === "agent" &&
        (m.status === "done" || m.status === "stopped") &&
        participantIds.has(m.sender.agentId),
    );
    const lastAgentId =
      lastAgentMsg && lastAgentMsg.sender.type === "agent"
        ? lastAgentMsg.sender.agentId
        : null;
    const pool =
      enabledParticipants.length > 1 && lastAgentId
        ? enabledParticipants.filter((a) => a._id !== lastAgentId)
        : enabledParticipants;
    if (pool.length > 0) {
      const picked = pool[Math.floor(Math.random() * pool.length)]!;
      return [picked._id];
    }
    return [];
  }

  if (contextChanged && contextRoomAgents.length > 0) {
    const ctxLeader = pickDefaultRoomLeader(contextRoom, contextRoomAgents) ?? contextRoomAgents[0];
    return ctxLeader ? [ctxLeader._id] : [];
  }

  if (validStoredLead) {
    // Remembered Lead Agent for this chat answers unmentioned messages.
    return [validStoredLead._id];
  }

  if (resolveRoomFacilitatorMode(contextRoom) || resolveRoomFacilitatorMode(room)) {
    // Facilitation Mode: route unmentioned turns to the room's leading agent.
    const leader = pickDefaultRoomLeader(contextRoom, participants);
    return leader ? [leader._id] : [];
  }

  // All rooms default to GIA when no sticky lead is stored.
  const preferredLeader =
    contextRoom._id !== room._id
      ? (pickDefaultRoomLeader(contextRoom, contextRoomAgents) ??
        enabledParticipants.find((a) => isGia(a)))
      : pickDefaultRoomLeader(contextRoom, participants);
  if (preferredLeader) {
    return [preferredLeader._id];
  }

  const recent = await ctx.db
    .query("roomMessages")
    .withIndex("by_room_and_thread", (q) =>
      q.eq("roomId", room._id).eq("threadId", threadId),
    )
    .order("desc")
    .take(30);
  const lastAgentMsg = recent.find(
    (m) =>
      m.sender.type === "agent" &&
      (m.status === "done" || m.status === "stopped") &&
      participantIds.has(m.sender.agentId),
  );
  if (lastAgentMsg && lastAgentMsg.sender.type === "agent") {
    return [lastAgentMsg.sender.agentId];
  }
  const fallback = enabledParticipants[0] ?? participants[0];
  return fallback ? [fallback._id] : [];
}

/** A person posts a message. @mentioned agents run; with no mention, every agent hears it and may stay silent. */
export async function sendRoomMessage(ctx: MutationCtx, args: SendRoomMessageArgs) {
  const { room, user } = await requireRoomAccess(ctx, args.roomId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (room.status === "archived") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "This project is archived. Restore it to continue chatting.",
    });
  }
  if (args.threadId) {
    const thread = await ctx.db.get("projectThreads", args.threadId);
    if (!thread || thread.roomId !== room._id) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Chat thread not found" });
    }
    if (thread.status === "archived") {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "This chat is archived. Restore it to continue chatting.",
      });
    }
  }
  const content = cleanText(args.content, "Message", { min: 1, max: ROOM_LIMITS.messageLength });
  const pageCtx = cleanPageContext(args.pageContext);
  const uiSnapshot = cleanUiSnapshot(args.uiSnapshot);
  const rawImage = args.imageDataUrl?.trim();
  const safeImageDataUrl =
    rawImage && rawImage.startsWith("data:image/") && rawImage.length <= 600_000
      ? rawImage
      : undefined;
  const attachedAssetUrl = args.attachedAssetStorageId
    ? ((await ctx.storage.getUrl(args.attachedAssetStorageId)) ?? undefined)
    : undefined;
  const attachedAssetName =
    attachedAssetUrl && args.attachedAssetName?.trim()
      ? args.attachedAssetName.trim().slice(0, 120)
      : undefined;
  const rawContextRoom = args.contextRoomId
    ? await ctx.db.get("rooms", args.contextRoomId)
    : null;
  if (args.contextRoomId && (!rawContextRoom || rawContextRoom.workspaceId !== room.workspaceId)) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "Context room must belong to this company",
    });
  }
  const contextRoom = rawContextRoom ?? room;
  const contextScopeType = resolveContextScopeType(contextRoom);

  const rosterAgentIds = [
    ...new Set([...room.participantAgentIds, ...contextRoom.participantAgentIds]),
  ];
  const participants = (
    await Promise.all(rosterAgentIds.map((id) => ctx.db.get("agents", id)))
  ).filter((a): a is Doc<"agents"> => a !== null);
  const enabledParticipants = participants.filter((a) => a.enabled);
  const agentRefs = participants.map((a) => ({ id: a._id, name: a.name }));
  const enabledRefs = enabledParticipants.map((a) => ({ id: a._id, name: a.name }));
  const rawMentioned = (
    room.roomKind === "lounge"
      ? parseLoungeAddressed(content, agentRefs)
      : parseMentionsWithAliases(content, agentRefs)
  ) as Id<"agents">[];
  const transfer =
    room.roomKind !== "lounge" ? detectLeadTransferRequest(content, enabledRefs) : null;
  const mentioned = transfer ? [transfer.targetAgentId as Id<"agents">] : rawMentioned;

  const prevRecentUser = await ctx.db
    .query("roomMessages")
    .withIndex("by_room_and_thread", (q) =>
      q.eq("roomId", room._id).eq("threadId", args.threadId),
    )
    .order("desc")
    .take(8);
  const prevContextRoomId = prevRecentUser.find(
    (m) => m.sender.type === "user" && m.contextRoomId,
  )?.contextRoomId;

  const safeOriginatingLandingDraft = (() => {
    const raw = args.originatingLandingDraft;
    if (!raw) return undefined;
    const returnPath = raw.returnPath.trim().slice(0, 320);
    if (!returnPath.startsWith(`/w/${room.workspaceId}/`)) return undefined;
    const title = raw.title.trim().slice(0, 140) || "New Landing Page";
    const slug = raw.slug.trim().slice(0, 100);
    const pageId = raw.pageId?.trim().slice(0, 80) || undefined;
    return {
      ...(pageId ? { pageId } : {}),
      title,
      slug,
      returnPath,
    };
  })();

  const now = new Date().toISOString();
  const messageId = await ctx.db.insert("roomMessages", {
    roomId: room._id,
    threadId: args.threadId,
    contextRoomId: contextRoom._id,
    contextRoomName: contextRoom.name,
    contextScopeType,
    sender: { type: "user", userId: user._id, name: user.name ?? user.email ?? "Someone" },
    content,
    mentionedAgentIds: mentioned,
    status: "done",
    depth: 0,
    ...(safeOriginatingLandingDraft ? { originatingLandingDraft: safeOriginatingLandingDraft } : {}),
    ...(args.hiddenFromFeed ? { hiddenFromFeed: true } : {}),
    ...(attachedAssetUrl && args.attachedAssetStorageId
      ? {
          attachedAssetStorageId: args.attachedAssetStorageId,
          attachedAssetUrl,
          ...(attachedAssetName ? { attachedAssetName } : {}),
        }
      : {}),
  });
  await ctx.db.patch("rooms", room._id, {
    lastMessageAt: now,
    ...(args.activeCanvasItemId && contextRoom._id === room._id
      ? { lastActiveCanvasItemId: args.activeCanvasItemId }
      : {}),
  });
  if (args.activeCanvasItemId) {
    const activeCanvas = await ctx.db.get("projectCanvasItems", args.activeCanvasItemId);
    if (activeCanvas && activeCanvas.roomId === contextRoom._id) {
      await ctx.db.patch("projectCanvasItems", activeCanvas._id, {
        lastThreadId: args.threadId,
      });
    }
  }
  let activeThread: Doc<"projectThreads"> | null = null;
  if (args.threadId) {
    const thread = await ctx.db.get("projectThreads", args.threadId);
    if (thread) {
      await ctx.db.patch("projectThreads", thread._id, {
        lastMessageAt: now,
      });
      activeThread = thread;
    }
  }
  const parent = await ctx.db.get("roomMessages", messageId);
  if (!parent) throw new ConvexError({ code: "NOT_FOUND", message: "Message not found" });

  const setThreadOrRoomLead = async (nextLeadId: Id<"agents">) => {
    if (activeThread) {
      await ctx.db.patch("projectThreads", activeThread._id, { leadAgentId: nextLeadId });
    } else {
      await ctx.db.patch("rooms", room._id, { leadAgentId: nextLeadId });
    }
  };

  const currentStoredLeadId = activeThread ? activeThread.leadAgentId : room.leadAgentId;
  const validStoredLead = currentStoredLeadId
    ? (enabledParticipants.find((a) => a._id === currentStoredLeadId) ?? null)
    : null;

  let targetAgentIds: Id<"agents">[] = mentioned;

  if (room.roomKind !== "lounge") {
    if (transfer) {
      const nextLeadId = transfer.targetAgentId as Id<"agents">;
      await setThreadOrRoomLead(nextLeadId);
      if (!validStoredLead || validStoredLead._id !== nextLeadId) {
        await ctx.db.insert("roomMessages", {
          roomId: room._id,
          threadId: args.threadId,
          sender: { type: "system" },
          content: `${transfer.targetAgentName} is now leading this chat.`,
          mentionedAgentIds: [],
          status: "done",
          depth: 0,
        });
      }
      targetAgentIds = [nextLeadId];
    } else if (mentioned.length > 0 && !validStoredLead) {
      // Remember the first requested enabled agent as the chat's Lead Agent until New Chat / Clear Chat.
      const enabledSet = new Set(enabledParticipants.map((a) => a._id));
      const firstEnabledMention = mentioned.find((id) => enabledSet.has(id));
      if (firstEnabledMention) {
        await setThreadOrRoomLead(firstEnabledMention);
      }
    }
  }

  if (targetAgentIds.length === 0 && room.roomKind === "meeting" && args.threadId) {
    targetAgentIds = await resolveTourTargetAgent(
      ctx,
      room,
      user._id,
      args.threadId,
      enabledParticipants,
    );
  }

  if (targetAgentIds.length === 0) {
    targetAgentIds = await resolveUnmentionedTargetAgents(ctx, {
      room,
      contextRoom,
      threadId: args.threadId,
      prevContextRoomId,
      participants,
      enabledParticipants,
      validStoredLead,
    });
  }

  await dispatchRuns(ctx, {
    room,
    parent,
    targetAgentIds,
    pageContext: pageCtx,
    uiSnapshot,
    activeCanvasItemId: args.activeCanvasItemId,
    userEditedCanvas: args.userEditedCanvas,
    imageDataUrl: safeImageDataUrl,
    loungeLocale: args.loungeLocale?.trim().slice(0, 60) || undefined,
    canPushToCenterPane: args.canPushToCenterPane,
    buildTargetTab: args.buildTargetTab,
    originatingLandingDraft: safeOriginatingLandingDraft,
    hasPresentationBoard: args.hasPresentationBoard,
    canAct: args.canAct,
    reasoningMode: args.reasoningMode,
  });

  if (prevContextRoomId && prevContextRoomId !== contextRoom._id) {
    await ctx.scheduler.runAfter(0, internal.librarian.runRoomLibrarian, {
      roomId: prevContextRoomId,
    });
  }
  if (contextRoom.roomKind !== "lounge" && contextRoom.roomKind !== "meeting") {
    await ctx.scheduler.runAfter(45_000, internal.librarian.runRoomLibrarian, {
      roomId: contextRoom._id,
    });
  }
  return null;
}

export async function stopRoomMessage(
  ctx: MutationCtx,
  args: { messageId: Id<"roomMessages"> },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) throw new ConvexError({ code: "NOT_FOUND", message: "Message not found" });
  const { room } = await requireRoomAccess(ctx, message.roomId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (message.status === "pending" || message.status === "streaming") {
    await ctx.db.patch("roomMessages", message._id, { status: "stopped" });
  }
  return null;
}

export async function handoffLeadFromRun(
  ctx: MutationCtx,
  args: {
    sourceMessageId: Id<"roomMessages">;
    targetAgentName: string;
  },
): Promise<{ ok: boolean; agentName?: string; reason?: string }> {
  const sourceMsg = await ctx.db.get("roomMessages", args.sourceMessageId);
  if (!sourceMsg) return { ok: false, reason: "Message not found." };
  const room = await ctx.db.get("rooms", sourceMsg.roomId);
  if (!room || room.status === "archived" || room.roomKind === "lounge") {
    return { ok: false, reason: "Room does not support lead handoff." };
  }
  const workspace = await ctx.db.get("workspaces", room.workspaceId);
  if (!workspace || workspace.deletedAt || workspace.suspendedAt) {
    return { ok: false, reason: "Workspace is unavailable or suspended." };
  }
  const participants = (
    await Promise.all(room.participantAgentIds.map((id) => ctx.db.get("agents", id)))
  ).filter((a): a is Doc<"agents"> => a !== null && a.enabled);

  const requested = args.targetAgentName.trim().replace(/^@/, "").toLowerCase();
  const target =
    participants.find((a) =>
      expandAgentAliases(a.name).some((alias) => alias.toLowerCase() === requested),
    ) ?? participants.find((a) => a.name.toLowerCase().includes(requested));
  if (!target) {
    return {
      ok: false,
      reason: `Could not find enabled room participant matching "${args.targetAgentName}". Available: ${participants.map((a) => a.name).join(", ")}`,
    };
  }

  if (sourceMsg.threadId) {
    const thread = await ctx.db.get("projectThreads", sourceMsg.threadId);
    if (thread && thread.roomId === room._id) {
      await ctx.db.patch("projectThreads", thread._id, { leadAgentId: target._id });
    }
  } else {
    await ctx.db.patch("rooms", room._id, { leadAgentId: target._id });
  }

  const recent = await ctx.db
    .query("roomMessages")
    .withIndex("by_room_and_thread", (q) =>
      q.eq("roomId", room._id).eq("threadId", sourceMsg.threadId),
    )
    .order("desc")
    .take(15);
  const parentUserMsg = recent.find(
    (m) => m.sender.type === "user" && m._creationTime <= sourceMsg._creationTime,
  );

  await ctx.db.insert("roomMessages", {
    roomId: room._id,
    threadId: sourceMsg.threadId,
    sender: { type: "system" },
    content: `${target.name} is now leading this chat.`,
    mentionedAgentIds: [],
    status: "done",
    depth: 0,
  });

  if (
    parentUserMsg &&
    target._id !== (sourceMsg.sender.type === "agent" ? sourceMsg.sender.agentId : undefined)
  ) {
    await dispatchRuns(ctx, {
      room,
      parent: parentUserMsg,
      targetAgentIds: [target._id],
      canPushToCenterPane: sourceMsg.canPushToCenterPane,
      buildTargetTab: sourceMsg.buildTargetTab,
      hasPresentationBoard: sourceMsg.hasPresentationBoard,
      canAct: sourceMsg.canAct,
    });
  }

  return { ok: true, agentName: target.name };
}

/** Gates AI artwork generation to Pro/Team/Enterprise plans and deducts 5 image credits. */
export async function consumeArtworkCredits(
  ctx: MutationCtx,
  args: { workspaceId: Id<"workspaces"> },
): Promise<{
  allowed: boolean;
  upgradeRequired: boolean;
  creditsCharged: number;
  reason?: string;
}> {
  const workspace = await ctx.db.get("workspaces", args.workspaceId);
  if (!workspace || workspace.deletedAt || workspace.suspendedAt) {
    return {
      allowed: false,
      upgradeRequired: false,
      creditsCharged: 0,
      reason: "Workspace is paused or unavailable.",
    };
  }
  const plan = await getPlanId(ctx, args.workspaceId);
  if (!canGenerateArtwork(plan)) {
    return {
      allowed: false,
      upgradeRequired: true,
      creditsCharged: 0,
      reason:
        "AI Artwork Generation is available on the Pro plan and above. Upgrade in Billing & Plan to create custom artwork, backgrounds, and visuals across all studios, Meeting Room, and Projects.",
    };
  }
  const decision = await consumeCapabilityCredits(ctx, args.workspaceId, "image");
  return {
    allowed: decision.allowed,
    upgradeRequired: false,
    creditsCharged: decision.creditsCharged,
    ...(decision.reason ? { reason: decision.reason } : {}),
  };
}

/** Attaches a generated artwork card to an agent room message. */
export async function appendGeneratedArtwork(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    storageId: Id<"_storage">;
    prompt: string;
    title?: string;
    aspectRatio: string;
    model: string;
    appliedTo?: string;
  },
) {
  const msg = await ctx.db.get("roomMessages", args.messageId);
  if (!msg) return null;
  const existing = msg.generatedArtworks ?? [];
  await ctx.db.patch("roomMessages", args.messageId, {
    generatedArtworks: [
      ...existing.slice(-7),
      {
        id: crypto.randomUUID(),
        storageId: args.storageId,
        prompt: args.prompt.slice(0, 800),
        ...(args.title?.trim() ? { title: args.title.trim().slice(0, 120) } : {}),
        aspectRatio: args.aspectRatio,
        model: args.model,
        ...(args.appliedTo?.trim() ? { appliedTo: args.appliedTo.trim().slice(0, 80) } : {}),
      },
    ],
  });
  return null;
}
