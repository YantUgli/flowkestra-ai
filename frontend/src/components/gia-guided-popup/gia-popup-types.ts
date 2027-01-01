import type { Id } from "@/convex/_generated/dataModel.d.ts";

export type GiaGuidedPopupMode =
  | "workspace_setup"
  | "interview"
  | "guided_tour"
  | "custom_guide";

export type GiaGuidedPopupStep = {
  title: string;
  description: string;
  route?: string;
  actionLabel?: string;
};

export type GuidedPopupDirectiveItem = {
  id: string;
  mode: GiaGuidedPopupMode;
  title: string;
  subtitle?: string;
  initialPrompt?: string;
  steps?: GiaGuidedPopupStep[];
  status: "pending" | "applied";
};

export type GiaGuidedPopupRequest = {
  mode: GiaGuidedPopupMode;
  title?: string;
  subtitle?: string;
  workspaceId?: Id<"workspaces">;
  initialPrompt?: string;
  initialWebsiteUrl?: string;
  steps?: GiaGuidedPopupStep[];
  allowCloneWorkspace?: boolean;
  onLaunchingChange?: (launching: boolean) => void;
  onWorkspaceLaunched?: (workspaceId: Id<"workspaces">) => void;
  onComplete?: () => void;
};
