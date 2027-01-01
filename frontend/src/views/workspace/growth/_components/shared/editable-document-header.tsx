import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

const MAX_TITLE_LEN = 120;
const MAX_SUBTITLE_LEN = 320;

export type DocumentMetadataPatch = {
  title?: string;
  reportSubtitle?: string;
};

export type EditableDocumentHeaderProps = {
  title: string;
  reportSubtitle?: string;
  workingTip?: string;
  canEdit: boolean;
  onUpdateMetadata?: (patch: DocumentMetadataPatch) => Promise<void>;
  size?: "default" | "present";
  titlePlaceholder?: string;
  subtitlePlaceholder?: string;
  addSubtitleLabel?: string;
};

/**
 * Calm inline-editable Title and reader-facing Report Description for
 * Strategy Room plans and Client Briefs. Keeps starter working tips visually
 * separate so editor guidance never gets mistaken for printed PDF copy.
 */
export function EditableDocumentHeader({
  title,
  reportSubtitle,
  workingTip,
  canEdit,
  onUpdateMetadata,
  size = "default",
  titlePlaceholder = "Document title",
  subtitlePlaceholder = "Write a short description for readers (shown on this page and in exported PDFs)…",
  addSubtitleLabel = "Add report description",
}: EditableDocumentHeaderProps) {
  const canInlineEdit = Boolean(canEdit && onUpdateMetadata);
  const serverSubtitle = reportSubtitle?.trim() ?? "";
  const cleanWorkingTip = workingTip?.trim() ?? "";

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(title);
  const [savingTitle, setSavingTitle] = useState(false);
  const [savedTitle, setSavedTitle] = useState(false);

  const [editingSubtitle, setEditingSubtitle] = useState(false);
  const [subtitleDraft, setSubtitleDraft] = useState(serverSubtitle);
  const [savingSubtitle, setSavingSubtitle] = useState(false);
  const [savedSubtitle, setSavedSubtitle] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const subtitleInputRef = useRef<HTMLTextAreaElement | null>(null);
  const cancelTitleRef = useRef(false);
  const cancelSubtitleRef = useRef(false);
  const savedTitleTimerRef = useRef<number | null>(null);
  const savedSubtitleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTitleTimerRef.current !== null) {
        window.clearTimeout(savedTitleTimerRef.current);
      }
      if (savedSubtitleTimerRef.current !== null) {
        window.clearTimeout(savedSubtitleTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (editingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [editingTitle]);

  useEffect(() => {
    if (editingSubtitle) {
      const el = subtitleInputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }
  }, [editingSubtitle]);

  const flashSavedTitle = useCallback(() => {
    setSavedTitle(true);
    if (savedTitleTimerRef.current !== null) {
      window.clearTimeout(savedTitleTimerRef.current);
    }
    savedTitleTimerRef.current = window.setTimeout(() => {
      setSavedTitle(false);
      savedTitleTimerRef.current = null;
    }, 1600);
  }, []);

  const flashSavedSubtitle = useCallback(() => {
    setSavedSubtitle(true);
    if (savedSubtitleTimerRef.current !== null) {
      window.clearTimeout(savedSubtitleTimerRef.current);
    }
    savedSubtitleTimerRef.current = window.setTimeout(() => {
      setSavedSubtitle(false);
      savedSubtitleTimerRef.current = null;
    }, 1600);
  }, []);

  const beginEditTitle = () => {
    if (!canInlineEdit || savingTitle) return;
    cancelTitleRef.current = false;
    setTitleDraft(title);
    setEditingTitle(true);
  };

  const commitTitle = async () => {
    if (cancelTitleRef.current) {
      cancelTitleRef.current = false;
      return;
    }
    const next = titleDraft.trim().slice(0, MAX_TITLE_LEN);
    if (!next) {
      toast.info("Title cannot be empty.");
      setTitleDraft(title);
      setEditingTitle(false);
      return;
    }
    if (next === title.trim() || !onUpdateMetadata) {
      setEditingTitle(false);
      return;
    }
    setSavingTitle(true);
    try {
      await onUpdateMetadata({ title: next });
      setEditingTitle(false);
      flashSavedTitle();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update title."));
    } finally {
      setSavingTitle(false);
    }
  };

  const cancelTitle = () => {
    cancelTitleRef.current = true;
    setTitleDraft(title);
    setEditingTitle(false);
  };

  const beginEditSubtitle = () => {
    if (!canInlineEdit || savingSubtitle) return;
    cancelSubtitleRef.current = false;
    setSubtitleDraft(serverSubtitle);
    setEditingSubtitle(true);
  };

  const commitSubtitle = async () => {
    if (cancelSubtitleRef.current) {
      cancelSubtitleRef.current = false;
      return;
    }
    const next = subtitleDraft.trim().slice(0, MAX_SUBTITLE_LEN);
    if (next === serverSubtitle || !onUpdateMetadata) {
      setEditingSubtitle(false);
      return;
    }
    setSavingSubtitle(true);
    try {
      await onUpdateMetadata({ reportSubtitle: next });
      setEditingSubtitle(false);
      flashSavedSubtitle();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update description."));
    } finally {
      setSavingSubtitle(false);
    }
  };

  const cancelSubtitle = () => {
    cancelSubtitleRef.current = true;
    setSubtitleDraft(serverSubtitle);
    setEditingSubtitle(false);
  };

  const titleClass = size === "present" ? "text-2xl" : "text-xl";

  return (
    <div className="min-w-0 space-y-1.5">
      {/* Editable Title */}
      {editingTitle ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            ref={titleInputRef}
            value={titleDraft}
            maxLength={MAX_TITLE_LEN}
            disabled={savingTitle}
            placeholder={titlePlaceholder}
            aria-label="Document title"
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={() => void commitTitle()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void commitTitle();
              } else if (e.key === "Escape") {
                e.preventDefault();
                cancelTitle();
              }
            }}
            className={cn(
              "h-9 min-w-[220px] flex-1 rounded-lg border-border/80 bg-background font-serif font-semibold tracking-tight focus-visible:border-primary/60",
              size === "present" ? "text-lg" : "text-base",
            )}
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={savingTitle}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void commitTitle()}
            className="h-8 shrink-0 cursor-pointer gap-1 rounded-lg px-2.5 text-xs"
          >
            {savingTitle ? <Spinner className="size-3" /> : <Check className="size-3" />}
            <span>{savingTitle ? "Saving…" : "Save"}</span>
          </Button>
        </div>
      ) : canInlineEdit ? (
        <div className="group flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={beginEditTitle}
            title="Click to rename"
            className="flex min-w-0 cursor-text items-center gap-2 rounded-md text-left transition-colors hover:text-foreground/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <h1
              className={cn(
                "font-serif font-semibold tracking-tight text-foreground",
                titleClass,
              )}
            >
              {title}
            </h1>
            <Pencil className="size-3.5 shrink-0 text-muted-foreground/70 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100" />
          </button>
          {savingTitle && <Spinner className="size-3 shrink-0 text-muted-foreground" />}
          {!savingTitle && savedTitle && (
            <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] text-muted-foreground">
              <Check className="size-3 text-emerald-500" />
              <span>Saved</span>
            </span>
          )}
        </div>
      ) : (
        <h1
          className={cn(
            "font-serif font-semibold tracking-tight text-foreground",
            titleClass,
          )}
        >
          {title}
        </h1>
      )}

      {/* Editable Reader-Facing Report Description */}
      {editingSubtitle ? (
        <div className="space-y-1.5 pt-0.5">
          <Textarea
            ref={subtitleInputRef}
            value={subtitleDraft}
            maxLength={MAX_SUBTITLE_LEN}
            disabled={savingSubtitle}
            placeholder={subtitlePlaceholder}
            aria-label="Report description"
            rows={2}
            onChange={(e) => setSubtitleDraft(e.target.value)}
            onBlur={() => void commitSubtitle()}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void commitSubtitle();
              } else if (e.key === "Escape") {
                e.preventDefault();
                cancelSubtitle();
              }
            }}
            className="min-h-[58px] resize-y rounded-lg border-border/80 bg-background text-xs leading-relaxed focus-visible:border-primary/60"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground/80">
              Shown under the title and in exported PDFs · Leave blank to hide · Esc to cancel
            </p>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={savingSubtitle}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => void commitSubtitle()}
              className="h-6 cursor-pointer gap-1 rounded-md px-2 text-[11px]"
            >
              {savingSubtitle ? <Spinner className="size-3" /> : <Check className="size-3" />}
              <span>{savingSubtitle ? "Saving…" : "Done"}</span>
            </Button>
          </div>
        </div>
      ) : serverSubtitle ? (
        <div className="group flex min-w-0 items-start gap-2">
          {canInlineEdit ? (
            <button
              type="button"
              onClick={beginEditSubtitle}
              title="Click to edit report description"
              className="flex min-w-0 cursor-text items-start gap-1.5 rounded-md text-left text-xs leading-relaxed text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span>{serverSubtitle}</span>
              <Pencil className="mt-0.5 size-3 shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100" />
            </button>
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {serverSubtitle}
            </p>
          )}
          {!savingSubtitle && savedSubtitle && (
            <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] text-muted-foreground">
              <Check className="size-3 text-emerald-500" />
              <span>Saved</span>
            </span>
          )}
        </div>
      ) : (
        canInlineEdit && (
          <button
            type="button"
            onClick={beginEditSubtitle}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md py-0.5 text-[11px] text-muted-foreground/75 transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Plus className="size-3" />
            <span>{addSubtitleLabel}</span>
          </button>
        )
      )}

      {/* Quiet editor-only working tip (never printed on PDF) */}
      {cleanWorkingTip && size !== "present" && (
        <p className="text-[11px] leading-relaxed text-muted-foreground/70">
          <span className="font-medium text-muted-foreground/85">
            Editor tip (not printed on PDF):
          </span>{" "}
          {cleanWorkingTip}
        </p>
      )}
    </div>
  );
}
