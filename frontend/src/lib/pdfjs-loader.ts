export type PdfJsModule = typeof import("pdfjs-dist");

let cachedPdfJsPromise: Promise<PdfJsModule> | null = null;

/**
 * Resolves the bundled PDF.js worker URL.
 * In production builds, Vite emits `.mjs` assets as `.js` (`assetFileNames`)
 * so strict static web servers (e.g. Ubuntu Nginx) always serve the worker with
 * `application/javascript` MIME type.
 */
export function resolvePdfWorkerSrc(): string {
  return new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
}

export function isPdfWorkerLoadFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /fake worker|pdf\.worker|dynamically imported module|importing a module script failed|failed to fetch.*worker|unexpected token.*</i.test(
    msg,
  );
}

/**
 * Converts low-level PDF.js worker/network/stale-asset failures into a calm,
 * plain-English recovery message that reassures the user their draft is safe.
 */
export function formatPdfLoadError(err: unknown, fileName?: string): Error {
  if (isPdfWorkerLoadFailure(err)) {
    const target = fileName ? `"${fileName}"` : "your PDF";
    return new Error(
      `Could not load the PDF reader for ${target}. If the app was just updated, please refresh this page and try again — your current draft stays safe.`,
    );
  }
  if (err instanceof Error) {
    return err;
  }
  return new Error(
    fileName ? `Could not read "${fileName}".` : "Could not read this PDF file.",
  );
}

export async function loadPdfJs(): Promise<PdfJsModule> {
  if (!cachedPdfJsPromise) {
    cachedPdfJsPromise = (async () => {
      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = resolvePdfWorkerSrc();
      return pdfjsLib;
    })().catch((err) => {
      cachedPdfJsPromise = null;
      throw formatPdfLoadError(err);
    });
  }
  return cachedPdfJsPromise;
}

/** Exposed for unit tests to reset the cached PDF.js promise cleanly. */
export function resetPdfJsLoaderCacheForTest(): void {
  cachedPdfJsPromise = null;
}
