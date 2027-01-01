import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api.js";
import { sameConfig } from "@/convex/lib/agent_config.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { useOptionalWorkspaceEditorBridge } from "@/views/workspace/_lib/workspace-editor-bridge-core.ts";
import {
  AgentDraftContext,
  toConfig,
  type AgentConfig,
  type AgentDraftSaveStatus,
  type DraftAgent,
} from "./use-agent-draft.ts";

const AUTO_SAVE_DEBOUNCE_MS = 600;

export function AgentDraftProvider({
  agent,
  children,
}: {
  agent: DraftAgent;
  children: React.ReactNode;
}) {
  const saveDraft = useMutation(api.agents.saveDraft);
  const setEnabledMutation = useMutation(api.agents.setEnabled);
  const serverConfig = toConfig(agent);
  // Tracks strictly the last config received via the `agent` prop, so a local
  // save/toggle/restore never causes a stale prop to overwrite `draft`.
  const [syncedPropsServer, setSyncedPropsServer] = useState<AgentConfig>(
    () => serverConfig,
  );
  // Tracks the last config confirmed persisted on the server (from clean prop
  // updates or resolved saveDraft / setEnabled / restoreVersion mutations).
  const [persistedConfig, setPersistedConfig] = useState<AgentConfig>(
    () => serverConfig,
  );
  const [draft, setDraft] = useState<AgentConfig>(() => serverConfig);
  const [saveStatus, setSaveStatus] = useState<AgentDraftSaveStatus>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  if (!sameConfig(serverConfig, syncedPropsServer)) {
    const cleanAgainstProps = sameConfig(draft, syncedPropsServer);
    if (cleanAgainstProps) {
      setDraft(serverConfig);
      setPersistedConfig(serverConfig);
    } else if (sameConfig(draft, serverConfig)) {
      setPersistedConfig(serverConfig);
    }
    setSyncedPropsServer(serverConfig);
  }

  const isDirty = !sameConfig(persistedConfig, draft);

  const draftRef = useRef<AgentConfig>(draft);
  const syncedServerRef = useRef<AgentConfig>(persistedConfig);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const pendingConfigRef = useRef<AgentConfig | null>(null);
  const skipFlushRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const agentIdRef = useRef(agent._id);
  const saveDraftRef = useRef(saveDraft);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    syncedServerRef.current = persistedConfig;
  }, [persistedConfig]);

  useEffect(() => {
    agentIdRef.current = agent._id;
    saveDraftRef.current = saveDraft;
  }, [agent._id, saveDraft]);

  const clearDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const save = useCallback(
    async (overrideConfig?: AgentConfig): Promise<void> => {
      clearDebounce();
      skipFlushRef.current = false;

      if (overrideConfig !== undefined) {
        draftRef.current = overrideConfig;
        setDraft(overrideConfig);
      }
      pendingConfigRef.current = overrideConfig ?? draftRef.current;

      if (inFlightRef.current) {
        return inFlightRef.current;
      }

      const flight = (async () => {
        let lastError: unknown = null;
        let hadError = false;
        try {
          while (pendingConfigRef.current !== null) {
            const nextToSave = pendingConfigRef.current;
            pendingConfigRef.current = null;
            if (mountedRef.current) {
              setSaveStatus("saving");
              setSaveError(null);
            }
            try {
              await saveDraft({ agentId: agent._id, config: nextToSave });
              syncedServerRef.current = nextToSave;
              hadError = false;
              lastError = null;
              if (mountedRef.current) {
                setPersistedConfig(nextToSave);
                setLastSavedAt(Date.now());
                if (
                  pendingConfigRef.current === null &&
                  sameConfig(draftRef.current, nextToSave)
                ) {
                  setSaveStatus("saved");
                  setSaveError(null);
                }
              }
            } catch (error) {
              hadError = true;
              lastError = error;
              if (pendingConfigRef.current === null && mountedRef.current) {
                setSaveStatus("error");
                setSaveError(getErrorMessage(error, "Could not save changes"));
              }
            }
          }
        } finally {
          inFlightRef.current = null;
        }
        if (hadError && lastError !== null) {
          throw lastError;
        }
      })();

      inFlightRef.current = flight;
      return flight;
    },
    [agent._id, clearDebounce, saveDraft],
  );

  const scheduleDebouncedSave = useCallback(() => {
    clearDebounce();
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      if (skipFlushRef.current) return;
      if (sameConfig(draftRef.current, syncedServerRef.current)) {
        if (!inFlightRef.current && mountedRef.current) {
          setSaveStatus("saved");
          setSaveError(null);
        }
        return;
      }
      void save().catch(() => {});
    }, AUTO_SAVE_DEBOUNCE_MS);
  }, [clearDebounce, save]);

  const setField = useCallback(
    <K extends keyof AgentConfig>(key: K, value: AgentConfig[K]) => {
      skipFlushRef.current = false;
      const next: AgentConfig = { ...draftRef.current, [key]: value };
      draftRef.current = next;
      setDraft(next);
      if (sameConfig(next, syncedServerRef.current)) {
        clearDebounce();
        if (!inFlightRef.current) {
          setSaveStatus("saved");
          setSaveError(null);
        }
        return;
      }
      setSaveStatus("unsaved");
      setSaveError(null);
      scheduleDebouncedSave();
    },
    [clearDebounce, scheduleDebouncedSave],
  );

  const replaceDraft = useCallback(
    (config: AgentConfig) => {
      clearDebounce();
      pendingConfigRef.current = null;
      skipFlushRef.current = true;
      draftRef.current = config;
      syncedServerRef.current = config;
      setDraft(config);
      setPersistedConfig(config);
      setSaveStatus("saved");
      setSaveError(null);
      setLastSavedAt(Date.now());
    },
    [clearDebounce],
  );

  const setEnabledInstant = useCallback(
    async (nextEnabled: boolean): Promise<void> => {
      const prevEnabled = draftRef.current.enabled;
      if (prevEnabled === nextEnabled && syncedServerRef.current.enabled === nextEnabled) {
        return;
      }
      draftRef.current = { ...draftRef.current, enabled: nextEnabled };
      if (pendingConfigRef.current) {
        pendingConfigRef.current = { ...pendingConfigRef.current, enabled: nextEnabled };
      }
      setDraft((d) => (d.enabled === nextEnabled ? d : { ...d, enabled: nextEnabled }));

      if (inFlightRef.current) {
        await inFlightRef.current.catch(() => {});
      }

      try {
        await setEnabledMutation({ agentId: agent._id, enabled: nextEnabled });
        syncedServerRef.current = { ...syncedServerRef.current, enabled: nextEnabled };
        if (mountedRef.current) {
          setPersistedConfig((s) => (s.enabled === nextEnabled ? s : { ...s, enabled: nextEnabled }));
          setLastSavedAt(Date.now());
          if (
            debounceTimerRef.current === null &&
            !inFlightRef.current &&
            sameConfig(draftRef.current, syncedServerRef.current)
          ) {
            setSaveStatus("saved");
            setSaveError(null);
          }
        }
      } catch (error) {
        draftRef.current = { ...draftRef.current, enabled: prevEnabled };
        if (pendingConfigRef.current) {
          pendingConfigRef.current = { ...pendingConfigRef.current, enabled: prevEnabled };
        }
        if (mountedRef.current) {
          setDraft((d) => (d.enabled === prevEnabled ? d : { ...d, enabled: prevEnabled }));
        }
        throw error;
      }
    },
    [agent._id, setEnabledMutation],
  );

  const retrySave = useCallback(async (): Promise<void> => {
    await save(draftRef.current).catch(() => {});
  }, [save]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const hadTimer = debounceTimerRef.current !== null;
      if (hadTimer && debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (
        hadTimer &&
        !skipFlushRef.current &&
        !sameConfig(draftRef.current, syncedServerRef.current)
      ) {
        void saveDraftRef
          .current({
            agentId: agentIdRef.current,
            config: draftRef.current,
          })
          .catch(() => {});
      }
    };
  }, []);

  const bridge = useOptionalWorkspaceEditorBridge();

  useEffect(() => {
    if (!bridge) return;
    return bridge.registerUndoProvider({
      id: `agent-draft-${agent._id}`,
      captureUndo: () => {
        const snapshot = structuredClone(draftRef.current);
        return () => {
          skipFlushRef.current = false;
          draftRef.current = snapshot;
          setDraft(snapshot);
          if (sameConfig(snapshot, syncedServerRef.current)) {
            clearDebounce();
            if (!inFlightRef.current) {
              setSaveStatus("saved");
              setSaveError(null);
            }
          } else {
            setSaveStatus("unsaved");
            setSaveError(null);
            scheduleDebouncedSave();
          }
        };
      },
    });
  }, [bridge, agent._id, clearDebounce, scheduleDebouncedSave]);

  const value = useMemo(
    () => ({
      agent,
      draft,
      isDirty,
      saveStatus,
      lastSavedAt,
      saveError,
      setField,
      replaceDraft,
      save,
      setEnabledInstant,
      retrySave,
    }),
    [
      agent,
      draft,
      isDirty,
      saveStatus,
      lastSavedAt,
      saveError,
      setField,
      replaceDraft,
      save,
      setEnabledInstant,
      retrySave,
    ],
  );

  return (
    <AgentDraftContext.Provider value={value}>{children}</AgentDraftContext.Provider>
  );
}
