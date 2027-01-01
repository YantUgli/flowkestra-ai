import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type {
  BriefGroup,
  BriefGroupSpec,
  BriefSourceKind,
  LegacyBriefContentShape,
  MarketingBriefType,
} from "@/convex/lib/brief_templates.ts";
import {
  CUSTOMER_FOCUS_LABELS,
  formatShortRelativeTime,
  type StrategyCustomerType,
} from "../strategy-room/strategy-types.ts";

export { CUSTOMER_FOCUS_LABELS, formatShortRelativeTime };
export type { StrategyCustomerType };

export type BriefStatus = "draft" | "ready_for_creative" | "sent";

export type BriefProgress = {
  total: number;
  filled: number;
};

export type BriefLauncherTemplate = {
  templateId?: Id<"briefTemplates">;
  slug: string;
  briefType: MarketingBriefType;
  title: string;
  summary: string;
  rationale?: string;
  speedLabel: string;
  recommendedStart?: boolean;
  pinned: boolean;
  isBuiltIn: boolean;
  groups: readonly BriefGroupSpec[];
};

export type BriefDoc = {
  _id: Id<"marketingBriefs">;
  _creationTime?: number;
  workspaceId: Id<"workspaces">;
  briefType: MarketingBriefType;
  templateSlug?: string;
  title: string;
  summary?: string;
  reportSubtitle?: string;
  rationale?: string;
  goalPrompt: string;
  targetAudience?: string;
  toneOverride?: string;
  status: BriefStatus;
  sourceKind?: BriefSourceKind;
  sourceSessionId?: Id<"strategySessions">;
  usedStrategyReport: boolean;
  contextSources: string[];
  groups: BriefGroup[];
  content: LegacyBriefContentShape;
  createdBy?: Id<"users"> | "agent";
  createdAt: string;
  updatedAt: string;
  progress: BriefProgress;
};

export type BriefLauncherData = {
  customerType: StrategyCustomerType;
  templates: BriefLauncherTemplate[];
  recentBriefs: BriefDoc[];
  stats: {
    totalBriefs: number;
    readyCount: number;
    draftCount: number;
  };
  hasPlaybookContext: boolean;
};

export type BriefsTabProps = {
  workspaceId: Id<"workspaces">;
  workspaceName?: string;
  canEdit: boolean;
  presentationChatPanel?: React.ReactNode;
  onPresentingChange?: (presenting: boolean) => void;
  onOpenStrategyRoom: () => void;
  onAskAssistant: (prompt: string, opts?: { hiddenFromFeed?: boolean }) => void;
};
