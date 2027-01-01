import { ConvexError } from "convex/values";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import {
  requireAdminRole,
  requireEditorRole,
  requireMember,
} from "../auth";
import { assertNotSuspended } from "../billing";
import { cleanText } from "../validation";
import { utcDayString } from "../whatsapp_rules";
import {
  DEFAULT_CAMPAIGN_TRIGGER_KEYWORDS,
} from "./campaign_capture_rules";
import {
  assertSameWorkspace,
  clampInt,
  cleanAlertNumbers,
  cleanContactFieldDefinitions,
  cleanKeywords,
  cleanOptionalText,
  DEFAULT_BROADCAST_DAILY_LIMIT,
  DEFAULT_BROADCAST_DAILY_LIMIT_ENABLED,
  DEFAULT_BROADCAST_INTERVAL_SECONDS,
  DEFAULT_BROADCAST_JITTER_ENABLED,
  DEFAULT_BROADCAST_TIMEZONE_OFFSET_MINUTES,
  DEFAULT_CURRENCY,
  DEFAULT_DEVICE_ALERT_COOLDOWN_MINUTES,
  DEFAULT_DEVICE_ALERT_WAIT_SECONDS,
  DEFAULT_ESCALATION_KEYWORDS,
  DEFAULT_STAGES,
  type ContactFieldDefinition,
} from "./shared";

export async function resolveBroadcastDayAndQuota(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  settings: Doc<"crmSettings"> | null,
  channelId?: Id<"whatsappChannels">,
  nowMs = Date.now(),
) {
  let tzOffset = DEFAULT_BROADCAST_TIMEZONE_OFFSET_MINUTES;
  if (channelId) {
    const channel = await ctx.db.get("whatsappChannels", channelId);
    if (channel && channel.workspaceId === workspaceId) {
      tzOffset = channel.timezoneOffsetMinutes;
    }
  } else {
    const channels = await ctx.db
      .query("whatsappChannels")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .take(5);
    const primary =
      channels.find((c) => (c.scope ?? "workspace") === "workspace") ??
      channels[0];
    if (primary) {
      tzOffset = primary.timezoneOffsetMinutes;
    }
  }

  const today = utcDayString(nowMs, tzOffset);
  const broadcastIntervalSeconds = clampInt(
    settings?.broadcastIntervalSeconds,
    1,
    300,
    DEFAULT_BROADCAST_INTERVAL_SECONDS,
  );
  const broadcastJitterEnabled =
    settings?.broadcastJitterEnabled ?? DEFAULT_BROADCAST_JITTER_ENABLED;
  const broadcastDailyLimitEnabled =
    settings?.broadcastDailyLimitEnabled ?? DEFAULT_BROADCAST_DAILY_LIMIT_ENABLED;
  const broadcastDailyLimit = clampInt(
    settings?.broadcastDailyLimit,
    1,
    5000,
    DEFAULT_BROADCAST_DAILY_LIMIT,
  );
  const broadcastDailySentCount =
    settings?.broadcastSentDay === today
      ? Math.max(0, Math.round(settings.broadcastDailySentCount ?? 0))
      : 0;
  const broadcastRemainingToday = broadcastDailyLimitEnabled
    ? Math.max(0, broadcastDailyLimit - broadcastDailySentCount)
    : null;

  return {
    today,
    broadcastIntervalSeconds,
    broadcastJitterEnabled,
    broadcastDailyLimitEnabled,
    broadcastDailyLimit,
    broadcastDailySentCount,
    broadcastRemainingToday,
  };
}

export async function resolveContactPipeline(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  pipelineId?: Id<"crmPipelines">,
): Promise<Doc<"crmPipelines"> | null> {
  if (pipelineId) {
    const pipeline = await ctx.db.get("crmPipelines", pipelineId);
    return assertSameWorkspace(pipeline, workspaceId, "Pipeline");
  }
  const pipelines = await ctx.db
    .query("crmPipelines")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(20);
  return pipelines.find((p) => p.isDefault) ?? pipelines[0] ?? null;
}

export async function ensureWorkspaceDefaults(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
): Promise<{
  pipeline: Doc<"crmPipelines">;
  settings: Doc<"crmSettings">;
}> {
  const nowIso = new Date().toISOString();
  const existingPipelines = await ctx.db
    .query("crmPipelines")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(20);

  let pipeline =
    existingPipelines.find((p) => p.isDefault) ?? existingPipelines[0] ?? null;

  if (!pipeline) {
    const pipelineId = await ctx.db.insert("crmPipelines", {
      workspaceId,
      name: "Sales Pipeline",
      stages: DEFAULT_STAGES,
      isDefault: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    pipeline = (await ctx.db.get("crmPipelines", pipelineId))!;
  }

  let settings = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .unique();

  if (!settings) {
    const settingsId = await ctx.db.insert("crmSettings", {
      workspaceId,
      escalationKeywords: DEFAULT_ESCALATION_KEYWORDS,
      campaignCaptureEnabled: true,
      campaignTriggerKeywords: [...DEFAULT_CAMPAIGN_TRIGGER_KEYWORDS],
      autoCreateContacts: true,
      defaultCurrency: DEFAULT_CURRENCY,
      updatedAt: nowIso,
    });
    settings = (await ctx.db.get("crmSettings", settingsId))!;
  }

  return { pipeline, settings };
}

export async function ensureDefaultsHandler(
  ctx: MutationCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  const { pipeline, settings } = await ensureWorkspaceDefaults(
    ctx,
    args.workspaceId,
  );
  return { pipelineId: pipeline._id, settingsId: settings._id };
}

export async function listPipelinesHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  const pipelines = await ctx.db
    .query("crmPipelines")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .take(50);
  return pipelines.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

export async function upsertPipelineHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    pipelineId?: Id<"crmPipelines">;
    name: string;
    stages: Array<{ id: string; name: string; color: string; order: number }>;
    isDefault?: boolean;
  },
) {
  await requireAdminRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const name = cleanText(args.name, "Pipeline name", { min: 1, max: 80 });
  if (args.stages.length === 0 || args.stages.length > 20) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "A pipeline must have between 1 and 20 stages",
    });
  }

  const seenStageIds = new Set<string>();
  const stages = args.stages.map((s, idx) => {
    const id = cleanText(s.id, "Stage ID", { min: 1, max: 40 });
    if (seenStageIds.has(id)) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: `Duplicate stage ID: ${id}`,
      });
    }
    seenStageIds.add(id);
    return {
      id,
      name: cleanText(s.name, "Stage name", { min: 1, max: 60 }),
      color: cleanText(s.color, "Stage color", { min: 1, max: 30 }),
      order: Number.isFinite(s.order) ? s.order : idx,
    };
  });

  const nowIso = new Date().toISOString();
  const isDefault = Boolean(args.isDefault);

  if (isDefault) {
    const existing = await ctx.db
      .query("crmPipelines")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .take(50);
    await Promise.all(
      existing
        .filter((p) => p.isDefault && p._id !== args.pipelineId)
        .map((p) =>
          ctx.db.patch("crmPipelines", p._id, {
            isDefault: false,
            updatedAt: nowIso,
          }),
        ),
    );
  }

  if (args.pipelineId) {
    const existing = assertSameWorkspace(
      await ctx.db.get("crmPipelines", args.pipelineId),
      args.workspaceId,
      "Pipeline",
    );
    await ctx.db.patch("crmPipelines", existing._id, {
      name,
      stages,
      isDefault: args.isDefault ?? existing.isDefault,
      updatedAt: nowIso,
    });
    return existing._id;
  }

  return await ctx.db.insert("crmPipelines", {
    workspaceId: args.workspaceId,
    name,
    stages,
    isDefault,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

export async function listTasksHandler(
  ctx: QueryCtx,
  args: {
    workspaceId: Id<"workspaces">;
    contactId?: Id<"crmContacts">;
    includeCompleted?: boolean;
  },
) {
  await requireMember(ctx, args.workspaceId);

  let tasks: Doc<"crmTasks">[];
  if (args.contactId) {
    assertSameWorkspace(
      await ctx.db.get("crmContacts", args.contactId),
      args.workspaceId,
      "Contact",
    );
    tasks = await ctx.db
      .query("crmTasks")
      .withIndex("by_contact", (q) => q.eq("contactId", args.contactId))
      .take(200);
  } else {
    tasks = await ctx.db
      .query("crmTasks")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .take(300);
  }

  if (args.includeCompleted === false) {
    tasks = tasks.filter((t) => !t.completed);
  }

  return tasks.sort((a, b) => {
    if (a.completed !== b.completed) return Number(a.completed) - Number(b.completed);
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export async function createTaskHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    contactId?: Id<"crmContacts">;
    title: string;
    description?: string;
    dueAt?: string;
    assignedTo?: Id<"users">;
  },
) {
  const { user } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  if (args.contactId) {
    assertSameWorkspace(
      await ctx.db.get("crmContacts", args.contactId),
      args.workspaceId,
      "Contact",
    );
  }

  const nowIso = new Date().toISOString();
  return await ctx.db.insert("crmTasks", {
    workspaceId: args.workspaceId,
    contactId: args.contactId,
    title: cleanText(args.title, "Task title", { min: 1, max: 200 }),
    description: cleanOptionalText(args.description, "Description", 4000),
    dueAt: cleanOptionalText(args.dueAt, "Due date", 60),
    completed: false,
    assignedTo: args.assignedTo,
    createdBy: user._id,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

export async function toggleTaskHandler(
  ctx: MutationCtx,
  args: {
    taskId: Id<"crmTasks">;
    completed?: boolean;
    workspaceId?: Id<"workspaces">;
  },
) {
  const task = assertSameWorkspace(
    await ctx.db.get("crmTasks", args.taskId),
    args.workspaceId,
    "Task",
  );
  await requireEditorRole(ctx, task.workspaceId);
  await assertNotSuspended(ctx, task.workspaceId);

  const nextCompleted = args.completed ?? !task.completed;
  const nowIso = new Date().toISOString();
  await ctx.db.patch("crmTasks", task._id, {
    completed: nextCompleted,
    completedAt: nextCompleted ? nowIso : undefined,
    updatedAt: nowIso,
  });
  return task._id;
}

export async function deleteTaskHandler(
  ctx: MutationCtx,
  args: {
    taskId: Id<"crmTasks">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const task = assertSameWorkspace(
    await ctx.db.get("crmTasks", args.taskId),
    args.workspaceId,
    "Task",
  );
  await requireEditorRole(ctx, task.workspaceId);
  await assertNotSuspended(ctx, task.workspaceId);
  await ctx.db.delete("crmTasks", task._id);
  return null;
}

export async function getSettingsHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  const existing = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .unique();
  const broadcastQuota = await resolveBroadcastDayAndQuota(
    ctx,
    args.workspaceId,
    existing,
  );

  if (!existing) {
    return {
      workspaceId: args.workspaceId,
      escalationKeywords: DEFAULT_ESCALATION_KEYWORDS,
      campaignCaptureEnabled: true,
      campaignTriggerKeywords: [...DEFAULT_CAMPAIGN_TRIGGER_KEYWORDS],
      autoCreateContacts: true,
      defaultCurrency: DEFAULT_CURRENCY,
      deviceAlertEnabled: false,
      deviceAlertNumbers: [] as string[],
      deviceAlertWaitSeconds: DEFAULT_DEVICE_ALERT_WAIT_SECONDS,
      deviceAlertCooldownMinutes: DEFAULT_DEVICE_ALERT_COOLDOWN_MINUTES,
      lastDeviceAlertAt: undefined,
      broadcastIntervalSeconds: broadcastQuota.broadcastIntervalSeconds,
      broadcastJitterEnabled: broadcastQuota.broadcastJitterEnabled,
      broadcastDailyLimitEnabled: broadcastQuota.broadcastDailyLimitEnabled,
      broadcastDailyLimit: broadcastQuota.broadcastDailyLimit,
      broadcastDailySentCount: broadcastQuota.broadcastDailySentCount,
      broadcastSentDay: broadcastQuota.today,
      broadcastRemainingToday: broadcastQuota.broadcastRemainingToday,
      restrictSalesToAssigned: false,
      slaReassignMinutes: 0,
      metaPixelId: "",
      ga4MeasurementId: "",
      tiktokPixelId: "",
      webhookUrl: "",
      whatsappReceivingEnabled: true,
      contactFieldDefinitions: [],
      updatedAt: "",
    };
  }
  return {
    ...existing,
    campaignCaptureEnabled: existing.campaignCaptureEnabled ?? true,
    campaignTriggerKeywords:
      existing.campaignTriggerKeywords ?? [...DEFAULT_CAMPAIGN_TRIGGER_KEYWORDS],
    deviceAlertEnabled: existing.deviceAlertEnabled ?? false,
    deviceAlertNumbers: existing.deviceAlertNumbers ?? [],
    deviceAlertWaitSeconds:
      existing.deviceAlertWaitSeconds ?? DEFAULT_DEVICE_ALERT_WAIT_SECONDS,
    deviceAlertCooldownMinutes:
      existing.deviceAlertCooldownMinutes ??
      DEFAULT_DEVICE_ALERT_COOLDOWN_MINUTES,
    broadcastIntervalSeconds: broadcastQuota.broadcastIntervalSeconds,
    broadcastJitterEnabled: broadcastQuota.broadcastJitterEnabled,
    broadcastDailyLimitEnabled: broadcastQuota.broadcastDailyLimitEnabled,
    broadcastDailyLimit: broadcastQuota.broadcastDailyLimit,
    broadcastDailySentCount: broadcastQuota.broadcastDailySentCount,
    broadcastSentDay: broadcastQuota.today,
    broadcastRemainingToday: broadcastQuota.broadcastRemainingToday,
    restrictSalesToAssigned: existing.restrictSalesToAssigned ?? false,
    slaReassignMinutes: existing.slaReassignMinutes ?? 0,
    metaPixelId: existing.metaPixelId ?? "",
    ga4MeasurementId: existing.ga4MeasurementId ?? "",
    tiktokPixelId: existing.tiktokPixelId ?? "",
    webhookUrl: existing.webhookUrl ?? "",
    whatsappReceivingEnabled: existing.whatsappReceivingEnabled ?? true,
    contactFieldDefinitions: existing.contactFieldDefinitions ?? [],
  };
}

export async function getWhatsappReceivingStatusHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  const existing = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .unique();
  return { enabled: existing?.whatsappReceivingEnabled ?? true };
}

export async function setWhatsappReceivingEnabledHandler(
  ctx: MutationCtx,
  args: { workspaceId: Id<"workspaces">; enabled: boolean },
) {
  await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  const { settings } = await ensureWorkspaceDefaults(ctx, args.workspaceId);
  await ctx.db.patch("crmSettings", settings._id, {
    whatsappReceivingEnabled: args.enabled,
    updatedAt: new Date().toISOString(),
  });
  return { enabled: args.enabled };
}

export async function updateSettingsHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    escalationKeywords: string[];
    campaignCaptureEnabled?: boolean;
    campaignTriggerKeywords?: string[];
    autoCreateContacts?: boolean;
    defaultCurrency?: string;
    deviceAlertEnabled?: boolean;
    deviceAlertNumbers?: string[];
    deviceAlertWaitSeconds?: number;
    deviceAlertCooldownMinutes?: number;
    broadcastIntervalSeconds?: number;
    broadcastJitterEnabled?: boolean;
    broadcastDailyLimitEnabled?: boolean;
    broadcastDailyLimit?: number;
    restrictSalesToAssigned?: boolean;
    slaReassignMinutes?: number;
    metaPixelId?: string;
    ga4MeasurementId?: string;
    tiktokPixelId?: string;
    webhookUrl?: string;
  },
) {
  await requireAdminRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const escalationKeywords = cleanKeywords(args.escalationKeywords);
  const nowIso = new Date().toISOString();

  const existing = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .unique();

  const campaignCaptureEnabled =
    args.campaignCaptureEnabled ?? existing?.campaignCaptureEnabled ?? true;
  const campaignTriggerKeywords =
    args.campaignTriggerKeywords !== undefined
      ? cleanKeywords(args.campaignTriggerKeywords).slice(0, 60)
      : (existing?.campaignTriggerKeywords ?? [
          ...DEFAULT_CAMPAIGN_TRIGGER_KEYWORDS,
        ]);

  const autoCreateContacts =
    args.autoCreateContacts ?? existing?.autoCreateContacts ?? true;
  const defaultCurrency =
    args.defaultCurrency !== undefined
      ? cleanText(args.defaultCurrency, "Currency", { min: 1, max: 10 }).toUpperCase()
      : (existing?.defaultCurrency ?? DEFAULT_CURRENCY);

  const deviceAlertEnabled =
    args.deviceAlertEnabled ?? existing?.deviceAlertEnabled ?? false;
  const deviceAlertNumbers =
    args.deviceAlertNumbers !== undefined
      ? cleanAlertNumbers(args.deviceAlertNumbers)
      : (existing?.deviceAlertNumbers ?? []);
  const deviceAlertWaitSeconds = clampInt(
    args.deviceAlertWaitSeconds,
    30,
    3600,
    existing?.deviceAlertWaitSeconds ?? DEFAULT_DEVICE_ALERT_WAIT_SECONDS,
  );
  const deviceAlertCooldownMinutes = clampInt(
    args.deviceAlertCooldownMinutes,
    5,
    1440,
    existing?.deviceAlertCooldownMinutes ??
      DEFAULT_DEVICE_ALERT_COOLDOWN_MINUTES,
  );
  const broadcastIntervalSeconds = clampInt(
    args.broadcastIntervalSeconds,
    1,
    300,
    existing?.broadcastIntervalSeconds ?? DEFAULT_BROADCAST_INTERVAL_SECONDS,
  );
  const broadcastJitterEnabled =
    args.broadcastJitterEnabled ??
    existing?.broadcastJitterEnabled ??
    DEFAULT_BROADCAST_JITTER_ENABLED;
  const broadcastDailyLimitEnabled =
    args.broadcastDailyLimitEnabled ??
    existing?.broadcastDailyLimitEnabled ??
    DEFAULT_BROADCAST_DAILY_LIMIT_ENABLED;
  const broadcastDailyLimit = clampInt(
    args.broadcastDailyLimit,
    1,
    5000,
    existing?.broadcastDailyLimit ?? DEFAULT_BROADCAST_DAILY_LIMIT,
  );
  const restrictSalesToAssigned =
    args.restrictSalesToAssigned ?? existing?.restrictSalesToAssigned ?? false;
  const slaReassignMinutes =
    args.slaReassignMinutes !== undefined
      ? clampInt(args.slaReassignMinutes, 0, 1440, 0)
      : (existing?.slaReassignMinutes ?? 0);
  const metaPixelId =
    args.metaPixelId !== undefined
      ? args.metaPixelId.trim().slice(0, 64)
      : (existing?.metaPixelId ?? "");
  const ga4MeasurementId =
    args.ga4MeasurementId !== undefined
      ? args.ga4MeasurementId.trim().slice(0, 64)
      : (existing?.ga4MeasurementId ?? "");
  const tiktokPixelId =
    args.tiktokPixelId !== undefined
      ? args.tiktokPixelId.trim().slice(0, 64)
      : (existing?.tiktokPixelId ?? "");
  const rawWebhook =
    args.webhookUrl !== undefined
      ? args.webhookUrl.trim().slice(0, 500)
      : (existing?.webhookUrl ?? "");
  if (rawWebhook && !/^https?:\/\/.+/i.test(rawWebhook)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Webhook URL must start with https:// or http://",
    });
  }

  if (existing) {
    await ctx.db.patch("crmSettings", existing._id, {
      escalationKeywords,
      campaignCaptureEnabled,
      campaignTriggerKeywords,
      autoCreateContacts,
      defaultCurrency,
      deviceAlertEnabled,
      deviceAlertNumbers,
      deviceAlertWaitSeconds,
      deviceAlertCooldownMinutes,
      broadcastIntervalSeconds,
      broadcastJitterEnabled,
      broadcastDailyLimitEnabled,
      broadcastDailyLimit,
      restrictSalesToAssigned,
      slaReassignMinutes,
      metaPixelId,
      ga4MeasurementId,
      tiktokPixelId,
      webhookUrl: rawWebhook,
      updatedAt: nowIso,
    });
    return existing._id;
  }

  return await ctx.db.insert("crmSettings", {
    workspaceId: args.workspaceId,
    escalationKeywords,
    campaignCaptureEnabled,
    campaignTriggerKeywords,
    autoCreateContacts,
    defaultCurrency,
    deviceAlertEnabled,
    deviceAlertNumbers,
    deviceAlertWaitSeconds,
    deviceAlertCooldownMinutes,
    broadcastIntervalSeconds,
    broadcastJitterEnabled,
    broadcastDailyLimitEnabled,
    broadcastDailyLimit,
    restrictSalesToAssigned,
    slaReassignMinutes,
    metaPixelId,
    ga4MeasurementId,
    tiktokPixelId,
    webhookUrl: rawWebhook,
    updatedAt: nowIso,
  });
}

export async function saveContactFieldDefinitionsHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    definitions: ContactFieldDefinition[];
  },
) {
  await requireAdminRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  const { settings } = await ensureWorkspaceDefaults(ctx, args.workspaceId);
  const cleaned = cleanContactFieldDefinitions(args.definitions);
  await ctx.db.patch("crmSettings", settings._id, {
    contactFieldDefinitions: cleaned,
    updatedAt: new Date().toISOString(),
  });
  return cleaned;
}

export async function updateTrackingSettingsHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    metaPixelId?: string;
    ga4MeasurementId?: string;
    tiktokPixelId?: string;
    webhookUrl?: string;
  },
) {
  await requireAdminRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const existing = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .unique();
  const metaPixelId = (args.metaPixelId ?? existing?.metaPixelId ?? "").trim().slice(0, 64);
  const ga4MeasurementId = (args.ga4MeasurementId ?? existing?.ga4MeasurementId ?? "").trim().slice(0, 64);
  const tiktokPixelId = (args.tiktokPixelId ?? existing?.tiktokPixelId ?? "").trim().slice(0, 64);
  const rawWebhook = (args.webhookUrl ?? existing?.webhookUrl ?? "").trim().slice(0, 500);
  if (rawWebhook && !/^https?:\/\/.+/i.test(rawWebhook)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Webhook URL must start with https:// or http://",
    });
  }
  const nowIso = new Date().toISOString();

  if (existing) {
    await ctx.db.patch("crmSettings", existing._id, {
      metaPixelId,
      ga4MeasurementId,
      tiktokPixelId,
      webhookUrl: rawWebhook,
      updatedAt: nowIso,
    });
    return existing._id;
  }

  return await ctx.db.insert("crmSettings", {
    workspaceId: args.workspaceId,
    escalationKeywords: DEFAULT_ESCALATION_KEYWORDS,
    autoCreateContacts: true,
    defaultCurrency: DEFAULT_CURRENCY,
    metaPixelId,
    ga4MeasurementId,
    tiktokPixelId,
    webhookUrl: rawWebhook,
    updatedAt: nowIso,
  });
}

export async function getCampaignAttributionStatsHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  const contacts = await ctx.db
    .query("crmContacts")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .take(1000);

  const groups = new Map<
    string,
    {
      key: string;
      utmSource: string;
      utmCampaign: string;
      leads: number;
      wonCount: number;
      pipelineValue: number;
      wonRevenue: number;
    }
  >();

  for (const c of contacts) {
    const noteSrc = c.notes?.match(/UTM Source:\s*([^\n]+)/i)?.[1]?.trim();
    const noteCamp = c.notes?.match(/UTM Campaign:\s*([^\n]+)/i)?.[1]?.trim();
    const src =
      c.utmSource?.trim() ||
      noteSrc ||
      (c.sourceFormName ? `form:${c.sourceFormName}` : c.source);
    const camp = c.utmCampaign?.trim() || noteCamp || "—";
    const key = `${src}::${camp}`;
    const row = groups.get(key) ?? {
      key,
      utmSource: src,
      utmCampaign: camp,
      leads: 0,
      wonCount: 0,
      pipelineValue: 0,
      wonRevenue: 0,
    };
    row.leads += 1;
    const val = c.dealValue ?? 0;
    row.pipelineValue += val;
    if (c.stageId === "won") {
      row.wonCount += 1;
      row.wonRevenue += val;
    }
    groups.set(key, row);
  }

  return Array.from(groups.values())
    .sort((a, b) => b.wonRevenue - a.wonRevenue || b.leads - a.leads)
    .slice(0, 20);
}

export async function listCatalogItemsHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  return await ctx.db
    .query("crmCatalogItems")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .take(200);
}

export async function saveCatalogItemHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    itemId?: Id<"crmCatalogItems">;
    name: string;
    category?: string;
    price: number;
    currency: string;
    depositPercent?: number;
    description?: string;
    brochureUrl?: string;
    active?: boolean;
  },
) {
  await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  const name = cleanText(args.name, "Item name", { min: 1, max: 120 });
  const price = Math.max(0, Math.round(args.price));
  const currency = cleanText(args.currency || "IDR", "Currency", { min: 1, max: 10 }).toUpperCase();
  const depositPercent =
    args.depositPercent !== undefined
      ? Math.min(100, Math.max(0, Math.round(args.depositPercent)))
      : undefined;
  const brochureUrl = args.brochureUrl?.trim().slice(0, 500) || undefined;
  if (brochureUrl && !/^https?:\/\/.+/i.test(brochureUrl)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Brochure URL must start with https:// or http://",
    });
  }
  const nowIso = new Date().toISOString();

  if (args.itemId) {
    const existing = assertSameWorkspace(
      await ctx.db.get("crmCatalogItems", args.itemId),
      args.workspaceId,
      "Catalog item",
    );
    await ctx.db.patch("crmCatalogItems", existing._id, {
      name,
      category: args.category?.trim().slice(0, 60) || undefined,
      price,
      currency,
      depositPercent,
      description: args.description?.trim().slice(0, 1000) || undefined,
      brochureUrl,
      active: args.active ?? existing.active,
      updatedAt: nowIso,
    });
    return existing._id;
  }

  return await ctx.db.insert("crmCatalogItems", {
    workspaceId: args.workspaceId,
    name,
    category: args.category?.trim().slice(0, 60) || undefined,
    price,
    currency,
    depositPercent,
    description: args.description?.trim().slice(0, 1000) || undefined,
    brochureUrl,
    active: args.active ?? true,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

export async function deleteCatalogItemHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    itemId: Id<"crmCatalogItems">;
  },
) {
  const item = assertSameWorkspace(
    await ctx.db.get("crmCatalogItems", args.itemId),
    args.workspaceId,
    "Catalog item",
  );
  await requireEditorRole(ctx, item.workspaceId);
  await assertNotSuspended(ctx, item.workspaceId);
  await ctx.db.delete("crmCatalogItems", item._id);
  return null;
}

export async function updateBroadcastSettingsHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    broadcastIntervalSeconds?: number;
    broadcastJitterEnabled?: boolean;
    broadcastDailyLimitEnabled?: boolean;
    broadcastDailyLimit?: number;
    restrictSalesToAssigned?: boolean;
    slaReassignMinutes?: number;
    metaPixelId?: string;
    ga4MeasurementId?: string;
    tiktokPixelId?: string;
    webhookUrl?: string;
  },
) {
  await requireAdminRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const { settings } = await ensureWorkspaceDefaults(ctx, args.workspaceId);
  const nowIso = new Date().toISOString();

  const broadcastIntervalSeconds = clampInt(
    args.broadcastIntervalSeconds,
    1,
    300,
    settings.broadcastIntervalSeconds ?? DEFAULT_BROADCAST_INTERVAL_SECONDS,
  );
  const broadcastJitterEnabled =
    args.broadcastJitterEnabled ??
    settings.broadcastJitterEnabled ??
    DEFAULT_BROADCAST_JITTER_ENABLED;
  const broadcastDailyLimitEnabled =
    args.broadcastDailyLimitEnabled ??
    settings.broadcastDailyLimitEnabled ??
    DEFAULT_BROADCAST_DAILY_LIMIT_ENABLED;
  const broadcastDailyLimit = clampInt(
    args.broadcastDailyLimit,
    1,
    5000,
    settings.broadcastDailyLimit ?? DEFAULT_BROADCAST_DAILY_LIMIT,
  );

  await ctx.db.patch("crmSettings", settings._id, {
    broadcastIntervalSeconds,
    broadcastJitterEnabled,
    broadcastDailyLimitEnabled,
    broadcastDailyLimit,
    updatedAt: nowIso,
  });
  return settings._id;
}

export async function getDemoStatusHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  const [contacts, conversations, tasks, suggestions, links, forms, broadcasts] =
    await Promise.all([
      ctx.db.query("crmContacts").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).take(200),
      ctx.db.query("crmConversations").withIndex("by_workspace_and_last_message", (q) => q.eq("workspaceId", args.workspaceId)).take(200),
      ctx.db.query("crmTasks").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).take(200),
      ctx.db.query("crmStageSuggestions").withIndex("by_workspace_and_status", (q) => q.eq("workspaceId", args.workspaceId)).take(100),
      ctx.db.query("crmRotatorLinks").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).take(100),
      ctx.db.query("crmLeadForms").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).take(100),
      ctx.db.query("crmBroadcasts").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).take(100),
    ]);

  const counts = {
    contacts: contacts.filter((r) => r.isDemo).length,
    conversations: conversations.filter((r) => r.isDemo).length,
    tasks: tasks.filter((r) => r.isDemo).length,
    stageSuggestions: suggestions.filter((r) => r.isDemo).length,
    rotatorLinks: links.filter((r) => r.isDemo).length,
    leadForms: forms.filter((r) => r.isDemo).length,
    broadcasts: broadcasts.filter((r) => r.isDemo).length,
  };
  const active = Object.values(counts).some((n) => n > 0);
  return { active, counts };
}

export async function getRevenueAttributionSummaryHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  const [contacts, pipelines, settings, broadcasts, broadcastRecipients] =
    await Promise.all([
      ctx.db
        .query("crmContacts")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .take(500),
      ctx.db
        .query("crmPipelines")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .take(20),
      ctx.db
        .query("crmSettings")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .unique(),
      ctx.db
        .query("crmBroadcasts")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .take(100),
      ctx.db
        .query("crmBroadcastRecipients")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .take(2000),
    ]);

  const wonStageIds = new Set<string>(["won"]);
  const roiWonStageIds = new Set<string>(["won"]);
  for (const p of pipelines) {
    for (const s of p.stages) {
      const idLower = s.id.trim().toLowerCase();
      const nameLower = s.name.trim().toLowerCase();
      if (idLower === "won" || nameLower === "won") {
        wonStageIds.add(s.id);
      }
      if (
        idLower === "won" ||
        nameLower === "won" ||
        ((idLower.includes("won") || nameLower.includes("won")) &&
          !idLower.includes("lost") &&
          !nameLower.includes("lost"))
      ) {
        roiWonStageIds.add(s.id);
      }
    }
  }

  type Bucket = {
    sourceType: "form" | "rotator" | "broadcast" | "channel";
    sourceName: string;
    totalDeals: number;
    wonDeals: number;
    wonValue: number;
  };
  const buckets = new Map<string, Bucket>();
  let totalWonDeals = 0;
  let totalWonValue = 0;

  for (const c of contacts) {
    const isWon = wonStageIds.has(c.stageId) || Boolean(c.wonAt);
    const value = typeof c.dealValue === "number" && c.dealValue > 0 ? c.dealValue : 0;

    let sourceType: Bucket["sourceType"] = "channel";
    let sourceName = c.source === "whatsapp" ? "Direct WhatsApp" : c.source;
    if (c.sourceFormName) {
      sourceType = "form";
      sourceName = c.sourceFormName;
    } else if (c.sourceRotatorName) {
      sourceType = "rotator";
      sourceName = c.sourceRotatorName;
    } else if (c.lastBroadcastName) {
      sourceType = "broadcast";
      sourceName = c.lastBroadcastName;
    }

    const key = `${sourceType}:${sourceName}`;
    const existing = buckets.get(key) ?? {
      sourceType,
      sourceName,
      totalDeals: 0,
      wonDeals: 0,
      wonValue: 0,
    };
    existing.totalDeals += 1;
    if (isWon) {
      existing.wonDeals += 1;
      existing.wonValue += value;
      totalWonDeals += 1;
      totalWonValue += value;
    }
    buckets.set(key, existing);
  }

  const bySource = Array.from(buckets.values())
    .filter((b) => b.wonDeals > 0 || b.sourceType !== "channel")
    .sort((a, b) => b.wonValue - a.wonValue || b.wonDeals - a.wonDeals)
    .slice(0, 10);

  const contactById = new Map(contacts.map((c) => [String(c._id), c]));
  const recipientsByBroadcast = new Map<
    string,
    Array<Doc<"crmBroadcastRecipients">>
  >();
  for (const r of broadcastRecipients) {
    const key = String(r.broadcastId);
    const list = recipientsByBroadcast.get(key);
    if (list) {
      list.push(r);
    } else {
      recipientsByBroadcast.set(key, [r]);
    }
  }

  const broadcastRoi = broadcasts
    .map((b) => {
      const rows = recipientsByBroadcast.get(String(b._id)) ?? [];
      if (rows.length > 0) {
        let sentRows = 0;
        let repliedCount = 0;
        let wonDeals = 0;
        let wonValue = 0;
        const wonSeen = new Set<string>();
        for (const r of rows) {
          const wasSent = r.status === "sent" || Boolean(r.sentAt);
          const hasReplied = Boolean(r.repliedAt);
          if (wasSent) sentRows += 1;
          if (hasReplied) repliedCount += 1;
          if (!wasSent && !hasReplied) continue;
          const c = contactById.get(String(r.contactId));
          if (!c) continue;
          const isWon = roiWonStageIds.has(c.stageId) || Boolean(c.wonAt);
          if (isWon && !wonSeen.has(String(c._id))) {
            wonSeen.add(String(c._id));
            wonDeals += 1;
            if (typeof c.dealValue === "number" && c.dealValue > 0) {
              wonValue += c.dealValue;
            }
          }
        }
        return {
          broadcastId: b._id,
          name: b.name,
          sentCount: Math.max(sentRows, b.sentCount),
          repliedCount,
          wonDeals,
          wonValue,
        };
      }

      let wonDeals = 0;
      let wonValue = 0;
      for (const c of contacts) {
        if (c.lastBroadcastId !== b._id) continue;
        const isWon = roiWonStageIds.has(c.stageId) || Boolean(c.wonAt);
        if (!isWon) continue;
        wonDeals += 1;
        if (typeof c.dealValue === "number" && c.dealValue > 0) {
          wonValue += c.dealValue;
        }
      }
      return {
        broadcastId: b._id,
        name: b.name,
        sentCount: b.sentCount,
        repliedCount: b.repliedCount ?? 0,
        wonDeals,
        wonValue,
      };
    })
    .sort((a, b) => b.wonValue - a.wonValue || b.repliedCount - a.repliedCount)
    .slice(0, 10);

  return {
    currency: settings?.defaultCurrency ?? DEFAULT_CURRENCY,
    totalWonDeals,
    totalWonValue,
    bySource,
    broadcastRoi,
  };
}
