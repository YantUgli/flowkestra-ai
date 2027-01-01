import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useAction, useMutation } from "convex/react";
import { Link } from "react-router-dom";
import {
  ChevronDown,
  FileText,
  Film,
  Lock,
  Mic,
  Package,
  Paperclip,
  Send,
  Smile,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { validateMediaFile } from "@/convex/lib/crm/media_rules.ts";
import type { InteractiveMessagePayload } from "@/convex/lib/whatsapp_interactive.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { fillQuickReplyVars, filterSlashQuickReplies } from "../crm-shared-ui.tsx";
import {
  ACCEPT_MEDIA_EXTENSIONS,
  WHATSAPP_EMOJI_GROUPS,
  formatFileSize,
  renderInboxMetaTemplatePreview,
  type ComposerMode,
  type InboxActiveContact,
  type InboxAssetsData,
  type InboxMetaTemplateSelection,
  type InboxQuickReplyItem,
  type PendingMediaAttachment,
  type ReplyToMessageTarget,
} from "./inbox-helpers.ts";
import { InboxInteractivePopover } from "./inbox-interactive-popover.tsx";

const CANDIDATE_AUDIO_MIMES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
] as const;

const MAX_DICTATION_SECONDS = 60;

function pickSupportedAudioMime(): string {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof MediaRecorder.isTypeSupported !== "function"
  ) {
    return "";
  }
  for (const mime of CANDIDATE_AUDIO_MIMES) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const CHUNK_SIZE = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    let chunk = "";
    for (let j = 0; j < slice.length; j += 1) {
      chunk += String.fromCharCode(slice[j]!);
    }
    binary += chunk;
  }
  return btoa(binary);
}

function formatRecordingDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function ImageAttachmentPreview({ file, alt }: { file: File; alt: string }) {
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    const url = URL.createObjectURL(file);
    img.src = url;
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return (
    <img
      ref={imgRef}
      alt={alt}
      className="size-10 shrink-0 rounded-md border border-border/60 object-cover"
    />
  );
}

export function InboxComposer({
  workspaceId,
  effectiveConversationId,
  activeContact,
  composerMode,
  onComposerModeChange,
  draftText,
  onDraftTextChange,
  pendingMedia,
  onPendingMediaChange,
  replyToMsg,
  onClearReplyToMsg,
  copilotDraftGlow,
  onClearCopilotDraftGlow,
  quickReplies,
  inboxAssets,
  sending,
  drafting,
  metaTemplateRequired = false,
  approvedTemplates = [],
  selectedMetaTemplate = null,
  onSelectMetaTemplate,
  channelId,
  isMetaChannel = false,
  onSend,
  onSendInteractive,
  onAiDraft,
  onOpenQuickReplies,
}: {
  workspaceId: Id<"workspaces">;
  effectiveConversationId: Id<"crmConversations"> | null;
  activeContact: InboxActiveContact | null;
  composerMode: ComposerMode;
  onComposerModeChange: (mode: ComposerMode) => void;
  draftText: string;
  onDraftTextChange: (next: string) => void;
  pendingMedia: PendingMediaAttachment | null;
  onPendingMediaChange: (next: PendingMediaAttachment | null) => void;
  replyToMsg: ReplyToMessageTarget | null;
  onClearReplyToMsg: () => void;
  copilotDraftGlow: boolean;
  onClearCopilotDraftGlow: () => void;
  quickReplies: InboxQuickReplyItem[] | undefined;
  inboxAssets: InboxAssetsData | undefined;
  sending: boolean;
  drafting: boolean;
  metaTemplateRequired?: boolean;
  approvedTemplates?: InboxMetaTemplateSelection[];
  selectedMetaTemplate?: InboxMetaTemplateSelection | null;
  onSelectMetaTemplate?: (template: InboxMetaTemplateSelection | null) => void;
  channelId?: Id<"whatsappChannels">;
  isMetaChannel?: boolean;
  onSend: () => Promise<void>;
  onSendInteractive?: (payload: InteractiveMessagePayload) => Promise<void>;
  onAiDraft: () => Promise<void>;
  onOpenQuickReplies: () => void;
}) {
  const [emojiPopoverOpen, setEmojiPopoverOpen] = useState(false);
  const [assetPopoverOpen, setAssetPopoverOpen] = useState(false);
  const [templatePopoverOpen, setTemplatePopoverOpen] = useState(false);
  const [draftingQuote, setDraftingQuote] = useState(false);
  const [voiceState, setVoiceState] = useState<"idle" | "recording" | "transcribing">("idle");
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [slashState, setSlashState] = useState<{ draft: string; index: number }>({
    draft: "",
    index: 0,
  });

  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const discardRecordingRef = useRef(false);
  const isMountedRef = useRef(true);
  const draftTextRef = useRef(draftText);

  useEffect(() => {
    draftTextRef.current = draftText;
  }, [draftText]);

  const stopMicTracks = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const stream = mediaStreamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      discardRecordingRef.current = true;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // Ignore teardown race.
        }
      }
      mediaRecorderRef.current = null;
      stopMicTracks();
    };
  }, [stopMicTracks]);

  const prepareQuote = useMutation(api.documents.prepareQuoteFromInquiry);
  const transcribe = useAction(api.audio.transcribe);

  const slashMatches = useMemo(() => {
    if (composerMode !== "reply") return [];
    return filterSlashQuickReplies(quickReplies ?? [], draftText);
  }, [composerMode, quickReplies, draftText]);

  // Phase 2 optimization: derived slashIndex without setState inside useEffect.
  const slashIndex = slashState.draft === draftText ? slashState.index : 0;

  const attachFile = useCallback(
    (file: File) => {
      const validation = validateMediaFile({
        mimeType: file.type,
        fileName: file.name,
        sizeBytes: file.size,
      });
      if (!validation.ok) {
        toast.error(validation.error);
        return;
      }
      if (composerMode === "whisper") {
        onComposerModeChange("reply");
        toast.info("Switched to Reply to attach a file (internal notes are text-only).");
      }
      onPendingMediaChange({
        file,
        previewUrl: null,
        kind: validation.kind,
        mimeType: validation.mimeType,
        fileName: file.name,
        sizeBytes: file.size,
      });
      composerTextareaRef.current?.focus();
    },
    [composerMode, onComposerModeChange, onPendingMediaChange],
  );

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!Array.from(e.dataTransfer.types).includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) attachFile(file);
  };

  const insertEmojiAtCursor = useCallback(
    (emoji: string) => {
      const textarea = composerTextareaRef.current;
      const start = textarea?.selectionStart ?? draftText.length;
      const end = textarea?.selectionEnd ?? draftText.length;
      const next = `${draftText.slice(0, start)}${emoji}${draftText.slice(end)}`;
      onDraftTextChange(next);
      if (copilotDraftGlow) onClearCopilotDraftGlow();
      requestAnimationFrame(() => {
        if (!composerTextareaRef.current) return;
        const pos = start + emoji.length;
        composerTextareaRef.current.focus();
        composerTextareaRef.current.setSelectionRange(pos, pos);
      });
    },
    [draftText, onDraftTextChange, copilotDraftGlow, onClearCopilotDraftGlow],
  );

  const stopAndTranscribe = useCallback(() => {
    discardRecordingRef.current = false;
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        stopMicTracks();
        setVoiceState("idle");
      }
    } else {
      stopMicTracks();
      setVoiceState("idle");
    }
  }, [stopMicTracks]);

  const cancelRecording = useCallback(() => {
    discardRecordingRef.current = true;
    audioChunksRef.current = [];
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // Ignore teardown race.
      }
    }
    mediaRecorderRef.current = null;
    stopMicTracks();
    setRecordingSeconds(0);
    setVoiceState("idle");
  }, [stopMicTracks]);

  const startVoiceRecording = useCallback(async () => {
    if (voiceState !== "idle") return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      toast.error(
        "Voice recording is not supported in this browser — try Chrome, Edge, or Safari.",
      );
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        toast.error(
          "Microphone permission was denied. Please allow mic access in your browser.",
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        toast.error("No microphone was found on this device.");
      } else {
        toast.error(getErrorMessage(err, "Could not access microphone."));
      }
      return;
    }

    if (!isMountedRef.current) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }

    const preferredMime = pickSupportedAudioMime();
    let recorder: MediaRecorder;
    try {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
    } catch {
      for (const track of stream.getTracks()) track.stop();
      toast.error("Could not start audio recording on this device.");
      return;
    }

    mediaStreamRef.current = stream;
    mediaRecorderRef.current = recorder;
    audioChunksRef.current = [];
    discardRecordingRef.current = false;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        audioChunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      stopMicTracks();
      mediaRecorderRef.current = null;
      const shouldDiscard = discardRecordingRef.current || !isMountedRef.current;
      const chunks = audioChunksRef.current;
      audioChunksRef.current = [];
      const rawMime = recorder.mimeType || preferredMime || "audio/webm";
      const baseMime = rawMime.split(";")[0]?.trim() || "audio/webm";

      if (shouldDiscard) {
        if (isMountedRef.current) {
          setRecordingSeconds(0);
          setVoiceState("idle");
        }
        return;
      }

      const blob = new Blob(chunks, { type: baseMime });
      if (blob.size === 0) {
        setRecordingSeconds(0);
        setVoiceState("idle");
        toast.info("No audio was captured — please try again.");
        return;
      }

      setVoiceState("transcribing");
      setRecordingSeconds(0);

      void (async () => {
        try {
          const audioBase64 = await blobToBase64(blob);
          const result = await transcribe({
            audioBase64,
            mimeType: baseMime,
            workspaceId,
          });
          if (!isMountedRef.current) return;
          const spoken = result.text.trim();
          if (spoken) {
            const current = draftTextRef.current;
            const separator =
              current.length > 0 && !/\s$/.test(current) ? " " : "";
            onDraftTextChange(`${current}${separator}${spoken}`);
            if (copilotDraftGlow) onClearCopilotDraftGlow();
            requestAnimationFrame(() => composerTextareaRef.current?.focus());
          } else {
            toast.info("No speech detected — try speaking a little closer to the mic.");
          }
        } catch (err) {
          if (isMountedRef.current) {
            toast.error(
              getErrorMessage(err, "Could not transcribe voice note. Please try again."),
            );
          }
        } finally {
          if (isMountedRef.current) {
            setVoiceState("idle");
          }
        }
      })();
    };

    try {
      recorder.start();
    } catch (err) {
      stopMicTracks();
      mediaRecorderRef.current = null;
      toast.error(getErrorMessage(err, "Could not start recording."));
      return;
    }

    setRecordingSeconds(0);
    setVoiceState("recording");
    recordTimerRef.current = window.setInterval(() => {
      setRecordingSeconds((prev) => {
        const next = prev + 1;
        if (next >= MAX_DICTATION_SECONDS) {
          window.setTimeout(() => stopAndTranscribe(), 0);
          return MAX_DICTATION_SECONDS;
        }
        return next;
      });
    }, 1000);
  }, [
    voiceState,
    stopMicTracks,
    stopAndTranscribe,
    transcribe,
    workspaceId,
    onDraftTextChange,
    copilotDraftGlow,
    onClearCopilotDraftGlow,
  ]);

  const orderedApprovedTemplates = useMemo(() => {
    if (!channelId || approvedTemplates.length <= 1) return approvedTemplates;
    return [...approvedTemplates].sort((a, b) => {
      const aMatch = a.channelId === channelId ? 0 : 1;
      const bMatch = b.channelId === channelId ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.name.localeCompare(b.name);
    });
  }, [approvedTemplates, channelId]);

  const activeTemplateSelected =
    composerMode === "reply" && metaTemplateRequired
      ? selectedMetaTemplate
      : null;

  const selectedTemplatePreview = useMemo(() => {
    if (!activeTemplateSelected) return "";
    return renderInboxMetaTemplatePreview(
      activeTemplateSelected.body,
      activeTemplateSelected.variables,
      activeContact,
    );
  }, [activeTemplateSelected, activeContact]);

  const canSend =
    voiceState === "idle" &&
    (composerMode === "whisper"
      ? Boolean(draftText.trim()) && !pendingMedia
      : Boolean(activeTemplateSelected || draftText.trim() || pendingMedia));

  return (
    <div className="relative border-t bg-background p-3">
      {/* Slash Quick Replies Popup */}
      {composerMode === "reply" && draftText.startsWith("/") && (
        <div className="absolute right-3 bottom-full left-3 z-20 mb-1 max-h-56 overflow-y-auto rounded-lg border bg-popover p-1.5 shadow-lg">
          <div className="flex items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            <span>Quick Replies (↑↓ Enter)</span>
            <button
              type="button"
              onClick={onOpenQuickReplies}
              className="cursor-pointer text-primary hover:underline"
            >
              Manage
            </button>
          </div>
          {slashMatches.map((qr, idx) => (
            <button
              key={qr._id}
              type="button"
              onClick={() =>
                onDraftTextChange(
                  fillQuickReplyVars(qr.body, {
                    name: activeContact?.name,
                    company: activeContact?.company,
                    phone: activeContact?.phone,
                  }),
                )
              }
              className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs ${
                idx === slashIndex
                  ? "bg-accent text-accent-foreground"
                  : "hover:bg-accent"
              }`}
            >
              <span className="font-mono text-[11px] font-semibold text-primary">
                /{qr.shortcut}
              </span>
              <span className="flex-1 truncate text-muted-foreground">
                {qr.title ? `${qr.title} — ${qr.body}` : qr.body}
              </span>
            </button>
          ))}
          {slashMatches.length === 0 && (
            <p className="px-2 py-2 text-xs text-muted-foreground">
              {(quickReplies ?? []).length === 0
                ? "No snippets yet — click Manage to create /thanks or /price."
                : "No matching quick replies."}
            </p>
          )}
        </div>
      )}

      {/* Quoted Reply Preview */}
      {replyToMsg && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border-l-2 border-emerald-500 bg-muted/40 px-2.5 py-1.5 text-xs">
          <div className="min-w-0">
            <p className="font-semibold text-emerald-600 dark:text-emerald-400">
              Replying to {replyToMsg.sender}
            </p>
            <p className="truncate text-muted-foreground">{replyToMsg.preview}</p>
          </div>
          <button
            type="button"
            onClick={onClearReplyToMsg}
            className="cursor-pointer text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Composer Header Mode Switcher */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-lg border border-border/70 bg-card/50 p-0.5">
          <button
            type="button"
            onClick={() => onComposerModeChange("reply")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              composerMode === "reply"
                ? "bg-foreground text-background shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Send className="size-3" />
            <span>Reply</span>
          </button>
          <button
            type="button"
            onClick={() => onComposerModeChange("whisper")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              composerMode === "whisper"
                ? "bg-amber-500/90 text-zinc-950 shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Lock className="size-3" />
            <span>Internal Whisper</span>
          </button>
        </div>
        {composerMode === "whisper" && (
          <span className="hidden text-[11px] font-medium text-amber-600 dark:text-amber-400 sm:inline">
            Team-only note (never sent to customer)
          </span>
        )}
      </div>

      {/* Unified WhatsApp-Style Composer Box (Supports Drag-and-Drop Media) */}
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "relative rounded-2xl border bg-background ring-1 ring-inset ring-foreground/[0.04] transition-all focus-within:ring-2",
          isDraggingFile
            ? "border-dashed border-primary/70 bg-primary/[0.04] ring-primary/20"
            : composerMode === "whisper"
              ? "border-amber-500/45 bg-amber-500/[0.05] focus-within:border-amber-500/70 focus-within:ring-amber-500/20"
              : "border-border/80 focus-within:border-primary/60 focus-within:ring-foreground/10",
          copilotDraftGlow && "ring-2 ring-primary/60",
        )}
      >
        {isDraggingFile && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-background/85 backdrop-blur-[1px]">
            <p className="flex items-center gap-2 text-xs font-medium text-primary">
              <Paperclip className="size-3.5" />
              Drop photo, PDF, video, or audio to attach
            </p>
          </div>
        )}

        {pendingMedia && (
          <div className="px-3 pt-2.5">
            <div
              className={cn(
                "flex items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-xs",
                composerMode === "whisper"
                  ? "border-amber-500/40 bg-amber-500/10"
                  : "border-border/70 bg-muted/40",
              )}
            >
              {pendingMedia.kind === "image" ? (
                <ImageAttachmentPreview
                  file={pendingMedia.file}
                  alt={pendingMedia.fileName}
                />
              ) : (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border/60 bg-background text-muted-foreground">
                  {pendingMedia.kind === "video" ? (
                    <Film className="size-4" />
                  ) : pendingMedia.kind === "audio" ? (
                    <Volume2 className="size-4" />
                  ) : (
                    <FileText className="size-4" />
                  )}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">
                  {pendingMedia.fileName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {formatFileSize(pendingMedia.sizeBytes)}
                  {composerMode === "whisper" && (
                    <span className="ml-1.5 text-amber-600 dark:text-amber-400">
                      · Internal notes are text-only — switch to Reply or remove
                    </span>
                  )}
                </p>
              </div>
              {composerMode === "whisper" && (
                <button
                  type="button"
                  onClick={() => onComposerModeChange("reply")}
                  className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary/10"
                >
                  Reply
                </button>
              )}
              <button
                type="button"
                onClick={() => onPendingMediaChange(null)}
                aria-label="Remove attachment"
                title="Remove attachment"
                className="shrink-0 cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        )}

        {composerMode === "reply" && metaTemplateRequired && (
          <div className="px-3 pt-2.5">
            {activeTemplateSelected ? (
              <div className="space-y-1 rounded-lg border border-border/70 bg-muted/30 px-2.5 py-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <FileText className="size-3.5 shrink-0 text-primary" />
                    <span className="truncate font-medium text-foreground">
                      Template: {activeTemplateSelected.name}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      · {activeTemplateSelected.language}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {orderedApprovedTemplates.length > 1 && (
                      <Popover
                        open={templatePopoverOpen}
                        onOpenChange={setTemplatePopoverOpen}
                      >
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="cursor-pointer text-[11px] font-medium text-muted-foreground hover:text-foreground"
                          >
                            Change
                          </button>
                        </PopoverTrigger>
                        <PopoverContent
                          align="end"
                          className="max-h-72 w-80 overflow-y-auto p-1.5"
                        >
                          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Approved Templates
                          </p>
                          <div className="space-y-0.5">
                            {orderedApprovedTemplates.map((tpl) => (
                              <button
                                key={tpl._id}
                                type="button"
                                onClick={() => {
                                  onSelectMetaTemplate?.(tpl);
                                  setTemplatePopoverOpen(false);
                                }}
                                className={cn(
                                  "flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-foreground/5",
                                  tpl._id === activeTemplateSelected._id &&
                                    "bg-foreground/5",
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate text-xs font-medium text-foreground">
                                    {tpl.name}
                                  </span>
                                  <span className="shrink-0 text-[10px] capitalize text-muted-foreground">
                                    {tpl.language} · {tpl.category}
                                  </span>
                                </div>
                                <p className="line-clamp-2 text-[11px] text-muted-foreground">
                                  {renderInboxMetaTemplatePreview(
                                    tpl.body,
                                    tpl.variables,
                                    activeContact,
                                  )}
                                </p>
                              </button>
                            ))}
                          </div>
                        </PopoverContent>
                      </Popover>
                    )}
                    <span className="text-muted-foreground/50">·</span>
                    <button
                      type="button"
                      onClick={() => onSelectMetaTemplate?.(null)}
                      className="cursor-pointer text-[11px] font-medium text-muted-foreground hover:text-foreground"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <p className="line-clamp-2 whitespace-pre-wrap text-[11px] text-muted-foreground">
                  {selectedTemplatePreview}
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-2.5 py-1.5 text-xs">
                <span className="text-muted-foreground">
                  Free window ended (0h) — pick an approved template to restart
                  this chat
                </span>
                {orderedApprovedTemplates.length === 0 ? (
                  <Link
                    to={`/w/${workspaceId}/settings?tab=channels`}
                    className="shrink-0 text-xs font-medium text-primary underline underline-offset-2 hover:opacity-80"
                  >
                    Sync in Settings → Channels
                  </Link>
                ) : (
                  <Popover
                    open={templatePopoverOpen}
                    onOpenChange={setTemplatePopoverOpen}
                  >
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 shrink-0 cursor-pointer gap-1 px-2.5 text-xs"
                      >
                        <FileText className="size-3" />
                        <span>Pick Template</span>
                        <ChevronDown className="size-3 opacity-60" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="end"
                      className="max-h-72 w-80 overflow-y-auto p-1.5"
                    >
                      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Approved Templates
                      </p>
                      <div className="space-y-0.5">
                        {orderedApprovedTemplates.map((tpl) => (
                          <button
                            key={tpl._id}
                            type="button"
                            onClick={() => {
                              onSelectMetaTemplate?.(tpl);
                              setTemplatePopoverOpen(false);
                            }}
                            className="flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-foreground/5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-medium text-foreground">
                                {tpl.name}
                              </span>
                              <span className="shrink-0 text-[10px] capitalize text-muted-foreground">
                                {tpl.language} · {tpl.category}
                              </span>
                            </div>
                            <p className="line-clamp-2 text-[11px] text-muted-foreground">
                              {renderInboxMetaTemplatePreview(
                                tpl.body,
                                tpl.variables,
                                activeContact,
                              )}
                            </p>
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            )}
          </div>
        )}

        <Textarea
          ref={composerTextareaRef}
          rows={2}
          value={draftText}
          disabled={Boolean(activeTemplateSelected)}
          onChange={(e) => {
            onDraftTextChange(e.target.value);
            if (copilotDraftGlow) onClearCopilotDraftGlow();
          }}
          onKeyDown={(e) => {
            if (slashMatches.length > 0) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSlashState({
                  draft: draftText,
                  index: (slashIndex + 1) % slashMatches.length,
                });
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setSlashState({
                  draft: draftText,
                  index: (slashIndex - 1 + slashMatches.length) % slashMatches.length,
                });
                return;
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                const chosen = slashMatches[slashIndex] ?? slashMatches[0];
                if (chosen) {
                  onDraftTextChange(
                    fillQuickReplyVars(chosen.body, {
                      name: activeContact?.name,
                      company: activeContact?.company,
                      phone: activeContact?.phone,
                    }),
                  );
                }
                return;
              }
              if (e.key === "Escape") {
                onDraftTextChange("");
                return;
              }
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (canSend) void onSend();
            }
          }}
          placeholder={
            composerMode === "whisper"
              ? "Write an internal note for your team..."
              : activeTemplateSelected
                ? "Template ready — click Send Template below (or Clear to cancel)"
                : pendingMedia
                  ? "Add a caption (optional)..."
                  : "Type a message or / for quick replies..."
          }
          className="min-h-[44px] max-h-36 resize-none border-0 bg-transparent px-3.5 pt-2.5 pb-1 text-sm shadow-none focus-visible:ring-0"
        />

        <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-0.5">
          <div className="flex min-w-0 items-center gap-0.5">
            {voiceState === "recording" ? (
              <div className="flex items-center gap-2 rounded-full border border-rose-500/35 bg-rose-500/[0.08] px-2.5 py-1 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-rose-600 tabular-nums dark:text-rose-400">
                  <span className="size-2 animate-pulse rounded-full bg-rose-500" />
                  {formatRecordingDuration(recordingSeconds)}
                </span>
                <button
                  type="button"
                  onClick={stopAndTranscribe}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-medium text-background transition-opacity hover:opacity-90"
                >
                  <Square className="size-2.5 fill-current" />
                  Stop &amp; Transcribe
                </button>
                <button
                  type="button"
                  onClick={cancelRecording}
                  title="Cancel recording"
                  aria-label="Cancel recording"
                  className="cursor-pointer rounded-full p-0.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ) : voiceState === "transcribing" ? (
              <div className="flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-3 py-1 text-xs text-muted-foreground">
                <Spinner className="size-3.5" />
                <span>Transcribing...</span>
              </div>
            ) : (
              <>
                <Popover open={emojiPopoverOpen} onOpenChange={setEmojiPopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      title="Insert emoji"
                      aria-label="Insert emoji"
                      className="size-8 cursor-pointer rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Smile className="size-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className="w-72 space-y-2.5 bg-popover p-2.5"
                  >
                    {WHATSAPP_EMOJI_GROUPS.map((group) => (
                      <div key={group.label} className="space-y-1">
                        <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {group.label}
                        </p>
                        <div className="grid grid-cols-8 gap-0.5">
                          {group.emojis.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                insertEmojiAtCursor(emoji);
                                setEmojiPopoverOpen(false);
                              }}
                              className="flex size-8 cursor-pointer items-center justify-center rounded-md text-base transition-colors hover:bg-accent"
                              aria-label={`Insert ${emoji}`}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </PopoverContent>
                </Popover>

                <Popover open={assetPopoverOpen} onOpenChange={setAssetPopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      title="Attach Photo, PDF, Video, Audio, Catalog Item, or Calculator"
                      aria-label="Attach asset"
                      className="size-8 cursor-pointer rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Paperclip className="size-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className="w-72 space-y-3 bg-popover p-3 text-xs"
                  >
                    <div className="space-y-1 border-b pb-2">
                      <button
                        type="button"
                        disabled={draftingQuote || !effectiveConversationId}
                        onClick={async () => {
                          if (!effectiveConversationId) return;
                          setDraftingQuote(true);
                          try {
                            const res = await prepareQuote({
                              workspaceId,
                              conversationId: effectiveConversationId,
                            });
                            toast.success(`Prepared ${res.docNumber} for approval`);
                            setAssetPopoverOpen(false);
                          } catch (err) {
                            toast.error(getErrorMessage(err, "Could not prepare quote"));
                          } finally {
                            setDraftingQuote(false);
                          }
                        }}
                        className="flex w-full cursor-pointer items-center justify-between rounded-md bg-amber-500/10 px-2.5 py-2 font-medium text-amber-600 hover:bg-amber-500/20 dark:text-amber-400"
                      >
                        <span className="flex items-center gap-1.5">
                          <FileText className="size-3.5" />
                          {draftingQuote
                            ? "Preparing Quote..."
                            : "Draft Quotation (Approval Queue)"}
                        </span>
                      </button>
                    </div>
                    <div className="space-y-1">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <Package className="size-3.5 text-primary" />
                        CRM Catalog Products
                      </p>
                      {(inboxAssets?.catalog ?? []).slice(0, 4).map((item) => (
                        <button
                          key={item._id}
                          type="button"
                          onClick={() => {
                            onDraftTextChange(
                              draftText
                                ? `${draftText}\n${item.name} — ${item.currency} ${item.price.toLocaleString()}`
                                : `${item.name} — ${item.currency} ${item.price.toLocaleString()}${item.description ? `\n${item.description}` : ""}`,
                            );
                            setAssetPopoverOpen(false);
                          }}
                          className="flex w-full cursor-pointer items-center justify-between rounded px-2 py-1 hover:bg-accent"
                        >
                          <span className="truncate">{item.name}</span>
                          <span className="text-[10px] text-muted-foreground">
                            {item.currency} {item.price.toLocaleString()}
                          </span>
                        </button>
                      ))}
                      {(inboxAssets?.catalog ?? []).length === 0 && (
                        <p className="text-[11px] text-muted-foreground">
                          No catalog items yet.
                        </p>
                      )}
                    </div>

                    <div className="space-y-1 border-t pt-2">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <Sparkles className="size-3.5 text-primary" />
                        Quote Calculators &amp; Forms
                      </p>
                      {(inboxAssets?.forms ?? []).slice(0, 4).map((f) => (
                        <button
                          key={f._id}
                          type="button"
                          onClick={() => {
                            const url = `${window.location.origin}/f/${f.slug}`;
                            onDraftTextChange(
                              draftText
                                ? `${draftText}\n${f.title || f.name}: ${url}`
                                : `Here is our ${f.title || f.name} link: ${url}`,
                            );
                            setAssetPopoverOpen(false);
                          }}
                          className="flex w-full cursor-pointer items-center justify-between rounded px-2 py-1 hover:bg-accent"
                        >
                          <span className="truncate">{f.title || f.name}</span>
                          <span className="text-[10px] text-primary">Insert</span>
                        </button>
                      ))}
                    </div>

                    <div className="border-t pt-2">
                      <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-foreground hover:bg-accent">
                        <Paperclip className="size-3.5 text-muted-foreground" />
                        <span>Upload Photo, PDF, Video or Audio</span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept={ACCEPT_MEDIA_EXTENSIONS}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) {
                              attachFile(file);
                              setAssetPopoverOpen(false);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </PopoverContent>
                </Popover>

                {composerMode === "reply" &&
                  !metaTemplateRequired &&
                  onSendInteractive && (
                    <InboxInteractivePopover
                      workspaceId={workspaceId}
                      isMetaChannel={isMetaChannel}
                      onSendInteractive={onSendInteractive}
                      disabled={sending}
                    />
                  )}

                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={drafting}
                  onClick={() => void onAiDraft()}
                  title="AI Draft Reply"
                  aria-label="AI Draft"
                  className="size-8 cursor-pointer rounded-full text-muted-foreground hover:bg-muted hover:text-primary"
                >
                  {drafting ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Wand2 className="size-4" />
                  )}
                </Button>

                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => void startVoiceRecording()}
                  title="Voice dictation (auto-detects language)"
                  aria-label="Voice dictation"
                  className="size-8 cursor-pointer rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Mic className="size-4" />
                </Button>
              </>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            disabled={sending || !canSend}
            onClick={() => void onSend()}
            aria-label={
              composerMode === "whisper"
                ? "Add internal note"
                : activeTemplateSelected
                  ? "Send template"
                  : "Send reply"
            }
            className={cn(
              "h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg px-3.5 text-xs font-medium shadow-xs",
              composerMode === "whisper"
                ? "bg-amber-500 text-zinc-950 hover:bg-amber-400"
                : "bg-foreground text-background hover:bg-foreground/90",
            )}
          >
            {sending ? (
              <Spinner className="size-3.5" />
            ) : composerMode === "whisper" ? (
              <Lock className="size-3.5" />
            ) : (
              <Send className="size-3.5" />
            )}
            <span>
              {sending
                ? pendingMedia &&
                  composerMode === "reply" &&
                  !activeTemplateSelected
                  ? "Uploading..."
                  : "Sending..."
                : composerMode === "whisper"
                  ? "Add Note"
                  : activeTemplateSelected
                    ? "Send Template"
                    : "Send"}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
