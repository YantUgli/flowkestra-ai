"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useCallback, useContext } from "react";
import { CompatAuthContext, ConvexProvider, type ConvexReactClient } from "./convex-react.tsx";
import { clearLocalAuth, localSignIn, localSignUp } from "./local-fallback.ts";
import { fastapiFetch, getToken, isFallbackEligibleError, isLocalToken, notify, setToken } from "./store.ts";
import { clearLiveSession } from "../live/session.ts";

// Browser-only accounts are for developing screens without a backend. They must never appear by accident.
const LOCAL_ACCOUNTS = process.env.NEXT_PUBLIC_LOCAL_ACCOUNTS === "1";

export function ConvexAuthProvider({
  client,
  children,
}: {
  client: ConvexReactClient;
  children: React.ReactNode;
}) {
  return <ConvexProvider client={client}>{children}</ConvexProvider>;
}

function readParams(raw: any): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw) return out;
  if (typeof FormData !== "undefined" && raw instanceof FormData) {
    raw.forEach((v, k) => {
      out[k] = String(v);
    });
    return out;
  }
  if (typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      if (v !== undefined && v !== null) out[k] = String(v);
    }
  }
  return out;
}

export function useAuthActions() {
  const { refreshAuth } = useContext(CompatAuthContext);

  const signIn = useCallback(
    async (provider: string, params?: any) => {
      const data = readParams(params);
      if (provider === "google") {
        throw new Error("Google sign-in belum dikonfigurasi di lokal. Gunakan email & password.");
      }
      const flow = data.flow || "signIn";
      if (flow === "reset") {
        return { signingIn: false };
      }
      if (flow === "reset-verification") {
        throw new Error("Reset password email belum aktif di backend lokal.");
      }
      if (flow === "signUp") {
        let token: string;
        try {
          const res = await fastapiFetch<any>("/auth/register", {
            method: "POST",
            auth: false,
            body: {
              name: data.name || data.email?.split("@")[0] || "Owner",
              email: data.email,
              password: data.password,
              workspace_name: data.workspaceName || `${data.name || "My"} Workspace`,
            },
          });
          token = res.token;
        } catch (err) {
          if (!LOCAL_ACCOUNTS || !isFallbackEligibleError(err)) throw err;
          const res = localSignUp({
            name: data.name,
            email: data.email,
            password: data.password,
            workspaceName: data.workspaceName,
          });
          token = res.token;
        }
        setToken(token);
        await refreshAuth();
        notify();
        return { signingIn: true };
      }
      // signIn
      let token: string;
      try {
        const res = await fastapiFetch<any>("/auth/login", {
          method: "POST",
          auth: false,
          body: {
            email: data.email,
            password: data.password,
          },
        });
        token = res.token;
      } catch (err) {
        if (!LOCAL_ACCOUNTS || !isFallbackEligibleError(err)) throw err;
        const res = localSignIn({
          email: data.email,
          password: data.password,
        });
        token = res.token;
      }
      setToken(token);
      await refreshAuth();
      notify();
      return { signingIn: true };
    },
    [refreshAuth],
  );

  const signOut = useCallback(async () => {
    if (!isLocalToken(getToken())) {
      try {
        await fastapiFetch("/auth/logout", { method: "POST" });
      } catch {
        // Clear local session regardless
      }
    }
    clearLiveSession();
    clearLocalAuth();
    setToken(null);
    await refreshAuth();
    notify();
  }, [refreshAuth]);

  return { signIn, signOut };
}
