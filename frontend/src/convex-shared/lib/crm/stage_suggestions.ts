import { ConvexError, type Infer } from "convex/values";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import { insertManagerNotification, resolveAgentManagerUserId } from "../../notifications";
import type { crmStageSuggestionStatus } from "../../schema/crm";
import { requireEditorRole, requireMember } from "../auth";
import { assertNotSuspended } from "../billing";
import { redactContactInfo, stripControlAndTags } from "../handoff_tool";
import { cleanText } from "../validation";
import { resolveMatchingApprovalTokensHelper } from "../whatsapp_approvals";
import { assertSameWorkspace, clampInt } from "./shared";

export async function listStageSuggestionsHandler(
  ctx: QueryCtx,
  args: {
    workspaceId: Id<"workspaces">;
    status?: Infer<typeof crmStageSuggestionStatus>;
  },
) {
  await requireMember(ctx, args.workspaceId);
  const suggestions = args.status
    ? await ctx.db
        .query("crmStageSuggestions")
        .withIndex("by_workspace_and_status", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("status", args.status!),
        )
        .order("desc")
        .take(100)
    : await ctx.db
        .query("crmStageSuggestions")
        .withIndex("by_workspace_and_status", (q) =>
          q.eq("workspaceId", args.workspaceId),
        )
        .order("desc")
        .take(100);

  const contacts = await Promise.all(
    suggestions.map((s) => ctx.db.get("crmContacts", s.contactId)),
  );

  return suggestions.map((s, idx) => {
    const contact = contacts[idx];
    return {
      ...s,
      contact:
        contact && contact.workspaceId === args.workspaceId
          ? {
              _id: contact._id,
              name: contact.name,
              phone: contact.phone,
              stageId: contact.stageId,
              pipelineId: contact.pipelineId,
            }
          : null,
    };
  });
}

export async function resolveStageSuggestionInternal(
  ctx: MutationCtx,
  params: {
    suggestionId: Id<"crmStageSuggestions">;
    decision: "approved" | "dismissed";
    workspaceId?: Id<"workspaces">;
    user: Doc<"users">;
  },
): Promise<{
  suggestionId: Id<"crmStageSuggestions">;
  status: "approved" | "dismissed";
  moved: boolean;
}> {
  const suggestion = assertSameWorkspace(
    await ctx.db.get("crmStageSuggestions", params.suggestionId),
    params.workspaceId,
    "Stage suggestion",
  );

  if (suggestion.status !== "pending") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Stage suggestion has already been resolved",
    });
  }

  const nowIso = new Date().toISOString();

  if (params.decision === "approved") {
    const contact = assertSameWorkspace(
      await ctx.db.get("crmContacts", suggestion.contactId),
      suggestion.workspaceId,
      "Contact",
    );
    const pipeline = assertSameWorkspace(
      await ctx.db.get("crmPipelines", contact.pipelineId),
      suggestion.workspaceId,
      "Pipeline",
    );
    if (!pipeline.stages.some((st) => st.id === suggestion.toStageId)) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Target stage does not exist in this pipeline",
      });
    }
    await ctx.db.patch("crmContacts", contact._id, {
      stageId: suggestion.toStageId,
      updatedAt: nowIso,
    });
  }

  await ctx.db.patch("crmStageSuggestions", suggestion._id, {
    status: params.decision,
    resolvedBy: params.user._id,
    resolvedAt: nowIso,
    updatedAt: nowIso,
  });

  await resolveMatchingApprovalTokensHelper(ctx, {
    workspaceId: suggestion.workspaceId,
    sourceKind: "stage_suggestion",
    sourceId: String(suggestion._id),
    status: params.decision === "approved" ? "approved" : "rejected",
    resolvedByUserId: params.user._id,
  });

  return {
    suggestionId: suggestion._id,
    status: params.decision,
    moved: params.decision === "approved",
  };
}

/** Records a structured human handoff from an external WhatsApp agent run and notifies the Manager. */
export async function executeHumanHandoffFromAgentHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    conversationId: Id<"crmConversations">;
    agentId: Id<"agents">;
    reason: string;
    inquirySummary: string;
    stepsTaken: string[];
  },
): Promise<
  | { ok: true; managerUserId: Id<"users"> | null; notificationId: Id<"notifications"> | null }
  | { ok: false; reason: string }
> {
  const [ws, conversation, agent] = await Promise.all([
    ctx.db.get("workspaces", args.workspaceId),
    ctx.db.get("crmConversations", args.conversationId),
    ctx.db.get("agents", args.agentId),
  ]);
  if (!ws || ws.deletedAt || ws.suspendedAt) {
    return { ok: false, reason: "Workspace is unavailable." };
  }
  if (!conversation || conversation.workspaceId !== args.workspaceId) {
    return { ok: false, reason: "Conversation not found in this workspace." };
  }
  if (!agent || agent.workspaceId !== args.workspaceId || !agent.enabled) {
    return { ok: false, reason: "Agent is unavailable or disabled." };
  }

  const safeReason = redactContactInfo(stripControlAndTags(args.reason, 200)).slice(0, 200);
  const safeSummary = redactContactInfo(stripControlAndTags(args.inquirySummary, 600)).slice(
    0,
    600,
  );
  const safeSteps = args.stepsTaken
    .map((s) => redactContactInfo(stripControlAndTags(s, 200)).slice(0, 200))
    .filter(Boolean)
    .slice(0, 8);

  const managerUserId = await resolveAgentManagerUserId(
    ctx,
    args.workspaceId,
    agent.managerUserId,
  );
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  await ctx.db.patch("crmConversations", conversation._id, {
    status: "needs_human",
    mode: "manual",
    escalationReason: safeReason,
    handoffSummary: safeSummary,
    handoffStepsTaken: safeSteps,
    handoffAgentId: agent._id,
    ...(managerUserId ? { handoffManagerUserId: managerUserId } : {}),
    handoffRequestedAt: nowMs,
    handoffResolvedAt: undefined,
    handoffResolvedBy: undefined,
    handoffOutcome: undefined,
    updatedAt: nowIso,
  });

  const whisperLines = [
    `Human handoff requested by ${agent.name}`,
    `Reason: ${safeReason}`,
    `Summary: ${safeSummary}`,
    ...(safeSteps.length > 0
      ? ["Steps already taken:", ...safeSteps.map((s) => `- ${s}`)]
      : []),
  ];
  await ctx.db.insert("crmMessages", {
    workspaceId: args.workspaceId,
    conversationId: conversation._id,
    direction: "whisper",
    senderAgentId: agent._id,
    senderName: agent.name,
    content: whisperLines.join("\n").slice(0, 2000),
    createdAt: nowIso,
  });

  const contact = await ctx.db.get("crmContacts", conversation.contactId);
  const safeContactName =
    contact && contact.workspaceId === args.workspaceId
      ? redactContactInfo(stripControlAndTags(contact.name, 80)).slice(0, 80)
      : "Customer";

  const notifRes = await insertManagerNotification(ctx, {
    workspaceId: args.workspaceId,
    agent,
    kind: "human_handoff",
    title: `Handoff: ${safeContactName}`,
    summary: `${safeReason} — ${safeSummary}`.slice(0, 320),
    route: `/w/${args.workspaceId}/sales-ops?tab=inbox&conversation=${conversation._id}`,
    conversationId: conversation._id,
  });

  await ctx.db.insert("decisionLineage", {
    workspaceId: args.workspaceId,
    agentId: agent._id,
    agentName: agent.name,
    actorName: agent.name,
    action: "human_handoff",
    summary: `Escalated conversation for ${safeContactName}: ${safeReason}`.slice(0, 240),
    outcome: "allowed",
    createdAt: nowIso,
  });

  return {
    ok: true,
    managerUserId: notifRes?.managerUserId ?? managerUserId ?? null,
    notificationId: notifRes?.notificationId ?? null,
  };
}

/** Resolves a `needs_human` CRM conversation handoff (Claim Chat or Return to AI) and marks matching notifications read. */
export async function resolveHumanHandoffInternal(
  ctx: MutationCtx,
  params: {
    conversationId: Id<"crmConversations">;
    workspaceId: Id<"workspaces">;
    user: Doc<"users">;
    decision: "approved" | "rejected";
  },
): Promise<{ conversationId: Id<"crmConversations">; outcome: "claimed" | "returned_to_ai" }> {
  const conv = assertSameWorkspace(
    await ctx.db.get("crmConversations", params.conversationId),
    params.workspaceId,
    "Conversation",
  );
  if (conv.status !== "needs_human") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "This handoff has already been resolved.",
    });
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const outcome: "claimed" | "returned_to_ai" =
    params.decision === "approved" ? "claimed" : "returned_to_ai";

  if (outcome === "claimed") {
    await ctx.db.patch("crmConversations", conv._id, {
      status: "open",
      mode: "manual",
      assignedTo: params.user._id,
      handoffResolvedAt: nowMs,
      handoffResolvedBy: params.user._id,
      handoffOutcome: "claimed",
      updatedAt: nowIso,
    });
  } else {
    await ctx.db.patch("crmConversations", conv._id, {
      status: "open",
      mode: "ai",
      routedAgentId: undefined,
      escalationReason: undefined,
      handoffResolvedAt: nowMs,
      handoffResolvedBy: params.user._id,
      handoffOutcome: "returned_to_ai",
      updatedAt: nowIso,
    });
  }

  const matchingNotifs = await ctx.db
    .query("notifications")
    .withIndex("by_workspace_and_conversation", (q) =>
      q.eq("workspaceId", params.workspaceId).eq("conversationId", conv._id),
    )
    .take(50);
  for (const n of matchingNotifs) {
    if (!n.readAt) {
      await ctx.db.patch("notifications", n._id, { readAt: nowMs });
    }
  }

  return { conversationId: conv._id, outcome };
}

export async function resolveStageSuggestionHandler(
  ctx: MutationCtx,
  args: {
    suggestionId: Id<"crmStageSuggestions">;
    decision: "approved" | "dismissed";
    workspaceId?: Id<"workspaces">;
  },
) {
  const suggestion = assertSameWorkspace(
    await ctx.db.get("crmStageSuggestions", args.suggestionId),
    args.workspaceId,
    "Stage suggestion",
  );
  const { user } = await requireEditorRole(ctx, suggestion.workspaceId);
  await assertNotSuspended(ctx, suggestion.workspaceId);

  return await resolveStageSuggestionInternal(ctx, {
    suggestionId: args.suggestionId,
    decision: args.decision,
    workspaceId: suggestion.workspaceId,
    user,
  });
}

export async function getStageScanContextInternalHandler(
  ctx: QueryCtx,
  args: {
    workspaceId: Id<"workspaces">;
    limit?: number;
  },
) {
  await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const limit = clampInt(args.limit, 1, 25, 15);
  const [pipelines, conversations, pendingSuggestions] = await Promise.all([
    ctx.db
      .query("crmPipelines")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .take(20),
    ctx.db
      .query("crmConversations")
      .withIndex("by_workspace_and_last_message", (q) =>
        q.eq("workspaceId", args.workspaceId),
      )
      .order("desc")
      .take(limit * 2),
    ctx.db
      .query("crmStageSuggestions")
      .withIndex("by_workspace_and_status", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("status", "pending"),
      )
      .take(200),
  ]);

  const pendingContactIds = new Set(
    pendingSuggestions.map((s) => s.contactId),
  );
  const pipelineMap = new Map(pipelines.map((p) => [p._id, p]));
  const eligibleConvs = conversations
    .filter((c) => c.status !== "closed" && !pendingContactIds.has(c.contactId));
  const uniqueContactIds = [...new Set(eligibleConvs.map((c) => c.contactId))];
  const loadedContacts = await Promise.all(
    uniqueContactIds.map((id) => ctx.db.get("crmContacts", id)),
  );
  const contactMap = new Map(
    loadedContacts
      .filter((c): c is NonNullable<typeof c> => Boolean(c && c.workspaceId === args.workspaceId))
      .map((c) => [c._id, c]),
  );

  const candidates: Array<{
    contactId: Id<"crmContacts">;
    contactName: string;
    conversationId: Id<"crmConversations">;
    pipelineId: Id<"crmPipelines">;
    currentStageId: string;
    availableStages: Array<{ id: string; name: string; order: number }>;
    messages: Array<{ direction: string; content: string; createdAt: string }>;
  }> = [];

  for (const conv of eligibleConvs) {
    const contact = contactMap.get(conv.contactId);
    if (!contact) continue;

    const pipeline = pipelineMap.get(contact.pipelineId);
    if (!pipeline || pipeline.stages.length < 2) continue;

    const recentMessages = await ctx.db
      .query("crmMessages")
      .withIndex("by_conversation", (q) => q.eq("conversationId", conv._id))
      .order("desc")
      .take(8);

    const nonWhisper = recentMessages
      .filter((m) => m.direction !== "whisper")
      .reverse()
      .map((m) => ({
        direction: m.direction,
        content: m.content,
        createdAt: m.createdAt,
      }));

    if (nonWhisper.length === 0) continue;

    candidates.push({
      contactId: contact._id,
      contactName: contact.name,
      conversationId: conv._id,
      pipelineId: pipeline._id,
      currentStageId: contact.stageId,
      availableStages: pipeline.stages
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((st) => ({ id: st.id, name: st.name, order: st.order })),
      messages: nonWhisper,
    });

    if (candidates.length >= limit) break;
  }

  return {
    workspaceId: args.workspaceId,
    candidates,
  };
}

export async function saveStageSuggestionsInternalHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    suggestions: Array<{
      contactId: Id<"crmContacts">;
      conversationId?: Id<"crmConversations">;
      toStageId: string;
      confidence?: number;
      reason: string;
    }>;
  },
) {
  await assertNotSuspended(ctx, args.workspaceId);
  const nowIso = new Date().toISOString();
  const existingPending = await ctx.db
    .query("crmStageSuggestions")
    .withIndex("by_workspace_and_status", (q) =>
      q.eq("workspaceId", args.workspaceId).eq("status", "pending"),
    )
    .take(200);
  const pendingContactIds = new Set(
    existingPending.map((s) => s.contactId),
  );

  const insertedIds: Id<"crmStageSuggestions">[] = [];

  for (const item of args.suggestions) {
    if (pendingContactIds.has(item.contactId)) continue;

    const contact = await ctx.db.get("crmContacts", item.contactId);
    if (!contact || contact.workspaceId !== args.workspaceId) continue;
    if (contact.stageId === item.toStageId) continue;

    const pipeline = await ctx.db.get("crmPipelines", contact.pipelineId);
    if (!pipeline || pipeline.workspaceId !== args.workspaceId) continue;
    if (!pipeline.stages.some((st) => st.id === item.toStageId)) continue;

    if (item.conversationId) {
      const conv = await ctx.db.get("crmConversations", item.conversationId);
      if (!conv || conv.workspaceId !== args.workspaceId) continue;
    }

    const reason = cleanText(item.reason, "Reason", { min: 1, max: 300 });
    const confidence =
      item.confidence !== undefined && Number.isFinite(item.confidence)
        ? Math.min(1, Math.max(0, item.confidence))
        : undefined;

    const id = await ctx.db.insert("crmStageSuggestions", {
      workspaceId: args.workspaceId,
      contactId: contact._id,
      conversationId: item.conversationId,
      fromStageId: contact.stageId,
      toStageId: item.toStageId,
      confidence,
      reason,
      status: "pending",
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    pendingContactIds.add(contact._id);
    insertedIds.push(id);
  }

  return insertedIds;
}
