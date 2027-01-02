/* eslint-disable @typescript-eslint/no-explicit-any */
import { fastapiFetch } from "./store.ts";
import { UNHANDLED, extractId } from "./rpc-helpers.ts";

function readSelectedModel(explicit: any): string | null {
  if (typeof explicit === "string" && explicit.trim()) return explicit.trim();
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem("fk_selected_ai_model");
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // Ignore storage errors
    }
  }
  return null;
}

export async function dispatchFase4Mutation(
  rpcKey: string,
  args: Record<string, any>,
): Promise<any> {
  const wsId = String(args.workspaceId || "");

  // Agents
  if (rpcKey === "agents:ensureGia" && wsId) {
    const res = await fastapiFetch<any>(`/workspaces/${wsId}/agents/ensure-gia`, { method: "POST", body: {} });
    return extractId(res);
  }
  if (rpcKey === "agents:createFromBlueprint" && wsId) {
    const res = await fastapiFetch<any>(`/workspaces/${wsId}/agents`, {
      method: "POST",
      body: {
        name: String(args.name || "Specialist Agent"),
        role: String(args.role || "Assistant"),
        roleTitle: args.roleTitle || args.role || "Assistant",
        description: String(args.description || ""),
        instructions: String(args.instructions || ""),
        color: args.color || "blue",
        model: args.model || "lite",
        config: args.config || undefined,
      },
    });
    return extractId(res);
  }
  if (rpcKey === "agents:saveDraft" && args.agentId) {
    let patch: Record<string, any> = args;
    if (args.config && typeof args.config === "object") {
      // The server merges config key by key, so an omitted managerUserId would keep the old value.
      const config =
        args.config.managerUserId == null
          ? { ...args.config, managerUserId: "" }
          : args.config;
      patch = { config, ...args.config };
    }
    await fastapiFetch(`/agents/${encodeURIComponent(String(args.agentId))}`, {
      method: "PATCH",
      body: patch,
    });
    return true;
  }
  if (rpcKey === "agents:setEnabled" && args.agentId) {
    await fastapiFetch(`/agents/${encodeURIComponent(String(args.agentId))}`, {
      method: "PATCH",
      body: { enabled: Boolean(args.enabled) },
    });
    return true;
  }
  if (rpcKey === "agents:rename" && args.agentId) {
    await fastapiFetch(`/agents/${encodeURIComponent(String(args.agentId))}`, {
      method: "PATCH",
      body: { name: String(args.name || "") },
    });
    return true;
  }
  if (rpcKey === "agents:remove" && args.agentId) {
    await fastapiFetch(`/agents/${encodeURIComponent(String(args.agentId))}`, { method: "DELETE" });
    return true;
  }

  // Rooms
  if (rpcKey === "rooms:ensureAppRoom" && wsId) {
    const res = await fastapiFetch<any>(`/workspaces/${wsId}/rooms/ensure-app`, {
      method: "POST",
      body: { areaKey: String(args.areaKey || "office") },
    });
    return extractId(res);
  }
  if (rpcKey === "rooms:ensureMeetingRoom" && wsId) {
    const res = await fastapiFetch<any>(`/workspaces/${wsId}/rooms/ensure-meeting`, {
      method: "POST",
      body: {},
    });
    return extractId(res);
  }
  if (rpcKey === "rooms:create" && wsId) {
    const res = await fastapiFetch<any>(`/workspaces/${wsId}/rooms`, {
      method: "POST",
      body: {
        name: String(args.name || "New Project"),
        description: String(args.description || ""),
        ownerType: args.ownerType || "client",
        kind: args.kind || "project",
        department: args.department || undefined,
        clientName: args.clientName || undefined,
        participantAgentIds: Array.isArray(args.participantAgentIds) ? args.participantAgentIds : undefined,
      },
    });
    return extractId(res);
  }
  if (rpcKey === "rooms:update" && args.roomId) {
    await fastapiFetch(`/rooms/${encodeURIComponent(String(args.roomId))}`, {
      method: "PATCH",
      body: {
        name: args.name,
        description: args.description,
      },
    });
    return true;
  }
  if (rpcKey === "rooms:setArchived" && args.roomId) {
    await fastapiFetch(`/rooms/${encodeURIComponent(String(args.roomId))}`, {
      method: "PATCH",
      body: { status: args.archived ? "archived" : "active" },
    });
    return true;
  }
  if (rpcKey === "rooms:remove" && args.roomId) {
    await fastapiFetch(`/rooms/${encodeURIComponent(String(args.roomId))}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "rooms:clearMessages" && args.roomId) {
    const q = args.threadId ? `?thread_id=${encodeURIComponent(String(args.threadId))}` : "";
    await fastapiFetch(`/rooms/${encodeURIComponent(String(args.roomId))}/messages${q}`, { method: "DELETE" });
    return true;
  }

  // Threads
  if (rpcKey === "projects:ensureMajorAreaThread" && args.roomId) {
    const res = await fastapiFetch<any>(`/rooms/${encodeURIComponent(String(args.roomId))}/threads/ensure-area`, {
      method: "POST",
      body: {
        title: String(args.title || "Main Thread"),
        areaKey: String(args.areaKey || "general"),
      },
    });
    return extractId(res);
  }
  if (rpcKey === "projects:createThread" && args.roomId) {
    const res = await fastapiFetch<any>(`/rooms/${encodeURIComponent(String(args.roomId))}/threads`, {
      method: "POST",
      body: {
        title: String(args.title || "New Thread"),
        areaKey: String(args.areaKey || "general"),
      },
    });
    return extractId(res);
  }
  if (rpcKey === "projects:renameThread" && args.threadId) {
    await fastapiFetch(`/threads/${encodeURIComponent(String(args.threadId))}`, {
      method: "PATCH",
      body: { title: String(args.title || "") },
    });
    return true;
  }
  if (rpcKey === "projects:deleteThread" && args.threadId) {
    await fastapiFetch(`/threads/${encodeURIComponent(String(args.threadId))}`, { method: "DELETE" });
    return true;
  }

  // Live AI Room Chat (Gemini / OpenAI)
  if ((rpcKey === "rooms:send" || rpcKey === "rooms:sendMessage") && args.roomId) {
    const text = String(args.content ?? args.text ?? args.message ?? "").trim();
    if (!text) return null;
    await fastapiFetch(`/rooms/${encodeURIComponent(String(args.roomId))}/messages`, {
      method: "POST",
      body: {
        content: text,
        threadId: args.threadId || null,
        agentId: args.agentId || null,
        model: readSelectedModel(args.model),
      },
    });
    return null;
  }

  // Live AI Agent Test Chat (Gemini / OpenAI)
  if (rpcKey === "test_chat:send" && args.agentId) {
    const text = String(args.content ?? "").trim();
    const res = await fastapiFetch<any>(`/agents/${encodeURIComponent(String(args.agentId))}/test-chat`, {
      method: "POST",
      body: {
        content: text,
        sessionId: args.sessionId || null,
        model: readSelectedModel(args.model),
      },
    });
    return res?.sessionId || res?.session_id || null;
  }
  if (rpcKey === "test_chat:deleteSession" && args.sessionId) {
    await fastapiFetch(
      `/agents/${encodeURIComponent(String(args.agentId || "gia"))}/test-sessions/${encodeURIComponent(String(args.sessionId))}`,
      { method: "DELETE" },
    );
    return true;
  }
  if (rpcKey === "test_chat:deleteSessions") {
    await fastapiFetch(`/agents/${encodeURIComponent(String(args.agentId || "gia"))}/test-sessions/bulk-delete`, {
      method: "POST",
      body: { sessionIds: Array.isArray(args.sessionIds) ? args.sessionIds : [] },
    });
    return true;
  }

  // Workspace Channels
  if (rpcKey === "channels:createWorkspaceWhatsAppChannel" && wsId) {
    const res = await fastapiFetch<any>(`/workspaces/${wsId}/channels`, {
      method: "POST",
      body: {
        label: String(args.label || "WhatsApp Line"),
        phoneNumber: String(args.phoneNumber || ""),
        channelRole: String(args.channelRole || "sales"),
        routingMode: String(args.routingMode || "team"),
      },
    });
    return extractId(res);
  }
  if (rpcKey === "channels:removeChannel" && args.channelId) {
    await fastapiFetch(`/channels/${encodeURIComponent(String(args.channelId))}`, { method: "DELETE" });
    return true;
  }

  // Guided Workspace Setup Interview, Blueprint Draft & Workspace Clone
  if (rpcKey === "guided_popup:interviewStep") {
    return fastapiFetch("/guided-popup/interview-step", {
      method: "POST",
      body: args,
    });
  }
  if (rpcKey === "guided_popup:draftSetupBlueprint") {
    return fastapiFetch("/guided-popup/draft-blueprint", {
      method: "POST",
      body: args,
    });
  }
  if (rpcKey === "cartridges:cloneWorkspaceSnapshot" && args.sourceWorkspaceId && args.newWorkspaceName) {
    const res = await fastapiFetch<any>("/workspaces/clone", {
      method: "POST",
      body: {
        sourceWorkspaceId: String(args.sourceWorkspaceId),
        newWorkspaceName: String(args.newWorkspaceName),
      },
    });
    return extractId(res);
  }

  return UNHANDLED;
}
