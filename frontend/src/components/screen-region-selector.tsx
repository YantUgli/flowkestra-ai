import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Crop, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import {
  captureVisualRegion,
  getCenterStageBounds,
  type SurfaceBounds,
  type VisualRegionCapture,
} from "@/views/workspace/meeting/_lib/capture-board.ts";

type DragBox = {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
};

function normalizeBox(box: DragBox, bounds: SurfaceBounds) {
  const left = Math.max(bounds.left, Math.min(box.startX, box.curX));
  const right = Math.min(bounds.right, Math.max(box.startX, box.curX));
  const top = Math.max(bounds.top, Math.min(box.startY, box.curY));
  const bottom = Math.min(bounds.bottom, Math.max(box.startY, box.curY));
  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
  });
}

export default function ScreenRegionSelector({
  open,
  onCancel,
  onCapture,
  stageId = "workspace-main-stage",
}: {
  open: boolean;
  onCancel: () => void;
  onCapture: (capture: VisualRegionCapture) => void;
  stageId?: string;
}) {
  const [bounds, setBounds] = useState<SurfaceBounds | null>(null);
  const [dragBox, setDragBox] = useState<DragBox | null>(null);
  const [capturing, setCapturing] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const syncBounds = () => {
      setBounds(getCenterStageBounds(stageId));
    };
    const raf = window.requestAnimationFrame(() => {
      setDragBox(null);
      setCapturing(false);
      syncBounds();
    });
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("resize", syncBounds);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", syncBounds);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, stageId, onCancel]);

  if (!open || !bounds || typeof document === "undefined") return null;

  const activeRect = dragBox ? normalizeBox(dragBox, bounds) : null;

  const runCapture = async (rect: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }) => {
    setCapturing(true);
    try {
      await nextPaint();
      const result = await captureVisualRegion(rect, stageId);
      if (!result) {
        toast.error("Could not capture that screen region. Try again.");
        onCancel();
        return;
      }
      onCapture(result);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not capture selected area.",
      );
      onCancel();
    } finally {
      setCapturing(false);
      setDragBox(null);
    }
  };

  return createPortal(
    <div
      ref={overlayRef}
      data-region-selector-overlay="true"
      aria-label="Select part of screen overlay"
      className="fixed z-50 overflow-hidden select-none"
      style={{
        left: `${bounds.left}px`,
        top: `${bounds.top}px`,
        width: `${bounds.width}px`,
        height: `${bounds.height}px`,
        cursor: capturing ? "wait" : "crosshair",
        opacity: capturing ? 0 : 1,
        pointerEvents: capturing ? "none" : "auto",
      }}
      onPointerDown={(e) => {
        if (capturing) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest("[data-region-toolbar]")) return;
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const startX = Math.max(bounds.left, Math.min(bounds.right, e.clientX));
        const startY = Math.max(bounds.top, Math.min(bounds.bottom, e.clientY));
        setDragBox({ startX, startY, curX: startX, curY: startY });
      }}
      onPointerMove={(e) => {
        if (!dragBox || capturing) return;
        const curX = Math.max(bounds.left, Math.min(bounds.right, e.clientX));
        const curY = Math.max(bounds.top, Math.min(bounds.bottom, e.clientY));
        setDragBox((prev) => (prev ? { ...prev, curX, curY } : null));
      }}
      onPointerUp={(e) => {
        if (!dragBox || capturing) return;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        const finalRect = normalizeBox(dragBox, bounds);
        if (finalRect.width < 16 || finalRect.height < 16) {
          setDragBox(null);
          toast.info("Drag a box over the area you want the AI to edit.");
          return;
        }
        void runCapture({
          left: finalRect.left,
          top: finalRect.top,
          right: finalRect.right,
          bottom: finalRect.bottom,
        });
      }}
    >
      {/* Dimmed backdrop when no drag box is active; during drag, spotlight cutout handles dimming */}
      {!activeRect || activeRect.width < 2 || activeRect.height < 2 ? (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: "rgba(9, 12, 22, 0.45)" }}
        />
      ) : (
        <div
          className="pointer-events-none absolute rounded-lg border-2 border-blue-500"
          style={{
            left: `${activeRect.left - bounds.left}px`,
            top: `${activeRect.top - bounds.top}px`,
            width: `${activeRect.width}px`,
            height: `${activeRect.height}px`,
            boxShadow: "0 0 0 9999px rgba(9, 12, 22, 0.52)",
          }}
        >
          <span className="absolute -top-7 left-0 inline-flex items-center gap-1 rounded-md bg-blue-600 px-2 py-0.5 text-[11px] font-medium text-white shadow-sm">
            {Math.round(activeRect.width)} × {Math.round(activeRect.height)}
          </span>
          <span className="absolute -top-1.5 -left-1.5 size-2.5 rounded-full border border-white bg-blue-500" />
          <span className="absolute -top-1.5 -right-1.5 size-2.5 rounded-full border border-white bg-blue-500" />
          <span className="absolute -bottom-1.5 -left-1.5 size-2.5 rounded-full border border-white bg-blue-500" />
          <span className="absolute -right-1.5 -bottom-1.5 size-2.5 rounded-full border border-white bg-blue-500" />
        </div>
      )}

      {/* Top instruction & quick action toolbar */}
      <div
        data-region-toolbar="true"
        className="absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-blue-500/40 bg-zinc-950/92 px-3 py-1.5 text-xs text-zinc-100 shadow-lg backdrop-blur-md"
      >
        {capturing ? (
          <Loader2 className="size-3.5 animate-spin text-blue-400" />
        ) : (
          <Crop className="size-3.5 text-blue-400" />
        )}
        <span className="font-medium whitespace-nowrap">
          Drag to select part of screen
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-6 cursor-pointer rounded-full border border-white/15 px-2.5 text-[11px] text-zinc-100 hover:bg-blue-600 hover:text-white"
          onClick={() =>
            void runCapture({
              left: bounds.left,
              top: bounds.top,
              right: bounds.right,
              bottom: bounds.bottom,
            })
          }
        >
          <Camera className="size-3" /> Full View
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label="Cancel selection"
          className="size-6 cursor-pointer rounded-full text-zinc-300 hover:bg-white/10 hover:text-white"
          onClick={onCancel}
        >
          <X className="size-3.5" />
        </Button>
      </div>
    </div>,
    document.body,
  );
}
