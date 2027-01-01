const STAGE_HIGHLIGHT_TTL_MS = 120_000;
const PERSISTENT_HIGHLIGHT_NAME = "omni-persistent-highlight";

type CssHighlightRegistryLike = {
  set: (name: string, highlight: unknown) => void;
  delete: (name: string) => void;
};

type CachedStageHighlight = {
  text: string;
  sourceLabel: string;
  range?: Range;
  inputEl?: HTMLElement;
  capturedAt: number;
};

type LiveStageSelection = {
  text: string;
  sourceLabel: string;
  range?: Range;
  inputEl?: HTMLElement;
};

let cachedStageHighlight: CachedStageHighlight | null = null;

function getCssHighlightsRegistry(): CssHighlightRegistryLike | null {
  if (typeof CSS === "undefined") return null;
  const reg = (CSS as unknown as { highlights?: CssHighlightRegistryLike }).highlights;
  return reg && typeof reg.set === "function" && typeof reg.delete === "function" ? reg : null;
}

function getHighlightCtor(): (new (...ranges: Range[]) => unknown) | null {
  if (typeof globalThis === "undefined") return null;
  const ctor = (globalThis as unknown as { Highlight?: new (...ranges: Range[]) => unknown })
    .Highlight;
  return typeof ctor === "function" ? ctor : null;
}

export function readCleanElementText(el: HTMLElement): string {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    return el.value.replace(/\s+/g, " ").trim();
  }
  const textarea = el.querySelector<HTMLTextAreaElement>("textarea");
  if (textarea && textarea.value.trim()) {
    return textarea.value.replace(/\s+/g, " ").trim();
  }
  const doc = el.ownerDocument;
  const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (
        parent.closest("[data-block-menu]") ||
        parent.closest(".sr-only") ||
        parent.closest("[data-annotation-overlay]") ||
        parent.closest("[data-annotation-stamp]")
      ) {
        return NodeFilter.FILTER_REJECT;
      }
      const tag = parent.tagName.toUpperCase();
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT") {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const parts: string[] = [];
  let current = walker.nextNode();
  while (current) {
    const val = (current.textContent || "").replace(/\s+/g, " ").trim();
    if (val) parts.push(val);
    current = walker.nextNode();
  }
  const joined = parts.join(" ").trim();
  if (joined === "Type '/' for commands (table, heading, callout, image)...") {
    return "";
  }
  return joined;
}

export function isExcludedChrome(el: Element | null): boolean {
  if (!el) return false;
  return Boolean(
    el.closest("[data-right-pane]") ||
      el.closest("[data-sidebar]") ||
      el.closest("[data-annotation-toolbar]") ||
      el.closest("aside"),
  );
}

function isExcludedFromHighlight(el: Element | null): boolean {
  if (!el) return false;
  return Boolean(
    el.closest("[data-chat-composer]") ||
      el.closest("[data-sidebar]") ||
      el.closest("[data-annotation-toolbar]") ||
      el.closest("[data-block-menu]") ||
      el.closest("[data-quote-overlay]"),
  );
}

function resolveHighlightSourceLabel(node: Node | null): string {
  const el = node instanceof Element ? node : (node?.parentElement ?? null);
  const quoteEl = el?.closest("[data-quote-source]");
  const explicit = quoteEl?.getAttribute("data-quote-source")?.trim();
  if (explicit) return explicit.slice(0, 80);

  if (typeof document !== "undefined") {
    const mainStage = document.getElementById("workspace-main-stage");
    if (mainStage && el && mainStage.contains(el)) {
      const heading = mainStage.querySelector<HTMLElement>("h1, h2");
      const headingText = heading ? readCleanElementText(heading) : "";
      if (headingText) return headingText.slice(0, 80);
      return "Screen Selection";
    }
    if (el?.closest("[data-right-pane]")) {
      return "Chat Message";
    }
  }
  return "Selection";
}

function isInsideHighlightableArea(el: Element | null, roots: HTMLElement[]): boolean {
  if (!el || isExcludedFromHighlight(el)) return false;
  if (roots.some((r) => r.contains(el))) return true;
  return Boolean(el.closest("[data-right-pane]"));
}

function readLiveStageSelection(roots: HTMLElement[]): LiveStageSelection | null {
  if (typeof document === "undefined") return null;
  const activeEl = document.activeElement;
  if (
    (activeEl instanceof HTMLTextAreaElement ||
      (activeEl instanceof HTMLInputElement &&
        /^(text|search|url|email|tel)$/i.test(activeEl.type || "text"))) &&
    roots.some((r) => r.contains(activeEl)) &&
    !isExcludedChrome(activeEl)
  ) {
    const start = activeEl.selectionStart ?? 0;
    const end = activeEl.selectionEnd ?? 0;
    if (end > start) {
      const slice = activeEl.value.slice(start, end).trim();
      if (slice) {
        return {
          text: slice.slice(0, 1200),
          sourceLabel: resolveHighlightSourceLabel(activeEl),
          inputEl: activeEl.closest<HTMLElement>("[data-doc-block]") ?? activeEl,
        };
      }
    }
  }

  const winSel = typeof window !== "undefined" ? window.getSelection() : null;
  const rawSel = winSel?.toString().trim() ?? "";
  if (rawSel && winSel?.anchorNode) {
    const anchorEl =
      winSel.anchorNode instanceof HTMLElement
        ? winSel.anchorNode
        : winSel.anchorNode.parentElement;
    if (isInsideHighlightableArea(anchorEl, roots)) {
      let clonedRange: Range | undefined;
      if (winSel.rangeCount > 0) {
        try {
          clonedRange = winSel.getRangeAt(0).cloneRange();
        } catch {
          clonedRange = undefined;
        }
      }
      const sourceLabel = resolveHighlightSourceLabel(
        clonedRange?.commonAncestorContainer ?? winSel.anchorNode,
      );
      return { text: rawSel.slice(0, 1200), sourceLabel, range: clonedRange };
    }
  }
  return null;
}

function ensurePersistentHighlightStyle(): void {
  if (typeof document === "undefined" || !getCssHighlightsRegistry()) return;
  if (document.getElementById("omni-persistent-highlight-style")) return;
  const style = document.createElement("style");
  style.id = "omni-persistent-highlight-style";
  style.textContent =
    "::highlight(omni-persistent-highlight){background-color:color-mix(in oklch,var(--primary) 30%,transparent);color:inherit;}";
  document.head?.appendChild(style);
}

function clearPersistentHighlightVisual(): void {
  const registry = getCssHighlightsRegistry();
  if (registry) {
    try {
      registry.delete(PERSISTENT_HIGHLIGHT_NAME);
    } catch {
      // Non-fatal in unsupported browsers
    }
  }
  if (cachedStageHighlight?.inputEl) {
    cachedStageHighlight.inputEl.removeAttribute("data-omni-highlight-active");
  }
  if (typeof document !== "undefined") {
    for (const el of Array.from(document.querySelectorAll("[data-omni-highlight-active='true']"))) {
      el.removeAttribute("data-omni-highlight-active");
    }
  }
}

function applyPersistentHighlightVisual(entry: CachedStageHighlight): void {
  clearPersistentHighlightVisual();
  if (
    entry.range &&
    entry.range.startContainer.isConnected &&
    entry.range.endContainer.isConnected
  ) {
    const registry = getCssHighlightsRegistry();
    const HighlightCtor = getHighlightCtor();
    if (registry && HighlightCtor) {
      try {
        registry.set(PERSISTENT_HIGHLIGHT_NAME, new HighlightCtor(entry.range));
        return;
      } catch {
        // Fall through cleanly if range cannot be highlighted
      }
    }
  }
  if (entry.inputEl && entry.inputEl.isConnected) {
    entry.inputEl.setAttribute("data-omni-highlight-active", "true");
  }
}

function getDefaultHighlightRoots(): HTMLElement[] {
  if (typeof document === "undefined") return [];
  const mainStage = document.getElementById("workspace-main-stage");
  const projectBoard = document.getElementById("project-board-stage");
  const meetingBoard = document.getElementById("meeting-board-stage");
  return [projectBoard, meetingBoard, mainStage].filter(
    (el, idx, arr): el is HTMLElement => Boolean(el) && arr.indexOf(el) === idx,
  );
}

/** Returns the currently active or cached stage highlight so outgoing messages can quote it cleanly. */
export function getActiveStageHighlight(
  preferredStageId?: string,
): { text: string; sourceLabel: string } | null {
  if (typeof document === "undefined") return null;
  const preferred = preferredStageId ? document.getElementById(preferredStageId) : null;
  const defaults = getDefaultHighlightRoots();
  const roots = [preferred, ...defaults].filter(
    (el, idx, arr): el is HTMLElement => Boolean(el) && arr.indexOf(el) === idx,
  );
  const live = readLiveStageSelection(roots);
  if (live) {
    return { text: live.text, sourceLabel: live.sourceLabel };
  }
  if (
    cachedStageHighlight &&
    Date.now() - cachedStageHighlight.capturedAt <= STAGE_HIGHLIGHT_TTL_MS
  ) {
    return {
      text: cachedStageHighlight.text,
      sourceLabel: cachedStageHighlight.sourceLabel,
    };
  }
  return null;
}

/** Tracks text highlights across stages and chat, keeping them visible when focusing the composer. */
export function installStageSelectionTracker(): () => void {
  if (typeof document === "undefined") return () => {};
  ensurePersistentHighlightStyle();

  const resolveEventEl = (targetNode?: Node | null): HTMLElement | null =>
    targetNode instanceof HTMLElement
      ? targetNode
      : targetNode?.parentElement ??
        (document.activeElement instanceof HTMLElement ? document.activeElement : null);

  const isFreshCache = () =>
    Boolean(
      cachedStageHighlight &&
        Date.now() - cachedStageHighlight.capturedAt <= STAGE_HIGHLIGHT_TTL_MS,
    );

  const updateFromEvent = (targetNode?: Node | null) => {
    const roots = getDefaultHighlightRoots();
    const live = readLiveStageSelection(roots);
    if (live) {
      clearPersistentHighlightVisual();
      cachedStageHighlight = { ...live, capturedAt: Date.now() };
      return;
    }
    const targetEl = resolveEventEl(targetNode);
    if (targetEl?.closest("[data-chat-composer]")) {
      if (cachedStageHighlight && isFreshCache()) {
        applyPersistentHighlightVisual(cachedStageHighlight);
      }
      return;
    }
    if (targetEl && !isExcludedFromHighlight(targetEl)) {
      consumeCachedStageSelection();
    }
  };

  const handleSelectionChange = () => updateFromEvent();
  const handlePointerOrKey = (e: Event) => updateFromEvent(e.target as Node | null);
  const handlePointerDown = (e: Event) => {
    const targetEl = resolveEventEl(e.target as Node | null);
    if (!targetEl) return;
    if (targetEl.closest("[data-chat-composer]")) {
      if (cachedStageHighlight && isFreshCache()) {
        applyPersistentHighlightVisual(cachedStageHighlight);
      }
      return;
    }
    if (!isExcludedFromHighlight(targetEl)) {
      consumeCachedStageSelection();
    }
  };
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && cachedStageHighlight) {
      consumeCachedStageSelection();
    }
  };

  document.addEventListener("selectionchange", handleSelectionChange);
  document.addEventListener("pointerdown", handlePointerDown);
  document.addEventListener("mouseup", handlePointerOrKey);
  document.addEventListener("keyup", handlePointerOrKey);
  document.addEventListener("keydown", handleKeyDown);
  return () => {
    document.removeEventListener("selectionchange", handleSelectionChange);
    document.removeEventListener("pointerdown", handlePointerDown);
    document.removeEventListener("mouseup", handlePointerOrKey);
    document.removeEventListener("keyup", handlePointerOrKey);
    document.removeEventListener("keydown", handleKeyDown);
    consumeCachedStageSelection();
  };
}

/** Clears the cached center-pane highlight and removes its visual overlay. */
export function consumeCachedStageSelection(): void {
  clearPersistentHighlightVisual();
  cachedStageHighlight = null;
}
