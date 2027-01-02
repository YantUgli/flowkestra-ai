import { useEffect, useId, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { ArrowUp, Camera, Crop, FileText, Image as ImageIcon, Mic, MicOff, Plus, Quote, Square, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { CapabilityMode } from "@/convex/lib/openai_router.ts";
import { ROOM_LIMITS } from "@/convex/lib/room_limits.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import AgentAvatar from "@/components/agent-avatar.tsx";
import ScreenRegionSelector from "@/components/screen-region-selector.tsx";
import { useVoiceDictation } from "@/hooks/use-voice-dictation.ts";
import { usePersistentDraft } from "@/hooks/use-chat-preferences.ts";
import {
  compressImageFileToDataUrl,
  readTextReferenceFile,
} from "@/lib/chat-attachments.ts";
import { ACCEPTED_DOCUMENT_EXTENSIONS } from "@/lib/document-parser.ts";
import type { VisualRegionCapture } from "@/views/workspace/meeting/_lib/capture-board.ts";
import {
  formatQuotesForMessage,
  useOptionalWorkspaceEditorBridge,
} from "@/views/workspace/_lib/workspace-editor-bridge-core.ts";

type Participant = { _id: string; name: string; color: string; systemRole?: string | null };

export type RoomComposerPayload = {
  text: string;
  imageDataUrl?: string;
  imageFile?: File;
  regionContext?: string;
  referenceFile?: { name: string; content: string };
  reasoningMode?: boolean;
  capabilityMode?: CapabilityMode;
};

type RoomComposerProps = {
  workspaceId?: Id<"workspaces">;
  draftKey?: string;
  participants: Participant[];
  busy: boolean;
  onSend: (payload: RoomComposerPayload) => Promise<boolean>;
  onStop: () => void;
  onCaptureScreen?: () => Promise<string | null>;
  onSelectRegion?: () => Promise<VisualRegionCapture | null>;
  enableRegionSelect?: boolean;
  placeholder?: string;
  renderParticipantBar?: (insertMention: (name: string) => void) => React.ReactNode;
  hideDefaultMentionBar?: boolean;
  insertMentionRef?: React.MutableRefObject<((name: string) => void) | null>;
  toolbarExtra?: React.ReactNode;
  parkedPrompt?: { id: string; text: string } | null;
  onParkedPromptConsumed?: () => void;
};

export default function RoomComposer({
  workspaceId: _workspaceId,
  draftKey,
  participants,
  busy,
  onSend,
  onStop,
  onCaptureScreen,
  onSelectRegion,
  enableRegionSelect = true,
  placeholder = "Message, paste a screenshot, or dictate...",
  renderParticipantBar,
  hideDefaultMentionBar = false,
  insertMentionRef,
  toolbarExtra,
  parkedPrompt,
  onParkedPromptConsumed,
}: RoomComposerProps) {
  const [text, setText] = usePersistentDraft(draftKey);
  const [sending, setSending] = useState(false);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageLabel, setImageLabel] = useState<string>("Screenshot");
  const [regionContext, setRegionContext] = useState<string | null>(null);
  const [regionSelectOpen, setRegionSelectOpen] = useState(false);
  const [previewCropOpen, setPreviewCropOpen] = useState(false);
  const [referenceFile, setReferenceFile] = useState<{ name: string; content: string } | null>(null);
  const [readingFileName, setReadingFileName] = useState<string | null>(null);
  const [parkedHintVisible, setParkedHintVisible] = useState(false);
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    try {
      return typeof window !== "undefined" ? window.localStorage.getItem("fk_selected_ai_model") || "" : "";
    } catch {
      return "";
    }
  });
  const aiModelsData = useQuery((api as any).ai.listModels, {});
  const aiModelChoices: Array<{ id: string; label: string; provider: string }> = Array.isArray(aiModelsData?.models)
    ? aiModelsData.models
    : [
        { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", provider: "Gemini" },
        { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash", provider: "Gemini" },
        { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", provider: "Gemini" },
        { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", provider: "Gemini" },
        { id: "gpt-4o-mini", label: "GPT-4o Mini", provider: "OpenAI" },
        { id: "gpt-4o", label: "GPT-4o", provider: "OpenAI" },
      ];
  const handleModelChange = (nextModel: string) => {
    setSelectedModel(nextModel);
    try {
      if (nextModel) window.localStorage.setItem("fk_selected_ai_model", nextModel);
      else window.localStorage.removeItem("fk_selected_ai_model");
    } catch {
      // Ignore storage errors
    }
  };

  const docInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastParkedIdRef = useRef<string | null>(null);
  const composerId = useId();
  const bridge = useOptionalWorkspaceEditorBridge();
  const quotes = bridge?.quotes ?? [];

  useEffect(() => {
    if (!bridge) return;
    return bridge.registerComposer({
      id: `room-composer-${composerId}`,
      focus: () => textareaRef.current?.focus(),
    });
  }, [bridge, composerId]);

  useEffect(() => {
    if (!parkedPrompt || lastParkedIdRef.current === parkedPrompt.id) return;
    lastParkedIdRef.current = parkedPrompt.id;
    onParkedPromptConsumed?.();
    queueMicrotask(() => {
      setText(parkedPrompt.text);
      setParkedHintVisible(true);
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(0, parkedPrompt.text.length);
      });
    });
  }, [parkedPrompt, onParkedPromptConsumed, setText]);

  const { listening, toggleDictation, stopDictation } = useVoiceDictation({
    text,
    setText,
    maxLength: ROOM_LIMITS.messageLength,
    textareaRef,
  });

  const canSend =
    (text.trim().length > 0 || quotes.length > 0 || Boolean(imageDataUrl) || Boolean(referenceFile)) &&
    !sending;

  const attachImage = async (file: File) => {
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setImageDataUrl(dataUrl);
      setImageFile(file);
      setImageLabel(file.name?.trim() || "Uploaded image");
      setRegionContext(null);
      toast.success(`Attached "${file.name?.trim() || "image"}" — ready for visual editing`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not attach image");
    }
  };

  const attachReference = async (file: File) => {
    setReadingFileName(file.name);
    try {
      const ref = await readTextReferenceFile(file);
      setReferenceFile(ref);
      toast.success(`Attached ${ref.name}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read file");
    } finally {
      setReadingFileName(null);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void attachImage(file);
          return;
        }
      }
    }
  };

  const submit = async () => {
    if (!canSend) return;
    if (listening) stopDictation();
    setSending(true);
    try {
      const combinedText = formatQuotesForMessage(quotes, text).slice(0, ROOM_LIMITS.messageLength);
      const sent = await onSend({
        text: combinedText,
        imageDataUrl: imageDataUrl ?? undefined,
        imageFile: imageFile ?? undefined,
        regionContext: regionContext ?? undefined,
        referenceFile: referenceFile ?? undefined,
      });
      if (sent) {
        setText("");
        setImageDataUrl(null);
        setImageFile(null);
        setImageLabel("Screenshot");
        setRegionContext(null);
        setReferenceFile(null);
        setParkedHintVisible(false);
        bridge?.clearQuotes();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSending(false);
    }
  };

  const mention = (name: string) =>
    setText((t) => `${t}${t && !t.endsWith(" ") ? " " : ""}@${name} `);

  useEffect(() => {
    if (!insertMentionRef) return;
    insertMentionRef.current = (name: string) => {
      setText((t) => `${t}${t && !t.endsWith(" ") ? " " : ""}@${name} `);
      requestAnimationFrame(() => textareaRef.current?.focus());
    };
    return () => {
      insertMentionRef.current = null;
    };
  }, [insertMentionRef, setText]);

  return (
    <div data-chat-composer className="space-y-2">
      {renderParticipantBar ? (
        renderParticipantBar(mention)
      ) : !hideDefaultMentionBar ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mention an agent">
          {participants.map((p) => (
            <button
              key={p._id}
              type="button"
              onClick={() => mention(p.name)}
              className="flex cursor-pointer items-center gap-1.5 rounded-full border bg-card py-0.5 pr-2.5 pl-1 text-xs hover:border-primary/50 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <AgentAvatar
                name={p.name}
                color={p.color}
                isGia={p.systemRole === "gia"}
                size="sm"
                className="rounded-full"
              />
              @{p.name}
            </button>
          ))}
        </div>
      ) : null}

      {(quotes.length > 0 || imageDataUrl || referenceFile || readingFileName || listening) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {quotes.map((q) => (
            <div
              key={q.id}
              title={q.text}
              className="flex max-w-full items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/8 px-2 py-1 text-xs"
            >
              <Quote className="size-3 shrink-0 text-primary" />
              <span className="max-w-[200px] truncate text-[11px]">
                <span className="font-medium text-foreground">{q.sourceLabel}:</span>{" "}
                <span className="text-muted-foreground">{q.text.replace(/\s+/g, " ")}</span>
              </span>
              <button
                type="button"
                aria-label={`Remove quote from ${q.sourceLabel}`}
                onClick={() => bridge?.removeQuote(q.id)}
                className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
          {imageDataUrl && (
            <div className="flex items-center gap-1.5 rounded-lg border border-blue-500/35 bg-blue-500/8 p-1 pr-2 text-xs">
              <button
                type="button"
                onClick={() => setPreviewCropOpen(true)}
                className="flex cursor-pointer items-center gap-1.5 rounded text-left hover:opacity-90"
                title="Click to preview captured screenshot"
              >
                <img
                  src={imageDataUrl}
                  alt={imageLabel}
                  className="size-8 rounded border border-white/10 object-cover"
                />
                <span className="max-w-[160px] truncate text-[11px] font-medium text-foreground">
                  {imageLabel}
                </span>
              </button>
              <button
                type="button"
                aria-label="Remove screenshot"
                onClick={() => {
                  setImageDataUrl(null);
                  setImageFile(null);
                  setImageLabel("Screenshot");
                  setRegionContext(null);
                }}
                className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </div>
          )}
          {readingFileName && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-2 py-1 text-[11px] text-muted-foreground">
              <Spinner className="size-3" />
              <span className="max-w-[160px] truncate">Reading {readingFileName}…</span>
            </span>
          )}
          {referenceFile && (
            <div className="flex items-center gap-1.5 rounded-lg border bg-card px-2 py-1 text-xs">
              <FileText className="size-3.5 text-primary" />
              <span className="max-w-[160px] truncate text-[11px]">{referenceFile.name}</span>
              <button
                type="button"
                aria-label="Remove reference file"
                onClick={() => setReferenceFile(null)}
                className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </div>
          )}
          {listening && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/15 px-2.5 py-0.5 text-[11px] font-medium text-destructive">
              <span className="size-1.5 animate-pulse rounded-full bg-destructive" />
              Listening...
            </span>
          )}
        </div>
      )}

      <input
        ref={docInputRef}
        type="file"
        accept={ACCEPTED_DOCUMENT_EXTENSIONS}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void attachReference(file);
        }}
      />
      <input
        ref={imgInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void attachImage(file);
        }}
      />

      {parkedHintVisible && text.trim().length > 0 && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
          <span>
            Draft prompt ready — edit if needed, then press <strong>Enter</strong> to send.
          </span>
          <button
            type="button"
            aria-label="Dismiss draft prompt notice"
            onClick={() => setParkedHintVisible(false)}
            className="cursor-pointer rounded p-0.5 text-amber-700/80 hover:text-amber-900 dark:text-amber-300"
          >
            <X className="size-3" />
          </button>
        </div>
      )}

      <form
        className="rounded-2xl border bg-background transition-colors focus-within:border-primary/60"
        onDragOver={(e) => {
          if (e.dataTransfer?.types?.includes("Files")) {
            e.preventDefault();
          }
        }}
        onDrop={(e) => {
          const file = e.dataTransfer?.files?.[0];
          if (!file) return;
          e.preventDefault();
          if (file.type.startsWith("image/")) {
            void attachImage(file);
          } else {
            void attachReference(file);
          }
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label htmlFor={`room-input-${composerId}`} className="sr-only">
          Message the room
        </label>
        <Textarea
          ref={textareaRef}
          id={`room-input-${composerId}`}
          value={text}
          maxLength={ROOM_LIMITS.messageLength}
          onPaste={handlePaste}
          onChange={(e) => {
            const val = e.target.value;
            setText(val);
            if (!val.trim()) setParkedHintVisible(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={placeholder}
          className="max-h-40 min-h-11 resize-none border-0 bg-transparent px-3.5 pt-2.5 pb-1 shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        <div className="flex items-center justify-between px-2 pb-2">
          <div className="flex items-center gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7 cursor-pointer rounded-full text-muted-foreground hover:text-foreground"
                  aria-label="Add reference or screenshot"
                  title="Upload reference or screenshot"
                >
                  <Plus className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                {onCaptureScreen && (
                  <DropdownMenuItem
                    className="cursor-pointer"
                    onSelect={() => {
                      void onCaptureScreen()
                        .then((dataUrl) => {
                          if (!dataUrl) {
                            toast.error("Nothing visible on screen to capture");
                            return;
                          }
                          setImageDataUrl(dataUrl);
                          setImageFile(null);
                          setImageLabel("Full View");
                          setRegionContext(null);
                          toast.success("Screen capture attached");
                        })
                        .catch((error: unknown) => {
                          if (error instanceof DOMException && error.name === "AbortError") return;
                          toast.error(error instanceof Error ? error.message : "Could not capture screen");
                        });
                    }}
                  >
                    <Camera className="size-4" /> Capture screen view
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  className="cursor-pointer"
                  onSelect={() => docInputRef.current?.click()}
                >
                  <FileText className="size-4" /> Upload file (Word, PDF, Excel, TXT)
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer"
                  onSelect={() => imgInputRef.current?.click()}
                >
                  <ImageIcon className="size-4" /> Upload image / screenshot
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {enableRegionSelect && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7 cursor-pointer rounded-full text-muted-foreground hover:bg-blue-500/10 hover:text-blue-500"
                onClick={() => {
                  if (onSelectRegion) {
                    void onSelectRegion()
                      .then((result) => {
                        if (!result) return;
                        setImageDataUrl(result.dataUrl);
                        setImageFile(null);
                        setImageLabel(
                          result.label === "Selected area"
                            ? `Crop (${result.width}×${result.height})`
                            : `Selected: ${result.label}`,
                        );
                        setRegionContext(result.regionContext);
                        toast.success("Selected area attached — describe what to change!");
                        requestAnimationFrame(() => textareaRef.current?.focus());
                      })
                      .catch((err: unknown) => {
                        if (err instanceof DOMException && err.name === "AbortError") return;
                        toast.error(
                          err instanceof Error ? err.message : "Could not select screen area",
                        );
                      });
                  } else {
                    setRegionSelectOpen(true);
                  }
                }}
                aria-label="Select part of screen"
                title="Select part of screen for the AI to edit"
              >
                <Crop className="size-3.5" />
              </Button>
            )}

            <Button
              type="button"
              size="icon"
              variant={listening ? "destructive" : "ghost"}
              className="size-7 cursor-pointer rounded-full text-muted-foreground hover:text-foreground data-[listening=true]:text-destructive-foreground"
              data-listening={listening}
              onClick={toggleDictation}
              aria-label={listening ? "Stop voice dictation" : "Start voice dictation"}
              title={listening ? "Stop dictation" : "Voice dictation"}
            >
              {listening ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
            </Button>

            {toolbarExtra}
          </div>

          <div className="flex items-center gap-1.5">
            <select
              aria-label="Choose AI model"
              title="Choose AI model for GIA replies"
              value={selectedModel}
              onChange={(e) => handleModelChange(e.target.value)}
              className="h-7 max-w-[148px] cursor-pointer rounded-md border border-border/70 bg-background/80 px-1.5 text-[11px] text-muted-foreground outline-none transition-colors hover:border-primary/50 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="">
                {aiModelsData?.appConfigured || aiModelChoices.length
                  ? `Default (${aiModelsData?.defaultFastModel})`
                  : "AI belum tersambung"}
              </option>
              {aiModelChoices.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            {busy && (
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="size-7 cursor-pointer rounded-full"
                onClick={onStop}
                aria-label="Stop agents"
              >
                <Square className="size-3.5 fill-current" />
              </Button>
            )}
            <Button
              type="submit"
              size="icon"
              className="size-7 cursor-pointer rounded-full"
              disabled={!canSend}
              aria-label="Send message"
            >
              <ArrowUp className="size-4" />
            </Button>
          </div>
        </div>
      </form>

      {enableRegionSelect && !onSelectRegion && (
        <ScreenRegionSelector
          open={regionSelectOpen}
          onCancel={() => setRegionSelectOpen(false)}
          onCapture={(result) => {
            setRegionSelectOpen(false);
            setImageDataUrl(result.dataUrl);
            setImageFile(null);
            setImageLabel(
              result.label === "Selected area"
                ? `Crop (${result.width}×${result.height})`
                : `Selected: ${result.label}`,
            );
            setRegionContext(result.regionContext);
            toast.success("Selected area attached — describe what to change!");
            requestAnimationFrame(() => textareaRef.current?.focus());
          }}
        />
      )}

      {imageDataUrl && (
        <Dialog open={previewCropOpen} onOpenChange={setPreviewCropOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{imageLabel}</DialogTitle>
              <DialogDescription>
                This visual snapshot will be sent with your message so the AI sees the exact area.
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-[70vh] overflow-auto rounded-lg border bg-muted/30 p-2">
              <img
                src={imageDataUrl}
                alt={imageLabel}
                className="mx-auto max-h-[62vh] w-auto rounded object-contain"
              />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
