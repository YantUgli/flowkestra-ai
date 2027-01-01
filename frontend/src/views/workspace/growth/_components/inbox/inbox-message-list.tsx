import { useCallback, useMemo, useState, type RefObject } from "react";
import { useAction, useMutation } from "convex/react";
import {
  AlertCircle,
  Bot,
  Check,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Forward,
  LifeBuoy,
  ListChecks,
  Lock,
  Mic,
  Paperclip,
  Reply,
  RotateCcw,
  Sparkles,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { ApprovalQueueCardList } from "../approval-queue.tsx";
import {
  formatFileSize,
  formatMessageTime,
  isDefaultMediaPlaceholder,
  type InboxActiveContact,
  type InboxMessageItem,
  type InboxTicketDraft,
  type ReplyToMessageTarget,
} from "./inbox-helpers.ts";

export function InboxMessageList({
  workspaceId,
  effectiveConversationId,
  activeConversationId,
  activeContact,
  totalMessagesCount,
  visibleMessages,
  starredOnly,
  onClearMessageFilters,
  onReplyToMessage,
  onForwardMessage,
  onCreateTicket,
  onAskCopilot,
  messagesEndRef,
}: {
  workspaceId: Id<"workspaces">;
  effectiveConversationId: Id<"crmConversations"> | null;
  activeConversationId: Id<"crmConversations"> | undefined;
  activeContact: InboxActiveContact | null;
  totalMessagesCount: number;
  visibleMessages: InboxMessageItem[];
  starredOnly: boolean;
  onClearMessageFilters: () => void;
  onReplyToMessage: (target: ReplyToMessageTarget) => void;
  onForwardMessage: (messageId: Id<"crmMessages">) => void;
  onCreateTicket: (draft: InboxTicketDraft) => void;
  onAskCopilot?: (prompt: string) => void;
  messagesEndRef: RefObject<HTMLDivElement | null>;
}) {
  const toggleReaction = useMutation(api.crm_inbox_plus.toggleMessageReaction);
  const toggleStar = useMutation(api.crm_inbox_plus.toggleMessageStar);
  const createTask = useMutation(api.crm.createTask);
  const transcribeVoiceNote = useAction(api.crm_media.transcribeMessageVoiceNote);

  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    fileName?: string;
    caption?: string;
  } | null>(null);
  const [transcribingIds, setTranscribingIds] = useState<Record<string, boolean>>({});
  const [expandedListIds, setExpandedListIds] = useState<Record<string, boolean>>({});

  const interactiveReplyKindById = useMemo(() => {
    const map = new Map<string, "buttons" | "list">();
    for (const m of visibleMessages) {
      const ip = m.interactivePayload;
      if (!ip) continue;
      if (ip.kind === "buttons") {
        for (const b of ip.buttons ?? []) {
          map.set(b.id, "buttons");
        }
      } else if (ip.kind === "list") {
        for (const sec of ip.sections ?? []) {
          for (const row of sec.rows ?? []) {
            map.set(row.id, "list");
          }
        }
      }
    }
    return map;
  }, [visibleMessages]);

  const handleTranscribeVoiceNote = useCallback(
    async (messageId: Id<"crmMessages">) => {
      setTranscribingIds((prev) => ({ ...prev, [messageId]: true }));
      try {
        const res = await transcribeVoiceNote({ workspaceId, messageId });
        if (!res.ok) {
          toast.error(res.error || "Could not transcribe voice note.");
        }
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not transcribe voice note."));
      } finally {
        setTranscribingIds((prev) => {
          const next = { ...prev };
          delete next[messageId];
          return next;
        });
      }
    },
    [transcribeVoiceNote, workspaceId],
  );

  const renderedVisibleMessages = useMemo(
    () =>
      visibleMessages.map((msg) => {
        if (msg.direction === "whisper") {
          return (
            <div
              key={msg._id}
              className="mx-auto w-full max-w-xl rounded-r-lg border border-border/60 border-l-2 border-l-amber-500/65 bg-amber-500/[0.04] px-4 py-2.5 text-sm"
            >
              <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                <span className="flex items-center gap-1.5">
                  <Lock className="size-3" />
                  Internal Note — Private to team
                </span>
                <span className="text-muted-foreground">
                  {msg.senderName ?? "Teammate"} · {formatMessageTime(msg.createdAt)}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-foreground/90">{msg.content}</p>
            </div>
          );
        }

        const isInbound = msg.direction === "inbound";
        const isAi = msg.direction === "outbound_ai";
        const msgSenderLabel = isInbound
          ? (msg.senderName ?? activeContact?.name ?? "Customer")
          : (msg.senderName ?? (isAi ? "AI Agent" : "Teammate"));

        const reactionToolbar = (
          <div
            className={`pointer-events-none absolute -top-3.5 z-10 flex items-center gap-0.5 rounded-full border bg-card px-1.5 py-0.5 opacity-0 shadow-md transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 ${
              isInbound ? "right-2" : "left-2"
            }`}
          >
            {["👍", "❤️", "🙏"].map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() =>
                  void toggleReaction({
                    messageId: msg._id,
                    workspaceId,
                    emoji,
                  })
                }
                className="cursor-pointer rounded px-0.5 text-xs hover:bg-muted"
                title={`React ${emoji}`}
              >
                {emoji}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                onReplyToMessage({
                  id: msg._id,
                  preview: msg.content.slice(0, 100),
                  sender: msgSenderLabel,
                })
              }
              className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
              title="Quote-reply"
            >
              <Reply className="size-3" />
            </button>
            <button
              type="button"
              onClick={() => void toggleStar({ messageId: msg._id, workspaceId })}
              className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-amber-500"
              title={msg.starred ? "Unstar" : "Star message"}
            >
              <Star
                className={`size-3 ${msg.starred ? "fill-amber-400 text-amber-500" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={() => onForwardMessage(msg._id)}
              className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
              title="Forward"
            >
              <Forward className="size-3" />
            </button>
          </div>
        );

        return (
          <div
            key={msg._id}
            className={`group relative flex w-full ${isInbound ? "justify-start" : "justify-end"}`}
          >
            <div className="relative max-w-[75%]">
              {reactionToolbar}

              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <div
                    className={`rounded-2xl px-3.5 py-2 text-sm shadow-xs ${
                      isInbound
                        ? "rounded-tl-xs border bg-background text-foreground"
                        : isAi
                          ? "rounded-tr-xs border border-emerald-500/30 bg-emerald-500/10 text-foreground"
                          : "rounded-tr-xs bg-primary text-primary-foreground"
                    }`}
                  >
                    {msg.forwardedFrom && (
                      <p className="mb-1 flex items-center gap-1 text-[10px] italic opacity-75">
                        <Forward className="size-2.5" />
                        Forwarded
                      </p>
                    )}
                    {msg.replyToPreview && (
                      <div className="mb-1.5 rounded border-l-2 border-emerald-500 bg-black/10 px-2 py-1 text-[11px] opacity-90 dark:bg-white/10">
                        {msg.replyToPreview}
                      </div>
                    )}
                    <div
                      className={`mb-1 flex items-center gap-1.5 text-[11px] ${
                        isInbound || isAi
                          ? "text-muted-foreground"
                          : "text-primary-foreground/80"
                      }`}
                    >
                      {isAi && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <Bot className="size-2.5" />
                          AI
                        </span>
                      )}
                      <span className="font-medium">{msgSenderLabel}</span>
                      <span>·</span>
                      <span>{formatMessageTime(msg.createdAt)}</span>
                      {msg.starred && (
                        <Star className="size-2.5 fill-amber-400 text-amber-400" />
                      )}
                      {!isInbound && msg.deliveryStatus && (
                        <span
                          className="inline-flex items-center gap-0.5"
                          title={
                            msg.deliveryStatus === "failed"
                              ? (msg.deliveryError ?? "Delivery failed")
                              : `Status: ${msg.deliveryStatus}`
                          }
                        >
                          {msg.deliveryStatus === "failed" ? (
                            <AlertCircle className="size-3 text-red-400" />
                          ) : msg.deliveryStatus === "read" ? (
                            <CheckCheck className="size-3 text-sky-400" />
                          ) : msg.deliveryStatus === "delivered" ? (
                            <CheckCheck className="size-3 opacity-80" />
                          ) : (
                            <Check className="size-3 opacity-70" />
                          )}
                        </span>
                      )}
                    </div>
                    {(() => {
                      const hasMedia = Boolean(msg.mediaKind);
                      const isOutboundHuman = !isInbound && !isAi;
                      const hidePlaceholder =
                        hasMedia &&
                        isDefaultMediaPlaceholder(
                          msg.content,
                          msg.mediaKind,
                          msg.mediaFileName,
                        );
                      const isManualTranscribing = Boolean(transcribingIds[msg._id]);
                      const subtleSurface = isOutboundHuman
                        ? "border-primary-foreground/20 bg-primary-foreground/10 text-primary-foreground"
                        : "border-border/70 bg-muted/45 text-foreground";
                      const mutedText = isOutboundHuman
                        ? "text-primary-foreground/80"
                        : "text-muted-foreground";

                      return (
                        <>
                          {hasMedia && !msg.mediaUrl && (
                            <div
                              className={cn(
                                "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs",
                                subtleSurface,
                                mutedText,
                              )}
                            >
                              <Paperclip className="size-3.5 shrink-0 opacity-75" />
                              <span>Attachment unavailable</span>
                            </div>
                          )}

                          {msg.mediaKind === "image" && msg.mediaUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxImage({
                                  url: msg.mediaUrl!,
                                  fileName: msg.mediaFileName,
                                  caption: hidePlaceholder ? undefined : msg.content,
                                })
                              }
                              aria-label={`View ${msg.mediaFileName || "photo"}`}
                              className="block max-w-full cursor-zoom-in overflow-hidden rounded-lg border border-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-white/10"
                            >
                              <img
                                src={msg.mediaUrl}
                                alt={msg.mediaFileName || "Photo"}
                                loading="lazy"
                                className="max-h-60 w-auto max-w-full rounded-lg object-cover transition-opacity hover:opacity-95"
                              />
                            </button>
                          )}

                          {(msg.mediaKind === "pdf" || msg.mediaKind === "document") &&
                            msg.mediaUrl && (
                              <div
                                className={cn(
                                  "flex min-w-[210px] items-center gap-2.5 rounded-lg border px-3 py-2 text-xs",
                                  subtleSurface,
                                )}
                              >
                                <span
                                  className={cn(
                                    "flex size-8 shrink-0 items-center justify-center rounded-md border",
                                    isOutboundHuman
                                      ? "border-primary-foreground/20 bg-primary-foreground/10"
                                      : "border-border/60 bg-background text-muted-foreground",
                                  )}
                                >
                                  <FileText className="size-4" />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-medium">
                                    {msg.mediaFileName ||
                                      (msg.mediaKind === "pdf"
                                        ? "Document.pdf"
                                        : "Document")}
                                  </p>
                                  {msg.mediaSizeBytes !== undefined && (
                                    <p className={cn("text-[11px] tabular-nums", mutedText)}>
                                      {formatFileSize(msg.mediaSizeBytes)}
                                    </p>
                                  )}
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  <a
                                    href={msg.mediaUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Open file"
                                    aria-label={`Open ${msg.mediaFileName || "document"}`}
                                    className={cn(
                                      "rounded-md p-1.5 transition-colors",
                                      isOutboundHuman
                                        ? "hover:bg-primary-foreground/15"
                                        : "text-muted-foreground hover:bg-foreground/10 hover:text-foreground",
                                    )}
                                  >
                                    <ExternalLink className="size-3.5" />
                                  </a>
                                  <a
                                    href={msg.mediaUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download={msg.mediaFileName || undefined}
                                    title="Download file"
                                    aria-label={`Download ${msg.mediaFileName || "document"}`}
                                    className={cn(
                                      "rounded-md p-1.5 transition-colors",
                                      isOutboundHuman
                                        ? "hover:bg-primary-foreground/15"
                                        : "text-muted-foreground hover:bg-foreground/10 hover:text-foreground",
                                    )}
                                  >
                                    <Download className="size-3.5" />
                                  </a>
                                </div>
                              </div>
                            )}

                          {msg.mediaKind === "video" && msg.mediaUrl && (
                            <video
                              controls
                              preload="metadata"
                              src={msg.mediaUrl}
                              className="max-h-64 w-full rounded-lg bg-black/85"
                            />
                          )}

                          {msg.mediaKind === "audio" && msg.mediaUrl && (
                            <div className="space-y-1.5">
                              <audio
                                controls
                                preload="metadata"
                                src={msg.mediaUrl}
                                className="h-9 w-56 max-w-full"
                              />
                              {msg.transcriptStatus === "pending" ||
                              isManualTranscribing ? (
                                <p
                                  className={cn(
                                    "flex animate-pulse items-center gap-1.5 text-[11px]",
                                    mutedText,
                                  )}
                                >
                                  <Spinner className="size-3" />
                                  <span>Transcribing voice note...</span>
                                </p>
                              ) : msg.transcriptText ? (
                                <div
                                  className={cn(
                                    "rounded-lg border px-2.5 py-1.5 text-xs",
                                    subtleSurface,
                                  )}
                                >
                                  <p
                                    className={cn(
                                      "mb-0.5 text-[10px] font-medium",
                                      mutedText,
                                    )}
                                  >
                                    Transcript
                                  </p>
                                  <p className="select-text whitespace-pre-wrap break-words italic leading-relaxed">
                                    {msg.transcriptText}
                                  </p>
                                </div>
                              ) : (
                                <div
                                  className={cn(
                                    "flex items-center gap-2 text-[11px]",
                                    mutedText,
                                  )}
                                >
                                  {msg.transcriptStatus === "failed" && (
                                    <span>Couldn&apos;t transcribe</span>
                                  )}
                                  {msg.transcriptStatus === "done" && (
                                    <span>No speech detected</span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleTranscribeVoiceNote(msg._id)
                                    }
                                    className={cn(
                                      "inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors",
                                      isOutboundHuman
                                        ? "border-primary-foreground/25 hover:bg-primary-foreground/15"
                                        : "border-border/70 bg-background/70 text-foreground hover:bg-foreground/5",
                                    )}
                                  >
                                    {msg.transcriptStatus === "failed" ||
                                    msg.transcriptStatus === "done" ? (
                                      <>
                                        <RotateCcw className="size-2.5" />
                                        Retry
                                      </>
                                    ) : (
                                      <>
                                        <Mic className="size-2.5" />
                                        Transcribe
                                      </>
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {isInbound && msg.interactiveReplyId && (
                            <div className="mb-1">
                              <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                <ListChecks className="size-2.5" />
                                {interactiveReplyKindById.get(msg.interactiveReplyId) ===
                                "list"
                                  ? "Picked from menu"
                                  : "Tapped button"}
                              </span>
                            </div>
                          )}

                          {!hidePlaceholder && (
                            <p
                              className={cn(
                                "whitespace-pre-wrap break-words",
                                hasMedia && "mt-1.5",
                              )}
                            >
                              {msg.content}
                            </p>
                          )}

                          {msg.interactivePayload && (() => {
                            const ip = msg.interactivePayload;
                            if (ip.kind === "buttons" && ip.buttons && ip.buttons.length > 0) {
                              return (
                                <div className="mt-2 space-y-1">
                                  <div className="flex flex-wrap gap-1.5">
                                    {ip.buttons.map((btn) => (
                                      <span
                                        key={btn.id}
                                        className={cn(
                                          "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
                                          isOutboundHuman
                                            ? "border-primary-foreground/30 bg-primary-foreground/15 text-primary-foreground"
                                            : isAi
                                              ? "border-emerald-500/35 bg-background/70 text-foreground"
                                              : "border-border/80 bg-muted/50 text-foreground",
                                        )}
                                      >
                                        {btn.title}
                                      </span>
                                    ))}
                                  </div>
                                  {ip.fallbackTextUsed && (
                                    <p className={cn("text-[10px]", mutedText)}>
                                      Sent as numbered text (QR line)
                                    </p>
                                  )}
                                </div>
                              );
                            }

                            if (ip.kind === "list") {
                              const sections = ip.sections ?? [];
                              const totalRows = sections.reduce(
                                (sum, sec) => sum + sec.rows.length,
                                0,
                              );
                              const isExpanded = Boolean(expandedListIds[msg._id]);
                              return (
                                <div className="mt-2 space-y-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedListIds((prev) => ({
                                        ...prev,
                                        [msg._id]: !prev[msg._id],
                                      }))
                                    }
                                    className={cn(
                                      "inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                                      isOutboundHuman
                                        ? "border-primary-foreground/30 bg-primary-foreground/15 text-primary-foreground hover:bg-primary-foreground/20"
                                        : "border-border/80 bg-background/70 text-foreground hover:bg-muted/70",
                                    )}
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="size-3 shrink-0" />
                                    ) : (
                                      <ChevronRight className="size-3 shrink-0" />
                                    )}
                                    <span>
                                      Menu: {ip.listButtonText || "View options"} ·{" "}
                                      {totalRows} {totalRows === 1 ? "option" : "options"}
                                    </span>
                                  </button>
                                  {isExpanded && sections.length > 0 && (
                                    <div
                                      className={cn(
                                        "space-y-1.5 rounded-lg border px-2.5 py-2 text-[11px]",
                                        subtleSurface,
                                      )}
                                    >
                                      {sections.map((sec, sIdx) => (
                                        <div key={`${msg._id}_sec_${sIdx}`} className="space-y-1">
                                          {sec.title && (
                                            <p className={cn("text-[10px] font-semibold", mutedText)}>
                                              {sec.title}
                                            </p>
                                          )}
                                          <div className="space-y-1">
                                            {sec.rows.map((row) => (
                                              <div key={row.id} className="leading-snug">
                                                <p className="font-medium">{row.title}</p>
                                                {row.description && (
                                                  <p className={cn("text-[10px]", mutedText)}>
                                                    {row.description}
                                                  </p>
                                                )}
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {ip.fallbackTextUsed && (
                                    <p className={cn("text-[10px]", mutedText)}>
                                      Sent as numbered text (QR line)
                                    </p>
                                  )}
                                </div>
                              );
                            }

                            return null;
                          })()}
                        </>
                      );
                    })()}
                    {msg.reactions && msg.reactions.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {Array.from(new Set(msg.reactions.map((r) => r.emoji))).map(
                          (emoji) => {
                            const count = msg.reactions!.filter(
                              (r) => r.emoji === emoji,
                            ).length;
                            return (
                              <span
                                key={emoji}
                                className="inline-flex items-center gap-0.5 rounded-full border bg-background/90 px-1.5 py-0.5 text-[10px] text-foreground shadow-2xs"
                              >
                                {emoji}
                                {count > 1 ? ` ${count}` : ""}
                              </span>
                            );
                          },
                        )}
                      </div>
                    )}
                  </div>
                </ContextMenuTrigger>
                <ContextMenuContent className="w-56">
                  <ContextMenuItem
                    onSelect={() =>
                      onReplyToMessage({
                        id: msg._id,
                        preview: msg.content.slice(0, 100),
                        sender: msgSenderLabel,
                      })
                    }
                  >
                    <Reply className="size-3.5" />
                    <span>Quote-Reply</span>
                  </ContextMenuItem>
                  <ContextMenuItem
                    onSelect={() => {
                      void navigator.clipboard.writeText(msg.content);
                      toast.success("Message copied");
                    }}
                  >
                    <Copy className="size-3.5" />
                    <span>Copy Text</span>
                  </ContextMenuItem>
                  <ContextMenuItem
                    onSelect={() =>
                      void toggleStar({ messageId: msg._id, workspaceId })
                    }
                  >
                    <Star className="size-3.5" />
                    <span>{msg.starred ? "Unstar Message" : "Star Message"}</span>
                  </ContextMenuItem>
                  <ContextMenuItem onSelect={() => onForwardMessage(msg._id)}>
                    <Forward className="size-3.5" />
                    <span>Forward to Another Thread</span>
                  </ContextMenuItem>
                  {activeContact && (
                    <ContextMenuItem
                      onSelect={async () => {
                        await createTask({
                          workspaceId,
                          contactId: activeContact._id,
                          title: `Follow up: ${msg.content.slice(0, 90)}`,
                        });
                        toast.success(`Follow-up task added for ${activeContact.name}`);
                      }}
                    >
                      <CheckSquare className="size-3.5" />
                      <span>Create Follow-up Task</span>
                    </ContextMenuItem>
                  )}
                  {activeContact && (
                    <ContextMenuItem
                      onSelect={() =>
                        onCreateTicket({
                          contactId: activeContact._id,
                          conversationId: activeConversationId,
                          title: `Support: ${msg.content.slice(0, 72)}`,
                          description: msg.content,
                        })
                      }
                    >
                      <LifeBuoy className="size-3.5 text-primary" />
                      <span>Create Support Ticket</span>
                    </ContextMenuItem>
                  )}
                  {onAskCopilot && (
                    <ContextMenuItem
                      onSelect={() =>
                        onAskCopilot(
                          `Customer message from ${
                            activeContact?.name ?? "contact"
                          }: "${msg.content.slice(0, 280)}"\nDraft the best reply for this message.`,
                        )
                      }
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      <span>Ask AI Co-Pilot About This</span>
                    </ContextMenuItem>
                  )}
                </ContextMenuContent>
              </ContextMenu>
            </div>
          </div>
        );
      }),
    [
      visibleMessages,
      activeContact,
      activeConversationId,
      workspaceId,
      toggleReaction,
      toggleStar,
      createTask,
      transcribingIds,
      expandedListIds,
      interactiveReplyKindById,
      handleTranscribeVoiceNote,
      onReplyToMessage,
      onForwardMessage,
      onCreateTicket,
      onAskCopilot,
    ],
  );

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      {totalMessagesCount === 0 ? (
        <div className="py-12 text-center text-xs text-muted-foreground">
          No messages in this thread yet.
        </div>
      ) : visibleMessages.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-xs text-muted-foreground">
          <Star className="size-6 opacity-35" />
          <p className="font-medium text-foreground/80">
            {starredOnly
              ? "No starred messages in this conversation"
              : "No messages match your search"}
          </p>
          {starredOnly && (
            <p className="max-w-xs text-[11px] text-muted-foreground">
              Hover any message and click the star icon to bookmark important replies.
            </p>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClearMessageFilters}
            className="mt-1 h-7 cursor-pointer text-xs"
          >
            Show all messages
          </Button>
        </div>
      ) : (
        renderedVisibleMessages
      )}
      {effectiveConversationId && (
        <ApprovalQueueCardList
          workspaceId={workspaceId}
          conversationId={effectiveConversationId}
          compact
        />
      )}
      <div ref={messagesEndRef} />

      <Dialog
        modal
        open={Boolean(lightboxImage)}
        onOpenChange={(open) => {
          if (!open) setLightboxImage(null);
        }}
      >
        <DialogContent className="max-w-3xl gap-3 bg-background p-4 sm:max-w-3xl">
          <DialogTitle className="truncate pr-6 text-sm font-medium">
            {lightboxImage?.fileName || "Photo"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Full-size preview of shared image attachment.
          </DialogDescription>
          {lightboxImage && (
            <>
              <div className="flex items-center justify-center overflow-hidden rounded-lg bg-muted/30">
                <img
                  src={lightboxImage.url}
                  alt={lightboxImage.fileName || "Photo"}
                  className="max-h-[75vh] w-auto max-w-full rounded-lg object-contain"
                />
              </div>
              {lightboxImage.caption && (
                <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                  {lightboxImage.caption}
                </p>
              )}
              <div className="flex justify-end">
                <Button asChild size="sm" variant="outline" className="gap-1.5 text-xs">
                  <a
                    href={lightboxImage.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={lightboxImage.fileName || "image"}
                  >
                    <Download className="size-3.5" />
                    Download
                  </a>
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
