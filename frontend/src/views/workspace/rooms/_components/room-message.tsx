import { memo, useEffect, useState } from "react";
import { useMutation } from "convex/react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRightLeft, Brain, Check, Copy, CornerDownLeft, ExternalLink, Loader2, Sparkles, X } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";
import HumanAvatar from "@/components/human-avatar.tsx";
import MarkdownContent from "@/components/markdown-content.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import SentMessageQuotes from "@/components/sent-message-quotes.tsx";
import DirectPushFallback from "@/components/direct-push-fallback.tsx";
import { extractGrillMeMessage } from "@/lib/grill-me-options.ts";
import { GUIDED_TOUR_STOPS } from "@/convex/lib/onboarding_script.ts";
import { parseBrowserActions, type ProposedBrowserAction } from "@/sidepanel/browser-actions.ts";
import CrmCopilotCard, {
  type CrmFollowDirectiveItem,
  type CrmProposalItem,
  type CrmStepItem,
} from "./crm-copilot-card.tsx";
import WorkspaceProposalCards, {
  type RoomAssistantProposal,
  type WorkspaceNavDirectiveItem,
} from "./workspace-proposal-cards.tsx";
import IntegrationAccessCards from "@/components/integration-access-cards.tsx";
import OnboardingStepCard from "@/components/onboarding-step-card.tsx";
import AgentCreationStepCard from "@/components/agent-creation-step-card.tsx";
import StagedBlueprintCard from "@/components/staged-blueprint-card.tsx";
import { useOptionalGiaPopup } from "@/components/gia-guided-popup/use-gia-popup.ts";
import type { GuidedPopupDirectiveItem } from "@/components/gia-guided-popup/gia-popup-types.ts";
import UiActionPlanCard from "./ui-action-plan-card.tsx";
import SupportReportDraftCard from "./support-report-draft-card.tsx";
import BuilderGapCards from "./builder-gap-cards.tsx";
import GeneratedArtworkCards, {
  type GeneratedArtworkItem,
} from "./generated-artwork-cards.tsx";
import {
  CRM_STUDIO_BUILD_ROUTES,
  parseQuotedMessage,
  useOptionalWorkspaceEditorBridge,
} from "../../_lib/workspace-editor-bridge-core.ts";
import { useOptionalAgentCursor } from "../../_lib/agent-cursor-context.tsx";
import MessageTrace from "../../agent/_components/test-chat/message-trace.tsx";

function matchTourStopForMessage(text: string) {
  const trimmed = text.trim();
  if (!trimmed.startsWith("**Stop ")) return undefined;
  return GUIDED_TOUR_STOPS.find((stop) => trimmed.includes(`— ${stop.label}`));
}

export type RoomMessageView = FunctionReturnType<typeof api.rooms.listMessages>[number];

function TypingDots() {
  return (
    <span className="inline-flex gap-1 py-1" aria-label="Thinking">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-1.5 animate-pulse rounded-full bg-muted-foreground/60"
          style={{ animationDelay: `${i * 150}ms` }}
        />
      ))}
    </span>
  );
}

function LiveProgressStatus({ text }: { text: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex max-w-full items-center gap-2 rounded-full border border-border/60 bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground"
    >
      <span className="relative flex size-2 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/60 opacity-75" />
        <span className="relative inline-flex size-2 rounded-full bg-primary" />
      </span>
      <span className="truncate font-medium animate-pulse">{text}</span>
    </div>
  );
}

function isTransientToolProgress(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 120 || trimmed.includes("\n")) return false;
  if (/[*`[\]#]/.test(trimmed)) return false;
  return /(?:\.\.\.|…)$/.test(trimmed);
}

function MessageQuickActions({
  text,
  onPinMemory,
  onInsertText,
}: {
  text: string;
  onPinMemory?: (text: string) => Promise<void>;
  onInsertText?: (text: string) => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const [inserting, setInserting] = useState(false);
  const [pinning, setPinning] = useState(false);
  const [pinned, setPinned] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy text");
    }
  };

  const handleInsert = async () => {
    if (!onInsertText || !text.trim() || inserting) return;
    setInserting(true);
    try {
      await onInsertText(text);
    } finally {
      setInserting(false);
    }
  };

  const handlePin = async () => {
    if (!onPinMemory || pinning || pinned) return;
    setPinning(true);
    try {
      await onPinMemory(text);
      setPinned(true);
    } finally {
      setPinning(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1 pt-0.5">
      <button
        type="button"
        onClick={() => void handleCopy()}
        title="Copy reply"
        className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        {copied ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
        {copied ? "Copied" : "Copy"}
      </button>
      {onInsertText && (
        <button
          type="button"
          onClick={() => void handleInsert()}
          disabled={inserting || !text.trim()}
          title="Insert reply into the active text box on this page"
          className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          {inserting ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <CornerDownLeft className="size-3" />
          )}
          Insert
        </button>
      )}
      {onPinMemory && (
        <button
          type="button"
          onClick={() => void handlePin()}
          disabled={pinning || pinned}
          title="Save this reply to project notes"
          className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-60"
        >
          {pinning ? (
            <Spinner className="size-3" />
          ) : pinned ? (
            <Check className="size-3 text-emerald-500" />
          ) : (
            <Brain className="size-3" />
          )}
          {pinned ? "Saved" : "Save to notes"}
        </button>
      )}
    </div>
  );
}

const RoomMessage = memo(function RoomMessage({
  message,
  names,
  workspaceId,
  roomId,
  threadId,
  onNavigatePath,
  onPinMemory,
  onInsertText,
  renderBrowserProposal,
  onJumpToCrmDirective,
  onExternalBuildPatch,
  getPageContext,
  onSelectOption,
  onTypeOwnOption,
  disableOptions = false,
  typewriterReveal = false,
  isLatest: _isLatest = false,
  isLatestStepCard = true,
  isLatestCreationCard = true,
  currentUserId,
  currentUserNameFallback,
  isGroupRoom = false,
}: {
  message: RoomMessageView;
  names: string[];
  workspaceId?: Id<"workspaces">;
  roomId?: Id<"rooms">;
  threadId?: Id<"projectThreads">;
  onNavigatePath?: (path: string) => void;
  onPinMemory?: (text: string) => Promise<void>;
  onInsertText?: (text: string) => Promise<void>;
  renderBrowserProposal?: (
    proposal: ProposedBrowserAction,
    messageId: Id<"roomMessages">,
    senderName: string,
  ) => React.ReactNode;
  onJumpToCrmDirective?: (directive: CrmFollowDirectiveItem) => void;
  onExternalBuildPatch?: (payload: {
    pushId: string;
    patchJson: string;
    targetTab?: string;
  }) => boolean;
  getPageContext?: () => string;
  onSelectOption?: (optionText: string) => void;
  onTypeOwnOption?: () => void;
  disableOptions?: boolean;
  typewriterReveal?: boolean;
  isLatest?: boolean;
  isLatestStepCard?: boolean;
  isLatestCreationCard?: boolean;
  currentUserId?: Id<"users">;
  currentUserNameFallback?: string;
  isGroupRoom?: boolean;
}) {
  const fullLength = message.content.length;
  const [revealCount, setRevealCount] = useState<number>(() =>
    typewriterReveal ? 0 : fullLength,
  );
  const [typingIntro, setTypingIntro] = useState<boolean>(() => typewriterReveal);

  useEffect(() => {
    if (!typewriterReveal) return;
    let intervalId: number | undefined;
    const delayTimer = window.setTimeout(() => {
      setTypingIntro(false);
      intervalId = window.setInterval(() => {
        setRevealCount((prev) => {
          const next = prev + 6;
          if (next >= fullLength) {
            if (intervalId !== undefined) window.clearInterval(intervalId);
            return fullLength;
          }
          return next;
        });
      }, 18);
    }, 650);
    return () => {
      window.clearTimeout(delayTimer);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [typewriterReveal, fullLength, message._id]);

  const effectiveRevealCount = typewriterReveal ? revealCount : fullLength;
  const isTypingIntro = typewriterReveal && typingIntro;

  const navigate = useNavigate();
  const giaPopup = useOptionalGiaPopup();
  const startOnboardingTour = useMutation(api.onboarding.startOnboarding);
  const bridge = useOptionalWorkspaceEditorBridge();
  const agentCursor = useOptionalAgentCursor();
  const [activeWaypoint, setActiveWaypoint] = useState<string | null>(null);
  if (message.senderType === "system") {
    const isLeadNotice = message.content.endsWith("is now leading this chat.");
    return (
      <p
        className={
          isLeadNotice
            ? "mx-auto flex max-w-md items-center gap-1.5 rounded-full border border-primary/25 bg-primary/8 px-3 py-1 text-[11px] font-medium text-primary"
            : "mx-auto flex max-w-md items-start gap-1.5 rounded-md bg-muted px-3 py-1.5 text-xs text-muted-foreground"
        }
      >
        {isLeadNotice ? (
          <ArrowRightLeft className="size-3 shrink-0" />
        ) : (
          <AlertTriangle className="mt-px size-3.5 shrink-0" />
        )}{" "}
        {message.content}
      </p>
    );
  }
  const isLive = message.status === "pending" || message.status === "streaming";
  const isAgent = message.senderType === "agent";
  const parsedHuman = !isAgent ? parseQuotedMessage(message.content) : null;
  const rawRenderedContent = parsedHuman ? parsedHuman.displayText : message.content;
  const browserParsed =
    isAgent && renderBrowserProposal ? parseBrowserActions(rawRenderedContent) : null;
  const renderedContent = browserParsed ? browserParsed.displayContent : rawRenderedContent;
  const grillMe =
    isAgent && !isLive && renderedContent && onSelectOption
      ? extractGrillMeMessage(renderedContent)
      : null;
  const displayMarkdownContent =
    grillMe && grillMe.options.length > 0 ? grillMe.bodyText : renderedContent;
  const browserProposal = browserParsed?.proposal ?? null;
  const pendingBrowserBlock = browserParsed?.pendingBlock ?? false;
  const dp = (
    message as unknown as {
      directPush?: {
        id?: string;
        kind?: "text" | "build_patch";
        targetTab?: string;
        title?: string;
        content?: string;
        markdown?: string;
        status?: string;
      };
    }
  ).directPush;
  const crmMeta = message as unknown as {
    progress?: string;
    crmSteps?: CrmStepItem[];
    crmFollowDirective?: CrmFollowDirectiveItem;
    crmProposals?: CrmProposalItem[];
    proposals?: RoomAssistantProposal[];
    workspaceNavDirective?: WorkspaceNavDirectiveItem;
    generatedArtworks?: GeneratedArtworkItem[];
  };
  const explicitProgress = crmMeta.progress?.trim();
  const showContentAsProgress =
    isAgent &&
    isLive &&
    !explicitProgress &&
    Boolean(renderedContent) &&
    isTransientToolProgress(renderedContent);
  const fallbackText = dp?.content?.trim() || dp?.markdown?.trim();
  const showFallback =
    isAgent &&
    dp?.kind !== "build_patch" &&
    Boolean(fallbackText) &&
    (dp?.status === "fallback" ||
      (dp?.status === "pending" && !bridge?.canPushToCenterPane));
  const showBuildPatchFallback =
    isAgent &&
    dp?.kind === "build_patch" &&
    dp?.status === "fallback" &&
    Boolean(fallbackText);
  const buildPatchRouteInfo = dp?.targetTab
    ? CRM_STUDIO_BUILD_ROUTES[dp.targetTab]
    : undefined;
  const handleApplyFallbackBuildPatch = () => {
    if (!fallbackText) return;
    const retryPushId = `${dp?.id ?? `room:${message._id}`}:manual:${Date.now()}`;
    const payload = {
      pushId: retryPushId,
      patchJson: fallbackText,
      targetTab: dp?.targetTab,
    };
    if (bridge?.applyBuildPatch(payload)) return;
    if (onExternalBuildPatch?.(payload)) return;
    if (workspaceId && dp?.targetTab && buildPatchRouteInfo) {
      try {
        JSON.parse(fallbackText);
      } catch {
        toast.error("Could not read this studio update.");
        return;
      }
      bridge?.stagePendingBuildPatch?.(workspaceId, {
        pushId: retryPushId,
        patchJson: fallbackText,
        targetTab: dp.targetTab,
      });
      const targetUrl = `/w/${workspaceId}/${buildPatchRouteInfo.hub}?tab=${buildPatchRouteInfo.tab}`;
      if (onNavigatePath) {
        onNavigatePath(targetUrl);
      } else {
        navigate(targetUrl);
      }
      return;
    }
    toast.info("Open the matching Studio tab to apply this update.");
  };
  const tourStop =
    isAgent && !isLive ? matchTourStopForMessage(message.content) : undefined;
  const cursorVisible = Boolean(agentCursor?.cursorState.visible);
  const inlinePins =
    tourStop && agentCursor
      ? tourStop.cursorWaypoints.map((wp) => {
          const isActive = cursorVisible && activeWaypoint === wp.textMatch;
          return {
            label: wp.textMatch,
            active: isActive,
            onClick: () => {
              if (isActive) {
                setActiveWaypoint(null);
                agentCursor.finishActSession();
                return;
              }
              setActiveWaypoint(wp.textMatch);
              agentCursor.beginActSession("GIA", wp.thought, { sticky: true });
              void agentCursor.focusStageTarget({
                textMatch: wp.textMatch,
                thought: wp.thought,
                pulseClick: false,
                allowRightPane: wp.textMatch === "Invite",
              });
            },
          };
        })
      : undefined;
  const timestampLabel = new Date(message._creationTime).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const senderUserId = message.senderUserId;
  const isSelf =
    !isAgent &&
    Boolean(
      (currentUserId && senderUserId === currentUserId) ||
        (!senderUserId && currentUserNameFallback && message.senderName === currentUserNameFallback),
    );

  // Lane A: Current user — quiet right-aligned bubble with hover timestamp
  if (isSelf) {
    return (
      <div
        className="group ml-auto flex max-w-full items-end justify-end gap-1.5"
        data-quote-source={message.senderName}
      >
        <span className="shrink-0 pb-1 text-[10px] text-muted-foreground/70 tabular-nums opacity-0 transition-opacity group-hover:opacity-100">
          {timestampLabel}
        </span>
        <div
          title={`${message.senderName} · ${timestampLabel}`}
          className="max-w-[85%] space-y-1.5 rounded-2xl rounded-br-md bg-secondary px-3.5 py-2 text-xs leading-relaxed text-secondary-foreground"
        >
          {parsedHuman && <SentMessageQuotes quotes={parsedHuman.quotes} variant="flat" />}
          {renderedContent.trim() ? (
            <MarkdownContent
              text={renderedContent}
              highlightNames={names}
              streaming={false}
              className={message.status === "error" ? "text-destructive" : undefined}
            />
          ) : null}
          {message.status === "error" && (
            <p className="text-xs text-destructive">{message.error ?? "Something went wrong."}</p>
          )}
          {message.status === "stopped" && (
            <p className="text-[11px] text-muted-foreground italic">Stopped</p>
          )}
        </div>
      </div>
    );
  }

  // Lane B: Other human teammate — left-aligned round avatar + soft bordered card
  if (!isAgent) {
    return (
      <div className="group flex gap-2.5" data-quote-source={message.senderName}>
        <HumanAvatar
          name={message.senderName}
          seed={message.senderName}
          size="sm"
          className="mt-0.5 rounded-full"
        />
        <div className="min-w-0 max-w-[85%] space-y-1">
          <p className="flex items-baseline gap-2 text-xs font-medium">
            <span>{message.senderName}</span>
            <span className="text-[10px] font-normal text-muted-foreground/70 tabular-nums">
              {timestampLabel}
            </span>
          </p>
          <div className="space-y-1.5 rounded-2xl rounded-tl-md border bg-background/70 px-3 py-2 text-xs leading-relaxed">
            {parsedHuman && <SentMessageQuotes quotes={parsedHuman.quotes} variant="flat" />}
            {renderedContent.trim() ? (
              <MarkdownContent
                text={renderedContent}
                highlightNames={names}
                streaming={false}
                className={message.status === "error" ? "text-destructive" : undefined}
              />
            ) : null}
            {message.status === "error" && (
              <p className="text-xs text-destructive">{message.error ?? "Something went wrong."}</p>
            )}
            {message.status === "stopped" && (
              <p className="text-[11px] text-muted-foreground italic">Stopped</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Lane C: AI agent — clean editorial block with indented content & hover-only actions
  return (
    <div className="group space-y-1.5" data-quote-source={message.senderName}>
      <div className="flex items-center gap-2">
        <AgentAvatar
          name={message.senderName}
          color={message.senderColor}
          isGia={message.senderName === "GIA"}
          size="sm"
        />
        <p className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
          <span className="truncate">{message.senderName}</span>
          {isGroupRoom && (
            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted-foreground">
              AI
            </span>
          )}
          <span className="shrink-0 text-[10px] font-normal text-muted-foreground/70 tabular-nums">
            {timestampLabel}
          </span>
          {message.depth > 1 && (
            <span className="shrink-0 text-[10px] font-normal text-muted-foreground">
              hand-off step {message.depth - 1}
            </span>
          )}
        </p>
      </div>
      <div className="min-w-0 space-y-1.5 pl-8">
        {isLive && explicitProgress && (
          <LiveProgressStatus text={explicitProgress} />
        )}
        {isTypingIntro ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <TypingDots />
            <span>typing welcome message…</span>
          </div>
        ) : showContentAsProgress ? (
          <LiveProgressStatus text={renderedContent.trim()} />
        ) : displayMarkdownContent.trim() ? (
          <MarkdownContent
            text={effectiveRevealCount < fullLength ? displayMarkdownContent.slice(0, effectiveRevealCount) : displayMarkdownContent}
            highlightNames={names}
            inlinePins={inlinePins}
            streaming={message.status === "streaming" || effectiveRevealCount < fullLength}
            className={message.status === "error" ? "text-destructive" : undefined}
          />
        ) : grillMe && grillMe.options.length > 0 ? null : renderedContent ? (
          <MarkdownContent
            text={effectiveRevealCount < fullLength ? renderedContent.slice(0, effectiveRevealCount) : renderedContent}
            highlightNames={names}
            inlinePins={inlinePins}
            streaming={message.status === "streaming" || effectiveRevealCount < fullLength}
            className={message.status === "error" ? "text-destructive" : undefined}
          />
        ) : (
          isLive &&
          !explicitProgress &&
          (pendingBrowserBlock ? (
            <LiveProgressStatus text="Preparing page action..." />
          ) : (
            !browserProposal && <TypingDots />
          ))
        )}
        {showFallback && fallbackText && <DirectPushFallback content={fallbackText} />}
        {showBuildPatchFallback && (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/80 px-3 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
              <Sparkles className="size-3.5 shrink-0 text-primary" />
              <span className="truncate">
                Draft ready for{" "}
                <strong className="font-medium text-foreground">
                  {buildPatchRouteInfo?.label || dp?.title || "Studio"}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={handleApplyFallbackBuildPatch}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition hover:bg-primary/15"
            >
              <ExternalLink className="size-3" />
              <span>Open Studio &amp; Apply</span>
            </button>
          </div>
        )}
        {tourStop && agentCursor && cursorVisible && activeWaypoint && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                setActiveWaypoint(null);
                agentCursor.finishActSession();
              }}
              title="Hide highlight"
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-secondary/70 px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3" />
              <span>Hide highlight</span>
            </button>
          </div>
        )}
        {isAgent && message.onboardingStepCard && (
          <OnboardingStepCard
            card={message.onboardingStepCard}
            workspaceId={workspaceId}
            isLatestStepCard={isLatestStepCard}
          />
        )}
        {isAgent && message.agentCreationCard && (
          <AgentCreationStepCard
            card={message.agentCreationCard}
            workspaceId={workspaceId}
            threadId={threadId}
            isLatestCard={isLatestCreationCard}
          />
        )}
        {isAgent && (
          <>
            <GeneratedArtworkCards
              artworks={crmMeta.generatedArtworks}
              workspaceId={workspaceId}
            />
            <WorkspaceProposalCards
              messageId={message._id}
              proposals={crmMeta.proposals}
              navDirective={crmMeta.workspaceNavDirective}
              workspaceId={workspaceId}
              onNavigatePath={onNavigatePath}
            />
            <IntegrationAccessCards
              messageId={message._id}
              requests={message.integrationRequests}
              workspaceId={workspaceId}
              roomId={roomId ?? message.contextRoomId}
              onNavigatePath={onNavigatePath}
            />
            <StagedBlueprintCard
              messageId={message._id}
              stagedBlueprintRef={message.stagedBlueprintRef}
              workspaceId={workspaceId}
            />
            {(() => {
              const guidedPopup = (
                message as unknown as { guidedPopupDirective?: GuidedPopupDirectiveItem }
              ).guidedPopupDirective;
              if (!guidedPopup) return null;
              if (guidedPopup.mode === "guided_tour") {
                if (!workspaceId) return null;
                return (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Sparkles className="size-3.5 shrink-0 text-primary" />
                      <span className="truncate font-medium text-foreground">
                        {guidedPopup.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void startOnboardingTour({ workspaceId }).catch(() => {});
                      }}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition hover:bg-primary/15"
                    >
                      <span>Start Guided Tour</span>
                    </button>
                  </div>
                );
              }
              if (!giaPopup) return null;
              return (
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Sparkles className="size-3.5 shrink-0 text-primary" />
                    <span className="truncate font-medium text-foreground">
                      {guidedPopup.title}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      giaPopup.openPopup({
                        mode: guidedPopup.mode,
                        title: guidedPopup.title,
                        subtitle: guidedPopup.subtitle,
                        initialPrompt: guidedPopup.initialPrompt,
                        steps: guidedPopup.steps,
                        workspaceId,
                      })
                    }
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition hover:bg-primary/15"
                  >
                    <span>Open Guided Session</span>
                  </button>
                </div>
              );
            })()}
            {renderBrowserProposal && !isLive && browserProposal && (
              renderBrowserProposal(browserProposal, message._id, message.senderName)
            )}
            <CrmCopilotCard
              messageId={message._id}
              steps={crmMeta.crmSteps}
              followDirective={crmMeta.crmFollowDirective}
              proposals={crmMeta.crmProposals}
              onJumpToDirective={onJumpToCrmDirective}
              hideSteps={
                !isLive &&
                !crmMeta.crmSteps?.some((s) => s.status === "waiting_approval") &&
                !crmMeta.crmProposals?.some((p) => p.status === "pending")
              }
            />
            {message.uiActionPlan &&
              (message.uiActionPlan.status === "proposed" ||
                message.uiActionPlan.status === "stopped" ||
                message.uiActionPlan.status === "approved" ||
                message.uiActionPlan.status === "completed" ||
                Boolean(message.uiActionPlan.error)) && (
                <UiActionPlanCard
                  messageId={message._id}
                  plan={message.uiActionPlan}
                  getPageContext={getPageContext}
                />
              )}
            {message.supportReportDraft && (
              <SupportReportDraftCard
                messageId={message._id}
                draft={message.supportReportDraft}
                workspaceId={workspaceId}
              />
            )}
            <BuilderGapCards refs={message.builderGapRefs} />
          </>
        )}
        {message.status === "error" && (
          <p className="text-sm text-destructive">{message.error ?? "Something went wrong."}</p>
        )}
        {message.status === "stopped" && <p className="text-xs text-muted-foreground italic">Stopped</p>}
        {grillMe && grillMe.options.length > 0 && onSelectOption && (() => {
          const options = grillMe.options;
          return (
            <div className="mt-2 space-y-1.5 rounded-lg border border-border/70 bg-background/70 p-2">
              <p className="px-1 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                Quick Reply
              </p>
              <div className="flex flex-col gap-1.5">
                {options.map((opt, idx) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={disableOptions}
                    onClick={() => onSelectOption(opt.label)}
                    className={
                      opt.recommended
                        ? "flex w-full cursor-pointer items-start justify-between gap-2 rounded-md border border-primary/45 bg-primary/10 px-2.5 py-2 text-left text-xs font-medium text-foreground transition hover:bg-primary/15 disabled:opacity-50"
                        : "flex w-full cursor-pointer items-start justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-2 text-left text-xs text-foreground transition hover:border-primary/40 hover:bg-muted/60 disabled:opacity-50"
                    }
                  >
                    <span className="min-w-0 flex-1">
                      <span className="mr-1.5 font-semibold text-primary">{idx + 1}.</span>
                      {opt.label}
                    </span>
                    {opt.recommended && (
                      <span className="shrink-0 rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                        Recommended
                      </span>
                    )}
                  </button>
                ))}
                {onTypeOwnOption && (
                  <button
                    type="button"
                    disabled={disableOptions}
                    onClick={onTypeOwnOption}
                    className="w-full cursor-pointer rounded-md border border-dashed border-border px-2.5 py-1.5 text-left text-[11px] text-muted-foreground transition hover:border-primary/40 hover:text-foreground disabled:opacity-50"
                  >
                    Other — type my own answer...
                  </button>
                )}
              </div>
            </div>
          );
        })()}
        {isAgent && !isLive && renderedContent.trim() && (
          <div className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            <MessageQuickActions
              text={renderedContent}
              onPinMemory={onPinMemory}
              onInsertText={onInsertText}
            />
          </div>
        )}
        {isAgent && message.trace && !isLive && <MessageTrace trace={message.trace} />}
      </div>
    </div>
  );
});

export default RoomMessage;
