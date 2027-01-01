import { formatDistanceToNow } from "date-fns";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type {
  ProfileAlignmentConflict,
  SessionActivationPreview,
  SessionPlaybookCardLink,
} from "@/convex/lib/strategy_alignment.ts";
import type {
  MarketingCycleStage,
  StrategySessionGroup,
  StrategySessionSchedule,
  StrategySessionScope,
  StrategyTemplateGroupSpec,
  StrategyTemplateKind,
} from "@/convex/lib/strategy_sessions.ts";
import type {
  StrategyVaultDocSummary,
  UploadedStrategyDocItem,
} from "../strategy-doc-sources-field.tsx";

export type StrategyShelf = "research" | "planning" | "reporting";

export type StrategyCampaignOption = {
  roomId: Id<"rooms">;
  name: string;
  status?: string;
};

export type StrategyQuickAnswers = {
  whatYouSell: string;
  whoBuys: string;
  brandTone: string;
};

export type StrategyScanInput = {
  websiteUrl?: string;
  socialHandle?: string;
  quickAnswers?: StrategyQuickAnswers;
  selectedVaultDocIds?: string[];
  uploadedFiles?: UploadedStrategyDocItem[];
  refreshLocked?: boolean;
};

export type StrategyScanDefaults = {
  sourceWebsiteUrl?: string;
  sourceSocialHandle?: string;
  quickAnswers?: StrategyQuickAnswers;
  sourceVaultDocIds?: string[];
  status?: "empty" | "scanning" | "draft" | "approved";
  scanProgressLabel?: string;
  lastScanError?: string;
  reportUpdatedAt?: string;
};

export type StrategyCustomerType = "b2b" | "b2c" | "both";

export type StrategyLauncherTemplate = {
  _id?: Id<"strategyTemplates">;
  templateId?: Id<"strategyTemplates">;
  slug: string;
  title: string;
  summary: string;
  kind?: StrategyTemplateKind;
  shelf?: StrategyShelf;
  recommendedStart?: boolean;
  cycleStage: MarketingCycleStage;
  scope: StrategySessionScope;
  schedule: StrategySessionSchedule;
  nextRunAt?: number;
  lastRunAt?: string;
  pinned: boolean;
  isBuiltIn: boolean;
  speedLabel?: string;
  groups: readonly StrategyTemplateGroupSpec[];
};

export type StrategySessionDoc = {
  _id: Id<"strategySessions">;
  _creationTime?: number;
  workspaceId: Id<"workspaces">;
  templateSlug?: string;
  title: string;
  summary: string;
  reportSubtitle?: string;
  rationale?: string;
  cycleStage: MarketingCycleStage;
  scope: StrategySessionScope;
  campaignRoomId?: Id<"rooms">;
  sourceKind: "template" | "ai_custom" | "scheduled";
  schedule?: StrategySessionSchedule;
  status: "draft" | "synced" | "archived";
  groups: StrategySessionGroup[];
  createdBy?: Id<"users"> | "agent" | "scheduler";
  createdAt: string;
  updatedAt: string;
};

export type {
  ProfileAlignmentConflict,
  SessionActivationPreview,
  SessionPlaybookCardLink,
};

export type StrategySnapshotAlignmentSummary = {
  totalConflicts: number;
  affectedSections: string[];
  hasUnalignedSnapshot: boolean;
  sampleConflicts: ProfileAlignmentConflict[];
};

export type StrategyLauncherData = {
  customerType: StrategyCustomerType;
  templates: StrategyLauncherTemplate[];
  recentSessions: StrategySessionDoc[];
  scheduledDrafts: StrategySessionDoc[];
  campaigns?: StrategyCampaignOption[];
  playbookProgress?: {
    activeStages: number;
    totalStages: number;
  };
  snapshotAlignment?: StrategySnapshotAlignmentSummary;
};

export type StrategyLauncherProps = {
  workspaceId?: Id<"workspaces">;
  launcherData: StrategyLauncherData;
  canEdit: boolean;
  scanDefaults?: StrategyScanDefaults | null;
  launchingSlug: string | null;
  onOpenFullPlaybook: () => void;
  onAskSnapshotReview?: () => void;
  onLaunchTemplate: (
    templateSlug: string,
    opts?: { campaignRoomId?: Id<"rooms"> },
  ) => Promise<void>;
  onBuildCustomCanvas: (goal: string) => void;
  onOpenSession: (sessionId: Id<"strategySessions">) => void;
  onDeleteSession: (sessionId: Id<"strategySessions">) => Promise<void>;
  onDeleteTemplate: (templateId: Id<"strategyTemplates">) => Promise<void>;
  onQuickSetupComplete?: (roadmapSessionId: Id<"strategySessions">) => void;
  onOpenCampaigns?: (roomId?: Id<"rooms">) => void;
};

export type StrategyRoomTabProps = {
  workspaceId: Id<"workspaces">;
  workspaceName: string;
  canEdit: boolean;
  vaultDocs?: StrategyVaultDocSummary[];
  scanDefaults?: StrategyScanDefaults | null;
  presentationChatPanel?: React.ReactNode;
  onPresentingChange?: (presenting: boolean) => void;
  onStartScan: (input: StrategyScanInput) => Promise<void>;
  onOpenFullPlaybook: () => void;
  onOpenBriefsTab: (briefId?: Id<"marketingBriefs">) => void;
  onAskAssistant: (prompt: string, opts?: { hiddenFromFeed?: boolean }) => void;
};

export const CUSTOMER_FOCUS_LABELS: Readonly<Record<StrategyCustomerType, string>> = {
  b2b: "Focus: B2B",
  b2c: "Focus: B2C",
  both: "Focus: B2B & B2C",
};

export function formatUpdatedLabel(iso?: string): string | null {
  if (!iso) return null;
  const parsedMs = Date.parse(iso);
  if (Number.isNaN(parsedMs)) return null;
  const date = new Date(parsedMs);
  try {
    return `Updated ${formatDistanceToNow(date, { addSuffix: true })}`;
  } catch {
    return `Updated ${date.toLocaleDateString()}`;
  }
}

export function formatShortRelativeTime(iso?: string): string | null {
  if (!iso) return null;
  const parsedMs = Date.parse(iso);
  if (Number.isNaN(parsedMs)) return null;
  const date = new Date(parsedMs);
  try {
    return formatDistanceToNow(date, { addSuffix: true });
  } catch {
    return date.toLocaleDateString();
  }
}
