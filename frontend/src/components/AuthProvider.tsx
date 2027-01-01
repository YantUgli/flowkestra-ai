"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  api,
  ApiError,
  getStoredToken,
  setStoredToken,
  type UserProfile,
  type WorkspaceSummary,
} from "@/lib/api";

type ThemeMode = "light" | "dark";

interface AuthContextValue {
  user: UserProfile | null;
  workspaces: WorkspaceSummary[];
  loading: boolean;
  theme: ThemeMode;
  toggleTheme: () => void;
  setSession: (token: string, user: UserProfile) => Promise<void>;
  refreshWorkspaces: () => Promise<WorkspaceSummary[]>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>("light");

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        const current = document.documentElement.dataset.theme;
        if (current === "dark" || current === "light") {
          setTheme(current);
        }
      } catch {
        // Ignore DOM read errors
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === "light" ? "dark" : "light";
      document.documentElement.dataset.theme = next;
      document.documentElement.style.colorScheme = next;
      try {
        window.localStorage.setItem("fk_v2_theme", next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const refreshWorkspaces = useCallback(async (): Promise<WorkspaceSummary[]> => {
    const list = await api.workspaces.list();
    setWorkspaces(list);
    return list;
  }, []);

  useEffect(() => {
    let active = true;
    const token = getStoredToken();
    if (!token) {
      queueMicrotask(() => {
        if (!active) return;
        setUser(null);
        setWorkspaces([]);
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }
    Promise.all([api.auth.me(), api.workspaces.list()])
      .then(([me, wsList]) => {
        if (!active) return;
        setUser(me);
        setWorkspaces(wsList);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          setStoredToken(null);
        }
        setUser(null);
        setWorkspaces([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const setSession = useCallback(
    async (token: string, nextUser: UserProfile) => {
      setStoredToken(token);
      setUser(nextUser);
      await refreshWorkspaces();
    },
    [refreshWorkspaces],
  );

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {
      // Ignore logout network errors when clearing local session
    }
    setStoredToken(null);
    setUser(null);
    setWorkspaces([]);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        loading,
        theme,
        toggleTheme,
        setSession,
        refreshWorkspaces,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
