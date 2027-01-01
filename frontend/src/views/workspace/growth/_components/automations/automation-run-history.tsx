import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Sparkles,
  X,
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
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";
import { formatRelativeTime } from "../crm-shared-helpers.ts";
import type {
  AutomationApprovalActionType,
  AutomationRunStatus,
  CrmAutomationDoc,
  CrmAutomationPendingApproval,
  CrmAutomationRunDoc,
} from "../automation-studio-types.ts";

const APPROVAL_ACTION_LABELS: Record<AutomationApprovalActionType, string> = {
  send_whatsapp_reply: "Send WhatsApp Reply",
  move_stage: "Move Pipeline Stage",
  create_broadcast: "Create Broadcast",
};

export function RunStatusBadge({ status }: { status?: AutomationRunStatus }) {
  if (!status) {
    return (
      <Badge
        variant="outline"
        className="gap-1 text-[11px] text-muted-foreground"
      >
        <Clock className="size-3" />
        Never run
      </Badge>
    );
  }
  switch (status) {
    case "running":
      return (
        <Badge
          variant="outline"
          className="gap-1.5 border-sky-500/40 bg-sky-500/10 text-[11px] text-sky-600 dark:text-sky-300"
        >
          <Spinner className="size-3" />
          Running
        </Badge>
      );
    case "waiting_approval":
      return (
        <Badge
          variant="outline"
          className="gap-1 border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-600 dark:text-amber-300"
        >
          <Clock className="size-3" />
          Waiting Approval
        </Badge>
      );
    case "completed":
      return (
        <Badge
          variant="outline"
          className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-[11px] text-emerald-600 dark:text-emerald-300"
        >
          <CheckCircle2 className="size-3" />
          Completed
        </Badge>
      );
    case "failed":
      return (
        <Badge
          variant="outline"
          className="gap-1 border-destructive/40 bg-destructive/10 text-[11px] text-destructive"
        >
          <AlertCircle className="size-3" />
          Failed
        </Badge>
      );
  }
}

export interface RunHistorySectionProps {
  automations: CrmAutomationDoc[];
  runs: CrmAutomationRunDoc[] | undefined;
  runFilterId: string;
  onRunFilterChange: (id: string) => void;
  pendingApprovalCount: number;
  busyApprovalKey: string | null;
  onResolveApproval: (
    runId: string,
    approval: CrmAutomationPendingApproval,
    decision: "approved" | "dismissed",
  ) => Promise<void>;
  onOpenApprovals: () => void;
  canDedupe: boolean;
  deduping: boolean;
  onDedupePendingRuns: () => Promise<void>;
}

export function RunHistorySection({
  automations,
  runs,
  runFilterId,
  onRunFilterChange,
  pendingApprovalCount,
  busyApprovalKey,
  onResolveApproval,
  onOpenApprovals,
  canDedupe,
  deduping,
  onDedupePendingRuns,
}: RunHistorySectionProps) {
  return (
    <section aria-labelledby="run-history-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2
            id="run-history-heading"
            className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            Run History &amp; Approvals
          </h2>
          {pendingApprovalCount > 0 && (
            <Badge className="bg-amber-500/20 text-[11px] text-amber-700 hover:bg-amber-500/25 dark:text-amber-300">
              {pendingApprovalCount} pending
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingApprovalCount > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onOpenApprovals}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              <ShieldCheck className="size-3.5" />
              <span>View in Approvals ({pendingApprovalCount})</span>
            </Button>
          )}
          {canDedupe && pendingApprovalCount > 1 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={deduping}
              onClick={() => void onDedupePendingRuns()}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              {deduping ? (
                <Spinner className="size-3" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              <span>Clean Duplicates</span>
            </Button>
          )}
          <Label htmlFor="automation-run-filter" className="sr-only">
            Filter runs by automation
          </Label>
          <Select value={runFilterId} onValueChange={onRunFilterChange}>
            <SelectTrigger
              id="automation-run-filter"
              className="h-8 w-52 text-xs"
            >
              <SelectValue placeholder="All automations" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All automations</SelectItem>
              {automations.map((a) => (
                <SelectItem key={a._id} value={a._id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {runs === undefined ? (
        <div className="space-y-2.5">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : runs.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-xs text-muted-foreground">
            No automation runs recorded yet. Click <strong>Run Now</strong> on
            any rule to test it immediately.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {runs.map((run) => (
            <Card key={run._id}>
              <CardHeader className="space-y-1.5 p-4 pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-sm font-semibold">
                      {run.automationName}
                    </CardTitle>
                    <RunStatusBadge status={run.status} />
                    {run.agentName && (
                      <Badge
                        variant="outline"
                        className="gap-1 text-[11px] font-normal"
                      >
                        <Bot className="size-3" />
                        {run.agentName}
                      </Badge>
                    )}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {formatRelativeTime(run.createdAt)}
                  </span>
                </div>
                <CardDescription className="text-xs">
                  Trigger: {run.triggerReason}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3 p-4 pt-1">
                {run.summary && (
                  <p className="text-xs leading-relaxed text-foreground/90">
                    {run.summary}
                  </p>
                )}

                {run.actionsTaken.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {run.actionsTaken.map((action, index) => (
                      <Badge
                        key={`${run._id}-action-${index}`}
                        variant="secondary"
                        className="gap-1 text-[11px] font-normal"
                      >
                        {action.status === "failed" ? (
                          <AlertCircle className="size-3 text-destructive" />
                        ) : action.status === "queued_approval" ? (
                          <Clock className="size-3 text-amber-500" />
                        ) : action.status === "dismissed" ? (
                          <X className="size-3 text-muted-foreground" />
                        ) : (
                          <CheckCircle2 className="size-3 text-emerald-500" />
                        )}
                        <span>{action.label}</span>
                        {action.detail && (
                          <span className="text-muted-foreground">
                            · {action.detail}
                          </span>
                        )}
                      </Badge>
                    ))}
                  </div>
                )}

                {run.pendingApprovals && run.pendingApprovals.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {run.pendingApprovals.map((approval) => {
                      const busy =
                        busyApprovalKey === `${run._id}:${approval.id}`;
                      const isPending = approval.status === "pending";
                      const isPositive =
                        approval.status === "approved" ||
                        approval.status === "executed";
                      const isFailed = approval.status === "failed";

                      return (
                        <div
                          key={approval.id}
                          className={cn(
                            "space-y-2 rounded-lg border p-3 text-xs",
                            isPending
                              ? "border-amber-500/40 bg-amber-500/5"
                              : isPositive
                                ? "border-emerald-500/35 bg-emerald-500/5"
                                : isFailed
                                  ? "border-destructive/40 bg-destructive/5"
                                  : "border-border bg-muted/30 opacity-80",
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge
                                  variant="outline"
                                  className="gap-1 text-[10px]"
                                >
                                  <ShieldCheck className="size-2.5 text-primary" />
                                  {APPROVAL_ACTION_LABELS[approval.actionType]}
                                </Badge>
                                <span className="font-semibold text-foreground">
                                  {approval.title}
                                </span>
                              </div>
                              <p className="text-muted-foreground">
                                {approval.summary}
                              </p>
                              {approval.messageText && (
                                <p className="rounded border bg-background/70 px-2.5 py-1.5 text-[11px] italic text-foreground">
                                  &ldquo;{approval.messageText}&rdquo;
                                </p>
                              )}
                              {approval.error && (
                                <p className="text-[11px] text-destructive">
                                  {approval.error}
                                </p>
                              )}
                            </div>

                            {!isPending && (
                              <Badge
                                variant={
                                  isPositive
                                    ? "default"
                                    : isFailed
                                      ? "destructive"
                                      : "secondary"
                                }
                                className="shrink-0 capitalize"
                              >
                                {approval.status === "executed"
                                  ? "Executed"
                                  : approval.status === "approved"
                                    ? "Approved"
                                    : approval.status === "failed"
                                      ? "Failed"
                                      : "Dismissed"}
                              </Badge>
                            )}
                          </div>

                          {isPending && (
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                  void onResolveApproval(
                                    run._id,
                                    approval,
                                    "approved",
                                  )
                                }
                                className="h-7 cursor-pointer gap-1 text-xs"
                              >
                                {busy ? (
                                  <Spinner className="size-3" />
                                ) : (
                                  <Check className="size-3" />
                                )}
                                <span>Approve &amp; Execute</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={() =>
                                  void onResolveApproval(
                                    run._id,
                                    approval,
                                    "dismissed",
                                  )
                                }
                                className="h-7 cursor-pointer gap-1 text-xs text-muted-foreground"
                              >
                                <X className="size-3" />
                                <span>Dismiss</span>
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
