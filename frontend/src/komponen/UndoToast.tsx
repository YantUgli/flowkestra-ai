"use client";

import { useEffect, useRef } from "react";
import { useAppState } from "./AppContext";
import { IconClose } from "./icons";

export function UndoToast() {
  const { toast, dismissToast } = useAppState();
  const pausedRef = useRef(false);

  useEffect(() => {
    if (!toast) return;
    let remaining = 6000;
    let startedAt = Date.now();
    let timer = window.setTimeout(() => {
      if (!pausedRef.current) dismissToast();
    }, remaining);

    const handleVisibility = () => {
      if (pausedRef.current) return;
      if (document.hidden) {
        remaining = Math.max(800, remaining - (Date.now() - startedAt));
        window.clearTimeout(timer);
      } else {
        startedAt = Date.now();
        timer = window.setTimeout(() => dismissToast(), remaining);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [dismissToast, toast]);

  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
      onFocusCapture={() => {
        pausedRef.current = true;
      }}
      onBlurCapture={() => {
        pausedRef.current = false;
      }}
      className="fk-toast-root fk-safe-toast fk-fade-group fk-toast-enter fixed z-50 flex items-center justify-between gap-3 overflow-hidden rounded-[10px] border border-[var(--fk-toast-border)] bg-[var(--fk-toast-bg)] px-4 py-2.5 text-[13px] text-[#F8FAFC] shadow-[var(--fk-shadow-float)] sm:max-w-[440px]"
    >
      <p className="min-w-0 leading-snug">{toast.message}</p>
      <div className="flex shrink-0 items-center gap-1.5">
        {toast.onUndo ? (
          <button
            type="button"
            onClick={() => {
              toast.onUndo?.();
              dismissToast();
            }}
            className="fk-interactive fk-pressable min-h-[36px] rounded-[8px] px-2.5 text-sm font-semibold text-[var(--fk-green-300)] hover:bg-white/10"
          >
            {toast.undoLabel ?? "Urungkan"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={dismissToast}
          aria-label="Tutup pemberitahuan"
          className="fk-hit-slop inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#CBD5E1] hover:bg-white/10 hover:text-white"
        >
          <IconClose className="h-4 w-4" />
        </button>
      </div>
      <div
        key={toast.id}
        aria-hidden="true"
        className="fk-toast-progress pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--fk-blue-500)]/80"
      />
    </div>
  );
}
