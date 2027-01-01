import { useMemo, useState } from "react";
import { useAction, useMutation } from "convex/react";
import { Bell, Globe, Loader2, Minus, Plus, Sparkles } from "lucide-react";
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
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import type { SocialPlatform } from "../social-templates.ts";
import { computeResultsSummary } from "./calendar-results-engine.ts";
import {
  CONTENT_PILLAR_META,
  CONTENT_PILLAR_ORDER,
  DEFAULT_REMINDERS_CONFIG,
  PLATFORM_META,
  formatTimezoneLabel,
  resolveWorkspaceTimezone,
  type ContentPillar,
  type PostingPlanConfig,
  type ReminderRecipientOption,
  type SocialPostRecord,
  type SocialRemindersConfig,
} from "./calendar-types.ts";

const COMMON_TIMEZONES = [
  "Asia/Jakarta",
  "Asia/Singapore",
  "Asia/Kuala_Lumpur",
  "UTC",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "Australia/Sydney",
] as const;

const WEEKLY_PLATFORM_ORDER: SocialPlatform[] = [
  "instagram",
  "tiktok",
  "linkedin",
  "facebook",
];

const REMINDER_LEAD_OPTIONS: ReadonlyArray<15 | 30 | 60> = [15, 30, 60];
const DEFAULT_RECIPIENT_SENTINEL = "__default__";

function normalizeReminders(
  input?: SocialRemindersConfig,
): SocialRemindersConfig {
  if (!input) return { ...DEFAULT_REMINDERS_CONFIG };
  const leadMinutes: 15 | 30 | 60 =
    input.leadMinutes === 15 ||
    input.leadMinutes === 30 ||
    input.leadMinutes === 60
      ? input.leadMinutes
      : DEFAULT_REMINDERS_CONFIG.leadMinutes;
  return {
    enabled: Boolean(input.enabled),
    leadMinutes,
    inAppBell: Boolean(input.inAppBell),
    whatsappEnabled: Boolean(input.whatsappEnabled),
    emailEnabled: Boolean(input.emailEnabled),
    recipientUserId: input.recipientUserId,
  };
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function getBrowserTimezone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz?.trim() || null;
  } catch {
    return null;
  }
}

function PostingPlanForm({
  workspaceId,
  currentPlan,
  workspaceTimezone,
  posts,
  reminderRecipientOptions,
  onClose,
}: {
  workspaceId: Id<"workspaces">;
  currentPlan: PostingPlanConfig;
  workspaceTimezone?: string | null;
  posts?: SocialPostRecord[];
  reminderRecipientOptions?: ReminderRecipientOption[];
  onClose: () => void;
}) {
  const savePostingPlan = useMutation(api.social.savePostingPlan);
  const suggestPostingPlan = useAction(api.social.suggestPostingPlanWithAi);

  const initialTimezone = resolveWorkspaceTimezone(
    currentPlan.timezone ?? workspaceTimezone,
  );

  const [timezone, setTimezone] = useState(initialTimezone);
  const [weeklyTargets, setWeeklyTargets] = useState<
    Record<SocialPlatform, number>
  >(() => ({
    instagram: clampInt(currentPlan.weeklyTargets.instagram, 0, 21),
    tiktok: clampInt(currentPlan.weeklyTargets.tiktok, 0, 21),
    linkedin: clampInt(currentPlan.weeklyTargets.linkedin, 0, 21),
    facebook: clampInt(currentPlan.weeklyTargets.facebook, 0, 21),
  }));
  const [pillarMix, setPillarMix] = useState<Record<ContentPillar, number>>(
    () => ({
      tips: clampInt(currentPlan.pillarMix.tips, 0, 100),
      proof: clampInt(currentPlan.pillarMix.proof, 0, 100),
      promo: clampInt(currentPlan.pillarMix.promo, 0, 100),
      bts: clampInt(currentPlan.pillarMix.bts, 0, 100),
      engagement: clampInt(currentPlan.pillarMix.engagement, 0, 100),
    }),
  );
  const [reminders, setReminders] = useState<SocialRemindersConfig>(() =>
    normalizeReminders(currentPlan.reminders),
  );
  const [rationale, setRationale] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [saving, setSaving] = useState(false);

  const resultsSummary = useMemo(
    () => computeResultsSummary(posts ?? []),
    [posts],
  );

  const selectedRecipient = useMemo(() => {
    if (!reminderRecipientOptions || !reminders.recipientUserId) return null;
    return (
      reminderRecipientOptions.find(
        (opt) => opt.userId === reminders.recipientUserId,
      ) ?? null
    );
  }, [reminderRecipientOptions, reminders.recipientUserId]);

  const timezoneOptions = useMemo(() => {
    const list: string[] = [...COMMON_TIMEZONES];
    const browserTz = getBrowserTimezone();
    if (browserTz && !list.includes(browserTz)) {
      list.push(resolveWorkspaceTimezone(browserTz));
    }
    if (initialTimezone && !list.includes(initialTimezone)) {
      list.push(initialTimezone);
    }
    return Array.from(new Set(list));
  }, [initialTimezone]);

  const weeklyTotal = WEEKLY_PLATFORM_ORDER.reduce(
    (sum, platform) => sum + weeklyTargets[platform],
    0,
  );
  const pillarTotal = CONTENT_PILLAR_ORDER.reduce(
    (sum, pillar) => sum + pillarMix[pillar],
    0,
  );
  const isPillarBalanced = pillarTotal === 100;
  const busy = saving || suggesting;

  const updateWeeklyTarget = (platform: SocialPlatform, rawValue: number) => {
    setWeeklyTargets((prev) => ({
      ...prev,
      [platform]: clampInt(rawValue, 0, 21),
    }));
  };

  const updatePillarShare = (pillar: ContentPillar, rawValue: number) => {
    setPillarMix((prev) => ({
      ...prev,
      [pillar]: clampInt(rawValue, 0, 100),
    }));
  };

  const handleSuggest = async () => {
    setSuggesting(true);
    try {
      const suggestion = await suggestPostingPlan({ workspaceId });
      setWeeklyTargets({
        instagram: clampInt(suggestion.weeklyTargets.instagram, 0, 21),
        tiktok: clampInt(suggestion.weeklyTargets.tiktok, 0, 21),
        linkedin: clampInt(suggestion.weeklyTargets.linkedin, 0, 21),
        facebook: clampInt(suggestion.weeklyTargets.facebook, 0, 21),
      });
      setPillarMix({
        tips: clampInt(suggestion.pillarMix.tips, 0, 100),
        proof: clampInt(suggestion.pillarMix.proof, 0, 100),
        promo: clampInt(suggestion.pillarMix.promo, 0, 100),
        bts: clampInt(suggestion.pillarMix.bts, 0, 100),
        engagement: clampInt(suggestion.pillarMix.engagement, 0, 100),
      });
      setRationale(suggestion.rationale?.trim() || null);
      toast.success("GIA filled in a suggested plan");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not suggest a posting plan"));
    } finally {
      setSuggesting(false);
    }
  };

  const handleApplySuggestedMix = () => {
    if (!resultsSummary.suggestedPillarMix) return;
    setPillarMix({ ...resultsSummary.suggestedPillarMix });
    toast.success("Suggested mix applied — save to keep it");
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await savePostingPlan({
        workspaceId,
        timezone,
        weeklyTargets,
        pillarMix,
        ...(currentPlan.preferredHours
          ? { preferredHours: currentPlan.preferredHours }
          : {}),
        reminders: {
          enabled: reminders.enabled,
          leadMinutes: reminders.leadMinutes,
          inAppBell: reminders.inAppBell,
          whatsappEnabled: reminders.whatsappEnabled,
          emailEnabled: reminders.emailEnabled,
          ...(reminders.recipientUserId
            ? { recipientUserId: reminders.recipientUserId as Id<"users"> }
            : {}),
        },
      } as Parameters<typeof savePostingPlan>[0]);
      toast.success("Posting plan saved");
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save posting plan"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader className="gap-1.5 pr-6">
        <DialogTitle className="text-base font-semibold tracking-tight">
          Posting Plan
        </DialogTitle>
        <DialogDescription className="text-xs leading-relaxed">
          Set a calm weekly pace, content mix, and time zone so GIA can guide
          your calendar and suggest balanced slots.
        </DialogDescription>
      </DialogHeader>

      <div className="max-h-[62vh] space-y-5 overflow-y-auto pr-1">
        {/* AI Suggestion Trigger */}
        <div className="space-y-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleSuggest()}
            disabled={busy}
            className="h-9 gap-2 rounded-lg border-border/80 bg-background px-3.5 text-xs font-medium hover:bg-foreground/5"
          >
            {suggesting ? (
              <Loader2 className="size-3.5 animate-spin text-primary" />
            ) : (
              <Sparkles className="size-3.5 text-primary" />
            )}
            {suggesting ? "Thinking through a plan…" : "Let GIA suggest my plan"}
          </Button>

          {rationale ? (
            <div className="rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
              <p className="mb-0.5 font-medium text-primary">
                Why this rhythm fits
              </p>
              <p className="text-muted-foreground">{rationale}</p>
            </div>
          ) : null}
        </div>

        {/* Timezone */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <Globe className="size-3.5 text-muted-foreground" />
            <Label
              htmlFor="posting-plan-timezone"
              className="text-xs font-semibold text-foreground"
            >
              Time zone
            </Label>
          </div>
          <Select
            value={timezone}
            onValueChange={setTimezone}
            disabled={busy}
          >
            <SelectTrigger
              id="posting-plan-timezone"
              className="h-9 w-full rounded-xl border-border/80 bg-background text-xs"
            >
              <SelectValue placeholder="Choose a time zone" />
            </SelectTrigger>
            <SelectContent className="border-border bg-card">
              {timezoneOptions.map((tz) => (
                <SelectItem key={tz} value={tz} className="text-xs">
                  {formatTimezoneLabel(tz)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            Shown on your calendar and Smart Schedule review.
          </p>
        </div>

        {/* Weekly Targets */}
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-foreground">
                Weekly targets
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Posts you aim to publish each week per channel (0 to 21).
              </p>
            </div>
            <span className="shrink-0 text-[11px] font-medium text-muted-foreground tabular-nums">
              {weeklyTotal} / week
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {WEEKLY_PLATFORM_ORDER.map((platform) => {
              const meta = PLATFORM_META[platform];
              const value = weeklyTargets[platform];
              return (
                <div
                  key={platform}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/60 px-3 py-2"
                >
                  <Label
                    htmlFor={`weekly-target-${platform}`}
                    className="flex min-w-0 items-center gap-2 text-xs font-medium text-foreground"
                  >
                    <span
                      className={cn("size-2 shrink-0 rounded-full", meta.dot)}
                      aria-hidden="true"
                    />
                    <span className="truncate">{meta.label}</span>
                  </Label>

                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Decrease ${meta.label} weekly target`}
                      disabled={busy || value <= 0}
                      onClick={() => updateWeeklyTarget(platform, value - 1)}
                      className="size-7 rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                    >
                      <Minus className="size-3.5" />
                    </Button>
                    <Input
                      id={`weekly-target-${platform}`}
                      type="number"
                      min={0}
                      max={21}
                      step={1}
                      value={value}
                      disabled={busy}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        updateWeeklyTarget(
                          platform,
                          e.target.value === "" ? 0 : parsed,
                        );
                      }}
                      className="h-7 w-12 rounded-lg border-border/70 bg-card px-1.5 text-center text-xs font-medium tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Increase ${meta.label} weekly target`}
                      disabled={busy || value >= 21}
                      onClick={() => updateWeeklyTarget(platform, value + 1)}
                      className="size-7 rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                    >
                      <Plus className="size-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Content Pillar Mix */}
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-foreground">
                Content pillar mix
              </h3>
              <p className="text-[11px] text-muted-foreground">
                How you want to balance post types. Aim for 100% total.
              </p>
            </div>
            <Badge
              variant="outline"
              className={cn(
                "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums",
                isPillarBalanced
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
              )}
            >
              Total: {pillarTotal}%
            </Badge>
          </div>

          {resultsSummary.hasEnoughData && resultsSummary.suggestedPillarMix ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
              <div className="min-w-0 space-y-0.5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                  <Sparkles className="size-3 text-primary" />
                  Suggested from your results
                </p>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {CONTENT_PILLAR_ORDER.map(
                    (pillar) =>
                      `${CONTENT_PILLAR_META[pillar].shortLabel} ${resultsSummary.suggestedPillarMix?.[pillar] ?? 0}%`,
                  ).join(" · ")}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={handleApplySuggestedMix}
                className="h-7 shrink-0 rounded-lg border-primary/35 bg-card px-2.5 text-[11px] font-medium text-primary hover:bg-primary/10"
              >
                Apply
              </Button>
            </div>
          ) : null}

          <div className="space-y-2">
            {CONTENT_PILLAR_ORDER.map((pillar) => {
              const meta = CONTENT_PILLAR_META[pillar];
              const value = pillarMix[pillar];
              return (
                <div
                  key={pillar}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/60 px-3 py-2"
                >
                  <Label
                    htmlFor={`pillar-mix-${pillar}`}
                    className="flex min-w-0 items-center gap-2 text-xs font-medium text-foreground"
                  >
                    <span
                      className={cn("size-2 shrink-0 rounded-full", meta.dot)}
                      aria-hidden="true"
                    />
                    <span className="truncate">{meta.label}</span>
                  </Label>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Input
                      id={`pillar-mix-${pillar}`}
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      value={value}
                      disabled={busy}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        updatePillarShare(
                          pillar,
                          e.target.value === "" ? 0 : parsed,
                        );
                      }}
                      className="h-7 w-16 rounded-lg border-border/70 bg-card px-2 text-right text-xs font-medium tabular-nums"
                    />
                    <span className="w-3 text-xs text-muted-foreground">%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Reminders */}
        <div className="space-y-3 border-t border-border/70 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Bell className="size-3.5 text-muted-foreground" />
                <Label
                  htmlFor="posting-plan-reminders-enabled"
                  className="text-xs font-semibold text-foreground"
                >
                  Reminders
                </Label>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Send post reminders before a scheduled post is due.
              </p>
            </div>
            <Switch
              id="posting-plan-reminders-enabled"
              checked={reminders.enabled}
              disabled={busy}
              onCheckedChange={(checked) =>
                setReminders((prev) => ({ ...prev, enabled: checked }))
              }
            />
          </div>

          <div
            className={cn(
              "space-y-3 rounded-xl border border-border/70 bg-background/60 p-3 transition-opacity",
              !reminders.enabled && "opacity-55",
            )}
          >
            {/* Lead time pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">
                Remind before posting
              </span>
              <div className="flex items-center gap-1.5">
                {REMINDER_LEAD_OPTIONS.map((minutes) => {
                  const active = reminders.leadMinutes === minutes;
                  return (
                    <button
                      key={minutes}
                      type="button"
                      disabled={busy || !reminders.enabled}
                      onClick={() =>
                        setReminders((prev) => ({
                          ...prev,
                          leadMinutes: minutes,
                        }))
                      }
                      className={cn(
                        "h-7 cursor-pointer rounded-lg px-2.5 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                        active
                          ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                          : "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                      )}
                    >
                      {minutes} min
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Delivery channels */}
            <div className="space-y-2 border-t border-border/60 pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="reminder-channel-bell"
                  className="text-xs font-medium text-foreground"
                >
                  In-App Bell
                </Label>
                <Switch
                  id="reminder-channel-bell"
                  size="sm"
                  checked={reminders.inAppBell}
                  disabled={busy || !reminders.enabled}
                  onCheckedChange={(checked) =>
                    setReminders((prev) => ({ ...prev, inAppBell: checked }))
                  }
                />
              </div>

              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="reminder-channel-whatsapp"
                    className="text-xs font-medium text-foreground"
                  >
                    WhatsApp
                  </Label>
                  {selectedRecipient && !selectedRecipient.hasPhone ? (
                    <p className="text-[11px] text-muted-foreground">
                      Needs a verified phone in Team settings
                    </p>
                  ) : null}
                </div>
                <Switch
                  id="reminder-channel-whatsapp"
                  size="sm"
                  checked={reminders.whatsappEnabled}
                  disabled={busy || !reminders.enabled}
                  onCheckedChange={(checked) =>
                    setReminders((prev) => ({
                      ...prev,
                      whatsappEnabled: checked,
                    }))
                  }
                />
              </div>

              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="reminder-channel-email"
                    className="text-xs font-medium text-foreground"
                  >
                    Email
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Uses workspace SMTP mail when configured
                  </p>
                </div>
                <Switch
                  id="reminder-channel-email"
                  size="sm"
                  checked={reminders.emailEnabled}
                  disabled={busy || !reminders.enabled}
                  onCheckedChange={(checked) =>
                    setReminders((prev) => ({
                      ...prev,
                      emailEnabled: checked,
                    }))
                  }
                />
              </div>
            </div>

            {/* Optional recipient */}
            {reminderRecipientOptions && reminderRecipientOptions.length > 0 ? (
              <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                <Label
                  htmlFor="reminder-recipient"
                  className="text-xs font-medium text-foreground"
                >
                  Send to
                </Label>
                <Select
                  value={reminders.recipientUserId ?? DEFAULT_RECIPIENT_SENTINEL}
                  disabled={busy || !reminders.enabled}
                  onValueChange={(val) =>
                    setReminders((prev) => ({
                      ...prev,
                      recipientUserId:
                        val === DEFAULT_RECIPIENT_SENTINEL ? undefined : val,
                    }))
                  }
                >
                  <SelectTrigger
                    id="reminder-recipient"
                    className="h-8 w-full rounded-lg border-border/80 bg-card text-xs"
                  >
                    <SelectValue placeholder="Choose a teammate" />
                  </SelectTrigger>
                  <SelectContent className="border-border bg-card">
                    <SelectItem
                      value={DEFAULT_RECIPIENT_SENTINEL}
                      className="text-xs"
                    >
                      Workspace default
                    </SelectItem>
                    {reminderRecipientOptions.map((opt) => (
                      <SelectItem
                        key={opt.userId}
                        value={opt.userId}
                        className="text-xs"
                      >
                        {opt.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>

          <p className="text-[11px] text-muted-foreground">
            Publishing mode: Manual Posting Pack (auto-publishing connects here
            later).
          </p>
        </div>
      </div>

      <DialogFooter className="border-t border-border/70 pt-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={saving}
          onClick={onClose}
          className="h-9 rounded-lg px-4 text-xs"
        >
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => void handleSave()}
          className="h-9 gap-2 rounded-lg px-4 text-xs"
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
          {saving ? "Saving…" : "Save Plan"}
        </Button>
      </DialogFooter>
    </>
  );
}

export function CalendarPostingPlanDialog({
  open,
  onOpenChange,
  workspaceId,
  currentPlan,
  workspaceTimezone,
  posts,
  reminderRecipientOptions,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
  currentPlan: PostingPlanConfig;
  workspaceTimezone?: string | null;
  posts?: SocialPostRecord[];
  reminderRecipientOptions?: ReminderRecipientOption[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-lg">
        {open ? (
          <PostingPlanForm
            workspaceId={workspaceId}
            currentPlan={currentPlan}
            workspaceTimezone={workspaceTimezone}
            posts={posts}
            reminderRecipientOptions={reminderRecipientOptions}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
