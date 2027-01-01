import { useCallback, useEffect, useRef, useState, type FocusEvent } from "react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/errors.ts";

export type ExitSaveState = "saved" | "dirty" | "saving" | "error";

type UseExitAutosaveOptions = {
  /** Authoritative value from Convex / server. */
  serverValue: string;
  /** Identity key (blockId / docId / roomId) so switching targets flushes the prior draft cleanly. */
  entityKey?: string;
  /** When true (read-only / archived), edits are ignored and nothing is saved. */
  disabled?: boolean;
  /** Persist handler invoked when leaving or flushing. */
  onSave: (value: string) => Promise<void>;
  /** Fallback error message displayed if persisting fails. */
  saveErrorMessage?: string;
};

const EDITOR_FLOATING_UI_SELECTOR =
  "[data-radix-popper-content-wrapper], .bn-toolbar, .bn-formatting-toolbar, .bn-suggestion-menu, .bn-side-menu, .bn-menu-dropdown";

/**
 * Shared exit-based autosave controller for document & board editors.
 *
 * Keeps typing 100% lag-free by avoiding per-keystroke React state updates and
 * avoiding mid-typing server writes/echo resets, while persisting automatically
 * whenever the user exits the editor (blur, tab/view switch, unmount, hide/unload,
 * or explicit flush before AI/export actions).
 */
export function useExitAutosave({
  serverValue,
  entityKey = "default",
  disabled = false,
  onSave,
  saveErrorMessage = "Could not save changes",
}: UseExitAutosaveOptions) {
  const [editorValue, setEditorValue] = useState(serverValue);
  const [saveState, setSaveState] = useState<ExitSaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const activeKeyRef = useRef(entityKey);
  const latestRef = useRef(serverValue);
  const lastCommittedRef = useRef(serverValue);
  const dirtyRef = useRef(false);
  const statusRef = useRef<ExitSaveState>("saved");
  const inFlightValueRef = useRef<string | null>(null);
  const inFlightPromiseRef = useRef<Promise<boolean> | null>(null);

  const disabledRef = useRef(disabled);
  const onSaveRef = useRef(onSave);
  const errorMsgRef = useRef(saveErrorMessage);

  useEffect(() => {
    disabledRef.current = disabled;
    onSaveRef.current = onSave;
    errorMsgRef.current = saveErrorMessage;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const updateStatus = useCallback((next: ExitSaveState, err: string | null = null) => {
    statusRef.current = next;
    if (!mountedRef.current) return;
    setSaveState(next);
    setSaveError(err);
  }, []);

  const flushSave = useCallback(async (): Promise<boolean> => {
    if (inFlightPromiseRef.current) {
      await inFlightPromiseRef.current;
    }

    let savedAny = false;
    while (!disabledRef.current && dirtyRef.current) {
      const target = latestRef.current;
      if (target === lastCommittedRef.current) {
        dirtyRef.current = false;
        if (statusRef.current !== "saved") {
          updateStatus("saved", null);
        }
        break;
      }

      dirtyRef.current = false;
      inFlightValueRef.current = target;
      updateStatus("saving", null);

      const run = (async (): Promise<boolean> => {
        try {
          await onSaveRef.current(target);
          lastCommittedRef.current = target;
          savedAny = true;
          if (latestRef.current !== target) {
            dirtyRef.current = true;
            updateStatus("dirty", null);
          } else {
            updateStatus("saved", null);
          }
          return true;
        } catch (err) {
          const msg = getErrorMessage(err, errorMsgRef.current);
          dirtyRef.current = true;
          updateStatus("error", msg);
          toast.error(msg);
          return false;
        } finally {
          if (inFlightValueRef.current === target) {
            inFlightValueRef.current = null;
          }
        }
      })();

      inFlightPromiseRef.current = run;
      const ok = await run;
      inFlightPromiseRef.current = null;
      if (!ok) {
        return savedAny;
      }
    }

    return savedAny;
  }, [updateStatus]);

  // Reset baseline cleanly if entityKey changes; flush prior entity's unsaved draft first.
  useEffect(() => {
    if (activeKeyRef.current !== entityKey) {
      activeKeyRef.current = entityKey;
      latestRef.current = serverValue;
      lastCommittedRef.current = serverValue;
      dirtyRef.current = false;
      inFlightValueRef.current = null;
      setEditorValue(serverValue);
      updateStatus("saved", null);
    }

    const saveForThisEntity = onSaveRef;
    return () => {
      if (
        !disabledRef.current &&
        dirtyRef.current &&
        latestRef.current !== lastCommittedRef.current
      ) {
        const finalPayload = latestRef.current;
        dirtyRef.current = false;
        lastCommittedRef.current = finalPayload;
        void saveForThisEntity.current(finalPayload).catch((err) => {
          toast.error(getErrorMessage(err, errorMsgRef.current));
        });
      }
    };
  }, [entityKey, updateStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync external server updates safely without ever clobbering active unsaved typing.
  useEffect(() => {
    if (activeKeyRef.current !== entityKey) return;

    if (serverValue === lastCommittedRef.current) {
      return;
    }

    if (serverValue === inFlightValueRef.current) {
      lastCommittedRef.current = serverValue;
      if (!dirtyRef.current && latestRef.current === serverValue) {
        updateStatus("saved", null);
      }
      return;
    }

    if (dirtyRef.current) {
      if (serverValue === latestRef.current) {
        dirtyRef.current = false;
        lastCommittedRef.current = serverValue;
        updateStatus("saved", null);
      }
      return;
    }

    latestRef.current = serverValue;
    lastCommittedRef.current = serverValue;
    setEditorValue(serverValue);
    updateStatus("saved", null);
  }, [serverValue, entityKey, updateStatus]);

  // Flush automatically if the user switches browser tabs, hides the window, or navigates away.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden" && dirtyRef.current) {
        void flushSave();
      }
    };
    const onPageHide = () => {
      if (dirtyRef.current) {
        void flushSave();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [flushSave]);

  const handleChange = useCallback(
    (nextValue: string) => {
      if (disabledRef.current) return;
      latestRef.current = nextValue;
      const isDirty = nextValue !== lastCommittedRef.current;
      dirtyRef.current = isDirty;

      if (isDirty) {
        if (statusRef.current !== "dirty") {
          updateStatus("dirty", null);
        }
      } else if (statusRef.current === "dirty" || statusRef.current === "error") {
        updateStatus("saved", null);
      }
    },
    [updateStatus],
  );

  const applyValue = useCallback(
    (nextValue: string, opts?: { markDirty?: boolean }) => {
      latestRef.current = nextValue;
      setEditorValue(nextValue);
      const shouldDirty =
        opts?.markDirty ?? nextValue !== lastCommittedRef.current;
      dirtyRef.current = shouldDirty;
      updateStatus(shouldDirty ? "dirty" : "saved", null);
    },
    [updateStatus],
  );

  const handleBlurCapture = useCallback(
    (e: FocusEvent<HTMLElement>) => {
      const nextTarget = e.relatedTarget;
      if (nextTarget instanceof Node && e.currentTarget.contains(nextTarget)) {
        return;
      }
      if (
        nextTarget instanceof Element &&
        nextTarget.closest(EDITOR_FLOATING_UI_SELECTOR)
      ) {
        return;
      }
      if (dirtyRef.current) {
        void flushSave();
      }
    },
    [flushSave],
  );

  const getLatest = useCallback(() => latestRef.current, []);

  return {
    editorValue,
    saveState,
    saveError,
    dirty: saveState === "dirty" || saveState === "error",
    saving: saveState === "saving",
    getLatest,
    handleChange,
    applyValue,
    flushSave,
    handleBlurCapture,
  };
}
