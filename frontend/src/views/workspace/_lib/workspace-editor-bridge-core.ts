import { createContext, useContext } from "react";

export type AttachedQuote = {
  id: string;
  sourceLabel: string;
  text: string;
};

export type DirectPushPayload = {
  pushId: string;
  markdown: string;
  title?: string;
  sourceLabel?: string;
};

export type CenterPaneTarget = {
  id: string;
  label: string;
  applyPush: (
    payload: DirectPushPayload,
  ) => Promise<(() => void) | void> | (() => void) | void;
};

export type BuildControlTarget = {
  id: string;
  tab: string;
  label: string;
  applyPatch: (patch: Record<string, unknown>) => (() => void) | void;
};

export type ComposerTarget = {
  id: string;
  focus: () => void;
};

export type UndoProviderTarget = {
  id: string;
  captureUndo: () => () => void;
};

export type CrmStudioBuildRoute = {
  hub: "creative-social" | "sales-ops" | "marketing";
  tab:
    | "landing"
    | "social"
    | "documents"
    | "automations"
    | "forms"
    | "chatbots"
    | "links"
    | "bookings";
  label: string;
};

export const CRM_STUDIO_BUILD_ROUTES: Readonly<Record<string, CrmStudioBuildRoute>> = {
  "crm-landing": {
    hub: "creative-social",
    tab: "landing",
    label: "Landing Page Studio",
  },
  "crm-social": {
    hub: "creative-social",
    tab: "social",
    label: "Social Post Studio",
  },
  "crm-documents": {
    hub: "creative-social",
    tab: "documents",
    label: "Documents Studio",
  },
  "crm-automations": {
    hub: "sales-ops",
    tab: "automations",
    label: "Automations Studio",
  },
  "crm-forms": {
    hub: "marketing",
    tab: "forms",
    label: "Forms Studio",
  },
  "crm-chatbots": {
    hub: "marketing",
    tab: "chatbots",
    label: "AI Chatbot Studio",
  },
  "crm-links": {
    hub: "marketing",
    tab: "links",
    label: "Links & Widget Studio",
  },
  "crm-bookings": {
    hub: "sales-ops",
    tab: "bookings",
    label: "Booking Calendar",
  },
};

export type StagedBuildPatch = {
  workspaceId: string;
  pushId: string;
  patchJson: string;
  targetTab: string;
  returnPath?: string;
  stagedAt: number;
};

export type ActiveLandingStudioDraft = {
  workspaceId: string;
  pageId?: string;
  title: string;
  slug: string;
  returnPath: string;
  draftStateJson?: string;
  hasUnsavedChanges?: boolean;
  updatedAt: number;
};

export function resolveLandingDraftReturnPath(
  workspaceId: string,
  opts?: {
    pageId?: string;
    returnPath?: string;
    fallbackDraft?: ActiveLandingStudioDraft | null;
  },
): string {
  const prefix = `/w/${workspaceId}/creative-social`;
  const explicitReturn = opts?.returnPath?.trim();
  if (explicitReturn && explicitReturn.startsWith(prefix)) {
    return explicitReturn;
  }
  const pageId = opts?.pageId?.trim() || opts?.fallbackDraft?.pageId?.trim();
  if (pageId) {
    return `${prefix}?tab=landing&page=${encodeURIComponent(pageId)}`;
  }
  const fallbackReturn = opts?.fallbackDraft?.returnPath?.trim();
  if (fallbackReturn && fallbackReturn.startsWith(prefix)) {
    return fallbackReturn;
  }
  return `${prefix}?tab=landing&resumeDraft=1`;
}

export type StagedFollowDirectivePayload = {
  id: string;
  tab: string;
  pipelineView?: "sales" | "tickets";
  contactId?: string;
  conversationId?: string;
  search?: string;
  highlightLabel?: string;
  draftReply?: string;
  broadcastDraft?: {
    name?: string;
    targetStageId?: string;
    targetTag?: string;
    messageTemplate?: string;
    followUpSteps?: Array<{ delayHours: number; messageTemplate: string }>;
  };
  rotatorDesignDraft?: {
    useCustomCode?: boolean;
    customBubbleHtml?: string;
    customHtml?: string;
    customCss?: string;
    embedStyle?: "floating_bubble" | "inline_card";
    position?: "bottom_right" | "bottom_left";
    brandName?: string;
    greetingTitle?: string;
    greetingMessage?: string;
    ctaLabel?: string;
    accentColor?: string;
    surfaceTone?: "light" | "dark" | "warm";
  };
  status: "pending" | "applied";
};

const DEFAULT_STAGING_TTL_MS = 60_000;

export function createBridgeStagingStore(ttlMs = DEFAULT_STAGING_TTL_MS) {
  const pendingPatches = new Map<string, StagedBuildPatch>();
  const pendingDirectives = new Map<
    string,
    { directive: StagedFollowDirectivePayload; stagedAt: number }
  >();

  const patchKey = (workspaceId: string, targetTab: string) =>
    `${workspaceId}::${targetTab}`;

  const pruneExpired = (now: number) => {
    for (const [k, item] of pendingPatches) {
      if (now - item.stagedAt > ttlMs) pendingPatches.delete(k);
    }
    for (const [k, item] of pendingDirectives) {
      if (now - item.stagedAt > ttlMs) pendingDirectives.delete(k);
    }
  };

  return {
    stagePendingBuildPatch(
      workspaceId: string,
      patch: { pushId: string; patchJson: string; targetTab: string; returnPath?: string },
      now = Date.now(),
    ) {
      pruneExpired(now);
      pendingPatches.set(patchKey(workspaceId, patch.targetTab), {
        workspaceId,
        pushId: patch.pushId,
        patchJson: patch.patchJson,
        targetTab: patch.targetTab,
        ...(patch.returnPath ? { returnPath: patch.returnPath } : {}),
        stagedAt: now,
      });
    },
    peekPendingBuildPatch(
      workspaceId: string,
      targetTab?: string,
      now = Date.now(),
    ): StagedBuildPatch | null {
      pruneExpired(now);
      if (targetTab) {
        return pendingPatches.get(patchKey(workspaceId, targetTab)) ?? null;
      }
      for (const item of pendingPatches.values()) {
        if (item.workspaceId === workspaceId) return item;
      }
      return null;
    },
    consumePendingBuildPatch(
      workspaceId: string,
      targetTab?: string,
      now = Date.now(),
    ): StagedBuildPatch | null {
      pruneExpired(now);
      if (targetTab) {
        const key = patchKey(workspaceId, targetTab);
        const found = pendingPatches.get(key) ?? null;
        if (found) pendingPatches.delete(key);
        return found;
      }
      for (const [key, item] of pendingPatches) {
        if (item.workspaceId === workspaceId) {
          pendingPatches.delete(key);
          return item;
        }
      }
      return null;
    },
    stagePendingFollowDirective(
      workspaceId: string,
      directive: StagedFollowDirectivePayload,
      now = Date.now(),
    ) {
      pruneExpired(now);
      pendingDirectives.set(workspaceId, { directive, stagedAt: now });
    },
    consumePendingFollowDirective(
      workspaceId: string,
      predicate?: (directive: StagedFollowDirectivePayload) => boolean,
      now = Date.now(),
    ): StagedFollowDirectivePayload | null {
      pruneExpired(now);
      const entry = pendingDirectives.get(workspaceId);
      if (!entry) return null;
      if (predicate && !predicate(entry.directive)) return null;
      pendingDirectives.delete(workspaceId);
      return entry.directive;
    },
  };
}

export type WorkspaceEditorBridgeValue = {
  quotes: AttachedQuote[];
  addQuote: (input: { sourceLabel: string; text: string }) => boolean;
  removeQuote: (id: string) => void;
  clearQuotes: () => void;
  registerComposer: (target: ComposerTarget) => () => void;
  registerCenterPane: (target: CenterPaneTarget) => () => void;
  registerBuildTarget: (target: BuildControlTarget) => () => void;
  registerUndoProvider: (target: UndoProviderTarget) => () => void;
  captureUndoHandlers: () => Array<() => void>;
  pushToCenterPane: (payload: DirectPushPayload) => Promise<boolean>;
  applyBuildPatch: (payload: { pushId: string; patchJson: string; targetTab?: string }) => boolean;
  stagePendingBuildPatch?: (
    workspaceId: string,
    patch: { pushId: string; patchJson: string; targetTab: string; returnPath?: string },
  ) => void;
  consumePendingBuildPatch?: (
    workspaceId: string,
    targetTab?: string,
  ) => StagedBuildPatch | null;
  setActiveLandingDraft?: (draft: ActiveLandingStudioDraft) => void;
  getActiveLandingDraft?: (workspaceId: string) => ActiveLandingStudioDraft | null;
  clearActiveLandingDraft?: (workspaceId: string) => void;
  stagePendingFollowDirective?: (
    workspaceId: string,
    directive: StagedFollowDirectivePayload,
  ) => void;
  consumePendingFollowDirective?: (
    workspaceId: string,
    predicate?: (directive: StagedFollowDirectivePayload) => boolean,
  ) => StagedFollowDirectivePayload | null;
  canPushToCenterPane: boolean;
  hasCenterPaneTarget: () => boolean;
  getCenterPaneLabel: () => string | undefined;
  getBuildTargetTab: () => string | undefined;
};

export function formatQuotesForMessage(
  quotes: AttachedQuote[],
  messageText: string,
): string {
  const trimmedMsg = messageText.trim();
  if (quotes.length === 0) return trimmedMsg;

  const formattedQuotes = quotes
    .map((q) => {
      const quotedLines = q.text
        .trim()
        .split(/\r?\n/)
        .map((line) => `> ${line}`)
        .join("\n");
      return `[Quoted from "${q.sourceLabel}":\n${quotedLines}]`;
    })
    .join("\n\n");

  return trimmedMsg ? `${formattedQuotes}\n\n${trimmedMsg}` : formattedQuotes;
}

export type ParsedQuotedSnippet = {
  sourceLabel: string;
  preview: string;
  fullText: string;
};

/**
 * Extracts leading `[Quoted from "...":\n> ...\n]` blocks from a sent chat message
 * so the UI bubble can render Antigravity-style compact expandable quote bars
 * while the full quoted text remains stored for the AI.
 */
export function parseQuotedMessage(text: string): {
  quotes: ParsedQuotedSnippet[];
  displayText: string;
} {
  const quotes: ParsedQuotedSnippet[] = [];
  let rest = text;
  const headerPattern = /^\s*\[Quoted? from (?:"([^"]+)"|([^:\]]+)):\r?\n/;

  while (true) {
    const headerMatch = rest.match(headerPattern);
    if (!headerMatch) break;

    const sourceLabel = (headerMatch[1] ?? headerMatch[2] ?? "").trim() || "Selection";
    let cursor = headerMatch[0].length;
    const collectedLines: string[] = [];
    let closed = false;

    while (cursor < rest.length) {
      const nextNl = rest.indexOf("\n", cursor);
      const lineEnd = nextNl === -1 ? rest.length : nextNl;
      const rawLine = rest.slice(cursor, lineEnd).replace(/\r$/, "");

      if (rawLine.trim() === "]") {
        cursor = nextNl === -1 ? rest.length : nextNl + 1;
        closed = true;
        break;
      }

      if (!rawLine.startsWith(">")) {
        break;
      }

      const contentLine = rawLine.replace(/^>\s?/, "");
      if (contentLine.endsWith("]")) {
        collectedLines.push(contentLine.slice(0, -1));
        cursor = nextNl === -1 ? rest.length : nextNl + 1;
        closed = true;
        break;
      }

      collectedLines.push(contentLine);
      if (nextNl === -1) {
        cursor = rest.length;
        break;
      }
      cursor = nextNl + 1;
    }

    if (!closed) {
      break;
    }

    const fullText = collectedLines.join("\n").trim();
    const preview = fullText
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/\s+/g, " ")
      .trim();

    quotes.push({ sourceLabel, preview, fullText });
    rest = rest.slice(cursor).replace(/^\s+/, "");
  }

  return { quotes, displayText: rest.trim() };
}

export function stripQuotedBlocks(text: string): {
  displayText: string;
  quotedSources: string[];
} {
  const { quotes, displayText } = parseQuotedMessage(text);
  const quotedSources: string[] = [];
  for (const q of quotes) {
    if (!quotedSources.includes(q.sourceLabel)) {
      quotedSources.push(q.sourceLabel);
    }
  }
  return { displayText, quotedSources };
}

export const WorkspaceEditorBridgeContext =
  createContext<WorkspaceEditorBridgeValue | null>(null);

export function useWorkspaceEditorBridge(): WorkspaceEditorBridgeValue {
  const ctx = useContext(WorkspaceEditorBridgeContext);
  if (!ctx) {
    throw new Error(
      "useWorkspaceEditorBridge must be used inside WorkspaceEditorBridgeProvider",
    );
  }
  return ctx;
}

export function useOptionalWorkspaceEditorBridge(): WorkspaceEditorBridgeValue | null {
  return useContext(WorkspaceEditorBridgeContext);
}
