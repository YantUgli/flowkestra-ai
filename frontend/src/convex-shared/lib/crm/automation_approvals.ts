import { ConvexError } from "convex/values";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import {
  clampAutomationInt,
  DEFAULT_AUTOMATION_TIMEZONE_OFFSET_MINUTES,
} from "../crm_automation_tools";
import { resolveMatchingApprovalTokensHelper } from "../whatsapp_approvals";
import { utcDayString } from "../whatsapp_rules";
import { assertSameWorkspace } from "./shared";

const DEFAULT_DAILY_LIMIT = 50;

export async function validateWorkspaceAgent(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  agentId: Id<"agents">,
): Promise<Doc<"agents">> {
  const agent = await ctx.db.get("agents", agentId);
  if (!agent || agent.workspaceId !== workspaceId) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Selected agent does not belong to this workspace",
    });
  }
  if (agent.scope === "project") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Project-scoped agents cannot be assigned to CRM automations",
    });
  }
  return agent;
}

export async function resolveWorkspaceWhatsappChannelId(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  preferredChannelId?: Id<"whatsappChannels">,
): Promise<Id<"whatsappChannels"> | undefined> {
  if (preferredChannelId) {
    const ch = await ctx.db.get("whatsappChannels", preferredChannelId);
    if (ch && ch.workspaceId === workspaceId && !ch.isDemo) {
      return ch._id;
    }
  }
  const channels = await ctx.db
    .query("whatsappChannels")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(15);
  const connected =
    channels.find(
      (c) =>
        (c.scope ?? "workspace") === "workspace" &&
        c.status === "connected" &&
        !c.isDemo,
    ) ?? channels.find((c) => c.status === "connected" && !c.isDemo);
  return connected?._id;
}

export function buildProposalDedupKey(prop: {
  actionType: "send_whatsapp_reply" | "move_stage" | "create_broadcast";
  contactId?: string;
  conversationId?: string;
  broadcastName?: string;
  title?: string;
}): string {
  if (prop.actionType === "create_broadcast") {
    const name = (prop.broadcastName?.trim() || prop.title?.trim() || "").toLowerCase();
    return `create_broadcast::${name}`;
  }
  return `${prop.actionType}::${prop.contactId ?? ""}::${prop.conversationId ?? ""}`;
}

export function computeLatestInboundIso(
  conv: Doc<"crmConversations">,
  recentMsgs: Doc<"crmMessages">[],
): string {
  const latestInbound = recentMsgs.find((m) => m.direction === "inbound");
  if (latestInbound) return latestInbound.createdAt;
  if (conv.lastInboundAt) return new Date(conv.lastInboundAt).toISOString();
  return conv.lastMessageAt;
}

export async function loadAutomationConvDedupState(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  automationId: Id<"crmAutomations">,
): Promise<{
  pendingConvIds: Set<string>;
  pendingContactIds: Set<string>;
  lastHandledByConv: Map<string, string>;
}> {
  const [priorRuns, workspaceRuns] = await Promise.all([
    ctx.db
      .query("crmAutomationRuns")
      .withIndex("by_automation", (q) => q.eq("automationId", automationId))
      .order("desc")
      .take(100),
    ctx.db
      .query("crmAutomationRuns")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .order("desc")
      .take(150),
  ]);

  const pendingConvIds = new Set<string>();
  const pendingContactIds = new Set<string>();
  for (const run of workspaceRuns) {
    if (run.status !== "waiting_approval") continue;
    for (const p of run.pendingApprovals ?? []) {
      if (p.status !== "pending") continue;
      if (p.conversationId) pendingConvIds.add(String(p.conversationId));
      if (p.contactId) pendingContactIds.add(String(p.contactId));
    }
  }

  const lastHandledByConv = new Map<string, string>();
  for (const run of priorRuns) {
    if (run.status === "failed") continue;
    for (const hc of run.handledConversations ?? []) {
      const key = String(hc.conversationId);
      const prev = lastHandledByConv.get(key);
      if (!prev || hc.lastMessageAt > prev) {
        lastHandledByConv.set(key, hc.lastMessageAt);
      }
    }
  }

  return { pendingConvIds, pendingContactIds, lastHandledByConv };
}

export async function ensureCrmSettingsDoc(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
): Promise<Doc<"crmSettings">> {
  const existing = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .first();
  if (existing) return existing;
  const nowIso = new Date().toISOString();
  const id = await ctx.db.insert("crmSettings", {
    workspaceId,
    escalationKeywords: ["refund", "complaint", "angry", "human", "manager"],
    autoCreateContacts: true,
    defaultCurrency: "USD",
    updatedAt: nowIso,
  });
  return (await ctx.db.get("crmSettings", id))!;
}

export async function tryConsumeWorkspaceWhatsappQuota(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  channelId?: Id<"whatsappChannels">,
): Promise<{ allowed: true } | { allowed: false; reason: string }> {
  const settings = await ensureCrmSettingsDoc(ctx, workspaceId);
  let tzOffset = DEFAULT_AUTOMATION_TIMEZONE_OFFSET_MINUTES;
  if (channelId) {
    const channel = await ctx.db.get("whatsappChannels", channelId);
    if (channel && channel.workspaceId === workspaceId) {
      tzOffset = channel.timezoneOffsetMinutes;
    }
  } else {
    const channels = await ctx.db
      .query("whatsappChannels")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .take(10);
    const primary =
      channels.find((c) => (c.scope ?? "workspace") === "workspace") ?? channels[0];
    if (primary) tzOffset = primary.timezoneOffsetMinutes;
  }

  const today = utcDayString(Date.now(), tzOffset);
  const dailyLimitEnabled = settings.broadcastDailyLimitEnabled ?? true;
  const dailyLimit = clampAutomationInt(
    settings.broadcastDailyLimit,
    1,
    5000,
    DEFAULT_DAILY_LIMIT,
  );
  const currentCount =
    settings.broadcastSentDay === today
      ? Math.max(0, Math.round(settings.broadcastDailySentCount ?? 0))
      : 0;

  if (dailyLimitEnabled && currentCount >= dailyLimit) {
    return {
      allowed: false,
      reason: `Daily WhatsApp limit reached (${dailyLimit}/${dailyLimit} sent today).`,
    };
  }

  await ctx.db.patch("crmSettings", settings._id, {
    broadcastSentDay: today,
    broadcastDailySentCount: currentCount + 1,
    updatedAt: new Date().toISOString(),
  });
  return { allowed: true };
}

export async function resolveAutomationApprovalInternal(
  ctx: MutationCtx,
  params: {
    runId: Id<"crmAutomationRuns">;
    approvalId: string;
    decision: "approved" | "dismissed";
    workspaceId?: Id<"workspaces">;
    user: Doc<"users">;
    editedMessage?: string;
  },
): Promise<{
  status: "executed" | "dismissed" | "failed";
  runStatus: "waiting_approval" | "completed";
  error?: string;
}> {
  const run = assertSameWorkspace(
    await ctx.db.get("crmAutomationRuns", params.runId),
    params.workspaceId,
    "Automation run",
  );

  const approvals = run.pendingApprovals ?? [];
  const targetIdx = approvals.findIndex((a) => a.id === params.approvalId);
  if (targetIdx === -1) {
    throw new ConvexError({
      code: "NOT_FOUND",
      message: "Approval item not found",
    });
  }
  const target = approvals[targetIdx]!;
  if (target.status !== "pending") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "This approval item has already been resolved.",
    });
  }

  const nowIso = new Date().toISOString();
  const actorName = params.user.name ?? params.user.email ?? "Teammate";
  let nextApprovalStatus: "executed" | "dismissed" | "failed" = "dismissed";
  let nextActionStatus: "approved" | "dismissed" | "failed" = "dismissed";
  let errorMsg: string | undefined;

  if (params.decision === "approved") {
    if (target.actionType === "move_stage") {
      const contact = target.contactId
        ? await ctx.db.get("crmContacts", target.contactId)
        : null;
      if (!contact || contact.workspaceId !== run.workspaceId) {
        nextApprovalStatus = "failed";
        nextActionStatus = "failed";
        errorMsg = "Contact not found in this workspace";
      } else {
        const pipeline = await ctx.db.get("crmPipelines", contact.pipelineId);
        const stageId = target.stageId?.trim() || "";
        if (
          !pipeline ||
          pipeline.workspaceId !== run.workspaceId ||
          !pipeline.stages.some((s) => s.id === stageId)
        ) {
          nextApprovalStatus = "failed";
          nextActionStatus = "failed";
          errorMsg = "Target stage does not exist in contact pipeline";
        } else {
          await ctx.db.patch("crmContacts", contact._id, {
            stageId,
            updatedAt: nowIso,
          });
          nextApprovalStatus = "executed";
          nextActionStatus = "approved";
        }
      }
    } else if (target.actionType === "send_whatsapp_reply") {
      const conv = target.conversationId
        ? await ctx.db.get("crmConversations", target.conversationId)
        : null;
      if (conv && conv.workspaceId !== run.workspaceId) {
        nextApprovalStatus = "failed";
        nextActionStatus = "failed";
        errorMsg = "Conversation does not belong to this workspace";
      } else {
        const resolvedContactId = target.contactId ?? conv?.contactId;
        const contact = resolvedContactId
          ? await ctx.db.get("crmContacts", resolvedContactId)
          : null;
        if (contact && contact.workspaceId !== run.workspaceId) {
          nextApprovalStatus = "failed";
          nextActionStatus = "failed";
          errorMsg = "Contact does not belong to this workspace";
        } else {
          const rawPhone =
            contact?.phone ||
            (conv ? conv.externalJid.split("@")[0] : "") ||
            "";
          const phone = rawPhone.replace(/\D/g, "").slice(0, 24);
          const messageText = (params.editedMessage ?? target.messageText ?? "")
            .trim()
            .slice(0, 4000);
          if (!phone || phone.length < 6) {
            nextApprovalStatus = "failed";
            nextActionStatus = "failed";
            errorMsg = "Contact has no phone number for WhatsApp delivery";
          } else if (!messageText) {
            nextApprovalStatus = "failed";
            nextActionStatus = "failed";
            errorMsg = "Reply message text is empty";
          } else {
            const quota = await tryConsumeWorkspaceWhatsappQuota(
              ctx,
              run.workspaceId,
              conv?.channelId,
            );
            if (!quota.allowed) {
              nextApprovalStatus = "failed";
              nextActionStatus = "failed";
              errorMsg = quota.reason;
            } else {
              if (conv) {
                await ctx.db.insert("crmMessages", {
                  workspaceId: run.workspaceId,
                  conversationId: conv._id,
                  direction: "outbound_human",
                  senderUserId: params.user._id,
                  senderName: actorName,
                  content: messageText,
                  createdAt: nowIso,
                });
                await ctx.db.patch("crmConversations", conv._id, {
                  unreadCount: 0,
                  lastMessageAt: nowIso,
                  lastMessagePreview: messageText.slice(0, 120),
                  updatedAt: nowIso,
                });
              }
              if (contact) {
                await ctx.db.patch("crmContacts", contact._id, {
                  lastContactedAt: nowIso,
                  updatedAt: nowIso,
                });
              }
              const channelId = await resolveWorkspaceWhatsappChannelId(
                ctx,
                run.workspaceId,
                conv?.channelId,
              );
              if (channelId) {
                await ctx.db.insert("crmWhatsappOutbox", {
                  workspaceId: run.workspaceId,
                  channelId,
                  phone,
                  text: messageText,
                  kind: "automation_reply",
                  status: "pending",
                  createdAt: nowIso,
                });
              }
              nextApprovalStatus = "executed";
              nextActionStatus = "approved";
            }
          }
        }
      }
    } else if (target.actionType === "create_broadcast") {
      const broadcastName = (target.broadcastName?.trim() || target.title).slice(
        0,
        120,
      );
      const template = (
        params.editedMessage ??
        target.messageText ??
        target.summary
      )
        .trim()
        .slice(0, 2000);
      const targetStageId = target.stageId?.trim() || undefined;
      const contacts = await ctx.db
        .query("crmContacts")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", run.workspaceId))
        .take(500);
      const recipients = contacts.filter((c) => {
        if (!c.phone) return false;
        if (targetStageId && c.stageId !== targetStageId) return false;
        return true;
      });
      await ctx.db.insert("crmBroadcasts", {
        workspaceId: run.workspaceId,
        name: broadcastName,
        messageTemplate: template,
        ...(targetStageId ? { targetStageId } : {}),
        recipientCount: recipients.length,
        sentCount: 0,
        failedCount: 0,
        status: "draft",
        createdBy: params.user._id,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      nextApprovalStatus = "executed";
      nextActionStatus = "approved";
    }
  }

  const updatedApprovals = approvals.map((item, idx) =>
    idx === targetIdx
      ? {
          ...item,
          status: nextApprovalStatus,
          resolvedAt: nowIso,
          ...(errorMsg ? { error: errorMsg } : {}),
        }
      : item,
  );

  let matchedAction = false;
  const updatedActions = run.actionsTaken.map((act) => {
    if (
      !matchedAction &&
      act.status === "queued_approval" &&
      act.label === target.title
    ) {
      matchedAction = true;
      return {
        ...act,
        status: nextActionStatus,
        ...(errorMsg ? { detail: errorMsg } : {}),
      };
    }
    return act;
  });
  if (!matchedAction) {
    updatedActions.push({
      kind: target.actionType,
      label: target.title,
      ...(errorMsg ? { detail: errorMsg } : {}),
      status: nextActionStatus,
    });
  }

  const hasRemainingPending = updatedApprovals.some(
    (item) => item.status === "pending",
  );
  const nextRunStatus = hasRemainingPending ? "waiting_approval" : "completed";

  await ctx.db.patch("crmAutomationRuns", run._id, {
    pendingApprovals: updatedApprovals,
    actionsTaken: updatedActions,
    status: nextRunStatus,
    ...(!hasRemainingPending ? { completedAt: run.completedAt ?? nowIso } : {}),
  });

  if (!hasRemainingPending) {
    const automation = await ctx.db.get("crmAutomations", run.automationId);
    if (automation && automation.lastRunStatus === "waiting_approval") {
      await ctx.db.patch("crmAutomations", automation._id, {
        lastRunStatus: "completed",
        updatedAt: nowIso,
      });
    }
  }

  await resolveMatchingApprovalTokensHelper(ctx, {
    workspaceId: run.workspaceId,
    sourceKind: "automation_proposal",
    sourceId: String(run._id),
    subItemId: params.approvalId,
    status: params.decision === "approved" ? "approved" : "rejected",
    resolvedByUserId: params.user._id,
  });

  return {
    status: nextApprovalStatus,
    runStatus: nextRunStatus,
    ...(errorMsg ? { error: errorMsg } : {}),
  };
}

export async function dedupePendingAutomationRunsHelper(
  ctx: MutationCtx,
  params: {
    workspaceId: Id<"workspaces">;
    userId?: Id<"users">;
  },
): Promise<{
  scannedRuns: number;
  dismissedDuplicates: number;
  completedRuns: number;
}> {
  const runs = await ctx.db
    .query("crmAutomationRuns")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", params.workspaceId))
    .order("desc")
    .take(200);

  const waitingRuns = runs
    .filter((r) => r.status === "waiting_approval")
    .sort((a, b) => {
      const ta = Date.parse(a.createdAt) || a._creationTime;
      const tb = Date.parse(b.createdAt) || b._creationTime;
      if (tb !== ta) return tb - ta;
      return b._creationTime - a._creationTime;
    });

  const seenKeys = new Set<string>();
  const nowIso = new Date().toISOString();
  let dismissedDuplicates = 0;
  let completedRuns = 0;
  const emptiedAutomationIds = new Set<Id<"crmAutomations">>();
  const remainingWaitingAutomationIds = new Set<Id<"crmAutomations">>();

  for (const run of waitingRuns) {
    const approvals = run.pendingApprovals ?? [];
    const dismissedTargets: Array<{ id: string; actionType: string; title: string }> = [];
    const updatedApprovals = approvals.map((prop) => {
      if (prop.status !== "pending") return prop;
      const key = buildProposalDedupKey({
        actionType: prop.actionType,
        contactId: prop.contactId ? String(prop.contactId) : undefined,
        conversationId: prop.conversationId ? String(prop.conversationId) : undefined,
        broadcastName: prop.broadcastName,
        title: prop.title,
      });
      if (seenKeys.has(key)) {
        dismissedDuplicates++;
        dismissedTargets.push({
          id: prop.id,
          actionType: prop.actionType,
          title: prop.title,
        });
        return {
          ...prop,
          status: "dismissed" as const,
          resolvedAt: nowIso,
        };
      }
      seenKeys.add(key);
      return prop;
    });

    const hasRemainingPending = updatedApprovals.some((p) => p.status === "pending");
    if (hasRemainingPending) {
      remainingWaitingAutomationIds.add(run.automationId);
    }

    if (dismissedTargets.length === 0) continue;

    const pendingDismissCounts = new Map<string, number>();
    for (const dt of dismissedTargets) {
      const k = `${dt.actionType}::${dt.title}`;
      pendingDismissCounts.set(k, (pendingDismissCounts.get(k) ?? 0) + 1);
    }
    const updatedActions = run.actionsTaken.map((act) => {
      if (act.status !== "queued_approval") return act;
      const k = `${act.kind}::${act.label}`;
      const remaining = pendingDismissCounts.get(k) ?? 0;
      if (remaining > 0) {
        pendingDismissCounts.set(k, remaining - 1);
        return {
          ...act,
          status: "dismissed" as const,
          detail: "Dismissed as duplicate pending approval.",
        };
      }
      return act;
    });

    const nextStatus = hasRemainingPending ? "waiting_approval" : "completed";
    await ctx.db.patch("crmAutomationRuns", run._id, {
      pendingApprovals: updatedApprovals,
      actionsTaken: updatedActions,
      status: nextStatus,
      ...(!hasRemainingPending ? { completedAt: run.completedAt ?? nowIso } : {}),
    });

    if (!hasRemainingPending) {
      completedRuns++;
      emptiedAutomationIds.add(run.automationId);
    }

    for (const dt of dismissedTargets) {
      await resolveMatchingApprovalTokensHelper(ctx, {
        workspaceId: params.workspaceId,
        sourceKind: "automation_proposal",
        sourceId: String(run._id),
        subItemId: dt.id,
        status: "rejected",
        resolvedByUserId: params.userId,
      });
    }
  }

  for (const automationId of emptiedAutomationIds) {
    if (remainingWaitingAutomationIds.has(automationId)) continue;
    const auto = await ctx.db.get("crmAutomations", automationId);
    if (auto && auto.lastRunStatus === "waiting_approval") {
      await ctx.db.patch("crmAutomations", auto._id, {
        lastRunStatus: "completed",
        updatedAt: nowIso,
      });
    }
  }

  return {
    scannedRuns: waitingRuns.length,
    dismissedDuplicates,
    completedRuns,
  };
}
