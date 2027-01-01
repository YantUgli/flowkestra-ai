export const DEFAULT_TIMEZONE = "UTC";

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
};

/** Validates an IANA timezone identifier, falling back to "UTC" if invalid or empty. */
export function validateTimeZone(tz?: string): string {
  const trimmed = tz?.trim();
  if (!trimmed) return DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed }).format(new Date(0));
    return trimmed;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

function getZonedParts(utcMs: number, timeZone: string): ZonedParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  const map: Record<string, string> = {};
  for (const part of fmt.formatToParts(new Date(utcMs))) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }
  const rawHour = Number(map.hour ?? "0");
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number(map.minute),
    second: Number(map.second),
    weekday: WEEKDAY_INDEX[map.weekday ?? "Sun"] ?? 0,
  };
}

/**
 * Converts a wall-clock date/time in `timeZone` to UTC epoch ms using two-pass
 * offset resolution so DST transitions land on the exact wall-clock instant.
 */
function zonedWallClockToUtcMs(params: {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  timeZone: string;
}): number {
  const guess = Date.UTC(
    params.year,
    params.month - 1,
    params.day,
    params.hour,
    params.minute,
    0,
    0,
  );
  const p1 = getZonedParts(guess, params.timeZone);
  const asUtc1 = Date.UTC(p1.year, p1.month - 1, p1.day, p1.hour, p1.minute, 0, 0);
  const offset1 = asUtc1 - guess;
  const candidate = guess - offset1;

  const p2 = getZonedParts(candidate, params.timeZone);
  const asUtc2 = Date.UTC(p2.year, p2.month - 1, p2.day, p2.hour, p2.minute, 0, 0);
  const offset2 = asUtc2 - candidate;
  const refined = guess - offset2;

  // Handle DST spring-forward gaps where the requested wall-clock hour does not exist.
  const pRefined = getZonedParts(refined, params.timeZone);
  if (pRefined.hour !== params.hour && p2.hour !== params.hour) {
    return candidate;
  }
  return refined;
}

function addDaysToCalendar(
  year: number,
  month: number,
  day: number,
  deltaDays: number,
): { year: number; month: number; day: number; weekday: number } {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
  };
}

function parseTimeToken(hhStr?: string, mmStr?: string): { hour: number; minute: number } | null {
  if (hhStr === undefined || mmStr === undefined) return null;
  const hour = Number(hhStr);
  const minute = Number(mmStr);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  return { hour, minute };
}

function nextDailyAt(
  fromMs: number,
  timeZone: string,
  hour: number,
  minute: number,
  allowedWeekdays?: Set<number>,
): number {
  const start = getZonedParts(fromMs, timeZone);
  for (let d = 0; d <= 14; d++) {
    const cal = addDaysToCalendar(start.year, start.month, start.day, d);
    if (allowedWeekdays && !allowedWeekdays.has(cal.weekday)) continue;
    const ms = zonedWallClockToUtcMs({
      year: cal.year,
      month: cal.month,
      day: cal.day,
      hour,
      minute,
      timeZone,
    });
    if (ms > fromMs) return ms;
  }
  return fromMs + 86_400_000;
}

/**
 * Computes the next scheduled UTC epoch ms strictly greater than `fromMs`.
 * Supports all 7 built-in presets plus structured `custom:...` expressions.
 */
export function computeNextTriggerRunAt(opts: {
  schedulePreset?: string;
  timezone?: string;
  lastRunAt?: number;
  fromMs?: number;
}): number {
  const fromMs = typeof opts.fromMs === "number" && Number.isFinite(opts.fromMs)
    ? opts.fromMs
    : Date.now();
  const tz = validateTimeZone(opts.timezone);
  const preset = (opts.schedulePreset ?? "weekdays-9").trim();

  if (preset === "every-15") {
    const stepMs = 15 * 60_000;
    return (Math.floor(fromMs / stepMs) + 1) * stepMs;
  }

  if (preset === "hourly") {
    const start = getZonedParts(fromMs, tz);
    for (let k = 1; k <= 24; k++) {
      const shifted = new Date(
        Date.UTC(start.year, start.month - 1, start.day, start.hour + k, 0, 0, 0),
      );
      const ms = zonedWallClockToUtcMs({
        year: shifted.getUTCFullYear(),
        month: shifted.getUTCMonth() + 1,
        day: shifted.getUTCDate(),
        hour: shifted.getUTCHours(),
        minute: 0,
        timeZone: tz,
      });
      if (ms > fromMs) return ms;
    }
    return fromMs + 3_600_000;
  }

  if (preset === "weekdays-9") {
    return nextDailyAt(fromMs, tz, 9, 0, new Set([1, 2, 3, 4, 5]));
  }

  if (preset === "mondays-9") {
    return nextDailyAt(fromMs, tz, 9, 0, new Set([1]));
  }

  if (preset === "biweekly-fri") {
    const nextFri = nextDailyAt(fromMs, tz, 9, 0, new Set([5]));
    if (
      typeof opts.lastRunAt === "number" &&
      Number.isFinite(opts.lastRunAt) &&
      nextFri - opts.lastRunAt < 10 * 86_400_000
    ) {
      const p = getZonedParts(nextFri, tz);
      const plus7 = addDaysToCalendar(p.year, p.month, p.day, 7);
      const shiftedFri = zonedWallClockToUtcMs({
        year: plus7.year,
        month: plus7.month,
        day: plus7.day,
        hour: 9,
        minute: 0,
        timeZone: tz,
      });
      if (shiftedFri > fromMs) return shiftedFri;
    }
    return nextFri;
  }

  if (preset === "monthly-1") {
    const start = getZonedParts(fromMs, tz);
    for (let m = 0; m <= 12; m++) {
      const monthZero = start.month - 1 + m;
      const year = start.year + Math.floor(monthZero / 12);
      const month = (monthZero % 12) + 1;
      const ms = zonedWallClockToUtcMs({
        year,
        month,
        day: 1,
        hour: 9,
        minute: 0,
        timeZone: tz,
      });
      if (ms > fromMs) return ms;
    }
    return fromMs + 30 * 86_400_000;
  }

  if (preset.startsWith("custom:")) {
    const parts = preset.split(":");
    const mode = parts[1] ?? "";

    const minMatch = mode.match(/^every-(\d+)m$/);
    if (minMatch) {
      const mins = Math.max(5, Math.min(720, Number(minMatch[1])));
      const stepMs = mins * 60_000;
      return (Math.floor(fromMs / stepMs) + 1) * stepMs;
    }

    const hrMatch = mode.match(/^every-(\d+)h$/);
    if (hrMatch) {
      const hrs = Math.max(1, Math.min(168, Number(hrMatch[1])));
      const stepMs = hrs * 3_600_000;
      return (Math.floor(fromMs / stepMs) + 1) * stepMs;
    }

    if (mode === "daily") {
      const time = parseTimeToken(parts[2], parts[3]);
      if (time) {
        return nextDailyAt(fromMs, tz, time.hour, time.minute);
      }
    }

    if (mode === "weekly") {
      const days = (parts[2] ?? "")
        .split(",")
        .map((d) => Number(d.trim()))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
      const time = parseTimeToken(parts[3], parts[4]);
      if (days.length > 0 && time) {
        return nextDailyAt(fromMs, tz, time.hour, time.minute, new Set(days));
      }
    }
  }

  // Fallback for "custom" or legacy freeform descriptions: next daily 09:00 in timezone.
  return nextDailyAt(fromMs, tz, 9, 0);
}
