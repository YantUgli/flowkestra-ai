import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { computeNextTriggerRunAt, validateTimeZone } from "./trigger_schedule";
import { buildTriggerWebhookUrl, generateWebhookSecret } from "./trigger_security";
import { cleanText } from "./validation";

export const MAX_TRIGGER_RUNS_PER_DAY = 48;
export const MAX_TRIGGER_RUNS_EVERY_15 = 96;
export const MAX_WEBHOOK_PER_MINUTE = 10;

export function getDailyTriggerCap(schedulePreset?: string): number {
  return schedulePreset === "every-15" ? MAX_TRIGGER_RUNS_EVERY_15 : MAX_TRIGGER_RUNS_PER_DAY;
}

export function isInternalAppTrigger(kind: "scheduled" | "webhook" | "app", slug: string): boolean {
  return kind === "app" && slug.trim().toLowerCase() === "growth-agent";
}

export async function insertTriggerForAgent(
  ctx: MutationCtx,
  params: {
    agent: Doc<"agents">;
    createdBy: Id<"users">;
    slug: string;
    kind: "scheduled" | "webhook" | "app";
    name: string;
    summary: string;
    eventType?: string;
    schedulePreset?: string;
    timezone?: string;
    message: string;
    safetyMode?: "approval" | "auto";
    notifyOnComplete?: boolean;
    notifyManagerWhatsApp?: boolean;
    enabled?: boolean;
  },
): Promise<{
  triggerId: Id<"agentTriggers">;
  webhookUrl: string | null;
  webhookSecret: string | null;
  nextRunAt: number | null;
}> {
  const { agent } = params;
  if (agent.scope === "project") {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Project-scoped agents cannot have background triggers.",
    });
  }

  const name = cleanText(params.name, "Trigger name", { max: 80 });
  const summary = cleanText(params.summary, "Trigger summary", { max: 200 });
  const message = params.message.trim().slice(0, 1000);
  const now = Date.now();
  const normalizedSlug = params.slug.trim().slice(0, 60);
  const isInternal = isInternalAppTrigger(params.kind, normalizedSlug);
  const isHttpTrigger = (params.kind === "webhook" || params.kind === "app") && !isInternal;
  const webhookSecret = isHttpTrigger ? generateWebhookSecret() : undefined;

  const schedulePreset = params.schedulePreset?.trim().slice(0, 80) || undefined;
  const timezone =
    params.kind === "scheduled"
      ? validateTimeZone(params.timezone)
      : params.timezone?.trim().slice(0, 60) || undefined;
  const enabled = params.enabled ?? true;
  const nextRunAt =
    enabled && params.kind === "scheduled"
      ? computeNextTriggerRunAt({
          schedulePreset,
          timezone,
          fromMs: now,
        })
      : undefined;

  const triggerId = await ctx.db.insert("agentTriggers", {
    workspaceId: agent.workspaceId,
    agentId: agent._id,
    slug: normalizedSlug,
    kind: params.kind,
    name,
    summary,
    eventType: params.eventType?.trim().slice(0, 80) || undefined,
    schedulePreset,
    timezone,
    message,
    webhookSecret,
    enabled,
    ...(nextRunAt !== undefined ? { nextRunAt } : {}),
    runCount: 0,
    safetyMode: params.safetyMode ?? "approval",
    notifyOnComplete: params.notifyOnComplete ?? false,
    notifyManagerWhatsApp: params.notifyManagerWhatsApp ?? false,
    createdBy: params.createdBy,
    createdAt: now,
    updatedAt: now,
  });

  return {
    triggerId,
    webhookUrl: isHttpTrigger ? buildTriggerWebhookUrl(triggerId) : null,
    webhookSecret: webhookSecret ?? null,
    nextRunAt: nextRunAt ?? null,
  };
}
