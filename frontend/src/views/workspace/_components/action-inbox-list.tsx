import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  History,
  Inbox,
  Pencil,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  BusinessDocumentPreviewDialog,
  type BusinessDocPreviewData,
} from "@/components/business-document-preview.tsx";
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
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip.tsx";
import { formatDocMoney } from "@/lib/doc-format.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  ACTION_INBOX_API,
  ALL_ACTION_INBOX_FILTER_TABS,
  type ActionInboxFilterOption,
  type ActionInboxFilterTab,
  type ActionInboxHistoryItem,
  type ActionInboxItem,
  type ActionInboxListResponse,
  type ActionInboxScope,
  type ActionInboxSourceKind,
  type WorkspaceRole,
} from "@/lib/milestone2-api.ts";
import { cn } from "@/lib/utils.ts";

const SOURCE_META: Record<
  ActionInboxSourceKind,
  { label: string; badgeClass: string }
> = {
  human_handoff: {
    label: "Handoffs",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
  document_approval: {
    label: "Documents",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  automation_proposal: {
    label: "Automations",
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  },
  stage_suggestion: {
    label: "Pipeline",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  trigger_proposal: {
    label: "Triggers",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  brain_promotion: {
    label: "Brain",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  },
};

const OUTCOME_META: Record<
  ActionInboxHistoryItem["outcome"],
  { label: string; badgeClass: string }
> = {
  approved: {
    label: "Approved",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  rejected: {
    label: "Rejected",
    badgeClass:
      "border-border bg-muted/60 text-muted-foreground",
  },
  failed: {
    label: "Failed",
    badgeClass:
      "border-destructive/40 bg-destructive/10 text-destructive",
  },
};

function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.round((Date.now() - timestampMs) / 1000);
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(new Date(timestampMs));
}

function getPermissionHint(
  myRole: WorkspaceRole,
  requiredRole: "editor" | "admin",
): string | null {
  if (myRole === "viewer") return "Read-only viewer";
  if (requiredRole === "admin" && myRole === "member") return "Admin required";
  return null;
}

function toPreviewDocument(
  doc: NonNullable<ActionInboxItem["document"]>,
  fallbackCreatedAtMs: number,
): BusinessDocPreviewData {
  return {
    ...doc,
    createdAt: new Date(fallbackCreatedAtMs).toISOString(),
  };
}

export type ActionInboxCardHistoryMeta = {
  outcome: ActionInboxHistoryItem["outcome"];
  resolvedAt: number;
  resolvedBy?: string;
  rejectionReason?: string;
};

export interface ActionInboxCardProps {
  item: ActionInboxItem;
  myRole: WorkspaceRole;
  busy: boolean;
  onOpenRoute: (route: string) => void;
  onApprove?: (item: ActionInboxItem, editedMessage?: string) => Promise<void>;
  onRequestReject?: (item: ActionInboxItem) => void;
  onPreviewDocument?: (item: ActionInboxItem) => void;
  selectable?: boolean;
  selected?: boolean;
  selectionDisabled?: boolean;
  selectionDisabledHint?: string;
  onSelectedChange?: (checked: boolean) => void;
  historyMeta?: ActionInboxCardHistoryMeta;
}

/** Shared pending/resolved action card used across the Action Inbox drawer and Approvals tab. */
export function ActionInboxCard({
  item,
  myRole,
  busy,
  onOpenRoute,
  onApprove,
  onRequestReject,
  onPreviewDocument,
  selectable = false,
  selected = false,
  selectionDisabled = false,
  selectionDisabledHint,
  onSelectedChange,
  historyMeta,
}: ActionInboxCardProps) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const initialDraft = item.editableDraft ?? item.previewText ?? "";
  const [draftText, setDraftText] = useState(initialDraft);

  const isHistory = historyMeta !== undefined;
  const isHandoff = item.sourceKind === "human_handoff";
  const meta = SOURCE_META[item.sourceKind];
  const outcomeMeta = historyMeta
    ? isHandoff && historyMeta.outcome === "approved"
      ? { ...OUTCOME_META.approved, label: "Claimed" }
      : isHandoff && historyMeta.outcome === "rejected"
        ? { ...OUTCOME_META.rejected, label: "Returned to AI" }
        : OUTCOME_META[historyMeta.outcome]
    : null;
  const handoffReason = isHandoff ? item.escalationReason?.trim() : undefined;
  const handoffSummary = isHandoff ? item.handoffSummary?.trim() : undefined;
  const handoffSteps = isHandoff
    ? (item.handoffStepsTaken ?? [])
        .map((step) => step.trim())
        .filter((step) => step.length > 0)
    : [];
  const approveLabel = isHandoff ? "Claim Chat" : "Approve";
  const rejectLabel = isHandoff ? "Return to AI" : "Reject";
  const permissionHint = isHistory
    ? null
    : getPermissionHint(myRole, item.requiredRole);
  const actionsDisabled = busy || permissionHint !== null;
  const previewContent = item.previewText ?? item.editableDraft;
  const hasPreview = Boolean(previewContent && previewContent.trim().length > 0);
  const canEditDraft = !isHistory && typeof item.editableDraft === "string";
  const textareaId = `action-inbox-draft-${item.id}`;

  const handleOpenEdit = () => {
    setDraftText(initialDraft);
    setEditing(true);
    setPreviewOpen(false);
  };

  return (
    <li className="min-w-0 max-w-full overflow-hidden rounded-lg border bg-card p-3.5 shadow-2xs transition-colors">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {selectable && !isHistory && (
            <div className="shrink-0 pt-0.5">
              <Checkbox
                checked={selected}
                disabled={busy || selectionDisabled}
                title={selectionDisabled ? selectionDisabledHint : undefined}
                aria-label={`Select ${item.title}`}
                onCheckedChange={(checked) =>
                  onSelectedChange?.(checked === true)
                }
              />
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant="outline"
                className={cn(
                  "h-5 px-2 text-[11px] font-medium",
                  meta.badgeClass,
                )}
              >
                {meta.label}
              </Badge>
              {outcomeMeta && (
                <Badge
                  variant="outline"
                  className={cn(
                    "h-5 px-2 text-[11px] font-medium",
                    outcomeMeta.badgeClass,
                  )}
                >
                  {outcomeMeta.label}
                </Badge>
              )}
              {item.document && (
                <Badge
                  variant="secondary"
                  className="h-5 px-2 font-mono text-[11px] font-semibold tabular-nums"
                >
                  {formatDocMoney(item.document.total, item.document.currency)}
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">
                {formatRelativeTime(
                  historyMeta ? historyMeta.resolvedAt : item.createdAt,
                )}
              </span>
            </div>

            <h3 className="min-w-0 break-words text-sm font-medium leading-snug text-foreground [overflow-wrap:anywhere]">
              {item.title}
            </h3>
            <p className="min-w-0 break-words text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
              {item.summary}
            </p>
            {isHandoff &&
              (handoffReason || handoffSummary || handoffSteps.length > 0) && (
                <div className="mt-1.5 space-y-1.5 rounded-md border border-rose-500/25 bg-rose-500/5 p-2.5 text-xs">
                  {handoffReason && (
                    <p className="break-words font-medium text-rose-800 dark:text-rose-200 [overflow-wrap:anywhere]">
                      Escalation: {handoffReason}
                    </p>
                  )}
                  {handoffSummary && (
                    <p className="break-words leading-relaxed text-foreground/90 [overflow-wrap:anywhere]">
                      {handoffSummary}
                    </p>
                  )}
                  {handoffSteps.length > 0 && (
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        Steps AI tried
                      </p>
                      <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-muted-foreground">
                        {handoffSteps.map((step, idx) => (
                          <li
                            key={`${item.id}-step-${idx}`}
                            className="break-words [overflow-wrap:anywhere]"
                          >
                            {step}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            {(item.customerName ||
              item.requestedBy ||
              historyMeta?.resolvedBy) && (
              <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 text-[11px] text-muted-foreground">
                {item.customerName && (
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                    Customer:{" "}
                    <span className="font-medium text-foreground/85">
                      {item.customerName}
                    </span>
                  </span>
                )}
                {item.requestedBy && (
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                    Prepared by:{" "}
                    <span className="font-medium text-foreground/85">
                      {item.requestedBy}
                    </span>
                  </span>
                )}
                {historyMeta?.resolvedBy && (
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                    Reviewed by:{" "}
                    <span className="font-medium text-foreground/85">
                      {historyMeta.resolvedBy}
                    </span>
                  </span>
                )}
              </p>
            )}
            {historyMeta?.rejectionReason && (
              <p className="min-w-0 break-words text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
                Reason: {historyMeta.rejectionReason}
              </p>
            )}
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onOpenRoute(item.deepLinkRoute)}
          aria-label={`Open ${item.title}`}
          className="h-7 shrink-0 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
        >
          <span>Open</span>
          <ExternalLink className="size-3" aria-hidden="true" />
        </Button>
      </div>

      {hasPreview && !editing && (
        <div className="mt-2.5 min-w-0">
          <button
            type="button"
            aria-expanded={previewOpen}
            onClick={() => setPreviewOpen((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {previewOpen ? (
              <>
                <ChevronUp className="size-3.5" aria-hidden="true" />
                <span>Hide draft</span>
              </>
            ) : (
              <>
                <ChevronDown className="size-3.5" aria-hidden="true" />
                <span>Show draft</span>
              </>
            )}
          </button>
          {previewOpen && (
            <div className="mt-1.5 min-w-0 rounded-md border bg-muted/40 p-2.5 text-xs break-words whitespace-pre-wrap text-foreground/90 [overflow-wrap:anywhere]">
              {previewContent}
            </div>
          )}
        </div>
      )}

      {editing && !isHistory && onApprove && (
        <div className="mt-3 space-y-2 rounded-md border bg-muted/30 p-2.5">
          <Label htmlFor={textareaId} className="text-xs font-medium">
            Edit draft before sending
          </Label>
          <Textarea
            id={textareaId}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            rows={4}
            disabled={busy}
            className="bg-background text-xs"
          />
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => setEditing(false)}
              className="h-7 cursor-pointer px-2.5 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={actionsDisabled || draftText.trim().length === 0}
              onClick={() => {
                void onApprove(item, draftText.trim()).then(() =>
                  setEditing(false),
                );
              }}
              className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
            >
              {busy ? (
                <Spinner className="size-3" />
              ) : (
                <Check className="size-3" aria-hidden="true" />
              )}
              <span>Save & Approve</span>
            </Button>
          </div>
        </div>
      )}

      {(!isHistory || item.document) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
          {isHistory ? (
            <span className="text-[11px] text-muted-foreground">
              {item.document?.docNumber ?? "Resolved item"}
            </span>
          ) : permissionHint ? (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    <ShieldAlert className="size-3.5" aria-hidden="true" />
                    <span>{permissionHint}</span>
                  </span>
                </TooltipTrigger>
                <TooltipContent>{permissionHint}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              {item.requiredRole === "admin"
                ? "Requires admin approval"
                : "Ready for your review"}
            </span>
          )}

          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
            {item.document && onPreviewDocument && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onPreviewDocument(item)}
                className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
              >
                <Eye className="size-3" aria-hidden="true" />
                <span>Preview PDF</span>
              </Button>
            )}
            {!isHistory && canEditDraft && !editing && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={actionsDisabled}
                title={permissionHint ?? undefined}
                onClick={handleOpenEdit}
                className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
              >
                <Pencil className="size-3" aria-hidden="true" />
                <span>Edit & Approve</span>
              </Button>
            )}
            {!isHistory && onRequestReject && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={actionsDisabled}
                title={permissionHint ?? undefined}
                onClick={() => onRequestReject(item)}
                aria-label={`${rejectLabel} ${item.title}`}
                className="h-7 cursor-pointer gap-1 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="size-3" aria-hidden="true" />
                <span>{rejectLabel}</span>
              </Button>
            )}
            {!isHistory && !editing && onApprove && (
              <Button
                type="button"
                size="sm"
                disabled={actionsDisabled}
                title={permissionHint ?? undefined}
                onClick={() => void onApprove(item)}
                aria-label={`${approveLabel} ${item.title}`}
                className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
              >
                {busy ? (
                  <Spinner className="size-3" />
                ) : (
                  <Check className="size-3" aria-hidden="true" />
                )}
                <span>{approveLabel}</span>
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

export interface ActionInboxItemListProps {
  workspaceId: Id<"workspaces">;
  scope?: ActionInboxScope;
  filterTabs?: ReadonlyArray<ActionInboxFilterOption>;
  enableHistory?: boolean;
  showBulkActions?: boolean;
  onOpenRoute: (route: string) => void;
  /** Optional externally-managed pending query result (prevents duplicate subscriptions in sheet wrappers). */
  externalPendingData?: ActionInboxListResponse;
  useExternalPendingData?: boolean;
}

/** Shared Action Inbox list with filtering, PDF preview, history mode, bulk dismiss, and deduplication. */
export function ActionInboxItemList({
  workspaceId,
  scope = "all",
  filterTabs = ALL_ACTION_INBOX_FILTER_TABS,
  enableHistory = false,
  showBulkActions = false,
  onOpenRoute,
  externalPendingData,
  useExternalPendingData = false,
}: ActionInboxItemListProps) {
  const [viewMode, setViewMode] = useState<"waiting" | "history">("waiting");
  const [filter, setFilter] = useState<ActionInboxFilterTab>("all");
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ActionInboxItem | null>(
    null,
  );
  const [rejectionReason, setRejectionReason] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkDismissTargets, setBulkDismissTargets] = useState<{
    mode: "selected" | "all";
    items: ActionInboxItem[];
  } | null>(null);
  const [bulkReason, setBulkReason] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [deduping, setDeduping] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<BusinessDocPreviewData | null>(
    null,
  );

  const queriedPendingData = useQuery(
    ACTION_INBOX_API.listPending,
    useExternalPendingData
      ? "skip"
      : scope === "all"
        ? { workspaceId }
        : { workspaceId, scope },
  );
  const historyData = useQuery(
    ACTION_INBOX_API.listResolvedHistory,
    enableHistory && viewMode === "history"
      ? { workspaceId, scope }
      : "skip",
  );
  const brandData = useQuery(
    api.documents.getBrandAndTemplates,
    previewDoc !== null ? { workspaceId } : "skip",
  );

  const resolveItem = useMutation(ACTION_INBOX_API.resolveItem);
  const bulkDismissPending = useMutation(ACTION_INBOX_API.bulkDismissPending);
  const dedupeAutomations = useMutation(
    api.crm_automations.dedupePendingAutomationRuns,
  );

  const pendingData = useExternalPendingData
    ? externalPendingData
    : queriedPendingData;

  const items = useMemo(
    () => pendingData?.items ?? [],
    [pendingData?.items],
  );
  const historyItems = useMemo(
    () => historyData?.items ?? [],
    [historyData?.items],
  );
  const myRole: WorkspaceRole =
    (viewMode === "history" ? historyData?.myRole : pendingData?.myRole) ??
    pendingData?.myRole ??
    "member";
  const isViewer = myRole === "viewer";
  const isAdmin = myRole === "owner" || myRole === "admin";

  const countsByTab = useMemo(() => {
    if (viewMode === "history") {
      const computed: Record<ActionInboxSourceKind, number> = {
        human_handoff: 0,
        document_approval: 0,
        automation_proposal: 0,
        stage_suggestion: 0,
        trigger_proposal: 0,
        brain_promotion: 0,
      };
      for (const item of historyItems) {
        computed[item.sourceKind] += 1;
      }
      return { total: historyItems.length, byKind: computed };
    }

    const byKind = pendingData?.counts?.byKind;
    const computed: Record<ActionInboxSourceKind, number> = {
      human_handoff: byKind?.human_handoff ?? 0,
      document_approval: byKind?.document_approval ?? 0,
      automation_proposal: byKind?.automation_proposal ?? 0,
      stage_suggestion: byKind?.stage_suggestion ?? 0,
      trigger_proposal: byKind?.trigger_proposal ?? 0,
      brain_promotion: byKind?.brain_promotion ?? 0,
    };
    const total =
      scope === "sales_ops"
        ? computed.human_handoff +
          computed.document_approval +
          computed.automation_proposal +
          computed.stage_suggestion
        : (pendingData?.counts?.total ?? items.length);
    return { total, byKind: computed };
  }, [viewMode, historyItems, pendingData?.counts, scope, items.length]);

  const filteredPendingItems = useMemo(() => {
    if (filter === "all") return items;
    return items.filter((item) => item.sourceKind === filter);
  }, [filter, items]);

  const filteredHistoryItems = useMemo(() => {
    if (filter === "all") return historyItems;
    return historyItems.filter((item) => item.sourceKind === filter);
  }, [filter, historyItems]);

  const selectableVisibleItems = useMemo(
    () =>
      filteredPendingItems.filter(
        (item) => getPermissionHint(myRole, item.requiredRole) === null,
      ),
    [filteredPendingItems, myRole],
  );

  const visibleSelectedItems = useMemo(
    () => selectableVisibleItems.filter((item) => selectedIds.has(item.id)),
    [selectableVisibleItems, selectedIds],
  );

  const allSelectableChecked =
    selectableVisibleItems.length > 0 &&
    visibleSelectedItems.length === selectableVisibleItems.length;

  const brandKit = brandData?.brandKit ?? { companyName: "Your Company" };

  const handleToggleItemSelected = (itemId: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(itemId);
      } else {
        next.delete(itemId);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const item of selectableVisibleItems) {
        next.add(item.id);
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleApprove = async (
    item: ActionInboxItem,
    editedMessage?: string,
  ) => {
    setResolvingId(item.id);
    try {
      await resolveItem({
        workspaceId,
        sourceKind: item.sourceKind,
        sourceId: item.sourceId,
        subItemId: item.subItemId,
        decision: "approved",
        editedMessage,
      });
      setSelectedIds((prev) => {
        if (!prev.has(item.id)) return prev;
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      toast.success(
        item.sourceKind === "human_handoff"
          ? `Claimed "${item.title}".`
          : `Approved "${item.title}".`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not approve item"));
    } finally {
      setResolvingId(null);
    }
  };

  const handleConfirmReject = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setResolvingId(rejectTarget.id);
    try {
      await resolveItem({
        workspaceId,
        sourceKind: rejectTarget.sourceKind,
        sourceId: rejectTarget.sourceId,
        subItemId: rejectTarget.subItemId,
        decision: "rejected",
        rejectionReason: rejectionReason.trim() || undefined,
      });
      setSelectedIds((prev) => {
        if (!prev.has(rejectTarget.id)) return prev;
        const next = new Set(prev);
        next.delete(rejectTarget.id);
        return next;
      });
      toast.success(
        rejectTarget.sourceKind === "human_handoff"
          ? `Returned "${rejectTarget.title}" to AI.`
          : `Rejected "${rejectTarget.title}".`,
      );
      setRejectTarget(null);
      setRejectionReason("");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not reject item"));
    } finally {
      setResolvingId(null);
    }
  };

  const handleConfirmBulkDismiss = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!bulkDismissTargets || bulkDismissTargets.items.length === 0) return;
    const batch = bulkDismissTargets.items.slice(0, 100);
    setBulkBusy(true);
    try {
      const res = await bulkDismissPending({
        workspaceId,
        items: batch.map((item) => ({
          sourceKind: item.sourceKind,
          sourceId: item.sourceId,
          subItemId: item.subItemId,
        })),
        rejectionReason: bulkReason.trim() || undefined,
      });
      setSelectedIds(new Set());
      setBulkDismissTargets(null);
      setBulkReason("");
      if (res.dismissed > 0) {
        toast.success(
          `Dismissed ${res.dismissed} item${res.dismissed === 1 ? "" : "s"}.`,
        );
      } else {
        toast.info("No pending items were dismissed.");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not dismiss items"));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDedupeAutomations = async () => {
    setDeduping(true);
    try {
      const res = await dedupeAutomations({ workspaceId });
      if (res.dismissedDuplicates > 0) {
        toast.success(
          `Cleaned ${res.dismissedDuplicates} duplicate automation proposal${res.dismissedDuplicates === 1 ? "" : "s"}.`,
        );
      } else {
        toast.info("No duplicate pending automation proposals found.");
      }
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not clean duplicate automation proposals"),
      );
    } finally {
      setDeduping(false);
    }
  };

  const isLoading =
    viewMode === "history"
      ? historyData === undefined
      : pendingData === undefined;

  return (
    <>
      <div className="min-w-0 space-y-3">
        {/* Top Controls: View Mode Switcher + Filter Pills */}
        <div className="flex min-w-0 flex-col gap-2">
          {enableHistory && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Approval view mode"
                className="inline-flex rounded-md border bg-muted/40 p-0.5"
              >
                <Button
                  type="button"
                  size="sm"
                  variant={viewMode === "waiting" ? "secondary" : "ghost"}
                  aria-pressed={viewMode === "waiting"}
                  onClick={() => setViewMode("waiting")}
                  className="h-6 cursor-pointer px-2.5 text-xs"
                >
                  Waiting
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={viewMode === "history" ? "secondary" : "ghost"}
                  aria-pressed={viewMode === "history"}
                  onClick={() => setViewMode("history")}
                  className="h-6 cursor-pointer gap-1 px-2.5 text-xs"
                >
                  <History className="size-3" aria-hidden="true" />
                  <span>History</span>
                </Button>
              </div>

              {showBulkActions &&
                viewMode === "waiting" &&
                isAdmin &&
                countsByTab.byKind.automation_proposal > 1 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={deduping || bulkBusy}
                    onClick={() => void handleDedupeAutomations()}
                    className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                  >
                    {deduping ? (
                      <Spinner className="size-3" />
                    ) : (
                      <Sparkles className="size-3" aria-hidden="true" />
                    )}
                    <span>Clean Duplicates</span>
                  </Button>
                )}
            </div>
          )}

          <div
            role="group"
            aria-label={
              viewMode === "history"
                ? "Filter resolved actions"
                : "Filter pending actions"
            }
            className="flex flex-wrap gap-1.5"
          >
            {filterTabs.map((tab) => {
              const count =
                tab.id === "all"
                  ? countsByTab.total
                  : countsByTab.byKind[tab.id];
              const active = filter === tab.id;
              return (
                <Button
                  key={tab.id}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "secondary"}
                  aria-pressed={active}
                  onClick={() => setFilter(tab.id)}
                  className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1 text-[10px] tabular-nums",
                      active
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-background/70 text-muted-foreground",
                    )}
                  >
                    {count}
                  </span>
                </Button>
              );
            })}
          </div>

          {showBulkActions &&
            viewMode === "waiting" &&
            filteredPendingItems.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/25 px-2.5 py-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {!allSelectableChecked && selectableVisibleItems.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isViewer || bulkBusy}
                      onClick={handleSelectAll}
                      className="h-6 cursor-pointer px-2 text-xs"
                    >
                      Select All
                    </Button>
                  )}
                  {visibleSelectedItems.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={bulkBusy}
                      onClick={handleClearSelection}
                      className="h-6 cursor-pointer px-2 text-xs text-muted-foreground"
                    >
                      Clear ({visibleSelectedItems.length})
                    </Button>
                  )}
                  {isViewer && (
                    <span className="text-[11px] text-muted-foreground">
                      Read-only viewer
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {visibleSelectedItems.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isViewer || bulkBusy}
                      onClick={() => {
                        setBulkReason("");
                        setBulkDismissTargets({
                          mode: "selected",
                          items: visibleSelectedItems,
                        });
                      }}
                      className="h-6 cursor-pointer gap-1 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3" aria-hidden="true" />
                      <span>
                        Dismiss Selected ({visibleSelectedItems.length})
                      </span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={
                      isViewer ||
                      bulkBusy ||
                      selectableVisibleItems.length === 0
                    }
                    title={
                      isViewer
                        ? "Read-only viewer"
                        : selectableVisibleItems.length === 0
                          ? "Admin required"
                          : undefined
                    }
                    onClick={() => {
                      setBulkReason("");
                      setBulkDismissTargets({
                        mode: "all",
                        items: selectableVisibleItems,
                      });
                    }}
                    className="h-6 cursor-pointer gap-1 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-3" aria-hidden="true" />
                    <span>Dismiss All</span>
                  </Button>
                </div>
              </div>
            )}
        </div>

        {/* List / Loading / Empty State */}
        {isLoading ? (
          <div className="space-y-3" aria-busy="true">
            <progress
              aria-label={
                viewMode === "history"
                  ? "Loading resolved approvals"
                  : "Loading pending approvals"
              }
              className="sr-only"
            />
            <Skeleton className="h-28 w-full rounded-lg" />
            <Skeleton className="h-28 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        ) : viewMode === "history" ? (
          filteredHistoryItems.length === 0 ? (
            <Empty className="border bg-card/50 py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <History />
                </EmptyMedia>
                <EmptyTitle>No resolved approvals yet</EmptyTitle>
                <EmptyDescription>
                  {filter === "all"
                    ? "Approved and rejected items will appear here for audit and quick PDF review."
                    : "Try selecting All to view resolved approvals from other areas."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="min-w-0 space-y-3">
              {filteredHistoryItems.map((item) => (
                <ActionInboxCard
                  key={`${item.id}:${item.resolvedAt}`}
                  item={item}
                  myRole={myRole}
                  busy={false}
                  onOpenRoute={onOpenRoute}
                  onPreviewDocument={
                    item.document
                      ? (docItem) =>
                          setPreviewDoc(
                            toPreviewDocument(
                              docItem.document!,
                              docItem.createdAt,
                            ),
                          )
                      : undefined
                  }
                  historyMeta={{
                    outcome: item.outcome,
                    resolvedAt: item.resolvedAt,
                    resolvedBy: item.resolvedBy,
                    rejectionReason: item.rejectionReason,
                  }}
                />
              ))}
            </ul>
          )
        ) : filteredPendingItems.length === 0 ? (
          <Empty className="border bg-card/50 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Inbox />
              </EmptyMedia>
              <EmptyTitle>
                {filter === "all" ? "All caught up!" : "Nothing pending here"}
              </EmptyTitle>
              <EmptyDescription>
                {filter === "all"
                  ? "Nothing needs your approval right now. New drafts and proposals will appear here."
                  : "Try selecting All to view pending approvals from other areas."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="min-w-0 space-y-3">
            {filteredPendingItems.map((item) => {
              const selectionHint = getPermissionHint(
                myRole,
                item.requiredRole,
              );
              return (
                <ActionInboxCard
                  key={item.id}
                  item={item}
                  myRole={myRole}
                  busy={resolvingId === item.id || bulkBusy}
                  onOpenRoute={onOpenRoute}
                  onApprove={handleApprove}
                  onRequestReject={(target) => {
                    setRejectionReason("");
                    setRejectTarget(target);
                  }}
                  onPreviewDocument={
                    item.document
                      ? (docItem) =>
                          setPreviewDoc(
                            toPreviewDocument(
                              docItem.document!,
                              docItem.createdAt,
                            ),
                          )
                      : undefined
                  }
                  selectable={showBulkActions}
                  selected={selectedIds.has(item.id)}
                  selectionDisabled={selectionHint !== null}
                  selectionDisabledHint={selectionHint ?? undefined}
                  onSelectedChange={(checked) =>
                    handleToggleItemSelected(item.id, checked)
                  }
                />
              );
            })}
          </ul>
        )}
      </div>

      {/* Single Item Reject AlertDialog */}
      <AlertDialog
        open={rejectTarget !== null}
        onOpenChange={(next) => {
          if (!next && resolvingId === null) {
            setRejectTarget(null);
            setRejectionReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {rejectTarget?.sourceKind === "human_handoff"
                ? "Return this chat to AI?"
                : "Reject this action?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {rejectTarget
                ? rejectTarget.sourceKind === "human_handoff"
                  ? `"${rejectTarget.title}" will be returned to the AI agent to continue handling.`
                  : `"${rejectTarget.title}" will be marked as rejected and will not run or send.`
                : "This action will not run or send."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="action-inbox-reject-reason" className="text-xs">
              Reason{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <Textarea
              id="action-inbox-reject-reason"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Let your team know why this was skipped..."
              maxLength={300}
              rows={2}
              disabled={resolvingId !== null}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resolvingId !== null}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={resolvingId !== null}
              onClick={(e) => void handleConfirmReject(e)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {resolvingId !== null && <Spinner className="mr-1.5 size-3.5" />}
              {rejectTarget?.sourceKind === "human_handoff"
                ? "Return to AI"
                : "Reject"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Dismiss AlertDialog */}
      <AlertDialog
        open={bulkDismissTargets !== null}
        onOpenChange={(next) => {
          if (!next && !bulkBusy) {
            setBulkDismissTargets(null);
            setBulkReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {bulkDismissTargets
                ? `Dismiss ${bulkDismissTargets.items.length} pending item${bulkDismissTargets.items.length === 1 ? "" : "s"}?`
                : "Dismiss pending items?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {bulkDismissTargets
                ? `These ${Math.min(bulkDismissTargets.items.length, 100)} pending item${bulkDismissTargets.items.length === 1 ? "" : "s"} will be marked as rejected and will not run or send.`
                : "Selected items will be marked as rejected."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="action-inbox-bulk-dismiss-reason" className="text-xs">
              Reason{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <Textarea
              id="action-inbox-bulk-dismiss-reason"
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
              placeholder="Optional note for audit history..."
              maxLength={300}
              rows={2}
              disabled={bulkBusy}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={bulkBusy}
              onClick={(e) => void handleConfirmBulkDismiss(e)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {bulkBusy && <Spinner className="mr-1.5 size-3.5" />}
              Confirm Dismiss
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* PDF Document Preview Dialog */}
      <BusinessDocumentPreviewDialog
        open={previewDoc !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewDoc(null);
        }}
        brandKit={brandKit}
        doc={previewDoc}
        workspaceId={workspaceId}
      />
    </>
  );
}
