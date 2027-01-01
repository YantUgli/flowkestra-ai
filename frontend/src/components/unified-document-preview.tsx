import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { Download, Loader2, MoveHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import {
  A4_SHEET_HEIGHT_PX,
  A4_SHEET_WIDTH_PX,
  computeFitWidthScale,
  computePinchZoomScale,
  computeWheelZoomScale,
  getTouchDistance,
} from "@/lib/document-preview-zoom.ts";

type UnifiedDocumentPreviewModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  badges?: ReactNode;
  banner?: ReactNode;
  onDownloadPdf: () => void | Promise<void>;
  downloading?: boolean;
  contentWidthPx?: number;
  contentHeightPx?: number;
  unscaled?: boolean;
  resetKey?: string;
  children: ReactNode | ((ctx: { scale: number; fitWidth: boolean }) => ReactNode);
};

export function UnifiedDocumentPreviewModal({
  open,
  onOpenChange,
  title,
  badges,
  banner,
  onDownloadPdf,
  downloading = false,
  contentWidthPx = A4_SHEET_WIDTH_PX,
  contentHeightPx = A4_SHEET_HEIGHT_PX,
  unscaled = false,
  resetKey,
  children,
}: UnifiedDocumentPreviewModalProps) {
  const [stageNode, setStageNode] = useState<HTMLDivElement | null>(null);
  const [sheetNode, setSheetNode] = useState<HTMLDivElement | null>(null);

  const currentDocKey = `${resetKey ?? title}`;
  const [zoomState, setZoomState] = useState<{
    key: string;
    fitWidth: boolean;
    manualScale: number;
  }>({
    key: currentDocKey,
    fitWidth: true,
    manualScale: 1,
  });

  const [fitScale, setFitScale] = useState(1);
  const [measuredSheet, setMeasuredSheet] = useState<{ key: string; height: number } | null>(
    null,
  );

  const fitWidth = open && zoomState.key === currentDocKey ? zoomState.fitWidth : true;
  const manualScale = open && zoomState.key === currentDocKey ? zoomState.manualScale : 1;
  const sheetHeight =
    open && !unscaled && measuredSheet && measuredSheet.key === currentDocKey
      ? Math.max(contentHeightPx, measuredSheet.height)
      : contentHeightPx;

  const fitWidthRef = useRef(fitWidth);
  const fitScaleRef = useRef(fitScale);
  const manualScaleRef = useRef(manualScale);
  const currentDocKeyRef = useRef(currentDocKey);
  const pinchStateRef = useRef<{ initialDistance: number; initialScale: number } | null>(null);

  useEffect(() => {
    fitWidthRef.current = fitWidth;
    fitScaleRef.current = fitScale;
    manualScaleRef.current = manualScale;
    currentDocKeyRef.current = currentDocKey;
  }, [fitWidth, fitScale, manualScale, currentDocKey]);

  // Measure available stage width for Fit Width scaling
  useEffect(() => {
    if (!open || !stageNode || unscaled) return;

    const updateFitScale = () => {
      const availableWidth = Math.max(280, stageNode.clientWidth - 64);
      setFitScale(computeFitWidthScale(availableWidth, contentWidthPx));
    };

    const rafId = requestAnimationFrame(updateFitScale);
    if (typeof ResizeObserver === "undefined") {
      return () => cancelAnimationFrame(rafId);
    }
    const observer = new ResizeObserver(updateFitScale);
    observer.observe(stageNode);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [open, stageNode, unscaled, contentWidthPx]);

  // Track natural unscaled height of the inner sheet so scaled wrapper scrolls accurately
  useEffect(() => {
    if (!open || !sheetNode || unscaled) return;

    const updateHeight = () => {
      const nextHeight = Math.max(contentHeightPx, sheetNode.offsetHeight || contentHeightPx);
      setMeasuredSheet({ key: currentDocKeyRef.current, height: nextHeight });
    };

    const rafId = requestAnimationFrame(updateHeight);
    if (typeof ResizeObserver === "undefined") {
      return () => cancelAnimationFrame(rafId);
    }
    const observer = new ResizeObserver(updateHeight);
    observer.observe(sheetNode);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [open, sheetNode, unscaled, contentHeightPx, currentDocKey]);

  // Non-passive wheel & 2-finger touchmove prevention for smooth trackpad/touch pinch-to-zoom
  useEffect(() => {
    if (!open || !stageNode || unscaled) return;

    const handleWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const baseScale = fitWidthRef.current ? fitScaleRef.current : manualScaleRef.current;
      const next = computeWheelZoomScale(baseScale, e.deltaY);
      setZoomState({
        key: currentDocKeyRef.current,
        fitWidth: false,
        manualScale: next,
      });
    };

    const handleNativeTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && e.cancelable) {
        e.preventDefault();
      }
    };

    stageNode.addEventListener("wheel", handleWheel, { passive: false });
    stageNode.addEventListener("touchmove", handleNativeTouchMove, { passive: false });
    return () => {
      stageNode.removeEventListener("wheel", handleWheel);
      stageNode.removeEventListener("touchmove", handleNativeTouchMove);
    };
  }, [open, stageNode, unscaled]);

  const handleToggleFitWidth = useCallback(() => {
    setZoomState((prev) => {
      const prevFit = prev.key === currentDocKey ? prev.fitWidth : true;
      const nextFit = !prevFit;
      return {
        key: currentDocKey,
        fitWidth: nextFit,
        manualScale: nextFit ? prev.manualScale : 1,
      };
    });
  }, [currentDocKey]);

  const handleTouchStart = useCallback(
    (e: ReactTouchEvent<HTMLDivElement>) => {
      if (unscaled || e.touches.length !== 2) return;
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      if (!t1 || !t2) return;
      pinchStateRef.current = {
        initialDistance: getTouchDistance(t1, t2),
        initialScale: fitWidthRef.current ? fitScaleRef.current : manualScaleRef.current,
      };
    },
    [unscaled],
  );

  const handleTouchMove = useCallback(
    (e: ReactTouchEvent<HTMLDivElement>) => {
      if (unscaled || e.touches.length !== 2 || !pinchStateRef.current) return;
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      if (!t1 || !t2) return;
      if (e.cancelable) {
        e.preventDefault();
      }
      const currentDistance = getTouchDistance(t1, t2);
      const next = computePinchZoomScale(
        pinchStateRef.current.initialScale,
        pinchStateRef.current.initialDistance,
        currentDistance,
      );
      setZoomState({
        key: currentDocKey,
        fitWidth: false,
        manualScale: next,
      });
    },
    [unscaled, currentDocKey],
  );

  const handleTouchEnd = useCallback((e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStateRef.current = null;
    }
  }, []);

  const activeScale = unscaled ? 1 : fitWidth ? fitScale : manualScale;
  const scaledWidth = Math.round(contentWidthPx * activeScale);
  const scaledHeight = Math.round(sheetHeight * activeScale);
  const minScaledHeight = Math.round(contentHeightPx * activeScale);

  const renderedChildren =
    typeof children === "function"
      ? children({ scale: activeScale, fitWidth })
      : children;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[94vh] w-[96vw] max-w-[1200px] sm:max-w-[1200px] flex-col gap-0 overflow-hidden bg-card p-0"
      >
        <DialogHeader className="flex flex-row items-center justify-between gap-3 border-b px-5 py-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <DialogTitle className="truncate text-base font-semibold">
              {title}
            </DialogTitle>
            {badges}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={fitWidth ? "secondary" : "outline"}
              aria-pressed={fitWidth}
              onClick={handleToggleFitWidth}
              className="h-8 cursor-pointer gap-1.5 px-3 text-xs"
            >
              <MoveHorizontal className="size-3.5" />
              <span>Fit Width</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={downloading}
              onClick={() => void onDownloadPdf()}
              className="h-8 cursor-pointer gap-1.5 px-3 text-xs"
            >
              {downloading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Download className="size-3.5" />
              )}
              <span>Download PDF</span>
            </Button>

            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="size-8 cursor-pointer"
              aria-label="Close preview"
            >
              <X className="size-4" />
            </Button>
          </div>
        </DialogHeader>

        {banner}

        <div
          ref={setStageNode}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          style={{ touchAction: unscaled ? undefined : "pan-x pan-y" }}
          className="flex-1 overflow-auto bg-muted/50 px-4 py-6 sm:px-8"
        >
          {unscaled ? (
            <div
              className={fitWidth ? "h-full w-full" : "mx-auto h-full max-w-full"}
              style={fitWidth ? undefined : { width: `${contentWidthPx}px` }}
            >
              {renderedChildren}
            </div>
          ) : (
            <div
              className="mx-auto"
              style={{
                width: `${scaledWidth}px`,
                height: `${scaledHeight}px`,
                minHeight: `${minScaledHeight}px`,
              }}
            >
              <div
                ref={setSheetNode}
                style={{
                  width: `${contentWidthPx}px`,
                  minHeight: `${contentHeightPx}px`,
                  transform: `scale(${activeScale})`,
                  transformOrigin: "top left",
                }}
              >
                {renderedChildren}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
