import type { Doc, Id } from "../../_generated/dataModel";
import type { ActionCtx } from "../../_generated/server";
import type { AssistantProposal } from "../../schema/assistant";
import type { ActiveAgentPromptInfo } from "../assistant_prompt";
import type {
  CampaignMasterBrief,
  FunnelDiagnosis,
  FunnelMetricsSummary,
} from "../campaign_funnel";
import type { RoomToolFlags } from "../room_tool_gating";
import type { ToolRunOutput } from "../stream_run";

export type RoomRunCampaignOverview = {
  campaignId: Id<"marketingCampaigns">;
  name: string;
  slug: string;
  goal?: string;
  offerSummary?: string;
  proposedDeliverables: Array<{
    id: string;
    title: string;
    folder: string;
    description: string;
    status: string;
  }>;
  blueprintKey?: string;
  blueprintLabel?: string;
  masterBrief?: CampaignMasterBrief;
  funnelSteps?: Array<{
    id: string;
    label: string;
    cards: Array<{
      id: string;
      code: string;
      title: string;
      assetKind: string;
      toolLabel: string;
      status: string;
      goal: string;
      hook: string;
      cta: string;
      linkedAssetTitle?: string;
      wiredUrl?: string;
    }>;
  }>;
  readiness?: { ready: number; total: number };
  metrics?: FunnelMetricsSummary;
  diagnosis?: FunnelDiagnosis | null;
};

export type RoomRunFoundationStageContext = {
  stageId: string;
  title: string;
  generalRemarks: string;
  deliverables: string;
  steps: string[];
  docTitle: string;
  status: "todo" | "in_progress" | "done" | "na";
};

export type RoomRunBoardContext = {
  roomId: Id<"rooms">;
  feedRoomId: Id<"rooms">;
  threadId?: Id<"projectThreads">;
  threadAreaKey?: string;
  workspaceId?: Id<"workspaces">;
  actingUserId?: Id<"users">;
  isPlatformAdmin: boolean;
  roomKind?: Doc<"rooms">["roomKind"];
  appSlug?: Doc<"rooms">["appSlug"];
  marketingKind?: Doc<"rooms">["marketingKind"];
  marketingCampaignId?: Id<"marketingCampaigns">;
  campaignOverview?: RoomRunCampaignOverview;
  foundationStageContext?: RoomRunFoundationStageContext;
  liveFoundationsBlock: string;
  strategySnapshotBlock: string;
  activeCanvasItemId?: Id<"projectCanvasItems">;
  agentId: Id<"agents">;
  agentName: string;
  agentColor: string;
  handoffOwner: string;
  escalateWhen: string[];
  isGia: boolean;
  customerType: "b2b" | "b2c" | "both";
  isProjectAgent: boolean;
  isLounge: boolean;
  facilitatorMode: boolean;
  isMultiHumanRoom: boolean;
  hasExplicitMention: boolean;
  instructionAgentId?: Id<"agents">;
  canPushToCenterPane: boolean;
  buildTargetTab?: Doc<"roomMessages">["buildTargetTab"];
  originatingLandingDraft?: Doc<"roomMessages">["originatingLandingDraft"];
  hasPresentationBoard?: boolean;
  canAct: boolean;
  activeBrowserUrl?: string;
  pagePath?: string;
  pageTitle?: string;
  workspaceName: string;
  latestAttachedAssetUrl?: string;
  latestAttachedAssetStorageId?: Id<"_storage">;
};

export type RoomRunActiveAgent = {
  id: Id<"agents">;
  name: string;
  config: ActiveAgentPromptInfo;
};

export type RoomRunOnboardingContext = {
  active: boolean;
  tourActive: boolean;
  isAdmin: boolean;
  mode: "company_admin" | "member_personal";
  userId: Id<"users">;
  workspaceId: Id<"workspaces">;
  promptBlock?: string;
};

export type RoomToolRunState = {
  roomHandedOff: boolean;
};

export type RoomToolHandlerContext = {
  ctx: ActionCtx;
  messageId: Id<"roomMessages">;
  imageDataUrl?: string;
  boardContext: RoomRunBoardContext;
  activeAgent?: RoomRunActiveAgent;
  onboarding?: RoomRunOnboardingContext;
  toolFlags: RoomToolFlags;
  canHandoffToHuman: boolean;
  stagedProposals: AssistantProposal[];
  runState: RoomToolRunState;
  emitToolProgress: (statusText: string) => Promise<void>;
};

export type RoomToolDispatchResult = ToolRunOutput | undefined;
