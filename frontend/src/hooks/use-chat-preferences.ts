import { useCallback, useEffect, useState, type RefObject } from "react";

export const CHAT_ZOOM_MIN = 80;
export const CHAT_ZOOM_MAX = 160;
export const CHAT_ZOOM_DEFAULT = 100;
const CHAT_ZOOM_STORAGE_KEY = "omni:chat-zoom";

export function clampChatZoom(value: number): number {
  if (!Number.isFinite(value)) return CHAT_ZOOM_DEFAULT;
  return Math.max(CHAT_ZOOM_MIN, Math.min(CHAT_ZOOM_MAX, Math.round(value)));
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function getDefaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readStoredDraft(draftKey?: string, storage: StorageLike | null = getDefaultStorage()): string {
  if (!draftKey || !storage) return "";
  try {
    return storage.getItem(draftKey) ?? "";
  } catch {
    return "";
  }
}

export function writeStoredDraft(
  draftKey: string | undefined,
  value: string,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!draftKey || !storage) return;
  try {
    if (value.length === 0) {
      storage.removeItem(draftKey);
    } else {
      storage.setItem(draftKey, value);
    }
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

/**
 * Persists an unsent chat composer draft in localStorage keyed per room/thread/assistant,
 * restoring it automatically when navigating back.
 */
export function usePersistentDraft(draftKey?: string) {
  const [draftState, setDraftState] = useState<{
    key: string | undefined;
    value: string;
  }>(() => ({
    key: draftKey,
    value: readStoredDraft(draftKey),
  }));

  const text =
    draftState.key === draftKey ? draftState.value : readStoredDraft(draftKey);

  const setText = useCallback(
    (next: string | ((prev: string) => string)) => {
      setDraftState((prev) => {
        const current =
          prev.key === draftKey ? prev.value : readStoredDraft(draftKey);
        const resolved = typeof next === "function" ? next(current) : next;
        writeStoredDraft(draftKey, resolved);
        return { key: draftKey, value: resolved };
      });
    },
    [draftKey],
  );

  return [text, setText] as const;
}

/**
 * Supports touchpad pinch-to-zoom and Ctrl/Cmd + Mouse Wheel over a chat messages container
 * (80%–160%), persisting the chosen zoom percentage in localStorage.
 */
export function useChatZoom(containerRef: RefObject<HTMLElement | null>) {
  const [zoom, setZoom] = useState<number>(() => {
    if (typeof window === "undefined") return CHAT_ZOOM_DEFAULT;
    try {
      const raw = window.localStorage.getItem(CHAT_ZOOM_STORAGE_KEY);
      return raw ? clampChatZoom(Number(raw)) : CHAT_ZOOM_DEFAULT;
    } catch {
      return CHAT_ZOOM_DEFAULT;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_ZOOM_STORAGE_KEY, String(zoom));
    } catch {
      // ignore storage errors
    }
  }, [zoom]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      // Pinch-to-zoom & Ctrl+wheel produce negative deltaY when zooming in.
      const step = Math.abs(e.deltaY) < 10 ? -e.deltaY * 1.5 : e.deltaY < 0 ? 5 : -5;
      setZoom((prev) => clampChatZoom(prev + step));
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [containerRef]);

  const resetZoom = useCallback(() => {
    setZoom(CHAT_ZOOM_DEFAULT);
  }, []);

  return { zoom, setZoom, resetZoom };
}
