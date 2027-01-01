import { useId, useMemo } from "react";
import {
  CalendarClock,
  Clock,
  FileText,
  Filter,
  FlaskConical,
  Send,
  Tag,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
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
import { cn } from "@/lib/utils.ts";
import {
  formatTimezoneLabel,
  formatTriggerSummary,
  WEEKDAY_LABELS,
  type AutomationDraftState,
  type AutomationScheduleFrequency,
  type AutomationTriggerType,
} from "../automation-studio-types.ts";

const TIME_OPTIONS = Array.from({ length: 48 }, (_, index) => {
  const hour = Math.floor(index / 2);
  const minute = index % 2 === 0 ? "00" : "30";
  return `${String(hour).padStart(2, "0")}:${minute}`;
});

export interface AutomationStageOption {
  pipelineName: string;
  stageId: string;
  stageName: string;
}

export interface AutomationAgentOption {
  _id: string;
  name: string;
  systemRole?: string | null;
}

export interface AutomationTemplateOption {
  _id: string;
  name: string;
  kind: string;
  prefix: string;
}

export function AutomationTriggerCard({
  draft,
  onChange,
  stages,
  stageNameMap,
}: {
  draft: AutomationDraftState;
  onChange: (next: AutomationDraftState) => void;
  stages: AutomationStageOption[];
  stageNameMap: Map<string, string>;
}) {
  const isSchedule = draft.triggerType === "schedule";
  const tzLabel = formatTimezoneLabel(draft.timezoneOffsetMinutes);
  const timeOptions = useMemo(() => {
    if (
      !draft.scheduleTime ||
      !/^\d{2}:\d{2}$/.test(draft.scheduleTime) ||
      TIME_OPTIONS.includes(draft.scheduleTime)
    ) {
      return TIME_OPTIONS;
    }
    return [...TIME_OPTIONS, draft.scheduleTime].sort();
  }, [draft.scheduleTime]);

  const hasSecondaryTriggerField =
    isSchedule ||
    draft.triggerType === "no_reply_hours" ||
    draft.triggerType === "stage_changed";

  return (
    <Card className="@container">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <CardTitle className="flex items-center gap-2 text-sm">
              <CalendarClock className="size-4 shrink-0 text-teal-500" />
              <span>Trigger</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Choose whether this automation runs on a schedule or reacts to a
              live CRM event.
            </CardDescription>
          </div>
          <Badge
            variant="secondary"
            className="shrink-0 self-start whitespace-nowrap text-[11px] font-normal"
          >
            {formatTriggerSummary(draft, stageNameMap)}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          className={cn(
            "grid gap-3",
            hasSecondaryTriggerField && "@[520px]:grid-cols-2",
          )}
        >
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="auto-trigger-type" className="text-xs">
              When should this run?
            </Label>
            <Select
              value={draft.triggerType}
              onValueChange={(value) =>
                onChange({
                  ...draft,
                  triggerType: value as AutomationTriggerType,
                })
              }
            >
              <SelectTrigger id="auto-trigger-type" className="h-9 w-full min-w-0 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="schedule">Scheduled (Recurring)</SelectItem>
                <SelectItem value="new_lead">
                  CRM Event: New Lead Created
                </SelectItem>
                <SelectItem value="inbound_message">
                  CRM Event: Inbound WhatsApp Message
                </SelectItem>
                <SelectItem value="no_reply_hours">
                  CRM Event: No Customer Reply After X Hours
                </SelectItem>
                <SelectItem value="stage_changed">
                  CRM Event: Lead Moves Pipeline Stage
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isSchedule && (
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="auto-schedule-freq" className="text-xs">
                Frequency
              </Label>
              <Select
                value={draft.scheduleFrequency}
                onValueChange={(value) =>
                  onChange({
                    ...draft,
                    scheduleFrequency: value as AutomationScheduleFrequency,
                  })
                }
              >
                <SelectTrigger id="auto-schedule-freq" className="h-9 w-full min-w-0 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hourly">Every hour</SelectItem>
                  <SelectItem value="daily">Every day</SelectItem>
                  <SelectItem value="weekly">Every week</SelectItem>
                  <SelectItem value="custom_hours">Every X hours</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {draft.triggerType === "no_reply_hours" && (
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="auto-noreply-hours" className="text-xs">
                No customer reply after (hours)
              </Label>
              <Input
                id="auto-noreply-hours"
                type="number"
                min={1}
                max={720}
                value={draft.noReplyHours}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    noReplyHours: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="h-9 text-xs"
              />
            </div>
          )}

          {draft.triggerType === "stage_changed" && (
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="auto-stage-select" className="text-xs">
                When a lead moves into stage
              </Label>
              <Select
                value={draft.targetStageId || "__any__"}
                onValueChange={(value) =>
                  onChange({
                    ...draft,
                    targetStageId: value === "__any__" ? "" : value,
                  })
                }
              >
                <SelectTrigger id="auto-stage-select" className="h-9 w-full min-w-0 text-xs">
                  <SelectValue placeholder="Any stage" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__any__">Any stage</SelectItem>
                  {stages.map((s) => (
                    <SelectItem key={s.stageId} value={s.stageId}>
                      {s.pipelineName} · {s.stageName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {isSchedule && (
          <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/25 p-3">
            {(draft.scheduleFrequency === "daily" ||
              draft.scheduleFrequency === "weekly") && (
              <div className="space-y-1.5">
                <Label htmlFor="auto-schedule-time" className="text-xs">
                  Run at time
                </Label>
                <Select
                  value={
                    timeOptions.includes(draft.scheduleTime)
                      ? draft.scheduleTime
                      : "09:00"
                  }
                  onValueChange={(value) =>
                    onChange({ ...draft, scheduleTime: value })
                  }
                >
                  <SelectTrigger
                    id="auto-schedule-time"
                    className="h-8 w-28 text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {timeOptions.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {draft.scheduleFrequency === "weekly" && (
              <div className="space-y-1.5">
                <Label htmlFor="auto-schedule-weekday" className="text-xs">
                  On day
                </Label>
                <Select
                  value={String(draft.scheduleWeekday)}
                  onValueChange={(value) =>
                    onChange({
                      ...draft,
                      scheduleWeekday: Number(value) || 0,
                    })
                  }
                >
                  <SelectTrigger
                    id="auto-schedule-weekday"
                    className="h-8 w-36 text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAY_LABELS.map((day, idx) => (
                      <SelectItem key={day} value={String(idx)}>
                        {day}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {draft.scheduleFrequency === "custom_hours" && (
              <div className="space-y-1.5">
                <Label htmlFor="auto-every-hours" className="text-xs">
                  Every X hours
                </Label>
                <Input
                  id="auto-every-hours"
                  type="number"
                  min={1}
                  max={168}
                  value={draft.scheduleEveryHours}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      scheduleEveryHours: Math.max(
                        1,
                        Number(e.target.value) || 1,
                      ),
                    })
                  }
                  className="h-8 w-24 text-xs"
                />
              </div>
            )}

            <Badge
              variant="outline"
              className="h-8 px-2.5 text-xs font-normal"
            >
              Timezone: {tzLabel}
            </Badge>
          </div>
        )}

        {/* Phase 2: Trigger Conditions & Anti-Spam Cooldown */}
        <div className="grid gap-3 rounded-lg border border-border/70 bg-muted/20 p-3 @[520px]:grid-cols-2">
          <div className="space-y-1.5">
            <Label
              htmlFor="auto-keywords"
              className="flex items-center gap-1.5 text-xs"
            >
              <Filter className="size-3 text-teal-500" />
              <span>Only run if message contains keywords (optional)</span>
            </Label>
            <Input
              id="auto-keywords"
              value={draft.triggerKeywords ?? ""}
              onChange={(e) =>
                onChange({ ...draft, triggerKeywords: e.target.value })
              }
              placeholder="price, quote, quotation, harga, penawaran"
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label
              htmlFor="auto-cooldown"
              className="flex items-center gap-1.5 text-xs"
            >
              <Clock className="size-3 text-teal-500" />
              <span>Anti-spam cooldown per contact (hours)</span>
            </Label>
            <Input
              id="auto-cooldown"
              type="number"
              min={0}
              max={720}
              value={draft.cooldownHours ?? 24}
              onChange={(e) =>
                onChange({
                  ...draft,
                  cooldownHours: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="h-8 text-xs"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function AutomationActionsDeliveryCards({
  draft,
  onChange,
  stages,
  templates,
  fallbackAlertPhones,
}: {
  draft: AutomationDraftState;
  onChange: (next: AutomationDraftState) => void;
  stages: AutomationStageOption[];
  templates: AutomationTemplateOption[];
  fallbackAlertPhones: string[];
}) {
  const phonesId = useId();

  return (
    <>
      {/* Phase 3: 1-Click Structured Actions ("Then DO...") */}
      <Card className="@container">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Zap className="size-4 text-primary" />
            <span>Structured Actions</span>
          </CardTitle>
          <CardDescription className="text-xs">
            Choose automatic CRM &amp; Back Office actions that run alongside
            your AI instructions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
            <div className="flex items-start gap-2.5">
              <FileText className="mt-0.5 size-4 text-amber-500" />
              <div>
                <p className="text-xs font-medium">
                  Prepare Quotation from Company Template
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Generates a numbered QT draft in Back Office and stages an
                  Approval Queue card.
                </p>
              </div>
            </div>
            <Switch
              checked={Boolean(draft.actionPrepareQuote)}
              onCheckedChange={(checked) =>
                onChange({ ...draft, actionPrepareQuote: checked })
              }
            />
          </div>

          {draft.actionPrepareQuote && (
            <div className="space-y-1.5 pl-2">
              <Label htmlFor="auto-quote-tpl" className="text-xs">
                Quotation Template
              </Label>
              <Select
                value={draft.actionQuoteTemplateId || "__default__"}
                onValueChange={(value) =>
                  onChange({
                    ...draft,
                    actionQuoteTemplateId:
                      value === "__default__" ? "" : value,
                  })
                }
              >
                <SelectTrigger id="auto-quote-tpl" className="h-8 text-xs">
                  <SelectValue placeholder="Use Default Quotation Template" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default__">
                    Use Default Quotation Template
                  </SelectItem>
                  {templates
                    .filter(
                      (t) => t.kind === "quotation" || t.kind === "proposal",
                    )
                    .map((t) => (
                      <SelectItem key={t._id} value={t._id}>
                        {t.name} ({t.prefix})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid gap-3 @[520px]:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="auto-move-stage" className="text-xs">
                Move Pipeline Stage (optional)
              </Label>
              <Select
                value={draft.actionMoveStageId || "__none__"}
                onValueChange={(value) =>
                  onChange({
                    ...draft,
                    actionMoveStageId: value === "__none__" ? "" : value,
                  })
                }
              >
                <SelectTrigger id="auto-move-stage" className="h-8 text-xs">
                  <SelectValue placeholder="Don't change stage" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Don't change stage</SelectItem>
                  {stages.map((s) => (
                    <SelectItem key={s.stageId} value={s.stageId}>
                      {s.pipelineName} · {s.stageName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="auto-add-label"
                className="flex items-center gap-1.5 text-xs"
              >
                <Tag className="size-3 text-muted-foreground" />
                <span>Add Chat Label (optional)</span>
              </Label>
              <Input
                id="auto-add-label"
                value={draft.actionAddLabel ?? ""}
                onChange={(e) =>
                  onChange({ ...draft, actionAddLabel: e.target.value })
                }
                placeholder="QUOTE DRAFT READY"
                className="h-8 text-xs"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Delivery & Notifications Row */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Send className="size-4 text-teal-500" />
            <span>Delivery &amp; Notifications</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <div className="space-y-0.5">
              <Label
                htmlFor="auto-post-chat"
                className="cursor-pointer text-xs font-medium"
              >
                Post run summary to CRM Right-Pane Chat
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Keeps your AI Team Chat informed with results and 1-click
                approval cards.
              </p>
            </div>
            <Switch
              id="auto-post-chat"
              checked={draft.postToRightChat}
              onCheckedChange={(checked) =>
                onChange({ ...draft, postToRightChat: checked })
              }
            />
          </div>

          <div className="space-y-3 rounded-lg border p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <Label
                  htmlFor="auto-team-digest"
                  className="cursor-pointer text-xs font-medium"
                >
                  Send WhatsApp digest to team
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Forward a concise briefing or hot-lead alert to your
                  team&apos;s WhatsApp numbers.
                </p>
              </div>
              <Switch
                id="auto-team-digest"
                checked={draft.sendTeamDigest}
                onCheckedChange={(checked) =>
                  onChange({ ...draft, sendTeamDigest: checked })
                }
              />
            </div>

            {draft.sendTeamDigest && (
              <div className="space-y-1.5 border-t pt-3">
                <Label htmlFor={phonesId} className="text-xs">
                  Team Phone Numbers (comma-separated)
                </Label>
                <Input
                  id={phonesId}
                  name="teamPhones"
                  type="text"
                  value={draft.teamPhonesText}
                  placeholder={
                    fallbackAlertPhones.length > 0
                      ? `Leave blank to use CRM Alert numbers (${fallbackAlertPhones.join(", ")})`
                      : "+628123456789, +628987654321"
                  }
                  onChange={(e) =>
                    onChange({ ...draft, teamPhonesText: e.target.value })
                  }
                  className="h-9 text-xs"
                />
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </>
  );
}

export function AutomationDryRunDialog({
  open,
  onOpenChange,
  draft,
  agents,
  stages,
  stageNameMap,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: AutomationDraftState;
  agents: AutomationAgentOption[];
  stages: AutomationStageOption[];
  stageNameMap: Map<string, string>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FlaskConical className="size-4 text-primary" />
            Dry-Run Test Preview
          </DialogTitle>
          <DialogDescription>
            Simulates this rule safely without sending any message or modifying
            live CRM records.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 rounded-lg border bg-muted/20 p-3.5 text-xs">
          <div>
            <span className="font-semibold text-foreground">1. Trigger: </span>
            <span className="text-muted-foreground">
              {formatTriggerSummary(draft, stageNameMap)}
            </span>
          </div>
          <div>
            <span className="font-semibold text-foreground">
              2. Condition Check:{" "}
            </span>
            <span className="text-muted-foreground">
              {draft.triggerKeywords?.trim()
                ? `Matches incoming text containing: ${draft.triggerKeywords.trim()}`
                : "No keyword restriction (runs for all matching events)"}
              {` · Cooldown: ${draft.cooldownHours ?? 24}h per contact`}
            </span>
          </div>
          <div>
            <span className="font-semibold text-foreground">
              3. Planned Actions:{" "}
            </span>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
              {draft.actionPrepareQuote && (
                <li>
                  Draft numbered Quotation (`QT-...`) in Back Office &amp; stage
                  Approval Card
                </li>
              )}
              {draft.actionMoveStageId && (
                <li>
                  Move contact to stage:{" "}
                  {stages.find((s) => s.stageId === draft.actionMoveStageId)
                    ?.stageName ?? draft.actionMoveStageId}
                </li>
              )}
              {draft.actionAddLabel && (
                <li>Apply label: {draft.actionAddLabel}</li>
              )}
              <li>
                Run AI instructions via{" "}
                {agents.find((a) => a._id === draft.agentId)?.name ??
                  "GIA"}{" "}
                (
                {draft.safetyMode === "approval"
                  ? "1-Click Approval Queue"
                  : "Auto-Execute"}
                )
              </li>
            </ul>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
