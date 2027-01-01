import React, { useEffect, useRef, useState } from "react";

export interface CanvaInlineTextProps {
  enabled?: boolean;
  selected?: boolean;
  label: string;
  value: string;
  multiline?: boolean;
  placeholder?: string;
  onSelect?: () => void;
  onCommit: (next: string) => void;
  className?: string;
  children: React.ReactNode;
}

/**
 * Direct Canva-style inline text wrapper for studio previews.
 * When `enabled` is false (e.g. public embeds or Test Live mode), renders `children` directly
 * with zero wrapper markup so live behavior and styling stay untouched.
 */
export function CanvaInlineText({
  enabled = false,
  selected = false,
  label,
  value,
  multiline = false,
  placeholder,
  onSelect,
  onCommit,
  className = "",
  children,
}: CanvaInlineTextProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) return;
    const node = multiline ? textareaRef.current : inputRef.current;
    if (node) {
      node.focus();
      node.select();
    }
  }, [editing, multiline]);

  if (!enabled) {
    return <>{children}</>;
  }

  const commitDraft = () => {
    setEditing(false);
    const trimmed = draft;
    if (trimmed !== value) {
      onCommit(trimmed);
    }
  };

  const cancelDraft = () => {
    setDraft(value);
    setEditing(false);
  };

  if (editing) {
    const sharedEditorClass =
      "w-full rounded-md bg-black/80 px-2 py-1 text-inherit font-inherit leading-inherit tracking-inherit text-white shadow-lg outline-none ring-2 ring-blue-600";
    return (
      <div
        className={`relative ${className}`}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <span className="pointer-events-none -top-5 left-0 absolute z-30 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white shadow">
          Editing {label}
        </span>
        {multiline ? (
          <textarea
            ref={textareaRef}
            value={draft}
            rows={Math.max(2, Math.min(6, draft.split("\n").length + 1))}
            placeholder={placeholder}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                cancelDraft();
              } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                commitDraft();
              }
            }}
            className={`${sharedEditorClass} resize-y`}
          />
        ) : (
          <input
            ref={inputRef}
            type="text"
            value={draft}
            placeholder={placeholder}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                cancelDraft();
              } else if (e.key === "Enter") {
                e.preventDefault();
                commitDraft();
              }
            }}
            className={sharedEditorClass}
          />
        )}
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      title={`Click to select ${label}, double-click to edit`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.();
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onSelect?.();
        setDraft(value);
        setEditing(true);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          onSelect?.();
          setDraft(value);
          setEditing(true);
        }
      }}
      className={`group/canva relative cursor-text rounded-md transition-all ${
        selected
          ? "ring-2 ring-blue-600 ring-offset-1 ring-offset-transparent"
          : "hover:ring-1 hover:ring-blue-500/70"
      } ${className}`}
    >
      <span
        className={`pointer-events-none absolute -top-5 left-0 z-20 whitespace-nowrap rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white shadow transition-opacity ${
          selected ? "opacity-100" : "opacity-0 group-hover/canva:opacity-90"
        }`}
      >
        {label}
      </span>
      {children}
    </div>
  );
}

export interface CanvaCornerDropZonesProps {
  activeDrag: boolean;
  currentPosition: "bottom_left" | "bottom_right";
  onDropCorner: (pos: "bottom_left" | "bottom_right") => void;
}

/**
 * Corner snap drop-zones displayed while dragging a floating bubble widget inside a studio preview.
 */
export function CanvaCornerDropZones({
  activeDrag,
  currentPosition,
  onDropCorner,
}: CanvaCornerDropZonesProps) {
  if (!activeDrag) return null;

  const zones: Array<{ pos: "bottom_left" | "bottom_right"; label: string; align: string }> = [
    { pos: "bottom_left", label: "Snap Bottom Left", align: "left-3 bottom-3" },
    { pos: "bottom_right", label: "Snap Bottom Right", align: "right-3 bottom-3" },
  ];

  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      {zones.map((zone) => {
        const isCurrent = currentPosition === zone.pos;
        return (
          <div
            key={zone.pos}
            data-corner-drop-zone={zone.pos}
            onDragOver={(e) => {
              e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onDropCorner(zone.pos);
            }}
            onMouseUp={(e) => {
              e.stopPropagation();
              onDropCorner(zone.pos);
            }}
            className={`pointer-events-auto absolute ${zone.align} flex h-14 w-36 items-center justify-center rounded-xl border-2 border-dashed text-[11px] font-semibold transition-all ${
              isCurrent
                ? "border-blue-600 bg-blue-600/20 text-white shadow-lg"
                : "border-white/50 bg-black/50 text-white/85 hover:border-blue-500 hover:bg-blue-600/15"
            }`}
          >
            {zone.label}
          </div>
        );
      })}
    </div>
  );
}
