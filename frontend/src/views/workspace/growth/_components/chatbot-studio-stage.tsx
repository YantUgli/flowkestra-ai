/* eslint-disable react-refresh/only-export-components */
import { useState } from "react";
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Maximize2,
  Minimize2,
  Monitor,
  Moon,
  MousePointerClick,
  Play,
  RotateCcw,
  Smartphone,
  Smile,
  Sun,
} from "lucide-react";
import {
  BOT_AVATAR_CHARACTERS,
  type BotAvatarCharacter,
  type BotAvatarMood,
} from "@/components/animated-bot-avatar.tsx";
import {
  ChatbotWidgetCard,
  type ChatbotMessageItem,
  type ChatbotPosition,
  type ChatbotSurfaceTone,
  type ChatbotWidgetConfig,
} from "@/components/chatbot-widget-card.tsx";
import { CanvaCornerDropZones } from "@/components/canva-inline-editable.tsx";
import {
  ROTATOR_ACCENT_SWATCHES,
  ROTATOR_SURFACE_TONES,
} from "@/components/rotator-widget-card.tsx";
import {
  STUDIO_ACTIVE_BTN,
  STUDIO_GREEN_OUTLINE,
  STUDIO_ORANGE_OUTLINE,
} from "@/components/studio-ui.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";

export type ChatbotThemePreset = {
  id: string;
  label: string;
  subtitle: string;
  accentColor: string;
  surfaceTone: ChatbotSurfaceTone;
  avatarCharacter: Exclude<BotAvatarCharacter, "upload">;
  subtitleText: string;
};

export const CHATBOT_VISUAL_THEMES: ChatbotThemePreset[] = [
  {
    id: "emerald_concierge",
    label: "Emerald Concierge",
    subtitle: "Crisp Light · Nova",
    accentColor: "#16a34a",
    surfaceTone: "light",
    avatarCharacter: "nova",
    subtitleText: "Replies instantly with AI",
  },
  {
    id: "ocean_modern",
    label: "Ocean Modern",
    subtitle: "Bright Blue · Pulse",
    accentColor: "#0ea5e9",
    surfaceTone: "light",
    avatarCharacter: "pulse",
    subtitleText: "24/7 AI Concierge",
  },
  {
    id: "midnight_ai",
    label: "Midnight AI",
    subtitle: "Sleek Dark · Pixel",
    accentColor: "#6366f1",
    surfaceTone: "dark",
    avatarCharacter: "pixel",
    subtitleText: "Smart Website Assistant",
  },
  {
    id: "warm_boutique",
    label: "Warm Boutique",
    subtitle: "Cream Hospitality · Aria",
    accentColor: "#0d9488",
    surfaceTone: "warm",
    avatarCharacter: "aria",
    subtitleText: "Personal AI Advisor",
  },
];

export function buildChatbotEmbedSnippet({
  origin,
  slug,
  position = "bottom_right",
}: {
  origin: string;
  slug: string;
  position?: ChatbotPosition;
}): string {
  const safeSlug = slug || "ai-assistant";
  const iframeId = `omni-ai-chatbot-${safeSlug}`;
  const src = `${origin}/chat/${safeSlug}?embed=1`;
  const cornerCss = position === "bottom_left" ? "left:20px" : "right:20px";
  return `<iframe\n  id="${iframeId}"\n  src="${src}"\n  title="AI Chat Assistant"\n  style="position:fixed;${cornerCss};bottom:20px;width:88px;height:88px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);border:0;z-index:999999;background:transparent;pointer-events:auto;"\n></iframe>\n<script>\n  (function () {\n    var f = document.getElementById("${iframeId}");\n    if (f && window.location.search) {\n      var p = new URLSearchParams(window.location.search);\n      var u = new URL(f.src);\n      ["utm_source", "utm_medium", "utm_campaign", "fbclid", "gclid"].forEach(function (k) {\n        var v = p.get(k);\n        if (v) u.searchParams.set(k, v);\n      });\n      f.src = u.toString();\n    }\n    window.addEventListener("message", function (e) {\n      if (!e.data || e.data.type !== "omni-chatbot-toggle" || e.data.slug !== "${safeSlug}") return;\n      var el = document.getElementById("${iframeId}");\n      if (!el) return;\n      if (e.data.width) el.style.width = e.data.width + "px";\n      if (e.data.height) el.style.height = e.data.height + "px";\n    });\n  })();\n</script>`;
}

export type ChatbotStagePatch = {
  welcomeMessage?: string;
  proactiveGreeting?: string;
  starterPrompts?: string[];
  design?: Partial<ChatbotWidgetConfig["design"]>;
};

export function ChatbotStudioStage({
  config,
  viewport,
  onViewportChange,
  widgetOpen,
  onWidgetOpenChange,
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
  viewport: "desktop" | "mobile";
  onViewportChange: (v: "desktop" | "mobile") => void;
  widgetOpen: boolean;
  onWidgetOpenChange: (open: boolean) => void;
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
  const [siteBackdrop, setSiteBackdrop] = useState<"light" | "dark">("light");
  const [moodOverride, setMoodOverride] = useState<BotAvatarMood | null>(null);
  const [teaserDismissed, setTeaserDismissed] = useState(false);
  const [editDirectly, setEditDirectly] = useState(Boolean(onUpdateConfig));
  const [selectedPart, setSelectedPart] = useState<string | null>(null);
  const [draggingLauncher, setDraggingLauncher] = useState(false);
  const directEdit = Boolean(onUpdateConfig) && editDirectly;

  const isLeft = config.design.position === "bottom_left";

  return (
    <div className="min-w-0 space-y-2.5">
      {/* Compact Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="inline-flex items-center rounded-lg border bg-background p-0.5"
            role="group"
            aria-label="Website backdrop theme"
          >
            <button
              type="button"
              onClick={() => setSiteBackdrop("light")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                siteBackdrop === "light"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Sun className="size-3" />
              <span>Light Site</span>
            </button>
            <button
              type="button"
              onClick={() => setSiteBackdrop("dark")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                siteBackdrop === "dark"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Moon className="size-3" />
              <span>Dark Site</span>
            </button>
          </div>

          <div
            className="inline-flex items-center rounded-lg border bg-background p-0.5"
            role="group"
            aria-label="Preview viewport"
          >
            <button
              type="button"
              onClick={() => onViewportChange("desktop")}
              aria-label="Desktop preview"
              className={cn(
                "cursor-pointer rounded-md p-1.5 transition-colors",
                viewport === "desktop"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Monitor className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onViewportChange("mobile")}
              aria-label="Mobile preview"
              className={cn(
                "cursor-pointer rounded-md p-1.5 transition-colors",
                viewport === "mobile"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Smartphone className="size-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onUpdateConfig && (
            <div
              className="inline-flex items-center rounded-lg border bg-background p-0.5"
              role="group"
              aria-label="Chatbot canvas interaction mode"
            >
              <button
                type="button"
                onClick={() => setEditDirectly(true)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                  editDirectly
                    ? STUDIO_ACTIVE_BTN
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <MousePointerClick className="size-3" />
                <span>Edit Directly</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditDirectly(false);
                  setSelectedPart(null);
                  setDraggingLauncher(false);
                }}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                  !editDirectly
                    ? STUDIO_ACTIVE_BTN
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Play className="size-3" />
                <span>Test Live</span>
              </button>
            </div>
          )}

          <div
            className="inline-flex items-center rounded-lg border bg-background p-0.5"
            role="group"
            aria-label="Widget preview state"
          >
            <button
              type="button"
              onClick={() => onWidgetOpenChange(true)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                widgetOpen
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Maximize2 className="size-3" />
              <span>Open Chat</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTeaserDismissed(false);
                onWidgetOpenChange(false);
              }}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                !widgetOpen
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Minimize2 className="size-3" />
              <span>Avatar</span>
            </button>
          </div>

          {messages.length > 0 && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="size-7 cursor-pointer"
              title="Reset test conversation"
              aria-label="Reset test conversation"
              onClick={onResetTestChat}
            >
              <RotateCcw className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Floating Canva Formatting Bar (Edit Directly mode) */}
      {directEdit && onUpdateConfig && (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-500/35 bg-card/95 px-2.5 py-2 shadow-sm">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {/* Accent Color Swatches */}
            <div className="flex items-center gap-1 pr-1.5 border-r border-border/60">
              {ROTATOR_ACCENT_SWATCHES.slice(0, 5).map((hex) => (
                <button
                  key={hex}
                  type="button"
                  title={`Accent ${hex}`}
                  onClick={() => onUpdateConfig({ design: { accentColor: hex } })}
                  className={cn(
                    "size-4 cursor-pointer rounded-full border transition-transform hover:scale-110",
                    config.design.accentColor.toLowerCase() === hex.toLowerCase()
                      ? "border-white ring-2 ring-blue-600"
                      : "border-black/20",
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <label
                title="Custom accent color"
                className="relative flex size-4 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-border bg-gradient-to-tr from-rose-500 via-amber-400 to-sky-500"
              >
                <input
                  type="color"
                  value={config.design.accentColor}
                  onChange={(e) =>
                    onUpdateConfig({ design: { accentColor: e.target.value } })
                  }
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
            </div>

            {/* Surface Tone */}
            <div className="inline-flex items-center rounded-md border bg-background p-0.5">
              {ROTATOR_SURFACE_TONES.map((toneOpt) => (
                <button
                  key={toneOpt.id}
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ design: { surfaceTone: toneOpt.id } })
                  }
                  className={cn(
                    "cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                    config.design.surfaceTone === toneOpt.id
                      ? STUDIO_ACTIVE_BTN
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {toneOpt.label}
                </button>
              ))}
            </div>

            {/* Corner */}
            <div className="inline-flex items-center rounded-md border bg-background p-0.5">
              {(["bottom_left", "bottom_right"] as ChatbotPosition[]).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => onUpdateConfig({ design: { position: pos } })}
                  className={cn(
                    "cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                    config.design.position === pos
                      ? STUDIO_ACTIVE_BTN
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {pos === "bottom_left" ? "Left" : "Right"}
                </button>
              ))}
            </div>

            {/* Animated Avatar Picker */}
            <div
              className={cn(
                "inline-flex flex-wrap items-center gap-0.5 rounded-md border bg-background p-0.5 transition-all",
                selectedPart === "avatar" && "ring-2 ring-blue-600",
              )}
            >
              {BOT_AVATAR_CHARACTERS.map((char) => (
                <button
                  key={char.id}
                  type="button"
                  title={`${char.name} (${char.tagline})`}
                  onClick={() =>
                    onUpdateConfig({ design: { avatarCharacter: char.id } })
                  }
                  className={cn(
                    "cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                    config.design.avatarCharacter === char.id
                      ? STUDIO_ACTIVE_BTN
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {char.name}
                </button>
              ))}
            </div>

            {/* Online Dot Toggle */}
            <button
              type="button"
              onClick={() =>
                onUpdateConfig({
                  design: { showOnlineDot: !config.design.showOnlineDot },
                })
              }
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                config.design.showOnlineDot
                  ? STUDIO_GREEN_OUTLINE
                  : "bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="size-1.5 rounded-full bg-emerald-500" />
              <span>Online</span>
            </button>
          </div>

          <span className="text-[10px] text-muted-foreground">
            {!widgetOpen
              ? "Drag avatar to corner or double-click greeting"
              : "Double-click any text or prompt on canvas to edit"}
          </span>
        </div>
      )}

      {/* Interactive Website Stage Frame */}
      <div
        className={cn(
          "relative mx-auto w-full min-w-0 overflow-hidden rounded-2xl border shadow-md transition-all",
          viewport === "mobile" ? "max-w-[360px] rounded-[26px] border-4 border-zinc-700/80" : "",
          siteBackdrop === "light"
            ? "border-slate-200 bg-slate-50 text-slate-900"
            : "border-slate-800 bg-slate-950 text-slate-100",
        )}
      >
        {/* Browser Chrome */}
        <div
          className={cn(
            "flex items-center justify-between gap-2 border-b px-3 py-2",
            siteBackdrop === "light"
              ? "border-slate-200/80 bg-white/90"
              : "border-slate-800 bg-slate-900/90",
          )}
        >
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-rose-400/80" />
            <span className="size-2 rounded-full bg-amber-400/80" />
            <span className="size-2 rounded-full bg-emerald-400/80" />
          </div>
          <div
            className={cn(
              "max-w-[180px] truncate rounded-full px-3 py-0.5 text-center text-[10px]",
              siteBackdrop === "light"
                ? "bg-slate-100 text-slate-500"
                : "bg-slate-800 text-slate-400",
            )}
          >
            yourwebsite.com
          </div>
          <span className="w-8 text-right text-[9px] uppercase tracking-wider opacity-40">
            Live
          </span>
        </div>

        {/* Website Content + Live Chatbot Widget */}
        <div
          className="relative flex min-h-[440px] flex-col justify-between p-4"
          onClick={() => {
            if (directEdit) setSelectedPart(null);
          }}
        >
          <div className="pointer-events-none select-none space-y-2.5 opacity-45">
            <div className="flex items-center justify-between">
              <div
                className={cn(
                  "h-3 w-20 rounded-full",
                  siteBackdrop === "light" ? "bg-slate-300" : "bg-slate-800",
                )}
              />
              <div className="flex gap-2">
                <div
                  className={cn(
                    "h-2 w-10 rounded-full",
                    siteBackdrop === "light" ? "bg-slate-200" : "bg-slate-800",
                  )}
                />
                <div
                  className={cn(
                    "h-2 w-10 rounded-full",
                    siteBackdrop === "light" ? "bg-slate-200" : "bg-slate-800",
                  )}
                />
              </div>
            </div>
            <div
              className={cn(
                "h-3.5 w-3/4 rounded-md",
                siteBackdrop === "light" ? "bg-slate-300" : "bg-slate-800",
              )}
            />
          </div>

          <div
            className={cn(
              "mt-3 flex w-full min-w-0",
              isLeft ? "justify-start" : "justify-end",
            )}
          >
            <ChatbotWidgetCard
              config={config}
              mode="floating"
              open={widgetOpen}
              onOpenChange={onWidgetOpenChange}
              showProactiveTeaser={!teaserDismissed}
              onDismissTeaser={() => setTeaserDismissed(true)}
              moodOverride={moodOverride}
              messages={messages}
              isSending={isSending}
              hasLeadCaptured={hasLeadCaptured}
              onSendMessage={onSendMessage}
              onCaptureLead={onCaptureLead}
              directEdit={directEdit}
              selectedPart={selectedPart}
              onSelectPart={setSelectedPart}
              onUpdateConfig={onUpdateConfig}
              onLauncherDragStateChange={setDraggingLauncher}
            />
          </div>

          <CanvaCornerDropZones
            activeDrag={directEdit && draggingLauncher}
            currentPosition={config.design.position}
            onDropCorner={(pos) => {
              setDraggingLauncher(false);
              onUpdateConfig?.({ design: { position: pos } });
            }}
          />
        </div>
      </div>

      {/* Live Avatar Mood Tester Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          <Smile className="size-3.5 text-primary" />
          Test Avatar Reaction:
        </span>
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: null, label: "Auto" },
              { id: "idle" as const, label: "Blink" },
              { id: "greeting" as const, label: "Smile" },
              { id: "thinking" as const, label: "Think" },
              { id: "happy" as const, label: "Happy" },
            ] as const
          ).map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setMoodOverride(item.id)}
              className={cn(
                "cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors",
                moodOverride === item.id
                  ? "border-primary bg-primary/10 text-primary"
                  : "bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {replyModeNote && (
        <p className="px-1 text-[11px] text-muted-foreground/80">
          {replyModeNote}
        </p>
      )}
    </div>
  );
}

type InstallPlatform = "html" | "wordpress" | "shopify" | "webflow";

const PLATFORM_GUIDES: Record<
  InstallPlatform,
  { label: string; steps: string }
> = {
  html: {
    label: "HTML / Any Site",
    steps:
      "Paste this snippet right before your closing </body> tag. The widget stays compact until clicked so it never blocks your website.",
  },
  wordpress: {
    label: "WordPress",
    steps:
      "In WordPress Admin, open WPCode / Insert Headers and Footers (or Theme Footer) and paste into the Footer section.",
  },
  shopify: {
    label: "Shopify",
    steps:
      "Go to Online Store -> Themes -> Edit code -> theme.liquid and paste right above the closing </body> tag.",
  },
  webflow: {
    label: "Webflow / Wix",
    steps:
      "In Site Settings -> Custom Code -> Footer Code (or Wix Custom Code -> Body End), paste and republish your site.",
  },
};

export function ChatbotInstallCard({
  publicUrl,
  embedSnippet,
  isSaved,
  isDirty,
  onCopyUrl,
  onCopyEmbed,
}: {
  publicUrl: string;
  embedSnippet: string;
  isSaved: boolean;
  isDirty: boolean;
  onCopyUrl: () => void;
  onCopyEmbed: () => void;
}) {
  const [platform, setPlatform] = useState<InstallPlatform>("html");
  const [copiedCode, setCopiedCode] = useState(false);

  return (
    <div className="min-w-0 space-y-5">
      {/* Direct Shareable AI Chat Page Link */}
      <div className="min-w-0 space-y-2.5 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Direct AI Chat Link</h3>
            <p className="text-xs text-muted-foreground">
              Share this standalone page directly in emails, Instagram bios, or QR codes to let visitors chat with your AI right away.
            </p>
          </div>
          {isSaved && !isDirty ? (
            <Badge
              variant="outline"
              className={cn("text-[11px]", STUDIO_GREEN_OUTLINE)}
            >
              Live &amp; Ready
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className={cn("text-[11px]", STUDIO_ORANGE_OUTLINE)}
            >
              {isSaved ? "Save changes to update" : "Save chatbot first"}
            </Badge>
          )}
        </div>

        <div
          aria-label="Direct AI chat URL"
          className="w-full min-w-0 rounded-lg border border-border/70 bg-muted/40 px-2.5 py-2 font-mono text-[11px] leading-relaxed text-foreground select-all [overflow-wrap:anywhere]"
        >
          {publicUrl}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 min-w-0 flex-1 cursor-pointer gap-1.5 rounded-lg text-xs"
            onClick={onCopyUrl}
          >
            <Copy className="size-3.5" />
            <span>Copy Link</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            asChild={isSaved}
            disabled={!isSaved}
            className="h-8 shrink-0 gap-1.5 rounded-lg px-3 text-xs"
            title={isSaved ? "Open standalone AI chat" : "Save first to test live"}
            aria-label="Test live chatbot"
          >
            {isSaved ? (
              <a href={publicUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" />
                <span>Open</span>
              </a>
            ) : (
              <>
                <ExternalLink className="size-3.5 opacity-40" />
                <span>Open</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Platform Website Embed Snippet */}
      <div className="min-w-0 space-y-3 rounded-xl border bg-card p-4">
        <div>
          <h3 className="text-sm font-semibold">Embed on Your Website</h3>
          <p className="text-xs text-muted-foreground">
            Pick your website builder and paste this floating AI chatbot code.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(PLATFORM_GUIDES) as InstallPlatform[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPlatform(key)}
              className={cn(
                "cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                platform === key
                  ? "border-primary bg-primary/10 text-primary"
                  : "bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              {PLATFORM_GUIDES[key].label}
            </button>
          ))}
        </div>

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {PLATFORM_GUIDES[platform].steps}
        </p>

        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Code2 className="size-3.5 text-primary" />
              Website Embed Code
            </span>
            <Button
              type="button"
              size="sm"
              className="h-7 cursor-pointer gap-1.5 text-xs"
              onClick={() => {
                onCopyEmbed();
                setCopiedCode(true);
                window.setTimeout(() => setCopiedCode(false), 1800);
              }}
            >
              {copiedCode ? (
                <Check className="size-3" />
              ) : (
                <Copy className="size-3" />
              )}
              <span>{copiedCode ? "Copied!" : "Copy Embed Code"}</span>
            </Button>
          </div>
          <pre className="max-h-52 w-full max-w-full whitespace-pre-wrap break-all overflow-y-auto rounded-lg border bg-muted/40 p-2.5 font-mono text-[11px] leading-relaxed">
            {embedSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
}
