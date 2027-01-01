export type PresentationLayoutMode = "slides" | "scroll";

export const PRESENTATION_ZOOM_MIN = 50;
export const PRESENTATION_ZOOM_MAX = 250;
export const PRESENTATION_ZOOM_DEFAULT = 100;

export function clampPresentationZoom(value: number): number {
  if (!Number.isFinite(value)) return PRESENTATION_ZOOM_DEFAULT;
  return Math.max(
    PRESENTATION_ZOOM_MIN,
    Math.min(PRESENTATION_ZOOM_MAX, Math.round(value)),
  );
}

export type PresentationSyncMessage =
  | {
      type: "sync_state";
      canvasItemId?: string;
      slideIndex: number;
      layoutMode: PresentationLayoutMode;
      pdfPage?: number;
    }
  | { type: "request_state" };

type ScreenDetail = {
  isPrimary?: boolean;
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
};

type WindowWithScreenDetails = Window & {
  getScreenDetails?: () => Promise<{ screens: ScreenDetail[] }>;
};

export function createPresentationChannel(roomId: string) {
  const channelName = `omni-present-${roomId}`;
  const bc =
    typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(channelName) : null;

  return {
    post: (msg: PresentationSyncMessage) => {
      try {
        bc?.postMessage(msg);
      } catch {
        // Ignore closed channel errors during unmount.
      }
    },
    subscribe: (handler: (msg: PresentationSyncMessage) => void) => {
      if (!bc) return () => {};
      const onMessage = (event: MessageEvent<PresentationSyncMessage>) => {
        if (event.data && typeof event.data.type === "string") {
          handler(event.data);
        }
      };
      bc.addEventListener("message", onMessage);
      return () => bc.removeEventListener("message", onMessage);
    },
    close: () => {
      try {
        bc?.close();
      } catch {
        // Ignore close errors.
      }
    },
  };
}

/**
 * Open the clean 2nd-monitor audience presentation window synchronously on click,
 * then move it to an extended display when Chrome screen placement permission allows.
 */
export function openSecondMonitorPresentation(
  workspaceId: string,
  roomId: string,
  canvasItemId?: string,
): Window | null {
  const query = canvasItemId ? `?canvas=${encodeURIComponent(canvasItemId)}` : "";
  const url = `/w/${workspaceId}/present/${roomId}${query}`;
  const features = "popup=yes,width=1280,height=720,menubar=no,toolbar=no,location=no,status=no";
  const popup = window.open(url, `omni-present-${roomId}`, features);
  if (!popup) return null;

  const screenApi = (window as WindowWithScreenDetails).getScreenDetails;
  if (typeof screenApi === "function") {
    void screenApi()
      .then((details) => {
        const secondary = details.screens.find((s) => !s.isPrimary);
        if (!secondary || popup.closed) return;
        popup.moveTo(secondary.availLeft, secondary.availTop);
        popup.resizeTo(secondary.availWidth, secondary.availHeight);
        popup.focus();
      })
      .catch(() => {
        // User or browser declined extended screen placement; window stays cleanly movable.
      });
  }

  return popup;
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest("input, textarea, select, [contenteditable='true'], [role='textbox']")) {
    return true;
  }
  return false;
}

export function stepSlideIndex(current: number, total: number, key: string): number | null {
  if (total <= 0) return null;
  if (key === "ArrowRight" || key === " " || key === "PageDown") {
    return Math.min(total - 1, current + 1);
  }
  if (key === "ArrowLeft" || key === "PageUp") {
    return Math.max(0, current - 1);
  }
  if (key === "Home") {
    return 0;
  }
  if (key === "End") {
    return Math.max(0, total - 1);
  }
  return null;
}

export async function enterBrowserFullscreen(
  el?: HTMLElement | null,
): Promise<void> {
  if (typeof document === "undefined") return;
  const target = el ?? document.documentElement;
  if (!target || typeof target.requestFullscreen !== "function") return;
  if (document.fullscreenElement === target) return;
  try {
    await target.requestFullscreen();
  } catch {
    // Headless or browser gesture restrictions: in-page full-screen overlay still renders cleanly.
  }
}

export async function exitBrowserFullscreen(): Promise<void> {
  if (typeof document === "undefined" || !document.fullscreenElement) return;
  try {
    await document.exitFullscreen();
  } catch {
    // Ignore errors when exiting fullscreen.
  }
}
