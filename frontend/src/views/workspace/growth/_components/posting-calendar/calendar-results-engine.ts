import type { SocialPlatform } from "../social-templates.ts";
import {
  CONTENT_PILLAR_ORDER,
  DEFAULT_POSTING_PLAN,
  parseScheduledParts,
  type ContentPillar,
  type SocialPostMetrics,
  type SocialPostRecord,
} from "./calendar-types.ts";

export const MIN_RESULTS_FOR_INSIGHTS = 3;

const MIN_PILLAR_MIX_FLOOR = 5;
const MAX_BOOSTED_HOURS_PER_PLATFORM = 3;

export type ResultsTopPost = {
  post: SocialPostRecord;
  score: number;
  rate: number | null;
};

export type PillarResultStat = {
  pillar: ContentPillar;
  count: number;
  avgScore: number;
};

export type PlatformResultStat = {
  platform: SocialPlatform;
  count: number;
  avgScore: number;
};

export type BestTimeResultStat = {
  platform: SocialPlatform;
  time: string;
  count: number;
  avgScore: number;
};

export type ResultsSummary = {
  loggedCount: number;
  hasEnoughData: boolean;
  remainingNeeded: number;
  totalReach: number;
  averageScore: number;
  topPosts: ResultsTopPost[];
  pillarStats: PillarResultStat[];
  platformStats: PlatformResultStat[];
  bestTimeStats: BestTimeResultStat[];
  boostedHoursByPlatform: Partial<Record<SocialPlatform, string[]>>;
  suggestedPillarMix: Record<ContentPillar, number> | null;
};

function toNonNegativeFinite(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeEngagementScore(
  metrics?: SocialPostMetrics | null,
): number {
  if (!metrics) return 0;
  const likes = toNonNegativeFinite(metrics.likes) ?? 0;
  const comments = toNonNegativeFinite(metrics.comments) ?? 0;
  const saves = toNonNegativeFinite(metrics.saves) ?? 0;
  const shares = toNonNegativeFinite(metrics.shares) ?? 0;
  const clicks = toNonNegativeFinite(metrics.clicks) ?? 0;
  return likes + comments * 2 + saves * 3 + shares * 3 + clicks * 2;
}

export function computeEngagementRate(
  metrics?: SocialPostMetrics | null,
): number | null {
  const reach = toNonNegativeFinite(metrics?.reach);
  if (reach === null || reach <= 0) return null;
  const score = computeEngagementScore(metrics);
  return roundOneDecimal((score / reach) * 100);
}

export function hasLoggedMetrics(post: SocialPostRecord): boolean {
  const m = post.metrics;
  if (!m) return false;
  return (
    toNonNegativeFinite(m.reach) !== null ||
    toNonNegativeFinite(m.likes) !== null ||
    toNonNegativeFinite(m.comments) !== null ||
    toNonNegativeFinite(m.saves) !== null ||
    toNonNegativeFinite(m.shares) !== null ||
    toNonNegativeFinite(m.clicks) !== null
  );
}

export function isWinnerPost(
  post: SocialPostRecord,
  averageScore: number,
): boolean {
  return (
    hasLoggedMetrics(post) &&
    averageScore > 0 &&
    computeEngagementScore(post.metrics) >= averageScore * 1.25
  );
}

function getPostTimeSlot(post: SocialPostRecord): string | null {
  const sched = parseScheduledParts(post.scheduledAt);
  if (sched?.time && /^([01]\d|2[0-3]):[0-5]\d$/.test(sched.time)) {
    return sched.time;
  }
  const pub = parseScheduledParts(post.publishedAt);
  if (pub?.time && /^([01]\d|2[0-3]):[0-5]\d$/.test(pub.time)) {
    return pub.time;
  }
  return null;
}

function buildSuggestedPillarMix(
  pillarStats: PillarResultStat[],
  averageScore: number,
): Record<ContentPillar, number> {
  const baseline = DEFAULT_POSTING_PLAN.pillarMix;
  if (averageScore <= 0 || pillarStats.length === 0) {
    return { ...baseline };
  }

  const statByPillar = new Map<ContentPillar, PillarResultStat>();
  for (const stat of pillarStats) {
    statByPillar.set(stat.pillar, stat);
  }

  // Gently blend baseline weights with relative performance (clamped so outliers stay balanced).
  const rawWeights: Record<ContentPillar, number> = {
    tips: baseline.tips,
    proof: baseline.proof,
    promo: baseline.promo,
    bts: baseline.bts,
    engagement: baseline.engagement,
  };

  for (const pillar of CONTENT_PILLAR_ORDER) {
    const stat = statByPillar.get(pillar);
    if (!stat) continue;
    const ratio = Math.min(2.2, Math.max(0.4, stat.avgScore / averageScore));
    const multiplier = 0.6 + 0.4 * ratio;
    rawWeights[pillar] = Math.max(1, baseline[pillar] * multiplier);
  }

  // Guarantee floor >= MIN_PILLAR_MIX_FLOOR% and exact sum === 100 via iterative pinning + largest remainder.
  const locked = new Map<ContentPillar, number>();
  let settled = false;

  while (!settled) {
    settled = true;
    const unlocked = CONTENT_PILLAR_ORDER.filter((p) => !locked.has(p));
    const lockedTotal = Array.from(locked.values()).reduce((s, v) => s + v, 0);
    const remainingPool = 100 - lockedTotal;
    const unlockedWeightSum = unlocked.reduce(
      (sum, p) => sum + rawWeights[p],
      0,
    );

    if (unlockedWeightSum <= 0) break;

    for (const pillar of unlocked) {
      const share = (rawWeights[pillar] / unlockedWeightSum) * remainingPool;
      if (share < MIN_PILLAR_MIX_FLOOR) {
        locked.set(pillar, MIN_PILLAR_MIX_FLOOR);
        settled = false;
      }
    }
  }

  const result: Record<ContentPillar, number> = {
    tips: 0,
    proof: 0,
    promo: 0,
    bts: 0,
    engagement: 0,
  };
  let lockedTotal = 0;
  for (const [pillar, value] of locked.entries()) {
    result[pillar] = value;
    lockedTotal += value;
  }

  const unlocked = CONTENT_PILLAR_ORDER.filter((p) => !locked.has(p));
  const pool = 100 - lockedTotal;
  const weightSum = unlocked.reduce((sum, p) => sum + rawWeights[p], 0);

  if (unlocked.length === 0 || weightSum <= 0) {
    return { ...baseline };
  }

  const quotas = unlocked.map((pillar) => {
    const exact = (rawWeights[pillar] / weightSum) * pool;
    const whole = Math.floor(exact);
    return {
      pillar,
      whole,
      remainder: exact - whole,
      weight: rawWeights[pillar],
    };
  });

  let leftover = pool - quotas.reduce((sum, q) => sum + q.whole, 0);
  const byRemainder = [...quotas].sort(
    (a, b) =>
      b.remainder - a.remainder ||
      b.weight - a.weight ||
      CONTENT_PILLAR_ORDER.indexOf(a.pillar) -
        CONTENT_PILLAR_ORDER.indexOf(b.pillar),
  );

  for (let i = 0; leftover > 0; i++) {
    byRemainder[i % byRemainder.length].whole += 1;
    leftover -= 1;
  }

  for (const quota of quotas) {
    result[quota.pillar] = quota.whole;
  }

  return result;
}

export function computeResultsSummary(
  posts: SocialPostRecord[],
): ResultsSummary {
  const scored: ResultsTopPost[] = posts
    .filter(hasLoggedMetrics)
    .map((post) => ({
      post,
      score: computeEngagementScore(post.metrics),
      rate: computeEngagementRate(post.metrics),
    }));

  const loggedCount = scored.length;
  const hasEnoughData = loggedCount >= MIN_RESULTS_FOR_INSIGHTS;
  const remainingNeeded = Math.max(0, MIN_RESULTS_FOR_INSIGHTS - loggedCount);

  const totalReach = scored.reduce(
    (sum, entry) => sum + (toNonNegativeFinite(entry.post.metrics?.reach) ?? 0),
    0,
  );
  const totalScore = scored.reduce((sum, entry) => sum + entry.score, 0);
  const averageScore =
    loggedCount > 0 ? roundOneDecimal(totalScore / loggedCount) : 0;

  const topPosts = [...scored]
    .sort(
      (a, b) =>
        b.score - a.score || b.post.updatedAt.localeCompare(a.post.updatedAt),
    )
    .slice(0, 3);

  const pillarTotals = new Map<
    ContentPillar,
    { count: number; sum: number }
  >();
  const platformTotals = new Map<
    SocialPlatform,
    { count: number; sum: number }
  >();
  const timeTotals = new Map<
    string,
    { platform: SocialPlatform; time: string; count: number; sum: number }
  >();

  for (const entry of scored) {
    const { post, score } = entry;

    if (post.contentPillar) {
      const current = pillarTotals.get(post.contentPillar) ?? {
        count: 0,
        sum: 0,
      };
      current.count += 1;
      current.sum += score;
      pillarTotals.set(post.contentPillar, current);
    }

    const platformAgg = platformTotals.get(post.platform) ?? {
      count: 0,
      sum: 0,
    };
    platformAgg.count += 1;
    platformAgg.sum += score;
    platformTotals.set(post.platform, platformAgg);

    const time = getPostTimeSlot(post);
    if (time) {
      const key = `${post.platform}|${time}`;
      const timeAgg = timeTotals.get(key) ?? {
        platform: post.platform,
        time,
        count: 0,
        sum: 0,
      };
      timeAgg.count += 1;
      timeAgg.sum += score;
      timeTotals.set(key, timeAgg);
    }
  }

  const pillarStats: PillarResultStat[] = Array.from(pillarTotals.entries())
    .map(([pillar, agg]) => ({
      pillar,
      count: agg.count,
      avgScore: roundOneDecimal(agg.sum / agg.count),
    }))
    .sort(
      (a, b) =>
        b.avgScore - a.avgScore ||
        b.count - a.count ||
        CONTENT_PILLAR_ORDER.indexOf(a.pillar) -
          CONTENT_PILLAR_ORDER.indexOf(b.pillar),
    );

  const platformStats: PlatformResultStat[] = Array.from(
    platformTotals.entries(),
  )
    .map(([platform, agg]) => ({
      platform,
      count: agg.count,
      avgScore: roundOneDecimal(agg.sum / agg.count),
    }))
    .sort(
      (a, b) =>
        b.avgScore - a.avgScore ||
        b.count - a.count ||
        a.platform.localeCompare(b.platform),
    );

  const bestTimeStats: BestTimeResultStat[] = Array.from(timeTotals.values())
    .map((agg) => ({
      platform: agg.platform,
      time: agg.time,
      count: agg.count,
      avgScore: roundOneDecimal(agg.sum / agg.count),
    }))
    .sort(
      (a, b) =>
        b.avgScore - a.avgScore ||
        b.count - a.count ||
        a.time.localeCompare(b.time),
    );

  const boostedHoursByPlatform: Partial<Record<SocialPlatform, string[]>> = {};
  for (const [platform, agg] of platformTotals.entries()) {
    if (agg.count < MIN_RESULTS_FOR_INSIGHTS) continue;
    const winningTimes = bestTimeStats
      .filter((stat) => stat.platform === platform && stat.avgScore > 0)
      .slice(0, MAX_BOOSTED_HOURS_PER_PLATFORM)
      .map((stat) => stat.time);
    if (winningTimes.length > 0) {
      boostedHoursByPlatform[platform] = winningTimes;
    }
  }

  const suggestedPillarMix = hasEnoughData
    ? buildSuggestedPillarMix(pillarStats, averageScore)
    : null;

  return {
    loggedCount,
    hasEnoughData,
    remainingNeeded,
    totalReach,
    averageScore,
    topPosts,
    pillarStats,
    platformStats,
    bestTimeStats,
    boostedHoursByPlatform,
    suggestedPillarMix,
  };
}
