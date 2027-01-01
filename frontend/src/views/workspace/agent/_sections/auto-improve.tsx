import { useMemo, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { formatDistanceToNow } from "date-fns";
import {
  Check,
  Clock,
  FlaskConical,
  Loader2,
  MessageSquareText,
  Pencil,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { useRightPane } from "@/views/workspace/_lib/use-right-pane.ts";
import { AUTO_IMPROVE_FREQUENCIES } from "../_lib/improve-catalog.ts";

type LogFilter = "all" | "approved" | "pending" | "dismissed";

const TARGET_LABELS: Record<Doc<"agentImprovements">["targetField"], string> = {
  instructions: "Instructions",
  guardrail: "Safety Rule",
  skill: "Skill",
};

function ImprovementLogCard({
  item,
  checked,
  busy,
  evaluateHref,
  onToggleSelect,
  onResolve,
  onRevert,
}: {
  item: Doc<"agentImprovements">;
  checked: boolean;
  busy: boolean;
  evaluateHref: string;
  onToggleSelect: (id: string, next: boolean) => void;
  onResolve: (
    id: Id<"agentImprovements">,
    decision: "approve" | "dismiss",
    edits?: { editedTitle?: string; editedContent?: string },
  ) => Promise<void>;
  onRevert: (id: Id<"agentImprovements">) => Promise<void>;
}) {
  const isPending = item.status === "pending";
  const isApproved = item.status === "approved";
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(item.title);
  const [editContent, setEditContent] = useState(item.proposedContent);

  const timeLabel = useMemo(() => {
    try {
      return formatDistanceToNow(new Date(item.resolvedAt ?? item.createdAt), {
        addSuffix: true,
      });
    } catch {
      return "";
    }
  }, [item.createdAt, item.resolvedAt]);

  return (
    <div className="space-y-2.5 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {isPending && (
            <Checkbox
              checked={checked}
              onCheckedChange={(c) => onToggleSelect(item._id, Boolean(c))}
              aria-label={`Select ${item.title}`}
            />
          )}
          <Badge variant="secondary" className="shrink-0 text-[10px]">
            {TARGET_LABELS[item.targetField] ?? item.targetField}
          </Badge>
          {item.sourceLabel && (
            <Badge variant="outline" className="shrink-0 text-[10px]">
              {item.sourceLabel}
            </Badge>
          )}
          <p className="truncate text-sm font-medium">{item.title}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isApproved && (
            <Badge
              variant="default"
              className="bg-emerald-600/15 text-[10px] text-emerald-700 hover:bg-emerald-600/20 dark:text-emerald-400"
            >
              {item.appliedAutomatically ? "Auto-healed" : "Applied"}
            </Badge>
          )}
          {isPending && (
            <Badge
              variant="outline"
              className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-400"
            >
              Needs Review
            </Badge>
          )}
          {item.status === "dismissed" && (
            <Badge variant="outline" className="text-[10px] text-muted-foreground">
              {item.revertedAt ? "Reverted" : "Dismissed"}
            </Badge>
          )}
          {timeLabel && (
            <span className="text-[11px] text-muted-foreground">{timeLabel}</span>
          )}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">{item.rationale}</p>

      {item.evidenceSnippet && (
        <div className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2">
          <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
            Signal evidence
          </p>
          <p className="mt-0.5 text-xs whitespace-pre-wrap text-foreground/90">
            {item.evidenceSnippet}
          </p>
        </div>
      )}

      {editing ? (
        <div className="space-y-2 rounded-lg border bg-background p-3">
          <div className="space-y-1">
            <Label htmlFor={`edit-title-${item._id}`} className="text-[11px]">
              Fix title
            </Label>
            <Input
              id={`edit-title-${item._id}`}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              maxLength={100}
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`edit-body-${item._id}`} className="text-[11px]">
              Rule / Instruction text
            </Label>
            <Textarea
              id={`edit-body-${item._id}`}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              rows={4}
              className="text-xs"
            />
          </div>
        </div>
      ) : (
        <pre className="max-h-40 overflow-y-auto rounded-lg border bg-background p-2.5 text-xs whitespace-pre-wrap text-foreground">
          {item.proposedContent}
        </pre>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {isPending && (
          <>
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() =>
                void onResolve(
                  item._id,
                  "approve",
                  editing
                    ? { editedTitle: editTitle, editedContent: editContent }
                    : undefined,
                ).then(() => setEditing(false))
              }
              className="h-7 cursor-pointer gap-1 text-xs"
            >
              <Check className="size-3" />
              {editing ? "Save & Apply Fix" : "Approve & Apply"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                if (editing) {
                  setEditTitle(item.title);
                  setEditContent(item.proposedContent);
                }
                setEditing((v) => !v);
              }}
              className="h-7 cursor-pointer gap-1 text-xs"
            >
              <Pencil className="size-3" />
              {editing ? "Cancel edit" : "Edit"}
            </Button>
            <ConfirmDeleteButton
              size="sm"
              variant="ghost"
              itemName={item.title}
              title="Dismiss suggestion?"
              description="Are you sure you want to dismiss this improvement suggestion?"
              confirmLabel="Dismiss"
              ariaLabel={`Dismiss ${item.title}`}
              disabled={busy}
              className="h-7 cursor-pointer gap-1 text-xs text-muted-foreground hover:text-destructive"
              onConfirm={() => onResolve(item._id, "dismiss")}
            >
              <X className="size-3" /> Dismiss
            </ConfirmDeleteButton>
          </>
        )}

        {isApproved && item.previousSnapshot && (
          <ConfirmDeleteButton
            size="sm"
            variant="outline"
            itemName={item.title}
            title="Undo this improvement?"
            description="This will remove the rule or instruction added by this fix."
            confirmLabel="Undo Fix"
            ariaLabel={`Undo ${item.title}`}
            disabled={busy}
            className="h-7 cursor-pointer gap-1 text-xs text-muted-foreground hover:text-destructive"
            onConfirm={() => onRevert(item._id)}
          >
            <RotateCcw className="size-3" /> Undo Fix
          </ConfirmDeleteButton>
        )}

        {item.sourceKind === "accuracy_check" && (
          <Link
            to={evaluateHref}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary hover:underline"
          >
            <FlaskConical className="size-3" /> Re-run check
          </Link>
        )}
      </div>
    </div>
  );
}

export default function AutoImproveSection() {
  const { workspaceId, roomId, agentId } = useParams();
  const [, setSearchParams] = useSearchParams();
  const rightPane = useRightPane();

  const id = agentId as Id<"agents">;
  const wsId = workspaceId as Id<"workspaces">;
  const settings = useQuery(api.auto_improve.getSettings, { agentId: id });
  const improvements = useQuery(api.auto_improve.listImprovements, { agentId: id });
  const signalSummary = useQuery(api.auto_improve.getSignalSummary, { agentId: id });

  const updateSettings = useMutation(api.auto_improve.updateSettings);
  const resolveImprovement = useMutation(api.auto_improve.resolveImprovement);
  const revertImprovement = useMutation(api.auto_improve.revertImprovement);
  const analyzeNow = useAction(api.auto_improve.analyzeNow);
  const openReviewBrief = useMutation(api.agent_wizard.openImprovementReviewBrief);

  const [analyzing, setAnalyzing] = useState(false);
  const [openingChief, setOpeningChief] = useState(false);
  const [filter, setFilter] = useState<LogFilter>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  const enabled = settings?.enabled ?? true;
  const requireApproval = settings?.requireApproval ?? false;
  const frequency = settings?.frequency ?? "Daily";
  const lastAnalyzedAt = settings?.lastAnalyzedAt;

  const evaluateHref = roomId
    ? `/w/${wsId}/rooms/${roomId}/agents/${id}/auto-improve?tab=checks`
    : `/w/${wsId}/agents/${id}/auto-improve?tab=checks`;

  const counts = useMemo(() => {
    const list = improvements ?? [];
    return {
      all: list.length,
      approved: list.filter((i) => i.status === "approved").length,
      pending: list.filter((i) => i.status === "pending").length,
      dismissed: list.filter((i) => i.status === "dismissed").length,
    };
  }, [improvements]);

  const visibleItems = useMemo(() => {
    const list = improvements ?? [];
    if (filter === "all") return list;
    return list.filter((i) => i.status === filter);
  }, [improvements, filter]);

  const pendingItems = useMemo(
    () => (improvements ?? []).filter((i) => i.status === "pending"),
    [improvements],
  );
  const activeSelectedIds = selectedIds.filter((sid) =>
    pendingItems.some((p) => p._id === sid),
  );
  const allPendingSelected =
    pendingItems.length > 0 && activeSelectedIds.length === pendingItems.length;

  const save = async (patch: {
    enabled?: boolean;
    requireApproval?: boolean;
    frequency?: "Daily" | "Weekly" | "Monthly";
  }) => {
    try {
      await updateSettings({
        agentId: id,
        enabled: patch.enabled ?? enabled,
        requireApproval: patch.requireApproval ?? requireApproval,
        frequency: patch.frequency ?? frequency,
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update Auto-Improve settings"));
    }
  };

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      const res = await analyzeNow({ agentId: id });
      if (res.appliedCount > 0 && res.queuedCount === 0) {
        toast.success(
          `Applied ${res.appliedCount} fix${res.appliedCount > 1 ? "es" : ""} automatically and logged in Change Log.`,
        );
      } else if (res.queuedCount > 0) {
        toast.success(
          `Drafted ${res.queuedCount} fix${res.queuedCount > 1 ? "es" : ""} for your review.`,
        );
      } else {
        toast.message("Everything looks healthy — no new mistakes found right now.");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not scan agent for improvements"));
    } finally {
      setAnalyzing(false);
    }
  };

  const setThreadFollow = useMutation(api.projects.setThreadFollowAcrossPages);

  const handleAskChief = async () => {
    if (!wsId || openingChief) return;

    const runReview = async (prevPinnedThreadId?: Id<"projectThreads">) => {
      setOpeningChief(true);
      try {
        const res = await openReviewBrief({ workspaceId: wsId, agentId: id });
        if (prevPinnedThreadId) {
          void setThreadFollow({ threadId: prevPinnedThreadId, follow: false }).catch(() => {});
        }
        rightPane?.setAreaThreadId?.(wsId, "agents", res.threadId);
        rightPane?.setContinuousThreadId(wsId, res.threadId);
        rightPane?.setAgentTab("assistant");
        rightPane?.setOpen(true);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set("thread", res.threadId);
            return next;
          },
          { replace: false },
        );
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not open GIA review"));
      } finally {
        setOpeningChief(false);
      }
    };

    const prevPinned = rightPane?.pinnedFollowThread;
    if (prevPinned && rightPane?.requestUnpinSwitch) {
      rightPane.requestUnpinSwitch({
        title: "Unpin current thread and switch?",
        description: `"${prevPinned.title}" is currently pinned. Would you like to unpin it to review this agent with GIA?`,
        onConfirm: (pinned) => runReview(pinned?.threadId),
      });
      return;
    }

    await runReview(prevPinned?.threadId);
  };

  const handleResolve = async (
    improvementId: Id<"agentImprovements">,
    decision: "approve" | "dismiss",
    edits?: { editedTitle?: string; editedContent?: string },
  ) => {
    setBusyId(improvementId);
    try {
      await resolveImprovement({
        improvementId,
        decision,
        ...(edits?.editedTitle ? { editedTitle: edits.editedTitle } : {}),
        ...(edits?.editedContent ? { editedContent: edits.editedContent } : {}),
      });
      toast.success(
        decision === "approve" ? "Improvement applied to agent!" : "Suggestion dismissed",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update improvement"));
    } finally {
      setBusyId(null);
    }
  };

  const handleRevert = async (improvementId: Id<"agentImprovements">) => {
    setBusyId(improvementId);
    try {
      await revertImprovement({ improvementId });
      toast.success("Fix reverted — pre-fix configuration restored.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not undo this improvement"));
    } finally {
      setBusyId(null);
    }
  };

  const handleBatch = async (decision: "approve" | "dismiss") => {
    if (activeSelectedIds.length === 0) return;
    setBatchBusy(true);
    try {
      await Promise.all(
        activeSelectedIds.map((sid) =>
          resolveImprovement({ improvementId: sid as Id<"agentImprovements">, decision }),
        ),
      );
      toast.success(
        decision === "approve"
          ? `Applied ${activeSelectedIds.length} improvement${activeSelectedIds.length > 1 ? "s" : ""}!`
          : `Dismissed ${activeSelectedIds.length} suggestion${activeSelectedIds.length > 1 ? "s" : ""}.`,
      );
      setSelectedIds([]);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update selected suggestions"));
    } finally {
      setBatchBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Autonomous Self-Healing Settings & Signal Radar */}
      <div className="space-y-4 rounded-xl border bg-card p-4">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="ai-enabled" className="text-sm">
            Auto-heal from mistakes
            <span className="block text-xs font-normal text-muted-foreground">
              Automatically inspect failed accuracy checks, WhatsApp errors, failed triggers, blocked rules, and flagged answers.
            </span>
          </Label>
          <Switch
            id="ai-enabled"
            checked={enabled}
            onCheckedChange={(next) => void save({ enabled: next })}
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <Label className="text-sm">
            Background check-in
            <span className="block text-xs font-normal text-muted-foreground">
              Also runs right away whenever a new failure happens.
            </span>
          </Label>
          <Select
            value={frequency}
            onValueChange={(next) =>
              void save({ frequency: next as "Daily" | "Weekly" | "Monthly" })
            }
            disabled={!enabled}
          >
            <SelectTrigger className="w-36" aria-label="Background check-in">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AUTO_IMPROVE_FREQUENCIES.map((f) => (
                <SelectItem key={f} value={f}>
                  {f}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="ai-approval" className="text-sm">
            Require approval before applying
            <span className="block text-xs font-normal text-muted-foreground">
              Leave OFF so fixes apply automatically with a 1-click Undo log. Turn ON to queue drafts for manual sign-off.
            </span>
          </Label>
          <Switch
            id="ai-approval"
            checked={requireApproval}
            onCheckedChange={(next) => void save({ requireApproval: next })}
          />
        </div>

        {/* Live Signal Radar */}
        {signalSummary && (
          <div className="grid grid-cols-2 gap-2 border-t pt-3 sm:grid-cols-4">
            <div className="rounded-lg border bg-background px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Failing checks</p>
              <p className="pt-0.5 text-base font-semibold tabular-nums">
                {signalSummary.failedChecks}
              </p>
            </div>
            <div className="rounded-lg border bg-background px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Chat &amp; WA errors</p>
              <p className="pt-0.5 text-base font-semibold tabular-nums">
                {signalSummary.channelErrors}
              </p>
            </div>
            <div className="rounded-lg border bg-background px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Trigger issues</p>
              <p className="pt-0.5 text-base font-semibold tabular-nums">
                {signalSummary.triggerFailures}
              </p>
            </div>
            <div className="rounded-lg border bg-background px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Rule blocks</p>
              <p className="pt-0.5 text-base font-semibold tabular-nums">
                {signalSummary.lineageBlocks}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => void handleAnalyze()}
              disabled={analyzing}
              className="cursor-pointer gap-1.5"
            >
              {analyzing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              {analyzing ? "Scanning & Fixing..." : "Scan & Fix Now"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleAskChief()}
              disabled={openingChief}
              className="cursor-pointer gap-1.5"
            >
              {openingChief ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <MessageSquareText className="size-3.5" />
              )}
              Analyze Log with GIA
            </Button>
          </div>

          {lastAnalyzedAt && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="size-3.5" />
              <span>
                Last scanned{" "}
                {formatDistanceToNow(new Date(lastAnalyzedAt), { addSuffix: true })}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 2. Unified Issues & Self-Healing Activity Log */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "all", label: "All Log", count: counts.all },
                { key: "approved", label: "Applied", count: counts.approved },
                { key: "pending", label: "Needs Review", count: counts.pending },
                { key: "dismissed", label: "Reverted / Dismissed", count: counts.dismissed },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.key}
                type="button"
                size="sm"
                variant={filter === tab.key ? "secondary" : "ghost"}
                onClick={() => setFilter(tab.key)}
                className="h-7 cursor-pointer px-2.5 text-xs"
              >
                {tab.label} ({tab.count})
              </Button>
            ))}
          </div>

          {(filter === "pending" || (filter === "all" && pendingItems.length > 0)) &&
            pendingItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                  <Checkbox
                    checked={allPendingSelected}
                    onCheckedChange={(c) =>
                      setSelectedIds(c ? pendingItems.map((p) => p._id) : [])
                    }
                    aria-label="Select all pending fixes"
                  />
                  <span>Select pending</span>
                </label>
                {activeSelectedIds.length > 0 && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      disabled={batchBusy}
                      onClick={() => void handleBatch("approve")}
                      className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                    >
                      <Check className="size-3" /> Apply ({activeSelectedIds.length})
                    </Button>
                    <ConfirmDeleteButton
                      size="sm"
                      variant="outline"
                      disabled={batchBusy}
                      title={`Dismiss ${activeSelectedIds.length} suggestion${activeSelectedIds.length > 1 ? "s" : ""}?`}
                      description="Dismissed suggestions will not be applied to this agent."
                      confirmLabel="Dismiss Selected"
                      ariaLabel="Dismiss selected suggestions"
                      className="h-7 cursor-pointer gap-1 border-destructive/40 px-2.5 text-xs text-destructive hover:bg-destructive/10"
                      onConfirm={() => handleBatch("dismiss")}
                    >
                      <X className="size-3" /> Dismiss ({activeSelectedIds.length})
                    </ConfirmDeleteButton>
                  </>
                )}
              </div>
            )}
        </div>

        {improvements === undefined ? (
          <Skeleton className="h-36 w-full rounded-xl" />
        ) : visibleItems.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {signalSummary && signalSummary.totalSignals > 0 ? (
                  <ShieldAlert />
                ) : (
                  <TrendingUp />
                )}
              </EmptyMedia>
              <EmptyTitle>
                {filter === "all"
                  ? "No automatic fixes logged yet"
                  : `No ${filter === "approved" ? "applied" : filter === "pending" ? "pending" : "dismissed"} entries`}
              </EmptyTitle>
              <EmptyDescription>
                {signalSummary && signalSummary.totalSignals > 0
                  ? `${signalSummary.totalSignals} mistake signal${signalSummary.totalSignals === 1 ? "" : "s"} detected — click "Scan & Fix Now" or let the background monitor heal and log them automatically.`
                  : "As soon as an accuracy check fails, a channel/trigger errors out, or you flag a reply in Test Chat, fixes will be logged here automatically."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="space-y-3">
            {visibleItems.map((item) => (
              <ImprovementLogCard
                key={item._id}
                item={item}
                checked={activeSelectedIds.includes(item._id)}
                busy={busyId === item._id || batchBusy}
                evaluateHref={evaluateHref}
                onToggleSelect={(sid, checked) =>
                  setSelectedIds((prev) =>
                    checked ? [...new Set([...prev, sid])] : prev.filter((x) => x !== sid),
                  )
                }
                onResolve={handleResolve}
                onRevert={handleRevert}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
