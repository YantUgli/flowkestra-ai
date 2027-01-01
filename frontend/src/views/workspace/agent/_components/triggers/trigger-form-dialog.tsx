import { useState } from "react";
import { ArrowLeft, BellRing, MessageCircle, ShieldCheck } from "lucide-react";
import type { CreateTriggerResult, TriggerSafetyMode } from "@/lib/milestone2-api.ts";
import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import {
  SCHEDULE_PRESETS,
  TIMEZONES,
  type TriggerDef,
  type TriggerKind,
} from "../../_lib/trigger-catalog.ts";

export type TriggerCreateInput = {
  slug: string;
  kind: TriggerKind;
  name: string;
  summary: string;
  eventType?: string;
  schedulePreset?: string;
  timezone?: string;
  message: string;
  safetyMode: TriggerSafetyMode;
  notifyOnComplete: boolean;
  notifyManagerWhatsApp: boolean;
};

type Props = {
  def: TriggerDef | null;
  saving?: boolean;
  onBack: () => void;
  onClose: () => void;
  onCreate: (
    trigger: TriggerCreateInput,
  ) => Promise<CreateTriggerResult | void> | CreateTriggerResult | void;
};

type CustomIntervalKind = "every-30m" | "every-4h" | "daily" | "weekly";

const WEEKDAY_OPTIONS: ReadonlyArray<{ day: number; short: string; label: string }> = [
  { day: 1, short: "Mon", label: "Monday" },
  { day: 2, short: "Tue", label: "Tuesday" },
  { day: 3, short: "Wed", label: "Wednesday" },
  { day: 4, short: "Thu", label: "Thursday" },
  { day: 5, short: "Fri", label: "Friday" },
  { day: 6, short: "Sat", label: "Saturday" },
  { day: 0, short: "Sun", label: "Sunday" },
];

const MAX_NAME = 60;
const MAX_MESSAGE = 500;

function detectTimezone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return TIMEZONES.includes(zone) ? zone : "UTC";
  } catch {
    return "UTC";
  }
}

function serializeCustomSchedule(
  interval: CustomIntervalKind,
  time: string,
  days: number[],
): { preset: string; summary: string } {
  const safeTime = /^\d{2}:\d{2}$/.test(time) ? time : "09:00";
  if (interval === "every-30m") {
    return { preset: "custom:every-30m", summary: "Every 30 minutes" };
  }
  if (interval === "every-4h") {
    return { preset: "custom:every-4h", summary: "Every 4 hours" };
  }
  if (interval === "daily") {
    return {
      preset: `custom:daily:${safeTime}`,
      summary: `Every day at ${safeTime}`,
    };
  }
  const sortedDays = [...new Set(days)].sort((a, b) => a - b);
  const dayNames = sortedDays
    .map((d) => WEEKDAY_OPTIONS.find((w) => w.day === d)?.short ?? String(d))
    .join(", ");
  return {
    preset: `custom:weekly:${sortedDays.join(",")}:${safeTime}`,
    summary: `Every ${dayNames || "Mon"} at ${safeTime}`,
  };
}

/** Form for Scheduled, Webhook, and App event triggers. Remounted per trigger so fields reset. */
function TriggerForm({
  def,
  saving,
  onBack,
  onCreate,
}: {
  def: TriggerDef;
  saving?: boolean;
  onBack: () => void;
  onCreate: Props["onCreate"];
}) {
  const isScheduled = def.kind === "scheduled";
  const isApp = def.kind === "app";
  const isGrowthAgent = def.slug === "growth-agent";
  const events = def.events ?? [];

  const [name, setName] = useState("");
  const [preset, setPreset] = useState(SCHEDULE_PRESETS[0].id);
  const [customInterval, setCustomInterval] =
    useState<CustomIntervalKind>("daily");
  const [customTime, setCustomTime] = useState("09:00");
  const [customDays, setCustomDays] = useState<number[]>([1, 3, 5]);
  const [timezone, setTimezone] = useState(detectTimezone);
  const [eventType, setEventType] = useState(events[0] ?? "");
  const [message, setMessage] = useState("");
  const [safetyMode, setSafetyMode] = useState<TriggerSafetyMode>("approval");
  const [notifyOnComplete, setNotifyOnComplete] = useState(true);
  const [notifyManagerWhatsApp, setNotifyManagerWhatsApp] = useState(false);

  const selected =
    SCHEDULE_PRESETS.find((p) => p.id === preset) ?? SCHEDULE_PRESETS[0];
  const needsCustom = isScheduled && preset === "custom";
  const customDetails = serializeCustomSchedule(
    customInterval,
    customTime,
    customDays,
  );
  const invalidCustomWeekly =
    needsCustom && customInterval === "weekly" && customDays.length === 0;
  const invalid = Boolean(saving) || invalidCustomWeekly;

  const toggleDay = (day: number) => {
    setCustomDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (invalid) return;

    const scheduleSummary = needsCustom
      ? customDetails.summary
      : selected.summary;
    const summary = isScheduled
      ? `${scheduleSummary} (${timezone})`
      : isGrowthAgent
        ? `Growth Agent: ${eventType || "Event received"}`
        : isApp
          ? `${def.name}: ${eventType || "Event received"}`
          : "Runs when an event is posted to its webhook URL";

    void onCreate({
      slug: def.slug,
      kind: def.kind,
      name:
        name.trim() ||
        (isScheduled
          ? needsCustom
            ? customDetails.summary
            : selected.label
          : isGrowthAgent
            ? `Growth Agent · ${eventType || "Event"}`
            : isApp
              ? `${def.name} · ${eventType || "Event"}`
              : "Webhook"),
      summary,
      eventType: isApp ? eventType || undefined : undefined,
      schedulePreset: isScheduled
        ? needsCustom
          ? customDetails.preset
          : preset
        : undefined,
      timezone: isScheduled ? timezone : undefined,
      message: message.trim(),
      safetyMode,
      notifyOnComplete,
      notifyManagerWhatsApp,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pr-1"
    >
      <div className="space-y-1.5">
        <progress
          value={2}
          max={3}
          aria-label="Trigger setup progress: step 2 of 3"
          className="h-1.5 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
        />
        <ol className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <li>1. Choose source</li>
          <li aria-current="step" className="font-semibold text-foreground">
            2. Configure & guardrails
          </li>
          <li>3. Connect & test</li>
        </ol>
      </div>

      <div className="flex items-start gap-3">
        <IntegrationIcon slug={def.slug} className="size-10" />
        <div>
          <p className="font-medium">{def.name} trigger</p>
          <p className="text-sm text-muted-foreground">{def.description}</p>
        </div>
      </div>

      <section aria-labelledby="step-when-heading" className="space-y-3 rounded-lg border bg-card/50 p-3.5">
        <h3 id="step-when-heading" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          1. When this happens
        </h3>

        <div className="space-y-1.5">
          <Label htmlFor="trigger-name">
            Name <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="trigger-name"
            value={name}
            maxLength={MAX_NAME}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              isScheduled
                ? "Weekday morning digest"
                : isGrowthAgent
                  ? "New lead follow-up"
                  : isApp
                    ? `${def.name} Alert`
                    : "Incoming Webhook"
            }
          />
        </div>

        {isApp && events.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="trigger-event">Event</Label>
            <Select value={eventType} onValueChange={setEventType}>
              <SelectTrigger id="trigger-event" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {events.map((ev) => (
                  <SelectItem key={ev} value={ev}>
                    {ev}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {isScheduled && (
          <>
            <div className="space-y-2">
              <Label>Schedule</Label>
              <div className="flex flex-wrap gap-1.5">
                {SCHEDULE_PRESETS.map((p) => (
                  <Button
                    key={p.id}
                    type="button"
                    size="sm"
                    variant={p.id === preset ? "default" : "secondary"}
                    aria-pressed={p.id === preset}
                    onClick={() => setPreset(p.id)}
                    className="h-8 cursor-pointer px-3 text-xs"
                  >
                    {p.label}
                  </Button>
                ))}
              </div>

              {needsCustom ? (
                <div className="space-y-3 rounded-lg border bg-background p-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="trigger-custom-interval" className="text-xs">
                        Repeat interval
                      </Label>
                      <Select
                        value={customInterval}
                        onValueChange={(val) =>
                          setCustomInterval(val as CustomIntervalKind)
                        }
                      >
                        <SelectTrigger id="trigger-custom-interval" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="every-30m">Every 30 minutes</SelectItem>
                          <SelectItem value="every-4h">Every 4 hours</SelectItem>
                          <SelectItem value="daily">Daily at a set time</SelectItem>
                          <SelectItem value="weekly">Specific days of week</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {(customInterval === "daily" ||
                      customInterval === "weekly") && (
                      <div className="space-y-1.5">
                        <Label htmlFor="trigger-custom-time" className="text-xs">
                          Time of day
                        </Label>
                        <Input
                          id="trigger-custom-time"
                          type="time"
                          value={customTime}
                          onChange={(e) => setCustomTime(e.target.value)}
                          required
                        />
                      </div>
                    )}
                  </div>

                  {customInterval === "weekly" && (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Days</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAY_OPTIONS.map((w) => {
                          const active = customDays.includes(w.day);
                          return (
                            <Button
                              key={w.day}
                              type="button"
                              size="sm"
                              variant={active ? "default" : "outline"}
                              aria-pressed={active}
                              aria-label={w.label}
                              onClick={() => toggleDay(w.day)}
                              className="h-7 cursor-pointer px-2.5 text-xs"
                            >
                              {w.short}
                            </Button>
                          );
                        })}
                      </div>
                      {invalidCustomWeekly && (
                        <p className="text-xs text-destructive">
                          Pick at least one day of the week.
                        </p>
                      )}
                    </div>
                  )}

                  <p className="text-xs text-muted-foreground">
                    Runs: <span className="font-medium text-foreground">{customDetails.summary}</span>
                  </p>
                </div>
              ) : (
                <p className="rounded-lg border bg-background px-3 py-2 text-sm">
                  {selected.summary}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trigger-timezone">Timezone</Label>
              <Select value={timezone} onValueChange={setTimezone}>
                <SelectTrigger id="trigger-timezone" className="w-full sm:w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIMEZONES.map((z) => (
                    <SelectItem key={z} value={z}>
                      {z}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="step-prepares-heading" className="space-y-2 rounded-lg border bg-card/50 p-3.5">
        <h3 id="step-prepares-heading" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          2. What the agent prepares
        </h3>
        <div className="space-y-1.5">
          <Label htmlFor="trigger-message">
            Instructions{" "}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Textarea
            id="trigger-message"
            value={message}
            maxLength={MAX_MESSAGE}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Summarize the event and prepare a follow-up update for the team."
            rows={3}
          />
          <p className="text-xs text-muted-foreground">
            Sent to the agent each time this trigger fires.
          </p>
        </div>
      </section>

      <section aria-labelledby="step-safety-heading" className="space-y-3 rounded-lg border bg-card/50 p-3.5">
        <h3 id="step-safety-heading" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          <span>3. Safety & Alerts</span>
        </h3>

        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-foreground">
            When the agent wants to take action
          </legend>
          <div className="grid gap-2">
            <label
              htmlFor="safety-approval"
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-lg border bg-background p-2.5 transition-colors",
                safetyMode === "approval" && "border-primary/60 bg-primary/5",
              )}
            >
              <input
                id="safety-approval"
                type="radio"
                name="trigger-safety-mode"
                value="approval"
                checked={safetyMode === "approval"}
                onChange={() => setSafetyMode("approval")}
                className="mt-0.5 accent-primary"
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium">
                  Ask me first in Action Inbox (Recommended)
                </span>
                <span className="block text-xs text-muted-foreground">
                  The agent prepares the draft or task and waits for your 1-tap approval before anything goes out.
                </span>
              </span>
            </label>

            <label
              htmlFor="safety-auto"
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-lg border bg-background p-2.5 transition-colors",
                safetyMode === "auto" && "border-primary/60 bg-primary/5",
              )}
            >
              <input
                id="safety-auto"
                type="radio"
                name="trigger-safety-mode"
                value="auto"
                checked={safetyMode === "auto"}
                onChange={() => setSafetyMode("auto")}
                className="mt-0.5 accent-primary"
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium">
                  Run safe internal actions automatically
                </span>
                <span className="block text-xs text-muted-foreground">
                  Automatically creates internal follow-up tasks or team updates without waiting for approval.
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2.5">
            <div className="space-y-0.5">
              <Label
                htmlFor="trigger-notify"
                className="flex items-center gap-1.5 text-sm font-medium"
              >
                <BellRing className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span>Notify Manager in Bell & Action Inbox</span>
              </Label>
              <p className="text-xs text-muted-foreground">
                Always alerts the agent&apos;s Manager in the app bell when finished or awaiting approval.
              </p>
            </div>
            <Switch
              id="trigger-notify"
              checked={notifyOnComplete}
              onCheckedChange={setNotifyOnComplete}
              className="cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2.5">
            <div className="space-y-0.5">
              <Label
                htmlFor="trigger-notify-wa"
                className="flex items-center gap-1.5 text-sm font-medium"
              >
                <MessageCircle className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span>Also alert Manager on WhatsApp</span>
              </Label>
              <p className="text-xs text-muted-foreground">
                Opt-in: sends a WhatsApp alert (with 1-tap code if awaiting approval) only to the agent&apos;s Manager&apos;s verified phone.
              </p>
            </div>
            <Switch
              id="trigger-notify-wa"
              checked={notifyManagerWhatsApp}
              onCheckedChange={setNotifyManagerWhatsApp}
              className="cursor-pointer"
            />
          </div>
        </div>
      </section>

      <div className="flex items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          onClick={onBack}
          disabled={Boolean(saving)}
          className="cursor-pointer"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Back
        </Button>
        <Button type="submit" disabled={invalid} className="cursor-pointer">
          {saving ? "Creating..." : "Create & Connect"}
        </Button>
      </div>
    </form>
  );
}

export default function TriggerFormDialog({
  def,
  saving,
  onBack,
  onClose,
  onCreate,
}: Props) {
  return (
    <Dialog open={def !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[88vh] flex-col gap-4 overflow-hidden sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Create trigger</DialogTitle>
          <DialogDescription>
            Configure when this trigger fires and how the agent stays safe.
          </DialogDescription>
        </DialogHeader>
        {def && (
          <TriggerForm
            key={def.slug}
            def={def}
            saving={saving}
            onBack={onBack}
            onCreate={onCreate}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
