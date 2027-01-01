import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FolderLock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  PlaybookSyncTargetAction,
  ProfileAlignmentConflict,
  SessionActivationPreview,
} from "@/convex/lib/strategy_alignment.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";

function actionBadgeMeta(action: PlaybookSyncTargetAction): {
  label: string;
  className: string;
} {
  switch (action) {
    case "create":
      return {
        label: "Will create & activate",
        className:
          "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
      };
    case "update_draft":
      return {
        label: "Will update Draft → Active",
        className:
          "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
      };
    case "protected_active":
      return {
        label: "Protected (already Active)",
        className: "bg-muted text-muted-foreground border-border/80",
      };
    case "keep_same":
      return {
        label: "Already matches Active",
        className: "bg-muted/70 text-muted-foreground border-border/70",
      };
    case "empty_skip":
      return {
        label: "Empty · skipped",
        className: "bg-muted/50 text-muted-foreground/80 border-border/60",
      };
  }
}

export type StrategyActivationDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionTitle: string;
  preview: SessionActivationPreview | null | undefined;
  activating: boolean;
  onConfirmActivate: () => Promise<void>;
  onAskAiToAlign?: (conflicts: ProfileAlignmentConflict[]) => void;
};

export function StrategyActivationDialog({
  open,
  onOpenChange,
  sessionTitle,
  preview,
  activating,
  onConfirmActivate,
  onAskAiToAlign,
}: StrategyActivationDialogProps) {
  const conflicts = preview?.conflicts ?? [];
  const hasConflicts = conflicts.length > 0;
  const focusLabel =
    preview?.customerType === "b2b"
      ? "B2B only"
      : preview?.customerType === "b2c"
        ? "B2C only"
        : "B2B & B2C";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Activate Strategy Plan</DialogTitle>
          <DialogDescription>
            Review how &ldquo;{sessionTitle}&rdquo; aligns with your Settings and
            what will sync to your Company Vault and Marketing Playbook.
          </DialogDescription>
        </DialogHeader>

        {!preview ? (
          <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
            <Spinner className="mr-2 size-4 text-primary" />
            <span>Checking profile alignment and Playbook links…</span>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {/* 1. Profile Alignment Check */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-foreground">
                  Official Profile Check
                </h3>
                <span className="rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  {preview.workspaceName} · {focusLabel}
                </span>
              </div>

              {!hasConflicts ? (
                <div className="flex items-center gap-2 rounded-xl border border-border/80 bg-card px-3 py-2.5 text-muted-foreground shadow-[inset_2.5px_0_0_#10b981]">
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
                  <span>
                    No brand-name, audience, or positioning conflicts found
                    against your live Settings.
                  </span>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-border/80 bg-amber-500/[0.05] p-3 shadow-[inset_2.5px_0_0_#f59e0b]">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-medium text-foreground">
                        {conflicts.length}{" "}
                        {conflicts.length === 1
                          ? "profile conflict needs review"
                          : "profile conflicts need review"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        You can align these cards before activating so outdated
                        claims don&apos;t copy into Company Vault or Playbook.
                      </p>
                    </div>
                  </div>

                  <ul className="space-y-1.5 pl-6">
                    {conflicts.slice(0, 6).map((conflict, idx) => (
                      <li
                        key={`${conflict.cardId ?? conflict.sectionKey ?? "item"}-${conflict.kind}-${idx}`}
                        className="rounded-lg border border-border/70 bg-background/80 px-2.5 py-2"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-foreground">
                            {conflict.cardTitle ?? conflict.sectionTitle ?? "Plan card"}
                          </span>
                          <span className="rounded-full border border-border/70 bg-muted/50 px-1.5 py-0 text-[10px] text-muted-foreground">
                            {conflict.sourceLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {conflict.message}
                        </p>
                      </li>
                    ))}
                  </ul>

                  {onAskAiToAlign && (
                    <div className="flex justify-end pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={activating}
                        onClick={() => {
                          onOpenChange(false);
                          onAskAiToAlign(conflicts);
                        }}
                        className="h-7 cursor-pointer gap-1.5 rounded-lg text-xs"
                      >
                        <Sparkles className="size-3 text-primary" />
                        <span>Ask AI to Align First</span>
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 2. What Will Sync (Company Vault + Brand Playbook) */}
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-foreground">
                What Happens When You Activate
              </h3>

              <div className="space-y-2 rounded-xl border border-border/80 bg-card p-3">
                <div className="flex items-start gap-2">
                  <FolderLock className="mt-0.5 size-3.5 shrink-0 text-primary/80" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-foreground">
                      Company Vault · Active Knowledge
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {preview.vaultAction}
                    </p>
                  </div>
                </div>

                <div className="border-t border-border/60 pt-2">
                  <div className="flex items-start gap-2">
                    <BookOpen className="mt-0.5 size-3.5 shrink-0 text-primary/80" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <p className="font-medium text-foreground">
                          Marketing Playbook Links
                        </p>
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          Brand Playbook · {preview.playbookProgress.activeStages}/
                          {preview.playbookProgress.totalStages} active
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {preview.playbookStatusExplanation}
                      </p>
                    </div>
                  </div>

                  {preview.playbookLinks.length > 0 && (
                    <ul className="mt-2.5 space-y-1.5 pl-5">
                      {preview.playbookLinks.map((link) => {
                        const badge = actionBadgeMeta(link.actionOnActivate);
                        return (
                          <li
                            key={`${link.cardId}-${link.foundationCardKey}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/70 px-2.5 py-1.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">
                                {link.cardTitle}
                                <span className="font-normal text-muted-foreground">
                                  {" "}
                                  → {link.foundationCardTitle}
                                </span>
                              </p>
                              <p className="truncate text-[10px] text-muted-foreground">
                                {link.foundationStageTitle}
                              </p>
                            </div>
                            <span
                              className={cn(
                                "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                                badge.className,
                              )}
                            >
                              {badge.label}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {preview.counts.willKeepProtectedPlaybook > 0 && (
                    <p className="mt-2 flex items-center gap-1.5 pl-5 text-[11px] text-muted-foreground">
                      <ShieldCheck className="size-3.5 shrink-0 text-emerald-500" />
                      <span>
                        Already-Active Playbook cards are never overwritten
                        automatically.
                      </span>
                    </p>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={activating}
            onClick={() => onOpenChange(false)}
            className="cursor-pointer"
          >
            {hasConflicts ? "Review Cards First" : "Cancel"}
          </Button>
          <Button
            type="button"
            variant={hasConflicts ? "outline" : "default"}
            disabled={activating || !preview}
            onClick={() => void onConfirmActivate()}
            className="cursor-pointer gap-1.5"
          >
            {activating && <Spinner className="size-3.5" />}
            <span>{hasConflicts ? "Activate Anyway" : "Activate Plan"}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
