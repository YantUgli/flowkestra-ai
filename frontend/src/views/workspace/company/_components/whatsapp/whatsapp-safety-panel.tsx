import { useState } from "react";
import { useMutation } from "convex/react";
import { ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import {
  DAY_LABELS,
  parseTeamNumbersInput,
  type WorkspaceChannelItem,
} from "./whatsapp-shared.ts";

type WhatsappSafetyPanelProps = {
  channel: WorkspaceChannelItem;
  canManage: boolean;
};

export default function WhatsappSafetyPanel({
  channel,
  canManage,
}: WhatsappSafetyPanelProps) {
  const updateConfig = useMutation(api.channels.updateChannelConfig);
  const isInternal = channel.channelRole === "internal";

  const [autoReplyEnabled, setAutoReplyEnabled] = useState(
    channel.autoReplyEnabled,
  );
  const [ignoreGroups, setIgnoreGroups] = useState(channel.ignoreGroups);
  const [dailyLimitEnabled, setDailyLimitEnabled] = useState(
    channel.dailyLimitEnabled,
  );
  const [dailyLimitCount, setDailyLimitCount] = useState(
    channel.dailyLimitCount,
  );
  const [scheduleEnabled, setScheduleEnabled] = useState(
    channel.scheduleEnabled,
  );
  const [activeDays, setActiveDays] = useState<number[]>(channel.activeDays);
  const [startHour, setStartHour] = useState(channel.startHour);
  const [endHour, setEndHour] = useState(channel.endHour);
  const [consolidateReplies, setConsolidateReplies] = useState(
    channel.consolidateReplies,
  );
  const [ancillaryGuardrailsEnabled, setAncillaryGuardrailsEnabled] = useState(
    channel.ancillaryGuardrailsEnabled,
  );
  const [teamNumbersText, setTeamNumbersText] = useState(
    (channel.teamPhoneNumbers ?? []).join(", "),
  );
  const [saving, setSaving] = useState(false);

  const toggleDay = (day: number) => {
    setActiveDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort(),
    );
  };

  const baselineNumbers = (channel.teamPhoneNumbers ?? []).join(", ");
  const dirty =
    autoReplyEnabled !== channel.autoReplyEnabled ||
    (!isInternal && ignoreGroups !== channel.ignoreGroups) ||
    dailyLimitEnabled !== channel.dailyLimitEnabled ||
    dailyLimitCount !== channel.dailyLimitCount ||
    scheduleEnabled !== channel.scheduleEnabled ||
    JSON.stringify([...activeDays].sort()) !==
      JSON.stringify([...channel.activeDays].sort()) ||
    startHour !== channel.startHour ||
    endHour !== channel.endHour ||
    consolidateReplies !== channel.consolidateReplies ||
    ancillaryGuardrailsEnabled !== channel.ancillaryGuardrailsEnabled ||
    teamNumbersText.trim() !== baselineNumbers.trim();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || saving) return;
    setSaving(true);
    try {
      await updateConfig({
        channelId: channel._id,
        autoReplyEnabled,
        ignoreGroups: isInternal ? false : ignoreGroups,
        dailyLimitEnabled,
        dailyLimitCount,
        scheduleEnabled,
        activeDays,
        startHour,
        endHour,
        timezoneOffsetMinutes: -new Date().getTimezoneOffset(),
        teamPhoneNumbers: parseTeamNumbersInput(teamNumbersText),
        consolidateReplies,
        ancillaryGuardrailsEnabled,
      });
      toast.success("Safety and schedule settings saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save safety settings"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
      <div className="space-y-4 rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label className="text-sm font-medium">Auto-reply</Label>
            <p className="text-xs text-muted-foreground">
              Pause or resume AI replies anytime without disconnecting this phone.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {autoReplyEnabled ? "On" : "Off"}
            </span>
            <Switch
              checked={autoReplyEnabled}
              disabled={!canManage}
              onCheckedChange={setAutoReplyEnabled}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t pt-4">
          <div className="space-y-0.5">
            <Label className="text-sm font-medium">Ignore group chats</Label>
            <p className="text-xs text-muted-foreground">
              {isInternal
                ? "Internal Team lines only answer inside groups you toggle ON under Routing & Groups."
                : "Only reply to 1-on-1 direct messages (recommended for customer lines)."}
            </p>
          </div>
          {isInternal ? (
            <Badge variant="outline" className="shrink-0 text-[11px] font-normal">
              Controlled by allowlist
            </Badge>
          ) : (
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {ignoreGroups ? "On" : "Off"}
              </span>
              <Switch
                checked={ignoreGroups}
                disabled={!canManage}
                onCheckedChange={setIgnoreGroups}
              />
            </div>
          )}
        </div>

        <div className="space-y-3 border-t pt-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">Daily sending quota</Label>
              <p className="text-xs text-muted-foreground">
                Limit auto-replies per day to protect your number (
                {channel.dailySentCount} sent today).
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {dailyLimitEnabled ? "On" : "Off"}
              </span>
              <Switch
                checked={dailyLimitEnabled}
                disabled={!canManage}
                onCheckedChange={setDailyLimitEnabled}
              />
            </div>
          </div>
          {dailyLimitEnabled && (
            <div className="flex items-center gap-2 pt-0.5">
              <Label
                htmlFor="wa-safety-daily-limit"
                className="text-xs text-muted-foreground"
              >
                Max replies per day
              </Label>
              <Input
                id="wa-safety-daily-limit"
                type="number"
                min={1}
                max={5000}
                disabled={!canManage}
                value={dailyLimitCount}
                onChange={(e) => {
                  const n = Number.parseInt(e.target.value, 10);
                  setDailyLimitCount(
                    Number.isFinite(n) ? Math.min(5000, Math.max(1, n)) : 1,
                  );
                }}
                className="h-8 w-24 text-xs"
              />
            </div>
          )}
        </div>

        <div className="space-y-3 border-t pt-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">Active days &amp; hours</Label>
              <p className="text-xs text-muted-foreground">
                Keep replies within business hours, or leave off for 24/7 replies.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {scheduleEnabled ? "On" : "24/7"}
              </span>
              <Switch
                checked={scheduleEnabled}
                disabled={!canManage}
                onCheckedChange={setScheduleEnabled}
              />
            </div>
          </div>
          {scheduleEnabled && (
            <div className="space-y-3 pt-0.5">
              <div className="flex flex-wrap gap-1.5">
                {DAY_LABELS.map((dayLabel, idx) => {
                  const active = activeDays.includes(idx);
                  return (
                    <button
                      key={dayLabel}
                      type="button"
                      disabled={!canManage}
                      onClick={() => toggleDay(idx)}
                      className={cn(
                        "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                        active
                          ? "border-primary/40 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                          : "bg-background text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                        "disabled:cursor-not-allowed disabled:opacity-60",
                      )}
                    >
                      {dayLabel}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Label htmlFor="wa-start-hour" className="text-muted-foreground">
                  From
                </Label>
                <Input
                  id="wa-start-hour"
                  type="number"
                  min={0}
                  max={23}
                  disabled={!canManage}
                  value={startHour}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    setStartHour(
                      Number.isFinite(n) ? Math.min(23, Math.max(0, n)) : 0,
                    );
                  }}
                  className="h-8 w-16 text-xs"
                />
                <span className="text-muted-foreground">:00 to</span>
                <Input
                  id="wa-end-hour"
                  type="number"
                  min={0}
                  max={23}
                  disabled={!canManage}
                  value={endHour}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    setEndHour(
                      Number.isFinite(n) ? Math.min(23, Math.max(0, n)) : 0,
                    );
                  }}
                  className="h-8 w-16 text-xs"
                />
                <span className="text-muted-foreground">:00 (local time)</span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label className="flex items-center gap-1.5 text-sm font-medium">
              <Sparkles className="size-3.5 text-primary" />
              Meta Cost Optimizer
            </Label>
            <p className="text-xs text-muted-foreground">
              Merges multi-part AI answers into one clean WhatsApp bubble to lower
              messaging fees.
            </p>
          </div>
          <Switch
            checked={consolidateReplies}
            disabled={!canManage}
            onCheckedChange={setConsolidateReplies}
          />
        </div>

        <div className="flex items-center justify-between gap-4 border-t pt-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Label className="flex items-center gap-1.5 text-sm font-medium">
                <ShieldCheck className="size-3.5 text-emerald-500" />
                Ancillary Bot Guardrails
              </Label>
              {ancillaryGuardrailsEnabled && (
                <Badge
                  variant="outline"
                  className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                >
                  Business-Only Mode
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Keeps AI replies focused on bookings, orders, FAQs, and team handoff
              while politely declining unrelated prompts.
            </p>
          </div>
          <Switch
            checked={ancillaryGuardrailsEnabled}
            disabled={!canManage}
            onCheckedChange={setAncillaryGuardrailsEnabled}
          />
        </div>

        <div className="space-y-1.5 border-t pt-4">
          <Label htmlFor="wa-extra-whitelist" className="text-sm font-medium">
            Extra whitelisted team numbers (Optional)
          </Label>
          <Input
            id="wa-extra-whitelist"
            value={teamNumbersText}
            onChange={(e) => setTeamNumbersText(e.target.value)}
            disabled={!canManage}
            placeholder="e.g. 6281234567890, 081234567890"
            className="text-xs"
          />
          <p className="text-[11px] text-muted-foreground">
            Teammates with a phone number saved under Team &amp; Permissions are
            recognized automatically. Guests and unlisted numbers stay External.
          </p>
        </div>
      </div>

      {canManage && (
        <div className="flex items-center justify-end">
          <Button
            type="submit"
            size="sm"
            disabled={!dirty || saving}
            className="cursor-pointer gap-1.5"
          >
            {saving && <Spinner className="size-3.5" />}
            <span>Save Safety &amp; Hours</span>
          </Button>
        </div>
      )}
    </form>
  );
}
