import { useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Grid3X3,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";
import { SocialSlideCanvas } from "./social-post-preview.tsx";
import type { SocialCanvasElement } from "./social-canvas-types.ts";
import type {
  EditableSocialSlide,
  SocialAspectRatio,
  SocialPlatform,
  SocialStatus,
} from "./social-templates.ts";

export type SocialPostRecord = {
  _id: string;
  title: string;
  platform: SocialPlatform;
  format: "single" | "carousel" | "reel_cover" | "story";
  status: SocialStatus;
  scheduledAt?: string;
  publishedAt?: string;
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

const PLATFORM_META: Record<
  SocialPlatform,
  { label: string; dot: string; badge: string }
> = {
  instagram: {
    label: "Instagram",
    dot: "bg-pink-500",
    badge: "border-pink-500/35 bg-pink-500/10 text-pink-600 dark:text-pink-300",
  },
  tiktok: {
    label: "TikTok",
    dot: "bg-cyan-500",
    badge: "border-cyan-500/35 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300",
  },
  facebook: {
    label: "Facebook",
    dot: "bg-blue-500",
    badge: "border-blue-500/35 bg-blue-500/10 text-blue-600 dark:text-blue-300",
  },
  linkedin: {
    label: "LinkedIn",
    dot: "bg-sky-600",
    badge: "border-sky-600/35 bg-sky-600/10 text-sky-700 dark:text-sky-300",
  },
};

const STATUS_BADGE: Record<SocialStatus, string> = {
  idea: "border-slate-400/35 bg-slate-500/10 text-slate-600 dark:text-slate-300",
  draft: "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  needs_review:
    "border-orange-500/35 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  approved:
    "border-teal-500/35 bg-teal-500/10 text-teal-700 dark:text-teal-300",
  scheduled:
    "border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  failed:
    "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  published:
    "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function toEditableSlide(s: SocialPostRecord["slides"][number]): EditableSocialSlide {
  return {
    id: s.id,
    eyebrow: s.eyebrow ?? "",
    headline: s.headline,
    body: s.body ?? "",
    cta: s.cta ?? "",
    imageStorageId: s.imageStorageId,
    imageUrl: s.imageUrl,
    backgroundColor: s.backgroundColor,
    textColor: s.textColor,
    accentColor: s.accentColor,
    layout: s.layout,
  };
}

function formatDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function SocialCalendarView({
  posts,
  onCreateForDate,
  onEditPost,
  onMarkPublished,
  onCopyCaption,
  onDownloadFirstSlide,
  onDeletePost,
}: {
  posts: SocialPostRecord[];
  onCreateForDate: (dateKey?: string) => void;
  onEditPost: (post: SocialPostRecord) => void;
  onMarkPublished: (postId: string) => void;
  onCopyCaption: (post: SocialPostRecord) => void;
  onDownloadFirstSlide: (post: SocialPostRecord) => void;
  onDeletePost: (postId: string) => Promise<void> | void;
}) {
  const [platformFilter, setPlatformFilter] = useState<SocialPlatform | "all">(
    "all",
  );
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const filteredPosts = useMemo(
    () =>
      platformFilter === "all"
        ? posts
        : posts.filter((p) => p.platform === platformFilter),
    [posts, platformFilter],
  );

  // Build calendar cells (Monday-first 6 rows or 5 rows covering the month)
  const calendarDays = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0 .. Sun=6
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

  const postsByDay = useMemo(() => {
    const map = new Map<string, SocialPostRecord[]>();
    for (const p of filteredPosts) {
      const rawDate = p.scheduledAt?.slice(0, 10) || p.publishedAt?.slice(0, 10);
      if (!rawDate) continue;
      const list = map.get(rawDate) ?? [];
      list.push(p);
      map.set(rawDate, list);
    }
    return map;
  }, [filteredPosts]);

  // Top 9 Instagram posts (or fallback all posts) for visual 3x3 grid preview
  const gridPosts = useMemo(() => {
    const ig = posts.filter((p) => p.platform === "instagram");
    const source = ig.length > 0 ? ig : posts;
    return source.slice(0, 9);
  }, [posts]);

  const todayKey = formatDayKey(new Date());
  const monthLabel = monthCursor.toLocaleString(undefined, {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="min-w-0 space-y-6">
      {/* Platform Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlatformFilter("all")}
            className={cn(
              "cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              platformFilter === "all"
                ? "border-primary bg-primary/10 text-primary"
                : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            All Platforms ({posts.length})
          </button>
          {(Object.keys(PLATFORM_META) as SocialPlatform[]).map((plat) => {
            const count = posts.filter((p) => p.platform === plat).length;
            return (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatformFilter(plat)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  platformFilter === plat
                    ? "border-primary bg-primary/10 text-primary"
                    : "bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <span className={cn("size-2 rounded-full", PLATFORM_META[plat].dot)} />
                <span>{PLATFORM_META[plat].label}</span>
                {count > 0 && <span className="opacity-70">({count})</span>}
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          size="sm"
          className="cursor-pointer gap-1.5 text-xs"
          onClick={() => onCreateForDate(todayKey)}
        >
          <Plus className="size-3.5" />
          <span>New Social Post</span>
        </Button>
      </div>

      {/* Main Grid: Monthly Calendar LEFT + Instagram 3x3 Visual Grid Preview RIGHT */}
      <div className="grid items-start gap-5 @[920px]:grid-cols-[minmax(0,1.55fr)_310px]">
        {/* Monthly Posting Calendar */}
        <div className="min-w-0 overflow-hidden rounded-2xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <div className="flex items-center gap-2">
              <CalendarIcon className="size-4 text-primary" />
              <h3 className="text-sm font-semibold">{monthLabel}</h3>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7 cursor-pointer"
                aria-label="Previous month"
                onClick={() =>
                  setMonthCursor(
                    (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1),
                  )
                }
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 cursor-pointer px-2.5 text-xs"
                onClick={() => {
                  const now = new Date();
                  setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                }}
              >
                Today
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7 cursor-pointer"
                aria-label="Next month"
                onClick={() =>
                  setMonthCursor(
                    (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1),
                  )
                }
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b bg-muted/25 text-center text-[11px] font-medium text-muted-foreground">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-2">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {calendarDays.map((cell) => {
              const dayPosts = postsByDay.get(cell.dayKey) ?? [];
              const isToday = cell.dayKey === todayKey;
              return (
                <div
                  key={cell.dayKey}
                  className={cn(
                    "group relative min-h-[86px] min-w-0 border-r border-b p-1.5 transition-colors last:border-r-0",
                    !cell.inCurrentMonth && "bg-muted/15 opacity-55",
                    isToday && "bg-primary/5",
                  )}
                >
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <span
                      className={cn(
                        "inline-flex size-5 items-center justify-center rounded-full text-[11px] font-medium",
                        isToday
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "text-muted-foreground",
                      )}
                    >
                      {cell.date.getDate()}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCreateForDate(cell.dayKey)}
                      title={`Plan post for ${cell.dayKey}`}
                      aria-label={`Add post on ${cell.dayKey}`}
                      className="flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover:opacity-100"
                    >
                      <Plus className="size-3" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    {dayPosts.slice(0, 3).map((post) => (
                      <button
                        key={post._id}
                        type="button"
                        onClick={() => onEditPost(post)}
                        className="flex w-full cursor-pointer items-center gap-1 rounded border bg-background/90 px-1.5 py-0.5 text-left text-[10px] hover:border-primary/50"
                      >
                        <span
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            PLATFORM_META[post.platform].dot,
                          )}
                        />
                        <span className="truncate font-medium">{post.title}</span>
                      </button>
                    ))}
                    {dayPosts.length > 3 && (
                      <p className="px-1 text-[9px] font-medium text-muted-foreground">
                        +{dayPosts.length - 3} more
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Instagram 3x3 Aesthetic Grid Preview (Later-inspired) */}
        <div className="min-w-0 space-y-3 rounded-2xl border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Grid3X3 className="size-4 text-pink-500" />
              <h3 className="text-sm font-semibold">Visual Feed Grid</h3>
            </div>
            <Badge variant="outline" className="text-[10px]">
              3×3 Preview
            </Badge>
          </div>
          <p className="text-[11px] leading-snug text-muted-foreground">
            See how your upcoming posts look side-by-side before publishing. Click any tile to edit.
          </p>

          <div className="grid grid-cols-3 gap-1.5 rounded-xl border bg-muted/20 p-2">
            {Array.from({ length: 9 }, (_, i) => {
              const post = gridPosts[i];
              const slide = post?.slides[0];
              if (!post || !slide) {
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onCreateForDate(todayKey)}
                    className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border border-dashed bg-background/50 text-muted-foreground/50 hover:border-primary/40 hover:text-primary"
                    title="Plan next post"
                  >
                    <Plus className="size-4" />
                  </button>
                );
              }
              return (
                <button
                  key={post._id}
                  type="button"
                  onClick={() => onEditPost(post)}
                  className="cursor-pointer overflow-hidden rounded-lg transition-transform hover:scale-[1.02]"
                  title={post.title}
                >
                  <SocialSlideCanvas
                    slide={toEditableSlide(slide)}
                    aspectRatio="1:1"
                    compact
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Queue / All Posts Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">
            Posts &amp; Drafts Queue ({filteredPosts.length})
          </h3>
        </div>

        {filteredPosts.length === 0 ? (
          <div className="rounded-2xl border border-dashed px-4 py-10 text-center text-xs text-muted-foreground">
            No social posts in this view yet — click any day on the calendar or{" "}
            <strong>New Social Post</strong> to design with templates or your right-panel AI agent.
          </div>
        ) : (
          <div className="grid gap-3 @[640px]:grid-cols-2 @[980px]:grid-cols-3">
            {filteredPosts.map((post) => {
              const firstSlide = post.slides[0];
              return (
                <div
                  key={post._id}
                  className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border bg-card/70 p-3.5 transition-all hover:border-primary/50"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {firstSlide && (
                      <button
                        type="button"
                        onClick={() => onEditPost(post)}
                        className="w-20 shrink-0 cursor-pointer overflow-hidden rounded-lg"
                      >
                        <SocialSlideCanvas
                          slide={toEditableSlide(firstSlide)}
                          aspectRatio="1:1"
                          compact
                        />
                      </button>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px]",
                            PLATFORM_META[post.platform].badge,
                          )}
                        >
                          {PLATFORM_META[post.platform].label}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={cn("text-[10px] capitalize", STATUS_BADGE[post.status])}
                        >
                          {post.status}
                        </Badge>
                      </div>
                      <p className="truncate text-sm font-semibold">{post.title}</p>
                      <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                        {post.caption || "No caption yet"}
                      </p>
                      {post.scheduledAt && (
                        <p className="text-[10px] font-medium text-muted-foreground">
                          Scheduled: {post.scheduledAt.replace("T", " ")}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 border-t pt-2.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                        onClick={() => onDownloadFirstSlide(post)}
                      >
                        <Download className="size-3" />
                        <span>PNG</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                        onClick={() => onCopyCaption(post)}
                      >
                        <Copy className="size-3" />
                        <span>Caption</span>
                      </Button>
                      {post.status !== "published" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 cursor-pointer gap-1 px-2 text-[11px] text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                          onClick={() => onMarkPublished(post._id)}
                        >
                          <CheckCircle2 className="size-3" />
                          <span>Published</span>
                        </Button>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-7 cursor-pointer"
                        aria-label={`Edit ${post.title}`}
                        onClick={() => onEditPost(post)}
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
        )}
      </section>
    </div>
  );
}
