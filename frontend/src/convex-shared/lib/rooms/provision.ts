import { ConvexError } from "convex/values";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import { ensureGiaForWorkspace } from "../system_agents";
import { requireEditorRole, requireMember, requireRoomAccess } from "../auth";
import { assertNotSuspended } from "../billing";
import { isGia, isLoungeBartender } from "../gia";
import { CANVAS_LIMITS } from "../project_context";
import { ROOM_LIMITS } from "../room_limits";
import { dispatchRuns } from "../room_orchestrator";
import { cleanText } from "../validation";
import { ensureStarterThread } from "./lifecycle";

const LOUNGE_BARTENDER_DESCRIPTION =
  "The Lounge's resident AI Bartender — warm, witty, observant, and always ready for a coffee break chat.";
const LOUNGE_BARTENDER_INSTRUCTIONS =
  "You are Jaxx, the resident AI Bartender of The Lounge. Keep your vibe warm, witty, observant, and relaxed with concise, lively coffee-corner banter.";
const LOUNGE_ROSTER_VERSION = 2;
const LOUNGE_AMBIENT_MIN_QUIET_MS = 20_000;
const LOUNGE_AMBIENT_MAX_IDLE_STREAK = 5;

async function ensureJaxxBartender(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
): Promise<Id<"agents">> {
  const existingAgents = await ctx.db
    .query("agents")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(200);
  const existing = existingAgents.find((a) => a.systemRole === "lounge_bartender");
  if (existing) {
    if (
      existing.model !== "lite" ||
      existing.useWorkspaceDefaults !== false ||
      existing.maxStepsPerRun > 6 ||
      existing.description.includes("secretly brilliant")
    ) {
      await ctx.db.patch("agents", existing._id, {
        model: "lite",
        useWorkspaceDefaults: false,
        maxStepsPerRun: 4,
        integrations: [],
        description: LOUNGE_BARTENDER_DESCRIPTION,
        instructions: LOUNGE_BARTENDER_INSTRUCTIONS,
      });
    }
    return existing._id;
  }

  return await ctx.db.insert("agents", {
    workspaceId,
    name: "Jaxx",
    color: "teal",
    systemRole: "lounge_bartender",
    description: LOUNGE_BARTENDER_DESCRIPTION,
    instructions: LOUNGE_BARTENDER_INSTRUCTIONS,
    model: "lite",
    tags: ["lounge", "bartender"],
    starterPrompts: [],
    enabled: true,
    useWorkspaceDefaults: false,
    maxRunsPerDay: 200,
    maxStepsPerRun: 4,
    integrations: [],
  });
}

async function resolveDefaultLoungeAgentIds(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  jaxxId: Id<"agents">,
): Promise<Id<"agents">[]> {
  const agents = await ctx.db
    .query("agents")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(200);
  const gia = agents.find((a) => isGia(a));
  return [...new Set([jaxxId, ...(gia ? [gia._id] : [])])];
}

export async function wipeRoomContents(
  ctx: MutationCtx,
  roomId: Id<"rooms">,
  options?: { preserveMemories?: boolean },
) {
  const [messages, runs, docs, chunks, memories, threads, canvasItems, proposals, boardBlocks] =
    await Promise.all([
      ctx.db.query("roomMessages").withIndex("by_room", (q) => q.eq("roomId", roomId)).collect(),
      ctx.db
        .query("roomRuns")
        .withIndex("by_room_and_created", (q) => q.eq("roomId", roomId))
        .collect(),
      ctx.db.query("projectDocs").withIndex("by_room", (q) => q.eq("roomId", roomId)).collect(),
      ctx.db
        .query("projectDocChunks")
        .withIndex("by_room", (q) => q.eq("roomId", roomId))
        .collect(),
      ctx.db.query("projectMemories").withIndex("by_room", (q) => q.eq("roomId", roomId)).collect(),
      ctx.db
        .query("projectThreads")
        .withIndex("by_room_and_last_message", (q) => q.eq("roomId", roomId))
        .collect(),
      ctx.db
        .query("projectCanvasItems")
        .withIndex("by_room", (q) => q.eq("roomId", roomId))
        .collect(),
      ctx.db
        .query("canvasProposals")
        .withIndex("by_room", (q) => q.eq("roomId", roomId))
        .collect(),
      ctx.db
        .query("projectBoardBlocks")
        .withIndex("by_room", (q) => q.eq("roomId", roomId))
        .collect(),
    ]);

  for (const b of boardBlocks) {
    if (b.fileStorageId) await ctx.storage.delete(b.fileStorageId).catch(() => {});
    await ctx.db.delete("projectBoardBlocks", b._id);
  }
  for (const d of docs) {
    if (d.storageId) await ctx.storage.delete(d.storageId).catch(() => {});
    await ctx.db.delete("projectDocs", d._id);
  }
  for (const c of chunks) await ctx.db.delete("projectDocChunks", c._id);
  if (!options?.preserveMemories) {
    for (const m of memories) await ctx.db.delete("projectMemories", m._id);
  }
  for (const p of proposals) await ctx.db.delete("canvasProposals", p._id);
  for (const c of canvasItems) await ctx.db.delete("projectCanvasItems", c._id);
  for (const t of threads) await ctx.db.delete("projectThreads", t._id);
  for (const r of runs) await ctx.db.delete("roomRuns", r._id);
  for (const msg of messages) await ctx.db.delete("roomMessages", msg._id);
}

export async function ensureMeetingRoom(
  ctx: MutationCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  const { user } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  const rooms = await ctx.db
    .query("rooms")
    .withIndex("by_workspace_and_last_message", (q) => q.eq("workspaceId", args.workspaceId))
    .take(200);
  const existing = rooms.find((r) => r.roomKind === "meeting");
  if (existing) {
    const currentUsers = existing.participantUserIds ?? [];
    if (!currentUsers.includes(user._id)) {
      await ctx.db.patch("rooms", existing._id, {
        participantUserIds: [...currentUsers, user._id],
      });
    }
    const items = await ctx.db
      .query("projectCanvasItems")
      .withIndex("by_room", (q) => q.eq("roomId", existing._id))
      .take(CANVAS_LIMITS.maxItems);
    const hasBoard = items.some((item) => item.kind === "board");
    if (!hasBoard && items.length < CANVAS_LIMITS.maxItems) {
      const boardId = await ctx.db.insert("projectCanvasItems", {
        roomId: existing._id,
        workspaceId: args.workspaceId,
        kind: "board",
        title: "Interactive Screen",
        content: "",
        updatedAt: new Date().toISOString(),
        updatedBy: "user",
      });
      if (!existing.lastActiveCanvasItemId) {
        await ctx.db.patch("rooms", existing._id, { lastActiveCanvasItemId: boardId });
      }
    }
    return existing._id;
  }

  const agents = await ctx.db
    .query("agents")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .take(200);
  const eligibleAgents = agents.filter((a) => !isLoungeBartender(a));
  const defaultAgent =
    eligibleAgents.find((a) => isGia(a)) ?? eligibleAgents[0];
  const nowIso = new Date().toISOString();

  const roomId = await ctx.db.insert("rooms", {
    workspaceId: args.workspaceId,
    roomKind: "meeting",
    name: "Meeting Room",
    ownerType: "internal",
    facilitatorMode: false,
    participantAgentIds: defaultAgent ? [defaultAgent._id] : [],
    participantUserIds: [user._id],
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

export async function ensureAppRoom(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    appSlug: string;
    name?: string;
  },
) {
  const { user } = await requireMember(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  const appSlug = cleanText(args.appSlug, "App slug", { min: 1, max: 60 })
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-");
  const appName = cleanText(args.name ?? appSlug, "App name", {
    min: 1,
    max: 80,
  });

  const giaId = await ensureGiaForWorkspace(ctx, args.workspaceId, user._id);

  const rooms = await ctx.db
    .query("rooms")
    .withIndex("by_workspace_and_last_message", (q) => q.eq("workspaceId", args.workspaceId))
    .take(200);
  const existing = rooms.find((r) => r.roomKind === "app" && r.appSlug === appSlug);
  if (existing) {
    const currentUsers = existing.participantUserIds ?? [];
    const currentAgents = existing.participantAgentIds ?? [];
    const patch: Partial<typeof existing> = {};
    if (
      appSlug === "omni-growth" &&
      existing.name.trim().toLowerCase() === "omni-growth crm"
    ) {
      patch.name = "Sales & Operations";
    }
    if (!currentUsers.includes(user._id)) {
      patch.participantUserIds = [...currentUsers, user._id];
    }
    if (!currentAgents.includes(giaId)) {
      patch.participantAgentIds = [giaId, ...currentAgents];
    }
    if (Object.keys(patch).length > 0) {
      await ctx.db.patch("rooms", existing._id, patch);
    }
    return existing._id;
  }

  const nowIso = new Date().toISOString();

  const roomId = await ctx.db.insert("rooms", {
    workspaceId: args.workspaceId,
    roomKind: "app",
    appSlug,
    name: appName,
    ownerType: "internal",
    facilitatorMode: false,
    participantAgentIds: [giaId],
    participantUserIds: [user._id],
    createdBy: user._id,
    lastMessageAt: nowIso,
  });
  await ensureStarterThread(ctx, {
    roomId,
    workspaceId: args.workspaceId,
    userId: user._id,
    nowIso,
  });
  return roomId;
}

export async function ensureLoungeRoom(
  ctx: MutationCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  const { user } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  const jaxxId = await ensureJaxxBartender(ctx, args.workspaceId);
  const defaultLoungeAgentIds = await resolveDefaultLoungeAgentIds(
    ctx,
    args.workspaceId,
    jaxxId,
  );
  const rooms = await ctx.db
    .query("rooms")
    .withIndex("by_workspace_and_last_message", (q) => q.eq("workspaceId", args.workspaceId))
    .take(200);
  const existing = rooms.find((r) => r.roomKind === "lounge");
  if (existing) {
    const currentUsers = existing.participantUserIds ?? [];
    const currentAgents = existing.participantAgentIds ?? [];
    const needsUser = !currentUsers.includes(user._id);
    if (existing.loungeRosterVersion !== LOUNGE_ROSTER_VERSION) {
      await ctx.db.patch("rooms", existing._id, {
        ...(needsUser ? { participantUserIds: [...currentUsers, user._id] } : {}),
        participantAgentIds: defaultLoungeAgentIds,
        loungeRosterVersion: LOUNGE_ROSTER_VERSION,
      });
    } else {
      const needsJaxx = !currentAgents.includes(jaxxId);
      if (needsUser || needsJaxx) {
        await ctx.db.patch("rooms", existing._id, {
          ...(needsUser ? { participantUserIds: [...currentUsers, user._id] } : {}),
          ...(needsJaxx ? { participantAgentIds: [jaxxId, ...currentAgents] } : {}),
        });
      }
    }
    return existing._id;
  }

  const nowIso = new Date().toISOString();

  const roomId = await ctx.db.insert("rooms", {
    workspaceId: args.workspaceId,
    roomKind: "lounge",
    name: "The Lounge",
    description: "Casual coffee corner for teammates and AI agents to unwind and chat.",
    ownerType: "internal",
    facilitatorMode: false,
    participantAgentIds: defaultLoungeAgentIds,
    loungeRosterVersion: LOUNGE_ROSTER_VERSION,
    participantUserIds: [user._id],
    createdBy: user._id,
    lastMessageAt: nowIso,
  });

  await ctx.db.insert("projectThreads", {
    roomId,
    workspaceId: args.workspaceId,
    title: "Coffee Break",
    titleSource: "manual",
    status: "active",
    pinned: true,
    createdBy: user._id,
    lastMessageAt: nowIso,
  });

  return roomId;
}

export async function resetLoungeRoom(
  ctx: MutationCtx,
  args: { roomId: Id<"rooms"> },
) {
  const room = await ctx.db.get("rooms", args.roomId);
  if (!room || room.roomKind !== "lounge") {
    throw new ConvexError({ code: "NOT_FOUND", message: "Lounge room not found" });
  }
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);
  const jaxxId = await ensureJaxxBartender(ctx, room.workspaceId);
  const defaultLoungeAgentIds = await resolveDefaultLoungeAgentIds(
    ctx,
    room.workspaceId,
    jaxxId,
  );
  const messages = await ctx.db
    .query("roomMessages")
    .withIndex("by_room", (q) => q.eq("roomId", room._id))
    .collect();
  await Promise.all([
    ...messages.map((m) => ctx.db.delete("roomMessages", m._id)),
    ctx.db.patch("rooms", room._id, {
      participantAgentIds: defaultLoungeAgentIds,
      loungeRosterVersion: LOUNGE_ROSTER_VERSION,
    }),
  ]);
  return null;
}

/** Posts a short in-character bartender line from Jaxx directly into the Lounge chat window. */
export async function postBartenderNote(
  ctx: MutationCtx,
  args: {
    roomId: Id<"rooms">;
    threadId?: Id<"projectThreads">;
    content: string;
  },
) {
  const { room } = await requireRoomAccess(ctx, args.roomId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (room.roomKind !== "lounge") {
    throw new ConvexError({ code: "BAD_REQUEST", message: "Only available in The Lounge" });
  }
  const content = cleanText(args.content, "Bartender note", { min: 1, max: 600 });
  const jaxxId = await ensureJaxxBartender(ctx, room.workspaceId);
  await ctx.db.insert("roomMessages", {
    roomId: room._id,
    threadId: args.threadId,
    sender: { type: "agent", agentId: jaxxId },
    content,
    mentionedAgentIds: [],
    status: "done",
    depth: 1,
  });
  return null;
}

/**
 * Triggers a relaxed, spontaneous chit-chat message from a random Lounge agent
 * (never repeating the last agent who spoke), only when the room has been quiet
 * and has not exceeded the idle auto-pause limit.
 */
export async function sparkAmbientLoungeChitChat(
  ctx: MutationCtx,
  args: {
    roomId: Id<"rooms">;
    threadId?: Id<"projectThreads">;
    loungeLocale?: string;
  },
) {
  const { room } = await requireRoomAccess(ctx, args.roomId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (room.roomKind !== "lounge") return { sparked: false };

  const participants = (
    await Promise.all(room.participantAgentIds.map((id) => ctx.db.get("agents", id)))
  ).filter((a): a is Doc<"agents"> => a !== null && a.enabled);
  if (participants.length === 0) return { sparked: false };

  const recent = await ctx.db
    .query("roomMessages")
    .withIndex("by_room_and_thread", (q) =>
      q.eq("roomId", room._id).eq("threadId", args.threadId),
    )
    .order("desc")
    .take(15);

  // Do not interrupt if any agent is currently replying.
  if (recent.some((m) => m.status === "pending" || m.status === "streaming")) {
    return { sparked: false };
  }

  // Enforce a minimum quiet gap so multiple tabs can never spam the Lounge.
  const latest = recent[0];
  if (latest && Date.now() - latest._creationTime < LOUNGE_AMBIENT_MIN_QUIET_MS) {
    return { sparked: false };
  }

  // Count consecutive agent messages since the last human message; auto-pause at 5.
  let consecutiveAgentCount = 0;
  for (const m of recent) {
    if (m.sender.type === "user") break;
    if (m.sender.type === "agent" && m.status === "done" && m.content.trim()) {
      consecutiveAgentCount += 1;
    }
  }
  if (consecutiveAgentCount >= LOUNGE_AMBIENT_MAX_IDLE_STREAK) {
    return { sparked: false };
  }

  const participantIds = new Set(participants.map((a) => a._id));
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
    participants.length > 1 && lastAgentId
      ? participants.filter((a) => a._id !== lastAgentId)
      : participants;
  const picked = pool[Math.floor(Math.random() * pool.length)]!;

  const virtualParent: Doc<"roomMessages"> = latest
    ? { ...latest, sender: { type: "system" }, depth: 0 }
    : {
        _id: "" as Id<"roomMessages">,
        _creationTime: Date.now(),
        roomId: room._id,
        threadId: args.threadId,
        sender: { type: "system" },
        content: "",
        mentionedAgentIds: [],
        status: "done",
        depth: 0,
      };

  await dispatchRuns(ctx, {
    room,
    parent: virtualParent,
    targetAgentIds: [picked._id],
    ambientLounge: true,
    loungeLocale: args.loungeLocale?.trim().slice(0, 60) || undefined,
  });
  return { sparked: true, agentId: picked._id };
}

export async function resetMeetingRoom(
  ctx: MutationCtx,
  args: {
    roomId: Id<"rooms">;
    preserveMemories?: boolean;
    nextTitle?: string;
  },
) {
  const { room, user } = await requireRoomAccess(ctx, args.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);

  const [boardBlocks, messages] = await Promise.all([
    ctx.db
      .query("projectBoardBlocks")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .collect(),
    ctx.db.query("roomMessages").withIndex("by_room", (q) => q.eq("roomId", room._id)).collect(),
  ]);

  const hasContent =
    boardBlocks.length > 0 ||
    messages.some((m) => m.sender.type !== "system" && m.content.trim().length > 0) ||
    Boolean(room.notesMarkdown?.trim());

  if (hasContent) {
    const names = new Set<string>();
    for (const b of boardBlocks) names.add(b.presenter.name);
    for (const m of messages) {
      if (m.sender.type === "user") names.add(m.sender.name);
    }
    const blockExcerpt = boardBlocks
      .slice(0, 6)
      .map(
        (b) => `• [${b.presenter.name}] ${b.title}: ${b.content.replace(/\s+/g, " ").slice(0, 140)}`,
      )
      .join("\n");
    const chatExcerpt = messages
      .filter((m) => m.sender.type !== "system" && m.content.trim())
      .slice(-4)
      .map(
        (m) =>
          `${m.sender.type === "user" ? m.sender.name : "Agent"}: ${m.content.replace(/\s+/g, " ").slice(0, 120)}`,
      )
      .join("\n");

    await ctx.db.insert("meetingVault", {
      workspaceId: room.workspaceId,
      title: room.name || "Meeting Room",
      groundingPrompt: room.groundingPrompt ?? "",
      notesMarkdown: room.notesMarkdown ?? "",
      excerptSummary:
        [blockExcerpt, chatExcerpt].filter(Boolean).join("\n\n") || "Session archived",
      participantNames: [...names],
      blockCount: boardBlocks.length,
      messageCount: messages.filter((m) => m.sender.type !== "system").length,
      archivedAt: Date.now(),
      archivedBy: user._id,
    });
  }

  await wipeRoomContents(ctx, room._id, {
    preserveMemories: Boolean(args.preserveMemories),
  });

  const nowIso = new Date().toISOString();
  const freshBoardId = await ctx.db.insert("projectCanvasItems", {
    roomId: room._id,
    workspaceId: room.workspaceId,
    kind: "board",
    title: "Interactive Screen",
    content: "",
    updatedAt: nowIso,
    updatedBy: "user",
  });

  const nextRoomName =
    args.nextTitle !== undefined
      ? args.nextTitle.trim().slice(0, ROOM_LIMITS.nameLength) || "Meeting Room"
      : undefined;

  await ctx.db.patch("rooms", room._id, {
    ...(nextRoomName !== undefined ? { name: nextRoomName } : {}),
    agenda: undefined,
    participantsNote: undefined,
    groundingPrompt: undefined,
    notesMarkdown: undefined,
    notesUpdatedAt: undefined,
    roomKnowledgeMarkdown: undefined,
    roomKnowledgeUpdatedAt: undefined,
    currentPresenter: undefined,
    lastActiveCanvasItemId: freshBoardId,
    lastMessageAt: nowIso,
  });
  await ensureStarterThread(ctx, {
    roomId: room._id,
    workspaceId: room.workspaceId,
    userId: user._id,
    nowIso,
  });
}

export async function convertRoomToProject(
  ctx: MutationCtx,
  args: { roomId: Id<"rooms"> },
): Promise<Id<"rooms">> {
  const { room, user } = await requireRoomAccess(ctx, args.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);

  const briefParts = [
    room.agenda?.trim() ? `## Agenda & Goals\n${room.agenda.trim()}` : "",
    room.groundingPrompt?.trim() ? `## Context / Grounding\n${room.groundingPrompt.trim()}` : "",
    room.participantsNote?.trim()
      ? `## Stakeholders / Attendees\n${room.participantsNote.trim()}`
      : "",
    room.description?.trim() ? room.description.trim() : "",
  ].filter(Boolean);

  const nowIso = new Date().toISOString();
  const projectName =
    room.name.trim() && room.name.trim().toLowerCase() !== "meeting room"
      ? room.name.trim()
      : `Project from Meeting (${new Date().toLocaleDateString()})`;

  const newRoomId = await ctx.db.insert("rooms", {
    workspaceId: room.workspaceId,
    roomKind: "project",
    name: projectName,
    description: briefParts.join("\n\n") || undefined,
    ownerType: "client",
    status: "active",
    participantAgentIds: room.participantAgentIds,
    participantUserIds: room.participantUserIds,
    roomBriefMarkdown: room.roomBriefMarkdown,
    roomKnowledgeMarkdown: room.roomKnowledgeMarkdown,
    roomKnowledgeUpdatedAt: room.roomKnowledgeUpdatedAt,
    customFolders: room.customFolders,
    createdBy: user._id,
    lastMessageAt: nowIso,
  });

  // Clone Canvas Items & Board Blocks
  const canvasItems = await ctx.db
    .query("projectCanvasItems")
    .withIndex("by_room", (q) => q.eq("roomId", room._id))
    .collect();
  let firstNewCanvasId: Id<"projectCanvasItems"> | undefined;
  let hasClonedBoard = false;
  for (const item of canvasItems) {
    if (item.kind === "board") hasClonedBoard = true;
    const newCanvasId = await ctx.db.insert("projectCanvasItems", {
      roomId: newRoomId,
      workspaceId: room.workspaceId,
      kind: item.kind,
      title: item.title,
      content: item.content,
      language: item.language,
      url: item.url,
      updatedAt: item.updatedAt,
      updatedBy: item.updatedBy,
      agentName: item.agentName,
    });
    if (!firstNewCanvasId) firstNewCanvasId = newCanvasId;

    if (item.kind === "board") {
      const blocks = await ctx.db
        .query("projectBoardBlocks")
        .withIndex("by_canvas_item", (q) => q.eq("canvasItemId", item._id))
        .collect();
      for (const b of blocks) {
        await ctx.db.insert("projectBoardBlocks", {
          roomId: newRoomId,
          canvasItemId: newCanvasId,
          workspaceId: room.workspaceId,
          presenter: b.presenter,
          title: b.title,
          kind: b.kind,
          content: b.content,
          imageDataUrl: b.imageDataUrl,
          fileMimeType: b.fileMimeType,
          annotationsJson: b.annotationsJson,
          createdAt: b.createdAt,
        });
      }
    }
  }

  if (!hasClonedBoard && canvasItems.length < CANVAS_LIMITS.maxItems) {
    const boardId = await ctx.db.insert("projectCanvasItems", {
      roomId: newRoomId,
      workspaceId: room.workspaceId,
      kind: "board",
      title: "Interactive Screen",
      content: "",
      updatedAt: nowIso,
      updatedBy: "user",
    });
    if (!firstNewCanvasId) firstNewCanvasId = boardId;
  }

  if (firstNewCanvasId) {
    await ctx.db.patch("rooms", newRoomId, { lastActiveCanvasItemId: firstNewCanvasId });
  }

  // Clone Docs & Chunks
  const docs = await ctx.db
    .query("projectDocs")
    .withIndex("by_room", (q) => q.eq("roomId", room._id))
    .collect();
  for (const d of docs) {
    const newDocId = await ctx.db.insert("projectDocs", {
      roomId: newRoomId,
      workspaceId: room.workspaceId,
      title: d.title,
      sourceUrl: d.sourceUrl,
      fileName: d.fileName,
      mimeType: d.mimeType,
      fileSize: d.fileSize,
      summary: d.summary,
      folder: d.folder,
      itemKind: d.itemKind,
      boardSnapshotJson: d.boardSnapshotJson,
      agentBundleJson: d.agentBundleJson,
      charCount: d.charCount,
      chunkCount: d.chunkCount,
    });
    const chunks = await ctx.db
      .query("projectDocChunks")
      .withIndex("by_doc", (q) => q.eq("docId", d._id))
      .collect();
    for (const c of chunks) {
      await ctx.db.insert("projectDocChunks", {
        roomId: newRoomId,
        docId: newDocId,
        title: c.title,
        text: c.text,
      });
    }
  }

  // Clone Memories
  const memories = await ctx.db
    .query("projectMemories")
    .withIndex("by_room", (q) => q.eq("roomId", room._id))
    .collect();
  for (const m of memories) {
    if (m.supersededAt) continue;
    await ctx.db.insert("projectMemories", {
      roomId: newRoomId,
      workspaceId: room.workspaceId,
      text: m.text,
      kind: m.kind,
    });
  }

  // Clone Threads & Messages
  const threads = await ctx.db
    .query("projectThreads")
    .withIndex("by_room_and_last_message", (q) => q.eq("roomId", room._id))
    .collect();
  const threadMap = new Map<Id<"projectThreads">, Id<"projectThreads">>();
  for (const t of threads) {
    const newThreadId = await ctx.db.insert("projectThreads", {
      roomId: newRoomId,
      workspaceId: room.workspaceId,
      title: t.title,
      titleSource: t.titleSource,
      status: t.status,
      pinned: t.pinned,
      createdBy: t.createdBy,
      lastMessageAt: t.lastMessageAt,
    });
    threadMap.set(t._id, newThreadId);
  }

  const messages = await ctx.db
    .query("roomMessages")
    .withIndex("by_room", (q) => q.eq("roomId", room._id))
    .collect();
  for (const msg of messages) {
    await ctx.db.insert("roomMessages", {
      roomId: newRoomId,
      threadId: msg.threadId ? threadMap.get(msg.threadId) : undefined,
      sender: msg.sender,
      content: msg.content,
      mentionedAgentIds: msg.mentionedAgentIds,
      status: msg.status,
      error: msg.error,
      depth: msg.depth,
    });
  }

  // Reset Meeting Room clean for the next session
  await wipeRoomContents(ctx, room._id);
  const freshBoardId = await ctx.db.insert("projectCanvasItems", {
    roomId: room._id,
    workspaceId: room.workspaceId,
    kind: "board",
    title: "Interactive Screen",
    content: "",
    updatedAt: nowIso,
    updatedBy: "user",
  });
  await ctx.db.patch("rooms", room._id, {
    name: "Meeting Room",
    agenda: undefined,
    participantsNote: undefined,
    groundingPrompt: undefined,
    notesMarkdown: undefined,
    notesUpdatedAt: undefined,
    roomKnowledgeMarkdown: undefined,
    roomKnowledgeUpdatedAt: undefined,
    currentPresenter: undefined,
    leadAgentId: undefined,
    lastActiveCanvasItemId: freshBoardId,
    lastMessageAt: nowIso,
  });

  return newRoomId;
}
