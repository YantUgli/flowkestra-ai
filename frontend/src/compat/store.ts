/* eslint-disable @typescript-eslint/no-explicit-any */
type Listener = () => void;

const TOKEN_KEY = "fk_v2_token";
const LOCAL_STATE_KEY = "fk_v2_ui_compat_state_v1";
export const LOCAL_TOKEN_PREFIX = "fk_local_";

export function isLocalToken(token: string | null): boolean {
  return Boolean(token && token.startsWith(LOCAL_TOKEN_PREFIX));
}

export function isFallbackEligibleError(err: any): boolean {
  if (!err) return true;
  if (err.isLocalMode === true) return true;
  // With a server account, a failed request must surface as a failure instead of becoming browser-only data.
  const token = getToken();
  if (token && !isLocalToken(token)) return false;
  const status = err.status;
  if (status === undefined || status === null) return true;
  return status === 404 || status === 405 || status === 502 || status === 503;
}

let version = 0;
const listeners = new Set<Listener>();

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getVersion(): number {
  return version;
}

export function notify(): void {
  version += 1;
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Isolate listener errors
    }
  }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore quota errors
  }
  notify();
}

export function getApiBase(): string {
  const envUrl = process.env.NEXT_PUBLIC_API_URL;
  return (envUrl || "http://127.0.0.1:8010").replace(/\/$/, "");
}

type FetchOptions = { method?: string; body?: unknown; auth?: boolean };

const readsInFlight = new Map<string, Promise<any>>();

/** Identical reads that overlap share one request. A write drops them, so nothing read afterwards can be stale. */
export async function fastapiFetch<T = any>(path: string, options: FetchOptions = {}): Promise<T> {
  if (options.method && options.method !== "GET") {
    readsInFlight.clear();
    try {
      return await sendRequest<T>(path, options);
    } finally {
      readsInFlight.clear();
    }
  }
  const key = `${options.auth === false ? "" : getToken()} ${path}`;
  const running = readsInFlight.get(key);
  if (running) return running;
  const request = sendRequest<T>(path, options).finally(() => {
    if (readsInFlight.get(key) === request) readsInFlight.delete(key);
  });
  readsInFlight.set(key, request);
  return request;
}

async function sendRequest<T>(
  path: string,
  options: FetchOptions,
): Promise<T> {
  const { method = "GET", body, auth = true } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (auth) {
    const token = getToken();
    if (isLocalToken(token)) {
      const err: any = new Error("Running in local fallback mode");
      err.status = 404;
      err.isLocalMode = true;
      throw err;
    }
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${getApiBase()}/api/v1${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    const detail = data?.detail ?? (data?.error ? { code: data.error.kode, message: data.error.pesan } : undefined);
    const message =
      detail && typeof detail === "object"
        ? detail.message || `Request failed (${res.status})`
        : typeof detail === "string"
          ? detail
          : `Request failed (${res.status})`;
    const err: any = new Error(message);
    err.status = res.status;
    err.data = detail;
    throw err;
  }
  return data as T;
}

// Local reactive store for Fase 4-5 UI features not yet backed by FastAPI endpoints
interface LocalCompatState {
  collections: Record<string, any[]>;
  kv: Record<string, any>;
}

let cachedState: LocalCompatState | null = null;

function loadState(): LocalCompatState {
  if (cachedState) return cachedState;
  if (typeof window === "undefined") {
    cachedState = { collections: {}, kv: {} };
    return cachedState;
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_STATE_KEY);
    if (raw) {
      cachedState = JSON.parse(raw) as LocalCompatState;
      if (!cachedState.collections) cachedState.collections = {};
      if (!cachedState.kv) cachedState.kv = {};
      return cachedState;
    }
  } catch {
    // Ignore parse errors
  }
  cachedState = { collections: {}, kv: {} };
  return cachedState;
}

function saveState(state: LocalCompatState): void {
  cachedState = state;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function getLocalList(key: string): any[] {
  const s = loadState();
  return [...(s.collections[key] || [])];
}

export function setLocalList(key: string, items: any[]): void {
  const s = loadState();
  s.collections[key] = items;
  saveState(s);
}

export function getLocalKv<T = any>(key: string, fallback: T): T {
  const s = loadState();
  return Object.prototype.hasOwnProperty.call(s.kv, key) ? (s.kv[key] as T) : fallback;
}

export function setLocalKv(key: string, value: any): void {
  const s = loadState();
  s.kv[key] = value;
  saveState(s);
}

export function makeId(prefix = "loc"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
