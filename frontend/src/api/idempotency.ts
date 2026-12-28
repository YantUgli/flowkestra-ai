/**
 * Idempotency helper to prevent accidental double-tap mutations in the UI
 * and to generate Idempotency-Key headers when wiring to backend endpoints.
 */

let fallbackSeq = 0;

export function makeIdempotencyKey(action: string): string {
  const safeAction = action.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.randomUUID === "function") {
    return `${safeAction}-${globalThis.crypto.randomUUID()}`;
  }
  fallbackSeq += 1;
  return `${safeAction}-${Date.now()}-${fallbackSeq}`;
}

export interface IdempotencyGuard {
  tryAcquire: (actionKey: string, nowMs?: number) => boolean;
  reset: () => void;
}

export function createIdempotencyGuard(windowMs = 1200): IdempotencyGuard {
  const seen = new Map<string, number>();

  return {
    tryAcquire(actionKey: string, nowMs = Date.now()): boolean {
      const last = seen.get(actionKey);
      if (last !== undefined && nowMs - last < windowMs) {
        return false;
      }
      seen.set(actionKey, nowMs);
      if (seen.size > 64) {
        for (const [key, ts] of seen) {
          if (nowMs - ts >= windowMs) {
            seen.delete(key);
          }
        }
      }
      return true;
    },
    reset() {
      seen.clear();
    },
  };
}
