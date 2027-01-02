import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useMutation } from "convex/react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { UiActionPlan, UiActionStep } from "@/convex/schema/rooms.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { isRiskyLabel } from "@/lib/ui-action-risk.ts";
import {
  collectRecentWorkspaceErrors,
  collectWorkspaceUiSnapshot,
  extractElementLabel,
  installWorkspaceErrorObserver,
  isElementInAllowedWorkspaceBoundary,
  isSensitiveElement,
} from "./collect-ui-snapshot.ts";
import { useRightPane } from "./use-right-pane.ts";
import { useOptionalWorkspaceEditorBridge } from "./workspace-editor-bridge-core.ts";
import { captureWorkspaceSnapshot } from "../meeting/_lib/capture-board.ts";

export type StepProgressStatus = "pending" | "active" | "done" | "stopped" | "error";

export type PlanProgressState = {
  planId: string;
  status: "running" | "completed" | "stopped" | "error";
  stepStatuses: Record<string, StepProgressStatus>;
  completedSteps: number;
  error?: string;
};

export type CursorTargetRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type AgentCursorState = {
  visible: boolean;
  x: number;
  y: number;
  agentName: string;
  agentColor: string;
  thought: string;
  phase: "idle" | "acting" | "thinking";
  thinkingSince?: number;
  targetRect: CursorTargetRect | null;
  clicking?: boolean;
  stickySpotlight?: boolean;
};

export type RunPlanInput = {
  messageId: Id<"roomMessages">;
  workspaceId: Id<"workspaces">;
  plan: UiActionPlan;
  getPageContext?: () => string;
  allowResume?: boolean;
  auto?: boolean;
};

/** The chat that is open now. It has to stay open when a plan leaves the page, or nothing picks up the next steps. */
export type CursorChatThread = {
  workspaceId: Id<"workspaces">;
  roomId: Id<"rooms">;
  threadId: Id<"projectThreads">;
  title: string;
};

export type AgentCursorContextValue = {
  cursorState: AgentCursorState;
  activePlanProgress: Record<string, PlanProgressState>;
  isRunning: boolean;
  undonePlanIds: Record<string, boolean>;
  canUndo: (messageId: Id<"roomMessages">) => boolean;
  undoPlan: (messageId: Id<"roomMessages">) => Promise<boolean>;
  runPlan: (input: RunPlanInput) => Promise<void>;
  stopActivePlan: () => void;
  stopChain: (chainId: string) => void;
  setChatThread: (thread: CursorChatThread | null) => void;
  beginActSession: (
    agentName?: string,
    thought?: string,
    options?: { sticky?: boolean },
  ) => void;
  focusStageTarget: (opts: {
    selector?: string;
    title?: string;
    textMatch?: string;
    thought: string;
    pulseClick?: boolean;
    allowRightPane?: boolean;
  }) => Promise<void>;
  finishActSession: () => void;
};

type UndoStepRecord =
  | { kind: "dom_value"; targetId?: string; targetLabel: string; previousValue: string }
  | { kind: "dom_toggle"; targetId?: string; targetLabel: string };

type PlanUndoRecord = {
  planId: string;
  bridgeRestores: Array<() => void>;
  domSteps: UndoStepRecord[];
  previousPath: string | null;
};

const INITIAL_CURSOR_STATE: AgentCursorState = {
  visible: false,
  x: 0,
  y: 0,
  agentName: "Agent",
  agentColor: "vermilion",
  thought: "",
  phase: "idle",
  targetRect: null,
  clicking: false,
};

export type AgentCursorActionsValue = Omit<AgentCursorContextValue, "cursorState">;

const AgentCursorContext = createContext<AgentCursorContextValue | null>(null);
const AgentCursorVisualContext = createContext<AgentCursorState>(INITIAL_CURSOR_STATE);
const AgentCursorActionsContext = createContext<AgentCursorActionsValue | null>(null);

const SCROLL_PAUSE_MS = 110;
const GLIDE_PAUSE_MS = 300;
const CLICK_PULSE_MS = 90;
const POST_ACTION_PAUSE_MS = 110;
const TYPE_CHAR_MS = 30; // 30ms/char (~4x faster than 120ms, clearly visible typing without looking instant)
const INSPECT_SETTLE_INITIAL_MS = 220;
const INSPECT_SETTLE_POLL_MS = 100;
const INSPECT_SETTLE_TIMEOUT_MS = 2200;
const ELEMENT_WAIT_POLL_MS = 100;
const ELEMENT_WAIT_TIMEOUT_MS = 3000;

function hasVisibleStageSpinner(stage: HTMLElement | null): boolean {
  if (!stage) return false;
  const spinners = stage.querySelectorAll(
    '[data-slot="spinner"], [role="progressbar"], svg.animate-spin',
  );
  for (const el of spinners) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return true;
    }
  }
  return false;
}

/**
 * Waits after an `inspect` UI step until the active workspace stage finishes loading
 * (no visible loading spinner and text has settled), or until the bounded timeout elapses.
 * Detects unexpected cross-route user navigation so pending inspections don't silently snap the wrong screen.
 */
async function waitForInspectStageSettle(
  signal: AbortSignal,
  opts: {
    initialPathname: string;
    didNavigateStep: boolean;
    expectedNavigatePathname: string | null;
  },
): Promise<{ interruptedByNavigation: boolean; finalUrl: string }> {
  await abortableSleep(INSPECT_SETTLE_INITIAL_MS, signal);

  const deadline = Date.now() + INSPECT_SETTLE_TIMEOUT_MS;
  let lastTextFingerprint = "";
  let stableTicks = 0;

  while (Date.now() < deadline) {
    if (signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const currentPathname = typeof window !== "undefined" ? window.location.pathname : "";
    if (
      !opts.didNavigateStep &&
      opts.initialPathname &&
      currentPathname &&
      currentPathname !== opts.initialPathname
    ) {
      return {
        interruptedByNavigation: true,
        finalUrl: `${window.location.pathname}${window.location.search}`,
      };
    }
    if (
      opts.didNavigateStep &&
      opts.expectedNavigatePathname &&
      currentPathname &&
      currentPathname !== opts.initialPathname &&
      currentPathname !== opts.expectedNavigatePathname
    ) {
      return {
        interruptedByNavigation: true,
        finalUrl: `${window.location.pathname}${window.location.search}`,
      };
    }

    const stage = resolveVisibleWorkspaceStage();
    const loading = hasVisibleStageSpinner(stage);
    const textSample = (stage?.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 600);
    if (!loading && textSample.length > 0) {
      if (textSample === lastTextFingerprint) {
        stableTicks += 1;
        if (stableTicks >= 1) {
          break;
        }
      } else {
        lastTextFingerprint = textSample;
        stableTicks = 0;
      }
    } else {
      lastTextFingerprint = textSample;
      stableTicks = 0;
    }

    const remaining = deadline - Date.now();
    await abortableSleep(Math.min(INSPECT_SETTLE_POLL_MS, Math.max(1, remaining)), signal);
  }

  return {
    interruptedByNavigation: false,
    finalUrl:
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "",
  };
}

function resolveVisibleWorkspaceStage(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const pres = document.querySelector<HTMLElement>('[data-presentation-viewport="true"]');
  if (pres) {
    const r = pres.getBoundingClientRect();
    if (r.width > 40 && r.height > 40) return pres;
  }
  return document.getElementById("workspace-main-stage");
}

function getActButtonOrigin(): { x: number; y: number } {
  if (typeof window === "undefined") return { x: 960, y: 24 };
  const buttons = Array.from(document.querySelectorAll("[data-omni-act-button]"));
  for (let i = buttons.length - 1; i >= 0; i -= 1) {
    const actBtn = buttons[i]!;
    if (actBtn.closest('[aria-hidden="true"]')) continue;
    const rect = actBtn.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < window.innerWidth) {
      return {
        x: Math.round(rect.left + rect.width / 2),
        y: Math.round(rect.top + rect.height / 2),
      };
    }
  }
  const stage = resolveVisibleWorkspaceStage();
  if (stage) {
    const sr = stage.getBoundingClientRect();
    return {
      x: Math.round(Math.max(80, sr.right - 24)),
      y: Math.round(Math.max(24, sr.top + 24)),
    };
  }
  return {
    x: Math.max(80, window.innerWidth - 140),
    y: 28,
  };
}

class UiTargetSecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UiTargetSecurityError";
  }
}

const TARGET_CANDIDATE_SELECTOR = [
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

function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function normalizeLabel(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function isElementVisibleForInteraction(el: Element): boolean {
  if (el.closest('[data-right-pane], [data-omni-cursor-overlay], [aria-hidden="true"], [hidden], [inert]')) {
    return false;
  }
  const win = el.ownerDocument.defaultView;
  if (win) {
    let current: Element | null = el;
    while (current) {
      const style = win.getComputedStyle(current);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") {
        return false;
      }
      current = current.parentElement;
    }
  }
  return true;
}

function refuseRiskyLabel(label: string): never {
  throw new Error(`"${label}" perlu persetujuanmu dulu. Klik sendiri, atau minta GIA mengajukannya.`);
}

function assertNotRiskyAction(
  el: Element,
  requiresApproval: boolean,
  options?: { checkAlertDialog?: boolean; value?: string },
): void {
  if (requiresApproval) return;
  const label = extractElementLabel(el);
  if (options?.checkAlertDialog && el.closest('[role="alertdialog"]')) {
    refuseRiskyLabel(label || "Konfirmasi");
  }
  if (isRiskyLabel(label)) {
    refuseRiskyLabel(label);
  }
  if (options?.value !== undefined && isRiskyLabel(options.value)) {
    refuseRiskyLabel(options.value);
  }
}

const NON_TEXT_INPUT_TYPES = new Set(["button", "checkbox", "image", "radio", "range", "reset", "submit"]);

/** Enter in a message box may send it at once, and only searching is known to be harmless. */
function enterMaySubmit(el: Element): boolean {
  const isTextField =
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement && !NON_TEXT_INPUT_TYPES.has(el.type)) ||
    (el instanceof HTMLElement && el.isContentEditable);
  if (!isTextField) return false;
  const isSearch =
    (el instanceof HTMLInputElement && el.type === "search") ||
    ["searchbox", "combobox"].includes(el.getAttribute("role") ?? "") ||
    /\b(?:cari|search)\b/i.test(extractElementLabel(el));
  return !isSearch;
}

function isDisabledControl(el: Element): boolean {
  return el.matches(":disabled") || el.getAttribute("aria-disabled") === "true";
}

function assertNotRiskyEnterTarget(el: Element): void {
  if (el.closest('[role="alertdialog"]') || enterMaySubmit(el)) {
    refuseRiskyLabel(`Enter di ${extractElementLabel(el) || "kolom ini"}`);
  }
  if (
    el.matches(
      'button, a[href], input[type="submit"], input[type="button"], [role="button"], [role="link"]',
    )
  ) {
    const label = extractElementLabel(el);
    if (isRiskyLabel(label)) {
      refuseRiskyLabel(label);
    }
  }
  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    const submitBtn = el.form?.querySelector(
      'button[type="submit"], input[type="submit"], button:not([type])',
    );
    if (submitBtn) {
      const submitLabel = extractElementLabel(submitBtn);
      if (isRiskyLabel(submitLabel)) {
        refuseRiskyLabel(submitLabel);
      }
    }
  }
}

function assertAllowedTargetElement(el: Element, labelHint: string): void {
  if (el.closest('[data-right-pane], [data-omni-cursor-overlay]')) {
    throw new UiTargetSecurityError(`GIA tidak boleh menyentuh "${labelHint}".`);
  }
  if (!isElementInAllowedWorkspaceBoundary(el) || isSensitiveElement(el, extractElementLabel(el))) {
    throw new UiTargetSecurityError(`GIA tidak boleh menyentuh "${labelHint}".`);
  }
}

function findTargetElement(step: UiActionStep): Element {
  const labelHint = step.targetLabel || step.targetId || "target element";

  if (step.targetId) {
    const byOmniId = document.querySelector(`[data-omni-ui-id="${CSS.escape(step.targetId)}"]`);
    if (byOmniId) {
      assertAllowedTargetElement(byOmniId, labelHint);
      if (isElementVisibleForInteraction(byOmniId)) {
        return byOmniId;
      }
    }

    const byChromeExtId = document.querySelector(
      `[data-ra-el="${CSS.escape(step.targetId)}"], [data-ra-field="${CSS.escape(step.targetId)}"]`,
    );
    if (byChromeExtId) {
      assertAllowedTargetElement(byChromeExtId, labelHint);
      if (isElementVisibleForInteraction(byChromeExtId)) {
        return byChromeExtId;
      }
    }

    const byDomId = document.getElementById(step.targetId);
    if (byDomId) {
      assertAllowedTargetElement(byDomId, labelHint);
      if (isElementVisibleForInteraction(byDomId)) {
        return byDomId;
      }
    }
  }

  const wanted = normalizeLabel(step.targetLabel);
  if (wanted) {
    const roots = Array.from(
      document.querySelectorAll(
        '[role="dialog"], [role="alertdialog"], [data-slot="dialog-content"], [data-slot="alert-dialog-content"], [role="listbox"], [role="menu"], [data-slot="select-content"], [data-slot="popover-content"], [data-slot="dropdown-menu-content"], [data-sidebar="sidebar"], [data-omni-region="sidebar"], #workspace-main-stage',
      ),
    );
    const seen = new Set<Element>();
    const candidates: Element[] = [];

    for (const root of roots) {
      if (root.closest('[data-right-pane], [data-omni-cursor-overlay]')) continue;
      for (const el of root.querySelectorAll(TARGET_CANDIDATE_SELECTOR)) {
        if (seen.has(el)) continue;
        seen.add(el);
        candidates.push(el);
      }
    }

    // Pass 1: exact label match inside allowed regions.
    for (const el of candidates) {
      if (!isElementVisibleForInteraction(el)) continue;
      const lbl = normalizeLabel(extractElementLabel(el));
      if (lbl && lbl === wanted) {
        assertAllowedTargetElement(el, labelHint);
        return el;
      }
    }

    // Pass 2: substring label match inside allowed regions.
    for (const el of candidates) {
      if (!isElementVisibleForInteraction(el)) continue;
      const lbl = normalizeLabel(extractElementLabel(el));
      // Very short labels are part of almost anything, and the wrong button would be clicked.
      if (Math.min(lbl.length, wanted.length) >= 4 && (lbl.includes(wanted) || wanted.includes(lbl))) {
        assertAllowedTargetElement(el, labelHint);
        return el;
      }
    }
  }

  throw new Error(`"${labelHint}" tidak ditemukan di layar ini.`);
}

async function waitForTargetElement(
  step: UiActionStep,
  signal: AbortSignal,
  timeoutMs = ELEMENT_WAIT_TIMEOUT_MS,
): Promise<Element> {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    if (signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    try {
      return findTargetElement(step);
    } catch (error) {
      if (error instanceof UiTargetSecurityError || Date.now() >= deadline) {
        throw error;
      }
    }
    const remaining = deadline - Date.now();
    await abortableSleep(Math.min(ELEMENT_WAIT_POLL_MS, Math.max(1, remaining)), signal);
  }
}

function dispatchPointerAndClick(el: Element): void {
  if (el instanceof HTMLElement) {
    el.focus({ preventScroll: true });
  }
  const rect = el.getBoundingClientRect();
  const clientX = rect.left + rect.width / 2;
  const clientY = rect.top + rect.height / 2;
  const eventInit: MouseEventInit = {
    bubbles: true,
    cancelable: true,
    view: window,
    clientX,
    clientY,
    button: 0,
  };

  if (typeof PointerEvent !== "undefined") {
    el.dispatchEvent(new PointerEvent("pointerdown", { ...eventInit, pointerId: 1, pointerType: "mouse" }));
  }
  el.dispatchEvent(new MouseEvent("mousedown", eventInit));
  if (typeof PointerEvent !== "undefined") {
    el.dispatchEvent(new PointerEvent("pointerup", { ...eventInit, pointerId: 1, pointerType: "mouse" }));
  }
  el.dispatchEvent(new MouseEvent("mouseup", eventInit));

  if (el instanceof HTMLElement) {
    el.click();
  } else {
    el.dispatchEvent(new MouseEvent("click", eventInit));
  }
}

function dispatchHoverAction(el: Element): void {
  const rect = el.getBoundingClientRect();
  const clientX = rect.left + rect.width / 2;
  const clientY = rect.top + rect.height / 2;
  const eventInit: MouseEventInit = {
    bubbles: true,
    cancelable: true,
    view: window,
    clientX,
    clientY,
  };
  if (typeof PointerEvent !== "undefined") {
    el.dispatchEvent(new PointerEvent("pointerover", { ...eventInit, pointerId: 1, pointerType: "mouse" }));
    el.dispatchEvent(new PointerEvent("pointerenter", { ...eventInit, bubbles: false, pointerId: 1, pointerType: "mouse" }));
    el.dispatchEvent(new PointerEvent("pointermove", { ...eventInit, pointerId: 1, pointerType: "mouse" }));
  }
  el.dispatchEvent(new MouseEvent("mouseover", eventInit));
  el.dispatchEvent(new MouseEvent("mouseenter", { ...eventInit, bubbles: false }));
  el.dispatchEvent(new MouseEvent("mousemove", eventInit));
}

function dispatchPressKeyAction(
  target: Element,
  rawKey: string,
  requiresApproval: boolean,
): void {
  const key = rawKey.trim() || "Enter";
  if (target instanceof HTMLElement && !target.closest("[data-right-pane], [data-omni-cursor-overlay]")) {
    target.focus({ preventScroll: true });
  }
  const eventTarget: Element =
    document.activeElement &&
    !document.activeElement.closest("[data-right-pane], [data-omni-cursor-overlay]")
      ? document.activeElement
      : target;
  if (!requiresApproval && key.toLowerCase() === "enter") {
    assertNotRiskyEnterTarget(eventTarget);
  }
  const keyInit: KeyboardEventInit = {
    key,
    code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
    bubbles: true,
    cancelable: true,
  };
  const notCancelled = eventTarget.dispatchEvent(new KeyboardEvent("keydown", keyInit));
  eventTarget.dispatchEvent(new KeyboardEvent("keypress", keyInit));
  eventTarget.dispatchEvent(new KeyboardEvent("keyup", keyInit));
  if (notCancelled && key === "Enter" && eventTarget instanceof HTMLInputElement && eventTarget.form) {
    eventTarget.form.requestSubmit();
  }
}

function setNativeControlValue(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  nextValue: string,
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
  if (descriptor?.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function findMountedEditableInContainer(container: Element | null): Element | null {
  const active = document.activeElement;
  if (
    active &&
    !active.closest("[data-right-pane], [data-omni-cursor-overlay]") &&
    (active instanceof HTMLInputElement ||
      active instanceof HTMLTextAreaElement ||
      (active instanceof HTMLElement && active.isContentEditable))
  ) {
    return active;
  }
  if (!container) return null;
  return container.querySelector(
    'input:not([type="hidden"]), textarea, [contenteditable="true"]',
  );
}

async function activateClickToEditTarget(
  el: Element,
  signal: AbortSignal,
): Promise<Element> {
  if (!(el instanceof HTMLElement) || !el.hasAttribute("data-omni-click-to-edit")) {
    return el;
  }
  const existingUiId = el.getAttribute("data-omni-ui-id");
  const container = el.closest("[data-doc-block]") ?? el.parentElement;
  dispatchPointerAndClick(el);
  await abortableSleep(50, signal);
  const activated = findMountedEditableInContainer(container);
  if (!activated) return el;
  assertAllowedTargetElement(activated, existingUiId ?? "editable block");
  if (existingUiId && !activated.getAttribute("data-omni-ui-id")) {
    activated.setAttribute("data-omni-ui-id", existingUiId);
  }
  return activated;
}

function dispatchTypeAction(el: Element, value: string): void {
  if (el instanceof HTMLElement) {
    el.focus({ preventScroll: true });
  }

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    setNativeControlValue(el, value);
    return;
  }

  if (el instanceof HTMLElement && el.isContentEditable) {
    el.textContent = value;
    if (typeof InputEvent !== "undefined") {
      el.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          cancelable: true,
          inputType: "insertText",
          data: value,
        }),
      );
    } else {
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return;
  }

  throw new Error("Bagian ini tidak bisa diketik.");
}

async function dispatchSelectAction(
  el: Element,
  desiredValue: string,
  signal: AbortSignal,
  requiresApproval: boolean,
): Promise<void> {
  const wanted = desiredValue.trim();
  const wantedLower = wanted.toLowerCase();

  if (el instanceof HTMLSelectElement) {
    el.focus({ preventScroll: true });
    const options = Array.from(el.options);
    const match =
      options.find((opt) => opt.value === wanted) ??
      options.find((opt) => opt.value.toLowerCase() === wantedLower) ??
      options.find((opt) => normalizeLabel(opt.textContent ?? "") === wantedLower) ??
      options.find((opt) => normalizeLabel(opt.textContent ?? "").includes(wantedLower));
    if (!match) {
      throw new Error(`Pilihan "${wanted}" tidak ditemukan.`);
    }
    setNativeControlValue(el, match.value);
    return;
  }

  if (el.getAttribute("role") === "combobox" || el.hasAttribute("aria-haspopup")) {
    dispatchPointerAndClick(el);
    await abortableSleep(SCROLL_PAUSE_MS, signal);

    const options = Array.from(document.querySelectorAll('[role="option"]')).filter(
      (opt) => !opt.closest('[data-right-pane], [data-omni-cursor-overlay]'),
    );
    const match =
      options.find((opt) => normalizeLabel(opt.textContent ?? "") === wantedLower) ??
      options.find((opt) => normalizeLabel(opt.textContent ?? "").includes(wantedLower));

    if (!match) {
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      throw new Error(`Pilihan "${wanted}" tidak ditemukan.`);
    }
    if (!requiresApproval) {
      const matchLabel = extractElementLabel(match);
      if (match.closest('[role="alertdialog"]') || isRiskyLabel(matchLabel)) {
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        refuseRiskyLabel(matchLabel || wanted);
      }
    }
    dispatchPointerAndClick(match);
    await abortableSleep(POST_ACTION_PAUSE_MS, signal);
    return;
  }

  dispatchPointerAndClick(el);
}

function normalizeWorkspaceNavigationTarget(
  rawPath: string,
  workspaceId: Id<"workspaces">,
): string {
  let path = rawPath.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) {
    throw new Error(`Invalid internal navigation path: "${rawPath}"`);
  }
  if (/^(?:javascript|data|vbscript|file|https?):/i.test(path)) {
    throw new Error(`Blocked non-internal navigation path: "${rawPath}"`);
  }

  const wsPrefix = `/w/${workspaceId}`;
  if (
    path === wsPrefix ||
    path.startsWith(`${wsPrefix}/`) ||
    path.startsWith(`${wsPrefix}?`) ||
    path.startsWith(`${wsPrefix}#`)
  ) {
    path = path.slice(wsPrefix.length) || "/";
  } else if (path.startsWith("/w/")) {
    throw new Error(`Cross-workspace navigation is not allowed: "${rawPath}"`);
  }

  return path === "/" ? wsPrefix : `${wsPrefix}${path.startsWith("/") ? path : `/${path}`}`;
}

function getMainStageCenterPoint(): { x: number; y: number } {
  const stage = resolveVisibleWorkspaceStage();
  if (stage) {
    const rect = stage.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + Math.min(180, rect.height / 3),
      };
    }
  }
  return {
    x: typeof window !== "undefined" ? window.innerWidth / 2 : 320,
    y: typeof window !== "undefined" ? Math.min(200, window.innerHeight / 3) : 180,
  };
}

function scrollStageByDirection(directionValue: string | undefined): void {
  const stage = resolveVisibleWorkspaceStage() ?? document.documentElement;
  const scrollable =
    stage.querySelector<HTMLElement>("[data-scroll-container], .overflow-y-auto") ?? stage;
  const dir = (directionValue ?? "down").trim().toLowerCase();

  if (dir === "top") {
    scrollable.scrollTo({ top: 0, behavior: "smooth" });
  } else if (dir === "bottom") {
    scrollable.scrollTo({ top: scrollable.scrollHeight, behavior: "smooth" });
  } else if (dir === "up") {
    scrollable.scrollBy({ top: -360, behavior: "smooth" });
  } else {
    scrollable.scrollBy({ top: 360, behavior: "smooth" });
  }
}

function findActiveLandingIframe(): HTMLIFrameElement | null {
  const stage = document.getElementById("workspace-main-stage");
  if (!stage) return null;
  const frames = stage.querySelectorAll<HTMLIFrameElement>('iframe[data-omni-studio-frame="landing"]');
  for (const frame of frames) {
    const r = frame.getBoundingClientRect();
    if (r.width > 120 && r.height > 120) return frame;
  }
  return null;
}

type LandingSectionScrollResult = {
  found: boolean;
  rect: CursorTargetRect | null;
  telemetry?: {
    sectionId?: string;
    sectionName?: string;
    viewportWidth?: number;
    computedColumns?: string;
    paddingTop?: string;
    paddingBottom?: string;
  } | null;
  availableSections?: string[];
};

async function scrollOrHighlightLandingIframe(
  frame: HTMLIFrameElement,
  opts: { direction?: string; sectionId?: string; label?: string },
  signal: AbortSignal,
): Promise<LandingSectionScrollResult> {
  const win = frame.contentWindow;
  if (!win) return { found: false, rect: null };
  const requestId = `lp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return await new Promise<LandingSectionScrollResult>((resolve) => {
    let settled = false;
    const finish = (res: LandingSectionScrollResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener("message", onReply);
      signal.removeEventListener("abort", onAbort);
      resolve(res);
    };
    const onAbort = () => finish({ found: false, rect: null });
    const onReply = (ev: MessageEvent) => {
      const data = ev.data as
        | {
            source?: string;
            type?: string;
            requestId?: string;
            found?: boolean;
            rect?: { left: number; top: number; width: number; height: number } | null;
            telemetry?: LandingSectionScrollResult["telemetry"];
            availableSections?: string[];
          }
        | undefined;
      if (!data || data.source !== "omni-lp-frame" || data.type !== "targetRect") return;
      if (data.requestId !== requestId || ev.source !== win) return;
      const frameRect = frame.getBoundingClientRect();
      const mappedRect =
        data.rect && data.rect.width > 0 && data.rect.height > 0
          ? {
              left: frameRect.left + data.rect.left,
              top: frameRect.top + data.rect.top,
              width: data.rect.width,
              height: data.rect.height,
            }
          : null;
      finish({
        found: Boolean(data.found),
        rect: mappedRect,
        telemetry: data.telemetry ?? null,
        availableSections: Array.isArray(data.availableSections)
          ? data.availableSections
          : undefined,
      });
    };
    const timer = window.setTimeout(() => finish({ found: false, rect: null }), 900);
    signal.addEventListener("abort", onAbort, { once: true });
    window.addEventListener("message", onReply);
    win.postMessage(
      {
        target: "omni-lp-frame",
        cmd: "scrollToTarget",
        requestId,
        direction: opts.direction,
        sectionId: opts.sectionId,
        label: opts.label,
      },
      "*",
    );
  });
}

async function buildInspectPageContextWithVisual(
  getPageContext?: () => string,
): Promise<string | undefined> {
  const raw = getPageContext?.();
  const runtimeErrors = collectRecentWorkspaceErrors();
  const screenshotDataUrl = await captureWorkspaceSnapshot("workspace-main-stage").catch(() => undefined);
  if (!screenshotDataUrl && runtimeErrors.length === 0) {
    return raw || undefined;
  }
  if (!raw) {
    return JSON.stringify({
      title: typeof document !== "undefined" ? document.title : "Workspace",
      url: typeof window !== "undefined" ? window.location.href : "",
      ...(screenshotDataUrl ? { screenshotDataUrl } : {}),
      ...(runtimeErrors.length > 0 ? { runtimeErrors } : {}),
    });
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return JSON.stringify({
        ...(parsed as Record<string, unknown>),
        ...(screenshotDataUrl ? { screenshotDataUrl } : {}),
        ...(runtimeErrors.length > 0 ? { runtimeErrors } : {}),
      });
    }
  } catch {
    // raw text pageContext fallback
  }
  return JSON.stringify({
    title: raw.slice(0, 140),
    text: raw,
    ...(screenshotDataUrl ? { screenshotDataUrl } : {}),
    ...(runtimeErrors.length > 0 ? { runtimeErrors } : {}),
  });
}

export function AgentCursorProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const resolveUiActionPlan = useMutation(api.rooms.resolveUiActionPlan);
  const submitUiInspectionResult = useMutation(api.rooms.submitUiInspectionResult);
  const bridge = useOptionalWorkspaceEditorBridge();
  const rightPane = useRightPane();
  const rightPaneRef = useRef(rightPane);
  useEffect(() => {
    rightPaneRef.current = rightPane;
  }, [rightPane]);
  const chatThreadRef = useRef<CursorChatThread | null>(null);
  const setChatThread = useCallback((thread: CursorChatThread | null) => {
    chatThreadRef.current = thread;
  }, []);
  /** Every area has its own chat, so this one is pinned before the page changes. */
  const keepChatOpen = useCallback((workspaceId: string) => {
    const pane = rightPaneRef.current;
    const chat = chatThreadRef.current;
    if (!pane?.setPinnedFollowThread || !chat || chat.workspaceId !== workspaceId) return;
    pane.setOpen(true);
    if (pane.pinnedFollowThread?.workspaceId === workspaceId) return;
    pane.setPinnedFollowThread({
      ...chat,
      route: `${window.location.pathname}${window.location.search}`,
      source: "auto",
      label: chat.title,
    });
  }, []);

  const [cursorState, setCursorState] = useState<AgentCursorState>(INITIAL_CURSOR_STATE);
  const [activePlanProgress, setActivePlanProgress] = useState<Record<string, PlanProgressState>>(
    {},
  );
  const [isRunning, setIsRunning] = useState(false);
  const [undoAvailableIds, setUndoAvailableIds] = useState<Record<string, boolean>>({});
  const [undonePlanIds, setUndonePlanIds] = useState<Record<string, boolean>>({});

  const startedPlanIdsRef = useRef<Set<string>>(new Set());
  const stoppedChainIdsRef = useRef<Set<string>>(new Set());
  const undoRecordsRef = useRef<Record<string, PlanUndoRecord>>({});
  const activeRunRef = useRef<{
    abortController: AbortController;
    messageId: Id<"roomMessages">;
    workspaceId: Id<"workspaces">;
    planId: string;
    chainId?: string;
    waitingForInspection?: boolean;
    completedSteps: number;
  } | null>(null);

  const beginActSession = useCallback(
    (
      agentName = "Agent",
      thought = "Berpikir...",
      options?: { sticky?: boolean },
    ) => {
      const origin = getActButtonOrigin();
      const stickySpotlight = Boolean(options?.sticky);
      let spawnedFresh = false;
      setCursorState((prev) => {
        if (prev.visible) {
          return {
            ...prev,
            agentName: agentName || prev.agentName,
            thought: thought || prev.thought || "Berpikir...",
            phase: prev.phase === "idle" ? "thinking" : prev.phase,
            thinkingSince: prev.thinkingSince ?? Date.now(),
            stickySpotlight,
          };
        }
        spawnedFresh = true;
        return {
          visible: true,
          x: origin.x,
          y: origin.y,
          agentName,
          agentColor: "emerald",
          thought: thought || "Berpikir...",
          phase: "thinking",
          thinkingSince: Date.now(),
          targetRect: null,
          clicking: false,
          stickySpotlight,
        };
      });
    if (spawnedFresh && typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        const entry = getMainStageCenterPoint();
        setCursorState((prev) =>
          prev.visible && prev.phase === "thinking" && !prev.targetRect
            ? { ...prev, x: entry.x, y: entry.y }
            : prev,
        );
      });
    }
  }, []);

  const focusStageTarget = useCallback(
    async ({
      selector,
      title,
      textMatch,
      thought,
      pulseClick = true,
      allowRightPane = false,
    }: {
      selector?: string;
      title?: string;
      textMatch?: string;
      thought: string;
      pulseClick?: boolean;
      allowRightPane?: boolean;
    }) => {
      if (typeof document === "undefined") return;
      const stageRoot = allowRightPane
        ? document
        : (resolveVisibleWorkspaceStage() ?? document);
      const excludeSelector = allowRightPane
        ? '[aria-hidden="true"]'
        : '[aria-hidden="true"], [data-right-pane]';
      let target: Element | null = null;
      if (selector) {
        const byStage = stageRoot.querySelector(selector);
        if (byStage && !byStage.closest(excludeSelector)) {
          target = byStage;
        } else {
          const globalMatch = document.querySelector(selector);
          if (globalMatch && !globalMatch.closest(excludeSelector)) {
            target = globalMatch;
          }
        }
      }
      if (!target && title) {
        const wanted = title.trim().toLowerCase();
        const blocks = Array.from(stageRoot.querySelectorAll("[data-board-block]"));
        target =
          blocks.find((b) => {
            if (b.closest(excludeSelector)) return false;
            const src = (b.getAttribute("data-quote-source") ?? "").trim().toLowerCase();
            return src === wanted || src.includes(wanted) || wanted.includes(src);
          }) ?? null;
      }
      if (!target && textMatch) {
        const wanted = textMatch.trim().toLowerCase();
        const candidates = Array.from(
          stageRoot.querySelectorAll('button, [role="tab"], a, h1, h2, h3'),
        ).filter((el) => !el.closest(excludeSelector));
        const exact = candidates.find(
          (el) => (el.textContent ?? "").trim().toLowerCase() === wanted,
        );
        target =
          exact ??
          candidates.find((el) =>
            (el.textContent ?? "").trim().toLowerCase().includes(wanted),
          ) ??
          null;
      }
      if (!target) return;

      target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      await new Promise<void>((r) => window.setTimeout(r, 90));
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      setCursorState((prev) => ({
        ...prev,
        visible: true,
        x: Math.round(rect.left + Math.min(rect.width * 0.45, rect.width - 36)),
        y: Math.round(rect.top + Math.min(rect.height * 0.45, 76)),
        agentName: prev.agentName || "Agent",
        agentColor: "emerald",
        thought,
        phase: "acting",
        thinkingSince: undefined,
        targetRect: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
        clicking: false,
      }));

      await new Promise<void>((r) => window.setTimeout(r, GLIDE_PAUSE_MS));
      if (pulseClick) {
        setCursorState((prev) =>
          prev.visible ? { ...prev, clicking: true } : prev,
        );
        await new Promise<void>((r) => window.setTimeout(r, CLICK_PULSE_MS));
        setCursorState((prev) =>
          prev.visible ? { ...prev, clicking: false } : prev,
        );
      }
    },
    [],
  );

  const finishActSession = useCallback(() => {
    setCursorState((prev) =>
      prev.visible || prev.phase !== "idle" || prev.stickySpotlight
        ? {
            ...prev,
            visible: false,
            phase: "idle",
            thinkingSince: undefined,
            targetRect: null,
            clicking: false,
            stickySpotlight: false,
          }
        : prev,
    );
  }, []);

  const stopChain = useCallback((chainId: string) => {
    if (!chainId) return;
    stoppedChainIdsRef.current.add(chainId);
  }, []);

  const stopActivePlan = useCallback(() => {
    const current = activeRunRef.current;
    activeRunRef.current = null;
    setIsRunning(false);
    finishActSession();

    if (!current) return;
    if (current.chainId) {
      stoppedChainIdsRef.current.add(current.chainId);
    }
    current.abortController.abort();
    // Allow inspect plans to be cleanly resumed later if stopped.
    startedPlanIdsRef.current.delete(current.planId);

    setActivePlanProgress((prev) => {
      const existing = prev[current.messageId];
      if (!existing) return prev;
      const nextStatuses: Record<string, StepProgressStatus> = {};
      for (const [stepId, status] of Object.entries(existing.stepStatuses)) {
        nextStatuses[stepId] = status === "done" ? "done" : "stopped";
      }
      return {
        ...prev,
        [current.messageId]: {
          ...existing,
          status: "stopped",
          stepStatuses: nextStatuses,
          completedSteps: current.completedSteps,
        },
      };
    });

    void resolveUiActionPlan({
      messageId: current.messageId,
      workspaceId: current.workspaceId,
      planId: current.planId,
      status: "stopped",
      completedSteps: current.completedSteps,
    }).catch(() => {});
  }, [resolveUiActionPlan, finishActSession]);

  useEffect(() => {
    installWorkspaceErrorObserver();
    return () => {
      activeRunRef.current?.abortController.abort();
      activeRunRef.current = null;
    };
  }, []);

  const runPlan = useCallback(
    async ({
      messageId,
      workspaceId,
      plan,
      getPageContext,
      allowResume,
      auto,
    }: RunPlanInput) => {
      if (plan.chainId && auto && stoppedChainIdsRef.current.has(plan.chainId)) {
        return;
      }
      if (allowResume && plan.mode === "inspect") {
        startedPlanIdsRef.current.delete(plan.id);
      }
      if (startedPlanIdsRef.current.has(plan.id)) {
        return;
      }
      startedPlanIdsRef.current.add(plan.id);

      const previousRun = activeRunRef.current;
      // Avoid stopping an inspect plan that is only waiting for the server to return the next plan in the same chain.
      const isChainHandoff = Boolean(
        previousRun?.waitingForInspection &&
          plan.chainId &&
          previousRun.chainId === plan.chainId,
      );
      if (previousRun && !isChainHandoff) {
        stopActivePlan();
      }
      if (plan.chainId && !auto) {
        stoppedChainIdsRef.current.delete(plan.chainId);
      }

      const abortController = new AbortController();
      const { signal } = abortController;
      const agentName = plan.agentName?.trim() || "Agent";
      const agentColor = plan.agentColor?.trim() || "vermilion";

      const initialStepStatuses: Record<string, StepProgressStatus> = {};
      for (const step of plan.steps) {
        initialStepStatuses[step.id] = "pending";
      }

      activeRunRef.current = {
        abortController,
        messageId,
        workspaceId,
        planId: plan.id,
        chainId: plan.chainId,
        waitingForInspection: false,
        completedSteps: 0,
      };
      setIsRunning(true);
      setActivePlanProgress((prev) => ({
        ...prev,
        [messageId]: {
          planId: plan.id,
          status: "running",
          stepStatuses: initialStepStatuses,
          completedSteps: 0,
        },
      }));

      const bridgeRestores = bridge?.captureUndoHandlers() ?? [];
      const initialPath =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : null;
      const domUndoSteps: UndoStepRecord[] = [];
      const inspectSectionNotes: string[] = [];
      let didNavigate = false;
      let lastActivatedEditable: Element | null = null;

      let completedSteps = 0;

      try {
        const origin = getActButtonOrigin();
        setCursorState((prev) => ({
          visible: true,
          x: prev.visible ? prev.x : origin.x,
          y: prev.visible ? prev.y : origin.y,
          agentName,
          agentColor,
          thought: plan.summary || "Memulai...",
          phase: "acting",
          thinkingSince: undefined,
          targetRect: null,
          clicking: false,
        }));
        await abortableSleep(40, signal);

        for (const step of plan.steps) {
          if (signal.aborted) {
            throw new DOMException("Aborted", "AbortError");
          }

          setActivePlanProgress((prev) => {
            const current = prev[messageId];
            if (!current) return prev;
            return {
              ...prev,
              [messageId]: {
                ...current,
                stepStatuses: {
                  ...current.stepStatuses,
                  [step.id]: "active",
                },
              },
            };
          });

          const thought = step.thought?.trim() || step.targetLabel;

          if (step.action === "navigate") {
            const targetPath = normalizeWorkspaceNavigationTarget(
              step.path ?? step.value ?? "/",
              workspaceId,
            );
            const pt = getMainStageCenterPoint();
            setCursorState({
              visible: true,
              x: pt.x,
              y: pt.y,
              agentName,
              agentColor,
              thought,
              phase: "acting",
              targetRect: null,
            });
            await abortableSleep(GLIDE_PAUSE_MS, signal);
            didNavigate = true;
            if (plan.mode === "inspect") keepChatOpen(workspaceId);
            navigate(targetPath);
            await abortableSleep(POST_ACTION_PAUSE_MS, signal);
          } else if (step.action === "scroll") {
            let targetEl: Element | null = null;
            const isStudioSectionTarget = Boolean(step.targetId?.startsWith("lp-sec-"));
            const studioFrame = findActiveLandingIframe();
            if (!isStudioSectionTarget && (step.targetId || step.targetLabel)) {
              try {
                targetEl = step.targetId
                  ? await waitForTargetElement(step, signal, 1500)
                  : findTargetElement(step);
              } catch (err) {
                if (isAbortError(err)) throw err;
                targetEl = null;
              }
            }

            if (targetEl) {
              targetEl.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
              await abortableSleep(SCROLL_PAUSE_MS, signal);
              const rect = targetEl.getBoundingClientRect();
              setCursorState({
                visible: true,
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
                agentName,
                agentColor,
                thought,
                phase: "acting",
                targetRect:
                  rect.width > 0 && rect.height > 0
                    ? {
                        left: rect.left,
                        top: rect.top,
                        width: rect.width,
                        height: rect.height,
                      }
                    : null,
              });
              await abortableSleep(GLIDE_PAUSE_MS, signal);
            } else if (studioFrame) {
              const scrollRes = await scrollOrHighlightLandingIframe(
                studioFrame,
                {
                  direction: step.value,
                  sectionId: isStudioSectionTarget ? step.targetId?.replace(/^lp-sec-/, "") : undefined,
                  label: step.targetLabel,
                },
                signal,
              );
              const frameTargetRect = scrollRes.rect;
              if (scrollRes.found && scrollRes.telemetry) {
                const t = scrollRes.telemetry;
                inspectSectionNotes.push(
                  `[Landing Section Verified: id="${t.sectionId || "unknown"}" name="${t.sectionName || step.targetLabel}" viewportWidth=${t.viewportWidth ?? 0}px columns="${t.computedColumns || "stack"}" paddingY="${t.paddingTop || "0"}/${t.paddingBottom || "0"}"]`,
                );
              } else if ((isStudioSectionTarget || step.targetLabel) && !scrollRes.found && !step.value) {
                const avail = scrollRes.availableSections?.length
                  ? ` Available sections: ${scrollRes.availableSections.join(", ")}.`
                  : "";
                throw new Error(
                  `Could not find Landing Page section "${step.targetLabel || step.targetId}".${avail}`,
                );
              }
              const frameRect = studioFrame.getBoundingClientRect();
              const pt = frameTargetRect
                ? {
                    x: frameTargetRect.left + frameTargetRect.width / 2,
                    y: frameTargetRect.top + Math.min(80, frameTargetRect.height / 2),
                  }
                : {
                    x: frameRect.left + frameRect.width / 2,
                    y: frameRect.top + Math.min(200, frameRect.height / 3),
                  };
              setCursorState({
                visible: true,
                x: pt.x,
                y: pt.y,
                agentName,
                agentColor,
                thought,
                phase: "acting",
                targetRect: frameTargetRect,
              });
              await abortableSleep(GLIDE_PAUSE_MS + POST_ACTION_PAUSE_MS, signal);
            } else {
              const pt = getMainStageCenterPoint();
              setCursorState({
                visible: true,
                x: pt.x,
                y: pt.y,
                agentName,
                agentColor,
                thought,
                phase: "acting",
                targetRect: null,
              });
              await abortableSleep(GLIDE_PAUSE_MS, signal);
              scrollStageByDirection(step.value);
              await abortableSleep(POST_ACTION_PAUSE_MS, signal);
            }
          } else if (step.action === "press_key") {
            let targetEl: Element | null = null;
            if (step.targetId || step.targetLabel) {
              try {
                targetEl = await waitForTargetElement(step, signal, 800);
              } catch (err) {
                if (isAbortError(err)) throw err;
                targetEl = null;
              }
            }
            const activeFallback =
              document.activeElement &&
              !document.activeElement.closest("[data-right-pane], [data-omni-cursor-overlay]")
                ? document.activeElement
                : (document.getElementById("workspace-main-stage") ?? document.body);
            const resolvedTarget = targetEl ?? activeFallback;
            const rect = resolvedTarget.getBoundingClientRect();
            const fallbackPt = getMainStageCenterPoint();
            const hasBox = rect.width > 0 && rect.height > 0 && resolvedTarget !== document.body;
            setCursorState({
              visible: true,
              x: hasBox ? rect.left + rect.width / 2 : fallbackPt.x,
              y: hasBox ? rect.top + rect.height / 2 : fallbackPt.y,
              agentName,
              agentColor,
              thought,
              phase: "acting",
              targetRect: hasBox
                ? {
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height,
                  }
                : null,
            });
            await abortableSleep(GLIDE_PAUSE_MS, signal);
            dispatchPressKeyAction(
              resolvedTarget,
              step.value ?? step.targetLabel ?? "Enter",
              plan.requiresApproval,
            );
            await abortableSleep(POST_ACTION_PAUSE_MS, signal);
          } else {
            const studioFrameForInspect =
              (step.action === "click" || step.action === "hover") && plan.mode === "inspect"
                ? findActiveLandingIframe()
                : null;
            const isExplicitStudioSection = Boolean(step.targetId?.startsWith("lp-sec-"));
            let handledInsideLandingIframe = false;
            let targetEl: Element | null = null;

            if (studioFrameForInspect && isExplicitStudioSection) {
              const scrollRes = await scrollOrHighlightLandingIframe(
                studioFrameForInspect,
                {
                  sectionId: step.targetId?.replace(/^lp-sec-/, ""),
                  label: step.targetLabel,
                },
                signal,
              );
              if (!scrollRes.found) {
                const avail = scrollRes.availableSections?.length
                  ? ` Available sections: ${scrollRes.availableSections.join(", ")}.`
                  : "";
                throw new Error(
                  `Could not find Landing Page section "${step.targetLabel || step.targetId}".${avail}`,
                );
              }
              if (scrollRes.telemetry) {
                const t = scrollRes.telemetry;
                inspectSectionNotes.push(
                  `[Landing Section Verified: id="${t.sectionId || "unknown"}" name="${t.sectionName || step.targetLabel}" viewportWidth=${t.viewportWidth ?? 0}px columns="${t.computedColumns || "stack"}" paddingY="${t.paddingTop || "0"}/${t.paddingBottom || "0"}"]`,
                );
              }
              const frameRect = studioFrameForInspect.getBoundingClientRect();
              const pt = scrollRes.rect
                ? {
                    x: scrollRes.rect.left + scrollRes.rect.width / 2,
                    y: scrollRes.rect.top + Math.min(80, scrollRes.rect.height / 2),
                  }
                : {
                    x: frameRect.left + frameRect.width / 2,
                    y: frameRect.top + Math.min(200, frameRect.height / 3),
                  };
              setCursorState({
                visible: true,
                x: pt.x,
                y: pt.y,
                agentName,
                agentColor,
                thought,
                phase: "acting",
                targetRect: scrollRes.rect,
              });
              await abortableSleep(GLIDE_PAUSE_MS + POST_ACTION_PAUSE_MS, signal);
              handledInsideLandingIframe = true;
            }

            if (!handledInsideLandingIframe) {
              try {
                targetEl = await waitForTargetElement(
                  step,
                  signal,
                  studioFrameForInspect ? 900 : ELEMENT_WAIT_TIMEOUT_MS,
                );
              } catch (err) {
                if (
                  step.action === "type" &&
                  lastActivatedEditable?.isConnected &&
                  document.activeElement === lastActivatedEditable &&
                  !lastActivatedEditable.closest("[data-right-pane], [data-omni-cursor-overlay]")
                ) {
                  assertAllowedTargetElement(
                    lastActivatedEditable,
                    step.targetLabel || "editable block",
                  );
                  targetEl = lastActivatedEditable;
                } else if (studioFrameForInspect && !isAbortError(err)) {
                  const scrollRes = await scrollOrHighlightLandingIframe(
                    studioFrameForInspect,
                    {
                      sectionId: step.targetId?.replace(/^lp-sec-/, ""),
                      label: step.targetLabel,
                    },
                    signal,
                  );
                  if (scrollRes.found) {
                    if (scrollRes.telemetry) {
                      const t = scrollRes.telemetry;
                      inspectSectionNotes.push(
                        `[Landing Section Verified: id="${t.sectionId || "unknown"}" name="${t.sectionName || step.targetLabel}" viewportWidth=${t.viewportWidth ?? 0}px columns="${t.computedColumns || "stack"}" paddingY="${t.paddingTop || "0"}/${t.paddingBottom || "0"}"]`,
                      );
                    }
                    const frameRect = studioFrameForInspect.getBoundingClientRect();
                    const pt = scrollRes.rect
                      ? {
                          x: scrollRes.rect.left + scrollRes.rect.width / 2,
                          y: scrollRes.rect.top + Math.min(80, scrollRes.rect.height / 2),
                        }
                      : {
                          x: frameRect.left + frameRect.width / 2,
                          y: frameRect.top + Math.min(200, frameRect.height / 3),
                        };
                    setCursorState({
                      visible: true,
                      x: pt.x,
                      y: pt.y,
                      agentName,
                      agentColor,
                      thought,
                      phase: "acting",
                      targetRect: scrollRes.rect,
                    });
                    await abortableSleep(GLIDE_PAUSE_MS + POST_ACTION_PAUSE_MS, signal);
                    handledInsideLandingIframe = true;
                  } else {
                    const avail = scrollRes.availableSections?.length
                      ? ` Available Landing Page sections: ${scrollRes.availableSections.join(", ")}.`
                      : "";
                    throw new Error(
                      `${err instanceof Error ? err.message : `"${step.targetLabel}" tidak ditemukan di layar ini.`}${avail}`,
                      { cause: err },
                    );
                  }
                } else {
                  throw err;
                }
              }
            }

            if (!handledInsideLandingIframe && targetEl) {
            targetEl.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
            await abortableSleep(SCROLL_PAUSE_MS, signal);

            const rect = targetEl.getBoundingClientRect();
            const fallbackPt = getMainStageCenterPoint();
            const hasBox = rect.width > 0 && rect.height > 0;
            setCursorState({
              visible: true,
              x: hasBox ? rect.left + rect.width / 2 : fallbackPt.x,
              y: hasBox ? rect.top + rect.height / 2 : fallbackPt.y,
              agentName,
              agentColor,
              thought,
              phase: "acting",
              targetRect: hasBox
                ? {
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height,
                  }
                : null,
            });
            await abortableSleep(GLIDE_PAUSE_MS, signal);

            if (step.action !== "hover" && isDisabledControl(targetEl)) {
              throw new Error(`"${step.targetLabel}" belum aktif di layar ini.`);
            }

            if (step.action === "toggle") {
              assertNotRiskyAction(targetEl, plan.requiresApproval, { checkAlertDialog: true });
              domUndoSteps.push({
                kind: "dom_toggle",
                targetId: targetEl.getAttribute("data-omni-ui-id") ?? step.targetId,
                targetLabel: step.targetLabel,
              });
              setCursorState((prev) => ({ ...prev, clicking: true }));
              await abortableSleep(CLICK_PULSE_MS, signal);
              dispatchPointerAndClick(targetEl);
              setCursorState((prev) => ({ ...prev, clicking: false }));
            } else if (step.action === "click") {
              assertNotRiskyAction(targetEl, plan.requiresApproval, { checkAlertDialog: true });
              if (targetEl.closest('a[href], [role="link"], [data-sidebar="sidebar"], [data-omni-region="sidebar"]')) {
                keepChatOpen(workspaceId);
              }
              const existingUiId = targetEl.getAttribute("data-omni-ui-id");
              const docBlockContainer = targetEl.closest("[data-doc-block]") ?? targetEl.parentElement;
              const wasClickToEdit = targetEl.hasAttribute("data-omni-click-to-edit");
              setCursorState((prev) => ({ ...prev, clicking: true }));
              await abortableSleep(CLICK_PULSE_MS, signal);
              dispatchPointerAndClick(targetEl);
              if (wasClickToEdit) {
                await abortableSleep(50, signal);
                const activated = findMountedEditableInContainer(docBlockContainer);
                if (activated) {
                  lastActivatedEditable = activated;
                  if (existingUiId && !activated.getAttribute("data-omni-ui-id")) {
                    activated.setAttribute("data-omni-ui-id", existingUiId);
                  }
                }
              }
              setCursorState((prev) => ({ ...prev, clicking: false }));
            } else if (step.action === "hover") {
              dispatchHoverAction(targetEl);
            } else if (step.action === "type") {
              const resolvedTargetEl = await activateClickToEditTarget(targetEl, signal);
              if (resolvedTargetEl !== targetEl) {
                lastActivatedEditable = resolvedTargetEl;
              }
              const previousValue =
                resolvedTargetEl instanceof HTMLInputElement ||
                resolvedTargetEl instanceof HTMLTextAreaElement
                  ? resolvedTargetEl.value
                  : resolvedTargetEl instanceof HTMLElement && resolvedTargetEl.isContentEditable
                    ? (resolvedTargetEl.textContent ?? "")
                    : "";
              domUndoSteps.push({
                kind: "dom_value",
                targetId: resolvedTargetEl.getAttribute("data-omni-ui-id") ?? step.targetId,
                targetLabel: step.targetLabel,
                previousValue,
              });
              const textToType = step.value ?? "";
              const isNativePicker =
                resolvedTargetEl instanceof HTMLInputElement &&
                ["date", "time", "datetime-local", "month", "week"].includes(
                  (resolvedTargetEl.type || "").toLowerCase(),
                );
              if (
                !isNativePicker &&
                (resolvedTargetEl instanceof HTMLInputElement ||
                  resolvedTargetEl instanceof HTMLTextAreaElement) &&
                textToType.length >= 2 &&
                textToType.length <= 300
              ) {
                const chunk = textToType.length > 140 ? 2 : 1;
                for (let idx = chunk; idx < textToType.length; idx += chunk) {
                  dispatchTypeAction(resolvedTargetEl, textToType.slice(0, idx));
                  await abortableSleep(TYPE_CHAR_MS, signal);
                }
              }
              dispatchTypeAction(resolvedTargetEl, textToType);
            } else if (step.action === "select") {
              assertNotRiskyAction(targetEl, plan.requiresApproval, { value: step.value ?? "" });
              const previousValue =
                targetEl instanceof HTMLSelectElement ? targetEl.value : undefined;
              if (previousValue !== undefined) {
                domUndoSteps.push({
                  kind: "dom_value",
                  targetId: targetEl.getAttribute("data-omni-ui-id") ?? step.targetId,
                  targetLabel: step.targetLabel,
                  previousValue,
                });
              }
              setCursorState((prev) => ({ ...prev, clicking: true }));
              await abortableSleep(CLICK_PULSE_MS, signal);
              setCursorState((prev) => ({ ...prev, clicking: false }));
              await dispatchSelectAction(targetEl, step.value ?? "", signal, plan.requiresApproval);
            }

            await abortableSleep(POST_ACTION_PAUSE_MS, signal);
            }
          }

          completedSteps += 1;
          if (activeRunRef.current?.planId === plan.id) {
            activeRunRef.current.completedSteps = completedSteps;
          }

          setActivePlanProgress((prev) => {
            const current = prev[messageId];
            if (!current) return prev;
            return {
              ...prev,
              [messageId]: {
                ...current,
                completedSteps,
                stepStatuses: {
                  ...current.stepStatuses,
                  [step.id]: "done",
                },
              },
            };
          });
        }

        const initialPathname =
          typeof window !== "undefined" ? window.location.pathname : "";
        const expectedNavigateStep = [...plan.steps]
          .reverse()
          .find((s) => s.action === "navigate" && typeof s.path === "string");
        let expectedNavigatePathname: string | null = null;
        if (expectedNavigateStep?.path) {
          try {
            const normalized = normalizeWorkspaceNavigationTarget(
              expectedNavigateStep.path,
              workspaceId,
            );
            expectedNavigatePathname = normalized.split(/[?#]/, 1)[0] ?? null;
          } catch {
            expectedNavigatePathname =
              expectedNavigateStep.path.split(/[?#]/, 1)[0] ?? null;
          }
        }

        let inspectSettleResult: { interruptedByNavigation: boolean; finalUrl: string } | null =
          null;
        if (plan.mode === "inspect") {
          setCursorState((prev) => ({
            ...prev,
            visible: true,
            phase: "thinking",
            thinkingSince: Date.now(),
            thought: "Menunggu halaman terbuka...",
            targetRect: null,
            clicking: false,
          }));
          inspectSettleResult = await waitForInspectStageSettle(signal, {
            initialPathname,
            didNavigateStep: didNavigate,
            expectedNavigatePathname,
          });
        } else {
          setCursorState((prev) => ({
            ...prev,
            visible: false,
            phase: "idle",
            thinkingSince: undefined,
            targetRect: null,
            clicking: false,
          }));
        }

        if (plan.mode === "inspect" && inspectSettleResult?.interruptedByNavigation) {
          const navError =
            "Terhenti karena halamannya berubah. Klik Lanjutkan untuk mencoba lagi.";
          startedPlanIdsRef.current.delete(plan.id);
          if (activeRunRef.current?.planId === plan.id) {
            activeRunRef.current = null;
            setIsRunning(false);
            finishActSession();
          }
          setActivePlanProgress((prev) => {
            const current = prev[messageId];
            if (!current) return prev;
            return {
              ...prev,
              [messageId]: {
                ...current,
                status: "stopped",
                completedSteps,
                error: navError,
              },
            };
          });
          await resolveUiActionPlan({
            messageId,
            workspaceId,
            planId: plan.id,
            status: "stopped",
            completedSteps,
            error: navError,
          }).catch(() => {});
          return;
        }

        if (completedSteps > 0 && (bridgeRestores.length > 0 || domUndoSteps.length > 0 || didNavigate)) {
          undoRecordsRef.current[messageId] = {
            planId: plan.id,
            bridgeRestores,
            domSteps: [...domUndoSteps].reverse(),
            previousPath: didNavigate ? initialPath : null,
          };
          setUndoAvailableIds((prev) => ({ ...prev, [messageId]: true }));
        }
        setActivePlanProgress((prev) => {
          const current = prev[messageId];
          if (!current) return prev;
          return {
            ...prev,
            [messageId]: {
              ...current,
              status: "completed",
              completedSteps,
            },
          };
        });

        if (plan.mode === "inspect") {
          if (activeRunRef.current?.planId === plan.id) {
            activeRunRef.current.waitingForInspection = true;
          }
          setCursorState((prev) => ({
            ...prev,
            visible: true,
            phase: "thinking",
            thinkingSince: Date.now(),
            thought: "Membaca layar baru...",
            targetRect: null,
            clicking: false,
          }));
          const rawSnapshot = collectWorkspaceUiSnapshot();
          const finalUrl =
            inspectSettleResult?.finalUrl ||
            (typeof window !== "undefined"
              ? `${window.location.pathname}${window.location.search}`
              : "");
          const verifyHeader = finalUrl
            ? `[Inspector Target Verified: url="${finalUrl}" | originatingPath="${initialPath}" | transitioned=${finalUrl !== initialPath ? "yes" : "same-view"}]`
            : "";
          const uiSnapshot =
            [verifyHeader, ...inspectSectionNotes, rawSnapshot].filter(Boolean).join("\n") ||
            undefined;
          const pageContext = await buildInspectPageContextWithVisual(getPageContext);
          await submitUiInspectionResult({
            messageId,
            workspaceId,
            planId: plan.id,
            ...(uiSnapshot ? { uiSnapshot } : {}),
            ...(pageContext ? { pageContext } : {}),
          }).catch(async (inspectErr: unknown) => {
            const inspectMsg = getErrorMessage(inspectErr, "GIA belum bisa melanjutkan");
            toast.error(inspectMsg);
            await resolveUiActionPlan({
              messageId,
              workspaceId,
              planId: plan.id,
              status: "stopped",
              completedSteps,
              error: inspectMsg,
            }).catch(() => {});
          });
        } else {
          await resolveUiActionPlan({
            messageId,
            workspaceId,
            planId: plan.id,
            status: "completed",
            completedSteps,
          }).catch(() => {});
        }
        if (activeRunRef.current?.planId === plan.id) {
          activeRunRef.current = null;
          setIsRunning(false);
          finishActSession();
        }
      } catch (error: unknown) {
        if (isAbortError(error)) {
          // stopActivePlan handles explicit Stop; also surface clean interrupted status on unmount/navigation abort.
          const wasStillActive = activeRunRef.current?.planId === plan.id;
          if (wasStillActive) {
            activeRunRef.current = null;
            setIsRunning(false);
            finishActSession();
            if (plan.mode === "inspect") {
              startedPlanIdsRef.current.delete(plan.id);
              const interruptMsg =
                "Terhenti karena halamannya berubah. Klik Lanjutkan untuk mencoba lagi.";
              setActivePlanProgress((prev) => {
                const current = prev[messageId];
                if (!current) return prev;
                return {
                  ...prev,
                  [messageId]: {
                    ...current,
                    status: "stopped",
                    completedSteps,
                    error: interruptMsg,
                  },
                };
              });
              void resolveUiActionPlan({
                messageId,
                workspaceId,
                planId: plan.id,
                status: "stopped",
                completedSteps,
                error: interruptMsg,
              }).catch(() => {});
            }
          }
          return;
        }

        const errMessage =
          error instanceof Error ? error.message : "Langkah ini gagal dijalankan.";
        const wasStillActive = activeRunRef.current?.planId === plan.id;
        if (completedSteps > 0 && (bridgeRestores.length > 0 || domUndoSteps.length > 0 || didNavigate)) {
          undoRecordsRef.current[messageId] = {
            planId: plan.id,
            bridgeRestores,
            domSteps: [...domUndoSteps].reverse(),
            previousPath: didNavigate ? initialPath : null,
          };
          setUndoAvailableIds((prev) => ({ ...prev, [messageId]: true }));
        }
        if (wasStillActive) {
          activeRunRef.current = null;
          setIsRunning(false);
          finishActSession();
        }

        setActivePlanProgress((prev) => {
          const current = prev[messageId];
          if (!current) return prev;
          const nextStatuses: Record<string, StepProgressStatus> = {};
          for (const [stepId, status] of Object.entries(current.stepStatuses)) {
            if (status === "active") {
              nextStatuses[stepId] = "error";
            } else if (status === "done") {
              nextStatuses[stepId] = "done";
            } else {
              nextStatuses[stepId] = "stopped";
            }
          }
          return {
            ...prev,
            [messageId]: {
              ...current,
              status: "error",
              stepStatuses: nextStatuses,
              completedSteps,
              error: errMessage,
            },
          };
        });

        toast.error(errMessage);
        if (plan.mode === "inspect") {
          const uiSnapshot = collectWorkspaceUiSnapshot();
          const pageContext = await buildInspectPageContextWithVisual(getPageContext);
          await submitUiInspectionResult({
            messageId,
            workspaceId,
            planId: plan.id,
            ...(uiSnapshot ? { uiSnapshot } : {}),
            ...(pageContext ? { pageContext } : {}),
            error: errMessage,
          }).catch(async (inspectErr: unknown) => {
            toast.error(getErrorMessage(inspectErr, "GIA belum bisa melanjutkan"));
            await resolveUiActionPlan({
              messageId,
              workspaceId,
              planId: plan.id,
              status: "stopped",
              completedSteps,
              error: errMessage,
            }).catch(() => {});
          });
        } else {
          await resolveUiActionPlan({
            messageId,
            workspaceId,
            planId: plan.id,
            status: "stopped",
            completedSteps,
            error: errMessage,
          }).catch(() => {});
        }
      }
    },
    [bridge, finishActSession, keepChatOpen, navigate, resolveUiActionPlan, stopActivePlan, submitUiInspectionResult],
  );

  const canUndo = useCallback(
    (messageId: Id<"roomMessages">): boolean =>
      Boolean(undoAvailableIds[messageId] && !undonePlanIds[messageId]),
    [undoAvailableIds, undonePlanIds],
  );

  const undoPlan = useCallback(
    async (messageId: Id<"roomMessages">): Promise<boolean> => {
      const record = undoRecordsRef.current[messageId];
      if (!record || undonePlanIds[messageId]) {
        return false;
      }

      if (record.previousPath) {
        navigate(record.previousPath);
      }

      for (const restore of record.bridgeRestores) {
        try {
          restore();
        } catch {
          // Continue applying remaining undo restores.
        }
      }

      if (record.bridgeRestores.length === 0) {
        for (const undoStep of record.domSteps) {
          try {
            const el = findTargetElement({
              id: "undo",
              action: undoStep.kind === "dom_toggle" ? "toggle" : "type",
              targetId: undoStep.targetId,
              targetLabel: undoStep.targetLabel,
            });
            if (undoStep.kind === "dom_toggle") {
              dispatchPointerAndClick(el);
            } else if (el instanceof HTMLSelectElement) {
              setNativeControlValue(el, undoStep.previousValue);
            } else {
              dispatchTypeAction(el, undoStep.previousValue);
            }
          } catch {
            // Skip elements no longer mounted in DOM.
          }
        }
      }

      setUndonePlanIds((prev) => ({ ...prev, [messageId]: true }));
      toast.success("Perubahan dari GIA diurungkan");
      return true;
    },
    [navigate, undonePlanIds],
  );

  useEffect(() => {
    const onSidePanelCommand = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | {
            type?: unknown;
            messageId?: unknown;
            workspaceId?: unknown;
            plan?: unknown;
            path?: unknown;
          }
        | null;
      if (!data) return;
      if (
        data.type === "omni-chrome-sidepanel-run-plan" &&
        typeof data.messageId === "string" &&
        typeof data.workspaceId === "string" &&
        data.plan &&
        typeof data.plan === "object"
      ) {
        void runPlan({
          messageId: data.messageId as Id<"roomMessages">,
          workspaceId: data.workspaceId as Id<"workspaces">,
          plan: data.plan as UiActionPlan,
        });
      } else if (
        data.type === "omni-chrome-sidepanel-navigate" &&
        typeof data.path === "string" &&
        data.path.startsWith("/w/") &&
        !data.path.startsWith("//")
      ) {
        navigate(data.path);
      }
    };
    window.addEventListener("message", onSidePanelCommand);
    return () => window.removeEventListener("message", onSidePanelCommand);
  }, [runPlan, navigate]);

  const actionsValue = useMemo<AgentCursorActionsValue>(
    () => ({
      activePlanProgress,
      isRunning,
      undonePlanIds,
      canUndo,
      undoPlan,
      runPlan,
      stopActivePlan,
      stopChain,
      setChatThread,
      beginActSession,
      focusStageTarget,
      finishActSession,
    }),
    [
      activePlanProgress,
      isRunning,
      undonePlanIds,
      canUndo,
      undoPlan,
      runPlan,
      stopActivePlan,
      stopChain,
      setChatThread,
      beginActSession,
      focusStageTarget,
      finishActSession,
    ],
  );

  const combinedValue = useMemo<AgentCursorContextValue>(
    () => ({ cursorState, ...actionsValue }),
    [cursorState, actionsValue],
  );

  return (
    <AgentCursorActionsContext.Provider value={actionsValue}>
      <AgentCursorVisualContext.Provider value={cursorState}>
        <AgentCursorContext.Provider value={combinedValue}>
          {children}
        </AgentCursorContext.Provider>
      </AgentCursorVisualContext.Provider>
    </AgentCursorActionsContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOptionalAgentCursor(): AgentCursorContextValue | null {
  return useContext(AgentCursorContext);
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOptionalAgentCursorVisual(): AgentCursorState {
  return useContext(AgentCursorVisualContext);
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOptionalAgentCursorActions(): AgentCursorActionsValue | null {
  return useContext(AgentCursorActionsContext);
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAgentCursor(): AgentCursorContextValue {
  const ctx = useContext(AgentCursorContext);
  if (!ctx) {
    throw new Error("useAgentCursor must be used inside <AgentCursorProvider>.");
  }
  return ctx;
}
