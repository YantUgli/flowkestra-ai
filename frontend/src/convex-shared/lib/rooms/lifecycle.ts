import { ConvexError, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import { maybePostOnboardingFollowUp } from "../../onboarding";
import type { projectOwnerType, projectStage } from "../../schema/rooms";
import {
  requireAgentAccess,
  requireEditorRole,
  requireMember,
  requireRoomAccess,
} from "../auth";
import { assertNotSuspended } from "../billing";
import { isLoungeBartender } from "../gia";
import { PROJECT_LIMITS } from "../project_context";
import { ROOM_LIMITS } from "../room_limits";
import { cleanText } from "../validation";

export type ProjectOwnerType = Infer<typeof projectOwnerType>;
export type ProjectStage = Infer<typeof projectStage>;

export async function cleanLinkedSops(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  ids: Id<"sops">[] | undefined,
): Promise<Id<"sops">[] | undefined> {
  if (ids === undefined) return undefined;
  const unique = [...new Set(ids)].slice(0, PROJECT_LIMITS.maxLinkedSops);
  for (const id of unique) {
    const sop = await ctx.db.get("sops", id);
    if (!sop || sop.workspaceId !== workspaceId) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "SOPs must belong to this company",
      });
    }
  }
  return unique;
}

/** Participants must be unique agents of the room's own workspace. */
export async function cleanParticipants(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  ids: Id<"agents">[],
  opts?: { allowLoungeBartender?: boolean },
): Promise<Id<"agents">[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0 || unique.length > ROOM_LIMITS.maxParticipants) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Pick between 1 and ${ROOM_LIMITS.maxParticipants} agents`,
    });
  }
  for (const id of unique) {
    const agent = await requireAgentAccess(ctx, id);
    if (agent.workspaceId !== workspaceId) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Agents must belong to this workspace",
      });
    }
    if (isLoungeBartender(agent) && !opts?.allowLoungeBartender) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Jaxx can only be in The Lounge.",
      });
    }
  }
  return unique;
}

export async function ensureStarterThread(
  ctx: MutationCtx,
  {
    roomId,
    workspaceId,
    userId,
    nowIso,
  }: {
    roomId: Id<"rooms">;
    workspaceId: Id<"workspaces">;
    userId: Id<"users">;
    nowIso: string;
  },
) {
  return await ctx.db.insert("projectThreads", {
    roomId,
    workspaceId,
    title: "New chat",
    titleSource: "default",
    status: "active",
    pinned: false,
    createdBy: userId,
    lastMessageAt: nowIso,
  });
}

/** Drops a deleted agent from every room in its workspace so no room points at a missing agent. */
export async function removeAgentFromRooms(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  agentId: Id<"agents">,
): Promise<void> {
  const rooms = await ctx.db
    .query("rooms")
    .withIndex("by_workspace_and_last_message", (q) => q.eq("workspaceId", workspaceId))
    .take(ROOM_LIMITS.roomsListed);
  for (const room of rooms) {
    if (!room.participantAgentIds.includes(agentId)) continue;
    await ctx.db.patch("rooms", room._id, {
      participantAgentIds: room.participantAgentIds.filter((id) => id !== agentId),
    });
  }
}

export async function listRooms(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  const allRooms = await ctx.db
    .query("rooms")
    .withIndex("by_workspace_and_last_message", (q) => q.eq("workspaceId", args.workspaceId))
    .order("desc")
    .take(ROOM_LIMITS.roomsListed);
  const rooms = allRooms.filter(
    (r) =>
      r.roomKind !== "meeting" &&
      r.roomKind !== "lounge" &&
      r.roomKind !== "app" &&
      !r.marketingKind,
  );
  return await Promise.all(
    rooms.map(async (r) => {
      const [docs, memories] = await Promise.all([
        ctx.db
          .query("projectDocs")
          .withIndex("by_room", (q) => q.eq("roomId", r._id))
          .take(PROJECT_LIMITS.maxDocs),
        ctx.db
          .query("projectMemories")
          .withIndex("by_room", (q) => q.eq("roomId", r._id))
          .take(PROJECT_LIMITS.maxMemories),
      ]);
      return {
        ...r,
        description: r.description ?? "",
        ownerType: r.ownerType ?? ("client" as const),
        department: r.department ?? "",
        status: r.status ?? ("active" as const),
        hasBrief: Boolean(r.briefCanvasItemId || r.briefThreadId || r.briefContent?.trim()),
        docCount: docs.length,
        memoryCount: memories.filter((m) => !m.supersededAt).length,
      };
    }),
  );
}

export async function getRoom(
  ctx: QueryCtx,
  args: { roomId: Id<"rooms"> },
) {
  const { room } = await requireRoomAccess(ctx, args.roomId);
  const [agents, docs, memories, sopRows] = await Promise.all([
    Promise.all(room.participantAgentIds.map((id) => ctx.db.get("agents", id))),
    ctx.db
      .query("projectDocs")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .take(PROJECT_LIMITS.maxDocs),
    ctx.db
      .query("projectMemories")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .take(PROJECT_LIMITS.maxMemories),
    Promise.all((room.linkedSopIds ?? []).map((id) => ctx.db.get("sops", id))),
  ]);
  const validSops = sopRows.filter((s): s is Doc<"sops"> => s !== null);
  return {
    ...room,
    description: room.description ?? "",
    ownerType: room.ownerType ?? ("client" as const),
    department: room.department ?? "",
    clientName: room.clientName ?? "",
    primaryContact: room.primaryContact ?? "",
    stage: room.stage,
    linkedSopIds: validSops.map((s) => s._id),
    linkedSops: validSops.map((s) => ({
      _id: s._id,
      title: s.title,
      department: s.department,
      status: s.status,
    })),
    status: room.status ?? ("active" as const),
    hasBrief: Boolean(room.briefCanvasItemId || room.briefThreadId || room.briefContent?.trim()),
    briefCanvasItemId: room.briefCanvasItemId ?? null,
    briefThreadId: room.briefThreadId ?? null,
    docCount: docs.length,
    memoryCount: memories.filter((m) => !m.supersededAt).length,
    participants: agents
      .filter((a): a is Doc<"agents"> => a !== null)
      .map((a) => ({
        _id: a._id,
        name: a.name,
        color: a.color,
        description: a.description,
        enabled: a.enabled,
        systemRole: a.systemRole ?? null,
      })),
  };
}

export interface CreateRoomArgs {
  workspaceId: Id<"workspaces">;
  name: string;
  description?: string;
  ownerType?: ProjectOwnerType;
  department?: string;
  clientName?: string;
  primaryContact?: string;
  stage?: ProjectStage;
  linkedSopIds?: Id<"sops">[];
  agenda?: string;
  participantsNote?: string;
  groundingPrompt?: string;
  facilitatorMode?: boolean;
  participantAgentIds: Id<"agents">[];
}

export async function createRoom(
  ctx: MutationCtx,
  args: CreateRoomArgs,
): Promise<Id<"rooms">> {
  const { user } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  const name = cleanText(args.name, "Project name", { min: 1, max: ROOM_LIMITS.nameLength });
  const description = args.description?.trim().slice(0, PROJECT_LIMITS.briefLength) || undefined;
  const ownerType = args.ownerType ?? "client";
  const department =
    ownerType === "internal"
      ? args.department?.trim().slice(0, PROJECT_LIMITS.department) || undefined
      : undefined;
  const clientName = args.clientName?.trim().slice(0, PROJECT_LIMITS.clientName) || undefined;
  const primaryContact =
    args.primaryContact?.trim().slice(0, PROJECT_LIMITS.primaryContact) || undefined;
  const linkedSopIds = await cleanLinkedSops(ctx, args.workspaceId, args.linkedSopIds);
  const participantAgentIds = await cleanParticipants(
    ctx,
    args.workspaceId,
    args.participantAgentIds,
  );
  const nowIso = new Date().toISOString();
  const roomId = await ctx.db.insert("rooms", {
    workspaceId: args.workspaceId,
    roomKind: "project",
    name,
    description,
    ownerType,
    department,
    clientName,
    primaryContact,
    stage: args.stage,
    linkedSopIds,
    status: "active",
    participantAgentIds,
    createdBy: user._id,
    lastMessageAt: nowIso,
  });
  const boardId = await ctx.db.insert("projectCanvasItems", {
    roomId,
    workspaceId: args.workspaceId,
    kind: "board",
    title: "Interactive Screen",
    content: "",
    updatedAt: nowIso,
    updatedBy: "user",
  });
  await ctx.db.patch("rooms", roomId, { lastActiveCanvasItemId: boardId });
  await ensureStarterThread(ctx, {
    roomId,
    workspaceId: args.workspaceId,
    userId: user._id,
    nowIso,
  });
  return roomId;
}

export interface UpdateRoomArgs {
  roomId: Id<"rooms">;
  name: string;
  description?: string;
  ownerType?: ProjectOwnerType;
  department?: string;
  clientName?: string;
  primaryContact?: string;
  stage?: ProjectStage;
  linkedSopIds?: Id<"sops">[];
  agenda?: string;
  participantsNote?: string;
  groundingPrompt?: string;
  facilitatorMode?: boolean;
  participantAgentIds: Id<"agents">[];
}

export async function updateRoom(ctx: MutationCtx, args: UpdateRoomArgs) {
  const { room } = await requireRoomAccess(ctx, args.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (room.status === "archived") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "This project is archived. Restore it before editing.",
    });
  }
  const name = cleanText(args.name, "Project name", { min: 1, max: ROOM_LIMITS.nameLength });
  const description = args.description?.trim().slice(0, PROJECT_LIMITS.briefLength) || undefined;
  const ownerType = args.ownerType !== undefined ? args.ownerType : (room.ownerType ?? "client");
  const department =
    ownerType === "internal"
      ? args.department !== undefined
        ? args.department.trim().slice(0, PROJECT_LIMITS.department) || undefined
        : room.department
      : undefined;
  const clientName =
    args.clientName !== undefined
      ? args.clientName.trim().slice(0, PROJECT_LIMITS.clientName) || undefined
      : room.clientName;
  const primaryContact =
    args.primaryContact !== undefined
      ? args.primaryContact.trim().slice(0, PROJECT_LIMITS.primaryContact) || undefined
      : room.primaryContact;
  const stage = args.stage !== undefined ? args.stage : room.stage;
  const linkedSopIds =
    args.linkedSopIds !== undefined
      ? await cleanLinkedSops(ctx, room.workspaceId, args.linkedSopIds)
      : room.linkedSopIds;
  const participantAgentIds = await cleanParticipants(
    ctx,
    room.workspaceId,
    args.participantAgentIds,
    { allowLoungeBartender: room.roomKind === "lounge" },
  );
  await ctx.db.patch("rooms", room._id, {
    name,
    description,
    ownerType,
    department,
    clientName,
    primaryContact,
    stage,
    linkedSopIds,
    ...(args.agenda !== undefined ? { agenda: args.agenda.trim() || undefined } : {}),
    ...(args.participantsNote !== undefined
      ? { participantsNote: args.participantsNote.trim() || undefined }
      : {}),
    ...(args.groundingPrompt !== undefined
      ? { groundingPrompt: args.groundingPrompt.trim() || undefined }
      : {}),
    ...(args.facilitatorMode !== undefined ? { facilitatorMode: args.facilitatorMode } : {}),
    participantAgentIds,
  });
  return null;
}

export async function setRoomArchived(
  ctx: MutationCtx,
  args: { roomId: Id<"rooms">; archived: boolean },
) {
  const { room } = await requireRoomAccess(ctx, args.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (room.marketingKind === "evergreen" && args.archived) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Foundations is built into Marketing and cannot be archived.",
    });
  }
  await ctx.db.patch("rooms", room._id, {
    status: args.archived ? "archived" : "active",
    archivedAt: args.archived ? new Date().toISOString() : undefined,
  });
  if (room.marketingCampaignId) {
    const camp = await ctx.db.get("marketingCampaigns", room.marketingCampaignId);
    if (camp) {
      await ctx.db.patch("marketingCampaigns", camp._id, {
        status: args.archived ? "completed" : "active",
        updatedAt: new Date().toISOString(),
      });
    }
  }
  return null;
}

export async function setRoomFacilitatorMode(
  ctx: MutationCtx,
  args: { roomId: Id<"rooms">; enabled: boolean },
) {
  const { room } = await requireRoomAccess(ctx, args.roomId);
  await assertNotSuspended(ctx, room.workspaceId);
  await ctx.db.patch("rooms", room._id, {
    facilitatorMode: args.enabled,
  });
  return args.enabled;
}

export async function clearRoomMessages(
  ctx: MutationCtx,
  args: {
    roomId: Id<"rooms">;
    threadId?: Id<"projectThreads">;
    mainOnly?: boolean;
  },
) {
  const { room } = await requireRoomAccess(ctx, args.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (room.status === "archived") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "This project is archived. Restore it before clearing chat history.",
    });
  }
  if (args.threadId !== undefined) {
    const thread = await ctx.db.get("projectThreads", args.threadId);
    if (!thread || thread.roomId !== room._id) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Chat thread not found" });
    }
  }
  const filterByThread = args.threadId !== undefined || Boolean(args.mainOnly);
  const [messages, runs] = await Promise.all([
    filterByThread
      ? ctx.db
          .query("roomMessages")
          .withIndex("by_room_and_thread", (q) =>
            q.eq("roomId", room._id).eq("threadId", args.threadId),
          )
          .take(ROOM_LIMITS.purgeBatch)
      : ctx.db
          .query("roomMessages")
          .withIndex("by_room", (q) => q.eq("roomId", room._id))
          .take(ROOM_LIMITS.purgeBatch),
    filterByThread
      ? Promise.resolve([])
      : ctx.db
          .query("roomRuns")
          .withIndex("by_room_and_created", (q) => q.eq("roomId", room._id))
          .take(ROOM_LIMITS.purgeBatch),
  ]);
  await Promise.all([
    ...messages.map((m) => ctx.db.delete("roomMessages", m._id)),
    ...runs.map((r) => ctx.db.delete("roomRuns", r._id)),
  ]);
  // Reset sticky lead memory when clearing a thread or full room chat.
  if (args.threadId !== undefined) {
    await ctx.db.patch("projectThreads", args.threadId, { leadAgentId: undefined });
  } else if (!args.mainOnly) {
    await ctx.db.patch("rooms", room._id, { leadAgentId: undefined });
    const roomThreads = await ctx.db
      .query("projectThreads")
      .withIndex("by_room_and_last_message", (q) => q.eq("roomId", room._id))
      .take(50);
    await Promise.all(
      roomThreads
        .filter((t) => t.leadAgentId !== undefined)
        .map((t) => ctx.db.patch("projectThreads", t._id, { leadAgentId: undefined })),
    );
  } else {
    await ctx.db.patch("rooms", room._id, { leadAgentId: undefined });
  }
  if (messages.length === ROOM_LIMITS.purgeBatch || runs.length === ROOM_LIMITS.purgeBatch) {
    await ctx.scheduler.runAfter(0, internal.rooms.purgeMessagesOnly, {
      roomId: room._id,
      ...(args.threadId !== undefined ? { threadId: args.threadId } : {}),
      ...(args.mainOnly ? { mainOnly: true } : {}),
    });
  }
  return null;
}

export async function purgeRoomMessagesOnly(
  ctx: MutationCtx,
  args: {
    roomId: Id<"rooms">;
    threadId?: Id<"projectThreads">;
    mainOnly?: boolean;
  },
): Promise<null> {
  const filterByThread = args.threadId !== undefined || Boolean(args.mainOnly);
  const [messages, runs] = await Promise.all([
    filterByThread
      ? ctx.db
          .query("roomMessages")
          .withIndex("by_room_and_thread", (q) =>
            q.eq("roomId", args.roomId).eq("threadId", args.threadId),
          )
          .take(ROOM_LIMITS.purgeBatch)
      : ctx.db
          .query("roomMessages")
          .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
          .take(ROOM_LIMITS.purgeBatch),
    filterByThread
      ? Promise.resolve([])
      : ctx.db
          .query("roomRuns")
          .withIndex("by_room_and_created", (q) => q.eq("roomId", args.roomId))
          .take(ROOM_LIMITS.purgeBatch),
  ]);
  await Promise.all([
    ...messages.map((m) => ctx.db.delete("roomMessages", m._id)),
    ...runs.map((r) => ctx.db.delete("roomRuns", r._id)),
  ]);
  if (messages.length === ROOM_LIMITS.purgeBatch || runs.length === ROOM_LIMITS.purgeBatch) {
    await ctx.scheduler.runAfter(0, internal.rooms.purgeMessagesOnly, args);
  }
  return null;
}

export async function removeRoom(
  ctx: MutationCtx,
  args: { roomId: Id<"rooms"> },
) {
  const { room } = await requireRoomAccess(ctx, args.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (room.marketingKind === "evergreen") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Foundations is built into Marketing and cannot be deleted.",
    });
  }
  if (room.marketingCampaignId) {
    const camp = await ctx.db.get("marketingCampaigns", room.marketingCampaignId);
    if (camp) {
      await ctx.db.delete("marketingCampaigns", camp._id);
    }
  }
  await ctx.db.delete("rooms", room._id);
  // Messages, run rows, docs, chunks, and memories can outnumber one transaction, so clear in batches.
  await ctx.scheduler.runAfter(0, internal.rooms.purge, { roomId: room._id });
  return null;
}

export async function purgeRoom(
  ctx: MutationCtx,
  args: { roomId: Id<"rooms"> },
): Promise<null> {
  const [
    messages,
    runs,
    docs,
    chunks,
    memories,
    threads,
    canvasItems,
    boardBlocks,
    proposals,
    promotions,
    discoveries,
  ] = await Promise.all([
    ctx.db
      .query("roomMessages")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .take(ROOM_LIMITS.purgeBatch),
    ctx.db
      .query("roomRuns")
      .withIndex("by_room_and_created", (q) => q.eq("roomId", args.roomId))
      .take(ROOM_LIMITS.purgeBatch),
    ctx.db
      .query("projectDocs")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .take(ROOM_LIMITS.purgeBatch),
    ctx.db
      .query("projectDocChunks")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .take(ROOM_LIMITS.purgeBatch),
    ctx.db
      .query("projectMemories")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .take(ROOM_LIMITS.purgeBatch),
    ctx.db
      .query("projectThreads")
      .withIndex("by_room_and_last_message", (q) => q.eq("roomId", args.roomId))
      .take(ROOM_LIMITS.purgeBatch),
    ctx.db
      .query("projectCanvasItems")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .take(ROOM_LIMITS.purgeBatch),
    ctx.db
      .query("projectBoardBlocks")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .take(ROOM_LIMITS.purgeBatch),
    ctx.db
      .query("canvasProposals")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .take(ROOM_LIMITS.purgeBatch),
    ctx.db
      .query("companyPromotionRequests")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .take(ROOM_LIMITS.purgeBatch),
    ctx.db
      .query("discoverySessions")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .take(ROOM_LIMITS.purgeBatch),
  ]);
  for (const doc of docs) {
    if (doc.storageId) await ctx.storage.delete(doc.storageId).catch(() => {});
  }
  for (const block of boardBlocks) {
    if (block.fileStorageId) await ctx.storage.delete(block.fileStorageId).catch(() => {});
  }
  await Promise.all([
    ...messages.map((m) => ctx.db.delete("roomMessages", m._id)),
    ...runs.map((r) => ctx.db.delete("roomRuns", r._id)),
    ...docs.map((d) => ctx.db.delete("projectDocs", d._id)),
    ...chunks.map((c) => ctx.db.delete("projectDocChunks", c._id)),
    ...memories.map((mem) => ctx.db.delete("projectMemories", mem._id)),
    ...threads.map((th) => ctx.db.delete("projectThreads", th._id)),
    ...canvasItems.map((ci) => ctx.db.delete("projectCanvasItems", ci._id)),
    ...boardBlocks.map((bb) => ctx.db.delete("projectBoardBlocks", bb._id)),
    ...proposals.map((cp) => ctx.db.delete("canvasProposals", cp._id)),
    ...promotions.map((pr) => ctx.db.delete("companyPromotionRequests", pr._id)),
    ...discoveries.map((ds) => ctx.db.delete("discoverySessions", ds._id)),
  ]);
  if (
    messages.length === ROOM_LIMITS.purgeBatch ||
    runs.length === ROOM_LIMITS.purgeBatch ||
    docs.length === ROOM_LIMITS.purgeBatch ||
    chunks.length === ROOM_LIMITS.purgeBatch ||
    memories.length === ROOM_LIMITS.purgeBatch ||
    threads.length === ROOM_LIMITS.purgeBatch ||
    canvasItems.length === ROOM_LIMITS.purgeBatch ||
    boardBlocks.length === ROOM_LIMITS.purgeBatch ||
    proposals.length === ROOM_LIMITS.purgeBatch ||
    promotions.length === ROOM_LIMITS.purgeBatch ||
    discoveries.length === ROOM_LIMITS.purgeBatch
  ) {
    await ctx.scheduler.runAfter(0, internal.rooms.purge, args);
  }
  return null;
}

export async function inviteRoomParticipant(
  ctx: MutationCtx,
  args: {
    roomId: Id<"rooms">;
    participantType: "user" | "agent";
    userId?: Id<"users">;
    agentId?: Id<"agents">;
  },
) {
  const { room } = await requireRoomAccess(ctx, args.roomId);
  const { user, membership } = await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);
  let added = false;
  if (args.participantType === "user" && args.userId) {
    const targetMembership = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace_and_user", (q) =>
        q.eq("workspaceId", room.workspaceId).eq("userId", args.userId!),
      )
      .unique();
    if (!targetMembership) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "User is not a member of this workspace",
      });
    }
    const current = room.participantUserIds ?? [];
    if (!current.includes(args.userId)) {
      await ctx.db.patch("rooms", room._id, { participantUserIds: [...current, args.userId] });
      added = true;
    }
  } else if (args.participantType === "agent" && args.agentId) {
    const agent = await ctx.db.get("agents", args.agentId);
    if (!agent || agent.workspaceId !== room.workspaceId) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Invalid agent" });
    }
    if (isLoungeBartender(agent) && room.roomKind !== "lounge") {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Jaxx can only be in The Lounge.",
      });
    }
    if (!room.participantAgentIds.includes(args.agentId)) {
      await ctx.db.patch("rooms", room._id, {
        participantAgentIds: [...room.participantAgentIds, args.agentId],
      });
      added = true;
    }
  }
  if (added && room.roomKind === "meeting") {
    await maybePostOnboardingFollowUp(ctx, {
      workspaceId: room.workspaceId,
      userId: user._id,
      isAdmin: membership.role === "owner" || membership.role === "admin",
      kind: "invite_completed",
    });
  }
}

export async function dismissRoomParticipant(
  ctx: MutationCtx,
  args: {
    roomId: Id<"rooms">;
    participantType: "user" | "agent";
    userId?: Id<"users">;
    agentId?: Id<"agents">;
  },
) {
  const { room } = await requireRoomAccess(ctx, args.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (args.participantType === "user" && args.userId) {
    const current = room.participantUserIds ?? [];
    await ctx.db.patch("rooms", room._id, {
      participantUserIds: current.filter((id) => id !== args.userId),
    });
  } else if (args.participantType === "agent" && args.agentId) {
    await ctx.db.patch("rooms", room._id, {
      participantAgentIds: room.participantAgentIds.filter((id) => id !== args.agentId),
    });
  }
}

export async function setRoomCurrentPresenter(
  ctx: MutationCtx,
  args: { roomId: Id<"rooms">; takeFloor?: boolean },
) {
  const { room, user } = await requireRoomAccess(ctx, args.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);
  const name = user.name?.trim() || user.email || "Teammate";
  await ctx.db.patch("rooms", room._id, {
    currentPresenter:
      args.takeFloor === false ? undefined : { type: "user", userId: user._id, name },
  });
}
