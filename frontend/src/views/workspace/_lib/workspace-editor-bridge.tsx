import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  createBridgeStagingStore,
  WorkspaceEditorBridgeContext,
  type ActiveLandingStudioDraft,
  type AttachedQuote,
  type BuildControlTarget,
  type CenterPaneTarget,
  type ComposerTarget,
  type DirectPushPayload,
  type StagedBuildPatch,
  type StagedFollowDirectivePayload,
  type UndoProviderTarget,
  type WorkspaceEditorBridgeValue,
} from "./workspace-editor-bridge-core.ts";

const MAX_QUOTES = 6;
const MAX_QUOTE_CHARS = 1200;
const LANDING_DRAFT_STORAGE_PREFIX = "ga:active-landing-draft:";
const LANDING_DRAFT_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_STORED_DRAFT_JSON_CHARS = 1_200_000;

export function WorkspaceEditorBridgeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [quotes, setQuotes] = useState<AttachedQuote[]>([]);
  const [canPushToCenterPane, setCanPushToCenterPane] = useState(false);
  const composersRef = useRef<ComposerTarget[]>([]);
  const centerPanesRef = useRef<CenterPaneTarget[]>([]);
  const buildTargetsRef = useRef<BuildControlTarget[]>([]);
  const undoProvidersRef = useRef<UndoProviderTarget[]>([]);
  const appliedPushIdsRef = useRef<Set<string>>(new Set());
  const stagingStoreRef = useRef(createBridgeStagingStore());
  const activeLandingDraftsRef = useRef<Map<string, ActiveLandingStudioDraft>>(new Map());

  const focusActiveComposer = useCallback(() => {
    const active = composersRef.current.at(-1);
    if (active) {
      requestAnimationFrame(() => active.focus());
    }
  }, []);

  const addQuote = useCallback(
    (input: { sourceLabel: string; text: string }): boolean => {
      const cleaned = input.text.trim().slice(0, MAX_QUOTE_CHARS);
      if (!cleaned) return false;
      const sourceLabel = input.sourceLabel.trim() || "Selection";

      let added = false;
      let hitLimit = false;

      setQuotes((prev) => {
        if (
          prev.some(
            (q) => q.sourceLabel === sourceLabel && q.text === cleaned,
          )
        ) {
          added = true;
          return prev;
        }
        if (prev.length >= MAX_QUOTES) {
          hitLimit = true;
          return prev;
        }
        added = true;
        return [
          ...prev,
          {
            id:
              typeof crypto !== "undefined" && "randomUUID" in crypto
                ? crypto.randomUUID()
                : `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            sourceLabel,
            text: cleaned,
          },
        ];
      });

      if (hitLimit) {
        toast.info(`You can attach up to ${MAX_QUOTES} quotes at once.`);
        focusActiveComposer();
        return false;
      }

      focusActiveComposer();
      return added;
    },
    [focusActiveComposer],
  );

  const removeQuote = useCallback((id: string) => {
    setQuotes((prev) => prev.filter((q) => q.id !== id));
  }, []);

  const clearQuotes = useCallback(() => {
    setQuotes([]);
  }, []);

  const registerComposer = useCallback((target: ComposerTarget) => {
    composersRef.current = [
      ...composersRef.current.filter((c) => c.id !== target.id),
      target,
    ];
    return () => {
      composersRef.current = composersRef.current.filter(
        (c) => c.id !== target.id,
      );
    };
  }, []);

  const registerCenterPane = useCallback((target: CenterPaneTarget) => {
    centerPanesRef.current = [
      ...centerPanesRef.current.filter((p) => p.id !== target.id),
      target,
    ];
    setCanPushToCenterPane(centerPanesRef.current.length > 0);
    return () => {
      centerPanesRef.current = centerPanesRef.current.filter(
        (p) => p.id !== target.id,
      );
      setCanPushToCenterPane(centerPanesRef.current.length > 0);
    };
  }, []);

  const hasCenterPaneTarget = useCallback(
    () => centerPanesRef.current.length > 0,
    [],
  );

  const getCenterPaneLabel = useCallback(
    () => centerPanesRef.current.at(-1)?.label,
    [],
  );

  const getBuildTargetTab = useCallback(
    () => buildTargetsRef.current.at(-1)?.tab,
    [],
  );

  const stagePendingBuildPatch = useCallback(
    (
      workspaceId: string,
      patch: { pushId: string; patchJson: string; targetTab: string; returnPath?: string },
    ) => {
      stagingStoreRef.current.stagePendingBuildPatch(workspaceId, patch);
    },
    [],
  );

  const setActiveLandingDraft = useCallback((draft: ActiveLandingStudioDraft) => {
    activeLandingDraftsRef.current.set(draft.workspaceId, draft);
    const storageDraft: ActiveLandingStudioDraft = {
      ...draft,
      ...(draft.draftStateJson && draft.draftStateJson.length <= MAX_STORED_DRAFT_JSON_CHARS
        ? { draftStateJson: draft.draftStateJson }
        : { draftStateJson: undefined }),
    };
    try {
      window.sessionStorage.setItem(
        `${LANDING_DRAFT_STORAGE_PREFIX}${draft.workspaceId}`,
        JSON.stringify(storageDraft),
      );
    } catch {
      // Ignore storage quota or private-browsing errors; in-memory ref still holds the draft.
    }
  }, []);

  const getActiveLandingDraft = useCallback(
    (workspaceId: string): ActiveLandingStudioDraft | null => {
      const now = Date.now();
      const cached = activeLandingDraftsRef.current.get(workspaceId);
      if (cached) {
        if (now - cached.updatedAt <= LANDING_DRAFT_TTL_MS) return cached;
        activeLandingDraftsRef.current.delete(workspaceId);
      }
      try {
        const raw = window.sessionStorage.getItem(
          `${LANDING_DRAFT_STORAGE_PREFIX}${workspaceId}`,
        );
        if (!raw) return null;
        const parsed = JSON.parse(raw) as ActiveLandingStudioDraft;
        if (
          parsed &&
          parsed.workspaceId === workspaceId &&
          typeof parsed.returnPath === "string" &&
          now - (parsed.updatedAt ?? 0) <= LANDING_DRAFT_TTL_MS
        ) {
          activeLandingDraftsRef.current.set(workspaceId, parsed);
          return parsed;
        }
        window.sessionStorage.removeItem(
          `${LANDING_DRAFT_STORAGE_PREFIX}${workspaceId}`,
        );
      } catch {
        // Ignore malformed storage entries.
      }
      return null;
    },
    [],
  );

  const clearActiveLandingDraft = useCallback((workspaceId: string) => {
    activeLandingDraftsRef.current.delete(workspaceId);
    try {
      window.sessionStorage.removeItem(
        `${LANDING_DRAFT_STORAGE_PREFIX}${workspaceId}`,
      );
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const consumePendingBuildPatch = useCallback(
    (workspaceId: string, targetTab?: string): StagedBuildPatch | null =>
      stagingStoreRef.current.consumePendingBuildPatch(workspaceId, targetTab),
    [],
  );

  const stagePendingFollowDirective = useCallback(
    (workspaceId: string, directive: StagedFollowDirectivePayload) => {
      stagingStoreRef.current.stagePendingFollowDirective(workspaceId, directive);
    },
    [],
  );

  const consumePendingFollowDirective = useCallback(
    (
      workspaceId: string,
      predicate?: (directive: StagedFollowDirectivePayload) => boolean,
    ): StagedFollowDirectivePayload | null =>
      stagingStoreRef.current.consumePendingFollowDirective(workspaceId, predicate),
    [],
  );

  const applyBuildPatch = useCallback(
    (payload: { pushId: string; patchJson: string; targetTab?: string }): boolean => {
      if (appliedPushIdsRef.current.has(payload.pushId)) return false;
      const target = buildTargetsRef.current.at(-1);
      if (!target) return false;
      if (payload.targetTab && target.tab !== payload.targetTab) return false;

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(payload.patchJson) as Record<string, unknown>;
      } catch {
        return false;
      }

      appliedPushIdsRef.current.add(payload.pushId);
      try {
        const undo = target.applyPatch(parsed);
        const heading = `Updated ${target.label} (unsaved draft)`;
        if (typeof undo === "function") {
          toast.success(heading, {
            action: {
              label: "Undo",
              onClick: () => undo(),
            },
          });
        } else {
          toast.success(heading);
        }
        return true;
      } catch (err) {
        appliedPushIdsRef.current.delete(payload.pushId);
        toast.error(
          err instanceof Error
            ? err.message
            : `Could not update ${target.label}`,
        );
        return false;
      }
    },
    [],
  );

  const registerBuildTarget = useCallback(
    (target: BuildControlTarget) => {
      buildTargetsRef.current = [
        ...buildTargetsRef.current.filter((b) => b.id !== target.id),
        target,
      ];

      const prefix = `${target.tab}-`;
      const inferredWorkspaceId = target.id.startsWith(prefix)
        ? target.id.slice(prefix.length)
        : "";
      if (inferredWorkspaceId) {
        const peeked = stagingStoreRef.current.peekPendingBuildPatch(
          inferredWorkspaceId,
          target.tab,
        );
        if (peeked) {
          queueMicrotask(() => {
            const stillActive = buildTargetsRef.current.some(
              (b) => b.id === target.id && b.tab === target.tab,
            );
            if (!stillActive) return;
            const consumed = stagingStoreRef.current.consumePendingBuildPatch(
              inferredWorkspaceId,
              target.tab,
            );
            if (!consumed) return;
            applyBuildPatch({
              pushId: consumed.pushId,
              patchJson: consumed.patchJson,
              targetTab: consumed.targetTab,
            });
          });
        }
      }

      return () => {
        buildTargetsRef.current = buildTargetsRef.current.filter(
          (b) => b.id !== target.id,
        );
      };
    },
    [applyBuildPatch],
  );

  const registerUndoProvider = useCallback((target: UndoProviderTarget) => {
    undoProvidersRef.current = [
      ...undoProvidersRef.current.filter((u) => u.id !== target.id),
      target,
    ];
    return () => {
      undoProvidersRef.current = undoProvidersRef.current.filter(
        (u) => u.id !== target.id,
      );
    };
  }, []);

  const captureUndoHandlers = useCallback((): Array<() => void> => {
    const handlers: Array<() => void> = [];
    for (const provider of undoProvidersRef.current) {
      try {
        const restore = provider.captureUndo();
        if (typeof restore === "function") {
          handlers.push(restore);
        }
      } catch {
        // Ignore snapshot capture failure from unmounting providers.
      }
    }
    return handlers;
  }, []);

  const pushToCenterPane = useCallback(
    async (payload: DirectPushPayload): Promise<boolean> => {
      if (!payload.markdown.trim()) return false;
      if (appliedPushIdsRef.current.has(payload.pushId)) return false;

      const target = centerPanesRef.current.at(-1);
      if (!target) return false;

      appliedPushIdsRef.current.add(payload.pushId);
      try {
        const undo = await target.applyPush(payload);
        const heading = payload.title
          ? `Updated ${target.label}: ${payload.title}`
          : `Updated ${target.label}`;
        if (typeof undo === "function") {
          toast.success(heading, {
            action: {
              label: "Undo",
              onClick: () => undo(),
            },
          });
        } else {
          toast.success(heading);
        }
        return true;
      } catch (err) {
        appliedPushIdsRef.current.delete(payload.pushId);
        toast.error(
          err instanceof Error
            ? err.message
            : `Could not apply update to ${target.label}`,
        );
        return false;
      }
    },
    [],
  );

  const value = useMemo<WorkspaceEditorBridgeValue>(
    () => ({
      quotes,
      addQuote,
      removeQuote,
      clearQuotes,
      registerComposer,
      registerCenterPane,
      registerBuildTarget,
      registerUndoProvider,
      captureUndoHandlers,
      pushToCenterPane,
      applyBuildPatch,
      stagePendingBuildPatch,
      consumePendingBuildPatch,
      setActiveLandingDraft,
      getActiveLandingDraft,
      clearActiveLandingDraft,
      stagePendingFollowDirective,
      consumePendingFollowDirective,
      canPushToCenterPane,
      hasCenterPaneTarget,
      getCenterPaneLabel,
      getBuildTargetTab,
    }),
    [
      quotes,
      addQuote,
      removeQuote,
      clearQuotes,
      registerComposer,
      registerCenterPane,
      registerBuildTarget,
      registerUndoProvider,
      captureUndoHandlers,
      pushToCenterPane,
      applyBuildPatch,
      stagePendingBuildPatch,
      consumePendingBuildPatch,
      setActiveLandingDraft,
      getActiveLandingDraft,
      clearActiveLandingDraft,
      stagePendingFollowDirective,
      consumePendingFollowDirective,
      canPushToCenterPane,
      hasCenterPaneTarget,
      getCenterPaneLabel,
      getBuildTargetTab,
    ],
  );

  return (
    <WorkspaceEditorBridgeContext.Provider value={value}>
      {children}
    </WorkspaceEditorBridgeContext.Provider>
  );
}
