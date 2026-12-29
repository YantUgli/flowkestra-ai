"use client";

import { useEffect, useRef, useState } from "react";
import { useAppState } from "./AppContext";
import { IconClose } from "./icons";
import { computeToastStackPose } from "./motionPhysics";

function ToastCard({
  id,
  message,
  undoLabel,
  onUndo,
  indexFromFront,
  expanded,
  paused,
  onDismiss,
}: {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
  indexFromFront: number;
  expanded: boolean;
  paused: boolean;
  onDismiss: (id: string) => void;
}) {
  const remainingRef = useRef(6000);
  const startedRef = useRef(0);

  useEffect(() => {
    if (paused) return;
    startedRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(id);
    }, remainingRef.current);

    const onVisibility = () => {
      if (document.hidden) {
        remainingRef.current = Math.max(
          800,
          remainingRef.current - (Date.now() - startedRef.current),
        );
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      remainingRef.current = Math.max(
        800,
        remainingRef.current - (Date.now() - startedRef.current),
      );
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [id, onDismiss, paused]);

  const pose = computeToastStackPose(indexFromFront, expanded);

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        zIndex: pose.zIndex,
        opacity: pose.opacity,
        transform: `translate3d(0, ${pose.translateY}px, 0) scale(${pose.scale})`,
        transformOrigin: "bottom center",
      }}
      className="fk-toast-root fk-toast-enter pointer-events-auto col-start-1 row-start-1 flex items-center justify-between gap-3 overflow-hidden rounded-[10px] border border-[var(--fk-toast-border)] bg-[var(--fk-toast-bg)] px-4 py-2.5 text-[13px] text-[#F8FAFC] shadow-[var(--fk-shadow-float)] transition-[transform,opacity] duration-[200ms] ease-[var(--fk-ease-flow)] motion-reduce:transition-none"
    >
      <p className="min-w-0 leading-snug">{message}</p>
      <div className="flex shrink-0 items-center gap-1.5">
        {onUndo ? (
          <button
            type="button"
            onClick={() => {
              onUndo();
              onDismiss(id);
            }}
            className="fk-interactive fk-pressable min-h-[36px] rounded-[8px] px-2.5 text-sm font-semibold text-[var(--fk-green-300)] hover:bg-white/10"
          >
            {undoLabel ?? "Urungkan"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => onDismiss(id)}
          aria-label="Tutup pemberitahuan"
          className="fk-hit-slop inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#CBD5E1] hover:bg-white/10 hover:text-white"
        >
          <IconClose className="h-4 w-4" />
        </button>
      </div>
      <div
        aria-hidden="true"
        style={{ animationPlayState: paused ? "paused" : "running" }}
        className="fk-toast-progress pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--fk-blue-500)]/80"
      />
    </div>
  );
}

export function UndoToast() {
  const { toasts, dismissToast } = useAppState();
  const [expanded, setExpanded] = useState(false);

  if (toasts.length === 0) return null;

  return (
    <div
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocusCapture={() => setExpanded(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setExpanded(false);
        }
      }}
      className="fk-safe-toast fk-fade-group pointer-events-none fixed z-50 grid items-end sm:w-[420px] sm:max-w-[calc(100vw-2rem)]"
    >
      {toasts.map((item, idx) => (
        <ToastCard
          key={item.id}
          id={item.id}
          message={item.message}
          undoLabel={item.undoLabel}
          onUndo={item.onUndo}
          indexFromFront={idx}
          expanded={expanded}
          paused={expanded}
          onDismiss={dismissToast}
        />
      ))}
    </div>
  );
}
