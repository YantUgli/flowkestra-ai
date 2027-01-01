import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  BarChart3,
  CalendarCog,
  CalendarDays,
  CalendarPlus,
  Columns3,
  Grid3X3,
  GripVertical,
  Inbox,
  List,
  Plus,
  Repeat2,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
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
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import type { SocialPlatform, SocialStatus } from "../social-templates.ts";
import { CalendarMonthWeek } from "./calendar-month-week.tsx";
import {
  CalendarPostDrawer,
  type DrawerUpdatePayload,
  type SavePostResultsPayload,
} from "./calendar-post-drawer.tsx";
import { CalendarPostingPlanDialog } from "./calendar-posting-plan-dialog.tsx";
import { CalendarQueueGrid } from "./calendar-queue-grid.tsx";
import { CalendarResultsDialog } from "./calendar-results-dialog.tsx";
import { computeResultsSummary } from "./calendar-results-engine.ts";
import { CalendarShareApprovalDialog } from "./calendar-share-approval-dialog.tsx";
import { CalendarSmartScheduleDialog } from "./calendar-smart-schedule-dialog.tsx";
import {
  evaluateCadenceAlerts,
  evaluatePostReadiness,
  findNextBestSlot,
  type PostReadinessResult,
} from "./calendar-smart-engine.ts";
import {
  BEST_TIMES_BY_PLATFORM,
  CALM_PILL_TAB_ACTIVE,
  CALM_PILL_TAB_BASE,
  CALM_PILL_TAB_INACTIVE,
  CONTENT_PILLAR_META,
  DEFAULT_POSTING_PLAN,
  DEFAULT_REMINDERS_CONFIG,
  PLATFORM_META,
  STATUS_META,
  combineScheduledAt,
  computeCalendarInsights,
  downloadPostSlidePng,
  formatDayKey,
  formatFriendlyDate,
  formatTimezoneLabel,
  getPostCaptionWithTags,
  parseScheduledParts,
  resolveWorkspaceTimezone,
  shiftDayKey,
  type CalendarViewMode,
  type CampaignOption,
  type ContentPillar,
  type EvergreenIntervalDays,
  type PostingPlanConfig,
  type ReminderRecipientOption,
  type SocialPostRecord,
} from "./calendar-types.ts";

const VIEW_TABS: Array<{
  id: CalendarViewMode;
  label: string;
  icon: typeof CalendarDays;
}> = [
  { id: "month", label: "Month", icon: CalendarDays },
  { id: "week", label: "Week", icon: Columns3 },
  { id: "queue", label: "Queue", icon: List },
  { id: "grid", label: "3×3 Grid", icon: Grid3X3 },
];

const POST_DRAG_MIME = "application/x-social-post-id";

function UnscheduledTrayList({
  posts,
  campaignNames,
  onSelectPost,
  onQuickFillSlot,
  onCreateNew,
  isSearchFiltered = false,
  onClearSearch,
}: {
  posts: SocialPostRecord[];
  campaignNames: Map<string, string>;
  onSelectPost: (post: SocialPostRecord) => void;
  onQuickFillSlot: (post: SocialPostRecord) => void;
  onCreateNew: () => void;
  isSearchFiltered?: boolean;
  onClearSearch?: () => void;
}) {
  if (posts.length === 0) {
    if (isSearchFiltered) {
      return (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/70 px-3 py-6 text-center">
          <p className="text-xs font-medium text-foreground">No matching posts</p>
          <p className="text-[11px] leading-snug text-muted-foreground">
            Try another keyword or clear your inbox search.
          </p>
          {onClearSearch && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-1 h-7 cursor-pointer gap-1 text-[11px]"
              onClick={onClearSearch}
            >
              <X className="size-3" />
              Clear search
            </Button>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/70 px-3 py-8 text-center">
        <p className="text-xs font-medium text-foreground">All caught up</p>
        <p className="text-[11px] leading-snug text-muted-foreground">
          Every post has a date on the calendar.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-1 h-7 cursor-pointer gap-1 text-[11px]"
          onClick={onCreateNew}
        >
          <Plus className="size-3" />
          Add post
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {posts.map((post) => {
        const campaignName = post.campaignId
          ? campaignNames.get(post.campaignId)
          : undefined;
        const pillarMeta = post.contentPillar
          ? CONTENT_PILLAR_META[post.contentPillar]
          : undefined;
        return (
          <div
            key={post._id}
            role="button"
            tabIndex={0}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(POST_DRAG_MIME, post._id);
              e.dataTransfer.setData("text/plain", post._id);
              e.dataTransfer.effectAllowed = "move";
            }}
            onClick={() => onSelectPost(post)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectPost(post);
              }
            }}
            className="group flex w-full cursor-pointer items-start gap-2 rounded-xl border border-border/70 bg-background p-2.5 text-left transition-colors hover:border-primary/45 hover:bg-foreground/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <GripVertical className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-muted-foreground" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    PLATFORM_META[post.platform].dot,
                  )}
                />
                <p className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                  {post.title}
                </p>
                <button
                  type="button"
                  title="Drop into next best slot"
                  aria-label={`Schedule "${post.title}" in next best slot`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickFillSlot(post);
                  }}
                  className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-primary/10 hover:text-primary focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 group-focus-within:opacity-100"
                >
                  <CalendarPlus className="size-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <Badge
                  variant="outline"
                  className={cn(
                    "h-4 px-1.5 text-[9px] font-medium",
                    STATUS_META[post.status].badge,
                  )}
                >
                  {STATUS_META[post.status].label}
                </Badge>
                {pillarMeta && (
                  <span
                    title={`Content pillar: ${pillarMeta.label}`}
                    className="inline-flex h-4 items-center gap-1 rounded-full border border-border/60 bg-muted/40 px-1.5 text-[9px] font-medium text-muted-foreground"
                  >
                    <span
                      className={cn("size-1.5 rounded-full", pillarMeta.dot)}
                    />
                    {pillarMeta.shortLabel}
                  </span>
                )}
                {campaignName && (
                  <Badge
                    variant="secondary"
                    className="h-4 max-w-full truncate px-1.5 text-[9px] font-normal"
                  >
                    {campaignName}
                  </Badge>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function PostingCalendarTab({
  workspaceId,
  onStudioContextChange,
  onFocusCopilot,
  onStartGiaGuided,
  onGreetGia,
}: {
  workspaceId: Id<"workspaces">;
  onStudioContextChange?: (summary: string | undefined) => void;
  onFocusCopilot?: (prompt?: string) => void;
  onStartGiaGuided?: (prompt: string) => void;
  onGreetGia?: (focusedLabel: string) => void;
}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isRailInline, setIsRailInline] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const syncWidth = () => {
      setIsRailInline(el.getBoundingClientRect().width >= 960);
    };
    syncWidth();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const socialData = useQuery(api.social.listSocialWorkspaceData, {
    workspaceId,
  });
  const marketingProjects = useQuery(api.marketing.listMarketingProjects, {
    workspaceId,
  });

  const updatePostSchedule = useMutation(api.social.updatePostSchedule);
  const bulkSchedulePosts = useMutation(api.social.bulkSchedulePosts);
  const queueEvergreenRepeatNow = useMutation(
    api.social.queueEvergreenRepeatNow,
  );
  const savePostResults = useMutation(api.social.savePostResults);
  const retryFailedPost = useMutation(api.social.retryFailedPost);
  const deleteSocialPost = useMutation(api.social.deleteSocialPost);
  const duplicateSocialPost = useMutation(api.social.duplicateSocialPost);

  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  const [platformFilter, setPlatformFilter] = useState<SocialPlatform | "all">(
    "all",
  );
  const [statusFilter, setStatusFilter] = useState<SocialStatus | "all">("all");
  const [campaignFilter, setCampaignFilter] = useState<string>("all");
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [evergreenOnly, setEvergreenOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [weekAnchor, setWeekAnchor] = useState(() => new Date());
  const [trayOpen, setTrayOpen] = useState(true);
  const [mobileTrayOpen, setMobileTrayOpen] = useState(false);
  const [inboxSearchOpen, setInboxSearchOpen] = useState(false);
  const [inboxSearchQuery, setInboxSearchQuery] = useState("");
  const [postingPlanOpen, setPostingPlanOpen] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);
  const [shareApprovalOpen, setShareApprovalOpen] = useState(false);
  const [smartScheduleOpen, setSmartScheduleOpen] = useState(false);
  const [smartScheduleBusy, setSmartScheduleBusy] = useState(false);

  const selectedPostId = searchParams.get("post");
  const setSelectedPostId = useCallback(
    (postId: string | null) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (postId) next.set("post", postId);
          else next.delete("post");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const posts = useMemo(
    () => (socialData?.posts ?? []) as SocialPostRecord[],
    [socialData?.posts],
  );

  const reminderRecipientOptions = useMemo(
    () =>
      (socialData?.reminderRecipientOptions ?? []) as ReminderRecipientOption[],
    [socialData?.reminderRecipientOptions],
  );

  const resultsSummary = useMemo(() => computeResultsSummary(posts), [posts]);

  const savedPostingPlan = socialData?.postingPlan;

  const activeTimezone = resolveWorkspaceTimezone(
    savedPostingPlan?.timezone ?? socialData?.workspaceTimezone,
  );

  const activePlan: PostingPlanConfig = useMemo(
    () =>
      savedPostingPlan
        ? {
            timezone: savedPostingPlan.timezone,
            weeklyTargets: savedPostingPlan.weeklyTargets,
            pillarMix: savedPostingPlan.pillarMix,
            preferredHours:
              savedPostingPlan.preferredHours ??
              DEFAULT_POSTING_PLAN.preferredHours,
            reminders: savedPostingPlan.reminders ?? DEFAULT_REMINDERS_CONFIG,
            updatedAt: savedPostingPlan.updatedAt,
          }
        : {
            ...DEFAULT_POSTING_PLAN,
            timezone: activeTimezone,
            reminders: DEFAULT_REMINDERS_CONFIG,
          },
    [savedPostingPlan, activeTimezone],
  );

  const readinessMap = useMemo(() => {
    const map = new Map<string, PostReadinessResult>();
    for (const post of posts) {
      map.set(post._id, evaluatePostReadiness(post, posts));
    }
    return map;
  }, [posts]);

  const failedCount = useMemo(
    () => posts.filter((p) => p.status === "failed").length,
    [posts],
  );

  const attentionCount = useMemo(() => {
    let count = 0;
    for (const post of posts) {
      if (post.status === "failed") {
        count += 1;
        continue;
      }
      const result = readinessMap.get(post._id);
      if (result && (result.level === "overdue" || result.level === "warning")) {
        count += 1;
      }
    }
    return count;
  }, [posts, readinessMap]);

  const cadenceAlerts = useMemo(
    () => evaluateCadenceAlerts(posts, activePlan, monthCursor),
    [posts, activePlan, monthCursor],
  );

  const campaigns = useMemo<CampaignOption[]>(() => {
    const rows = marketingProjects?.campaigns ?? [];
    const out: CampaignOption[] = [];
    for (const row of rows) {
      if (!row.marketingCampaignId) continue;
      out.push({
        id: row.marketingCampaignId,
        name: row.name,
        status: row.campaignStatus,
      });
    }
    return out;
  }, [marketingProjects?.campaigns]);

  const campaignNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of campaigns) map.set(c.id, c.name);
    return map;
  }, [campaigns]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = posts.filter((post) => {
      if (platformFilter !== "all" && post.platform !== platformFilter) {
        return false;
      }
      if (statusFilter !== "all" && post.status !== statusFilter) {
        return false;
      }
      if (campaignFilter === "__none__" && post.campaignId) {
        return false;
      }
      if (
        campaignFilter !== "all" &&
        campaignFilter !== "__none__" &&
        post.campaignId !== campaignFilter
      ) {
        return false;
      }
      if (evergreenOnly && !post.evergreenEnabled) {
        return false;
      }
      if (attentionOnly) {
        const readiness = readinessMap.get(post._id);
        if (
          post.status !== "failed" &&
          (!readiness || readiness.level === "ready")
        ) {
          return false;
        }
      }
      if (q) {
        const hay = `${post.title} ${post.caption} ${post.hashtags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (attentionOnly) {
      return [...list].sort((a, b) => {
        const aFailed = a.status === "failed" ? 0 : 1;
        const bFailed = b.status === "failed" ? 0 : 1;
        return aFailed - bFailed;
      });
    }
    return list;
  }, [
    posts,
    platformFilter,
    statusFilter,
    campaignFilter,
    evergreenOnly,
    attentionOnly,
    readinessMap,
    searchQuery,
  ]);

  const unscheduledPosts = useMemo(
    () =>
      filteredPosts.filter(
        (p) =>
          !p.scheduledAt?.trim() &&
          p.status !== "published" &&
          p.status !== "failed",
      ),
    [filteredPosts],
  );

  const visibleInboxPosts = useMemo(() => {
    const q = inboxSearchQuery.trim().toLowerCase();
    if (!q) return unscheduledPosts;
    return unscheduledPosts.filter((post) => {
      const camp = post.campaignId ? (campaignNames.get(post.campaignId) ?? "") : "";
      const hay = `${post.title} ${post.caption} ${post.hashtags.join(" ")} ${camp}`.toLowerCase();
      return hay.includes(q);
    });
  }, [unscheduledPosts, inboxSearchQuery, campaignNames]);

  const scheduledDateCount = useMemo(
    () =>
      posts.filter(
        (p) => Boolean(p.scheduledAt?.trim()) && p.status !== "published",
      ).length,
    [posts],
  );

  const insights = useMemo(
    () => computeCalendarInsights(posts, monthCursor),
    [posts, monthCursor],
  );

  const monthShortLabel = useMemo(
    () =>
      monthCursor.toLocaleString(undefined, {
        month: "short",
        year: "numeric",
      }),
    [monthCursor],
  );

  const selectedPost = useMemo(
    () =>
      socialData !== undefined && selectedPostId
        ? (posts.find((p) => p._id === selectedPostId) ?? null)
        : null,
    [socialData, posts, selectedPostId],
  );

  const hasActiveFilters =
    platformFilter !== "all" ||
    statusFilter !== "all" ||
    campaignFilter !== "all" ||
    attentionOnly ||
    evergreenOnly ||
    searchQuery.trim().length > 0;

  useEffect(() => {
    if (!onStudioContextChange) return;
    const monthLabel = monthCursor.toLocaleString(undefined, {
      month: "long",
      year: "numeric",
    });
    const pillarCounts = new Map<ContentPillar, number>();
    for (const post of posts) {
      if (!post.contentPillar) continue;
      pillarCounts.set(
        post.contentPillar,
        (pillarCounts.get(post.contentPillar) ?? 0) + 1,
      );
    }
    const pillarSummary =
      pillarCounts.size > 0
        ? `Pillars: ${Array.from(pillarCounts.entries())
            .map(([k, count]) => `${CONTENT_PILLAR_META[k].shortLabel} ${count}`)
            .join(", ")}`
        : null;
    const extra = [
      `TZ: ${formatTimezoneLabel(activeTimezone)}`,
      attentionCount > 0 ? `${attentionCount} need attention` : null,
      pillarSummary,
      insights.gapHint ? `Gap alert: ${insights.gapHint}` : null,
      insights.busyDays.length > 0
        ? `Crowded days: ${insights.busyDays.length}`
        : null,
      insights.unscheduledCount > 0
        ? `${insights.unscheduledCount} unscheduled`
        : null,
    ]
      .filter(Boolean)
      .join(" · ");

    onStudioContextChange(
      `Active Screen: Posting Calendar (${viewMode} view, ${monthLabel} · ${insights.summaryLine}${extra ? ` · ${extra}` : ""}).`,
    );
    return () => onStudioContextChange(undefined);
  }, [
    onStudioContextChange,
    viewMode,
    monthCursor,
    insights,
    posts,
    activeTimezone,
    attentionCount,
  ]);

  const openSocialStudio = useCallback(
    (opts?: { postId?: string; dateKey?: string }) => {
      const params = new URLSearchParams();
      params.set("tab", "social");
      if (opts?.postId) params.set("post", opts.postId);
      if (opts?.dateKey) params.set("date", opts.dateKey);
      navigate(`/w/${workspaceId}/creative-social?${params.toString()}`);
    },
    [navigate, workspaceId],
  );

  const handleUpdateSchedule = useCallback(
    async (postId: string, patch: DrawerUpdatePayload) => {
      try {
        await updatePostSchedule({
          workspaceId,
          postId: postId as Id<"socialPosts">,
          ...(patch.scheduledAt !== undefined
            ? { scheduledAt: patch.scheduledAt }
            : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.reviewNote !== undefined
            ? { reviewNote: patch.reviewNote }
            : {}),
          ...(patch.campaignId !== undefined
            ? { campaignId: patch.campaignId }
            : {}),
          ...(patch.contentPillar !== undefined
            ? { contentPillar: patch.contentPillar }
            : {}),
          ...(patch.firstComment !== undefined
            ? { firstComment: patch.firstComment }
            : {}),
          ...(patch.evergreenEnabled !== undefined
            ? { evergreenEnabled: patch.evergreenEnabled }
            : {}),
          ...(patch.evergreenIntervalDays !== undefined
            ? { evergreenIntervalDays: patch.evergreenIntervalDays }
            : {}),
          ...(patch.externalPostUrl !== undefined
            ? { externalPostUrl: patch.externalPostUrl }
            : {}),
        });
        toast.success("Post updated");
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not update post"));
      }
    },
    [updatePostSchedule, workspaceId],
  );

  const handleMakeEvergreen = useCallback(
    async (postId: string, intervalDays: EvergreenIntervalDays) => {
      try {
        await updatePostSchedule({
          workspaceId,
          postId: postId as Id<"socialPosts">,
          evergreenEnabled: true,
          evergreenIntervalDays: intervalDays,
        });
        toast.success(`Repeat turned on (every ${intervalDays} days)`);
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not enable repeat"));
      }
    },
    [updatePostSchedule, workspaceId],
  );

  const handleQueueRepeatNow = useCallback(
    async (postId: string, intervalDays: EvergreenIntervalDays) => {
      try {
        await queueEvergreenRepeatNow({
          workspaceId,
          postId: postId as Id<"socialPosts">,
          intervalDays,
        });
        toast.success(`Next repeat queued (${intervalDays} days out)`);
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not queue repeat"));
      }
    },
    [queueEvergreenRepeatNow, workspaceId],
  );

  const handleSaveResults = useCallback(
    async (postId: string, payload: SavePostResultsPayload) => {
      try {
        await savePostResults({
          workspaceId,
          postId: postId as Id<"socialPosts">,
          ...(payload.externalPostUrl !== undefined
            ? { externalPostUrl: payload.externalPostUrl }
            : {}),
          metrics: payload.metrics,
        });
        toast.success("Results saved");
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not save results"));
      }
    },
    [savePostResults, workspaceId],
  );

  const handleRetryFailed = useCallback(
    async (postId: string, scheduledAt?: string) => {
      try {
        await retryFailedPost({
          workspaceId,
          postId: postId as Id<"socialPosts">,
          ...(scheduledAt !== undefined ? { scheduledAt } : {}),
        });
        toast.success("Post moved back to schedule");
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not retry post"));
      }
    },
    [retryFailedPost, workspaceId],
  );

  const handleQuickFillSlot = useCallback(
    (post: SocialPostRecord) => {
      const slot = findNextBestSlot(
        post.platform,
        posts,
        activePlan,
        post.contentPillar,
      );
      const prevScheduledAt = post.scheduledAt ?? "";
      const prevStatus = post.status;
      const nextStatus: SocialStatus =
        prevStatus === "idea" ||
        prevStatus === "draft" ||
        prevStatus === "approved"
          ? "scheduled"
          : prevStatus;

      void updatePostSchedule({
        workspaceId,
        postId: post._id as Id<"socialPosts">,
        scheduledAt: slot.scheduledAt,
        status: nextStatus,
      })
        .then(() => {
          toast.success(
            `Scheduled "${post.title}" for ${formatFriendlyDate(slot.dayKey)} · ${slot.time}`,
            {
              description: slot.reason,
              action: {
                label: "Undo",
                onClick: () => {
                  void updatePostSchedule({
                    workspaceId,
                    postId: post._id as Id<"socialPosts">,
                    scheduledAt: prevScheduledAt,
                    status: prevStatus,
                  }).catch((err) => {
                    toast.error(getErrorMessage(err, "Could not undo slot"));
                  });
                },
              },
            },
          );
        })
        .catch((err) => {
          toast.error(getErrorMessage(err, "Could not schedule post"));
        });
    },
    [posts, activePlan, updatePostSchedule, workspaceId],
  );

  const handleApplySmartSchedule = useCallback(
    async (
      updates: Array<{
        postId: string;
        scheduledAt: string | null;
        status?: SocialStatus;
        contentPillar?: ContentPillar | null;
      }>,
    ) => {
      if (updates.length === 0) return;
      setSmartScheduleBusy(true);
      try {
        const res = await bulkSchedulePosts({
          workspaceId,
          updates: updates.map((u) => ({
            postId: u.postId as Id<"socialPosts">,
            scheduledAt: u.scheduledAt,
            ...(u.status !== undefined ? { status: u.status } : {}),
            ...(u.contentPillar !== undefined
              ? { contentPillar: u.contentPillar }
              : {}),
          })),
        });
        setSmartScheduleOpen(false);
        toast.success(
          `Scheduled ${res.updatedCount} ${res.updatedCount === 1 ? "post" : "posts"}`,
          {
            description: formatTimezoneLabel(activeTimezone),
            action: {
              label: "Undo",
              onClick: () => {
                void bulkSchedulePosts({
                  workspaceId,
                  updates: res.previousState.map((p) => ({
                    postId: p.postId,
                    scheduledAt: p.scheduledAt,
                    status: p.status,
                    contentPillar: p.contentPillar,
                  })),
                }).catch((err) => {
                  toast.error(getErrorMessage(err, "Could not undo schedule"));
                });
              },
            },
          },
        );
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not apply smart schedule"));
      } finally {
        setSmartScheduleBusy(false);
      }
    },
    [bulkSchedulePosts, workspaceId, activeTimezone],
  );

  const handleDropPostOnDay = useCallback(
    async (postId: string, targetDayKey: string) => {
      const post = posts.find((p) => p._id === postId);
      if (!post) return;
      const prevScheduledAt = post.scheduledAt ?? "";
      const prevStatus = post.status;
      const existingParts = parseScheduledParts(post.scheduledAt);
      const time = existingParts?.time ?? BEST_TIMES_BY_PLATFORM[post.platform][0];
      const nextScheduledAt = combineScheduledAt(targetDayKey, time);

      if (nextScheduledAt === prevScheduledAt) return;

      const nextStatus: SocialStatus =
        prevStatus === "idea" ||
        prevStatus === "draft" ||
        prevStatus === "approved"
          ? "scheduled"
          : prevStatus;

      try {
        await updatePostSchedule({
          workspaceId,
          postId: post._id as Id<"socialPosts">,
          scheduledAt: nextScheduledAt,
          status: nextStatus,
        });

        toast.success(
          `Moved "${post.title}" to ${formatFriendlyDate(targetDayKey)} · ${time}`,
          {
            action: {
              label: "Undo",
              onClick: () => {
                void updatePostSchedule({
                  workspaceId,
                  postId: post._id as Id<"socialPosts">,
                  scheduledAt: prevScheduledAt,
                  status: prevStatus,
                }).catch((err) => {
                  toast.error(getErrorMessage(err, "Could not undo move"));
                });
              },
            },
          },
        );
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not reschedule post"));
      }
    },
    [posts, updatePostSchedule, workspaceId],
  );

  const handleSwapSchedule = useCallback(
    async (sourcePostId: string, targetPostId: string) => {
      const source = posts.find((p) => p._id === sourcePostId);
      const target = posts.find((p) => p._id === targetPostId);
      if (!source || !target) return;

      const srcDate = source.scheduledAt ?? "";
      const tgtDate = target.scheduledAt ?? "";
      if (!srcDate && !tgtDate) {
        toast.info("Schedule at least one of these posts first to swap dates");
        return;
      }

      try {
        await Promise.all([
          updatePostSchedule({
            workspaceId,
            postId: source._id as Id<"socialPosts">,
            scheduledAt: tgtDate,
          }),
          updatePostSchedule({
            workspaceId,
            postId: target._id as Id<"socialPosts">,
            scheduledAt: srcDate,
          }),
        ]);

        toast.success(`Swapped dates for "${source.title}" and "${target.title}"`, {
          action: {
            label: "Undo",
            onClick: () => {
              void Promise.all([
                updatePostSchedule({
                  workspaceId,
                  postId: source._id as Id<"socialPosts">,
                  scheduledAt: srcDate,
                }),
                updatePostSchedule({
                  workspaceId,
                  postId: target._id as Id<"socialPosts">,
                  scheduledAt: tgtDate,
                }),
              ]).catch((err) => {
                toast.error(getErrorMessage(err, "Could not undo swap"));
              });
            },
          },
        });
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not swap post dates"));
      }
    },
    [posts, updatePostSchedule, workspaceId],
  );

  const handleBulkUpdateStatus = useCallback(
    async (postIds: string[], status: SocialStatus) => {
      try {
        await Promise.all(
          postIds.map((id) =>
            updatePostSchedule({
              workspaceId,
              postId: id as Id<"socialPosts">,
              status,
            }),
          ),
        );
        toast.success(
          `Updated ${postIds.length} ${postIds.length === 1 ? "post" : "posts"} to ${STATUS_META[status].label}`,
        );
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not update selected posts"));
      }
    },
    [updatePostSchedule, workspaceId],
  );

  const handleDuplicatePlusWeek = useCallback(
    async (post: SocialPostRecord) => {
      const baseParts = parseScheduledParts(post.scheduledAt);
      const baseDay = baseParts?.dayKey ?? formatDayKey(new Date());
      const baseTime =
        baseParts?.time ?? BEST_TIMES_BY_PLATFORM[post.platform][0];
      const nextScheduledAt = combineScheduledAt(
        shiftDayKey(baseDay, 7),
        baseTime,
      );

      try {
        const result = await duplicateSocialPost({
          workspaceId,
          postId: post._id as Id<"socialPosts">,
          scheduledAt: nextScheduledAt,
          titleSuffix: "(+1 wk)",
        });
        toast.success(
          `Duplicated for ${formatFriendlyDate(shiftDayKey(baseDay, 7))} · ${baseTime}`,
        );
        if (result?.postId) {
          setSelectedPostId(result.postId);
        }
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not duplicate post"));
      }
    },
    [duplicateSocialPost, setSelectedPostId, workspaceId],
  );

  const handleDeletePost = useCallback(
    async (postId: string) => {
      try {
        await deleteSocialPost({
          workspaceId,
          postId: postId as Id<"socialPosts">,
        });
        if (selectedPostId === postId) setSelectedPostId(null);
        toast.success("Post deleted");
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not delete post"));
      }
    },
    [deleteSocialPost, selectedPostId, setSelectedPostId, workspaceId],
  );

  const handleCopyCaption = useCallback((post: SocialPostRecord) => {
    const text = getPostCaptionWithTags(post);
    if (!text) {
      toast.info("This post does not have a caption yet");
      return;
    }
    void navigator.clipboard.writeText(text).then(
      () => toast.success("Caption copied"),
      () => toast.error("Could not copy caption"),
    );
  }, []);

  const handleDownloadSlide = useCallback(
    async (post: SocialPostRecord, slideIndex = 0) => {
      try {
        await downloadPostSlidePng(post, slideIndex);
        toast.success("Slide PNG downloaded");
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not export PNG"));
      }
    },
    [],
  );

  const todayKey = formatDayKey(new Date());

  const sendGiaPrompt = useCallback(
    (prompt: string) => {
      if (onStartGiaGuided) {
        onStartGiaGuided(prompt);
      } else {
        onFocusCopilot?.(prompt);
      }
    },
    [onStartGiaGuided, onFocusCopilot],
  );

  const handleGapAlertClick = useCallback(() => {
    sendGiaPrompt(insights.aiPromptSummary);
  }, [sendGiaPrompt, insights.aiPromptSummary]);

  const handleAskGiaClick = useCallback(() => {
    if (onGreetGia) {
      onGreetGia("Posting Calendar");
    } else {
      onFocusCopilot?.(insights.aiPromptSummary);
    }
  }, [onGreetGia, onFocusCopilot, insights.aiPromptSummary]);

  const clearAllFilters = useCallback(() => {
    setPlatformFilter("all");
    setStatusFilter("all");
    setCampaignFilter("all");
    setAttentionOnly(false);
    setEvergreenOnly(false);
    setSearchQuery("");
  }, []);

  const inboxButtonActive = isRailInline ? trayOpen : mobileTrayOpen;

  return (
    <div
      ref={containerRef}
      className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background"
    >
      {/* ONE Calm Single-Row Top Header */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-background px-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
          {VIEW_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setViewMode(tab.id)}
                className={cn(
                  CALM_PILL_TAB_BASE,
                  "h-7 whitespace-nowrap px-2 @[680px]:px-2.5",
                  active ? CALM_PILL_TAB_ACTIVE : CALM_PILL_TAB_INACTIVE,
                )}
              >
                <Icon className="size-3.5 shrink-0" />
                {tab.id === "grid" ? (
                  <>
                    <span className="hidden @[920px]:inline">{tab.label}</span>
                    <span className="@[920px]:hidden">Grid</span>
                  </>
                ) : (
                  <span>{tab.label}</span>
                )}
              </button>
            );
          })}

          {insights.gapHint && socialData !== undefined && (
            <button
              type="button"
              onClick={handleGapAlertClick}
              className="hidden shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 transition-colors hover:bg-amber-500/20 @[920px]:inline-flex dark:text-amber-300"
              title="Click to ask GIA for post ideas to fill this open stretch"
            >
              <AlertCircle className="size-3" />
              {insights.gapHint}
            </button>
          )}

          {attentionOnly && (
            <button
              type="button"
              onClick={() => setAttentionOnly(false)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-800 transition-colors hover:bg-amber-500/25 dark:text-amber-200"
              title="Clear Needs Attention filter"
            >
              <span>Attention</span>
              <X className="size-3" />
            </button>
          )}

          {evergreenOnly && (
            <button
              type="button"
              onClick={() => setEvergreenOnly(false)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-800 transition-colors hover:bg-emerald-500/25 dark:text-emerald-200"
              title="Clear Evergreen filter"
            >
              <Repeat2 className="size-3" />
              <span>Evergreen</span>
              <X className="size-3" />
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Filters"
                title="Filters"
                className="relative h-7 cursor-pointer gap-1.5 rounded-lg px-2 text-xs"
              >
                <SlidersHorizontal className="size-3.5" />
                <span className="hidden @[880px]:inline">Filters</span>
                {hasActiveFilters && (
                  <span
                    className="size-1.5 rounded-full bg-primary"
                    aria-label="Filters active"
                  />
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-72 space-y-3 border-border bg-card p-3 shadow-xl"
            >
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Platform
                </p>
                <Select
                  value={platformFilter}
                  onValueChange={(v) =>
                    setPlatformFilter(v as SocialPlatform | "all")
                  }
                >
                  <SelectTrigger className="h-8 w-full text-xs">
                    <SelectValue placeholder="All platforms" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All platforms</SelectItem>
                    {(Object.keys(PLATFORM_META) as SocialPlatform[]).map(
                      (p) => (
                        <SelectItem key={p} value={p}>
                          {PLATFORM_META[p].label}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Status
                </p>
                <Select
                  value={statusFilter}
                  onValueChange={(v) =>
                    setStatusFilter(v as SocialStatus | "all")
                  }
                >
                  <SelectTrigger className="h-8 w-full text-xs">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    {(Object.keys(STATUS_META) as SocialStatus[]).map((s) => (
                      <SelectItem key={s} value={s}>
                        {STATUS_META[s].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Campaign
                </p>
                <Select value={campaignFilter} onValueChange={setCampaignFilter}>
                  <SelectTrigger className="h-8 w-full text-xs">
                    <SelectValue placeholder="All campaigns" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All campaigns</SelectItem>
                    <SelectItem value="__none__">No campaign</SelectItem>
                    {campaigns.map((camp) => (
                      <SelectItem key={camp.id} value={camp.id}>
                        {camp.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Search
                </p>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search posts…"
                    className="h-8 w-full pl-8 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/60 px-2.5 py-2">
                <Label
                  htmlFor="cal-filter-evergreen"
                  className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-foreground"
                >
                  <Repeat2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  Evergreen only
                </Label>
                <Switch
                  id="cal-filter-evergreen"
                  size="sm"
                  checked={evergreenOnly}
                  onCheckedChange={setEvergreenOnly}
                />
              </div>

              {hasActiveFilters && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 w-full cursor-pointer gap-1 text-xs text-muted-foreground"
                  onClick={clearAllFilters}
                >
                  <X className="size-3.5" />
                  Clear filters
                </Button>
              )}
            </PopoverContent>
          </Popover>

          <Button
            type="button"
            size="sm"
            variant={inboxButtonActive ? "secondary" : "outline"}
            aria-label="Posting Calendar Inbox"
            title="Posting Calendar Inbox"
            className="h-7 cursor-pointer gap-1.5 rounded-lg px-2 text-xs"
            onClick={() => {
              if (isRailInline) setTrayOpen((v) => !v);
              else setMobileTrayOpen((v) => !v);
            }}
          >
            <Inbox className="size-3.5" />
            <span className="hidden @[880px]:inline">Inbox</span>
            <span className="rounded-full bg-foreground/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none">
              {unscheduledPosts.length}
            </span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Share for approval"
            title="Share for approval"
            className="h-7 cursor-pointer gap-1.5 rounded-lg px-2 text-xs"
            onClick={() => setShareApprovalOpen(true)}
          >
            <Share2 className="size-3.5" />
            <span className="hidden @[920px]:inline">Share</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 cursor-pointer gap-1.5 rounded-lg px-2 text-xs"
            onClick={handleAskGiaClick}
          >
            <Sparkles className="size-3.5 text-primary" />
            <span className="hidden @[560px]:inline">Ask GIA</span>
          </Button>

          <Button
            type="button"
            size="sm"
            className="h-7 cursor-pointer gap-1 rounded-lg px-2.5 text-xs font-medium"
            onClick={() => openSocialStudio({ dateKey: todayKey })}
          >
            <Plus className="size-3.5" />
            <span>New Post</span>
          </Button>
        </div>
      </div>

      {/* Two-Column Body: Left Shaded Rail + Main Calendar Stage */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
        {trayOpen && (
          <aside className="hidden shrink-0 flex-col gap-3 overflow-y-auto border-r border-border/70 bg-muted/25 p-3 @[960px]:flex @[960px]:w-[292px] @[1120px]:w-[336px]">
            {/* Card #1: Calendar Pulse */}
            <div className="space-y-2 rounded-xl border border-border/80 bg-sidebar-accent p-3 shadow-[inset_2.5px_0_0_var(--primary)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      attentionCount > 0 || insights.needsReviewCount > 0
                        ? "bg-amber-500"
                        : "bg-emerald-500",
                    )}
                  />
                  <h2 className="truncate text-xs font-semibold text-sidebar-accent-foreground">
                    Calendar Pulse
                  </h2>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {monthShortLabel}
                </span>
              </div>

              <p className="truncate text-[10px] text-muted-foreground">
                {formatTimezoneLabel(activeTimezone)}
              </p>

              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-lg bg-foreground/[0.04] px-2 py-1.5">
                  <p className="text-sm font-semibold tabular-nums leading-tight text-sidebar-accent-foreground">
                    {socialData === undefined ? "—" : scheduledDateCount}
                  </p>
                  <p className="text-[10px] text-muted-foreground">Scheduled</p>
                </div>
                <div className="rounded-lg bg-foreground/[0.04] px-2 py-1.5">
                  <p className="text-sm font-semibold tabular-nums leading-tight text-sidebar-accent-foreground">
                    {socialData === undefined ? "—" : unscheduledPosts.length}
                  </p>
                  <p className="text-[10px] text-muted-foreground">Inbox</p>
                </div>
                <div className="rounded-lg bg-foreground/[0.04] px-2 py-1.5">
                  <p className="text-sm font-semibold tabular-nums leading-tight text-sidebar-accent-foreground">
                    {socialData === undefined ? "—" : insights.needsReviewCount}
                  </p>
                  <p className="text-[10px] text-muted-foreground">Review</p>
                </div>
              </div>

              {attentionCount > 0 && socialData !== undefined && (
                <button
                  type="button"
                  aria-pressed={attentionOnly}
                  onClick={() => setAttentionOnly((v) => !v)}
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors",
                    failedCount > 0
                      ? attentionOnly
                        ? "border-rose-500/50 bg-rose-500/20 text-rose-800 dark:text-rose-100"
                        : "border-rose-500/35 bg-rose-500/10 text-rose-700 hover:bg-rose-500/18 dark:text-rose-300"
                      : attentionOnly
                        ? "border-amber-500/50 bg-amber-500/20 text-amber-800 dark:text-amber-100"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-700 hover:bg-amber-500/18 dark:text-amber-300",
                  )}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span className="truncate">
                      {failedCount > 0
                        ? `Needs Attention (${failedCount} failed)`
                        : "Needs Attention"}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-background/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none text-foreground">
                    {attentionCount}
                  </span>
                </button>
              )}

              {insights.gapHint && socialData !== undefined && (
                <button
                  type="button"
                  onClick={handleGapAlertClick}
                  className="flex w-full cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500/12 px-2 py-1 text-left text-[11px] font-medium text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
                >
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span className="truncate">{insights.gapHint}</span>
                </button>
              )}

              {cadenceAlerts.length > 0 && socialData !== undefined && (
                <div className="space-y-1 border-t border-border/50 pt-2">
                  {cadenceAlerts.slice(0, 3).map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => sendGiaPrompt(alert.fixPrompt)}
                      className="flex w-full cursor-pointer items-start gap-1.5 rounded-md px-1.5 py-1 text-left text-[10px] leading-snug text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
                    >
                      <span
                        className={cn(
                          "mt-1 size-1.5 shrink-0 rounded-full",
                          alert.severity === "warning"
                            ? "bg-amber-500"
                            : "bg-primary/70",
                        )}
                      />
                      <span className="min-w-0 flex-1">{alert.message}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 w-full cursor-pointer gap-1.5 bg-background/60 text-[11px] hover:bg-background"
                  onClick={() => setPostingPlanOpen(true)}
                >
                  <CalendarCog className="size-3.5 shrink-0" />
                  Posting Plan
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 w-full cursor-pointer gap-1.5 bg-background/60 text-[11px] hover:bg-background"
                  onClick={() => setResultsOpen(true)}
                >
                  <BarChart3 className="size-3.5 shrink-0" />
                  Results
                </Button>
              </div>
            </div>

            {/* Posting Calendar Inbox Section */}
            <div className="space-y-2 border-t border-border/60 pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <h3 className="truncate text-[11px] font-semibold text-muted-foreground">
                    Posting Calendar Inbox
                  </h3>
                  <span className="rounded-full bg-foreground/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none text-foreground">
                    {unscheduledPosts.length}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    type="button"
                    size="icon"
                    variant={inboxSearchOpen ? "secondary" : "ghost"}
                    className="size-6 cursor-pointer text-muted-foreground"
                    aria-label="Search inbox posts"
                    onClick={() => {
                      setInboxSearchOpen((open) => {
                        if (open) setInboxSearchQuery("");
                        return !open;
                      });
                    }}
                  >
                    <Search className="size-3" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-6 cursor-pointer text-muted-foreground"
                    aria-label="Hide inbox rail"
                    onClick={() => setTrayOpen(false)}
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              </div>

              {inboxSearchOpen && (
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={inboxSearchQuery}
                    onChange={(e) => setInboxSearchQuery(e.target.value)}
                    placeholder="Filter inbox…"
                    className="h-7 bg-background pr-7 pl-7 text-xs"
                  />
                  {inboxSearchQuery && (
                    <button
                      type="button"
                      aria-label="Clear inbox search"
                      onClick={() => setInboxSearchQuery("")}
                      className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              )}

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={unscheduledPosts.length === 0}
                className="h-7 w-full cursor-pointer gap-1.5 bg-background text-[11px]"
                onClick={() => setSmartScheduleOpen(true)}
              >
                <Sparkles className="size-3.5 text-primary" />
                Smart Schedule
              </Button>

              <p className="text-[10px] text-muted-foreground">
                Drag any card onto Month or Week
              </p>

              <UnscheduledTrayList
                posts={visibleInboxPosts}
                campaignNames={campaignNames}
                onSelectPost={(post) => setSelectedPostId(post._id)}
                onQuickFillSlot={handleQuickFillSlot}
                onCreateNew={() => openSocialStudio()}
                isSearchFiltered={inboxSearchQuery.trim().length > 0}
                onClearSearch={() => setInboxSearchQuery("")}
              />
            </div>
          </aside>
        )}

        <div className="min-w-0 flex-1 overflow-auto p-4">
          {socialData === undefined ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-64" />
              <Skeleton className="h-[440px] w-full rounded-2xl" />
            </div>
          ) : viewMode === "month" || viewMode === "week" ? (
            <CalendarMonthWeek
              mode={viewMode}
              posts={filteredPosts}
              monthCursor={monthCursor}
              weekAnchor={weekAnchor}
              campaignNames={campaignNames}
              busyDayPlatforms={insights.busyDayPlatforms}
              onMonthShift={(delta) =>
                setMonthCursor(
                  (d) => new Date(d.getFullYear(), d.getMonth() + delta, 1),
                )
              }
              onWeekShift={(delta) =>
                setWeekAnchor(
                  (d) =>
                    new Date(
                      d.getFullYear(),
                      d.getMonth(),
                      d.getDate() + delta * 7,
                    ),
                )
              }
              onJumpToday={() => {
                const now = new Date();
                setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                setWeekAnchor(now);
              }}
              onSelectPost={(post) => setSelectedPostId(post._id)}
              onCreateForDate={(dateKey) => openSocialStudio({ dateKey })}
              onDropPostOnDay={(postId, dayKey) =>
                void handleDropPostOnDay(postId, dayKey)
              }
            />
          ) : (
            <CalendarQueueGrid
              mode={viewMode}
              posts={filteredPosts}
              campaignNames={campaignNames}
              onSelectPost={(post) => setSelectedPostId(post._id)}
              onCreateForDate={(dateKey) => openSocialStudio({ dateKey })}
              onEditInStudio={(post) => openSocialStudio({ postId: post._id })}
              onUpdateStatus={(postId, status) =>
                void handleUpdateSchedule(postId, { status })
              }
              onBulkUpdateStatus={handleBulkUpdateStatus}
              onCopyCaption={handleCopyCaption}
              onDownloadPng={(post) => handleDownloadSlide(post, 0)}
              onDeletePost={handleDeletePost}
              onSwapSchedule={(srcId, tgtId) =>
                void handleSwapSchedule(srcId, tgtId)
              }
            />
          )}
        </div>
      </div>

      {/* Mobile Unscheduled Tray Sheet */}
      <Sheet open={mobileTrayOpen} onOpenChange={setMobileTrayOpen}>
        <SheetContent side="right" className="flex w-80 flex-col gap-0 p-0">
          <SheetHeader className="space-y-2 border-b border-border/60 px-4 py-3 pr-10 text-left">
            <div>
              <SheetTitle className="text-sm">
                Posting Calendar Inbox ({unscheduledPosts.length})
              </SheetTitle>
              <SheetDescription className="text-xs">
                Tap any post to pick a date and time.
              </SheetDescription>
            </div>
            <div className="space-y-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={unscheduledPosts.length === 0}
                className="h-7 w-full cursor-pointer gap-1.5 text-[11px]"
                onClick={() => {
                  setMobileTrayOpen(false);
                  setSmartScheduleOpen(true);
                }}
              >
                <Sparkles className="size-3.5 text-primary" />
                Smart Schedule
              </Button>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 w-full cursor-pointer gap-1 px-2.5 text-[11px]"
                  onClick={() => {
                    setMobileTrayOpen(false);
                    setPostingPlanOpen(true);
                  }}
                >
                  <CalendarCog className="size-3.5 shrink-0" />
                  Posting Plan
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 w-full cursor-pointer gap-1 px-2.5 text-[11px]"
                  onClick={() => {
                    setMobileTrayOpen(false);
                    setResultsOpen(true);
                  }}
                >
                  <BarChart3 className="size-3.5 shrink-0" />
                  Results
                </Button>
              </div>
            </div>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-3">
            <UnscheduledTrayList
              posts={unscheduledPosts}
              campaignNames={campaignNames}
              onSelectPost={(post) => {
                setMobileTrayOpen(false);
                setSelectedPostId(post._id);
              }}
              onQuickFillSlot={handleQuickFillSlot}
              onCreateNew={() => {
                setMobileTrayOpen(false);
                openSocialStudio();
              }}
            />
          </div>
        </SheetContent>
      </Sheet>

      {/* Quick Preview & Schedule Drawer */}
      <CalendarPostDrawer
        post={selectedPost}
        allPosts={posts}
        plan={activePlan}
        timezone={activeTimezone}
        open={Boolean(selectedPost)}
        campaigns={campaigns}
        averageScore={resultsSummary.averageScore}
        reminderSettings={activePlan.reminders}
        onOpenChange={(open) => {
          if (!open) setSelectedPostId(null);
        }}
        onUpdate={handleUpdateSchedule}
        onDuplicatePlusWeek={handleDuplicatePlusWeek}
        onDeletePost={handleDeletePost}
        onEditInStudio={(post) => openSocialStudio({ postId: post._id })}
        onCopyCaption={handleCopyCaption}
        onDownloadSlide={handleDownloadSlide}
        onAskGiaFix={sendGiaPrompt}
        onQueueRepeatNow={handleQueueRepeatNow}
        onSaveResults={handleSaveResults}
        onRetryFailed={handleRetryFailed}
      />

      {/* Posting Plan Settings Dialog */}
      <CalendarPostingPlanDialog
        open={postingPlanOpen}
        onOpenChange={setPostingPlanOpen}
        workspaceId={workspaceId}
        currentPlan={activePlan}
        workspaceTimezone={activeTimezone}
        posts={posts}
        reminderRecipientOptions={reminderRecipientOptions}
      />

      {/* Results & Learnings Dialog */}
      <CalendarResultsDialog
        open={resultsOpen}
        onOpenChange={setResultsOpen}
        workspaceId={workspaceId}
        posts={posts}
        currentPlan={activePlan}
        onMakeEvergreen={handleMakeEvergreen}
        onSelectPost={(post) => {
          setResultsOpen(false);
          setSelectedPostId(post._id);
        }}
      />

      {/* Share for Approval Dialog */}
      <CalendarShareApprovalDialog
        open={shareApprovalOpen}
        onOpenChange={setShareApprovalOpen}
        workspaceId={workspaceId}
        campaigns={campaigns}
        defaultMonthCursor={monthCursor}
      />

      {/* Smart Schedule Preview & Apply Dialog */}
      <CalendarSmartScheduleDialog
        open={smartScheduleOpen}
        onOpenChange={setSmartScheduleOpen}
        inboxPosts={unscheduledPosts}
        allPosts={posts}
        plan={activePlan}
        timezone={activeTimezone}
        busy={smartScheduleBusy}
        onApply={handleApplySmartSchedule}
      />
    </div>
  );
}
