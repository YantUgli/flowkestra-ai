import { useEffect, useRef, useState } from "react";

interface Particle {
  kind: "burst" | "glitter";
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  vr: number;
  phase: number;
  shimmerSpeed: number;
  baseOpacity: number;
  opacity: number;
}

const COLORS = [
  "#3b82f6", // blue
  "#60a5fa", // light blue
  "#d4af37", // gold
  "#f3d98b", // champagne gold
  "#cbd5e1", // silver
  "#f1f5f9", // bright silver
];

const DURATION_MS = 4200;
const FADE_START_MS = 3050;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Celebratory corner-burst confetti with slower-falling blue, gold, and silver
 * shimmering glitters lasting ~4.2 seconds. Skips motion when reduced motion is preferred.
 */
export default function ConfettiBurst({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(prefersReducedMotion);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (!active || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const w = window.innerWidth;
    const h = window.innerHeight;

    // 4 screen corners firing inward
    const cornerConfigs = [
      { x: 12, y: 12, dirX: 1, dirY: 0.7 }, // top-left
      { x: w - 12, y: 12, dirX: -1, dirY: 0.7 }, // top-right
      { x: 12, y: h - 12, dirX: 1, dirY: -1.35 }, // bottom-left
      { x: w - 12, y: h - 12, dirX: -1, dirY: -1.35 }, // bottom-right
    ];

    const burstParticles: Particle[] = Array.from({ length: 76 }, (_, idx) => {
      const corner = cornerConfigs[idx % cornerConfigs.length]!;
      const speed = 3.2 + Math.random() * 4.4;
      return {
        kind: "burst",
        x: corner.x + (Math.random() - 0.5) * 28,
        y: corner.y + (Math.random() - 0.5) * 28,
        vx: corner.dirX * speed * (0.6 + Math.random() * 0.75) + (Math.random() - 0.5) * 1.4,
        vy: corner.dirY * speed * (0.65 + Math.random() * 0.7) + (Math.random() - 0.5) * 1.1,
        gravity: 0.058,
        drag: 0.982,
        w: 5 + Math.random() * 4,
        h: 2.5 + Math.random() * 2.5,
        color: COLORS[idx % COLORS.length]!,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.07,
        phase: Math.random() * Math.PI * 2,
        shimmerSpeed: 0.004 + Math.random() * 0.003,
        baseOpacity: 0.94,
        opacity: 0.94,
      };
    });

    // Slower-falling shimmering glitters drifting gently from top across the viewport
    const glitterParticles: Particle[] = Array.from({ length: 64 }, (_, idx) => ({
      kind: "glitter",
      x: Math.random() * w,
      y: -20 - Math.random() * (h * 0.25),
      vx: (Math.random() - 0.5) * 0.45,
      vy: 0.45 + Math.random() * 0.85,
      gravity: 0.007,
      drag: 0.996,
      w: 3.5 + Math.random() * 3.5,
      h: 3.5 + Math.random() * 3.5,
      color: COLORS[(idx + 2) % COLORS.length]!,
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.03,
      phase: Math.random() * Math.PI * 2,
      shimmerSpeed: 0.0045 + Math.random() * 0.003,
      baseOpacity: 0.85,
      opacity: 0.85,
    }));

    const particles: Particle[] = [...burstParticles, ...glitterParticles];
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      let alive = false;
      const fadeProgress =
        elapsed > FADE_START_MS
          ? Math.max(0, 1 - (elapsed - FADE_START_MS) / (DURATION_MS - FADE_START_MS))
          : 1;

      for (const p of particles) {
        const sway =
          p.kind === "glitter"
            ? Math.sin(elapsed * 0.0025 + p.phase) * 0.42
            : Math.sin(elapsed * 0.0035 + p.phase) * 0.25;
        p.x += p.vx + sway;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= p.drag;
        if (p.kind === "glitter" && p.vy > 1.75) {
          p.vy = 1.75;
        }
        p.rotation += p.vr;

        const shimmer =
          p.kind === "glitter"
            ? 0.55 + 0.45 * Math.sin(elapsed * p.shimmerSpeed + p.phase)
            : 0.85 + 0.15 * Math.sin(elapsed * p.shimmerSpeed + p.phase);
        p.opacity = Math.max(0, p.baseOpacity * shimmer * fadeProgress);

        if (p.opacity > 0.01 && p.y < window.innerHeight + 48) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.opacity;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          if (p.kind === "glitter") {
            // Diamond shimmer flake
            ctx.beginPath();
            ctx.moveTo(0, -p.h / 2);
            ctx.lineTo(p.w / 2, 0);
            ctx.lineTo(0, p.h / 2);
            ctx.lineTo(-p.w / 2, 0);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          }
          ctx.restore();
        }
      }

      if (alive && elapsed < DURATION_MS) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [active, reducedMotion]);

  if (!active || reducedMotion) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
