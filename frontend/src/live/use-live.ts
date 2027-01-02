"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from "react";
import { getToken, getVersion, isLocalToken, subscribe } from "../compat/store.ts";
import { LiveApiError } from "./client.ts";
import { clearLiveSession, isLiveSession, openWorkspaceRoom, readLiveSession } from "./session.ts";
import type { LiveSession } from "./types.ts";

let cachedVersion = -1;
let cachedSession: LiveSession | null = null;

function getSessionSnapshot(): LiveSession | null {
  const currentVersion = getVersion();
  if (currentVersion !== cachedVersion) {
    cachedVersion = currentVersion;
    cachedSession = isLiveSession() ? readLiveSession() : null;
  }
  return cachedSession;
}

function getServerSnapshot(): LiveSession | null {
  return null;
}

export function useLiveSession(): LiveSession | null {
  return useSyncExternalStore(subscribe, getSessionSnapshot, getServerSnapshot);
}

export interface LiveResourceState<T> {
  data: T | null;
  error: LiveApiError | Error | null;
  loading: boolean;
  reload: () => void;
  setData: Dispatch<SetStateAction<T | null>>;
}

export function useLiveResource<T>(
  load: () => Promise<T>,
  deps: readonly unknown[],
): LiveResourceState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<LiveApiError | Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const loadRef = useRef(load);
  const requestIdRef = useRef(0);
  const lastTickRef = useRef(reloadTick);

  useEffect(() => {
    loadRef.current = load;
  });

  const reload = useCallback(() => {
    setReloadTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    // A reload keeps the current data on screen. Changed deps (role, id) must not show the old data.
    const isReload = lastTickRef.current !== reloadTick;
    lastTickRef.current = reloadTick;

    const run = async () => {
      if (!isReload) setData(null);
      setLoading(true);
      setError(null);
      try {
        const result = await loadRef.current();
        if (!active || requestIdRef.current !== requestId) return;
        setData(result);
      } catch (err) {
        if (!active || requestIdRef.current !== requestId) return;
        if (err instanceof LiveApiError && err.status === 401) {
          clearLiveSession();
        }
        setError(
          err instanceof Error
            ? err
            : new Error("Terjadi kesalahan saat memuat data."),
        );
      } finally {
        if (active && requestIdRef.current === requestId) {
          setLoading(false);
        }
      }
    };

    void run();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadTick]);

  return { data, error, loading, reload, setData };
}

let openingWorkspaceId: string | null = null;
const openingListeners = new Set<() => void>();

function setOpeningWorkspaceId(next: string | null): void {
  if (openingWorkspaceId === next) return;
  openingWorkspaceId = next;
  for (const listener of openingListeners) {
    listener();
  }
}

function subscribeRoomOpening(listener: () => void): () => void {
  openingListeners.add(listener);
  return () => {
    openingListeners.delete(listener);
  };
}

/** True while useCampaignRoom is opening the room for workspaceId. */
export function useRoomOpening(workspaceId: string | undefined): boolean {
  const activeId = useSyncExternalStore(
    subscribeRoomOpening,
    () => openingWorkspaceId,
    () => null,
  );
  return Boolean(workspaceId && activeId === workspaceId);
}

/** Opens the campaign room once for workspaces that came from email sign-up. Members without access are skipped. */
export function useCampaignRoom(workspaceId: string | undefined): void {
  const session = useLiveSession();
  const attemptedRef = useRef<string | null>(null);
  const openFor = session?.perusahaan.id;

  useEffect(() => {
    if (!workspaceId || openFor === workspaceId || attemptedRef.current === workspaceId) return;
    const token = getToken();
    if (!token || isLocalToken(token) || (session && !session.homeToken)) return;
    attemptedRef.current = workspaceId;
    setOpeningWorkspaceId(workspaceId);
    openWorkspaceRoom(workspaceId)
      .catch((err: unknown) => {
        if (!(err instanceof LiveApiError)) console.error(err);
      })
      .finally(() => {
        if (openingWorkspaceId === workspaceId) {
          setOpeningWorkspaceId(null);
        }
      });
  }, [workspaceId, openFor, session]);
}
