import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Check,
  ExternalLink,
  Eye,
  HelpCircle,
  History,
  Inbox,
  MoreHorizontal,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { formatDocMoney } from "@/lib/doc-format.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  ACTION_INBOX_API,
  SALES_OPS_FILTER_TABS,
  type ActionInboxFilterTab,
  type ActionInboxHistoryItem,
  type ActionInboxItem,
  type ActionInboxSourceKind,
  type WorkspaceRole,
} from "@/lib/milestone2-api.ts";
import { cn } from "@/lib/utils.ts";

const KIND_META: Record<
  ActionInboxSourceKind,
  { label: string; dotClass: string; textClass: string }
> = {
  human_handoff: {
    label: "Handoff",
    dotClass: "bg-rose-500",
    textClass: "text-rose-600 dark:text-rose-400",
  },
  document_approval: {
    label: "Document",
    dotClass: "bg-sky-500",
    textClass: "text-sky-600 dark:text-sky-400",
  },
  automation_proposal: {
    label: "Automation",
    dotClass: "bg-violet-500",
    textClass: "text-violet-600 dark:text-violet-400",
  },
  stage_suggestion: {
    label: "Pipeline",
    dotClass: "bg-amber-500",
    textClass: "text-amber-600 dark:text-amber-400",
  },
  trigger_proposal: {
    label: "Trigger",
    dotClass: "bg-emerald-500",
    textClass: "text-emerald-600 dark:text-emerald-400",
  },
  brain_promotion: {
    label: "Brain",
    dotClass: "bg-indigo-500",
    textClass: "text-indigo-600 dark:text-indigo-400",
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
    badgeClass: "border-border bg-muted/60 text-muted-foreground",
  },
  failed: {
    label: "Failed",
    badgeClass: "border-destructive/40 bg-destructive/10 text-destructive",
  },
};

function normText(value?: string | null): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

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

function cleanApprovalTitle(item: ActionInboxItem): string {
  const raw = item.title.trim();
  if (item.sourceKind === "human_handoff") {
    const stripped = raw.replace(/^(human\s+)?handoff\s*[:—-]\s*/i, "").trim();
    if (stripped.length > 0) return stripped;
  }
  return raw;
}

function getCompactSubtitle(item: ActionInboxItem): string {
  const titleNorm = normText(cleanApprovalTitle(item));
  if (item.document) {
    const amount = formatDocMoney(item.document.total, item.document.currency);
    const customer = item.customerName?.trim();
    if (customer && !titleNorm.includes(normText(customer))) {
      return `${amount} · ${customer}`;
    }
    return amount;
  }
  if (item.sourceKind === "human_handoff") {
    const reason = item.escalationReason?.trim();
    if (reason) return reason;
  }
  return item.summary.trim();
}

function getUniqueFacts(
  item: ActionInboxItem,
  historyMeta?: {
    outcome: ActionInboxHistoryItem["outcome"];
    resolvedAt: number;
    resolvedBy?: string;
    rejectionReason?: string;
  },
): Array<{ label: string; value: string }> {
  const facts: Array<{ label: string; value: string }> = [];
  const titleNorm = normText(cleanApprovalTitle(item));

  if (item.document) {
    facts.push({
      label: "Amount",
      value: formatDocMoney(item.document.total, item.document.currency),
    });
    if (item.document.docNumber) {
      facts.push({
        label: "Doc #",
        value: item.document.docNumber,
      });
    }
  }

  const customer = item.customerName?.trim();
  if (customer && !titleNorm.includes(normText(customer))) {
    facts.push({ label: "Customer", value: customer });
  }

  const preparedBy = item.requestedBy?.trim();
  if (preparedBy) {
    facts.push({ label: "Prepared by", value: preparedBy });
  }

  const reviewedBy = historyMeta?.resolvedBy?.trim();
  if (reviewedBy) {
    facts.push({ label: "Reviewed by", value: reviewedBy });
  }

  return facts;
}

function getDeduplicatedDetails(item: ActionInboxItem): {
  summaryText: string | null;
  escalationReason: string | null;
  handoffSummary: string | null;
  handoffSteps: string[];
  draftText: string | null;
} {
  const rawSummary = item.summary.trim();
  const isHandoff = item.sourceKind === "human_handoff";
  const reason = isHandoff ? item.escalationReason?.trim() || null : null;
  const handoffSummaryRaw = isHandoff
    ? item.handoffSummary?.trim() || null
    : null;

  // Show escalation reason once (never duplicate identical summary text)
  const summaryDuplicatesReason =
    Boolean(reason) && normText(rawSummary) === normText(reason);
  const summaryText =
    rawSummary.length > 0 && !summaryDuplicatesReason ? rawSummary : null;

  const handoffSummary =
    handoffSummaryRaw &&
    normText(handoffSummaryRaw) !== normText(reason) &&
    normText(handoffSummaryRaw) !== normText(summaryText)
      ? handoffSummaryRaw
      : null;

  const seenSteps = new Set<string>();
  const handoffSteps = isHandoff
    ? (item.handoffStepsTaken ?? [])
        .map((s) => s.trim())
        .filter((s) => {
          if (!s) return false;
          const k = normText(s);
          if (seenSteps.has(k)) return false;
          seenSteps.add(k);
          return true;
        })
    : [];

  const rawDraft = (item.previewText ?? item.editableDraft ?? "").trim();
  const draftDuplicatesAll =
    rawDraft.length > 0 &&
    (normText(rawDraft) === normText(summaryText) ||
      normText(rawDraft) === normText(reason) ||
      normText(rawDraft) === normText(handoffSummary));
  const draftText = rawDraft.length > 0 && !draftDuplicatesAll ? rawDraft : null;

  return {
    summaryText,
    escalationReason: reason,
    handoffSummary,
    handoffSteps,
    draftText,
  };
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

function getOutcomeBadge(
  item: ActionInboxItem,
  outcome: ActionInboxHistoryItem["outcome"],
) {
  if (item.sourceKind === "human_handoff") {
    if (outcome === "approved") {
      return { ...OUTCOME_META.approved, label: "Claimed" };
    }
    if (outcome === "rejected") {
      return { ...OUTCOME_META.rejected, label: "Returned to AI" };
    }
  }
  return OUTCOME_META[outcome];
}

export default function ApprovalsTwoColumn({
  workspaceId,
  onOpenRoute,
}: {
  workspaceId: Id<"workspaces">;
  onOpenRoute: (route: string) => void;
}) {
  const [viewMode, setViewMode] = useState<"waiting" | "history">("waiting");
  const [filter, setFilter] = useState<ActionInboxFilterTab>("all");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [draftInput, setDraftInput] = useState("");
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ActionInboxItem | null>(
    null,
  );
  const [rejectionReason, setRejectionReason] = useState("");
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
  const [menuOpen, setMenuOpen] = useState(false);
  const pendingMenuTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pendingMenuTimerRef.current !== null) {
        window.clearTimeout(pendingMenuTimerRef.current);
      }
    };
  }, []);

  const scheduleAfterMenuClose = (fn: () => void) => {
    setMenuOpen(false);
    if (pendingMenuTimerRef.current !== null) {
      window.clearTimeout(pendingMenuTimerRef.current);
    }
    pendingMenuTimerRef.current = window.setTimeout(() => {
      pendingMenuTimerRef.current = null;
      fn();
    }, 0);
  };

  const pendingData = useQuery(ACTION_INBOX_API.listPending, {
    workspaceId,
    scope: "sales_ops",
  });
  const historyData = useQuery(
    ACTION_INBOX_API.listResolvedHistory,
    viewMode === "history" ? { workspaceId, scope: "sales_ops" } : "skip",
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

  const pendingItems = useMemo(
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
  const brandKit = brandData?.brandKit ?? { companyName: "Your Company" };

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
      computed.human_handoff +
      computed.document_approval +
      computed.automation_proposal +
      computed.stage_suggestion;
    return { total, byKind: computed };
  }, [viewMode, historyItems, pendingData?.counts]);

  const visibleEntries = useMemo(() => {
    if (viewMode === "history") {
      const filtered =
        filter === "all"
          ? historyItems
          : historyItems.filter((item) => item.sourceKind === filter);
      return filtered.map((item) => ({
        key: `${item.id}:${item.resolvedAt}`,
        item,
        historyMeta: {
          outcome: item.outcome,
          resolvedAt: item.resolvedAt,
          resolvedBy: item.resolvedBy,
          rejectionReason: item.rejectionReason,
        },
      }));
    }
    const filtered =
      filter === "all"
        ? pendingItems
        : pendingItems.filter((item) => item.sourceKind === filter);
    return filtered.map((item) => ({
      key: item.id,
      item,
      historyMeta: undefined,
    }));
  }, [viewMode, filter, historyItems, pendingItems]);

  // Auto-select first visible item so the right stage is immediately useful
  const activeEntry = useMemo(() => {
    if (visibleEntries.length === 0) return null;
    if (selectedKey) {
      const found = visibleEntries.find((e) => e.key === selectedKey);
      if (found) return found;
    }
    return visibleEntries[0] ?? null;
  }, [visibleEntries, selectedKey]);

  const selectableVisibleItems = useMemo(
    () =>
      viewMode === "waiting"
        ? visibleEntries
            .map((e) => e.item)
            .filter((item) => getPermissionHint(myRole, item.requiredRole) === null)
        : [],
    [viewMode, visibleEntries, myRole],
  );

  const visibleSelectedItems = useMemo(
    () => selectableVisibleItems.filter((item) => selectedIds.has(item.id)),
    [selectableVisibleItems, selectedIds],
  );

  const allSelectableChecked =
    selectableVisibleItems.length > 0 &&
    visibleSelectedItems.length === selectableVisibleItems.length;

  const isLoading =
    viewMode === "history"
      ? historyData === undefined
      : pendingData === undefined;

  const handleToggleItemSelected = (itemId: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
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
      setEditingItemId(null);
      toast.success(
        item.sourceKind === "human_handoff"
          ? `Claimed "${cleanApprovalTitle(item)}".`
          : `Approved "${cleanApprovalTitle(item)}".`,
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
          ? `Returned "${cleanApprovalTitle(rejectTarget)}" to AI.`
          : `Rejected "${cleanApprovalTitle(rejectTarget)}".`,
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
      setSelectionMode(false);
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

  const canShowPowerMenu =
    viewMode === "waiting" &&
    !isViewer &&
    (selectableVisibleItems.length > 0 ||
      (isAdmin && countsByTab.byKind.automation_proposal > 1));

  return (
    <div className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
        {/* Left Shaded Rail */}
        <aside className="flex max-h-[45%] min-h-0 shrink-0 flex-col gap-3 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[480px]:border-r @[480px]:border-b-0 @[680px]:w-[336px] @[880px]:w-[352px]">
          {/* Card #1: Approvals Summary + Waiting/History + ⋯ Power Menu */}
          <div className="space-y-2.5 rounded-xl border border-border/80 bg-sidebar-accent p-3 shadow-[inset_2.5px_0_0_var(--primary)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    countsByTab.total > 0 && viewMode === "waiting"
                      ? "bg-amber-400"
                      : "bg-emerald-500",
                  )}
                />
                <div className="min-w-0">
                  <h2 className="truncate text-xs font-semibold text-sidebar-accent-foreground">
                    Approvals
                  </h2>
                  <p className="truncate text-[10px] text-muted-foreground tabular-nums">
                    {isLoading
                      ? "Loading…"
                      : viewMode === "waiting"
                        ? countsByTab.total === 0
                          ? "All caught up"
                          : `${countsByTab.total} waiting review`
                        : `${countsByTab.total} resolved`}
                  </p>
                </div>
              </div>

              {canShowPowerMenu && (
                <DropdownMenu
                  modal={false}
                  open={menuOpen}
                  onOpenChange={setMenuOpen}
                >
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Approval queue actions"
                      className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
                    >
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52 bg-card">
                    <DropdownMenuItem
                      className="cursor-pointer text-xs"
                      onSelect={() => {
                        setMenuOpen(false);
                        setSelectionMode((prev) => {
                          if (prev) setSelectedIds(new Set());
                          return !prev;
                        });
                      }}
                    >
                      <Check className="mr-2 size-3.5" />
                      <span>
                        {selectionMode ? "Exit selection" : "Select multiple"}
                      </span>
                    </DropdownMenuItem>
                    {isAdmin && countsByTab.byKind.automation_proposal > 1 && (
                      <DropdownMenuItem
                        disabled={deduping || bulkBusy}
                        className="cursor-pointer text-xs"
                        onSelect={() => {
                          setMenuOpen(false);
                          void handleDedupeAutomations();
                        }}
                      >
                        <Sparkles className="mr-2 size-3.5 text-primary" />
                        <span>Clean duplicate proposals</span>
                      </DropdownMenuItem>
                    )}
                    {selectableVisibleItems.length > 0 && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          disabled={bulkBusy}
                          className="cursor-pointer text-xs"
                          onSelect={() => {
                            scheduleAfterMenuClose(() => {
                              setBulkReason("");
                              setBulkDismissTargets({
                                mode: "all",
                                items: selectableVisibleItems,
                              });
                            });
                          }}
                        >
                          <Trash2 className="mr-2 size-3.5" />
                          <span>
                            Dismiss all ({selectableVisibleItems.length})
                          </span>
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            <div
              role="group"
              aria-label="Approval view mode"
              className="grid grid-cols-2 gap-1 rounded-lg bg-foreground/[0.05] p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === "waiting"}
                onClick={() => {
                  setViewMode("waiting");
                  setSelectedKey(null);
                  setEditingItemId(null);
                }}
                className={cn(
                  "h-6 cursor-pointer rounded-md text-[11px] transition-colors",
                  viewMode === "waiting"
                    ? "bg-background font-semibold text-foreground shadow-2xs"
                    : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                Waiting
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "history"}
                onClick={() => {
                  setViewMode("history");
                  setSelectionMode(false);
                  setSelectedIds(new Set());
                  setSelectedKey(null);
                  setEditingItemId(null);
                }}
                className={cn(
                  "inline-flex h-6 cursor-pointer items-center justify-center gap-1 rounded-md text-[11px] transition-colors",
                  viewMode === "history"
                    ? "bg-background font-semibold text-foreground shadow-2xs"
                    : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                <History className="size-3" />
                History
              </button>
            </div>
          </div>

          {/* Divider right below Card #1 */}
          <div className="space-y-2.5 border-t border-border/60 pt-2.5">
            {/* Calm Filter Pills */}
            <div
              role="group"
              aria-label={
                viewMode === "history"
                  ? "Filter resolved actions"
                  : "Filter pending actions"
              }
              className="flex flex-wrap gap-1"
            >
              {SALES_OPS_FILTER_TABS.map((tab) => {
                const count =
                  tab.id === "all"
                    ? countsByTab.total
                    : countsByTab.byKind[tab.id];
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setFilter(tab.id);
                      setEditingItemId(null);
                    }}
                    className={cn(
                      "inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] transition-colors",
                      active
                        ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                        : "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                    )}
                  >
                    <span>{tab.label}</span>
                    <span className="text-[10px] opacity-75 tabular-nums">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Bulk Selection Bar (only shown when user opens it from ⋯) */}
            {selectionMode && viewMode === "waiting" && (
              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-border/70 bg-background px-2 py-1.5 text-[11px]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={bulkBusy || selectableVisibleItems.length === 0}
                    onClick={() => {
                      if (allSelectableChecked) {
                        setSelectedIds(new Set());
                      } else {
                        setSelectedIds(
                          new Set(selectableVisibleItems.map((i) => i.id)),
                        );
                      }
                    }}
                    className="cursor-pointer rounded px-1.5 py-0.5 font-medium text-foreground hover:bg-foreground/5 disabled:opacity-50"
                  >
                    {allSelectableChecked ? "Clear all" : "Select all"}
                  </button>
                  {visibleSelectedItems.length > 0 && (
                    <span className="text-muted-foreground tabular-nums">
                      {visibleSelectedItems.length} picked
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {visibleSelectedItems.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={bulkBusy}
                      onClick={() => {
                        setBulkReason("");
                        setBulkDismissTargets({
                          mode: "selected",
                          items: visibleSelectedItems,
                        });
                      }}
                      className="h-6 cursor-pointer gap-1 px-2 text-[10px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3" />
                      Dismiss
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectionMode(false);
                      setSelectedIds(new Set());
                    }}
                    className="cursor-pointer rounded px-1.5 py-0.5 text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}

            {/* Simple Zero-Duplication Queue Cards */}
            {isLoading ? (
              <div className="space-y-2" aria-busy="true">
                <Skeleton className="h-[68px] w-full rounded-xl" />
                <Skeleton className="h-[68px] w-full rounded-xl" />
                <Skeleton className="h-[68px] w-full rounded-xl" />
              </div>
            ) : visibleEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/70 px-3 py-8 text-center text-muted-foreground">
                {viewMode === "history" ? (
                  <History className="size-5 opacity-40" />
                ) : (
                  <Inbox className="size-5 opacity-40" />
                )}
                <p className="text-xs font-medium text-foreground">
                  {viewMode === "history"
                    ? "No history yet"
                    : filter === "all"
                      ? "All caught up"
                      : "Nothing waiting here"}
                </p>
                <p className="text-[11px] leading-snug">
                  {filter === "all"
                    ? viewMode === "history"
                      ? "Past decisions will show up here."
                      : "New items needing review appear here."
                    : "Switch to All to see other items."}
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5 pb-2">
                {visibleEntries.map((entry) => {
                  const { item, historyMeta, key } = entry;
                  const active = activeEntry?.key === key;
                  const meta = KIND_META[item.sourceKind];
                  const title = cleanApprovalTitle(item);
                  const subtitle = getCompactSubtitle(item);
                  const outcome = historyMeta
                    ? getOutcomeBadge(item, historyMeta.outcome)
                    : null;
                  const selectionDisabled =
                    getPermissionHint(myRole, item.requiredRole) !== null;

                  return (
                    <li key={key}>
                      <div
                        role="button"
                        tabIndex={0}
                        aria-current={active ? "true" : undefined}
                        onClick={() => {
                          setSelectedKey(key);
                          setEditingItemId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedKey(key);
                            setEditingItemId(null);
                          }
                        }}
                        className={cn(
                          "flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          active
                            ? "border-border/80 bg-sidebar-accent shadow-[inset_2.5px_0_0_var(--primary)]"
                            : "border-border/70 bg-background hover:border-border hover:bg-foreground/[0.02]",
                        )}
                      >
                        {selectionMode && viewMode === "waiting" && (
                          <div
                            className="shrink-0 pt-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Checkbox
                              checked={selectedIds.has(item.id)}
                              disabled={bulkBusy || selectionDisabled}
                              aria-label={`Select ${title}`}
                              onCheckedChange={(checked) =>
                                handleToggleItemSelected(
                                  item.id,
                                  checked === true,
                                )
                              }
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <span
                                className={cn(
                                  "size-1.5 shrink-0 rounded-full",
                                  meta.dotClass,
                                )}
                              />
                              <span className="truncate text-[10px] font-medium text-muted-foreground">
                                {meta.label}
                              </span>
                              {outcome && (
                                <span
                                  className={cn(
                                    "rounded px-1 py-0 text-[9px] font-medium",
                                    outcome.badgeClass,
                                  )}
                                >
                                  {outcome.label}
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                              {formatRelativeTime(
                                historyMeta
                                  ? historyMeta.resolvedAt
                                  : item.createdAt,
                              )}
                            </span>
                          </div>
                          <p className="truncate text-xs font-semibold text-foreground">
                            {title}
                          </p>
                          {subtitle && (
                            <p className="truncate text-[11px] text-muted-foreground">
                              {subtitle}
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Right Calm Reading & Decision Stage */}
        <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {isLoading ? (
            <div className="mx-auto max-w-2xl space-y-4">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-32 w-full rounded-xl" />
            </div>
          ) : !activeEntry ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 text-center text-muted-foreground">
              <div className="flex size-10 items-center justify-center rounded-xl border border-border/70 bg-muted/30">
                {viewMode === "history" ? (
                  <History className="size-5 opacity-60" />
                ) : (
                  <Inbox className="size-5 opacity-60" />
                )}
              </div>
              <p className="text-sm font-semibold text-foreground">
                {viewMode === "history"
                  ? "No resolved approvals yet"
                  : "All caught up"}
              </p>
              <p className="max-w-xs text-xs leading-relaxed">
                {viewMode === "history"
                  ? "Approved and rejected items will appear here for reference and quick PDF checks."
                  : "Nothing needs your approval right now. Drafts, handoffs, and pipeline suggestions will show up here automatically."}
              </p>
            </div>
          ) : (() => {
            const { item, historyMeta } = activeEntry;
            const isHistory = historyMeta !== undefined;
            const isHandoff = item.sourceKind === "human_handoff";
            const meta = KIND_META[item.sourceKind];
            const title = cleanApprovalTitle(item);
            const outcomeMeta = historyMeta
              ? getOutcomeBadge(item, historyMeta.outcome)
              : null;
            const facts = getUniqueFacts(item, historyMeta);
            const details = getDeduplicatedDetails(item);
            const permissionHint = isHistory
              ? null
              : getPermissionHint(myRole, item.requiredRole);
            const busy = resolvingId === item.id || bulkBusy;
            const actionsDisabled = busy || permissionHint !== null;
            const canEditDraft =
              !isHistory && typeof item.editableDraft === "string";
            const isEditing = editingItemId === item.id;
            const approveLabel = isHandoff ? "Claim Chat" : "Approve";
            const rejectLabel = isHandoff ? "Return to AI" : "Reject";
            const initialDraft = item.editableDraft ?? item.previewText ?? "";

            return (
              <div className="mx-auto max-w-2xl space-y-5">
                {/* Single Clean Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span
                          className={cn(
                            "size-2 rounded-full",
                            meta.dotClass,
                          )}
                        />
                        <span className={meta.textClass}>{meta.label}</span>
                      </span>
                      {outcomeMeta && (
                        <Badge
                          variant="outline"
                          className={cn("h-5 px-2 text-[11px]", outcomeMeta.badgeClass)}
                        >
                          {outcomeMeta.label}
                        </Badge>
                      )}
                      <span className="text-muted-foreground tabular-nums">
                        {formatRelativeTime(
                          historyMeta ? historyMeta.resolvedAt : item.createdAt,
                        )}
                      </span>
                    </div>
                    <h1 className="break-words text-lg font-semibold leading-snug text-foreground [overflow-wrap:anywhere]">
                      {title}
                    </h1>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenRoute(item.deepLinkRoute)}
                    className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
                  >
                    <span>Open</span>
                    <ExternalLink className="size-3" />
                  </button>
                </div>

                {/* Facts Written Once */}
                {facts.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {facts.map((fact) => (
                      <div
                        key={fact.label}
                        className="rounded-lg border border-border/70 bg-muted/20 px-3 py-1.5"
                      >
                        <p className="text-[10px] text-muted-foreground">
                          {fact.label}
                        </p>
                        <p className="text-xs font-semibold text-foreground tabular-nums">
                          {fact.value}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Summary (only if not duplicated by escalation reason) */}
                {details.summaryText && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Summary
                    </p>
                    <p className="break-words text-sm leading-relaxed text-foreground/95 [overflow-wrap:anywhere]">
                      {details.summaryText}
                    </p>
                  </div>
                )}

                {/* Escalation Notes (Handoffs only — each fact once) */}
                {isHandoff &&
                  (details.escalationReason ||
                    details.handoffSummary ||
                    details.handoffSteps.length > 0) && (
                    <div className="space-y-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.06] p-3.5">
                      <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                        Why AI handed this off
                      </p>
                      {details.escalationReason && (
                        <p className="break-words text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                          {details.escalationReason}
                        </p>
                      )}
                      {details.handoffSummary && (
                        <p className="break-words text-xs leading-relaxed text-foreground/85 [overflow-wrap:anywhere]">
                          {details.handoffSummary}
                        </p>
                      )}
                      {details.handoffSteps.length > 0 && (
                        <div className="space-y-1 pt-1">
                          <p className="text-[11px] font-medium text-muted-foreground">
                            Steps AI tried
                          </p>
                          <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                            {details.handoffSteps.map((step, idx) => (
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

                {/* History Rejection Reason */}
                {historyMeta?.rejectionReason && (
                  <div className="rounded-xl border border-border/70 bg-muted/20 p-3 text-xs">
                    <span className="font-medium text-muted-foreground">
                      Note:{" "}
                    </span>
                    <span className="text-foreground/90">
                      {historyMeta.rejectionReason}
                    </span>
                  </div>
                )}

                {/* Draft / Message (visible immediately — no click to reveal) */}
                {!isEditing && details.draftText && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      {isHandoff ? "Latest note" : "Draft message"}
                    </p>
                    <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground/90 [overflow-wrap:anywhere]">
                      {details.draftText}
                    </div>
                  </div>
                )}

                {/* Inline Edit Draft Mode */}
                {isEditing && !isHistory && (
                  <div className="space-y-2 rounded-xl border border-border bg-muted/25 p-3.5">
                    <Label
                      htmlFor={`approval-edit-${item.id}`}
                      className="text-xs font-medium"
                    >
                      Edit draft before approving
                    </Label>
                    <Textarea
                      id={`approval-edit-${item.id}`}
                      value={draftInput}
                      onChange={(e) => setDraftInput(e.target.value)}
                      rows={5}
                      disabled={busy}
                      className="bg-background text-sm"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setEditingItemId(null)}
                        className="h-8 cursor-pointer px-3 text-xs"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={actionsDisabled || draftInput.trim().length === 0}
                        onClick={() =>
                          void handleApprove(item, draftInput.trim())
                        }
                        className="h-8 cursor-pointer gap-1.5 px-3 text-xs"
                      >
                        {busy ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <Check className="size-3.5" />
                        )}
                        Save &amp; Approve
                      </Button>
                    </div>
                  </div>
                )}

                {/* Why am I seeing this? */}
                {item.origin && (
                  <div className="space-y-1.5 rounded-xl border border-border/60 bg-muted/15 px-3.5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <HelpCircle className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="text-[11px] font-semibold text-foreground/90">
                          Why am I seeing this
                        </span>
                        <span className="truncate text-[11px] text-muted-foreground">
                          · {item.origin.ruleName ?? item.origin.sourceLabel}
                        </span>
                      </div>
                      {item.origin.settingsRoute && item.origin.settingsLabel && (
                        <button
                          type="button"
                          onClick={() => onOpenRoute(item.origin!.settingsRoute!)}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                        >
                          <span>{item.origin.settingsLabel}</span>
                          <ExternalLink className="size-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {item.origin.explanation}
                    </p>
                    {item.origin.matchedKeywords &&
                      item.origin.matchedKeywords.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[10px] text-muted-foreground">
                            Matched:
                          </span>
                          {item.origin.matchedKeywords.map((kw) => (
                            <Badge
                              key={kw}
                              variant="secondary"
                              className="h-4 px-1.5 text-[10px] font-normal"
                            >
                              {kw}
                            </Badge>
                          ))}
                        </div>
                      )}
                  </div>
                )}

                {/* Single Calm Decision Row */}
                {(!isHistory || item.document) && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border/60 pt-4">
                    {isHistory ? (
                      <span className="text-xs text-muted-foreground">
                        {item.document?.docNumber ?? "Resolved"}
                      </span>
                    ) : permissionHint ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                        <ShieldAlert className="size-3.5" />
                        {permissionHint}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {item.requiredRole === "admin"
                          ? "Admin approval needed"
                          : "Ready for your review"}
                      </span>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {item.document && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setPreviewDoc(
                              toPreviewDocument(item.document!, item.createdAt),
                            )
                          }
                          className="h-8 cursor-pointer gap-1.5 px-3 text-xs"
                        >
                          <Eye className="size-3.5" />
                          Preview PDF
                        </Button>
                      )}
                      {canEditDraft && !isEditing && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={actionsDisabled}
                          title={permissionHint ?? undefined}
                          onClick={() => {
                            setDraftInput(initialDraft);
                            setEditingItemId(item.id);
                          }}
                          className="h-8 cursor-pointer gap-1.5 px-3 text-xs"
                        >
                          <Pencil className="size-3.5" />
                          Edit &amp; Approve
                        </Button>
                      )}
                      {!isHistory && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={actionsDisabled}
                          title={permissionHint ?? undefined}
                          onClick={() => {
                            setRejectionReason("");
                            setRejectTarget(item);
                          }}
                          className="h-8 cursor-pointer gap-1.5 px-3 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <X className="size-3.5" />
                          {rejectLabel}
                        </Button>
                      )}
                      {!isHistory && !isEditing && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={actionsDisabled}
                          title={permissionHint ?? undefined}
                          onClick={() => void handleApprove(item)}
                          className="h-8 cursor-pointer gap-1.5 px-3.5 text-xs font-medium"
                        >
                          {busy ? (
                            <Spinner className="size-3.5" />
                          ) : (
                            <Check className="size-3.5" />
                          )}
                          {approveLabel}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </main>
      </div>

      {/* Single Item Reject Confirmation */}
      <AlertDialog
        open={rejectTarget !== null}
        onOpenChange={(next) => {
          if (!next && resolvingId === null) {
            setRejectTarget(null);
            setRejectionReason("");
          }
        }}
      >
        <AlertDialogContent className="bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {rejectTarget?.sourceKind === "human_handoff"
                ? "Return this chat to AI?"
                : "Reject this action?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {rejectTarget
                ? rejectTarget.sourceKind === "human_handoff"
                  ? `"${cleanApprovalTitle(rejectTarget)}" will go back to the AI agent to continue handling.`
                  : `"${cleanApprovalTitle(rejectTarget)}" will be marked as rejected and will not run or send.`
                : "This action will not run or send."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="approvals-reject-reason" className="text-xs">
              Reason{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <Textarea
              id="approvals-reject-reason"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Optional note for your team..."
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

      {/* Bulk Dismiss Confirmation */}
      <AlertDialog
        open={bulkDismissTargets !== null}
        onOpenChange={(next) => {
          if (!next && !bulkBusy) {
            setBulkDismissTargets(null);
            setBulkReason("");
          }
        }}
      >
        <AlertDialogContent className="bg-card">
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
            <Label htmlFor="approvals-bulk-reason" className="text-xs">
              Reason{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <Textarea
              id="approvals-bulk-reason"
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
              placeholder="Optional note for history..."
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

      {/* PDF Preview */}
      <BusinessDocumentPreviewDialog
        open={previewDoc !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewDoc(null);
        }}
        brandKit={brandKit}
        doc={previewDoc}
        workspaceId={workspaceId}
      />
    </div>
  );
}
