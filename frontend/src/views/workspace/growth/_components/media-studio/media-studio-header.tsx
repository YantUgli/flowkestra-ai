import { useState } from "react";
import {
  ArrowLeft,
  BookmarkPlus,
  CalendarDays,
  Check,
  ChevronDown,
  Download,
  FolderKanban,
  MoreHorizontal,
  Pencil,
  Sparkles,
  Trash2,
} from "lucide-react";
import { StudioUndoRedoControls } from "@/components/studio-ui.tsx";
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
import type { SocialStatus } from "../social-templates.ts";
import {
  CALM_PILL_TAB_ACTIVE,
  CALM_PILL_TAB_INACTIVE,
  MEDIA_STATUS_LABELS,
  type MediaEditorMode,
  type MediaPostFormState,
} from "./media-studio-types.ts";

const ORDERED_STATUSES: SocialStatus[] = [
  "idea",
  "draft",
  "needs_review",
  "approved",
  "scheduled",
  "failed",
  "published",
];

const STATUS_DOT_STYLES: Record<SocialStatus, string> = {
  idea: "border-[1.5px] border-muted-foreground/60 bg-transparent",
  draft: "bg-muted-foreground/70",
  needs_review: "bg-amber-500",
  approved: "bg-emerald-500",
  scheduled: "bg-primary",
  failed: "bg-rose-500",
  published: "bg-emerald-500",
};

export type MediaStudioHeaderProps = {
  formState: MediaPostFormState;
  editorMode?: MediaEditorMode;
  viewMode?: "preview" | "edit";
  editingPostId: string | null;
  campaignName?: string;
  showTitle?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  aiUndoHighlight: boolean;
  saving: boolean;
  exporting: boolean;
  dirty: boolean;
  onBack: () => void;
  onRename: (nextTitle: string) => void;
  onStatusChange: (nextStatus: SocialStatus) => void;
  onEditorModeChange?: (mode: MediaEditorMode) => void;
  onViewModeChange?: (mode: "preview" | "edit") => void;
  onOpenSchedule?: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onAskAi: () => void;
  onExportCurrentSlide: () => void;
  onExportAllSlides: () => void;
  onSave: () => void;
  onSaveAsTemplate: () => void;
  onOpenCalendar: () => void;
  onRequestDelete: () => void;
};

export function MediaStudioHeader({
  formState,
  editorMode,
  viewMode,
  editingPostId,
  campaignName,
  showTitle = true,
  canUndo,
  canRedo,
  aiUndoHighlight,
  saving,
  exporting,
  dirty,
  onBack,
  onRename,
  onStatusChange,
  onEditorModeChange,
  onViewModeChange,
  onOpenSchedule,
  onUndo,
  onRedo,
  onAskAi,
  onExportCurrentSlide,
  onExportAllSlides,
  onSave,
  onSaveAsTemplate,
  onOpenCalendar,
  onRequestDelete,
}: MediaStudioHeaderProps) {
  const [titleDraft, setTitleDraft] = useState<string | null>(null);

  const commitTitle = () => {
    if (titleDraft === null) return;
    const clean = titleDraft.trim().slice(0, 120);
    if (clean && clean !== formState.title) {
      onRename(clean);
    }
    setTitleDraft(null);
  };

  const slideCount = formState.slides.length;
  const isSavedClean = Boolean(editingPostId) && !dirty;
  const displayTitle = formState.title.trim() || "Untitled post";
  const statusDotClass = STATUS_DOT_STYLES[formState.status];
  const usesViewModeToggle = Boolean(onViewModeChange);
  const activeViewMode = viewMode ?? "preview";
  const showFallbackEditorMode =
    !usesViewModeToggle && Boolean(editorMode && onEditorModeChange);

  return (
    <header className="@container flex h-12 shrink-0 items-center justify-between gap-1.5 border-b border-border/70 bg-background px-2.5 sm:px-4">
      {/* Left: Back, status pill, inline title, single unsaved dot, campaign & undo/redo */}
      <div className="flex min-w-0 items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={saving}
          onClick={onBack}
          title="Back to Media Studio"
          aria-label="Back to Media Studio"
          className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-1.5 text-xs font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          <span className="hidden @[600px]:inline">Media Studio</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Change post status (currently ${MEDIA_STATUS_LABELS[formState.status]})`}
              className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border/80 bg-card px-2 text-[11px] font-medium whitespace-nowrap text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span
                aria-hidden="true"
                className={cn("size-1.5 rounded-full", statusDotClass)}
              />
              <span>{MEDIA_STATUS_LABELS[formState.status]}</span>
              <ChevronDown className="size-3 opacity-65" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-44">
            {ORDERED_STATUSES.map((status) => {
              const selected = status === formState.status;
              return (
                <DropdownMenuItem
                  key={status}
                  className="cursor-pointer justify-between"
                  onClick={() => onStatusChange(status)}
                >
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 rounded-full",
                        STATUS_DOT_STYLES[status],
                      )}
                    />
                    <span>{MEDIA_STATUS_LABELS[status]}</span>
                  </span>
                  {selected && <Check className="size-3.5 text-primary" />}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        {showTitle &&
          (titleDraft !== null ? (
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
              aria-label="Post title"
              className="h-7 w-40 min-w-0 max-w-[220px] rounded-md px-2 text-xs font-medium sm:w-48"
            />
          ) : (
            <button
              type="button"
              onClick={() => setTitleDraft(formState.title)}
              title={`Rename "${displayTitle}"`}
              aria-label={`Rename post "${displayTitle}"`}
              className="group hidden min-w-0 max-w-[200px] cursor-text items-center gap-1 rounded-md px-1 py-0.5 text-left text-xs hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none @[760px]:flex"
            >
              <span className="truncate font-medium text-foreground">
                {displayTitle}
              </span>
              <Pencil className="size-3 shrink-0 text-muted-foreground/70 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100" />
            </button>
          ))}

        {dirty && (
          <span
            title="Unsaved changes"
            className="inline-flex shrink-0 items-center gap-1 text-[11px] whitespace-nowrap text-amber-600 dark:text-amber-400"
          >
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-amber-500"
            />
            <span className="hidden @[800px]:inline">Unsaved</span>
          </span>
        )}

        {campaignName && (
          <span
            title={`Campaign: ${campaignName}`}
            className="hidden max-w-[150px] shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/70 px-2 py-0.5 text-[11px] text-muted-foreground @[1080px]:inline-flex"
          >
            <FolderKanban className="size-3 shrink-0 opacity-70" />
            <span className="truncate">{campaignName}</span>
          </span>
        )}

        {(canUndo || canRedo) && (
          <div className="shrink-0">
            <StudioUndoRedoControls
              canUndo={canUndo}
              canRedo={canRedo}
              onUndo={onUndo}
              onRedo={onRedo}
              highlightUndo={aiUndoHighlight}
            />
          </div>
        )}
      </div>

      {/* Right: Preview/Edit (or Simple/Fine-Tune), Ask GIA, Save, Schedule & Overflow */}
      <div className="flex shrink-0 items-center gap-1.5">
        {usesViewModeToggle && (
          <div
            role="group"
            aria-label="Post view mode"
            className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-lg bg-foreground/[0.04] p-0.5"
          >
            {(
              [
                { id: "preview", label: "Preview" },
                { id: "edit", label: "Edit" },
              ] as const
            ).map((option) => {
              const active = activeViewMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onViewModeChange?.(option.id)}
                  className={cn(
                    "inline-flex h-6 shrink-0 cursor-pointer items-center rounded-md px-2 text-xs whitespace-nowrap transition-colors",
                    active ? CALM_PILL_TAB_ACTIVE : CALM_PILL_TAB_INACTIVE,
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        )}

        {showFallbackEditorMode && (
          <div
            role="group"
            aria-label="Editor mode"
            className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-lg bg-foreground/[0.04] p-0.5"
          >
            {(
              [
                { id: "simple", label: "Simple" },
                { id: "finetune", label: "Fine-Tune" },
              ] as const
            ).map((option) => {
              const active = editorMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onEditorModeChange?.(option.id)}
                  className={cn(
                    "inline-flex h-6 shrink-0 cursor-pointer items-center rounded-md px-2 text-xs whitespace-nowrap transition-colors",
                    active ? CALM_PILL_TAB_ACTIVE : CALM_PILL_TAB_INACTIVE,
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        )}

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onAskAi}
          title="Ask GIA"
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
          disabled={saving}
          onClick={onSave}
          className={cn(
            "h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2.5 text-xs whitespace-nowrap",
            isSavedClean
              ? "text-muted-foreground"
              : "border-primary/45 bg-primary/10 font-medium text-foreground hover:bg-primary/15",
          )}
        >
          {saving ? (
            <Spinner className="size-3" />
          ) : isSavedClean ? (
            <Check className="size-3 text-emerald-500" />
          ) : null}
          <span>{saving ? "Saving…" : isSavedClean ? "Saved" : "Save"}</span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant="default"
          disabled={saving}
          title="Send artwork to Posting Calendar Inbox (stays in editor)"
          data-omni-effect={
            onOpenSchedule
              ? "Konten disimpan lalu langsung dikirim ke Posting Calendar Inbox, tanpa memilih tanggal."
              : undefined
          }
          onClick={() =>
            onOpenSchedule ? onOpenSchedule() : onOpenCalendar()
          }
          className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-3 text-xs font-semibold whitespace-nowrap"
        >
          <span>Schedule</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              aria-label="More post actions"
              title="More post actions"
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem
              className="cursor-pointer"
              disabled={exporting || slideCount === 0}
              onClick={onExportCurrentSlide}
            >
              <Download className="size-3.5" />
              <span>Export this slide (PNG)</span>
            </DropdownMenuItem>
            {slideCount > 1 && (
              <DropdownMenuItem
                className="cursor-pointer"
                disabled={exporting}
                onClick={onExportAllSlides}
              >
                <Download className="size-3.5" />
                <span>Export all {slideCount} slides (PNG)</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="cursor-pointer"
              onClick={onSaveAsTemplate}
            >
              <BookmarkPlus className="size-3.5" />
              <span>Save as Brand Template</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              className="cursor-pointer"
              onClick={onOpenCalendar}
            >
              <CalendarDays className="size-3.5" />
              <span>Open Posting Calendar</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              className="cursor-pointer"
              onClick={onRequestDelete}
            >
              <Trash2 className="size-3.5" />
              <span>{editingPostId ? "Delete post" : "Discard draft"}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
