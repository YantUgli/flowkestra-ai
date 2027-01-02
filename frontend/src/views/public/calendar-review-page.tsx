import { useEffect, useMemo, useRef, useState } from "react";
import { useConvexConnectionState, useMutation, useQuery } from "convex/react";
import { useParams } from "react-router-dom";
import {
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  Link2Off,
  Loader2,
  MessageSquare,
  MessageSquareWarning,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { SocialPlatformPreview } from "@/views/workspace/growth/_components/social-post-preview.tsx";
import type {
  SocialAspectRatio,
  SocialFormat,
  SocialPlatform,
  SocialStatus,
} from "@/views/workspace/growth/_components/social-templates.ts";
import {
  CALM_PILL_TAB_ACTIVE,
  CALM_PILL_TAB_BASE,
  CALM_PILL_TAB_INACTIVE,
  CONTENT_PILLAR_META,
  PLATFORM_META,
  STATUS_META,
  formatFriendlyDate,
  formatTimezoneLabel,
  parseScheduledParts,
  resolveWorkspaceTimezone,
  toEditableSlide,
  type ContentPillar,
  type SocialPostRecord,
} from "@/views/workspace/growth/_components/posting-calendar/calendar-types.ts";

const REVIEWER_NAME_STORAGE_KEY = "omni_reviewer_name";
const MAX_REVIEWER_NAME = 80;
const MAX_REVIEW_NOTE = 500;
const SWIPE_THRESHOLD_PX = 45;

type ReviewBucket = "waiting" | "approved" | "changes_requested";
type FilterTab = "all" | ReviewBucket;

type PublicReviewPost = {
  _id: Id<"socialPosts">;
  title: string;
  platform: SocialPlatform;
  format: SocialFormat;
  status: SocialStatus;
  reviewBucket: ReviewBucket;
  contentPillar?: ContentPillar;
  scheduledAt?: string;
  publishedAt?: string;
  reviewNote?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  campaignName?: string | null;
  caption: string;
  hashtags: string[];
  firstComment?: string;
  brandHandle?: string;
  aspectRatio: SocialAspectRatio;
  slides: SocialPostRecord["slides"];
};

const REVIEW_BUCKET_META: Record<
  ReviewBucket,
  { label: string; badgeClass: string; Icon: typeof Clock }
> = {
  waiting: {
    label: "Waiting",
    badgeClass:
      "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    Icon: Clock,
  },
  approved: {
    label: "Approved",
    badgeClass:
      "border-teal-500/35 bg-teal-500/10 text-teal-700 dark:text-teal-300",
    Icon: CheckCircle2,
  },
  changes_requested: {
    label: "Changes Requested",
    badgeClass:
      "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    Icon: MessageSquareWarning,
  },
};

function readStoredReviewerName(): string {
  try {
    return window.sessionStorage.getItem(REVIEWER_NAME_STORAGE_KEY)?.slice(0, MAX_REVIEWER_NAME) ?? "";
  } catch {
    return "";
  }
}

function writeStoredReviewerName(value: string): void {
  try {
    const trimmed = value.slice(0, MAX_REVIEWER_NAME);
    if (trimmed) {
      window.sessionStorage.setItem(REVIEWER_NAME_STORAGE_KEY, trimmed);
    } else {
      window.sessionStorage.removeItem(REVIEWER_NAME_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted browser contexts.
  }
}

function formatExpiryDate(value: string): string {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  const parsed = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const sameYear = parsed.getFullYear() === new Date().getFullYear();
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

function formatReviewTimestamp(iso?: string, timezone?: string | null): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const resolvedTz = resolveWorkspaceTimezone(timezone);
  try {
    return dt.toLocaleString(undefined, {
      timeZone: resolvedTz,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return dt.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }
}

function formatDateRange(startDate: string | null, endDate: string | null): string | null {
  if (startDate && endDate) {
    return `${formatFriendlyDate(startDate)} – ${formatFriendlyDate(endDate)}`;
  }
  if (startDate) return `From ${formatFriendlyDate(startDate)}`;
  if (endDate) return `Through ${formatFriendlyDate(endDate)}`;
  return null;
}

function formatPostSchedule(post: PublicReviewPost): string {
  const scheduled = parseScheduledParts(post.scheduledAt);
  if (scheduled) {
    return `${formatFriendlyDate(scheduled.dayKey)} · ${scheduled.time}`;
  }
  if (post.status === "published") {
    const published = parseScheduledParts(post.publishedAt);
    if (published) {
      return `Published ${formatFriendlyDate(published.dayKey)} · ${published.time}`;
    }
    return "Published";
  }
  return "Unscheduled idea";
}

function InactiveLinkCard({
  icon,
  title,
  description,
  detail,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  detail?: string;
}) {
  return (
    <div className="flex min-h-screen min-h-dvh flex-col items-center justify-center bg-background p-4 text-foreground">
      <Card className="w-full max-w-md border-border/80 shadow-xs">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
            {icon}
            <span>{title}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
          <p>{description}</p>
          {detail ? (
            <p className="rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-xs text-foreground/80">
              {detail}
            </p>
          ) : null}
          <p className="pt-1 text-xs">
            If you still need to review these posts, ask the team to send you a fresh link.
          </p>
        </CardContent>
      </Card>
      <p className="mt-6 text-[11px] text-muted-foreground">
        Shared via Flowkestra · No sign-in required
      </p>
    </div>
  );
}

function ReviewPostCard({
  post,
  token,
  boardCampaignName,
  fallbackBrandHandle,
  timezone,
  reviewerName,
  onSubmitDecision,
}: {
  post: PublicReviewPost;
  token: string;
  boardCampaignName: string | null;
  fallbackBrandHandle: string;
  timezone: string | null;
  reviewerName: string;
  onSubmitDecision: (args: {
    token: string;
    postId: Id<"socialPosts">;
    decision: "approve" | "request_changes";
    reviewNote?: string;
    reviewerName?: string;
  }) => Promise<unknown>;
}) {
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [firstCommentOpen, setFirstCommentOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [draftNote, setDraftNote] = useState("");
  const [submitting, setSubmitting] = useState<"approve" | "request_changes" | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const editableSlides = useMemo(
    () => (post.slides ?? []).map((slide) => toEditableSlide(slide)),
    [post.slides],
  );

  const safeSlideIndex = Math.min(activeSlideIndex, Math.max(0, editableSlides.length - 1));
  const platformMeta = PLATFORM_META[post.platform] ?? PLATFORM_META.instagram;
  const pillarMeta = post.contentPillar ? CONTENT_PILLAR_META[post.contentPillar] : null;
  const isPublished = post.status === "published";
  const bucketMeta = REVIEW_BUCKET_META[post.reviewBucket];
  const BucketIcon = bucketMeta.Icon;

  const formattedTags = useMemo(
    () =>
      post.hashtags
        .map((tag) => tag.trim().replace(/^#+/, ""))
        .filter(Boolean)
        .map((tag) => `#${tag}`),
    [post.hashtags],
  );
  const cleanCaption = post.caption.trim();
  const isLongCaption =
    cleanCaption.length > 260 || cleanCaption.split(/\r?\n/).length > 4;
  const scheduleLabel = formatPostSchedule(post);
  const reviewedTimestamp = formatReviewTimestamp(post.reviewedAt, timezone);
  const showCampaignTag = Boolean(post.campaignName && !boardCampaignName);
  const firstComment = post.firstComment?.trim() ?? "";

  useEffect(() => {
    if (feedbackOpen) {
      textareaRef.current?.focus();
    }
  }, [feedbackOpen]);

  const trimmedReviewer = reviewerName.trim().slice(0, MAX_REVIEWER_NAME);

  const handleApprove = async () => {
    if (submitting || isPublished) return;
    setSubmitting("approve");
    try {
      await onSubmitDecision({
        token,
        postId: post._id,
        decision: "approve",
        ...(trimmedReviewer ? { reviewerName: trimmedReviewer } : {}),
      });
      setFeedbackOpen(false);
      setDraftNote("");
      toast.success("Post approved");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save your approval. Please try again."));
    } finally {
      setSubmitting(null);
    }
  };

  const handleOpenFeedback = () => {
    setDraftNote(post.reviewBucket === "changes_requested" ? (post.reviewNote ?? "") : "");
    setFeedbackOpen(true);
  };

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNote = draftNote.trim();
    if (!cleanNote || submitting || isPublished) return;
    setSubmitting("request_changes");
    try {
      await onSubmitDecision({
        token,
        postId: post._id,
        decision: "request_changes",
        reviewNote: cleanNote.slice(0, MAX_REVIEW_NOTE),
        ...(trimmedReviewer ? { reviewerName: trimmedReviewer } : {}),
      });
      setFeedbackOpen(false);
      setDraftNote("");
      toast.success("Feedback sent to the team");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not send your feedback. Please try again."));
    } finally {
      setSubmitting(null);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (editableSlides.length <= 1) return;
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (editableSlides.length <= 1 || touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (endX === undefined) {
      touchStartXRef.current = null;
      return;
    }
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(deltaX) < SWIPE_THRESHOLD_PX) return;
    if (deltaX < 0 && safeSlideIndex < editableSlides.length - 1) {
      setActiveSlideIndex(safeSlideIndex + 1);
    } else if (deltaX > 0 && safeSlideIndex > 0) {
      setActiveSlideIndex(safeSlideIndex - 1);
    }
  };

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs">
      {/* Card header */}
      <div className="space-y-1.5 border-b border-border/60 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
              <span
                aria-hidden="true"
                className={cn("size-2 shrink-0 rounded-full", platformMeta.dot)}
              />
              {platformMeta.label}
            </span>
            {pillarMeta ? (
              <Badge
                variant="outline"
                className={cn("px-2 py-0 text-[10px] font-medium", pillarMeta.badge)}
              >
                {pillarMeta.label}
              </Badge>
            ) : null}
          </div>

          {isPublished ? (
            <Badge
              variant="outline"
              className={cn("shrink-0 gap-1 px-2 py-0.5 text-[11px] font-medium", STATUS_META.published.badge)}
            >
              <CheckCircle2 className="size-3" />
              <span>{STATUS_META.published.label}</span>
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className={cn("shrink-0 gap-1 px-2 py-0.5 text-[11px] font-medium", bucketMeta.badgeClass)}
            >
              <BucketIcon className="size-3" />
              <span>{bucketMeta.label}</span>
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Calendar className="size-3 shrink-0" />
            <span>{scheduleLabel}</span>
          </span>
          {showCampaignTag ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{post.campaignName}</span>
            </>
          ) : null}
        </div>
      </div>

      {/* Visual preview area with mobile swipe support */}
      <div
        className="flex flex-col items-center justify-center bg-muted/25 px-3 py-5 sm:px-5"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {editableSlides.length > 0 ? (
          <SocialPlatformPreview
            platform={post.platform}
            aspectRatio={post.aspectRatio}
            slides={editableSlides}
            caption={post.caption}
            hashtags={post.hashtags}
            brandHandle={post.brandHandle?.trim() || fallbackBrandHandle}
            activeSlideIndex={safeSlideIndex}
            onSelectSlide={setActiveSlideIndex}
          />
        ) : (
          <div className="flex w-full max-w-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background/70 px-4 py-12 text-center text-xs text-muted-foreground">
            Visual preview is not attached yet. You can still review the caption below.
          </div>
        )}
      </div>

      {/* Title, full caption, first comment, feedback history & actions */}
      <div className="flex flex-1 flex-col gap-3 px-4 py-4">
        <h2 className="text-sm font-semibold leading-snug text-foreground">
          {post.title}
        </h2>

        {/* Full caption & hashtags */}
        <div className="space-y-1.5 rounded-xl border border-border/60 bg-background/60 p-3">
          <p className="text-[11px] font-medium text-muted-foreground">Caption</p>
          {cleanCaption ? (
            <p
              className={cn(
                "whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground",
                isLongCaption && !captionExpanded && "line-clamp-4",
              )}
            >
              {cleanCaption}
            </p>
          ) : (
            <p className="text-xs italic text-muted-foreground">No caption added yet.</p>
          )}

          {formattedTags.length > 0 ? (
            <p
              className={cn(
                "break-words text-xs leading-relaxed text-primary/90",
                isLongCaption && !captionExpanded && "line-clamp-2",
              )}
            >
              {formattedTags.join(" ")}
            </p>
          ) : null}

          {isLongCaption ? (
            <button
              type="button"
              onClick={() => setCaptionExpanded((prev) => !prev)}
              className="cursor-pointer text-[11px] font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {captionExpanded ? "Show less" : "Show full caption"}
            </button>
          ) : null}
        </div>

        {/* Optional collapsible first comment */}
        {firstComment ? (
          <div className="overflow-hidden rounded-xl border border-border/60 bg-muted/25">
            <button
              type="button"
              onClick={() => setFirstCommentOpen((prev) => !prev)}
              aria-expanded={firstCommentOpen}
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="font-medium text-foreground">First comment</span>
                {!firstCommentOpen ? (
                  <span className="truncate text-[11px] text-muted-foreground">
                    — {firstComment}
                  </span>
                ) : null}
              </span>
              {firstCommentOpen ? (
                <ChevronUp className="size-3.5 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
              )}
            </button>
            {firstCommentOpen ? (
              <div className="border-t border-border/60 px-3 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words text-foreground/90">
                {firstComment}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Saved review feedback callouts */}
        {post.reviewBucket === "changes_requested" && post.reviewNote?.trim() ? (
          <div className="space-y-1 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-medium text-amber-800 dark:text-amber-200">
              <MessageSquareWarning className="size-3.5 shrink-0" />
              <span>
                Requested change
                {post.reviewedByName ? ` · ${post.reviewedByName}` : ""}
              </span>
              {reviewedTimestamp ? (
                <span className="font-normal text-amber-700/85 dark:text-amber-300/85">
                  · {reviewedTimestamp}
                </span>
              ) : null}
            </div>
            <p className="whitespace-pre-wrap break-words leading-relaxed text-amber-950/90 dark:text-amber-100/90">
              {post.reviewNote.trim()}
            </p>
          </div>
        ) : post.reviewBucket === "approved" && (post.reviewedByName || reviewedTimestamp) ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3 py-2 text-xs text-teal-800 dark:text-teal-200">
            <CheckCircle2 className="size-3.5 shrink-0" />
            <span>
              Approved
              {post.reviewedByName ? ` by ${post.reviewedByName}` : ""}
              {reviewedTimestamp ? ` · ${reviewedTimestamp}` : ""}
            </span>
          </div>
        ) : post.reviewNote?.trim() ? (
          <div className="space-y-1 rounded-xl border border-border/70 bg-muted/35 px-3 py-2 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Latest note</p>
            <p className="whitespace-pre-wrap break-words leading-relaxed">
              {post.reviewNote.trim()}
            </p>
          </div>
        ) : null}

        {/* Decision action row */}
        <div className="mt-auto border-t border-border/60 pt-3">
          {isPublished ? (
            <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Already published — no action needed.</span>
            </div>
          ) : feedbackOpen ? (
            <form
              onSubmit={(e) => void handleSendFeedback(e)}
              className="space-y-2.5 rounded-xl border border-border bg-muted/30 p-3"
            >
              <label
                htmlFor={`review-note-${post._id}`}
                className="block text-xs font-medium text-foreground"
              >
                What should the team adjust?
              </label>
              <Textarea
                ref={textareaRef}
                id={`review-note-${post._id}`}
                value={draftNote}
                maxLength={MAX_REVIEW_NOTE}
                rows={3}
                disabled={submitting !== null}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="e.g. Update the promo date, shorten the opening line, or swap slide 2."
                className="min-h-20 resize-y rounded-xl bg-background text-sm sm:text-xs"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">
                  {draftNote.length}/{MAX_REVIEW_NOTE}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={submitting !== null}
                    onClick={() => {
                      setFeedbackOpen(false);
                      setDraftNote("");
                    }}
                    className="h-9 cursor-pointer px-3 text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!draftNote.trim() || submitting !== null}
                    className="h-9 cursor-pointer gap-1.5 px-3.5 text-xs"
                  >
                    {submitting === "request_changes" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : null}
                    <span>Send Feedback</span>
                  </Button>
                </div>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                size="sm"
                aria-pressed={post.reviewBucket === "approved"}
                disabled={submitting !== null || post.reviewBucket === "approved"}
                onClick={() => void handleApprove()}
                className={cn(
                  "h-11 w-full shrink-0 cursor-pointer gap-1.5 rounded-xl text-xs font-medium sm:h-10 sm:w-auto sm:flex-1",
                  post.reviewBucket === "approved"
                    ? "border border-teal-500/40 bg-teal-600/15 text-teal-800 hover:bg-teal-600/15 disabled:opacity-100 dark:text-teal-200"
                    : "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500",
                )}
              >
                {submitting === "approve" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Check className="size-3.5" />
                )}
                <span>{post.reviewBucket === "approved" ? "Approved" : "Approve"}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting !== null}
                onClick={handleOpenFeedback}
                className="h-11 w-full shrink-0 cursor-pointer gap-1.5 rounded-xl text-xs font-medium sm:h-10 sm:w-auto sm:flex-1"
              >
                <MessageSquareWarning className="size-3.5" />
                <span>
                  {post.reviewBucket === "changes_requested"
                    ? "Update Feedback"
                    : "Request Changes"}
                </span>
              </Button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export default function CalendarReviewPage() {
  const { token = "" } = useParams();
  const trimmedToken = token.trim();

  const connectionState = useConvexConnectionState();
  const board = useQuery(
    api.social_review.getPublicReviewBoard,
    trimmedToken ? { token: trimmedToken } : "skip",
  );
  const submitDecision = useMutation(api.social_review.submitPublicReviewDecision);

  const [reviewerName, setReviewerName] = useState<string>(() => readStoredReviewerName());
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");
  const [slowConnect, setSlowConnect] = useState(false);

  useEffect(() => {
    if (!trimmedToken || board !== undefined || connectionState.isWebSocketConnected) return;
    const timer = window.setTimeout(() => setSlowConnect(true), 6000);
    return () => window.clearTimeout(timer);
  }, [board, connectionState.isWebSocketConnected, trimmedToken]);

  useEffect(() => {
    if (board?.status !== "active") return;
    const previousTitle = document.title;
    document.title = `${board.title} · ${board.brandName}`;
    return () => {
      document.title = previousTitle;
    };
  }, [board]);

  const handleReviewerNameChange = (value: string) => {
    const next = value.slice(0, MAX_REVIEWER_NAME);
    setReviewerName(next);
    writeStoredReviewerName(next);
  };

  if (!trimmedToken) {
    return (
      <InactiveLinkCard
        icon={<ShieldAlert className="size-5 text-muted-foreground" />}
        title="We couldn't find this review link"
        description="This link looks incomplete or incorrect."
      />
    );
  }

  if (board === undefined) {
    return (
      <div className="flex min-h-screen min-h-dvh items-center justify-center bg-background p-6 text-foreground">
        <div className="flex max-w-xs flex-col items-center gap-3 text-center text-muted-foreground">
          <img src="/brand/fk-logo-symbol-multicolor.svg" alt="" className="size-9 object-contain" />
          <p className="text-sm font-semibold text-foreground">Content Review</p>
          <div className="flex items-center gap-2 text-xs">
            <Loader2 className="size-3.5 animate-spin text-primary" />
            <span>
              {connectionState.isWebSocketConnected
                ? "Loading posts to review…"
                : "Connecting to review board…"}
            </span>
          </div>
          {slowConnect && !connectionState.isWebSocketConnected ? (
            <div className="mt-2 space-y-2 rounded-xl border border-border bg-card p-3 text-xs">
              <p>
                Reconnecting… Still waiting to reach the server. Check your internet connection
                and try again.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full cursor-pointer text-xs"
                onClick={() => window.location.reload()}
              >
                Retry connection
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  if (board.status === "not_found") {
    return (
      <InactiveLinkCard
        icon={<ShieldAlert className="size-5 text-muted-foreground" />}
        title="We couldn't find this review link"
        description="This approval link doesn't exist or may have been typed incorrectly."
      />
    );
  }

  if (board.status === "revoked") {
    return (
      <InactiveLinkCard
        icon={<Link2Off className="size-5 text-muted-foreground" />}
        title="This approval link is no longer active"
        description="The team turned off or replaced this share link."
      />
    );
  }

  if (board.status === "expired") {
    return (
      <InactiveLinkCard
        icon={<CalendarClock className="size-5 text-amber-500" />}
        title="This approval link has expired"
        description={`This review board closed on ${formatExpiryDate(board.expiresAt)}.`}
        detail={board.title}
      />
    );
  }

  const posts: PublicReviewPost[] = board.posts;
  const { counts } = board;
  const dateRangeLabel = formatDateRange(board.startDate, board.endDate);
  const timezoneLabel = formatTimezoneLabel(board.timezone);
  const expiryLabel = formatExpiryDate(board.expiresAt);
  const fallbackHandle = `@${board.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "") || "yourbrand"}`;

  const reviewableCount = posts.filter((p) => p.status !== "published").length;
  const allPublished = counts.total > 0 && reviewableCount === 0;
  const reviewedCount = allPublished
    ? counts.total
    : Math.min(counts.total, counts.approved + counts.changesRequested);
  const progressPercent =
    counts.total > 0 ? Math.round((reviewedCount / counts.total) * 100) : 0;

  const filteredPosts =
    activeFilter === "all"
      ? posts
      : posts.filter((post) => post.reviewBucket === activeFilter);

  const filterTabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: "all", label: "All", count: counts.total },
    { id: "waiting", label: "Waiting", count: counts.waiting },
    { id: "approved", label: "Approved", count: counts.approved },
    { id: "changes_requested", label: "Changes Requested", count: counts.changesRequested },
  ];

  return (
    <div className="flex min-h-screen min-h-dvh flex-col bg-background text-foreground">
      {/* Single calm sticky header */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-col gap-1 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="truncate text-sm font-semibold text-foreground">
                {board.brandName}
              </span>
              <span aria-hidden="true" className="text-muted-foreground/60">
                /
              </span>
              <h1 className="truncate text-sm font-medium text-foreground/90">
                {board.title}
              </h1>
            </div>
            <span className="shrink-0 text-[11px] text-muted-foreground">
              Link open until {expiryLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
            {board.campaignName ? <span>{board.campaignName}</span> : null}
            {board.campaignName && dateRangeLabel ? (
              <span aria-hidden="true">·</span>
            ) : null}
            {dateRangeLabel ? <span>{dateRangeLabel}</span> : null}
            {(board.campaignName || dateRangeLabel) ? (
              <span aria-hidden="true">·</span>
            ) : null}
            <span className="inline-flex items-center gap-1 rounded-full bg-muted/60 px-2 py-0.5 text-[10px] font-medium text-foreground/80">
              <Globe className="size-2.5" />
              <span>{timezoneLabel}</span>
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
        {/* Calm progress & reviewer name card */}
        <section
          aria-label="Review progress"
          className="space-y-4 rounded-2xl border border-border/80 bg-card p-4 shadow-xs sm:p-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">
                  {allPublished
                    ? `All ${counts.total} posts are published`
                    : `${reviewedCount} of ${counts.total} reviewed`}
                </p>
                <span className="text-xs text-muted-foreground">
                  {progressPercent}% complete
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={counts.total || 1}
                aria-valuenow={reviewedCount}
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Tap Approve if a post looks good, or Request Changes to leave a quick note for the
                team.
              </p>
            </div>

            <div className="w-full shrink-0 space-y-1 sm:w-60">
              <label
                htmlFor="reviewer-name-input"
                className="block text-[11px] font-medium text-muted-foreground"
              >
                Your name (optional)
              </label>
              <Input
                id="reviewer-name-input"
                type="text"
                value={reviewerName}
                maxLength={MAX_REVIEWER_NAME}
                autoComplete="name"
                onChange={(e) => handleReviewerNameChange(e.target.value)}
                placeholder="e.g. Budi"
                className="h-9 rounded-xl bg-background text-sm sm:text-xs"
              />
            </div>
          </div>

          {/* Calm left-blue-strip pill filter tabs */}
          <nav
            aria-label="Filter posts by status"
            className="flex items-center gap-1.5 overflow-x-auto border-t border-border/60 pt-3 pb-0.5"
          >
            {filterTabs.map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveFilter(tab.id)}
                  className={cn(
                    CALM_PILL_TAB_BASE,
                    isActive ? CALM_PILL_TAB_ACTIVE : CALM_PILL_TAB_INACTIVE,
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0 text-[10px] font-medium",
                      isActive
                        ? "bg-foreground/10 text-sidebar-accent-foreground"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </nav>
        </section>

        {/* Post cards grid */}
        {filteredPosts.length > 0 ? (
          <section
            aria-label="Posts to review"
            className="grid grid-cols-1 gap-6 md:grid-cols-2"
          >
            {filteredPosts.map((post) => (
              <ReviewPostCard
                key={post._id}
                post={post}
                token={trimmedToken}
                boardCampaignName={board.campaignName}
                fallbackBrandHandle={fallbackHandle}
                timezone={board.timezone}
                reviewerName={reviewerName}
                onSubmitDecision={submitDecision}
              />
            ))}
          </section>
        ) : (
          <section className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
            <p className="text-sm font-medium text-foreground">
              {counts.total === 0
                ? "No posts have been shared in this review yet."
                : "No posts in this view right now — try switching back to All."}
            </p>
            {activeFilter !== "all" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveFilter("all")}
                className="cursor-pointer rounded-xl text-xs"
              >
                Show all posts ({counts.total})
              </Button>
            ) : null}
          </section>
        )}
      </main>

      <footer className="mt-auto border-t border-border/60 py-5 text-center text-[11px] text-muted-foreground">
        Shared via Flowkestra · No sign-in required
      </footer>
    </div>
  );
}
