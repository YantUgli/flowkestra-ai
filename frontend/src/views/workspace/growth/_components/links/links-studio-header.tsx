import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  MoreHorizontal,
  QrCode,
  Redo2,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
} from "lucide-react";
import { STUDIO_ORANGE_OUTLINE } from "@/components/studio-ui.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";
import type { IntakeStatus, StudioTab } from "./links-types.ts";

export function LinksStudioHeader({
  linkName,
  status,
  editorTab,
  isSaved,
  formDirty,
  saving,
  canUndo,
  canRedo,
  aiUndoHighlight,
  onBack,
  onToggleStatus,
  onCopyLink,
  onOpenQr,
  onUndo,
  onRedo,
  onReset,
  onRequestDelete,
  onFocusCopilot,
}: {
  linkName: string;
  status: IntakeStatus;
  editorTab: StudioTab;
  isSaved: boolean;
  formDirty: boolean;
  saving: boolean;
  canUndo: boolean;
  canRedo: boolean;
  aiUndoHighlight: boolean;
  onBack: () => void;
  onToggleStatus: (nextActive: boolean) => void;
  onCopyLink: () => void;
  onOpenQr?: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset?: () => void;
  onRequestDelete?: () => void;
  onFocusCopilot?: (prompt?: string) => void;
}) {
  const [copiedLink, setCopiedLink] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = () => {
    onCopyLink();
    setCopiedLink(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedLink(false);
      copyTimerRef.current = null;
    }, 1600);
  };

  const isActive = status === "active";
  const showSaveButton = formDirty || !isSaved || saving;
  const showMoreMenu = (formDirty && Boolean(onReset)) || (isSaved && Boolean(onRequestDelete));
  const statusLabel = saving
    ? "Saving..."
    : formDirty
      ? "Unsaved"
      : isSaved
        ? "Saved"
        : "Draft";

  return (
    <header className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-background px-3 py-1.5 sm:px-4">
      {/* Left: Back, Status Toggle Pill, Save Hint & Optional Undo/Redo */}
      <div className="flex min-w-0 items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={saving}
          onClick={onBack}
          data-skip-blur-save=""
          className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          <span>Links</span>
        </Button>

        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          aria-label="Toggle link active or paused"
          data-skip-blur-save=""
          onClick={() => onToggleStatus(!isActive)}
          title="Toggle whether this link accepts clicks"
          className="flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border/80 bg-card px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
        >
          <span
            className={cn(
              "size-2 rounded-full",
              isActive ? "bg-emerald-500" : "bg-amber-500",
            )}
          />
          <span>{isActive ? "Active" : "Paused"}</span>
        </button>

        <span className="hidden text-[11px] text-muted-foreground @[560px]:inline">
          {statusLabel}
        </span>

        {(canUndo || canRedo) && (
          <div className="flex items-center gap-1" data-skip-blur-save="">
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className={cn(
                "size-7 cursor-pointer rounded-lg",
                aiUndoHighlight && canUndo && STUDIO_ORANGE_OUTLINE,
              )}
            >
              <Undo2 className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={!canRedo}
              onClick={onRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="size-7 cursor-pointer rounded-lg"
            >
              <Redo2 className="size-3.5" />
            </Button>
          </div>
        )}
      </div>

      {/* Right: Calm Bordered Actions */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        {isSaved && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleCopy}
            className="h-7 shrink-0 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs"
          >
            {copiedLink ? (
              <Check className="size-3.5 text-emerald-500" />
            ) : (
              <Copy className="size-3.5" />
            )}
            <span>{copiedLink ? "Copied" : "Copy Link"}</span>
          </Button>
        )}

        {isSaved && onOpenQr && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onOpenQr}
            className="h-7 shrink-0 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs"
          >
            <QrCode className="size-3.5" />
            <span>QR</span>
          </Button>
        )}

        {onFocusCopilot && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 shrink-0 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs"
            onClick={() =>
              onFocusCopilot(
                editorTab === "widget"
                  ? `Help me design the website WhatsApp chat button${linkName ? ` for "${linkName}"` : ""}. Update the live greeting, colors, or style.`
                  : editorTab === "rotator"
                    ? `Help me set up fair WhatsApp team sharing rules and greeting message${linkName ? ` for "${linkName}"` : ""}.`
                    : `Help me write a friendly pre-filled WhatsApp message and short link${linkName ? ` for "${linkName}"` : ""}.`,
              )
            }
          >
            <Sparkles className="size-3.5 text-primary" />
            <span>Ask GIA</span>
          </Button>
        )}

        {showSaveButton && (
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={saving}
            data-skip-blur-save=""
            className="h-7 shrink-0 cursor-pointer gap-1.5 rounded-lg border-primary/45 bg-primary/10 px-2.5 text-xs font-medium text-foreground hover:bg-primary/15"
          >
            {saving && <Spinner className="size-3" />}
            <span>{isSaved ? "Save" : "Create"}</span>
          </Button>
        )}

        {showMoreMenu && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                data-skip-blur-save=""
                aria-label="More link actions"
                className="size-7 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {formDirty && onReset && (
                <DropdownMenuItem
                  onSelect={onReset}
                  className="cursor-pointer gap-2 text-xs"
                >
                  <RotateCcw className="size-3.5" />
                  <span>Reset changes</span>
                </DropdownMenuItem>
              )}
              {formDirty && onReset && isSaved && onRequestDelete && (
                <DropdownMenuSeparator />
              )}
              {isSaved && onRequestDelete && (
                <DropdownMenuItem
                  onSelect={onRequestDelete}
                  className="cursor-pointer gap-2 text-xs text-destructive focus:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                  <span>Delete link</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}
