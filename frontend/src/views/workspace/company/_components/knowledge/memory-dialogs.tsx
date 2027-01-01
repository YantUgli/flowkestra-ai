import { useState } from "react";
import { useMutation } from "convex/react";
import { Calendar, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  MEMORY_RATIONALE_MAX,
  MEMORY_TEXT_MAX,
  type MemoryGovernanceKind,
} from "@/convex/lib/memory_governance.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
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
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  COMPANY_SCOPE_OPTIONS,
  MEMORY_KIND_OPTIONS,
  RECHECK_DAY_OPTIONS,
  fromDateInputValue,
  type CompanyScopeOption,
} from "./memory-console-types.ts";

export type ReplaceMemoryTarget = {
  _id: Id<"companyMemories">;
  text: string;
  kind?: string;
  accessScope?: string;
  department?: string;
};

function normalizeInitialKind(kind?: string): MemoryGovernanceKind {
  if (kind && MEMORY_KIND_OPTIONS.some((opt) => opt.value === kind)) {
    return kind as MemoryGovernanceKind;
  }
  return "decision";
}

function normalizeInitialScope(scope?: string): CompanyScopeOption {
  if (scope === "team" || scope === "restricted" || scope === "org") {
    return scope;
  }
  return "org";
}

function AddCompanyMemoryForm({
  workspaceId,
  replacesMemory,
  onClose,
  onSaved,
}: {
  workspaceId: Id<"workspaces">;
  replacesMemory?: ReplaceMemoryTarget | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const addCompanyMemory = useMutation(api.knowledge.addCompanyMemory);
  const [text, setText] = useState("");
  const [kind, setKind] = useState<MemoryGovernanceKind>(
    normalizeInitialKind(replacesMemory?.kind),
  );
  const [rationale, setRationale] = useState("");
  const [accessScope, setAccessScope] = useState<CompanyScopeOption>(
    normalizeInitialScope(replacesMemory?.accessScope),
  );
  const [department, setDepartment] = useState(replacesMemory?.department ?? "");
  const [startsOn, setStartsOn] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [reviewDays, setReviewDays] = useState("default");
  const [datesOpen, setDatesOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const trimmedText = text.trim();
  const validFrom = fromDateInputValue(startsOn);
  const validUntil = fromDateInputValue(expiresOn);
  const invalidDateOrder = Boolean(validFrom && validUntil && validUntil <= validFrom);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedText || invalidDateOrder) return;
    setBusy(true);
    try {
      const result = await addCompanyMemory({
        workspaceId,
        text: trimmedText,
        kind,
        rationale: rationale.trim() || undefined,
        accessScope,
        department: accessScope === "team" ? department.trim() || undefined : undefined,
        validFrom,
        validUntil,
        reviewDays: reviewDays === "default" ? undefined : Number(reviewDays),
        replacesId: replacesMemory?._id,
      });
      if (result && typeof result === "object" && "ok" in result && !result.ok) {
        toast.error(result.error || "Could not save this memory");
        return;
      }
      toast.success(
        replacesMemory
          ? "Saved update and moved the old rule to History."
          : "Added to Company Memory.",
      );
      onSaved?.();
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save this memory"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      {replacesMemory && (
        <div className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Replacing:</span>{" "}
          &ldquo;{replacesMemory.text}&rdquo;
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="company-memory-text">Statement</Label>
          <span className="text-[11px] text-muted-foreground">
            {text.length}/{MEMORY_TEXT_MAX}
          </span>
        </div>
        <Textarea
          id="company-memory-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MEMORY_TEXT_MAX}
          placeholder="Example: Standard turnaround for custom quotes is 2 business days."
          className="min-h-20 resize-none"
          required
          autoFocus
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="company-memory-kind">Type</Label>
          <Select
            value={kind}
            onValueChange={(next) => setKind(next as MemoryGovernanceKind)}
          >
            <SelectTrigger id="company-memory-kind" aria-label="Memory type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MEMORY_KIND_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="company-memory-scope">Who Can See This</Label>
          <Select
            value={accessScope}
            onValueChange={(next) => setAccessScope(next as CompanyScopeOption)}
          >
            <SelectTrigger id="company-memory-scope" aria-label="Who can see this" className="w-full">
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
      </div>

      {accessScope === "team" && (
        <div className="space-y-1.5">
          <Label htmlFor="company-memory-department">
            Department or room name <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="company-memory-department"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            maxLength={80}
            placeholder="Example: Sales, Operations, Finance"
          />
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="company-memory-rationale">
          Why <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="company-memory-rationale"
          value={rationale}
          onChange={(e) => setRationale(e.target.value)}
          maxLength={MEMORY_RATIONALE_MAX}
          placeholder="Short note explaining why this was decided or what problem it solves."
          className="min-h-16 resize-none"
        />
      </div>

      <Collapsible
        open={datesOpen}
        onOpenChange={setDatesOpen}
        className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2"
      >
        <CollapsibleTrigger
          type="button"
          className="flex w-full cursor-pointer items-center justify-between gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="size-3.5" />
            Dates &amp; Check-in Schedule
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-normal">
            {startsOn || expiresOn || reviewDays !== "default"
              ? "Custom schedule"
              : "Starts now · Auto check-in"}
            <ChevronDown
              className={`size-3.5 transition-transform duration-150 ${datesOpen ? "rotate-180" : ""}`}
            />
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 pt-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="company-memory-starts" className="text-xs">
                Starts On
              </Label>
              <Input
                id="company-memory-starts"
                type="date"
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="company-memory-expires" className="text-xs">
                Expires On
              </Label>
              <Input
                id="company-memory-expires"
                type="date"
                value={expiresOn}
                onChange={(e) => setExpiresOn(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>
          {invalidDateOrder && (
            <p className="text-xs text-destructive">
              Expiration date must be after the start date.
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="company-memory-recheck" className="text-xs">
              Recheck In
            </Label>
            <Select value={reviewDays} onValueChange={setReviewDays}>
              <SelectTrigger id="company-memory-recheck" className="h-8 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RECHECK_DAY_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={busy || !trimmedText || invalidDateOrder}
          className="cursor-pointer gap-1.5"
        >
          {busy && <Spinner className="size-3.5" />}
          {replacesMemory ? "Save & Replace" : "Save Memory"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AddCompanyMemoryDialog({
  open,
  onOpenChange,
  workspaceId,
  replacesMemory,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
  replacesMemory?: ReplaceMemoryTarget | null;
  onSaved?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-lg">
            {replacesMemory ? "Replace Decision or Fact" : "Add Decision or Fact"}
          </DialogTitle>
          <DialogDescription>
            {replacesMemory
              ? "Save the updated rule. The older statement stays safely in History."
              : "Shared rules, facts, and decisions your AI team should remember across conversations."}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <AddCompanyMemoryForm
            key={replacesMemory?._id ?? "new"}
            workspaceId={workspaceId}
            replacesMemory={replacesMemory}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RetractMemoryForm({
  memory,
  onClose,
  onRetracted,
}: {
  memory: { _id: Id<"companyMemories">; text: string };
  onClose: () => void;
  onRetracted?: () => void;
}) {
  const retractCompanyMemory = useMutation(api.knowledge.retractCompanyMemory);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await retractCompanyMemory({
        memoryId: memory._id,
        reason: reason.trim() || undefined,
      });
      toast.success("Moved to History. Agents will stop using this right away.");
      onRetracted?.();
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not retire this memory"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleConfirm(e)} className="space-y-4">
      <div className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2.5 text-sm leading-relaxed">
        &ldquo;{memory.text}&rdquo;
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="retract-reason">
          Reason <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="retract-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={300}
          placeholder="Example: Policy ended, outdated pricing, or added by mistake."
          className="min-h-16 resize-none"
        />
      </div>
      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="secondary"
          disabled={busy}
          className="cursor-pointer gap-1.5"
        >
          {busy && <Spinner className="size-3.5" />}
          Retire to History
        </Button>
      </DialogFooter>
    </form>
  );
}

export function RetractMemoryDialog({
  memory,
  onOpenChange,
  onRetracted,
}: {
  memory: { _id: Id<"companyMemories">; text: string } | null;
  onOpenChange: (open: boolean) => void;
  onRetracted?: () => void;
}) {
  return (
    <Dialog open={memory !== null} onOpenChange={(open) => !open && onOpenChange(false)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-lg">Retire this memory?</DialogTitle>
          <DialogDescription>
            Your AI agents will stop using it immediately, and the record stays safely in History so your team can see why it changed.
          </DialogDescription>
        </DialogHeader>
        {memory && (
          <RetractMemoryForm
            key={memory._id}
            memory={memory}
            onClose={() => onOpenChange(false)}
            onRetracted={onRetracted}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
