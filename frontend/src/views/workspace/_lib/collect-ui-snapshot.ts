export const UI_SNAPSHOT_MAX_CHARS = 28_000;
export const UI_SNAPSHOT_MAX_ELEMENTS = 240;
const WORKSPACE_ERROR_BUFFER_LIMIT = 15;

export const SENSITIVE_DOM_PATTERN =
  /passw|pwd|secret|token|api.?key|bearer|private.?key|webhook.?secret|credit.?card|debit.?card|card.?number|cc-|cvv|cvc|ssn|\bpin\s*(?:code|number)\b|otp|2fa|mfa|auth.?token|auth.?key|auth.?header|oauth/i;

const SECRET_VALUE_PATTERNS: RegExp[] = [
  /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{4,}/i,
  /\bpk_(?:live|test)_[A-Za-z0-9_-]{4,}/i,
  /\bwhsec_[A-Za-z0-9_-]{4,}/i,
  /\bxox[baprs]?-[A-Za-z0-9-]{4,}/i,
  /\bAIza[0-9A-Za-z_-]{4,}/,
  /\bBearer\s+\S+/i,
  /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/,
  /\bgh[pousr]_[A-Za-z0-9]{8,}/,
  /\bAKIA[0-9A-Z]{12,}/,
];

const INTERACTIVE_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "textarea",
  "select",
  "summary",
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="option"]',
  '[role="radio"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="tab"]',
  '[role="combobox"]',
  '[role="textbox"]',
  '[role="searchbox"]',
  '[role="slider"]',
  '[role="spinbutton"]',
  '[contenteditable="true"]',
  '[contenteditable=""]',
  '[contenteditable="plaintext-only"]',
].join(", ");

const SECURITY_EXCLUDED_ANCESTOR_SELECTOR =
  "[data-right-pane], [data-omni-cursor-overlay]";
const TRANSIENT_HIDDEN_ANCESTOR_SELECTOR = '[aria-hidden="true"], [hidden], [inert]';
const EXCLUDED_ANCESTOR_SELECTOR =
  `${SECURITY_EXCLUDED_ANCESTOR_SELECTOR}, ${TRANSIENT_HIDDEN_ANCESTOR_SELECTOR}`;

const SIDEBAR_SELECTOR = '[data-sidebar="sidebar"], [data-omni-region="sidebar"]';
const PORTAL_OVERLAY_SELECTOR = [
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[data-slot="dialog-content"]',
  '[data-slot="alert-dialog-content"]',
  '[role="listbox"]',
  '[role="menu"]',
  '[data-slot="select-content"]',
  '[data-slot="popover-content"]',
  '[data-slot="dropdown-menu-content"]',
].join(", ");

export type UiSnapshotRegion = "sidebar" | "main";

export type UiSnapshotElement = {
  uiId: string;
  region: UiSnapshotRegion;
  role: string;
  label: string;
  type?: string;
  currentValue?: string;
  checked?: boolean;
  disabled?: boolean;
  /** The page or tab that is already open. */
  current?: boolean;
  /** Clicking it only opens a menu, so the contents still have to be read. */
  opensMenu?: boolean;
  /** The button that opens the menu this element sits in. */
  openedById?: string;
  openedByLabel?: string;
  /** What the button really does, when its label alone would mislead. Set with data-omni-effect. */
  effect?: string;
};

export type WorkspaceUiSnapshot = {
  url: string;
  heading: string;
  visibleTextExcerpt: string;
  elements: UiSnapshotElement[];
  runtimeErrors?: string[];
};

const workspaceErrorBuffer: string[] = [];
let errorObserverInstalled = false;

function pushWorkspaceError(raw: string): void {
  const cleaned = redactSensitiveValue(normalizeWhitespace(raw)).slice(0, 240);
  if (!cleaned || SENSITIVE_DOM_PATTERN.test(cleaned)) return;
  if (workspaceErrorBuffer.includes(cleaned)) return;
  workspaceErrorBuffer.push(cleaned);
  if (workspaceErrorBuffer.length > WORKSPACE_ERROR_BUFFER_LIMIT) {
    workspaceErrorBuffer.shift();
  }
}

/** Installs an idempotent listener capturing runtime JS & unhandled promise errors in the workspace. */
export function installWorkspaceErrorObserver(): void {
  if (typeof window === "undefined" || errorObserverInstalled) return;
  errorObserverInstalled = true;
  window.addEventListener("error", (event) => {
    const msg = event.message || (event.error instanceof Error ? event.error.message : "");
    if (msg) pushWorkspaceError(`Runtime error: ${msg}`);
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason =
      event.reason instanceof Error
        ? event.reason.message
        : typeof event.reason === "string"
          ? event.reason
          : "";
    if (reason) pushWorkspaceError(`Request failed: ${reason}`);
  });
}

/** Collects recent runtime errors plus currently visible error toasts/alerts in the workspace. */
export function collectRecentWorkspaceErrors(doc: Document = document): string[] {
  const combined: string[] = [];
  const seen = new Set<string>();
  const add = (text: string) => {
    const cleaned = redactSensitiveValue(normalizeWhitespace(text)).slice(0, 240);
    if (!cleaned || SENSITIVE_DOM_PATTERN.test(cleaned) || seen.has(cleaned)) return;
    seen.add(cleaned);
    combined.push(cleaned);
  };

  if (typeof doc !== "undefined") {
    const alertEls = doc.querySelectorAll(
      '[data-sonner-toast][data-type="error"], [role="alert"][data-type="error"], [data-slot="form-message"], .text-destructive[role="alert"]',
    );
    for (const el of alertEls) {
      if (combined.length >= WORKSPACE_ERROR_BUFFER_LIMIT) break;
      const text = el.textContent ?? "";
      if (text.trim()) add(`Alert: ${text}`);
    }
  }

  for (let i = workspaceErrorBuffer.length - 1; i >= 0; i -= 1) {
    if (combined.length >= WORKSPACE_ERROR_BUFFER_LIMIT) break;
    add(workspaceErrorBuffer[i]!);
  }
  return combined;
}

let monotonicUiIdCounter = 0;

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function redactSensitiveValue(value: string): string {
  let out = value;
  for (const pattern of SECRET_VALUE_PATTERNS) {
    out = out.replace(new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`), "[REDACTED]");
  }
  return out;
}

export function hasSecretValuePattern(value: string): boolean {
  return SECRET_VALUE_PATTERNS.some((pattern) => pattern.test(value));
}

function getAssociatedLabelText(el: Element): string {
  const doc = el.ownerDocument;
  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy) {
    const parts = labelledBy
      .split(/\s+/)
      .map((id) => doc.getElementById(id)?.textContent ?? "")
      .map(normalizeWhitespace)
      .filter(Boolean);
    if (parts.length > 0) return parts.join(" ");
  }

  const id = el.id;
  if (id) {
    const labelEl = doc.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (labelEl) {
      const text = normalizeWhitespace(labelEl.textContent ?? "");
      if (text) return text;
    }
  }

  const wrappingLabel = el.closest("label");
  if (wrappingLabel) {
    const text = normalizeWhitespace(wrappingLabel.textContent ?? "");
    if (text) return text;
  }

  return "";
}

export function extractElementLabel(el: Element): string {
  const ariaLabel = el.getAttribute("aria-label");
  if (ariaLabel?.trim()) return normalizeWhitespace(ariaLabel).slice(0, 120);

  const associated = getAssociatedLabelText(el);
  if (associated) return associated.slice(0, 120);

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el.placeholder?.trim()) return normalizeWhitespace(el.placeholder).slice(0, 120);
  }

  if (el instanceof HTMLSelectElement) {
    const firstOpt = el.options[el.selectedIndex] ?? el.options[0];
    if (firstOpt?.textContent?.trim()) {
      return normalizeWhitespace(firstOpt.textContent).slice(0, 120);
    }
  }

  const text = normalizeWhitespace(el.textContent ?? "");
  if (text) return text.slice(0, 120);

  const title = el.getAttribute("title");
  if (title?.trim()) return normalizeWhitespace(title).slice(0, 120);

  const name = el.getAttribute("name");
  if (name?.trim()) return normalizeWhitespace(name).slice(0, 120);

  const testId = el.getAttribute("data-testid");
  if (testId?.trim()) return normalizeWhitespace(testId).slice(0, 120);

  return "";
}

export function isSensitiveElement(el: Element, precomputedLabel?: string): boolean {
  if (el.hasAttribute("data-sensitive") || el.closest("[data-sensitive]")) {
    return true;
  }

  if (el instanceof HTMLInputElement) {
    const inputType = (el.getAttribute("type") ?? el.type ?? "text").toLowerCase();
    if (inputType === "password" || inputType === "hidden") {
      return true;
    }
  }

  const autocomplete = (el.getAttribute("autocomplete") ?? "").trim().toLowerCase();
  if (
    autocomplete &&
    (autocomplete.includes("password") ||
      autocomplete.includes("cc-") ||
      autocomplete === "one-time-code")
  ) {
    return true;
  }

  const candidates = [
    precomputedLabel,
    el.getAttribute("aria-label"),
    el.getAttribute("name"),
    el.id,
    el.getAttribute("placeholder"),
    el.getAttribute("data-testid"),
    getAssociatedLabelText(el),
  ];

  for (const candidate of candidates) {
    if (candidate && SENSITIVE_DOM_PATTERN.test(candidate)) {
      return true;
    }
  }

  return false;
}

function isHiddenByStyle(el: Element, stopAt: Element | null): boolean {
  let current: Element | null = el;
  while (current) {
    if (current.matches(EXCLUDED_ANCESTOR_SELECTOR)) {
      return true;
    }
    const win = current.ownerDocument.defaultView;
    if (win) {
      const style = win.getComputedStyle(current);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") {
        return true;
      }
    }
    if (current === stopAt) break;
    current = current.parentElement;
  }
  return false;
}

function hasZeroBox(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  return rect.width <= 0 || rect.height <= 0;
}

function detectMeasuredLayout(roots: Element[], candidates: Element[]): boolean {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent ?? "" : "";
  if (ua && !/jsdom/i.test(ua)) {
    return true;
  }
  for (const root of roots) {
    const r = root.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) return true;
  }
  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) return true;
  }
  return false;
}

function isInActivePortalOverlay(el: Element): boolean {
  const overlay = el.closest(PORTAL_OVERLAY_SELECTOR);
  if (!overlay) return false;
  if (overlay.closest(EXCLUDED_ANCESTOR_SELECTOR)) return false;
  if (isHiddenByStyle(overlay, el.ownerDocument.body)) return false;
  return true;
}

export function isElementInAllowedWorkspaceBoundary(el: Element): boolean {
  if (el.closest(SECURITY_EXCLUDED_ANCESTOR_SELECTOR)) return false;
  if (!el.closest(`${SIDEBAR_SELECTOR}, #workspace-main-stage`) && !isInActivePortalOverlay(el)) {
    return false;
  }
  const label = extractElementLabel(el);
  if (isSensitiveElement(el, label)) return false;
  return true;
}

export function isElementInAllowedWorkspaceRegion(el: Element): boolean {
  if (el.closest(EXCLUDED_ANCESTOR_SELECTOR)) return false;
  return isElementInAllowedWorkspaceBoundary(el);
}

function inferRoleAndType(el: Element): { role: string; type?: string } {
  const explicitRole = el.getAttribute("role");
  const tag = el.tagName.toLowerCase();

  if (el instanceof HTMLInputElement) {
    const inputType = (el.getAttribute("type") ?? el.type ?? "text").toLowerCase();
    const role =
      explicitRole ??
      (inputType === "checkbox"
        ? "checkbox"
        : inputType === "radio"
          ? "radio"
          : inputType === "search"
            ? "searchbox"
            : inputType === "range"
              ? "slider"
              : inputType === "number"
                ? "spinbutton"
                : inputType === "submit" || inputType === "button" || inputType === "reset"
                  ? "button"
                  : "textbox");
    return { role, type: inputType };
  }

  if (el instanceof HTMLTextAreaElement) {
    return { role: explicitRole ?? "textbox", type: "textarea" };
  }

  if (el instanceof HTMLSelectElement) {
    return { role: explicitRole ?? "combobox", type: "select" };
  }

  if (tag === "a") {
    return { role: explicitRole ?? "link", type: "link" };
  }

  if (tag === "button") {
    return {
      role: explicitRole ?? "button",
      type: el.getAttribute("type")?.toLowerCase() ?? "button",
    };
  }

  if (el instanceof HTMLElement && el.isContentEditable) {
    return { role: explicitRole ?? "textbox", type: "contenteditable" };
  }

  if (el.hasAttribute("data-omni-click-to-edit")) {
    return { role: "textbox", type: "click-to-edit" };
  }

  return { role: explicitRole ?? tag, type: tag };
}

function readElementValue(el: Element): { currentValue?: string; checked?: boolean } {
  if (el instanceof HTMLInputElement) {
    const inputType = (el.getAttribute("type") ?? el.type ?? "text").toLowerCase();
    if (inputType === "checkbox" || inputType === "radio") {
      return { checked: el.checked };
    }
    const raw = el.value;
    if (!raw) return {};
    return {
      currentValue: hasSecretValuePattern(raw) ? "[REDACTED]" : raw.slice(0, 160),
    };
  }

  if (el instanceof HTMLTextAreaElement) {
    const raw = el.value;
    if (!raw) return {};
    return {
      currentValue: hasSecretValuePattern(raw) ? "[REDACTED]" : raw.slice(0, 160),
    };
  }

  if (el instanceof HTMLSelectElement) {
    const selected = el.options[el.selectedIndex];
    const raw = selected?.textContent?.trim() || el.value;
    if (!raw) return {};
    return {
      currentValue: hasSecretValuePattern(raw) ? "[REDACTED]" : raw.slice(0, 160),
    };
  }

  const ariaChecked = el.getAttribute("aria-checked");
  if (ariaChecked === "true" || ariaChecked === "false") {
    return { checked: ariaChecked === "true" };
  }

  if (el instanceof HTMLElement && el.isContentEditable) {
    const raw = normalizeWhitespace(el.textContent ?? "");
    if (!raw) return {};
    return {
      currentValue: hasSecretValuePattern(raw) ? "[REDACTED]" : raw.slice(0, 160),
    };
  }

  if (el.hasAttribute("data-omni-click-to-edit")) {
    const raw = normalizeWhitespace(el.textContent ?? "");
    if (!raw) return {};
    return {
      currentValue: hasSecretValuePattern(raw) ? "[REDACTED]" : raw.slice(0, 160),
    };
  }

  return {};
}

function isCurrentPageOrTab(el: Element): boolean {
  const ariaCurrent = el.getAttribute("aria-current");
  return (
    (ariaCurrent !== null && ariaCurrent !== "false") ||
    (el.matches("a[href]") && el.getAttribute("data-active") === "true") ||
    (el.getAttribute("role") === "tab" && el.getAttribute("aria-selected") === "true")
  );
}

function readMenuLinks(el: Element): Pick<UiSnapshotElement, "opensMenu" | "openedById" | "openedByLabel"> {
  const popup = el.getAttribute("aria-haspopup");
  const triggerId = el.closest('[role="menu"]')?.getAttribute("aria-labelledby");
  const trigger = triggerId ? el.ownerDocument.getElementById(triggerId) : null;
  const openedById = trigger?.getAttribute("data-omni-ui-id");
  return {
    ...(popup === "menu" || popup === "true" ? { opensMenu: true } : {}),
    ...(trigger && openedById ? { openedById, openedByLabel: extractElementLabel(trigger) } : {}),
  };
}

function syncCounterFromDom(doc: Document): void {
  const existing = doc.querySelectorAll("[data-omni-ui-id]");
  for (const el of existing) {
    const val = el.getAttribute("data-omni-ui-id");
    if (!val) continue;
    const match = /^ui-(\d+)$/.exec(val);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > monotonicUiIdCounter) {
        monotonicUiIdCounter = n;
      }
    }
  }
}

function assignOrReuseUiId(el: Element, usedIds: Set<string>): string {
  const existing = el.getAttribute("data-omni-ui-id")?.trim();
  if (existing && !usedIds.has(existing)) {
    usedIds.add(existing);
    return existing;
  }
  monotonicUiIdCounter += 1;
  const nextId = `ui-${monotonicUiIdCounter}`;
  el.setAttribute("data-omni-ui-id", nextId);
  usedIds.add(nextId);
  return nextId;
}

function extractSafeVisibleText(root: Element, maxChars: number): string {
  const parts: string[] = [];
  let collectedLen = 0;

  const walk = (node: Node): void => {
    if (collectedLen >= maxChars) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const text = normalizeWhitespace(node.textContent ?? "");
      if (text) {
        parts.push(text);
        collectedLen += text.length + 1;
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const tag = el.tagName;
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE" || tag === "SVG") {
      return;
    }
    if (el.matches(`${EXCLUDED_ANCESTOR_SELECTOR}, [data-sensitive]`)) {
      return;
    }
    if (
      el instanceof HTMLInputElement &&
      ["password", "hidden"].includes((el.getAttribute("type") ?? el.type ?? "").toLowerCase())
    ) {
      return;
    }
    const win = el.ownerDocument.defaultView;
    if (win) {
      const style = win.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") {
        return;
      }
    }
    for (let i = 0; i < el.childNodes.length; i += 1) {
      walk(el.childNodes[i]!);
      if (collectedLen >= maxChars) break;
    }
  };

  walk(root);
  const combined = normalizeWhitespace(parts.join(" "));
  return redactSensitiveValue(combined).slice(0, maxChars);
}

function extractHeading(mainRoot: Element | null, doc: Document): string {
  if (mainRoot) {
    const headings = mainRoot.querySelectorAll('h1, h2, [role="heading"]');
    for (const h of headings) {
      if (h.closest(`${EXCLUDED_ANCESTOR_SELECTOR}, [data-sensitive]`)) continue;
      if (isHiddenByStyle(h, mainRoot)) continue;
      const text = normalizeWhitespace(h.textContent ?? "");
      if (text) return redactSensitiveValue(text).slice(0, 160);
    }
  }
  return redactSensitiveValue(normalizeWhitespace(doc.title ?? "")).slice(0, 160);
}

function collectActiveOverlayRoots(doc: Document): Element[] {
  const candidates = Array.from(doc.querySelectorAll(PORTAL_OVERLAY_SELECTOR)).filter(
    (el) => !el.closest(EXCLUDED_ANCESTOR_SELECTOR) && !isHiddenByStyle(el, doc.body),
  );
  const topOverlays: Element[] = [];
  for (const el of candidates) {
    const containedInOuter = candidates.some((other) => other !== el && other.contains(el));
    if (!containedInOuter) {
      topOverlays.push(el);
    }
  }
  return topOverlays;
}

function collectRegionRoots(doc: Document): {
  roots: Array<{ region: UiSnapshotRegion; root: Element }>;
  activeDialogRoot: Element | null;
} {
  const roots: Array<{ region: UiSnapshotRegion; root: Element }> = [];
  const overlayRoots = collectActiveOverlayRoots(doc);
  const activeDialogRoot =
    overlayRoots.find((el) =>
      el.matches(
        '[role="dialog"], [role="alertdialog"], [data-slot="dialog-content"], [data-slot="alert-dialog-content"]',
      ),
    ) ??
    overlayRoots[0] ??
    null;

  // Put active portaled overlays (open Radix modals, Select listboxes, Popovers) first
  // so modal fields & buttons are always captured even when #workspace-main-stage is aria-hidden.
  for (const overlay of overlayRoots) {
    roots.push({ region: "main", root: overlay });
  }

  const sidebarCandidates = Array.from(doc.querySelectorAll(SIDEBAR_SELECTOR)).filter(
    (el) => !el.closest(EXCLUDED_ANCESTOR_SELECTOR),
  );

  // Deduplicate nested sidebar markers so elements are scanned once.
  for (const el of sidebarCandidates) {
    const isNested = sidebarCandidates.some((other) => other !== el && other.contains(el));
    const inOverlay = overlayRoots.some((ov) => ov.contains(el) || el.contains(ov));
    if (!isNested && !inOverlay) {
      roots.push({ region: "sidebar", root: el });
    }
  }

  const mainRoot = doc.getElementById("workspace-main-stage");
  if (mainRoot && !mainRoot.closest(EXCLUDED_ANCESTOR_SELECTOR)) {
    roots.push({ region: "main", root: mainRoot });
  }

  return { roots, activeDialogRoot };
}

function serializeWithCap(snapshot: WorkspaceUiSnapshot): string {
  let candidate: WorkspaceUiSnapshot = snapshot;
  let serialized = JSON.stringify(candidate);
  if (serialized.length <= UI_SNAPSHOT_MAX_CHARS) {
    return serialized;
  }

  for (const excerptBudget of [2400, 1200, 600, 0]) {
    candidate = {
      ...candidate,
      visibleTextExcerpt: candidate.visibleTextExcerpt.slice(0, excerptBudget),
    };
    serialized = JSON.stringify(candidate);
    if (serialized.length <= UI_SNAPSHOT_MAX_CHARS) {
      return serialized;
    }
  }

  const trimmedElements = [...candidate.elements];
  while (trimmedElements.length > 0 && serialized.length > UI_SNAPSHOT_MAX_CHARS) {
    trimmedElements.pop();
    candidate = { ...candidate, elements: trimmedElements };
    serialized = JSON.stringify(candidate);
  }

  if (serialized.length <= UI_SNAPSHOT_MAX_CHARS) {
    return serialized;
  }

  return JSON.stringify({
    url: candidate.url.slice(0, 200),
    heading: candidate.heading.slice(0, 100),
    visibleTextExcerpt: "",
    elements: [],
  }).slice(0, UI_SNAPSHOT_MAX_CHARS);
}

/**
 * Collects a sanitized, size-capped JSON snapshot of interactive UI elements
 * from ONLY the left sidebar and center main stage (never the right pane or overlays).
 */
export function collectWorkspaceUiSnapshot(doc: Document = document): string | undefined {
  if (typeof doc === "undefined") return undefined;

  const { roots: regionRoots, activeDialogRoot } = collectRegionRoots(doc);
  if (regionRoots.length === 0) return undefined;

  syncCounterFromDom(doc);

  const rawCandidates: Array<{ region: UiSnapshotRegion; root: Element; el: Element }> = [];
  const seenElements = new Set<Element>();

  for (const { region, root } of regionRoots) {
    if (isHiddenByStyle(root, doc.body)) continue;
    const matches = root.querySelectorAll(INTERACTIVE_SELECTOR);
    for (const el of matches) {
      if (seenElements.has(el)) continue;
      seenElements.add(el);
      rawCandidates.push({ region, root, el });
    }
  }

  const hasMeasuredLayout = detectMeasuredLayout(
    regionRoots.map((r) => r.root),
    rawCandidates.map((c) => c.el),
  );

  const elements: UiSnapshotElement[] = [];
  const usedIds = new Set<string>();

  for (const { region, root, el } of rawCandidates) {
    if (elements.length >= UI_SNAPSHOT_MAX_ELEMENTS) break;
    if (isHiddenByStyle(el, root)) continue;
    if (hasMeasuredLayout && hasZeroBox(el)) continue;

    const label = extractElementLabel(el);
    if (isSensitiveElement(el, label)) continue;

    const { role, type } = inferRoleAndType(el);
    const { currentValue, checked } = readElementValue(el);
    const disabled =
      el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true";

    if (!label && currentValue === undefined && checked === undefined) {
      continue;
    }

    const uiId = assignOrReuseUiId(el, usedIds);
    const effect = el.getAttribute("data-omni-effect")?.trim();
    const item: UiSnapshotElement = {
      uiId,
      region,
      role,
      label: redactSensitiveValue(label || role),
      ...(type ? { type } : {}),
      ...(currentValue !== undefined ? { currentValue } : {}),
      ...(checked !== undefined ? { checked } : {}),
      ...(disabled ? { disabled: true } : {}),
      ...(isCurrentPageOrTab(el) ? { current: true } : {}),
      ...readMenuLinks(el),
      ...(effect ? { effect } : {}),
    };
    elements.push(item);
  }

  const mainStageRoot =
    regionRoots.find((r) => r.region === "main" && r.root.id === "workspace-main-stage")?.root ??
    null;
  const foregroundTextRoot = activeDialogRoot ?? mainStageRoot ?? regionRoots[0]?.root ?? null;
  if (mainStageRoot) {
    const studioFrame = mainStageRoot.querySelector<HTMLIFrameElement>(
      'iframe[data-omni-studio-frame="landing"]',
    );
    const rawSections = studioFrame?.dataset.omniSectionsJson;
    if (rawSections) {
      try {
        const parsed = JSON.parse(rawSections) as Array<{
          sectionId?: string;
          label?: string;
        }>;
        if (Array.isArray(parsed)) {
          for (const sec of parsed.slice(0, 14)) {
            if (elements.length >= UI_SNAPSHOT_MAX_ELEMENTS) break;
            const sid = typeof sec?.sectionId === "string" ? sec.sectionId.trim() : "";
            const lbl = typeof sec?.label === "string" ? sec.label.trim() : "";
            if (!sid && !lbl) continue;
            elements.push({
              uiId: `lp-sec-${sid || String(elements.length + 1)}`,
              region: "main",
              role: "section",
              label: redactSensitiveValue(`Page Section: ${lbl || sid}`),
            });
          }
        }
      } catch {
        // ignore malformed section outline metadata
      }
    }
  }
  const win = doc.defaultView;
  const url = win
    ? `${win.location.pathname}${win.location.search}`
    : "/";
  const heading = extractHeading(foregroundTextRoot, doc);
  const visibleTextExcerpt = foregroundTextRoot
    ? extractSafeVisibleText(foregroundTextRoot, 4_000)
    : "";

  const runtimeErrors = collectRecentWorkspaceErrors(doc);
  const snapshot: WorkspaceUiSnapshot = {
    url,
    heading,
    visibleTextExcerpt,
    elements,
    ...(runtimeErrors.length > 0 ? { runtimeErrors } : {}),
  };

  return serializeWithCap(snapshot);
}
