import { useState } from "react";
import { useMutation } from "convex/react";
import { AlertTriangle, CalendarClock, CheckCircle2, ChevronDown, Play, Zap } from "lucide-react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { TRIGGERS_API } from "@/lib/milestone2-api.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { CopyFieldButton } from "@/components/copy-field-button.tsx";
import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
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
import { Spinner } from "@/components/ui/spinner.tsx";
import type { TriggerDef } from "../../_lib/trigger-catalog.ts";

export type TriggerConnectState = {
  triggerId: Id<"agentTriggers">;
  def: TriggerDef;
  triggerName: string;
  webhookUrl: string | null;
  webhookSecret: string | null;
  scheduleSummary: string;
  nextRunAt?: number;
};

type Props = {
  state: TriggerConnectState | null;
  onClose: () => void;
  onTestFire?: (triggerId: Id<"agentTriggers">) => Promise<void> | void;
};

export default function TriggerConnectStep({
  state,
  onClose,
  onTestFire,
}: Props) {
  const testFireMutation = useMutation(TRIGGERS_API.testFire);
  const [testing, setTesting] = useState(false);
  const [testSent, setTestSent] = useState(false);
  const [showDevDetails, setShowDevDetails] = useState(false);

  const isGrowthAgent = state !== null && state.def.slug === "growth-agent";
  const isWebhookLike =
    state !== null &&
    (state.def.kind === "webhook" ||
      (state.def.kind === "app" && state.def.slug !== "growth-agent"));

  const resolvedUrl = state?.webhookUrl ?? "";
  const resolvedSecret = state?.webhookSecret ?? "";
  const curlExample = state
    ? `curl -X POST "${resolvedUrl}" \\\n  -H "Content-Type: application/json" \\\n  -H "X-Webhook-Secret: ${resolvedSecret || "<your-webhook-secret>"}" \\\n  -d '{"event":"test","source":"${state.def.slug}"}'`
    : "";

  const handleTest = async () => {
    if (!state || testing) return;
    setTesting(true);
    try {
      if (onTestFire) {
        await onTestFire(state.triggerId);
      } else {
        await testFireMutation({ triggerId: state.triggerId });
      }
      setTestSent(true);
      toast.success(
        isWebhookLike
          ? "Test event sent! Check Recent Runs or Action Inbox."
          : "Test run started! Check Recent Runs or Action Inbox.",
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not run test trigger"));
    } finally {
      setTesting(false);
    }
  };

  return (
    <Dialog
      open={state !== null}
      onOpenChange={(next) => {
        if (!next) {
          setTestSent(false);
          setShowDevDetails(false);
          onClose();
        }
      }}
    >
      <DialogContent className="flex max-h-[88vh] flex-col gap-4 overflow-hidden sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Connect & test your trigger</DialogTitle>
          <DialogDescription>
            {isWebhookLike
              ? "Copy your webhook details below and send a quick test event."
              : isGrowthAgent
                ? "Your internal event trigger is ready. Run an instant test if you like."
                : "Review your schedule and run an instant test if you like."}
          </DialogDescription>
        </DialogHeader>

        {state && (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div className="space-y-1.5">
              <progress
                value={3}
                max={3}
                aria-label="Trigger setup progress: step 3 of 3"
                className="h-1.5 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
              />
              <ol className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                <li>1. Choose source</li>
                <li>2. Set up &amp; safety rules</li>
                <li aria-current="step" className="font-semibold text-foreground">
                  3. Connect &amp; test
                </li>
              </ol>
            </div>

            <div className="flex items-center gap-3 rounded-lg border bg-card p-3">
              <IntegrationIcon slug={state.def.slug} className="size-9" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {state.triggerName}
                </p>
                <p className="text-xs text-muted-foreground">
                  {state.scheduleSummary}
                </p>
              </div>
              <CheckCircle2
                className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
            </div>

            {isWebhookLike ? (
              <>
                <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 [&>svg]:text-amber-600 dark:[&>svg]:text-amber-400">
                  <AlertTriangle aria-hidden="true" />
                  <AlertTitle>
                    Save this secret now — it will not be shown again
                  </AlertTitle>
                  <AlertDescription className="text-amber-800/90 dark:text-amber-200/80">
                    Store it in your app or automation tool. If you ever lose it,
                    you can rotate to a new secret from the trigger row.
                  </AlertDescription>
                </Alert>

                <div className="space-y-1.5">
                  <Label htmlFor="connect-webhook-url">Webhook URL</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="connect-webhook-url"
                      readOnly
                      value={resolvedUrl}
                      className="font-mono text-xs"
                    />
                    <CopyFieldButton
                      value={resolvedUrl}
                      label="Copy URL"
                      ariaLabel="Copy webhook URL"
                    />
                  </div>
                </div>

                {resolvedSecret && (
                  <div className="space-y-1.5">
                    <Label htmlFor="connect-webhook-secret">
                      Webhook Secret
                    </Label>
                    <div className="flex items-center gap-2">
                      <Input
                        id="connect-webhook-secret"
                        readOnly
                        value={resolvedSecret}
                        className="font-mono text-xs"
                      />
                      <CopyFieldButton
                        value={resolvedSecret}
                        label="Copy Secret"
                        ariaLabel="Copy webhook secret"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <button
                    type="button"
                    aria-expanded={showDevDetails}
                    onClick={() => setShowDevDetails((v) => !v)}
                    className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-left text-xs font-medium text-muted-foreground transition hover:border-border hover:text-foreground"
                  >
                    <span>Developer details</span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`size-3.5 transition-transform ${showDevDetails ? "rotate-180" : ""}`}
                    />
                  </button>
                  {showDevDetails && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="connect-curl-snippet">
                          Example request (cURL)
                        </Label>
                        <CopyFieldButton
                          value={curlExample}
                          label="Copy cURL"
                          ariaLabel="Copy curl example"
                        />
                      </div>
                      <pre
                        id="connect-curl-snippet"
                        tabIndex={0}
                        className="overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-[11px] leading-relaxed text-foreground"
                      >
                        <code>{curlExample}</code>
                      </pre>
                    </div>
                  )}
                </div>
              </>
            ) : isGrowthAgent ? (
              <div className="rounded-lg border bg-card p-3.5">
                <div className="flex items-start gap-2.5">
                  <Zap
                    className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="text-sm font-medium">Internal event active</p>
                    <p className="text-xs text-muted-foreground">
                      {state.scheduleSummary}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Runs automatically inside your workspace — no webhook URL
                      or secret needed.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border bg-card p-3.5">
                <div className="flex items-start gap-2.5">
                  <CalendarClock
                    className="mt-0.5 size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="text-sm font-medium">Schedule is active</p>
                    <p className="text-xs text-muted-foreground">
                      {state.scheduleSummary}
                    </p>
                    {state.nextRunAt && (
                      <p className="text-xs text-foreground">
                        Next scheduled run:{" "}
                        <span className="font-medium">
                          {new Intl.DateTimeFormat(undefined, {
                            dateStyle: "medium",
                            timeStyle: "short",
                          }).format(new Date(state.nextRunAt))}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 p-3">
              <div className="space-y-0.5">
                <p className="text-xs font-medium">
                  {testSent ? "Test run triggered" : "Want to test it right now?"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {isWebhookLike
                    ? "Runs your agent once with a sample test message."
                    : isGrowthAgent
                      ? "Runs this workspace event right away with a sample example."
                      : "Runs this scheduled task right away without waiting."}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={testing}
                onClick={() => void handleTest()}
                className="cursor-pointer gap-1.5"
              >
                {testing ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Play className="size-3.5" aria-hidden="true" />
                )}
                <span>
                  {isWebhookLike
                    ? "Send Test Event"
                    : isGrowthAgent
                      ? "Test Now"
                      : "Run Now (Test)"}
                </span>
              </Button>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            onClick={() => {
              setTestSent(false);
              onClose();
            }}
            className="cursor-pointer"
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
