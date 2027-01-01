import { ArrowLeft, FileText, Sparkles } from "lucide-react";
import { StudioUndoRedoControls } from "@/components/studio-ui.tsx";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";

export function BroadcastStudioHeader({
  quotaPillText,
  dailyLimitReached,
  isDailyLimitExceeded,
  templatesCount,
  isLaunching,
  canUndo,
  canRedo,
  aiUndoHighlight,
  onBack,
  onUndo,
  onRedo,
  onAskGia,
  onOpenTemplates,
}: {
  quotaPillText: string;
  dailyLimitReached: boolean;
  isDailyLimitExceeded: boolean;
  templatesCount: number;
  isLaunching: boolean;
  canUndo: boolean;
  canRedo: boolean;
  aiUndoHighlight: boolean;
  onBack: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onAskGia?: () => void;
  onOpenTemplates: () => void;
}) {
  const templatesLabel = `Templates${templatesCount > 0 ? ` (${templatesCount})` : ""}`;

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-background px-3 md:px-4">
      {/* Left: Back & Daily Quota Pill */}
      <div className="flex min-w-0 items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isLaunching}
          onClick={onBack}
          title="Back to Broadcasts"
          aria-label="Back to Broadcasts"
          className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-1.5 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          <span className="hidden @[460px]:inline">Broadcasts</span>
        </Button>

        <span
          title={quotaPillText}
          className={cn(
            "hidden h-6 max-w-[300px] min-w-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap tabular-nums @[620px]:inline-flex",
            isDailyLimitExceeded
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : dailyLimitReached
                ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                : "border-border/70 bg-card/70 text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              isDailyLimitExceeded
                ? "bg-destructive"
                : dailyLimitReached
                  ? "bg-amber-500"
                  : "bg-emerald-500",
            )}
          />
          <span className="truncate">{quotaPillText}</span>
        </span>
      </div>

      {/* Right: Optional Undo/Redo, Ask GIA & Templates */}
      <div className="flex shrink-0 items-center gap-1.5">
        {(canUndo || canRedo) && (
          <StudioUndoRedoControls
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={onUndo}
            onRedo={onRedo}
            highlightUndo={aiUndoHighlight}
            className="gap-0.5 [&>button]:h-7 [&>button]:rounded-lg [&>button:first-child]:px-2 [&>button:first-child>span]:hidden @[600px]:[&>button:first-child>span]:inline [&>button:last-child]:w-7"
          />
        )}

        {onAskGia && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isLaunching}
            onClick={onAskGia}
            title="Ask GIA"
            aria-label="Ask GIA"
            className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2 text-xs whitespace-nowrap"
          >
            <Sparkles className="size-3.5 text-primary" />
            <span className="hidden @[560px]:inline">Ask GIA</span>
          </Button>
        )}

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isLaunching}
          onClick={onOpenTemplates}
          title={templatesLabel}
          aria-label={templatesLabel}
          className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2 text-xs whitespace-nowrap text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <FileText className="size-3.5" />
          <span className="hidden @[640px]:inline">{templatesLabel}</span>
        </Button>
      </div>
    </header>
  );
}
