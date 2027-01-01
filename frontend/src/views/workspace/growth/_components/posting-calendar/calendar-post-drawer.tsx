import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Files,
  MessageSquareWarning,
  Repeat2,
  RotateCcw,
  Sparkles,
  ThumbsUp,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { SocialStatus } from "../social-templates.ts";
import { SocialSlideCanvas } from "../social-post-preview.tsx";
import {
  computeEngagementRate,
  computeEngagementScore,
  isWinnerPost,
} from "./calendar-results-engine.ts";
import {
  evaluatePostReadiness,
  findNextBestSlot,
} from "./calendar-smart-engine.ts";
import {
  BEST_TIMES_BY_PLATFORM,
  CONTENT_PILLAR_META,
  CONTENT_PILLAR_ORDER,
  DEFAULT_POSTING_PLAN,
  DEFAULT_REMINDERS_CONFIG,
  PLATFORM_META,
  STATUS_META,
  combineScheduledAt,
  formatDayKey,
  formatFriendlyDate,
  formatTimezoneLabel,
  getPostCaptionWithTags,
  parseScheduledParts,
  toEditableSlide,
  type CampaignOption,
  type ContentPillar,
  type EvergreenIntervalDays,
  type PostingPlanConfig,
  type SocialPostMetrics,
  type SocialPostRecord,
  type SocialRemindersConfig,
} from "./calendar-types.ts";

export type DrawerUpdatePayload = {
  scheduledAt?: string;
  status?: SocialStatus;
  reviewNote?: string;
  campaignId?: Id<"marketingCampaigns"> | null;
  contentPillar?: ContentPillar | null;
  firstComment?: string;
  evergreenEnabled?: boolean;
  evergreenIntervalDays?: EvergreenIntervalDays | null;
  externalPostUrl?: string;
};

export type SavePostResultsPayload = {
  externalPostUrl?: string;
  metrics: {
    reach?: number;
    likes?: number;
    comments?: number;
    saves?: number;
    shares?: number;
    clicks?: number;
  };
};

const EVERGREEN_INTERVALS: readonly EvergreenIntervalDays[] = [30, 60, 90];

function parseMetricInput(raw: string): {
  value: number | undefined;
  invalid: boolean;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { value: undefined, invalid: false };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) {
    return { value: undefined, invalid: true };
  }
  return { value: Math.round(num), invalid: false };
}

function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function formatReminderStatus(settings?: SocialRemindersConfig): string {
  const cfg = settings ?? DEFAULT_REMINDERS_CONFIG;
  if (!cfg.enabled) return "Reminders off";
  const channels: string[] = [];
  if (cfg.inAppBell) channels.push("Bell");
  if (cfg.whatsappEnabled) channels.push("WhatsApp");
  if (cfg.emailEnabled) channels.push("Email");
  if (channels.length === 0) return "Reminders off";
  const channelLabel =
    channels.length === 1
      ? channels[0]
      : channels.length === 2
        ? `${channels[0]} & ${channels[1]}`
        : `${channels[0]}, ${channels[1]} & ${channels[2]}`;
  return `${channelLabel} reminder ${cfg.leadMinutes} min before`;
}

function formatReviewAttribution(
  reviewedByName?: string,
  reviewedAt?: string,
): string | null {
  const name = reviewedByName?.trim();
  let when: string | null = null;
  if (reviewedAt?.trim()) {
    const dt = new Date(reviewedAt);
    if (!Number.isNaN(dt.getTime())) {
      when = dt.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
    }
  }
  const parts: string[] = [];
  if (name) parts.push(`From ${name}`);
  if (when) parts.push(when);
  return parts.length > 0 ? parts.join(" · ") : null;
}

const ALL_STATUSES: SocialStatus[] = [
  "idea",
  "draft",
  "needs_review",
  "approved",
  "scheduled",
  "failed",
  "published",
];

function DrawerBody({
  post,
  allPosts,
  plan,
  timezone,
  campaigns,
  averageScore,
  reminderSettings,
  onUpdate,
  onDuplicatePlusWeek,
  onDeletePost,
  onEditInStudio,
  onCopyCaption,
  onDownloadSlide,
  onAskGiaFix,
  onQueueRepeatNow,
  onSaveResults,
  onRetryFailed,
  onClose,
}: {
  post: SocialPostRecord;
  allPosts?: SocialPostRecord[];
  plan?: PostingPlanConfig;
  timezone?: string;
  campaigns: CampaignOption[];
  averageScore?: number;
  reminderSettings?: SocialRemindersConfig;
  onUpdate: (postId: string, patch: DrawerUpdatePayload) => Promise<void>;
  onDuplicatePlusWeek: (post: SocialPostRecord) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onEditInStudio: (post: SocialPostRecord) => void;
  onCopyCaption: (post: SocialPostRecord) => void;
  onDownloadSlide: (post: SocialPostRecord, slideIndex: number) => Promise<void>;
  onAskGiaFix?: (prompt: string) => void;
  onQueueRepeatNow?: (
    postId: string,
    intervalDays: EvergreenIntervalDays,
  ) => Promise<void>;
  onSaveResults?: (
    postId: string,
    payload: SavePostResultsPayload,
  ) => Promise<void>;
  onRetryFailed?: (postId: string, scheduledAt?: string) => Promise<void>;
  onClose: () => void;
}) {
  const initialParts = parseScheduledParts(post.scheduledAt);
  const [slideIndex, setSlideIndex] = useState(0);
  const [dateValue, setDateValue] = useState(
    initialParts?.dayKey ?? formatDayKey(new Date()),
  );
  const [timeValue, setTimeValue] = useState(
    initialParts?.time ??
      plan?.preferredHours?.[post.platform]?.[0] ??
      BEST_TIMES_BY_PLATFORM[post.platform][0],
  );
  const [firstCommentDraft, setFirstCommentDraft] = useState(
    post.firstComment ?? "",
  );
  const [reachDraft, setReachDraft] = useState(
    post.metrics?.reach !== undefined ? String(post.metrics.reach) : "",
  );
  const [likesDraft, setLikesDraft] = useState(
    post.metrics?.likes !== undefined ? String(post.metrics.likes) : "",
  );
  const [commentsDraft, setCommentsDraft] = useState(
    post.metrics?.comments !== undefined ? String(post.metrics.comments) : "",
  );
  const [savesDraft, setSavesDraft] = useState(
    post.metrics?.saves !== undefined ? String(post.metrics.saves) : "",
  );
  const [sharesDraft, setSharesDraft] = useState(
    post.metrics?.shares !== undefined ? String(post.metrics.shares) : "",
  );
  const [clicksDraft, setClicksDraft] = useState(
    post.metrics?.clicks !== undefined ? String(post.metrics.clicks) : "",
  );
  const [externalPostUrlDraft, setExternalPostUrlDraft] = useState(
    post.externalPostUrl ?? "",
  );
  const [changesOpen, setChangesOpen] = useState(false);
  const [reviewNoteDraft, setReviewNoteDraft] = useState(post.reviewNote ?? "");
  const [busy, setBusy] = useState(false);

  const evergreenInterval: EvergreenIntervalDays =
    post.evergreenIntervalDays ?? 30;
  const parsedMetrics = useMemo(() => {
    const reach = parseMetricInput(reachDraft);
    const likes = parseMetricInput(likesDraft);
    const comments = parseMetricInput(commentsDraft);
    const saves = parseMetricInput(savesDraft);
    const shares = parseMetricInput(sharesDraft);
    const clicks = parseMetricInput(clicksDraft);
    const hasNegative =
      reach.invalid ||
      likes.invalid ||
      comments.invalid ||
      saves.invalid ||
      shares.invalid ||
      clicks.invalid;
    const preview: SocialPostMetrics = {
      reach: reach.value,
      likes: likes.value,
      comments: comments.value,
      saves: saves.value,
      shares: shares.value,
      clicks: clicks.value,
      recordedAt: post.metrics?.recordedAt ?? "",
    };
    return {
      hasNegative,
      metrics: {
        reach: reach.value,
        likes: likes.value,
        comments: comments.value,
        saves: saves.value,
        shares: shares.value,
        clicks: clicks.value,
      },
      score: computeEngagementScore(preview),
      rate: computeEngagementRate(preview),
    };
  }, [
    reachDraft,
    likesDraft,
    commentsDraft,
    savesDraft,
    sharesDraft,
    clicksDraft,
    post.metrics?.recordedAt,
  ]);
  const trimmedExternalUrl = externalPostUrlDraft.trim();
  const hasInvalidExternalUrl =
    trimmedExternalUrl.length > 0 && !isSafeHttpUrl(trimmedExternalUrl);
  const showWinnerNudge =
    isWinnerPost(post, averageScore ?? 0) && !post.evergreenEnabled;
  const reminderStatusText = formatReminderStatus(
    reminderSettings ?? plan?.reminders,
  );

  const safeSlideIndex = Math.min(
    slideIndex,
    Math.max(0, post.slides.length - 1),
  );
  const activeSlide = post.slides[safeSlideIndex];
  const preferredTimes = plan?.preferredHours?.[post.platform];
  const bestTimes =
    preferredTimes && preferredTimes.length > 0
      ? preferredTimes
      : BEST_TIMES_BY_PLATFORM[post.platform];
  const fullCaption = getPostCaptionWithTags(post);
  const activePlan = plan ?? DEFAULT_POSTING_PLAN;
  const readiness = useMemo(
    () => evaluatePostReadiness(post, allPosts ?? [post]),
    [post, allPosts],
  );
  const isFirstCommentDirty =
    firstCommentDraft.trim() !== (post.firstComment ?? "").trim();
  const reviewAttribution = formatReviewAttribution(
    post.reviewedByName,
    post.reviewedAt,
  );

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const handleCopyFirstComment = () => {
    const text = firstCommentDraft.trim();
    if (!text) {
      toast.info("Write a first comment first");
      return;
    }
    void navigator.clipboard.writeText(text).then(
      () => toast.success("First comment copied"),
      () => toast.error("Could not copy first comment"),
    );
  };

  const handleFillNextBestSlot = () => {
    const slot = findNextBestSlot(
      post.platform,
      allPosts ?? [post],
      activePlan,
      post.contentPillar,
    );
    const nextStatus: SocialStatus =
      post.status === "idea" ||
      post.status === "draft" ||
      post.status === "approved"
        ? "scheduled"
        : post.status;
    setDateValue(slot.dayKey);
    setTimeValue(slot.time);
    void runAction(async () => {
      await onUpdate(post._id, {
        scheduledAt: slot.scheduledAt,
        status: nextStatus,
      });
      toast.success(
        `Filled ${formatFriendlyDate(slot.dayKey)} · ${slot.time}`,
        { description: slot.reason },
      );
    });
  };

  const handleRetryNow = () => {
    const scheduledAt = dateValue
      ? combineScheduledAt(dateValue, timeValue)
      : undefined;
    void runAction(async () => {
      if (onRetryFailed) {
        await onRetryFailed(post._id, scheduledAt);
      } else {
        await onUpdate(post._id, {
          status: "scheduled",
          ...(scheduledAt ? { scheduledAt } : {}),
        });
      }
    });
  };

  const handleRetryNextBestSlot = () => {
    const slot = findNextBestSlot(
      post.platform,
      allPosts ?? [post],
      activePlan,
      post.contentPillar,
    );
    setDateValue(slot.dayKey);
    setTimeValue(slot.time);
    void runAction(async () => {
      if (onRetryFailed) {
        await onRetryFailed(post._id, slot.scheduledAt);
      } else {
        await onUpdate(post._id, {
          scheduledAt: slot.scheduledAt,
          status: "scheduled",
        });
      }
      toast.success(
        `Retrying ${formatFriendlyDate(slot.dayKey)} · ${slot.time}`,
        { description: slot.reason },
      );
    });
  };

  const handleSaveResultsClick = () => {
    if (parsedMetrics.hasNegative) {
      toast.error("Results numbers cannot be negative");
      return;
    }
    if (hasInvalidExternalUrl) {
      toast.error("Live post link must start with https:// or http://");
      return;
    }
    void runAction(async () => {
      if (onSaveResults) {
        await onSaveResults(post._id, {
          externalPostUrl: trimmedExternalUrl || undefined,
          metrics: parsedMetrics.metrics,
        });
      } else {
        await onUpdate(post._id, {
          externalPostUrl: trimmedExternalUrl || undefined,
        });
      }
    });
  };

  const handleAskGiaToFix = () => {
    if (!onAskGiaFix || readiness.issues.length === 0) return;
    const prompt =
      readiness.issues.length === 1
        ? readiness.issues[0].fixPrompt
        : `Help me fix these checks for "${post.title.trim() || "this post"}": ${readiness.issues.map((i) => i.label).join("; ")}.`;
    onAskGiaFix(prompt);
  };

  const isScheduleDirty =
    Boolean(dateValue) &&
    combineScheduledAt(dateValue, timeValue) !== (post.scheduledAt ?? "");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SheetHeader className="shrink-0 border-b border-border/60 px-5 py-4 pr-11 text-left">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 pt-0.5">
            <Badge
              variant="outline"
              className={cn("h-5 gap-1 text-[10px]", PLATFORM_META[post.platform].badge)}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  PLATFORM_META[post.platform].dot,
                )}
              />
              {PLATFORM_META[post.platform].label}
            </Badge>
            <Badge
              variant="outline"
              className={cn("h-5 text-[10px]", STATUS_META[post.status].badge)}
            >
              {STATUS_META[post.status].label}
            </Badge>
            <span className="text-[11px] capitalize text-muted-foreground">
              {post.format.replace("_", " ")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onEditInStudio(post)}
            title="Edit artwork in Media Studio"
            aria-label="Edit in Media Studio"
            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Edit</span>
            <ArrowUpRight className="size-3.5" />
          </button>
        </div>
        <SheetTitle className="mt-1.5 line-clamp-2 text-base font-semibold leading-snug">
          {post.title}
        </SheetTitle>
        <SheetDescription className="sr-only">
          Preview, schedule, tag, or approve this social post
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {/* Live Slide Preview */}
        {activeSlide && (
          <div className="space-y-2.5 rounded-xl border border-border/60 bg-muted/15 p-3">
            <div className="relative mx-auto w-full max-w-[260px]">
              <div className="overflow-hidden rounded-lg ring-1 ring-border/40">
                <SocialSlideCanvas
                  slide={toEditableSlide(activeSlide)}
                  aspectRatio={post.aspectRatio}
                  brandHandle={post.brandHandle}
                  slideIndex={safeSlideIndex}
                  totalSlides={post.slides.length}
                />
              </div>

              {post.slides.length > 1 && (
                <>
                  {safeSlideIndex > 0 && (
                    <button
                      type="button"
                      aria-label="Previous slide"
                      onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                      className="absolute top-1/2 left-2 z-20 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs transition-colors hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                  )}
                  {safeSlideIndex < post.slides.length - 1 && (
                    <button
                      type="button"
                      aria-label="Next slide"
                      onClick={() =>
                        setSlideIndex((i) =>
                          Math.min(post.slides.length - 1, i + 1),
                        )
                      }
                      className="absolute top-1/2 right-2 z-20 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs transition-colors hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  )}
                </>
              )}
            </div>

            {post.slides.length > 1 && (
              <div className="flex items-center justify-center gap-1.5">
                {post.slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`View slide ${idx + 1}`}
                    onClick={() => setSlideIndex(idx)}
                    className={cn(
                      "h-1.5 cursor-pointer rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      idx === safeSlideIndex
                        ? "w-5 bg-primary"
                        : "w-1.5 bg-muted-foreground/35 hover:bg-muted-foreground/55",
                    )}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Failed / Retry Banner */}
        {post.status === "failed" && (
          <div className="space-y-2.5 rounded-xl border border-rose-500/35 bg-rose-500/8 p-3.5 text-rose-900 dark:text-rose-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <AlertCircle className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>Publish failed</span>
              </div>
              {post.publishAttempts && post.publishAttempts > 0 ? (
                <span className="rounded-full border border-rose-500/30 bg-background/70 px-2 py-0.5 text-[10px] font-medium tabular-nums text-rose-700 dark:text-rose-200">
                  {post.publishAttempts}{" "}
                  {post.publishAttempts === 1 ? "attempt" : "attempts"}
                </span>
              ) : null}
            </div>
            <p className="text-[11px] leading-snug opacity-90">
              {post.publishError?.trim() ||
                "This post did not go out on schedule. Retry now or move it to the next best slot."}
            </p>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                className="h-7 cursor-pointer gap-1 border-rose-500/35 bg-background/80 px-2.5 text-[11px] text-foreground hover:bg-background"
                onClick={handleRetryNow}
              >
                <RotateCcw className="size-3" />
                Retry
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                className="h-7 cursor-pointer gap-1 border-rose-500/35 bg-background/80 px-2.5 text-[11px] text-foreground hover:bg-background"
                onClick={handleRetryNextBestSlot}
              >
                <Sparkles className="size-3 text-primary" />
                Next Best Slot
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                className="h-7 cursor-pointer gap-1 border-rose-500/35 bg-background/80 px-2.5 text-[11px] text-emerald-700 hover:bg-background dark:text-emerald-300"
                onClick={() =>
                  void runAction(() =>
                    onUpdate(post._id, { status: "published" }),
                  )
                }
              >
                <CheckCircle2 className="size-3" />
                Mark Published
              </Button>
            </div>
          </div>
        )}

        {/* Pre-Flight Readiness */}
        {post.status === "failed" ? null : readiness.level === "ready" ? (
          <div className="flex items-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3.5 shrink-0" />
              Ready to post
            </span>
          </div>
        ) : (
          <div
            className={cn(
              "space-y-2 rounded-xl border p-3",
              readiness.level === "overdue"
                ? "border-red-500/35 bg-red-500/8 text-red-800 dark:text-red-200"
                : "border-amber-500/35 bg-amber-500/8 text-amber-800 dark:text-amber-200",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <AlertCircle className="size-3.5 shrink-0" />
                <span>
                  {readiness.level === "overdue"
                    ? "Needs attention · Past due"
                    : "Quick check before posting"}
                </span>
              </div>
              {onAskGiaFix && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 cursor-pointer gap-1 border-current/25 bg-background/70 px-2 text-[11px] text-foreground hover:bg-background"
                  onClick={handleAskGiaToFix}
                >
                  <Sparkles className="size-3 text-primary" />
                  Ask GIA to fix
                </Button>
              )}
            </div>
            <ul className="space-y-1 pl-4 text-[11px] leading-snug opacity-95">
              {readiness.issues.map((issue) => (
                <li key={issue.code} className="list-disc">
                  {issue.label}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Caption & Hashtags */}
        <div className="space-y-2 rounded-xl border border-border/70 bg-muted/15 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              Caption &amp; Hashtags
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
              onClick={() => onCopyCaption(post)}
            >
              <Copy className="size-3" />
              Copy
            </Button>
          </div>
          <p className="max-h-36 overflow-y-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">
            {fullCaption || "No caption written yet."}
          </p>
        </div>

        {/* First Comment */}
        <div className="space-y-2 rounded-xl border border-border/70 bg-muted/15 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Label
                htmlFor="cal-drawer-first-comment"
                className="text-xs font-semibold text-foreground"
              >
                First Comment
              </Label>
              {firstCommentDraft.length > 0 && (
                <span className="text-[10px] tabular-nums text-muted-foreground">
                  {firstCommentDraft.length}/1000
                </span>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
              onClick={handleCopyFirstComment}
            >
              <Copy className="size-3" />
              Copy
            </Button>
          </div>
          <Textarea
            id="cal-drawer-first-comment"
            rows={2}
            maxLength={1000}
            value={firstCommentDraft}
            onChange={(e) => setFirstCommentDraft(e.target.value)}
            placeholder="Optional link, extra hashtags, or a follow-up question..."
            className="bg-background text-xs leading-relaxed"
          />
          {isFirstCommentDirty && (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              className="h-7 w-full cursor-pointer text-xs"
              onClick={() =>
                void runAction(() =>
                  onUpdate(post._id, {
                    firstComment: firstCommentDraft.trim(),
                  }),
                )
              }
            >
              Save comment
            </Button>
          )}
        </div>

        {/* Content Pillar */}
        <div className="space-y-2">
          <span className="text-xs font-semibold text-foreground">
            Content Pillar
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={busy}
              aria-pressed={!post.contentPillar}
              onClick={() =>
                void runAction(() =>
                  onUpdate(post._id, { contentPillar: null }),
                )
              }
              className={cn(
                "cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-50",
                !post.contentPillar
                  ? "border-primary/45 bg-sidebar-accent text-sidebar-accent-foreground"
                  : "border-border/70 bg-background text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
              )}
            >
              None
            </button>
            {CONTENT_PILLAR_ORDER.map((pillar) => {
              const meta = CONTENT_PILLAR_META[pillar];
              const active = post.contentPillar === pillar;
              return (
                <button
                  key={pillar}
                  type="button"
                  disabled={busy}
                  aria-pressed={active}
                  onClick={() =>
                    void runAction(() =>
                      onUpdate(post._id, {
                        contentPillar: active ? null : pillar,
                      }),
                    )
                  }
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-50",
                    active
                      ? meta.badge
                      : "border-border/70 bg-background text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", meta.dot)} />
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date & Time Scheduler */}
        <div className="space-y-3 rounded-xl border border-border/70 bg-card p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <CalendarClock className="size-3.5 shrink-0 text-primary" />
                <span>When to post</span>
              </div>
              <span className="truncate rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {formatTimezoneLabel(timezone)}
              </span>
            </div>
            {post.scheduledAt && (
              <button
                type="button"
                disabled={busy}
                title="Remove date and move back to Posting Calendar Inbox"
                aria-label="Move to Posting Calendar Inbox"
                onClick={() =>
                  void runAction(() =>
                    onUpdate(post._id, {
                      scheduledAt: "",
                      status:
                        post.status === "scheduled" ? "draft" : post.status,
                    }),
                  )
                }
                className="cursor-pointer rounded text-[11px] font-medium text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                Move to Inbox
              </button>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            className="h-8 w-full cursor-pointer gap-1.5 text-xs"
            onClick={handleFillNextBestSlot}
          >
            <Sparkles className="size-3.5 text-primary" />
            Fill Next Best Slot
          </Button>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="cal-drawer-date" className="text-[11px] text-muted-foreground">
                Date
              </Label>
              <Input
                id="cal-drawer-date"
                type="date"
                value={dateValue}
                onChange={(e) => setDateValue(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cal-drawer-time" className="text-[11px] text-muted-foreground">
                Time
              </Label>
              <Input
                id="cal-drawer-time"
                type="time"
                value={timeValue}
                onChange={(e) => setTimeValue(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] text-muted-foreground">
              Best times for {PLATFORM_META[post.platform].label}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {bestTimes.map((t) => {
                const isSelected = timeValue === t;
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setTimeValue(t);
                      if (dateValue) {
                        void runAction(() =>
                          onUpdate(post._id, {
                            scheduledAt: combineScheduledAt(dateValue, t),
                            status:
                              post.status === "idea" ||
                              post.status === "draft" ||
                              post.status === "approved"
                                ? "scheduled"
                                : post.status,
                          }),
                        );
                      }
                    }}
                    className={cn(
                      "cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums transition-colors disabled:opacity-50",
                      isSelected
                        ? "border-primary/50 bg-primary/10 text-primary"
                        : "border-border/70 bg-background text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                    )}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          {isScheduleDirty && (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              className="w-full cursor-pointer text-xs"
              onClick={() =>
                void runAction(() =>
                  onUpdate(post._id, {
                    scheduledAt: combineScheduledAt(dateValue, timeValue),
                    status:
                      post.status === "idea" ||
                      post.status === "draft" ||
                      post.status === "approved"
                        ? "scheduled"
                        : post.status,
                  }),
                )
              }
            >
              Save date &amp; time
            </Button>
          )}
        </div>

        {/* Campaign Tag */}
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-foreground">Campaign</Label>
          <Select
            disabled={busy}
            value={post.campaignId ?? "__none__"}
            onValueChange={(value) =>
              void runAction(() =>
                onUpdate(post._id, {
                  campaignId:
                    value === "__none__"
                      ? null
                      : (value as Id<"marketingCampaigns">),
                }),
              )
            }
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="No campaign" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">No campaign</SelectItem>
              {campaigns.map((camp) => (
                <SelectItem key={camp.id} value={camp.id}>
                  {camp.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Evergreen Repeat */}
        <div className="space-y-2.5 rounded-xl border border-border/70 bg-card p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Repeat2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <Label
                htmlFor="cal-drawer-evergreen"
                className="cursor-pointer truncate text-xs font-semibold text-foreground"
              >
                Repeat automatically
              </Label>
              {post.evergreenCycle && post.evergreenCycle > 1 ? (
                <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium tabular-nums text-emerald-700 dark:text-emerald-300">
                  Repeat #{post.evergreenCycle}
                </span>
              ) : null}
            </div>
            <Switch
              id="cal-drawer-evergreen"
              size="sm"
              checked={Boolean(post.evergreenEnabled)}
              disabled={busy}
              onCheckedChange={(checked) =>
                void runAction(() =>
                  onUpdate(post._id, {
                    evergreenEnabled: checked,
                    evergreenIntervalDays: checked ? evergreenInterval : null,
                  }),
                )
              }
            />
          </div>

          {post.evergreenEnabled && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground">
                Repeat every
              </span>
              <div className="flex items-center gap-1.5">
                {EVERGREEN_INTERVALS.map((days) => {
                  const active = evergreenInterval === days;
                  return (
                    <button
                      key={days}
                      type="button"
                      disabled={busy}
                      aria-pressed={active}
                      onClick={() =>
                        void runAction(() =>
                          onUpdate(post._id, {
                            evergreenEnabled: true,
                            evergreenIntervalDays: days,
                          }),
                        )
                      }
                      className={cn(
                        "h-7 cursor-pointer rounded-lg px-2.5 text-[11px] tabular-nums transition-colors disabled:opacity-50",
                        active
                          ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                          : "border border-border/70 bg-background font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                      )}
                    >
                      {days}d
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {post.evergreenNextQueuedAt ? (
            <p className="text-[11px] text-muted-foreground">
              Next repeat already queued
            </p>
          ) : post.status === "published" && onQueueRepeatNow ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              className="h-7 w-full cursor-pointer gap-1.5 text-[11px]"
              onClick={() =>
                void runAction(() =>
                  onQueueRepeatNow(post._id, evergreenInterval),
                )
              }
            >
              <Repeat2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              Queue next repeat now
            </Button>
          ) : null}
        </div>

        {/* Team Sign-Off */}
        <div className="space-y-3 rounded-xl border border-border/70 bg-card p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              Team Sign-Off
            </span>
            <Select
              disabled={busy}
              value={post.status}
              onValueChange={(val) =>
                void runAction(() =>
                  onUpdate(post._id, { status: val as SocialStatus }),
                )
              }
            >
              <SelectTrigger className="h-7 w-[148px] shrink-0 text-[11px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_STATUSES.map((st) => (
                  <SelectItem key={st} value={st} className="text-xs">
                    {STATUS_META[st].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {post.reviewNote && !changesOpen && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              <p className="font-medium">Review note</p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-[11px] leading-relaxed opacity-90">
                {post.reviewNote}
              </p>
              {reviewAttribution && (
                <p className="mt-1 text-[10px] text-amber-800/70 dark:text-amber-200/65">
                  {reviewAttribution}
                </p>
              )}
            </div>
          )}

          {!post.reviewNote && !changesOpen && reviewAttribution && (
            <p className="text-[10px] text-muted-foreground">
              {post.status === "approved" ? "Approved · " : ""}
              {reviewAttribution}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            {post.status !== "approved" && post.status !== "published" && (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                className="h-8 min-w-0 flex-1 cursor-pointer gap-1.5 bg-teal-600 text-xs text-white hover:bg-teal-700"
                onClick={() =>
                  void runAction(() =>
                    onUpdate(post._id, { status: "approved", reviewNote: "" }),
                  )
                }
              >
                <ThumbsUp className="size-3.5 shrink-0" />
                Approve
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              className="h-8 min-w-0 flex-1 cursor-pointer gap-1.5 text-xs"
              onClick={() => {
                if (!changesOpen) {
                  setReviewNoteDraft(post.reviewNote ?? "");
                }
                setChangesOpen((v) => !v);
              }}
            >
              <MessageSquareWarning className="size-3.5 shrink-0" />
              Request Changes
            </Button>
          </div>

          {changesOpen && (
            <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-2.5">
              <Label
                htmlFor="cal-drawer-review-note"
                className="text-[11px] text-muted-foreground"
              >
                What needs a quick tweak?
              </Label>
              <Textarea
                id="cal-drawer-review-note"
                rows={2}
                value={reviewNoteDraft}
                onChange={(e) => setReviewNoteDraft(e.target.value)}
                placeholder='e.g., "Shorten line 2"'
                className="text-xs leading-relaxed"
              />
              <div className="flex items-center justify-end gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 cursor-pointer gap-1 text-xs"
                  onClick={() => setChangesOpen(false)}
                >
                  <X className="size-3" />
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  className="h-7 cursor-pointer text-xs"
                  onClick={() =>
                    void runAction(async () => {
                      await onUpdate(post._id, {
                        status: "needs_review",
                        reviewNote: reviewNoteDraft.trim(),
                      });
                      setChangesOpen(false);
                    })
                  }
                >
                  Save note
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Post Results */}
        <details
          open={post.status === "published"}
          className="group rounded-xl border border-border/70 bg-card"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold text-foreground select-none [&::-webkit-details-marker]:hidden">
            <div className="flex min-w-0 flex-col">
              <span className="flex items-center gap-1.5">
                <TrendingUp className="size-3.5 shrink-0 text-primary" />
                Post Results
              </span>
              <span className="text-[10px] font-normal text-muted-foreground">
                Manual numbers for now · feeds Smart Schedule
              </span>
            </div>
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>

          <div className="space-y-3 border-t border-border/60 p-3.5">
            {showWinnerNudge && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-800 dark:text-emerald-200">
                <span className="flex items-center gap-1.5 font-medium">
                  <Repeat2 className="size-3.5 shrink-0" />
                  Winner! Turn on Repeat
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  className="h-6 cursor-pointer border-emerald-500/35 bg-background/80 px-2 text-[10px] text-foreground hover:bg-background"
                  onClick={() =>
                    void runAction(() =>
                      onUpdate(post._id, {
                        evergreenEnabled: true,
                        evergreenIntervalDays: evergreenInterval,
                      }),
                    )
                  }
                >
                  Turn on
                </Button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "reach", label: "Reach", value: reachDraft, set: setReachDraft },
                  { id: "likes", label: "Likes", value: likesDraft, set: setLikesDraft },
                  {
                    id: "comments",
                    label: "Comments",
                    value: commentsDraft,
                    set: setCommentsDraft,
                  },
                  { id: "saves", label: "Saves", value: savesDraft, set: setSavesDraft },
                  { id: "shares", label: "Shares", value: sharesDraft, set: setSharesDraft },
                  { id: "clicks", label: "Clicks", value: clicksDraft, set: setClicksDraft },
                ] as const
              ).map((field) => (
                <div key={field.id} className="space-y-1">
                  <Label
                    htmlFor={`cal-drawer-metric-${field.id}`}
                    className="text-[10px] text-muted-foreground"
                  >
                    {field.label}
                  </Label>
                  <Input
                    id={`cal-drawer-metric-${field.id}`}
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    placeholder="0"
                    value={field.value}
                    disabled={busy}
                    onChange={(e) => field.set(e.target.value)}
                    className="h-8 bg-background px-2 text-xs tabular-nums"
                  />
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="cal-drawer-external-url"
                  className="text-[10px] text-muted-foreground"
                >
                  Live post link
                </Label>
                {isSafeHttpUrl(trimmedExternalUrl) && (
                  <a
                    href={trimmedExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-primary hover:underline"
                  >
                    Open
                    <ExternalLink className="size-2.5" />
                  </a>
                )}
              </div>
              <Input
                id="cal-drawer-external-url"
                type="url"
                placeholder="https://..."
                value={externalPostUrlDraft}
                disabled={busy}
                onChange={(e) => setExternalPostUrlDraft(e.target.value)}
                className="h-8 bg-background text-xs"
              />
            </div>

            {parsedMetrics.hasNegative ? (
              <p className="text-[11px] text-rose-600 dark:text-rose-400">
                Numbers cannot be negative.
              </p>
            ) : hasInvalidExternalUrl ? (
              <p className="text-[11px] text-rose-600 dark:text-rose-400">
                Use a valid link starting with https:// or http://.
              </p>
            ) : null}

            <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-1.5 text-[11px] tabular-nums">
              <span className="text-muted-foreground">
                Score{" "}
                <strong className="font-semibold text-foreground">
                  {parsedMetrics.score}
                </strong>
              </span>
              <span className="text-muted-foreground">
                Rate{" "}
                <strong className="font-semibold text-foreground">
                  {parsedMetrics.rate !== null ? `${parsedMetrics.rate}%` : "—"}
                </strong>
              </span>
            </div>

            <Button
              type="button"
              size="sm"
              disabled={
                busy || parsedMetrics.hasNegative || hasInvalidExternalUrl
              }
              className="h-8 w-full cursor-pointer text-xs"
              onClick={handleSaveResultsClick}
            >
              Save Results
            </Button>
          </div>
        </details>

        {/* One-Tap Posting Pack */}
        <details className="group rounded-xl border border-border/70 bg-muted/15">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold text-foreground select-none [&::-webkit-details-marker]:hidden">
            <div className="flex flex-col">
              <span>Posting Pack</span>
              <span className="text-[10px] font-normal text-muted-foreground">
                Quick checklist for manual Reels, Stories &amp; trending audio
              </span>
            </div>
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-1.5 border-t border-border/60 p-2.5">
            <p className="flex items-center gap-1.5 px-1 pb-1 text-[11px] text-muted-foreground">
              <Bell className="size-3 shrink-0" />
              <span>{reminderStatusText}</span>
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || post.slides.length === 0}
              className="h-8 w-full cursor-pointer justify-start gap-2 bg-background text-xs"
              onClick={() =>
                void runAction(() => onDownloadSlide(post, safeSlideIndex))
              }
            >
              <Download className="size-3.5 shrink-0 text-muted-foreground" />
              Download Slide PNG
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 w-full cursor-pointer justify-start gap-2 bg-background text-xs"
              onClick={() => onCopyCaption(post)}
            >
              <Copy className="size-3.5 shrink-0 text-muted-foreground" />
              Copy Caption + Hashtags
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!firstCommentDraft.trim()}
              className="h-8 w-full cursor-pointer justify-start gap-2 bg-background text-xs"
              onClick={handleCopyFirstComment}
            >
              <Copy className="size-3.5 shrink-0 text-muted-foreground" />
              Copy First Comment
            </Button>
            {post.status !== "published" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                className="h-8 w-full cursor-pointer justify-start gap-2 bg-background text-xs text-emerald-700 hover:text-emerald-800 dark:text-emerald-300"
                onClick={() =>
                  void runAction(() =>
                    onUpdate(post._id, { status: "published" }),
                  )
                }
              >
                <CheckCircle2 className="size-3.5 shrink-0" />
                Mark Published
              </Button>
            )}
            <p className="px-1 pt-1 text-[10px] text-muted-foreground">
              Manual Posting Pack — auto-publishing connects later.
            </p>
          </div>
        </details>
      </div>

      {/* Fast Actions Footer */}
      <div className="shrink-0 space-y-2 border-t border-border/60 bg-muted/10 px-5 py-3.5">
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            className="h-8 cursor-pointer gap-1.5 text-xs"
            onClick={() =>
              void runAction(() => onDownloadSlide(post, safeSlideIndex))
            }
          >
            <Download className="size-3.5 shrink-0" />
            {post.slides.length > 1
              ? `Slide ${safeSlideIndex + 1} PNG`
              : "Export PNG"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            className="h-8 cursor-pointer gap-1.5 text-xs"
            onClick={() => void runAction(() => onDuplicatePlusWeek(post))}
          >
            <Files className="size-3.5 shrink-0" />
            Duplicate +1 Week
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {post.status !== "published" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              className="h-8 flex-1 cursor-pointer gap-1.5 text-xs text-emerald-700 hover:text-emerald-800 dark:text-emerald-300"
              onClick={() =>
                void runAction(() =>
                  onUpdate(post._id, { status: "published" }),
                )
              }
            >
              <CheckCircle2 className="size-3.5 shrink-0" />
              Mark Published
            </Button>
          )}

          <ConfirmDeleteButton
            itemName={post.title}
            itemType="social post"
            size="sm"
            variant="outline"
            className={cn(
              "h-8 shrink-0 cursor-pointer gap-1.5 border-border/70 px-3 text-xs text-muted-foreground hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive",
              post.status === "published" && "ml-auto",
            )}
            onConfirm={async () => {
              await onDeletePost(post._id);
              onClose();
            }}
          >
            <Trash2 className="size-3.5" />
            Delete
          </ConfirmDeleteButton>
        </div>
      </div>
    </div>
  );
}

export function CalendarPostDrawer({
  post,
  allPosts,
  plan,
  timezone,
  open,
  campaigns,
  averageScore,
  reminderSettings,
  onOpenChange,
  onUpdate,
  onDuplicatePlusWeek,
  onDeletePost,
  onEditInStudio,
  onCopyCaption,
  onDownloadSlide,
  onAskGiaFix,
  onQueueRepeatNow,
  onSaveResults,
  onRetryFailed,
}: {
  post: SocialPostRecord | null;
  allPosts?: SocialPostRecord[];
  plan?: PostingPlanConfig;
  timezone?: string;
  open: boolean;
  campaigns: CampaignOption[];
  averageScore?: number;
  reminderSettings?: SocialRemindersConfig;
  onOpenChange: (open: boolean) => void;
  onUpdate: (postId: string, patch: DrawerUpdatePayload) => Promise<void>;
  onDuplicatePlusWeek: (post: SocialPostRecord) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onEditInStudio: (post: SocialPostRecord) => void;
  onCopyCaption: (post: SocialPostRecord) => void;
  onDownloadSlide: (post: SocialPostRecord, slideIndex: number) => Promise<void>;
  onAskGiaFix?: (prompt: string) => void;
  onQueueRepeatNow?: (
    postId: string,
    intervalDays: EvergreenIntervalDays,
  ) => Promise<void>;
  onSaveResults?: (
    postId: string,
    payload: SavePostResultsPayload,
  ) => Promise<void>;
  onRetryFailed?: (postId: string, scheduledAt?: string) => Promise<void>;
}) {
  return (
    <Sheet open={open && Boolean(post)} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-[440px]"
      >
        {post && (
          <DrawerBody
            key={post._id}
            post={post}
            allPosts={allPosts}
            plan={plan}
            timezone={timezone}
            campaigns={campaigns}
            averageScore={averageScore}
            reminderSettings={reminderSettings}
            onUpdate={onUpdate}
            onDuplicatePlusWeek={onDuplicatePlusWeek}
            onDeletePost={onDeletePost}
            onEditInStudio={onEditInStudio}
            onCopyCaption={onCopyCaption}
            onDownloadSlide={onDownloadSlide}
            onAskGiaFix={onAskGiaFix}
            onQueueRepeatNow={onQueueRepeatNow}
            onSaveResults={onSaveResults}
            onRetryFailed={onRetryFailed}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
