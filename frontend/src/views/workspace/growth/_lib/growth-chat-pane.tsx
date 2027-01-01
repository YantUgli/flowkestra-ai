import type { ReactNode } from "react";
import type { FunctionReturnType } from "convex/server";
import { MessageSquare } from "lucide-react";
import type { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet.tsx";
import ProjectChatPanel from "../../rooms/_components/project-chat-panel.tsx";
import type { CrmFollowDirectiveItem } from "../../rooms/_components/crm-copilot-card.tsx";
import { ChatPanelSkeleton } from "./growth-tab-bar.tsx";
import type {
  GrowthPageContext,
  GrowthSectionMode,
  QueuedChatPrompt,
} from "./growth-tabs.ts";

export function GrowthMobileChatSheet({
  open,
  onOpenChange,
  sectionMode,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sectionMode: GrowthSectionMode;
  children: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="cursor-pointer gap-1.5"
        >
          <MessageSquare className="size-3.5" />
          <span>Team Chat</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
        <SheetTitle className="sr-only">
          {sectionMode === "creative_social"
            ? "Creative & Social Media Team Chat"
            : sectionMode === "marketing"
              ? "Marketing Team Chat"
              : "Sales & Operations Team Chat"}
        </SheetTitle>
        <SheetDescription className="sr-only">
          Collaborate with your AI team alongside your workspace.
        </SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  );
}

type RoomRecord = NonNullable<FunctionReturnType<typeof api.rooms.get>>;

export function GrowthChatPanel({
  wsId,
  isFoundationsActive,
  isPlaybookView,
  selectedFoundationStageId,
  foundationsRoom,
  foundationsChatState,
  activeFoundationCanvasId,
  queuedFoundationPrompt,
  onClearQueuedFoundationPrompt,
  onSelectFoundationsThread,
  foundationsPageContext,
  isBriefsActive,
  briefsRoom,
  briefsChatState,
  queuedBriefPrompt,
  onClearQueuedBriefPrompt,
  onSelectBriefsThread,
  briefsPageContext,
  isCampaignsActive,
  selectedCampaignRoomId,
  selectedCampaignCanvasId,
  campaignsChatRoom,
  campaignsChatState,
  queuedCampaignPrompt,
  onClearQueuedCampaignPrompt,
  onSelectCampaignsThread,
  campaignsPageContext,
  appRoomId,
  appAreaKey,
  room,
  threadId,
  onSelectThread,
  queuedChatPrompt,
  onClearQueuedChatPrompt,
  crmPageContext,
  focusComposerSignal,
  onPendingCrmDirective,
  onJumpToCrmDirective,
  onExternalBuildPatch,
  firstVisitGreeting,
}: {
  wsId: Id<"workspaces">;
  isFoundationsActive: boolean;
  isPlaybookView: boolean;
  selectedFoundationStageId: string | null;
  foundationsRoom: RoomRecord | null | undefined;
  foundationsChatState: {
    key: string;
    roomId: Id<"rooms">;
    threadId: Id<"projectThreads">;
  } | null;
  activeFoundationCanvasId: Id<"projectCanvasItems"> | undefined;
  queuedFoundationPrompt: {
    id: string;
    text: string;
    autoSend?: boolean;
    hiddenFromFeed?: boolean;
  } | null;
  onClearQueuedFoundationPrompt: () => void;
  onSelectFoundationsThread: (nextId: Id<"projectThreads"> | undefined) => void;
  foundationsPageContext: GrowthPageContext;
  isBriefsActive: boolean;
  briefsRoom: RoomRecord | null | undefined;
  briefsChatState: {
    key: string;
    roomId: Id<"rooms">;
    threadId: Id<"projectThreads">;
  } | null;
  queuedBriefPrompt: {
    id: string;
    text: string;
    autoSend?: boolean;
    hiddenFromFeed?: boolean;
  } | null;
  onClearQueuedBriefPrompt: () => void;
  onSelectBriefsThread: (nextId: Id<"projectThreads"> | undefined) => void;
  briefsPageContext: GrowthPageContext;
  isCampaignsActive: boolean;
  selectedCampaignRoomId: Id<"rooms"> | null;
  selectedCampaignCanvasId: Id<"projectCanvasItems"> | null;
  campaignsChatRoom: RoomRecord | null | undefined;
  campaignsChatState: {
    key: string;
    roomId: Id<"rooms">;
    threadId: Id<"projectThreads">;
  } | null;
  queuedCampaignPrompt: {
    id: string;
    text: string;
    autoSend?: boolean;
    waitForCanvasItemId?: Id<"projectCanvasItems">;
  } | null;
  onClearQueuedCampaignPrompt: () => void;
  onSelectCampaignsThread: (nextId: Id<"projectThreads"> | undefined) => void;
  campaignsPageContext: GrowthPageContext;
  appRoomId: Id<"rooms"> | null;
  appAreaKey: string;
  room: RoomRecord | null | undefined;
  threadId: Id<"projectThreads"> | undefined;
  onSelectThread: (nextId: Id<"projectThreads"> | undefined) => void;
  queuedChatPrompt: QueuedChatPrompt | null;
  onClearQueuedChatPrompt: () => void;
  crmPageContext: GrowthPageContext;
  focusComposerSignal: number;
  onPendingCrmDirective: (
    directive: CrmFollowDirectiveItem,
    messageId: Id<"roomMessages">,
  ) => void;
  onJumpToCrmDirective: (directive: CrmFollowDirectiveItem) => void;
  onExternalBuildPatch: (payload: {
    pushId: string;
    patchJson: string;
    targetTab?: string;
  }) => boolean;
  firstVisitGreeting?: ReactNode;
}) {
  if (isFoundationsActive) {
    if (
      foundationsRoom &&
      foundationsChatState &&
      foundationsChatState.roomId === foundationsRoom._id
    ) {
      return (
        <ProjectChatPanel
          key={`foundations-${foundationsRoom._id}`}
          workspaceId={wsId}
          roomId={foundationsRoom._id}
          roomName={isPlaybookView ? "Foundations" : "Strategy Room"}
          majorAreaKey={
            isPlaybookView
              ? selectedFoundationStageId
                ? `foundation:${selectedFoundationStageId}`
                : "foundation:home"
              : "strategy:report"
          }
          activeThreadId={foundationsChatState.threadId}
          onSelectThread={onSelectFoundationsThread}
          activeCanvasItemId={
            selectedFoundationStageId ? activeFoundationCanvasId : undefined
          }
          participants={foundationsRoom.participants}
          participantUserIds={foundationsRoom.participantUserIds}
          currentPresenter={foundationsRoom.currentPresenter}
          isArchived={foundationsRoom.status === "archived"}
          archiving={false}
          onToggleArchive={() => {}}
          isApp
          facilitatorMode={Boolean(foundationsRoom.facilitatorMode ?? true)}
          onPendingCrmDirective={onPendingCrmDirective}
          onJumpToCrmDirective={onJumpToCrmDirective}
          onExternalBuildPatch={onExternalBuildPatch}
          queuedPrompt={queuedFoundationPrompt}
          onQueuedPromptConsumed={onClearQueuedFoundationPrompt}
          focusComposerSignal={focusComposerSignal}
          pageContext={foundationsPageContext}
        />
      );
    }
    return <ChatPanelSkeleton />;
  }

  if (isBriefsActive) {
    if (
      briefsRoom &&
      briefsChatState &&
      briefsChatState.roomId === briefsRoom._id
    ) {
      return (
        <ProjectChatPanel
          key={`briefs-${briefsRoom._id}`}
          workspaceId={wsId}
          roomId={briefsRoom._id}
          roomName="Client Briefs"
          majorAreaKey="briefs:home"
          activeThreadId={briefsChatState.threadId}
          onSelectThread={onSelectBriefsThread}
          participants={briefsRoom.participants}
          participantUserIds={briefsRoom.participantUserIds}
          currentPresenter={briefsRoom.currentPresenter}
          isArchived={briefsRoom.status === "archived"}
          archiving={false}
          onToggleArchive={() => {}}
          isApp
          facilitatorMode={Boolean(briefsRoom.facilitatorMode ?? false)}
          onPendingCrmDirective={onPendingCrmDirective}
          onJumpToCrmDirective={onJumpToCrmDirective}
          onExternalBuildPatch={onExternalBuildPatch}
          queuedPrompt={queuedBriefPrompt}
          onQueuedPromptConsumed={onClearQueuedBriefPrompt}
          focusComposerSignal={focusComposerSignal}
          pageContext={briefsPageContext}
        />
      );
    }
    return <ChatPanelSkeleton />;
  }

  if (isCampaignsActive) {
    if (
      campaignsChatRoom &&
      campaignsChatState &&
      campaignsChatState.roomId === campaignsChatRoom._id
    ) {
      return (
        <ProjectChatPanel
          key={`campaigns-${campaignsChatRoom._id}`}
          workspaceId={wsId}
          roomId={campaignsChatRoom._id}
          roomName={
            selectedCampaignRoomId ? campaignsChatRoom.name || "Campaign" : "Campaigns"
          }
          majorAreaKey={selectedCampaignRoomId ? "campaign:overview" : "campaigns:home"}
          activeThreadId={campaignsChatState.threadId}
          onSelectThread={onSelectCampaignsThread}
          activeCanvasItemId={selectedCampaignCanvasId ?? undefined}
          participants={campaignsChatRoom.participants}
          participantUserIds={campaignsChatRoom.participantUserIds}
          currentPresenter={campaignsChatRoom.currentPresenter}
          isArchived={campaignsChatRoom.status === "archived"}
          archiving={false}
          onToggleArchive={() => {}}
          isApp={!selectedCampaignRoomId}
          facilitatorMode={Boolean(campaignsChatRoom.facilitatorMode ?? true)}
          onPendingCrmDirective={onPendingCrmDirective}
          onJumpToCrmDirective={onJumpToCrmDirective}
          onExternalBuildPatch={onExternalBuildPatch}
          queuedPrompt={queuedCampaignPrompt}
          onQueuedPromptConsumed={onClearQueuedCampaignPrompt}
          focusComposerSignal={focusComposerSignal}
          pageContext={campaignsPageContext}
          firstVisitGreeting={!selectedCampaignRoomId ? firstVisitGreeting : undefined}
        />
      );
    }
    return <ChatPanelSkeleton />;
  }

  if (appRoomId && room) {
    return (
      <ProjectChatPanel
        key={appRoomId}
        workspaceId={wsId}
        roomId={appRoomId}
        roomName={room.name}
        majorAreaKey={appAreaKey}
        activeThreadId={threadId}
        onSelectThread={onSelectThread}
        participants={room.participants}
        participantUserIds={room.participantUserIds}
        currentPresenter={room.currentPresenter}
        isArchived={room.status === "archived"}
        archiving={false}
        onToggleArchive={() => {}}
        isApp
        facilitatorMode={Boolean(room.facilitatorMode)}
        onPendingCrmDirective={onPendingCrmDirective}
        onJumpToCrmDirective={onJumpToCrmDirective}
        onExternalBuildPatch={onExternalBuildPatch}
        queuedPrompt={queuedChatPrompt}
        onQueuedPromptConsumed={onClearQueuedChatPrompt}
        focusComposerSignal={focusComposerSignal}
        pageContext={crmPageContext}
        firstVisitGreeting={firstVisitGreeting}
      />
    );
  }

  return <ChatPanelSkeleton />;
}
