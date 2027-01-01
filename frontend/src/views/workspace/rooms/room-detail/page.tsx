import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { useMediaQuery } from "@/hooks/use-mobile.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import TopBar, { SubTopBar, TopBarBreadcrumb } from "../../_components/top-bar.tsx";
import ResizableRightPane from "../../_components/resizable-right-pane.tsx";
import { useFreshRoomThread } from "../../_lib/use-fresh-room-thread.ts";
import { useRightPane } from "../../_lib/use-right-pane.ts";
import { RoomToolsMenu, RoomViewTabs } from "@/components/room-view-switcher.tsx";
import SaveToFileCabinetDialog from "@/components/save-to-file-cabinet-dialog.tsx";
import { canvasItemNeedsSaveOnClose } from "@/lib/save-cabinet-source.ts";
import { buildRoomLibraryBreadcrumb } from "../_lib/doc-visual-meta.ts";
import {
  RoomCanvasPresentControls,
  RoomMobileChatSheetButton,
} from "../_components/room-workspace-shell.tsx";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { toast } from "sonner";
import ProjectCanvas from "../_components/project-canvas.tsx";
import ProjectChatPanel from "../_components/project-chat-panel.tsx";
import ProjectSettingsView from "../_components/project-settings-view.tsx";
import RoomFileCabinet, { type FileCabinetSection } from "../_components/room-file-cabinet.tsx";
import ProjectLibrary from "../_components/project-library.tsx";
import { useRoomTabActions } from "../_lib/use-room-tab-actions.ts";

export default function RoomPage() {
  const { workspaceId, roomId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const id = roomId as Id<"rooms">;
  const navigate = useNavigate();
  const location = useLocation();
  const isMobileOrTablet = useMediaQuery("(max-width: 1023px)");
  const rightPane = useRightPane();
  const room = useQuery(api.rooms.get, { roomId: id });
  const canvasItems = useQuery(api.projects.listCanvasItems, { roomId: id });
  const threads = useQuery(api.projects.listThreads, { roomId: id });
  const roomBrain = useQuery(api.room_brain.getRoomBrain, room ? { roomId: id } : "skip");
  const projectDocs = useQuery(api.projects.listDocs, room ? { roomId: id } : "skip");
  const setArchived = useMutation(api.rooms.setArchived);
  const startOrRevisitBrief = useMutation(api.projects.startOrRevisitBrief);
  const setActiveCanvasItem = useMutation(api.projects.setActiveCanvasItem);
  const createCanvasItem = useMutation(api.projects.createCanvasItem);
  const removeCanvasItem = useMutation(api.projects.removeCanvasItem);
  const ensureBoardTab = useMutation(api.projects.ensureBoardTab);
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

  const [selectedCanvasId, setSelectedCanvasId] = useState<Id<"projectCanvasItems"> | null>(null);
  const [canvasPresenting, setCanvasPresenting] = useState(false);
  const [roomMode, setRoomMode] = useState<"canvas" | "library" | "files" | "settings">("canvas");
  const [fileCabinetSection, setFileCabinetSection] = useState<FileCabinetSection>("room-md");
  const [fileCabinetKey, setFileCabinetKey] = useState(0);
  const [selectedCabinetDocId, setSelectedCabinetDocId] = useState<Id<"projectDocs"> | null>(null);
  const [selectedCabinetDocTitle, setSelectedCabinetDocTitle] = useState<string>("Document");
  const [openingBrief, setOpeningBrief] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const ensuredBoardRoomRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      !room ||
      room.status === "archived" ||
      room.marketingKind ||
      canvasItems === undefined ||
      ensuredBoardRoomRef.current === String(id)
    ) {
      return;
    }
    if (canvasItems.some((item) => item.kind === "board")) {
      ensuredBoardRoomRef.current = String(id);
      return;
    }
    ensuredBoardRoomRef.current = String(id);
    void ensureBoardTab({ roomId: id }).catch(() => {
      ensuredBoardRoomRef.current = null;
    });
  }, [room, canvasItems, id, ensureBoardTab]);

  const isArchived = room?.status === "archived";
  const participants = room?.participants ?? [];

  const activeThreads = useMemo(
    () => (threads ?? []).filter((t) => t.status === "active"),
    [threads],
  );
  const savedCanvasId =
    room?.lastActiveCanvasItemId &&
    canvasItems?.some((i) => i._id === room.lastActiveCanvasItemId)
      ? room.lastActiveCanvasItemId
      : null;
  const effectiveCanvasId =
    selectedCanvasId && canvasItems?.some((i) => i._id === selectedCanvasId)
      ? selectedCanvasId
      : (savedCanvasId ?? canvasItems?.[0]?._id ?? null);

  const { threadId, selectThread: handleSelectThread } = useFreshRoomThread(id, {
    skip: !room,
  });

  const handleSelectCanvasId = useCallback(
    (nextId: Id<"projectCanvasItems"> | null) => {
      setSelectedCanvasId(nextId);
      if (!nextId) return;
      if (!isArchived) {
        void setActiveCanvasItem({ roomId: id, itemId: nextId });
      }
      const nextItem = canvasItems?.find((i) => i._id === nextId);
      if (nextItem?.lastThreadId && activeThreads.some((t) => t._id === nextItem.lastThreadId)) {
        handleSelectThread(nextItem.lastThreadId);
      }
    },
    [id, isArchived, setActiveCanvasItem, canvasItems, activeThreads, handleSelectThread],
  );

  const threadMessages = useQuery(api.rooms.listMessages, { roomId: id, threadId });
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

  const openFileCabinet = useCallback((section: FileCabinetSection = "source-docs") => {
    if (section === "source-docs") {
      setSelectedCabinetDocId(null);
      setRoomMode("library");
      return;
    }
    setFileCabinetSection(section);
    setSelectedCabinetDocId(null);
    setFileCabinetKey((k) => k + 1);
    setRoomMode("files");
  }, []);

  const handleOpenProjectBrief = async () => {
    if (!room || isArchived || openingBrief) return;
    setOpeningBrief(true);
    try {
      const res = await startOrRevisitBrief({ roomId: id });
      setRoomMode("canvas");
      handleSelectThread(res.briefThreadId);
      setSelectedCanvasId(res.briefCanvasItemId ?? null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not open Project Brief"));
    } finally {
      setOpeningBrief(false);
    }
  };

  const handleToggleArchive = async () => {
    if (!room) return;
    setArchiving(true);
    try {
      const next = !isArchived;
      await setArchived({ roomId: id, archived: next });
      toast.success(next ? "Project archived" : "Project restored");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update project status"));
    } finally {
      setArchiving(false);
    }
  };

  const resolvedCabinetDocTitle = useMemo(() => {
    if (!selectedCabinetDocId) return selectedCabinetDocTitle;
    return (
      projectDocs?.find((doc) => doc._id === selectedCabinetDocId)?.title ??
      selectedCabinetDocTitle
    );
  }, [projectDocs, selectedCabinetDocId, selectedCabinetDocTitle]);

  const activeFileContextLabel = useMemo(() => {
    if (selectedCabinetDocId) return resolvedCabinetDocTitle;
    if (fileCabinetSection === "memory-md") return "MEMORY.md";
    if (fileCabinetSection === "knowledge-md") return "KNOWLEDGE.md";
    if (fileCabinetSection === "room-md") return "ROOM.md";
    return "Library";
  }, [selectedCabinetDocId, resolvedCabinetDocTitle, fileCabinetSection]);

  const canvasVisible = roomMode === "canvas";
  const rightPanel = (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <div className="min-h-0 flex-1">
        <ProjectChatPanel
          workspaceId={wsId}
          roomId={id}
          roomName={room?.name ?? "this project"}
          activeThreadId={threadId}
          onSelectThread={handleSelectThread}
          activeCanvasItemId={canvasVisible ? (effectiveCanvasId ?? undefined) : undefined}
          onBeforeSend={handleBeforeSend}
          participants={participants}
          participantUserIds={room?.participantUserIds}
          facilitatorMode={Boolean(room?.facilitatorMode)}
          currentPresenter={room?.currentPresenter}
          isArchived={isArchived}
          archiving={archiving}
          onToggleArchive={() => void handleToggleArchive()}
          onOpenFileCabinet={openFileCabinet}
          pageContext={
            canvasVisible
              ? undefined
              : {
                  title: `${room?.name ?? "Project"} · ${
                    roomMode === "files"
                      ? activeFileContextLabel
                      : roomMode === "settings"
                        ? "Project Settings"
                        : "Library"
                  }`,
                  url: typeof window !== "undefined" ? window.location.href : undefined,
                }
          }
        />
      </div>
    </div>
  );

  if (room?.marketingKind && location.pathname.includes(`/rooms/${id}`)) {
    return (
      <Navigate
        replace
        to={
          room.marketingKind === "evergreen"
            ? `/w/${wsId}/marketing?tab=foundations`
            : `/w/${wsId}/marketing/projects/${id}`
        }
      />
    );
  }

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          hideGlobalToggle={isMobileOrTablet}
          title={
            <TopBarBreadcrumb
              items={[
                { label: "Project Suites", to: `/w/${wsId}/rooms` },
                {
                  label: room?.name ?? "Project",
                  badge: isArchived ? "Archived" : undefined,
                  onClick: () => {
                    setRoomMode("canvas");
                    setSelectedCabinetDocId(null);
                    const homeBoard =
                      (canvasItems ?? []).find((i) => i.kind === "board") ??
                      (canvasItems ?? [])[0];
                    if (homeBoard) {
                      handleSelectCanvasId(homeBoard._id);
                    }
                  },
                },
                ...(roomMode === "library" || roomMode === "files"
                  ? buildRoomLibraryBreadcrumb({
                      activeView: roomMode,
                      selectedDocId: selectedCabinetDocId,
                      selectedDocTitle: resolvedCabinetDocTitle,
                      fileCabinetSection,
                      onOpenLibrary: () => {
                        setSelectedCabinetDocId(null);
                        setRoomMode("library");
                      },
                    })
                  : roomMode === "settings"
                    ? [{ label: "Settings" }]
                    : (() => {
                          const activeView =
                            (canvasItems ?? []).find((i) => i._id === effectiveCanvasId) ??
                            (canvasItems ?? [])[0];
                          return activeView ? [{ label: activeView.title }] : [];
                        })()),
              ]}
            />
          }
          moreMenu={
            room ? (
              <RoomToolsMenu
                roomActions={{
                  onOpenLibrary: () => {
                    setSelectedCabinetDocId(null);
                    setRoomMode((m) => (m === "library" ? "canvas" : "library"));
                  },
                  libraryActive: roomMode === "library",
                  pendingRuleProposalsCount: roomBrain?.pendingRuleProposals.length ?? 0,
                  onOpenSettings: () => setRoomMode((m) => (m === "settings" ? "canvas" : "settings")),
                  settingsActive: roomMode === "settings",
                }}
              />
            ) : undefined
          }
        >
          {isMobileOrTablet && (
            <RoomMobileChatSheetButton
              title="Project Suite chat"
              description="Chat with your project agents or GIA."
            >
              {rightPanel}
            </RoomMobileChatSheetButton>
          )}
        </TopBar>
        {room && (
          <SubTopBar>
            <RoomViewTabs
              disabled={isArchived}
              views={(canvasItems ?? []).map((i) => ({
                id: i._id,
                kind: i.kind,
                title: i.title,
                needsSaveOnClose: canvasItemNeedsSaveOnClose(i),
              }))}
              activeViewId={effectiveCanvasId}
              active={roomMode === "canvas"}
              onSelectView={(nextId) => {
                setRoomMode("canvas");
                setSelectedCabinetDocId(null);
                handleSelectCanvasId(nextId as Id<"projectCanvasItems">);
              }}
              onAddView={(kind) => {
                setRoomMode("canvas");
                setSelectedCabinetDocId(null);
                const defaultTitle =
                  kind === "board" ? "Interactive Screen" : kind === "web" ? "Browser" : "Untitled Document";
                void createCanvasItem({ roomId: id, kind, title: defaultTitle }).then((createdId) => {
                  handleSelectCanvasId(createdId);
                });
              }}
              onCloseView={closeCanvasView}
              onRenameView={renameCanvasView}
              onRequestSaveAndCloseView={requestSaveAndCloseView}
            />
            {roomMode === "canvas" && (canvasItems?.length ?? 0) > 0 && (
              <RoomCanvasPresentControls
                workspaceId={wsId}
                roomId={id}
                canvasItemId={effectiveCanvasId}
                onPresentSingle={() => setCanvasPresenting(true)}
              />
            )}
          </SubTopBar>
        )}

        <div
          className={`flex min-h-0 flex-1 flex-col ${
            roomMode === "canvas" || roomMode === "files" ? "overflow-hidden" : "overflow-y-auto"
          }`}
        >
          {room === undefined ? (
            <div className="mx-auto w-full max-w-4xl space-y-4 px-4 py-8 md:px-8">
              <Skeleton className="h-9 w-64" />
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : room === null ? (
            <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-muted-foreground">
              Project not found.
            </div>
          ) : roomMode === "library" ? (
            <ProjectLibrary
              room={room}
              archived={isArchived}
              canvasItems={canvasItems ?? []}
              onSelectCanvasItem={(itemId) => {
                setRoomMode("canvas");
                setSelectedCabinetDocId(null);
                handleSelectCanvasId(itemId);
              }}
              onAddCanvasItem={(kind) => {
                setRoomMode("canvas");
                setSelectedCabinetDocId(null);
                const defaultTitle =
                  kind === "board"
                    ? "Interactive Screen"
                    : kind === "web"
                      ? "Browser"
                      : "Untitled Document";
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
                setRoomMode("files");
              }}
              onOpenDocViewer={(docId, title) => {
                setSelectedCabinetDocId(docId);
                setSelectedCabinetDocTitle(title);
                setFileCabinetKey((k) => k + 1);
                setRoomMode("files");
              }}
            />
          ) : roomMode === "files" ? (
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
                if (nextId === null) {
                  setRoomMode("library");
                } else {
                  const matchedDoc = projectDocs?.find((doc) => doc._id === nextId);
                  if (matchedDoc?.title) {
                    setSelectedCabinetDocTitle(matchedDoc.title);
                  }
                }
              }}
              onOpenCanvasItem={(itemId) => {
                setRoomMode("canvas");
                setSelectedCabinetDocId(null);
                handleSelectCanvasId(itemId);
              }}
              onAgentImported={(agentId) => {
                navigate(`/w/${wsId}/agents/${agentId}`);
              }}
              onClose={() => setRoomMode("canvas")}
            />
          ) : roomMode === "settings" ? (
            <ProjectSettingsView
              room={room}
              archived={isArchived}
              archiving={archiving}
              onToggleArchive={() => void handleToggleArchive()}
              onOpenProjectBrief={() => void handleOpenProjectBrief()}
              onOpenFileCabinet={() => {
                setSelectedCabinetDocId(null);
                setRoomMode("library");
              }}
              onDeleted={() => navigate(`/w/${wsId}/rooms`)}
              onClose={() => setRoomMode("canvas")}
            />
          ) : (
            <ProjectCanvas
              roomId={id}
              roomName={room.name}
              archived={isArchived}
              selectedId={effectiveCanvasId}
              onSelectId={handleSelectCanvasId}
              onOpenSettings={() => setRoomMode("settings")}
              hasBrief={Boolean(room.hasBrief)}
              openingBrief={openingBrief}
              onOpenProjectBrief={() => void handleOpenProjectBrief()}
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
        <ResizableRightPane ariaLabel="Project chat and setup helper">
          {rightPanel}
        </ResizableRightPane>
      )}
      <SaveToFileCabinetDialog {...closeSaveDialogProps} roomId={id} />
    </div>
  );
}
