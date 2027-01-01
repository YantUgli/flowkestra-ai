import { Suspense, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { NavLink, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft,
  Construction,
  FlaskConical,
  MessageSquare,
  Plus,
  Rocket,
  Settings,
} from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Tabs as TabsPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet.tsx";
import { useMediaQuery } from "@/hooks/use-mobile.ts";
import AgentSwitcher from "../_components/agent-switcher.tsx";
import TestChatPanel from "./_components/test-chat/test-chat-panel.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  DEFAULT_SECTION,
  LEGACY_SECTION_REDIRECTS,
  findSection,
  getSectionDisplay,
  getVisibleAgentNav,
} from "@/lib/agent-nav.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import TopBar, { SubTopBar, TopBarBreadcrumb } from "../_components/top-bar.tsx";
import ResizableRightPane from "../_components/resizable-right-pane.tsx";
import WorkspaceOfficeChatPanel from "../_components/workspace-office-chat-panel.tsx";
import { useFreshRoomThread } from "../_lib/use-fresh-room-thread.ts";
import { useOpenAgentBrief } from "../_lib/use-open-agent-brief.ts";
import { useStartGuidedAgentCreation } from "../_lib/use-start-guided-agent-creation.ts";
import { useRightPane, type AgentPaneTab } from "../_lib/use-right-pane.ts";
import { AgentDraftProvider } from "./_lib/agent-draft.tsx";
import { SECTION_VIEWS } from "./_lib/section-registry.ts";
import AgentRosterRail from "./_components/agent-roster-rail.tsx";
import DraftActions from "./_components/draft-actions.tsx";
import JobDescriptionView from "./_components/job-description-view.tsx";
import PushToClientDialog from "./_components/push-to-client-dialog.tsx";
import ProjectChatPanel from "../rooms/_components/project-chat-panel.tsx";

function ComingSoon() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Construction />
        </EmptyMedia>
        <EmptyTitle>Coming soon</EmptyTitle>
        <EmptyDescription>This section arrives in a future milestone.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export default function AgentPage() {
  const { workspaceId, roomId, agentId, section: sectionSlug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isProjectBuild = Boolean(roomId);
  const wsId = workspaceId as Id<"workspaces">;
  const rId = roomId as Id<"rooms"> | undefined;
  const isJobDescriptionMode = !sectionSlug;
  const agent = useQuery(api.agents.get, { agentId: agentId as Id<"agents"> });
  const projectRoom = useQuery(api.rooms.get, rId ? { roomId: rId } : "skip");
  const workspaceRosterAgents = useQuery(
    api.agents.list,
    isJobDescriptionMode && !rId && wsId ? { workspaceId: wsId } : "skip",
  );
  const roomRosterAgents = useQuery(
    api.agents.listByProjectRoom,
    isJobDescriptionMode && rId ? { roomId: rId } : "skip",
  );
  const rosterAgents = rId ? roomRosterAgents : workspaceRosterAgents;
  const section = findSection(sectionSlug);
  // Only one panel instance mounts at a time, so the chat isn't subscribed twice.
  const isMobileOrTablet = useMediaQuery("(max-width: 1023px)");
  // Lives above the section views so the open session survives section switches; tied to the agent it belongs to.
  const [chat, setChat] = useState<{ agentId: string; sessionId: Id<"testSessions"> | null }>({
    agentId: "",
    sessionId: null,
  });
  const [pushOpen, setPushOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const setArchived = useMutation(api.rooms.setArchived);
  const rightPane = useRightPane();
  const { openAgentBrief, openingAgentId } = useOpenAgentBrief(wsId);
  const { startGuidedHire, starting: startingGuidedHire } = useStartGuidedAgentCreation(wsId);
  const [localTab, setLocalTab] = useState<AgentPaneTab>("assistant");
  const activeTab = rightPane?.agentTab ?? localTab;
  const setActiveTab = rightPane?.setAgentTab ?? setLocalTab;
  const { threadId: effectiveThreadId, selectThread: setThreadId } = useFreshRoomThread(rId, {
    skip: !isProjectBuild || !projectRoom,
  });

  const agentBasePath = rId
    ? `/w/${workspaceId}/rooms/${rId}/agents/${agentId}`
    : `/w/${workspaceId}/agents/${agentId}`;

  if (
    sectionSlug &&
    Object.prototype.hasOwnProperty.call(LEGACY_SECTION_REDIRECTS, sectionSlug)
  ) {
    const legacy = LEGACY_SECTION_REDIRECTS[sectionSlug];
    const params = new URLSearchParams(location.search);
    if (legacy.defaultTab && !params.has("tab")) {
      params.set("tab", legacy.defaultTab);
    }
    const qs = params.toString();
    return <Navigate replace to={`${agentBasePath}/${legacy.slug}${qs ? `?${qs}` : ""}`} />;
  }

  if (sectionSlug && !section) {
    return <Navigate replace to={agentBasePath} />;
  }

  if (agent === undefined) {
    return (
      <div className="flex h-full flex-col">
        <TopBar title={<Skeleton className="h-5 w-32" />} />
        <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8 md:px-8">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  const View = section ? (SECTION_VIEWS[section.slug] ?? ComingSoon) : null;
  const sectionDisplay = section ? getSectionDisplay(section) : null;
  const setupTabs = getVisibleAgentNav().flatMap((g) => g.items);

  const handleAskChief = (prefill: string) => {
    setActiveTab("assistant");
    rightPane?.setOpen(true);
    if (isMobileOrTablet) setMobileSheetOpen(true);
    window.setTimeout(() => {
      const composer = document.querySelector<HTMLTextAreaElement>(
        'aside textarea, [aria-label="Test chat and Workspace Co-Pilot"] textarea, [data-slot="sheet-content"] textarea',
      );
      if (composer) {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLTextAreaElement.prototype,
          "value",
        )?.set;
        setter?.call(composer, prefill);
        composer.dispatchEvent(new Event("input", { bubbles: true }));
        composer.focus();
      }
    }, 60);
  };
  const handleToggleArchive = async () => {
    if (!rId || !projectRoom || archiving) return;
    setArchiving(true);
    try {
      const next = projectRoom.status !== "archived";
      await setArchived({ roomId: rId, archived: next });
      toast.success(next ? "Project archived" : "Project restored");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update project status"));
    } finally {
      setArchiving(false);
    }
  };

  const rightPanel = (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <div className="flex h-11 shrink-0 items-center border-b bg-background/60 px-2">
        <TabsPrimitive.Root
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as AgentPaneTab)}
          className="flex w-full"
        >
          <TabsPrimitive.List className="flex w-full items-center gap-1">
            <TabsPrimitive.Trigger
              value="test"
              className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=active]:bg-sidebar-accent data-[state=active]:font-semibold data-[state=active]:text-sidebar-accent-foreground data-[state=active]:shadow-[inset_2.5px_0_0_var(--primary)]"
            >
              <FlaskConical className="size-3.5 shrink-0" />
              <span className="truncate">Try {agent.name}</span>
            </TabsPrimitive.Trigger>
            <TabsPrimitive.Trigger
              value="assistant"
              className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=active]:bg-sidebar-accent data-[state=active]:font-semibold data-[state=active]:text-sidebar-accent-foreground data-[state=active]:shadow-[inset_2.5px_0_0_var(--primary)]"
            >
              {isProjectBuild ? (
                <>
                  <MessageSquare className="size-3.5 shrink-0" />
                  <span className="truncate">Project Chat</span>
                </>
              ) : (
                <>
                  <MessageSquare className="size-3.5 shrink-0" />
                  <span className="truncate">Ask GIA</span>
                </>
              )}
            </TabsPrimitive.Trigger>
          </TabsPrimitive.List>
        </TabsPrimitive.Root>
      </div>
      <div className="min-h-0 flex-1 [&>div>header]:h-11">
        {activeTab === "test" ? (
          <TestChatPanel
            agentName={agent.name}
            sessionId={chat.agentId === agent._id ? chat.sessionId : null}
            onSessionChange={(sessionId) => setChat({ agentId: agent._id, sessionId })}
          />
        ) : isProjectBuild && rId ? (
          <ProjectChatPanel
            workspaceId={wsId}
            roomId={rId}
            roomName={projectRoom?.name ?? "Project"}
            activeThreadId={effectiveThreadId}
            onSelectThread={setThreadId}
            participants={projectRoom?.participants ?? []}
            participantUserIds={projectRoom?.participantUserIds}
            currentPresenter={projectRoom?.currentPresenter}
            isArchived={projectRoom?.status === "archived"}
            archiving={archiving}
            onToggleArchive={() => void handleToggleArchive()}
            pageContext={{
              title: isJobDescriptionMode
                ? `${agent.name} · Job Description`
                : `${agent.name} · ${sectionDisplay?.label ?? "Agent Setup"}`,
              url: typeof window !== "undefined" ? window.location.href : undefined,
            }}
          />
        ) : (
          <WorkspaceOfficeChatPanel agentId={agent._id} agentName={agent.name} />
        )}
      </div>
    </div>
  );

  return (
    // Keyed by agent so switching agents resets the local draft.
    <AgentDraftProvider key={agent._id} agent={agent}>
      <div className="flex h-full min-h-0">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <TopBar
            hideGlobalToggle={isMobileOrTablet}
            title={
              <TopBarBreadcrumb
                items={
                  rId
                    ? [
                        { label: "Project Suites", to: `/w/${wsId}/rooms` },
                        { label: projectRoom?.name ?? "Project", to: `/w/${wsId}/rooms/${rId}` },
                        { label: agent.name },
                      ]
                    : [
                        { label: "Agents Roster", to: `/w/${wsId}/agents` },
                        { label: agent.name },
                      ]
                }
              />
            }
          >
            {isMobileOrTablet && (
              <Sheet open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
                <SheetTrigger asChild>
                  <Button size="sm" variant="secondary">
                    <FlaskConical className="size-3.5" /> Test &amp; Help
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
                  <SheetTitle className="sr-only">Agent assistant and test chat</SheetTitle>
                  <SheetDescription className="sr-only">
                    Chat with your current draft or ask GIA.
                  </SheetDescription>
                  {rightPanel}
                </SheetContent>
              </Sheet>
            )}
          </TopBar>
          <SubTopBar className="h-11 min-h-11 flex-nowrap justify-between gap-2 py-0">
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
              {isProjectBuild && (
                <Badge
                  variant="outline"
                  className="shrink-0 border-amber-500/40 bg-amber-500/15 font-semibold text-amber-600 dark:text-amber-400"
                >
                  PROJECT BUILD
                </Badge>
              )}
              {!isJobDescriptionMode && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 shrink-0 cursor-pointer gap-1.5 px-2.5 text-xs"
                    onClick={() => navigate(agentBasePath)}
                  >
                    <ArrowLeft className="size-3.5" />
                    <span>Job Description</span>
                  </Button>
                  <AgentSwitcher workspaceId={wsId} agentId={agent._id} roomId={rId} />
                </>
              )}
              <DraftActions />
              {isProjectBuild && (
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0 cursor-pointer gap-1.5"
                  onClick={() => setPushOpen(true)}
                >
                  <Rocket className="size-3.5 text-primary" /> Push to Client
                </Button>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {isJobDescriptionMode && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 shrink-0 cursor-pointer gap-1.5 px-2.5 text-xs"
                  onClick={() => navigate(`${agentBasePath}/${DEFAULT_SECTION}`)}
                >
                  <Settings className="size-3.5" />
                  <span>Agent Setup</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Create new agent"
                title="Hire a new AI teammate with GIA"
                disabled={startingGuidedHire}
                onClick={() =>
                  void startGuidedHire({
                    onOpenedInRightPane: () => {
                      if (isMobileOrTablet) setMobileSheetOpen(true);
                    },
                  })
                }
                className="h-7 shrink-0 cursor-pointer gap-1 border-border/80 bg-muted/40 px-2.5 text-xs text-foreground hover:bg-muted"
              >
                {startingGuidedHire ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Plus className="size-3.5" />
                )}
                <span>New</span>
              </Button>
            </div>
          </SubTopBar>
          {isJobDescriptionMode ? (
            <div className="@container flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
              <div className="max-h-56 overflow-x-hidden overflow-y-auto border-b bg-muted/15 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[680px]:w-[336px] @[880px]:w-[352px] @[480px]:shrink-0 @[480px]:border-r @[480px]:border-b-0">
                <AgentRosterRail
                  agents={rosterAgents}
                  activeAgentId={agent._id}
                  loadingAgentId={openingAgentId}
                  onSelect={(id) => {
                    if (id !== agent._id) {
                      void openAgentBrief(id, { roomId: rId });
                    }
                  }}
                  getHref={(id) =>
                    rId
                      ? `/w/${wsId}/rooms/${rId}/agents/${id}`
                      : `/w/${wsId}/agents/${id}`
                  }
                  headerLink={
                    rId
                      ? {
                          label: `Back to ${projectRoom?.name ?? "Project"}`,
                          to: `/w/${wsId}/rooms/${rId}`,
                        }
                      : undefined
                  }
                />
              </div>
              <div className="min-w-0 flex-1 overflow-auto">
                <JobDescriptionView
                  workspaceId={wsId}
                  roomId={rId}
                  onAskChief={handleAskChief}
                />
              </div>
              </div>
            </div>
          ) : section && sectionDisplay && View ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <nav
                aria-label="Agent setup sections"
                className="flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b bg-background/60 px-4 md:px-6"
              >
                {setupTabs.map((item) => {
                  const display = getSectionDisplay(item);
                  return (
                    <NavLink
                      key={item.slug}
                      to={`${agentBasePath}/${item.slug}`}
                      className={({ isActive }) =>
                        cn(
                          "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors",
                          isActive
                            ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                            : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                        )
                      }
                    >
                      <item.icon className="size-3.5 shrink-0" />
                      <span>{display.label}</span>
                      {item.badge && (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {item.badge}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </nav>
              <div className="min-w-0 flex-1 overflow-auto">
                <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
                  <div className="flex items-center gap-2">
                    <section.icon className="size-5 text-primary" />
                    <h1 className="font-serif text-2xl font-semibold tracking-tight">
                      {sectionDisplay.label}
                    </h1>
                  </div>
                  <p className="pt-1 pb-6 text-sm text-muted-foreground">
                    {sectionDisplay.description}
                  </p>
                  <Suspense
                    fallback={
                      <div className="space-y-4">
                        <Skeleton className="h-32 w-full" />
                        <Skeleton className="h-24 w-full" />
                      </div>
                    }
                  >
                    <View />
                  </Suspense>
                </div>
              </div>
            </div>
          ) : null}
        </div>
        {!isMobileOrTablet && rightPane?.open !== false && (
          <ResizableRightPane ariaLabel="Test chat and Workspace Co-Pilot">
            {rightPanel}
          </ResizableRightPane>
        )}
      </div>
      {isProjectBuild && (
        <PushToClientDialog
          open={pushOpen}
          onOpenChange={setPushOpen}
          agentId={agent._id}
          agentName={agent.name}
          sourceWorkspaceId={agent.workspaceId}
        />
      )}
    </AgentDraftProvider>
  );
}
