import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  History,
  KeyRound,
  Play,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  TRIGGERS_API,
  type RotateWebhookSecretResult,
  type TriggerRunStatus,
  type TriggerSafetyMode,
} from "@/lib/milestone2-api.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { CopyFieldButton } from "@/components/copy-field-button.tsx";
import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import type { TriggerKind } from "../../_lib/trigger-catalog.ts";

export type TriggerItem = {
  _id: Id<"agentTriggers">;
  slug: string;
  kind?: TriggerKind;
  name: string;
  summary: string;
  enabled: boolean;
  timezone?: string;
  schedulePreset?: string;
  nextRunAt?: number;
  lastRunStatus?: TriggerRunStatus;
  lastRunSummary?: string;
  lastRunAt?: number;
  runCount?: number;
  safetyMode?: TriggerSafetyMode;
  notifyOnComplete?: boolean;
  notifyManagerWhatsApp?: boolean;
  hasWebhookSecret?: boolean;
  webhookSecretMask?: string | null;
  webhookUrl?: string | null;
};

type Props = {
  trigger: TriggerItem;
  onToggle: (enabled: boolean) => void;
  onDelete: () => void;
  onTestFire?: () => Promise<void> | void;
  onRotateSecret?: () => Promise<RotateWebhookSecretResult>;
};

const STATUS_BADGE_MAP: Record<
  TriggerRunStatus,
  { label: string; className: string }
> = {
  completed: {
    label: "Completed",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  waiting_approval: {
    label: "Waiting Approval",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  running: {
    label: "Running",
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  failed: {
    label: "Failed",
    className:
      "border-destructive/40 bg-destructive/10 text-destructive",
  },
  skipped: {
    label: "Skipped",
    className:
      "border-border bg-muted text-muted-foreground",
  },
};

function formatDateTime(ms: number, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      ...(timeZone ? { timeZone } : {}),
    }).format(new Date(ms));
  } catch {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(ms));
  }
}

export default function TriggerRow({
  trigger,
  onToggle,
  onDelete,
  onTestFire,
  onRotateSecret,
}: Props) {
  const testFireMutation = useMutation(TRIGGERS_API.testFire);
  const rotateSecretMutation = useMutation(TRIGGERS_API.rotateWebhookSecret);

  const [runsOpen, setRunsOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [rotateConfirmOpen, setRotateConfirmOpen] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [rotatedSecret, setRotatedSecret] =
    useState<RotateWebhookSecretResult | null>(null);

  const runs = useQuery(
    TRIGGERS_API.listRunsByTrigger,
    runsOpen ? { triggerId: trigger._id, limit: 10 } : "skip",
  );

  const isGrowthAgent = trigger.slug === "growth-agent";
  const isWebhookLike =
    trigger.kind === "webhook" ||
    (trigger.kind === "app" && trigger.slug !== "growth-agent");
  const statusMeta = trigger.lastRunStatus
    ? STATUS_BADGE_MAP[trigger.lastRunStatus]
    : null;

  const handleTestFire = async () => {
    if (testing) return;
    setTesting(true);
    try {
      if (onTestFire) {
        await onTestFire();
      } else {
        await testFireMutation({ triggerId: trigger._id });
      }
      toast.success(`Test run started for "${trigger.name}".`);
      setRunsOpen(true);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not run test trigger"));
    } finally {
      setTesting(false);
    }
  };

  const handleConfirmRotate = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (rotating) return;
    setRotating(true);
    try {
      const result = onRotateSecret
        ? await onRotateSecret()
        : await rotateSecretMutation({ triggerId: trigger._id });
      setRotateConfirmOpen(false);
      setRotatedSecret(result);
      toast.success("Secret key updated.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update secret key"));
    } finally {
      setRotating(false);
    }
  };

  return (
    <>
      <li className="rounded-lg border bg-card p-3.5 transition-colors">
        <div className="flex flex-wrap items-start gap-3">
          <IntegrationIcon slug={trigger.slug} className="mt-0.5 size-8" />

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-medium">{trigger.name}</p>
              {statusMeta && (
                <Badge
                  variant="outline"
                  className={cn("h-5 px-2 text-[11px] font-medium", statusMeta.className)}
                >
                  {statusMeta.label}
                </Badge>
              )}
              {isGrowthAgent && (
                <Badge
                  variant="outline"
                  className="h-5 border-emerald-500/30 bg-emerald-500/10 px-1.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                >
                  Internal Event
                </Badge>
              )}
              {trigger.safetyMode === "auto" && (
                <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                  Auto internal
                </Badge>
              )}
            </div>

            <p className="line-clamp-2 text-xs text-muted-foreground">
              {trigger.summary}
            </p>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-muted-foreground">
              {trigger.kind === "scheduled" && trigger.nextRunAt && (
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="size-3" aria-hidden="true" />
                  <span>
                    {trigger.enabled
                      ? `Next run: ${formatDateTime(trigger.nextRunAt, trigger.timezone)}`
                      : "Paused"}
                  </span>
                </span>
              )}

              {isWebhookLike && trigger.webhookSecretMask && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <KeyRound className="size-3" aria-hidden="true" />
                  <span>{trigger.webhookSecretMask}</span>
                </span>
              )}

              {trigger.lastRunSummary && (
                <span className="truncate max-w-md">
                  Last: {trigger.lastRunSummary}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Switch
              checked={trigger.enabled}
              onCheckedChange={onToggle}
              aria-label={`${trigger.enabled ? "Pause" : "Resume"} ${trigger.name}`}
              className="cursor-pointer"
            />
            <ConfirmDeleteButton
              itemName={trigger.name}
              itemType="trigger"
              onConfirm={onDelete}
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={testing}
              onClick={() => void handleTestFire()}
              className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
            >
              {testing ? (
                <Spinner className="size-3" />
              ) : (
                <Play className="size-3" aria-hidden="true" />
              )}
              <span>Test Now</span>
            </Button>

            {isWebhookLike && (
              <>
                {trigger.webhookUrl && (
                  <CopyFieldButton
                    value={trigger.webhookUrl}
                    label="Copy URL"
                    ariaLabel={`Copy webhook URL for ${trigger.name}`}
                    className="h-7 px-2.5 text-xs"
                  />
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setRotateConfirmOpen(true)}
                  className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
                >
                  <RefreshCw className="size-3" aria-hidden="true" />
                  <span>Rotate Secret</span>
                </Button>
              </>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-expanded={runsOpen}
            onClick={() => setRunsOpen((prev) => !prev)}
            className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <History className="size-3.5" aria-hidden="true" />
            <span>
              Recent Runs
              {typeof trigger.runCount === "number" && trigger.runCount > 0
                ? ` (${trigger.runCount})`
                : ""}
            </span>
            {runsOpen ? (
              <ChevronUp className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-3.5" aria-hidden="true" />
            )}
          </Button>
        </div>

        {runsOpen && (
          <div className="mt-2.5 rounded-md border bg-muted/25 p-2.5">
            {runs === undefined ? (
              <div className="space-y-2" aria-busy="true">
                <progress
                  aria-label="Loading recent trigger runs"
                  className="sr-only"
                />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : runs.length === 0 ? (
              <p className="py-2 text-center text-xs text-muted-foreground">
                No runs recorded yet. Click Test Now to run it once.
              </p>
            ) : (
              <ul className="space-y-2">
                {runs.map((run) => {
                  const runBadge = STATUS_BADGE_MAP[run.status];
                  return (
                    <li
                      key={String(run._id)}
                      className="rounded border bg-background p-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "h-4 px-1.5 text-[10px] font-medium",
                              runBadge.className,
                            )}
                          >
                            {runBadge.label}
                          </Badge>
                          <span className="font-medium text-foreground">
                            {run.sourceEvent}
                          </span>
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {formatDateTime(run.startedAt, trigger.timezone)}
                        </span>
                      </div>
                      <p className="mt-1 text-muted-foreground">{run.summary}</p>
                      {run.error && (
                        <p className="mt-1 text-[11px] text-destructive">
                          {run.error}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </li>

      <AlertDialog
        open={rotateConfirmOpen}
        onOpenChange={(next) => !rotating && setRotateConfirmOpen(next)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rotate webhook secret?</AlertDialogTitle>
            <AlertDialogDescription>
              Rotating the secret for &ldquo;{trigger.name}&rdquo; will
              immediately invalidate the current secret. Any external apps using
              the old secret will need to be updated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={rotating}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={rotating}
              onClick={(e) => void handleConfirmRotate(e)}
            >
              {rotating && <Spinner className="mr-1.5 size-3.5" />}
              Rotate Secret
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={rotatedSecret !== null}
        onOpenChange={(next) => {
          if (!next) setRotatedSecret(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>New webhook secret ready</AlertDialogTitle>
            <AlertDialogDescription>
              Copy and update this secret in your connected integration now.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {rotatedSecret && (
            <div className="space-y-3">
              <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 [&>svg]:text-amber-600 dark:[&>svg]:text-amber-400">
                <AlertTriangle aria-hidden="true" />
                <AlertTitle>
                  Save this secret now — it will not be shown again
                </AlertTitle>
                <AlertDescription className="text-amber-800/90 dark:text-amber-200/80">
                  Only the masked ending will remain visible in your trigger
                  list after you close this window.
                </AlertDescription>
              </Alert>

              <div className="space-y-1.5">
                <Label htmlFor={`rotated-secret-${trigger._id}`}>
                  New Webhook Secret
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id={`rotated-secret-${trigger._id}`}
                    readOnly
                    value={rotatedSecret.webhookSecret}
                    className="font-mono text-xs"
                  />
                  <CopyFieldButton
                    value={rotatedSecret.webhookSecret}
                    label="Copy"
                    ariaLabel="Copy new webhook secret"
                  />
                </div>
              </div>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setRotatedSecret(null)}>
              Done
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
