/**
 * Lightweight Stale-While-Revalidate cache store (zero external dependencies).
 * Returns cached data immediately when present while refreshing in the background.
 */

export interface SwrEntry<T> {
  data: T;
  updatedAt: number;
}

export interface SwrStore {
  get: <T>(key: string) => SwrEntry<T> | undefined;
  set: <T>(key: string, data: T, nowMs?: number) => SwrEntry<T>;
  isStale: (key: string, maxAgeMs: number, nowMs?: number) => boolean;
  revalidate: <T>(
    key: string,
    fetcher: () => Promise<T>,
    options?: { maxAgeMs?: number; onUpdate?: (entry: SwrEntry<T>) => void },
  ) => Promise<SwrEntry<T>>;
  clear: () => void;
}

export function createSwrStore(): SwrStore {
  const cache = new Map<string, SwrEntry<unknown>>();
  const inflight = new Map<string, Promise<SwrEntry<unknown>>>();

  return {
    get<T>(key: string) {
      return cache.get(key) as SwrEntry<T> | undefined;
    },
    set<T>(key: string, data: T, nowMs = Date.now()) {
      const entry: SwrEntry<T> = { data, updatedAt: nowMs };
      cache.set(key, entry);
      return entry;
    },
    isStale(key: string, maxAgeMs: number, nowMs = Date.now()) {
      const entry = cache.get(key);
      if (!entry) return true;
      return nowMs - entry.updatedAt >= maxAgeMs;
    },
    revalidate<T>(
      key: string,
      fetcher: () => Promise<T>,
      options?: { maxAgeMs?: number; onUpdate?: (entry: SwrEntry<T>) => void },
    ) {
      const existing = cache.get(key) as SwrEntry<T> | undefined;
      const maxAgeMs = options?.maxAgeMs ?? 5000;
      if (existing && Date.now() - existing.updatedAt < maxAgeMs) {
        return Promise.resolve(existing);
      }

      const pending = inflight.get(key) as Promise<SwrEntry<T>> | undefined;
      if (pending) return pending;

      const task = fetcher()
        .then((data) => {
          const updated: SwrEntry<T> = { data, updatedAt: Date.now() };
          cache.set(key, updated);
          options?.onUpdate?.(updated);
          return updated;
        })
        .finally(() => {
          inflight.delete(key);
        });

      inflight.set(key, task);
      return task;
    },
    clear() {
      cache.clear();
      inflight.clear();
    },
  };
}

export const sharedSwrStore = createSwrStore();
