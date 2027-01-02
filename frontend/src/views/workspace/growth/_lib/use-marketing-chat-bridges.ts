import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { Location, NavigateFunction, SetURLSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { GROWTH_STAGE_MAP } from "@/convex/lib/growth_checklist.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import type { RightPaneValue } from "../../_lib/use-right-pane.ts";
import type {
  StrategyScanDefaults,
  StrategyScanInput,
} from "../_components/strategy-room-tab.tsx";
import type {
  GrowthPageContext,
  GrowthSectionMode,
  GrowthTab,
} from "./growth-tabs.ts";

export function useFoundationsChatBridge({
  wsId,
  sectionMode,
  activeTab,
  searchParams,
  setSearchParams,
  isMobileOrTablet,
  rightPane,
  onOpenMobileChat,
  onBumpFocusComposer,
}: {
  wsId: Id<"workspaces">;
  sectionMode: GrowthSectionMode;
  activeTab: GrowthTab;
  searchParams: URLSearchParams;
  setSearchParams: SetURLSearchParams;
  isMobileOrTablet: boolean;
  rightPane: RightPaneValue | null;
  onOpenMobileChat: () => void;
  onBumpFocusComposer: () => void;
}) {
  const ensureMarketingProjects = useMutation(api.marketing.ensureMarketingProjects);
  const ensureFoundationDoc = useMutation(api.foundations.ensureFoundationDoc);
  const focusFoundationInChat = useMutation(api.foundations.focusFoundationInChat);
  const focusStrategyRoomInChat = useMutation(
    api.strategy_report.focusStrategyRoomInChat,
  );
  const startReportScan = useMutation(api.strategy_report.startReportScan);

  const ensuredFoundationsRef = useRef<string | null>(null);

  useEffect(() => {
    if (sectionMode !== "marketing" || !wsId || ensuredFoundationsRef.current === wsId) {
      return;
    }
    ensuredFoundationsRef.current = wsId;
    void ensureMarketingProjects({ workspaceId: wsId }).catch(() => {
      ensuredFoundationsRef.current = null;
    });
  }, [sectionMode, wsId, ensureMarketingProjects]);

  const isFoundationsActive = sectionMode === "marketing" && activeTab === "foundations";
  const isPlaybookView = isFoundationsActive && searchParams.get("view") === "playbook";
  const isStrategyRoomActive = isFoundationsActive && !isPlaybookView;
  const activeStrategySessionId = isStrategyRoomActive
    ? searchParams.get("session")
    : null;
  const isBriefsActive = sectionMode === "marketing" && activeTab === "briefs";
  const rawFoundationDocParam = isPlaybookView ? searchParams.get("doc") : null;

  const selectedFoundationStageId = useMemo(() => {
    if (!rawFoundationDocParam) return null;
    const stage = GROWTH_STAGE_MAP.get(rawFoundationDocParam);
    return stage && stage.scopes.includes("evergreen") ? stage.id : null;
  }, [rawFoundationDocParam]);

  const selectedFoundationStageTitle = selectedFoundationStageId
    ? (GROWTH_STAGE_MAP.get(selectedFoundationStageId)?.title ?? null)
    : null;

  const marketingProjects = useQuery(
    api.marketing.listMarketingProjects,
    isFoundationsActive && wsId ? { workspaceId: wsId } : "skip",
  );
  const strategyReportData = useQuery(
    api.strategy_report.getReport,
    isStrategyRoomActive && wsId ? { workspaceId: wsId } : "skip",
  );
  const strategyVaultDocs = useQuery(
    api.knowledge.listDocs,
    isStrategyRoomActive && wsId ? { workspaceId: wsId } : "skip",
  );
  const myStrategyMembership = useQuery(
    api.members.getMyMembership,
    (isStrategyRoomActive || isBriefsActive) && wsId ? { workspaceId: wsId } : "skip",
  );
  const foundationsRoomId = isFoundationsActive
    ? (marketingProjects?.evergreen?._id ?? null)
    : null;
  const foundationsCanvasItems = useQuery(
    api.projects.listCanvasItems,
    isPlaybookView && foundationsRoomId ? { roomId: foundationsRoomId } : "skip",
  );

  const [foundationsChatState, setFoundationsChatState] = useState<{
    key: string;
    roomId: Id<"rooms">;
    threadId: Id<"projectThreads">;
  } | null>(null);
  const [activeFoundationCanvasId, setActiveFoundationCanvasId] = useState<
    Id<"projectCanvasItems"> | undefined
  >(undefined);
  const [queuedFoundationPrompt, setQueuedFoundationPrompt] = useState<{
    id: string;
    text: string;
    autoSend?: boolean;
    hiddenFromFeed?: boolean;
  } | null>(null);
  const lastFocusedFoundationKeyRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const effectiveFoundationsRoomId = foundationsChatState?.roomId ?? foundationsRoomId;
  const foundationsRoom = useQuery(
    api.rooms.get,
    isFoundationsActive && effectiveFoundationsRoomId
      ? { roomId: effectiveFoundationsRoomId }
      : "skip",
  );

  const foundationsFocusKey =
    isFoundationsActive && wsId
      ? isPlaybookView
        ? `${wsId}:playbook:${selectedFoundationStageId ?? "home"}`
        : `${wsId}:strategy:report`
      : null;

  useEffect(() => {
    if (!foundationsFocusKey) {
      lastFocusedFoundationKeyRef.current = null;
      return;
    }
    if (!wsId || !foundationsRoomId) return;
    if (lastFocusedFoundationKeyRef.current === foundationsFocusKey) return;
    lastFocusedFoundationKeyRef.current = foundationsFocusKey;
    const focusPromise = isPlaybookView
      ? focusFoundationInChat({
          workspaceId: wsId,
          stageId: selectedFoundationStageId,
        })
      : focusStrategyRoomInChat({ workspaceId: wsId }).then((res) => ({
          roomId: res.roomId,
          threadId: res.threadId,
          canvasItemId: null,
        }));
    void focusPromise
      .then((res) => {
        // Check mount + active key instead of a per-run cancelled flag so Strict Mode
        // double-invocation and unrelated dep changes do not drop the response.
        if (!mountedRef.current || lastFocusedFoundationKeyRef.current !== foundationsFocusKey) {
          return;
        }
        setFoundationsChatState({
          key: foundationsFocusKey,
          roomId: res.roomId,
          threadId: res.threadId,
        });
        if (res.canvasItemId) {
          setActiveFoundationCanvasId(res.canvasItemId);
        } else if (!isPlaybookView) {
          setActiveFoundationCanvasId(undefined);
        }
      })
      .catch(() => {
        if (lastFocusedFoundationKeyRef.current === foundationsFocusKey) {
          lastFocusedFoundationKeyRef.current = null;
        }
      });
  }, [
    foundationsFocusKey,
    wsId,
    foundationsRoomId,
    isPlaybookView,
    selectedFoundationStageId,
    focusFoundationInChat,
    focusStrategyRoomInChat,
  ]);

  const handleOpenFullPlaybook = useCallback(() => {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set("tab", "foundations");
        params.set("view", "playbook");
        params.delete("doc");
        params.delete("session");
        return params;
      },
      { replace: false },
    );
  }, [setSearchParams]);

  const handleBackToStrategyRoom = useCallback(() => {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set("tab", "foundations");
        params.delete("view");
        params.delete("doc");
        params.delete("session");
        params.delete("brief");
        return params;
      },
      { replace: false },
    );
  }, [setSearchParams]);

  const handleAskStrategyAssistant = useCallback(
    (prompt: string, opts?: { hiddenFromFeed?: boolean }) => {
      if (isMobileOrTablet) {
        onOpenMobileChat();
      } else {
        rightPane?.setOpen(true);
      }
      setQueuedFoundationPrompt({
        id: `strategy-${Date.now()}`,
        text: prompt,
        autoSend: true,
        ...(opts?.hiddenFromFeed ? { hiddenFromFeed: true } : {}),
      });
      onBumpFocusComposer();
    },
    [isMobileOrTablet, onOpenMobileChat, rightPane, onBumpFocusComposer],
  );

  const handleSelectFoundationStage = useCallback(
    (stageId: string | null) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "foundations");
          params.set("view", "playbook");
          if (stageId) {
            params.set("doc", stageId);
          } else {
            params.delete("doc");
          }
          return params;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleAskGrowthAssistant = useCallback(
    async (
      stageId: string,
      shortPrompt: string,
      opts?: { hiddenFromFeed?: boolean },
    ) => {
      if (!wsId) return;
      handleSelectFoundationStage(stageId);
      const focusKey = `${wsId}:playbook:${stageId}`;
      lastFocusedFoundationKeyRef.current = focusKey;
      try {
        const ensured = await ensureFoundationDoc({ workspaceId: wsId, stageId });
        const focused = await focusFoundationInChat({ workspaceId: wsId, stageId });
        setFoundationsChatState({
          key: focusKey,
          roomId: focused.roomId,
          threadId: focused.threadId,
        });
        setActiveFoundationCanvasId(focused.canvasItemId ?? ensured.canvasItemId);
        if (isMobileOrTablet) {
          onOpenMobileChat();
        } else {
          rightPane?.setOpen(true);
        }
        setQueuedFoundationPrompt({
          id: `fdn-${stageId}-${Date.now()}`,
          text: shortPrompt,
          autoSend: true,
          ...(opts?.hiddenFromFeed ? { hiddenFromFeed: true } : {}),
        });
        onBumpFocusComposer();
      } catch (error) {
        lastFocusedFoundationKeyRef.current = null;
        toast.error(
          getErrorMessage(error, "Could not start GIA for this Foundation"),
        );
      }
    },
    [
      wsId,
      handleSelectFoundationStage,
      ensureFoundationDoc,
      focusFoundationInChat,
      isMobileOrTablet,
      onOpenMobileChat,
      rightPane,
      onBumpFocusComposer,
    ],
  );

  const handleStartStrategyScan = useCallback(
    async (input: StrategyScanInput) => {
      if (!wsId) return;
      const transientDocs = (input.uploadedFiles ?? []).map((item) => ({
        title: item.title,
        text: item.text,
      }));

      await startReportScan({
        workspaceId: wsId,
        websiteUrl: input.websiteUrl,
        socialHandle: input.socialHandle,
        quickAnswers: input.quickAnswers,
        selectedVaultDocIds: (input.selectedVaultDocIds ?? []) as Id<"knowledgeDocs">[],
        uploadedDocs: transientDocs,
        ...(input.refreshLocked ? { refreshLocked: true } : {}),
      });
    },
    [wsId, startReportScan],
  );

  const handleSelectFoundationsThread = useCallback(
    (nextId: Id<"projectThreads"> | undefined) => {
      if (!nextId || !foundationsRoom) return;
      setFoundationsChatState((prev) =>
        prev
          ? { ...prev, threadId: nextId }
          : {
              key: foundationsFocusKey ?? `${wsId}:home`,
              roomId: foundationsRoom._id,
              threadId: nextId,
            },
      );
    },
    [foundationsRoom, foundationsFocusKey, wsId],
  );

  const clearQueuedFoundationPrompt = useCallback(() => {
    setQueuedFoundationPrompt(null);
  }, []);

  const strategyScanDefaults = useMemo<StrategyScanDefaults | null>(() => {
    const rep = strategyReportData?.report;
    if (!rep) return null;
    return {
      sourceWebsiteUrl: rep.sourceWebsiteUrl,
      sourceSocialHandle: rep.sourceSocialHandle,
      quickAnswers: rep.quickAnswers,
      sourceVaultDocIds: rep.sourceVaultDocIds as string[] | undefined,
      status: rep.status,
      scanProgressLabel: rep.scanProgressLabel,
      lastScanError: rep.lastScanError,
      reportUpdatedAt: rep.reportUpdatedAt,
    };
  }, [strategyReportData?.report]);

  const foundationsPageContext = useMemo<GrowthPageContext>(() => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (!isPlaybookView) {
      if (activeStrategySessionId) {
        return {
          title: "Strategy Room · Strategy Plan",
          url,
          text: `Currently viewing an open Marketing -> Strategy Room plan (sessionId: ${activeStrategySessionId}). Use save_session_card to draft or refine individual cards directly in this plan, or create_strategy_canvas to build a new custom strategy plan.`,
        };
      }
      return {
        title: "Strategy Room · Research · Planning · Reporting (15-min Quick Setup)",
        url,
        text: "Currently viewing Marketing -> Strategy Room · Research · Planning · Reporting (15-min Quick Setup). Includes Research, Planning, Reporting, scheduled reviews, recent plans, and Custom Strategy Plan Builder. Use create_strategy_canvas whenever the user asks to design a tailored strategy plan.",
      };
    }
    const stage = selectedFoundationStageId
      ? GROWTH_STAGE_MAP.get(selectedFoundationStageId)
      : null;
    if (!stage) {
      return {
        title: "Brand Memory",
        url,
        text: "Currently viewing Marketing -> Strategy Room -> Brand Memory.",
      };
    }
    return {
      title: `Brand Memory · ${stage.title}`,
      url,
      text: `Currently viewing Marketing -> Brand Memory -> ${stage.title} (${stage.id}).`,
    };
  }, [isPlaybookView, activeStrategySessionId, selectedFoundationStageId]);

  return {
    isFoundationsActive,
    isPlaybookView,
    selectedFoundationStageId,
    selectedFoundationStageTitle,
    marketingProjects,
    strategyScanDefaults,
    strategyVaultDocs,
    myStrategyMembership,
    foundationsCanvasItems,
    foundationsRoom,
    foundationsChatState,
    activeFoundationCanvasId,
    setActiveFoundationCanvasId,
    queuedFoundationPrompt,
    clearQueuedFoundationPrompt,
    foundationsPageContext,
    handleOpenFullPlaybook,
    handleBackToStrategyRoom,
    handleAskStrategyAssistant,
    handleSelectFoundationStage,
    handleAskGrowthAssistant,
    handleStartStrategyScan,
    handleSelectFoundationsThread,
  };
}

export function useCampaignsChatBridge({
  wsId,
  sectionMode,
  activeTab,
  appRoomId,
  searchParams,
  setSearchParams,
  location,
  navigate,
  isMobileOrTablet,
  rightPane,
  onOpenMobileChat,
  onBumpFocusComposer,
}: {
  wsId: Id<"workspaces">;
  sectionMode: GrowthSectionMode;
  activeTab: GrowthTab;
  appRoomId: Id<"rooms"> | null;
  searchParams: URLSearchParams;
  setSearchParams: SetURLSearchParams;
  location: Location;
  navigate: NavigateFunction;
  isMobileOrTablet: boolean;
  rightPane: RightPaneValue | null;
  onOpenMobileChat: () => void;
  onBumpFocusComposer: () => void;
}) {
  const focusCampaignInChat = useMutation(api.marketing.focusCampaignInChat);

  const isCampaignsActive = sectionMode === "marketing" && activeTab === "campaigns";
  const selectedCampaignRoomId = isCampaignsActive
    ? ((searchParams.get("campaign") as Id<"rooms"> | null) ?? null)
    : null;
  const selectedCampaignCanvasId = isCampaignsActive
    ? ((searchParams.get("canvas") as Id<"projectCanvasItems"> | null) ?? null)
    : null;

  const [campaignsChatState, setCampaignsChatState] = useState<{
    key: string;
    roomId: Id<"rooms">;
    threadId: Id<"projectThreads">;
  } | null>(null);
  const [queuedCampaignPrompt, setQueuedCampaignPrompt] = useState<{
    id: string;
    text: string;
    autoSend?: boolean;
    waitForCanvasItemId?: Id<"projectCanvasItems">;
  } | null>(null);
  const lastFocusedCampaignKeyRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const selectedCampaignRoom = useQuery(
    api.rooms.get,
    isCampaignsActive && selectedCampaignRoomId
      ? { roomId: selectedCampaignRoomId }
      : "skip",
  );
  const selectedCampaignCanvasItems = useQuery(
    api.projects.listCanvasItems,
    isCampaignsActive && selectedCampaignRoomId
      ? { roomId: selectedCampaignRoomId }
      : "skip",
  );
  const activeCampaignDocTitle = useMemo(() => {
    if (!selectedCampaignCanvasId || !selectedCampaignCanvasItems) return undefined;
    return selectedCampaignCanvasItems.find((i) => i._id === selectedCampaignCanvasId)?.title;
  }, [selectedCampaignCanvasId, selectedCampaignCanvasItems]);

  const campaignsFocusKey =
    isCampaignsActive && wsId ? `${wsId}:${selectedCampaignRoomId ?? "home"}` : null;
  const activeCampaignsChatState =
    campaignsFocusKey && campaignsChatState?.key === campaignsFocusKey
      ? campaignsChatState
      : null;

  const effectiveCampaignsChatRoomId =
    activeCampaignsChatState?.roomId ?? (selectedCampaignRoomId || appRoomId);
  const campaignsChatRoom = useQuery(
    api.rooms.get,
    isCampaignsActive && effectiveCampaignsChatRoomId
      ? { roomId: effectiveCampaignsChatRoomId }
      : "skip",
  );

  const navCampaignAutoPlan = (
    location.state as { autoPlanCampaign?: { roomId?: string; prompt?: string } } | null
  )?.autoPlanCampaign;
  const handledAutoPlanRef = useRef<string | null>(null);

  useEffect(() => {
    if (!campaignsFocusKey) {
      lastFocusedCampaignKeyRef.current = null;
      return;
    }
    if (!wsId) return;
    if (lastFocusedCampaignKeyRef.current === campaignsFocusKey) return;
    lastFocusedCampaignKeyRef.current = campaignsFocusKey;
    void focusCampaignInChat({
      workspaceId: wsId,
      roomId: selectedCampaignRoomId,
      ...(activeCampaignDocTitle ? { deliverableTitle: activeCampaignDocTitle } : {}),
    })
      .then((res) => {
        // Check mount + active key instead of a per-run cancelled flag so Strict Mode
        // double-invocation and dep changes like rightPane do not drop the response.
        if (!mountedRef.current || lastFocusedCampaignKeyRef.current !== campaignsFocusKey) {
          return;
        }
        setCampaignsChatState({
          key: campaignsFocusKey,
          roomId: res.roomId,
          threadId: res.threadId,
        });
        if (
          selectedCampaignRoomId &&
          navCampaignAutoPlan?.prompt &&
          navCampaignAutoPlan.roomId === selectedCampaignRoomId
        ) {
          const autoKey = `${location.key}:${selectedCampaignRoomId}`;
          if (handledAutoPlanRef.current !== autoKey) {
            handledAutoPlanRef.current = autoKey;
            if (isMobileOrTablet) {
              onOpenMobileChat();
            } else {
              rightPane?.setOpen(true);
            }
            setQueuedCampaignPrompt({
              id: `camp-nav-${Date.now()}`,
              text: navCampaignAutoPlan.prompt,
              autoSend: true,
            });
            onBumpFocusComposer();
            void navigate(`${location.pathname}${location.search}`, {
              replace: true,
              state: null,
            });
          }
        }
      })
      .catch(() => {
        if (lastFocusedCampaignKeyRef.current === campaignsFocusKey) {
          lastFocusedCampaignKeyRef.current = null;
        }
      });
  }, [
    campaignsFocusKey,
    wsId,
    selectedCampaignRoomId,
    activeCampaignDocTitle,
    focusCampaignInChat,
    navCampaignAutoPlan,
    location.key,
    location.pathname,
    location.search,
    isMobileOrTablet,
    onOpenMobileChat,
    rightPane,
    onBumpFocusComposer,
    navigate,
  ]);

  const handleSelectCampaign = useCallback(
    (
      nextRoomId: Id<"rooms"> | null,
      opts?: { canvasItemId?: Id<"projectCanvasItems"> | null },
    ) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "campaigns");
          if (nextRoomId) {
            params.set("campaign", nextRoomId);
          } else {
            params.delete("campaign");
          }
          if (opts?.canvasItemId) {
            params.set("canvas", opts.canvasItemId);
          } else {
            params.delete("canvas");
          }
          params.delete("card");
          return params;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleSelectCampaignCanvasItem = useCallback(
    (canvasItemId: Id<"projectCanvasItems"> | null) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "campaigns");
          if (canvasItemId) {
            params.set("canvas", canvasItemId);
          } else {
            params.delete("canvas");
          }
          return params;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleAskCampaignAssistant = useCallback(
    async ({
      roomId: targetRoomId,
      prompt,
      deliverableTitle,
      waitForCanvasItemId,
    }: {
      roomId: Id<"rooms">;
      prompt: string;
      deliverableTitle?: string;
      canvasItemId?: Id<"projectCanvasItems">;
      waitForCanvasItemId?: Id<"projectCanvasItems">;
    }) => {
      if (!wsId) return;
      const focusKey = `${wsId}:${targetRoomId}`;
      lastFocusedCampaignKeyRef.current = focusKey;
      try {
        const focused = await focusCampaignInChat({
          workspaceId: wsId,
          roomId: targetRoomId,
          ...(deliverableTitle ? { deliverableTitle } : {}),
        });
        setCampaignsChatState({
          key: focusKey,
          roomId: focused.roomId,
          threadId: focused.threadId,
        });
        if (isMobileOrTablet) {
          onOpenMobileChat();
        } else {
          rightPane?.setOpen(true);
        }
        setQueuedCampaignPrompt({
          id: `camp-${targetRoomId}-${Date.now()}`,
          text: prompt,
          autoSend: true,
          ...(waitForCanvasItemId ? { waitForCanvasItemId } : {}),
        });
        onBumpFocusComposer();
      } catch (error) {
        lastFocusedCampaignKeyRef.current = null;
        toast.error(
          getErrorMessage(error, "Could not connect GIA to this campaign"),
        );
      }
    },
    [
      wsId,
      focusCampaignInChat,
      isMobileOrTablet,
      onOpenMobileChat,
      rightPane,
      onBumpFocusComposer,
    ],
  );

  const handleAskCampaignHomeAssistant = useCallback(
    async (prompt: string) => {
      if (!wsId) return;
      const focusKey = `${wsId}:home`;
      lastFocusedCampaignKeyRef.current = focusKey;
      try {
        const focused = await focusCampaignInChat({
          workspaceId: wsId,
          roomId: null,
        });
        setCampaignsChatState({
          key: focusKey,
          roomId: focused.roomId,
          threadId: focused.threadId,
        });
        if (isMobileOrTablet) {
          onOpenMobileChat();
        } else {
          rightPane?.setOpen(true);
        }
        setQueuedCampaignPrompt({
          id: `camp-home-${Date.now()}`,
          text: prompt,
          autoSend: true,
        });
        onBumpFocusComposer();
      } catch (error) {
        lastFocusedCampaignKeyRef.current = null;
        toast.error(
          getErrorMessage(error, "Could not connect GIA to Campaigns"),
        );
      }
    },
    [
      wsId,
      focusCampaignInChat,
      isMobileOrTablet,
      onOpenMobileChat,
      rightPane,
      onBumpFocusComposer,
    ],
  );

  const handleSelectCampaignsThread = useCallback(
    (nextId: Id<"projectThreads"> | undefined) => {
      if (!nextId || !campaignsChatRoom) return;
      setCampaignsChatState((prev) =>
        prev
          ? { ...prev, threadId: nextId }
          : {
              key: campaignsFocusKey ?? `${wsId}:home`,
              roomId: campaignsChatRoom._id,
              threadId: nextId,
            },
      );
    },
    [campaignsChatRoom, campaignsFocusKey, wsId],
  );

  const clearQueuedCampaignPrompt = useCallback(() => {
    setQueuedCampaignPrompt(null);
  }, []);

  const [activeFunnelContext, setActiveFunnelContextState] = useState<{
    title: string;
    text: string;
  } | null>(null);
  const setActiveFunnelContext = useCallback(
    (next: { title: string; text: string } | null) => {
      setActiveFunnelContextState((prev) => {
        if (!prev && !next) return prev;
        if (prev && next && prev.title === next.title && prev.text === next.text) {
          return prev;
        }
        return next;
      });
    },
    [],
  );

  const campaignsPageContext = useMemo<GrowthPageContext>(() => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (!selectedCampaignRoomId) {
      return {
        title: "Campaigns",
        url,
        text: "Currently viewing Marketing -> Campaigns Home (4 Proven Funnel Blueprints, Blank Campaign launcher, and active campaigns).",
      };
    }
    const campName = selectedCampaignRoom?.name ?? "Campaign";
    if (activeFunnelContext) {
      return {
        title: activeFunnelContext.title,
        url,
        text: activeFunnelContext.text,
      };
    }
    if (activeCampaignDocTitle) {
      return {
        title: `Campaigns · ${campName} · ${activeCampaignDocTitle}`,
        url,
        text: `Currently editing "${activeCampaignDocTitle}" inside campaign "${campName}".`,
      };
    }
    return {
      title: `Campaigns · ${campName}`,
      url,
      text: `Currently viewing Campaign "${campName}" Master Brief and visual funnel steps.`,
    };
  }, [selectedCampaignRoomId, selectedCampaignRoom?.name, activeCampaignDocTitle, activeFunnelContext]);

  return {
    isCampaignsActive,
    selectedCampaignRoomId,
    selectedCampaignCanvasId,
    selectedCampaignRoom,
    campaignsChatRoom,
    campaignsChatState: activeCampaignsChatState,
    queuedCampaignPrompt,
    clearQueuedCampaignPrompt,
    campaignsPageContext,
    setActiveFunnelContext,
    handleSelectCampaign,
    handleSelectCampaignCanvasItem,
    handleAskCampaignAssistant,
    handleAskCampaignHomeAssistant,
    handleSelectCampaignsThread,
  };
}

export function useBriefsChatBridge({
  wsId,
  sectionMode,
  activeTab,
  searchParams,
  isMobileOrTablet,
  rightPane,
  onOpenMobileChat,
  onBumpFocusComposer,
}: {
  wsId: Id<"workspaces">;
  sectionMode: GrowthSectionMode;
  activeTab: GrowthTab;
  searchParams: URLSearchParams;
  isMobileOrTablet: boolean;
  rightPane: RightPaneValue | null;
  onOpenMobileChat: () => void;
  onBumpFocusComposer: () => void;
}) {
  const ensureMarketingRoom = useMutation(api.marketing.ensureMarketingRoom);
  const ensureMajorAreaThread = useMutation(api.projects.ensureMajorAreaThread);

  const isBriefsActive = sectionMode === "marketing" && activeTab === "briefs";
  const activeBriefId = isBriefsActive ? searchParams.get("brief") : null;

  const [briefsChatState, setBriefsChatState] = useState<{
    key: string;
    roomId: Id<"rooms">;
    threadId: Id<"projectThreads">;
  } | null>(null);
  const [queuedBriefPrompt, setQueuedBriefPrompt] = useState<{
    id: string;
    text: string;
    autoSend?: boolean;
    hiddenFromFeed?: boolean;
  } | null>(null);
  const lastFocusedBriefsKeyRef = useRef<string | null>(null);

  const briefsFocusKey = isBriefsActive && wsId ? `${wsId}:briefs:home` : null;

  useEffect(() => {
    if (!briefsFocusKey) {
      lastFocusedBriefsKeyRef.current = null;
      return;
    }
    if (!wsId) return;
    if (lastFocusedBriefsKeyRef.current === briefsFocusKey) return;
    lastFocusedBriefsKeyRef.current = briefsFocusKey;
    let cancelled = false;
    void ensureMarketingRoom({ workspaceId: wsId })
      .then(async (roomId) => {
        const threadId = await ensureMajorAreaThread({
          roomId,
          areaKey: "briefs:home",
          defaultTitle: "Client Briefs",
        });
        if (cancelled) return;
        setBriefsChatState({
          key: briefsFocusKey,
          roomId,
          threadId,
        });
      })
      .catch(() => {
        if (lastFocusedBriefsKeyRef.current === briefsFocusKey) {
          lastFocusedBriefsKeyRef.current = null;
        }
      });
    return () => {
      cancelled = true;
    };
  }, [briefsFocusKey, wsId, ensureMarketingRoom, ensureMajorAreaThread]);

  const briefsRoom = useQuery(
    api.rooms.get,
    isBriefsActive && briefsChatState?.roomId
      ? { roomId: briefsChatState.roomId }
      : "skip",
  );

  const handleAskBriefAssistant = useCallback(
    (prompt: string, opts?: { hiddenFromFeed?: boolean }) => {
      if (isMobileOrTablet) {
        onOpenMobileChat();
      } else {
        rightPane?.setOpen(true);
      }
      setQueuedBriefPrompt({
        id: `brief-${Date.now()}`,
        text: prompt,
        autoSend: true,
        ...(opts?.hiddenFromFeed ? { hiddenFromFeed: true } : {}),
      });
      onBumpFocusComposer();
    },
    [isMobileOrTablet, onOpenMobileChat, rightPane, onBumpFocusComposer],
  );

  const handleSelectBriefsThread = useCallback(
    (nextId: Id<"projectThreads"> | undefined) => {
      if (!nextId || !briefsRoom) return;
      setBriefsChatState((prev) =>
        prev
          ? { ...prev, threadId: nextId }
          : {
              key: briefsFocusKey ?? `${wsId}:briefs:home`,
              roomId: briefsRoom._id,
              threadId: nextId,
            },
      );
    },
    [briefsRoom, briefsFocusKey, wsId],
  );

  const clearQueuedBriefPrompt = useCallback(() => {
    setQueuedBriefPrompt(null);
  }, []);

  const briefsPageContext = useMemo<GrowthPageContext>(() => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (activeBriefId) {
      return {
        title: "Client Briefs · Brief Canvas",
        url,
        text: `Currently viewing an open Marketing -> Client Brief (briefId: ${activeBriefId}). Use briefs_read to inspect every card, save_brief_card to draft or refine individual cards (Draft-First Polish: always ask before overwriting an existing draft), update_brief_metadata to update title/summary/rationale, or create_brief_canvas to build a new custom brief.`,
      };
    }
    return {
      title: "Client Briefs · Formats & Recent Briefs",
      url,
      text: "Currently viewing Marketing -> Briefs Home (6 built-in formats: Landing Page, Campaign / Broadcast, Pitch Deck, Social Posts, Blog Article, YouTube Script; custom saved templates; recent briefs; and Custom Brief Builder). Use briefs_read to list existing briefs or create_brief_canvas whenever the user asks to build a tailored brief.",
    };
  }, [activeBriefId]);

  return {
    isBriefsActive,
    briefsRoom,
    briefsChatState,
    queuedBriefPrompt,
    clearQueuedBriefPrompt,
    briefsPageContext,
    handleAskBriefAssistant,
    handleSelectBriefsThread,
  };
}
