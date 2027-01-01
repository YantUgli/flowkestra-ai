import type { FocusEventHandler, ReactNode } from "react";
import { Check, Download } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import NotionBlockEditor from "@/components/lazy-notion-block-editor.tsx";
import { downloadTextBlob } from "../_lib/doc-visual-meta.ts";

/** Reusable markdown editor view shared by ROOM.md and KNOWLEDGE.md in RoomFileCabinet. */
export default function RoomBrainMarkdownEditor({
  editorKey,
  filename,
  downloadFilename,
  description,
  icon,
  headerBadge,
  bannerSlot,
  value,
  getDownloadText,
  disabled,
  loading,
  saving,
  dirty,
  saveError,
  onRetrySave,
  onSaveNow,
  onBlurCapture,
  onChange,
}: {
  editorKey: string;
  filename: string;
  downloadFilename: string;
  description: string;
  icon?: ReactNode;
  headerBadge?: ReactNode;
  bannerSlot?: ReactNode;
  value: string;
  getDownloadText?: () => string;
  disabled?: boolean;
  loading: boolean;
  saving: boolean;
  dirty: boolean;
  saveError: string | null;
  onRetrySave: () => void;
  onSaveNow?: () => void;
  onBlurCapture?: FocusEventHandler<HTMLElement>;
  onChange: (nextMarkdown: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
        <div>
          <div className="flex items-center gap-2">
            {icon}
            <h2 className="font-mono text-sm font-semibold">{filename}</h2>
            {headerBadge}
          </div>
          <p className="pt-0.5 text-xs text-muted-foreground">{description}</p>
        </div>

        <div className="flex items-center gap-2">
          {!disabled && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              {saveError ? (
                <button
                  type="button"
                  onClick={onRetrySave}
                  className="cursor-pointer text-destructive hover:underline"
                  title={saveError}
                >
                  Save failed · Retry
                </button>
              ) : saving ? (
                <>
                  <Spinner className="size-3" />
                  <span>Saving...</span>
                </>
              ) : dirty ? (
                <button
                  type="button"
                  onClick={onSaveNow ?? onRetrySave}
                  title="Saves automatically when you leave — click to save now"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-0.5 text-amber-600 hover:bg-foreground/5 dark:text-amber-400"
                >
                  <span className="size-1.5 rounded-full bg-amber-500" />
                  <span>Unsaved</span>
                </button>
              ) : (
                <>
                  <Check className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
                  <span>Saved</span>
                </>
              )}
            </span>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => downloadTextBlob(getDownloadText ? getDownloadText() : value, downloadFilename)}
            className="h-7 cursor-pointer gap-1.5 text-xs"
          >
            <Download className="size-3.5" strokeWidth={1.75} />
            Download {filename}
          </Button>
        </div>
      </div>

      {bannerSlot}

      <div
        onBlurCapture={onBlurCapture}
        className="min-h-[380px] overflow-hidden rounded-xl border bg-card"
      >
        {loading ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        ) : (
          <NotionBlockEditor
            key={editorKey}
            frameless
            fullWidth
            value={value}
            disabled={disabled}
            onChange={onChange}
            quoteSourceLabel={filename}
          />
        )}
      </div>
    </div>
  );
}
