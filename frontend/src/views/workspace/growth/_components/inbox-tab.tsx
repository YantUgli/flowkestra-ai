import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  buildCallRequestInteractivePayload,
  type InteractiveMessagePayload,
} from "@/convex/lib/whatsapp_interactive.ts";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { buildTagColorMap } from "./crm-shared-ui.tsx";
import {
  DEFAULT_INSPECTOR_WIDTH,
  DEFAULT_LIST_WIDTH,
  INSPECTOR_OPEN_KEY,
  INSPECTOR_WIDTH_KEY,
  LIST_WIDTH_KEY,
  MAX_INSPECTOR_WIDTH,
  MAX_LIST_WIDTH,
  MIN_INSPECTOR_WIDTH,
  MIN_LIST_WIDTH,
  buildInboxMetaTemplateBodyParams,
  exportChatAsText,
  readStoredInspectorOpen,
  renderInboxMetaTemplatePreview,
  resolveWhatsappWindowBadge,
  usePersistedColumnWidth,
  type ComposerMode,
  type InboxChannelFilter,
  type InboxConversationItem,
  type InboxCopilotCommand,
  type InboxFilter,
  type InboxMetaTemplateSelection,
  type InboxTicketDraft,
  type PendingMediaAttachment,
  type ReplyToMessageTarget,
} from "./inbox/inbox-helpers.ts";
import { InboxComposer } from "./inbox/inbox-composer.tsx";
import { InboxContactPanel } from "./inbox/inbox-contact-panel.tsx";
import { InboxConversationList } from "./inbox/inbox-conversation-list.tsx";
import { InboxDialogs } from "./inbox/inbox-dialogs.tsx";
import { InboxMessageList } from "./inbox/inbox-message-list.tsx";
import { InboxThreadHeader } from "./inbox/inbox-thread-header.tsx";

export type { InboxCopilotCommand } from "./inbox/inbox-helpers.ts";

export default function InboxTab({
  workspaceId,
  initialContactId,
  initialConversationId,
  copilotCommand,
  onContextChange,
  onOpenContact360,
  onViewInPipeline,
  onOpenTicket,
  onAskCopilot,
}: {
  workspaceId: Id<"workspaces">;
  initialContactId: Id<"crmContacts"> | null;
  initialConversationId?: Id<"crmConversations"> | null;
  copilotCommand?: InboxCopilotCommand | null;
  onContextChange?: (summary: string) => void;
  onOpenContact360?: (
    contactId: Id<"crmContacts">,
    orderedIds?: Id<"crmContacts">[],
  ) => void;
  onViewInPipeline?: (contactId: Id<"crmContacts">) => void;
  onOpenTicket?: (ticketId: Id<"crmTickets">) => void;
  onAskCopilot?: (prompt: string) => void;
}) {
  const conversations = useQuery(api.crm.listConversations, { workspaceId });
  const pipelines = useQuery(api.crm.listPipelines, { workspaceId });
  const channelsData = useQuery(api.channels.listWorkspaceChannels, { workspaceId });
  const receivingStatus = useQuery(api.crm.getWhatsappReceivingStatus, { workspaceId });
  const membersData = useQuery(api.members.list, { workspaceId });
  const workspaceTagsData = useQuery(api.crm.listWorkspaceTags, { workspaceId });
  const workspaceTags = useMemo(
    () => workspaceTagsData?.tags ?? [],
    [workspaceTagsData?.tags],
  );
  const members = useMemo(() => membersData?.members ?? [], [membersData?.members]);
  const tagColorMap = useMemo(() => buildTagColorMap(workspaceTags), [workspaceTags]);

  const [selectedConversationId, setSelectedConversationId] =
    useState<Id<"crmConversations"> | null>(null);
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [labelFilter, setLabelFilter] = useState<string | null>(null);
  const [channelFilter, setChannelFilter] = useState<InboxChannelFilter>("all");
  const [search, setSearch] = useState("");
  const [composerMode, setComposerMode] = useState<ComposerMode>("reply");
  const [draftsByConvId, setDraftsByConvId] = useState<Record<string, string>>({});
  const [pendingMediaState, setPendingMediaState] = useState<{
    convId: string;
    attachment: PendingMediaAttachment;
  } | null>(null);
  const [selectedMetaTemplateState, setSelectedMetaTemplateState] = useState<{
    convId: Id<"crmConversations">;
    template: InboxMetaTemplateSelection;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const [sendingCallRequest, setSendingCallRequest] = useState(false);

  const [selectedBulkIds, setSelectedBulkIds] = useState<Id<"crmConversations">[]>([]);
  const [selectionAnchorId, setSelectionAnchorId] =
    useState<Id<"crmConversations"> | null>(null);
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [quickRepliesOpen, setQuickRepliesOpen] = useState(false);
  const [threadSearchOpen, setThreadSearchOpen] = useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = useState("");
  const [starredOnlyConvId, setStarredOnlyConvId] =
    useState<Id<"crmConversations"> | null>(null);
  const [replyToMsg, setReplyToMsg] = useState<ReplyToMessageTarget | null>(null);
  const [forwardMsgId, setForwardMsgId] = useState<Id<"crmMessages"> | null>(null);
  const [ticketDraft, setTicketDraft] = useState<InboxTicketDraft | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteTargetConvId, setDeleteTargetConvId] =
    useState<Id<"crmConversations"> | null>(null);
  const [tagToDelete, setTagToDelete] = useState<string | null>(null);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [startingConversation, setStartingConversation] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [lastCopilotCmdId, setLastCopilotCmdId] = useState<string | null>(null);
  const [copilotHighlightConvId, setCopilotHighlightConvId] = useState<string | null>(
    null,
  );
  const [copilotDraftGlow, setCopilotDraftGlow] = useState(false);

  const [inspectorOpen, setInspectorOpen] = useState<boolean>(readStoredInspectorOpen);
  const listColumn = usePersistedColumnWidth({
    storageKey: LIST_WIDTH_KEY,
    defaultWidth: DEFAULT_LIST_WIDTH,
    minWidth: MIN_LIST_WIDTH,
    maxWidth: MAX_LIST_WIDTH,
    handleSide: "right",
  });
  const inspectorColumn = usePersistedColumnWidth({
    storageKey: INSPECTOR_WIDTH_KEY,
    defaultWidth: DEFAULT_INSPECTOR_WIDTH,
    minWidth: MIN_INSPECTOR_WIDTH,
    maxWidth: MAX_INSPECTOR_WIDTH,
    handleSide: "left",
  });

  const updateInspectorOpen = useCallback((next: boolean) => {
    setInspectorOpen(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(INSPECTOR_OPEN_KEY, String(next));
    }
  }, []);

  const markRead = useMutation(api.crm.markConversationRead);
  const setMode = useMutation(api.crm.setConversationMode);
  const setStatus = useMutation(api.crm.setConversationStatus);
  const sendHumanReply = useMutation(api.crm.sendHumanReply);
  const addWhisperNote = useMutation(api.crm.addWhisperNote);
  const generateMediaUploadUrl = useMutation(api.crm_media.generateMediaUploadUrl);
  const deleteConversation = useMutation(api.crm.deleteConversation);
  const toggleContactTag = useMutation(api.crm.toggleContactTag);
  const bulkDeleteConversations = useMutation(
    api.crm_inbox_plus.bulkDeleteConversations,
  );
  const startContactConversation = useMutation(api.crm.startContactConversation);

  const draftSuggestedReply = useAction(api.crm_ai.draftSuggestedReply);
  const summarizeThread = useAction(api.crm_ai.summarizeThread);
  const sendViaGateway = useAction(api.channels.sendViaGateway);

  const channelMap = useMemo(() => {
    const map = new Map<
      Id<"whatsappChannels">,
      NonNullable<typeof channelsData>["channels"][number]
    >();
    for (const ch of channelsData?.channels ?? []) {
      map.set(ch._id, ch);
    }
    return map;
  }, [channelsData]);

  const inboxChannels = useMemo(
    () =>
      (channelsData?.channels ?? []).filter(
        (ch) => ch.channelRole === "crm" || ch.channelRole === "backup",
      ),
    [channelsData],
  );
  const crmChannels = useMemo(
    () =>
      (channelsData?.channels ?? []).filter((ch) => ch.channelRole === "crm"),
    [channelsData],
  );
  const hasMultipleCrmLines = crmChannels.length > 1;
  const connectedCrmCount = crmChannels.filter(
    (ch) => ch.status === "connected",
  ).length;
  const effectiveChannelFilter: InboxChannelFilter =
    channelFilter !== "all" &&
    inboxChannels.some((ch) => ch._id === channelFilter)
      ? channelFilter
      : "all";

  const memberNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      map.set(m.userId, m.name || m.email || "Team member");
    }
    return map;
  }, [members]);

  const initialMatchedConv = useMemo(() => {
    if (!conversations) return null;
    if (initialConversationId) {
      const byConv = conversations.find((c) => c._id === initialConversationId);
      if (byConv) return byConv;
    }
    if (initialContactId) {
      return conversations.find((c) => c.contactId === initialContactId) ?? null;
    }
    return null;
  }, [initialConversationId, initialContactId, conversations]);

  const effectiveConversationId =
    selectedConversationId ??
    initialMatchedConv?._id ??
    initialConversationId ??
    (!initialContactId ? (conversations?.[0]?._id ?? null) : null);

  const draftText = effectiveConversationId
    ? (draftsByConvId[effectiveConversationId] ?? "")
    : "";
  const setDraftText = useCallback(
    (next: string) => {
      if (!effectiveConversationId) return;
      setDraftsByConvId((prev) => ({ ...prev, [effectiveConversationId]: next }));
    },
    [effectiveConversationId],
  );
  const pendingMedia =
    effectiveConversationId &&
    pendingMediaState?.convId === effectiveConversationId
      ? pendingMediaState.attachment
      : null;
  const setPendingMedia = useCallback(
    (next: PendingMediaAttachment | null) => {
      if (!effectiveConversationId || !next) {
        setPendingMediaState(null);
        return;
      }
      setPendingMediaState({ convId: effectiveConversationId, attachment: next });
    },
    [effectiveConversationId],
  );

  // Mark initial contact conversation as read when navigated from Pipeline/Contacts.
  useEffect(() => {
    if (
      !selectedConversationId &&
      initialMatchedConv &&
      initialMatchedConv.unreadCount > 0
    ) {
      void markRead({ conversationId: initialMatchedConv._id, workspaceId }).catch(
        () => {},
      );
    }
  }, [selectedConversationId, initialMatchedConv, markRead, workspaceId]);

  const filteredConversations = useMemo(() => {
    const list = conversations ?? [];
    const term = search.trim().toLowerCase();
    return list.filter((conv) => {
      if (filter === "archived") {
        if (!conv.archived) return false;
      } else if (conv.archived) {
        return false;
      }
      if (filter === "unread" && conv.unreadCount <= 0) return false;
      if (filter === "needs_human" && conv.status !== "needs_human") return false;
      if (filter === "resolved" && conv.status !== "closed") return false;
      if (
        effectiveChannelFilter !== "all" &&
        conv.channelId !== effectiveChannelFilter
      ) {
        return false;
      }
      if (
        labelFilter &&
        !(conv.contact?.tags ?? []).some(
          (t) => t.toLowerCase() === labelFilter.toLowerCase(),
        )
      ) {
        return false;
      }

      if (!term) return true;
      const name = conv.contact?.name?.toLowerCase() ?? "";
      const phone = conv.contact?.phone?.toLowerCase() ?? "";
      const company = conv.contact?.company?.toLowerCase() ?? "";
      const preview = conv.lastMessagePreview?.toLowerCase() ?? "";
      return (
        name.includes(term) ||
        phone.includes(term) ||
        company.includes(term) ||
        preview.includes(term)
      );
    });
  }, [conversations, effectiveChannelFilter, filter, labelFilter, search]);

  const needsHumanCount = useMemo(
    () =>
      (conversations ?? []).filter((c) => !c.archived && c.status === "needs_human")
        .length,
    [conversations],
  );
  const unreadCountTotal = useMemo(
    () => (conversations ?? []).filter((c) => !c.archived && c.unreadCount > 0).length,
    [conversations],
  );

  const activeThread = useQuery(
    api.crm.getConversation,
    effectiveConversationId
      ? { conversationId: effectiveConversationId, workspaceId }
      : "skip",
  );
  // Phase 2 optimization: gate quickReplies and inboxAssets until a conversation/dialog needs them.
  const quickReplies = useQuery(
    api.crm_inbox_plus.listQuickReplies,
    effectiveConversationId || quickRepliesOpen ? { workspaceId } : "skip",
  );
  const inboxAssets = useQuery(
    api.crm_inbox_plus.getInboxAssets,
    effectiveConversationId ? { workspaceId } : "skip",
  );

  const initialContactData = useQuery(
    api.crm.getContact,
    initialContactId && !effectiveConversationId
      ? { contactId: initialContactId, workspaceId }
      : "skip",
  );

  const activeContact = activeThread?.contact ?? initialContactData?.contact ?? null;
  const activeConversation = activeThread?.conversation ?? null;

  const openContactTickets = useQuery(
    api.crm_tickets.getOpenTicketsByContact,
    activeContact ? { workspaceId, contactId: activeContact._id } : "skip",
  );

  // Phase 2 optimization: derive per-thread starred filter without setState inside useEffect.
  const starredOnly = Boolean(
    effectiveConversationId && starredOnlyConvId === effectiveConversationId,
  );
  const setStarredOnly = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      if (!effectiveConversationId) {
        setStarredOnlyConvId(null);
        return;
      }
      setStarredOnlyConvId((prevConvId) => {
        const current = prevConvId === effectiveConversationId;
        const resolved = typeof next === "function" ? next(current) : next;
        return resolved ? effectiveConversationId : null;
      });
    },
    [effectiveConversationId],
  );

  // Scroll to bottom when messages update.
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.messages.length, effectiveConversationId]);

  const starredCount = useMemo(
    () => (activeThread?.messages ?? []).filter((m) => Boolean(m.starred)).length,
    [activeThread?.messages],
  );

  const visibleMessages = useMemo(() => {
    const msgs = activeThread?.messages ?? [];
    const q = threadSearchQuery.trim().toLowerCase();
    return msgs.filter((msg) => {
      if (starredOnly && !msg.starred) return false;
      if (
        q &&
        !msg.content.toLowerCase().includes(q) &&
        !(msg.transcriptText?.toLowerCase().includes(q) ?? false)
      ) {
        return false;
      }
      return true;
    });
  }, [activeThread?.messages, starredOnly, threadSearchQuery]);

  if (copilotCommand && copilotCommand.id !== lastCopilotCmdId) {
    setLastCopilotCmdId(copilotCommand.id);
    if (copilotCommand.search !== undefined) {
      setSearch(copilotCommand.search);
    }

    let matchedConvId: Id<"crmConversations"> | undefined;
    if (copilotCommand.conversationId) {
      matchedConvId = copilotCommand.conversationId as Id<"crmConversations">;
    } else if (copilotCommand.contactId && conversations) {
      matchedConvId = conversations.find(
        (c) => c.contactId === copilotCommand.contactId,
      )?._id;
    }

    if (matchedConvId) {
      setFilter("all");
      setChannelFilter("all");
      setSelectedConversationId(matchedConvId);
      setCopilotHighlightConvId(matchedConvId);
    }

    if (copilotCommand.draftReply) {
      const targetConvId = matchedConvId ?? effectiveConversationId;
      setComposerMode("reply");
      if (targetConvId) {
        setDraftsByConvId((prev) => ({
          ...prev,
          [targetConvId]: copilotCommand.draftReply!,
        }));
      }
      setCopilotDraftGlow(true);
    }
  }

  useEffect(() => {
    if (!copilotDraftGlow) return;
    const t = window.setTimeout(() => setCopilotDraftGlow(false), 6000);
    return () => window.clearTimeout(t);
  }, [copilotDraftGlow]);

  useEffect(() => {
    if (!copilotHighlightConvId) return;
    const t = window.setTimeout(() => setCopilotHighlightConvId(null), 7000);
    return () => window.clearTimeout(t);
  }, [copilotHighlightConvId]);

  useEffect(() => {
    if (!onContextChange) return;
    if (!activeConversation || !activeContact) {
      onContextChange(
        `Active Screen: CRM Inbox (${conversations?.length ?? 0} conversations, filter=${filter}${search ? `, search="${search}"` : ""}). No conversation selected.`,
      );
      return;
    }
    const recentMsgs = (activeThread?.messages ?? [])
      .slice(-4)
      .map((m) => `${m.direction}: ${m.content.slice(0, 120)}`)
      .join(" | ");
    onContextChange(
      `Active Screen: CRM Inbox\nOpen Conversation ID: ${activeConversation._id} (status: ${activeConversation.status}, mode: ${activeConversation.mode})\nOpen Contact ID: ${activeContact._id} · Name: ${activeContact.name} · Phone: ${activeContact.phone ?? "none"} · Stage: ${activeContact.stageId}\nRecent Messages: ${recentMsgs || "none"}`,
    );
  }, [
    onContextChange,
    activeConversation,
    activeContact,
    activeThread?.messages,
    conversations?.length,
    filter,
    search,
  ]);

  const contactPipeline = useMemo(() => {
    if (!pipelines || !activeContact) return null;
    return (
      pipelines.find((p) => p._id === activeContact.pipelineId) ??
      pipelines.find((p) => p.isDefault) ??
      pipelines[0] ??
      null
    );
  }, [pipelines, activeContact]);

  const defaultPipeline = useMemo(
    () => pipelines?.find((p) => p.isDefault) ?? pipelines?.[0] ?? null,
    [pipelines],
  );

  const stageByIdMap = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string }>();
    for (const p of pipelines ?? []) {
      for (const s of p.stages) {
        if (!map.has(s.id)) map.set(s.id, s);
      }
    }
    return map;
  }, [pipelines]);

  const activeLastInboundAt = useMemo(() => {
    const msgs = activeThread?.messages ?? [];
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      if (msgs[i]?.direction === "inbound") return msgs[i]!.createdAt;
    }
    return null;
  }, [activeThread?.messages]);

  const activeChannelTransport = activeConversation
    ? channelMap.get(activeConversation.channelId)?.transportMode
    : undefined;
  const isMetaActiveChannel =
    activeChannelTransport === "meta_cloud" ||
    activeChannelTransport === "meta_coexistence";

  const windowInfo = resolveWhatsappWindowBadge({
    lastInboundAt: activeLastInboundAt ?? activeConversation?.lastInboundAt,
    ctwaFreeUntil: activeConversation?.ctwaFreeUntil,
  });
  const freeWindowActive = windowInfo ? !windowInfo.closed : true;
  const metaTemplateRequired = Boolean(isMetaActiveChannel && !freeWindowActive);

  const metaTemplates = useQuery(
    api.crm.listTemplates,
    metaTemplateRequired ? { workspaceId } : "skip",
  );

  const approvedTemplates = useMemo(() => {
    const list = metaTemplates ?? [];
    return list.filter(
      (t) =>
        t.metaStatus === "APPROVED" ||
        (!t.metaStatus && (t.status === "approved" || t.status === "synced")),
    );
  }, [metaTemplates]);

  const selectedMetaTemplate =
    effectiveConversationId &&
    metaTemplateRequired &&
    selectedMetaTemplateState?.convId === effectiveConversationId
      ? selectedMetaTemplateState.template
      : null;

  const handleSelectMetaTemplate = useCallback(
    (tpl: InboxMetaTemplateSelection | null) => {
      if (!effectiveConversationId || !tpl) {
        setSelectedMetaTemplateState(null);
        return;
      }
      setSelectedMetaTemplateState({
        convId: effectiveConversationId,
        template: tpl,
      });
    },
    [effectiveConversationId],
  );

  const orderedConversationContactIds = useMemo(() => {
    const seen = new Set<Id<"crmContacts">>();
    const ids: Id<"crmContacts">[] = [];
    for (const c of filteredConversations) {
      if (!seen.has(c.contactId)) {
        seen.add(c.contactId);
        ids.push(c.contactId);
      }
    }
    return ids;
  }, [filteredConversations]);

  const activeFilterBadgeLabel = useMemo(() => {
    if (labelFilter) return `Tag: ${labelFilter}`;
    if (filter === "unread") return "Unread";
    if (filter === "needs_human") return "Needs Human";
    if (filter === "resolved") return "Resolved";
    if (filter === "archived") return "Archived";
    return null;
  }, [filter, labelFilter]);

  const handleSelectConversation = useCallback(
    (convId: Id<"crmConversations">, unreadCount: number) => {
      setSelectedConversationId(convId);
      setSummaryText(null);
      if (unreadCount > 0) {
        void markRead({ conversationId: convId, workspaceId }).catch(() => {});
      }
    },
    [markRead, workspaceId],
  );

  const handleStartContactConversation = async () => {
    if (!initialContactId || startingConversation) return;
    setStartingConversation(true);
    try {
      const convId = await startContactConversation({
        contactId: initialContactId,
        workspaceId,
      });
      setSelectedConversationId(convId);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not start conversation"));
    } finally {
      setStartingConversation(false);
    }
  };

  const handleToggleMode = async () => {
    if (!activeConversation) return;
    const nextMode = activeConversation.mode === "ai" ? "manual" : "ai";
    try {
      await setMode({
        conversationId: activeConversation._id,
        mode: nextMode,
        workspaceId,
      });
      toast.success(
        nextMode === "ai"
          ? "Switched to AI Auto-Reply"
          : "Switched to Manual human mode",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update conversation mode"));
    }
  };

  const handleToggleStatus = useCallback(async () => {
    if (!activeConversation) return;
    const nextStatus = activeConversation.status === "closed" ? "open" : "closed";
    try {
      await setStatus({
        conversationId: activeConversation._id,
        status: nextStatus,
        workspaceId,
      });
      toast.success(
        nextStatus === "closed" ? "Conversation resolved" : "Conversation reopened",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update conversation status"));
    }
  }, [activeConversation, setStatus, workspaceId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selectedBulkIds.length > 0) {
        e.preventDefault();
        setSelectedBulkIds([]);
        return;
      }
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "j" || e.key === "J") {
        if (filteredConversations.length === 0) return;
        e.preventDefault();
        const curIdx = filteredConversations.findIndex(
          (c) => c._id === effectiveConversationId,
        );
        const next =
          filteredConversations[Math.min(filteredConversations.length - 1, curIdx + 1)];
        if (next) handleSelectConversation(next._id, next.unreadCount);
      } else if (e.key === "k" || e.key === "K") {
        if (filteredConversations.length === 0) return;
        e.preventDefault();
        const curIdx = filteredConversations.findIndex(
          (c) => c._id === effectiveConversationId,
        );
        const prev =
          filteredConversations[Math.max(0, curIdx <= 0 ? 0 : curIdx - 1)];
        if (prev) handleSelectConversation(prev._id, prev.unreadCount);
      } else if ((e.key === "n" || e.key === "N") && effectiveConversationId) {
        e.preventDefault();
        setComposerMode((m) => (m === "reply" ? "whisper" : "reply"));
      } else if ((e.key === "e" || e.key === "E") && activeConversation) {
        e.preventDefault();
        void handleToggleStatus();
      } else if ((e.key === "i" || e.key === "I") && activeContact && onOpenContact360) {
        e.preventDefault();
        onOpenContact360(activeContact._id, orderedConversationContactIds);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    selectedBulkIds.length,
    filteredConversations,
    effectiveConversationId,
    handleSelectConversation,
    activeConversation,
    handleToggleStatus,
    activeContact,
    onOpenContact360,
    orderedConversationContactIds,
  ]);

  const handleRowClick = (e: MouseEvent, conv: InboxConversationItem) => {
    if (e.shiftKey) {
      e.preventDefault();
      const anchor = selectionAnchorId ?? effectiveConversationId ?? conv._id;
      const startIdx = filteredConversations.findIndex((c) => c._id === anchor);
      const endIdx = filteredConversations.findIndex((c) => c._id === conv._id);
      if (startIdx >= 0 && endIdx >= 0) {
        const [from, to] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        setSelectedBulkIds(filteredConversations.slice(from, to + 1).map((c) => c._id));
      } else {
        setSelectedBulkIds([conv._id]);
      }
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setSelectionAnchorId(conv._id);
      setSelectedBulkIds((prev) => {
        const base =
          prev.length === 0 &&
          effectiveConversationId &&
          effectiveConversationId !== conv._id
            ? [effectiveConversationId]
            : prev;
        return base.includes(conv._id)
          ? base.filter((id) => id !== conv._id)
          : [...base, conv._id];
      });
      return;
    }
    if (selectedBulkIds.length > 0) setSelectedBulkIds([]);
    setSelectionAnchorId(conv._id);
    handleSelectConversation(conv._id, conv.unreadCount);
  };

  const handleSummarizeConversation = async (convId: Id<"crmConversations">) => {
    setSummarizing(true);
    try {
      const summary = await summarizeThread({ conversationId: convId });
      if (convId === effectiveConversationId) {
        setSummaryText(summary);
      }
      toast.success("AI contact review updated");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not summarize conversation"));
    } finally {
      setSummarizing(false);
    }
  };

  const handleSummarize = async () => {
    if (!activeConversation) return;
    await handleSummarizeConversation(activeConversation._id);
  };

  const handleAiDraft = async () => {
    if (!activeConversation) return;
    setDrafting(true);
    try {
      const suggestion = await draftSuggestedReply({
        conversationId: activeConversation._id,
      });
      setComposerMode("reply");
      setDraftText(suggestion);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not generate draft reply"));
    } finally {
      setDrafting(false);
    }
  };

  const handleSend = async () => {
    if (!activeConversation) return;
    const text = draftText.trim();
    if (composerMode === "whisper") {
      if (!text) return;
      if (pendingMedia) {
        toast.info("Internal notes are text-only — remove the attachment or switch to Reply.");
        return;
      }
      setSending(true);
      try {
        await addWhisperNote({
          conversationId: activeConversation._id,
          content: text,
          workspaceId,
        });
        setDraftText("");
        toast.success("Internal whisper note added");
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not send message"));
      } finally {
        setSending(false);
      }
      return;
    }

    const templateToSend = selectedMetaTemplate;
    if (!text && !pendingMedia && !templateToSend) return;

    const templateBodyParams = templateToSend
      ? buildInboxMetaTemplateBodyParams(templateToSend.variables, activeContact)
      : [];
    const renderedTemplateText = templateToSend
      ? renderInboxMetaTemplatePreview(
          templateToSend.body,
          templateToSend.variables,
          activeContact,
        )
      : "";
    const contentToSave = templateToSend ? renderedTemplateText : text;

    setSending(true);
    try {
      let uploadedMedia: {
        storageId: Id<"_storage">;
        kind: PendingMediaAttachment["kind"];
        mimeType: string;
        fileName: string;
        sizeBytes: number;
      } | null = null;

      if (pendingMedia && !templateToSend) {
        const { uploadUrl } = await generateMediaUploadUrl({ workspaceId });
        const uploadRes = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": pendingMedia.mimeType },
          body: pendingMedia.file,
        });
        if (!uploadRes.ok) {
          throw new Error("Could not upload attachment. Please try again.");
        }
        const uploadedBody = (await uploadRes.json().catch(() => ({}))) as {
          storageId?: Id<"_storage">;
        };
        if (!uploadedBody.storageId) {
          throw new Error("Upload finished without a file reference. Please try again.");
        }
        uploadedMedia = {
          storageId: uploadedBody.storageId,
          kind: pendingMedia.kind,
          mimeType: pendingMedia.mimeType,
          fileName: pendingMedia.fileName,
          sizeBytes: pendingMedia.sizeBytes,
        };
      }

      // Attempt WhatsApp Gateway delivery when a channel is linked.
      let gatewayNotice: string | null = null;
      let externalMessageId: string | undefined;
      let deliveryStatus: "sent" | "failed" | undefined;
      const linkedChannel = channelMap.get(activeConversation.channelId);
      const targetPhone =
        activeContact?.phone || activeConversation.externalJid || "";

      if (activeConversation.channelId && targetPhone) {
        try {
          const res = await sendViaGateway({
            channelId: activeConversation.channelId,
            workspaceId,
            ...(linkedChannel?.agentId ? { agentId: linkedChannel.agentId } : {}),
            phone: targetPhone,
            freeWindowActive,
            ...(templateToSend
              ? {
                  text: renderedTemplateText,
                  template: {
                    name: templateToSend.name,
                    language: templateToSend.language,
                    category: templateToSend.category,
                    ...(templateBodyParams.length > 0
                      ? { bodyParams: templateBodyParams }
                      : {}),
                  },
                }
              : {
                  ...(text ? { text } : {}),
                  ...(uploadedMedia
                    ? {
                        media: {
                          storageId: uploadedMedia.storageId,
                          kind: uploadedMedia.kind,
                          mimeType: uploadedMedia.mimeType,
                          fileName: uploadedMedia.fileName,
                          ...(text ? { caption: text } : {}),
                        },
                      }
                    : {}),
                }),
          });
          if (!res.ok) {
            gatewayNotice =
              res.error ||
              "WhatsApp Gateway returned an error — saved in CRM only.";
            deliveryStatus = "failed";
          } else {
            if (typeof res.messageId === "string" && res.messageId) {
              externalMessageId = res.messageId;
            }
            deliveryStatus = "sent";
          }
        } catch (err) {
          gatewayNotice = getErrorMessage(
            err,
            "WhatsApp Gateway is offline — reply saved in CRM, but not sent to WhatsApp.",
          );
          deliveryStatus = "failed";
        }
      }

      await sendHumanReply({
        conversationId: activeConversation._id,
        content: contentToSave,
        workspaceId,
        ...(externalMessageId ? { externalMessageId } : {}),
        ...(deliveryStatus ? { deliveryStatus } : {}),
        ...(gatewayNotice ? { deliveryError: gatewayNotice } : {}),
        ...(replyToMsg
          ? {
              replyToMessageId: replyToMsg.id,
              replyToPreview: `${replyToMsg.sender}: ${replyToMsg.preview}`,
            }
          : {}),
        ...(uploadedMedia
          ? {
              mediaStorageId: uploadedMedia.storageId,
              mediaMimeType: uploadedMedia.mimeType,
              mediaFileName: uploadedMedia.fileName,
              mediaSizeBytes: uploadedMedia.sizeBytes,
              mediaKind: uploadedMedia.kind,
            }
          : {}),
      });
      setDraftText("");
      setReplyToMsg(null);
      setPendingMediaState(null);
      setSelectedMetaTemplateState(null);
      if (gatewayNotice) {
        toast.warning(gatewayNotice);
      } else {
        toast.success(
          templateToSend
            ? "Template sent"
            : uploadedMedia
              ? "Attachment sent"
              : "Reply sent",
        );
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not send message"));
    } finally {
      setSending(false);
    }
  };

  const handleSendInteractive = async (payload: InteractiveMessagePayload) => {
    if (!activeConversation) return;
    setSending(true);
    try {
      let gatewayNotice: string | null = null;
      let externalMessageId: string | undefined;
      let deliveryStatus: "sent" | "failed" | undefined;
      let fallbackTextUsed = false;
      const linkedChannel = channelMap.get(activeConversation.channelId);
      const targetPhone =
        activeContact?.phone || activeConversation.externalJid || "";

      if (activeConversation.channelId && targetPhone) {
        try {
          const res = await sendViaGateway({
            channelId: activeConversation.channelId,
            workspaceId,
            ...(linkedChannel?.agentId ? { agentId: linkedChannel.agentId } : {}),
            phone: targetPhone,
            text: payload.body,
            interactive: payload,
            freeWindowActive,
          });
          if (!res.ok) {
            gatewayNotice =
              res.error ||
              "WhatsApp Gateway returned an error — saved in CRM only.";
            deliveryStatus = "failed";
          } else {
            if (typeof res.messageId === "string" && res.messageId) {
              externalMessageId = res.messageId;
            }
            fallbackTextUsed = Boolean(res.fallbackTextUsed);
            deliveryStatus = "sent";
          }
        } catch (err) {
          gatewayNotice = getErrorMessage(
            err,
            "WhatsApp Gateway is offline — reply saved in CRM, but not sent to WhatsApp.",
          );
          deliveryStatus = "failed";
        }
      }

      await sendHumanReply({
        conversationId: activeConversation._id,
        content: payload.body,
        workspaceId,
        ...(externalMessageId ? { externalMessageId } : {}),
        ...(deliveryStatus ? { deliveryStatus } : {}),
        ...(gatewayNotice ? { deliveryError: gatewayNotice } : {}),
        ...(replyToMsg
          ? {
              replyToMessageId: replyToMsg.id,
              replyToPreview: `${replyToMsg.sender}: ${replyToMsg.preview}`,
            }
          : {}),
        interactivePayload: {
          ...payload,
          fallbackTextUsed,
        },
      });
      setReplyToMsg(null);
      if (gatewayNotice) {
        toast.warning(gatewayNotice);
      } else {
        toast.success(
          fallbackTextUsed
            ? "Sent as numbered text (QR line)"
            : "Interactive message sent",
        );
      }
    } finally {
      setSending(false);
    }
  };

  const handleSendCallRequest = async () => {
    if (!activeConversation || sendingCallRequest) return;
    setSendingCallRequest(true);
    try {
      await handleSendInteractive(
        buildCallRequestInteractivePayload(activeContact?.name),
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not send call request card"));
    } finally {
      setSendingCallRequest(false);
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    if (!activeContact) return;
    try {
      await toggleContactTag({
        contactId: activeContact._id,
        workspaceId,
        tag: tagToRemove,
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not remove tag"));
    }
  };

  const handleExportChat = () => {
    if (!activeThread || !activeConversation) return;
    const contactName = activeContact?.name ?? activeConversation.externalJid;
    exportChatAsText(activeThread.messages, contactName);
    toast.success("Chat exported (.txt)");
  };

  const handleInsertBookingLink = (slug: string, titleOrName: string) => {
    const url = `${window.location.origin}/book/${slug}`;
    setDraftText(
      draftText
        ? `${draftText}\nBook here: ${url}`
        : `Hi! You can book a slot (${titleOrName}) here: ${url}`,
    );
    toast.success("Booking link inserted into composer");
  };

  const handleRequestDeleteConversation = useCallback(
    (convId: Id<"crmConversations">) => {
      setDeleteTargetConvId(convId);
      setDeleteDialogOpen(true);
    },
    [],
  );

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      {/* Left Pane: Conversation List (Resizable & Persisted) */}
      <InboxConversationList
        workspaceId={workspaceId}
        listColumn={listColumn}
        receivingStatus={receivingStatus}
        conversations={conversations}
        filteredConversations={filteredConversations}
        effectiveConversationId={effectiveConversationId}
        draftsByConvId={draftsByConvId}
        selectedBulkIds={selectedBulkIds}
        onClearBulkSelection={() => setSelectedBulkIds([])}
        filter={filter}
        onFilterChange={setFilter}
        labelFilter={labelFilter}
        onLabelFilterChange={setLabelFilter}
        channelFilter={effectiveChannelFilter}
        onChannelFilterChange={setChannelFilter}
        inboxChannels={inboxChannels}
        hasMultipleCrmLines={hasMultipleCrmLines}
        channelsLoaded={channelsData !== undefined}
        connectedCrmCount={connectedCrmCount}
        crmChannelCount={crmChannels.length}
        search={search}
        onSearchChange={setSearch}
        activeFilterBadgeLabel={activeFilterBadgeLabel}
        unreadCountTotal={unreadCountTotal}
        needsHumanCount={needsHumanCount}
        workspaceTags={workspaceTags}
        pipelines={pipelines}
        defaultPipeline={defaultPipeline}
        stageByIdMap={stageByIdMap}
        members={members}
        copilotHighlightConvId={copilotHighlightConvId}
        orderedConversationContactIds={orderedConversationContactIds}
        onRowClick={handleRowClick}
        onSelectConversation={handleSelectConversation}
        onOpenContact360={onOpenContact360}
        onViewInPipeline={onViewInPipeline}
        onAskCopilot={onAskCopilot}
        onCreateTicket={setTicketDraft}
        onRequestDeleteConversation={handleRequestDeleteConversation}
        onRequestBulkDelete={() => setBulkDeleteDialogOpen(true)}
        onRefreshAiReview={handleSummarizeConversation}
      />

      {/* Center Pane: Message Thread & Composer */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-muted/20">
        {!effectiveConversationId ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
            <MessageSquare className="size-8 opacity-40" />
            <p className="text-sm font-medium text-foreground">
              {initialContactId && !initialMatchedConv
                ? initialContactData?.contact?.name
                  ? `No WhatsApp thread with ${initialContactData.contact.name} yet`
                  : "No WhatsApp conversation for this contact yet"
                : "Select a conversation"}
            </p>
            <p className="max-w-sm text-xs">
              {initialContactId && !initialMatchedConv
                ? "Their details are loaded in the Contact Info panel on the right. Start a conversation now to send the first WhatsApp message or add an internal note."
                : "Choose a WhatsApp thread on the left to view messages, collaborate with internal whispers, or take over from AI."}
            </p>
            {initialContactId && !initialMatchedConv ? (
              <Button
                type="button"
                size="sm"
                disabled={startingConversation}
                onClick={() => void handleStartContactConversation()}
                className="mt-1 cursor-pointer gap-1.5"
              >
                {startingConversation ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <MessageSquare className="size-3.5" />
                )}
                Start Conversation / Add Note
              </Button>
            ) : (
              (conversations?.length ?? 0) === 0 && (
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  <Button asChild type="button" size="sm" variant="default">
                    <Link to={`/w/${workspaceId}/marketing?tab=forms`}>
                      Create Lead Form
                    </Link>
                  </Button>
                  <Button asChild type="button" size="sm" variant="outline">
                    <Link to={`/w/${workspaceId}/settings?tab=channels`}>
                      Connect WhatsApp
                    </Link>
                  </Button>
                </div>
              )
            )}
          </div>
        ) : activeThread === undefined ? (
          <div className="flex flex-1 items-center justify-center">
            <Spinner className="size-6" />
          </div>
        ) : (
          <>
            <InboxThreadHeader
              workspaceId={workspaceId}
              activeContact={activeContact}
              activeConversation={activeConversation}
              activeChannel={activeThread.channel}
              hasMultipleCrmLines={hasMultipleCrmLines}
              contactPipeline={contactPipeline}
              workspaceTags={workspaceTags}
              tagColorMap={tagColorMap}
              members={members}
              memberNameMap={memberNameMap}
              inboxAssets={inboxAssets}
              openContactTickets={openContactTickets}
              activeLastInboundAt={activeLastInboundAt}
              orderedConversationContactIds={orderedConversationContactIds}
              inspectorOpen={inspectorOpen}
              onUpdateInspectorOpen={updateInspectorOpen}
              starredCount={starredCount}
              starredOnly={starredOnly}
              onToggleStarredOnly={() => setStarredOnly((v) => !v)}
              onClearStarredOnly={() => setStarredOnly(false)}
              visibleMessagesCount={visibleMessages.length}
              threadSearchOpen={threadSearchOpen}
              threadSearchQuery={threadSearchQuery}
              onToggleThreadSearch={() => {
                setThreadSearchOpen((v) => !v);
                setThreadSearchQuery("");
              }}
              onThreadSearchQueryChange={setThreadSearchQuery}
              summarizing={summarizing}
              summaryText={summaryText}
              onDismissSummary={() => setSummaryText(null)}
              onSummarize={handleSummarize}
              onToggleMode={handleToggleMode}
              onToggleStatus={handleToggleStatus}
              onSendCallRequest={handleSendCallRequest}
              sendingCallRequest={sendingCallRequest}
              onExportChat={handleExportChat}
              onInsertBookingLink={handleInsertBookingLink}
              onCreateTicket={setTicketDraft}
              onRequestDeleteConversation={handleRequestDeleteConversation}
              onOpenTagManager={() => setTagManagerOpen(true)}
              onOpenContact360={onOpenContact360}
              onViewInPipeline={onViewInPipeline}
              onOpenTicket={onOpenTicket}
              onAskCopilot={onAskCopilot}
            />

            <InboxMessageList
              workspaceId={workspaceId}
              effectiveConversationId={effectiveConversationId}
              activeConversationId={activeConversation?._id}
              activeContact={activeContact}
              totalMessagesCount={activeThread.messages.length}
              visibleMessages={visibleMessages}
              starredOnly={starredOnly}
              onClearMessageFilters={() => {
                setStarredOnly(false);
                setThreadSearchQuery("");
              }}
              onReplyToMessage={setReplyToMsg}
              onForwardMessage={setForwardMsgId}
              onCreateTicket={setTicketDraft}
              onAskCopilot={onAskCopilot}
              messagesEndRef={messagesEndRef}
            />

            <InboxComposer
              workspaceId={workspaceId}
              effectiveConversationId={effectiveConversationId}
              activeContact={activeContact}
              composerMode={composerMode}
              onComposerModeChange={setComposerMode}
              draftText={draftText}
              onDraftTextChange={setDraftText}
              pendingMedia={pendingMedia}
              onPendingMediaChange={setPendingMedia}
              replyToMsg={replyToMsg}
              onClearReplyToMsg={() => setReplyToMsg(null)}
              copilotDraftGlow={copilotDraftGlow}
              onClearCopilotDraftGlow={() => setCopilotDraftGlow(false)}
              quickReplies={quickReplies}
              inboxAssets={inboxAssets}
              sending={sending}
              drafting={drafting}
              metaTemplateRequired={metaTemplateRequired}
              approvedTemplates={approvedTemplates}
              selectedMetaTemplate={selectedMetaTemplate}
              onSelectMetaTemplate={handleSelectMetaTemplate}
              channelId={activeConversation?.channelId}
              isMetaChannel={isMetaActiveChannel}
              onSend={handleSend}
              onSendInteractive={handleSendInteractive}
              onAiDraft={handleAiDraft}
              onOpenQuickReplies={() => setQuickRepliesOpen(true)}
            />
          </>
        )}
      </div>

      {/* Right Pane: Contact Info & Tasks (Resizable & Collapsible) */}
      {inspectorOpen && (
        <InboxContactPanel
          workspaceId={workspaceId}
          inspectorColumn={inspectorColumn}
          activeContact={activeContact}
          contactPipeline={contactPipeline}
          members={members}
          tagColorMap={tagColorMap}
          onClose={() => updateInspectorOpen(false)}
          onRequestRemoveTag={setTagToDelete}
          onOpenTagManager={() => setTagManagerOpen(true)}
        />
      )}

      <InboxDialogs
        workspaceId={workspaceId}
        conversations={conversations}
        quickRepliesOpen={quickRepliesOpen}
        onCloseQuickReplies={() => setQuickRepliesOpen(false)}
        bulkDeleteDialogOpen={bulkDeleteDialogOpen}
        onBulkDeleteDialogOpenChange={setBulkDeleteDialogOpen}
        selectedBulkIdsCount={selectedBulkIds.length}
        onConfirmBulkDelete={async () => {
          const count = selectedBulkIds.length;
          await bulkDeleteConversations({
            workspaceId,
            conversationIds: selectedBulkIds,
          });
          if (
            effectiveConversationId &&
            selectedBulkIds.includes(effectiveConversationId)
          ) {
            setSelectedConversationId(null);
          }
          setSelectedBulkIds([]);
          toast.success(`Deleted ${count} chat thread(s)`);
        }}
        forwardMsgId={forwardMsgId}
        onCloseForwardMessage={() => setForwardMsgId(null)}
        deleteDialogOpen={deleteDialogOpen}
        onDeleteDialogOpenChange={(open) => {
          setDeleteDialogOpen(open);
          if (!open) setDeleteTargetConvId(null);
        }}
        onConfirmDeleteThread={async () => {
          const targetId = deleteTargetConvId ?? effectiveConversationId;
          if (!targetId) return;
          await deleteConversation({
            conversationId: targetId,
            workspaceId,
          });
          if (targetId === effectiveConversationId) {
            setSelectedConversationId(null);
          }
          setDeleteTargetConvId(null);
          toast.success("Chat thread deleted");
        }}
        ticketDraft={ticketDraft}
        onCloseTicketDraft={() => setTicketDraft(null)}
        onTicketCreated={onOpenTicket}
        tagToDelete={tagToDelete}
        onCloseTagToDelete={() => setTagToDelete(null)}
        onConfirmRemoveTag={handleRemoveTag}
        tagManagerOpen={tagManagerOpen}
        onTagManagerOpenChange={setTagManagerOpen}
      />
    </div>
  );
}
