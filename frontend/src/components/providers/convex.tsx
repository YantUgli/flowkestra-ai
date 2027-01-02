import { useEffect } from "react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexProvider as BaseConvexProvider, ConvexReactClient } from "convex/react";

export type ExtensionEnvMode = "live" | "local";

const EXTENSION_ENV_STORAGE_KEY = "omni:ext-env";
const LIVE_CONVEX_URL = "https://flowkestra-api.vercel.app";
const LOCAL_CONVEX_URL = "http://127.0.0.1:3210";

export function isExtensionContext(): boolean {
  return typeof window !== "undefined" && window.location.protocol === "chrome-extension:";
}

export function getExtensionEnvMode(): ExtensionEnvMode {
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(EXTENSION_ENV_STORAGE_KEY);
      if (stored === "live" || stored === "local") return stored;
    } catch {
      // Ignore storage access errors.
    }
  }
  const viteMode = (process.env.NEXT_PUBLIC_API_URL ?? "") as string;
  if (viteMode.includes("127.0.0.1") || viteMode.includes("localhost")) {
    return "local";
  }
  return "live";
}

export function setExtensionEnvMode(mode: ExtensionEnvMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(EXTENSION_ENV_STORAGE_KEY, mode);
  } catch {
    // Ignore storage access errors.
  }
  window.location.reload();
}

export function resolveConvexUrlForMode(mode?: ExtensionEnvMode): string {
  if (mode === "live") return LIVE_CONVEX_URL;
  if (mode === "local") return LOCAL_CONVEX_URL;
  return resolveConvexUrl();
}

/** Computes the exact namespaced localStorage keys used by @convex-dev/auth/react. */
export function getConvexAuthStorageKeys(mode?: ExtensionEnvMode): {
  namespace: string;
  jwtKey: string;
  refreshTokenKey: string;
} {
  const url = resolveConvexUrlForMode(mode);
  const namespace = url.replace(/[^a-zA-Z0-9]/g, "");
  return {
    namespace,
    jwtKey: `__convexAuthJWT_${namespace}`,
    refreshTokenKey: `__convexAuthRefreshToken_${namespace}`,
  };
}

export function readLocalConvexAuthTokens(
  mode?: ExtensionEnvMode,
): { jwt: string; refreshToken: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const { jwtKey, refreshTokenKey } = getConvexAuthStorageKeys(mode);
    const jwt = window.localStorage.getItem(jwtKey);
    const refreshToken = window.localStorage.getItem(refreshTokenKey);
    if (jwt && refreshToken) {
      return { jwt, refreshToken };
    }
  } catch {
    // Ignore storage errors.
  }
  return null;
}

export function writeLocalConvexAuthTokens(
  tokens: { jwt: string; refreshToken: string },
  mode?: ExtensionEnvMode,
): boolean {
  if (typeof window === "undefined") return false;
  if (!tokens.jwt || !tokens.refreshToken) return false;
  try {
    const { jwtKey, refreshTokenKey } = getConvexAuthStorageKeys(mode);
    const existing = window.localStorage.getItem(jwtKey);
    if (existing === tokens.jwt) return false;
    window.localStorage.setItem(jwtKey, tokens.jwt);
    window.localStorage.setItem(refreshTokenKey, tokens.refreshToken);
    return true;
  } catch {
    return false;
  }
}

function resolveConvexUrl(): string {
  if (isExtensionContext()) {
    try {
      const stored = window.localStorage.getItem(EXTENSION_ENV_STORAGE_KEY);
      if (stored === "live") return LIVE_CONVEX_URL;
      if (stored === "local") return LOCAL_CONVEX_URL;
    } catch {
      // Ignore storage access errors.
    }
  }
  const raw = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8010";
  if (
    typeof window !== "undefined" &&
    window.location.protocol.startsWith("http") &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    try {
      const parsed = new URL(raw);
      if (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") {
        parsed.hostname = window.location.hostname;
        return parsed.toString().replace(/\/$/, "");
      }
    } catch {
      // Keep original URL if parsing fails.
    }
  }
  return raw;
}

const convexUrl = resolveConvexUrl();
const convex = new ConvexReactClient(convexUrl);

export function ConvexProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const onAuthSynced = () => {
      window.location.reload();
    };
    window.addEventListener("omni-auth-synced", onAuthSynced);
    return () => window.removeEventListener("omni-auth-synced", onAuthSynced);
  }, []);
  return <ConvexAuthProvider client={convex}>{children}</ConvexAuthProvider>;
}

/** Lightweight Convex provider for public/token routes that shouldn't require localStorage auth. */
export function PublicConvexProvider({ children }: { children: React.ReactNode }) {
  return <BaseConvexProvider client={convex}>{children}</BaseConvexProvider>;
}
