export const A4_SHEET_WIDTH_PX = 794; // 210mm at 96 DPI
export const A4_SHEET_HEIGHT_PX = 1123; // 297mm at 96 DPI
export const PREVIEW_ZOOM_MIN = 0.4;
export const PREVIEW_ZOOM_MAX = 2.5;

export function clampPreviewScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(PREVIEW_ZOOM_MAX, Math.max(PREVIEW_ZOOM_MIN, Number(scale.toFixed(3))));
}

export function computeFitWidthScale(
  availableWidthPx: number,
  contentWidthPx: number = A4_SHEET_WIDTH_PX,
): number {
  if (!Number.isFinite(availableWidthPx) || !Number.isFinite(contentWidthPx) || contentWidthPx <= 0) {
    return 1;
  }
  const ratio = availableWidthPx / contentWidthPx;
  return Math.min(1.15, Math.max(0.35, Number(ratio.toFixed(3))));
}

export function computeWheelZoomScale(currentScale: number, deltaY: number): number {
  if (!Number.isFinite(deltaY)) return clampPreviewScale(currentScale);
  return clampPreviewScale(currentScale * Math.exp(-deltaY * 0.006));
}

export function computePinchZoomScale(
  initialScale: number,
  initialDistance: number,
  currentDistance: number,
): number {
  if (
    !Number.isFinite(initialDistance) ||
    !Number.isFinite(currentDistance) ||
    initialDistance <= 0
  ) {
    return clampPreviewScale(initialScale);
  }
  return clampPreviewScale(initialScale * (currentDistance / initialDistance));
}

export function getTouchDistance(
  t1: { clientX: number; clientY: number },
  t2: { clientX: number; clientY: number },
): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}
