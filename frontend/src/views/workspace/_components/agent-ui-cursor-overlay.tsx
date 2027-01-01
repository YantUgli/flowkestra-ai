import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useOptionalAgentCursorVisual } from "../_lib/agent-cursor-context.tsx";

const GLIDE_DURATION_MS = 290;
const MAX_TRAIL_POINTS = 18;

type TrailPoint = {
  x: number;
  y: number;
};

type StageRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function resolveActiveStageElement(): Element | null {
  if (typeof document === "undefined") return null;
  const presViewport = document.querySelector('[data-presentation-viewport="true"]');
  if (presViewport) {
    const r = presViewport.getBoundingClientRect();
    if (r.width > 40 && r.height > 40) return presViewport;
  }
  const mainStage = document.getElementById("workspace-main-stage");
  if (mainStage) {
    const r = mainStage.getBoundingClientRect();
    if (r.width > 40 && r.height > 40) return mainStage;
  }
  return null;
}

function measureActiveStageRect(): StageRect | null {
  if (typeof window === "undefined") return null;
  const stage = resolveActiveStageElement();
  if (stage) {
    const r = stage.getBoundingClientRect();
    if (r.width > 40 && r.height > 40) {
      return {
        left: Math.round(r.left),
        top: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    }
  }
  return {
    left: 0,
    top: 0,
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

export default function AgentUiCursorOverlay() {
  const cursorState = useOptionalAgentCursorVisual();
  const visible = Boolean(cursorState.visible);
  const targetX = cursorState.x ?? 0;
  const targetY = cursorState.y ?? 0;
  const phase = cursorState.phase ?? "idle";
  const thinkingSince = cursorState.thinkingSince;
  const thought = cursorState.thought ?? "";
  const targetRect = cursorState.targetRect ?? null;
  const clicking = Boolean(cursorState.clicking);

  const [renderPos, setRenderPos] = useState<{ x: number; y: number }>({
    x: targetX,
    y: targetY,
  });
  const [trail, setTrail] = useState<TrailPoint[]>([]);
  const [stageRect, setStageRect] = useState<StageRect | null>(null);
  const [thinkingSecs, setThinkingSecs] = useState(0);
  const [fullscreenHost, setFullscreenHost] = useState<Element | null>(() =>
    typeof document !== "undefined" ? document.fullscreenElement : null,
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    const syncFullscreenHost = () => {
      setFullscreenHost(document.fullscreenElement);
    };
    syncFullscreenHost();
    document.addEventListener("fullscreenchange", syncFullscreenHost);
    return () => document.removeEventListener("fullscreenchange", syncFullscreenHost);
  }, []);

  const currentPosRef = useRef<{ x: number; y: number }>({ x: targetX, y: targetY });
  const wasVisibleRef = useRef(false);

  // Track active stage bounds smoothly while Act cursor is visible (including Presentation split resize)
  useEffect(() => {
    if (!visible) {
      setStageRect(null);
      return;
    }
    const update = () => setStageRect(measureActiveStageRect());
    update();
    window.addEventListener("resize", update);
    const stageEl = resolveActiveStageElement();
    const ro =
      typeof ResizeObserver !== "undefined" && stageEl
        ? new ResizeObserver(() => update())
        : null;
    if (ro && stageEl) ro.observe(stageEl);
    return () => {
      window.removeEventListener("resize", update);
      ro?.disconnect();
    };
  }, [visible, targetX, targetY]);

  // Live "Thinking (Ns)..." counter while agent prepares next step
  useEffect(() => {
    if (!visible || phase !== "thinking" || !thinkingSince) {
      setThinkingSecs(0);
      return;
    }
    const syncElapsed = () => {
      setThinkingSecs(Math.max(1, Math.floor((Date.now() - thinkingSince) / 1000)));
    };
    syncElapsed();
    const id = window.setInterval(syncElapsed, 500);
    return () => window.clearInterval(id);
  }, [visible, phase, thinkingSince]);

  // 60fps interpolated glide + fading motion trail
  useEffect(() => {
    if (!visible) {
      wasVisibleRef.current = false;
      setTrail([]);
      return;
    }

    if (!wasVisibleRef.current) {
      wasVisibleRef.current = true;
      currentPosRef.current = { x: targetX, y: targetY };
      setRenderPos({ x: targetX, y: targetY });
      setTrail([{ x: targetX, y: targetY }]);
      return;
    }

    const from = { ...currentPosRef.current };
    const dx = targetX - from.x;
    const dy = targetY - from.y;
    const distance = Math.hypot(dx, dy);

    if (distance < 1.5) {
      currentPosRef.current = { x: targetX, y: targetY };
      setRenderPos({ x: targetX, y: targetY });
      return;
    }

    const duration = clamp(Math.round(GLIDE_DURATION_MS), 160, 340);
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = clamp((now - startTime) / duration, 0, 1);
      const eased = easeOutCubic(progress);
      const nx = from.x + dx * eased;
      const ny = from.y + dy * eased;

      currentPosRef.current = { x: nx, y: ny };
      setRenderPos({ x: nx, y: ny });
      setTrail((prev) => [...prev.slice(-(MAX_TRAIL_POINTS - 1)), { x: nx, y: ny }]);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        // Keep trailing points briefly then taper off smoothly
        window.setTimeout(() => {
          setTrail((prev) => (prev.length > 4 ? prev.slice(-4) : prev));
        }, 60);
        window.setTimeout(() => {
          setTrail([]);
        }, 160);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [visible, targetX, targetY]);

  if (!visible) {
    return null;
  }

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 720;
  const pillMaxWidth = Math.min(280, Math.max(160, vw - 24));
  const pillLeft = clamp(renderPos.x + 16, 12, Math.max(12, vw - pillMaxWidth - 42));
  const pillTop = clamp(renderPos.y + 18, 12, Math.max(12, vh - 48));

  const pillLabel =
    phase === "thinking"
      ? thought && thought !== "Thinking..."
        ? thought
        : thinkingSecs > 0
          ? `Thinking (${thinkingSecs}s)...`
          : "Thinking..."
      : thought || "Working...";

  const overlayContent = (
    <div
      data-omni-cursor-overlay
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
    >
      {/* 1px Emerald Act Screen Frame with Soft Breathing Glow */}
      {stageRect && (
        <div
          data-omni-act-frame
          className="fixed animate-pulse transition-all duration-300"
          style={{
            left: stageRect.left,
            top: stageRect.top,
            width: stageRect.width,
            height: stageRect.height,
            border: "1px solid rgba(16, 185, 129, 0.88)",
            boxShadow:
              "inset 0 0 18px rgba(16, 185, 129, 0.20), inset 0 0 42px rgba(16, 185, 129, 0.08), 0 0 12px rgba(16, 185, 129, 0.18)",
          }}
        />
      )}

      {/* Smooth Emerald Motion Trail */}
      {trail.length > 1 && (
        <svg
          width={vw}
          height={vh}
          viewBox={`0 0 ${vw} ${vh}`}
          className="fixed inset-0 h-full w-full"
        >
          {trail.map((pt, idx) => {
            if (idx === 0) return null;
            const prev = trail[idx - 1]!;
            const ratio = idx / trail.length;
            return (
              <line
                key={`${idx}-${Math.round(pt.x)}-${Math.round(pt.y)}`}
                x1={prev.x + 2}
                y1={prev.y + 2}
                x2={pt.x + 2}
                y2={pt.y + 2}
                stroke="rgba(16, 185, 129, 0.72)"
                strokeOpacity={ratio * 0.55}
                strokeWidth={Math.max(1.5, ratio * 5)}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      )}

      {/* 1px Emerald Target Element Frame */}
      {targetRect && (
        <div
          className="fixed rounded-md transition-all duration-200"
          style={{
            left: Math.max(0, targetRect.left - 3),
            top: Math.max(0, targetRect.top - 3),
            width: targetRect.width + 6,
            height: targetRect.height + 6,
            border: "1px solid rgba(16, 185, 129, 0.92)",
            backgroundColor: "rgba(16, 185, 129, 0.08)",
            boxShadow:
              "0 0 0 3px rgba(16, 185, 129, 0.18), 0 0 14px rgba(16, 185, 129, 0.32)",
          }}
        />
      )}

      {/* Emerald Click Ripple */}
      {clicking && (
        <div
          className="fixed -translate-x-1/2 -translate-y-1/2 rounded-full border border-emerald-400 bg-emerald-500/20 animate-ping"
          style={{
            left: renderPos.x,
            top: renderPos.y,
            width: 28,
            height: 28,
          }}
        />
      )}

      {/* Green Act Cursor Pointer (pure 60fps RAF translate3d with separate click scale) */}
      <div
        className="fixed top-0 left-0 will-change-transform"
        style={{
          transform: `translate3d(${renderPos.x}px, ${renderPos.y}px, 0)`,
          filter: "drop-shadow(0 3px 10px rgba(16, 185, 129, 0.52))",
        }}
      >
        <div
          style={{
            transform: `scale(${clicking ? 0.84 : 1})`,
            transition: "transform 60ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="-translate-x-0.5 -translate-y-0.5"
          >
            <path
              d="M4 3L20 11.5L12.5 13.8L9.8 21L4 3Z"
              fill="#10B981"
              stroke="#FFFFFF"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      {/* Antigravity-Style Following Action Pill + 2x2 Emerald Dot Matrix */}
      <div
        data-omni-cursor-pill
        className="fixed top-0 left-0 flex items-center gap-2 will-change-transform"
        style={{
          transform: `translate3d(${pillLeft}px, ${pillTop}px, 0)`,
          maxWidth: pillMaxWidth + 28,
        }}
      >
        <div className="flex min-w-0 items-center gap-1.5 rounded-full border border-emerald-500/45 bg-white/95 px-3 py-1 text-[11.5px] font-medium text-neutral-800 shadow-[0_6px_20px_rgba(16,185,129,0.22)] backdrop-blur-md dark:bg-neutral-950/95 dark:text-neutral-100">
          <span className="truncate">{pillLabel}</span>
        </div>
        <div
          className="grid shrink-0 grid-cols-2 gap-[3px]"
          aria-hidden="true"
        >
          <span
            className="size-[4px] rounded-full bg-emerald-400 animate-pulse"
            style={{ animationDelay: "0ms" }}
          />
          <span
            className="size-[4px] rounded-full bg-emerald-500 animate-pulse"
            style={{ animationDelay: "180ms" }}
          />
          <span
            className="size-[4px] rounded-full bg-emerald-500 animate-pulse"
            style={{ animationDelay: "360ms" }}
          />
          <span
            className="size-[4px] rounded-full bg-emerald-300 animate-pulse"
            style={{ animationDelay: "540ms" }}
          />
        </div>
      </div>
    </div>
  );

  if (fullscreenHost && fullscreenHost.isConnected) {
    return createPortal(overlayContent, fullscreenHost);
  }
  return overlayContent;
}
