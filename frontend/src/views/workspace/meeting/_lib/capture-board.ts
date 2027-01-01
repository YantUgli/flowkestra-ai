import {
  consumeCachedStageSelection,
  getActiveStageHighlight,
  installStageSelectionTracker,
  isExcludedChrome,
  readCleanElementText,
} from "@/views/workspace/_lib/stage-selection-tracker.ts";

export {
  consumeCachedStageSelection,
  getActiveStageHighlight,
  installStageSelectionTracker,
};

const ANNOTATION_COLOR_NAMES: Record<string, string> = {
  "#ef4444": "Red",
  "#dc2626": "Red",
  "#f97316": "Orange",
  "#eab308": "Yellow",
  "#facc15": "Yellow",
  "#22c55e": "Green",
  "#10b981": "Green",
  "#84cc16": "Lime",
  "#06b6d4": "Cyan",
  "#3b82f6": "Blue",
  "#4f46e5": "Indigo",
  "#7c3aed": "Purple",
  "#a855f7": "Purple",
  "#ec4899": "Pink",
  "#f472b6": "Pink",
  "#ffffff": "White",
  "#000000": "Black",
};

function describeAnnotationColor(raw: string | null): string {
  const hex = (raw || "").trim().toLowerCase();
  if (!hex) return "Colored";
  return ANNOTATION_COLOR_NAMES[hex] ?? hex;
}

type SurfaceElement = {
  el: HTMLElement;
  rect: DOMRect;
  text: string;
  isHeading: boolean;
};

function collectSurfaceElements(
  surface: HTMLElement,
  boundsRect: Pick<DOMRect, "left" | "top" | "right" | "bottom" | "width" | "height">,
): SurfaceElement[] {
  const docBlocks = Array.from(surface.querySelectorAll<HTMLElement>("[data-doc-block]"));
  const candidates =
    docBlocks.length > 0
      ? docBlocks
      : Array.from(
          surface.querySelectorAll<HTMLElement>(
            "h1, h2, h3, h4, p, li, blockquote, pre, td, th, label, button, [role='tab'], textarea, input[type='text']",
          ),
        );

  const items: SurfaceElement[] = [];
  for (const el of candidates) {
    if (
      el.closest(".sr-only") ||
      el.classList.contains("sr-only") ||
      el.closest("[data-block-menu]") ||
      el.closest("[data-annotation-overlay]") ||
      el.closest("[data-annotation-stamp]") ||
      el.closest("[data-annotation-toolbar]") ||
      el.closest("[data-right-pane]") ||
      el.closest("[data-sidebar]") ||
      el.closest("aside")
    ) {
      continue;
    }
    if (docBlocks.length === 0 && items.some((prev) => prev.el.contains(el))) {
      continue;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (rect.bottom <= boundsRect.top + 4 || rect.top >= boundsRect.bottom - 4) continue;
    if (rect.right <= boundsRect.left + 4 || rect.left >= boundsRect.right - 4) continue;
    const text = readCleanElementText(el);
    if (!text) continue;
    const blockType = el.getAttribute("data-doc-block");
    const tag = el.tagName.toUpperCase();
    const isHeading =
      blockType === "h1" ||
      blockType === "h2" ||
      blockType === "h3" ||
      tag === "H1" ||
      tag === "H2" ||
      tag === "H3" ||
      tag === "H4";
    items.push({ el, rect, text, isHeading });
  }
  return items;
}

type PixelBox = { left: number; top: number; right: number; bottom: number };

function boxesOverlap(a: PixelBox, b: DOMRect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function describeNormalizedRegion(x1: number, y1: number, x2: number, y2: number): string {
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  const vPos = midY < 0.33 ? "top" : midY > 0.66 ? "bottom" : "middle";
  const hPos = midX < 0.33 ? "left" : midX > 0.66 ? "right" : "center";
  return vPos === "middle" && hPos === "center" ? "center of view" : `${vPos}-${hPos}`;
}

/**
 * Extracts spatial descriptions of drawn screen annotations (rectangles, circles, arrows, lines,
 * emoji stamps) along with any text currently highlighted by the user on the active stage.
 */
export function extractScreenAnnotationsAndSelection(
  preferredStageId?: string,
): string | undefined {
  if (typeof document === "undefined") return undefined;

  const preferred = preferredStageId ? document.getElementById(preferredStageId) : null;
  const mainStage = document.getElementById("workspace-main-stage");
  const candidateRoots = [preferred, mainStage].filter(
    (el, idx, arr): el is HTMLElement => Boolean(el) && arr.indexOf(el) === idx,
  );
  if (candidateRoots.length === 0) return undefined;

  const annotationLines: string[] = [];
  let itemNum = 1;
  const seenSvgs = new Set<SVGSVGElement>();
  const seenStamps = new Set<HTMLElement>();

  for (const root of candidateRoots) {
    const svgs = Array.from(root.querySelectorAll<SVGSVGElement>("svg[data-annotation-overlay='true']"));
    for (const svg of svgs) {
      if (seenSvgs.has(svg) || isExcludedChrome(svg)) continue;
      seenSvgs.add(svg);
      const shapes = Array.from(svg.querySelectorAll<SVGElement>("[data-annotation-type]"));
      if (shapes.length === 0) continue;
      const svgRect = svg.getBoundingClientRect();
      if (svgRect.width <= 0 || svgRect.height <= 0) continue;
      const surface = svg.parentElement instanceof HTMLElement ? svg.parentElement : root;
      const elements = collectSurfaceElements(surface, svgRect);

      for (const shape of shapes) {
        const type = shape.getAttribute("data-annotation-type") || "shape";
        const colorName = describeAnnotationColor(shape.getAttribute("data-annotation-color"));
        const x1 = Number(shape.getAttribute("data-x1"));
        const y1 = Number(shape.getAttribute("data-y1"));
        const x2 = Number(shape.getAttribute("data-x2"));
        const y2 = Number(shape.getAttribute("data-y2"));
        if (![x1, y1, x2, y2].every(Number.isFinite)) continue;

        const px1 = svgRect.left + x1 * svgRect.width;
        const py1 = svgRect.top + y1 * svgRect.height;
        const px2 = svgRect.left + x2 * svgRect.width;
        const py2 = svgRect.top + y2 * svgRect.height;

        const shapeLabel =
          type === "rect"
            ? "rectangle"
            : type === "circle"
              ? "circle"
              : type === "arrow"
                ? "arrow"
                : "line";

        let verb = "around";
        let hitBox: PixelBox;
        if (type === "arrow") {
          verb = "pointing at";
          hitBox = { left: px2 - 22, top: py2 - 22, right: px2 + 22, bottom: py2 + 22 };
        } else if (type === "line") {
          verb = "marking";
          hitBox = {
            left: Math.min(px1, px2) - 12,
            top: Math.min(py1, py2) - 12,
            right: Math.max(px1, px2) + 12,
            bottom: Math.max(py1, py2) + 12,
          };
        } else {
          hitBox = {
            left: Math.min(px1, px2) - 6,
            top: Math.min(py1, py2) - 6,
            right: Math.max(px1, px2) + 6,
            bottom: Math.max(py1, py2) + 6,
          };
        }

        let matched = elements.filter((item) => boxesOverlap(hitBox, item.rect));
        if (matched.length === 0 && type === "arrow") {
          const shaftBox: PixelBox = {
            left: Math.min(px1, px2) - 12,
            top: Math.min(py1, py2) - 12,
            right: Math.max(px1, px2) + 12,
            bottom: Math.max(py1, py2) + 12,
          };
          matched = elements.filter((item) => boxesOverlap(shaftBox, item.rect));
        }

        const uniqueSnippets: string[] = [];
        for (const item of matched) {
          const snippet = item.text.slice(0, 260);
          if (!uniqueSnippets.includes(snippet)) {
            uniqueSnippets.push(snippet);
          }
          if (uniqueSnippets.length >= 6) break;
        }

        if (uniqueSnippets.length > 0) {
          annotationLines.push(
            `${itemNum}. ${colorName} ${shapeLabel} ${verb}:\n${uniqueSnippets
              .map((s) => `   - "${s}"`)
              .join("\n")}`,
          );
        } else {
          annotationLines.push(
            `${itemNum}. ${colorName} ${shapeLabel} ${verb} visual region (${describeNormalizedRegion(
              x1,
              y1,
              x2,
              y2,
            )})`,
          );
        }
        itemNum += 1;
      }
    }

    const stamps = Array.from(root.querySelectorAll<HTMLElement>("[data-annotation-stamp='true']"));
    for (const stamp of stamps) {
      if (seenStamps.has(stamp) || isExcludedChrome(stamp)) continue;
      seenStamps.add(stamp);
      const surface = stamp.parentElement instanceof HTMLElement ? stamp.parentElement : root;
      const surfaceRect = surface.getBoundingClientRect();
      if (surfaceRect.width <= 0 || surfaceRect.height <= 0) continue;
      const emoji = stamp.getAttribute("data-annotation-emoji") || stamp.textContent?.trim() || "📍";
      const sx = Number(stamp.getAttribute("data-x"));
      const sy = Number(stamp.getAttribute("data-y"));
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
      const px = surfaceRect.left + sx * surfaceRect.width;
      const py = surfaceRect.top + sy * surfaceRect.height;
      const hitBox: PixelBox = { left: px - 24, top: py - 24, right: px + 24, bottom: py + 24 };
      const elements = collectSurfaceElements(surface, surfaceRect);
      const uniqueSnippets: string[] = [];
      for (const item of elements.filter((el) => boxesOverlap(hitBox, el.rect))) {
        const snippet = item.text.slice(0, 220);
        if (!uniqueSnippets.includes(snippet)) uniqueSnippets.push(snippet);
        if (uniqueSnippets.length >= 3) break;
      }
      if (uniqueSnippets.length > 0) {
        annotationLines.push(
          `${itemNum}. Stamp ${emoji} near:\n${uniqueSnippets.map((s) => `   - "${s}"`).join("\n")}`,
        );
      } else {
        annotationLines.push(
          `${itemNum}. Stamp ${emoji} at ${describeNormalizedRegion(sx, sy, sx, sy)}`,
        );
      }
      itemNum += 1;
    }
  }

  // Also detect any live or recently captured mouse/textarea text highlight across stage or chat messages.
  const activeHighlight = getActiveStageHighlight(preferredStageId);
  const highlightedText = activeHighlight?.text ?? "";

  const sections: string[] = [];
  if (annotationLines.length > 0) {
    sections.push(`Annotations currently drawn on screen:\n${annotationLines.join("\n")}`);
  }
  if (highlightedText) {
    sections.push(`User highlighted text on screen:\n"${highlightedText}"`);
  }
  if (sections.length === 0) return undefined;
  return sections.join("\n\n").slice(0, 3500);
}

export type SurfaceBounds = Pick<DOMRect, "left" | "top" | "right" | "bottom" | "width" | "height">;

export type VisualRegionCapture = {
  dataUrl: string;
  label: string;
  regionContext: string;
  width: number;
  height: number;
};

type IframeRegionItem = {
  selector: string;
  tag: string;
  text: string;
};

type IframeRegionResponse = {
  sectionId: string;
  sectionName: string;
  elements: IframeRegionItem[];
};

const MAX_CAPTURE_DATA_URL_LEN = 520_000;
const TRANSPARENT_PX =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

function boxIntersect(a: SurfaceBounds, b: SurfaceBounds): SurfaceBounds | null {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const right = Math.min(a.right, b.right);
  const bottom = Math.min(a.bottom, b.bottom);
  const width = right - left;
  const height = bottom - top;
  if (width <= 1 || height <= 1) return null;
  return { left, top, right, bottom, width, height };
}

/**
 * Returns the viewport bounds of the visible center workspace area, clamped left of `[data-right-pane]`.
 */
export function getCenterStageBounds(stageId = "workspace-main-stage"): SurfaceBounds | null {
  if (typeof document === "undefined") return null;
  const stage =
    document.getElementById(stageId) ??
    document.getElementById("workspace-main-stage");
  if (!stage) return null;
  const rawRect = stage.getBoundingClientRect();
  if (rawRect.width <= 0 || rawRect.height <= 0) return null;
  let right = rawRect.right;
  const nestedRightPane = stage.querySelector<HTMLElement>("[data-right-pane]");
  const globalRightPane = document.querySelector<HTMLElement>("[data-right-pane]");
  const rp = nestedRightPane ?? globalRightPane;
  if (rp) {
    const rpRect = rp.getBoundingClientRect();
    if (rpRect.width > 0 && rpRect.left > rawRect.left + 80) {
      right = Math.min(right, rpRect.left);
    }
  }
  const width = Math.max(0, right - rawRect.left);
  if (width <= 20) return null;
  return {
    left: rawRect.left,
    top: rawRect.top,
    right,
    bottom: rawRect.bottom,
    width,
    height: rawRect.height,
  };
}

function canvasToBoundedDataUrl(canvas: HTMLCanvasElement, maxWidth = 1280): string {
  let targetCanvas = canvas;
  if (canvas.width > maxWidth) {
    const scale = maxWidth / canvas.width;
    const scaled = document.createElement("canvas");
    scaled.width = maxWidth;
    scaled.height = Math.max(1, Math.round(canvas.height * scale));
    const sCtx = scaled.getContext("2d");
    if (sCtx) {
      sCtx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
      targetCanvas = scaled;
    }
  }
  let dataUrl = targetCanvas.toDataURL("image/jpeg", 0.84);
  if (dataUrl.length > MAX_CAPTURE_DATA_URL_LEN) {
    dataUrl = targetCanvas.toDataURL("image/jpeg", 0.72);
  }
  if (dataUrl.length > MAX_CAPTURE_DATA_URL_LEN) {
    dataUrl = targetCanvas.toDataURL("image/jpeg", 0.58);
  }
  return dataUrl;
}

const TRANSIENT_IMAGE_CACHE = new Map<string, string>();

async function urlToDataUrl(url: string, timeoutMs = 1300): Promise<string | null> {
  if (!url || url.startsWith("data:")) return url || null;
  const cached = TRANSIENT_IMAGE_CACHE.get(url);
  if (cached) return cached;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { mode: "cors", signal: controller.signal });
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (dataUrl && dataUrl.length < 350_000) {
      if (TRANSIENT_IMAGE_CACHE.size > 40) TRANSIENT_IMAGE_CACHE.clear();
      TRANSIENT_IMAGE_CACHE.set(url, dataUrl);
    }
    return dataUrl;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function inlineImagesAsDataUrls(root: ParentNode, maxImages = 16): Promise<void> {
  const imgs = Array.from(root.querySelectorAll<HTMLImageElement>("img")).slice(0, maxImages);
  await Promise.all(
    imgs.map(async (img) => {
      const src = (img.getAttribute("src") || "").trim();
      if (!src || src.startsWith("data:")) return;
      const inlined = await urlToDataUrl(src);
      img.setAttribute("src", inlined || TRANSPARENT_PX);
    }),
  );

  const styledEls = Array.from(root.querySelectorAll<HTMLElement>("[style*='url(']")).slice(0, maxImages);
  await Promise.all(
    styledEls.map(async (el) => {
      const bg = el.style.backgroundImage;
      if (!bg || !bg.includes("url(") || bg.includes("data:")) return;
      const m = /url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(bg);
      const rawUrl = m?.[1]?.trim();
      if (!rawUrl || rawUrl.startsWith("#")) return;
      const inlined = await urlToDataUrl(rawUrl);
      if (inlined) {
        el.style.backgroundImage = bg.replace(rawUrl, inlined);
      } else {
        el.style.backgroundImage = "none";
      }
    }),
  );
}

let cachedDocCss: { sig: string; css: string } | null = null;

function collectInlineDocumentCss(): string {
  if (typeof document === "undefined") return "";
  const sheets = Array.from(document.styleSheets);
  const sig = `${sheets.length}:${sheets[sheets.length - 1]?.href ?? "inline"}`;
  if (cachedDocCss && cachedDocCss.sig === sig) {
    return cachedDocCss.css;
  }
  const rules: string[] = [];
  for (const sheet of sheets) {
    try {
      const cssRules = sheet.cssRules;
      for (let i = 0; i < cssRules.length; i++) {
        const text = cssRules[i]?.cssText ?? "";
        if (!text) continue;
        if (/^@(?:import|font-face)\b/i.test(text)) continue;
        rules.push(text.replace(/url\(\s*['"]?\s*https?:[^)]+\)/gi, "none"));
      }
    } catch {
      // Skip cross-origin stylesheets cleanly
    }
  }
  const css = rules.join("\n");
  cachedDocCss = { sig, css };
  return css;
}

async function rasterizeXhtmlToCanvas(
  bodyNode: HTMLElement,
  width: number,
  height: number,
  cssText: string,
  rootClass = "",
  bodyBg = "#09090b",
): Promise<HTMLCanvasElement | null> {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const svgNs = "http://www.w3.org/2000/svg";
  const xhtmlNs = "http://www.w3.org/1999/xhtml";

  const svg = document.createElementNS(svgNs, "svg");
  svg.setAttribute("xmlns", svgNs);
  svg.setAttribute("width", String(safeW));
  svg.setAttribute("height", String(safeH));
  svg.setAttribute("viewBox", `0 0 ${safeW} ${safeH}`);

  const fo = document.createElementNS(svgNs, "foreignObject");
  fo.setAttribute("x", "0");
  fo.setAttribute("y", "0");
  fo.setAttribute("width", String(safeW));
  fo.setAttribute("height", String(safeH));

  const xhtmlHtml = document.createElementNS(xhtmlNs, "html");
  if (rootClass) xhtmlHtml.setAttribute("class", rootClass);

  const head = document.createElementNS(xhtmlNs, "head");
  const styleEl = document.createElementNS(xhtmlNs, "style");
  styleEl.textContent = cssText;
  head.appendChild(styleEl);

  const body = document.createElementNS(xhtmlNs, "body");
  body.setAttribute(
    "style",
    `margin:0;padding:0;width:${safeW}px;height:${safeH}px;overflow:hidden;background:${bodyBg};`,
  );
  body.appendChild(bodyNode);

  xhtmlHtml.appendChild(head);
  xhtmlHtml.appendChild(body);
  fo.appendChild(xhtmlHtml);
  svg.appendChild(fo);

  try {
    const xml = new XMLSerializer().serializeToString(svg);
    const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      const timer = window.setTimeout(() => resolve(null), 2600);
      el.onload = () => {
        window.clearTimeout(timer);
        resolve(el);
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
      el.src = svgUrl;
    });
    if (!img) return null;
    const canvas = document.createElement("canvas");
    canvas.width = safeW;
    canvas.height = safeH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, safeW, safeH);
    // Verify canvas is not tainted
    canvas.toDataURL("image/png");
    return canvas;
  } catch {
    return null;
  }
}

/**
 * Rasterizes an `<iframe srcdoc>` at its TRUE layout width (`iframeRect.width`) with scroll offset
 * so desktop media queries, typography, gradients, and animations render cleanly.
 */
async function renderSrcDocToVisualCanvas(
  iframeEl: HTMLIFrameElement,
  opts?: {
    offsetX?: number;
    offsetY?: number;
    viewportW?: number;
    viewportH?: number;
  },
): Promise<HTMLCanvasElement | null> {
  if (!iframeEl.srcdoc) return null;
  try {
    const rect = iframeEl.getBoundingClientRect();
    const layoutW = Math.max(1, Math.round(opts?.viewportW ?? (rect.width || 960)));
    const layoutH = Math.max(1, Math.round(opts?.viewportH ?? (rect.height || 640)));
    const offsetX = Math.round(opts?.offsetX ?? (Number(iframeEl.dataset.omniScrollX) || 0));
    const offsetY = Math.round(opts?.offsetY ?? (Number(iframeEl.dataset.omniScrollY) || 0));

    const parsed = new DOMParser().parseFromString(iframeEl.srcdoc, "text/html");
    parsed.querySelectorAll("script, noscript, link[rel='stylesheet']").forEach((n) => n.remove());

    const cssParts: string[] = [
      `html, body { margin: 0; padding: 0; width: ${layoutW}px; }`,
      `[data-omni-anim], [data-omni-anim="stagger"] > * { opacity: 1 !important; transform: none !important; transition: none !important; animation: none !important; }`,
      `header { position: static !important; }`,
    ];
    parsed.querySelectorAll("style").forEach((st) => {
      const clean = (st.textContent ?? "")
        .replace(/@(?:import|font-face)\b[^;{}]*(?:\{[^}]*\}|;)/gi, "")
        .replace(/url\(\s*['"]?\s*https?:[^)]+\)/gi, "none");
      if (clean.trim()) cssParts.push(clean);
      st.remove();
    });

    await inlineImagesAsDataUrls(parsed.body);

    const xhtmlNs = "http://www.w3.org/1999/xhtml";
    const wrapper = document.createElementNS(xhtmlNs, "div");
    wrapper.setAttribute(
      "style",
      `width:${layoutW}px;transform:translate(${-offsetX}px, ${-offsetY}px);`,
    );
    const bodyStyle = parsed.body.getAttribute("style") ?? "";
    const bodyClass = parsed.body.getAttribute("class") ?? "";
    if (bodyClass) wrapper.setAttribute("class", bodyClass);
    if (bodyStyle) {
      wrapper.setAttribute("style", `${bodyStyle};width:${layoutW}px;transform:translate(${-offsetX}px, ${-offsetY}px);`);
    }
    Array.from(parsed.body.childNodes).forEach((child) => {
      wrapper.appendChild(document.importNode(child, true));
    });

    return await rasterizeXhtmlToCanvas(wrapper, layoutW, layoutH, cssParts.join("\n"), "", "#ffffff");
  } catch {
    return null;
  }
}

async function renderElementToVisualCanvas(
  stage: HTMLElement,
  bounds: SurfaceBounds,
): Promise<HTMLCanvasElement | null> {
  if (bounds.width <= 1 || bounds.height <= 1) return null;
  try {
    const stageRect = stage.getBoundingClientRect();
    const origNodes = [stage, ...Array.from(stage.querySelectorAll("*"))];
    const clone = stage.cloneNode(true) as HTMLElement;
    const cloneNodes = [clone, ...Array.from(clone.querySelectorAll("*"))];

    const scrollAdjustments: Array<{ el: HTMLElement; st: number; sl: number }> = [];
    const canvasSwaps: Array<{ oldCanvas: Element; dataUrl: string; w: number; h: number }> = [];

    for (let i = 0; i < origNodes.length && i < cloneNodes.length; i++) {
      const orig = origNodes[i];
      const cln = cloneNodes[i];
      if (!orig || !cln) continue;
      if (orig instanceof HTMLInputElement && cln instanceof HTMLInputElement) {
        if (orig.type === "checkbox" || orig.type === "radio") {
          if (orig.checked) cln.setAttribute("checked", "checked");
          else cln.removeAttribute("checked");
        } else {
          cln.setAttribute("value", orig.value);
        }
      } else if (orig instanceof HTMLTextAreaElement && cln instanceof HTMLTextAreaElement) {
        cln.textContent = orig.value;
      } else if (orig instanceof HTMLSelectElement && cln instanceof HTMLSelectElement) {
        for (let o = 0; o < cln.options.length; o++) {
          if (o === orig.selectedIndex) cln.options[o]?.setAttribute("selected", "selected");
          else cln.options[o]?.removeAttribute("selected");
        }
      } else if (orig instanceof HTMLCanvasElement && orig.width > 0 && orig.height > 0) {
        try {
          const rect = orig.getBoundingClientRect();
          canvasSwaps.push({
            oldCanvas: cln,
            dataUrl: orig.toDataURL("image/png"),
            w: Math.max(1, Math.round(rect.width || orig.width)),
            h: Math.max(1, Math.round(rect.height || orig.height)),
          });
        } catch {
          // Ignore tainted canvas cleanly
        }
      } else if (
        orig instanceof HTMLElement &&
        cln instanceof HTMLElement &&
        i > 0 &&
        (orig.scrollTop > 0 || orig.scrollLeft > 0)
      ) {
        scrollAdjustments.push({ el: cln, st: orig.scrollTop, sl: orig.scrollLeft });
      }
    }

    for (const swap of canvasSwaps) {
      const img = document.createElement("img");
      img.src = swap.dataUrl;
      img.style.width = `${swap.w}px`;
      img.style.height = `${swap.h}px`;
      img.style.display = "block";
      swap.oldCanvas.replaceWith(img);
    }

    for (const adj of scrollAdjustments) {
      const xhtmlNs = "http://www.w3.org/1999/xhtml";
      const scrollerWrap = document.createElementNS(xhtmlNs, "div");
      scrollerWrap.setAttribute(
        "style",
        `transform:translate(${-adj.sl}px, ${-adj.st}px);`,
      );
      while (adj.el.firstChild) {
        scrollerWrap.appendChild(adj.el.firstChild);
      }
      adj.el.style.overflow = "hidden";
      adj.el.appendChild(scrollerWrap);
    }

    clone
      .querySelectorAll(
        "[data-right-pane], [data-region-selector-overlay], script, noscript, svg[data-annotation-overlay='true'], [data-annotation-stamp='true']",
      )
      .forEach((n) => n.remove());

    clone.querySelectorAll<HTMLIFrameElement>("iframe").forEach((fr) => {
      fr.removeAttribute("srcdoc");
      fr.removeAttribute("src");
      fr.style.background = "transparent";
    });

    await inlineImagesAsDataUrls(clone);

    const xhtmlNs = "http://www.w3.org/1999/xhtml";
    const stageShiftX = stageRect.left - bounds.left;
    const stageShiftY = stageRect.top - bounds.top;
    const rootWrap = document.createElementNS(xhtmlNs, "div");
    rootWrap.setAttribute(
      "style",
      `width:${Math.round(stageRect.width)}px;height:${Math.round(stageRect.height)}px;transform:translate(${Math.round(stageShiftX)}px, ${Math.round(stageShiftY)}px);`,
    );
    clone.style.width = `${Math.round(stageRect.width)}px`;
    clone.style.height = `${Math.round(stageRect.height)}px`;
    rootWrap.appendChild(clone);

    const rootComp = getComputedStyle(document.documentElement);
    const bodyComp = getComputedStyle(document.body);
    const cssText = [
      collectInlineDocumentCss(),
      `body { font-family: ${bodyComp.fontFamily}; color: ${bodyComp.color}; background: ${bodyComp.backgroundColor}; }`,
    ].join("\n");

    return await rasterizeXhtmlToCanvas(
      rootWrap,
      bounds.width,
      bounds.height,
      cssText,
      document.documentElement.className,
      bodyComp.backgroundColor || rootComp.backgroundColor || "#09090b",
    );
  } catch {
    return null;
  }
}

async function compositeVisualScene(
  stage: HTMLElement,
  bounds: SurfaceBounds,
  activeSvg: SVGSVGElement | null,
  annotatedSurface?: HTMLElement | null,
): Promise<HTMLCanvasElement | null> {
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(bounds.width));
  out.height = Math.max(1, Math.round(bounds.height));
  const ctx = out.getContext("2d");
  if (!ctx) return null;

  const bgColor = getComputedStyle(document.body).backgroundColor || "#09090b";
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, out.width, out.height);

  const outerCanvas = await renderElementToVisualCanvas(stage, bounds);
  if (outerCanvas) {
    ctx.drawImage(outerCanvas, 0, 0, out.width, out.height);
  }

  let paintedAnyVisual = Boolean(outerCanvas);
  const iframes = Array.from(stage.querySelectorAll<HTMLIFrameElement>("iframe[srcdoc]"));
  for (const frame of iframes) {
    if (isExcludedChrome(frame)) continue;
    const fRect = frame.getBoundingClientRect();
    const vis = boxIntersect(fRect, bounds);
    if (!vis) continue;
    const internalScrollX = Number(frame.dataset.omniScrollX) || 0;
    const internalScrollY = Number(frame.dataset.omniScrollY) || 0;
    const frameCanvas = await renderSrcDocToVisualCanvas(frame, {
      offsetX: vis.left - fRect.left + internalScrollX,
      offsetY: vis.top - fRect.top + internalScrollY,
      viewportW: fRect.width,
      viewportH: vis.height,
    });
    if (frameCanvas) {
      const destX = Math.round(vis.left - bounds.left);
      const destY = Math.round(vis.top - bounds.top);
      const cropW = Math.min(Math.round(vis.width), frameCanvas.width);
      const cropH = Math.min(Math.round(vis.height), frameCanvas.height);
      const srcX = Math.max(0, Math.round(vis.left - fRect.left));
      ctx.drawImage(frameCanvas, srcX, 0, cropW, cropH, destX, destY, cropW, cropH);
      paintedAnyVisual = true;
    }
  }

  if (!paintedAnyVisual) return null;

  if (activeSvg || annotatedSurface) {
    await drawSvgOverlay(ctx, activeSvg, out.width, out.height, annotatedSurface ?? stage);
  }
  return out;
}

async function queryIframeRegionContext(
  iframeEl: HTMLIFrameElement,
  rectInIframe: { left: number; top: number; right: number; bottom: number },
): Promise<IframeRegionResponse | null> {
  const win = iframeEl.contentWindow;
  if (!win) return null;
  const requestId = `reg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return await new Promise<IframeRegionResponse | null>((resolve) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(null);
    }, 350);

    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as
        | {
            source?: string;
            type?: string;
            requestId?: string;
            sectionId?: string;
            sectionName?: string;
            elements?: IframeRegionItem[];
          }
        | undefined;
      if (
        !data ||
        data.source !== "omni-lp-frame" ||
        data.type !== "regionInfo" ||
        data.requestId !== requestId
      ) {
        return;
      }
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve({
        sectionId: data.sectionId ?? "",
        sectionName: data.sectionName ?? "",
        elements: Array.isArray(data.elements) ? data.elements : [],
      });
    };

    window.addEventListener("message", onMessage);
    try {
      win.postMessage(
        {
          target: "omni-lp-frame",
          cmd: "inspectRegion",
          requestId,
          rect: rectInIframe,
        },
        "*",
      );
    } catch {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(null);
    }
  });
}

/**
 * Formats structured context describing the user's selected viewport rectangle for the AI Agent.
 */
export function formatVisualRegionContext(opts: {
  rect: SurfaceBounds;
  stageBounds: SurfaceBounds;
  iframeRegion?: IframeRegionResponse | null;
  surfaceElements?: Array<{ text: string; tag: string }>;
}): { label: string; regionContext: string } {
  const relLeft = Math.max(0, (opts.rect.left - opts.stageBounds.left) / opts.stageBounds.width);
  const relTop = Math.max(0, (opts.rect.top - opts.stageBounds.top) / opts.stageBounds.height);
  const relRight = Math.min(1, (opts.rect.right - opts.stageBounds.left) / opts.stageBounds.width);
  const relBottom = Math.min(1, (opts.rect.bottom - opts.stageBounds.top) / opts.stageBounds.height);
  const pos = describeNormalizedRegion(relLeft, relTop, relRight, relBottom);
  const dims = `${Math.round(opts.rect.width)}×${Math.round(opts.rect.height)}px`;

  if (opts.iframeRegion && (opts.iframeRegion.sectionId || opts.iframeRegion.elements.length > 0)) {
    const secLabel = opts.iframeRegion.sectionName || opts.iframeRegion.sectionId || "Selected area";
    const lines = [
      `User selected a specific part of the screen (${dims}, ${pos}) inside landing-page section "${secLabel}"${opts.iframeRegion.sectionId ? ` (data-omni-section="${opts.iframeRegion.sectionId}")` : ""}.`,
      "Focus requested edits ONLY on the elements inside this selected region:",
    ];
    for (const el of opts.iframeRegion.elements.slice(0, 8)) {
      lines.push(`- [${el.tag}] selector \`${el.selector}\`: "${el.text}"`);
    }
    return {
      label: secLabel.slice(0, 28),
      regionContext: lines.join("\n"),
    };
  }

  const lines = [
    `User selected a specific part of the screen (${dims}, located at ${pos} of the workspace).`,
    "Focus your visual inspection and edits specifically on this cropped area:",
  ];
  const snippets = (opts.surfaceElements ?? []).slice(0, 8);
  for (const item of snippets) {
    lines.push(`- [${item.tag}] "${item.text.slice(0, 140)}"`);
  }
  return {
    label: "Selected area",
    regionContext: lines.join("\n"),
  };
}

/**
 * Captures a cropped visual image of the user-selected region on the center stage, along with
 * underlying section/CSS selector hints for targeted AI edits.
 */
export async function captureVisualRegion(
  rect: { left: number; top: number; right: number; bottom: number },
  stageId = "workspace-main-stage",
): Promise<VisualRegionCapture | undefined> {
  const stageBounds = getCenterStageBounds(stageId);
  const stage =
    document.getElementById(stageId) ??
    document.getElementById("workspace-main-stage");
  if (!stageBounds || !stage) return undefined;

  const clampedRect = boxIntersect(
    {
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.right - rect.left,
      height: rect.bottom - rect.top,
    },
    stageBounds,
  );
  if (!clampedRect) return undefined;

  const iframes = Array.from(stage.querySelectorAll<HTMLIFrameElement>("iframe[srcdoc]")).filter(
    (fr) => !isExcludedChrome(fr),
  );
  let overlappingIframe: { frame: HTMLIFrameElement; rect: DOMRect } | null = null;
  for (const fr of iframes) {
    const fRect = fr.getBoundingClientRect();
    const inter = boxIntersect(clampedRect, fRect);
    if (inter && inter.width > 12 && inter.height > 12) {
      overlappingIframe = { frame: fr, rect: fRect };
      break;
    }
  }

  const iframeContextPromise = overlappingIframe
    ? queryIframeRegionContext(overlappingIframe.frame, {
        left: Math.max(0, clampedRect.left - overlappingIframe.rect.left),
        top: Math.max(0, clampedRect.top - overlappingIframe.rect.top),
        right: Math.min(overlappingIframe.rect.width, clampedRect.right - overlappingIframe.rect.left),
        bottom: Math.min(overlappingIframe.rect.height, clampedRect.bottom - overlappingIframe.rect.top),
      })
    : Promise.resolve(null);

  let dataUrl: string | undefined;

  // Fast path: selection sits strictly inside a single srcdoc iframe (renders crisp desktop view + crops exact box)
  if (
    overlappingIframe &&
    clampedRect.left >= overlappingIframe.rect.left - 1 &&
    clampedRect.right <= overlappingIframe.rect.right + 1 &&
    clampedRect.top >= overlappingIframe.rect.top - 1 &&
    clampedRect.bottom <= overlappingIframe.rect.bottom + 1
  ) {
    const fRect = overlappingIframe.rect;
    const internalScrollX = Number(overlappingIframe.frame.dataset.omniScrollX) || 0;
    const internalScrollY = Number(overlappingIframe.frame.dataset.omniScrollY) || 0;
    const fullFrameCanvas = await renderSrcDocToVisualCanvas(overlappingIframe.frame, {
      offsetX: internalScrollX,
      offsetY: clampedRect.top - fRect.top + internalScrollY,
      viewportW: fRect.width,
      viewportH: clampedRect.height,
    });
    if (fullFrameCanvas) {
      const cropCanvas = document.createElement("canvas");
      cropCanvas.width = Math.max(1, Math.round(clampedRect.width));
      cropCanvas.height = Math.max(1, Math.round(clampedRect.height));
      const cCtx = cropCanvas.getContext("2d");
      if (cCtx) {
        const srcX = Math.max(0, Math.round(clampedRect.left - fRect.left));
        cCtx.drawImage(
          fullFrameCanvas,
          srcX,
          0,
          cropCanvas.width,
          cropCanvas.height,
          0,
          0,
          cropCanvas.width,
          cropCanvas.height,
        );
        dataUrl = canvasToBoundedDataUrl(cropCanvas, 1280);
      }
    }
  }

  if (!dataUrl) {
    const composite = await compositeVisualScene(stage, clampedRect, null, stage);
    if (composite) {
      dataUrl = canvasToBoundedDataUrl(composite, 1280);
    }
  }

  if (!dataUrl && overlappingIframe) {
    dataUrl = await renderSrcDocSnapshot(overlappingIframe.frame, null, stage);
  }
  if (!dataUrl) {
    dataUrl = await renderDomSurfaceSnapshot(stage, null, clampedRect);
  }
  if (!dataUrl) return undefined;

  const iframeRegion = await iframeContextPromise;
  const surfaceElements = !iframeRegion
    ? collectSurfaceElements(stage, clampedRect).map((item) => ({
        tag: item.el.tagName.toLowerCase(),
        text: item.text,
      }))
    : [];

  const { label, regionContext } = formatVisualRegionContext({
    rect: clampedRect,
    stageBounds,
    iframeRegion,
    surfaceElements,
  });

  return {
    dataUrl,
    label,
    regionContext,
    width: Math.round(clampedRect.width),
    height: Math.round(clampedRect.height),
  };
}

export async function captureWorkspaceSnapshot(stageId = "workspace-main-stage"): Promise<string | undefined> {
  const stage = document.getElementById(stageId);
  if (!stage) return undefined;
  const svgs = Array.from(stage.querySelectorAll<SVGSVGElement>("svg[data-annotation-overlay='true']"));
  const activeSvg =
    svgs.find((s) => !isExcludedChrome(s) && s.querySelector("[data-annotation-type]")) ??
    svgs.find((s) => !isExcludedChrome(s)) ??
    null;
  const activeStamp = stage.querySelector<HTMLElement>("[data-annotation-stamp='true']");
  const validStamp = activeStamp && !isExcludedChrome(activeStamp) ? activeStamp : null;
  const annotatedSurface =
    (activeSvg?.parentElement instanceof HTMLElement ? activeSvg.parentElement : null) ??
    (validStamp?.parentElement instanceof HTMLElement ? validStamp.parentElement : null);

  const bounds = getCenterStageBounds(stageId);
  if (bounds) {
    const composite = await compositeVisualScene(
      stage,
      bounds,
      activeSvg,
      annotatedSurface,
    );
    if (composite) {
      return canvasToBoundedDataUrl(composite, 1280);
    }
  }

  if (annotatedSurface) {
    return await renderDomSurfaceSnapshot(annotatedSurface, activeSvg);
  }

  return bounds
    ? await renderDomSurfaceSnapshot(stage, null, bounds)
    : await renderDomSurfaceSnapshot(stage, null);
}

async function renderDomSurfaceSnapshot(
  surface: HTMLElement,
  svgEl: SVGSVGElement | null,
  overrideRect?: SurfaceBounds,
): Promise<string | undefined> {
  const surfaceRect: SurfaceBounds = overrideRect ?? surface.getBoundingClientRect();
  const out = document.createElement("canvas");
  out.width = 960;
  out.height =
    surfaceRect.width > 0 && surfaceRect.height > 0
      ? Math.max(480, Math.min(960, Math.round(960 * (surfaceRect.height / surfaceRect.width))))
      : 540;
  const ctx = out.getContext("2d");
  if (!ctx) return undefined;

  ctx.fillStyle = "#18181b";
  ctx.fillRect(0, 0, out.width, out.height);

  if (surfaceRect.width > 0 && surfaceRect.height > 0) {
    const elements = collectSurfaceElements(surface, surfaceRect);
    const scaleX = out.width / surfaceRect.width;
    const scaleY = out.height / surfaceRect.height;

    if (elements.length > 0) {
      for (const item of elements) {
        const drawX = Math.max(12, Math.round((item.rect.left - surfaceRect.left) * scaleX));
        const startY = Math.max(20, Math.round((item.rect.top - surfaceRect.top) * scaleY + 14));
        const maxWidth = Math.max(
          160,
          Math.min(out.width - drawX - 16, Math.round(item.rect.width * scaleX)),
        );
        ctx.fillStyle = item.isHeading ? "#fafafa" : "#e4e4e7";
        ctx.font = item.isHeading
          ? "600 16px system-ui, -apple-system, sans-serif"
          : "13px system-ui, -apple-system, sans-serif";
        const wrapped = wrapCanvasText(ctx, item.text, maxWidth, 6);
        const step = item.isHeading ? 21 : 17;
        let y = startY;
        for (const line of wrapped) {
          if (y > out.height - 10) break;
          ctx.fillText(line, drawX, y);
          y += step;
        }
      }
      await drawSvgOverlay(ctx, svgEl, out.width, out.height, surface);
      return out.toDataURL("image/jpeg", 0.84);
    }
  }

  const fallbackLines = readCleanElementText(surface)
    .split(/(?<=[.!?])\s+/)
    .slice(0, 18);
  ctx.fillStyle = "#f4f4f5";
  ctx.font = "16px system-ui, -apple-system, sans-serif";
  let y = 40;
  for (const line of fallbackLines) {
    const wrapped = wrapCanvasText(ctx, line, out.width - 64, 3);
    for (const w of wrapped) {
      if (y > out.height - 24) break;
      ctx.fillText(w, 32, y);
      y += 22;
    }
  }
  await drawSvgOverlay(ctx, svgEl, out.width, out.height, surface);
  return out.toDataURL("image/jpeg", 0.84);
}

/**
 * Captures a visual snapshot of the currently visible center Meeting/Project Board block
 * (including PDF slide canvases, images, documents, HTML cards, and SVG annotations).
 */
export async function captureBoardSnapshot(stageId = "meeting-board-stage"): Promise<string | undefined> {
  const stage = document.getElementById(stageId);
  if (!stage) return undefined;

  const stageRect = stage.getBoundingClientRect();
  const blocks = Array.from(stage.querySelectorAll<HTMLElement>("[id^='board-block-']"));
  let target: HTMLElement = stage;
  if (blocks.length > 0) {
    let bestBlock: HTMLElement | null = null;
    let bestOverlap = -1;
    for (const el of blocks) {
      const r = el.getBoundingClientRect();
      const top = Math.max(r.top, stageRect.top);
      const bottom = Math.min(r.bottom, stageRect.bottom);
      const overlap = Math.max(0, bottom - top);
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestBlock = el;
      }
    }
    target = bestBlock ?? blocks[blocks.length - 1];
  }

  const canvasEl = Array.from(target.querySelectorAll("canvas")).find(
    (el) => el.width >= 100 && el.height >= 80,
  ) ?? null;
  const imgEl = Array.from(target.querySelectorAll("img")).find(
    (el) => el.complete && el.naturalWidth >= 120 && el.naturalHeight >= 80,
  ) ?? null;
  const svgEl =
    target.querySelector<SVGSVGElement>("svg[data-annotation-overlay='true']") ??
    stage.querySelector<SVGSVGElement>("svg[data-annotation-overlay='true']");

  const out = document.createElement("canvas");
  const targetWidth = 1024;

  // Case 1: Visible PDF slide canvas or Image
  if (canvasEl && canvasEl.width > 0 && canvasEl.height > 0) {
    const scale = Math.min(1, targetWidth / canvasEl.width);
    out.width = Math.round(canvasEl.width * scale);
    out.height = Math.round(canvasEl.height * scale);
    const ctx = out.getContext("2d");
    if (!ctx) return undefined;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvasEl, 0, 0, out.width, out.height);
    await drawSvgOverlay(ctx, svgEl, out.width, out.height, target);
    return out.toDataURL("image/jpeg", 0.82);
  }

  if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
    const scale = Math.min(1, targetWidth / imgEl.naturalWidth);
    out.width = Math.round(imgEl.naturalWidth * scale);
    out.height = Math.round(imgEl.naturalHeight * scale);
    const ctx = out.getContext("2d");
    if (!ctx) return undefined;
    ctx.fillStyle = "#111111";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(imgEl, 0, 0, out.width, out.height);
    await drawSvgOverlay(ctx, svgEl, out.width, out.height, target);
    return out.toDataURL("image/jpeg", 0.82);
  }

  // Case 1.5: Sandboxed HTML srcDoc iframe block (cards, mockups, photos, diagrams)
  const iframeEl = target.querySelector<HTMLIFrameElement>("iframe[srcdoc]");
  if (iframeEl?.srcdoc) {
    const rendered = await renderSrcDocSnapshot(iframeEl, svgEl, target);
    if (rendered) return rendered;
  }

  // Case 2: Text / Document / Layout block — try real visual snapshot first, fall back to text surface
  const surface = svgEl?.parentElement instanceof HTMLElement ? svgEl.parentElement : target;
  const surfaceBounds = surface.getBoundingClientRect();
  if (surfaceBounds.width > 40 && surfaceBounds.height > 40) {
    const visualCanvas = await compositeVisualScene(surface, surfaceBounds, svgEl, surface);
    if (visualCanvas) {
      return canvasToBoundedDataUrl(visualCanvas, 1024);
    }
  }
  return await renderDomSurfaceSnapshot(surface, svgEl);
}

async function loadImageForCanvas(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    const timer = window.setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function getSvgDimensions(svg: SVGElement): { width: number; height: number } {
  const rawW = (svg.getAttribute("width") || "").trim();
  const rawH = (svg.getAttribute("height") || "").trim();
  const vb = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
    return { width: vb[2], height: vb[3] };
  }
  if (!rawW.endsWith("%") && !rawH.endsWith("%")) {
    const attrW = parseFloat(rawW);
    const attrH = parseFloat(rawH);
    if (attrW > 0 && attrH > 0) return { width: attrW, height: attrH };
  }
  return { width: 480, height: 320 };
}

async function loadInlineSvgForCanvas(svg: SVGElement): Promise<HTMLImageElement | null> {
  try {
    const clone = svg.cloneNode(true) as SVGElement;
    if (!clone.getAttribute("xmlns")) {
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    }
    const { width, height } = getSvgDimensions(clone);
    clone.setAttribute("width", String(width));
    clone.setAttribute("height", String(height));
    const xml = new XMLSerializer().serializeToString(clone);
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    return await loadImageForCanvas(dataUrl);
  } catch {
    return null;
  }
}

const BLOCK_TAGS = new Set([
  "ADDRESS",
  "ARTICLE",
  "ASIDE",
  "BLOCKQUOTE",
  "BR",
  "DD",
  "DIV",
  "DL",
  "DT",
  "FIGCAPTION",
  "FIGURE",
  "FOOTER",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "HEADER",
  "HR",
  "LI",
  "MAIN",
  "NAV",
  "OL",
  "P",
  "PRE",
  "SECTION",
  "TABLE",
  "TR",
  "UL",
]);

const HEADING_TAGS = new Set(["H1", "H2", "H3", "H4"]);

type ExtractedLine = { text: string; isHeading: boolean };

/**
 * Walks a parsed HTML body and produces cleanly separated lines so adjacent
 * badges, spans, headings, and paragraphs never run together.
 */
function extractReadableLines(root: HTMLElement | null): ExtractedLine[] {
  if (!root) return [];
  const results: ExtractedLine[] = [];
  let buffer = "";
  let inHeading = false;

  const flush = () => {
    const cleaned = buffer.replace(/\s+/g, " ").trim();
    if (cleaned) {
      results.push({ text: cleaned, isHeading: inHeading });
    }
    buffer = "";
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const val = (node.textContent || "").replace(/\s+/g, " ");
      if (val.trim()) {
        if (buffer && !buffer.endsWith(" ") && !val.startsWith(" ")) {
          buffer += " ";
        }
        buffer += val.trim();
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE" || tag === "SVG") {
      return;
    }
    if (tag === "BR" || tag === "HR") {
      flush();
      return;
    }

    const isBlock = BLOCK_TAGS.has(tag);
    const prevHeading = inHeading;
    if (isBlock) {
      flush();
      inHeading = HEADING_TAGS.has(tag);
    } else if (buffer && !buffer.endsWith(" ")) {
      // Ensure adjacent inline chips/badges/spans always have a space between them
      buffer += " ";
    }

    for (const child of Array.from(el.childNodes)) {
      walk(child);
    }

    if (isBlock) {
      flush();
      inHeading = prevHeading;
    }
  };

  walk(root);
  flush();
  return results;
}

async function renderSrcDocSnapshot(
  iframeEl: HTMLIFrameElement,
  svgEl: SVGSVGElement | null,
  surfaceEl?: HTMLElement,
): Promise<string | undefined> {
  try {
    const rect = iframeEl.getBoundingClientRect();
    const visualCanvas = await renderSrcDocToVisualCanvas(iframeEl, {
      viewportW: rect.width > 40 ? rect.width : 960,
      viewportH: rect.height > 40 ? Math.min(rect.height, 960) : 600,
    });
    if (visualCanvas) {
      const ctx = visualCanvas.getContext("2d");
      if (ctx) {
        await drawSvgOverlay(ctx, svgEl, visualCanvas.width, visualCanvas.height, surfaceEl);
      }
      return canvasToBoundedDataUrl(visualCanvas, 1024);
    }

    const doc = new DOMParser().parseFromString(iframeEl.srcdoc, "text/html");
    const imgs = Array.from(doc.querySelectorAll("img"))
      .map((el) => ({
        src: (el.getAttribute("src") || "").trim(),
        alt: (el.getAttribute("alt") || "").trim(),
      }))
      .filter((item) => item.src.length > 0);

    // Find the most prominent inline <svg> (e.g., illustrations, portraits, charts, diagrams)
    const inlineSvgs = Array.from(doc.querySelectorAll("svg"))
      .map((el) => ({ el, ...getSvgDimensions(el) }))
      .filter((item) => item.width >= 48 && item.height >= 48)
      .sort((a, b) => b.width * b.height - a.width * a.height);

    const extracted = extractReadableLines(doc.body);
    const rawLines = extracted.map((l) => l.text);

    // Pre-load primary visual so we can size the canvas dynamically without clipping text
    let visualImg: HTMLImageElement | null = null;
    let isExternalImg = false;
    if (imgs.length > 0) {
      visualImg = await loadImageForCanvas(imgs[0].src);
      isExternalImg = Boolean(visualImg);
    }
    if (!visualImg && inlineSvgs.length > 0) {
      visualImg = await loadInlineSvgForCanvas(inlineSvgs[0].el);
    }

    const canvasW = 960;
    const padX = 28;
    const maxTextW = canvasW - padX * 2;

    // Measure wrapped text lines to compute required height cleanly
    const measureCanvas = document.createElement("canvas");
    const measureCtx = measureCanvas.getContext("2d");
    if (!measureCtx) return undefined;

    const wrappedBlocks: { lines: string[]; isHeading: boolean }[] = [];
    for (const item of extracted.slice(0, 40)) {
      measureCtx.font = item.isHeading
        ? "600 18px system-ui, -apple-system, sans-serif"
        : "16px system-ui, -apple-system, sans-serif";
      const lines = wrapCanvasText(measureCtx, item.text, maxTextW, 6);
      if (lines.length > 0) {
        wrappedBlocks.push({ lines, isHeading: item.isHeading });
      }
    }

    let visualDrawW = 0;
    let visualDrawH = 0;
    if (visualImg) {
      const maxVisW = canvasW - padX * 2;
      const maxVisH = wrappedBlocks.length > 0 ? 320 : 500;
      const scale = Math.min(maxVisW / visualImg.naturalWidth, maxVisH / visualImg.naturalHeight, 1);
      visualDrawW = Math.round(visualImg.naturalWidth * scale);
      visualDrawH = Math.round(visualImg.naturalHeight * scale);
    }

    const textBlockHeight = wrappedBlocks.reduce(
      (sum, blk) => sum + blk.lines.length * (blk.isHeading ? 26 : 24) + 10,
      0,
    );
    const fallbackBadgeH = !visualImg && imgs.length > 0 ? 62 : 0;
    const visualSectionH = visualImg ? visualDrawH + 28 : fallbackBadgeH;
    const neededHeight = 76 + visualSectionH + textBlockHeight + 28;
    const canvasH = Math.max(540, Math.min(1280, neededHeight));

    const out = document.createElement("canvas");
    out.width = canvasW;
    out.height = canvasH;
    const ctx = out.getContext("2d");
    if (!ctx) return undefined;

    ctx.fillStyle = "#18181b";
    ctx.fillRect(0, 0, out.width, out.height);

    // Header bar
    const title = iframeEl.title || "Interactive Screen";
    ctx.fillStyle = "#27272a";
    ctx.fillRect(0, 0, out.width, 48);
    ctx.fillStyle = "#fafafa";
    ctx.font = "600 18px system-ui, -apple-system, sans-serif";
    ctx.fillText(title.slice(0, 80), padX, 30);

    let y = 72;

    if (visualImg && visualDrawW > 0 && visualDrawH > 0) {
      const drawX = Math.round((out.width - visualDrawW) / 2);
      try {
        ctx.drawImage(visualImg, drawX, y, visualDrawW, visualDrawH);
        if (isExternalImg) {
          out.toDataURL("image/jpeg", 0.1);
        }
        y += visualDrawH + 28;
      } catch {
        return renderFallbackSrcDocText(title, imgs, rawLines, svgEl, surfaceEl);
      }
    } else if (imgs.length > 0) {
      const primary = imgs[0];
      ctx.fillStyle = "#27272a";
      ctx.fillRect(padX, y, out.width - padX * 2, 44);
      ctx.fillStyle = "#a1a1aa";
      ctx.font = "15px system-ui, -apple-system, sans-serif";
      const label = primary.alt
        ? `[Image displayed: ${primary.alt}]`
        : `[Image displayed: ${primary.src.slice(0, 70)}]`;
      ctx.fillText(label, padX + 14, y + 27);
      y += 62;
    }

    // Render cleanly separated paragraphs and headings
    for (const blk of wrappedBlocks) {
      ctx.fillStyle = blk.isHeading ? "#ffffff" : "#e4e4e7";
      ctx.font = blk.isHeading
        ? "600 18px system-ui, -apple-system, sans-serif"
        : "16px system-ui, -apple-system, sans-serif";
      const lineStep = blk.isHeading ? 26 : 24;
      for (const wLine of blk.lines) {
        if (y > out.height - 20) break;
        ctx.fillText(wLine, padX, y);
        y += lineStep;
      }
      y += 8;
      if (y > out.height - 20) break;
    }

    await drawSvgOverlay(ctx, svgEl, out.width, out.height, surfaceEl);
    return out.toDataURL("image/jpeg", 0.82);
  } catch {
    return undefined;
  }
}

async function renderFallbackSrcDocText(
  title: string,
  imgs: { src: string; alt: string }[],
  rawLines: string[],
  svgEl: SVGSVGElement | null,
  surfaceEl?: HTMLElement,
): Promise<string | undefined> {
  const out = document.createElement("canvas");
  out.width = 960;
  out.height = 540;
  const ctx = out.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = "#18181b";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.fillStyle = "#fafafa";
  ctx.font = "600 18px system-ui, -apple-system, sans-serif";
  ctx.fillText(title.slice(0, 80), 24, 38);
  let y = 72;
  ctx.fillStyle = "#a1a1aa";
  ctx.font = "15px system-ui, -apple-system, sans-serif";
  for (const img of imgs.slice(0, 3)) {
    ctx.fillText(
      img.alt ? `[Image displayed: ${img.alt}]` : `[Image displayed: ${img.src.slice(0, 75)}]`,
      24,
      y,
    );
    y += 24;
  }
  ctx.fillStyle = "#f4f4f5";
  ctx.font = "16px system-ui, -apple-system, sans-serif";
  for (const line of rawLines.slice(0, 18)) {
    if (y > out.height - 24) break;
    ctx.fillText(line.slice(0, 95), 24, y);
    y += 24;
  }
  await drawSvgOverlay(ctx, svgEl, out.width, out.height, surfaceEl);
  return out.toDataURL("image/jpeg", 0.82);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

async function drawSvgOverlay(
  ctx: CanvasRenderingContext2D,
  svgEl: SVGSVGElement | null,
  width: number,
  height: number,
  surfaceEl?: HTMLElement,
) {
  const host = surfaceEl ?? svgEl?.parentElement ?? undefined;
  const shapes = svgEl ? Array.from(svgEl.querySelectorAll<SVGElement>("[data-annotation-type]")) : [];
  if (shapes.length > 0) {
    for (const shape of shapes) {
      const type = shape.getAttribute("data-annotation-type");
      const stroke = shape.getAttribute("data-annotation-color") || "#ef4444";
      const fill = shape.getAttribute("data-annotation-fill") || "";
      const strokeW = Math.max(2, Number(shape.getAttribute("data-annotation-stroke-width")) || 3);
      const x1 = Number(shape.getAttribute("data-x1"));
      const y1 = Number(shape.getAttribute("data-y1"));
      const x2 = Number(shape.getAttribute("data-x2"));
      const y2 = Number(shape.getAttribute("data-y2"));
      if (![x1, y1, x2, y2].every(Number.isFinite)) continue;

      const px1 = x1 * width;
      const py1 = y1 * height;
      const px2 = x2 * width;
      const py2 = y2 * height;

      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeW;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (type === "rect") {
        const rx = Math.min(px1, px2);
        const ry = Math.min(py1, py2);
        const rw = Math.abs(px2 - px1);
        const rh = Math.abs(py2 - py1);
        drawRoundedRectPath(ctx, rx, ry, rw, rh, 8);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        ctx.stroke();
      } else if (type === "circle") {
        ctx.beginPath();
        ctx.ellipse(
          (px1 + px2) / 2,
          (py1 + py2) / 2,
          Math.abs(px2 - px1) / 2,
          Math.abs(py2 - py1) / 2,
          0,
          0,
          Math.PI * 2,
        );
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        ctx.stroke();
      } else if (type === "line" || type === "arrow") {
        ctx.beginPath();
        ctx.moveTo(px1, py1);
        ctx.lineTo(px2, py2);
        ctx.stroke();
        if (type === "arrow") {
          const angle = Math.atan2(py2 - py1, px2 - px1);
          const headLen = 16;
          ctx.beginPath();
          ctx.moveTo(px2 - headLen * Math.cos(angle - Math.PI / 6), py2 - headLen * Math.sin(angle - Math.PI / 6));
          ctx.lineTo(px2, py2);
          ctx.lineTo(px2 - headLen * Math.cos(angle + Math.PI / 6), py2 - headLen * Math.sin(angle + Math.PI / 6));
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  } else if (svgEl && svgEl.children.length > 0 && svgEl.getAttribute("data-annotation-overlay") === "true") {
    try {
      const clone = svgEl.cloneNode(true) as SVGSVGElement;
      if (!clone.getAttribute("xmlns")) {
        clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      }
      clone.setAttribute("width", String(width));
      clone.setAttribute("height", String(height));
      const xml = new XMLSerializer().serializeToString(clone);
      const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("svg load failed"));
        img.src = url;
      });
      ctx.drawImage(img, 0, 0, width, height);
    } catch {
      // Non-fatal if SVG overlay fails to rasterize
    }
  }

  if (host) {
    const stamps = Array.from(host.querySelectorAll<HTMLElement>("[data-annotation-stamp='true']"));
    for (const stamp of stamps) {
      const emoji = stamp.getAttribute("data-annotation-emoji") || stamp.textContent?.trim();
      const sx = Number(stamp.getAttribute("data-x"));
      const sy = Number(stamp.getAttribute("data-y"));
      if (!emoji || !Number.isFinite(sx) || !Number.isFinite(sy)) continue;
      ctx.save();
      ctx.font = "24px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(emoji, sx * width, sy * height);
      ctx.restore();
    }
  }
}
