import type { CSSProperties, MouseEvent } from "react";
import { useMutation } from "convex/react";
import { Link } from "react-router-dom";
import {
  Archive,
  ArrowUpRight,
  Bot,
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Filter,
  Kanban,
  LifeBuoy,
  MessageSquare,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  User,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip.tsx";
import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { ContactAvatar, TAG_COLORS } from "../crm-shared-ui.tsx";
import {
  formatCompactRelativeTime,
  getChannelDisplayName,
  getChannelStatusDotClass,
  resolveChannelBadgeLabel,
  type InboxChannelFilter,
  type InboxChannelItem,
  type InboxConversationItem,
  type InboxFilter,
  type InboxMember,
  type InboxPipeline,
  type InboxReceivingStatus,
  type InboxTicketDraft,
  type InboxWorkspaceTag,
  type PersistedColumnWidth,
} from "./inbox-helpers.ts";
import { ColumnResizeHandle } from "./resizable-column.tsx";

export function InboxConversationList({
  workspaceId,
  listColumn,
  receivingStatus,
  conversations,
  filteredConversations,
  effectiveConversationId,
  draftsByConvId,
  selectedBulkIds,
  onClearBulkSelection,
  filter,
  onFilterChange,
  labelFilter,
  onLabelFilterChange,
  channelFilter,
  onChannelFilterChange,
  inboxChannels,
  hasMultipleCrmLines,
  channelsLoaded,
  connectedCrmCount,
  crmChannelCount,
  search,
  onSearchChange,
  activeFilterBadgeLabel,
  unreadCountTotal,
  needsHumanCount,
  workspaceTags,
  pipelines,
  defaultPipeline,
  stageByIdMap,
  members,
  copilotHighlightConvId,
  orderedConversationContactIds,
  onRowClick,
  onSelectConversation,
  onOpenContact360,
  onViewInPipeline,
  onAskCopilot,
  onCreateTicket,
  onRequestDeleteConversation,
  onRequestBulkDelete,
  onRefreshAiReview,
}: {
  workspaceId: Id<"workspaces">;
  listColumn: PersistedColumnWidth;
  receivingStatus: InboxReceivingStatus | undefined;
  conversations: InboxConversationItem[] | undefined;
  filteredConversations: InboxConversationItem[];
  effectiveConversationId: Id<"crmConversations"> | null;
  draftsByConvId: Record<string, string>;
  selectedBulkIds: Id<"crmConversations">[];
  onClearBulkSelection: () => void;
  filter: InboxFilter;
  onFilterChange: (filter: InboxFilter) => void;
  labelFilter: string | null;
  onLabelFilterChange: (label: string | null) => void;
  channelFilter: InboxChannelFilter;
  onChannelFilterChange: (filter: InboxChannelFilter) => void;
  inboxChannels: InboxChannelItem[];
  hasMultipleCrmLines: boolean;
  channelsLoaded: boolean;
  connectedCrmCount: number;
  crmChannelCount: number;
  search: string;
  onSearchChange: (value: string) => void;
  activeFilterBadgeLabel: string | null;
  unreadCountTotal: number;
  needsHumanCount: number;
  workspaceTags: InboxWorkspaceTag[];
  pipelines: InboxPipeline[] | undefined;
  defaultPipeline: InboxPipeline | null;
  stageByIdMap: Map<string, { id: string; name: string; color: string }>;
  members: InboxMember[];
  copilotHighlightConvId: string | null;
  orderedConversationContactIds: Id<"crmContacts">[];
  onRowClick: (e: MouseEvent, conv: InboxConversationItem) => void;
  onSelectConversation: (convId: Id<"crmConversations">, unreadCount: number) => void;
  onOpenContact360?: (
    contactId: Id<"crmContacts">,
    orderedIds?: Id<"crmContacts">[],
  ) => void;
  onViewInPipeline?: (contactId: Id<"crmContacts">) => void;
  onAskCopilot?: (prompt: string) => void;
  onCreateTicket: (draft: InboxTicketDraft) => void;
  onRequestDeleteConversation: (convId: Id<"crmConversations">) => void;
  onRequestBulkDelete: () => void;
  onRefreshAiReview: (convId: Id<"crmConversations">) => Promise<void>;
}) {
  const setWhatsappReceivingEnabled = useMutation(api.crm.setWhatsappReceivingEnabled);
  const bulkUpdateConversations = useMutation(
    api.crm_inbox_plus.bulkUpdateConversations,
  );
  const moveContactStage = useMutation(api.crm.moveContactStage);
  const assignConversation = useMutation(api.crm.assignConversation);
  const toggleContactTag = useMutation(api.crm.toggleContactTag);
  const markRead = useMutation(api.crm.markConversationRead);
  const markUnread = useMutation(api.crm.markConversationUnread);
  const setMode = useMutation(api.crm.setConversationMode);
  const setMuted = useMutation(api.crm_inbox_plus.setConversationMuted);
  const setArchived = useMutation(api.crm_inbox_plus.setConversationArchived);
  const selectedChannel =
    channelFilter !== "all"
      ? (inboxChannels.find((ch) => ch._id === channelFilter) ?? null)
      : null;
  const showChannelFilter = inboxChannels.length > 1;
  // Built as a multichannel stack so future live channels (Instagram, Messenger, etc.) slot in automatically.
  const activeChannelIndicators = [
    {
      slug: "whatsapp",
      name: "WhatsApp",
      connected: connectedCrmCount > 0,
      tooltip: !channelsLoaded
        ? "WhatsApp: Checking status..."
        : crmChannelCount === 0
          ? "WhatsApp: Not connected yet"
          : connectedCrmCount > 0
            ? `WhatsApp: Online · ${connectedCrmCount}/${crmChannelCount} connected`
            : `WhatsApp: Offline · 0/${crmChannelCount} connected`,
    },
  ];

  return (
    <div
      data-inbox-list
      style={{ "--list-width": `${listColumn.width}px` } as CSSProperties}
      className="relative flex w-full shrink-0 flex-col border-b lg:h-full lg:w-[var(--list-width)] lg:border-r lg:border-b-0"
    >
      <ColumnResizeHandle
        ariaLabel="Resize conversation list column"
        handleSide="right"
        column={listColumn}
      />
      {receivingStatus?.enabled === false && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
          <span className="truncate font-medium">
            WhatsApp Offline — receiving paused
          </span>
          <button
            type="button"
            onClick={() =>
              void setWhatsappReceivingEnabled({ workspaceId, enabled: true }).then(
                () => {
                  toast.success(
                    "WhatsApp Inbox Online — receiving incoming messages.",
                  );
                },
              )
            }
            className="shrink-0 cursor-pointer rounded border border-amber-500/40 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold hover:bg-amber-500/30"
          >
            Resume
          </button>
        </div>
      )}
      <div className="space-y-2 border-b p-2.5">
        {/* Calm Left Header: Inbox on left, overlapping multichannel icons + Manage channels ↗ on right */}
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight">Inbox</h2>
            {selectedBulkIds.length > 0 && (
              <button
                type="button"
                onClick={onClearBulkSelection}
                title="Clear selection (Esc)"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/15"
              >
                <span>{selectedBulkIds.length} selected · Esc</span>
                <X className="size-2.5" />
              </button>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <div
              className="flex items-center -space-x-1.5"
              aria-label="Connected inbox channels"
            >
              {activeChannelIndicators.map((ch) => (
                <Tooltip key={ch.slug}>
                  <TooltipTrigger asChild>
                    <span
                      tabIndex={0}
                      aria-label={ch.tooltip}
                      className="relative inline-flex size-5 items-center justify-center rounded-full bg-background ring-2 ring-background focus-visible:outline-none focus-visible:ring-primary"
                    >
                      <IntegrationIcon
                        slug={ch.slug}
                        className={`size-5 rounded-full transition-opacity ${
                          ch.connected ? "" : "opacity-65 grayscale"
                        }`}
                      />
                      {channelsLoaded && !ch.connected && (
                        <span className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-amber-500 ring-[1.5px] ring-background" />
                      )}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" sideOffset={6}>
                    {ch.tooltip}
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  to={`/w/${workspaceId}/settings?tab=channels`}
                  aria-label="Manage channels"
                  className="inline-flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                Manage channels
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search chats..."
            className="h-8 pl-8 text-xs"
          />
        </div>

        {/* Minimal filter bar: All + Filter by ▾ (+ Line ▾ when 2+ CRM/backup lines) */}
        <div className="flex items-center gap-1.5 pb-0.5">
          <button
            type="button"
            onClick={() => {
              onFilterChange("all");
              onLabelFilterChange(null);
              onChannelFilterChange("all");
            }}
            className={`inline-flex shrink-0 cursor-pointer items-center rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              !activeFilterBadgeLabel && !selectedChannel
                ? "border-foreground/20 bg-foreground text-background"
                : "border-border/75 bg-card/45 text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            All
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={`inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  activeFilterBadgeLabel
                    ? "border-foreground/20 bg-foreground text-background"
                    : "border-border/75 bg-card/45 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Filter className="size-3 shrink-0" />
                <span className="truncate">
                  {activeFilterBadgeLabel ?? "Filter by"}
                </span>
                <ChevronDown className="size-3 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuItem
                onClick={() => {
                  onFilterChange("unread");
                  onLabelFilterChange(null);
                }}
              >
                <span className="flex-1">Unread</span>
                {unreadCountTotal > 0 && (
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {unreadCountTotal}
                  </span>
                )}
                {filter === "unread" && !labelFilter && (
                  <Check className="ml-1.5 size-3.5 text-primary" />
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  onFilterChange("needs_human");
                  onLabelFilterChange(null);
                }}
              >
                <span className="flex-1">Needs Human</span>
                {needsHumanCount > 0 && (
                  <span className="font-mono text-[10px] text-amber-500">
                    {needsHumanCount}
                  </span>
                )}
                {filter === "needs_human" && !labelFilter && (
                  <Check className="ml-1.5 size-3.5 text-primary" />
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  onFilterChange("resolved");
                  onLabelFilterChange(null);
                }}
              >
                <span className="flex-1">Resolved</span>
                {filter === "resolved" && !labelFilter && (
                  <Check className="ml-1.5 size-3.5 text-primary" />
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  onFilterChange("archived");
                  onLabelFilterChange(null);
                }}
              >
                <Archive className="mr-2 size-3.5" />
                <span className="flex-1">Archived</span>
                {filter === "archived" && !labelFilter && (
                  <Check className="ml-1.5 size-3.5 text-primary" />
                )}
              </DropdownMenuItem>

              {workspaceTags.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Tags
                  </div>
                  {workspaceTags.map((tag) => {
                    const dotClass = (TAG_COLORS[tag.color] ?? TAG_COLORS.slate).dotClass;
                    const isSelected =
                      labelFilter?.toLowerCase() === tag.name.toLowerCase();
                    return (
                      <DropdownMenuItem
                        key={tag.name}
                        onClick={() => {
                          onFilterChange("all");
                          onLabelFilterChange(tag.name);
                        }}
                      >
                        <span
                          className={`mr-2 size-2 shrink-0 rounded-full ${dotClass}`}
                        />
                        <span className="flex-1 truncate">{tag.name}</span>
                        {tag.count > 0 && (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {tag.count}
                          </span>
                        )}
                        {isSelected && (
                          <Check className="ml-1.5 size-3.5 text-primary" />
                        )}
                      </DropdownMenuItem>
                    );
                  })}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {showChannelFilter && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  title="Filter by WhatsApp line"
                  className={`inline-flex min-w-0 cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                    selectedChannel
                      ? "border-foreground/20 bg-foreground text-background"
                      : "border-border/75 bg-card/45 text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <Smartphone className="size-3 shrink-0" />
                  <span className="truncate">
                    {selectedChannel
                      ? getChannelDisplayName(selectedChannel)
                      : "All lines"}
                  </span>
                  <ChevronDown className="size-3 shrink-0" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuItem onClick={() => onChannelFilterChange("all")}>
                  <span className="flex-1">All lines</span>
                  {!selectedChannel && (
                    <Check className="ml-1.5 size-3.5 text-primary" />
                  )}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {inboxChannels.map((ch) => {
                  const displayName = getChannelDisplayName(ch);
                  const secondary =
                    ch.department?.trim() && ch.label.trim() !== ch.department.trim()
                      ? ch.label.trim()
                      : ch.channelRole === "backup"
                        ? "Backup"
                        : null;
                  const isSelected = selectedChannel?._id === ch._id;
                  return (
                    <DropdownMenuItem
                      key={ch._id}
                      onClick={() => onChannelFilterChange(ch._id)}
                    >
                      <span
                        className={`mr-2 size-2 shrink-0 rounded-full ${getChannelStatusDotClass(ch.status)}`}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {displayName}
                        {secondary && (
                          <span className="ml-1.5 text-[10px] text-muted-foreground">
                            · {secondary}
                          </span>
                        )}
                      </span>
                      {isSelected && (
                        <Check className="ml-1.5 size-3.5 shrink-0 text-primary" />
                      )}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto divide-y">
        {conversations === undefined ? (
          <div className="flex items-center justify-center py-12">
            <Spinner className="size-5" />
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="space-y-3 px-4 py-10 text-center text-sm text-muted-foreground">
            <p>
              {conversations.length === 0
                ? "No WhatsApp conversations yet. Inbound WhatsApp messages will appear here automatically."
                : "No conversations match your current filter."}
            </p>
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const selected = conv._id === effectiveConversationId;
            const rowDraft = (draftsByConvId[conv._id] ?? "").trim();
            const isBulkChecked = selectedBulkIds.includes(conv._id);
            const convStage = conv.contact?.stageId
              ? stageByIdMap.get(conv.contact.stageId)
              : undefined;
            const convPipeline =
              (conv.contact?.pipelineId
                ? pipelines?.find((p) => p._id === conv.contact!.pipelineId)
                : undefined) ?? defaultPipeline;
            const contactDisplayName = conv.contact?.name ?? conv.externalJid;
            const lineBadgeLabel = resolveChannelBadgeLabel({
              department: conv.channelDepartment,
              label: conv.channelLabel,
              hasMultipleCrmLines,
            });
            const reviewSummary =
              conv.aiReview?.trim() ||
              conv.contact?.notes?.trim() ||
              conv.escalationReason?.trim() ||
              "No AI review yet — use Actions → Refresh AI Review.";

            return (
              <ContextMenu key={conv._id}>
                <ContextMenuTrigger asChild>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={(e) => onRowClick(e, conv)}
                    onDoubleClick={() => {
                      if (conv.contact?._id && onOpenContact360) {
                        onOpenContact360(conv.contact._id, orderedConversationContactIds);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectConversation(conv._id, conv.unreadCount);
                      }
                    }}
                    className={`group flex w-full cursor-pointer flex-col gap-1 px-3 py-2.5 text-left transition-colors select-none ${
                      copilotHighlightConvId === conv._id
                        ? "bg-muted/80 ring-2 ring-inset ring-foreground/30"
                        : isBulkChecked
                          ? "bg-muted/80 ring-1 ring-inset ring-foreground/25"
                          : selected
                            ? "bg-muted/65"
                            : "hover:bg-muted/35"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ContactAvatar
                          name={contactDisplayName}
                          source={conv.contact?.source ?? "whatsapp"}
                          size="sm"
                          unread={conv.unreadCount > 0}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium text-foreground">
                              {contactDisplayName}
                            </span>
                            {convStage && (
                              <span
                                title={`Stage: ${convStage.name}`}
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: convStage.color }}
                              />
                            )}
                            {conv.status === "needs_human" && (
                              <span
                                title="Needs human review"
                                className="size-2 shrink-0 rounded-full bg-amber-500"
                              />
                            )}
                          </div>
                          {(conv.contact?.company || lineBadgeLabel) && (
                            <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                              {conv.contact?.company && (
                                <span className="truncate">
                                  {conv.contact.company}
                                </span>
                              )}
                              {conv.contact?.company && lineBadgeLabel && (
                                <span className="shrink-0 opacity-50">·</span>
                              )}
                              {lineBadgeLabel && (
                                <span
                                  title={
                                    conv.channelLabel &&
                                    conv.channelLabel !== lineBadgeLabel
                                      ? `${conv.channelLabel} · ${lineBadgeLabel}`
                                      : lineBadgeLabel
                                  }
                                  className="max-w-[110px] shrink-0 truncate rounded bg-foreground/5 px-1.5 py-0 text-[10px] font-medium text-muted-foreground"
                                >
                                  {lineBadgeLabel}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                        {conv.muted && (
                          <VolumeX className="size-3 text-muted-foreground" />
                        )}
                        {conv.unreadCount > 0 && (
                          <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-semibold text-background tabular-nums">
                            {conv.unreadCount}
                          </span>
                        )}
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {formatCompactRelativeTime(conv.lastMessageAt)}
                        </span>
                      </div>
                    </div>

                    <p className="line-clamp-2 pl-10.5 text-xs leading-relaxed text-muted-foreground">
                      {reviewSummary}
                    </p>

                    {rowDraft && (
                      <p className="line-clamp-1 pl-10.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                        <span className="font-semibold">Draft: </span>
                        {rowDraft}
                      </p>
                    )}
                  </div>
                </ContextMenuTrigger>

                {selectedBulkIds.length > 1 && selectedBulkIds.includes(conv._id) ? (
                  <ContextMenuContent className="w-60">
                    <div className="px-2 py-1 text-[11px] font-semibold text-muted-foreground">
                      {selectedBulkIds.length} chats selected
                    </div>
                    <ContextMenuSeparator />
                    <ContextMenuItem
                      onSelect={async () => {
                        await bulkUpdateConversations({
                          workspaceId,
                          conversationIds: selectedBulkIds,
                          action: "mark_read",
                        });
                        toast.success(`Marked ${selectedBulkIds.length} chats as read`);
                      }}
                    >
                      <CheckCheck className="size-3.5" />
                      <span>Mark {selectedBulkIds.length} as Read</span>
                    </ContextMenuItem>
                    <ContextMenuItem
                      onSelect={async () => {
                        await bulkUpdateConversations({
                          workspaceId,
                          conversationIds: selectedBulkIds,
                          action: "mark_unread",
                        });
                        toast.success(
                          `Marked ${selectedBulkIds.length} chats as unread`,
                        );
                      }}
                    >
                      <MessageSquare className="size-3.5" />
                      <span>Mark {selectedBulkIds.length} as Unread</span>
                    </ContextMenuItem>
                    <ContextMenuItem
                      onSelect={async () => {
                        const unarchiving = filter === "archived";
                        await bulkUpdateConversations({
                          workspaceId,
                          conversationIds: selectedBulkIds,
                          action: unarchiving ? "unarchive" : "archive",
                        });
                        onClearBulkSelection();
                        toast.success(
                          unarchiving
                            ? `Unarchived ${selectedBulkIds.length} chats`
                            : `Archived ${selectedBulkIds.length} chats`,
                        );
                      }}
                    >
                      <Archive className="size-3.5" />
                      <span>
                        {filter === "archived"
                          ? `Unarchive ${selectedBulkIds.length} Chats`
                          : `Archive ${selectedBulkIds.length} Chats`}
                      </span>
                    </ContextMenuItem>
                    <ContextMenuItem
                      onSelect={async () => {
                        await bulkUpdateConversations({
                          workspaceId,
                          conversationIds: selectedBulkIds,
                          action: "set_mode",
                          mode: "ai",
                        });
                        toast.success(
                          `Switched ${selectedBulkIds.length} chats to AI Auto`,
                        );
                      }}
                    >
                      <Bot className="size-3.5" />
                      <span>Switch {selectedBulkIds.length} to AI Auto</span>
                    </ContextMenuItem>
                    <ContextMenuItem
                      onSelect={async () => {
                        await bulkUpdateConversations({
                          workspaceId,
                          conversationIds: selectedBulkIds,
                          action: "set_mode",
                          mode: "manual",
                        });
                        toast.success(
                          `Switched ${selectedBulkIds.length} chats to Manual`,
                        );
                      }}
                    >
                      <User className="size-3.5" />
                      <span>Switch {selectedBulkIds.length} to Manual</span>
                    </ContextMenuItem>
                    <ContextMenuSub>
                      <ContextMenuSubTrigger>
                        <User className="mr-2 size-3.5" />
                        <span>Assign Owner to {selectedBulkIds.length}</span>
                      </ContextMenuSubTrigger>
                      <ContextMenuSubContent className="w-44">
                        <ContextMenuItem
                          onSelect={async () => {
                            await bulkUpdateConversations({
                              workspaceId,
                              conversationIds: selectedBulkIds,
                              action: "assign_owner",
                              assignedTo: undefined,
                            });
                            toast.success("Owner unassigned for selected chats");
                          }}
                        >
                          <span>Unassigned</span>
                        </ContextMenuItem>
                        {members.map((m) => (
                          <ContextMenuItem
                            key={m.userId}
                            onSelect={async () => {
                              await bulkUpdateConversations({
                                workspaceId,
                                conversationIds: selectedBulkIds,
                                action: "assign_owner",
                                assignedTo: m.userId,
                              });
                              toast.success(
                                `Assigned ${selectedBulkIds.length} chats to ${m.name || m.email || "Teammate"}`,
                              );
                            }}
                          >
                            <span className="truncate">
                              {m.name || m.email || "Member"}
                            </span>
                          </ContextMenuItem>
                        ))}
                      </ContextMenuSubContent>
                    </ContextMenuSub>

                    <ContextMenuSeparator />

                    <ContextMenuItem onSelect={onClearBulkSelection}>
                      <X className="size-3.5" />
                      <span>Clear Selection</span>
                      <ContextMenuShortcut>Esc</ContextMenuShortcut>
                    </ContextMenuItem>

                    <ContextMenuItem
                      variant="destructive"
                      onSelect={onRequestBulkDelete}
                    >
                      <Trash2 className="size-3.5" />
                      <span>Delete {selectedBulkIds.length} Chat Threads</span>
                    </ContextMenuItem>
                  </ContextMenuContent>
                ) : (
                  <ContextMenuContent className="w-56">
                    {conv.contact?._id && onOpenContact360 && (
                      <ContextMenuItem
                        onSelect={() =>
                          onOpenContact360(
                            conv.contact!._id,
                            orderedConversationContactIds,
                          )
                        }
                      >
                        <User className="size-3.5" />
                        <span>Open Contact 360°</span>
                        <ContextMenuShortcut>I</ContextMenuShortcut>
                      </ContextMenuItem>
                    )}
                    {conv.contact?._id && onViewInPipeline && (
                      <ContextMenuItem
                        onSelect={() => onViewInPipeline(conv.contact!._id)}
                      >
                        <Kanban className="size-3.5" />
                        <span>View in Pipeline</span>
                      </ContextMenuItem>
                    )}
                    {conv.contact?._id && (
                      <ContextMenuItem
                        onSelect={() =>
                          onCreateTicket({
                            contactId: conv.contact!._id,
                            conversationId: conv._id,
                            title: conv.lastMessagePreview
                              ? `Support: ${conv.lastMessagePreview.slice(0, 72)}`
                              : `Support request for ${contactDisplayName}`,
                            description: conv.lastMessagePreview ?? "",
                          })
                        }
                      >
                        <LifeBuoy className="size-3.5 text-primary" />
                        <span>Create Support Ticket</span>
                      </ContextMenuItem>
                    )}

                    {conv.contact?._id && convPipeline && (
                      <ContextMenuSub>
                        <ContextMenuSubTrigger>
                          <Sparkles className="mr-2 size-3.5" />
                          <span>Move to Stage</span>
                        </ContextMenuSubTrigger>
                        <ContextMenuSubContent className="w-44">
                          {convPipeline.stages
                            .slice()
                            .sort((a, b) => a.order - b.order)
                            .map((s) => (
                              <ContextMenuItem
                                key={s.id}
                                onSelect={async () => {
                                  await moveContactStage({
                                    contactId: conv.contact!._id,
                                    workspaceId,
                                    pipelineId: convPipeline._id,
                                    stageId: s.id,
                                  });
                                  toast.success(
                                    `Moved ${contactDisplayName} to ${s.name}`,
                                  );
                                }}
                              >
                                <span
                                  className="size-2 rounded-full"
                                  style={{ backgroundColor: s.color }}
                                />
                                <span>{s.name}</span>
                                {conv.contact?.stageId === s.id && (
                                  <Check className="ml-auto size-3.5 text-primary" />
                                )}
                              </ContextMenuItem>
                            ))}
                        </ContextMenuSubContent>
                      </ContextMenuSub>
                    )}

                    <ContextMenuSub>
                      <ContextMenuSubTrigger>
                        <User className="mr-2 size-3.5" />
                        <span>Assign Owner</span>
                      </ContextMenuSubTrigger>
                      <ContextMenuSubContent className="w-44">
                        <ContextMenuItem
                          onSelect={async () => {
                            await assignConversation({
                              conversationId: conv._id,
                              workspaceId,
                              assignedTo: undefined,
                            });
                            toast.success("Owner unassigned");
                          }}
                        >
                          <span>Unassigned</span>
                        </ContextMenuItem>
                        {members.map((m) => (
                          <ContextMenuItem
                            key={m.userId}
                            onSelect={async () => {
                              await assignConversation({
                                conversationId: conv._id,
                                workspaceId,
                                assignedTo: m.userId,
                              });
                              toast.success(
                                `Assigned to ${m.name || m.email || "Teammate"}`,
                              );
                            }}
                          >
                            <span className="truncate">
                              {m.name || m.email || "Member"}
                            </span>
                            {conv.assignedTo === m.userId && (
                              <Check className="ml-auto size-3.5 text-primary" />
                            )}
                          </ContextMenuItem>
                        ))}
                      </ContextMenuSubContent>
                    </ContextMenuSub>

                    {conv.contact?._id && workspaceTags.length > 0 && (
                      <ContextMenuSub>
                        <ContextMenuSubTrigger>
                          <Tag className="mr-2 size-3.5" />
                          <span>Tags</span>
                        </ContextMenuSubTrigger>
                        <ContextMenuSubContent className="w-48">
                          {workspaceTags.map((tag) => {
                            const has = (conv.contact?.tags ?? []).some(
                              (t) => t.toLowerCase() === tag.name.toLowerCase(),
                            );
                            const dotClass = (
                              TAG_COLORS[tag.color] ?? TAG_COLORS.slate
                            ).dotClass;
                            return (
                              <ContextMenuItem
                                key={tag.name}
                                onSelect={async () => {
                                  await toggleContactTag({
                                    contactId: conv.contact!._id,
                                    workspaceId,
                                    tag: tag.name,
                                  });
                                }}
                              >
                                <span
                                  className={`mr-2 size-2 rounded-full ${dotClass}`}
                                />
                                <span className="flex-1 truncate">{tag.name}</span>
                                {has && (
                                  <Check className="ml-auto size-3.5 text-primary" />
                                )}
                              </ContextMenuItem>
                            );
                          })}
                        </ContextMenuSubContent>
                      </ContextMenuSub>
                    )}

                    <ContextMenuSeparator />

                    <ContextMenuItem
                      onSelect={async () => {
                        if (conv.unreadCount > 0) {
                          await markRead({ conversationId: conv._id, workspaceId });
                        } else {
                          await markUnread({ conversationId: conv._id, workspaceId });
                        }
                      }}
                    >
                      <MessageSquare className="size-3.5" />
                      <span>
                        {conv.unreadCount > 0 ? "Mark as Read" : "Mark as Unread"}
                      </span>
                    </ContextMenuItem>

                    <ContextMenuItem
                      onSelect={() => void onRefreshAiReview(conv._id)}
                    >
                      <RefreshCw className="size-3.5" />
                      <span>Refresh AI Review</span>
                    </ContextMenuItem>

                    <ContextMenuItem
                      onSelect={async () => {
                        const nextMode = conv.mode === "ai" ? "manual" : "ai";
                        await setMode({
                          conversationId: conv._id,
                          mode: nextMode,
                          workspaceId,
                        });
                        toast.success(
                          nextMode === "ai"
                            ? "Switched to AI Auto"
                            : "Switched to Manual",
                        );
                      }}
                    >
                      <Bot className="size-3.5" />
                      <span>
                        {conv.mode === "ai"
                          ? "Take Over (Manual)"
                          : "Switch to AI Auto"}
                      </span>
                    </ContextMenuItem>

                    <ContextMenuItem
                      onSelect={() =>
                        void setMuted({
                          conversationId: conv._id,
                          workspaceId,
                          muted: !conv.muted,
                        })
                      }
                    >
                      <VolumeX className="size-3.5" />
                      <span>{conv.muted ? "Unmute" : "Mute"}</span>
                    </ContextMenuItem>

                    <ContextMenuItem
                      onSelect={() =>
                        void setArchived({
                          conversationId: conv._id,
                          workspaceId,
                          archived: !conv.archived,
                        })
                      }
                    >
                      <Archive className="size-3.5" />
                      <span>{conv.archived ? "Unarchive" : "Archive"}</span>
                    </ContextMenuItem>

                    {conv.contact?.phone && (
                      <ContextMenuItem
                        onSelect={() => {
                          void navigator.clipboard.writeText(`+${conv.contact!.phone}`);
                          toast.success("Phone copied");
                        }}
                      >
                        <Copy className="size-3.5" />
                        <span>Copy Phone</span>
                      </ContextMenuItem>
                    )}

                    {onAskCopilot && (
                      <ContextMenuItem
                        onSelect={() =>
                          onAskCopilot(
                            `Review WhatsApp conversation with "${contactDisplayName}" and draft the best next reply or sales follow-up.`,
                          )
                        }
                      >
                        <Sparkles className="size-3.5 text-primary" />
                        <span>Ask AI Co-Pilot</span>
                      </ContextMenuItem>
                    )}

                    <ContextMenuSeparator />

                    <ContextMenuItem
                      variant="destructive"
                      onSelect={() => onRequestDeleteConversation(conv._id)}
                    >
                      <Trash2 className="size-3.5" />
                      <span>Delete Chat Thread</span>
                    </ContextMenuItem>
                  </ContextMenuContent>
                )}
              </ContextMenu>
            );
          })
        )}
      </div>
    </div>
  );
}
