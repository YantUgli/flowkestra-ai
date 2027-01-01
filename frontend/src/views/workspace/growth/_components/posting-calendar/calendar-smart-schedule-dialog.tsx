import { useMemo, useState } from "react";
import { CalendarClock, Globe, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import type { SocialStatus } from "../social-templates.ts";
import { computeResultsSummary } from "./calendar-results-engine.ts";
import { buildBulkScheduleProposal } from "./calendar-smart-engine.ts";
import {
  CONTENT_PILLAR_META,
  PLATFORM_META,
  formatTimezoneLabel,
  type PostingPlanConfig,
  type SocialPostRecord,
} from "./calendar-types.ts";

function SmartScheduleBody({
  inboxPosts,
  allPosts,
  plan,
  timezone,
  busy,
  onApply,
  onClose,
}: {
  inboxPosts: SocialPostRecord[];
  allPosts: SocialPostRecord[];
  plan: PostingPlanConfig;
  timezone: string;
  busy?: boolean;
  onApply: (
    updates: Array<{
      postId: Id<"socialPosts">;
      scheduledAt: string;
      status: SocialStatus;
    }>,
  ) => Promise<void>;
  onClose: () => void;
}) {
  const boostedHoursByPlatform = useMemo(
    () => computeResultsSummary(allPosts).boostedHoursByPlatform,
    [allPosts],
  );
  const hasBoostedHours = Object.keys(boostedHoursByPlatform).length > 0;

  const proposal = useMemo(
    () =>
      buildBulkScheduleProposal(
        inboxPosts,
        allPosts,
        plan,
        undefined,
        boostedHoursByPlatform,
      ),
    [inboxPosts, allPosts, plan, boostedHoursByPlatform],
  );

  const postLookup = useMemo(() => {
    const map = new Map<string, SocialPostRecord>();
    for (const post of inboxPosts) {
      map.set(post._id, post);
    }
    return map;
  }, [inboxPosts]);

  const [deselectedIds, setDeselectedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [editedTimes, setEditedTimes] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const isBusy = Boolean(busy) || submitting;

  const selectedItems = proposal.filter(
    (item) => !deselectedIds.has(item.postId),
  );
  const selectedCount = selectedItems.length;
  const hasEmptySelectedTime = selectedItems.some((item) => {
    const val = (editedTimes[item.postId] ?? item.suggestedScheduledAt).trim();
    return val.length === 0;
  });

  const toggleItem = (postId: string, checked: boolean) => {
    setDeselectedIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.delete(postId);
      } else {
        next.add(postId);
      }
      return next;
    });
  };

  const handleToggleAll = () => {
    if (selectedCount === proposal.length) {
      setDeselectedIds(new Set(proposal.map((item) => item.postId)));
    } else {
      setDeselectedIds(new Set());
    }
  };

  const handleApply = async () => {
    if (selectedCount === 0 || hasEmptySelectedTime) return;
    const updates = selectedItems.map((item) => ({
      postId: item.postId as Id<"socialPosts">,
      scheduledAt: (
        editedTimes[item.postId] ?? item.suggestedScheduledAt
      ).trim(),
      status:
        item.statusBefore === "idea" ||
        item.statusBefore === "draft" ||
        item.statusBefore === "approved"
          ? ("scheduled" as SocialStatus)
          : item.statusBefore,
    }));

    setSubmitting(true);
    try {
      await onApply(updates);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not apply schedule"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <DialogHeader className="gap-1.5 pr-6">
        <div className="flex flex-wrap items-center gap-2">
          <DialogTitle className="text-base font-semibold tracking-tight">
            Review Smart Schedule
          </DialogTitle>
          <Badge
            variant="outline"
            className="gap-1 rounded-full border-border/80 bg-muted/40 px-2.5 py-0.5 text-[11px] font-normal text-muted-foreground"
          >
            <Globe className="size-3" />
            {formatTimezoneLabel(timezone)}
          </Badge>
          {hasBoostedHours ? (
            <Badge
              variant="outline"
              className="gap-1 rounded-full border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
            >
              <Sparkles className="size-3" />
              Using your top-performing hours
            </Badge>
          ) : null}
        </div>
        <DialogDescription className="text-xs leading-relaxed">
          Each suggested slot respects each channel&apos;s best posting hours,
          avoids crowding, and spaces out promos. Adjust any date or time before
          applying.
        </DialogDescription>
      </DialogHeader>

      {proposal.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-background/50 px-6 py-10 text-center">
          <div className="mb-3 flex size-10 items-center justify-center rounded-xl bg-muted/60 text-muted-foreground">
            <CalendarClock className="size-5" />
          </div>
          <p className="text-sm font-medium text-foreground">
            Every post already has a spot
          </p>
          <p className="mt-1 max-w-xs text-xs text-muted-foreground">
            There are no unscheduled posts waiting in your inbox right now.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {proposal.length > 1 ? (
            <div className="flex items-center justify-end">
              <button
                type="button"
                disabled={isBusy}
                onClick={handleToggleAll}
                className="cursor-pointer text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
              >
                {selectedCount === proposal.length
                  ? "Clear selection"
                  : "Select all"}
              </button>
            </div>
          ) : null}

          <div className="max-h-[54vh] space-y-2 overflow-y-auto pr-1">
            {proposal.map((item) => {
              const checked = !deselectedIds.has(item.postId);
              const post = postLookup.get(item.postId);
              const firstSlide = post?.slides[0];
              const platformMeta = PLATFORM_META[item.platform];
              const pillarMeta = item.contentPillar
                ? CONTENT_PILLAR_META[item.contentPillar]
                : null;
              const dateTimeValue =
                editedTimes[item.postId] ?? item.suggestedScheduledAt;
              const titleText = item.title.trim() || "Untitled post";

              return (
                <div
                  key={item.postId}
                  className={cn(
                    "rounded-xl border px-3 py-2.5 transition-colors",
                    checked
                      ? "border-border/80 bg-background/70"
                      : "border-border/50 bg-muted/25 opacity-65",
                  )}
                >
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Checkbox
                        checked={checked}
                        disabled={isBusy}
                        aria-label={`Include "${titleText}" in schedule`}
                        onCheckedChange={(state) =>
                          toggleItem(item.postId, state === true)
                        }
                      />

                      {firstSlide?.imageUrl ? (
                        <img
                          src={firstSlide.imageUrl}
                          alt=""
                          className="size-10 shrink-0 rounded-lg border border-border/70 object-cover"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className="flex size-10 shrink-0 items-end justify-end rounded-lg border border-border/70 p-1.5"
                          style={{
                            backgroundColor:
                              firstSlide?.backgroundColor || "#27272a",
                          }}
                        >
                          <span
                            className="size-2 rounded-full"
                            style={{
                              backgroundColor:
                                firstSlide?.accentColor || "#3b82f6",
                            }}
                          />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-xs font-medium text-foreground">
                          {titleText}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "gap-1 rounded-full px-2 py-0 text-[10px] font-medium",
                              platformMeta.badge,
                            )}
                          >
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                platformMeta.dot,
                              )}
                              aria-hidden="true"
                            />
                            {platformMeta.label}
                          </Badge>
                          {pillarMeta ? (
                            <Badge
                              variant="outline"
                              className={cn(
                                "gap-1 rounded-full px-2 py-0 text-[10px] font-medium",
                                pillarMeta.badge,
                              )}
                            >
                              <span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  pillarMeta.dot,
                                )}
                                aria-hidden="true"
                              />
                              {pillarMeta.shortLabel}
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <Input
                      type="datetime-local"
                      value={dateTimeValue}
                      disabled={isBusy || !checked}
                      aria-label={`Scheduled date and time for "${titleText}"`}
                      onChange={(e) => {
                        const nextValue = e.target.value;
                        setEditedTimes((prev) => ({
                          ...prev,
                          [item.postId]: nextValue,
                        }));
                      }}
                      className="h-8 w-full shrink-0 rounded-lg border-border/80 bg-card px-2.5 text-xs tabular-nums sm:w-[220px]"
                    />
                  </div>

                  <p className="mt-1.5 pl-6 text-[11px] leading-snug text-muted-foreground">
                    {item.reason}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <DialogFooter className="items-center border-t border-border/70 pt-3 sm:justify-between">
        <span className="text-xs text-muted-foreground tabular-nums">
          {selectedCount} of {proposal.length} selected
        </span>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={onClose}
            className="h-9 rounded-lg px-4 text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={selectedCount === 0 || hasEmptySelectedTime || isBusy}
            onClick={() => void handleApply()}
            className="h-9 gap-2 rounded-lg px-4 text-xs"
          >
            {isBusy ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Sparkles className="size-3.5" />
            )}
            {isBusy
              ? "Applying…"
              : `Apply ${selectedCount} ${selectedCount === 1 ? "Slot" : "Slots"}`}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

export function CalendarSmartScheduleDialog({
  open,
  onOpenChange,
  inboxPosts,
  allPosts,
  plan,
  timezone,
  busy,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inboxPosts: SocialPostRecord[];
  allPosts: SocialPostRecord[];
  plan: PostingPlanConfig;
  timezone: string;
  busy?: boolean;
  onApply: (
    updates: Array<{
      postId: Id<"socialPosts">;
      scheduledAt: string;
      status: SocialStatus;
    }>,
  ) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-2xl">
        {open ? (
          <SmartScheduleBody
            inboxPosts={inboxPosts}
            allPosts={allPosts}
            plan={plan}
            timezone={timezone}
            busy={busy}
            onApply={onApply}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
