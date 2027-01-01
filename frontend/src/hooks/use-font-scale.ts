import { useCallback, useEffect, useState } from "react";

export const FONT_SCALE_STORAGE_KEY = "omni_font_scale_pct";
export const FONT_SCALE_STEPS = [100, 105, 110, 115, 120, 125] as const;
export type FontScalePct = (typeof FONT_SCALE_STEPS)[number];

const FONT_SCALE_EVENT = "omni:font-scale-change";

export function normalizeFontScale(raw: unknown): FontScalePct {
  const num = Number(raw);
  if ((FONT_SCALE_STEPS as readonly number[]).includes(num)) {
    return num as FontScalePct;
  }
  return 100;
}

export function applyFontScaleToDocument(pct: FontScalePct) {
  if (typeof document === "undefined") return;
  document.documentElement.style.fontSize = pct === 100 ? "" : `${pct}%`;
}

function readStoredFontScale(): FontScalePct {
  if (typeof window === "undefined") return 100;
  try {
    return normalizeFontScale(window.localStorage.getItem(FONT_SCALE_STORAGE_KEY));
  } catch {
    return 100;
  }
}

export function useFontScale() {
  const [fontScale, setFontScaleState] = useState<FontScalePct>(readStoredFontScale);

  useEffect(() => {
    applyFontScaleToDocument(fontScale);
  }, [fontScale]);

  useEffect(() => {
    const syncFromExternal = () => {
      setFontScaleState(readStoredFontScale());
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === FONT_SCALE_STORAGE_KEY) {
        syncFromExternal();
      }
    };
    window.addEventListener("storage", handleStorage);
    window.addEventListener(FONT_SCALE_EVENT, syncFromExternal);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(FONT_SCALE_EVENT, syncFromExternal);
    };
  }, []);

  const setFontScale = useCallback((next: FontScalePct) => {
    const normalized = normalizeFontScale(next);
    setFontScaleState(normalized);
    applyFontScaleToDocument(normalized);
    try {
      if (normalized === 100) {
        window.localStorage.removeItem(FONT_SCALE_STORAGE_KEY);
      } else {
        window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, String(normalized));
      }
      window.dispatchEvent(new CustomEvent(FONT_SCALE_EVENT));
    } catch {
      // Ignore storage quota or private-browsing errors.
    }
  }, []);

  const stepIndex = FONT_SCALE_STEPS.indexOf(fontScale);
  const canDecrease = stepIndex > 0;
  const canIncrease = stepIndex < FONT_SCALE_STEPS.length - 1;

  const decrease = useCallback(() => {
    const idx = FONT_SCALE_STEPS.indexOf(fontScale);
    if (idx > 0) {
      setFontScale(FONT_SCALE_STEPS[idx - 1]);
    }
  }, [fontScale, setFontScale]);

  const increase = useCallback(() => {
    const idx = FONT_SCALE_STEPS.indexOf(fontScale);
    if (idx >= 0 && idx < FONT_SCALE_STEPS.length - 1) {
      setFontScale(FONT_SCALE_STEPS[idx + 1]);
    }
  }, [fontScale, setFontScale]);

  const reset = useCallback(() => {
    setFontScale(100);
  }, [setFontScale]);

  return {
    fontScale,
    canDecrease,
    canIncrease,
    decrease,
    increase,
    reset,
    setFontScale,
  };
}
