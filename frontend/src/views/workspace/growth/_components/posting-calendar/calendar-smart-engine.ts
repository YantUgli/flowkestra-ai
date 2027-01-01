import type { SocialPlatform, SocialStatus } from "../social-templates.ts";
import {
  BEST_TIMES_BY_PLATFORM,
  PLATFORM_META,
  combineScheduledAt,
  formatDayKey,
  getPostDayKey,
  getStartOfWeekMonday,
  parseDayKey,
  parseScheduledParts,
  type ContentPillar,
  type PostingPlanConfig,
  type SocialPostRecord,
} from "./calendar-types.ts";

export const PLATFORM_CAPTION_LIMITS: Record<SocialPlatform, number> = {
  instagram: 2200,
  tiktok: 2200,
  facebook: 5000,
  linkedin: 3000,
};

const SAME_PLATFORM_MIN_GAP_MS = 120 * 60 * 1000;
const MIN_FUTURE_LEAD_MS = 60 * 60 * 1000;
const MAX_HASHTAGS = 30;
const SLOT_SEARCH_DAYS = 28;
const PLATFORM_ORDER: SocialPlatform[] = [
  "instagram",
  "linkedin",
  "tiktok",
  "facebook",
];
const INTERLEAVE_PILLAR_KEYS: Array<ContentPillar | "untagged"> = [
  "tips",
  "proof",
  "promo",
  "bts",
  "engagement",
  "untagged",
];

export type PostReadinessLevel = "ready" | "warning" | "overdue";

export type PostReadinessIssue = {
  code: string;
  label: string;
  fixPrompt: string;
};

export type PostReadinessResult = {
  level: PostReadinessLevel;
  issues: PostReadinessIssue[];
};

export type CadenceAlert = {
  id: string;
  severity: "info" | "warning";
  message: string;
  fixPrompt: string;
};

export type SuggestedSlot = {
  dayKey: string;
  time: string;
  scheduledAt: string;
  reason: string;
};

export type BulkScheduleItem = {
  postId: string;
  title: string;
  platform: SocialPlatform;
  contentPillar?: ContentPillar;
  suggestedScheduledAt: string;
  dayKey: string;
  time: string;
  reason: string;
  statusBefore: SocialStatus;
};

function parseScheduledMs(scheduledAt?: string): number | null {
  if (!scheduledAt) return null;
  const trimmed = scheduledAt.trim();
  if (!trimmed) return null;

  if (/(?:[zZ]|[+-]\d{2}:\d{2})$/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? null : parsed;
  }

  const parts = parseScheduledParts(trimmed);
  if (!parts) return null;
  const day = parseDayKey(parts.dayKey);
  if (!day) return null;
  const [hourStr, minuteStr] = parts.time.split(":");
  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    hour,
    minute,
    0,
    0,
  ).getTime();
}

function getPostTimelineMs(post: SocialPostRecord): number | null {
  if (post.scheduledAt?.trim()) return parseScheduledMs(post.scheduledAt);
  if (post.status === "published" && post.publishedAt?.trim()) {
    return parseScheduledMs(post.publishedAt);
  }
  return null;
}

function getPreferredHoursForPlatform(
  platform: SocialPlatform,
  plan: PostingPlanConfig,
): string[] {
  const raw = plan.preferredHours?.[platform];
  const valid = (raw ?? [])
    .map((h) => h.trim())
    .filter((h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h));
  const list =
    valid.length > 0 ? valid : [...BEST_TIMES_BY_PLATFORM[platform]];
  return Array.from(new Set(list)).sort();
}

function getOrderedHoursForPlatform(
  platform: SocialPlatform,
  plan: PostingPlanConfig,
  boostedHoursByPlatform?: Partial<Record<SocialPlatform, string[]>>,
): { orderedHours: string[]; boostedSet: Set<string> } {
  const preferredHours = getPreferredHoursForPlatform(platform, plan);
  const rawBoosted = boostedHoursByPlatform?.[platform] ?? [];
  const boostedHours = Array.from(
    new Set(
      rawBoosted
        .map((h) => h.trim())
        .filter((h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h)),
    ),
  );
  const boostedSet = new Set(boostedHours);
  const remaining = preferredHours.filter((hour) => !boostedSet.has(hour));
  return {
    orderedHours: [...boostedHours, ...remaining],
    boostedSet,
  };
}

function getWeekKeyFromDayKey(dayKey: string): string | null {
  const dt = parseDayKey(dayKey);
  if (!dt) return null;
  return formatDayKey(getStartOfWeekMonday(dt));
}

function buildSlotMs(dayKey: string, time: string): number | null {
  return parseScheduledMs(combineScheduledAt(dayKey, time));
}

export function evaluatePostReadiness(
  post: SocialPostRecord,
  allPosts: SocialPostRecord[],
  nowMs = Date.now(),
): PostReadinessResult {
  const issues: PostReadinessIssue[] = [];
  const postName = post.title.trim() || "this post";
  const platformLabel = PLATFORM_META[post.platform].label;
  const firstSlide = post.slides[0];

  if (post.slides.length === 0) {
    issues.push({
      code: "missing_visual",
      label: "No slide visual yet",
      fixPrompt: `Create a slide visual for "${postName}".`,
    });
  } else if (!firstSlide?.headline?.trim()) {
    issues.push({
      code: "missing_headline",
      label: "Missing headline",
      fixPrompt: `Write a clear opening headline for "${postName}".`,
    });
  }

  if (!post.caption.trim()) {
    issues.push({
      code: "missing_caption",
      label: "No caption yet",
      fixPrompt: `Write an engaging ${platformLabel} caption for "${postName}".`,
    });
  } else {
    const limit = PLATFORM_CAPTION_LIMITS[post.platform];
    if (post.caption.length > limit) {
      issues.push({
        code: "caption_too_long",
        label: `Caption over ${limit.toLocaleString()} characters`,
        fixPrompt: `Shorten the caption for "${postName}" to fit ${platformLabel}'s ${limit.toLocaleString()}-character limit.`,
      });
    }
  }

  if (post.hashtags.length > MAX_HASHTAGS) {
    issues.push({
      code: "too_many_hashtags",
      label: `Too many hashtags (${post.hashtags.length}/${MAX_HASHTAGS})`,
      fixPrompt: `Trim the hashtags on "${postName}" to the 10–15 most relevant tags.`,
    });
  }

  if (post.status === "needs_review") {
    issues.push({
      code: "needs_review",
      label: "Waiting for review approval",
      fixPrompt: `Review "${postName}" and check whether it is ready to approve.`,
    });
  }

  const postMs = parseScheduledMs(post.scheduledAt);
  if (postMs !== null && post.status !== "published") {
    const hasCollision = allPosts.some((other) => {
      if (other._id === post._id) return false;
      if (other.platform !== post.platform) return false;
      if (other.status === "published") return false;
      const otherMs = parseScheduledMs(other.scheduledAt);
      if (otherMs === null) return false;
      return Math.abs(otherMs - postMs) < SAME_PLATFORM_MIN_GAP_MS;
    });

    if (hasCollision) {
      issues.push({
        code: "platform_collision",
        label: `Too close to another ${platformLabel} post`,
        fixPrompt: `Move "${postName}" at least 2 hours away from nearby ${platformLabel} posts.`,
      });
    }

    if (postMs < nowMs) {
      issues.push({
        code: "overdue",
        label: "Past due — check & mark published",
        fixPrompt: `Reschedule or review overdue post "${postName}".`,
      });
    }
  }

  if ((post.status as string) === "failed") {
    issues.push({
      code: "publish_failed",
      label: post.publishError?.trim() || "Publishing failed — ready to retry",
      fixPrompt: `Review why "${postName}" failed to publish and help prepare it to retry.`,
    });
  }

  const isOverdue = issues.some(
    (issue) => issue.code === "overdue" || issue.code === "publish_failed",
  );
  const level: PostReadinessLevel = isOverdue
    ? "overdue"
    : issues.length > 0
      ? "warning"
      : "ready";

  return { level, issues };
}

export function evaluateCadenceAlerts(
  posts: SocialPostRecord[],
  plan: PostingPlanConfig,
  monthCursor: Date,
  nowMs = Date.now(),
): CadenceAlert[] {
  const alerts: CadenceAlert[] = [];

  // 1. Overdue count
  const overdueCount = posts.filter((post) => {
    if (post.status === "published") return false;
    const ms = parseScheduledMs(post.scheduledAt);
    return ms !== null && ms < nowMs;
  }).length;

  if (overdueCount > 0) {
    alerts.push({
      id: "overdue-posts",
      severity: "warning",
      message: `${overdueCount} scheduled post${overdueCount === 1 ? "" : "s"} past due — mark published or reschedule`,
      fixPrompt: `Review my ${overdueCount} overdue post${overdueCount === 1 ? "" : "s"} and suggest updated posting times.`,
    });
  }

  // 2. Current week platform pacing
  const weekStart = getStartOfWeekMonday(new Date(nowMs));
  const currentWeekKey = formatDayKey(weekStart);

  for (const platform of PLATFORM_ORDER) {
    const target = plan.weeklyTargets[platform] ?? 0;
    if (target <= 0) continue;

    const actual = posts.filter((post) => {
      if (post.platform !== platform) return false;
      const dayKey = getPostDayKey(post);
      if (!dayKey) return false;
      return getWeekKeyFromDayKey(dayKey) === currentWeekKey;
    }).length;

    if (actual < target) {
      const remaining = target - actual;
      const label = PLATFORM_META[platform].label;
      alerts.push({
        id: `weekly-target-${platform}`,
        severity: "info",
        message: `${label}: ${actual} of ${target} planned posts this week`,
        fixPrompt: `Help me plan ${remaining} more ${label} post${remaining === 1 ? "" : "s"} for this week.`,
      });
    }
  }

  // 3. Three or more consecutive Promo posts
  const orderedScheduled = posts
    .filter(
      (post) => post.status === "scheduled" || post.status === "published",
    )
    .map((post) => ({ post, ms: getPostTimelineMs(post) }))
    .filter(
      (entry): entry is { post: SocialPostRecord; ms: number } =>
        entry.ms !== null,
    )
    .sort((a, b) => a.ms - b.ms || a.post._id.localeCompare(b.post._id));

  let currentPromoStreak = 0;
  let maxPromoStreak = 0;
  for (const entry of orderedScheduled) {
    if (entry.post.contentPillar === "promo") {
      currentPromoStreak += 1;
      if (currentPromoStreak > maxPromoStreak) {
        maxPromoStreak = currentPromoStreak;
      }
    } else {
      currentPromoStreak = 0;
    }
  }

  if (maxPromoStreak >= 3) {
    alerts.push({
      id: "consecutive-promo",
      severity: "warning",
      message: `${maxPromoStreak} Promo posts in a row — mix in a Tip or Proof post`,
      fixPrompt:
        "Suggest a Tip or Proof / Case Study post to break up my back-to-back Promo posts.",
    });
  }

  // 4. Missing Proof / Case Study pillar in current month
  const monthPrefix = `${monthCursor.getFullYear()}-${String(
    monthCursor.getMonth() + 1,
  ).padStart(2, "0")}`;
  const monthPosts = posts.filter((post) => {
    const dayKey = getPostDayKey(post);
    return dayKey !== null && dayKey.startsWith(monthPrefix);
  });

  if (
    (plan.pillarMix.proof ?? 0) > 0 &&
    monthPosts.length >= 3 &&
    !monthPosts.some((post) => post.contentPillar === "proof")
  ) {
    const monthLabel = monthCursor.toLocaleString(undefined, {
      month: "long",
      year: "numeric",
    });
    alerts.push({
      id: "missing-proof-pillar",
      severity: "info",
      message: "No Proof / Case Study scheduled this month",
      fixPrompt: `Suggest a Proof / Case Study post idea for ${monthLabel}.`,
    });
  }

  return alerts;
}

export function findNextBestSlot(
  platform: SocialPlatform,
  allPosts: SocialPostRecord[],
  plan: PostingPlanConfig,
  pillar?: ContentPillar,
  nowMs = Date.now(),
  boostedHoursByPlatform?: Partial<Record<SocialPlatform, string[]>>,
): SuggestedSlot {
  const { orderedHours, boostedSet } = getOrderedHoursForPlatform(
    platform,
    plan,
    boostedHoursByPlatform,
  );
  const platformLabel = PLATFORM_META[platform].label;
  const target = plan.weeklyTargets[platform] ?? 0;

  const nonPublishedSamePlatformMs: number[] = [];
  const weeklyPlatformCounts = new Map<string, number>();
  const promoDayKeys = new Set<string>();

  for (const post of allPosts) {
    const dayKey = getPostDayKey(post);
    if (dayKey) {
      if (post.contentPillar === "promo") {
        promoDayKeys.add(dayKey);
      }
      if (post.platform === platform) {
        const weekKey = getWeekKeyFromDayKey(dayKey);
        if (weekKey) {
          weeklyPlatformCounts.set(
            weekKey,
            (weeklyPlatformCounts.get(weekKey) ?? 0) + 1,
          );
        }
      }
    }

    if (post.platform === platform && post.status !== "published") {
      const ms = parseScheduledMs(post.scheduledAt);
      if (ms !== null) {
        nonPublishedSamePlatformMs.push(ms);
      }
    }
  }

  const baseDate = new Date(nowMs);
  const startDay = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
  );

  let tier2: SuggestedSlot | null = null;
  let tier3: SuggestedSlot | null = null;
  let tier4: SuggestedSlot | null = null;

  for (let dayOffset = 0; dayOffset < SLOT_SEARCH_DAYS; dayOffset++) {
    const candidateDate = new Date(
      startDay.getFullYear(),
      startDay.getMonth(),
      startDay.getDate() + dayOffset,
    );
    const dayKey = formatDayKey(candidateDate);
    const weekKey = formatDayKey(getStartOfWeekMonday(candidateDate));
    const weekCount = weeklyPlatformCounts.get(weekKey) ?? 0;
    const underWeeklyTarget = target > 0 && weekCount < target;
    const avoidsSameDayPromo = pillar !== "promo" || !promoDayKeys.has(dayKey);

    for (const time of orderedHours) {
      const slotMs = buildSlotMs(dayKey, time);
      if (slotMs === null || slotMs < nowMs + MIN_FUTURE_LEAD_MS) continue;

      const collides = nonPublishedSamePlatformMs.some(
        (existingMs) => Math.abs(existingMs - slotMs) < SAME_PLATFORM_MIN_GAP_MS,
      );
      if (collides) continue;

      const scheduledAt = combineScheduledAt(dayKey, time);
      const promoNote =
        pillar === "promo" && avoidsSameDayPromo
          ? " · spaced from other promos"
          : "";
      const boostedPrefix = boostedSet.has(time)
        ? `Top-performing ${time} slot · based on your results`
        : null;

      if (underWeeklyTarget && avoidsSameDayPromo) {
        return {
          dayKey,
          time,
          scheduledAt,
          reason: boostedPrefix
            ? `${boostedPrefix}${promoNote}`
            : `Best ${platformLabel} time · under weekly target${promoNote}`,
        };
      }

      if (!tier2 && avoidsSameDayPromo) {
        tier2 = {
          dayKey,
          time,
          scheduledAt,
          reason: boostedPrefix
            ? `${boostedPrefix}${promoNote}`
            : `Next open ${platformLabel} slot${promoNote}`,
        };
      } else if (!tier3 && underWeeklyTarget) {
        tier3 = {
          dayKey,
          time,
          scheduledAt,
          reason: boostedPrefix
            ? `${boostedPrefix} · under weekly target`
            : `Best ${platformLabel} time · under weekly target`,
        };
      } else if (!tier4) {
        tier4 = {
          dayKey,
          time,
          scheduledAt,
          reason: boostedPrefix
            ? `${boostedPrefix}`
            : `Next collision-free ${platformLabel} slot`,
        };
      }
    }
  }

  if (tier2) return tier2;
  if (tier3) return tier3;
  if (tier4) return tier4;

  const fallbackDate = new Date(
    startDay.getFullYear(),
    startDay.getMonth(),
    startDay.getDate() + SLOT_SEARCH_DAYS,
  );
  const fallbackDayKey = formatDayKey(fallbackDate);
  const fallbackTime = orderedHours[0] ?? "09:00";
  return {
    dayKey: fallbackDayKey,
    time: fallbackTime,
    scheduledAt: combineScheduledAt(fallbackDayKey, fallbackTime),
    reason: boostedSet.has(fallbackTime)
      ? `Top-performing ${fallbackTime} slot · based on your results`
      : `Next available ${platformLabel} slot beyond 4 weeks`,
  };
}

function interleavePostsByPillar(
  posts: SocialPostRecord[],
): SocialPostRecord[] {
  const buckets = new Map<ContentPillar | "untagged", SocialPostRecord[]>();
  for (const key of INTERLEAVE_PILLAR_KEYS) {
    buckets.set(key, []);
  }

  for (const post of posts) {
    const key: ContentPillar | "untagged" = post.contentPillar ?? "untagged";
    const bucket = buckets.get(key);
    if (bucket) bucket.push(post);
  }

  const ordered: SocialPostRecord[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const key of INTERLEAVE_PILLAR_KEYS) {
      const bucket = buckets.get(key);
      if (bucket && bucket.length > 0) {
        const next = bucket.shift();
        if (next) {
          ordered.push(next);
          added = true;
        }
      }
    }
  }
  return ordered;
}

export function buildBulkScheduleProposal(
  inboxPosts: SocialPostRecord[],
  allPosts: SocialPostRecord[],
  plan: PostingPlanConfig,
  nowMs = Date.now(),
  boostedHoursByPlatform?: Partial<Record<SocialPlatform, string[]>>,
): BulkScheduleItem[] {
  const eligible = inboxPosts.filter(
    (post) => post.status !== "published" && !post.scheduledAt?.trim(),
  );
  if (eligible.length === 0) return [];

  const interleaved = interleavePostsByPillar(eligible);
  const virtualPosts: SocialPostRecord[] = [...allPosts];
  const proposal: BulkScheduleItem[] = [];

  for (const post of interleaved) {
    const slot = findNextBestSlot(
      post.platform,
      virtualPosts,
      plan,
      post.contentPillar,
      nowMs,
      boostedHoursByPlatform,
    );

    proposal.push({
      postId: post._id,
      title: post.title,
      platform: post.platform,
      contentPillar: post.contentPillar,
      suggestedScheduledAt: slot.scheduledAt,
      dayKey: slot.dayKey,
      time: slot.time,
      reason: slot.reason,
      statusBefore: post.status,
    });

    const existingIdx = virtualPosts.findIndex((p) => p._id === post._id);
    const virtualCopy: SocialPostRecord = {
      ...post,
      scheduledAt: slot.scheduledAt,
    };
    if (existingIdx >= 0) {
      virtualPosts[existingIdx] = virtualCopy;
    } else {
      virtualPosts.push(virtualCopy);
    }
  }

  return proposal;
}
