import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { SocialCanvasElement } from "../social-canvas-types.ts";
import {
  renderSlideToPngDataUrl,
  type EditableSocialSlide,
  type SocialAspectRatio,
  type SocialFormat,
  type SocialPlatform,
  type SocialStatus,
} from "../social-templates.ts";

export type ContentPillar =
  | "tips"
  | "promo"
  | "proof"
  | "bts"
  | "engagement";

export const CONTENT_PILLAR_ORDER: ContentPillar[] = [
  "tips",
  "proof",
  "promo",
  "bts",
  "engagement",
];

export const CONTENT_PILLAR_META: Record<
  ContentPillar,
  { label: string; shortLabel: string; dot: string; badge: string }
> = {
  tips: {
    label: "Tips",
    shortLabel: "Tips",
    dot: "bg-emerald-500",
    badge:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  proof: {
    label: "Proof / Case Study",
    shortLabel: "Proof",
    dot: "bg-sky-500",
    badge: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  promo: {
    label: "Promo / Offer",
    shortLabel: "Promo",
    dot: "bg-amber-500",
    badge:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  bts: {
    label: "Behind the Scenes",
    shortLabel: "BTS",
    dot: "bg-violet-500",
    badge:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  },
  engagement: {
    label: "Engagement",
    shortLabel: "Engage",
    dot: "bg-rose-500",
    badge: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
};

export type EvergreenIntervalDays = 30 | 60 | 90;

export type SocialPostMetrics = {
  reach?: number;
  likes?: number;
  comments?: number;
  saves?: number;
  shares?: number;
  clicks?: number;
  recordedAt: string;
};

export type SocialRemindersConfig = {
  enabled: boolean;
  leadMinutes: 15 | 30 | 60;
  inAppBell: boolean;
  whatsappEnabled: boolean;
  emailEnabled: boolean;
  recipientUserId?: string;
};

export type ReminderRecipientOption = {
  userId: string;
  name: string;
  hasPhone: boolean;
  hasEmail: boolean;
};

export const DEFAULT_REMINDERS_CONFIG: SocialRemindersConfig = {
  enabled: true,
  leadMinutes: 30,
  inAppBell: true,
  whatsappEnabled: false,
  emailEnabled: false,
};

export type PostingPlanConfig = {
  timezone?: string;
  weeklyTargets: Record<SocialPlatform, number>;
  pillarMix: Record<ContentPillar, number>;
  preferredHours?: Record<SocialPlatform, string[]>;
  reminders?: SocialRemindersConfig;
  updatedAt?: string;
};

export type SocialPostRecord = {
  _id: string;
  title: string;
  platform: SocialPlatform;
  format: SocialFormat;
  status: SocialStatus;
  contentPillar?: ContentPillar;
  firstComment?: string;
  scheduledAt?: string;
  publishedAt?: string;
  reviewNote?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  campaignId?: string;
  evergreenEnabled?: boolean;
  evergreenIntervalDays?: EvergreenIntervalDays;
  evergreenSourcePostId?: string;
  evergreenCycle?: number;
  evergreenNextQueuedAt?: string;
  publishError?: string;
  publishAttempts?: number;
  lastPublishAttemptAt?: string;
  externalPostUrl?: string;
  reminderSentFor?: string;
  overdueAlertSentFor?: string;
  metrics?: SocialPostMetrics;
  templateId: string;
  caption: string;
  hashtags: string[];
  videoScript?: string;
  brandHandle?: string;
  aspectRatio: SocialAspectRatio;
  slides: Array<{
    id: string;
    eyebrow?: string;
    headline: string;
    body?: string;
    cta?: string;
    imageStorageId?: string;
    imageUrl?: string | null;
    backgroundColor: string;
    textColor: string;
    accentColor: string;
    layout: string;
    overlayOpacity?: number;
    elements?: SocialCanvasElement[];
  }>;
  updatedAt: string;
};

export type CampaignOption = {
  id: Id<"marketingCampaigns">;
  name: string;
  status?: string | null;
};

export type CalendarViewMode = "month" | "week" | "queue" | "grid";

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export const PLATFORM_META: Record<
  SocialPlatform,
  { label: string; shortLabel: string; dot: string; badge: string }
> = {
  instagram: {
    label: "Instagram",
    shortLabel: "IG",
    dot: "bg-pink-500",
    badge: "border-pink-500/30 bg-pink-500/10 text-pink-700 dark:text-pink-300",
  },
  tiktok: {
    label: "TikTok",
    shortLabel: "TT",
    dot: "bg-cyan-500",
    badge: "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
  },
  facebook: {
    label: "Facebook",
    shortLabel: "FB",
    dot: "bg-blue-500",
    badge: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  linkedin: {
    label: "LinkedIn",
    shortLabel: "IN",
    dot: "bg-sky-600",
    badge: "border-sky-600/30 bg-sky-600/10 text-sky-700 dark:text-sky-300",
  },
};

export const STATUS_META: Record<
  SocialStatus | "failed",
  { label: string; dot: string; badge: string }
> = {
  idea: {
    label: "Idea",
    dot: "bg-slate-400",
    badge: "border-slate-400/30 bg-slate-500/10 text-slate-700 dark:text-slate-300",
  },
  draft: {
    label: "Draft",
    dot: "bg-zinc-400",
    badge: "border-zinc-400/35 bg-zinc-500/10 text-zinc-700 dark:text-zinc-300",
  },
  needs_review: {
    label: "Needs Review",
    dot: "bg-amber-500",
    badge: "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  approved: {
    label: "Approved",
    dot: "bg-teal-500",
    badge: "border-teal-500/35 bg-teal-500/10 text-teal-700 dark:text-teal-300",
  },
  scheduled: {
    label: "Scheduled",
    dot: "bg-blue-500",
    badge: "border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  published: {
    label: "Published",
    dot: "bg-emerald-500",
    badge: "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  failed: {
    label: "Failed",
    dot: "bg-rose-500",
    badge: "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
};

export const BEST_TIMES_BY_PLATFORM: Record<SocialPlatform, readonly string[]> = {
  instagram: ["09:00", "12:00", "19:00"],
  tiktok: ["11:00", "18:00", "21:00"],
  linkedin: ["08:30", "12:00", "17:00"],
  facebook: ["09:00", "13:00", "19:00"],
};

export const DEFAULT_POSTING_PLAN: PostingPlanConfig = {
  weeklyTargets: {
    instagram: 4,
    linkedin: 3,
    tiktok: 3,
    facebook: 2,
  },
  pillarMix: {
    tips: 35,
    proof: 25,
    promo: 20,
    bts: 10,
    engagement: 10,
  },
  preferredHours: {
    instagram: [...BEST_TIMES_BY_PLATFORM.instagram],
    tiktok: [...BEST_TIMES_BY_PLATFORM.tiktok],
    linkedin: [...BEST_TIMES_BY_PLATFORM.linkedin],
    facebook: [...BEST_TIMES_BY_PLATFORM.facebook],
  },
};

function isValidIanaTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function resolveWorkspaceTimezone(tz?: string | null): string {
  const candidate = tz?.trim();
  if (candidate && isValidIanaTimezone(candidate)) {
    return candidate;
  }
  try {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (local && isValidIanaTimezone(local)) return local;
  } catch {
    // Fall back to UTC below
  }
  return "UTC";
}

export function formatTimezoneLabel(tz?: string | null): string {
  const resolved = resolveWorkspaceTimezone(tz);
  if (resolved === "UTC") return "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: resolved,
      timeZoneName: "shortOffset",
    }).formatToParts(new Date());
    const offset = parts.find((p) => p.type === "timeZoneName")?.value?.trim();
    if (offset) {
      return `${resolved} · ${offset}`;
    }
  } catch {
    // Fall back to resolved name
  }
  return resolved;
}

export const CLICKABLE_CARD_CLASSES =
  "cursor-pointer rounded-xl border border-border/70 bg-card transition-colors hover:border-primary/40 hover:bg-foreground/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export const CALM_PILL_TAB_BASE =
  "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export const CALM_PILL_TAB_ACTIVE =
  "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]";

export const CALM_PILL_TAB_INACTIVE =
  "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground";

export function formatDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDayKey(dayKey: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const dt = parseDayKey(dayKey);
  if (!dt) return dayKey;
  dt.setDate(dt.getDate() + deltaDays);
  return formatDayKey(dt);
}

export function getStartOfWeekMonday(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - offset);
  return copy;
}

export function parseScheduledParts(
  scheduledAt?: string,
): { dayKey: string; time: string } | null {
  if (!scheduledAt) return null;
  const trimmed = scheduledAt.trim();
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(trimmed);
  if (!match) return null;
  return {
    dayKey: match[1],
    time: match[2] ?? "09:00",
  };
}

export function combineScheduledAt(dayKey: string, time: string): string {
  const cleanDay = dayKey.trim().slice(0, 10);
  const cleanTime = /^\d{2}:\d{2}$/.test(time.trim()) ? time.trim() : "09:00";
  return `${cleanDay}T${cleanTime}`;
}

export function getPostDayKey(post: SocialPostRecord): string | null {
  const sched = parseScheduledParts(post.scheduledAt);
  if (sched) return sched.dayKey;
  const pub = parseScheduledParts(post.publishedAt);
  if (pub && post.status === "published") return pub.dayKey;
  return null;
}

export function formatFriendlyDate(dayKey: string): string {
  const dt = parseDayKey(dayKey);
  if (!dt) return dayKey;
  return dt.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatShortDate(dayKey: string): string {
  const dt = parseDayKey(dayKey);
  if (!dt) return dayKey;
  return dt.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function toEditableSlide(
  slide: SocialPostRecord["slides"][number],
): EditableSocialSlide {
  return {
    id: slide.id,
    eyebrow: slide.eyebrow ?? "",
    headline: slide.headline,
    body: slide.body ?? "",
    cta: slide.cta ?? "",
    imageStorageId: slide.imageStorageId,
    imageUrl: slide.imageUrl,
    backgroundColor: slide.backgroundColor,
    textColor: slide.textColor,
    accentColor: slide.accentColor,
    layout: slide.layout,
    overlayOpacity: slide.overlayOpacity,
    elements: slide.elements,
  };
}

export function getPostCaptionWithTags(post: SocialPostRecord): string {
  const tags = post.hashtags
    .map((h) => h.trim().replace(/^#+/, ""))
    .filter(Boolean)
    .map((h) => `#${h}`)
    .join(" ");
  return [post.caption.trim(), tags].filter(Boolean).join("\n\n");
}

export async function downloadPostSlidePng(
  post: SocialPostRecord,
  slideIndex = 0,
): Promise<void> {
  const safeIndex = Math.min(Math.max(0, slideIndex), Math.max(0, post.slides.length - 1));
  const slide = post.slides[safeIndex];
  if (!slide) return;
  const dataUrl = await renderSlideToPngDataUrl(toEditableSlide(slide), {
    aspectRatio: post.aspectRatio,
    brandHandle: post.brandHandle,
    slideIndex: safeIndex,
    totalSlides: post.slides.length,
  });
  const slug = (post.title || "social-post")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = `${slug || "social-post"}-slide-${safeIndex + 1}.png`;
  a.click();
}

export type BusyDayCluster = {
  dayKey: string;
  platform: SocialPlatform;
  count: number;
};

export type EmptyDayStreak = {
  startKey: string;
  endKey: string;
  length: number;
};

export type CalendarInsights = {
  totalCount: number;
  scheduledCount: number;
  draftCount: number;
  needsReviewCount: number;
  approvedCount: number;
  publishedCount: number;
  unscheduledCount: number;
  busyDays: BusyDayCluster[];
  busyDayPlatforms: Map<string, Set<SocialPlatform>>;
  emptyStreaks: EmptyDayStreak[];
  longestGap: EmptyDayStreak | null;
  gapHint: string | null;
  summaryLine: string;
  aiPromptSummary: string;
};

export function computeCalendarInsights(
  posts: SocialPostRecord[],
  monthCursor: Date,
): CalendarInsights {
  const scheduledCount = posts.filter((p) => p.status === "scheduled").length;
  const draftCount = posts.filter((p) => p.status === "draft" || p.status === "idea").length;
  const needsReviewCount = posts.filter((p) => p.status === "needs_review").length;
  const approvedCount = posts.filter((p) => p.status === "approved").length;
  const publishedCount = posts.filter((p) => p.status === "published").length;
  const unscheduledCount = posts.filter((p) => !p.scheduledAt?.trim()).length;

  const dayPlatformCounts = new Map<string, Map<SocialPlatform, number>>();
  const activeDayKeys = new Set<string>();

  for (const post of posts) {
    const dayKey = getPostDayKey(post);
    if (!dayKey) continue;
    activeDayKeys.add(dayKey);
    const inner = dayPlatformCounts.get(dayKey) ?? new Map<SocialPlatform, number>();
    inner.set(post.platform, (inner.get(post.platform) ?? 0) + 1);
    dayPlatformCounts.set(dayKey, inner);
  }

  const busyDays: BusyDayCluster[] = [];
  const busyDayPlatforms = new Map<string, Set<SocialPlatform>>();

  for (const [dayKey, platMap] of dayPlatformCounts.entries()) {
    for (const [platform, count] of platMap.entries()) {
      if (count >= 2) {
        busyDays.push({ dayKey, platform, count });
        const set = busyDayPlatforms.get(dayKey) ?? new Set<SocialPlatform>();
        set.add(platform);
        busyDayPlatforms.set(dayKey, set);
      }
    }
  }
  busyDays.sort((a, b) => a.dayKey.localeCompare(b.dayKey));

  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const emptyStreaks: EmptyDayStreak[] = [];
  let runStart: string | null = null;
  let runEnd: string | null = null;
  let runLen = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const key = formatDayKey(new Date(year, month, d));
    if (!activeDayKeys.has(key)) {
      if (runStart === null) {
        runStart = key;
        runLen = 1;
      } else {
        runLen += 1;
      }
      runEnd = key;
    } else {
      if (runStart && runEnd && runLen >= 4) {
        emptyStreaks.push({ startKey: runStart, endKey: runEnd, length: runLen });
      }
      runStart = null;
      runEnd = null;
      runLen = 0;
    }
  }
  if (runStart && runEnd && runLen >= 4) {
    emptyStreaks.push({ startKey: runStart, endKey: runEnd, length: runLen });
  }

  const longestGap =
    emptyStreaks.length > 0
      ? emptyStreaks.reduce((best, cur) => (cur.length > best.length ? cur : best))
      : null;

  const gapHint = longestGap ? `${longestGap.length} open days in a row` : null;

  const summaryLine = `${scheduledCount} scheduled · ${draftCount} drafts · ${needsReviewCount} need review`;

  const monthLabel = monthCursor.toLocaleString(undefined, {
    month: "long",
    year: "numeric",
  });

  const notes: string[] = [
    `Help me balance and fill my ${monthLabel} posting calendar.`,
    `Right now: ${scheduledCount} scheduled, ${draftCount} drafts/ideas, ${needsReviewCount} waiting for review, ${approvedCount} approved, ${publishedCount} published, and ${unscheduledCount} without a date yet.`,
  ];

  if (emptyStreaks.length > 0) {
    const formatted = emptyStreaks
      .slice(0, 3)
      .map(
        (g) =>
          `${formatShortDate(g.startKey)}–${formatShortDate(g.endKey)} (${g.length} open days)`,
      )
      .join(", ");
    notes.push(`Open stretches with no posts: ${formatted}.`);
  }

  if (busyDays.length > 0) {
    const formatted = busyDays
      .slice(0, 3)
      .map(
        (b) =>
          `${formatShortDate(b.dayKey)} (${b.count} ${PLATFORM_META[b.platform].label} posts)`,
      )
      .join(", ");
    notes.push(`Crowded days to consider spreading out: ${formatted}.`);
  }

  notes.push(
    "Suggest simple post ideas to fill the open gaps and balance my week across platforms.",
  );

  return {
    totalCount: posts.length,
    scheduledCount,
    draftCount,
    needsReviewCount,
    approvedCount,
    publishedCount,
    unscheduledCount,
    busyDays,
    busyDayPlatforms,
    emptyStreaks,
    longestGap,
    gapHint,
    summaryLine,
    aiPromptSummary: notes.join(" "),
  };
}
