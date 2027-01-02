import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { Authenticated, AuthLoading, Unauthenticated, useMutation, useQuery } from "convex/react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { SignInButton } from "@/components/ui/signin.tsx";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet.tsx";
import BrandMark from "@/components/brand-mark.tsx";
import ConfettiBurst from "@/components/confetti-burst.tsx";
import { useMediaQuery } from "@/hooks/use-mobile.ts";
import WorkspaceSidebar from "./_components/workspace-sidebar.tsx";
import { getToken, isLocalToken } from "@/compat/store.ts";
import { useCampaignRoom } from "@/live/use-live.ts";
import NotConnectedBanner from "../live/not-connected-banner.tsx";
import WorkspaceRecoveryScreen from "./_components/workspace-recovery-screen.tsx";
import GuidedTourBar from "./_components/guided-tour-bar.tsx";
import {
  getTourStops,
  isMeetingTourRoute,
  TOUR_COMPLETION_MESSAGE,
} from "@/convex/lib/onboarding_script.ts";
import { toast } from "sonner";
import ResizableRightPane from "./_components/resizable-right-pane.tsx";
import WorkspaceOfficeChatPanel from "./_components/workspace-office-chat-panel.tsx";
import AgentUiCursorOverlay from "./_components/agent-ui-cursor-overlay.tsx";
import { RightPaneProvider } from "./_lib/right-pane-context.tsx";
import { useRightPane } from "./_lib/use-right-pane.ts";
import { WorkspaceEditorBridgeProvider } from "./_lib/workspace-editor-bridge.tsx";
import { LoungeMusicProvider } from "./_lib/lounge-music-context.tsx";
import {
  AgentCursorProvider,
  useOptionalAgentCursorActions,
} from "./_lib/agent-cursor-context.tsx";
import {
  consumeCachedStageSelection,
  installStageSelectionTracker,
} from "./_lib/stage-selection-tracker.ts";
import { WorkspaceSessionContext } from "./_lib/workspace-session-context.tsx";

function sanitizePlgDiagnosticUrl(raw: string | null): string | null {
  if (!raw) return null;
  let cleaned = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code >= 32 && code !== 127) cleaned += raw[i];
  }
  const trimmed = cleaned.trim().slice(0, 500);
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.includes("://")
      ? ""
      : `https://${trimmed}`;
  if (!withProtocol) return null;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname || !parsed.hostname.includes(".")) return null;
    return parsed.toString().slice(0, 500);
  } catch {
    return null;
  }
}

function parsePlgCloneTarget(
  raw: string | null,
): { kind: "form" | "booking"; slug: string } | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 120);
  const match = /^(form|booking):([a-z0-9][a-z0-9_-]{0,99})$/i.exec(trimmed);
  if (!match) return null;
  return {
    kind: match[1]!.toLowerCase() as "form" | "booking",
    slug: match[2]!,
  };
}

function WorkspaceShell() {
  const { workspaceId, agentId, roomId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isMobileOrTablet = useMediaQuery("(max-width: 1023px)");
  const rightPane = useRightPane();
  const cursorActions = useOptionalAgentCursorActions();
  const workspaces = useQuery(api.workspaces.listMine);
  const ensureGia = useMutation(api.agents.ensureGia);
  const heartbeat = useMutation(api.meeting.heartbeat);
  const endSupportView = useMutation(api.saas.admin.endSupportView);
  const ensuredWsRef = useRef<string | null>(null);
  const plgHandledRef = useRef<string | null>(null);
  const plgRedirectedWsRef = useRef<string | null>(null);
  const autoOnboardedRef = useRef<string | null>(null);
  const tourSeededRef = useRef<string | null>(null);
  const lastTourSeqRef = useRef<number | null>(null);
  const wasTourActiveRef = useRef<boolean>(false);
  const lastPointerSpotRef = useRef<string | null>(null);
  const celebrateTimersRef = useRef<{ start?: number; end?: number }>({});
  const [celebrateOnboarding, setCelebrateOnboarding] = useState(false);
  const inMyWorkspaces = Boolean(
    workspaceId && workspaces?.some((w) => w._id === workspaceId),
  );
  const supportAccess = useQuery(
    api.saas.admin.getSupportAccess,
    workspaceId && workspaces !== undefined && !inMyWorkspaces
      ? { workspaceId: workspaceId as Id<"workspaces"> }
      : "skip",
  );
  const hasAccess = inMyWorkspaces || Boolean(supportAccess);
  const workspace = useQuery(
    api.workspaces.get,
    workspaceId && hasAccess ? { workspaceId: workspaceId as Id<"workspaces"> } : "skip",
  );
  const isSuspended = Boolean(workspace?.suspendedAt);
  const isBlockedBySuspension = isSuspended && !supportAccess;
  const isActiveWorkspace = Boolean(workspace && !isSuspended);
  const onboardingState = useQuery(
    api.onboarding.getState,
    workspaceId && hasAccess && isActiveWorkspace
      ? { workspaceId: workspaceId as Id<"workspaces"> }
      : "skip",
  );
  const startInMeetingRoom = useMutation(api.onboarding.startInMeetingRoom);
  const startCompanyInterview = useMutation(api.onboarding.startCompanyInterview);
  const isMeetingRoom = location.pathname.endsWith("/meeting/live");
  const isLoungeRoom = location.pathname.endsWith("/lounge");
  const isGrowthApp =
    location.pathname.endsWith("/omni-growth") ||
    location.pathname.endsWith("/marketing") ||
    location.pathname.includes("/marketing/projects/") ||
    location.pathname.endsWith("/creative-social") ||
    location.pathname.endsWith("/sales-ops");
  useCampaignRoom(workspaceId);
  const isLiveRoute = location.pathname.includes("/live/") || location.pathname.endsWith("/live");
  const hasOwnRightPane = Boolean(agentId || roomId || isMeetingRoom || isLoungeRoom || isGrowthApp || isLiveRoute);
  const showGlobalAssistant = !hasOwnRightPane && Boolean(rightPane?.open);

  useEffect(() => {
    if (!workspaceId || !hasAccess || !isActiveWorkspace) return;
    const wsId = workspaceId as Id<"workspaces">;
    const beat = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void heartbeat({ workspaceId: wsId }).catch(() => {});
    };
    beat();
    const timer = window.setInterval(beat, 30_000);
    const onVis = () => {
      if (document.visibilityState === "visible") beat();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [workspaceId, hasAccess, isActiveWorkspace, heartbeat]);

  useEffect(() => {
    if (!workspaceId || !hasAccess || !isActiveWorkspace || ensuredWsRef.current === workspaceId) return;
    ensuredWsRef.current = workspaceId;
    void ensureGia({ workspaceId: workspaceId as Id<"workspaces"> }).catch(() => {
      ensuredWsRef.current = null;
    });
  }, [workspaceId, hasAccess, isActiveWorkspace, ensureGia]);

  useEffect(() => {
    if (!workspaceId || !hasAccess || !isActiveWorkspace) return;
    if (plgHandledRef.current === workspaceId) return;
    plgHandledRef.current = workspaceId;

    let rawDiagnostic: string | null;
    let rawClone: string | null;
    try {
      rawDiagnostic = window.localStorage.getItem("omni_plg_diagnostic");
      rawClone = window.localStorage.getItem("omni_plg_clone");
    } catch {
      return;
    }

    if (rawDiagnostic !== null) {
      try {
        window.localStorage.removeItem("omni_plg_diagnostic");
      } catch {
        // Ignore storage error.
      }
      const scanUrl = sanitizePlgDiagnosticUrl(rawDiagnostic);
      if (scanUrl) {
        plgRedirectedWsRef.current = workspaceId;
        navigate(
          `/w/${workspaceId}/settings?tab=defaults&setup=1&scanUrl=${encodeURIComponent(scanUrl)}`,
          { replace: true },
        );
        return;
      }
    }

    if (rawClone !== null) {
      try {
        window.localStorage.removeItem("omni_plg_clone");
      } catch {
        // Ignore storage error.
      }
      const cloneTarget = parsePlgCloneTarget(rawClone);
      if (cloneTarget) {
        plgRedirectedWsRef.current = workspaceId;
        const target =
          cloneTarget.kind === "form"
            ? `/w/${workspaceId}/marketing?tab=forms&clone=${encodeURIComponent(cloneTarget.slug)}`
            : `/w/${workspaceId}/sales-ops?tab=bookings&clone=${encodeURIComponent(cloneTarget.slug)}`;
        navigate(target, { replace: true });
      }
    }
  }, [workspaceId, hasAccess, isActiveWorkspace, navigate]);

  useEffect(() => {
    if (!workspaceId || !hasAccess || !isActiveWorkspace || !onboardingState?.shouldAutoStart) return;
    if (
      plgRedirectedWsRef.current === workspaceId ||
      location.search.includes("scanUrl=") ||
      location.search.includes("clone=")
    ) {
      return;
    }
    if (autoOnboardedRef.current === workspaceId) return;
    autoOnboardedRef.current = workspaceId;
    const wsId = workspaceId as Id<"workspaces">;
    // Admins start calmly on Home Overview with GIA's 4-question Company Interview in the right pane.
    if (onboardingState.isAdmin) {
      void startCompanyInterview({ workspaceId: wsId })
        .then((res) => {
          rightPane?.setOpen(true);
          if (res?.threadId) {
            rightPane?.setAreaThreadId?.(wsId, "overview", res.threadId);
            if (location.pathname === `/w/${wsId}` || location.pathname === `/w/${wsId}/`) {
              navigate(`/w/${wsId}?thread=${encodeURIComponent(res.threadId)}`, { replace: true });
            }
          }
        })
        .catch(() => {
          autoOnboardedRef.current = null;
        });
      return;
    }
    void startInMeetingRoom({ workspaceId: wsId })
      .then((res) => {
        rightPane?.setOpen(true);
        const target = res?.threadId
          ? `/w/${wsId}/meeting/live?thread=${encodeURIComponent(res.threadId)}&welcome=1`
          : `/w/${wsId}/meeting/live?welcome=1`;
        if (!location.pathname.endsWith("/meeting/live") || (res?.threadId && !location.search.includes(res.threadId))) {
          navigate(target, { replace: true });
        } else if (!location.search.includes("welcome=1")) {
          navigate(target, { replace: true });
        }
      })
      .catch(() => {
        autoOnboardedRef.current = null;
      });
  }, [
    workspaceId,
    hasAccess,
    isActiveWorkspace,
    onboardingState?.shouldAutoStart,
    onboardingState?.isAdmin,
    startCompanyInterview,
    startInMeetingRoom,
    navigate,
    rightPane,
    location.pathname,
    location.search,
  ]);

  useEffect(() => {
    const timers = celebrateTimersRef.current;
    return () => {
      if (timers.start !== undefined) window.clearTimeout(timers.start);
      if (timers.end !== undefined) window.clearTimeout(timers.end);
    };
  }, []);

  useEffect(() => {
    if (!workspaceId || !hasAccess || !isActiveWorkspace || onboardingState === undefined) return;
    const seq = onboardingState.tourNavSeq ?? null;
    if (tourSeededRef.current !== workspaceId) {
      tourSeededRef.current = workspaceId;
      lastTourSeqRef.current = seq;
      wasTourActiveRef.current = Boolean(onboardingState.tourActive);
      return;
    }
    const becameFinished = wasTourActiveRef.current && !onboardingState.tourActive;
    wasTourActiveRef.current = Boolean(onboardingState.tourActive);
    if (seq !== null && seq !== lastTourSeqRef.current) {
      lastTourSeqRef.current = seq;
      if (onboardingState.tourActive) {
        rightPane?.setOpen(true);
        const stops = getTourStops(onboardingState.tourVariant === "admin");
        const stop =
          onboardingState.tourStopIndex !== undefined
            ? stops[onboardingState.tourStopIndex]
            : undefined;
        if (
          onboardingState.tourStopIndex === 0 &&
          (stop?.key === "company_defaults" ||
            (onboardingState.tourRoute ?? "").startsWith("/settings"))
        ) {
          if (celebrateTimersRef.current.start !== undefined) {
            window.clearTimeout(celebrateTimersRef.current.start);
          }
          if (celebrateTimersRef.current.end !== undefined) {
            window.clearTimeout(celebrateTimersRef.current.end);
          }
          celebrateTimersRef.current.start = window.setTimeout(() => {
            setCelebrateOnboarding(true);
            celebrateTimersRef.current.end = window.setTimeout(() => {
              setCelebrateOnboarding(false);
            }, 4400);
          }, 0);
        }
      } else if (becameFinished) {
        toast.success(TOUR_COMPLETION_MESSAGE, { duration: 7000 });
      }
      const baseRoute = onboardingState.tourRoute ?? "";
      const tourThreadId = onboardingState.tourActive ? onboardingState.tourThreadId : undefined;
      const target = tourThreadId
        ? `/w/${workspaceId}${baseRoute}${baseRoute.includes("?") ? "&" : "?"}thread=${encodeURIComponent(tourThreadId)}`
        : `/w/${workspaceId}${baseRoute}`;
      navigate(target);
    }
  }, [
    workspaceId,
    hasAccess,
    isActiveWorkspace,
    onboardingState,
    onboardingState?.tourNavSeq,
    onboardingState?.tourRoute,
    onboardingState?.tourThreadId,
    rightPane,
    navigate,
  ]);

  const pointerTargetSpec = useMemo(() => {
    if (!isActiveWorkspace || !hasAccess || !onboardingState?.tourActive) return null;
    const stops = getTourStops(onboardingState.tourVariant === "admin");
    const idx = onboardingState.tourStopIndex ?? 0;
    const stop = stops[idx];
    if (!stop) return null;
    if (stop.key === "sales_ops" && location.pathname.endsWith("/sales-ops")) {
      return {
        spotKey: `${stop.key}:${onboardingState.tourNavSeq ?? idx}`,
        textMatch: "Pipeline",
        thought: "Track leads and deals across your stages in Pipeline.",
        allowRightPane: false,
      };
    }
    if (stop.key === "marketing" && location.pathname.endsWith("/marketing")) {
      return {
        spotKey: `${stop.key}:${onboardingState.tourNavSeq ?? idx}`,
        textMatch: "Campaigns",
        thought: "Build 4-step marketing funnels with GIA in Campaigns.",
        allowRightPane: false,
      };
    }
    if (stop.key === "creative_social" && location.pathname.endsWith("/creative-social")) {
      return {
        spotKey: `${stop.key}:${onboardingState.tourNavSeq ?? idx}`,
        textMatch: "Media Studio",
        thought: "Design brand-matched posts and carousels in Media Studio.",
        allowRightPane: false,
      };
    }
    if (stop.key === "agents_roster" && location.pathname.endsWith("/agents")) {
      return {
        spotKey: `${stop.key}:${onboardingState.tourNavSeq ?? idx}`,
        textMatch: "Hire New Agent",
        thought: "Click Hire New Agent to add an AI specialist anytime.",
        allowRightPane: false,
      };
    }
    if (stop.key === "company_brain" && location.pathname.endsWith("/knowledge")) {
      return {
        spotKey: `${stop.key}:${onboardingState.tourNavSeq ?? idx}`,
        textMatch: "Rules & Brand Voice",
        thought: "Set your brand voice and approval rules here.",
        allowRightPane: false,
      };
    }
    if (stop.key === "company_defaults" && location.pathname.endsWith("/settings")) {
      return {
        spotKey: `${stop.key}:${onboardingState.tourNavSeq ?? idx}`,
        textMatch: "Scan Website / Upload Docs",
        thought: "Refresh your company info from your website or brochures anytime.",
        allowRightPane: false,
      };
    }
    if (
      stop.key === "business_overview" &&
      (location.pathname === `/w/${workspaceId}` || location.pathname === `/w/${workspaceId}/`)
    ) {
      return {
        spotKey: `${stop.key}:${onboardingState.tourNavSeq ?? idx}`,
        textMatch: "Open Sales & Ops",
        thought: "Jump straight into Sales & Operations from your daily home screen.",
        allowRightPane: false,
      };
    }
    if (stop.key === "meeting_invite" && location.pathname.endsWith("/meeting/live")) {
      return {
        spotKey: `${stop.key}:${onboardingState.tourNavSeq ?? idx}`,
        selector: "[data-onboarding-invite]",
        textMatch: "Invite",
        thought: "Click + Invite to add AI specialists or real teammates!",
        allowRightPane: true,
      };
    }
    if (stop.key === "meeting_present" && location.pathname.endsWith("/meeting/live")) {
      return {
        spotKey: `${stop.key}:${onboardingState.tourNavSeq ?? idx}`,
        textMatch: "Present",
        thought: "Click Present to go full-screen — press Esc to exit!",
        allowRightPane: false,
      };
    }
    return null;
  }, [
    workspaceId,
    isActiveWorkspace,
    hasAccess,
    onboardingState?.tourActive,
    onboardingState?.tourVariant,
    onboardingState?.tourStopIndex,
    onboardingState?.tourNavSeq,
    location.pathname,
  ]);

  useEffect(() => {
    if (!pointerTargetSpec || !cursorActions) return;
    if (lastPointerSpotRef.current === pointerTargetSpec.spotKey) return;
    let cancelled = false;
    let startedSession = false;
    let pollTimer = 0;
    let finishTimer = 0;
    let attempts = 0;

    const hasDomTarget = () => {
      if (typeof document === "undefined") return false;
      if (pointerTargetSpec.selector && document.querySelector(pointerTargetSpec.selector)) {
        return true;
      }
      const wanted = pointerTargetSpec.textMatch.toLowerCase();
      const scope = pointerTargetSpec.allowRightPane
        ? document
        : (document.getElementById("workspace-main-stage") ?? document);
      const buttons = Array.from(scope.querySelectorAll('button, [role="tab"], a'));
      return buttons.some((el) => {
        if (!pointerTargetSpec.allowRightPane && el.closest("[data-right-pane]")) return false;
        if (el.closest('[aria-hidden="true"]')) return false;
        return (el.textContent ?? "").trim().toLowerCase().includes(wanted);
      });
    };

    const run = async () => {
      if (cancelled) return;
      if (!hasDomTarget() && attempts < 14) {
        attempts += 1;
        pollTimer = window.setTimeout(() => void run(), 160);
        return;
      }
      if (!hasDomTarget() || cancelled) return;
      lastPointerSpotRef.current = pointerTargetSpec.spotKey;
      startedSession = true;
      cursorActions.beginActSession("GIA", pointerTargetSpec.thought);
      await cursorActions.focusStageTarget({
        selector: pointerTargetSpec.selector,
        textMatch: pointerTargetSpec.textMatch,
        thought: pointerTargetSpec.thought,
        pulseClick: false,
        allowRightPane: pointerTargetSpec.allowRightPane,
      });
      if (!cancelled) {
        finishTimer = window.setTimeout(() => {
          if (!cancelled) {
            cursorActions.finishActSession();
            startedSession = false;
          }
        }, 1800);
      }
    };

    pollTimer = window.setTimeout(() => void run(), 380);
    return () => {
      cancelled = true;
      window.clearTimeout(pollTimer);
      window.clearTimeout(finishTimer);
      if (startedSession) {
        cursorActions.finishActSession();
      }
    };
  }, [pointerTargetSpec, cursorActions]);

  useEffect(() => {
    return installStageSelectionTracker();
  }, []);

  useEffect(() => {
    consumeCachedStageSelection();
  }, [location.pathname]);

  const sessionValue = useMemo(
    () => ({ workspace, workspaces, supportAccess }),
    [workspace, workspaces, supportAccess],
  );

  const onboardingStops = useMemo(
    () => getTourStops(onboardingState?.tourVariant === "admin"),
    [onboardingState?.tourVariant],
  );
  const currentTourStop = useMemo(() => {
    if (!onboardingState?.tourActive) return undefined;
    const idx = Math.max(
      0,
      Math.min(onboardingStops.length - 1, onboardingState.tourStopIndex ?? 0),
    );
    return onboardingStops[idx];
  }, [onboardingState?.tourActive, onboardingState?.tourStopIndex, onboardingStops]);

  const isOffRoute = useMemo(() => {
    if (!workspaceId || !currentTourStop) return false;
    const prefix = `/w/${workspaceId}`;
    const rawPath = location.pathname.startsWith(prefix)
      ? location.pathname.slice(prefix.length)
      : location.pathname;
    const currentPath = rawPath === "/" ? "" : rawPath.replace(/\/+$/, "");
    const currentParams = new URLSearchParams(location.search);

    const matchesRoute = (targetRoute: string): boolean => {
      const [rawTargetPath = "", rawTargetQuery = ""] = targetRoute.split("?");
      const targetPath = rawTargetPath === "/" ? "" : rawTargetPath.replace(/\/+$/, "");

      const pathMatches = isMeetingTourRoute(targetPath)
        ? isMeetingTourRoute(currentPath)
        : currentPath === targetPath;
      if (!pathMatches) return false;

      const targetTab = new URLSearchParams(rawTargetQuery).get("tab")?.trim();
      if (!targetTab) return true;

      const rawCurrentTab = currentParams.get("tab")?.trim();
      const effectiveCurrentTab =
        rawCurrentTab ||
        (currentPath === "/settings"
          ? "defaults"
          : currentPath === "/knowledge"
            ? "docs"
            : currentPath === "/marketing"
              ? "overview"
              : currentPath === "/creative-social"
                ? "landing"
                : currentPath === "/sales-ops"
                  ? "overview"
                  : "");
      return effectiveCurrentTab === targetTab;
    };

    if (matchesRoute(currentTourStop.route)) return false;
    if (
      currentTourStop.targetBillingRoute &&
      matchesRoute(currentTourStop.targetBillingRoute)
    ) {
      return false;
    }
    return true;
  }, [workspaceId, currentTourStop, location.pathname, location.search]);

  const handleReturnToStep = useMemo(() => {
    if (!workspaceId || !currentTourStop || !isOffRoute) return undefined;
    return () => {
      const baseRoute = currentTourStop.route;
      const isMeetingStop = isMeetingTourRoute(baseRoute);
      const tourThreadId = isMeetingStop
        ? (onboardingState?.meetingTourThreadId ?? onboardingState?.tourThreadId)
        : onboardingState?.tourThreadId;
      const routePath = isMeetingStop ? "/meeting/live" : baseRoute;
      const target = tourThreadId
        ? `/w/${workspaceId}${routePath}${routePath.includes("?") ? "&" : "?"}thread=${encodeURIComponent(tourThreadId)}`
        : `/w/${workspaceId}${routePath}`;
      rightPane?.setOpen(true);
      if (!isMeetingStop && tourThreadId) {
        rightPane?.setContinuousThreadId(
          workspaceId as Id<"workspaces">,
          tourThreadId as Id<"projectThreads">,
        );
      }
      navigate(target);
      if (isMeetingStop) {
        window.dispatchEvent(new CustomEvent("omni:ensure-meeting-canvas"));
      }
    };
  }, [
    workspaceId,
    currentTourStop,
    isOffRoute,
    onboardingState?.meetingTourThreadId,
    onboardingState?.tourThreadId,
    rightPane,
    navigate,
  ]);

  if (
    workspaces === undefined ||
    (workspaceId && !inMyWorkspaces && supportAccess === undefined) ||
    (workspaceId && hasAccess && workspace === undefined)
  ) {
    return (
      <div className="flex h-screen">
        <Skeleton className="hidden h-full w-64 rounded-none md:block" />
        <div className="flex-1 space-y-4 p-8">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    );
  }

  if (!hasAccess || !workspace || (workspace.deletedAt && !supportAccess)) {
    return <Navigate to="/" replace />;
  }

  if (isBlockedBySuspension && workspaceId) {
    return <WorkspaceRecoveryScreen workspaceId={workspaceId as Id<"workspaces">} />;
  }

  const graceEndsLabel = workspace.graceEndsAt
    ? new Date(workspace.graceEndsAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : null;
  const retainedUntilLabel = workspace.dataRetainedUntil
    ? new Date(workspace.dataRetainedUntil).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : null;

  return (
    <WorkspaceSessionContext.Provider value={sessionValue}>
    <ConfettiBurst active={celebrateOnboarding} />
    <SidebarProvider className="h-svh overflow-hidden">
      <WorkspaceSidebar />
      <SidebarInset className="min-w-0 overflow-hidden">
        {supportAccess && workspaceId && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-800 dark:text-amber-200">
            <span>
              Viewing business as <strong>Owner</strong> (Super Admin session · full audit log active)
            </span>
            <button
              type="button"
              onClick={() => {
                void endSupportView({ workspaceId: workspaceId as Id<"workspaces"> }).catch(() => {});
                navigate("/admin");
              }}
              className="cursor-pointer rounded border border-amber-400/40 bg-amber-500/20 px-2.5 py-0.5 font-medium hover:bg-amber-500/30"
            >
              Back to Admin
            </button>
          </div>
        )}
        {supportAccess && isSuspended && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-xs text-rose-800 dark:text-rose-200">
            <span className="flex items-center gap-2">
              <ShieldAlert className="size-3.5 shrink-0" />
              <span>
                <strong>Suspended Workspace</strong>
                {workspace.suspendedReason ? ` · ${workspace.suspendedReason}` : ""}
              </span>
            </span>
            {retainedUntilLabel && (
              <span className="font-medium">Data retained until {retainedUntilLabel}</span>
            )}
          </div>
        )}
        {!isSuspended && onboardingState?.tourActive && workspaceId && (
          <GuidedTourBar
            workspaceId={workspaceId as Id<"workspaces">}
            stopIndex={onboardingState.tourStopIndex ?? 0}
            tourVariant={onboardingState.tourVariant}
            isOffRoute={isOffRoute}
            onReturnToStep={handleReturnToStep}
          />
        )}
        {!isSuspended && workspace.subscriptionStatus === "past_due" && workspaceId && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-900 dark:text-amber-200">
            <span className="flex items-center gap-2">
              <AlertTriangle className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Subscription payment overdue.</strong>{" "}
                {graceEndsLabel
                  ? `Grace period ends on ${graceEndsLabel} — renew before then to avoid pausing your workspace.`
                  : "Renew your plan soon to avoid pausing your workspace."}
              </span>
            </span>
            <Link
              to={`/w/${workspaceId}/settings?tab=billing`}
              className="shrink-0 rounded border border-amber-500/40 bg-amber-500/20 px-2.5 py-1 font-medium transition hover:bg-amber-500/30"
            >
              Renew in Billing
            </Link>
          </div>
        )}
        {isLocalToken(getToken()) && <NotConnectedBanner />}
        <div className="flex min-h-0 flex-1">
          <div id="workspace-main-stage" className="min-w-0 flex-1 overflow-hidden">
            <Outlet />
          </div>
          {!hasOwnRightPane && !isMobileOrTablet && showGlobalAssistant && (
            <ResizableRightPane ariaLabel="Workspace Co-Pilot">
              <WorkspaceOfficeChatPanel />
            </ResizableRightPane>
          )}
        </div>
        {!hasOwnRightPane && isMobileOrTablet && rightPane && (
          <Sheet open={rightPane.open} onOpenChange={rightPane.setOpen}>
            <SheetContent data-right-pane side="right" className="w-full gap-0 p-0 sm:max-w-md">
              <SheetTitle className="sr-only">Workspace Co-Pilot</SheetTitle>
              <SheetDescription className="sr-only">
                Collaborate with GIA and your invited agents across the workspace.
              </SheetDescription>
              <WorkspaceOfficeChatPanel />
            </SheetContent>
          </Sheet>
        )}
      </SidebarInset>
    </SidebarProvider>
    </WorkspaceSessionContext.Provider>
  );
}

export default function WorkspaceLayout() {
  return (
    <>
      <AuthLoading>
        <div className="flex h-screen">
          <Skeleton className="hidden h-full w-64 rounded-none md:block" />
          <div className="flex-1 space-y-4 p-8">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-40 w-full" />
          </div>
        </div>
      </AuthLoading>
      <Unauthenticated>
        <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-6 text-center">
          <BrandMark />
          <p className="text-muted-foreground">
            Sign in to open your workspace.
          </p>
          <div className="flex flex-col items-center gap-3">
            <SignInButton />
          </div>
        </div>
      </Unauthenticated>
      <Authenticated>
        <RightPaneProvider>
          <WorkspaceEditorBridgeProvider>
            <LoungeMusicProvider>
              <AgentCursorProvider>
                <WorkspaceShell />
                <AgentUiCursorOverlay />
              </AgentCursorProvider>
            </LoungeMusicProvider>
          </WorkspaceEditorBridgeProvider>
        </RightPaneProvider>
      </Authenticated>
    </>
  );
}
