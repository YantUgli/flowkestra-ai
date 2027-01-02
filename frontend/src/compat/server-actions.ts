/* eslint-disable @typescript-eslint/no-explicit-any */
// Maps the screen calls that the original port left without an endpoint.
import { asArray, toDoc, UNHANDLED } from "./rpc-helpers.ts";
import { fastapiFetch, getToken, isLocalToken } from "./store.ts";

type Args = Record<string, any>;
type Handler = (args: Args, ws: string) => Promise<any>;

const id = (value: unknown) => encodeURIComponent(String(value));
const send = (method: string, path: string, body?: unknown) =>
  fastapiFetch<any>(path, { method, ...(body === undefined ? {} : { body }) });
const post = (path: string, body: unknown = {}) => send("POST", path, body);
const docs = (rows: any) => asArray(rows).map(toDoc);

const owners = new Map<string, string>();

async function workspaceOfRoom(roomId: string): Promise<string> {
  if (!owners.has(roomId)) owners.set(roomId, (await fastapiFetch<any>(`/rooms/${id(roomId)}`)).workspaceId);
  return owners.get(roomId)!;
}

async function workspaceOfRecord(recordId: string): Promise<string> {
  if (!owners.has(recordId)) owners.set(recordId, (await fastapiFetch<any>(`/records/${id(recordId)}`)).workspace_id);
  return owners.get(recordId)!;
}

async function list(ws: string, collection: string, parent?: string): Promise<any[]> {
  const query = parent ? `?parent_id=${id(parent)}` : "";
  return docs(await fastapiFetch(`/workspaces/${id(ws)}/records/${collection}${query}`));
}

const roomList = async (collection: string, roomId: string) => list(await workspaceOfRoom(roomId), collection, roomId);

async function create(ws: string, collection: string, data: Args, parent?: string): Promise<string> {
  const row = await post(`/workspaces/${id(ws)}/records/${collection}`, { parent_id: parent ?? null, data });
  return row.id;
}

async function createInRoom(collection: string, { roomId, ...data }: Args): Promise<string> {
  return create(await workspaceOfRoom(roomId), collection, data, roomId);
}

const patch = (recordId: string, data: Args) => send("PATCH", `/records/${id(recordId)}`, { data });
const remove = (recordId: string) => send("DELETE", `/records/${id(recordId)}`);

async function brainOf(roomId: string): Promise<Args> {
  return (await roomList("room_brain", roomId))[0] ?? {};
}

async function saveBrain(roomId: string, data: Args): Promise<void> {
  const brain = await brainOf(roomId);
  if (brain._id) await patch(brain._id, data);
  else await createInRoom("room_brain", { roomId, ...data });
}

async function saveNamed(ws: string, collection: string, recordId: string | undefined, data: Args): Promise<string> {
  if (!recordId) return create(ws, collection, data);
  await patch(recordId, data);
  return recordId;
}

const chats = (ws: string, ids: string[], action: string, extra: Args = {}) =>
  post(`/workspaces/${id(ws)}/crm/conversations/actions`, { ids, action, ...extra });
const people = (ws: string, ids: string[], action: string, extra: Args = {}) =>
  post(`/workspaces/${id(ws)}/crm/contacts/actions`, { ids, action, ...extra });
const participant = (a: Args, present: boolean) =>
  post(`/rooms/${id(a.roomId)}/participants`, { kind: a.participantType, id: a.userId ?? a.agentId, present });

const threadOf = async (roomId: string, area: string, force: boolean) =>
  (await post(`/rooms/${id(roomId)}/threads/fresh`, { area_key: area, force }))._id;

const slug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "folder";

const QUERIES: Record<string, Handler> = {
  "projects:listCanvasItems": (a) => roomList("canvas_item", a.roomId),
  "projects:listDocs": (a) => roomList("project_doc", a.roomId),
  "projects:getDoc": async (a) => toDoc(await fastapiFetch(`/records/${id(a.docId)}`)),
  "project_board:listBlocks": async (a) => list(await workspaceOfRecord(a.canvasItemId), "board_block", a.canvasItemId),
  "room_brain:getRoomBrain": async (a) => {
    const [brain, files, memories] = await Promise.all([
      brainOf(a.roomId),
      roomList("project_doc", a.roomId),
      roomList("project_memory", a.roomId),
    ]);
    return {
      roomBriefMarkdown: brain.roomBriefMarkdown ?? "",
      roomKnowledgeMarkdown: brain.roomKnowledgeMarkdown ?? "",
      isolationMode: brain.isolationMode,
      customFolders: brain.customFolders ?? [],
      docCount: files.length,
      docs: files,
      memories: memories.filter((m) => !m.superseded),
      supersededMemories: memories.filter((m) => m.superseded),
      pendingRuleProposals: [],
    };
  },
  "crm:listTemplates": (_a, ws) => list(ws, "crm_template"),
  "crm:listInteractivePresets": (_a, ws) => list(ws, "crm_preset"),
  "crm:listWorkspaceTags": async (_a, ws) => ({
    tags: (await fastapiFetch<any>(`/workspaces/${id(ws)}/crm/settings`)).tag_definitions ?? [],
  }),
  "crm_inbox_plus:listStarredMessages": async (_a, ws) =>
    docs(await fastapiFetch(`/workspaces/${id(ws)}/crm/starred-messages`)),
};

const MUTATIONS: Record<string, Handler> = {
  // Inbox
  "crm:markConversationRead": (a, ws) => chats(ws, [a.conversationId], "mark_read"),
  "crm:markConversationUnread": (a, ws) => chats(ws, [a.conversationId], "mark_unread"),
  "crm:assignConversation": (a, ws) =>
    chats(ws, [a.conversationId], "assign", { assigned_to: a.assignedTo ?? null }),
  "crm:setConversationMode": (a, ws) => chats(ws, [a.conversationId], "set_mode", { mode: a.mode }),
  "crm:setConversationStatus": (a, ws) => chats(ws, [a.conversationId], "set_status", { status: a.status }),
  "crm:promoteConversationToInbox": (a, ws) => chats(ws, [a.conversationId], "promote"),
  "crm:deleteConversation": (a, ws) => chats(ws, [a.conversationId], "delete"),
  "crm_inbox_plus:setConversationArchived": (a, ws) =>
    chats(ws, [a.conversationId], a.archived ? "archive" : "unarchive"),
  "crm_inbox_plus:setConversationMuted": (a, ws) => chats(ws, [a.conversationId], a.muted ? "mute" : "unmute"),
  "crm_inbox_plus:bulkDeleteConversations": (a, ws) => chats(ws, a.conversationIds, "delete"),
  "crm_inbox_plus:bulkUpdateConversations": (a, ws) =>
    chats(ws, a.conversationIds, a.action, { assigned_to: a.assignedTo ?? null, mode: a.mode ?? null }),
  "crm_inbox_plus:toggleMessageStar": (a) =>
    send("PATCH", `/crm/messages/${id(a.messageId)}`, { toggle_star: true }),
  "crm_inbox_plus:toggleMessageReaction": (a) =>
    send("PATCH", `/crm/messages/${id(a.messageId)}`, { toggle_reaction: a.emoji }),
  "crm_inbox_plus:forwardMessageToConversation": async (a) =>
    toDoc(await post(`/crm/messages/${id(a.sourceMessageId)}/forward`, { conversation_id: a.targetConversationId })),
  "crm_ai:draftSuggestedReply": async (a) =>
    (await post(`/crm/conversations/${id(a.conversationId)}/ai`, { kind: "reply" })).text,
  "crm_ai:summarizeThread": async (a) =>
    (await post(`/crm/conversations/${id(a.conversationId)}/ai`, { kind: "summary" })).text,

  // Contacts, companies, and saved messages
  "crm:bulkImportContacts": (a, ws) => post(`/workspaces/${id(ws)}/crm/contacts/import`, { rows: a.rows }),
  "crm:bulkUpdateContacts": (a, ws) =>
    people(ws, a.contactIds, a.action, {
      tag: a.tag ?? null,
      stage_id: a.stageId ?? null,
      assigned_to: a.assignedTo ?? null,
    }),
  "crm:toggleContactTag": (a, ws) => people(ws, [a.contactId], "toggle_tag", { tag: a.tag }),
  "crm:mergeContacts": (a, ws) =>
    post(`/workspaces/${id(ws)}/crm/contacts/merge`, { primary_id: a.primaryId, secondary_ids: a.secondaryIds }),
  "crm_companies:mergeCompanies": (a, ws) =>
    post(`/workspaces/${id(ws)}/crm/companies/merge`, { primary_id: a.primaryId, secondary_ids: a.secondaryIds }),
  "crm_companies:backfillCompaniesFromContacts": async (_a, ws) =>
    toDoc(await post(`/workspaces/${id(ws)}/crm/companies/link-contacts`)),
  "crm:upsertWorkspaceTag": (a, ws) =>
    post(`/workspaces/${id(ws)}/crm/tags`, { name: a.name, color: a.color, previous_name: a.previousName ?? null }),
  "crm:deleteWorkspaceTag": (a, ws) =>
    post(`/workspaces/${id(ws)}/crm/tags`, {
      name: a.name,
      delete: true,
      update_contacts: a.removeFromContacts !== false,
    }),
  "crm:upsertTemplate": ({ templateId, ...data }, ws) =>
    saveNamed(ws, "crm_template", templateId, { ...data, workspaceId: undefined }),
  "crm:deleteTemplate": (a) => remove(a.templateId),
  "crm:upsertInteractivePreset": ({ presetId, ...data }, ws) =>
    saveNamed(ws, "crm_preset", presetId, { ...data, workspaceId: undefined }),
  "crm:deleteInteractivePreset": (a) => remove(a.presetId),

  // Project rooms
  "projects:createCanvasItem": (a) => createInRoom("canvas_item", a),
  "projects:updateCanvasItem": async ({ itemId, ...data }) => {
    const before = await fastapiFetch<any>(`/records/${id(itemId)}`);
    const replaced = data.content !== undefined && data.content !== before.content;
    return patch(itemId, { ...data, ...(replaced ? { previousContent: before.content ?? "" } : {}) });
  },
  "projects:undoCanvasUpdate": async (a) => {
    const before = await fastapiFetch<any>(`/records/${id(a.itemId)}`);
    if (typeof before.previousContent !== "string") throw new Error("Tidak ada versi sebelumnya.");
    return patch(a.itemId, { content: before.previousContent, previousContent: null });
  },
  "projects:removeCanvasItem": (a) => remove(a.itemId),
  "projects:setActiveCanvasItem": async () => null,
  "projects:ensureBoardTab": async (a) => {
    const board = (await roomList("canvas_item", a.roomId)).find((item) => item.kind === "board");
    return board?._id ?? createInRoom("canvas_item", { roomId: a.roomId, kind: "board", title: "Papan" });
  },
  "projects:addDoc": (a) => createInRoom("project_doc", a),
  "projects:renameDoc": (a) => patch(a.docId, { title: a.title }),
  "projects:moveDocToFolder": (a) => patch(a.docId, { folder: a.folder }),
  "projects:removeDoc": (a) => remove(a.docId),
  "projects:openDocInCanvas": async (a) => {
    const doc = await fastapiFetch<any>(`/records/${id(a.docId)}`);
    const open = (await roomList("canvas_item", doc.parent_id)).find((item) => item.sourceDocId === a.docId);
    if (open) return { itemId: open._id, kind: open.kind };
    const kind = doc.sourceUrl ? "web" : "document";
    const itemId = await createInRoom("canvas_item", {
      roomId: doc.parent_id,
      kind,
      title: doc.title,
      content: doc.body ?? "",
      url: doc.sourceUrl ?? null,
      sourceDocId: a.docId,
    });
    return { itemId, kind };
  },
  "projects:addMemory": (a) => createInRoom("project_memory", a),
  "projects:removeMemory": (a) => remove(a.memoryId),
  "projects:setMemorySuperseded": (a) => patch(a.memoryId, { superseded: a.superseded }),
  "projects:clearMemories": async (a) => {
    for (const memory of await roomList("project_memory", a.roomId)) await remove(memory._id);
  },
  "projects:ensureFreshThread": (a) => threadOf(a.roomId, "general", false),
  "projects:startFreshMajorThread": (a) => threadOf(a.roomId, a.areaKey || "general", true),
  "projects:setThreadArchived": (a) =>
    send("PATCH", `/threads/${id(a.threadId)}`, { status: a.archived ? "archived" : "active" }),
  "projects:setThreadPinned": (a) => send("PATCH", `/threads/${id(a.threadId)}`, { pinned: a.pinned }),
  "projects:setThreadFollowAcrossPages": (a) =>
    send("PATCH", `/threads/${id(a.threadId)}`, { followAcrossPages: a.follow }),
  "projects:deleteThreads": async (a) => {
    for (const threadId of a.threadIds) await send("DELETE", `/threads/${id(threadId)}`);
  },
  "project_board:addBlock": async ({ canvasItemId, ...data }) =>
    create(await workspaceOfRecord(canvasItemId), "board_block", data, canvasItemId),
  "project_board:updateBlockContent": ({ blockId, ...data }) => patch(blockId, data),
  "project_board:updateBlockMarkings": ({ blockId, ...data }) => patch(blockId, data),
  "project_board:deleteBlock": (a) => remove(a.blockId),
  "room_brain:updateRoomBrief": ({ roomId, ...data }) => saveBrain(roomId, data),
  "room_brain:updateRoomKnowledge": ({ roomId, ...data }) => saveBrain(roomId, data),
  "room_brain:createRoomFolder": async (a) => {
    const folders = (await brainOf(a.roomId)).customFolders ?? [];
    const folder = { slug: slug(a.name), name: a.name };
    if (folders.some((f: any) => f.slug === folder.slug)) throw new Error("Folder dengan nama ini sudah ada.");
    await saveBrain(a.roomId, { customFolders: [...folders, folder] });
    return folder;
  },
  "room_brain:renameRoomFolder": async (a) => {
    const folders = (await brainOf(a.roomId)).customFolders ?? [];
    await saveBrain(a.roomId, {
      customFolders: folders.map((f: any) => (f.slug === a.slug ? { ...f, name: a.name } : f)),
    });
  },
  "room_brain:deleteRoomFolder": async (a) => {
    for (const doc of await roomList("project_doc", a.roomId)) {
      if (doc.folder === a.slug) await patch(doc._id, { folder: null });
    }
    const folders = (await brainOf(a.roomId)).customFolders ?? [];
    await saveBrain(a.roomId, { customFolders: folders.filter((f: any) => f.slug !== a.slug) });
  },
  "rooms:inviteParticipant": (a) => participant(a, true),
  "rooms:dismissParticipant": (a) => participant(a, false),
  "rooms:convertToProject": (a) => post(`/rooms/${id(a.roomId)}/convert-to-project`),
  "rooms:ensureLoungeRoom": async (_a, ws) => (await post(`/workspaces/${id(ws)}/rooms/ensure-lounge`))._id,
  "marketing:ensureMarketingRoom": async (_a, ws) =>
    (await post(`/workspaces/${id(ws)}/rooms/ensure-app`, { areaKey: "marketing" }))._id,
  "rooms:resetLoungeRoom": (a) => post(`/rooms/${id(a.roomId)}/reset`),
  "rooms:resetMeetingRoom": (a) => post(`/rooms/${id(a.roomId)}/reset`),

  // AI memory
  "knowledge:clearMemories": (a) => send("DELETE", `/agents/${id(a.agentId)}/memories`),
  "knowledge:removeMemory": (a) => send("DELETE", `/memories/agent/${id(a.memoryId)}`),
  "knowledge:clearUserMemories": (_a, ws) => send("DELETE", `/workspaces/${id(ws)}/memories/personal`),
  "knowledge:updateUserMemory": (a) => send("PATCH", `/memories/personal/${id(a.memoryId)}`, { text: a.text }),

  // Content studio and documents
  "social:bulkSchedulePosts": async (a, ws) => {
    const res = await post(`/workspaces/${id(ws)}/social/schedule`, {
      updates: a.updates.map((u: Args) => ({
        post_id: u.postId,
        scheduled_at: u.scheduledAt || null,
        status: u.status ?? null,
        content_pillar: u.contentPillar ?? null,
      })),
    });
    return { updatedCount: res.updated_count, previousState: res.previous_state.map(toDoc) };
  },
  "social:duplicateSocialPost": async (a) =>
    (
      await post(`/social/posts/${id(a.postId)}/duplicate`, {
        scheduled_at: a.scheduledAt || null,
        ...(a.titleSuffix ? { title_suffix: a.titleSuffix } : {}),
      })
    ).id,
  "social:queueEvergreenRepeatNow": async (a) =>
    (await post(`/social/posts/${id(a.postId)}/repeat`, { interval_days: a.intervalDays })).id,
  "social:retryFailedPost": (a) => post(`/social/posts/${id(a.postId)}/reopen`),
  "social:deleteCustomTemplate": (a) => send("DELETE", `/social/custom-templates/${id(a.templateId)}`),
  "social:deleteStyleReference": (a) => send("DELETE", `/social/style-references/${id(a.styleRefId)}`),
  "social:draftPostWithAi": (a, ws) =>
    post(`/workspaces/${id(ws)}/social/ai/draft`, {
      topic: a.topic,
      platform: a.platform,
      format: a.format,
      slide_count: a.slideCount ?? 1,
    }),
  "social:remixPostForPlatform": (a, ws) =>
    post(`/workspaces/${id(ws)}/social/ai/remix`, {
      target_platform: a.targetPlatform,
      title: a.title,
      caption: a.caption,
      slides: a.slides,
    }),
  "social:suggestPostingPlanWithAi": (_a, ws) => post(`/workspaces/${id(ws)}/social/ai/plan`),
  "landing_pages:duplicateLandingPage": async (a) =>
    (await post(`/landing-pages/${id(a.pageId)}/duplicate`)).id,
  "documents:duplicateDocTemplate": async (a) => (await post(`/doc-templates/${id(a.templateId)}/duplicate`)).id,
  "documents:revertDocTemplateToClassic": (a) => post(`/doc-templates/${id(a.templateId)}/classic`),
  "documents:deleteDocTemplate": (a) => send("DELETE", `/doc-templates/${id(a.templateId)}`),
  "documents:updateBusinessDocumentStatus": (a) =>
    send("PATCH", `/documents/${id(a.documentId)}/status`, { status: a.status }),
};

export async function dispatchServerQuery(rpcKey: string, args: Args): Promise<any> {
  const handler = Object.hasOwn(QUERIES, rpcKey) ? QUERIES[rpcKey] : undefined;
  const token = getToken();
  if (!handler || !token || isLocalToken(token)) return UNHANDLED;
  return handler(args, args.workspaceId || "");
}

export async function dispatchServerMutation(rpcKey: string, args: Args): Promise<any> {
  const handler = Object.hasOwn(MUTATIONS, rpcKey) ? MUTATIONS[rpcKey] : undefined;
  const token = getToken();
  if (!handler || !token || isLocalToken(token)) return UNHANDLED;
  return (await handler(args, args.workspaceId || "")) ?? null;
}

export const SERVER_ACTION_KEYS = [...Object.keys(QUERIES), ...Object.keys(MUTATIONS)];
