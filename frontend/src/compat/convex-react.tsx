"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { dispatchAction, dispatchMutation, dispatchQuery } from "./rpc-dispatcher.ts";
import { clearLocalAuth, getLocalCurrentUser } from "./local-fallback.ts";
import { fastapiFetch, getToken, getVersion, isFallbackEligibleError, isLocalToken, notify, setToken, subscribe } from "./store.ts";

export interface AuthState {
  isAuthenticated: boolean;
  isLoading: boolean;
  user: any | null;
  refreshAuth: () => Promise<void>;
}

export const CompatAuthContext = createContext<AuthState>({
  isAuthenticated: false,
  isLoading: true,
  user: null,
  refreshAuth: async () => {},
});

export class ConvexReactClient {
  url: string;
  constructor(url: string) {
    this.url = url;
  }
  async query(ref: any, args: Record<string, any> = {}) {
    return dispatchQuery(ref?.__rpc || String(ref), args);
  }
  async mutation(ref: any, args: Record<string, any> = {}) {
    return dispatchMutation(ref?.__rpc || String(ref), args);
  }
  async action(ref: any, args: Record<string, any> = {}) {
    return dispatchAction(ref?.__rpc || String(ref), args);
  }
  setAuth(_fetchToken: any) {}
  clearAuth() {}
  close() {}
}

const ConvexClientContext = createContext<ConvexReactClient | null>(null);

export function ConvexProvider({
  client,
  children,
}: {
  client: ConvexReactClient;
  children: React.ReactNode;
}) {
  return (
    <ConvexClientContext.Provider value={client}>
      <CompatAuthLoader>{children}</CompatAuthLoader>
    </ConvexClientContext.Provider>
  );
}

function CompatAuthLoader({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [retry, setRetry] = useState(0);
  useEffect(() => () => clearTimeout(retryTimer.current), []);

  const refreshAuth = useCallback(async () => {
    clearTimeout(retryTimer.current);
    const token = getToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    if (isLocalToken(token)) {
      try {
        await fastapiFetch("/saas/public-auth-config", { auth: false });
        // Live FastAPI v2 backend is online: evict stale offline fallback session.
        clearLocalAuth();
        setToken(null);
        setUser(null);
        setIsLoading(false);
        return;
      } catch {
        // Backend genuinely unavailable; keep local fallback session active.
      }
      setUser(getLocalCurrentUser());
      setIsLoading(false);
      return;
    }
    try {
      const me = await fastapiFetch<any>("/users/me");
      if (getToken() !== token) return;
      setUser(me);
      setIsLoading(false);
    } catch (err: any) {
      // The account changed while this was running, and the newer check decides.
      if (getToken() !== token) return;
      if (err?.status === 401) {
        setToken(null);
        setUser(null);
        setIsLoading(false);
        return;
      }
      // A dropped connection says nothing about the account, so stay signed in and ask again.
      retryTimer.current = setTimeout(() => setRetry((n) => n + 1), 3000);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
    let lastTok = getToken();
    const unsub = subscribe(() => {
      const curTok = getToken();
      if (curTok !== lastTok) {
        lastTok = curTok;
        void refreshAuth();
      }
    });
    return unsub;
  }, [refreshAuth, retry]);

  const value = useMemo(
    () => ({
      isAuthenticated: Boolean(user),
      isLoading,
      user,
      refreshAuth,
    }),
    [user, isLoading, refreshAuth],
  );

  return <CompatAuthContext.Provider value={value}>{children}</CompatAuthContext.Provider>;
}

export function useConvex(): ConvexReactClient {
  const c = useContext(ConvexClientContext);
  return c || new ConvexReactClient("http://127.0.0.1:8010");
}

export function useConvexAuth() {
  const { isAuthenticated, isLoading } = useContext(CompatAuthContext);
  return { isAuthenticated, isLoading };
}

export function useConvexConnectionState() {
  return {
    hasInflightRequests: false,
    isWebSocketConnected: true,
    timeOfOldestInflightRequest: null,
    hasEverConnected: true,
    connectionCount: 1,
    connectionRetries: 0,
    inflightMutations: 0,
    inflightActions: 0,
  };
}

export function Authenticated({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  if (isLoading || !isAuthenticated) return null;
  return <>{children}</>;
}

export function Unauthenticated({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  if (isLoading || isAuthenticated) return null;
  return <>{children}</>;
}

export function AuthLoading({ children }: { children: React.ReactNode }) {
  const { isLoading } = useConvexAuth();
  if (!isLoading) return null;
  return <>{children}</>;
}

const queryCache = new Map<string, any>();
let cacheToken = getToken();

// Another account must never see what the previous one loaded.
subscribe(() => {
  const token = getToken();
  if (token !== cacheToken) {
    cacheToken = token;
    queryCache.clear();
  }
});

export function useQuery(ref: any, args?: any): any {
  const rpcKey = ref?.__rpc || "";
  const isSkipped = args === "skip" || !rpcKey;
  const argsJson = isSkipped ? "" : JSON.stringify(args || {});
  const cacheKey = `${rpcKey}::${argsJson}`;

  const [tick, setTick] = useState(() => getVersion());
  const [, forceUpdate] = useState(0);
  const lastKeyRef = useRef(cacheKey);

  useEffect(() => {
    return subscribe(() => {
      setTick(getVersion());
    });
  }, []);

  useEffect(() => {
    if (isSkipped) return;
    let active = true;
    lastKeyRef.current = cacheKey;
    const parsedArgs = args || {};
    const requestToken = getToken();
    dispatchQuery(rpcKey, parsedArgs)
      .then((res) => {
        if (getToken() !== requestToken) return;
        queryCache.set(cacheKey, res);
        if (active) forceUpdate((n) => n + 1);
      })
      .catch(() => {
        if (getToken() !== requestToken) return;
        if (!queryCache.has(cacheKey)) {
          queryCache.set(cacheKey, null);
        }
        if (active) forceUpdate((n) => n + 1);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey, isSkipped, tick]);

  if (isSkipped) return undefined;
  return queryCache.has(cacheKey) ? queryCache.get(cacheKey) : undefined;
}

export function useMutation(ref: any): (args?: any) => Promise<any> {
  const rpcKey = ref?.__rpc || "";
  return useCallback(
    async (args?: any) => {
      const res = await dispatchMutation(rpcKey, args || {});
      notify();
      return res;
    },
    [rpcKey],
  );
}

export function useAction(ref: any): (args?: any) => Promise<any> {
  const rpcKey = ref?.__rpc || "";
  return useCallback(
    async (args?: any) => {
      const res = await dispatchAction(rpcKey, args || {});
      notify();
      return res;
    },
    [rpcKey],
  );
}

export function usePaginatedQuery(ref: any, args: any, _options: any) {
  const res = useQuery(ref, args);
  return {
    results: Array.isArray(res) ? res : [],
    status: res === undefined ? "LoadingFirstPage" : "Exhausted",
    isLoading: res === undefined,
    loadMore: () => {},
  };
}
