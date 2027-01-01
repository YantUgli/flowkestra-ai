import { useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Plus,
  Repeat2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";
import type { SocialPlatform } from "../social-templates.ts";
import { SocialSlideCanvas } from "../social-post-preview.tsx";
import { evaluatePostReadiness, type PostReadinessResult } from "./calendar-smart-engine.ts";
import {
  CONTENT_PILLAR_META,
  PLATFORM_META,
  STATUS_META,
  WEEKDAYS,
  formatDayKey,
  getPostDayKey,
  getStartOfWeekMonday,
  parseScheduledParts,
  toEditableSlide,
  type SocialPostRecord,
} from "./calendar-types.ts";

function PostMiniThumb({
  slide,
}: {
  slide?: SocialPostRecord["slides"][number];
}) {
  if (slide?.imageUrl) {
    return (
      <span className="relative size-4 shrink-0 overflow-hidden rounded-sm border border-border/50 bg-muted">
        <img
          src={slide.imageUrl}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="relative size-4 shrink-0 overflow-hidden rounded-sm border border-border/50"
      style={{ backgroundColor: slide?.backgroundColor || "#1f2937" }}
    >
      <span
        className="absolute inset-x-0 bottom-0 h-1"
        style={{ backgroundColor: slide?.accentColor || "#3b82f6" }}
      />
    </span>
  );
}

const POST_DRAG_MIME = "application/x-social-post-id";

function readDraggedPostId(e: React.DragEvent): string | null {
  return (
    e.dataTransfer.getData(POST_DRAG_MIME) ||
    e.dataTransfer.getData("text/plain") ||
    null
  );
}

function writeDraggedPostId(e: React.DragEvent, postId: string) {
  e.dataTransfer.setData(POST_DRAG_MIME, postId);
  e.dataTransfer.setData("text/plain", postId);
  e.dataTransfer.effectAllowed = "move";
}

export function CalendarMonthWeek({
  mode,
  posts,
  monthCursor,
  weekAnchor,
  campaignNames,
  busyDayPlatforms,
  onMonthShift,
  onWeekShift,
  onJumpToday,
  onSelectPost,
  onCreateForDate,
  onDropPostOnDay,
}: {
  mode: "month" | "week";
  posts: SocialPostRecord[];
  monthCursor: Date;
  weekAnchor: Date;
  campaignNames: Map<string, string>;
  busyDayPlatforms: Map<string, Set<SocialPlatform>>;
  onMonthShift: (delta: number) => void;
  onWeekShift: (delta: number) => void;
  onJumpToday: () => void;
  onSelectPost: (post: SocialPostRecord) => void;
  onCreateForDate: (dayKey: string) => void;
  onDropPostOnDay: (postId: string, targetDayKey: string) => void;
}) {
  const [dragOverDayKey, setDragOverDayKey] = useState<string | null>(null);
  const [expandedDayKeys, setExpandedDayKeys] = useState<Set<string>>(
    () => new Set(),
  );

  const todayKey = formatDayKey(new Date());

  const readinessById = useMemo(() => {
    const map = new Map<string, PostReadinessResult>();
    for (const post of posts) {
      map.set(post._id, evaluatePostReadiness(post, posts));
    }
    return map;
  }, [posts]);

  const postsByDay = useMemo(() => {
    const map = new Map<string, SocialPostRecord[]>();
    for (const post of posts) {
      const dayKey = getPostDayKey(post);
      if (!dayKey) continue;
      const list = map.get(dayKey) ?? [];
      list.push(post);
      map.set(dayKey, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.scheduledAt ?? a.updatedAt).localeCompare(b.scheduledAt ?? b.updatedAt));
    }
    return map;
  }, [posts]);

  const monthCells = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const startDate = new Date(year, month, 1 - startOffset);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

    return Array.from({ length: totalCells }, (_, i) => {
      const date = new Date(
        startDate.getFullYear(),
        startDate.getMonth(),
        startDate.getDate() + i,
      );
      return {
        date,
        dayKey: formatDayKey(date),
        inCurrentMonth: date.getMonth() === month,
      };
    });
  }, [monthCursor]);

  const weekDays = useMemo(() => {
    const start = getStartOfWeekMonday(weekAnchor);
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + i,
      );
      return {
        date,
        dayKey: formatDayKey(date),
        weekday: WEEKDAYS[i],
      };
    });
  }, [weekAnchor]);

  const periodLabel = useMemo(() => {
    if (mode === "month") {
      return monthCursor.toLocaleString(undefined, {
        month: "long",
        year: "numeric",
      });
    }
    const first = weekDays[0].date;
    const last = weekDays[6].date;
    const sameMonth = first.getMonth() === last.getMonth();
    if (sameMonth) {
      return `${first.toLocaleDateString(undefined, { month: "long" })} ${first.getDate()}–${last.getDate()}, ${last.getFullYear()}`;
    }
    return `${first.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${last.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
  }, [mode, monthCursor, weekDays]);

  const handleDragOver = (e: React.DragEvent, dayKey: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverDayKey !== dayKey) setDragOverDayKey(dayKey);
  };

  const handleDragLeave = (e: React.DragEvent, dayKey: string) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    if (dragOverDayKey === dayKey) setDragOverDayKey(null);
  };

  const handleDrop = (e: React.DragEvent, dayKey: string) => {
    e.preventDefault();
    setDragOverDayKey(null);
    const postId = readDraggedPostId(e);
    if (postId) {
      onDropPostOnDay(postId, dayKey);
    }
  };

  const toggleExpandDay = (dayKey: string) => {
    setExpandedDayKeys((prev) => {
      const next = new Set(prev);
      if (next.has(dayKey)) next.delete(dayKey);
      else next.add(dayKey);
      return next;
    });
  };

  const hasBusyDaysInPeriod = useMemo(() => {
    const keys =
      mode === "month"
        ? monthCells.map((c) => c.dayKey)
        : weekDays.map((d) => d.dayKey);
    return keys.some((k) => (busyDayPlatforms.get(k)?.size ?? 0) > 0);
  }, [mode, monthCells, weekDays, busyDayPlatforms]);

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-card">
      {/* Calendar Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <CalendarIcon className="size-4 text-primary" />
          <h3 className="text-sm font-semibold">{periodLabel}</h3>
          {hasBusyDaysInPeriod && (
            <span
              className="hidden items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 sm:inline-flex dark:text-amber-300"
              title="Two or more posts for the same platform are scheduled on the same day"
            >
              <AlertCircle className="size-3" />
              Same-platform cluster
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <span className="mr-2 hidden text-[11px] text-muted-foreground md:inline">
            Drag posts onto any day to reschedule
          </span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7 cursor-pointer"
            aria-label={mode === "month" ? "Previous month" : "Previous week"}
            onClick={() => (mode === "month" ? onMonthShift(-1) : onWeekShift(-1))}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 cursor-pointer px-2.5 text-xs"
            onClick={onJumpToday}
          >
            Today
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7 cursor-pointer"
            aria-label={mode === "month" ? "Next month" : "Next week"}
            onClick={() => (mode === "month" ? onMonthShift(1) : onWeekShift(1))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      {mode === "month" ? (
        <div className="overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-7 border-b border-border/60 bg-muted/20 text-center text-[11px] font-medium text-muted-foreground">
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-2">
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7">
              {monthCells.map((cell) => {
                const dayPosts = postsByDay.get(cell.dayKey) ?? [];
                const isToday = cell.dayKey === todayKey;
                const isDragOver = dragOverDayKey === cell.dayKey;
                const busySet = busyDayPlatforms.get(cell.dayKey);
                const isExpanded = expandedDayKeys.has(cell.dayKey);
                const visiblePosts = isExpanded ? dayPosts : dayPosts.slice(0, 3);
                const hiddenCount = dayPosts.length - 3;

                return (
                  <div
                    key={cell.dayKey}
                    onDragOver={(e) => handleDragOver(e, cell.dayKey)}
                    onDragLeave={(e) => handleDragLeave(e, cell.dayKey)}
                    onDrop={(e) => handleDrop(e, cell.dayKey)}
                    className={cn(
                      "group relative min-h-[108px] min-w-0 border-r border-b border-border/50 p-1.5 transition-colors last:border-r-0",
                      !cell.inCurrentMonth && "bg-muted/15 opacity-60",
                      isToday && "bg-primary/[0.04]",
                      isDragOver &&
                        "bg-primary/10 outline-2 -outline-offset-2 outline-dashed outline-primary/60",
                    )}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        <span
                          className={cn(
                            "inline-flex size-5 items-center justify-center rounded-full text-[11px] font-medium",
                            isToday
                              ? "bg-primary font-semibold text-primary-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          {cell.date.getDate()}
                        </span>
                        {busySet && busySet.size > 0 && (
                          <span
                            className="size-2 rounded-full bg-amber-500"
                            title={`Crowded day: 2+ posts on ${Array.from(busySet)
                              .map((p) => PLATFORM_META[p].label)
                              .join(", ")}`}
                          />
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onCreateForDate(cell.dayKey)}
                        title={`Plan post for ${cell.dayKey}`}
                        aria-label={`Add post on ${cell.dayKey}`}
                        className="flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-foreground/10 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
                      >
                        <Plus className="size-3" />
                      </button>
                    </div>

                    <div className="space-y-1">
                      {visiblePosts.map((post) => {
                        const readiness = readinessById.get(post._id);
                        const pillarMeta = post.contentPillar
                          ? CONTENT_PILLAR_META[post.contentPillar]
                          : null;
                        const readinessTitle = readiness?.issues.length
                          ? readiness.issues.map((i) => i.label).join(" · ")
                          : null;
                        const showStatusDot =
                          post.status === "approved" ||
                          post.status === "published" ||
                          post.status === "failed";
                        const pillTitle = [
                          `${PLATFORM_META[post.platform].label} · ${STATUS_META[post.status].label}`,
                          post.evergreenEnabled ? "Repeats automatically" : null,
                          pillarMeta?.label,
                          post.title,
                          post.status === "failed" ? post.publishError?.trim() : null,
                          readinessTitle,
                        ]
                          .filter(Boolean)
                          .join(" — ");

                        return (
                          <button
                            key={post._id}
                            type="button"
                            draggable
                            onDragStart={(e) => writeDraggedPostId(e, post._id)}
                            onClick={() => onSelectPost(post)}
                            title={pillTitle}
                            className="flex w-full cursor-pointer items-center gap-1.5 rounded-md border border-border/60 bg-background/95 px-1.5 py-1 text-left text-[11px] transition-colors hover:border-primary/45 hover:bg-foreground/[0.03]"
                          >
                            <PostMiniThumb slide={post.slides[0]} />
                            <span className="min-w-0 flex-1 truncate font-medium">
                              {post.title}
                            </span>
                            {post.evergreenEnabled && (
                              <span
                                title="Repeats automatically"
                                className="inline-flex shrink-0 items-center text-emerald-600 dark:text-emerald-400"
                              >
                                <Repeat2 className="size-3" />
                              </span>
                            )}
                            {pillarMeta && (
                              <span
                                className={cn(
                                  "size-1.5 shrink-0 rounded-full",
                                  pillarMeta.dot,
                                )}
                                title={pillarMeta.label}
                              />
                            )}
                            {post.status === "failed" ? (
                              <span
                                className={cn(
                                  "size-1.5 shrink-0 rounded-full",
                                  STATUS_META.failed.dot,
                                )}
                                title={
                                  post.publishError?.trim() ||
                                  STATUS_META.failed.label
                                }
                              />
                            ) : readiness?.level === "overdue" ? (
                              <span
                                className="size-1.5 shrink-0 rounded-full bg-red-500"
                                title={readinessTitle ?? "Overdue"}
                              />
                            ) : readiness?.level === "warning" ? (
                              <span
                                className="size-1.5 shrink-0 rounded-full bg-amber-500"
                                title={readinessTitle ?? "Needs attention"}
                              />
                            ) : showStatusDot ? (
                              <span
                                className={cn(
                                  "size-1.5 shrink-0 rounded-full",
                                  STATUS_META[post.status].dot,
                                )}
                                title={STATUS_META[post.status].label}
                              />
                            ) : null}
                          </button>
                        );
                      })}

                      {hiddenCount > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleExpandDay(cell.dayKey)}
                          className="inline-flex w-full cursor-pointer items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="size-3" />
                              Show less
                            </>
                          ) : (
                            <>
                              <ChevronDown className="size-3" />+{hiddenCount} more
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[920px] grid-cols-7 divide-x divide-border/50">
            {weekDays.map((day) => {
              const dayPosts = postsByDay.get(day.dayKey) ?? [];
              const isToday = day.dayKey === todayKey;
              const isDragOver = dragOverDayKey === day.dayKey;
              const busySet = busyDayPlatforms.get(day.dayKey);

              return (
                <div
                  key={day.dayKey}
                  onDragOver={(e) => handleDragOver(e, day.dayKey)}
                  onDragLeave={(e) => handleDragLeave(e, day.dayKey)}
                  onDrop={(e) => handleDrop(e, day.dayKey)}
                  className={cn(
                    "group flex min-h-[420px] min-w-0 flex-col p-2.5 transition-colors",
                    isToday && "bg-primary/[0.03]",
                    isDragOver &&
                      "bg-primary/10 outline-2 -outline-offset-2 outline-dashed outline-primary/60",
                  )}
                >
                  {/* Day Column Header */}
                  <div className="mb-3 flex items-center justify-between gap-1 border-b border-border/50 pb-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <div className="flex flex-col">
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {day.weekday}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold",
                              isToday
                                ? "bg-primary text-primary-foreground"
                                : "text-foreground",
                            )}
                          >
                            {day.date.getDate()}
                          </span>
                          {busySet && busySet.size > 0 && (
                            <span
                              className="size-2 rounded-full bg-amber-500"
                              title={`Crowded day: 2+ posts on ${Array.from(busySet)
                                .map((p) => PLATFORM_META[p].label)
                                .join(", ")}`}
                            />
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onCreateForDate(day.dayKey)}
                      aria-label={`Add post on ${day.dayKey}`}
                      title={`Plan post for ${day.dayKey}`}
                      className="flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-60 transition-opacity hover:bg-foreground/10 hover:text-foreground group-hover:opacity-100"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>

                  {/* Post Cards */}
                  <div className="flex flex-1 flex-col gap-2.5">
                    {dayPosts.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => onCreateForDate(day.dayKey)}
                        className={cn(
                          "flex flex-1 min-h-[120px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/60 p-3 text-center text-[11px] text-muted-foreground/70 transition-colors hover:border-primary/40 hover:bg-foreground/[0.02] hover:text-foreground",
                          isDragOver && "border-primary/60 text-primary",
                        )}
                      >
                        <Plus className="size-4 opacity-60" />
                        <span>{isDragOver ? "Drop to schedule" : "Open day"}</span>
                      </button>
                    ) : (
                      dayPosts.map((post) => {
                        const firstSlide = post.slides[0];
                        const time = parseScheduledParts(post.scheduledAt)?.time;
                        const campaignName = post.campaignId
                          ? campaignNames.get(post.campaignId)
                          : undefined;
                        const readiness = readinessById.get(post._id);
                        const pillarMeta = post.contentPillar
                          ? CONTENT_PILLAR_META[post.contentPillar]
                          : null;
                        const readinessTitle = readiness?.issues.length
                          ? readiness.issues.map((i) => i.label).join(" · ")
                          : null;

                        return (
                          <button
                            key={post._id}
                            type="button"
                            draggable
                            onDragStart={(e) => writeDraggedPostId(e, post._id)}
                            onClick={() => onSelectPost(post)}
                            className="flex w-full cursor-pointer flex-col gap-2 overflow-hidden rounded-xl border border-border/70 bg-background p-2 text-left transition-colors hover:border-primary/45 hover:bg-foreground/[0.02]"
                          >
                            {firstSlide && (
                              <div className="overflow-hidden rounded-lg border border-border/40">
                                <SocialSlideCanvas
                                  slide={toEditableSlide(firstSlide)}
                                  aspectRatio="4:5"
                                  compact
                                />
                              </div>
                            )}

                            <div className="space-y-1.5 px-0.5">
                              <div className="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
                                <span className="inline-flex items-center gap-1.5 font-medium">
                                  <PostMiniThumb slide={firstSlide} />
                                  <span
                                    className={cn(
                                      "size-1.5 rounded-full",
                                      PLATFORM_META[post.platform].dot,
                                    )}
                                  />
                                  {PLATFORM_META[post.platform].shortLabel}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  {post.evergreenEnabled && (
                                    <span
                                      title="Repeats automatically"
                                      className="inline-flex shrink-0 items-center text-emerald-600 dark:text-emerald-400"
                                    >
                                      <Repeat2 className="size-3" />
                                    </span>
                                  )}
                                  {post.status === "failed" ? (
                                    <span
                                      className={cn(
                                        "size-1.5 shrink-0 rounded-full",
                                        STATUS_META.failed.dot,
                                      )}
                                      title={
                                        post.publishError?.trim() ||
                                        STATUS_META.failed.label
                                      }
                                    />
                                  ) : readiness?.level === "overdue" ? (
                                    <span
                                      className="size-1.5 shrink-0 rounded-full bg-red-500"
                                      title={readinessTitle ?? "Overdue"}
                                    />
                                  ) : readiness?.level === "warning" ? (
                                    <span
                                      className="size-1.5 shrink-0 rounded-full bg-amber-500"
                                      title={readinessTitle ?? "Needs attention"}
                                    />
                                  ) : null}
                                  {time && (
                                    <span className="inline-flex items-center gap-0.5 tabular-nums">
                                      <Clock className="size-2.5" />
                                      {time}
                                    </span>
                                  )}
                                </span>
                              </div>

                              <p className="line-clamp-2 text-xs font-semibold leading-snug text-foreground">
                                {post.title}
                              </p>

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
                                    className="inline-flex h-4 items-center gap-1 rounded-full border border-border/60 bg-muted/40 px-1.5 text-[9px] font-medium text-muted-foreground"
                                    title={pillarMeta.label}
                                  >
                                    <span
                                      className={cn(
                                        "size-1.5 rounded-full",
                                        pillarMeta.dot,
                                      )}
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
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
