const SCHEDULED_AT_RE = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})/;
const HOUR_MINUTE_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function resolveSafeTimeZone(timeZone: string): string {
  const trimmed = timeZone.trim();
  if (!trimmed) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return trimmed;
  } catch {
    return "UTC";
  }
}

function getTimeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(new Date(utcMs));
  const lookup = (type: Intl.DateTimeFormatPartTypes): number => {
    const raw = parts.find((p) => p.type === type)?.value;
    return raw ? Number(raw) : 0;
  };
  const year = lookup("year");
  const month = lookup("month");
  const day = lookup("day");
  const rawHour = lookup("hour");
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = lookup("minute");
  const second = lookup("second");
  const asUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  const roundedUtcMs = Math.floor(utcMs / 1000) * 1000;
  return asUtcMs - roundedUtcMs;
}

/**
 * Converts a local schedule string (`YYYY-MM-DDTHH:mm`) in the given IANA
 * timezone to a UTC epoch timestamp in milliseconds. Falls back to `"UTC"` if
 * `timeZone` is invalid or blank. Uses a two-pass offset adjustment so DST
 * transitions resolve cleanly.
 */
export function localScheduledAtToUtcMs(
  scheduledAt: string,
  timeZone: string,
): number | null {
  const match = SCHEDULED_AT_RE.exec(scheduledAt.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (!isValidCalendarDate(year, month, day)) return null;

  const safeTz = resolveSafeTimeZone(timeZone);
  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const firstOffset = getTimeZoneOffsetMs(naiveUtcMs, safeTz);
  const firstGuessUtcMs = naiveUtcMs - firstOffset;
  const secondOffset = getTimeZoneOffsetMs(firstGuessUtcMs, safeTz);
  return naiveUtcMs - secondOffset;
}

/**
 * Adds calendar days to a `YYYY-MM-DDTHH:mm` schedule string (or ISO timestamp
 * prefix) and returns a normalized `YYYY-MM-DDTHH:mm` string preserving `HH:mm`.
 */
export function addDaysToScheduledAt(
  baseScheduledOrIso: string,
  days: number,
  fallbackTime = "09:00",
): string {
  const trimmed = baseScheduledOrIso.trim();
  const safeFallbackTime = HOUR_MINUTE_RE.test(fallbackTime.trim())
    ? fallbackTime.trim()
    : "09:00";

  const fullMatch = SCHEDULED_AT_RE.exec(trimmed);
  let year: number;
  let month: number;
  let day: number;
  let timePart = safeFallbackTime;

  if (fullMatch) {
    year = Number(fullMatch[1]);
    month = Number(fullMatch[2]);
    day = Number(fullMatch[3]);
    timePart = `${fullMatch[4]}:${fullMatch[5]}`;
  } else {
    const dateMatch = DATE_PREFIX_RE.exec(trimmed);
    if (dateMatch) {
      year = Number(dateMatch[1]);
      month = Number(dateMatch[2]);
      day = Number(dateMatch[3]);
    } else {
      const now = new Date();
      year = now.getUTCFullYear();
      month = now.getUTCMonth() + 1;
      day = now.getUTCDate();
    }
  }

  if (!isValidCalendarDate(year, month, day)) {
    const now = new Date();
    year = now.getUTCFullYear();
    month = now.getUTCMonth() + 1;
    day = now.getUTCDate();
  }

  const shifted = new Date(Date.UTC(year, month - 1, day + Math.trunc(days)));
  const outYear = String(shifted.getUTCFullYear()).padStart(4, "0");
  const outMonth = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const outDay = String(shifted.getUTCDate()).padStart(2, "0");
  return `${outYear}-${outMonth}-${outDay}T${timePart}`;
}

export type SocialPlatform = "instagram" | "tiktok" | "facebook" | "linkedin";

export type AutoPublishResult =
  | { mode: "manual_only" }
  | { ok: true; externalPostUrl: string }
  | { ok: false; error: string; retryable: boolean };

/**
 * Adapter seam for future live social platform publishing integrations.
 * Honestly returns `{ mode: "manual_only" }` when no live connection exists
 * and never fabricates a `"published"` status.
 */
export async function attemptAutoPublish(input: {
  platform: SocialPlatform;
  postId: string;
  title: string;
  hasLiveConnection: boolean;
}): Promise<AutoPublishResult> {
  if (!input.hasLiveConnection) {
    return { mode: "manual_only" };
  }
  return { mode: "manual_only" };
}
