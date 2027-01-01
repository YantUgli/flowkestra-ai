import { ArrowLeft, Copy, ExternalLink, Redo2, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { cn } from "@/lib/utils.ts";

/** Priority 1 (Blue): solid filled primary CTA reserved for Publish / Update Live / Save Post / + New ... */
export const STUDIO_PRIMARY_CTA =
  "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 shadow-xs";

/** Priority 1 (Blue): active formatting icon button / canvas toggle */
export const STUDIO_ACTIVE_BTN = "bg-blue-600 text-white hover:bg-blue-700";

export const STUDIO_ACTIVE_SOFT = "bg-blue-600/15 text-blue-600 dark:text-blue-400";

/** Priority 2 (Green): outline-only badge / button for Live / Active / Published / Ready */
export const STUDIO_GREEN_OUTLINE =
  "border-emerald-500/60 bg-transparent text-emerald-600 dark:border-emerald-500/50 dark:text-emerald-400";

/** Priority 3 (Orange): outline-only badge / button for Unsaved / Caution / AI Undo highlight */
export const STUDIO_ORANGE_OUTLINE =
  "border-amber-500/65 bg-transparent text-amber-600 hover:bg-amber-500/10 dark:border-amber-500/55 dark:text-amber-400";

export function StudioBackButton({
  onClick,
  disabled = false,
  className,
}: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "h-8 cursor-pointer gap-1.5 px-2 text-xs font-medium text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      <ArrowLeft className="size-3.5" />
      <span>Back</span>
    </Button>
  );
}

/** Minimalist custom slider styled like pro design suites (3px neutral rail, crisp blue fill, subtle white thumb). */
export function StudioSlider({
  min,
  max,
  step = 1,
  value,
  onChange,
  label,
  showValue = false,
  valueSuffix = "",
  ariaLabel,
  "aria-label": ariaLabelProp,
  className,
}: {
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (next: number) => void;
  label?: string;
  showValue?: boolean;
  valueSuffix?: string;
  ariaLabel?: string;
  "aria-label"?: string;
  className?: string;
}) {
  const span = Math.max(0.0001, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));
  const resolvedAriaLabel = ariaLabel ?? ariaLabelProp ?? label ?? "Slider";

  return (
    <div className={cn("flex items-center gap-2 select-none", className)}>
      {label && (
        <span className="shrink-0 text-[11px] text-muted-foreground">
          {label}
        </span>
      )}
      <div className="relative flex h-5 min-w-12 flex-1 items-center">
        <div className="h-[3px] w-full overflow-hidden rounded-full bg-border">
          <div
            className="h-full rounded-full bg-blue-600 transition-[width] duration-75"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div
          className="pointer-events-none absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-blue-600 bg-white shadow-xs"
          style={{ left: `${pct}%` }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={resolvedAriaLabel}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </div>
      {showValue && (
        <span className="shrink-0 text-right font-mono text-[11px] text-muted-foreground tabular-nums">
          {value}
          {valueSuffix}
        </span>
      )}
    </div>
  );
}

/** Shared Undo / Redo button pair for Studio toolbars with optional AI-update highlight. */
export function StudioUndoRedoControls({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  highlightUndo = false,
  className,
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  highlightUndo?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!canUndo}
        onClick={onUndo}
        className={cn(
          "h-8 cursor-pointer gap-1.5 text-xs",
          highlightUndo && canUndo && STUDIO_ORANGE_OUTLINE,
        )}
        aria-label="Undo"
      >
        <Undo2 className="size-3.5" />
        <span>Undo</span>
      </Button>
      <Button
        type="button"
        size="icon"
        variant="outline"
        disabled={!canRedo}
        onClick={onRedo}
        className="size-8 cursor-pointer"
        aria-label="Redo"
      >
        <Redo2 className="size-3.5" />
      </Button>
    </div>
  );
}

/** Copyable live-status share link card reused across Growth Studios. */
export function StudioShareUrlBox({
  label,
  helper,
  url,
  isSaved,
  isDirty,
  onCopy,
  copyLabel = "Copy Link",
  liveLabel = "Live & Ready",
  unsavedSavedLabel = "Save changes to update",
  unsavedNewLabel = "Click Create to activate",
  openTitleSaved = "Open live link",
  openTitleUnsaved = "Create link first to test",
  className,
}: {
  label: string;
  helper?: string;
  url: string;
  isSaved: boolean;
  isDirty: boolean;
  onCopy: () => void;
  copyLabel?: string;
  liveLabel?: string;
  unsavedSavedLabel?: string;
  unsavedNewLabel?: string;
  openTitleSaved?: string;
  openTitleUnsaved?: string;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 space-y-2.5 rounded-xl border bg-card p-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{label}</p>
          {helper && <p className="text-xs text-muted-foreground">{helper}</p>}
        </div>
        {isSaved && !isDirty ? (
          <Badge
            variant="outline"
            className={cn("text-[11px]", STUDIO_GREEN_OUTLINE)}
          >
            {liveLabel}
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className={cn("text-[11px]", STUDIO_ORANGE_OUTLINE)}
          >
            {isSaved ? unsavedSavedLabel : unsavedNewLabel}
          </Badge>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <Input
          readOnly
          value={url}
          className="h-8 min-w-0 flex-1 font-mono text-xs"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 shrink-0 cursor-pointer gap-1.5 text-xs"
          onClick={onCopy}
        >
          <Copy className="size-3.5" />
          <span>{copyLabel}</span>
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          asChild={isSaved}
          disabled={!isSaved}
          className="size-8 shrink-0"
          title={isSaved ? openTitleSaved : openTitleUnsaved}
          aria-label={openTitleSaved}
        >
          {isSaved ? (
            <a href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3.5" />
            </a>
          ) : (
            <span>
              <ExternalLink className="size-3.5 opacity-40" />
            </span>
          )}
        </Button>
      </div>
    </div>
  );
}
