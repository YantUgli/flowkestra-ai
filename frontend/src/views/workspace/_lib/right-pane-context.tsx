import { useCallback, useEffect, useState } from "react";
import { Pin } from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import {
  clampRightPaneWidth,
  DEFAULT_RIGHT_PANE_WIDTH,
  RightPaneContext,
  type AgentBuilderMode,
  type AgentPaneTab,
  type PinnedFollowThread,
  type UnpinSwitchRequest,
} from "./use-right-pane.ts";

const WIDTH_STORAGE_KEY = "ga:right-pane-width";
const OPEN_STORAGE_KEY = "ga:right-pane-open";
const ACT_STORAGE_KEY = "ga:right-pane-act-enabled";
const AGENT_BUILDER_MODE_KEY = "ga:agent-builder-mode";
const THREAD_STORAGE_PREFIX = "ga:continuous-thread:";

const PINNED_FOLLOW_KEY = "ga:pinned-follow-thread";

function readSessionJson<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeSessionJson(key: string, value: unknown) {
  try {
    if (value === null || value === undefined) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage errors.
  }
}

function readStoredWidth(): number {
  try {
    const raw = window.localStorage.getItem(WIDTH_STORAGE_KEY);
    if (!raw) return DEFAULT_RIGHT_PANE_WIDTH;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return DEFAULT_RIGHT_PANE_WIDTH;
    return clampRightPaneWidth(parsed);
  } catch {
    return DEFAULT_RIGHT_PANE_WIDTH;
  }
}

function readStoredBool(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === "true";
  } catch {
    return fallback;
  }
}

function readStoredBuilderMode(): AgentBuilderMode {
  try {
    return window.localStorage.getItem(AGENT_BUILDER_MODE_KEY) === "pro" ? "pro" : "simple";
  } catch {
    return "simple";
  }
}

export function RightPaneProvider({ children }: { children: React.ReactNode }) {
  // Below 1024 px the pane covers the page instead of sitting beside it, so it starts closed there.
  const [open, setOpenState] = useState<boolean>(
    () =>
      !window.matchMedia("(max-width: 1023px)").matches &&
      readStoredBool(OPEN_STORAGE_KEY, true),
  );
  const [chromeSidePanelActive, setChromeSidePanelActive] = useState(false);
  const [actEnabled, setActEnabledState] = useState<boolean>(() =>
    readStoredBool(ACT_STORAGE_KEY, true),
  );
  const [agentTab, setAgentTab] = useState<AgentPaneTab>("test");
  const [agentBuilderMode, setAgentBuilderModeState] = useState<AgentBuilderMode>(
    readStoredBuilderMode,
  );
  const [width, setWidthState] = useState<number>(readStoredWidth);
  const [continuousThreads, setContinuousThreads] = useState<
    Record<string, Id<"projectThreads"> | undefined>
  >({});
  const [officeRoomIds, setOfficeRoomIds] = useState<
    Record<string, Id<"rooms"> | undefined>
  >({});
  const [pinnedFollowThread, setPinnedFollowThreadState] = useState<PinnedFollowThread | null>(
    () => readSessionJson<PinnedFollowThread>(PINNED_FOLLOW_KEY),
  );
  const [pendingUnpinSwitch, setPendingUnpinSwitch] = useState<UnpinSwitchRequest | null>(null);

  const setPinnedFollowThread = useCallback((next: PinnedFollowThread | null) => {
    setPinnedFollowThreadState(next);
    writeSessionJson(PINNED_FOLLOW_KEY, next);
  }, []);

  const releaseContinuedThread = useCallback(() => {
    setPinnedFollowThreadState(null);
    writeSessionJson(PINNED_FOLLOW_KEY, null);
  }, []);

  const releaseAutoFollowThread = useCallback(() => {
    setPinnedFollowThreadState((prev) => {
      if (prev?.source !== "auto") return prev;
      writeSessionJson(PINNED_FOLLOW_KEY, null);
      return null;
    });
  }, []);

  const requestUnpinSwitch = useCallback(
    (req: UnpinSwitchRequest) => {
      if (!pinnedFollowThread) {
        void req.onConfirm(null);
        return;
      }
      setPendingUnpinSwitch(req);
    },
    [pinnedFollowThread],
  );
  const [areaThreads, setAreaThreads] = useState<Record<string, Id<"projectThreads"> | undefined>>(
    {},
  );

  const getAreaThreadId = useCallback(
    (workspaceId: string, areaKey: string): Id<"projectThreads"> | undefined => {
      const key = `${workspaceId}:${areaKey}`;
      const inMem = areaThreads[key];
      if (inMem) return inMem;
      try {
        const raw = window.sessionStorage.getItem(`ga:area-thread:${key}`);
        return raw ? (raw as Id<"projectThreads">) : undefined;
      } catch {
        return undefined;
      }
    },
    [areaThreads],
  );

  const setAreaThreadId = useCallback(
    (workspaceId: string, areaKey: string, threadId: Id<"projectThreads"> | undefined) => {
      const key = `${workspaceId}:${areaKey}`;
      setAreaThreads((prev) => (prev[key] === threadId ? prev : { ...prev, [key]: threadId }));
      try {
        if (threadId) {
          window.sessionStorage.setItem(`ga:area-thread:${key}`, threadId);
        } else {
          window.sessionStorage.removeItem(`ga:area-thread:${key}`);
        }
      } catch {
        // Ignore storage errors.
      }
    },
    [],
  );

  const getContinuousThreadId = useCallback(
    (workspaceId: string): Id<"projectThreads"> | undefined => {
      const inMem = continuousThreads[workspaceId];
      if (inMem) return inMem;
      try {
        const raw = window.sessionStorage.getItem(`${THREAD_STORAGE_PREFIX}${workspaceId}`);
        return raw ? (raw as Id<"projectThreads">) : undefined;
      } catch {
        return undefined;
      }
    },
    [continuousThreads],
  );

  const setContinuousThreadId = useCallback(
    (workspaceId: string, threadId: Id<"projectThreads"> | undefined) => {
      setContinuousThreads((prev) =>
        prev[workspaceId] === threadId ? prev : { ...prev, [workspaceId]: threadId },
      );
      try {
        const key = `${THREAD_STORAGE_PREFIX}${workspaceId}`;
        if (threadId) {
          window.sessionStorage.setItem(key, threadId);
        } else {
          window.sessionStorage.removeItem(key);
        }
      } catch {
        // Ignore storage errors.
      }
    },
    [],
  );

  const getOfficeRoomId = useCallback(
    (workspaceId: string): Id<"rooms"> | undefined => officeRoomIds[workspaceId],
    [officeRoomIds],
  );

  const setOfficeRoomId = useCallback((workspaceId: string, roomId: Id<"rooms">) => {
    setOfficeRoomIds((prev) =>
      prev[workspaceId] === roomId ? prev : { ...prev, [workspaceId]: roomId },
    );
  }, []);

  const setOpen = useCallback((next: boolean) => {
    setOpenState(next);
    try {
      window.localStorage.setItem(OPEN_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const toggle = useCallback(() => {
    setOpenState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(OPEN_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  const setActEnabled = useCallback((next: boolean) => {
    setActEnabledState(next);
    try {
      window.localStorage.setItem(ACT_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const toggleAct = useCallback(() => {
    setActEnabledState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(ACT_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  const setWidth = useCallback((next: number) => {
    const clamped = clampRightPaneWidth(next);
    setWidthState(clamped);
    try {
      window.localStorage.setItem(WIDTH_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const resetWidth = useCallback(() => {
    setWidth(DEFAULT_RIGHT_PANE_WIDTH);
  }, [setWidth]);

  const setAgentBuilderMode = useCallback((mode: AgentBuilderMode) => {
    setAgentBuilderModeState(mode);
    try {
      window.localStorage.setItem(AGENT_BUILDER_MODE_KEY, mode);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ".") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  useEffect(() => {
    let expiryTimer: number | null = null;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: unknown; active?: unknown } | null;
      if (!data || data.type !== "omni-chrome-sidepanel-active") return;
      if (expiryTimer !== null) {
        window.clearTimeout(expiryTimer);
        expiryTimer = null;
      }
      if (data.active === true) {
        setChromeSidePanelActive(true);
        expiryTimer = window.setTimeout(() => {
          setChromeSidePanelActive(false);
        }, 6500);
      } else {
        setChromeSidePanelActive(false);
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      if (expiryTimer !== null) {
        window.clearTimeout(expiryTimer);
      }
      window.removeEventListener("message", onMessage);
    };
  }, []);

  return (
    <RightPaneContext.Provider
      value={{
        open: chromeSidePanelActive ? false : open,
        setOpen,
        toggle,
        actEnabled,
        setActEnabled,
        toggleAct,
        agentTab,
        setAgentTab,
        agentBuilderMode,
        setAgentBuilderMode,
        width,
        setWidth,
        resetWidth,
        getContinuousThreadId,
        setContinuousThreadId,
        getOfficeRoomId,
        setOfficeRoomId,
        pinnedFollowThread,
        setPinnedFollowThread,
        releaseContinuedThread,
        releaseAutoFollowThread,
        requestUnpinSwitch,
        getAreaThreadId,
        setAreaThreadId,
      }}
    >
      {children}
      <Dialog
        open={Boolean(pendingUnpinSwitch)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && pendingUnpinSwitch) {
            const keepFn = pendingUnpinSwitch.onKeepPinned;
            setPendingUnpinSwitch(null);
            keepFn?.();
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Pin className="size-4 text-amber-400" />
              <span>{pendingUnpinSwitch?.title ?? "Unpin current thread and switch?"}</span>
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              {pendingUnpinSwitch?.description ??
                (pinnedFollowThread
                  ? `"${pinnedFollowThread.title}" is currently pinned so it follows you across pages. Would you like to unpin it and switch to the new chat?`
                  : "Would you like to unpin the current thread and switch to the new chat?")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="cursor-pointer"
              onClick={() => {
                const keepFn = pendingUnpinSwitch?.onKeepPinned;
                setPendingUnpinSwitch(null);
                keepFn?.();
              }}
            >
              Keep Pinned
            </Button>
            <Button
              type="button"
              size="sm"
              className="cursor-pointer bg-amber-500 text-zinc-950 hover:bg-amber-400"
              onClick={() => {
                const req = pendingUnpinSwitch;
                const prev = pinnedFollowThread;
                setPendingUnpinSwitch(null);
                releaseContinuedThread();
                if (req) void req.onConfirm(prev);
              }}
            >
              Unpin & Switch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </RightPaneContext.Provider>
  );
}
