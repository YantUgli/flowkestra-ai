import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { ACTION_INBOX_API } from "@/lib/milestone2-api.ts";
import { resolveIndustryEdition } from "@/lib/workspace-editions.ts";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import { Tabs, TabsContent } from "@/components/ui/tabs.tsx";
import { useMediaQuery } from "@/hooks/use-mobile.ts";
import TopBar, { TopBarBreadcrumb } from "../_components/top-bar.tsx";
import ResizableRightPane from "../_components/resizable-right-pane.tsx";
import { useRightPane } from "../_lib/use-right-pane.ts";
import { useOptionalWorkspaceEditorBridge } from "../_lib/workspace-editor-bridge-core.ts";
import { useOptionalWorkspaceSession } from "../_lib/workspace-session-context.tsx";
import type { PrefillBookingContact } from "./_components/bookings-tab.tsx";
import type { ResolveTicketTarget } from "./_components/ticket-resolve-dialog.tsx";
import {
  buildCrmPageContext,
  buildGrowthBreadcrumbs,
  getAllowedTabs,
  getFirstAllowedTab,
  parseTab,
  type GrowthSectionMode,
  type GrowthTab,
  type QueuedChatPrompt,
} from "./_lib/growth-tabs.ts";
import { isModuleEffectivelyVisible } from "@/convex/lib/workspace_settings.ts";
import {
  AREA_FIRST_VISIT_GUIDES,
  isCustomizableAreaKey,
  type CustomizableAreaKey,
} from "@/convex/lib/room_first_visit_guides.ts";
import { GrowthTabBar, TabPanelSkeleton } from "./_lib/growth-tab-bar.tsx";
import { GrowthChatPanel, GrowthMobileChatSheet } from "./_lib/growth-chat-pane.tsx";
import { GrowthEntityDrawers } from "./_lib/growth-drawers.tsx";
import { useAppAreaChat } from "./_lib/use-app-area-chat.ts";
import {
  useBriefsChatBridge,
  useCampaignsChatBridge,
  useFoundationsChatBridge,
} from "./_lib/use-marketing-chat-bridges.ts";
import { useCrmFollowDirectives } from "./_lib/use-crm-follow-directives.ts";

import { CampaignReturnBar } from "./_components/shared/campaign-return-bar.tsx";
import { GiaAreaWelcomeCard } from "./_components/shared/gia-area-welcome-card.tsx";
import { SampleDataBanner } from "./_components/shared/sample-data-banner.tsx";
const InboxTab = lazy(() => import("./_components/inbox-tab.tsx"));
const PipelineTab = lazy(() => import("./_components/pipeline-tab.tsx"));
const ContactsTab = lazy(() => import("./_components/contacts-tab.tsx"));
const LinksTab = lazy(() => import("./_components/links-tab.tsx"));
const FormsTab = lazy(() => import("./_components/forms-tab.tsx"));
const ChatbotsTab = lazy(() => import("./_components/chatbots-tab.tsx"));
const BroadcastsTab = lazy(() => import("./_components/broadcasts-tab.tsx"));
const AutomationsTab = lazy(() => import("./_components/automations-tab.tsx"));
const ApprovalsQueueTab = lazy(() => import("./_components/approval-queue.tsx"));
const BookingsTab = lazy(() => import("./_components/bookings-tab.tsx"));
const CatalogTab = lazy(() => import("./_components/catalog-tab.tsx"));
const MarketingOverviewTab = lazy(() => import("./_components/marketing-overview-tab.tsx"));
const SalesOpsOverviewTab = lazy(() => import("./_components/sales-ops-overview-tab.tsx"));
const FoundationsTab = lazy(() => import("./_components/foundations-tab.tsx"));
const StrategyRoomTab = lazy(() => import("./_components/strategy-room-tab.tsx"));
const ReferenceGuidanceButton = lazy(() =>
  import("./_components/strategy-room/strategy-scan-dialog.tsx").then((m) => ({
    default: m.ReferenceGuidanceButton,
  })),
);
const CampaignsTab = lazy(() => import("./_components/campaigns-tab.tsx"));
const LandingPagesTab = lazy(() => import("./_components/landing-pages-tab.tsx"));
const SocialTab = lazy(() => import("./_components/social-tab.tsx"));
const PostingCalendarTab = lazy(
  () => import("./_components/posting-calendar/posting-calendar-tab.tsx"),
);
const DocumentsStudioTab = lazy(
  () => import("./_components/documents-studio-tab.tsx"),
);
const SettingsTab = lazy(() => import("./_components/settings-tab.tsx"));

export default function GrowthCrmPage({
  sectionMode = "all",
}: {
  sectionMode?: GrowthSectionMode;
}) {
  const isMarketingOrCreative =
    sectionMode === "marketing" || sectionMode === "creative_social";
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isMobileOrTablet = useMediaQuery("(max-width: 1023px)");
  const session = useOptionalWorkspaceSession();
  const queriedWorkspace = useQuery(
    api.workspaces.get,
    !session && wsId ? { workspaceId: wsId } : "skip",
  );
  const workspace = session ? session.workspace : queriedWorkspace;
  const workspaceDefaults = useQuery(
    api.workspaces.getDefaults,
    wsId ? { workspaceId: wsId } : "skip",
  );
  const areaSampleStatus = useQuery(
    api.area_sample_data.getAreaSampleStatus,
    wsId ? { workspaceId: wsId } : "skip",
  );

  const { visibleTabs: salesOpsVisibleTabs, getLabel: getSalesOpsLabel } = useMemo(
    () =>
      resolveIndustryEdition(
        workspace?.industry,
        workspace?.enabledModules,
        workspace?.tabLabels,
      ),
    [workspace?.industry, workspace?.enabledModules, workspace?.tabLabels],
  );

  const allowedTabs = useMemo<Set<GrowthTab>>(
    () =>
      getAllowedTabs(
        sectionMode,
        salesOpsVisibleTabs,
        workspaceDefaults?.enabledTabs,
      ),
    [sectionMode, salesOpsVisibleTabs, workspaceDefaults?.enabledTabs],
  );

  const isSectionHidden = useMemo(() => {
    if (workspaceDefaults === undefined) return false;
    if (sectionMode === "marketing") {
      return !isModuleEffectivelyVisible(
        workspaceDefaults.enabledModules,
        workspaceDefaults.enabledTabs,
        "marketing",
      );
    }
    if (sectionMode === "creative_social") {
      return !isModuleEffectivelyVisible(
        workspaceDefaults.enabledModules,
        workspaceDefaults.enabledTabs,
        "creativeSocial",
      );
    }
    if (sectionMode === "sales_ops") {
      return !isModuleEffectivelyVisible(
        workspaceDefaults.enabledModules,
        workspaceDefaults.enabledTabs,
        "salesOps",
      );
    }
    return allowedTabs.size === 0;
  }, [workspaceDefaults, sectionMode, allowedTabs.size]);

  const ensureDefaults = useMutation(api.crm.ensureDefaults);
  const ensuredWorkspaceRef = useRef<string | null>(null);
  useEffect(() => {
    if (!wsId || ensuredWorkspaceRef.current === wsId) return;
    ensuredWorkspaceRef.current = wsId;
    void ensureDefaults({ workspaceId: wsId }).catch(() => {
      // Viewers or suspended workspaces may not be able to run ensureDefaults; queries handle fallback.
    });
  }, [wsId, ensureDefaults]);

  const rightPane = useRightPane();
  const bridge = useOptionalWorkspaceEditorBridge();

  const [inboxContext, setInboxContext] = useState<string | undefined>(undefined);
  const [linkStudioContext, setLinkStudioContext] = useState<string | undefined>(undefined);
  const [formStudioContext, setFormStudioContext] = useState<string | undefined>(undefined);
  const [chatbotStudioContext, setChatbotStudioContext] = useState<string | undefined>(undefined);
  const [broadcastStudioContext, setBroadcastStudioContext] = useState<string | undefined>(
    undefined,
  );
  const [socialStudioContext, setSocialStudioContext] = useState<string | undefined>(undefined);
  const [calendarStudioContext, setCalendarStudioContext] = useState<string | undefined>(undefined);
  const [landingStudioContext, setLandingStudioContext] = useState<string | undefined>(undefined);
  const [documentsStudioContext, setDocumentsStudioContext] = useState<string | undefined>(
    undefined,
  );
  const [automationStudioContext, setAutomationStudioContext] = useState<string | undefined>(
    undefined,
  );
  const [bookingStudioContext, setBookingStudioContext] = useState<string | undefined>(undefined);

  const [prefillBooking, setPrefillBooking] = useState<PrefillBookingContact | null>(null);
  const [queuedChatPrompt, setQueuedChatPrompt] = useState<QueuedChatPrompt | null>(null);
  const [contact360State, setContact360State] = useState<{
    id: Id<"crmContacts">;
    orderedIds?: Id<"crmContacts">[];
  } | null>(null);
  const [company360Id, setCompany360Id] = useState<Id<"crmCompanies"> | null>(null);
  const [activeTicketId, setActiveTicketId] = useState<Id<"crmTickets"> | null>(null);
  const [resolveTicketTarget, setResolveTicketTarget] = useState<ResolveTicketTarget | null>(
    null,
  );
  const [focusComposerSignal, setFocusComposerSignal] = useState(0);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [studioFocused, setStudioFocused] = useState(false);
  const [marketingPresenting, setMarketingPresenting] = useState(false);

  const openMobileChat = useCallback(() => setMobileChatOpen(true), []);
  const bumpFocusComposer = useCallback(() => setFocusComposerSignal((n) => n + 1), []);
  const clearQueuedChatPrompt = useCallback(() => setQueuedChatPrompt(null), []);

  const requestedTab = parseTab(searchParams.get("tab"));
  useEffect(() => {
    if (searchParams.get("tab") !== "briefs") return;
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set("tab", "campaigns");
        params.delete("brief");
        return params;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams]);
  const fallbackTab =
    getFirstAllowedTab(sectionMode, allowedTabs, workspaceDefaults?.enabledTabs) ??
    (sectionMode === "creative_social" ? "landing" : "overview");
  const activeTab: GrowthTab =
    requestedTab && allowedTabs.has(requestedTab) ? requestedTab : fallbackTab;
  const selectedContactId = searchParams.get("contactId") as Id<"crmContacts"> | null;
  const selectedConversationIdParam = searchParams.get(
    "conversation",
  ) as Id<"crmConversations"> | null;
  const pipelineView: "sales" | "tickets" =
    activeTab === "pipeline" && searchParams.get("view") === "tickets"
      ? "tickets"
      : "sales";

  const ticketSummary = useQuery(
    api.crm_tickets.getTicketSummary,
    !isMarketingOrCreative &&
      wsId &&
      (activeTab === "overview" ||
        activeTab === "pipeline" ||
        activeTab === "inbox" ||
        activeTab === "contacts")
      ? { workspaceId: wsId }
      : "skip",
  );
  const pendingInboxCount = useQuery(
    ACTION_INBOX_API.getPendingCount,
    wsId && (sectionMode === "sales_ops" || sectionMode === "all")
      ? { workspaceId: wsId }
      : "skip",
  );
  // Phase 2 optimization: lightweight attention counter instead of full listConversations.
  const inboxAttentionCount =
    useQuery(
      api.crm.getInboxAttentionCount,
      wsId && (sectionMode === "sales_ops" || sectionMode === "all")
        ? { workspaceId: wsId }
        : "skip",
    ) ?? 0;
  const pendingApprovalsCount = pendingInboxCount?.salesOpsTotal ?? 0;

  const usesSpecializedMarketingChat =
    sectionMode === "marketing" &&
    (activeTab === "foundations" || activeTab === "campaigns");

  const appAreaChat = useAppAreaChat({
    wsId,
    sectionMode,
    isMarketingOrCreative,
    usesSpecializedMarketingChat,
    searchParams,
    setSearchParams,
    rightPane,
  });

  const foundationsBridge = useFoundationsChatBridge({
    wsId,
    sectionMode,
    activeTab,
    searchParams,
    setSearchParams,
    isMobileOrTablet,
    rightPane,
    onOpenMobileChat: openMobileChat,
    onBumpFocusComposer: bumpFocusComposer,
  });

  const briefsBridge = useBriefsChatBridge({
    wsId,
    sectionMode,
    activeTab,
    searchParams,
    isMobileOrTablet,
    rightPane,
    onOpenMobileChat: openMobileChat,
    onBumpFocusComposer: bumpFocusComposer,
  });

  const campaignsBridge = useCampaignsChatBridge({
    wsId,
    sectionMode,
    activeTab,
    appRoomId: appAreaChat.appRoomId,
    searchParams,
    setSearchParams,
    location,
    navigate,
    isMobileOrTablet,
    rightPane,
    onOpenMobileChat: openMobileChat,
    onBumpFocusComposer: bumpFocusComposer,
  });

  const handleTabChange = useCallback(
    (next: string) => {
      const tab = parseTab(next);
      if (!tab) return;
      setStudioFocused(false);
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", tab);
          if (tab !== "inbox") {
            params.delete("contactId");
            params.delete("conversation");
          }
          if (tab !== "foundations") {
            params.delete("doc");
            params.delete("session");
          }
          if (tab !== "briefs") {
            params.delete("brief");
          }
          if (tab !== "foundations" && tab !== "pipeline") {
            params.delete("view");
          } else if (tab === "foundations" && params.get("view") !== "playbook") {
            params.delete("view");
          } else if (tab === "pipeline" && params.get("view") !== "tickets") {
            params.delete("view");
          }
          if (tab !== "campaigns") {
            params.delete("campaign");
            params.delete("canvas");
            params.delete("card");
          }
          // Clear stale campaign cross-studio handoff params on manual tab switches
          params.delete("campaignRoomId");
          params.delete("campaignName");
          params.delete("slotId");
          params.delete("utm");
          params.delete("draftTitle");
          params.delete("draftGoal");
          params.delete("draftHook");
          params.delete("draftCta");
          params.delete("section");
          params.delete("broadcast");
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const directives = useCrmFollowDirectives({
    wsId,
    sectionMode,
    activeTab,
    allowedTabs,
    setSearchParams,
    navigate,
    rightPane,
    bridge,
    isMobileOrTablet,
    onOpenMobileChat: openMobileChat,
    onQueueChatPrompt: setQueuedChatPrompt,
    onBumpFocusComposer: bumpFocusComposer,
    onTabChange: handleTabChange,
  });

  const { setInboxCommand, setHighlightContactId } = directives;

  const handleOpenChat = useCallback(
    (contactId: Id<"crmContacts">) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "inbox");
          params.set("contactId", contactId);
          params.delete("conversation");
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleOpenConversation = useCallback(
    (conversationId: Id<"crmConversations">, contactId: Id<"crmContacts">) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "inbox");
          params.set("contactId", contactId);
          params.set("conversation", conversationId);
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handlePipelineViewChange = useCallback(
    (nextView: "sales" | "tickets") => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (nextView === "tickets") {
            params.set("view", "tickets");
          } else {
            params.delete("view");
          }
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleOpenTickets = useCallback(() => {
    setStudioFocused(false);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set("tab", "pipeline");
        params.set("view", "tickets");
        params.delete("contactId");
        params.delete("conversation");
        params.delete("doc");
        params.delete("session");
        params.delete("brief");
        params.delete("campaign");
        params.delete("canvas");
        return params;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const handleOpenBriefsTab = useCallback(
    () => {
      setStudioFocused(false);
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "campaigns");
          params.delete("doc");
          params.delete("session");
          params.delete("view");
          params.delete("brief");
          params.delete("contactId");
          params.delete("conversation");
          return params;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleOpenChatWithDraft = useCallback(
    (contactId: Id<"crmContacts">, draftReply: string) => {
      setInboxCommand({
        id: `booking-wa-${Date.now()}`,
        contactId,
        draftReply,
      });
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "inbox");
          params.set("contactId", contactId);
          params.delete("conversation");
          return params;
        },
        { replace: true },
      );
    },
    [setInboxCommand, setSearchParams],
  );

  const handleScheduleFromContact = useCallback(
    (contact: {
      contactId: Id<"crmContacts">;
      name: string;
      phone?: string;
      email?: string;
    }) => {
      setPrefillBooking({
        id: `contact-book-${Date.now()}`,
        ...contact,
      });
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "bookings");
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleOpenContact360 = useCallback(
    (contactId: Id<"crmContacts">, orderedIds?: Id<"crmContacts">[]) => {
      setCompany360Id(null);
      setContact360State({ id: contactId, orderedIds });
    },
    [],
  );

  const handleOpenCompany360 = useCallback((companyId: Id<"crmCompanies">) => {
    setContact360State(null);
    setCompany360Id(companyId);
  }, []);

  const handleViewInPipeline = useCallback(
    (contactId: Id<"crmContacts">) => {
      setHighlightContactId(contactId);
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "pipeline");
          params.delete("view");
          params.delete("contactId");
          params.delete("conversation");
          return params;
        },
        { replace: true },
      );
    },
    [setHighlightContactId, setSearchParams],
  );

  const parkStudioPrompt = useCallback(
    (prompt?: string) => {
      if (isMobileOrTablet) {
        setMobileChatOpen(true);
      } else {
        rightPane?.setOpen(true);
      }
      if (prompt?.trim()) {
        setQueuedChatPrompt({
          id: `park-${Date.now()}`,
          text: prompt.trim(),
          autoSend: false,
        });
      }
      setFocusComposerSignal((n) => n + 1);
    },
    [isMobileOrTablet, rightPane],
  );

  const sendStudioPrompt = useCallback(
    (prompt: string) => {
      const clean = prompt.trim();
      if (!clean) return;
      if (isMobileOrTablet) {
        setMobileChatOpen(true);
      } else {
        rightPane?.setOpen(true);
      }
      setQueuedChatPrompt({
        id: `studio-go-${Date.now()}`,
        text: clean,
        autoSend: true,
      });
      setFocusComposerSignal((n) => n + 1);
    },
    [isMobileOrTablet, rightPane],
  );

  const greetStudioGia = useCallback(
    (focusedLabel: string) => {
      if (isMobileOrTablet) {
        setMobileChatOpen(true);
      } else {
        rightPane?.setOpen(true);
      }
      const cleanLabel = focusedLabel.trim() || "this screen";
      setQueuedChatPrompt({
        id: `studio-greet-${Date.now()}`,
        text: "",
        localGreeting: `What would you like to do with ${cleanLabel}?`,
        autoSend: false,
      });
      setFocusComposerSignal((n) => n + 1);
    },
    [isMobileOrTablet, rightPane],
  );

  const crmPageContext = useMemo(
    () =>
      buildCrmPageContext({
        sectionMode,
        isMarketingOrCreative,
        getSalesOpsLabel,
        activeTab,
        pipelineView,
        ticketSummary,
        inboxAttentionCount,
        pendingApprovalsCount,
        studioContexts: {
          automations: automationStudioContext,
          links: linkStudioContext,
          forms: formStudioContext,
          chatbots: chatbotStudioContext,
          broadcasts: broadcastStudioContext,
          landing: landingStudioContext,
          social: socialStudioContext,
          calendar: calendarStudioContext,
          documents: documentsStudioContext,
          bookings: bookingStudioContext,
          inbox: inboxContext,
        },
        followMeEnabled: directives.followMeEnabled,
      }),
    [
      sectionMode,
      isMarketingOrCreative,
      getSalesOpsLabel,
      activeTab,
      pipelineView,
      ticketSummary,
      inboxAttentionCount,
      pendingApprovalsCount,
      automationStudioContext,
      linkStudioContext,
      formStudioContext,
      chatbotStudioContext,
      broadcastStudioContext,
      landingStudioContext,
      socialStudioContext,
      calendarStudioContext,
      documentsStudioContext,
      bookingStudioContext,
      inboxContext,
      directives.followMeEnabled,
    ],
  );

  const topBarBreadcrumbItems = useMemo(
    () =>
      buildGrowthBreadcrumbs({
        sectionMode,
        activeTab,
        getSalesOpsLabel,
        onTabChange: handleTabChange,
        isFoundationsActive: foundationsBridge.isFoundationsActive,
        isPlaybookView: foundationsBridge.isPlaybookView,
        selectedFoundationStageTitle: foundationsBridge.selectedFoundationStageTitle,
        onBackToStrategyRoom: foundationsBridge.handleBackToStrategyRoom,
        onSelectFoundationStage: foundationsBridge.handleSelectFoundationStage,
        isCampaignsActive: campaignsBridge.isCampaignsActive,
        selectedCampaignRoomId: campaignsBridge.selectedCampaignRoomId,
        selectedCampaignRoomName: campaignsBridge.selectedCampaignRoom?.name,
        onSelectCampaign: campaignsBridge.handleSelectCampaign,
      }),
    [
      sectionMode,
      activeTab,
      getSalesOpsLabel,
      handleTabChange,
      foundationsBridge.isFoundationsActive,
      foundationsBridge.isPlaybookView,
      foundationsBridge.selectedFoundationStageTitle,
      foundationsBridge.handleBackToStrategyRoom,
      foundationsBridge.handleSelectFoundationStage,
      campaignsBridge.isCampaignsActive,
      campaignsBridge.selectedCampaignRoomId,
      campaignsBridge.selectedCampaignRoom?.name,
      campaignsBridge.handleSelectCampaign,
    ],
  );

  const activeCustomizableArea: CustomizableAreaKey | null = isCustomizableAreaKey(activeTab)
    ? activeTab
    : null;
  const activeAreaLabel = activeCustomizableArea
    ? AREA_FIRST_VISIT_GUIDES[activeCustomizableArea].canRenameTab
      ? getSalesOpsLabel(
          activeCustomizableArea as
            | "inbox"
            | "pipeline"
            | "contacts"
            | "bookings"
            | "catalog"
            | "automations",
        )
      : AREA_FIRST_VISIT_GUIDES[activeCustomizableArea].defaultLabel
    : "";
  const activeAreaCounts =
    activeCustomizableArea && areaSampleStatus
      ? areaSampleStatus.areas[activeCustomizableArea]
      : null;
  const dismissedGuides = workspaceDefaults?.dismissedAreaGuides ?? [];
  const activeGuideMeta = activeCustomizableArea
    ? AREA_FIRST_VISIT_GUIDES[activeCustomizableArea]
    : null;
  const giaFirstVisitMode: "populated" | "empty" | null = (() => {
    if (
      !activeCustomizableArea ||
      !activeAreaCounts ||
      dismissedGuides.includes(activeCustomizableArea) ||
      (activeCustomizableArea === "campaigns" && campaignsBridge.selectedCampaignRoomId)
    ) {
      return null;
    }
    if (activeAreaCounts.total === 0) return "empty";
    if (activeAreaCounts.demo > 0 || activeGuideMeta?.canRenameTab) {
      return "populated";
    }
    return null;
  })();

  const handleFirstVisitPrompt = useCallback(
    (prompt: string) => {
      if (activeCustomizableArea === "campaigns") {
        campaignsBridge.handleAskCampaignHomeAssistant(prompt);
        return;
      }
      sendStudioPrompt(prompt);
    },
    [activeCustomizableArea, campaignsBridge, sendStudioPrompt],
  );

  const firstVisitGreeting =
    giaFirstVisitMode && activeCustomizableArea ? (
      <GiaAreaWelcomeCard
        key={`${wsId}:${activeCustomizableArea}:${giaFirstVisitMode}`}
        workspaceId={wsId}
        companyName={workspace?.name ?? "your company"}
        area={activeCustomizableArea}
        areaLabel={activeAreaLabel}
        mode={giaFirstVisitMode}
        hasSampleData={Boolean(activeAreaCounts && activeAreaCounts.demo > 0)}
        isViewer={workspace?.role === "viewer"}
        onSendPrompt={handleFirstVisitPrompt}
      />
    ) : undefined;

  const chatPanel = (
    <GrowthChatPanel
      wsId={wsId}
      isFoundationsActive={foundationsBridge.isFoundationsActive}
      isPlaybookView={foundationsBridge.isPlaybookView}
      selectedFoundationStageId={foundationsBridge.selectedFoundationStageId}
      foundationsRoom={foundationsBridge.foundationsRoom}
      foundationsChatState={foundationsBridge.foundationsChatState}
      activeFoundationCanvasId={foundationsBridge.activeFoundationCanvasId}
      queuedFoundationPrompt={foundationsBridge.queuedFoundationPrompt}
      onClearQueuedFoundationPrompt={foundationsBridge.clearQueuedFoundationPrompt}
      onSelectFoundationsThread={foundationsBridge.handleSelectFoundationsThread}
      foundationsPageContext={foundationsBridge.foundationsPageContext}
      isBriefsActive={briefsBridge.isBriefsActive}
      briefsRoom={briefsBridge.briefsRoom}
      briefsChatState={briefsBridge.briefsChatState}
      queuedBriefPrompt={briefsBridge.queuedBriefPrompt}
      onClearQueuedBriefPrompt={briefsBridge.clearQueuedBriefPrompt}
      onSelectBriefsThread={briefsBridge.handleSelectBriefsThread}
      briefsPageContext={briefsBridge.briefsPageContext}
      isCampaignsActive={campaignsBridge.isCampaignsActive}
      selectedCampaignRoomId={campaignsBridge.selectedCampaignRoomId}
      selectedCampaignCanvasId={campaignsBridge.selectedCampaignCanvasId}
      campaignsChatRoom={campaignsBridge.campaignsChatRoom}
      campaignsChatState={campaignsBridge.campaignsChatState}
      queuedCampaignPrompt={campaignsBridge.queuedCampaignPrompt}
      onClearQueuedCampaignPrompt={campaignsBridge.clearQueuedCampaignPrompt}
      onSelectCampaignsThread={campaignsBridge.handleSelectCampaignsThread}
      campaignsPageContext={campaignsBridge.campaignsPageContext}
      appRoomId={appAreaChat.appRoomId}
      appAreaKey={appAreaChat.appAreaKey}
      room={appAreaChat.room}
      threadId={appAreaChat.threadId}
      onSelectThread={appAreaChat.handleSelectThread}
      queuedChatPrompt={queuedChatPrompt}
      onClearQueuedChatPrompt={clearQueuedChatPrompt}
      crmPageContext={crmPageContext}
      focusComposerSignal={focusComposerSignal}
      onPendingCrmDirective={directives.handlePendingCrmDirective}
      onJumpToCrmDirective={directives.applyCrmDirective}
      onExternalBuildPatch={directives.handleExternalBuildPatch}
      firstVisitGreeting={firstVisitGreeting}
    />
  );

  if (
    sectionMode === "marketing" &&
    (requestedTab === "landing" ||
      requestedTab === "social" ||
      requestedTab === "calendar" ||
      requestedTab === "documents")
  ) {
    return <Navigate replace to={`/w/${wsId}/creative-social?tab=${requestedTab}`} />;
  }

  if (isSectionHidden) {
    const sectionLabel =
      sectionMode === "creative_social"
        ? "Creative & Social Media"
        : sectionMode === "marketing"
          ? "Marketing"
          : sectionMode === "sales_ops"
            ? "Sales & Operations"
            : "This section";
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <TopBar
          hideGlobalToggle={isMobileOrTablet}
          title={<TopBarBreadcrumb items={[{ label: sectionLabel }]} />}
        />
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-sm space-y-3 rounded-xl border bg-card p-6 text-center">
            <h2 className="text-base font-semibold">{sectionLabel} is hidden</h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              An admin turned this section off in Workspace Modules. No data was
              deleted — you can turn it back on anytime.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cursor-pointer"
                onClick={() => navigate(`/w/${wsId}`)}
              >
                Back to Home
              </Button>
              <Button
                type="button"
                size="sm"
                className="cursor-pointer"
                onClick={() => navigate(`/w/${wsId}/settings?tab=modules`)}
              >
                Open Workspace Modules
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          hideGlobalToggle={isMobileOrTablet}
          title={<TopBarBreadcrumb items={topBarBreadcrumbItems} />}
        >
          {isMobileOrTablet && (
            <GrowthMobileChatSheet
              open={mobileChatOpen}
              onOpenChange={setMobileChatOpen}
              sectionMode={sectionMode}
            >
              {chatPanel}
            </GrowthMobileChatSheet>
          )}
        </TopBar>

        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-0"
        >
          {(!studioFocused || !isMarketingOrCreative) && (
            <GrowthTabBar
              allowedTabs={allowedTabs}
              getSalesOpsLabel={getSalesOpsLabel}
              inboxAttentionCount={inboxAttentionCount}
              pendingApprovalsCount={pendingApprovalsCount}
            />
          )}

          {activeCustomizableArea && activeAreaCounts && activeAreaCounts.demo > 0 && (
            <SampleDataBanner
              workspaceId={wsId}
              area={activeCustomizableArea}
              areaLabel={activeAreaLabel}
              demoCount={activeAreaCounts.demo}
              isViewer={workspace?.role === "viewer"}
            />
          )}

          {activeTab !== "campaigns" && (
            <CampaignReturnBar
              workspaceId={wsId}
              assetKind={
                activeTab === "landing"
                  ? "landing_page"
                  : activeTab === "forms"
                    ? "lead_form"
                    : activeTab === "links"
                      ? "rotator_link"
                      : activeTab === "chatbots"
                        ? "chatbot"
                        : activeTab === "social"
                          ? "social_post"
                          : activeTab === "broadcasts"
                            ? "broadcast"
                            : undefined
              }
              assetId={
                activeTab === "landing"
                  ? searchParams.get("page")
                  : activeTab === "forms"
                    ? searchParams.get("form")
                    : activeTab === "links"
                      ? searchParams.get("link")
                      : activeTab === "chatbots"
                        ? searchParams.get("bot")
                        : activeTab === "social"
                          ? searchParams.get("post")
                          : activeTab === "broadcasts"
                            ? searchParams.get("broadcast")
                            : null
              }
            />
          )}

          <TabsContent value="overview" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "overview" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                {sectionMode === "marketing" ? (
                  <MarketingOverviewTab
                    workspaceId={wsId}
                    onOpenFoundations={foundationsBridge.handleOpenFullPlaybook}
                    onOpenStrategyRoom={() => handleTabChange("foundations")}
                    onOpenCampaigns={() => handleTabChange("campaigns")}
                    onOpenTab={(tab) => handleTabChange(tab)}
                  />
                ) : (
                  <SalesOpsOverviewTab
                    workspaceId={wsId}
                    allowedTabs={allowedTabs}
                    getLabel={getSalesOpsLabel}
                    onNavigateTab={(tab) => handleTabChange(tab)}
                    onOpenConversation={handleOpenConversation}
                    onOpenTickets={handleOpenTickets}
                    onOpenTicket={(id) => setActiveTicketId(id)}
                  />
                )}
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="foundations" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "foundations" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                {foundationsBridge.isPlaybookView ? (
                  <div className="flex h-full min-h-0 flex-col">
                    <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b bg-muted/10 px-4">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={foundationsBridge.handleBackToStrategyRoom}
                        className="h-7 cursor-pointer gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <ArrowLeft className="size-3.5" />
                        <span>Back to Strategy Room</span>
                      </Button>
                      <ReferenceGuidanceButton workspaceId={wsId} />
                    </div>
                    <div className="min-h-0 flex-1 overflow-hidden">
                      <FoundationsTab
                        workspaceId={wsId}
                        room={foundationsBridge.marketingProjects?.evergreen}
                        canvasItems={foundationsBridge.foundationsCanvasItems}
                        selectedStageId={foundationsBridge.selectedFoundationStageId}
                        onSelectStage={foundationsBridge.handleSelectFoundationStage}
                        onAskGrowthAssistant={foundationsBridge.handleAskGrowthAssistant}
                        onActiveCanvasChange={foundationsBridge.setActiveFoundationCanvasId}
                        presentationChatPanel={chatPanel}
                        onPresentingChange={setMarketingPresenting}
                      />
                    </div>
                  </div>
                ) : (
                  <StrategyRoomTab
                    workspaceId={wsId}
                    workspaceName={session?.workspace?.name ?? "Your Business"}
                    canEdit={Boolean(
                      foundationsBridge.myStrategyMembership &&
                        foundationsBridge.myStrategyMembership.role !== "viewer",
                    )}
                    vaultDocs={foundationsBridge.strategyVaultDocs}
                    scanDefaults={foundationsBridge.strategyScanDefaults}
                    presentationChatPanel={chatPanel}
                    onPresentingChange={setMarketingPresenting}
                    onStartScan={foundationsBridge.handleStartStrategyScan}
                    onOpenFullPlaybook={foundationsBridge.handleOpenFullPlaybook}
                    onOpenBriefsTab={handleOpenBriefsTab}
                    onAskAssistant={foundationsBridge.handleAskStrategyAssistant}
                  />
                )}
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="campaigns" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "campaigns" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <CampaignsTab
                  workspaceId={wsId}
                  selectedCampaignRoomId={campaignsBridge.selectedCampaignRoomId}
                  selectedCanvasItemId={campaignsBridge.selectedCampaignCanvasId}
                  activeCampaignChatThreadId={campaignsBridge.campaignsChatState?.threadId}
                  onSelectCampaign={campaignsBridge.handleSelectCampaign}
                  onSelectCanvasItem={campaignsBridge.handleSelectCampaignCanvasItem}
                  onAskGrowthAssistant={campaignsBridge.handleAskCampaignAssistant}
                  onAskCampaignHomeAssistant={campaignsBridge.handleAskCampaignHomeAssistant}
                  onActiveFunnelContextChange={campaignsBridge.setActiveFunnelContext}
                  onOpenFoundations={() => handleTabChange("foundations")}
                  presentationChatPanel={chatPanel}
                  onPresentingChange={setMarketingPresenting}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="landing" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "landing" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <LandingPagesTab
                  workspaceId={wsId}
                  pendingExternalPatch={
                    directives.pendingExternalPatch?.targetTab === "crm-landing"
                      ? directives.pendingExternalPatch
                      : null
                  }
                  onConsumeExternalPatch={() => directives.setPendingExternalPatch(null)}
                  onStudioContextChange={setLandingStudioContext}
                  onStudioModeChange={setStudioFocused}
                  onQueuePrompt={(prompt) => parkStudioPrompt(prompt)}
                  onStartGiaGuided={sendStudioPrompt}
                  onOpenBlankStudio={() => {
                    if (isMobileOrTablet) {
                      setMobileChatOpen(true);
                    } else {
                      rightPane?.setOpen(true);
                    }
                    setQueuedChatPrompt({
                      id: `lp-blank-${Date.now()}`,
                      text: "",
                      autoSend: false,
                      startNewChat: true,
                    });
                    setFocusComposerSignal((n) => n + 1);
                  }}
                  onStartInterview={(prompt, opts) => {
                    if (isMobileOrTablet) {
                      setMobileChatOpen(true);
                    } else {
                      rightPane?.setOpen(true);
                    }
                    setQueuedChatPrompt({
                      id: `lp-int-${Date.now()}`,
                      text: prompt,
                      ...(opts?.imageDataUrl ? { imageDataUrl: opts.imageDataUrl } : {}),
                      autoSend: true,
                      startNewChat: true,
                    });
                    setFocusComposerSignal((n) => n + 1);
                  }}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="social" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "social" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <SocialTab
                  workspaceId={wsId}
                  onStudioContextChange={setSocialStudioContext}
                  onStudioModeChange={setStudioFocused}
                  onQueuePrompt={(prompt) => parkStudioPrompt(prompt)}
                  onStartGiaGuided={sendStudioPrompt}
                  onGreetGia={greetStudioGia}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="calendar" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "calendar" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <PostingCalendarTab
                  workspaceId={wsId}
                  onStudioContextChange={setCalendarStudioContext}
                  onFocusCopilot={(prompt) => parkStudioPrompt(prompt)}
                  onStartGiaGuided={sendStudioPrompt}
                  onGreetGia={greetStudioGia}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="documents" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "documents" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <DocumentsStudioTab
                  workspaceId={wsId}
                  pendingExternalPatch={
                    directives.pendingExternalPatch?.targetTab === "crm-documents"
                      ? directives.pendingExternalPatch
                      : null
                  }
                  onConsumeExternalPatch={() => directives.setPendingExternalPatch(null)}
                  onStudioContextChange={setDocumentsStudioContext}
                  onStudioModeChange={setStudioFocused}
                  onQueuePrompt={(prompt) => parkStudioPrompt(prompt)}
                  onStartGiaGuided={sendStudioPrompt}
                  onGreetGia={greetStudioGia}
                  onSendReferenceToGia={(prompt, imageDataUrl, opts) => {
                    if (isMobileOrTablet) {
                      setMobileChatOpen(true);
                    } else {
                      rightPane?.setOpen(true);
                    }
                    setQueuedChatPrompt({
                      id: `doc-ref-${Date.now()}`,
                      text: prompt,
                      imageDataUrl,
                      autoSend: true,
                      startNewChat: opts?.startNewChat ?? false,
                    });
                    setFocusComposerSignal((n) => n + 1);
                  }}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="inbox" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "inbox" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <InboxTab
                  workspaceId={wsId}
                  initialContactId={selectedContactId}
                  initialConversationId={selectedConversationIdParam}
                  copilotCommand={directives.inboxCommand}
                  onContextChange={setInboxContext}
                  onOpenContact360={handleOpenContact360}
                  onViewInPipeline={handleViewInPipeline}
                  onOpenTicket={(id) => setActiveTicketId(id)}
                  onAskCopilot={(prompt) => parkStudioPrompt(prompt)}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="pipeline" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "pipeline" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <PipelineTab
                  workspaceId={wsId}
                  onOpenChat={handleOpenChat}
                  onOpenContact360={handleOpenContact360}
                  onOpenCompany360={handleOpenCompany360}
                  onAskCopilot={(prompt) => parkStudioPrompt(prompt)}
                  highlightContactId={directives.highlightContactId}
                  pipelineView={pipelineView}
                  onPipelineViewChange={handlePipelineViewChange}
                  onOpenTicket={(id) => setActiveTicketId(id)}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="contacts" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "contacts" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <ContactsTab
                  workspaceId={wsId}
                  customerType={workspace?.customerType}
                  onOpenChat={handleOpenChat}
                  onOpenContact360={handleOpenContact360}
                  onOpenCompany360={handleOpenCompany360}
                  onViewInPipeline={handleViewInPipeline}
                  onAskCopilot={(prompt) => parkStudioPrompt(prompt)}
                  highlightContactId={directives.highlightContactId}
                  copilotSearch={directives.contactsSearch}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="links" className="mt-0 min-h-0 flex-1 overflow-auto">
            {activeTab === "links" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <LinksTab
                  workspaceId={wsId}
                  highlightLabel={directives.highlightLabel}
                  copilotDesignDraft={directives.rotatorDesignDraft}
                  onStudioContextChange={setLinkStudioContext}
                  onStudioModeChange={setStudioFocused}
                  onFocusCopilot={(prompt) => parkStudioPrompt(prompt)}
                  onStartGiaGuided={sendStudioPrompt}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="forms" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "forms" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <FormsTab
                  workspaceId={wsId}
                  onStudioContextChange={setFormStudioContext}
                  onStudioModeChange={setStudioFocused}
                  onFocusCopilot={(prompt) => parkStudioPrompt(prompt)}
                  onStartGiaGuided={sendStudioPrompt}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="chatbots" className="mt-0 min-h-0 flex-1 overflow-auto">
            {activeTab === "chatbots" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <ChatbotsTab
                  workspaceId={wsId}
                  onStudioContextChange={setChatbotStudioContext}
                  onStudioModeChange={setStudioFocused}
                  onFocusCopilot={(prompt) => parkStudioPrompt(prompt)}
                  onStartGiaGuided={sendStudioPrompt}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="bookings" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "bookings" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <BookingsTab
                  workspaceId={wsId}
                  prefillBooking={prefillBooking}
                  onOpenContact360={handleOpenContact360}
                  onOpenChat={handleOpenChat}
                  onOpenChatWithDraft={handleOpenChatWithDraft}
                  onStudioContextChange={setBookingStudioContext}
                  onGreetGia={greetStudioGia}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="broadcasts" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "broadcasts" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <BroadcastsTab
                  workspaceId={wsId}
                  copilotDraft={directives.broadcastDraft}
                  highlightLabel={directives.highlightLabel}
                  onFocusCopilot={(prompt) => parkStudioPrompt(prompt)}
                  onStudioContextChange={setBroadcastStudioContext}
                  onStudioModeChange={setStudioFocused}
                  onStartGiaGuided={sendStudioPrompt}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="automations" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "automations" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <AutomationsTab
                  workspaceId={wsId}
                  view={directives.automationView}
                  onViewChange={directives.setAutomationView}
                  draft={directives.automationDraft}
                  onDraftChange={directives.setAutomationDraft}
                  dirty={directives.automationDirty}
                  onDirtyChange={directives.setAutomationDirty}
                  aiNotice={directives.automationAiNotice}
                  onAiNoticeChange={directives.setAutomationAiNotice}
                  onStartInChat={directives.handleStartAutomationInChat}
                  onStudioContextChange={setAutomationStudioContext}
                  onGreetGia={greetStudioGia}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="approvals" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "approvals" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <ApprovalsQueueTab workspaceId={wsId} />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="catalog" className="mt-0 min-h-0 flex-1 overflow-hidden">
            {activeTab === "catalog" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <CatalogTab
                  workspaceId={wsId}
                  onStartGiaGuided={sendStudioPrompt}
                  onGreetGia={greetStudioGia}
                />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="settings" className="mt-0 min-h-0 flex-1 overflow-auto">
            {activeTab === "settings" && (
              <Suspense fallback={<TabPanelSkeleton />}>
                <SettingsTab workspaceId={wsId} />
              </Suspense>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {!isMobileOrTablet && !marketingPresenting && rightPane?.open !== false && (
        <ResizableRightPane ariaLabel="CRM Team Chat">{chatPanel}</ResizableRightPane>
      )}

      {!isMarketingOrCreative && (
        <GrowthEntityDrawers
          wsId={wsId}
          contact360State={contact360State}
          onSelectContact360Id={(nextId) =>
            setContact360State((prev) =>
              nextId ? { id: nextId, orderedIds: prev?.orderedIds } : null,
            )
          }
          company360Id={company360Id}
          onCloseCompany360={() => setCompany360Id(null)}
          activeTicketId={activeTicketId}
          onOpenTicket={(id) => setActiveTicketId(id)}
          onCloseTicket={() => setActiveTicketId(null)}
          resolveTicketTarget={resolveTicketTarget}
          onRequestResolveTicket={(target) => {
            setActiveTicketId(null);
            setResolveTicketTarget(target);
          }}
          onCloseResolveTicket={() => setResolveTicketTarget(null)}
          onOpenChat={handleOpenChat}
          onOpenContact360={handleOpenContact360}
          onOpenCompany360={handleOpenCompany360}
          onViewInPipeline={handleViewInPipeline}
          onScheduleFromContact={handleScheduleFromContact}
          onAskCopilot={(prompt) => parkStudioPrompt(prompt)}
        />
      )}
    </div>
  );
}
