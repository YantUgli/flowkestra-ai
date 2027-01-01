import { useState } from "react";
import { useMutation } from "convex/react";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Eye,
  Lock,
  Quote,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  COMPANY_SCOPE_OPTIONS,
  formatConfidenceLabel,
  formatShortDate,
  getAccessScopeLabel,
  getMemoryKindLabel,
  type AgentProposedRow,
  type CompanyScopeOption,
  type PromotionRow,
} from "./memory-console-types.ts";

function ConflictPreviewGrid({
  currentText,
  proposedText,
}: {
  currentText: string;
  proposedText: string;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-lg border border-border/70 bg-muted/35 p-2.5">
        <p className="text-[10px] font-semibold tracking-wide text-muted-foreground">
          Current Active Truth
        </p>
        <p className="pt-1 text-xs leading-relaxed text-foreground/90">{currentText}</p>
      </div>
      <div className="rounded-lg border border-primary/30 bg-primary/5 p-2.5">
        <p className="text-[10px] font-semibold tracking-wide text-primary">
          Proposed Update
        </p>
        <p className="pt-1 text-xs leading-relaxed text-foreground">{proposedText}</p>
      </div>
    </div>
  );
}

function normalizeScopeOverride(scope?: string): CompanyScopeOption {
  if (scope === "team" || scope === "restricted" || scope === "org") return scope;
  return "org";
}

export default function MemoryReviewPanel({
  pendingPromotions,
  agentProposed,
  isAdmin,
}: {
  pendingPromotions: PromotionRow[];
  agentProposed: AgentProposedRow[];
  isAdmin: boolean;
}) {
  const reviewPromotion = useMutation(api.projects.reviewPromotion);
  const reviewAgentMemory = useMutation(api.knowledge.reviewAgentMemory);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewReqId, setPreviewReqId] = useState<Id<"companyPromotionRequests"> | null>(
    null,
  );
  const [replaceConflict, setReplaceConflict] = useState(true);
  const [scopeOverride, setScopeOverride] = useState<CompanyScopeOption>("org");

  const activeSelectedIds = selectedIds.filter((id) =>
    pendingPromotions.some((p) => p._id === id),
  );
  const allSelected =
    pendingPromotions.length > 0 && activeSelectedIds.length === pendingPromotions.length;
  const previewReq = pendingPromotions.find((p) => p._id === previewReqId) ?? null;
  const totalWaiting = pendingPromotions.length + agentProposed.length;

  const openPreview = (req: PromotionRow) => {
    setReplaceConflict(Boolean(req.conflictStatement));
    setScopeOverride(normalizeScopeOverride(req.accessScope));
    setPreviewReqId(req._id);
  };

  const toggleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
    );
  };

  const toggleSelectAll = (checked: boolean) => {
    setSelectedIds(checked ? pendingPromotions.map((p) => p._id) : []);
  };

  const handleBatchReview = async (decision: "approved" | "rejected") => {
    if (activeSelectedIds.length === 0) return;
    setBatchBusy(true);
    try {
      await Promise.all(
        activeSelectedIds.map((id) => {
          const item = pendingPromotions.find((p) => p._id === id);
          return reviewPromotion({
            requestId: id as Id<"companyPromotionRequests">,
            decision,
            replaceConflict:
              decision === "approved" && Boolean(item?.conflictStatement) ? true : undefined,
          });
        }),
      );
      toast.success(
        decision === "approved"
          ? `Approved ${activeSelectedIds.length} ${activeSelectedIds.length === 1 ? "item" : "items"} into Company Memory.`
          : `Rejected ${activeSelectedIds.length} ${activeSelectedIds.length === 1 ? "request" : "requests"}.`,
      );
      setSelectedIds([]);
    } catch (error) {
      toast.error(
        getErrorMessage(
          error,
          `Could not ${decision === "approved" ? "approve" : "reject"} selected items`,
        ),
      );
    } finally {
      setBatchBusy(false);
    }
  };

  const runPromotion = async (
    req: PromotionRow,
    decision: "approved" | "rejected",
    opts?: { replace?: boolean; scope?: CompanyScopeOption; closePreview?: boolean },
  ) => {
    setBusyId(req._id);
    try {
      await reviewPromotion({
        requestId: req._id,
        decision,
        replaceConflict: decision === "approved" ? opts?.replace : undefined,
        accessScopeOverride: decision === "approved" ? opts?.scope : undefined,
      });
      if (opts?.closePreview) setPreviewReqId(null);
      toast.success(
        decision === "approved"
          ? opts?.replace
            ? "Approved and replaced the older rule."
            : "Approved into Company Memory."
          : "Proposal rejected.",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update proposal"));
    } finally {
      setBusyId(null);
    }
  };

  const runAgentReview = async (
    note: AgentProposedRow,
    decision: "approved" | "rejected",
  ) => {
    setBusyId(note._id);
    try {
      await reviewAgentMemory({ memoryId: note._id, decision });
      toast.success(
        decision === "approved"
          ? `Approved note for ${note.agentName}.`
          : "Rejected uncertain note.",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not review agent note"));
    } finally {
      setBusyId(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="rounded-xl border border-border/70 bg-muted/20 px-4 py-6 text-center">
        <Lock className="mx-auto size-5 text-muted-foreground" />
        <p className="pt-2 text-sm font-medium">Admin approval required</p>
        <p className="pt-1 text-xs text-muted-foreground">
          {totalWaiting > 0
            ? `${totalWaiting} ${totalWaiting === 1 ? "item is" : "items are"} waiting for an admin or owner to review.`
            : "Proposals from internal projects and uncertain agent notes appear here for admins to review."}
        </p>
      </div>
    );
  }

  if (totalWaiting === 0) {
    return (
      <Empty className="border border-dashed border-border/70">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CheckCircle2 />
          </EmptyMedia>
          <EmptyTitle>All caught up</EmptyTitle>
          <EmptyDescription>
            Nothing is waiting for review right now. New proposals and uncertain agent notes will show up here.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="space-y-6">
      {pendingPromotions.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
              <Checkbox
                checked={allSelected}
                onCheckedChange={(checked) => toggleSelectAll(Boolean(checked))}
                aria-label="Select all waiting proposals"
              />
              <span>
                From Internal Projects ({pendingPromotions.length})
                {activeSelectedIds.length > 0
                  ? ` · ${activeSelectedIds.length} selected`
                  : ""}
              </span>
            </label>

            {activeSelectedIds.length > 0 && (
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="default"
                  disabled={batchBusy}
                  className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                  onClick={() => void handleBatchReview("approved")}
                >
                  <Check className="size-3" /> Approve Selected ({activeSelectedIds.length})
                </Button>
                <ConfirmDeleteButton
                  size="sm"
                  variant="outline"
                  disabled={batchBusy}
                  title={`Reject ${activeSelectedIds.length} pending ${activeSelectedIds.length === 1 ? "request" : "requests"}?`}
                  description="Rejected items will not be added to Company Memory. This cannot be undone."
                  confirmLabel="Reject Selected"
                  className="h-7 cursor-pointer gap-1 border-destructive/40 px-2.5 text-xs text-destructive hover:bg-destructive/10"
                  onConfirm={() => handleBatchReview("rejected")}
                >
                  <X className="size-3" /> Reject ({activeSelectedIds.length})
                </ConfirmDeleteButton>
              </div>
            )}
          </div>

          <ul className="space-y-2.5">
            {pendingPromotions.map((req) => {
              const checked = activeSelectedIds.includes(req._id);
              const isBusy = batchBusy || busyId === req._id;
              const confidenceLabel = formatConfidenceLabel(req.confidence);
              const hasConflict = Boolean(req.conflictStatement);
              const startLabel = formatShortDate(req.validFrom);
              const endLabel = formatShortDate(req.validUntil);
              return (
                <li
                  key={req._id}
                  className="space-y-2.5 rounded-xl border border-border/80 bg-card p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(c) => toggleSelect(req._id, Boolean(c))}
                        aria-label={`Select ${req.title}`}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm font-medium leading-snug text-foreground">
                          {req.kind === "doc" ? req.title : req.content}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                          <Badge variant="outline" className="text-[10px]">
                            {req.kind === "doc" ? "Document" : getMemoryKindLabel(req.memoryKind)}
                          </Badge>
                          {hasConflict && (
                            <Badge
                              variant="outline"
                              className="gap-1 border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                            >
                              <AlertTriangle className="size-2.5" />
                              Updates existing rule
                            </Badge>
                          )}
                          {confidenceLabel && (
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium">
                              {confidenceLabel}
                            </span>
                          )}
                          {req.accessScope && (
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px]">
                              {getAccessScopeLabel(req.accessScope)}
                            </span>
                          )}
                          <span>
                            From &ldquo;{req.roomName}&rdquo; · by {req.requestedByName}
                          </span>
                          {(startLabel || endLabel) && (
                            <span>
                              · {startLabel ? `Starts ${startLabel}` : ""}
                              {startLabel && endLabel ? " · " : ""}
                              {endLabel ? `Expires ${endLabel}` : ""}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 cursor-pointer gap-1 px-2 text-xs"
                        onClick={() => openPreview(req)}
                      >
                        <Eye className="size-3" /> Preview
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                        onClick={() =>
                          void runPromotion(req, "approved", {
                            replace: hasConflict ? true : undefined,
                          })
                        }
                      >
                        <Check className="size-3" />
                        {hasConflict ? "Approve & Replace" : "Approve"}
                      </Button>
                      <ConfirmDeleteButton
                        itemName={req.title.slice(0, 60)}
                        title="Reject proposal?"
                        description={`Reject this item from "${req.roomName}"? It will not be added to Company Memory.`}
                        confirmLabel="Reject"
                        ariaLabel="Reject proposal"
                        disabled={isBusy}
                        className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                        onConfirm={() => runPromotion(req, "rejected")}
                      >
                        <X className="size-3.5" />
                      </ConfirmDeleteButton>
                    </div>
                  </div>

                  {req.conflictStatement && (
                    <ConflictPreviewGrid
                      currentText={req.conflictStatement}
                      proposedText={req.kind === "doc" ? req.title : req.content}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {agentProposed.length > 0 && (
        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold">Notes Agents Want Checked</h3>
            <p className="text-xs text-muted-foreground">
              Your agents paused these notes because they were unsure. Approve to keep them active, or reject to discard.
            </p>
          </div>
          <ul className="space-y-2">
            {agentProposed.map((note) => {
              const isBusy = busyId === note._id;
              const confidenceLabel = formatConfidenceLabel(note.confidence);
              return (
                <li
                  key={note._id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border/80 bg-card p-3.5"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-sm leading-snug text-foreground">{note.text}</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Badge variant="secondary" className="gap-1 text-[10px]">
                        <Bot className="size-2.5" />
                        {note.agentName}
                      </Badge>
                      {note.kind && (
                        <Badge variant="outline" className="text-[10px]">
                          {getMemoryKindLabel(note.kind)}
                        </Badge>
                      )}
                      {confidenceLabel && (
                        <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          {confidenceLabel}
                        </span>
                      )}
                      {note.sourceRoomName && <span>From {note.sourceRoomName}</span>}
                    </div>
                    {note.rationale && (
                      <p className="text-xs text-muted-foreground">
                        Why: {note.rationale}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                      onClick={() => void runAgentReview(note, "approved")}
                    >
                      <Check className="size-3" /> Approve
                    </Button>
                    <ConfirmDeleteButton
                      itemName={note.text.slice(0, 60)}
                      title="Reject agent note?"
                      description={`Discard this proposed note from ${note.agentName}?`}
                      confirmLabel="Reject"
                      ariaLabel="Reject agent note"
                      disabled={isBusy}
                      className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                      onConfirm={() => runAgentReview(note, "rejected")}
                    >
                      <X className="size-3.5" />
                    </ConfirmDeleteButton>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Dialog
        open={previewReq !== null}
        onOpenChange={(open) => !open && setPreviewReqId(null)}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg">
              {previewReq?.kind === "doc"
                ? "Proposed Company Document"
                : "Proposed Company Rule or Fact"}
            </DialogTitle>
            <DialogDescription>
              {previewReq
                ? `From "${previewReq.roomName}" · requested by ${previewReq.requestedByName}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {previewReq && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline">
                  {previewReq.kind === "doc" ? "Document" : "Memory"}
                </Badge>
                {previewReq.memoryKind && (
                  <Badge variant="secondary">
                    {getMemoryKindLabel(previewReq.memoryKind)}
                  </Badge>
                )}
                {formatConfidenceLabel(previewReq.confidence) && (
                  <Badge variant="outline" className="text-[11px]">
                    {formatConfidenceLabel(previewReq.confidence)}
                  </Badge>
                )}
              </div>

              {previewReq.conflictStatement ? (
                <ConflictPreviewGrid
                  currentText={previewReq.conflictStatement}
                  proposedText={
                    previewReq.kind === "doc" ? previewReq.title : previewReq.content
                  }
                />
              ) : (
                <>
                  {previewReq.kind === "doc" && (
                    <p className="text-sm font-semibold">{previewReq.title}</p>
                  )}
                  <div className="max-h-60 overflow-auto rounded-lg border bg-muted/30 p-3.5 text-sm leading-relaxed whitespace-pre-wrap">
                    {previewReq.content}
                  </div>
                </>
              )}

              {(previewReq.rationale || previewReq.sourceQuote) && (
                <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/20 p-3 text-xs">
                  {previewReq.rationale && (
                    <p className="text-muted-foreground">
                      <span className="font-medium text-foreground">Why:</span>{" "}
                      {previewReq.rationale}
                    </p>
                  )}
                  {previewReq.sourceQuote && (
                    <p className="flex items-start gap-1.5 text-muted-foreground">
                      <Quote className="mt-0.5 size-3 shrink-0" />
                      <span className="italic">&ldquo;{previewReq.sourceQuote}&rdquo;</span>
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="preview-scope-override" className="text-xs">
                  Who Can See This
                </Label>
                <Select
                  value={scopeOverride}
                  onValueChange={(next) => setScopeOverride(next as CompanyScopeOption)}
                >
                  <SelectTrigger id="preview-scope-override" className="h-8 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COMPANY_SCOPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {previewReq.conflictStatement && (
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs">
                  <Checkbox
                    checked={replaceConflict}
                    onCheckedChange={(c) => setReplaceConflict(Boolean(c))}
                  />
                  <span>Replace old rule (moves the previous version to History)</span>
                </label>
              )}
            </div>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            {previewReq && (
              <>
                <ConfirmDeleteButton
                  size="sm"
                  variant="outline"
                  itemName={previewReq.title.slice(0, 60)}
                  title="Reject proposal?"
                  description={`Reject this item from "${previewReq.roomName}"? It will not be added to Company Memory.`}
                  confirmLabel="Reject"
                  className="cursor-pointer gap-1 border-destructive/40 text-destructive hover:bg-destructive/10"
                  onConfirm={() =>
                    runPromotion(previewReq, "rejected", { closePreview: true })
                  }
                >
                  <X className="size-3.5" /> Reject
                </ConfirmDeleteButton>
                <Button
                  size="sm"
                  disabled={busyId === previewReq._id}
                  className="cursor-pointer gap-1"
                  onClick={() =>
                    void runPromotion(previewReq, "approved", {
                      replace:
                        previewReq.conflictStatement ? replaceConflict : undefined,
                      scope: scopeOverride,
                      closePreview: true,
                    })
                  }
                >
                  <Check className="size-3.5" />
                  {previewReq.conflictStatement && replaceConflict
                    ? "Approve & Replace"
                    : "Approve into Company Memory"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
