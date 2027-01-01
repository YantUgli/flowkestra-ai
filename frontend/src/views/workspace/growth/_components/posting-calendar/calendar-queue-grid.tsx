import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  Grid3X3,
  GripHorizontal,
  Pencil,
  Plus,
  Repeat2,
  Send,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { cn } from "@/lib/utils.ts";
import type { SocialStatus } from "../social-templates.ts";
import { SocialSlideCanvas } from "../social-post-preview.tsx";
import {
  evaluatePostReadiness,
  type PostReadinessLevel,
  type PostReadinessResult,
} from "./calendar-smart-engine.ts";
import {
  CONTENT_PILLAR_META,
  PLATFORM_META,
  STATUS_META,
  formatDayKey,
  formatFriendlyDate,
  parseScheduledParts,
  toEditableSlide,
  type SocialPostRecord,
} from "./calendar-types.ts";

const READINESS_META: Record<
  PostReadinessLevel,
  { label: string; badge: string }
> = {
  ready: {
    label: "Ready",
    badge:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  warning: {
    label: "Warning",
    badge:
      "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  overdue: {
    label: "Overdue",
    badge: "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300",
  },
};

const GRID_DRAG_MIME = "application/x-social-grid-post-id";

export function CalendarQueueGrid({
  mode,
  posts,
  campaignNames,
  brandHandleHint,
  onSelectPost,
  onCreateForDate,
  onEditInStudio,
  onUpdateStatus,
  onBulkUpdateStatus,
  onCopyCaption,
  onDownloadPng,
  onDeletePost,
  onSwapSchedule,
}: {
  mode: "queue" | "grid";
  posts: SocialPostRecord[];
  campaignNames: Map<string, string>;
  brandHandleHint?: string;
  onSelectPost: (post: SocialPostRecord) => void;
  onCreateForDate: (dayKey: string) => void;
  onEditInStudio: (post: SocialPostRecord) => void;
  onUpdateStatus: (postId: string, status: SocialStatus) => Promise<void> | void;
  onBulkUpdateStatus: (
    postIds: string[],
    status: SocialStatus,
  ) => Promise<void> | void;
  onCopyCaption: (post: SocialPostRecord) => void;
  onDownloadPng: (post: SocialPostRecord) => Promise<void> | void;
  onDeletePost: (postId: string) => Promise<void> | void;
  onSwapSchedule: (sourcePostId: string, targetPostId: string) => void;
}) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [dragSourceId, setDragSourceId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const visibleIdSet = useMemo(() => new Set(posts.map((p) => p._id)), [posts]);
  const activeSelectedIds = useMemo(
    () => Array.from(selectedIds).filter((id) => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet],
  );

  const queueGroups = useMemo(() => {
    const failed = posts
      .filter((p) => p.status === "failed")
      .sort((a, b) =>
        (b.lastPublishAttemptAt ?? b.scheduledAt ?? b.updatedAt).localeCompare(
          a.lastPublishAttemptAt ?? a.scheduledAt ?? a.updatedAt,
        ),
      );
    const scheduled = posts
      .filter(
        (p) =>
          p.status !== "published" &&
          p.status !== "failed" &&
          Boolean(p.scheduledAt?.trim()),
      )
      .sort((a, b) => (a.scheduledAt ?? "").localeCompare(b.scheduledAt ?? ""));
    const unscheduled = posts
      .filter(
        (p) =>
          p.status !== "published" &&
          p.status !== "failed" &&
          !p.scheduledAt?.trim(),
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const published = posts
      .filter((p) => p.status === "published")
      .sort((a, b) =>
        (b.publishedAt ?? b.scheduledAt ?? b.updatedAt).localeCompare(
          a.publishedAt ?? a.scheduledAt ?? a.updatedAt,
        ),
      );
    return [
      { key: "failed", label: "Failed · Needs Retry", items: failed },
      { key: "scheduled", label: "Scheduled & Upcoming", items: scheduled },
      { key: "unscheduled", label: "Posting Calendar Inbox", items: unscheduled },
      { key: "published", label: "Published", items: published },
    ].filter((g) => g.items.length > 0);
  }, [posts]);

  const gridPosts = useMemo(() => {
    const ig = posts.filter((p) => p.platform === "instagram");
    const source = ig.length > 0 ? ig : posts;
    return [...source]
      .sort((a, b) => {
        const aTime = a.scheduledAt ?? a.publishedAt ?? "";
        const bTime = b.scheduledAt ?? b.publishedAt ?? "";
        if (aTime && bTime) return bTime.localeCompare(aTime);
        if (aTime) return -1;
        if (bTime) return 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      })
      .slice(0, 12);
  }, [posts]);

  const todayKey = formatDayKey(new Date());
  const readinessById = useMemo(() => {
    const map = new Map<string, PostReadinessResult>();
    for (const post of posts) {
      map.set(post._id, evaluatePostReadiness(post, posts));
    }
    return map;
  }, [posts]);
  const usingInstagramOnly = posts.some((p) => p.platform === "instagram");
  const displayHandle =
    brandHandleHint?.trim() ||
    gridPosts.find((p) => p.brandHandle?.trim())?.brandHandle?.trim() ||
    "@yourbrand";

  const toggleOne = (postId: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(postId);
      else next.delete(postId);
      return next;
    });
  };

  const handleBulk = async (status: SocialStatus) => {
    if (activeSelectedIds.length === 0) return;
    await onBulkUpdateStatus(activeSelectedIds, status);
    setSelectedIds(new Set());
  };

  if (mode === "grid") {
    const slotCount = Math.max(9, Math.ceil(gridPosts.length / 3) * 3);
    return (
      <div className="@container w-full">
        <div className="mx-auto flex w-full max-w-[820px] flex-col items-center gap-6 @[760px]:flex-row @[760px]:items-start @[760px]:justify-center">
        {/* Clean 3x3 Visual Phone Frame */}
        <div className="w-full max-w-[440px] shrink-0 overflow-hidden rounded-3xl border border-border/80 bg-card shadow-xs">
          <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-full bg-sidebar-accent text-[11px] font-semibold text-sidebar-accent-foreground">
                {displayHandle.replace(/^@/, "").slice(0, 2).toUpperCase() || "YB"}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">{displayHandle}</p>
                <p className="text-[10px] text-muted-foreground">
                  {usingInstagramOnly ? "Instagram feed preview" : "Visual feed preview"}
                </p>
              </div>
            </div>
            <Badge variant="outline" className="gap-1 text-[10px] font-medium">
              <Grid3X3 className="size-3" />
              3×3 Grid
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-1 bg-muted/20 p-1.5">
            {Array.from({ length: slotCount }, (_, i) => {
              const post = gridPosts[i];
              const slide = post?.slides[0];
              if (!post || !slide) {
                return (
                  <button
                    key={`empty-${i}`}
                    type="button"
                    onClick={() => onCreateForDate(todayKey)}
                    className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border/70 bg-background/60 text-muted-foreground/60 transition-colors hover:border-primary/45 hover:text-primary"
                    title="Plan next post"
                  >
                    <Plus className="size-4" />
                    <span className="text-[9px] font-medium">Plan</span>
                  </button>
                );
              }

              const sched = parseScheduledParts(post.scheduledAt);
              const isDragTarget = dragOverId === post._id && dragSourceId !== post._id;

              return (
                <button
                  key={post._id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    setDragSourceId(post._id);
                    e.dataTransfer.setData(GRID_DRAG_MIME, post._id);
                    e.dataTransfer.setData("text/plain", post._id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => {
                    setDragSourceId(null);
                    setDragOverId(null);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragOverId !== post._id) setDragOverId(post._id);
                  }}
                  onDragLeave={() => {
                    if (dragOverId === post._id) setDragOverId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const srcId =
                      e.dataTransfer.getData(GRID_DRAG_MIME) ||
                      e.dataTransfer.getData("text/plain") ||
                      dragSourceId;
                    setDragSourceId(null);
                    setDragOverId(null);
                    if (srcId && srcId !== post._id) {
                      onSwapSchedule(srcId, post._id);
                    }
                  }}
                  onClick={() => onSelectPost(post)}
                  className={cn(
                    "group relative aspect-square cursor-pointer overflow-hidden rounded-md transition-all",
                    dragSourceId === post._id && "opacity-50",
                    isDragTarget &&
                      "ring-2 ring-primary ring-offset-1 ring-offset-background",
                  )}
                  title={`${post.title} — drag onto another tile to swap dates`}
                >
                  <SocialSlideCanvas
                    slide={toEditableSlide(slide)}
                    aspectRatio="1:1"
                    compact
                    className="rounded-md border-0"
                  />

                  {post.evergreenEnabled && (
                    <span
                      title="Repeats automatically"
                      className="absolute top-1.5 left-1.5 inline-flex size-4 items-center justify-center rounded-full bg-black/55 text-emerald-400 backdrop-blur-xs"
                    >
                      <Repeat2 className="size-2.5" />
                    </span>
                  )}

                  <span
                    className={cn(
                      "absolute top-1.5 right-1.5 size-2 rounded-full ring-1 ring-black/30",
                      PLATFORM_META[post.platform].dot,
                    )}
                    title={PLATFORM_META[post.platform].label}
                  />
                  {post.status === "failed" ? (
                    <span
                      className="absolute bottom-1.5 left-1.5 inline-flex items-center rounded-full bg-rose-600/90 px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-xs"
                      title={post.publishError?.trim() || STATUS_META.failed.label}
                    >
                      {STATUS_META.failed.label}
                    </span>
                  ) : (
                    <span
                      className={cn(
                        "absolute bottom-1.5 left-1.5 size-2 rounded-full ring-1 ring-black/30",
                        STATUS_META[post.status].dot,
                      )}
                      title={STATUS_META[post.status].label}
                    />
                  )}

                  <div className="pointer-events-none absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/75 via-black/15 to-transparent p-2 text-left text-white opacity-0 transition-opacity group-hover:opacity-100">
                    <p className="line-clamp-1 text-[10px] font-semibold">
                      {post.title}
                    </p>
                    <p className="text-[9px] text-white/80">
                      {sched ? `${formatFriendlyDate(sched.dayKey)} · ${sched.time}` : "No date yet"}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Calm Explainer Side Card */}
        <div className="w-full max-w-[320px] space-y-3 rounded-2xl border border-border/70 bg-card p-4">
          <div className="flex items-center gap-2">
            <GripHorizontal className="size-4 text-primary" />
            <h3 className="text-sm font-semibold">Reorder your visual grid</h3>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Check how your colors, headlines, and photos look side by side before anything goes live.
          </p>
          <ul className="space-y-2 text-xs text-muted-foreground">
            <li className="flex items-start gap-2">
              <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" />
              <span>
                <strong className="text-foreground">Drag one tile onto another</strong> to swap their scheduled dates instantly.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1 size-1.5 shrink-0 rounded-full bg-amber-500" />
              <span>
                <strong className="text-foreground">Click any tile</strong> to preview slides, adjust the date, or approve.
              </span>
            </li>
          </ul>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full cursor-pointer gap-1.5 text-xs"
            onClick={() => onCreateForDate(todayKey)}
          >
            <Plus className="size-3.5" />
            Plan another post
          </Button>
        </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Calm Inline Bulk Bar */}
      {activeSelectedIds.length > 0 && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/35 bg-background/95 px-3.5 py-2 shadow-xs backdrop-blur-xs">
          <span className="text-xs font-medium text-foreground">
            {activeSelectedIds.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 cursor-pointer gap-1 text-xs"
              onClick={() => void handleBulk("needs_review")}
            >
              <Send className="size-3" />
              Mark Needs Review
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 cursor-pointer gap-1 text-xs"
              onClick={() => void handleBulk("approved")}
            >
              <ThumbsUp className="size-3" />
              Approve
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 cursor-pointer gap-1 text-xs text-emerald-700 dark:text-emerald-300"
              onClick={() => void handleBulk("published")}
            >
              <CheckCircle2 className="size-3" />
              Mark Published
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 cursor-pointer text-xs text-muted-foreground"
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {queueGroups.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border/70 px-6 py-12 text-center">
          <p className="text-sm font-medium text-foreground">No posts match this view</p>
          <p className="max-w-sm text-xs text-muted-foreground">
            Try clearing a filter, or create a fresh post in Media Studio.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-1 cursor-pointer gap-1.5 text-xs"
            onClick={() => onCreateForDate(todayKey)}
          >
            <Plus className="size-3.5" />
            New Post
          </Button>
        </div>
      ) : (
        queueGroups.map((group) => (
          <section key={group.key} className="space-y-2">
            <div className="flex items-center gap-2 px-1">
              <h3 className="text-xs font-semibold text-foreground">{group.label}</h3>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {group.items.length}
              </span>
            </div>

            <div className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/70 bg-card">
              {group.items.map((post) => {
                const firstSlide = post.slides[0];
                const sched = parseScheduledParts(post.scheduledAt);
                const campaignName = post.campaignId
                  ? campaignNames.get(post.campaignId)
                  : undefined;
                const pillarMeta = post.contentPillar
                  ? CONTENT_PILLAR_META[post.contentPillar]
                  : null;
                const readiness = readinessById.get(post._id);
                const readinessMeta = readiness
                  ? READINESS_META[readiness.level]
                  : READINESS_META.ready;
                const readinessTitle = readiness?.issues.length
                  ? readiness.issues.map((i) => i.label).join(" · ")
                  : "Ready to post";
                const isChecked = selectedIds.has(post._id);

                return (
                  <div
                    key={post._id}
                    className={cn(
                      "group flex flex-wrap items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-foreground/[0.025]",
                      isChecked && "bg-primary/[0.04]",
                    )}
                  >
                    <Checkbox
                      checked={isChecked}
                      aria-label={`Select ${post.title}`}
                      onCheckedChange={(checked) =>
                        toggleOne(post._id, checked === true)
                      }
                    />

                    <button
                      type="button"
                      onClick={() => onSelectPost(post)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                    >
                      {firstSlide && (
                        <div className="w-12 shrink-0 overflow-hidden rounded-lg border border-border/50">
                          <SocialSlideCanvas
                            slide={toEditableSlide(firstSlide)}
                            aspectRatio="1:1"
                            compact
                            className="rounded-lg border-0"
                          />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-medium text-foreground">
                            {post.title}
                          </p>
                          {post.evergreenEnabled && (
                            <span
                              title="Repeats automatically"
                              className="inline-flex shrink-0 items-center text-emerald-600 dark:text-emerald-400"
                            >
                              <Repeat2 className="size-3" />
                            </span>
                          )}
                          <Badge
                            variant="outline"
                            className={cn(
                              "h-4 gap-1 px-1.5 text-[10px]",
                              PLATFORM_META[post.platform].badge,
                            )}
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
                            className={cn(
                              "h-4 px-1.5 text-[10px]",
                              STATUS_META[post.status].badge,
                            )}
                            title={
                              post.status === "failed"
                                ? post.publishError?.trim() || "Publish failed"
                                : undefined
                            }
                          >
                            {STATUS_META[post.status].label}
                          </Badge>
                          {pillarMeta && (
                            <Badge
                              variant="outline"
                              className={cn(
                                "h-4 gap-1 px-1.5 text-[10px]",
                                pillarMeta.badge,
                              )}
                              title={pillarMeta.label}
                            >
                              <span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  pillarMeta.dot,
                                )}
                              />
                              {pillarMeta.shortLabel}
                            </Badge>
                          )}
                          {post.status !== "failed" && (
                            <Badge
                              variant="outline"
                              className={cn(
                                "h-4 px-1.5 text-[10px]",
                                readinessMeta.badge,
                              )}
                              title={readinessTitle}
                            >
                              {readinessMeta.label}
                            </Badge>
                          )}
                          {campaignName && (
                            <Badge
                              variant="secondary"
                              className="h-4 max-w-[200px] truncate px-1.5 text-[10px] font-normal"
                              title={campaignName}
                            >
                              {campaignName}
                            </Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                          <span className="font-medium text-foreground/80">
                            {sched
                              ? `${formatFriendlyDate(sched.dayKey)} · ${sched.time}`
                              : post.status === "published" && post.publishedAt
                                ? `Published ${formatFriendlyDate(post.publishedAt.slice(0, 10))}`
                                : "Unscheduled"}
                          </span>
                          {post.status === "failed" && post.publishError?.trim() ? (
                            <span className="truncate text-rose-600 dark:text-rose-400">
                              {post.publishError}
                            </span>
                          ) : (
                            <span className="truncate">
                              {post.caption.trim() || "No caption yet"}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {/* Inline Quick Actions */}
                    <div className="flex items-center gap-1">
                      {post.status === "needs_review" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 cursor-pointer gap-1 border-teal-500/40 bg-teal-500/10 px-2.5 text-[11px] font-medium text-teal-700 hover:bg-teal-500/20 dark:text-teal-300"
                          onClick={() => void onUpdateStatus(post._id, "approved")}
                        >
                          <ThumbsUp className="size-3" />
                          Approve
                        </Button>
                      )}

                      <div className="flex items-center gap-0.5 opacity-85 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                          title="Copy caption"
                          aria-label={`Copy caption for ${post.title}`}
                          onClick={() => onCopyCaption(post)}
                        >
                          <Copy className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                          title="Download slide PNG"
                          aria-label={`Download PNG for ${post.title}`}
                          onClick={() => void onDownloadPng(post)}
                        >
                          <Download className="size-3.5" />
                        </Button>
                        {post.status !== "published" && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7 cursor-pointer text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                            title="Mark Published"
                            aria-label={`Mark ${post.title} published`}
                            onClick={() => void onUpdateStatus(post._id, "published")}
                          >
                            <CheckCircle2 className="size-3.5" />
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                          title="Edit in Media Studio"
                          aria-label={`Edit ${post.title} in Media Studio`}
                          onClick={() => onEditInStudio(post)}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <ConfirmDeleteButton
                          itemName={post.title}
                          itemType="social post"
                          className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                          onConfirm={() => onDeletePost(post._id)}
                        >
                          <Trash2 className="size-3.5" />
                        </ConfirmDeleteButton>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
