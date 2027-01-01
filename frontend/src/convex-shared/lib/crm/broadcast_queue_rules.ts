import {
  estimateMetaPassThroughCents,
  isMetaTransport,
  type MetaPassThroughCategory,
} from "../meta_cloud";
import { evaluateMetaWindow } from "../whatsapp_rules";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Computes 08:00 local time on the NEXT calendar day (based on tzOffsetMinutes,
 * where WIB / UTC+7 is +420), returned as a UTC epoch timestamp in ms.
 */
export function computeNextMorningResumeMs(
  nowMs: number,
  tzOffsetMinutes: number,
  resumeHourLocal = 8,
): number {
  const safeOffset = Number.isFinite(tzOffsetMinutes) ? tzOffsetMinutes : 420;
  const safeHour = Math.min(23, Math.max(0, Math.round(resumeHourLocal)));
  const offsetMs = safeOffset * 60_000;
  const localNow = new Date(nowMs + offsetMs);
  const nextLocalMidnightMs =
    Date.UTC(
      localNow.getUTCFullYear(),
      localNow.getUTCMonth(),
      localNow.getUTCDate(),
    ) + DAY_MS;
  return nextLocalMidnightMs + safeHour * 3600_000 - offsetMs;
}

/**
 * Server-side jittered delay matching client pacing (±40% around intervalSeconds,
 * clamped to [1000, 300_000] ms). Pass `rand` (0..1) in tests for deterministic output.
 */
export function pickServerJitteredDelayMs(
  intervalSeconds: number,
  randomJitter: boolean,
  rand = Math.random(),
): number {
  const safeSeconds = Math.min(
    300,
    Math.max(1, Number.isFinite(intervalSeconds) ? Math.round(intervalSeconds) : 8),
  );
  const baseMs = safeSeconds * 1000;
  if (!randomJitter) {
    return baseMs;
  }
  const safeRand = Math.min(1, Math.max(0, Number.isFinite(rand) ? rand : 0.5));
  const multiplier = 0.6 + safeRand * 0.8;
  return Math.min(300_000, Math.max(1000, Math.round(baseMs * multiplier)));
}

/**
 * Returns true if the contact currently has an open free WhatsApp reply window
 * (within 24h of their last inbound message or within an active 72h CTWA ad window).
 */
export function isRecipientInFreeWindow(
  lastInboundAt?: number,
  ctwaFreeUntil?: number,
  nowMs = Date.now(),
): boolean {
  const window = evaluateMetaWindow({
    lastInboundAt,
    ctwaFreeUntil,
    nowMs,
  });
  return window.status === "service_24h" || window.status === "ctwa_72h";
}

export type BroadcastCostSummary = {
  totalMatched: number;
  eligibleCount: number;
  excludedOptOutCount: number;
  freeWindowCount: number;
  paidTemplateCount: number;
  estimatedMetaCostCents: number;
  willRollOverCount: number;
  estimatedDurationSeconds: number;
  isMetaChannel: boolean;
};

export function estimateBroadcastCostSummary(params: {
  totalMatched: number;
  eligibleRecipients: ReadonlyArray<{ contactId: string }>;
  freeWindowByContactId: ReadonlyMap<string, boolean>;
  transportMode?: string;
  templateCategory?: "marketing" | "utility" | "service";
  dailyLimitEnabled: boolean;
  remainingToday: number | null;
  intervalSeconds: number;
}): BroadcastCostSummary {
  const eligibleCount = params.eligibleRecipients.length;
  const totalMatched = Math.max(eligibleCount, Math.round(params.totalMatched));
  const excludedOptOutCount = Math.max(0, totalMatched - eligibleCount);
  const isMetaChannel = isMetaTransport(params.transportMode);

  let freeWindowCount = 0;
  let paidTemplateCount = 0;
  for (const r of params.eligibleRecipients) {
    if (params.freeWindowByContactId.get(r.contactId)) {
      freeWindowCount += 1;
    } else {
      paidTemplateCount += 1;
    }
  }

  let estimatedMetaCostCents = 0;
  if (isMetaChannel && paidTemplateCount > 0) {
    const category: MetaPassThroughCategory =
      params.templateCategory === "utility"
        ? "utility"
        : params.templateCategory === "service"
          ? "utility"
          : "marketing";
    estimatedMetaCostCents =
      paidTemplateCount * estimateMetaPassThroughCents(category);
  } else if (!isMetaChannel) {
    // QR / Linked Device lines do not incur Meta template charges.
    estimatedMetaCostCents = 0;
  }

  const willRollOverCount =
    params.dailyLimitEnabled && params.remainingToday !== null
      ? Math.max(0, eligibleCount - Math.max(0, params.remainingToday))
      : 0;

  const safeInterval = Math.min(
    300,
    Math.max(1, Math.round(params.intervalSeconds || 8)),
  );
  const estimatedDurationSeconds =
    eligibleCount <= 1 ? 0 : (eligibleCount - 1) * safeInterval;

  return {
    totalMatched,
    eligibleCount,
    excludedOptOutCount,
    freeWindowCount,
    paidTemplateCount,
    estimatedMetaCostCents,
    willRollOverCount,
    estimatedDurationSeconds,
    isMetaChannel,
  };
}
