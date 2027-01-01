/* eslint-disable react-refresh/only-export-components */
import { useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Maximize2,
  Minimize2,
  Monitor,
  Moon,
  MousePointerClick,
  Play,
  Smartphone,
  Sun,
} from "lucide-react";
import { CanvaCornerDropZones } from "@/components/canva-inline-editable.tsx";
import {
  ROTATOR_ACCENT_SWATCHES,
  ROTATOR_AVATAR_PRESETS,
  ROTATOR_SURFACE_TONES,
  RotatorPresetIcon,
  RotatorWidgetCard,
  type RotatorAvatarPreset,
  type RotatorBubbleLayout,
  type RotatorEmbedStyle,
  type RotatorPosition,
  type RotatorSurfaceTone,
  type RotatorWidgetDesign,
  type RotatorWidgetOperator,
} from "@/components/rotator-widget-card.tsx";
import {
  STUDIO_ACTIVE_BTN,
  STUDIO_GREEN_OUTLINE,
  STUDIO_ORANGE_OUTLINE,
} from "@/components/studio-ui.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";

export type WidgetPresetTemplate = {
  id: string;
  label: string;
  subtitle: string;
  embedStyle: RotatorEmbedStyle;
  accentColor: string;
  surfaceTone: RotatorSurfaceTone;
  avatarPreset: RotatorAvatarPreset;
  greetingTitle: string;
  greetingMessage: string;
  ctaLabel: string;
};

export const WIDGET_VISUAL_PRESETS: WidgetPresetTemplate[] = [
  {
    id: "whatsapp_classic",
    label: "WhatsApp Classic",
    subtitle: "Floating · Light",
    embedStyle: "floating_bubble",
    accentColor: "#16a34a",
    surfaceTone: "light",
    avatarPreset: "whatsapp",
    greetingTitle: "Chat with our team",
    greetingMessage:
      "Have a question or want a quick quote? Tap below to start a WhatsApp chat with our specialists.",
    ctaLabel: "Chat on WhatsApp",
  },
  {
    id: "warm_concierge",
    label: "Warm Concierge",
    subtitle: "Floating · Cream",
    embedStyle: "floating_bubble",
    accentColor: "#0d9488",
    surfaceTone: "warm",
    avatarPreset: "headset",
    greetingTitle: "Need a quick recommendation?",
    greetingMessage:
      "Tell us what you are looking for and we will match you with the right specialist on WhatsApp.",
    ctaLabel: "Ask a Specialist",
  },
  {
    id: "midnight_vip",
    label: "Midnight VIP",
    subtitle: "Floating · Dark",
    embedStyle: "floating_bubble",
    accentColor: "#6366f1",
    surfaceTone: "dark",
    avatarPreset: "sparkles",
    greetingTitle: "Priority Concierge",
    greetingMessage:
      "Direct WhatsApp line for VIP bookings, quotes, and fast support.",
    ctaLabel: "Start Priority Chat",
  },
  {
    id: "inline_card",
    label: "Inline Section Card",
    subtitle: "Embedded · Light",
    embedStyle: "inline_card",
    accentColor: "#16a34a",
    surfaceTone: "light",
    avatarPreset: "whatsapp",
    greetingTitle: "Speak with an Advisor",
    greetingMessage:
      "Ready to move forward? Start a direct WhatsApp conversation right from this page.",
    ctaLabel: "Open WhatsApp Chat",
  },
];

export function buildWidgetEmbedSnippet({
  origin,
  slug,
  embedStyle,
  position = "bottom_right",
  bubbleLayout = "single",
  autoResize = true,
}: {
  origin: string;
  slug: string;
  embedStyle: RotatorEmbedStyle;
  position?: RotatorPosition;
  bubbleLayout?: RotatorBubbleLayout;
  autoResize: boolean;
}): string {
  const safeSlug = slug || "sales-team";
  if (embedStyle === "floating_bubble") {
    const iframeId = `omni-wa-widget-${safeSlug}`;
    const src = `${origin}/wa/${safeSlug}?embed=1&view=bubble`;
    const cornerCss = position === "bottom_left" ? "left:20px" : "right:20px";
    const initialW = bubbleLayout === "team_stack" ? 228 : 96;
    const initialH = bubbleLayout === "team_stack" ? 260 : 96;
    return `<iframe\n  id="${iframeId}"\n  src="${src}"\n  style="position:fixed;${cornerCss};bottom:20px;width:${initialW}px;height:${initialH}px;border:0;z-index:999999;background:transparent;pointer-events:auto;"\n  allow="clipboard-write"\n></iframe>\n<script>\n  (function () {\n    var f = document.getElementById("${iframeId}");\n    if (f && window.location.search) {\n      var p = new URLSearchParams(window.location.search);\n      var u = new URL(f.src);\n      ["utm_source", "utm_medium", "utm_campaign", "fbclid", "gclid"].forEach(function (k) {\n        var v = p.get(k);\n        if (v) u.searchParams.set(k, v);\n      });\n      f.src = u.toString();\n    }\n    window.addEventListener("message", function (e) {\n      if (!e.data || e.data.type !== "omni-rotator-toggle" || e.data.slug !== "${safeSlug}") return;\n      var el = document.getElementById("${iframeId}");\n      if (!el) return;\n      if (e.data.width) el.style.width = e.data.width + "px";\n      if (e.data.height) el.style.height = (e.data.open ? e.data.height + 24 : e.data.height) + "px";\n    });\n  })();\n</script>`;
  }

  const iframeId = `omni-wa-inline-${safeSlug}`;
  const src = `${origin}/wa/${safeSlug}?embed=1&view=inline`;
  if (!autoResize) {
    return `<iframe\n  id="${iframeId}"\n  src="${src}"\n  style="width:100%;max-width:420px;height:360px;border:0;background:transparent;"\n  allow="clipboard-write"\n></iframe>`;
  }
  return `<iframe\n  id="${iframeId}"\n  src="${src}"\n  style="width:100%;max-width:420px;height:320px;border:0;background:transparent;"\n  allow="clipboard-write"\n></iframe>\n<script>\n  (function () {\n    var el = document.getElementById("${iframeId}");\n    if (el && window.location.search) {\n      var p = new URLSearchParams(window.location.search);\n      var u = new URL(el.src);\n      ["utm_source", "utm_medium", "utm_campaign", "fbclid", "gclid"].forEach(function (k) {\n        var v = p.get(k);\n        if (v) u.searchParams.set(k, v);\n      });\n      el.src = u.toString();\n    }\n    window.addEventListener("message", function (e) {\n      if (!e.data || e.data.type !== "omni-rotator-resize" || e.data.slug !== "${safeSlug}") return;\n      var f = document.getElementById("${iframeId}");\n      if (f && e.data.height) f.style.height = e.data.height + "px";\n    });\n  })();\n</script>`;
}

export function WaWidgetStage({
  design,
  fallbackName,
  operators,
  viewport,
  onViewportChange,
  bubbleOpen,
  onBubbleOpenChange,
  onJumpToCode,
  onUpdateDesign,
}: {
  design: RotatorWidgetDesign;
  fallbackName: string;
  operators: RotatorWidgetOperator[];
  viewport: "desktop" | "mobile";
  onViewportChange: (v: "desktop" | "mobile") => void;
  bubbleOpen: boolean;
  onBubbleOpenChange: (open: boolean) => void;
  onJumpToCode?: () => void;
  onUpdateDesign?: (patch: Partial<RotatorWidgetDesign>) => void;
}) {
  const [siteBackdrop, setSiteBackdrop] = useState<"light" | "dark">("light");
  const [editDirectly, setEditDirectly] = useState(Boolean(onUpdateDesign));
  const [selectedPart, setSelectedPart] = useState<string | null>(null);
  const [draggingBubble, setDraggingBubble] = useState(false);
  const directEdit =
    Boolean(onUpdateDesign) && editDirectly && !design.useCustomCode;
  const isInline = design.embedStyle === "inline_card";
  const isLeft = design.position === "bottom_left";

  return (
    <div className="min-w-0 space-y-2.5">
      {/* Compact Stage Toolbar */}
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
          {onUpdateDesign && !design.useCustomCode && (
            <div
              className="inline-flex items-center rounded-lg border bg-background p-0.5"
              role="group"
              aria-label="Canvas interaction mode"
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
                  setDraggingBubble(false);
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

          {!isInline && (
            <div
              className="inline-flex items-center rounded-lg border bg-background p-0.5"
              role="group"
              aria-label="Widget preview state"
            >
              <button
                type="button"
                onClick={() => onBubbleOpenChange(true)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                  bubbleOpen
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Maximize2 className="size-3" />
                <span>Open</span>
              </button>
              <button
                type="button"
                onClick={() => onBubbleOpenChange(false)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                  !bubbleOpen
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Minimize2 className="size-3" />
                <span>Bubble</span>
              </button>
            </div>
          )}

          {onJumpToCode && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
              onClick={onJumpToCode}
            >
              <Code2 className="size-3 text-primary" />
              <span>Get Code</span>
            </Button>
          )}
        </div>
      </div>

      {/* Floating Canva Formatting Bar (Edit Directly mode) */}
      {directEdit && onUpdateDesign && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-500/35 bg-card/95 px-2.5 py-2 shadow-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Accent Swatches */}
            <div className="flex items-center gap-1 pr-1.5 border-r border-border/60">
              {ROTATOR_ACCENT_SWATCHES.slice(0, 5).map((hex) => (
                <button
                  key={hex}
                  type="button"
                  title={`Accent ${hex}`}
                  onClick={() => onUpdateDesign({ accentColor: hex })}
                  className={cn(
                    "size-4 cursor-pointer rounded-full border transition-transform hover:scale-110",
                    (design.accentColor ?? "#16a34a").toLowerCase() === hex.toLowerCase()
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
                  value={design.accentColor ?? "#16a34a"}
                  onChange={(e) => onUpdateDesign({ accentColor: e.target.value })}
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
                  onClick={() => onUpdateDesign({ surfaceTone: toneOpt.id })}
                  className={cn(
                    "cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                    (design.surfaceTone ?? "light") === toneOpt.id
                      ? STUDIO_ACTIVE_BTN
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {toneOpt.label}
                </button>
              ))}
            </div>

            {/* Position / Style Quick Toggles */}
            {!isInline && (
              <div className="inline-flex items-center rounded-md border bg-background p-0.5">
                {(["bottom_left", "bottom_right"] as RotatorPosition[]).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => onUpdateDesign({ position: pos })}
                    className={cn(
                      "cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                      (design.position ?? "bottom_right") === pos
                        ? STUDIO_ACTIVE_BTN
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {pos === "bottom_left" ? "Left" : "Right"}
                  </button>
                ))}
              </div>
            )}

            {/* Avatar Presets (always handy, emphasized when avatar selected) */}
            <div
              className={cn(
                "inline-flex items-center gap-0.5 rounded-md border bg-background p-0.5 transition-all",
                selectedPart === "avatar" && "ring-2 ring-blue-600",
              )}
            >
              {ROTATOR_AVATAR_PRESETS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  title={av.label}
                  onClick={() =>
                    onUpdateDesign({ avatarType: "preset", avatarPreset: av.id })
                  }
                  className={cn(
                    "flex size-5 cursor-pointer items-center justify-center rounded transition-colors",
                    design.avatarType !== "upload" &&
                      (design.avatarPreset ?? "whatsapp") === av.id
                      ? STUDIO_ACTIVE_BTN
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <RotatorPresetIcon preset={av.id} className="size-3" />
                </button>
              ))}
            </div>
          </div>

          <span className="text-[10px] text-muted-foreground">
            {!bubbleOpen && !isInline
              ? "Drag bubble to corner or click to expand"
              : "Double-click any text on canvas to edit"}
          </span>
        </div>
      )}

      {/* Interactive Miniature Browser Canvas */}
      <div
        className={cn(
          "relative mx-auto w-full min-w-0 overflow-hidden rounded-2xl border shadow-md transition-all",
          viewport === "mobile" ? "max-w-[360px] rounded-[26px] border-4 border-zinc-700/80" : "",
          siteBackdrop === "light"
            ? "border-slate-200 bg-slate-50 text-slate-900"
            : "border-slate-800 bg-slate-950 text-slate-100",
        )}
      >
        {/* Fake Website Browser Top Bar */}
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

        {/* Mock Website Body + Widget Overlay */}
        <div
          className="relative min-h-[380px] p-4"
          onClick={() => {
            if (directEdit) setSelectedPart(null);
          }}
        >
          {/* Subtle Skeleton Website Sections */}
          <div className="pointer-events-none select-none space-y-3 opacity-55">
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

            <div className="space-y-1.5 pt-2">
              <div
                className={cn(
                  "h-4 w-3/4 rounded-md",
                  siteBackdrop === "light" ? "bg-slate-300/90" : "bg-slate-800",
                )}
              />
              <div
                className={cn(
                  "h-2.5 w-1/2 rounded-md",
                  siteBackdrop === "light" ? "bg-slate-200" : "bg-slate-800/70",
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <div
                className={cn(
                  "h-16 rounded-xl border",
                  siteBackdrop === "light"
                    ? "border-slate-200 bg-white/80"
                    : "border-slate-800 bg-slate-900/60",
                )}
              />
              <div
                className={cn(
                  "h-16 rounded-xl border",
                  siteBackdrop === "light"
                    ? "border-slate-200 bg-white/80"
                    : "border-slate-800 bg-slate-900/60",
                )}
              />
            </div>
          </div>

          {/* Interactive Widget Slot */}
          <div
            className={cn(
              "mt-4 flex w-full min-w-0",
              isInline
                ? "justify-center pt-1"
                : isLeft
                  ? "justify-start pt-4"
                  : "justify-end pt-4",
            )}
          >
            <RotatorWidgetCard
              design={design}
              fallbackName={fallbackName}
              operators={operators}
              mode={isInline ? "inline" : "floating"}
              open={isInline ? true : bubbleOpen}
              onOpenChange={onBubbleOpenChange}
              previewMode
              directEdit={directEdit}
              selectedPart={selectedPart}
              onSelectPart={setSelectedPart}
              onUpdateDesign={onUpdateDesign}
              onBubbleDragStateChange={setDraggingBubble}
            />
          </div>

          <CanvaCornerDropZones
            activeDrag={directEdit && !isInline && draggingBubble}
            currentPosition={design.position ?? "bottom_right"}
            onDropCorner={(pos) => {
              setDraggingBubble(false);
              onUpdateDesign?.({ position: pos });
            }}
          />
        </div>
      </div>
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
      "Paste this snippet right before your closing </body> tag (or inside any page section for an Inline Card).",
  },
  wordpress: {
    label: "WordPress",
    steps:
      "In WordPress Admin, open WPCode / Insert Headers and Footers (or Elementor HTML block) and paste into the Footer section.",
  },
  shopify: {
    label: "Shopify",
    steps:
      "Go to Online Store -> Themes -> Edit code -> theme.liquid, then paste just above the closing </body> tag.",
  },
  webflow: {
    label: "Webflow / Wix",
    steps:
      "In Site Settings -> Custom Code -> Footer Code (or Wix Embed HTML), paste and republish your site.",
  },
};

export function WaWidgetInstallCard({
  sectionId,
  embedSnippet,
  isSaved,
  isDirty,
  copied,
  onCopyCode,
}: {
  sectionId?: string;
  embedSnippet: string;
  isSaved: boolean;
  isDirty: boolean;
  copied?: boolean;
  onCopyCode: () => void;
}) {
  const [platform, setPlatform] = useState<InstallPlatform>("html");

  return (
    <div id={sectionId} className="min-w-0 space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Install on Your Website</h3>
          <p className="text-xs text-muted-foreground">
            Pick your platform and paste this one-line widget code.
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
            {isSaved ? "Save changes first" : "Click Create to activate"}
          </Badge>
        )}
      </div>

      {/* Platform Switcher */}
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
            HTML Embed Code
          </span>
          <Button
            type="button"
            size="sm"
            className="h-7 cursor-pointer gap-1.5 text-xs"
            onClick={onCopyCode}
          >
            {copied ? (
              <Check className="size-3" />
            ) : (
              <Copy className="size-3" />
            )}
            <span>{copied ? "Copied!" : "Copy Widget Code"}</span>
          </Button>
        </div>

        <pre className="max-h-44 w-full max-w-full overflow-x-auto rounded-lg border bg-muted/40 p-2.5 font-mono text-[11px] leading-relaxed">
          {embedSnippet}
        </pre>
      </div>
    </div>
  );
}

export function WidgetPresetThumbIcon({ preset }: { preset: RotatorAvatarPreset }) {
  return <RotatorPresetIcon preset={preset} className="size-3.5 text-white" />;
}
