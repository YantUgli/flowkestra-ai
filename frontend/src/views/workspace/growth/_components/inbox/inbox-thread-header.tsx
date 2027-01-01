import { useMutation } from "convex/react";
import {
  Archive,
  Ban,
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  Kanban,
  LifeBuoy,
  MessageSquare,
  PanelRightOpen,
  Phone,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  Search,
  Smartphone,
  Sparkles,
  Star,
  Tag,
  Trash2,
  User,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Input } from "@/components/ui/input.tsx";
import { cn } from "@/lib/utils.ts";
import {
  ContactAvatar,
  StagePill,
  TAG_COLORS,
  TagBadge,
  WhatsappWindowBadge,
  formatDealMoney,
} from "../crm-shared-ui.tsx";
import TagPickerPopover from "../tag-picker-popover.tsx";
import {
  resolveChannelBadgeLabel,
  type InboxActiveContact,
  type InboxAssetsData,
  type InboxConversationDoc,
  type InboxMember,
  type InboxOpenTicket,
  type InboxPipeline,
  type InboxThreadChannel,
  type InboxTicketDraft,
  type InboxWorkspaceTag,
} from "./inbox-helpers.ts";

export function InboxThreadHeader({
  workspaceId,
  activeContact,
  activeConversation,
  activeChannel,
  hasMultipleCrmLines = false,
  contactPipeline,
  workspaceTags,
  tagColorMap,
  members,
  memberNameMap,
  inboxAssets,
  openContactTickets,
  activeLastInboundAt,
  orderedConversationContactIds,
  inspectorOpen,
  onUpdateInspectorOpen,
  starredCount,
  starredOnly,
  onToggleStarredOnly,
  onClearStarredOnly,
  visibleMessagesCount,
  threadSearchOpen,
  threadSearchQuery,
  onToggleThreadSearch,
  onThreadSearchQueryChange,
  summarizing,
  summaryText,
  onDismissSummary,
  onSummarize,
  onToggleMode,
  onToggleStatus,
  onSendCallRequest,
  sendingCallRequest = false,
  onExportChat,
  onInsertBookingLink,
  onCreateTicket,
  onRequestDeleteConversation,
  onOpenTagManager,
  onOpenContact360,
  onViewInPipeline,
  onOpenTicket,
  onAskCopilot,
}: {
  workspaceId: Id<"workspaces">;
  activeContact: InboxActiveContact | null;
  activeConversation: InboxConversationDoc | null;
  activeChannel?: InboxThreadChannel;
  hasMultipleCrmLines?: boolean;
  contactPipeline: InboxPipeline | null;
  workspaceTags: InboxWorkspaceTag[];
  tagColorMap: Map<string, string>;
  members: InboxMember[];
  memberNameMap: Map<string, string>;
  inboxAssets: InboxAssetsData | undefined;
  openContactTickets: InboxOpenTicket[] | undefined;
  activeLastInboundAt: string | null;
  orderedConversationContactIds: Id<"crmContacts">[];
  inspectorOpen: boolean;
  onUpdateInspectorOpen: (open: boolean) => void;
  starredCount: number;
  starredOnly: boolean;
  onToggleStarredOnly: () => void;
  onClearStarredOnly: () => void;
  visibleMessagesCount: number;
  threadSearchOpen: boolean;
  threadSearchQuery: string;
  onToggleThreadSearch: () => void;
  onThreadSearchQueryChange: (value: string) => void;
  summarizing: boolean;
  summaryText: string | null;
  onDismissSummary: () => void;
  onSummarize: () => Promise<void>;
  onToggleMode: () => Promise<void>;
  onToggleStatus: () => Promise<void>;
  onSendCallRequest?: () => Promise<void>;
  sendingCallRequest?: boolean;
  onExportChat: () => void;
  onInsertBookingLink: (slug: string, titleOrName: string) => void;
  onCreateTicket: (draft: InboxTicketDraft) => void;
  onRequestDeleteConversation: (convId: Id<"crmConversations">) => void;
  onOpenTagManager: () => void;
  onOpenContact360?: (
    contactId: Id<"crmContacts">,
    orderedIds?: Id<"crmContacts">[],
  ) => void;
  onViewInPipeline?: (contactId: Id<"crmContacts">) => void;
  onOpenTicket?: (ticketId: Id<"crmTickets">) => void;
  onAskCopilot?: (prompt: string) => void;
}) {
  const moveContactStage = useMutation(api.crm.moveContactStage);
  const toggleContactTag = useMutation(api.crm.toggleContactTag);
  const assignConversation = useMutation(api.crm.assignConversation);
  const markUnread = useMutation(api.crm.markConversationUnread);
  const setMuted = useMutation(api.crm_inbox_plus.setConversationMuted);
  const setArchived = useMutation(api.crm_inbox_plus.setConversationArchived);
  const setContactOptOut = useMutation(api.crm.setContactOptOut);

  const ownerName =
    (activeConversation?.assignedTo
      ? memberNameMap.get(activeConversation.assignedTo)
      : undefined) ??
    activeConversation?.assignedOperatorName ??
    activeContact?.assignedOperatorName;
  const lineBadgeLabel = resolveChannelBadgeLabel({
    department: activeChannel?.department,
    label: activeChannel?.label,
    hasMultipleCrmLines,
  });
  const callDigits = (activeContact?.phone ?? "").replace(/\D/g, "");
  const canCall = callDigits.length >= 6;

  return (
    <>
      {/* Calm 2-Row Contact Top Banner */}
      <div className="space-y-2 border-b bg-background px-4 py-2.5">
        {/* Row 1: Contact Identity + 3 Quiet Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              if (activeContact && onOpenContact360) {
                onOpenContact360(activeContact._id, orderedConversationContactIds);
              } else {
                onUpdateInspectorOpen(!inspectorOpen);
              }
            }}
            onDoubleClick={() => {
              if (activeContact && onOpenContact360) {
                onOpenContact360(activeContact._id, orderedConversationContactIds);
              }
            }}
            title="Open Contact 360° profile (I)"
            className="flex min-w-[140px] flex-1 cursor-pointer items-center gap-2.5 text-left"
          >
            <ContactAvatar
              name={activeContact?.name ?? activeConversation?.externalJid ?? "Lead"}
              source={activeContact?.source ?? "whatsapp"}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-semibold hover:underline">
                  {activeContact?.name ?? activeConversation?.externalJid}
                </h2>
                {activeContact?.optedOut && (
                  <Badge
                    variant="outline"
                    className="gap-1 border-red-500/40 bg-red-500/10 text-[10px] text-red-600 dark:text-red-400"
                  >
                    <Ban className="size-2.5" />
                    Opted Out
                  </Badge>
                )}
              </div>
              <p className="truncate text-[11px] text-muted-foreground">
                {[
                  activeContact?.company,
                  activeContact?.phone ? `+${activeContact.phone}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Open Contact 360°"}
              </p>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              size={starredCount > 0 ? "sm" : "icon"}
              variant={starredOnly ? "outline" : "ghost"}
              title={
                starredOnly
                  ? "Showing starred messages — click to show all"
                  : "Filter starred messages"
              }
              aria-label="Filter starred messages"
              aria-pressed={starredOnly}
              onClick={onToggleStarredOnly}
              className={cn(
                "h-7 cursor-pointer transition-colors",
                starredCount > 0 ? "gap-1 px-2 text-xs" : "size-7",
                starredOnly
                  ? "border-amber-500/45 bg-amber-500/15 text-amber-600 hover:bg-amber-500/20 dark:text-amber-400"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Star
                className={cn(
                  "size-3.5",
                  starredOnly && "fill-amber-400 text-amber-500",
                )}
              />
              {starredCount > 0 && (
                <span className="text-[10px] font-medium tabular-nums">
                  {starredCount}
                </span>
              )}
            </Button>

            <Button
              type="button"
              size="icon"
              variant={threadSearchOpen ? "secondary" : "ghost"}
              title="Search inside this chat"
              aria-label="Search inside thread"
              onClick={onToggleThreadSearch}
              className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <Search className="size-3.5" />
            </Button>

            {canCall && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    title="Call or request a call"
                    aria-label="Call or request a call"
                    className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    <Phone className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 bg-popover">
                  <DropdownMenuItem asChild>
                    <a href={`tel:+${callDigits}`} className="cursor-pointer">
                      <PhoneCall className="mr-2 size-3.5" />
                      <span>Call Customer</span>
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a
                      href={`https://wa.me/${callDigits}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cursor-pointer"
                    >
                      <ExternalLink className="mr-2 size-3.5" />
                      <span>Open in WhatsApp</span>
                    </a>
                  </DropdownMenuItem>
                  {onSendCallRequest && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        disabled={sendingCallRequest}
                        onClick={() => void onSendCallRequest()}
                      >
                        <MessageSquare className="mr-2 size-3.5 text-primary" />
                        <span>
                          {sendingCallRequest
                            ? "Sending Call Request..."
                            : 'Send "Request a Call" Card'}
                        </span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void onToggleStatus()}
              title={
                activeConversation?.status === "closed"
                  ? "Reopen Chat (E)"
                  : "Mark Resolved (E)"
              }
              className="h-7 cursor-pointer gap-1.5 rounded-md border-border/75 bg-card/45 px-2.5 text-xs hover:bg-muted/60"
            >
              {activeConversation?.status === "closed" ? (
                <>
                  <RotateCcw className="size-3" />
                  <span>Reopen</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-3 text-emerald-500" />
                  <span>Resolve</span>
                </>
              )}
            </Button>

            {!inspectorOpen && !onOpenContact360 && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                title="Open Contact Info drawer"
                aria-label="Open Contact Info drawer"
                aria-pressed={inspectorOpen}
                onClick={() => onUpdateInspectorOpen(true)}
                className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <PanelRightOpen className="size-3.5" />
              </Button>
            )}

            {/* Coordinated Chat Actions Menu (mirrors right-click menu on chats) */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label="Chat actions menu"
                  className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                >
                  <span>Actions</span>
                  <ChevronDown className="size-3 opacity-70" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 bg-popover">
                {activeContact && onOpenContact360 && (
                  <DropdownMenuItem
                    onClick={() =>
                      onOpenContact360(activeContact._id, orderedConversationContactIds)
                    }
                  >
                    <User className="mr-2 size-3.5" />
                    <span className="flex-1">Open Contact 360°</span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      I
                    </span>
                  </DropdownMenuItem>
                )}
                {activeContact && onViewInPipeline && (
                  <DropdownMenuItem
                    onClick={() => onViewInPipeline(activeContact._id)}
                  >
                    <Kanban className="mr-2 size-3.5" />
                    <span>View in Pipeline</span>
                  </DropdownMenuItem>
                )}
                {activeContact && contactPipeline && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <Sparkles className="mr-2 size-3.5" />
                      <span>Move to Stage</span>
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-44">
                      {contactPipeline.stages
                        .slice()
                        .sort((a, b) => a.order - b.order)
                        .map((s) => (
                          <DropdownMenuItem
                            key={s.id}
                            onClick={async () => {
                              await moveContactStage({
                                contactId: activeContact._id,
                                workspaceId,
                                pipelineId: contactPipeline._id,
                                stageId: s.id,
                              });
                              toast.success(`Moved ${activeContact.name} to ${s.name}`);
                            }}
                          >
                            <span
                              className="mr-2 size-2 rounded-full"
                              style={{ backgroundColor: s.color }}
                            />
                            <span className="flex-1">{s.name}</span>
                            {activeContact.stageId === s.id && (
                              <Check className="size-3.5 text-primary" />
                            )}
                          </DropdownMenuItem>
                        ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
                {activeContact && workspaceTags.length > 0 && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <Tag className="mr-2 size-3.5" />
                      <span>Tags</span>
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-48">
                      {workspaceTags.map((tag) => {
                        const has = (activeContact.tags ?? []).some(
                          (t) => t.toLowerCase() === tag.name.toLowerCase(),
                        );
                        const dotClass = (
                          TAG_COLORS[tag.color] ?? TAG_COLORS.slate
                        ).dotClass;
                        return (
                          <DropdownMenuItem
                            key={tag.name}
                            onClick={async () => {
                              await toggleContactTag({
                                contactId: activeContact._id,
                                workspaceId,
                                tag: tag.name,
                              });
                            }}
                          >
                            <span
                              className={`mr-2 size-2 rounded-full ${dotClass}`}
                            />
                            <span className="flex-1 truncate">{tag.name}</span>
                            {has && <Check className="size-3.5 text-primary" />}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
                {activeConversation && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <User className="mr-2 size-3.5" />
                      <span>Assign Owner</span>
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-48">
                      <DropdownMenuItem
                        onClick={async () => {
                          await assignConversation({
                            conversationId: activeConversation._id,
                            workspaceId,
                            assignedTo: undefined,
                          });
                          toast.success("Owner unassigned");
                        }}
                      >
                        <span>Unassigned</span>
                      </DropdownMenuItem>
                      {members.map((m) => (
                        <DropdownMenuItem
                          key={m.userId}
                          onClick={async () => {
                            await assignConversation({
                              conversationId: activeConversation._id,
                              workspaceId,
                              assignedTo: m.userId,
                            });
                            toast.success(
                              `Assigned to ${m.name || m.email || "Teammate"}`,
                            );
                          }}
                        >
                          <span className="flex-1 truncate">
                            {m.name || m.email || "Member"}
                          </span>
                          {activeConversation.assignedTo === m.userId && (
                            <Check className="size-3.5 text-primary" />
                          )}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
                {activeContact && (
                  <DropdownMenuItem
                    onClick={() =>
                      onCreateTicket({
                        contactId: activeContact._id,
                        conversationId: activeConversation?._id,
                        title: activeConversation?.lastMessagePreview
                          ? `Support: ${activeConversation.lastMessagePreview.slice(0, 72)}`
                          : `Support request for ${activeContact.name}`,
                        description: activeConversation?.lastMessagePreview ?? "",
                      })
                    }
                  >
                    <LifeBuoy className="mr-2 size-3.5 text-primary" />
                    <span>Create Support Ticket</span>
                  </DropdownMenuItem>
                )}

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  disabled={summarizing}
                  onClick={() => void onSummarize()}
                >
                  <RefreshCw className="mr-2 size-3.5" />
                  <span>
                    {summarizing ? "Refreshing AI Review..." : "Refresh AI Review"}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void onToggleMode()}>
                  {activeConversation?.mode === "ai" ? (
                    <>
                      <User className="mr-2 size-3.5" />
                      <span>Take Over (Manual)</span>
                    </>
                  ) : (
                    <>
                      <Bot className="mr-2 size-3.5" />
                      <span>Switch to AI Auto</span>
                    </>
                  )}
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Calendar className="mr-2 size-3.5" />
                    <span>Insert Booking Link</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-56">
                    {(inboxAssets?.bookingPages ?? []).length === 0 ? (
                      <DropdownMenuItem disabled>
                        No booking pages yet
                      </DropdownMenuItem>
                    ) : (
                      (inboxAssets?.bookingPages ?? []).map((bp) => (
                        <DropdownMenuItem
                          key={bp._id}
                          onClick={() =>
                            onInsertBookingLink(bp.slug, bp.title || bp.name)
                          }
                        >
                          <span className="flex-1 truncate">
                            {bp.title || bp.name}
                          </span>
                          <span className="text-[10px] text-primary">Insert</span>
                        </DropdownMenuItem>
                      ))
                    )}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                {onAskCopilot && activeContact && (
                  <DropdownMenuItem
                    onClick={() =>
                      onAskCopilot(
                        `Review WhatsApp conversation with "${activeContact.name}" and draft the best next reply or sales follow-up.`,
                      )
                    }
                  >
                    <Sparkles className="mr-2 size-3.5 text-primary" />
                    <span>Ask AI Co-Pilot</span>
                  </DropdownMenuItem>
                )}

                <DropdownMenuSeparator />

                {activeConversation && (
                  <DropdownMenuItem
                    onClick={async () => {
                      await markUnread({
                        conversationId: activeConversation._id,
                        workspaceId,
                      });
                      toast.success("Marked as unread");
                    }}
                  >
                    <MessageSquare className="mr-2 size-3.5" />
                    <span>Mark as Unread</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  onClick={async () => {
                    if (!activeConversation) return;
                    await setMuted({
                      conversationId: activeConversation._id,
                      workspaceId,
                      muted: !activeConversation.muted,
                    });
                    toast.success(activeConversation.muted ? "Unmuted" : "Muted");
                  }}
                >
                  <VolumeX className="mr-2 size-3.5" />
                  <span>
                    {activeConversation?.muted ? "Unmute" : "Mute Notifications"}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={async () => {
                    if (!activeConversation) return;
                    await setArchived({
                      conversationId: activeConversation._id,
                      workspaceId,
                      archived: !activeConversation.archived,
                    });
                    toast.success(
                      activeConversation.archived
                        ? "Unarchived chat"
                        : "Archived chat",
                    );
                  }}
                >
                  <Archive className="mr-2 size-3.5" />
                  <span>
                    {activeConversation?.archived ? "Unarchive Chat" : "Archive Chat"}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onExportChat}>
                  <Download className="mr-2 size-3.5" />
                  <span>Export Chat (.txt)</span>
                </DropdownMenuItem>
                {activeContact && (
                  <DropdownMenuItem
                    onClick={async () => {
                      await setContactOptOut({
                        contactId: activeContact._id,
                        optedOut: !activeContact.optedOut,
                        workspaceId,
                      });
                      toast.success(
                        activeContact.optedOut
                          ? "Contact opted back in"
                          : "Contact opted out",
                      );
                    }}
                  >
                    <Ban className="mr-2 size-3.5" />
                    <span>
                      {activeContact.optedOut ? "Opt Back In" : "Opt Out"}
                    </span>
                  </DropdownMenuItem>
                )}

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => {
                    if (activeConversation) {
                      onRequestDeleteConversation(activeConversation._id);
                    }
                  }}
                >
                  <Trash2 className="mr-2 size-3.5" />
                  <span>Delete Chat Thread</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Row 2: Calm Inline Metadata Bar (zero pill clutter) */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs text-muted-foreground">
          {activeContact && contactPipeline && (
            <StagePill
              stageId={activeContact.stageId}
              stages={contactPipeline.stages}
              compact
              onChangeStage={async (nextStageId) => {
                await moveContactStage({
                  contactId: activeContact._id,
                  workspaceId,
                  pipelineId: contactPipeline._id,
                  stageId: nextStageId,
                });
                toast.success("Stage updated");
              }}
            />
          )}

          {activeContact?.dealValue !== undefined && (
            <span className="font-medium text-foreground tabular-nums">
              {formatDealMoney(activeContact.dealValue, activeContact.currency)}
            </span>
          )}

          {ownerName && (
            <span className="inline-flex max-w-[140px] items-center gap-1 truncate text-[11px] text-muted-foreground">
              <User className="size-3 shrink-0 opacity-75" />
              <span className="truncate">{ownerName}</span>
            </span>
          )}

          {lineBadgeLabel && (
            <span
              title={
                activeChannel?.label && activeChannel.label !== lineBadgeLabel
                  ? `${activeChannel.label}${activeChannel.phoneNumber ? ` (${activeChannel.phoneNumber})` : ""}`
                  : activeChannel?.phoneNumber || lineBadgeLabel
              }
              className="inline-flex max-w-[150px] items-center gap-1 truncate text-[11px] text-muted-foreground"
            >
              <Smartphone className="size-3 shrink-0 opacity-70" />
              <span className="truncate">{lineBadgeLabel}</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => void onToggleMode()}
            title={
              activeConversation?.mode === "ai"
                ? "AI is active — click to switch to Manual"
                : "Manual mode — click to hand back to AI"
            }
            className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium transition-opacity hover:opacity-80"
          >
            <span
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                activeConversation?.status === "needs_human"
                  ? "bg-amber-400"
                  : activeConversation?.mode === "ai"
                    ? "bg-emerald-400"
                    : "bg-sky-400",
              )}
            />
            <span
              className={
                activeConversation?.status === "needs_human"
                  ? "text-amber-600 dark:text-amber-400"
                  : activeConversation?.mode === "ai"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-sky-600 dark:text-sky-400"
              }
            >
              {activeConversation?.status === "needs_human"
                ? "Needs Human"
                : activeConversation?.mode === "ai"
                  ? "AI Active"
                  : "Manual"}
            </span>
          </button>

          {openContactTickets && openContactTickets.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenTicket?.(openContactTickets[0]!._id)}
              title={openContactTickets[0]!.title}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] font-medium transition-opacity hover:underline hover:opacity-85",
                openContactTickets[0]!.requiresHumanReview
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LifeBuoy className="size-3" />
              <span>{openContactTickets[0]!.ticketNumber}</span>
              {openContactTickets.length > 1 && (
                <span>+{openContactTickets.length - 1}</span>
              )}
            </button>
          )}

          <WhatsappWindowBadge
            lastInboundAt={activeLastInboundAt ?? activeConversation?.lastInboundAt}
            ctwaFreeUntil={activeConversation?.ctwaFreeUntil}
          />

          {activeContact && (
            <div className="flex flex-wrap items-center gap-1">
              {(activeContact.tags ?? []).map((tag) => (
                <TagBadge
                  key={tag}
                  name={tag}
                  colorByTagLower={tagColorMap}
                  compact
                  onRemove={() =>
                    void toggleContactTag({
                      contactId: activeContact._id,
                      workspaceId,
                      tag,
                    })
                  }
                />
              ))}
              <TagPickerPopover
                workspaceId={workspaceId}
                selectedTags={activeContact.tags ?? []}
                onToggleTag={async (tag) => {
                  await toggleContactTag({
                    contactId: activeContact._id,
                    workspaceId,
                    tag,
                  });
                }}
                onOpenManager={onOpenTagManager}
              />
            </div>
          )}
        </div>
      </div>

      {threadSearchOpen && (
        <div className="flex items-center gap-2 border-b bg-muted/30 px-4 py-1.5">
          <Search className="size-3.5 text-muted-foreground" />
          <Input
            value={threadSearchQuery}
            onChange={(e) => onThreadSearchQueryChange(e.target.value)}
            placeholder="Search messages in this chat..."
            className="h-7 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0"
          />
          {threadSearchQuery && (
            <button
              type="button"
              onClick={() => onThreadSearchQueryChange("")}
              className="cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      )}

      {starredOnly && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-700 dark:text-amber-300">
          <span className="flex items-center gap-1.5 font-medium">
            <Star className="size-3.5 fill-amber-400 text-amber-500" />
            Showing {visibleMessagesCount} starred{" "}
            {visibleMessagesCount === 1 ? "message" : "messages"}
          </span>
          <button
            type="button"
            onClick={onClearStarredOnly}
            className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium hover:bg-amber-500/15"
          >
            Show all
          </button>
        </div>
      )}

      {/* AI Summary Card */}
      {summaryText && (
        <div className="mx-4 mt-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
          <div className="mb-1 flex items-center justify-between gap-2 font-medium text-primary">
            <span className="flex items-center gap-1.5">
              <Sparkles className="size-3.5" />
              AI Thread Summary
            </span>
            <button
              type="button"
              onClick={onDismissSummary}
              aria-label="Dismiss summary"
              className="cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <p className="whitespace-pre-wrap text-foreground/90">{summaryText}</p>
        </div>
      )}
    </>
  );
}
