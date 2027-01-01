import { ConvexError } from "convex/values";
import { internal } from "../../_generated/api";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import { requireEditorRole, requireMember } from "../auth";
import { assertNotSuspended } from "../billing";
import { isMetaTransport } from "../meta_cloud";
import { cleanText } from "../validation";
import {
  computeNextMorningResumeMs,
  estimateBroadcastCostSummary,
  isRecipientInFreeWindow,
} from "./broadcast_queue_rules";
import {
  ensureWorkspaceDefaults,
  resolveBroadcastDayAndQuota,
} from "./settings_catalog";
import {
  assertSameWorkspace,
  clampInt,
  cleanOptionalText,
  DEFAULT_CURRENCY,
  extractTemplateVariables,
} from "./shared";

const MAX_BROADCAST_RECIPIENTS = 500;
const MAX_DELETE_RECIPIENT_BATCHES = 4;

export function collectWonStageIds(
  pipelines: ReadonlyArray<{ stages: ReadonlyArray<{ id: string; name: string }> }>,
): Set<string> {
  const wonStageIds = new Set<string>(["won"]);
  for (const p of pipelines) {
    for (const s of p.stages) {
      const idLower = s.id.trim().toLowerCase();
      const nameLower = s.name.trim().toLowerCase();
      const isWon =
        idLower === "won" ||
        nameLower === "won" ||
        ((idLower.includes("won") || nameLower.includes("won")) &&
          !idLower.includes("lost") &&
          !nameLower.includes("lost"));
      if (isWon) {
        wonStageIds.add(s.id);
      }
    }
  }
  return wonStageIds;
}

export function isTemplateMetaApproved(
  template: Pick<Doc<"crmTemplates">, "metaStatus" | "status"> | null | undefined,
): boolean {
  if (!template) return false;
  return (
    template.metaStatus === "APPROVED" ||
    (!template.metaStatus &&
      (template.status === "synced" || template.status === "approved"))
  );
}

function buildFreeWindowMap(
  conversations: ReadonlyArray<Doc<"crmConversations">>,
  selectedChannelId: Id<"whatsappChannels"> | undefined,
  nowMs: number,
): Map<string, boolean> {
  const preferred = new Map<
    string,
    { lastInboundAt?: number; ctwaFreeUntil?: number }
  >();
  const fallback = new Map<
    string,
    { lastInboundAt?: number; ctwaFreeUntil?: number }
  >();

  const mergeBest = (
    target: Map<string, { lastInboundAt?: number; ctwaFreeUntil?: number }>,
    contactId: string,
    lastInboundAt?: number,
    ctwaFreeUntil?: number,
  ) => {
    const prev = target.get(contactId);
    const nextInbound =
      lastInboundAt !== undefined
        ? Math.max(prev?.lastInboundAt ?? 0, lastInboundAt)
        : prev?.lastInboundAt;
    const nextCtwa =
      ctwaFreeUntil !== undefined
        ? Math.max(prev?.ctwaFreeUntil ?? 0, ctwaFreeUntil)
        : prev?.ctwaFreeUntil;
    target.set(contactId, {
      ...(nextInbound !== undefined ? { lastInboundAt: nextInbound } : {}),
      ...(nextCtwa !== undefined ? { ctwaFreeUntil: nextCtwa } : {}),
    });
  };

  for (const conv of conversations) {
    const cid = String(conv.contactId);
    if (selectedChannelId && conv.channelId === selectedChannelId) {
      mergeBest(preferred, cid, conv.lastInboundAt, conv.ctwaFreeUntil);
    } else {
      mergeBest(fallback, cid, conv.lastInboundAt, conv.ctwaFreeUntil);
    }
  }

  const result = new Map<string, boolean>();
  for (const [cid, w] of fallback) {
    result.set(
      cid,
      isRecipientInFreeWindow(w.lastInboundAt, w.ctwaFreeUntil, nowMs),
    );
  }
  for (const [cid, w] of preferred) {
    result.set(
      cid,
      isRecipientInFreeWindow(w.lastInboundAt, w.ctwaFreeUntil, nowMs),
    );
  }
  return result;
}

type BroadcastRoi = {
  repliedCount: number;
  replyRatePct: number;
  promoOnlyRepliesCount: number;
  realChatsCount: number;
  progressedCount: number;
  wonDealsCount: number;
  wonRevenue: number;
  currency: string;
};

async function computeBroadcastRoi(
  ctx: QueryCtx,
  broadcast: Doc<"crmBroadcasts">,
  contactById: ReadonlyMap<string, Doc<"crmContacts">>,
  allContacts: ReadonlyArray<Doc<"crmContacts">>,
  wonStageIds: ReadonlySet<string>,
  currency: string,
): Promise<BroadcastRoi> {
  const recipients = await ctx.db
    .query("crmBroadcastRecipients")
    .withIndex("by_broadcast", (q) => q.eq("broadcastId", broadcast._id))
    .take(MAX_BROADCAST_RECIPIENTS);

  if (recipients.length > 0) {
    let sentRows = 0;
    let repliedCount = 0;
    let promoOnlyRepliesCount = 0;
    let realChatsCount = 0;
    let progressedCount = 0;
    const wonSeen = new Set<string>();
    let wonDealsCount = 0;
    let wonRevenue = 0;

    const repliedContactIds = Array.from(
      new Set(
        recipients.filter((r) => Boolean(r.repliedAt)).map((r) => r.contactId),
      ),
    );
    const repliedConvs = await Promise.all(
      repliedContactIds.map((cid) =>
        ctx.db
          .query("crmConversations")
          .withIndex("by_contact", (q) => q.eq("contactId", cid))
          .first(),
      ),
    );
    const isCampaignOnlyByContact = new Map<string, boolean>();
    for (let i = 0; i < repliedContactIds.length; i += 1) {
      isCampaignOnlyByContact.set(
        String(repliedContactIds[i]),
        repliedConvs[i]?.inboxVisibility === "campaign_only",
      );
    }

    for (const r of recipients) {
      const wasSent = r.status === "sent" || Boolean(r.sentAt);
      const hasReplied = Boolean(r.repliedAt);
      if (wasSent) sentRows += 1;
      if (hasReplied) {
        repliedCount += 1;
        if (isCampaignOnlyByContact.get(String(r.contactId))) {
          promoOnlyRepliesCount += 1;
        } else {
          realChatsCount += 1;
        }
      }
      if (!wasSent && !hasReplied) continue;

      const contact = contactById.get(String(r.contactId));
      if (!contact) continue;
      if (contact.stageId !== r.initialStageId) {
        progressedCount += 1;
      }
      const isWon = wonStageIds.has(contact.stageId) || Boolean(contact.wonAt);
      if (isWon && !wonSeen.has(String(contact._id))) {
        wonSeen.add(String(contact._id));
        wonDealsCount += 1;
        if (typeof contact.dealValue === "number" && contact.dealValue > 0) {
          wonRevenue += contact.dealValue;
        }
      }
    }

    const sentDenominator = Math.max(sentRows, broadcast.sentCount, 0);
    const replyRatePct =
      sentDenominator > 0
        ? Math.round((repliedCount / sentDenominator) * 1000) / 10
        : 0;

    return {
      repliedCount,
      replyRatePct,
      promoOnlyRepliesCount,
      realChatsCount,
      progressedCount,
      wonDealsCount,
      wonRevenue,
      currency,
    };
  }

  // Legacy broadcast fallback (0 recipient snapshot rows).
  const enrollments = await ctx.db
    .query("crmSequenceEnrollments")
    .withIndex("by_broadcast", (q) => q.eq("broadcastId", broadcast._id))
    .take(MAX_BROADCAST_RECIPIENTS);

  const repliedFromEnrollments = enrollments.filter(
    (e) => e.status === "replied",
  ).length;
  const repliedCount = Math.max(
    repliedFromEnrollments,
    broadcast.repliedCount ?? 0,
  );
  const sentDenominator = Math.max(broadcast.sentCount, 0);
  const replyRatePct =
    sentDenominator > 0
      ? Math.round((repliedCount / sentDenominator) * 1000) / 10
      : 0;

  let wonDealsCount = 0;
  let wonRevenue = 0;
  for (const c of allContacts) {
    if (c.lastBroadcastId !== broadcast._id) continue;
    const isWon = wonStageIds.has(c.stageId) || Boolean(c.wonAt);
    if (!isWon) continue;
    wonDealsCount += 1;
    if (typeof c.dealValue === "number" && c.dealValue > 0) {
      wonRevenue += c.dealValue;
    }
  }

  return {
    repliedCount,
    replyRatePct,
    promoOnlyRepliesCount: 0,
    realChatsCount: repliedCount,
    progressedCount: 0,
    wonDealsCount,
    wonRevenue,
    currency,
  };
}

function filterBroadcastAudience(
  contacts: ReadonlyArray<Doc<"crmContacts">>,
  targetStageId?: string,
  targetTag?: string,
) {
  const matched = contacts.filter((c) => {
    if (!c.phone) return false;
    if (targetStageId && c.stageId !== targetStageId) return false;
    if (
      targetTag &&
      !c.tags.some((t) => t.toLowerCase() === targetTag.toLowerCase())
    ) {
      return false;
    }
    return true;
  });
  const eligible = matched
    .filter((c) => !c.optedOut)
    .slice(0, MAX_BROADCAST_RECIPIENTS);
  const excludedOptOutCount = matched.filter((c) => c.optedOut).length;
  return { matched, eligible, excludedOptOutCount };
}

const STARTER_TEMPLATES = [
  {
    name: "welcome_lead",
    category: "utility" as const,
    language: "en",
    body: "Hi {{name}}, thanks for reaching out! How can our team help you today? Reply STOP anytime to opt out.",
  },
  {
    name: "quote_followup",
    category: "utility" as const,
    language: "en",
    body: "Hi {{name}}, just checking in on the quote we shared for {{company}}. Let us know if you have any questions!",
  },
  {
    name: "promo_announcement",
    category: "marketing" as const,
    language: "en",
    body: "Hi {{name}}, we have a special offer this week for {{company}}. Reply YES for details or STOP to unsubscribe.",
  },
];

export function renderBroadcastTemplate(
  template: string,
  recipient: { name?: string | null; company?: string | null },
): string {
  return template
    .replace(/\[\s*name\s*\]|\{\{\s*name\s*\}\}/gi, recipient.name?.trim() || "there")
    .replace(
      /\[\s*company\s*\]|\{\{\s*company\s*\}\}/gi,
      recipient.company?.trim() || "your team",
    );
}

export async function listBroadcastsHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  const [broadcasts, pipelines, settings, contacts] = await Promise.all([
    ctx.db
      .query("crmBroadcasts")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .order("desc")
      .take(50),
    ctx.db
      .query("crmPipelines")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .take(20),
    ctx.db
      .query("crmSettings")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .unique(),
    ctx.db
      .query("crmContacts")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .take(1000),
  ]);

  const wonStageIds = collectWonStageIds(pipelines);
  const currency = settings?.defaultCurrency ?? DEFAULT_CURRENCY;
  const contactById = new Map(contacts.map((c) => [String(c._id), c]));

  return await Promise.all(
    broadcasts.map(async (b) => ({
      ...b,
      roi: await computeBroadcastRoi(
        ctx,
        b,
        contactById,
        contacts,
        wonStageIds,
        currency,
      ),
    })),
  );
}

export async function previewBroadcastSendHandler(
  ctx: QueryCtx,
  args: {
    workspaceId: Id<"workspaces">;
    channelId?: Id<"whatsappChannels">;
    templateId?: Id<"crmTemplates">;
    targetStageId?: string;
    targetTag?: string;
    intervalSeconds?: number;
  },
) {
  await requireMember(ctx, args.workspaceId);
  const nowMs = Date.now();

  const [contacts, conversations, settings, channels, template] =
    await Promise.all([
      ctx.db
        .query("crmContacts")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .take(MAX_BROADCAST_RECIPIENTS),
      ctx.db
        .query("crmConversations")
        .withIndex("by_workspace_and_last_message", (q) =>
          q.eq("workspaceId", args.workspaceId),
        )
        .take(MAX_BROADCAST_RECIPIENTS),
      ctx.db
        .query("crmSettings")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .unique(),
      args.channelId
        ? Promise.resolve(null)
        : ctx.db
            .query("whatsappChannels")
            .withIndex("by_workspace", (q) =>
              q.eq("workspaceId", args.workspaceId),
            )
            .take(20),
      args.templateId
        ? ctx.db.get("crmTemplates", args.templateId)
        : Promise.resolve(null),
    ]);

  let channel: Doc<"whatsappChannels"> | null = null;
  if (args.channelId) {
    channel = assertSameWorkspace(
      await ctx.db.get("whatsappChannels", args.channelId),
      args.workspaceId,
      "WhatsApp channel",
    );
  } else if (channels && channels.length > 0) {
    channel =
      channels.find(
        (c) => (c.scope ?? "workspace") === "workspace" && c.isPrimary,
      ) ??
      channels.find((c) => (c.scope ?? "workspace") === "workspace") ??
      channels.find((c) => c.status === "connected") ??
      channels[0] ??
      null;
  }

  const validTemplate = args.templateId
    ? assertSameWorkspace(template, args.workspaceId, "Template")
    : null;

  const normalizedTag = cleanOptionalText(args.targetTag, "Target tag", 40);
  const targetStageId = cleanOptionalText(
    args.targetStageId,
    "Target stage",
    80,
  );
  const { matched, eligible } = filterBroadcastAudience(
    contacts,
    targetStageId,
    normalizedTag,
  );

  const freeWindowByContactId = buildFreeWindowMap(
    conversations,
    channel?._id,
    nowMs,
  );
  const quota = await resolveBroadcastDayAndQuota(
    ctx,
    args.workspaceId,
    settings,
    channel?._id,
    nowMs,
  );
  const intervalSeconds = clampInt(
    args.intervalSeconds,
    1,
    300,
    quota.broadcastIntervalSeconds,
  );

  const summary = estimateBroadcastCostSummary({
    totalMatched: matched.length,
    eligibleRecipients: eligible.map((c) => ({ contactId: String(c._id) })),
    freeWindowByContactId,
    transportMode: channel?.transportMode,
    templateCategory: validTemplate?.category,
    dailyLimitEnabled: quota.broadcastDailyLimitEnabled,
    remainingToday: quota.broadcastRemainingToday,
    intervalSeconds,
  });

  const selectedTemplateApproved = isTemplateMetaApproved(validTemplate);

  return {
    ...summary,
    remainingToday: quota.broadcastRemainingToday,
    dailyLimitEnabled: quota.broadcastDailyLimitEnabled,
    dailyLimit: quota.broadcastDailyLimit,
    requiresApprovedTemplate:
      summary.isMetaChannel &&
      summary.paidTemplateCount > 0 &&
      !selectedTemplateApproved,
    selectedTemplateName: validTemplate?.name ?? null,
    selectedTemplateCategory: validTemplate?.category ?? null,
  };
}

export async function launchBroadcastHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    name: string;
    channelId: Id<"whatsappChannels">;
    templateId?: Id<"crmTemplates">;
    messageTemplate: string;
    targetStageId?: string;
    targetTag?: string;
    intervalSeconds?: number;
    randomJitter?: boolean;
    followUpSteps?: Array<{
      id: string;
      delayHours: number;
      messageTemplate: string;
    }>;
  },
) {
  const { user } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const name = cleanText(args.name, "Broadcast name", { min: 1, max: 100 });
  const messageTemplate = cleanText(
    args.messageTemplate,
    "Message template",
    { min: 1, max: 2000 },
  );

  const channel = assertSameWorkspace(
    await ctx.db.get("whatsappChannels", args.channelId),
    args.workspaceId,
    "WhatsApp channel",
  );
  const template = args.templateId
    ? assertSameWorkspace(
        await ctx.db.get("crmTemplates", args.templateId),
        args.workspaceId,
        "Template",
      )
    : null;

  const [contacts, conversations, existingSettings] = await Promise.all([
    ctx.db
      .query("crmContacts")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .take(MAX_BROADCAST_RECIPIENTS),
    ctx.db
      .query("crmConversations")
      .withIndex("by_workspace_and_last_message", (q) =>
        q.eq("workspaceId", args.workspaceId),
      )
      .take(MAX_BROADCAST_RECIPIENTS),
    ctx.db
      .query("crmSettings")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .unique(),
  ]);

  const normalizedTag = cleanOptionalText(args.targetTag, "Target tag", 40);
  const targetStageId = cleanOptionalText(
    args.targetStageId,
    "Target stage",
    80,
  );
  const { matched, eligible, excludedOptOutCount } = filterBroadcastAudience(
    contacts,
    targetStageId,
    normalizedTag,
  );

  if (eligible.length === 0) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "No eligible contacts match this audience.",
    });
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const freeWindowByContactId = buildFreeWindowMap(
    conversations,
    channel._id,
    nowMs,
  );

  const hasOutsideFreeWindow = eligible.some(
    (c) => !freeWindowByContactId.get(String(c._id)),
  );
  if (
    isMetaTransport(channel.transportMode) &&
    hasOutsideFreeWindow &&
    !isTemplateMetaApproved(template)
  ) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message:
        "Some recipients are outside the free reply window. Pick a Meta-approved template before launching.",
    });
  }

  const quota = await resolveBroadcastDayAndQuota(
    ctx,
    args.workspaceId,
    existingSettings,
    channel._id,
    nowMs,
  );
  const intervalSeconds = clampInt(
    args.intervalSeconds,
    1,
    300,
    quota.broadcastIntervalSeconds,
  );
  const randomJitter = args.randomJitter ?? quota.broadcastJitterEnabled;
  const followUpSteps = (args.followUpSteps ?? [])
    .slice(0, 5)
    .map((s, idx) => ({
      id: cleanOptionalText(s.id, "Step ID", 60) ?? `step_${idx + 1}`,
      delayHours: clampInt(s.delayHours, 1, 720, 24),
      messageTemplate: cleanText(s.messageTemplate, "Follow-up message", {
        min: 1,
        max: 2000,
      }),
    }));

  const summary = estimateBroadcastCostSummary({
    totalMatched: matched.length,
    eligibleRecipients: eligible.map((c) => ({ contactId: String(c._id) })),
    freeWindowByContactId,
    transportMode: channel.transportMode,
    templateCategory: template?.category,
    dailyLimitEnabled: quota.broadcastDailyLimitEnabled,
    remainingToday: quota.broadcastRemainingToday,
    intervalSeconds,
  });

  const dailyLimitExhausted =
    quota.broadcastDailyLimitEnabled &&
    quota.broadcastRemainingToday !== null &&
    quota.broadcastRemainingToday <= 0;

  const status = dailyLimitExhausted ? ("paused" as const) : ("sending" as const);
  const resumeAt = dailyLimitExhausted
    ? computeNextMorningResumeMs(nowMs, channel.timezoneOffsetMinutes)
    : undefined;

  const broadcastId = await ctx.db.insert("crmBroadcasts", {
    workspaceId: args.workspaceId,
    name,
    channelId: channel._id,
    ...(template ? { templateId: template._id } : {}),
    messageTemplate,
    targetStageId,
    targetTag: normalizedTag,
    recipientCount: eligible.length,
    ...(excludedOptOutCount > 0 ? { excludedOptOutCount } : {}),
    sentCount: 0,
    failedCount: 0,
    status,
    intervalSeconds,
    randomJitter,
    ...(dailyLimitExhausted
      ? { pauseReason: "daily_limit" as const, resumeAt }
      : { startedAt: nowIso, nextRunAt: nowMs }),
    freeWindowCount: summary.freeWindowCount,
    paidTemplateCount: summary.paidTemplateCount,
    estimatedMetaCostCents: summary.estimatedMetaCostCents,
    repliedCount: 0,
    ...(followUpSteps.length > 0 ? { followUpSteps } : {}),
    createdBy: user._id,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await Promise.all(
    eligible.map((c) =>
      ctx.db.insert("crmBroadcastRecipients", {
        workspaceId: args.workspaceId,
        broadcastId,
        contactId: c._id,
        phone: c.phone!,
        contactName: c.name,
        ...(c.company ? { contactCompany: c.company } : {}),
        initialStageId: c.stageId,
        freeWindowActive: Boolean(freeWindowByContactId.get(String(c._id))),
        status: "pending",
        attempts: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      }),
    ),
  );

  if (status === "sending") {
    await ctx.scheduler.runAfter(
      0,
      internal.broadcast_worker.processNextBroadcastRecipient,
      { broadcastId },
    );
  }

  return {
    broadcastId,
    status,
    recipientCount: eligible.length,
    excludedOptOutCount,
    resumeAt: resumeAt ?? null,
  };
}

export async function pauseBroadcastHandler(
  ctx: MutationCtx,
  args: {
    broadcastId: Id<"crmBroadcasts">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const broadcast = assertSameWorkspace(
    await ctx.db.get("crmBroadcasts", args.broadcastId),
    args.workspaceId,
    "Broadcast",
  );
  await requireEditorRole(ctx, broadcast.workspaceId);
  await assertNotSuspended(ctx, broadcast.workspaceId);

  if (broadcast.status !== "sending" && broadcast.status !== "queued") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Only queued or sending broadcasts can be paused.",
    });
  }

  await ctx.db.patch("crmBroadcasts", broadcast._id, {
    status: "paused",
    pauseReason: "user",
    resumeAt: undefined,
    nextRunAt: undefined,
    updatedAt: new Date().toISOString(),
  });
  return { broadcastId: broadcast._id, status: "paused" as const };
}

export async function resumeBroadcastHandler(
  ctx: MutationCtx,
  args: {
    broadcastId: Id<"crmBroadcasts">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const broadcast = assertSameWorkspace(
    await ctx.db.get("crmBroadcasts", args.broadcastId),
    args.workspaceId,
    "Broadcast",
  );
  await requireEditorRole(ctx, broadcast.workspaceId);
  await assertNotSuspended(ctx, broadcast.workspaceId);

  if (broadcast.status !== "paused") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Only paused broadcasts can be resumed.",
    });
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  await ctx.db.patch("crmBroadcasts", broadcast._id, {
    status: "sending",
    pauseReason: undefined,
    resumeAt: undefined,
    nextRunAt: nowMs,
    startedAt: broadcast.startedAt ?? nowIso,
    updatedAt: nowIso,
  });
  await ctx.scheduler.runAfter(
    0,
    internal.broadcast_worker.processNextBroadcastRecipient,
    { broadcastId: broadcast._id },
  );
  return { broadcastId: broadcast._id, status: "sending" as const };
}

export async function stopBroadcastHandler(
  ctx: MutationCtx,
  args: {
    broadcastId: Id<"crmBroadcasts">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const broadcast = assertSameWorkspace(
    await ctx.db.get("crmBroadcasts", args.broadcastId),
    args.workspaceId,
    "Broadcast",
  );
  await requireEditorRole(ctx, broadcast.workspaceId);
  await assertNotSuspended(ctx, broadcast.workspaceId);

  if (
    broadcast.status !== "sending" &&
    broadcast.status !== "queued" &&
    broadcast.status !== "paused"
  ) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "This broadcast has already finished.",
    });
  }

  const nowIso = new Date().toISOString();
  await ctx.db.patch("crmBroadcasts", broadcast._id, {
    status: "stopped",
    pauseReason: undefined,
    resumeAt: undefined,
    nextRunAt: undefined,
    completedAt: nowIso,
    updatedAt: nowIso,
  });

  for (let i = 0; i < MAX_DELETE_RECIPIENT_BATCHES; i += 1) {
    const pending = await ctx.db
      .query("crmBroadcastRecipients")
      .withIndex("by_broadcast_and_status", (q) =>
        q.eq("broadcastId", broadcast._id).eq("status", "pending"),
      )
      .take(MAX_BROADCAST_RECIPIENTS);
    if (pending.length === 0) break;
    await Promise.all(
      pending.map((r) =>
        ctx.db.patch("crmBroadcastRecipients", r._id, {
          status: "skipped",
          updatedAt: nowIso,
        }),
      ),
    );
    if (pending.length < MAX_BROADCAST_RECIPIENTS) break;
  }

  return { broadcastId: broadcast._id, status: "stopped" as const };
}

export async function saveBroadcastRoiToBrainHandler(
  ctx: MutationCtx,
  args: {
    broadcastId: Id<"crmBroadcasts">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const broadcast = assertSameWorkspace(
    await ctx.db.get("crmBroadcasts", args.broadcastId),
    args.workspaceId,
    "Broadcast",
  );
  const { user } = await requireEditorRole(ctx, broadcast.workspaceId);
  await assertNotSuspended(ctx, broadcast.workspaceId);

  if (broadcast.roiSavedToBrainAt) {
    return { alreadySaved: true, savedAt: broadcast.roiSavedToBrainAt };
  }

  const [pipelines, settings, contacts] = await Promise.all([
    ctx.db
      .query("crmPipelines")
      .withIndex("by_workspace", (q) =>
        q.eq("workspaceId", broadcast.workspaceId),
      )
      .take(20),
    ctx.db
      .query("crmSettings")
      .withIndex("by_workspace", (q) =>
        q.eq("workspaceId", broadcast.workspaceId),
      )
      .unique(),
    ctx.db
      .query("crmContacts")
      .withIndex("by_workspace", (q) =>
        q.eq("workspaceId", broadcast.workspaceId),
      )
      .take(1000),
  ]);

  const wonStageIds = collectWonStageIds(pipelines);
  const currency = settings?.defaultCurrency ?? DEFAULT_CURRENCY;
  const contactById = new Map(contacts.map((c) => [String(c._id), c]));
  const roi = await computeBroadcastRoi(
    ctx,
    broadcast,
    contactById,
    contacts,
    wonStageIds,
    currency,
  );

  const nowIso = new Date().toISOString();
  const formattedRevenue = `${roi.currency} ${Math.round(roi.wonRevenue).toLocaleString("en-US")}`;
  const text = `Broadcast "${broadcast.name}": sent to ${broadcast.sentCount} contact${broadcast.sentCount === 1 ? "" : "s"}, ${roi.repliedCount} replied (${roi.replyRatePct}%), ${roi.progressedCount} progressed in pipeline, ${roi.wonDealsCount} won deal${roi.wonDealsCount === 1 ? "" : "s"} (${formattedRevenue}).`;

  await ctx.db.insert("companyMemories", {
    workspaceId: broadcast.workspaceId,
    text,
    kind: "decision",
    status: "active",
    accessScope: "org",
    sourceRoomName: "WhatsApp Broadcasts",
    approvedBy: user._id,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await ctx.db.patch("crmBroadcasts", broadcast._id, {
    roiSavedToBrainAt: nowIso,
    updatedAt: nowIso,
  });

  return { alreadySaved: false, savedAt: nowIso };
}

export async function createBroadcastHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    name: string;
    channelId?: Id<"whatsappChannels">;
    templateId?: Id<"crmTemplates">;
    messageTemplate: string;
    targetStageId?: string;
    targetTag?: string;
    intervalSeconds?: number;
    randomJitter?: boolean;
    followUpSteps?: Array<{
      id: string;
      delayHours: number;
      messageTemplate: string;
    }>;
  },
) {
  const { user } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const name = cleanText(args.name, "Broadcast name", { min: 1, max: 100 });
  const messageTemplate = cleanText(
    args.messageTemplate,
    "Message template",
    { min: 1, max: 2000 },
  );

  if (args.channelId) {
    assertSameWorkspace(
      await ctx.db.get("whatsappChannels", args.channelId),
      args.workspaceId,
      "WhatsApp channel",
    );
  }
  if (args.templateId) {
    assertSameWorkspace(
      await ctx.db.get("crmTemplates", args.templateId),
      args.workspaceId,
      "Template",
    );
  }

  const existingSettings = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .unique();
  const quota = await resolveBroadcastDayAndQuota(
    ctx,
    args.workspaceId,
    existingSettings,
    args.channelId,
  );

  const contacts = await ctx.db
    .query("crmContacts")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .take(500);

  const normalizedTag = cleanOptionalText(args.targetTag, "Target tag", 40);
  const targetStageId = cleanOptionalText(
    args.targetStageId,
    "Target stage",
    80,
  );

  const matchedContacts = contacts.filter((c) => {
    if (!c.phone) return false;
    if (targetStageId && c.stageId !== targetStageId) return false;
    if (
      normalizedTag &&
      !c.tags.some((t) => t.toLowerCase() === normalizedTag.toLowerCase())
    ) {
      return false;
    }
    return true;
  });
  const recipients = matchedContacts.filter((c) => !c.optedOut);
  const excludedOptOutCount = matchedContacts.length - recipients.length;

  if (
    recipients.length > 0 &&
    quota.broadcastDailyLimitEnabled &&
    quota.broadcastRemainingToday !== null &&
    quota.broadcastRemainingToday <= 0
  ) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Daily WhatsApp broadcast limit reached (${quota.broadcastDailyLimit}/${quota.broadcastDailyLimit} sent today). Raise the limit in CRM Settings or try again tomorrow.`,
    });
  }

  const effectiveRecipientCount =
    quota.broadcastDailyLimitEnabled && quota.broadcastRemainingToday !== null
      ? Math.min(recipients.length, quota.broadcastRemainingToday)
      : recipients.length;

  const intervalSeconds = clampInt(
    args.intervalSeconds,
    1,
    300,
    quota.broadcastIntervalSeconds,
  );
  const randomJitter = args.randomJitter ?? quota.broadcastJitterEnabled;
  const followUpSteps = (args.followUpSteps ?? [])
    .slice(0, 5)
    .map((s, idx) => ({
      id: cleanOptionalText(s.id, "Step ID", 60) ?? `step_${idx + 1}`,
      delayHours: clampInt(s.delayHours, 1, 720, 24),
      messageTemplate: cleanText(s.messageTemplate, "Follow-up message", {
        min: 1,
        max: 2000,
      }),
    }));

  const nowIso = new Date().toISOString();
  return await ctx.db.insert("crmBroadcasts", {
    workspaceId: args.workspaceId,
    name,
    channelId: args.channelId,
    ...(args.templateId ? { templateId: args.templateId } : {}),
    messageTemplate,
    targetStageId,
    targetTag: normalizedTag,
    recipientCount: effectiveRecipientCount,
    ...(excludedOptOutCount > 0 ? { excludedOptOutCount } : {}),
    sentCount: 0,
    failedCount: 0,
    status: "draft",
    intervalSeconds,
    randomJitter,
    ...(followUpSteps.length > 0 ? { followUpSteps } : {}),
    createdBy: user._id,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

export async function reserveBroadcastMessageSlotHandler(
  ctx: MutationCtx,
  args: {
    broadcastId: Id<"crmBroadcasts">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const broadcast = assertSameWorkspace(
    await ctx.db.get("crmBroadcasts", args.broadcastId),
    args.workspaceId,
    "Broadcast",
  );
  await requireEditorRole(ctx, broadcast.workspaceId);
  await assertNotSuspended(ctx, broadcast.workspaceId);

  if (
    broadcast.status === "completed" ||
    broadcast.status === "failed" ||
    broadcast.status === "stopped"
  ) {
    return {
      allowed: false as const,
      reason: `Broadcast is already ${broadcast.status}.`,
      sentToday: 0,
      dailyLimit: 0,
      remainingToday: 0,
    };
  }

  const { settings } = await ensureWorkspaceDefaults(
    ctx,
    broadcast.workspaceId,
  );
  const quota = await resolveBroadcastDayAndQuota(
    ctx,
    broadcast.workspaceId,
    settings,
    broadcast.channelId,
  );
  const nowIso = new Date().toISOString();

  if (
    quota.broadcastDailyLimitEnabled &&
    quota.broadcastDailySentCount >= quota.broadcastDailyLimit
  ) {
    return {
      allowed: false as const,
      reason: `Daily limit reached (${quota.broadcastDailyLimit}/${quota.broadcastDailyLimit} sent today).`,
      sentToday: quota.broadcastDailySentCount,
      dailyLimit: quota.broadcastDailyLimit,
      remainingToday: 0,
    };
  }

  const nextSentCount = quota.broadcastDailySentCount + 1;
  await ctx.db.patch("crmSettings", settings._id, {
    broadcastSentDay: quota.today,
    broadcastDailySentCount: nextSentCount,
    updatedAt: nowIso,
  });

  if (broadcast.status === "draft") {
    await ctx.db.patch("crmBroadcasts", broadcast._id, {
      status: "sending",
      updatedAt: nowIso,
    });
  }

  return {
    allowed: true as const,
    sentToday: nextSentCount,
    dailyLimit: quota.broadcastDailyLimit,
    remainingToday: quota.broadcastDailyLimitEnabled
      ? Math.max(0, quota.broadcastDailyLimit - nextSentCount)
      : null,
  };
}

export async function recordBroadcastStepResultHandler(
  ctx: MutationCtx,
  args: {
    broadcastId: Id<"crmBroadcasts">;
    workspaceId?: Id<"workspaces">;
    delivered: boolean;
    contactId?: Id<"crmContacts">;
  },
) {
  const broadcast = assertSameWorkspace(
    await ctx.db.get("crmBroadcasts", args.broadcastId),
    args.workspaceId,
    "Broadcast",
  );
  await requireEditorRole(ctx, broadcast.workspaceId);
  await assertNotSuspended(ctx, broadcast.workspaceId);

  const nowIso = new Date().toISOString();
  if (args.delivered) {
    await ctx.db.patch("crmBroadcasts", broadcast._id, {
      sentCount: broadcast.sentCount + 1,
      updatedAt: nowIso,
    });

    if (args.contactId) {
      const contact = await ctx.db.get("crmContacts", args.contactId);
      if (
        contact &&
        contact.workspaceId === broadcast.workspaceId &&
        !contact.optedOut
      ) {
        await ctx.db.patch("crmContacts", contact._id, {
          lastBroadcastId: broadcast._id,
          lastBroadcastName: broadcast.name,
          updatedAt: nowIso,
        });

        const firstStep = broadcast.followUpSteps?.[0];
        if (firstStep && contact.phone) {
          const nextRunAt = new Date(
            Date.now() + firstStep.delayHours * 3600_000,
          ).toISOString();
          await ctx.db.insert("crmSequenceEnrollments", {
            workspaceId: broadcast.workspaceId,
            broadcastId: broadcast._id,
            contactId: contact._id,
            ...(broadcast.channelId ? { channelId: broadcast.channelId } : {}),
            phone: contact.phone,
            nextStepIndex: 0,
            nextRunAt,
            status: "active",
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }
    }
    return null;
  }

  await ctx.db.patch("crmBroadcasts", broadcast._id, {
    failedCount: broadcast.failedCount + 1,
    updatedAt: nowIso,
  });

  // Refund the reserved daily slot when the WhatsApp gateway did not deliver.
  const settings = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) =>
      q.eq("workspaceId", broadcast.workspaceId),
    )
    .unique();
  if (settings) {
    const quota = await resolveBroadcastDayAndQuota(
      ctx,
      broadcast.workspaceId,
      settings,
      broadcast.channelId,
    );
    if (quota.broadcastDailySentCount > 0) {
      await ctx.db.patch("crmSettings", settings._id, {
        broadcastSentDay: quota.today,
        broadcastDailySentCount: quota.broadcastDailySentCount - 1,
        updatedAt: nowIso,
      });
    }
  }
  return null;
}

export async function completeBroadcastHandler(
  ctx: MutationCtx,
  args: {
    broadcastId: Id<"crmBroadcasts">;
    workspaceId?: Id<"workspaces">;
    sentCount: number;
    failedCount: number;
    status?: "completed" | "stopped" | "failed";
  },
) {
  const broadcast = assertSameWorkspace(
    await ctx.db.get("crmBroadcasts", args.broadcastId),
    args.workspaceId,
    "Broadcast",
  );
  await requireEditorRole(ctx, broadcast.workspaceId);
  await assertNotSuspended(ctx, broadcast.workspaceId);

  const nowIso = new Date().toISOString();
  await ctx.db.patch("crmBroadcasts", broadcast._id, {
    sentCount: Math.max(0, Math.round(args.sentCount)),
    failedCount: Math.max(0, Math.round(args.failedCount)),
    status: args.status ?? "completed",
    completedAt: nowIso,
    updatedAt: nowIso,
  });
  return broadcast._id;
}

export async function deleteBroadcastHandler(
  ctx: MutationCtx,
  args: {
    broadcastId: Id<"crmBroadcasts">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const broadcast = assertSameWorkspace(
    await ctx.db.get("crmBroadcasts", args.broadcastId),
    args.workspaceId,
    "Broadcast",
  );
  await requireEditorRole(ctx, broadcast.workspaceId);
  await assertNotSuspended(ctx, broadcast.workspaceId);

  if (broadcast.status === "sending" || broadcast.status === "queued") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Pause or stop this broadcast before deleting it.",
    });
  }

  for (let i = 0; i < MAX_DELETE_RECIPIENT_BATCHES; i += 1) {
    const batch = await ctx.db
      .query("crmBroadcastRecipients")
      .withIndex("by_broadcast", (q) => q.eq("broadcastId", broadcast._id))
      .take(MAX_BROADCAST_RECIPIENTS);
    if (batch.length === 0) break;
    await Promise.all(
      batch.map((r) => ctx.db.delete("crmBroadcastRecipients", r._id)),
    );
    if (batch.length < MAX_BROADCAST_RECIPIENTS) {
      break;
    }
  }

  await ctx.db.delete("crmBroadcasts", broadcast._id);
  return null;
}

export async function listTemplatesHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  const items = await ctx.db
    .query("crmTemplates")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .take(200);
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function upsertTemplateHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    templateId?: Id<"crmTemplates">;
    channelId?: Id<"whatsappChannels">;
    name: string;
    category: "marketing" | "utility" | "service";
    language?: string;
    body: string;
    status?: "draft" | "approved" | "synced";
  },
) {
  const { user } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const name = cleanText(args.name, "Template name", { min: 1, max: 80 });
  const body = cleanText(args.body, "Template body", { min: 1, max: 2000 });
  const language =
    cleanOptionalText(args.language, "Language", 16)?.toLowerCase() ?? "en";
  const variables = extractTemplateVariables(body);
  const nowIso = new Date().toISOString();

  if (args.channelId) {
    assertSameWorkspace(
      await ctx.db.get("whatsappChannels", args.channelId),
      args.workspaceId,
      "WhatsApp channel",
    );
  }

  if (args.templateId) {
    const existing = assertSameWorkspace(
      await ctx.db.get("crmTemplates", args.templateId),
      args.workspaceId,
      "Template",
    );
    await ctx.db.patch("crmTemplates", existing._id, {
      channelId: args.channelId,
      name,
      category: args.category,
      language,
      body,
      variables,
      status: args.status ?? existing.status,
      updatedAt: nowIso,
    });
    return existing._id;
  }

  return await ctx.db.insert("crmTemplates", {
    workspaceId: args.workspaceId,
    ...(args.channelId ? { channelId: args.channelId } : {}),
    name,
    category: args.category,
    language,
    body,
    variables,
    status: args.status ?? "approved",
    createdBy: user._id,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

export async function deleteTemplateHandler(
  ctx: MutationCtx,
  args: {
    templateId: Id<"crmTemplates">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const existing = assertSameWorkspace(
    await ctx.db.get("crmTemplates", args.templateId),
    args.workspaceId,
    "Template",
  );
  await requireEditorRole(ctx, existing.workspaceId);
  await assertNotSuspended(ctx, existing.workspaceId);
  await ctx.db.delete("crmTemplates", existing._id);
  return null;
}

export async function syncTemplatesHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    channelId?: Id<"whatsappChannels">;
  },
) {
  const { user } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const nowIso = new Date().toISOString();
  const existing = await ctx.db
    .query("crmTemplates")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .take(200);

  const existingNames = new Set(existing.map((tpl) => tpl.name.trim().toLowerCase()));
  let seeded = 0;
  let synced = 0;

  for (const tpl of STARTER_TEMPLATES) {
    if (existingNames.has(tpl.name.toLowerCase())) continue;
    await ctx.db.insert("crmTemplates", {
      workspaceId: args.workspaceId,
      ...(args.channelId ? { channelId: args.channelId } : {}),
      name: tpl.name,
      category: tpl.category,
      language: tpl.language,
      body: tpl.body,
      variables: extractTemplateVariables(tpl.body),
      status: "draft",
      createdBy: user._id,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    seeded += 1;
  }

  if (seeded === 0) {
    synced = existing.length;
  }

  return { seeded, synced, syncedAt: nowIso };
}

type MetaTemplateSyncStatus =
  | "APPROVED"
  | "PENDING"
  | "REJECTED"
  | "PAUSED"
  | "DISABLED";

function normalizeMetaTemplateStatus(raw: string): MetaTemplateSyncStatus {
  const upper = raw.trim().toUpperCase();
  switch (upper) {
    case "APPROVED":
      return "APPROVED";
    case "REJECTED":
      return "REJECTED";
    case "PAUSED":
      return "PAUSED";
    case "DISABLED":
    case "DELETED":
    case "LIMIT_EXCEEDED":
      return "DISABLED";
    default:
      return "PENDING";
  }
}

function normalizeMetaTemplateCategory(
  raw: string,
): "marketing" | "utility" | "service" {
  const upper = raw.trim().toUpperCase();
  if (upper === "MARKETING") return "marketing";
  if (upper === "UTILITY" || upper === "AUTHENTICATION") return "utility";
  return "service";
}

export async function upsertSyncedMetaTemplatesInternalHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    channelId?: Id<"whatsappChannels">;
    templates: Array<{
      id: string;
      name: string;
      status: string;
      category: string;
      language: string;
      body: string;
      rejectionReason?: string;
    }>;
  },
) {
  const ws = await ctx.db.get("workspaces", args.workspaceId);
  if (!ws || ws.deletedAt || ws.suspendedAt) {
    return { syncedCount: 0, approvedCount: 0, syncedAt: new Date().toISOString() };
  }

  const nowIso = new Date().toISOString();
  const existing = await ctx.db
    .query("crmTemplates")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .take(500);

  const byKey = new Map(
    existing.map((tpl) => [
      `${tpl.name.trim().toLowerCase()}::${tpl.language.trim().toLowerCase()}`,
      tpl,
    ]),
  );
  const byMetaId = new Map(
    existing
      .filter((tpl) => Boolean(tpl.metaTemplateId))
      .map((tpl) => [tpl.metaTemplateId!, tpl]),
  );

  let syncedCount = 0;
  let approvedCount = 0;

  for (const rawTpl of args.templates) {
    const name = rawTpl.name.trim().slice(0, 80);
    if (!name) continue;
    const language = (rawTpl.language.trim() || "en").toLowerCase().slice(0, 16);
    const body = rawTpl.body.trim().slice(0, 2000) || "(No body text)";
    const variables = extractTemplateVariables(body);
    const category = normalizeMetaTemplateCategory(rawTpl.category);
    const metaStatus = normalizeMetaTemplateStatus(rawTpl.status);
    const status = metaStatus === "APPROVED" ? ("synced" as const) : ("draft" as const);
    const metaTemplateId = rawTpl.id.trim().slice(0, 120);
    const rejectionReason = rawTpl.rejectionReason?.trim().slice(0, 300) || undefined;

    if (metaStatus === "APPROVED") {
      approvedCount += 1;
    }

    const key = `${name.toLowerCase()}::${language}`;
    const matched = byKey.get(key) ?? byMetaId.get(metaTemplateId);

    if (matched) {
      await ctx.db.patch("crmTemplates", matched._id, {
        ...(args.channelId ? { channelId: args.channelId } : {}),
        name,
        language,
        category,
        body,
        variables,
        status,
        externalTemplateId: metaTemplateId,
        metaTemplateId,
        metaStatus,
        rejectionReason,
        lastSyncedAt: nowIso,
        updatedAt: nowIso,
      });
    } else {
      const insertedId = await ctx.db.insert("crmTemplates", {
        workspaceId: args.workspaceId,
        ...(args.channelId ? { channelId: args.channelId } : {}),
        name,
        category,
        language,
        body,
        variables,
        status,
        externalTemplateId: metaTemplateId,
        metaTemplateId,
        metaStatus,
        ...(rejectionReason ? { rejectionReason } : {}),
        lastSyncedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      const inserted = await ctx.db.get("crmTemplates", insertedId);
      if (inserted) {
        byKey.set(key, inserted);
        byMetaId.set(metaTemplateId, inserted);
      }
    }
    syncedCount += 1;
  }

  return { syncedCount, approvedCount, syncedAt: nowIso };
}

export async function listSequenceEnrollmentsHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  return await ctx.db
    .query("crmSequenceEnrollments")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .take(500);
}

export async function processDueSequenceStepsHandler(ctx: MutationCtx) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const due = await ctx.db
    .query("crmSequenceEnrollments")
    .withIndex("by_status_and_next_run", (q) =>
      q.eq("status", "active").lte("nextRunAt", nowIso),
    )
    .take(50);

  let processed = 0;
  let queued = 0;
  const uniqueWsIds = [...new Set(due.map((e) => e.workspaceId))];
  const uniqueContactIds = [...new Set(due.map((e) => e.contactId))];
  const uniqueBroadcastIds = [...new Set(due.map((e) => e.broadcastId))];
  const [workspaces, contacts, broadcasts] = await Promise.all([
    Promise.all(uniqueWsIds.map((id) => ctx.db.get("workspaces", id))),
    Promise.all(uniqueContactIds.map((id) => ctx.db.get("crmContacts", id))),
    Promise.all(uniqueBroadcastIds.map((id) => ctx.db.get("crmBroadcasts", id))),
  ]);
  const activeWorkspaceMap = new Map(
    uniqueWsIds.map((id, i) => {
      const ws = workspaces[i];
      return [id, Boolean(ws && !ws.deletedAt && !ws.suspendedAt)] as const;
    }),
  );
  const contactMap = new Map(uniqueContactIds.map((id, i) => [id, contacts[i]] as const));
  const broadcastMap = new Map(uniqueBroadcastIds.map((id, i) => [id, broadcasts[i]] as const));

  for (const enr of due) {
    if (!activeWorkspaceMap.get(enr.workspaceId)) continue;

    processed += 1;
    const contact = contactMap.get(enr.contactId);
    if (!contact || contact.optedOut || !contact.phone) {
      await ctx.db.patch("crmSequenceEnrollments", enr._id, {
        status: contact?.optedOut ? "opted_out" : "cancelled",
        updatedAt: nowIso,
      });
      continue;
    }

    const broadcast = broadcastMap.get(enr.broadcastId);
    const step = broadcast?.followUpSteps?.[enr.nextStepIndex];
    if (!broadcast || !step) {
      await ctx.db.patch("crmSequenceEnrollments", enr._id, {
        status: "completed",
        updatedAt: nowIso,
      });
      continue;
    }

    const rendered = renderBroadcastTemplate(step.messageTemplate, contact);

    await ctx.db.insert("crmWhatsappOutbox", {
      workspaceId: enr.workspaceId,
      ...(enr.channelId ?? broadcast.channelId
        ? { channelId: enr.channelId ?? broadcast.channelId }
        : {}),
      phone: contact.phone,
      text: rendered,
      kind: "sequence_followup",
      status: "pending",
      createdAt: nowIso,
    });
    queued += 1;

    const nextIndex = enr.nextStepIndex + 1;
    const nextStep = broadcast.followUpSteps?.[nextIndex];
    if (nextStep) {
      await ctx.db.patch("crmSequenceEnrollments", enr._id, {
        nextStepIndex: nextIndex,
        nextRunAt: new Date(nowMs + nextStep.delayHours * 3600_000).toISOString(),
        updatedAt: nowIso,
      });
    } else {
      await ctx.db.patch("crmSequenceEnrollments", enr._id, {
        nextStepIndex: nextIndex,
        status: "completed",
        updatedAt: nowIso,
      });
    }
  }

  return { processed, queued };
}
