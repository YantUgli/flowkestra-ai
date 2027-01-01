import { createContext, useContext } from "react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";

export type AgentPaneTab = "test" | "assistant";
export type AgentBuilderMode = "simple" | "pro";

export const DEFAULT_RIGHT_PANE_WIDTH = 400;
export const MIN_RIGHT_PANE_WIDTH = 300;

export function clampRightPaneWidth(width: number): number {
  const maxWidth =
    typeof window !== "undefined"
      ? Math.max(460, Math.round(window.innerWidth * 0.6))
      : 760;
  return Math.min(maxWidth, Math.max(MIN_RIGHT_PANE_WIDTH, Math.round(width)));
}

export type PinnedFollowThread = {
  workspaceId: string;
  roomId: Id<"rooms">;
  threadId: Id<"projectThreads">;
  title: string;
  route: string;
  source?: "manual" | "auto";
  label?: string;
};

export type UnpinSwitchRequest = {
  title?: string;
  description?: string;
  onConfirm: (prevPinned: PinnedFollowThread | null) => void | Promise<void>;
  onKeepPinned?: () => void;
};

export type RightPaneValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  actEnabled: boolean;
  setActEnabled: (enabled: boolean) => void;
  toggleAct: () => void;
  agentTab: AgentPaneTab;
  setAgentTab: (tab: AgentPaneTab) => void;
  agentBuilderMode: AgentBuilderMode;
  setAgentBuilderMode: (mode: AgentBuilderMode) => void;
  width: number;
  setWidth: (width: number) => void;
  resetWidth: () => void;
  getContinuousThreadId: (workspaceId: string) => Id<"projectThreads"> | undefined;
  setContinuousThreadId: (
    workspaceId: string,
    threadId: Id<"projectThreads"> | undefined,
  ) => void;
  getOfficeRoomId: (workspaceId: string) => Id<"rooms"> | undefined;
  setOfficeRoomId: (workspaceId: string, roomId: Id<"rooms">) => void;
  pinnedFollowThread?: PinnedFollowThread | null;
  setPinnedFollowThread?: (thread: PinnedFollowThread | null) => void;
  releaseContinuedThread?: () => void;
  releaseAutoFollowThread?: () => void;
  requestUnpinSwitch?: (req: UnpinSwitchRequest) => void;
  getAreaThreadId?: (workspaceId: string, areaKey: string) => Id<"projectThreads"> | undefined;
  setAreaThreadId?: (
    workspaceId: string,
    areaKey: string,
    threadId: Id<"projectThreads"> | undefined,
  ) => void;
};

export const RightPaneContext = createContext<RightPaneValue | null>(null);

export function useRightPane(): RightPaneValue | null {
  return useContext(RightPaneContext);
}
