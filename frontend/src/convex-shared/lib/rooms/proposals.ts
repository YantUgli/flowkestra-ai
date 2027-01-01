import { ConvexError, type Infer } from "convex/values";
import type { Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import type { assistantProposal } from "../../schema/assistant";
import type { pageContext } from "../../schema/page_context";
import type {
  integrationRequestValidator,
  stagedBlueprintRefValidator,
  uiActionPlan,
} from "../../schema/rooms";
import type { supportReportDraft } from "../../schema/support";
import { appendToUserSupportDoc } from "../../support_feedback";
import {
  assertSameWorkspace,
  requireAgentAccess,
  requireEditorRole,
  requireRoomAccess,
  requireUser,
} from "../auth";
import { assertNotSuspended } from "../billing";
import { cleanIntegrations } from "../integrations";
import { cleanPageContext, type CleanedPageContext } from "../page_context";
import { applyWorkspaceAssistantProposal } from "../proposal_apply";
import { dispatchRuns } from "../room_orchestrator";
import { cleanUiSnapshot } from "../ui_snapshot";
import { cleanText } from "../validation";

const VALID_UI_ACTION_PLAN_TRANSITIONS: Record<string, readonly string[]> = {
  proposed: ["approved", "cancelled"],
  approved: ["completed", "stopped"],
};

const MAX_INSPECT_CHAIN_DEPTH = 25;

/**
 * Merges multiple `build_patch` tool payloads emitted during the same agent turn for the same
 * studio tab (e.g. `design_social_post` text + `generate_artwork` slide background) so neither
 * clobbers the other.
 */
function mergeBuildPatchContent(
  previousContent: string,
  nextContent: string,
  maxContentChars: number,
): string {
  try {
    const prev = JSON.parse(previousContent) as Record<string, unknown>;
    const next = JSON.parse(nextContent) as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...prev, ...next };
    if (
      prev.design &&
      next.design &&
      typeof prev.design === "object" &&
      typeof next.design === "object"
    ) {
      merged.design = {
        ...(prev.design as Record<string, unknown>),
        ...(next.design as Record<string, unknown>),
      };
    }
    if (
      prev.widgetDesign &&
      next.widgetDesign &&
      typeof prev.widgetDesign === "object" &&
      typeof next.widgetDesign === "object"
    ) {
      merged.widgetDesign = {
        ...(prev.widgetDesign as Record<string, unknown>),
        ...(next.widgetDesign as Record<string, unknown>),
      };
    }
    if (
      prev.updateActiveSlide &&
      next.updateActiveSlide &&
      typeof prev.updateActiveSlide === "object" &&
      typeof next.updateActiveSlide === "object"
    ) {
      merged.updateActiveSlide = {
        ...(prev.updateActiveSlide as Record<string, unknown>),
        ...(next.updateActiveSlide as Record<string, unknown>),
      };
    }
    if (Array.isArray(prev.slides) && next.updateActiveSlide && !next.slides) {
      const updatedSlide = next.updateActiveSlide as Record<string, unknown>;
      merged.slides = (prev.slides as Array<Record<string, unknown>>).map((s, idx) =>
        idx === 0 ? { ...s, ...updatedSlide } : s,
      );
      delete merged.updateActiveSlide;
    }
    return JSON.stringify(merged).slice(0, maxContentChars);
  } catch {
    // Fall back to replacing with latest payload if JSON parse fails.
    return nextContent;
  }
}

export async function setDirectPush(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    kind?: "text" | "build_patch";
    targetTab?: string;
    title?: string;
    content: string;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) return null;
  const maxContentChars = args.kind === "build_patch" ? 260_000 : 30_000;
  let content = args.content.trim().slice(0, maxContentChars);
  if (!content) return null;
  const title = args.title?.trim().slice(0, 120) || undefined;

  if (
    args.kind === "build_patch" &&
    message.directPush?.kind === "build_patch" &&
    message.directPush.targetTab === args.targetTab &&
    message.directPush.status === "pending" &&
    message.directPush.content
  ) {
    content = mergeBuildPatchContent(message.directPush.content, content, maxContentChars);
  }

  await ctx.db.patch("roomMessages", args.messageId, {
    directPush: {
      id: crypto.randomUUID(),
      ...(args.kind ? { kind: args.kind } : {}),
      ...(args.targetTab ? { targetTab: args.targetTab } : {}),
      ...(title ? { title } : {}),
      content,
      status: "pending",
    },
  });
  return null;
}

export async function markDirectPushApplied(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    status?: "applied" | "fallback";
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Message not found" });
  }
  const { room } = await requireRoomAccess(ctx, message.roomId);
  await assertNotSuspended(ctx, room.workspaceId);
  const nextStatus = args.status ?? "applied";
  if (!message.directPush || message.directPush.status !== "pending") {
    return null;
  }
  await ctx.db.patch("roomMessages", args.messageId, {
    directPush: {
      ...message.directPush,
      status: nextStatus,
    },
  });
  return null;
}

export async function setProposals(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    proposals: Infer<typeof assistantProposal>[];
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) return null;
  await ctx.db.patch("roomMessages", args.messageId, {
    proposals: args.proposals.slice(0, 12),
  });
  return null;
}

export async function setWorkspaceNavDirective(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    page: string;
    route: string;
    label: string;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) return null;
  await ctx.db.patch("roomMessages", args.messageId, {
    workspaceNavDirective: {
      id: crypto.randomUUID(),
      page: args.page.slice(0, 60),
      route: args.route.slice(0, 160),
      label: args.label.slice(0, 80),
      status: "pending",
    },
  });
  return null;
}

export async function markWorkspaceNavApplied(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    directiveId: string;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) return null;
  const { room } = await requireRoomAccess(ctx, message.roomId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (
    message.workspaceNavDirective &&
    message.workspaceNavDirective.id === args.directiveId &&
    message.workspaceNavDirective.status === "pending"
  ) {
    await ctx.db.patch("roomMessages", message._id, {
      workspaceNavDirective: {
        ...message.workspaceNavDirective,
        status: "applied",
      },
    });
  }
  return null;
}

export async function setGuidedPopupDirective(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    mode: "workspace_setup" | "interview" | "guided_tour" | "custom_guide";
    title: string;
    subtitle?: string;
    initialPrompt?: string;
    steps?: Array<{
      title: string;
      description: string;
      route?: string;
      actionLabel?: string;
    }>;
    actingUserId?: Id<"users">;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) return null;
  const room = await ctx.db.get("rooms", message.roomId);
  const cleanSteps = args.steps
    ?.slice(0, 8)
    .map((s) => ({
      title: s.title.trim().slice(0, 80),
      description: s.description.trim().slice(0, 400),
      ...(s.route?.trim() ? { route: s.route.trim().slice(0, 160) } : {}),
      ...(s.actionLabel?.trim() ? { actionLabel: s.actionLabel.trim().slice(0, 48) } : {}),
    }))
    .filter((s) => s.title.length > 0 && s.description.length > 0);

  const directiveId = crypto.randomUUID();
  await ctx.db.patch("roomMessages", args.messageId, {
    guidedPopupDirective: {
      id: directiveId,
      mode: args.mode,
      title: args.title.trim().slice(0, 80) || "GIA Guided Session",
      ...(args.subtitle?.trim() ? { subtitle: args.subtitle.trim().slice(0, 180) } : {}),
      ...(args.initialPrompt?.trim()
        ? { initialPrompt: args.initialPrompt.trim().slice(0, 600) }
        : {}),
      ...(cleanSteps && cleanSteps.length > 0 ? { steps: cleanSteps } : {}),
      status: "pending",
    },
  });

  if (room && args.actingUserId) {
    const actor = await ctx.db.get("users", args.actingUserId);
    await ctx.db.insert("decisionLineage", {
      workspaceId: room.workspaceId,
      userId: args.actingUserId,
      actorName: actor?.name?.trim() || "Workspace Member",
      agentName: "GIA",
      action: "open_guided_popup",
      summary: `Opened GIA Guided Pop-Up (${args.mode}): ${args.title.trim().slice(0, 80)}`,
      outcome: "allowed",
      createdAt: new Date().toISOString(),
    });
  }
  return directiveId;
}

export async function markGuidedPopupApplied(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    directiveId: string;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) return null;
  const { room } = await requireRoomAccess(ctx, message.roomId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (
    message.guidedPopupDirective &&
    message.guidedPopupDirective.id === args.directiveId &&
    message.guidedPopupDirective.status === "pending"
  ) {
    await ctx.db.patch("roomMessages", message._id, {
      guidedPopupDirective: {
        ...message.guidedPopupDirective,
        status: "applied",
      },
    });
  }
  return null;
}

export async function applyRoomProposal(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    proposalId: string;
    draftOnly?: boolean;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Message not found" });
  }
  const { room } = await requireRoomAccess(ctx, message.roomId);
  const { user } = await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);

  const proposals = message.proposals ?? [];
  const target = proposals.find((p) => p.id === args.proposalId);
  if (!target) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Proposal not found" });
  }
  if (target.status !== "pending") {
    throw new ConvexError({ code: "BAD_REQUEST", message: "This proposal was already handled" });
  }

  const agentDoc =
    message.sender.type === "agent"
      ? await ctx.db.get("agents", message.sender.agentId)
      : null;

  const { kind, createdId } = await applyWorkspaceAssistantProposal(ctx, {
    workspaceId: room.workspaceId,
    user,
    target,
    draftOnly: args.draftOnly,
    actorAgentName: agentDoc?.name,
    roomId: room._id,
    sourceLabel: room.name,
  });

  await ctx.db.patch("roomMessages", message._id, {
    proposals: proposals.map((p) =>
      p.id === args.proposalId ? { ...p, status: "applied" } : p,
    ),
  });

  return { kind, createdId };
}

export async function dismissRoomProposal(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    proposalId: string;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Message not found" });
  }
  const { room } = await requireRoomAccess(ctx, message.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);
  const proposals = message.proposals ?? [];
  await ctx.db.patch("roomMessages", message._id, {
    proposals: proposals.map((p) =>
      p.id === args.proposalId && p.status === "pending"
        ? { ...p, status: "dismissed" }
        : p,
    ),
  });
  return null;
}

export async function appendIntegrationRequest(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    request: Infer<typeof integrationRequestValidator>;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) return null;
  const existing = message.integrationRequests ?? [];
  const duplicate = existing.some(
    (r) =>
      r.status === "pending" &&
      r.provider === args.request.provider &&
      r.slug === args.request.slug &&
      r.agentId === args.request.agentId &&
      r.kind === args.request.kind,
  );
  if (duplicate) return null;
  await ctx.db.patch("roomMessages", message._id, {
    integrationRequests: [...existing, args.request].slice(0, 8),
  });
  return null;
}

export async function resolveIntegrationRequest(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    requestId: string;
    action: "grant_slug" | "mark_resolved" | "dismiss";
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Message not found" });
  }
  const { room } = await requireRoomAccess(ctx, message.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);

  const requests = message.integrationRequests ?? [];
  const target = requests.find((r) => r.id === args.requestId);
  if (!target) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Integration request not found" });
  }

  const agent = await ctx.db.get("agents", target.agentId);
  if (!agent || agent.workspaceId !== room.workspaceId) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "Target agent does not belong to this workspace",
    });
  }

  if (args.action === "grant_slug") {
    const isProjectAgent = agent.scope === "project" || target.isProjectAgent;
    const connections = await ctx.db
      .query("workspaceConnections")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", room.workspaceId))
      .take(100);
    const hasConn = connections.some(
      (c) =>
        c.provider === target.provider &&
        c.status === "connected" &&
        (isProjectAgent
          ? c.agentId === target.agentId
          : !c.agentId || c.agentId === target.agentId),
    );
    if (!hasConn) {
      return { ok: false as const, reason: "connection_missing" as const };
    }
    const nextIntegrations = cleanIntegrations([
      ...(agent.integrations ?? []),
      target.slug,
    ]);
    await ctx.db.patch("agents", agent._id, { integrations: nextIntegrations });
  }

  const nextStatus = args.action === "dismiss" ? ("dismissed" as const) : ("resolved" as const);
  await ctx.db.patch("roomMessages", message._id, {
    integrationRequests: requests.map((r) =>
      r.id === args.requestId ? { ...r, status: nextStatus } : r,
    ),
  });

  return { ok: true as const, status: nextStatus };
}

export async function setStagedBlueprintRef(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    ref: Infer<typeof stagedBlueprintRefValidator>;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) return null;
  await ctx.db.patch("roomMessages", message._id, {
    stagedBlueprintRef: args.ref,
  });
  return null;
}

export async function dismissStagedBlueprint(
  ctx: MutationCtx,
  args: { messageId: Id<"roomMessages"> },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Message not found" });
  }
  const { room } = await requireRoomAccess(ctx, message.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);

  if (message.stagedBlueprintRef && message.stagedBlueprintRef.status === "pending") {
    await ctx.db.patch("roomMessages", message._id, {
      stagedBlueprintRef: {
        ...message.stagedBlueprintRef,
        status: "dismissed",
      },
    });
    const bp = await ctx.db.get(
      "workspaceBlueprints",
      message.stagedBlueprintRef.blueprintId,
    );
    if (bp && bp.workspaceId === room.workspaceId && bp.status === "pending") {
      await ctx.db.patch("workspaceBlueprints", bp._id, {
        status: "dismissed",
        updatedAt: new Date().toISOString(),
      });
    }
  }
  return null;
}

export async function setInstructionDraft(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    agentId: Id<"agents">;
    title: string;
    markdown: string;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) return null;
  const markdown = args.markdown.trim().slice(0, 30_000);
  if (!markdown) return null;
  const title = cleanText(args.title || "Instruction draft", "Title", { min: 1, max: 120 });
  await ctx.db.patch("roomMessages", args.messageId, {
    instructionDraft: {
      agentId: args.agentId,
      title,
      markdown,
      status: "pending",
    },
  });
  return null;
}

export async function resolveInstructionDraft(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    decision: "applied" | "dismissed";
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message?.instructionDraft) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Instruction draft not found" });
  }
  await requireRoomAccess(ctx, message.roomId);
  const agent = await requireAgentAccess(ctx, message.instructionDraft.agentId);
  await requireEditorRole(ctx, agent.workspaceId);
  await assertNotSuspended(ctx, agent.workspaceId);
  await ctx.db.patch("roomMessages", args.messageId, {
    instructionDraft: {
      ...message.instructionDraft,
      status: args.decision,
    },
  });
  return null;
}

export async function setUiActionPlan(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    plan: Infer<typeof uiActionPlan>;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) return null;
  await ctx.db.patch("roomMessages", args.messageId, {
    uiActionPlan: args.plan,
  });
  return null;
}

export async function resolveUiActionPlan(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    workspaceId?: Id<"workspaces">;
    planId?: string;
    status: "approved" | "cancelled" | "completed" | "stopped";
    completedSteps?: number;
    error?: string;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message?.uiActionPlan) {
    throw new ConvexError({ code: "NOT_FOUND", message: "UI action plan not found" });
  }
  if (args.planId !== undefined && message.uiActionPlan.id !== args.planId) {
    throw new ConvexError({ code: "NOT_FOUND", message: "UI action plan not found" });
  }
  const { room, user } = await requireRoomAccess(ctx, message.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (args.workspaceId !== undefined) {
    assertSameWorkspace(args.workspaceId, room.workspaceId, "Room");
  }
  if (message.trace?.project?.workspaceId !== undefined) {
    assertSameWorkspace(room.workspaceId, message.trace.project.workspaceId, "Message");
  }
  if (message.uiActionPlan.agentId !== undefined) {
    const planAgent = await ctx.db.get("agents", message.uiActionPlan.agentId);
    assertSameWorkspace(room.workspaceId, planAgent?.workspaceId, "Agent");
  }
  const currentStatus = message.uiActionPlan.status;
  const allowedNext = VALID_UI_ACTION_PLAN_TRANSITIONS[currentStatus] ?? [];
  const isResumableInspect =
    currentStatus === "stopped" &&
    args.status === "approved" &&
    message.uiActionPlan.mode === "inspect";
  if (!allowedNext.includes(args.status) && !isResumableInspect) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Cannot transition UI action plan from "${currentStatus}" to "${args.status}"`,
    });
  }
  const actorName = user.name ?? user.email ?? "Teammate";
  const completedSteps =
    isResumableInspect
      ? 0
      : args.completedSteps !== undefined
        ? Math.max(0, Math.min(message.uiActionPlan.steps.length, Math.round(args.completedSteps)))
        : args.status === "completed"
          ? message.uiActionPlan.steps.length
          : message.uiActionPlan.completedSteps;
  const errorText = isResumableInspect
    ? undefined
    : args.error !== undefined
      ? args.error.trim().slice(0, 400) || undefined
      : message.uiActionPlan.error;
  await ctx.db.patch("roomMessages", message._id, {
    uiActionPlan: {
      ...message.uiActionPlan,
      status: args.status,
      ...(completedSteps !== undefined ? { completedSteps } : {}),
      error: errorText,
      ...(args.status === "completed" ? { executedAt: new Date().toISOString() } : {}),
      resolvedAt: new Date().toISOString(),
      resolvedByName: actorName,
    },
  });
  return { status: args.status };
}

export async function setSupportReportDraft(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    draft: Infer<typeof supportReportDraft>;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message) return null;
  await ctx.db.patch("roomMessages", args.messageId, {
    supportReportDraft: args.draft,
  });
  return null;
}

export async function resolveSupportReportDraft(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    draftId: string;
    decision: "approve" | "dismiss";
    editedMarkdown?: string;
  },
) {
  const user = await requireUser(ctx);
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message?.supportReportDraft || message.supportReportDraft.id !== args.draftId) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Support report draft not found" });
  }
  await requireRoomAccess(ctx, message.roomId);

  const current = message.supportReportDraft;
  if (current.status !== "pending") {
    return { status: current.status };
  }

  const nowIso = new Date().toISOString();
  if (args.decision === "approve") {
    const finalMarkdown =
      args.editedMarkdown !== undefined && args.editedMarkdown.trim()
        ? args.editedMarkdown.trim().slice(0, 8000)
        : current.markdownBlock;
    await appendToUserSupportDoc(
      ctx,
      user._id,
      finalMarkdown,
      current.screenshotStorageId
        ? {
            storageId: current.screenshotStorageId,
            name: current.title,
          }
        : undefined,
    );
    await ctx.db.patch("roomMessages", message._id, {
      supportReportDraft: {
        ...current,
        markdownBlock: finalMarkdown,
        status: "approved",
        resolvedAt: nowIso,
      },
    });
    return { status: "approved" as const };
  }

  await ctx.db.patch("roomMessages", message._id, {
    supportReportDraft: {
      ...current,
      status: "dismissed",
      resolvedAt: nowIso,
    },
  });
  return { status: "dismissed" as const };
}

export async function approveLatestPendingSupportDraft(
  ctx: MutationCtx,
  args: {
    roomId: Id<"rooms">;
    threadId?: Id<"projectThreads">;
    userId: Id<"users">;
    excludeMessageId: Id<"roomMessages">;
  },
) {
  const recent = await ctx.db
    .query("roomMessages")
    .withIndex("by_room_and_thread", (q) =>
      q.eq("roomId", args.roomId).eq("threadId", args.threadId),
    )
    .order("desc")
    .take(25);

  const target = recent.find(
    (m) =>
      m._id !== args.excludeMessageId &&
      m.sender.type === "agent" &&
      m.supportReportDraft?.status === "pending",
  );
  if (!target?.supportReportDraft) {
    return {
      ok: false as const,
      error: "No pending support report draft found to approve.",
    };
  }

  const draft = target.supportReportDraft;
  await appendToUserSupportDoc(
    ctx,
    args.userId,
    draft.markdownBlock,
    draft.screenshotStorageId
      ? {
          storageId: draft.screenshotStorageId,
          name: draft.title,
        }
      : undefined,
  );
  await ctx.db.patch("roomMessages", target._id, {
    supportReportDraft: {
      ...draft,
      status: "approved",
      resolvedAt: new Date().toISOString(),
    },
  });
  return {
    ok: true as const,
    title: draft.title,
    kind: draft.kind,
  };
}

function parseInspectionPageContext(
  raw: string | Infer<typeof pageContext> | undefined,
): CleanedPageContext | undefined {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    let parsedObj: unknown;
    if (trimmed.startsWith("{")) {
      try {
        parsedObj = JSON.parse(trimmed);
      } catch {
        parsedObj = undefined;
      }
    }
    if (parsedObj && typeof parsedObj === "object" && !Array.isArray(parsedObj)) {
      const rec = parsedObj as Record<string, unknown>;
      return cleanPageContext({
        url: typeof rec.url === "string" ? rec.url : "",
        title: typeof rec.title === "string" ? rec.title : trimmed.slice(0, 300),
        selection: typeof rec.selection === "string" ? rec.selection : undefined,
        text: typeof rec.text === "string" ? rec.text : undefined,
        screenshotDataUrl:
          typeof rec.screenshotDataUrl === "string" ? rec.screenshotDataUrl : undefined,
        canAct: typeof rec.canAct === "boolean" ? rec.canAct : undefined,
      });
    }
    return cleanPageContext({
      url: trimmed.startsWith("/") ? trimmed : "",
      title: trimmed.slice(0, 300),
      text: trimmed,
    });
  }
  if (raw) {
    return cleanPageContext(raw);
  }
  return undefined;
}

export async function submitUiInspectionResult(
  ctx: MutationCtx,
  args: {
    messageId: Id<"roomMessages">;
    workspaceId?: Id<"workspaces">;
    planId: string;
    uiSnapshot?: string;
    pageContext?: string | Infer<typeof pageContext>;
    error?: string;
  },
) {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message?.uiActionPlan || message.uiActionPlan.id !== args.planId) {
    throw new ConvexError({ code: "NOT_FOUND", message: "UI action plan not found" });
  }
  const { room, user } = await requireRoomAccess(ctx, message.roomId);
  await requireEditorRole(ctx, room.workspaceId);
  await assertNotSuspended(ctx, room.workspaceId);
  if (args.workspaceId !== undefined) {
    assertSameWorkspace(args.workspaceId, room.workspaceId, "Room");
  }
  if (message.trace?.project?.workspaceId !== undefined) {
    assertSameWorkspace(room.workspaceId, message.trace.project.workspaceId, "Message");
  }
  if (message.uiActionPlan.agentId !== undefined) {
    const planAgent = await ctx.db.get("agents", message.uiActionPlan.agentId);
    assertSameWorkspace(room.workspaceId, planAgent?.workspaceId, "Agent");
  }
  if (message.uiActionPlan.status !== "approved") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Cannot complete inspection for UI action plan in status "${message.uiActionPlan.status}"`,
    });
  }

  const currentInspectDepth = message.trace?.inspectChainDepth ?? 0;
  const nextInspectDepth = currentInspectDepth + 1;
  if (nextInspectDepth > MAX_INSPECT_CHAIN_DEPTH) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Inspection chain depth limit (${MAX_INSPECT_CHAIN_DEPTH}) exceeded.`,
    });
  }

  const now = new Date().toISOString();
  const actorName = user.name ?? user.email ?? "Teammate";
  const errorText =
    args.error !== undefined ? args.error.trim().slice(0, 400) || undefined : undefined;
  await ctx.db.patch("roomMessages", message._id, {
    uiActionPlan: {
      ...message.uiActionPlan,
      status: "completed",
      completedSteps: errorText
        ? (message.uiActionPlan.completedSteps ?? 0)
        : message.uiActionPlan.steps.length,
      ...(errorText !== undefined ? { error: errorText } : {}),
      executedAt: now,
      resolvedAt: now,
      resolvedByName: actorName,
    },
  });

  if (room.status === "archived") {
    return { status: "completed" as const, continued: false };
  }

  const targetAgentId =
    message.uiActionPlan.agentId ??
    (message.sender.type === "agent" ? message.sender.agentId : undefined);
  if (!targetAgentId) {
    return { status: "completed" as const, continued: false };
  }

  const cleanedPageCtx = parseInspectionPageContext(args.pageContext);
  const cleanedSnapshot = cleanUiSnapshot(args.uiSnapshot);
  const continuationPrompt = errorText
    ? `[Inspector step finished with error: ${errorText}. Inspect the current screen snapshot and decide next step.]`
    : "[Inspector completed the visual navigation/click steps. Here is the fresh snapshot of the screen now open. Continue the user's task.]";

  await dispatchRuns(ctx, {
    room,
    parent: message,
    targetAgentIds: [targetAgentId],
    pageContext: cleanedPageCtx,
    uiSnapshot: cleanedSnapshot,
    inspectContinuation: {
      prompt: continuationPrompt,
      depth: nextInspectDepth,
    },
  });

  return {
    status: "completed" as const,
    continued: true,
    inspectChainDepth: nextInspectDepth,
  };
}
