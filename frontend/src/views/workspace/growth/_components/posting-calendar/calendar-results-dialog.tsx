import { useMemo, useState } from "react";
import { useMutation } from "convex/react";
import {
  BarChart3,
  Clock,
  Loader2,
  Repeat,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import {
  MIN_RESULTS_FOR_INSIGHTS,
  computeResultsSummary,
  type ResultsTopPost,
} from "./calendar-results-engine.ts";
import {
  CONTENT_PILLAR_META,
  CONTENT_PILLAR_ORDER,
  PLATFORM_META,
  type EvergreenIntervalDays,
  type PostingPlanConfig,
  type SocialPostRecord,
} from "./calendar-types.ts";

function PostThumbnail({ post }: { post: SocialPostRecord }) {
  const firstSlide = post.slides[0];
  if (firstSlide?.imageUrl) {
    return (
      <img
        src={firstSlide.imageUrl}
        alt=""
        className="size-11 shrink-0 rounded-lg border border-border/70 object-cover"
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className="flex size-11 shrink-0 items-end justify-end rounded-lg border border-border/70 p-1.5"
      style={{ backgroundColor: firstSlide?.backgroundColor || "#27272a" }}
    >
      <span
        className="size-2 rounded-full"
        style={{ backgroundColor: firstSlide?.accentColor || "#3b82f6" }}
      />
    </div>
  );
}

function TopPostRow({
  entry,
  repeating,
  onRepeat,
  onSelect,
}: {
  entry: ResultsTopPost;
  repeating: boolean;
  onRepeat: (postId: string) => void;
  onSelect: (post: SocialPostRecord) => void;
}) {
  const { post, score, rate } = entry;
  const platformMeta = PLATFORM_META[post.platform];
  const titleText = post.title.trim() || "Untitled post";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(post)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(post);
        }
      }}
      className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/60 p-2.5 transition-colors hover:border-primary/40 hover:bg-foreground/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <PostThumbnail post={post} />
        <div className="min-w-0 space-y-1">
          <p className="truncate text-xs font-medium text-foreground">
            {titleText}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
            <span className="inline-flex items-center gap-1">
              <span
                className={cn("size-1.5 rounded-full", platformMeta.dot)}
                aria-hidden="true"
              />
              {platformMeta.label}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-foreground">Score {score}</span>
            {rate !== null ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{rate}% rate</span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {post.evergreenEnabled ? (
        <Badge
          variant="outline"
          className="shrink-0 gap-1 rounded-full border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
        >
          <Repeat className="size-3" />
          Evergreen ON
        </Badge>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={repeating}
          onClick={(e) => {
            e.stopPropagation();
            onRepeat(post._id);
          }}
          className="h-8 shrink-0 gap-1.5 rounded-lg border-border/80 bg-card px-2.5 text-[11px] font-medium hover:bg-foreground/5"
        >
          {repeating ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <Repeat className="size-3" />
          )}
          Repeat 30d
        </Button>
      )}
    </div>
  );
}

function ResultsDialogBody({
  workspaceId,
  posts,
  currentPlan,
  onMakeEvergreen,
  onSelectPost,
  onClose,
}: {
  workspaceId: Id<"workspaces">;
  posts: SocialPostRecord[];
  currentPlan: PostingPlanConfig;
  onMakeEvergreen: (
    postId: string,
    intervalDays: EvergreenIntervalDays,
  ) => Promise<void>;
  onSelectPost: (post: SocialPostRecord) => void;
  onClose: () => void;
}) {
  const savePostingPlan = useMutation(api.social.savePostingPlan);
  const [applyingMix, setApplyingMix] = useState(false);
  const [repeatingPostId, setRepeatingPostId] = useState<string | null>(null);

  const summary = useMemo(() => computeResultsSummary(posts), [posts]);

  const maxPillarAvg = useMemo(() => {
    const highest = summary.pillarStats[0]?.avgScore ?? 0;
    return highest > 0 ? highest : 1;
  }, [summary.pillarStats]);

  const handleRepeat = async (postId: string) => {
    setRepeatingPostId(postId);
    try {
      await onMakeEvergreen(postId, 30);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not turn on repeat posting"));
    } finally {
      setRepeatingPostId(null);
    }
  };

  const handleApplyMix = async () => {
    if (!summary.suggestedPillarMix) return;
    setApplyingMix(true);
    try {
      const remindersPayload = currentPlan.reminders
        ? {
            enabled: currentPlan.reminders.enabled,
            leadMinutes: currentPlan.reminders.leadMinutes,
            inAppBell: currentPlan.reminders.inAppBell,
            whatsappEnabled: currentPlan.reminders.whatsappEnabled,
            emailEnabled: currentPlan.reminders.emailEnabled,
            ...(currentPlan.reminders.recipientUserId
              ? {
                  recipientUserId: currentPlan.reminders
                    .recipientUserId as Id<"users">,
                }
              : {}),
          }
        : undefined;

      await savePostingPlan({
        workspaceId,
        ...(currentPlan.timezone ? { timezone: currentPlan.timezone } : {}),
        weeklyTargets: currentPlan.weeklyTargets,
        pillarMix: summary.suggestedPillarMix,
        ...(currentPlan.preferredHours
          ? { preferredHours: currentPlan.preferredHours }
          : {}),
        ...(remindersPayload ? { reminders: remindersPayload } : {}),
      } as Parameters<typeof savePostingPlan>[0]);
      toast.success("Suggested mix saved to your Posting Plan");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update your posting plan"));
    } finally {
      setApplyingMix(false);
    }
  };

  const progressPct = Math.min(
    100,
    Math.round((summary.loggedCount / MIN_RESULTS_FOR_INSIGHTS) * 100),
  );

  return (
    <>
      <DialogHeader className="gap-1.5 pr-6">
        <DialogTitle className="flex items-center gap-2 text-base font-semibold tracking-tight">
          <TrendingUp className="size-4 text-primary" />
          What&apos;s Working
        </DialogTitle>
        <DialogDescription className="text-xs leading-relaxed">
          Quick manual logging for now — automatic platform stats turn on once
          accounts are connected.
        </DialogDescription>
      </DialogHeader>

      <div className="max-h-[64vh] space-y-5 overflow-y-auto pr-1">
        {!summary.hasEnoughData ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-dashed border-border/80 bg-background/60 px-5 py-6 text-center">
              <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-xl bg-muted/60 text-muted-foreground">
                <BarChart3 className="size-5" />
              </div>
              <p className="text-sm font-medium text-foreground">
                Log {summary.remainingNeeded} more published post
                {summary.remainingNeeded === 1 ? "" : "s"} to unlock
                personalized mix and timing tips.
              </p>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                {summary.loggedCount} of {MIN_RESULTS_FOR_INSIGHTS} posts logged
                so far
              </p>
              <div
                className="mx-auto mt-4 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {summary.topPosts.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-foreground">
                  Logged so far
                </h3>
                <div className="space-y-2">
                  {summary.topPosts.map((entry) => (
                    <TopPostRow
                      key={entry.post._id}
                      entry={entry}
                      repeating={repeatingPostId === entry.post._id}
                      onRepeat={(postId) => void handleRepeat(postId)}
                      onSelect={onSelectPost}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <>
            {/* KPI strip */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-border/70 bg-background/60 px-3 py-2.5">
                <p className="text-[11px] text-muted-foreground">Posts logged</p>
                <p className="mt-0.5 text-lg font-semibold text-foreground tabular-nums">
                  {summary.loggedCount}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-background/60 px-3 py-2.5">
                <p className="text-[11px] text-muted-foreground">Avg score</p>
                <p className="mt-0.5 text-lg font-semibold text-foreground tabular-nums">
                  {summary.averageScore}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-background/60 px-3 py-2.5">
                <p className="text-[11px] text-muted-foreground">Total reach</p>
                <p className="mt-0.5 text-lg font-semibold text-foreground tabular-nums">
                  {summary.totalReach.toLocaleString()}
                </p>
              </div>
            </div>

            {/* Top posts */}
            <div className="space-y-2">
              <div>
                <h3 className="text-xs font-semibold text-foreground">
                  Top posts
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Click a post to open its details, or turn a winner into a
                  30-day repeat.
                </p>
              </div>
              <div className="space-y-2">
                {summary.topPosts.map((entry) => (
                  <TopPostRow
                    key={entry.post._id}
                    entry={entry}
                    repeating={repeatingPostId === entry.post._id}
                    onRepeat={(postId) => void handleRepeat(postId)}
                    onSelect={onSelectPost}
                  />
                ))}
              </div>
            </div>

            {/* Best pillars */}
            {summary.pillarStats.length > 0 ? (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-foreground">
                  Best pillars
                </h3>
                <div className="space-y-2 rounded-xl border border-border/70 bg-background/60 p-3">
                  {summary.pillarStats.map((stat) => {
                    const meta = CONTENT_PILLAR_META[stat.pillar];
                    const widthPct = Math.max(
                      stat.avgScore > 0 ? 8 : 0,
                      Math.round((stat.avgScore / maxPillarAvg) * 100),
                    );
                    return (
                      <div key={stat.pillar} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-2 font-medium text-foreground">
                            <span
                              className={cn(
                                "size-2 shrink-0 rounded-full",
                                meta.dot,
                              )}
                              aria-hidden="true"
                            />
                            {meta.label}
                            <span className="text-[11px] font-normal text-muted-foreground">
                              ({stat.count})
                            </span>
                          </span>
                          <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                            Avg {stat.avgScore}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/80">
                          <div
                            className="h-full rounded-full bg-primary/75 transition-all"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Best posting times */}
            {summary.bestTimeStats.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <Clock className="size-3.5 text-muted-foreground" />
                  <h3 className="text-xs font-semibold text-foreground">
                    Best posting times
                  </h3>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {summary.bestTimeStats.slice(0, 6).map((stat) => {
                    const platformMeta = PLATFORM_META[stat.platform];
                    const isBoosted = Boolean(
                      summary.boostedHoursByPlatform[stat.platform]?.includes(
                        stat.time,
                      ),
                    );
                    return (
                      <Badge
                        key={`${stat.platform}-${stat.time}`}
                        variant="outline"
                        className={cn(
                          "gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium tabular-nums",
                          isBoosted
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-border/80 bg-background/70 text-foreground",
                        )}
                      >
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            platformMeta.dot,
                          )}
                          aria-hidden="true"
                        />
                        {platformMeta.shortLabel} {stat.time}
                        <span className="text-muted-foreground">
                          · {stat.avgScore}
                        </span>
                      </Badge>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Suggested mix */}
            {summary.suggestedPillarMix ? (
              <div className="space-y-3 rounded-2xl border border-primary/20 bg-primary/5 p-3.5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Sparkles className="size-3.5 text-primary" />
                      Suggested mix
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Gently tilts your content plan toward what performs best
                      while staying balanced.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={applyingMix}
                    onClick={() => void handleApplyMix()}
                    className="h-8 shrink-0 gap-1.5 rounded-lg px-3 text-xs"
                  >
                    {applyingMix ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : null}
                    {applyingMix ? "Applying…" : "Apply to Posting Plan"}
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {CONTENT_PILLAR_ORDER.map((pillar) => {
                    const meta = CONTENT_PILLAR_META[pillar];
                    const value = summary.suggestedPillarMix?.[pillar] ?? 0;
                    return (
                      <Badge
                        key={pillar}
                        variant="outline"
                        className="gap-1.5 rounded-full border-border/80 bg-card px-2.5 py-0.5 text-[11px] font-medium text-foreground tabular-nums"
                      >
                        <span
                          className={cn("size-1.5 rounded-full", meta.dot)}
                          aria-hidden="true"
                        />
                        {meta.shortLabel} {value}%
                      </Badge>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>

      <DialogFooter className="border-t border-border/70 pt-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          className="h-9 rounded-lg px-4 text-xs"
        >
          Close
        </Button>
      </DialogFooter>
    </>
  );
}

export function CalendarResultsDialog({
  open,
  onOpenChange,
  workspaceId,
  posts,
  currentPlan,
  onMakeEvergreen,
  onSelectPost,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
  posts: SocialPostRecord[];
  currentPlan: PostingPlanConfig;
  onMakeEvergreen: (
    postId: string,
    intervalDays: EvergreenIntervalDays,
  ) => Promise<void>;
  onSelectPost: (post: SocialPostRecord) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-xl">
        {open ? (
          <ResultsDialogBody
            workspaceId={workspaceId}
            posts={posts}
            currentPlan={currentPlan}
            onMakeEvergreen={onMakeEvergreen}
            onSelectPost={onSelectPost}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
