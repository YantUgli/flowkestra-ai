import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Code2,
  CopyPlus,
  FileDown,
  MoreHorizontal,
  Pencil,
  Redo2,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
} from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { STUDIO_ORANGE_OUTLINE } from "@/components/studio-ui.tsx";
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
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";
import {
  LANDING_CALM_TAB_ACTIVE,
  LANDING_CALM_TAB_INACTIVE,
} from "../landing-studio/landing-studio-types.ts";
import type { DocCanvasMode, DocDesignStatus } from "./doc-studio-types.ts";

export type DocStudioHeaderProps = {
  title: string;
  designStatus: DocDesignStatus;
  canvasMode: DocCanvasMode;
  hasPublishedVersion: boolean;
  hasUnpublishedChanges: boolean;
  dirty: boolean;
  saving: boolean;
  publishing: boolean;
  printing: boolean;
  canUndo: boolean;
  canRedo: boolean;
  aiUndoHighlight?: boolean;
  isViewer: boolean;
  canDuplicateOrDelete: boolean;
  onBack: () => void;
  onRenameTitle: (nextTitle: string) => void;
  onChangeCanvasMode: (mode: DocCanvasMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onAskGia: () => void;
  onSaveDraft: () => void;
  onPublishToVault: () => void;
  onPrintPdf: () => void;
  onOpenCodeDrawer: () => void;
  onDuplicate: () => void;
  onRevertToClassic: () => Promise<void>;
  onDiscardDraft?: () => void;
  onDelete: () => Promise<void>;
};

export function DocStudioHeader({
  title,
  designStatus,
  canvasMode,
  hasPublishedVersion,
  hasUnpublishedChanges,
  dirty,
  saving,
  publishing,
  printing,
  canUndo,
  canRedo,
  aiUndoHighlight = false,
  isViewer,
  canDuplicateOrDelete,
  onBack,
  onRenameTitle,
  onChangeCanvasMode,
  onUndo,
  onRedo,
  onAskGia,
  onSaveDraft,
  onPublishToVault,
  onPrintPdf,
  onOpenCodeDrawer,
  onDuplicate,
  onRevertToClassic,
  onDiscardDraft,
  onDelete,
}: DocStudioHeaderProps) {
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [revertDialogOpen, setRevertDialogOpen] = useState(false);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const [reverting, setReverting] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const scheduleAction = (fn: () => void) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      fn();
    }, 0);
  };

  const displayTitle = title.trim() || "Untitled Template";
  const busy = saving || publishing || reverting;

  const statusLabel =
    designStatus === "published"
      ? "Published"
      : designStatus === "draft"
        ? "Draft"
        : "Classic";

  const commitTitle = () => {
    if (titleDraft === null) return;
    const cleaned = titleDraft.trim().slice(0, 120);
    if (cleaned && cleaned !== title && !isViewer) {
      onRenameTitle(cleaned);
    }
    setTitleDraft(null);
  };

  const handleConfirmRevert = async () => {
    setReverting(true);
    try {
      await onRevertToClassic();
      setRevertDialogOpen(false);
    } finally {
      setReverting(false);
    }
  };

  return (
    <>
      <header className="@container flex h-12 shrink-0 items-center justify-between gap-1.5 border-b border-border/70 bg-background px-2.5 sm:px-4">
        {/* Left: Back, Status Pill, Quiet Unpublished Dot & Inline Title Rename */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={onBack}
            title="Back to Documents"
            aria-label="Back to Documents"
            className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-1.5 text-xs font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden @[720px]:inline">Documents</span>
          </Button>

          <span
            title={
              designStatus === "published"
                ? "Live design used by new quotes, invoices, and previews"
                : designStatus === "draft"
                  ? "Saved in Studio only — publish when ready for real documents"
                  : "Using the standard layout until you publish a visual design"
            }
            className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border border-border/80 bg-card px-2 text-[11px] font-medium whitespace-nowrap text-foreground"
          >
            <span
              aria-hidden="true"
              className={cn(
                "size-1.5 rounded-full",
                designStatus === "published"
                  ? "bg-emerald-500"
                  : designStatus === "draft"
                    ? "bg-amber-500"
                    : "border-[1.5px] border-muted-foreground/60 bg-transparent",
              )}
            />
            <span>{statusLabel}</span>
          </span>

          {(dirty || hasUnpublishedChanges) && (
            <span
              title={
                dirty
                  ? "Unsaved edits in Studio"
                  : "Draft has changes not published to live documents yet"
              }
              className="inline-flex shrink-0 items-center gap-1 text-[11px] whitespace-nowrap text-amber-600 dark:text-amber-400"
            >
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-amber-500"
              />
              <span className="hidden @[800px]:inline">
                {dirty ? "Unsaved" : "Unpublished changes"}
              </span>
            </span>
          )}

          {isViewer && (
            <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-border/70 bg-muted px-2 text-[10px] font-medium text-muted-foreground">
              View-only
            </span>
          )}

          {titleDraft !== null ? (
            <Input
              autoFocus
              value={titleDraft}
              maxLength={120}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitTitle();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setTitleDraft(null);
                }
              }}
              aria-label="Template name"
              className="h-7 w-40 min-w-0 max-w-[240px] rounded-md px-2 text-xs font-medium sm:w-52"
            />
          ) : (
            <button
              type="button"
              disabled={isViewer}
              onClick={() => !isViewer && setTitleDraft(title)}
              title={isViewer ? displayTitle : `Rename "${displayTitle}"`}
              className={cn(
                "group hidden min-w-0 max-w-[220px] items-center gap-1 rounded-md px-1.5 py-0.5 text-left text-xs @[920px]:flex",
                isViewer
                  ? "cursor-default"
                  : "cursor-text hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              )}
            >
              <span className="truncate font-medium text-foreground">
                {displayTitle}
              </span>
              {!isViewer && (
                <Pencil className="size-3 shrink-0 text-muted-foreground/70 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100" />
              )}
            </button>
          )}
        </div>

        {/* Right: Preview/Edit Toggle, Undo/Redo, Ask GIA, Save Draft, Publish to Vault & Overflow Menu */}
        <div className="flex shrink-0 items-center gap-1">
          <div
            role="group"
            aria-label="Document view mode"
            className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-lg bg-foreground/[0.04] p-0.5"
          >
            {(
              [
                { id: "preview", label: "Preview" },
                { id: "edit", label: "Edit" },
              ] as const
            ).map((opt) => {
              const active = canvasMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  disabled={opt.id === "edit" && isViewer}
                  title={
                    opt.id === "edit" && isViewer
                      ? "View-only role cannot edit templates"
                      : `${opt.label} mode`
                  }
                  onClick={() => onChangeCanvasMode(opt.id)}
                  className={cn(
                    "inline-flex h-6 shrink-0 cursor-pointer items-center rounded-md px-2 text-xs whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45",
                    active
                      ? LANDING_CALM_TAB_ACTIVE
                      : LANDING_CALM_TAB_INACTIVE,
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {(canUndo || canRedo) && !isViewer && (
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={!canUndo}
                onClick={onUndo}
                aria-label="Undo"
                title={
                  aiUndoHighlight && canUndo ? "Undo last AI change" : "Undo"
                }
                className={cn(
                  "size-7 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:opacity-35",
                  aiUndoHighlight &&
                    canUndo &&
                    cn("border", STUDIO_ORANGE_OUTLINE),
                )}
              >
                <Undo2 className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={!canRedo}
                onClick={onRedo}
                aria-label="Redo"
                title="Redo"
                className="size-7 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:opacity-35"
              >
                <Redo2 className="size-3.5" />
              </Button>
            </div>
          )}

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onAskGia}
            title="Ask GIA to refine this document"
            aria-label="Ask GIA"
            className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2 text-xs whitespace-nowrap"
          >
            <Sparkles className="size-3.5 text-primary" />
            <span className="hidden @[560px]:inline">Ask GIA</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isViewer || busy || !dirty}
            onClick={onSaveDraft}
            className={cn(
              "h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2 text-xs whitespace-nowrap",
              !dirty && !saving && "text-muted-foreground",
            )}
          >
            {saving ? (
              <Spinner className="size-3" />
            ) : !dirty ? (
              <Check className="size-3 text-emerald-500" />
            ) : null}
            <span>{saving ? "Saving…" : dirty ? "Save Draft" : "Saved"}</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="default"
            disabled={isViewer || busy}
            onClick={onPublishToVault}
            className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap"
          >
            {publishing && <Spinner className="size-3" />}
            <span>{publishing ? "Publishing…" : "Publish to Vault"}</span>
          </Button>

          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="More template actions"
                title="More template actions"
                className="size-7 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 bg-card">
              <div className="px-2 py-1.5 text-[11px] text-muted-foreground">
                <p className="truncate font-medium text-foreground">
                  {displayTitle}
                </p>
                <p className="truncate">{statusLabel} template</p>
              </div>
              <DropdownMenuSeparator />
              {!isViewer && (
                <DropdownMenuItem
                  className="cursor-pointer"
                  onSelect={() => scheduleAction(() => setTitleDraft(title))}
                >
                  <Pencil className="size-3.5" />
                  <span>Rename Template</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                disabled={printing}
                className="cursor-pointer"
                onSelect={() => scheduleAction(onPrintPdf)}
              >
                <FileDown className="size-3.5" />
                <span>Export PDF</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer"
                onSelect={() => scheduleAction(onOpenCodeDrawer)}
              >
                <Code2 className="size-3.5" />
                <span>Edit HTML &amp; CSS Code</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={isViewer || !canDuplicateOrDelete || busy}
                className="cursor-pointer"
                onSelect={() => scheduleAction(onDuplicate)}
              >
                <CopyPlus className="size-3.5" />
                <span>Duplicate Template</span>
              </DropdownMenuItem>
              {onDiscardDraft && !isViewer && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={busy}
                    className="cursor-pointer text-amber-700 focus:text-amber-700 dark:text-amber-300 dark:focus:text-amber-300"
                    onSelect={() =>
                      scheduleAction(() => setDiscardDialogOpen(true))
                    }
                  >
                    <RotateCcw className="size-3.5" />
                    <span>Discard Unsaved Changes</span>
                  </DropdownMenuItem>
                </>
              )}
              {hasPublishedVersion && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={isViewer || busy}
                    className="cursor-pointer text-amber-700 focus:text-amber-700 dark:text-amber-300 dark:focus:text-amber-300"
                    onSelect={() =>
                      scheduleAction(() => setRevertDialogOpen(true))
                    }
                  >
                    <RotateCcw className="size-3.5" />
                    <span>Revert Live to Classic</span>
                  </DropdownMenuItem>
                </>
              )}
              {canDuplicateOrDelete && !isViewer && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    className="cursor-pointer"
                    onSelect={() =>
                      scheduleAction(() => setDeleteDialogOpen(true))
                    }
                  >
                    <Trash2 className="size-3.5" />
                    <span>Delete Template</span>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <AlertDialog open={revertDialogOpen} onOpenChange={setRevertDialogOpen}>
        <AlertDialogContent className="bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>Revert live documents to classic layout?</AlertDialogTitle>
            <AlertDialogDescription>
              Existing and newly generated documents using &ldquo;{displayTitle}&rdquo;
              will switch back to the standard classic PDF layout right away.
              Your visual draft stays saved safely in Studio so you can edit or
              re-publish anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reverting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={reverting}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmRevert();
              }}
            >
              {reverting && <Spinner className="mr-1.5 size-3.5" />}
              Revert to Classic
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={discardDialogOpen} onOpenChange={setDiscardDialogOpen}>
        <AlertDialogContent className="bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              This discards your unsaved edits for &ldquo;{displayTitle}&rdquo;
              and returns to Documents Home. Saved templates in Company Vault
              stay untouched.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setDiscardDialogOpen(false);
                onDiscardDraft?.();
              }}
            >
              Discard Changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ConfirmDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title={`Delete "${displayTitle}"?`}
        description="This permanently removes this document template. Existing generated documents will not be deleted."
        onConfirm={onDelete}
      />
    </>
  );
}
