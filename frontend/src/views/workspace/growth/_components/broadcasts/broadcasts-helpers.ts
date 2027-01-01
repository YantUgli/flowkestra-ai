import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api.js";

export type AudienceFilter = "all" | "stage" | "tag";
export type BroadcastsView = "home" | "composer";
export type BroadcastHistoryFilter =
  | "all"
  | "active"
  | "completed"
  | "stopped"
  | "failed";

export type BroadcastConfirmPreview = {
  totalMatched: number;
  eligibleCount: number;
  excludedOptOutCount: number;
  freeWindowCount: number;
  paidTemplateCount: number;
  estimatedMetaCostCents: number;
  willRollOverCount: number;
  estimatedDurationSeconds: number;
  isMetaChannel: boolean;
  requiresApprovedTemplate: boolean;
  selectedTemplateName: string | null;
  selectedTemplateCategory: string | null;
};

export type BroadcastFollowUpStep = {
  id: string;
  delayHours: number;
  messageTemplate: string;
};

export type BroadcastCopilotDraft = {
  id: string;
  name?: string;
  targetStageId?: string;
  targetTag?: string;
  messageTemplate?: string;
  followUpSteps?: Array<{ delayHours: number; messageTemplate: string }>;
};

export type BroadcastStarterTemplate = {
  id: string;
  title: string;
  summary: string;
  name: string;
  messageTemplate: string;
  followUpSteps: Array<{ delayHours: number; messageTemplate: string }>;
  recommendedStart?: boolean;
};

export type BroadcastListItem = FunctionReturnType<
  typeof api.crm.listBroadcasts
>[number];

export type BroadcastTemplateItem = FunctionReturnType<
  typeof api.crm.listTemplates
>[number];

export type PipelineListItem = FunctionReturnType<
  typeof api.crm.listPipelines
>[number];

export type SequenceEnrollmentItem = FunctionReturnType<
  typeof api.crm.listSequenceEnrollments
>[number];

/** Calm, flat clickable card styling aligned with Forms, Links & Strategy Room. */
export const CLICKABLE_CARD_CLASSES =
  "cursor-pointer rounded-xl border border-border/70 bg-card transition-colors hover:border-border hover:bg-foreground/[0.03] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** Standard Calm Left Blue-Strip Pill tab styling for horizontal menus. */
export const CALM_PILL_TAB_BASE =
  "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs transition-colors";
export const CALM_PILL_TAB_ACTIVE =
  "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]";
export const CALM_PILL_TAB_INACTIVE =
  "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground";

export const BROADCAST_STARTER_TEMPLATES: BroadcastStarterTemplate[] = [
  {
    id: "promo-announcement",
    title: "Promo Announcement",
    summary: "Share a special offer with one friendly reminder if they miss it.",
    name: "Promo Announcement",
    messageTemplate:
      "Hi {{name}}, we have a special offer this week for {{company}}! Reply YES for details or STOP to opt out.",
    followUpSteps: [
      {
        delayHours: 48,
        messageTemplate:
          "Hi {{name}}, quick reminder—our offer for {{company}} ends soon. Reply anytime if you'd like details!",
      },
    ],
    recommendedStart: true,
  },
  {
    id: "lead-follow-up",
    title: "Lead Follow-Up",
    summary: "Check in warmly with contacts who haven't replied yet.",
    name: "Lead Follow-Up",
    messageTemplate:
      "Hi {{name}}, just checking in on what we shared with {{company}}. Any questions we can help answer?",
    followUpSteps: [
      {
        delayHours: 72,
        messageTemplate:
          "Hi {{name}}, circling back once more—happy to chat whenever the timing works best for you.",
      },
    ],
  },
  {
    id: "event-reminder",
    title: "Event Reminder",
    summary: "Remind guests before your session starts and follow up after.",
    name: "Event Reminder",
    messageTemplate:
      "Hi {{name}}, friendly reminder that our session starts soon! Reply YES if you need the link again.",
    followUpSteps: [
      {
        delayHours: 24,
        messageTemplate:
          "Hi {{name}}, hope you enjoyed the session! Reply anytime if you'd like the replay or have questions.",
      },
    ],
  },
];

export function computeDelayBoundsMs(
  intervalSeconds: number,
  naturalPace: boolean,
): { minMs: number; maxMs: number } {
  const baseMs = Math.min(300, Math.max(1, Math.round(intervalSeconds))) * 1000;
  if (!naturalPace) {
    return { minMs: baseMs, maxMs: baseMs };
  }
  return {
    minMs: Math.max(500, Math.round(baseMs * 0.75)),
    maxMs: Math.round(baseMs * 1.25),
  };
}

export function pickJitteredDelayMs(
  intervalSeconds: number,
  naturalPace: boolean,
): number {
  const { minMs, maxMs } = computeDelayBoundsMs(intervalSeconds, naturalPace);
  if (minMs >= maxMs) return minMs;
  return minMs + Math.floor(Math.random() * (maxMs - minMs + 1));
}

export function formatSecondsShort(ms: number): string {
  return (ms / 1000).toFixed(1).replace(/\.0$/, "");
}

export function formatDelayRangeLabel(
  intervalSeconds: number,
  naturalPace: boolean,
): string {
  const { minMs, maxMs } = computeDelayBoundsMs(intervalSeconds, naturalPace);
  if (minMs === maxMs) {
    return `${formatSecondsShort(minMs)}s fixed delay`;
  }
  return `${formatSecondsShort(minMs)}s–${formatSecondsShort(maxMs)}s natural`;
}

export function formatDelaySummaryLabel(
  intervalSeconds: number,
  naturalPace: boolean,
): string {
  const safeSeconds = Math.min(300, Math.max(1, Math.round(intervalSeconds)));
  return naturalPace
    ? `${safeSeconds}s natural delay`
    : `${safeSeconds}s fixed delay`;
}

export function formatEstimatedDuration(
  recipientCount: number,
  intervalSeconds: number,
): string {
  if (recipientCount <= 1) return "< 5s";
  const totalSeconds = (recipientCount - 1) * intervalSeconds;
  if (totalSeconds < 60) return `~${totalSeconds}s`;
  const mins = Math.ceil(totalSeconds / 60);
  if (mins < 60) return `~${mins} min`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `~${hrs}h ${remMins}m` : `~${hrs}h`;
}

export function sleepWithAbort(
  ms: number,
  signal?: AbortSignal,
): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      cleanup();
      resolve(true);
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      resolve(false);
    };
    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function buildMetaTemplateBodyParams(
  variables: readonly string[],
  recipient: { name?: string | null; company?: string | null; phone?: string | null },
): string[] {
  const safeName = recipient.name?.trim() || "there";
  const safeCompany = recipient.company?.trim() || "your team";
  const safePhone = recipient.phone?.trim() || "";
  return variables.map((rawVar, idx) => {
    const key = rawVar.trim().toLowerCase();
    if (
      key === "name" ||
      key === "first_name" ||
      key === "customer_name" ||
      key === "1"
    ) {
      return safeName;
    }
    if (key === "company" || key === "business" || key === "2") {
      return safeCompany;
    }
    if (key === "phone" || key === "3") {
      return safePhone || safeName;
    }
    return idx === 0 ? safeName : idx === 1 ? safeCompany : safeName;
  });
}

export function renderBroadcastMessage(
  template: string,
  recipient: { name: string; company?: string },
): string {
  const safeName = recipient.name || "there";
  const safeCompany = recipient.company || "your team";
  return template
    .replace(/\[\s*name\s*\]|\{\{\s*name\s*\}\}|\{\{\s*1\s*\}\}/gi, safeName)
    .replace(
      /\[\s*company\s*\]|\{\{\s*company\s*\}\}|\{\{\s*2\s*\}\}/gi,
      safeCompany,
    );
}

export function formatBroadcastTime(iso?: string): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "—";
  return new Date(ts).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatMetaCostUsd(cents: number): string {
  if (!Number.isFinite(cents) || cents <= 0) return "$0";
  return `$${(cents / 100).toFixed(2)}`;
}

export function formatResumeAtLabel(resumeAt?: number): string {
  if (!resumeAt || !Number.isFinite(resumeAt)) return "tomorrow morning";
  const target = new Date(resumeAt);
  if (Number.isNaN(target.getTime())) return "tomorrow morning";

  const now = new Date();
  const isSameLocalDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);

  const timeStr = target.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

  if (isSameLocalDay(target, tomorrow)) {
    return `tomorrow at ${timeStr}`;
  }
  if (isSameLocalDay(target, now)) {
    return `today at ${timeStr}`;
  }
  return target.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function resolveStageName(
  pipelines: PipelineListItem[] | undefined,
  stageId: string | undefined,
): string | null {
  if (!stageId) return null;
  for (const pipeline of pipelines ?? []) {
    const stage = pipeline.stages.find((st) => st.id === stageId);
    if (stage) return stage.name;
  }
  return null;
}

export type BroadcastComposerStep = "audience" | "message" | "safety";

export const BROADCAST_STEP_LABELS: Record<BroadcastComposerStep, string> = {
  audience: "Audience & Line",
  message: "Message & Follow-Ups",
  safety: "Safety & Sending",
};

export const BROADCAST_STUDIO_STEP_GUIDE = [
  "Guided Step-by-Step Workflow (use plain English — 1 to 2 short questions per turn):",
  "  - Draft-only safety: `broadcastDraft` ONLY prefills an unsent draft in the Broadcasts Composer. It never sends messages, and you must NEVER claim a broadcast was sent until the owner reviews everything and clicks Review & Send themselves.",
  "  1. Audience & Line: confirm the broadcast name, which WhatsApp line sends it, and who receives it (all contacts, one pipeline stage, or one tag). Opted-out contacts are excluded automatically.",
  "  2. Message & Follow-Ups: draft the main WhatsApp message using `{{name}}` and `{{company}}` personalization (flag if an approved Meta template is required outside the free reply window), plus any optional timed follow-up messages if contacts do not reply.",
  "  3. Safety & Sending: check sending pace, natural delay variation, and the daily sending cap, then remind the owner to click Review & Send themselves to inspect costs and confirm sending.",
].join("\n");

export function buildBroadcastsHubContextSummary(input: {
  broadcasts: ReadonlyArray<BroadcastListItem>;
  pipelines: ReadonlyArray<PipelineListItem>;
  channels: ReadonlyArray<{
    label?: string;
    displayName?: string;
    phoneNumber?: string;
    transportMode?: string;
  }>;
  templatesCount: number;
  sentToday: number;
  dailyLimitEnabled: boolean;
  dailyLimit: number;
}): string {
  const {
    broadcasts,
    pipelines,
    channels,
    templatesCount,
    sentToday,
    dailyLimitEnabled,
    dailyLimit,
  } = input;

  const isActive = (status: BroadcastListItem["status"]) =>
    status === "sending" || status === "queued" || status === "paused";
  const activeCount = broadcasts.filter((b) => isActive(b.status)).length;
  const completedCount = broadcasts.filter((b) => b.status === "completed").length;
  const stoppedCount = broadcasts.filter((b) => b.status === "stopped").length;
  const failedCount = broadcasts.filter((b) => b.status === "failed").length;

  const dailyCapLine = dailyLimitEnabled
    ? `${sentToday} / ${dailyLimit} sent today (${Math.max(0, dailyLimit - sentToday)} remaining)`
    : `${sentToday} sent today (daily cap off)`;

  const channelsLine =
    channels.length > 0
      ? channels
          .slice(0, 6)
          .map((ch) => {
            const name =
              ch.label?.trim() ||
              ch.displayName?.trim() ||
              ch.phoneNumber?.trim() ||
              "WhatsApp line";
            const mode = ch.transportMode?.trim();
            return mode ? `${name} (${mode})` : name;
          })
          .join("; ")
      : "none connected yet";

  const stageNames = pipelines.flatMap((pipeline) =>
    pipeline.stages.map((st) => st.name.trim()).filter(Boolean),
  );
  const stagesLine =
    stageNames.length > 0 ? stageNames.slice(0, 12).join(", ") : "none yet";

  const mutablePipelines = [...pipelines];
  const recentSummary =
    broadcasts.length > 0
      ? broadcasts
          .slice(0, 6)
          .map((b) => {
            const stage = resolveStageName(mutablePipelines, b.targetStageId);
            const target = stage
              ? `stage: ${stage}`
              : b.targetTag
                ? `tag: ${b.targetTag}`
                : "all eligible";
            const followUpCount = b.followUpSteps?.length ?? 0;
            const followUpSuffix =
              followUpCount > 0 ? `, +${followUpCount} follow-up${followUpCount === 1 ? "" : "s"}` : "";
            return `${b.name || "(untitled)"} (${b.status}, ${b.sentCount}/${b.recipientCount} sent, ${target}${followUpSuffix})`;
          })
          .join("; ")
      : "none yet";

  return [
    `Active Screen: Broadcasts Overview (${broadcasts.length} total — ${activeCount} active, ${completedCount} completed, ${stoppedCount} stopped, ${failedCount} failed).`,
    `Daily Sending Cap: ${dailyCapLine} | Saved Templates: ${templatesCount}.`,
    `Connected WhatsApp Lines (${channels.length}): ${channelsLine}.`,
    `Pipeline Stages (${stageNames.length}): ${stagesLine}.`,
    `Recent Broadcasts: ${recentSummary}.`,
    "The user can ask GIA to draft a Promo Announcement, Lead Follow-Up, or Event Reminder — call `focus_crm_item` with `tab: \"broadcasts\"` and `broadcastDraft` to open the composer with an unsent draft.",
    BROADCAST_STUDIO_STEP_GUIDE,
  ]
    .join("\n")
    .slice(0, 4000);
}

export function buildBroadcastStudioContextSummary(input: {
  activeStep: BroadcastComposerStep;
  broadcastName: string;
  channelLabel: string;
  isMetaChannel: boolean;
  audienceFilter: AudienceFilter;
  targetStageLabel: string | null;
  targetTag: string;
  recipientCount: number;
  excludedOptOutCount: number;
  messageTemplate: string;
  followUpSteps: ReadonlyArray<BroadcastFollowUpStep>;
  availableStages: ReadonlyArray<{ id: string; name: string }>;
  availableTags: ReadonlyArray<string>;
  templatesCount: number;
  selectedTemplateName: string | null;
  requiresApprovedTemplate: boolean;
  intervalSeconds: number;
  naturalPace: boolean;
  dailyLimitEnabled: boolean;
  dailyLimit: number;
  sentToday: number;
  remainingToday: number | null;
}): string {
  const {
    activeStep,
    broadcastName,
    channelLabel,
    isMetaChannel,
    audienceFilter,
    targetStageLabel,
    targetTag,
    recipientCount,
    excludedOptOutCount,
    messageTemplate,
    followUpSteps,
    availableStages,
    availableTags,
    templatesCount,
    selectedTemplateName,
    requiresApprovedTemplate,
    intervalSeconds,
    naturalPace,
    dailyLimitEnabled,
    dailyLimit,
    sentToday,
    remainingToday,
  } = input;

  const stepLabel = BROADCAST_STEP_LABELS[activeStep] ?? activeStep;
  const lineLabel = channelLabel.trim() || "No WhatsApp line selected yet";
  const lineType = isMetaChannel
    ? "Meta WhatsApp Business API"
    : "Direct WhatsApp line";

  const audienceSummary =
    audienceFilter === "stage"
      ? `pipeline stage "${targetStageLabel?.trim() || "not selected yet"}"`
      : audienceFilter === "tag"
        ? `tag "${targetTag.trim() || "not selected yet"}"`
        : "all eligible contacts";

  const stageList = availableStages
    .map((st) => st.name.trim())
    .filter(Boolean);
  const tagList = availableTags.map((tag) => tag.trim()).filter(Boolean);

  const messagePreview = messageTemplate.trim().slice(0, 360) || "(empty)";
  const followUpSummary =
    followUpSteps.length > 0
      ? followUpSteps
          .slice(0, 5)
          .map((step, idx) => {
            const snippet = step.messageTemplate.trim().slice(0, 100) || "(empty)";
            return `#${idx + 1} after ${step.delayHours}h: "${snippet}"`;
          })
          .join(" | ")
      : "none";

  const paceLabel = formatDelayRangeLabel(intervalSeconds, naturalPace);
  const effectiveRemaining =
    remainingToday !== null
      ? Math.max(0, remainingToday)
      : Math.max(0, dailyLimit - sentToday);
  const dailyCapLine = dailyLimitEnabled
    ? `ON (${sentToday} / ${dailyLimit} sent today, ${effectiveRemaining} remaining)`
    : `OFF (${sentToday} sent today)`;

  const checks: string[] = [];
  if (!broadcastName.trim()) checks.push("missing broadcast name");
  if (!channelLabel.trim()) checks.push("no WhatsApp line selected");
  if (audienceFilter === "stage" && !targetStageLabel?.trim()) {
    checks.push("no target pipeline stage selected");
  }
  if (audienceFilter === "tag" && !targetTag.trim()) {
    checks.push("no target tag selected");
  }
  if (recipientCount === 0) checks.push("0 eligible recipients matched");
  if (excludedOptOutCount > 0) {
    checks.push(
      `${excludedOptOutCount} opted-out contact${excludedOptOutCount === 1 ? "" : "s"} excluded automatically`,
    );
  }
  if (!messageTemplate.trim()) checks.push("missing message text");
  if (requiresApprovedTemplate && !selectedTemplateName?.trim()) {
    checks.push(
      "Meta approved template required before sending outside the free reply window",
    );
  }
  if (dailyLimitEnabled && effectiveRemaining <= 0) {
    checks.push("daily sending cap reached for today");
  } else if (dailyLimitEnabled && recipientCount > effectiveRemaining) {
    checks.push(
      `${recipientCount - effectiveRemaining} recipient${recipientCount - effectiveRemaining === 1 ? "" : "s"} exceed today's cap and will wait for tomorrow`,
    );
  }
  checks.push("unsent draft — owner must click Review & Send themselves");

  return [
    `Active Screen: Broadcasts Composer · Step "${stepLabel}" (unsent draft — nothing sent yet).`,
    `Broadcast: Name="${broadcastName.trim() || "(untitled)"}" | Line="${lineLabel}" (${lineType}).`,
    `Audience: ${audienceSummary} | Eligible Recipients=${recipientCount} | Excluded Opt-Outs=${excludedOptOutCount}.`,
    `Available Stages (${stageList.length}): ${stageList.length > 0 ? stageList.slice(0, 12).join(", ") : "none"}.`,
    `Available Tags (${tagList.length}): ${tagList.length > 0 ? tagList.slice(0, 15).join(", ") : "none"}.`,
    `Message Preview: "${messagePreview}".`,
    `Templates & Meta Rule: Saved Templates=${templatesCount} | Selected Template="${selectedTemplateName?.trim() || "none"}" | Approved Template Required=${requiresApprovedTemplate ? "YES (outside free reply window)" : "no"}.`,
    `Follow-Up Steps (${followUpSteps.length}): ${followUpSummary}.`,
    `Safety & Sending: Pace=${paceLabel} | Daily Cap=${dailyCapLine}.`,
    `Checks / Missing Details: ${checks.join("; ")}.`,
    BROADCAST_STUDIO_STEP_GUIDE,
  ]
    .join("\n")
    .slice(0, 4000);
}
