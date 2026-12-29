"use client";

import { flushSync } from "react-dom";
import { resolveMotionEnabled, type MotionPreference } from "./motionPhysics.ts";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "fk-color-scheme";
export const THEME_CHANGE_EVENT = "fk-theme-change";
export const MOTION_STORAGE_KEY = "fk-motion-mode";
export const MOTION_CHANGE_EVENT = "fk-motion-change";

export function subscribeMotionPreference(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === MOTION_STORAGE_KEY) {
      syncMotionDataset(readStoredMotionPreference());
      callback();
    }
  };
  const onLocal = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener(MOTION_CHANGE_EVENT, onLocal);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(MOTION_CHANGE_EVENT, onLocal);
  };
}

export function subscribeSystemReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

export function readSystemReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function readStoredMotionPreference(): MotionPreference {
  if (typeof window === "undefined") return "full";
  try {
    const raw = window.localStorage.getItem(MOTION_STORAGE_KEY);
    if (raw === "system" || raw === "full" || raw === "reduced") return raw;
  } catch {
    /* localStorage unavailable */
  }
  return "full";
}

export function persistMotionPreference(preference: MotionPreference): void {
  if (typeof window === "undefined") return;
  try {
    if (preference === "full") {
      window.localStorage.removeItem(MOTION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(MOTION_STORAGE_KEY, preference);
    }
  } catch {
    /* ignore storage write error */
  }
}

export function notifyMotionSubscribers(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(MOTION_CHANGE_EVENT));
}

export function syncMotionDataset(preference: MotionPreference): void {
  if (typeof document === "undefined") return;
  const enabled = resolveMotionEnabled(preference, readSystemReducedMotion());
  document.documentElement.dataset.motion = enabled ? "full" : "reduced";
}

export function isAppMotionReduced(): boolean {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.dataset.motion;
    if (attr === "full") return false;
    if (attr === "reduced") return true;
  }
  return readSystemReducedMotion();
}

export function subscribeThemePreference(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      syncColorSchemeMeta(readStoredThemePreference());
      callback();
    }
  };
  const onLocalChange = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onLocalChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onLocalChange);
  };
}

export function subscribeSystemDark(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

export function readSystemDark(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function resolveTheme(
  preference: ThemePreference,
  systemDark: boolean,
): ResolvedTheme {
  if (preference === "light" || preference === "dark") return preference;
  return systemDark ? "dark" : "light";
}

/**
 * Two-state toggle logic:
 * - Aim for the opposite of the currently visible theme.
 * - If that matches the OS theme, clear storage ("system") so future OS changes resume.
 * - Otherwise persist literally as "light" or "dark".
 */
export function computeNextThemePreference(
  currentRendered: ResolvedTheme,
  systemDark: boolean,
): ThemePreference {
  const target: ResolvedTheme = currentRendered === "dark" ? "light" : "dark";
  const systemTheme: ResolvedTheme = systemDark ? "dark" : "light";
  return target === systemTheme ? "system" : target;
}

export function computeRadialClipRadius(
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
): number {
  const maxX = Math.max(x, Math.max(0, viewportWidth - x));
  const maxY = Math.max(y, Math.max(0, viewportHeight - y));
  return Math.hypot(maxX, maxY);
}

export function readStoredThemePreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === "light" || raw === "dark") return raw;
  } catch {
    /* localStorage unavailable in locked contexts */
  }
  return "system";
}

export function persistThemePreference(preference: ThemePreference): void {
  if (typeof window === "undefined") return;
  try {
    if (preference === "system") {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    }
  } catch {
    /* ignore storage write error */
  }
}

export function notifyThemeSubscribers(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

export function syncColorSchemeMeta(preference: ThemePreference): void {
  if (typeof document === "undefined") return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  const content = preference === "system" ? "light dark" : preference;
  if (meta) {
    meta.setAttribute("content", content);
  }
  const root = document.documentElement;
  const resolved = resolveTheme(preference, readSystemDark());
  root.setAttribute("data-theme", resolved);
  root.style.colorScheme = resolved;
  // Force synchronous style recalc so Chromium updates every light-dark() surface before ViewTransition snapshot.
  void root.offsetHeight;
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

export function runThemeCircularReveal({
  origin,
  applyDomUpdate,
}: {
  origin?: { x: number; y: number };
  applyDomUpdate: () => void;
}): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    applyDomUpdate();
    return;
  }

  const reduceMotion = isAppMotionReduced();
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => ViewTransitionLike;
  };

  if (reduceMotion || typeof doc.startViewTransition !== "function") {
    applyDomUpdate();
    return;
  }

  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? window.innerHeight / 2;
  const endRadius = computeRadialClipRadius(x, y, window.innerWidth, window.innerHeight);

  const root = document.documentElement;
  root.dataset.themeSwitching = "true";

  try {
    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        applyDomUpdate();
      });
    });

    void transition.ready
      .then(() => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 540,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {
        /* fallback if transition cancelled mid-flight */
      });

    void transition.finished.finally(() => {
      delete root.dataset.themeSwitching;
    });
  } catch {
    delete root.dataset.themeSwitching;
    applyDomUpdate();
  }
}
