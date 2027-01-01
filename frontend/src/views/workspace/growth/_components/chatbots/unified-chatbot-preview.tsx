import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Maximize2,
  MessageSquare,
  Minimize2,
  RotateCcw,
  Send,
  UserPlus,
  X,
} from "lucide-react";
import {
  AnimatedBotAvatar,
  type BotAvatarMood,
} from "@/components/animated-bot-avatar.tsx";
import type {
  ChatbotMessageItem,
  ChatbotSurfaceTone,
  ChatbotWidgetConfig,
} from "@/components/chatbot-widget-card.tsx";
import { WhatsAppLogoSvg } from "@/components/rotator-widget-card.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";
import {
  ChatbotStudioStage,
  type ChatbotStagePatch,
} from "../chatbot-studio-stage.tsx";
import {
  CALM_PILL_TAB_ACTIVE,
  CALM_PILL_TAB_BASE,
  CALM_PILL_TAB_INACTIVE,
  type IntakeStatus,
} from "./chatbot-types.ts";

export type ChatbotPreviewMode = "bubble" | "chat";

const MINI_TONES: Record<
  ChatbotSurfaceTone,
  {
    shell: string;
    feed: string;
    botBubble: string;
    chip: string;
    inputBg: string;
    inputText: string;
    muted: string;
    border: string;
    leadBox: string;
    backdrop: string;
    wireframe: string;
  }
> = {
  light: {
    shell: "bg-white text-slate-900 border-slate-200/90",
    feed: "bg-slate-50/90",
    botBubble: "bg-white text-slate-900 border border-slate-200/80 shadow-2xs",
    chip: "border-slate-200 bg-white text-slate-700 hover:bg-slate-100",
    inputBg: "bg-white",
    inputText: "text-slate-900 placeholder:text-slate-400",
    muted: "text-slate-500",
    border: "border-slate-200/80",
    leadBox: "bg-white border-slate-200 text-slate-900",
    backdrop: "bg-slate-50 border-slate-200/80",
    wireframe: "bg-slate-200/80",
  },
  warm: {
    shell: "bg-[#FAF6F0] text-stone-900 border-stone-200/90",
    feed: "bg-[#F5EFE6]",
    botBubble:
      "bg-[#FFFDF9] text-stone-900 border border-stone-200/80 shadow-2xs",
    chip: "border-stone-200 bg-[#FFFDF9] text-stone-800 hover:bg-stone-100",
    inputBg: "bg-[#FAF6F0]",
    inputText: "text-stone-900 placeholder:text-stone-400",
    muted: "text-stone-600",
    border: "border-stone-200/80",
    leadBox: "bg-[#FFFDF9] border-stone-200 text-stone-900",
    backdrop: "bg-[#F7F1E8] border-stone-200/80",
    wireframe: "bg-stone-300/60",
  },
  dark: {
    shell: "bg-slate-950 text-slate-50 border-slate-800",
    feed: "bg-slate-900/90",
    botBubble:
      "bg-slate-800 text-slate-100 border border-slate-700/80 shadow-2xs",
    chip: "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700",
    inputBg: "bg-slate-950",
    inputText: "text-slate-100 placeholder:text-slate-500",
    muted: "text-slate-400",
    border: "border-slate-800",
    leadBox: "bg-slate-900 border-slate-700 text-slate-100",
    backdrop: "bg-slate-950 border-slate-800",
    wireframe: "bg-slate-800",
  },
};

export function UnifiedChatbotPreview({
  config,
  status,
  isSaved,
  isDirty,
  previewMode,
  onPreviewModeChange,
  viewport,
  onViewportChange,
  messages,
  isSending,
  hasLeadCaptured,
  onSendMessage,
  onCaptureLead,
  onResetTestChat,
  onUpdateConfig,
  replyModeNote,
}: {
  config: ChatbotWidgetConfig;
  status: IntakeStatus;
  isSaved: boolean;
  isDirty: boolean;
  previewMode: ChatbotPreviewMode;
  onPreviewModeChange: (mode: ChatbotPreviewMode) => void;
  viewport: "desktop" | "mobile";
  onViewportChange: (v: "desktop" | "mobile") => void;
  messages: ChatbotMessageItem[];
  isSending: boolean;
  hasLeadCaptured: boolean;
  onSendMessage: (text: string) => void | Promise<void>;
  onCaptureLead: (lead: {
    name: string;
    email?: string;
    phone?: string;
  }) => Promise<boolean>;
  onResetTestChat: () => void;
  onUpdateConfig?: (patch: ChatbotStagePatch) => void;
  replyModeNote?: string;
}) {
  const [expandedOpen, setExpandedOpen] = useState(false);
  const [expandedWidgetOpen, setExpandedWidgetOpen] = useState(true);
  const [bubbleHover, setBubbleHover] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [leadFormOpen, setLeadFormOpen] = useState(false);
  const [leadName, setLeadName] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [happyBurst, setHappyBurst] = useState(false);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(messages.length);

  const tone = MINI_TONES[config.design.surfaceTone] ?? MINI_TONES.light;
  const brandTitle =
    config.design.brandName?.trim() || config.name || "AI Concierge";
  const subtitle =
    config.design.subtitle?.trim() || `Powered by ${config.agentName || "AI"}`;
  const isLeft = config.design.position === "bottom_left";
  const handoffDigits = config.whatsappHandoffPhone?.replace(/\D/g, "") ?? "";
  const starterPrompts = (config.starterPrompts ?? [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);

  const isLiveClean = isSaved && !isDirty && status === "active";

  useEffect(() => {
    const el = feedRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, isSending, leadFormOpen, previewMode]);

  useEffect(() => {
    const prev = prevMsgCountRef.current;
    prevMsgCountRef.current = messages.length;
    if (messages.length > prev) {
      const last = messages[messages.length - 1];
      if (last?.role === "assistant") {
        const startTimer = window.setTimeout(() => setHappyBurst(true), 0);
        const endTimer = window.setTimeout(() => setHappyBurst(false), 2200);
        return () => {
          window.clearTimeout(startTimer);
          window.clearTimeout(endTimer);
        };
      }
    }
  }, [messages]);

  const effectiveMood: BotAvatarMood = isSending
    ? "thinking"
    : happyBurst || hasLeadCaptured
      ? "happy"
      : bubbleHover
        ? "greeting"
        : "idle";

  const handleSend = async () => {
    const cleaned = chatDraft.trim();
    if (!cleaned || isSending) return;
    setChatDraft("");
    await onSendMessage(cleaned);
  };

  const handleSubmitLead = async () => {
    setLeadError(null);
    if (!leadName.trim()) {
      setLeadError("Please enter your name.");
      return;
    }
    if (!leadEmail.trim() && !leadPhone.trim()) {
      setLeadError("Please enter an email or WhatsApp number.");
      return;
    }
    setLeadSubmitting(true);
    try {
      const ok = await onCaptureLead({
        name: leadName.trim(),
        email: leadEmail.trim() || undefined,
        phone: leadPhone.trim() || undefined,
      });
      if (ok) {
        setLeadFormOpen(false);
        setLeadName("");
        setLeadEmail("");
        setLeadPhone("");
        setHappyBurst(true);
        window.setTimeout(() => setHappyBurst(false), 2400);
      }
    } finally {
      setLeadSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Live preview"
      data-skip-blur-save=""
      className="mt-2 min-w-0 space-y-2 border-t border-border/60 pt-3"
    >
      {/* Calm Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[11px] font-semibold text-muted-foreground">
            Live Preview
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">
            <span
              className={cn(
                "size-1.5 rounded-full",
                isLiveClean ? "bg-emerald-500" : "bg-amber-500",
              )}
            />
            <span>{isLiveClean ? "Live" : "Draft"}</span>
          </span>
        </div>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          data-skip-blur-save=""
          onClick={() => {
            setExpandedWidgetOpen(true);
            setExpandedOpen(true);
          }}
          title="Open full interactive preview stage"
          className="h-6 shrink-0 cursor-pointer gap-1 rounded-md px-1.5 text-[10.5px] font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <Maximize2 className="size-3" />
          <span>Expand</span>
        </Button>
      </div>

      {/* Compact Bubble / Chat Mode Switch */}
      <div
        role="tablist"
        aria-label="Preview view"
        className="flex items-center gap-1 px-0.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={previewMode === "bubble"}
          onClick={() => onPreviewModeChange("bubble")}
          className={cn(
            CALM_PILL_TAB_BASE,
            "h-7 flex-1 justify-center px-2.5 text-[11px]",
            previewMode === "bubble"
              ? CALM_PILL_TAB_ACTIVE
              : CALM_PILL_TAB_INACTIVE,
          )}
        >
          <span>Bubble</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={previewMode === "chat"}
          onClick={() => onPreviewModeChange("chat")}
          className={cn(
            CALM_PILL_TAB_BASE,
            "h-7 flex-1 justify-center gap-1 px-2.5 text-[11px]",
            previewMode === "chat"
              ? CALM_PILL_TAB_ACTIVE
              : CALM_PILL_TAB_INACTIVE,
          )}
        >
          <MessageSquare className="size-3" />
          <span>Chat</span>
        </button>
      </div>

      {previewMode === "bubble" ? (
        /* Collapsed Bubble Corner Preview */
        <div
          className={cn(
            "relative flex min-h-[164px] w-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border p-3 transition-colors",
            tone.backdrop,
          )}
        >
          {/* Subtle webpage wireframe hint */}
          <div className="pointer-events-none select-none space-y-2 opacity-60">
            <div className="flex items-center justify-between gap-2">
              <div className={cn("h-2 w-14 rounded-full", tone.wireframe)} />
              <div className="flex gap-1">
                <div className={cn("h-1.5 w-6 rounded-full", tone.wireframe)} />
                <div className={cn("h-1.5 w-6 rounded-full", tone.wireframe)} />
              </div>
            </div>
            <div className={cn("h-2.5 w-2/3 rounded-full", tone.wireframe)} />
            <div
              className={cn(
                "h-1.5 w-1/2 rounded-full opacity-70",
                tone.wireframe,
              )}
            />
          </div>

          <p
            className={cn(
              "my-2 text-center text-[10px] font-medium",
              tone.muted,
            )}
          >
            Click bubble to open mini chat
          </p>

          {/* Anchored Launcher + Optional Proactive Teaser */}
          <div
            className={cn(
              "flex w-full min-w-0 items-end gap-2",
              isLeft ? "flex-row-reverse justify-end" : "flex-row justify-end",
            )}
          >
            {Boolean(config.proactiveGreeting?.trim()) && (
              <button
                type="button"
                onClick={() => onPreviewModeChange("chat")}
                onMouseEnter={() => setBubbleHover(true)}
                onMouseLeave={() => setBubbleHover(false)}
                className={cn(
                  "min-w-0 max-w-[175px] cursor-pointer rounded-2xl border px-2.5 py-1.5 text-left text-[11px] leading-snug font-medium shadow-sm transition-transform hover:-translate-y-0.5",
                  isLeft ? "rounded-bl-xs" : "rounded-br-xs",
                  tone.shell,
                )}
              >
                <span className="line-clamp-2 break-words">
                  {config.proactiveGreeting}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onPreviewModeChange("chat")}
              onMouseEnter={() => setBubbleHover(true)}
              onMouseLeave={() => setBubbleHover(false)}
              onFocus={() => setBubbleHover(true)}
              onBlur={() => setBubbleHover(false)}
              aria-label={`Open ${brandTitle} mini chat preview`}
              title="Click to open mini chat"
              className="relative flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full shadow-lg ring-2 ring-white/90 transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              style={{ backgroundColor: config.design.accentColor }}
            >
              <AnimatedBotAvatar
                character={config.design.avatarCharacter}
                mood={bubbleHover || Boolean(config.proactiveGreeting?.trim()) ? "greeting" : "idle"}
                accentColor={config.design.accentColor}
                animate={config.design.animateAvatar}
                avatarUrl={config.avatarUrl}
                size={40}
              />
              {config.design.showOnlineDot && (
                <span
                  aria-hidden="true"
                  className="absolute right-0 bottom-0 flex size-3 items-center justify-center rounded-full bg-emerald-400 ring-2 ring-white"
                >
                  <span className="size-1.5 animate-ping rounded-full bg-emerald-100 opacity-80" />
                </span>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* Compact Interactive Mini Chat Panel */
        <div className="min-w-0 space-y-1.5">
          <div
            className={cn(
              "flex w-full min-w-0 flex-col overflow-hidden rounded-xl border shadow-xs transition-colors",
              tone.shell,
            )}
          >
            {/* Branded Mini Header */}
            <div
              className="flex min-w-0 items-center justify-between gap-2 px-3 py-2 text-white"
              style={{ backgroundColor: config.design.accentColor }}
            >
              <div className="flex min-w-0 items-center gap-2">
                <div className="relative shrink-0">
                  <AnimatedBotAvatar
                    character={config.design.avatarCharacter}
                    mood={effectiveMood}
                    accentColor={config.design.accentColor}
                    animate={config.design.animateAvatar}
                    avatarUrl={config.avatarUrl}
                    size={30}
                  />
                  {config.design.showOnlineDot && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 bottom-0 size-2 rounded-full bg-emerald-400 ring-1 ring-white"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-semibold leading-tight text-white">
                    {brandTitle}
                  </p>
                  <p className="truncate text-[9.5px] text-white/85">
                    {isSending ? "Typing..." : subtitle}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {config.leadCaptureEnabled && !hasLeadCaptured && (
                  <button
                    type="button"
                    onClick={() => setLeadFormOpen((v) => !v)}
                    title="Leave contact info"
                    aria-label="Leave contact info"
                    className="flex size-6 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                  >
                    <UserPlus className="size-3" />
                  </button>
                )}
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={onResetTestChat}
                    title="Reset test chat"
                    aria-label="Reset test chat"
                    className="flex size-6 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                  >
                    <RotateCcw className="size-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Messages Feed */}
            <div
              ref={feedRef}
              className={cn(
                "flex max-h-[210px] min-h-[120px] flex-col gap-2 overflow-y-auto px-2.5 py-2.5",
                tone.feed,
              )}
            >
              <div
                className={cn(
                  "max-w-[92%] rounded-xl rounded-tl-xs px-2.5 py-1.5 text-[11px] leading-snug",
                  tone.botBubble,
                )}
              >
                <p className="whitespace-pre-wrap break-words">
                  {config.welcomeMessage || "Hi! How can I help you today?"}
                </p>
              </div>

              {messages.length === 0 && starterPrompts.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={isSending}
                      onClick={() => void onSendMessage(prompt)}
                      className={cn(
                        "max-w-full cursor-pointer rounded-full border px-2 py-1 text-left text-[10px] leading-tight font-medium break-words transition-colors disabled:opacity-50",
                        tone.chip,
                      )}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {messages.map((msg) =>
                msg.role === "user" ? (
                  <div
                    key={msg.id}
                    className="ml-auto max-w-[88%] rounded-xl rounded-tr-xs px-2.5 py-1.5 text-[11px] leading-snug text-white shadow-2xs"
                    style={{ backgroundColor: config.design.accentColor }}
                  >
                    <p className="whitespace-pre-wrap break-words">
                      {msg.content}
                    </p>
                  </div>
                ) : (
                  <div
                    key={msg.id}
                    className={cn(
                      "max-w-[92%] rounded-xl rounded-tl-xs px-2.5 py-1.5 text-[11px] leading-snug",
                      tone.botBubble,
                    )}
                  >
                    <p className="whitespace-pre-wrap break-words">
                      {msg.content}
                    </p>
                  </div>
                ),
              )}

              {isSending && (
                <div
                  className={cn(
                    "inline-flex w-fit items-center gap-1 rounded-xl rounded-tl-xs px-2.5 py-2",
                    tone.botBubble,
                  )}
                >
                  <span className="size-1 animate-bounce rounded-full bg-current opacity-60 [animation-delay:-0.25s]" />
                  <span className="size-1 animate-bounce rounded-full bg-current opacity-60 [animation-delay:-0.12s]" />
                  <span className="size-1 animate-bounce rounded-full bg-current opacity-60" />
                </div>
              )}

              {/* Compact Single-Column Lead Capture Form */}
              {leadFormOpen && !hasLeadCaptured && (
                <div
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleSubmitLead();
                    }
                  }}
                  className={cn(
                    "space-y-1.5 rounded-lg border p-2 shadow-2xs",
                    tone.leadBox,
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-[10.5px] font-semibold">
                      Leave your details
                    </p>
                    <button
                      type="button"
                      onClick={() => setLeadFormOpen(false)}
                      aria-label="Close contact form"
                      className={cn("cursor-pointer p-0.5", tone.muted)}
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="Your name *"
                    className={cn(
                      "h-7 w-full min-w-0 rounded-md border px-2 text-[11px] outline-none",
                      tone.border,
                      tone.inputBg,
                      tone.inputText,
                    )}
                  />
                  <input
                    type="email"
                    value={leadEmail}
                    onChange={(e) => setLeadEmail(e.target.value)}
                    placeholder="Email address"
                    className={cn(
                      "h-7 w-full min-w-0 rounded-md border px-2 text-[11px] outline-none",
                      tone.border,
                      tone.inputBg,
                      tone.inputText,
                    )}
                  />
                  <input
                    type="tel"
                    value={leadPhone}
                    onChange={(e) => setLeadPhone(e.target.value)}
                    placeholder="WhatsApp number"
                    className={cn(
                      "h-7 w-full min-w-0 rounded-md border px-2 text-[11px] outline-none",
                      tone.border,
                      tone.inputBg,
                      tone.inputText,
                    )}
                  />
                  {leadError && (
                    <p className="text-[10px] text-rose-500">{leadError}</p>
                  )}
                  <button
                    type="button"
                    disabled={leadSubmitting}
                    onClick={() => void handleSubmitLead()}
                    className="flex h-7 w-full cursor-pointer items-center justify-center gap-1 rounded-md text-[10.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                    style={{ backgroundColor: config.design.accentColor }}
                  >
                    {leadSubmitting ? (
                      <Spinner className="size-3 text-white" />
                    ) : null}
                    <span>Send Details</span>
                  </button>
                </div>
              )}

              {hasLeadCaptured && (
                <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/50 px-2 py-1.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-3 shrink-0" />
                  <span>Details saved to CRM!</span>
                </div>
              )}
            </div>

            {/* Optional Lead Trigger & WhatsApp Handoff */}
            {((config.leadCaptureEnabled &&
              !hasLeadCaptured &&
              !leadFormOpen &&
              messages.length >= 1) ||
              handoffDigits) && (
              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-1.5 border-t px-2.5 py-1.5 text-[10px]",
                  tone.border,
                  tone.inputBg,
                )}
              >
                {config.leadCaptureEnabled &&
                !hasLeadCaptured &&
                !leadFormOpen ? (
                  <button
                    type="button"
                    onClick={() => setLeadFormOpen(true)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1 font-medium hover:underline",
                      tone.muted,
                    )}
                  >
                    <UserPlus className="size-2.5 shrink-0" />
                    <span>Leave contact</span>
                  </button>
                ) : (
                  <span />
                )}

                {handoffDigits && (
                  <a
                    href={`https://wa.me/${handoffDigits}?text=${encodeURIComponent(
                      `Hi ${brandTitle}, I was chatting on your website and would like to speak with a specialist.`,
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    <WhatsAppLogoSvg className="size-2.5 shrink-0" />
                    <span>WhatsApp</span>
                    <ExternalLink className="size-2.5 shrink-0" />
                  </a>
                )}
              </div>
            )}

            {/* Mini Input Composer */}
            <div
              className={cn(
                "flex min-w-0 items-center gap-1.5 border-t px-2 py-2",
                tone.border,
                tone.inputBg,
              )}
            >
              <input
                type="text"
                value={chatDraft}
                maxLength={800}
                onChange={(e) => setChatDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Ask a question..."
                aria-label="Test chat message"
                className={cn(
                  "h-7.5 min-w-0 flex-1 rounded-full border px-2.5 text-[11px] outline-none",
                  tone.border,
                  tone.inputBg,
                  tone.inputText,
                )}
              />
              <button
                type="button"
                disabled={!chatDraft.trim() || isSending}
                onClick={() => void handleSend()}
                aria-label="Send test message"
                className="flex size-7.5 shrink-0 cursor-pointer items-center justify-center rounded-full text-white shadow-2xs transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                style={{ backgroundColor: config.design.accentColor }}
              >
                <Send className="size-3.5 -translate-x-px translate-y-px" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onPreviewModeChange("bubble")}
            className="inline-flex cursor-pointer items-center gap-1 px-1 text-[10.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Minimize2 className="size-2.5" />
            <span>Collapse to bubble</span>
          </button>
        </div>
      )}

      {replyModeNote && (
        <p className="px-1 text-[10px] leading-snug text-muted-foreground/80">
          {replyModeNote}
        </p>
      )}

      {/* Full-Size Interactive Expand Modal */}
      <Dialog open={expandedOpen} onOpenChange={setExpandedOpen}>
        <DialogContent className="flex h-[88vh] w-[95vw] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
          <DialogHeader className="shrink-0 border-b border-border/70 px-4 py-3 pr-10 text-left">
            <DialogTitle className="truncate text-sm font-semibold">
              {config.name || "AI Chatbot Preview"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Preview light or dark site backdrops, drag the avatar corner, edit
              text directly, or test live AI replies.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            <ChatbotStudioStage
              config={config}
              viewport={viewport}
              onViewportChange={onViewportChange}
              widgetOpen={expandedWidgetOpen}
              onWidgetOpenChange={setExpandedWidgetOpen}
              messages={messages}
              isSending={isSending}
              hasLeadCaptured={hasLeadCaptured}
              onSendMessage={onSendMessage}
              onCaptureLead={onCaptureLead}
              onResetTestChat={onResetTestChat}
              onUpdateConfig={onUpdateConfig}
              replyModeNote={replyModeNote}
            />
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
