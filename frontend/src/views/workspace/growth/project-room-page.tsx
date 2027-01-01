import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ClipboardCheck, FileText } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  GROWTH_STAGE_MAP,
  getStagesForScope,
  type GrowthStageDef,
} from "@/convex/lib/growth_checklist.ts";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { useMediaQuery } from "@/hooks/use-mobile.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import TopBar, { SubTopBar, TopBarBreadcrumb } from "../_components/top-bar.tsx";
import ResizableRightPane from "../_components/resizable-right-pane.tsx";
import { useFreshRoomThread } from "../_lib/use-fresh-room-thread.ts";
import { useRightPane } from "../_lib/use-right-pane.ts";
import { RoomToolsMenu, RoomViewTabs } from "@/components/room-view-switcher.tsx";
import SaveToFileCabinetDialog from "@/components/save-to-file-cabinet-dialog.tsx";
import { canvasItemNeedsSaveOnClose } from "@/lib/save-cabinet-source.ts";
import { buildRoomLibraryBreadcrumb } from "../rooms/_lib/doc-visual-meta.ts";
import {
  RoomCanvasPresentControls,
  RoomMobileChatSheetButton,
} from "../rooms/_components/room-workspace-shell.tsx";
import ProjectCanvas from "../rooms/_components/project-canvas.tsx";
import ProjectChatPanel from "../rooms/_components/project-chat-panel.tsx";
import RoomFileCabinet, { type FileCabinetSection } from "../rooms/_components/room-file-cabinet.tsx";
import ProjectLibrary from "../rooms/_components/project-library.tsx";
import { useRoomTabActions } from "../rooms/_lib/use-room-tab-actions.ts";
import GrowthChecklistPanel from "./_components/growth-checklist-panel.tsx";
import MarketingProjectSettingsView from "./_components/marketing-project-settings-view.tsx";

type CampaignAutoPlanNavState = {
  autoPlanCampaign?: {
    roomId: string;
    prompt: string;
    waitForCanvasItemId?: string;
  };
} | null;

const GENERIC_FOUNDATION_TITLES = new Set([
  "brand & growth foundations",
  "foundations",
  "untitled document",
]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function resolveEvergreenStageIdForCanvasItem(
  item: { title: string; foundationStageId?: string } | undefined,
  stages: readonly GrowthStageDef[],
): string | null {
  if (!item) return null;
  if (item.foundationStageId) {
    const direct = GROWTH_STAGE_MAP.get(item.foundationStageId);
    if (direct && direct.scopes.includes("evergreen")) {
      return direct.id;
    }
  }
  const normalized = item.title.trim().toLowerCase();
  if (!normalized || GENERIC_FOUNDATION_TITLES.has(normalized)) return null;

  const byStageTitle = stages.find((stage) =>
    normalized.includes(stage.title.toLowerCase()),
  );
  if (byStageTitle) return byStageTitle.id;

  const byKeyword = stages.find((stage) =>
    stage.docKeywords.some((kw) => {
      const lowerKw = kw.toLowerCase();
      if (lowerKw.length <= 3) {
        return new RegExp(`\\b${escapeRegExp(lowerKw)}\\b`, "i").test(normalized);
      }
      return normalized.includes(lowerKw);
    }),
  );
  return byKeyword?.id ?? null;
}

export default function MarketingProjectRoomPage() {
  const { workspaceId, roomId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const wsId = workspaceId as Id<"workspaces">;
  const id = roomId as Id<"rooms">;
  const navigate = useNavigate();
  const isMobileOrTablet = useMediaQuery("(max-width: 1023px)");
  const rightPane = useRightPane();
  const navState = (location.state as CampaignAutoPlanNavState) ?? null;

  const room = useQuery(api.rooms.get, { roomId: id });
  const isEvergreen = room?.marketingKind === "evergreen";
  const roomBrain = useQuery(
    api.room_brain.getRoomBrain,
    room && !isEvergreen ? { roomId: id } : "skip",
  );
  const canvasItems = useQuery(api.projects.listCanvasItems, { roomId: id });
  const threads = useQuery(
    api.projects.listThreads,
    !isEvergreen ? { roomId: id } : "skip",
  );
  const setArchived = useMutation(api.rooms.setArchived);
  const setActiveCanvasItem = useMutation(api.projects.setActiveCanvasItem);
  const createCanvasItem = useMutation(api.projects.createCanvasItem);
  const removeCanvasItem = useMutation(api.projects.removeCanvasItem);
  const updateChecklistItem = useMutation(api.growth_checklist.updateItem);
  const flushCanvasRef = useRef<(() => Promise<boolean>) | null>(null);
  const flushActiveCanvas = useCallback(async () => {
    await flushCanvasRef.current?.();
  }, []);
  const {
    renameCanvasView,
    closeCanvasView,
    requestSaveAndCloseView,
    closeSaveDialogProps,
  } = useRoomTabActions({
    roomId: id,
    canvasItems,
    flushActiveCanvas,
  });

  const requestedCanvasParam = searchParams.get("canvas") as Id<"projectCanvasItems"> | null;
  const autoPlan =
    navState?.autoPlanCampaign?.roomId === id && navState.autoPlanCampaign.prompt
      ? navState.autoPlanCampaign
      : null;
  const navCanvasId = autoPlan?.waitForCanvasItemId
    ? (autoPlan.waitForCanvasItemId as Id<"projectCanvasItems">)
    : null;
  const autoPlanNavKey = autoPlan
    ? `${location.key}:${autoPlan.roomId}:${autoPlan.waitForCanvasItemId ?? ""}:${autoPlan.prompt}`
    : null;

  const [selectedCanvasState, setSelectedCanvasState] = useState<{
    roomId: string;
    urlParam: string | null;
    navCanvasId: string | null;
    itemId: Id<"projectCanvasItems"> | null;
  } | null>(null);
  const selectedCanvasId =
    selectedCanvasState?.roomId === id &&
    selectedCanvasState.urlParam === requestedCanvasParam &&
    selectedCanvasState.navCanvasId === navCanvasId
      ? selectedCanvasState.itemId
      : (requestedCanvasParam ?? navCanvasId);

  const [canvasPresenting, setCanvasPresenting] = useState(false);
  const urlRequestedCanvas =
    searchParams.get("view") === "canvas" ||
    Boolean(requestedCanvasParam) ||
    Boolean(navCanvasId);
  const [modeByRoom, setModeByRoom] = useState<{
    roomId: string;
    urlParam: string | null;
    mode: "overview" | "canvas";
  } | null>(() =>
    urlRequestedCanvas
      ? { roomId: id, urlParam: requestedCanvasParam, mode: "canvas" }
      : null,
  );
  const roomMode: "overview" | "canvas" =
    modeByRoom?.roomId === id && modeByRoom.urlParam === requestedCanvasParam
      ? modeByRoom.mode
      : urlRequestedCanvas
        ? "canvas"
        : "overview";
  const setRoomMode = useCallback(
    (next: "overview" | "canvas" | ((prev: "overview" | "canvas") => "overview" | "canvas")) => {
      setModeByRoom((prev) => {
        const current =
          prev?.roomId === id && prev.urlParam === requestedCanvasParam
            ? prev.mode
            : urlRequestedCanvas
              ? "canvas"
              : "overview";
        return {
          roomId: id,
          urlParam: requestedCanvasParam,
          mode: typeof next === "function" ? next(current) : next,
        };
      });
    },
    [id, requestedCanvasParam, urlRequestedCanvas],
  );

  const overlayScopeKey = `${id}:${requestedCanvasParam ?? ""}:${autoPlanNavKey ?? ""}`;
  const [overlayState, setOverlayState] = useState<{
    scopeKey: string;
    value: "none" | "library" | "files" | "settings";
  }>({ scopeKey: overlayScopeKey, value: "none" });
  const activeOverlay =
    overlayState.scopeKey === overlayScopeKey ? overlayState.value : "none";
  const setActiveOverlay = useCallback(
    (
      next:
        | "none"
        | "library"
        | "files"
        | "settings"
        | ((
            prev: "none" | "library" | "files" | "settings",
          ) => "none" | "library" | "files" | "settings"),
    ) => {
      setOverlayState((prev) => {
        const current = prev.scopeKey === overlayScopeKey ? prev.value : "none";
        return {
          scopeKey: overlayScopeKey,
          value: typeof next === "function" ? next(current) : next,
        };
      });
    },
    [overlayScopeKey],
  );

  const [fileCabinetSection, setFileCabinetSection] = useState<FileCabinetSection>("room-md");
  const [fileCabinetKey, setFileCabinetKey] = useState(0);
  const [selectedCabinetDocId, setSelectedCabinetDocId] = useState<Id<"projectDocs"> | null>(null);
  const [selectedCabinetDocTitle, setSelectedCabinetDocTitle] = useState<string>("Document");
  const [archiving, setArchiving] = useState(false);
  const [mobileChatState, setMobileChatState] = useState<{
    open: boolean;
    forNavKey: string | null;
  }>(() => ({
    open: Boolean(autoPlanNavKey),
    forNavKey: autoPlanNavKey,
  }));
  const mobileChatOpen =
    autoPlanNavKey && mobileChatState.forNavKey !== autoPlanNavKey
      ? true
      : mobileChatState.open;
  const setMobileChatOpen = useCallback(
    (next: boolean) => {
      setMobileChatState({ open: next, forNavKey: autoPlanNavKey });
    },
    [autoPlanNavKey],
  );

  const [manualQueuedPrompt, setManualQueuedPrompt] = useState<{
    id: string;
    text: string;
    waitForCanvasItemId?: Id<"projectCanvasItems">;
  } | null>(null);
  const [consumedNavPromptKey, setConsumedNavPromptKey] = useState<string | null>(null);
  const queuedChatPrompt = useMemo(() => {
    if (manualQueuedPrompt) return manualQueuedPrompt;
    if (!autoPlan || !autoPlanNavKey || consumedNavPromptKey === autoPlanNavKey) {
      return null;
    }
    return {
      id: `camp-init-${id}-${location.key}`,
      text: autoPlan.prompt,
      ...(autoPlan.waitForCanvasItemId
        ? { waitForCanvasItemId: autoPlan.waitForCanvasItemId as Id<"projectCanvasItems"> }
        : {}),
    };
  }, [manualQueuedPrompt, autoPlan, autoPlanNavKey, consumedNavPromptKey, id, location.key]);
  const [focusComposerSignal, setFocusComposerSignal] = useState(0);

  const openedPaneForNavKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!autoPlanNavKey || consumedNavPromptKey === autoPlanNavKey) return;
    if (openedPaneForNavKeyRef.current === autoPlanNavKey) return;
    openedPaneForNavKeyRef.current = autoPlanNavKey;
    if (!isMobileOrTablet) {
      rightPane?.setOpen(true);
    }
  }, [autoPlanNavKey, consumedNavPromptKey, isMobileOrTablet, rightPane]);

  const isArchived = room?.status === "archived";
  const lastActiveCanvasItemId = room?.lastActiveCanvasItemId;
  const visibleCanvasItems = useMemo(
    () => (canvasItems ?? []).filter((i) => i.kind !== "board"),
    [canvasItems],
  );
  const effectiveCanvasId = useMemo(() => {
    if (selectedCanvasId && visibleCanvasItems.some((i) => i._id === selectedCanvasId)) {
      return selectedCanvasId;
    }
    if (
      requestedCanvasParam &&
      visibleCanvasItems.some((i) => i._id === requestedCanvasParam)
    ) {
      return requestedCanvasParam;
    }
    if (
      lastActiveCanvasItemId &&
      visibleCanvasItems.some((i) => i._id === lastActiveCanvasItemId)
    ) {
      return lastActiveCanvasItemId;
    }
    return visibleCanvasItems[0]?._id ?? null;
  }, [selectedCanvasId, requestedCanvasParam, visibleCanvasItems, lastActiveCanvasItemId]);

  const activeCanvasItem = useMemo(
    () => visibleCanvasItems.find((i) => i._id === effectiveCanvasId) ?? null,
    [visibleCanvasItems, effectiveCanvasId],
  );

  const evergreenRedirectStageId = useMemo(() => {
    if (!isEvergreen || !requestedCanvasParam || !canvasItems) return null;
    const matchedItem = canvasItems.find((item) => item._id === requestedCanvasParam);
    return resolveEvergreenStageIdForCanvasItem(
      matchedItem,
      getStagesForScope("evergreen", "both"),
    );
  }, [isEvergreen, requestedCanvasParam, canvasItems]);

  const participants = useMemo(
    () =>
      (room?.participants ?? []).filter(
        (p) => !p.systemRole || p.systemRole === "gia",
      ),
    [room?.participants],
  );

  const activeThreads = useMemo(
    () => (threads ?? []).filter((t) => t.status === "active"),
    [threads],
  );
  const { threadId, selectThread: handleSelectThread } = useFreshRoomThread(id, {
    skip: !room || isEvergreen,
  });

  const handleSelectCanvasId = useCallback(
    (nextId: Id<"projectCanvasItems"> | null) => {
      const nextUrlParam = requestedCanvasParam ? nextId : null;
      setSelectedCanvasState({
        roomId: id,
        urlParam: nextUrlParam,
        navCanvasId,
        itemId: nextId,
      });
      if (requestedCanvasParam && nextId && nextId !== requestedCanvasParam) {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set("canvas", nextId);
            return next;
          },
          { replace: true, state: location.state },
        );
      }
      if (!nextId) return;
      if (!isArchived) {
        void setActiveCanvasItem({ roomId: id, itemId: nextId });
      }
      const nextItem = canvasItems?.find((i) => i._id === nextId);
      if (nextItem?.lastThreadId && activeThreads.some((t) => t._id === nextItem.lastThreadId)) {
        handleSelectThread(nextItem.lastThreadId);
      }
    },
    [
      id,
      requestedCanvasParam,
      navCanvasId,
      setSearchParams,
      location.state,
      isArchived,
      setActiveCanvasItem,
      canvasItems,
      activeThreads,
      handleSelectThread,
    ],
  );

  const threadMessages = useQuery(
    api.rooms.listMessages,
    !isEvergreen ? { roomId: id, threadId } : "skip",
  );
  const liveAgentMessage = threadMessages?.find(
    (m) => m.senderType === "agent" && (m.status === "pending" || m.status === "streaming"),
  );
  const liveAgentName = liveAgentMessage?.senderName ?? null;

  const registerCanvasFlush = useCallback((fn: (() => Promise<boolean>) | null) => {
    flushCanvasRef.current = fn;
  }, []);

  const handleBeforeSend = useCallback(async () => {
    if (!flushCanvasRef.current) return false;
    return await flushCanvasRef.current();
  }, []);

  const openFileCabinet = useCallback(
    (section: FileCabinetSection = "source-docs") => {
      setFileCabinetSection(section);
      setSelectedCabinetDocId(null);
      setFileCabinetKey((k) => k + 1);
      setActiveOverlay("files");
    },
    [setActiveOverlay],
  );

  const handleToggleArchive = async () => {
    if (!room) return;
    setArchiving(true);
    try {
      const next = !isArchived;
      await setArchived({ roomId: id, archived: next });
      toast.success(next ? "Campaign archived" : "Campaign restored");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update room status"));
    } finally {
      setArchiving(false);
    }
  };

  const canvasVisible = activeOverlay === "none" && roomMode === "canvas";
  const displayName = room?.name ?? "Campaign";

  const breadcrumbItems = useMemo(() => {
    const trailingItems =
      activeOverlay === "library" || activeOverlay === "files"
        ? buildRoomLibraryBreadcrumb({
            activeView: activeOverlay,
            selectedDocId: selectedCabinetDocId,
            selectedDocTitle: selectedCabinetDocTitle,
            fileCabinetSection,
            onOpenLibrary: () => {
              setSelectedCabinetDocId(null);
              setActiveOverlay("library");
            },
          })
        : activeOverlay === "settings"
          ? [{ label: "Settings" }]
          : roomMode === "overview"
            ? [{ label: "Overview" }]
            : activeCanvasItem
              ? [{ label: activeCanvasItem.title }]
              : [];

    if (room === undefined) {
      return [{ label: "Marketing", to: `/w/${wsId}/marketing` }];
    }

    return [
      { label: "Marketing", to: `/w/${wsId}/marketing` },
      { label: "Campaigns", to: `/w/${wsId}/marketing?tab=campaigns` },
      {
        label: displayName,
        badge: isArchived ? "Archived" : undefined,
        onClick: () => {
          setActiveOverlay("none");
          setRoomMode("overview");
          setSelectedCabinetDocId(null);
        },
      },
      ...trailingItems,
    ];
  }, [
    room,
    wsId,
    isArchived,
    displayName,
    activeOverlay,
    selectedCabinetDocId,
    selectedCabinetDocTitle,
    fileCabinetSection,
    roomMode,
    activeCanvasItem,
    setActiveOverlay,
    setRoomMode,
  ]);

  const rightPanel = (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <div className="min-h-0 flex-1">
        <ProjectChatPanel
          workspaceId={wsId}
          roomId={id}
          roomName={displayName}
          activeThreadId={threadId}
          onSelectThread={handleSelectThread}
          activeCanvasItemId={canvasVisible ? (effectiveCanvasId ?? undefined) : undefined}
          onBeforeSend={handleBeforeSend}
          participants={participants}
          participantUserIds={room?.participantUserIds}
          facilitatorMode={room ? (room.facilitatorMode ?? true) : true}
          currentPresenter={room?.currentPresenter}
          isArchived={isArchived}
          archiving={archiving}
          onToggleArchive={() => void handleToggleArchive()}
          onOpenFileCabinet={openFileCabinet}
          queuedPrompt={queuedChatPrompt}
          onQueuedPromptConsumed={() => {
            if (manualQueuedPrompt) {
              setManualQueuedPrompt(null);
              return;
            }
            if (autoPlanNavKey) {
              setConsumedNavPromptKey(autoPlanNavKey);
            }
            if (effectiveCanvasId) {
              setSelectedCanvasState({
                roomId: id,
                urlParam: requestedCanvasParam,
                navCanvasId: null,
                itemId: effectiveCanvasId,
              });
            }
            if (navState?.autoPlanCampaign) {
              void navigate(location.pathname + location.search, { replace: true, state: null });
            }
          }}
          focusComposerSignal={focusComposerSignal}
          pageContext={
            canvasVisible
              ? undefined
              : {
                  title: `${displayName} · ${
                    activeOverlay === "library"
                      ? "Library"
                      : activeOverlay === "files"
                        ? "File Cabinet"
                        : activeOverlay === "settings"
                          ? "Settings"
                          : "Overview"
                  }`,
                  url: typeof window !== "undefined" ? window.location.href : undefined,
                }
          }
        />
      </div>
    </div>
  );

  if (isEvergreen) {
    if (requestedCanvasParam && canvasItems === undefined) {
      return (
        <div className="mx-auto w-full max-w-4xl space-y-4 px-4 py-8 md:px-8">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-48 w-full" />
        </div>
      );
    }
    const targetUrl = `/w/${wsId}/marketing?tab=foundations${
      evergreenRedirectStageId ? `&doc=${encodeURIComponent(evergreenRedirectStageId)}` : ""
    }`;
    return <Navigate to={targetUrl} replace />;
  }

  if (room?.marketingKind === "campaign") {
    const targetUrl = `/w/${wsId}/marketing?tab=campaigns&campaign=${encodeURIComponent(id)}${
      requestedCanvasParam ? `&canvas=${encodeURIComponent(requestedCanvasParam)}` : ""
    }`;
    return <Navigate to={targetUrl} state={location.state} replace />;
  }

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          hideGlobalToggle={isMobileOrTablet}
          title={<TopBarBreadcrumb items={breadcrumbItems} />}
          moreMenu={
            room ? (
              <RoomToolsMenu
                roomActions={{
                  onOpenLibrary: () => {
                    setSelectedCabinetDocId(null);
                    setActiveOverlay((v) => (v === "library" ? "none" : "library"));
                  },
                  libraryActive: activeOverlay === "library" || activeOverlay === "files",
                  pendingRuleProposalsCount: roomBrain?.pendingRuleProposals.length ?? 0,
                  onOpenSettings: () => setActiveOverlay((v) => (v === "settings" ? "none" : "settings")),
                  settingsActive: activeOverlay === "settings",
                }}
              />
            ) : undefined
          }
        >
          {isMobileOrTablet && (
            <RoomMobileChatSheetButton
              title="Marketing Project chat"
              description="Collaborate with GIA in your marketing workspace."
              open={mobileChatOpen}
              onOpenChange={setMobileChatOpen}
            >
              {rightPanel}
            </RoomMobileChatSheetButton>
          )}
        </TopBar>
        {room && (
          <SubTopBar>
            <div className="flex h-full min-w-0 flex-1 items-center gap-2 overflow-hidden">
              <Tabs
                value={activeOverlay === "none" ? roomMode : ""}
                onValueChange={(v) => {
                  if (!v) return;
                  setActiveOverlay("none");
                  setRoomMode(v as "overview" | "canvas");
                }}
                className="shrink-0"
              >
                <TabsList variant="segmented" aria-label="Workspace view switcher">
                  <TabsTrigger value="overview">
                    <ClipboardCheck className="size-3.5 text-primary" />
                    <span>Overview</span>
                  </TabsTrigger>
                  <TabsTrigger value="canvas">
                    <FileText className="size-3.5 text-primary" />
                    <span>Canvas</span>
                    {visibleCanvasItems.length > 0 && (
                      <span className="rounded bg-muted px-1 text-[10px] font-semibold tabular-nums text-muted-foreground">
                        {visibleCanvasItems.length}
                      </span>
                    )}
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              {activeOverlay === "none" && roomMode === "canvas" && (
                <RoomViewTabs
                  disabled={isArchived}
                  allowBoard={false}
                  views={visibleCanvasItems.map((i) => ({
                    id: i._id,
                    kind: i.kind,
                    title: i.title,
                    needsSaveOnClose: canvasItemNeedsSaveOnClose(i),
                  }))}
                  activeViewId={effectiveCanvasId}
                  onSelectView={(nextId) => {
                    setActiveOverlay("none");
                    setRoomMode("canvas");
                    handleSelectCanvasId(nextId as Id<"projectCanvasItems">);
                  }}
                  onAddView={(kind) => {
                    if (kind === "board") return;
                    setActiveOverlay("none");
                    setRoomMode("canvas");
                    const defaultTitle = kind === "web" ? "Browser" : "Untitled Document";
                    void createCanvasItem({ roomId: id, kind, title: defaultTitle }).then((createdId) => {
                      handleSelectCanvasId(createdId);
                    });
                  }}
                  onCloseView={closeCanvasView}
                  onRenameView={renameCanvasView}
                  onRequestSaveAndCloseView={requestSaveAndCloseView}
                />
              )}
            </div>
            {activeOverlay === "none" && roomMode === "canvas" && visibleCanvasItems.length > 0 && (
              <div className="flex shrink-0 items-center gap-1.5">
                <RoomCanvasPresentControls
                  workspaceId={wsId}
                  roomId={id}
                  canvasItemId={effectiveCanvasId}
                  onPresentSingle={() => setCanvasPresenting(true)}
                />
              </div>
            )}
          </SubTopBar>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-auto">
          {room === undefined ? (
            <div className="mx-auto w-full max-w-4xl space-y-4 px-4 py-8 md:px-8">
              <Skeleton className="h-9 w-64" />
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : room === null ? (
            <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-muted-foreground">
              Marketing project not found.
            </div>
          ) : activeOverlay === "library" ? (
            <ProjectLibrary
              room={room}
              archived={isArchived}
              allowBoard={false}
              canvasItems={visibleCanvasItems}
              onSelectCanvasItem={(itemId) => {
                setActiveOverlay("none");
                setRoomMode("canvas");
                setSelectedCabinetDocId(null);
                handleSelectCanvasId(itemId);
              }}
              onAddCanvasItem={(kind) => {
                if (kind === "board") return;
                setActiveOverlay("none");
                setRoomMode("canvas");
                setSelectedCabinetDocId(null);
                const defaultTitle = kind === "web" ? "Browser" : "Untitled Document";
                void createCanvasItem({ roomId: id, kind, title: defaultTitle }).then((createdId) => {
                  handleSelectCanvasId(createdId);
                });
              }}
              onRemoveCanvasItem={async (targetId) => {
                await removeCanvasItem({ itemId: targetId });
              }}
              onOpenSystemFile={(section) => {
                setFileCabinetSection(section);
                setSelectedCabinetDocId(null);
                setFileCabinetKey((k) => k + 1);
                setActiveOverlay("files");
              }}
              onOpenDocViewer={(docId, title) => {
                setSelectedCabinetDocId(docId);
                setSelectedCabinetDocTitle(title);
                setFileCabinetKey((k) => k + 1);
                setActiveOverlay("files");
              }}
            />
          ) : activeOverlay === "files" ? (
            <RoomFileCabinet
              workspaceId={wsId}
              room={room}
              archived={isArchived}
              hideSidebar
              initialSection={fileCabinetSection}
              requestedSectionKey={fileCabinetKey}
              selectedDocId={selectedCabinetDocId}
              onSelectDocId={(nextId) => {
                setSelectedCabinetDocId(nextId);
                if (nextId === null) setActiveOverlay("library");
              }}
              onOpenCanvasItem={(itemId) => {
                handleSelectCanvasId(itemId);
                setSelectedCabinetDocId(null);
                setRoomMode("canvas");
                setActiveOverlay("none");
              }}
              onClose={() => setActiveOverlay("none")}
            />
          ) : activeOverlay === "settings" ? (
            <MarketingProjectSettingsView
              room={room}
              archived={isArchived}
              archiving={archiving}
              onToggleArchive={() => void handleToggleArchive()}
              onOpenLibrary={() => {
                setSelectedCabinetDocId(null);
                setActiveOverlay("library");
              }}
              onDeleted={() => navigate(`/w/${wsId}/marketing?tab=campaigns`)}
              onClose={() => setActiveOverlay("none")}
            />
          ) : roomMode === "overview" ? (
              <GrowthChecklistPanel
                workspaceId={wsId}
                roomId={id}
                canvasItems={canvasItems}
                readOnly={isArchived}
                onSeeDocument={(stage, savedDocTitle, matchedCanvasId) => {
                  const items = canvasItems ?? [];
                  const targetTitle = savedDocTitle?.trim().toLowerCase();
                  const match =
                    (matchedCanvasId
                      ? items.find((item) => item._id === matchedCanvasId)
                      : undefined) ??
                    (targetTitle
                      ? items.find((item) => item.title.trim().toLowerCase() === targetTitle)
                      : undefined) ??
                    items.find((item) => {
                      const lower = item.title.toLowerCase();
                      return (
                        lower.includes(stage.title.toLowerCase()) ||
                        stage.docKeywords.some((kw) => lower.includes(kw))
                      );
                    });
                  if (match) {
                    handleSelectCanvasId(match._id);
                    setRoomMode("canvas");
                  }
                }}
                onAskAssistant={async (prompt, meta) => {
                  let targetCanvasId: Id<"projectCanvasItems"> | undefined;
                  if (meta) {
                    const prefix = meta.scopeKind === "campaign" ? meta.scopeLabel : "General";
                    const docTitle = (
                      meta.savedDocTitle || `${prefix} — ${meta.stage.title}`
                    ).slice(0, 120);
                    const existingDoc = (canvasItems ?? []).find(
                      (item) => item.title.trim().toLowerCase() === docTitle.trim().toLowerCase(),
                    );
                    targetCanvasId = existingDoc?._id;
                    if (!targetCanvasId && !isArchived) {
                      try {
                        targetCanvasId = await createCanvasItem({
                          roomId: id,
                          kind: "doc",
                          title: docTitle,
                        });
                      } catch (err) {
                        toast.error(getErrorMessage(err, "Could not create stage document"));
                      }
                    }
                    if (targetCanvasId) {
                      handleSelectCanvasId(targetCanvasId);
                      setRoomMode("canvas");
                    }
                    if (!isArchived) {
                      const nextStatus =
                        meta.currentStatus === "todo" ? "in_progress" : meta.currentStatus;
                      void updateChecklistItem({
                        workspaceId: wsId,
                        scopeKey: meta.scopeKey,
                        itemId: meta.stage.id,
                        status: nextStatus,
                        docTitle,
                      }).catch(() => {});
                    }
                  }
                  if (isMobileOrTablet) setMobileChatOpen(true);
                  else rightPane?.setOpen(true);
                  setManualQueuedPrompt({
                    id: `chk-${Date.now()}`,
                    text: prompt,
                    ...(targetCanvasId && !isArchived ? { waitForCanvasItemId: targetCanvasId } : {}),
                  });
                  setFocusComposerSignal((n) => n + 1);
                }}
              />
          ) : (
            <ProjectCanvas
              roomId={id}
              roomName={displayName}
              archived={isArchived}
              allowBoard={false}
              selectedId={effectiveCanvasId}
              onSelectId={handleSelectCanvasId}
              onOpenSettings={() => setActiveOverlay("settings")}
              hasBrief={false}
              openingBrief={false}
              liveAgentName={liveAgentName}
              onRegisterFlush={registerCanvasFlush}
              presentationChatPanel={rightPanel}
              presenting={canvasPresenting}
              onPresentingChange={setCanvasPresenting}
              onOpenKnowledgeBase={() => openFileCabinet("knowledge-md")}
            />
          )}
        </div>
      </div>

      {!isMobileOrTablet && rightPane?.open !== false && (
        <ResizableRightPane ariaLabel="Marketing assistant chat">
          {rightPanel}
        </ResizableRightPane>
      )}
      <SaveToFileCabinetDialog {...closeSaveDialogProps} roomId={id} />
    </div>
  );
}
