import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Send,
  UserPlus,
  X,
} from "lucide-react";
import {
  AnimatedBotAvatar,
  type BotAvatarCharacter,
  type BotAvatarMood,
} from "@/components/animated-bot-avatar.tsx";
import { WhatsAppLogoSvg } from "@/components/rotator-widget-card.tsx";
import { CanvaInlineText } from "@/components/canva-inline-editable.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";

export type ChatbotSurfaceTone = "light" | "warm" | "dark";
export type ChatbotPosition = "bottom_right" | "bottom_left";

export type ChatbotWidgetConfig = {
  name: string;
  slug?: string;
  agentName: string;
  welcomeMessage: string;
  proactiveGreeting?: string;
  proactiveDelaySeconds?: number;
  starterPrompts?: string[];
  leadCaptureEnabled: boolean;
  whatsappHandoffPhone?: string;
  avatarUrl?: string | null;
  design: {
    avatarCharacter: BotAvatarCharacter;
    avatarStorageId?: string;
    animateAvatar: boolean;
    brandName?: string;
    subtitle?: string;
    accentColor: string;
    surfaceTone: ChatbotSurfaceTone;
    position: ChatbotPosition;
    launcherLabel?: string;
    showOnlineDot: boolean;
  };
};

export type ChatbotMessageItem = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
};

const TONE_MAP: Record<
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
  },
  warm: {
    shell: "bg-[#FAF6F0] text-stone-900 border-stone-200/90",
    feed: "bg-[#F5EFE6]",
    botBubble: "bg-[#FFFDF9] text-stone-900 border border-stone-200/80 shadow-2xs",
    chip: "border-stone-200 bg-[#FFFDF9] text-stone-800 hover:bg-stone-100",
    inputBg: "bg-[#FAF6F0]",
    inputText: "text-stone-900 placeholder:text-stone-400",
    muted: "text-stone-600",
    border: "border-stone-200/80",
    leadBox: "bg-[#FFFDF9] border-stone-200 text-stone-900",
  },
  dark: {
    shell: "bg-slate-950 text-slate-50 border-slate-800",
    feed: "bg-slate-900/90",
    botBubble: "bg-slate-800 text-slate-100 border border-slate-700/80 shadow-2xs",
    chip: "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700",
    inputBg: "bg-slate-950",
    inputText: "text-slate-100 placeholder:text-slate-500",
    muted: "text-slate-400",
    border: "border-slate-800",
    leadBox: "bg-slate-900 border-slate-700 text-slate-100",
  },
};

export function ChatbotWidgetCard({
  config,
  mode,
  open = true,
  onOpenChange,
  showProactiveTeaser = true,
  onDismissTeaser,
  moodOverride,
  messages,
  isSending = false,
  errorMsg,
  onSendMessage,
  hasLeadCaptured = false,
  isSubmittingLead = false,
  onCaptureLead,
  directEdit = false,
  selectedPart = null,
  onSelectPart,
  onUpdateConfig,
  onLauncherDragStateChange,
  className,
}: {
  config: ChatbotWidgetConfig;
  mode: "floating" | "inline";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  showProactiveTeaser?: boolean;
  onDismissTeaser?: () => void;
  moodOverride?: BotAvatarMood | null;
  messages: ChatbotMessageItem[];
  isSending?: boolean;
  errorMsg?: string | null;
  onSendMessage?: (text: string) => void | Promise<void>;
  hasLeadCaptured?: boolean;
  isSubmittingLead?: boolean;
  onCaptureLead?: (lead: {
    name: string;
    email?: string;
    phone?: string;
  }) => Promise<boolean> | boolean | void;
  directEdit?: boolean;
  selectedPart?: string | null;
  onSelectPart?: (part: string | null) => void;
  onUpdateConfig?: (patch: {
    welcomeMessage?: string;
    proactiveGreeting?: string;
    starterPrompts?: string[];
    design?: Partial<ChatbotWidgetConfig["design"]>;
  }) => void;
  onLauncherDragStateChange?: (dragging: boolean) => void;
  className?: string;
}) {
  const [launcherHover, setLauncherHover] = useState(false);
  const [draft, setDraft] = useState("");
  const [leadFormOpen, setLeadFormOpen] = useState(false);
  const [leadName, setLeadName] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadError, setLeadError] = useState<string | null>(null);
  const [happyBurst, setHappyBurst] = useState(false);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(messages.length);

  const tone = TONE_MAP[config.design.surfaceTone] ?? TONE_MAP.light;
  const brandTitle = config.design.brandName?.trim() || config.name || "AI Concierge";
  const subtitle =
    config.design.subtitle?.trim() || `Powered by ${config.agentName || "AI"}`;
  const isLeft = config.design.position === "bottom_left";
  const handoffDigits = config.whatsappHandoffPhone?.replace(/\D/g, "") ?? "";

  useEffect(() => {
    const el = feedRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, isSending, leadFormOpen]);

  // Briefly trigger "happy" avatar smile whenever an assistant reply lands
  useEffect(() => {
    const prev = prevMsgCountRef.current;
    prevMsgCountRef.current = messages.length;
    if (messages.length > prev) {
      const last = messages[messages.length - 1];
      if (last?.role === "assistant") {
        const startTimer = window.setTimeout(() => setHappyBurst(true), 0);
        const endTimer = window.setTimeout(() => setHappyBurst(false), 2400);
        return () => {
          window.clearTimeout(startTimer);
          window.clearTimeout(endTimer);
        };
      }
    }
  }, [messages]);

  const effectiveMood: BotAvatarMood =
    moodOverride ??
    (isSending
      ? "thinking"
      : happyBurst || hasLeadCaptured
        ? "happy"
        : launcherHover
          ? "greeting"
          : "idle");

  const handleSubmitChat = async () => {
    const cleaned = draft.trim();
    if (!cleaned || isSending || !onSendMessage) return;
    setDraft("");
    await onSendMessage(cleaned);
  };

  const handleSubmitLead = async () => {
    setLeadError(null);
    if (!leadName.trim()) {
      setLeadError("Please enter your name.");
      return;
    }
    if (!leadEmail.trim() && !leadPhone.trim()) {
      setLeadError("Please enter an email address or WhatsApp number.");
      return;
    }
    if (!onCaptureLead) return;
    const ok = await onCaptureLead({
      name: leadName.trim(),
      email: leadEmail.trim() || undefined,
      phone: leadPhone.trim() || undefined,
    });
    if (ok !== false) {
      setLeadFormOpen(false);
      setHappyBurst(true);
      window.setTimeout(() => setHappyBurst(false), 2600);
    }
  };

  if (mode === "floating" && !open) {
    const showTeaser =
      showProactiveTeaser && Boolean(config.proactiveGreeting?.trim());

    return (
      <div
        className={cn(
          "flex items-end gap-2.5",
          isLeft ? "flex-row-reverse" : "flex-row",
          className,
        )}
      >
        {showTeaser && (
          <div
            className={cn(
              "group relative max-w-[210px] rounded-2xl border px-3.5 py-2 text-xs font-medium shadow-lg transition-all",
              isLeft ? "rounded-bl-xs" : "rounded-br-xs",
              tone.shell,
            )}
          >
            {onDismissTeaser && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismissTeaser();
                }}
                aria-label="Dismiss greeting"
                className={cn(
                  "absolute -top-2 -right-2 flex size-5 cursor-pointer items-center justify-center rounded-full border shadow-xs transition-transform hover:scale-105",
                  tone.shell,
                )}
              >
                <X className="size-3" />
              </button>
            )}
            {directEdit ? (
              <CanvaInlineText
                enabled
                selected={selectedPart === "proactiveGreeting"}
                label="Proactive Greeting"
                value={config.proactiveGreeting ?? ""}
                onSelect={() => onSelectPart?.("proactiveGreeting")}
                onCommit={(val) =>
                  onUpdateConfig?.({ proactiveGreeting: val.trim() })
                }
              >
                <div className="w-full text-left leading-snug">
                  {config.proactiveGreeting}
                </div>
              </CanvaInlineText>
            ) : (
              <button
                type="button"
                onClick={() => onOpenChange?.(true)}
                className="w-full cursor-pointer text-left leading-snug"
              >
                {config.proactiveGreeting}
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          draggable={directEdit}
          onDragStart={() => {
            if (directEdit) {
              onSelectPart?.("avatar");
              onLauncherDragStateChange?.(true);
            }
          }}
          onDragEnd={() => {
            if (directEdit) {
              onLauncherDragStateChange?.(false);
            }
          }}
          onClick={() => {
            if (directEdit) onSelectPart?.("avatar");
            onOpenChange?.(true);
          }}
          onMouseEnter={() => setLauncherHover(true)}
          onMouseLeave={() => setLauncherHover(false)}
          onFocus={() => setLauncherHover(true)}
          onBlur={() => setLauncherHover(false)}
          aria-label={`Open ${brandTitle} AI chat`}
          title={
            directEdit
              ? "Drag avatar to snap corner, or click to open chat"
              : `Open ${brandTitle} AI chat`
          }
          className={cn(
            "group relative flex size-[60px] shrink-0 cursor-pointer items-center justify-center rounded-full ring-2 ring-white/90 shadow-xl transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
            directEdit && "cursor-grab active:cursor-grabbing",
            directEdit && selectedPart === "avatar" && "ring-blue-600 ring-offset-2",
          )}
          style={{ backgroundColor: config.design.accentColor }}
        >
          <AnimatedBotAvatar
            character={config.design.avatarCharacter}
            mood={moodOverride ?? (launcherHover || showTeaser ? "greeting" : "idle")}
            accentColor={config.design.accentColor}
            animate={config.design.animateAvatar}
            avatarUrl={config.avatarUrl}
            size={52}
          />
          {config.design.showOnlineDot && (
            <span
              aria-hidden="true"
              className="absolute right-0.5 bottom-0.5 flex size-3.5 items-center justify-center rounded-full bg-emerald-400 ring-2 ring-white"
            >
              <span className="size-2 animate-ping rounded-full bg-emerald-200 opacity-75" />
            </span>
          )}
        </button>
      </div>
    );
  }

  const starterPrompts = (config.starterPrompts ?? []).filter(Boolean).slice(0, 4);

  return (
    <div
      className={cn(
        "flex w-full flex-col overflow-hidden rounded-2xl border transition-colors",
        mode === "floating" ? "max-w-[356px] shadow-2xl" : "max-w-[430px] shadow-lg",
        tone.shell,
        className,
      )}
    >
      {/* Branded Header with Living Animated Avatar */}
      <div
        className="flex items-center justify-between gap-2.5 px-4 py-3 text-white"
        style={{ backgroundColor: config.design.accentColor }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            role={directEdit ? "button" : undefined}
            tabIndex={directEdit ? 0 : undefined}
            title={directEdit ? "Click to choose animated avatar" : undefined}
            onClick={(e) => {
              if (!directEdit) return;
              e.stopPropagation();
              onSelectPart?.("avatar");
            }}
            onKeyDown={(e) => {
              if (directEdit && e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                onSelectPart?.("avatar");
              }
            }}
            className={cn(
              "relative shrink-0 rounded-full transition-all",
              directEdit && "cursor-pointer hover:ring-2 hover:ring-blue-500",
              directEdit && selectedPart === "avatar" && "ring-2 ring-blue-600 ring-offset-1 ring-offset-black/20",
            )}
          >
            <AnimatedBotAvatar
              character={config.design.avatarCharacter}
              mood={effectiveMood}
              accentColor={config.design.accentColor}
              animate={config.design.animateAvatar}
              avatarUrl={config.avatarUrl}
              size={42}
            />
            {config.design.showOnlineDot && (
              <span
                aria-hidden="true"
                className="absolute right-0 bottom-0 size-2.5 rounded-full bg-emerald-400 ring-2 ring-white"
              />
            )}
          </div>
          <div className="min-w-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]">
            <CanvaInlineText
              enabled={directEdit}
              selected={selectedPart === "brandName"}
              label="Brand Name"
              value={brandTitle}
              onSelect={() => onSelectPart?.("brandName")}
              onCommit={(val) =>
                onUpdateConfig?.({ design: { brandName: val.trim() || "AI Concierge" } })
              }
            >
              <p className="truncate text-sm font-semibold leading-tight text-white">
                {brandTitle}
              </p>
            </CanvaInlineText>
            <CanvaInlineText
              enabled={directEdit}
              selected={selectedPart === "subtitle"}
              label="Subtitle"
              value={subtitle}
              onSelect={() => onSelectPart?.("subtitle")}
              onCommit={(val) =>
                onUpdateConfig?.({ design: { subtitle: val.trim() } })
              }
            >
              <p className="mt-0.5 truncate text-[11px] font-medium text-white/90">
                {isSending ? "Typing a reply..." : subtitle}
              </p>
            </CanvaInlineText>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {config.leadCaptureEnabled && !hasLeadCaptured && (
            <button
              type="button"
              onClick={() => setLeadFormOpen((v) => !v)}
              title="Leave your contact details"
              aria-label="Leave your contact details"
              className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
            >
              <UserPlus className="size-4" />
            </button>
          )}
          {mode === "floating" && onOpenChange && (
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close chatbot"
              className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Messages Feed */}
      <div
        ref={feedRef}
        className={cn(
          "flex max-h-[300px] min-h-[200px] flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 py-3.5",
          tone.feed,
        )}
      >
        {/* Welcome Message */}
        <CanvaInlineText
          enabled={directEdit}
          selected={selectedPart === "welcomeMessage"}
          label="Welcome Message"
          value={config.welcomeMessage}
          multiline
          onSelect={() => onSelectPart?.("welcomeMessage")}
          onCommit={(val) =>
            onUpdateConfig?.({
              welcomeMessage: val.trim() || "Hi! How can I help you today?",
            })
          }
          className="max-w-[88%]"
        >
          <div
            className={cn(
              "rounded-2xl rounded-tl-xs px-3.5 py-2.5 text-xs leading-relaxed",
              tone.botBubble,
            )}
          >
            <p className="whitespace-pre-wrap break-words">{config.welcomeMessage}</p>
          </div>
        </CanvaInlineText>

        {/* Starter Question Chips (before visitor sends first message) */}
        {messages.length === 0 && starterPrompts.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {starterPrompts.map((prompt, idx) =>
              directEdit ? (
                <CanvaInlineText
                  key={`${prompt}-${idx}`}
                  enabled
                  selected={selectedPart === `starter_${idx}`}
                  label={`Quick Prompt ${idx + 1}`}
                  value={prompt}
                  onSelect={() => onSelectPart?.(`starter_${idx}`)}
                  onCommit={(val) => {
                    const next = [...(config.starterPrompts ?? [])];
                    next[idx] = val.trim();
                    onUpdateConfig?.({
                      starterPrompts: next.filter(Boolean),
                    });
                  }}
                >
                  <div
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-left text-[11px] font-medium transition-colors",
                      tone.chip,
                    )}
                  >
                    {prompt}
                  </div>
                </CanvaInlineText>
              ) : (
                <button
                  key={prompt}
                  type="button"
                  disabled={isSending}
                  onClick={() => void onSendMessage?.(prompt)}
                  className={cn(
                    "cursor-pointer rounded-full border px-3 py-1.5 text-left text-[11px] font-medium transition-colors disabled:opacity-50",
                    tone.chip,
                  )}
                >
                  {prompt}
                </button>
              ),
            )}
          </div>
        )}

        {/* Conversation History */}
        {messages.map((msg) =>
          msg.role === "user" ? (
            <div
              key={msg.id}
              className="ml-auto max-w-[84%] rounded-2xl rounded-tr-xs px-3.5 py-2 text-xs leading-relaxed text-white shadow-xs"
              style={{ backgroundColor: config.design.accentColor }}
            >
              <p className="whitespace-pre-wrap break-words drop-shadow-[0_1px_1px_rgba(0,0,0,0.12)]">
                {msg.content}
              </p>
            </div>
          ) : (
            <div
              key={msg.id}
              className={cn(
                "max-w-[88%] rounded-2xl rounded-tl-xs px-3.5 py-2.5 text-xs leading-relaxed",
                tone.botBubble,
              )}
            >
              <p className="whitespace-pre-wrap break-words">{msg.content}</p>
            </div>
          ),
        )}

        {/* AI Thinking Typing Dots */}
        {isSending && (
          <div
            className={cn(
              "inline-flex w-fit items-center gap-1 rounded-2xl rounded-tl-xs px-3.5 py-2.5",
              tone.botBubble,
            )}
          >
            <span className="size-1.5 animate-bounce rounded-full bg-current opacity-60 [animation-delay:-0.25s]" />
            <span className="size-1.5 animate-bounce rounded-full bg-current opacity-60 [animation-delay:-0.12s]" />
            <span className="size-1.5 animate-bounce rounded-full bg-current opacity-60" />
          </div>
        )}

        {/* Optional Inline Friendly Lead Capture Card */}
        {leadFormOpen && !hasLeadCaptured && (
          <div
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleSubmitLead();
              }
            }}
            className={cn("space-y-2 rounded-xl border p-3 shadow-xs", tone.leadBox)}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold">Want a follow-up from our team?</p>
              <button
                type="button"
                onClick={() => setLeadFormOpen(false)}
                className={cn("cursor-pointer p-0.5", tone.muted)}
                aria-label="Close contact form"
              >
                <X className="size-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={leadName}
              onChange={(e) => setLeadName(e.target.value)}
              placeholder="Your name *"
              className={cn(
                "h-8 w-full rounded-lg border px-2.5 text-xs outline-none focus:ring-1",
                tone.border,
                tone.inputBg,
                tone.inputText,
              )}
            />
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <input
                type="email"
                value={leadEmail}
                onChange={(e) => setLeadEmail(e.target.value)}
                placeholder="Email address"
                className={cn(
                  "h-8 w-full rounded-lg border px-2.5 text-xs outline-none focus:ring-1",
                  tone.border,
                  tone.inputBg,
                  tone.inputText,
                )}
              />
              <input
                type="tel"
                value={leadPhone}
                onChange={(e) => setLeadPhone(e.target.value)}
                placeholder="WhatsApp #"
                className={cn(
                  "h-8 w-full rounded-lg border px-2.5 text-xs outline-none focus:ring-1",
                  tone.border,
                  tone.inputBg,
                  tone.inputText,
                )}
              />
            </div>
            {leadError && (
              <p className="text-[11px] text-rose-500">{leadError}</p>
            )}
            <button
              type="button"
              disabled={isSubmittingLead}
              onClick={() => void handleSubmitLead()}
              className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
              style={{ backgroundColor: config.design.accentColor }}
            >
              {isSubmittingLead ? (
                <Spinner className="size-3.5 text-white" />
              ) : null}
              <span>Send Contact Details</span>
            </button>
          </div>
        )}

        {hasLeadCaptured && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/60 bg-transparent px-3 py-2 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-3.5 shrink-0" />
            <span>Details saved — our team will follow up shortly!</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Optional Leave Contact Pill + WhatsApp Human Handoff Bar */}
      {(config.leadCaptureEnabled && !hasLeadCaptured && !leadFormOpen && messages.length >= 1) ||
      handoffDigits ? (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 border-t px-3.5 py-1.5 text-[11px]",
            tone.border,
            tone.inputBg,
          )}
        >
          {config.leadCaptureEnabled && !hasLeadCaptured && !leadFormOpen ? (
            <button
              type="button"
              onClick={() => setLeadFormOpen(true)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 font-medium hover:underline",
                tone.muted,
              )}
            >
              <UserPlus className="size-3" />
              <span>Leave contact info</span>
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
              className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              <WhatsAppLogoSvg className="size-3 shrink-0" />
              <span>Chat on WhatsApp</span>
              <ExternalLink className="size-2.5 shrink-0" />
            </a>
          )}
        </div>
      ) : null}

      {/* Message Input Composer */}
      <div
        className={cn(
          "flex items-center gap-2 border-t px-3 py-2.5",
          tone.border,
          tone.inputBg,
        )}
      >
        <input
          type="text"
          value={draft}
          maxLength={800}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleSubmitChat();
            }
          }}
          placeholder="Ask a question..."
          className={cn(
            "h-9 min-w-0 flex-1 rounded-full border px-3.5 text-xs outline-none focus:ring-1",
            tone.border,
            tone.inputBg,
            tone.inputText,
          )}
        />
        <button
          type="button"
          disabled={!draft.trim() || isSending}
          onClick={() => void handleSubmitChat()}
          aria-label="Send message"
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-white shadow-xs transition-all hover:opacity-95 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
          style={{ backgroundColor: config.design.accentColor }}
        >
          <Send className="size-4 -translate-x-px translate-y-px" />
        </button>
      </div>
    </div>
  );
}
