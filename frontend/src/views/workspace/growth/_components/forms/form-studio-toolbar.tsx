import {
  ArrowLeft,
  BarChart3,
  Copy,
  ExternalLink,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  Redo2,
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
import type { LeadFormDraftState } from "../form-studio-types.ts";
import {
  CALM_PILL_TAB_ACTIVE,
  CALM_PILL_TAB_BASE,
  CALM_PILL_TAB_INACTIVE,
  type FormStudioView,
} from "./forms-helpers.ts";

export function FormStudioToolbar({
  draft,
  studioView,
  canUndo,
  canRedo,
  aiNotice,
  dirty,
  saving,
  onBack,
  onOpenTemplates,
  onCreateBlankForm,
  onChangeStudioView,
  onUndo,
  onRedo,
  onFocusCopilot,
  onToggleStatus,
  onSave,
  onCopyLink,
  onRequestDelete,
}: {
  draft: LeadFormDraftState | null;
  leadsCount?: number;
  studioView: FormStudioView;
  canUndo: boolean;
  canRedo: boolean;
  aiNotice: string | null;
  dirty: boolean;
  saving: boolean;
  onBack: () => void;
  onRename?: (nextName: string) => void;
  onOpenTemplates: () => void;
  onCreateBlankForm: () => void;
  onChangeStudioView: (view: "builder" | "analytics") => void;
  onUndo: () => void;
  onRedo: () => void;
  onFocusCopilot?: (prompt?: string) => void;
  onToggleStatus: (checked: boolean) => void;
  onSave: () => void;
  onCopyLink: () => void;
  onRequestDelete: () => void;
}) {
  const isLive = draft?.status === "active";
  const isSaved = Boolean(draft?.formId);
  const canShowUndoRedo = canUndo || canRedo;
  const showSaveButton = dirty || !isSaved || saving;
  const statusLabel = saving
    ? "Saving..."
    : dirty
      ? "Unsaved"
      : isSaved
        ? "Saved"
        : "Draft";

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-1.5 border-b border-border/70 bg-background px-2.5 sm:px-4">
      {/* Left: Back, Builder/Submissions Pill Tabs, Live/Paused Toggle & Quiet Save State */}
      <div className="flex min-w-0 items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={saving}
          onClick={onBack}
          data-skip-blur-save=""
          title="Back to Forms"
          aria-label="Back to Forms"
          className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-1.5 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          <span className="hidden @[640px]:inline">Forms</span>
        </Button>

        {draft && (
          <div
            className="flex shrink-0 items-center gap-0.5 border-l border-border/60 pl-1.5"
            data-skip-blur-save=""
          >
            <button
              type="button"
              onClick={() => onChangeStudioView("builder")}
              title="Form builder"
              className={cn(
                CALM_PILL_TAB_BASE,
                "h-7 whitespace-nowrap px-2",
                studioView === "builder"
                  ? CALM_PILL_TAB_ACTIVE
                  : CALM_PILL_TAB_INACTIVE,
              )}
            >
              <Sparkles className="size-3" />
              <span>Builder</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeStudioView("analytics")}
              title="Form submissions"
              className={cn(
                CALM_PILL_TAB_BASE,
                "h-7 whitespace-nowrap px-2",
                studioView === "analytics"
                  ? CALM_PILL_TAB_ACTIVE
                  : CALM_PILL_TAB_INACTIVE,
              )}
            >
              <BarChart3 className="size-3" />
              <span className="hidden @[560px]:inline">Submissions</span>
            </button>
          </div>
        )}

        {studioView === "builder" && draft && (
          <>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(isLive)}
              aria-label="Toggle form live or paused"
              data-skip-blur-save=""
              onClick={() => onToggleStatus(!isLive)}
              title="Toggle whether this form accepts submissions"
              className="flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border/80 bg-card px-2 text-[11px] font-medium whitespace-nowrap text-foreground transition-colors hover:bg-muted"
            >
              <span
                className={cn(
                  "size-2 rounded-full",
                  isLive ? "bg-emerald-500" : "bg-amber-500",
                )}
              />
              <span>{isLive ? "Live" : "Paused"}</span>
            </button>

            <span className="hidden shrink-0 text-[11px] whitespace-nowrap text-muted-foreground @[760px]:inline">
              {statusLabel}
            </span>
          </>
        )}
      </div>

      {/* Right: Optional Undo/Redo, Ask GIA, Conditional Save/Create & Overflow Menu */}
      <div className="flex shrink-0 items-center gap-1">
        {studioView === "builder" && draft && (
          <>
            {canShowUndoRedo && (
              <div className="flex items-center gap-0.5" data-skip-blur-save="">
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
                    Boolean(aiNotice) && canUndo && STUDIO_ORANGE_OUTLINE,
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

            {onFocusCopilot && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  onFocusCopilot(
                    draft.design.mode === "quote_calculator"
                      ? `Help me improve my interactive Quote Calculator${draft.name ? ` "${draft.name}"` : ""}. Suggest questions, pricing choices, and clean visual polish without overwriting my saved form.`
                      : `Help me improve my Lead Form${draft.name ? ` "${draft.name}"` : ""}. Suggest clear questions, layout styling, and follow-up flow.`,
                  )
                }
                title="Ask GIA"
                aria-label="Ask GIA"
                className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2 text-xs whitespace-nowrap"
              >
                <Sparkles className="size-3.5 text-primary" />
                <span className="hidden @[620px]:inline">Ask GIA</span>
              </Button>
            )}

            {showSaveButton && (
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={saving}
                onClick={onSave}
                data-skip-blur-save=""
                className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap"
              >
                {saving && <Spinner className="size-3" />}
                <span>{isSaved ? "Save" : "Create"}</span>
              </Button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  data-skip-blur-save=""
                  className="size-7 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                  aria-label="More form actions"
                  title="More form actions"
                >
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem
                  className="cursor-pointer gap-2 text-xs"
                  onSelect={onOpenTemplates}
                >
                  <LayoutGrid className="size-3.5" />
                  <span>Browse templates</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer gap-2 text-xs"
                  onSelect={onCreateBlankForm}
                >
                  <Plus className="size-3.5" />
                  <span>New blank form</span>
                </DropdownMenuItem>
                {isSaved && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="cursor-pointer gap-2 text-xs"
                      onSelect={onCopyLink}
                    >
                      <Copy className="size-3.5" />
                      <span>Copy public link</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      asChild
                      className="cursor-pointer gap-2 text-xs"
                    >
                      <a
                        href={`/f/${draft.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="size-3.5" />
                        <span>Open live form</span>
                      </a>
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer gap-2 text-xs text-destructive focus:text-destructive"
                  onSelect={onRequestDelete}
                >
                  <Trash2 className="size-3.5" />
                  <span>{isSaved ? "Delete form" : "Discard draft"}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}

        {studioView === "analytics" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onOpenTemplates}
            className="h-7 shrink-0 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs whitespace-nowrap"
          >
            <Plus className="size-3.5" />
            <span>New from Template</span>
          </Button>
        )}
      </div>
    </header>
  );
}
