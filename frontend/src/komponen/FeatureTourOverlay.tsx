"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FEATURE_TOUR_STEPS } from "@/api/settingsRag";
import { useAppState } from "./AppContext";
import { IconClose } from "./icons";
import { Badge, Button } from "./ui";

interface TargetBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function FeatureTourOverlay() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    tourOpen,
    tourStepIndex,
    closeFeatureTour,
    nextFeatureTourStep,
    prevFeatureTourStep,
    jumpFeatureTourStep,
  } = useAppState();

  const cardRef = useRef<HTMLDivElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const [targetBox, setTargetBox] = useState<TargetBox | null>(null);

  const step = FEATURE_TOUR_STEPS[tourStepIndex] ?? FEATURE_TOUR_STEPS[0];
  const isFirst = tourStepIndex === 0;
  const isLast = tourStepIndex === FEATURE_TOUR_STEPS.length - 1;

  /* Navigate automatically to the matching feature page when stepping through the tour */
  useEffect(() => {
    if (!tourOpen || !step) return;
    if (pathname !== step.route) {
      router.push(step.route);
    }
  }, [pathname, router, step, tourOpen]);

  /* Progressive enhancement with native manual Popover API and initial focus routing */
  useEffect(() => {
    const el = cardRef.current as
      | (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void })
      | null;
    if (!el) return;

    if (tourOpen) {
      try {
        if (typeof el.showPopover === "function" && !el.matches(":popover-open")) {
          el.showPopover();
        }
      } catch {
        /* Safe fallback to fixed layer positioning when popover API is unsupported */
      }
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        requestAnimationFrame(() => nextBtnRef.current?.focus());
      }
    } else {
      wasOpenRef.current = false;
      try {
        if (typeof el.hidePopover === "function" && el.matches(":popover-open")) {
          el.hidePopover();
        }
      } catch {
        /* Ignore */
      }
    }
  }, [tourOpen]);

  /* Highlight visible navigation or topbar element matching current tour target */
  useEffect(() => {
    if (!tourOpen || !step) return;

    const measure = () => {
      const candidates = document.querySelectorAll<HTMLElement>(
        `[data-tour-target="${step.targetId}"]`,
      );
      let visibleBox: TargetBox | null = null;
      candidates.forEach((node) => {
        if (visibleBox) return;
        const rect = node.getBoundingClientRect();
        if (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.right > 0 &&
          rect.left < window.innerWidth
        ) {
          visibleBox = {
            top: Math.max(4, rect.top - 4),
            left: Math.max(4, rect.left - 4),
            width: Math.min(window.innerWidth - 8, rect.width + 8),
            height: rect.height + 8,
          };
        }
      });
      setTargetBox(visibleBox);
    };

    const raf = requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 220);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [pathname, step, tourOpen]);

  /* Keyboard shortcuts while tutorial HUD is active */
  useEffect(() => {
    if (!tourOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeFeatureTour(true);
        return;
      }
      const activeTag = (document.activeElement?.tagName ?? "").toUpperCase();
      if (
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT"
      ) {
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        nextFeatureTourStep();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        prevFeatureTourStep();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeFeatureTour, nextFeatureTourStep, prevFeatureTourStep, tourOpen]);

  if (!tourOpen || !step) return null;
  const activeTargetBox = targetBox;

  return (
    <>
      {activeTargetBox ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-40 rounded-[12px] border-2 border-[var(--fk-purple-500)] bg-[var(--fk-purple-500)]/10 shadow-[0_0_0_9999px_rgba(11,16,32,0.22)] transition-all duration-200 motion-reduce:transition-none"
          style={{
            top: activeTargetBox.top,
            left: activeTargetBox.left,
            width: activeTargetBox.width,
            height: activeTargetBox.height,
          }}
        />
      ) : null}

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-step-title"
        popover="manual"
        className="fk-squircle fixed inset-auto bottom-3 right-3 z-50 m-0 w-[min(410px,calc(100vw-24px))] rounded-[18px] border border-[var(--fk-purple-200)] bg-[var(--fk-bg-card)] p-4 text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-float)] sm:bottom-5 sm:right-5 sm:p-5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="ai">
              <span className="font-numeric">
                Tur {tourStepIndex + 1}/{FEATURE_TOUR_STEPS.length}
              </span>
            </Badge>
            <span className="text-xs font-medium text-[var(--fk-text-secondary)]">
              {step.subjudul}
            </span>
          </div>
          <button
            type="button"
            onClick={() => closeFeatureTour(true)}
            aria-label="Tutup tutorial fitur"
            className="fk-hit-slop inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        {/* Game-style step progress indicator */}
        <div
          className="mt-3 flex items-center gap-1.5"
          role="group"
          aria-label="Pilih langkah tutorial"
        >
          {FEATURE_TOUR_STEPS.map((item, idx) => {
            const active = idx === tourStepIndex;
            const passed = idx < tourStepIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpFeatureTourStep(idx)}
                aria-label={`Langkah ${idx + 1}: ${item.judul}`}
                aria-current={active ? "step" : undefined}
                className={`h-2 flex-1 rounded-full transition-colors ${
                  active
                    ? "bg-[var(--fk-purple-600)]"
                    : passed
                      ? "bg-[var(--fk-blue-500)]"
                      : "bg-[var(--fk-border-default)] hover:bg-[var(--fk-border-strong)]"
                }`}
              />
            );
          })}
        </div>

        <h2
          id="tour-step-title"
          className="mt-3.5 text-lg font-bold tracking-tight text-[var(--fk-text-primary)]"
        >
          {step.judul}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--fk-text-secondary)]">
          {step.ringkasan}
        </p>

        <div className="mt-3 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 py-2 text-xs text-[var(--fk-text-primary)]">
          <span className="font-semibold text-[var(--fk-blue-700)]">
            Misi singkat:{" "}
          </span>
          <span>{step.aksiDicoba}</span>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--fk-border-default)] pt-3">
          <button
            type="button"
            onClick={() => closeFeatureTour(true)}
            className="min-h-[40px] px-1 text-xs font-semibold text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
          >
            Lewati tur
          </button>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              disabled={isFirst}
              onClick={prevFeatureTourStep}
            >
              Kembali
            </Button>
            <button
              ref={nextBtnRef}
              type="button"
              onClick={nextFeatureTourStep}
              className={`fk-interactive inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--fk-radius-control)] px-4 py-2 text-sm font-semibold text-white ${
                isLast
                  ? "bg-[var(--fk-green-700)] shadow-[var(--fk-shadow-cta)] hover:bg-[var(--fk-green-800)]"
                  : "bg-[var(--fk-purple-600)] shadow-[var(--fk-shadow-ai)] hover:bg-[var(--fk-purple-700)]"
              }`}
            >
              {isLast ? "Selesai" : "Lanjut"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
