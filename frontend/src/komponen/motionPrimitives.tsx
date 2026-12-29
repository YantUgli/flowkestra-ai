"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { IconCheck, IconChevronDown, IconTrash } from "./icons";
import {
  buildDecodeFrame,
  computeCarouselDepthPose,
  computeFanOutTransform,
  computeRubberBandOffset,
  splitOdometerTokens,
} from "./motionPhysics";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function OdometerValue({
  value,
  className = "",
}: {
  value: string;
  className?: string;
}) {
  const tokens = splitOdometerTokens(value);

  return (
    <span className={`inline-flex items-baseline whitespace-nowrap ${className}`}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="inline-flex items-baseline">
        {tokens.map((token, idx) => {
          if (token.kind === "static") {
            return (
              <span key={`s-${idx}`} className="inline-block">
                {token.char}
              </span>
            );
          }
          const digitsAfter = tokens
            .slice(idx + 1)
            .filter((t) => t.kind === "digit").length;
          const delayMs = digitsAfter * 18;
          return (
            <span
              key={`d-${idx}`}
              className="relative inline-block h-[1.15em] overflow-hidden align-baseline leading-[1.15em]"
            >
              <span
                className="fk-odo-track flex flex-col will-change-transform"
                style={{
                  transform: `translate3d(0, -${token.digit * 10}%, 0)`,
                  transitionDelay: `${delayMs}ms`,
                }}
              >
                {DIGITS.map((d) => (
                  <span key={d} className="block h-[1.15em] leading-[1.15em]">
                    {d}
                  </span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

// Writes decoded frames directly to textContent so rAF never triggers React re-renders.
export function TextDecode({
  text,
  className = "",
  durationMs = 240,
}: {
  text: string;
  className?: string;
  durationMs?: number;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = spanRef.current;
    if (!node) return;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || text.length === 0) {
      node.textContent = text;
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      node.textContent = buildDecodeFrame(text, progress);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      node.textContent = text;
    };
  }, [durationMs, text]);

  return (
    <span aria-label={text} className={className}>
      <span ref={spanRef} aria-hidden="true">
        {text}
      </span>
    </span>
  );
}

export function AnimatedCheckmark({
  className = "h-3.5 w-3.5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={`fk-check-pop shrink-0 ${className}`}
    >
      <path
        d="M3.2 8.4L6.4 11.6L12.8 4.6"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="fk-check-draw"
      />
    </svg>
  );
}

export interface AvatarFanItem {
  id: string;
  initials: string;
  label: string;
  count?: number;
}

export function AvatarFanOut({
  items,
  activeId,
  onSelect,
  label,
}: {
  items: AvatarFanItem[];
  activeId: string;
  onSelect: (id: string) => void;
  label: string;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      role="group"
      aria-label={label}
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocus={() => setExpanded(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setExpanded(false);
        }
      }}
      className="relative inline-flex h-10 items-center px-9"
    >
      {items.map((item, idx) => {
        const pose = computeFanOutTransform(idx, items.length, expanded);
        const isSelected = activeId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={isSelected}
            aria-label={`${item.label}${typeof item.count === "number" ? ` (${item.count} pesan)` : ""}`}
            title={`${item.label}${typeof item.count === "number" ? ` · ${item.count}` : ""}`}
            onClick={() => onSelect(item.id)}
            style={{
              zIndex: isSelected ? items.length + 2 : pose.zIndex,
              transform: `translate3d(${pose.x}px, ${pose.y}px, 0) rotate(${pose.rotateDeg}deg)`,
              transitionDelay: `${pose.delayMs}ms`,
            }}
            className={`fk-pressable relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-semibold transition-[transform,background-color,border-color,color] duration-[210ms] ease-[var(--fk-ease-flow)] motion-reduce:transition-none ${
              isSelected
                ? "border-[var(--fk-blue-600)] bg-[var(--fk-blue-600)] text-white"
                : "border-[var(--fk-bg-card)] bg-[var(--fk-bg-highlight)] text-[var(--fk-text-primary)] hover:border-[var(--fk-blue-200)] hover:bg-[var(--fk-blue-50)] hover:text-[var(--fk-blue-700)]"
            }`}
          >
            <span className="font-numeric">{item.initials}</span>
          </button>
        );
      })}
    </div>
  );
}

export function SwipeActionRow({
  onSwipeRight,
  onSwipeLeft,
  rightLabel = "Selesai",
  leftLabel = "Hapus",
  disabled = false,
  children,
}: {
  onSwipeRight: () => void;
  onSwipeLeft: () => void;
  rightLabel?: string;
  leftLabel?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const rightHintRef = useRef<HTMLSpanElement>(null);
  const leftHintRef = useRef<HTMLSpanElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    offset: number;
    horizontal: boolean | null;
  } | null>(null);
  const threshold = 72;

  function applyOffset(rawDelta: number, snap: boolean) {
    const track = trackRef.current;
    if (!track) return;
    const offset = computeRubberBandOffset(rawDelta, threshold, 108);
    track.style.transition = snap
      ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)"
      : "none";
    track.style.transform = `translate3d(${offset}px, 0, 0)`;

    const readyRight = offset >= threshold;
    const readyLeft = offset <= -threshold;
    if (rightHintRef.current) {
      rightHintRef.current.style.opacity = offset > 8 ? String(Math.min(1, offset / 48)) : "0";
      rightHintRef.current.style.transform = readyRight ? "scale(1.06)" : "scale(1)";
    }
    if (leftHintRef.current) {
      leftHintRef.current.style.opacity = offset < -8 ? String(Math.min(1, -offset / 48)) : "0";
      leftHintRef.current.style.transform = readyLeft ? "scale(1.06)" : "scale(1)";
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (disabled || event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, select, textarea")) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offset: 0,
      horizontal: null,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (drag.horizontal === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      drag.horizontal = Math.abs(dx) > Math.abs(dy);
      if (!drag.horizontal) {
        dragRef.current = null;
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    drag.offset = dx;
    applyOffset(dx, false);
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!cancelled && drag.horizontal) {
      if (drag.offset >= threshold) {
        applyOffset(0, true);
        onSwipeRight();
        return;
      }
      if (drag.offset <= -threshold) {
        applyOffset(0, true);
        onSwipeLeft();
        return;
      }
    }
    applyOffset(0, true);
  }

  return (
    <div className="relative overflow-hidden rounded-[8px]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-between px-3 text-xs font-medium"
      >
        <span
          ref={rightHintRef}
          style={{ opacity: 0 }}
          className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--fk-green-50)] px-2 py-1 text-[var(--fk-green-text)] transition-[opacity,transform] duration-100"
        >
          <IconCheck className="h-3.5 w-3.5" />
          {rightLabel}
        </span>
        <span
          ref={leftHintRef}
          style={{ opacity: 0 }}
          className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--fk-red-50)] px-2 py-1 text-[var(--fk-red-700)] transition-[opacity,transform] duration-100"
        >
          <IconTrash className="h-3.5 w-3.5" />
          {leftLabel}
        </span>
      </div>
      <div
        ref={trackRef}
        style={{ touchAction: "pan-y" }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishDrag(event, false)}
        onPointerCancel={(event) => finishDrag(event, true)}
        className="relative bg-[var(--fk-bg-card)] will-change-transform"
      >
        {children}
      </div>
    </div>
  );
}

export function CollapsibleRow({
  deleting,
  onCollapsed,
  children,
}: {
  deleting: boolean;
  onCollapsed: () => void;
  children: ReactNode;
}) {
  const firedRef = useRef(false);

  useEffect(() => {
    if (!deleting || firedRef.current) return;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => {
      if (firedRef.current) return;
      firedRef.current = true;
      onCollapsed();
    }, reduceMotion ? 0 : 200);
    return () => window.clearTimeout(timer);
  }, [deleting, onCollapsed]);

  return (
    <div className="fk-delete-row" data-deleting={deleting ? "true" : "false"}>
      <div className="fk-delete-row-inner">{children}</div>
    </div>
  );
}

export interface DepthCarouselItem<T extends string> {
  key: T;
  label: string;
  caption: string;
  accentHex: string;
}

export function DepthCarousel<T extends string>({
  items,
  activeKey,
  onSelect,
  label,
}: {
  items: DepthCarouselItem<T>[];
  activeKey: T;
  onSelect: (key: T) => void;
  label: string;
}) {
  const activeIndex = Math.max(
    0,
    items.findIndex((i) => i.key === activeKey),
  );

  function goStep(delta: number) {
    if (items.length === 0) return;
    const nextIdx = (activeIndex + delta + items.length) % items.length;
    const nextItem = items[nextIdx];
    if (nextItem) onSelect(nextItem.key);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      goStep(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goStep(-1);
    }
  }

  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="space-y-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--fk-blue-600)] rounded-[10px]"
    >
      <div className="relative h-[138px] overflow-hidden rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2 [perspective:900px]">
        <div className="relative flex h-full w-full items-center justify-center [transform-style:preserve-3d]">
          {items.map((item, idx) => {
            const pose = computeCarouselDepthPose(idx, activeIndex, items.length);
            const isCenter = pose.offset === 0;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={isCenter}
                aria-label={`Template ${item.label}: ${item.caption}`}
                onClick={() => onSelect(item.key)}
                style={{
                  zIndex: pose.zIndex,
                  opacity: pose.opacity,
                  transform: `translate3d(${pose.translateXPct}%, 0, 0) rotateY(${pose.rotateYDeg}deg) scale(${pose.scale})`,
                }}
                className={`fk-pressable absolute w-[68%] max-w-[240px] rounded-[10px] border bg-[var(--fk-bg-card)] p-3 text-left transition-[transform,opacity,border-color,box-shadow] duration-[240ms] ease-[var(--fk-ease-flow)] motion-reduce:transition-none sm:w-[58%] ${
                  isCenter
                    ? "border-[var(--fk-blue-600)] shadow-[var(--fk-shadow-float)]"
                    : "border-[var(--fk-border-default)] shadow-[var(--fk-shadow-card)] hover:border-[var(--fk-border-strong)]"
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-[var(--fk-text-primary)]">
                    {item.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: item.accentHex }}
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="mb-2 space-y-1.5 rounded-[6px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-2"
                >
                  <div className="h-2 w-2/3 rounded-[3px] bg-[var(--fk-border-strong)]" />
                  <div className="h-1.5 w-full rounded-[3px] bg-[var(--fk-border-default)]" />
                  <div
                    className="mt-1 h-3 w-12 rounded-[4px]"
                    style={{ backgroundColor: item.accentHex, opacity: isCenter ? 0.9 : 0.45 }}
                  />
                </div>
                <p className="truncate text-[11px] text-[var(--fk-text-secondary)]">
                  {item.caption}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs text-[var(--fk-text-secondary)]">
        <button
          type="button"
          onClick={() => goStep(-1)}
          aria-label="Template sebelumnya"
          className="fk-interactive fk-pressable inline-flex h-8 items-center gap-1 rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)]"
        >
          <IconChevronDown className="h-3.5 w-3.5 rotate-90" />
          Sebelumnya
        </button>
        <span className="font-numeric text-[11px]">
          {activeIndex + 1} / {items.length}
        </span>
        <button
          type="button"
          onClick={() => goStep(1)}
          aria-label="Template berikutnya"
          className="fk-interactive fk-pressable inline-flex h-8 items-center gap-1 rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)]"
        >
          Berikutnya
          <IconChevronDown className="h-3.5 w-3.5 -rotate-90" />
        </button>
      </div>
    </div>
  );
}
