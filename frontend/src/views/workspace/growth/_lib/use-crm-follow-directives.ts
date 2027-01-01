import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { NavigateFunction, SetURLSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { RightPaneValue } from "../../_lib/use-right-pane.ts";
import {
  CRM_STUDIO_BUILD_ROUTES,
  resolveLandingDraftReturnPath,
  type WorkspaceEditorBridgeValue,
} from "../../_lib/workspace-editor-bridge-core.ts";
import type { CrmFollowDirectiveItem } from "../../rooms/_components/crm-copilot-card.tsx";
import type { BroadcastCopilotDraft } from "../_components/broadcasts-tab.tsx";
import type { InboxCopilotCommand } from "../_components/inbox-tab.tsx";
import type { RotatorDesignCopilotDraft } from "../_components/links-tab.tsx";
import {
  applyAutomationPatchToDraft,
  createBlankAutomationDraft,
  crmAutomationsApi,
  docToAutomationDraft,
  type AutomationDraftState,
  type CrmAutomationPatchPayload,
} from "../_components/automation-studio-types.ts";
import {
  CREATIVE_SOCIAL_TABS,
  MARKETING_TABS,
  type GrowthSectionMode,
  type GrowthTab,
  type QueuedChatPrompt,
} from "./growth-tabs.ts";

function normalizeFollowDirectiveTab(tab: string): GrowthTab {
  if (tab === "suite") return "campaigns";
  if (tab === "strategy" || tab === "playbooks") return "foundations";
  return tab as GrowthTab;
}

export function useCrmFollowDirectives({
  wsId,
  sectionMode,
  activeTab,
  allowedTabs,
  setSearchParams,
  navigate,
  rightPane,
  bridge,
  isMobileOrTablet,
  onOpenMobileChat,
  onQueueChatPrompt,
  onBumpFocusComposer,
  onTabChange,
}: {
  wsId: Id<"workspaces">;
  sectionMode: GrowthSectionMode;
  activeTab: GrowthTab;
  allowedTabs: ReadonlySet<GrowthTab>;
  setSearchParams: SetURLSearchParams;
  navigate: NavigateFunction;
  rightPane: RightPaneValue | null;
  bridge: WorkspaceEditorBridgeValue | null;
  isMobileOrTablet: boolean;
  onOpenMobileChat: () => void;
  onQueueChatPrompt: (prompt: QueuedChatPrompt) => void;
  onBumpFocusComposer: () => void;
  onTabChange: (tab: string) => void;
}) {
  const markFollowDirectiveApplied = useMutation(
    api.crm_copilot.markFollowDirectiveApplied,
  );

  const followMeEnabled = rightPane?.actEnabled ?? true;
  const followMeRef = useRef(followMeEnabled);
  useEffect(() => {
    followMeRef.current = followMeEnabled;
  }, [followMeEnabled]);

  const [inboxCommand, setInboxCommand] = useState<InboxCopilotCommand | null>(null);
  const [highlightContactId, setHighlightContactId] = useState<string | null>(null);
  const [highlightLabel, setHighlightLabel] = useState<string | null>(null);
  const [contactsSearch, setContactsSearch] = useState<{
    id: string;
    query: string;
  } | null>(null);
  const [broadcastDraft, setBroadcastDraft] = useState<BroadcastCopilotDraft | null>(
    null,
  );
  const [rotatorDesignDraft, setRotatorDesignDraft] =
    useState<RotatorDesignCopilotDraft | null>(null);
  const [pendingExternalPatch, setPendingExternalPatch] = useState<{
    id: string;
    targetTab: string;
    patchJson: string;
  } | null>(null);

  const [automationView, setAutomationView] = useState<"overview" | "editor">("overview");
  const [automationDraft, setAutomationDraft] = useState<AutomationDraftState | null>(
    null,
  );
  const [automationDirty, setAutomationDirty] = useState(false);
  const [automationAiNotice, setAutomationAiNotice] = useState<string | null>(null);

  // Phase 2 optimization: gate automations & agents queries strictly to the automations tab.
  const savedAutomations = useQuery(
    crmAutomationsApi.list,
    wsId && activeTab === "automations" ? { workspaceId: wsId } : "skip",
  );
  const workspaceAgents = useQuery(
    api.agents.list,
    wsId && activeTab === "automations" ? { workspaceId: wsId } : "skip",
  );

  const activeTabRef = useRef(activeTab);
  const automationViewRef = useRef(automationView);
  const automationDraftRef = useRef(automationDraft);
  const savedAutomationsRef = useRef(savedAutomations);
  const defaultAgentIdRef = useRef("");
  const appliedAutoPushIdsRef = useRef<Set<string>>(new Set());

  // Phase 2 optimization: explicit dependency array on ref-sync effect.
  useEffect(() => {
    activeTabRef.current = activeTab;
    automationViewRef.current = automationView;
    automationDraftRef.current = automationDraft;
    savedAutomationsRef.current = savedAutomations;
    const giaOrFirst =
      workspaceAgents?.find((a) => a.systemRole === "gia") ??
      workspaceAgents?.[0];
    defaultAgentIdRef.current = giaOrFirst?._id ?? "";
  }, [activeTab, automationView, automationDraft, savedAutomations, workspaceAgents]);

  useEffect(() => {
    if (!highlightContactId && !highlightLabel) return;
    const t = window.setTimeout(() => {
      setHighlightContactId(null);
      setHighlightLabel(null);
    }, 7500);
    return () => window.clearTimeout(t);
  }, [highlightContactId, highlightLabel]);

  const applyCrmDirective = useCallback(
    (directive: CrmFollowDirectiveItem) => {
      const wantsPlaybookView = directive.tab === "playbooks";
      const targetTab = normalizeFollowDirectiveTab(directive.tab);
      if (sectionMode !== "all" && !allowedTabs.has(targetTab)) {
        const targetHub = CREATIVE_SOCIAL_TABS.has(targetTab)
          ? "creative-social"
          : MARKETING_TABS.has(targetTab)
            ? "marketing"
            : "sales-ops";
        bridge?.stagePendingFollowDirective?.(wsId, directive);
        const params = new URLSearchParams({ tab: targetTab });
        if (wantsPlaybookView) {
          params.set("view", "playbook");
        } else if (targetTab === "pipeline" && directive.pipelineView === "tickets") {
          params.set("view", "tickets");
        }
        if (targetTab === "inbox" && directive.contactId) {
          params.set("contactId", directive.contactId);
        }
        if (targetTab === "inbox" && directive.conversationId) {
          params.set("conversation", directive.conversationId);
        }
        navigate(`/w/${wsId}/${targetHub}?${params.toString()}`);
        return;
      }

      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", targetTab);
          if (targetTab === "inbox" && directive.contactId) {
            params.set("contactId", directive.contactId);
          } else if (targetTab !== "inbox") {
            params.delete("contactId");
            params.delete("conversation");
          }
          if (targetTab !== "foundations") {
            params.delete("doc");
          }
          if (targetTab === "foundations") {
            if (wantsPlaybookView) {
              params.set("view", "playbook");
            } else {
              params.delete("view");
            }
          } else if (targetTab === "pipeline") {
            if (directive.pipelineView === "tickets") {
              params.set("view", "tickets");
            } else {
              params.delete("view");
            }
          } else {
            params.delete("view");
          }
          return params;
        },
        { replace: true },
      );

      if (directive.contactId) {
        setHighlightContactId(directive.contactId);
      }
      if (directive.highlightLabel) {
        setHighlightLabel(directive.highlightLabel);
      }
      if (targetTab === "inbox") {
        setInboxCommand({
          id: directive.id,
          conversationId: directive.conversationId,
          contactId: directive.contactId,
          search: directive.search,
          draftReply: directive.draftReply,
        });
        if (directive.draftReply) {
          toast.success("AI placed an unsent draft reply in Inbox composer");
        }
      } else if (targetTab === "contacts" && directive.search !== undefined) {
        setContactsSearch({ id: directive.id, query: directive.search });
      } else if (targetTab === "broadcasts" && directive.broadcastDraft) {
        setBroadcastDraft({
          id: directive.id,
          ...directive.broadcastDraft,
        });
      } else if (targetTab === "links" && directive.rotatorDesignDraft) {
        setRotatorDesignDraft({
          id: directive.id,
          ...directive.rotatorDesignDraft,
        });
        toast.success("AI updated the live widget preview — click Save when happy!");
      }
    },
    [setSearchParams, sectionMode, allowedTabs, bridge, navigate, wsId],
  );

  // Consume any cross-hub Follow-Me directive staged in the bridge before route navigation.
  useEffect(() => {
    if (!bridge?.consumePendingFollowDirective || !wsId) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const staged = bridge.consumePendingFollowDirective?.(wsId, (d) => {
        const normalized = normalizeFollowDirectiveTab(d.tab);
        return sectionMode === "all" || allowedTabs.has(normalized);
      });
      if (!staged) return;
      applyCrmDirective(staged as CrmFollowDirectiveItem);
    });
    return () => {
      cancelled = true;
    };
  }, [bridge, wsId, sectionMode, allowedTabs, applyCrmDirective]);

  const handlePendingCrmDirective = useCallback(
    (directive: CrmFollowDirectiveItem, messageId: Id<"roomMessages">) => {
      void markFollowDirectiveApplied({
        messageId,
        directiveId: directive.id,
      }).catch(() => {});

      if (followMeRef.current) {
        applyCrmDirective(directive);
      } else {
        toast.info("Follow-Me paused — click Focus in chat to jump to AI's target.");
      }
    },
    [markFollowDirectiveApplied, applyCrmDirective],
  );

  const applyAutomationPatchObject = useCallback(
    (rawPatch: Record<string, unknown>) => {
      const patch = rawPatch as CrmAutomationPatchPayload;
      const prevView = automationViewRef.current;
      const prevDraft = automationDraftRef.current;

      let baseDraft = prevDraft;
      if (
        patch.automationId &&
        (!baseDraft || baseDraft.automationId !== patch.automationId)
      ) {
        const matched = savedAutomationsRef.current?.find(
          (a) => a._id === patch.automationId,
        );
        if (matched) {
          baseDraft = docToAutomationDraft(matched);
        }
      }
      if (!baseDraft) {
        baseDraft = createBlankAutomationDraft(defaultAgentIdRef.current);
      }

      const nextDraft = applyAutomationPatchToDraft(baseDraft, patch);
      const isSaved = patch.action === "save" && Boolean(nextDraft.automationId);
      setAutomationDraft(nextDraft);
      setAutomationView("editor");
      setAutomationDirty(!isSaved);
      setAutomationAiNotice(
        patch.summary?.trim() ||
          (isSaved
            ? "Saved automation from Right-Pane Chat."
            : "AI updated your automation draft."),
      );

      if (activeTabRef.current !== "automations") {
        if (followMeRef.current) {
          setSearchParams(
            (prev) => {
              const params = new URLSearchParams(prev);
              params.set("tab", "automations");
              params.delete("contactId");
              return params;
            },
            { replace: true },
          );
        } else {
          toast.info("Automation draft updated in Automations tab");
        }
      }

      return () => {
        setAutomationDraft(prevDraft);
        setAutomationView(prevView);
        setAutomationDirty(Boolean(prevDraft));
      };
    },
    [setSearchParams],
  );

  // Register "crm-automations" build target only while AutomationsTab is active
  useEffect(() => {
    if (!bridge || !wsId || activeTab !== "automations") return;
    return bridge.registerBuildTarget({
      id: `crm-automations-${wsId}`,
      tab: "crm-automations",
      label: "CRM Automations",
      applyPatch: applyAutomationPatchObject,
    });
  }, [bridge, wsId, activeTab, applyAutomationPatchObject]);

  // Fallback handler when another tab or hub owns the requested Studio buildTarget
  const handleExternalBuildPatch = useCallback(
    (payload: { pushId: string; patchJson: string; targetTab?: string }): boolean => {
      const tabTarget = payload.targetTab;
      if (!tabTarget) return false;
      const routeInfo = CRM_STUDIO_BUILD_ROUTES[tabTarget];
      if (!routeInfo) return false;
      if (appliedAutoPushIdsRef.current.has(payload.pushId)) return false;

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(payload.patchJson) as Record<string, unknown>;
      } catch {
        return false;
      }

      appliedAutoPushIdsRef.current.add(payload.pushId);
      const targetTab = routeInfo.tab as GrowthTab;
      const inCurrentHub = sectionMode === "all" || allowedTabs.has(targetTab);

      if (tabTarget === "crm-automations" && inCurrentHub) {
        const undo = applyAutomationPatchObject(parsed);
        toast.success("Updated CRM Automations (unsaved draft)", {
          action: {
            label: "Undo",
            onClick: () => undo(),
          },
        });
        return true;
      }

      const landingReturnPath =
        tabTarget === "crm-landing"
          ? resolveLandingDraftReturnPath(wsId, {
              pageId:
                typeof parsed._targetPageId === "string"
                  ? parsed._targetPageId
                  : undefined,
              returnPath:
                typeof parsed._returnPath === "string"
                  ? parsed._returnPath
                  : undefined,
              fallbackDraft: bridge?.getActiveLandingDraft?.(wsId) ?? null,
            })
          : undefined;

      if (bridge?.stagePendingBuildPatch) {
        bridge.stagePendingBuildPatch(wsId, {
          pushId: payload.pushId,
          targetTab: tabTarget,
          patchJson: payload.patchJson,
          ...(landingReturnPath ? { returnPath: landingReturnPath } : {}),
        });
      } else if (tabTarget === "crm-landing" || tabTarget === "crm-documents") {
        setPendingExternalPatch({
          id: payload.pushId,
          targetTab: tabTarget,
          patchJson: payload.patchJson,
        });
      }

      if (landingReturnPath) {
        navigate(landingReturnPath);
      } else if (!inCurrentHub) {
        navigate(`/w/${wsId}/${routeInfo.hub}?tab=${targetTab}`);
      } else {
        onTabChange(targetTab);
      }
      return true;
    },
    [
      applyAutomationPatchObject,
      allowedTabs,
      bridge,
      navigate,
      onTabChange,
      sectionMode,
      wsId,
    ],
  );

  const handleStartAutomationInChat = useCallback(
    (opts?: {
      prompt?: string;
      startNewChat?: boolean;
      hiddenFromFeed?: boolean;
      openEditor?: boolean;
    }) => {
      if (opts?.openEditor) {
        if (!automationDraftRef.current) {
          setAutomationDraft(createBlankAutomationDraft(defaultAgentIdRef.current));
        }
        setAutomationView("editor");
      }
      if (isMobileOrTablet) {
        onOpenMobileChat();
      } else {
        rightPane?.setOpen(true);
      }
      if (opts?.prompt) {
        onQueueChatPrompt({
          id: `auto-prompt-${Date.now()}`,
          text: opts.prompt,
          autoSend: opts.hiddenFromFeed ? true : false,
          startNewChat: opts.startNewChat,
          hiddenFromFeed: opts.hiddenFromFeed,
        });
      } else {
        onBumpFocusComposer();
      }
    },
    [isMobileOrTablet, onOpenMobileChat, rightPane, onQueueChatPrompt, onBumpFocusComposer],
  );

  return {
    followMeEnabled,
    inboxCommand,
    setInboxCommand,
    highlightContactId,
    setHighlightContactId,
    highlightLabel,
    contactsSearch,
    broadcastDraft,
    rotatorDesignDraft,
    pendingExternalPatch,
    setPendingExternalPatch,
    automationView,
    setAutomationView,
    automationDraft,
    setAutomationDraft,
    automationDirty,
    setAutomationDirty,
    automationAiNotice,
    setAutomationAiNotice,
    applyCrmDirective,
    handlePendingCrmDirective,
    handleExternalBuildPatch,
    handleStartAutomationInChat,
  };
}
