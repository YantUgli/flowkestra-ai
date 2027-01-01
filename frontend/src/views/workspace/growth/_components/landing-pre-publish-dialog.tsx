import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  Globe,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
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
import type { PrePublishAuditReport } from "@/lib/landing-publish-audit.ts";
import { STUDIO_PRIMARY_CTA } from "@/components/studio-ui.tsx";
import { cn } from "@/lib/utils.ts";

export function LandingPrePublishDialog({
  open,
  onOpenChange,
  pageTitle,
  pageSlug,
  isAlreadyPublished,
  audit,
  publishing,
  unpublishing = false,
  onConfirmPublish,
  onRequestUnpublish,
  onAskAiToFix,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pageTitle: string;
  pageSlug: string;
  isAlreadyPublished: boolean;
  audit: PrePublishAuditReport;
  publishing: boolean;
  unpublishing?: boolean;
  onConfirmPublish: () => void;
  onRequestUnpublish?: () => void;
  onAskAiToFix?: (prompt: string) => void;
}) {
  const busy = publishing || unpublishing;
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Globe className="size-4 text-primary" />
            Ready to Go Live?
          </DialogTitle>
          <DialogDescription className="text-xs">
            Quick check for <span className="font-medium text-foreground">{pageTitle}</span>{" "}
            (<code className="rounded bg-muted px-1">/p/{pageSlug}</code>) before visitors see it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* 1-Line Live Diff Summary */}
          <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/35 px-3 py-2 text-xs">
            <span className="text-foreground/90">{audit.diffSummary}</span>
            <Badge
              variant="outline"
              className={cn(
                "shrink-0 text-[10px]",
                audit.errorCount > 0
                  ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                  : audit.warningCount > 0
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
              )}
            >
              {audit.errorCount > 0
                ? `${audit.errorCount} issue${audit.errorCount === 1 ? "" : "s"}`
                : audit.warningCount > 0
                  ? `${audit.warningCount} tip${audit.warningCount === 1 ? "" : "s"}`
                  : "All clear"}
            </Badge>
          </div>

          {/* Individual Check Rows */}
          <div className="space-y-2">
            {audit.checks.map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-2.5 rounded-lg border border-border/75 bg-card/70 px-3 py-2.5 text-xs"
              >
                {item.status === "pass" ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                ) : item.status === "warning" ? (
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
                ) : (
                  <XCircle className="mt-0.5 size-4 shrink-0 text-rose-500" />
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-semibold text-foreground">{item.label}</p>
                  <p className="leading-relaxed text-muted-foreground">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {audit.aiFixPrompt && onAskAiToFix && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  onOpenChange(false);
                  onAskAiToFix(audit.aiFixPrompt!);
                }}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <Sparkles className="size-3.5 text-blue-600 dark:text-blue-400" />
                Ask AI to Fix
              </Button>
            )}
            {isAlreadyPublished && onRequestUnpublish && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  onOpenChange(false);
                  onRequestUnpublish();
                }}
                className="h-8 cursor-pointer gap-1.5 border-amber-500/40 text-xs text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
              >
                <EyeOff className="size-3.5" />
                Unpublish
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => onOpenChange(false)}
              className="h-8 cursor-pointer text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={onConfirmPublish}
              className={cn("h-8 cursor-pointer gap-1.5 px-3 text-xs", STUDIO_PRIMARY_CTA)}
            >
              {publishing ? <Spinner className="size-3.5" /> : <Globe className="size-3.5" />}
              {isAlreadyPublished ? "Update Live Page" : "Publish Live Now"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
