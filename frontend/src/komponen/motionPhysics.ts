export type MotionPreference = "system" | "full" | "reduced";

export function resolveMotionEnabled(
  preference: MotionPreference,
  systemReduced: boolean,
): boolean {
  if (preference === "full") return true;
  if (preference === "reduced") return false;
  return !systemReduced;
}

export type OdometerToken =
  | { kind: "digit"; digit: number }
  | { kind: "static"; char: string };

export function splitOdometerTokens(value: string): OdometerToken[] {
  return Array.from(value, (char) => {
    const code = char.charCodeAt(0);
    if (code >= 48 && code <= 57) {
      return { kind: "digit", digit: code - 48 };
    }
    return { kind: "static", char };
  });
}

// Linear up to threshold, then hyperbolic resistance so pull never hits a hard wall.
export function computeRubberBandOffset(
  rawDelta: number,
  threshold = 72,
  maxOffset = 108,
): number {
  const sign = rawDelta < 0 ? -1 : 1;
  const abs = Math.abs(rawDelta);
  if (abs <= threshold) return rawDelta;
  const room = Math.max(1, maxOffset - threshold);
  const extra = abs - threshold;
  const resisted = threshold + (room * extra) / (extra + room);
  return sign * Math.min(maxOffset, resisted);
}

export interface FanOutPose {
  x: number;
  y: number;
  rotateDeg: number;
  delayMs: number;
  zIndex: number;
}

export function computeFanOutTransform(
  index: number,
  total: number,
  expanded: boolean,
): FanOutPose {
  const safeTotal = Math.max(1, total);
  const mid = (safeTotal - 1) / 2;
  const offset = index - mid;
  if (!expanded) {
    return {
      x: index * -8,
      y: 0,
      rotateDeg: 0,
      delayMs: 0,
      zIndex: safeTotal - index,
    };
  }
  return {
    x: Math.round(offset * 14),
    y: Math.round(-Math.abs(offset) * 3 - 2),
    rotateDeg: Number((offset * 4).toFixed(2)),
    delayMs: index * 28,
    zIndex: safeTotal - Math.round(Math.abs(offset)),
  };
}

export interface CarouselDepthPose {
  offset: number;
  translateXPct: number;
  scale: number;
  rotateYDeg: number;
  opacity: number;
  zIndex: number;
}

export function computeCarouselDepthPose(
  index: number,
  activeIndex: number,
  total: number,
): CarouselDepthPose {
  const safeTotal = Math.max(1, total);
  let offset = (index - activeIndex) % safeTotal;
  if (offset > safeTotal / 2) offset -= safeTotal;
  if (offset < -safeTotal / 2) offset += safeTotal;
  const abs = Math.abs(offset);
  return {
    offset,
    translateXPct: offset * 48,
    scale: abs === 0 ? 1 : Math.max(0.76, 1 - abs * 0.14),
    rotateYDeg: offset === 0 ? 0 : Math.max(-22, Math.min(22, -offset * 14)),
    opacity: abs === 0 ? 1 : Math.max(0.32, 0.72 - (abs - 1) * 0.28),
    zIndex: 20 - abs * 5,
  };
}

export interface ToastStackPose {
  translateY: number;
  scale: number;
  opacity: number;
  zIndex: number;
}

export function computeToastStackPose(
  indexFromFront: number,
  expanded: boolean,
): ToastStackPose {
  const idx = Math.max(0, indexFromFront);
  if (expanded) {
    return {
      translateY: idx * -74,
      scale: 1,
      opacity: 1,
      zIndex: 50 - idx,
    };
  }
  return {
    translateY: idx * -10,
    scale: Number(Math.max(0.88, 1 - idx * 0.05).toFixed(3)),
    opacity: Number(Math.max(0, 1 - idx * 0.18).toFixed(3)),
    zIndex: 50 - idx,
  };
}

const DECODE_GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";

export function buildDecodeFrame(
  target: string,
  progress: number,
  seed = 7,
): string {
  if (progress >= 1) return target;
  const clamped = Math.max(0, progress);
  const revealedCount = Math.floor(target.length * clamped);
  let out = "";
  for (let i = 0; i < target.length; i += 1) {
    const ch = target[i];
    if (i < revealedCount || /[\s.,:;!?()/%+-]/.test(ch)) {
      out += ch;
    } else {
      const idx = Math.abs((i * 17 + seed * 31 + Math.floor(clamped * 19))) % DECODE_GLYPHS.length;
      out += DECODE_GLYPHS[idx];
    }
  }
  return out;
}
