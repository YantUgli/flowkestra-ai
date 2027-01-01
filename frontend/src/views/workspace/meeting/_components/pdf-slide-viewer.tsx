import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { formatPdfLoadError, loadPdfJs } from "../_lib/pdfjs-loader.ts";

export default function PdfSlideViewer({
  dataUrl,
  title,
  fullWidth = false,
  controlledPage,
  onPageChange,
  onPageCountChange,
}: {
  dataUrl: string;
  title?: string;
  fullWidth?: boolean;
  controlledPage?: number;
  onPageChange?: (page: number) => void;
  onPageCountChange?: (count: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pageCount, setPageCount] = useState(0);
  const [internalPage, setInternalPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [prevDataUrl, setPrevDataUrl] = useState(dataUrl);
  const pdfDocRef = useRef<{ numPages: number; getPage: (n: number) => Promise<unknown> } | null>(null);

  const pageNum =
    typeof controlledPage === "number"
      ? pageCount > 0
        ? Math.min(pageCount, Math.max(1, controlledPage))
        : Math.max(1, controlledPage)
      : internalPage;

  const setPage = (nextPage: number) => {
    const clamped = pageCount > 0 ? Math.min(pageCount, Math.max(1, nextPage)) : Math.max(1, nextPage);
    if (onPageChange) {
      onPageChange(clamped);
    } else {
      setInternalPage(clamped);
    }
  };

  if (dataUrl !== prevDataUrl) {
    setPrevDataUrl(dataUrl);
    setLoading(true);
    setError(null);
    setInternalPage(1);
  }

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const pdfjsLib = await loadPdfJs();

        const res = await fetch(dataUrl);
        const buffer = await res.arrayBuffer();
        const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
        if (cancelled) return;
        pdfDocRef.current = doc;
        setPageCount(doc.numPages);
        onPageCountChange?.(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          setError(formatPdfLoadError(err).message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [dataUrl]);

  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || pageCount === 0) return;

    let cancelled = false;
    (async () => {
      try {
        const page = (await doc.getPage(pageNum)) as {
          getViewport: (opts: { scale: number }) => { width: number; height: number };
          render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void> };
        };
        if (cancelled) return;
        const viewport = page.getViewport({ scale: 1.75 });
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: ctx, viewport }).promise;
      } catch {
        // Ignore render cancellation errors when flipping slides rapidly.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pageNum, pageCount]);

  if (error) {
    return (
      <iframe
        title={title || "PDF Preview"}
        src={dataUrl}
        className={
          fullWidth
            ? "h-[calc(100dvh-10rem)] min-h-[420px] w-full rounded-lg border border-border bg-white"
            : "h-[420px] w-full rounded-lg border border-border bg-white"
        }
      />
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative flex min-h-[240px] items-center justify-center overflow-hidden rounded-lg border border-border bg-neutral-950/90">
        {loading && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading slides...
          </div>
        )}
        <canvas
          ref={canvasRef}
          className={
            loading
              ? "hidden"
              : fullWidth
                ? "h-auto w-full object-contain"
                : "max-h-[460px] w-auto max-w-full object-contain"
          }
        />
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pageNum <= 1}
            onClick={(e) => {
              e.currentTarget.blur();
              setPage(pageNum - 1);
            }}
            className="h-7 gap-1 px-2.5 text-xs"
          >
            <ChevronLeft className="size-3.5" />
            Prev
          </Button>
          <span className="text-xs font-medium text-muted-foreground">
            Slide {pageNum} of {pageCount}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pageNum >= pageCount}
            onClick={(e) => {
              e.currentTarget.blur();
              setPage(pageNum + 1);
            }}
            className="h-7 gap-1 px-2.5 text-xs"
          >
            Next
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
