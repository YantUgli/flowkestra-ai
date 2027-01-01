/* eslint-disable react-refresh/only-export-components */
import { useState } from "react";
import {
  Bot,
  ExternalLink,
  Headset,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { CanvaInlineText } from "@/components/canva-inline-editable.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  sanitizeWidgetCss,
  sanitizeWidgetHtml,
} from "@/lib/sanitize-widget-html.ts";
import { cn } from "@/lib/utils.ts";

export type RotatorEmbedStyle = "floating_bubble" | "inline_card";
export type RotatorPosition = "bottom_right" | "bottom_left";
export type RotatorAvatarType = "preset" | "upload";
export type RotatorAvatarPreset =
  | "concierge"
  | "whatsapp"
  | "headset"
  | "sparkles";
export type RotatorSurfaceTone = "light" | "dark" | "warm";
export type RotatorBubbleLayout = "single" | "team_stack";
export type RotatorBubbleAnimation =
  | "none"
  | "pulse_ring"
  | "float"
  | "soft_glow";

export type RotatorWidgetDesign = {
  embedStyle?: RotatorEmbedStyle;
  position?: RotatorPosition;
  avatarType?: RotatorAvatarType;
  avatarPreset?: RotatorAvatarPreset;
  avatarStorageId?: string;
  avatarUrl?: string | null;
  brandName?: string;
  greetingTitle?: string;
  greetingMessage?: string;
  ctaLabel?: string;
  accentColor?: string;
  surfaceTone?: RotatorSurfaceTone;
  showOnlineDot?: boolean;
  showOperatorAvatars?: boolean;
  bubbleLayout?: RotatorBubbleLayout;
  showRepLabels?: boolean;
  bubbleAnimation?: RotatorBubbleAnimation;
  designNotes?: string;
  useCustomCode?: boolean;
  customBubbleHtml?: string;
  customHtml?: string;
  customCss?: string;
};

export type RotatorWidgetOperator = {
  id?: string;
  name: string;
  roleLabel?: string;
  avatarUrl?: string | null;
  active?: boolean;
};

export const DEFAULT_ROTATOR_WIDGET_DESIGN: Required<
  Pick<
    RotatorWidgetDesign,
    | "embedStyle"
    | "position"
    | "avatarType"
    | "avatarPreset"
    | "brandName"
    | "greetingTitle"
    | "greetingMessage"
    | "ctaLabel"
    | "accentColor"
    | "surfaceTone"
    | "showOnlineDot"
    | "showOperatorAvatars"
    | "bubbleLayout"
    | "showRepLabels"
    | "bubbleAnimation"
  >
> = {
  embedStyle: "floating_bubble",
  position: "bottom_right",
  avatarType: "preset",
  avatarPreset: "whatsapp",
  brandName: "WhatsApp Desk",
  greetingTitle: "Chat with our team",
  greetingMessage:
    "Have a question or want a quick quote? Tap below to start a WhatsApp chat with our specialists.",
  ctaLabel: "Chat on WhatsApp",
  accentColor: "#16a34a",
  surfaceTone: "light",
  showOnlineDot: true,
  showOperatorAvatars: true,
  bubbleLayout: "single",
  showRepLabels: true,
  bubbleAnimation: "pulse_ring",
};

export const ROTATOR_BUBBLE_ANIMATIONS: Array<{
  id: RotatorBubbleAnimation;
  label: string;
}> = [
  { id: "none", label: "None" },
  { id: "pulse_ring", label: "Pulse Ring" },
  { id: "float", label: "Gentle Float" },
  { id: "soft_glow", label: "Soft Glow" },
];

function getBubbleAnimationClass(animation: RotatorBubbleAnimation): string {
  if (animation === "pulse_ring") return "wa-bubble-anim-pulse";
  if (animation === "float") return "wa-bubble-anim-float";
  if (animation === "soft_glow") return "wa-bubble-anim-glow";
  return "";
}

export const ROTATOR_AVATAR_PRESETS: Array<{
  id: RotatorAvatarPreset;
  label: string;
}> = [
  { id: "concierge", label: "Concierge" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "headset", label: "Support" },
  { id: "sparkles", label: "Sparkles" },
];

export const ROTATOR_SURFACE_TONES: Array<{
  id: RotatorSurfaceTone;
  label: string;
}> = [
  { id: "light", label: "Light" },
  { id: "warm", label: "Warm" },
  { id: "dark", label: "Dark" },
];

export const ROTATOR_ACCENT_SWATCHES = [
  "#16a34a",
  "#10b981",
  "#0ea5e9",
  "#6366f1",
  "#f59e0b",
  "#ec4899",
  "#18181b",
];

export function resolveRotatorWidgetDesign(
  design?: RotatorWidgetDesign | null,
  fallbackName?: string,
) {
  const accentColor =
    design?.accentColor && /^#[0-9a-fA-F]{6}$/.test(design.accentColor.trim())
      ? design.accentColor.trim()
      : DEFAULT_ROTATOR_WIDGET_DESIGN.accentColor;

  return {
    embedStyle:
      design?.embedStyle ?? DEFAULT_ROTATOR_WIDGET_DESIGN.embedStyle,
    position: design?.position ?? DEFAULT_ROTATOR_WIDGET_DESIGN.position,
    avatarType:
      design?.avatarType ??
      (design?.avatarUrl ? "upload" : DEFAULT_ROTATOR_WIDGET_DESIGN.avatarType),
    avatarPreset:
      design?.avatarPreset ?? DEFAULT_ROTATOR_WIDGET_DESIGN.avatarPreset,
    avatarUrl: design?.avatarUrl ?? null,
    brandName:
      design?.brandName?.trim() ||
      fallbackName?.trim() ||
      DEFAULT_ROTATOR_WIDGET_DESIGN.brandName,
    greetingTitle:
      design?.greetingTitle?.trim() ||
      DEFAULT_ROTATOR_WIDGET_DESIGN.greetingTitle,
    greetingMessage:
      design?.greetingMessage?.trim() ||
      DEFAULT_ROTATOR_WIDGET_DESIGN.greetingMessage,
    ctaLabel:
      design?.ctaLabel?.trim() || DEFAULT_ROTATOR_WIDGET_DESIGN.ctaLabel,
    accentColor,
    surfaceTone:
      design?.surfaceTone ?? DEFAULT_ROTATOR_WIDGET_DESIGN.surfaceTone,
    showOnlineDot:
      design?.showOnlineDot ?? DEFAULT_ROTATOR_WIDGET_DESIGN.showOnlineDot,
    showOperatorAvatars:
      design?.showOperatorAvatars ??
      DEFAULT_ROTATOR_WIDGET_DESIGN.showOperatorAvatars,
    bubbleLayout:
      design?.bubbleLayout ?? DEFAULT_ROTATOR_WIDGET_DESIGN.bubbleLayout,
    showRepLabels:
      design?.showRepLabels ?? DEFAULT_ROTATOR_WIDGET_DESIGN.showRepLabels,
    bubbleAnimation:
      design?.bubbleAnimation ?? DEFAULT_ROTATOR_WIDGET_DESIGN.bubbleAnimation,
  };
}

function getInitials(name: string): string {
  const parts = name
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function WhatsAppLogoSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.47 0 .1 5.37.1 11.96c0 2.11.55 4.17 1.6 5.98L0 24l6.23-1.63a11.92 11.92 0 0 0 5.83 1.5h.01c6.59 0 11.96-5.37 11.96-11.96 0-3.19-1.24-6.19-3.51-8.43Zm-8.46 18.37h-.01a9.9 9.9 0 0 1-5.05-1.38l-.36-.22-3.7.97.99-3.6-.24-.37a9.9 9.9 0 0 1-1.52-5.28c0-5.47 4.45-9.92 9.93-9.92 2.65 0 5.14 1.03 7.01 2.91a9.86 9.86 0 0 1 2.9 7.02c0 5.47-4.46 9.92-9.95 9.92Zm5.44-7.43c-.3-.15-1.76-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.35Z" />
    </svg>
  );
}

export function RotatorPresetIcon({
  preset,
  className,
}: {
  preset: RotatorAvatarPreset;
  className?: string;
}) {
  switch (preset) {
    case "whatsapp":
      return <WhatsAppLogoSvg className={className} />;
    case "headset":
      return <Headset className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "concierge":
    default:
      return <Bot className={className} />;
  }
}

const SURFACE_CLASSES: Record<
  RotatorSurfaceTone,
  {
    card: string;
    chatCanvas: string;
    bubble: string;
    footer: string;
    muted: string;
    divider: string;
    avatarRing: string;
    avatarFallback: string;
    fallbackBox: string;
  }
> = {
  light: {
    card: "bg-white text-slate-900 border-slate-200/90",
    chatCanvas: "bg-[#EFEAE2]",
    bubble: "bg-white text-slate-900 shadow-xs border border-black/5",
    footer: "bg-white",
    muted: "text-slate-500",
    divider: "border-slate-100",
    avatarRing: "ring-white",
    avatarFallback: "bg-slate-100 text-slate-700",
    fallbackBox: "bg-slate-50 border-slate-200 text-slate-700",
  },
  warm: {
    card: "bg-[#FAF6F0] text-stone-900 border-stone-200/90",
    chatCanvas: "bg-[#F5EFE6]",
    bubble: "bg-[#FFFDF9] text-stone-900 shadow-xs border border-stone-200/70",
    footer: "bg-[#FAF6F0]",
    muted: "text-stone-600",
    divider: "border-stone-200/70",
    avatarRing: "ring-[#FAF6F0]",
    avatarFallback: "bg-stone-200/80 text-stone-800",
    fallbackBox: "bg-stone-100/80 border-stone-200 text-stone-700",
  },
  dark: {
    card: "bg-[#111B21] text-slate-50 border-slate-800",
    chatCanvas: "bg-[#0B141A]",
    bubble: "bg-[#202C33] text-slate-100 shadow-xs border border-white/5",
    footer: "bg-[#111B21]",
    muted: "text-slate-400",
    divider: "border-slate-800/80",
    avatarRing: "ring-[#111B21]",
    avatarFallback: "bg-slate-800 text-slate-200",
    fallbackBox: "bg-slate-900 border-slate-800 text-slate-200",
  },
};

export interface RotatorWidgetCardProps {
  design?: RotatorWidgetDesign | null;
  fallbackName?: string;
  operators?: RotatorWidgetOperator[];
  mode: "floating" | "inline";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onCtaClick?: () => void;
  onSelectOperator?: (operatorId: string, operatorName: string) => void;
  isSubmitting?: boolean;
  fallbackWaUrl?: string | null;
  assignedOperatorName?: string | null;
  errorMsg?: string | null;
  previewMode?: boolean;
  directEdit?: boolean;
  selectedPart?: string | null;
  onSelectPart?: (part: string | null) => void;
  onUpdateDesign?: (patch: Partial<RotatorWidgetDesign>) => void;
  onBubbleDragStateChange?: (dragging: boolean) => void;
  className?: string;
}

export function RotatorWidgetCard({
  design,
  fallbackName,
  operators = [],
  mode,
  open = true,
  onOpenChange,
  onCtaClick,
  onSelectOperator,
  isSubmitting = false,
  fallbackWaUrl,
  assignedOperatorName,
  errorMsg,
  previewMode = false,
  directEdit = false,
  selectedPart = null,
  onSelectPart,
  onUpdateDesign,
  onBubbleDragStateChange,
  className,
}: RotatorWidgetCardProps) {
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  const resolved = resolveRotatorWidgetDesign(design, fallbackName);
  const tone = SURFACE_CLASSES[resolved.surfaceTone];

  const showCustomImage =
    resolved.avatarType === "upload" && Boolean(resolved.avatarUrl);

  const realOperators = operators.filter(
    (op) => op.active !== false && op.id !== "op_default",
  );
  const visibleOperators = realOperators.slice(0, 5);
  const extraOperatorCount = Math.max(
    0,
    realOperators.length - visibleOperators.length,
  );

  const handleCtaPress = () => {
    if (previewMode) {
      setPreviewNotice(
        "Preview mode — live visitors will open WhatsApp directly.",
      );
      toast.info("Preview mode: live visitors will be routed to WhatsApp.");
      return;
    }
    onCtaClick?.();
  };

  const hasCustomDesign =
    Boolean(design?.useCustomCode) &&
    Boolean(design?.customBubbleHtml?.trim() || design?.customHtml?.trim());

  if (hasCustomDesign) {
    const safeCss = sanitizeWidgetCss(design?.customCss);
    const isBubble = mode === "floating" && !open;
    const rawHtml = isBubble
      ? design?.customBubbleHtml || design?.customHtml || ""
      : design?.customHtml || design?.customBubbleHtml || "";
    const safeHtml = sanitizeWidgetHtml(rawHtml);

    const handleCustomClick = (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      const actionEl = target?.closest<HTMLElement>("[data-wa-action]");
      const action = actionEl?.getAttribute("data-wa-action")?.toLowerCase();
      if (action === "close") {
        e.preventDefault();
        onOpenChange?.(false);
        return;
      }
      if (action === "open" || action === "toggle") {
        e.preventDefault();
        onOpenChange?.(!open);
        return;
      }
      if (action === "chat") {
        e.preventDefault();
        handleCtaPress();
        return;
      }
      if (isBubble) {
        onOpenChange?.(true);
        return;
      }
      if (target?.closest("button, a")) {
        e.preventDefault();
        handleCtaPress();
      }
    };

    return (
      <div
        className={cn(
          "relative",
          !isBubble && "w-full max-w-[360px]",
          className,
        )}
        onClick={handleCustomClick}
      >
        {safeCss && <style>{safeCss}</style>}
        <div dangerouslySetInnerHTML={{ __html: safeHtml }} />
        {!isBubble && errorMsg && (
          <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {errorMsg}
          </div>
        )}
        {!isBubble && previewNotice && (
          <p className="mt-2 text-center text-[11px] text-emerald-500">
            {previewNotice}
          </p>
        )}
      </div>
    );
  }

  if (mode === "floating" && !open) {
    const animClass = getBubbleAnimationClass(resolved.bubbleAnimation);
    const isLeft = resolved.position === "bottom_left";

    if (resolved.bubbleLayout === "team_stack" && realOperators.length > 0) {
      const stackOps = realOperators.slice(0, 4);
      const overflowCount = Math.max(0, realOperators.length - stackOps.length);

      return (
        <div
          className={cn(
            "wa-bubble-stack flex flex-col gap-2.5",
            isLeft ? "items-start" : "items-end",
            className,
          )}
        >
          {overflowCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setPreviewNotice(null);
                onOpenChange?.(true);
              }}
              aria-label={`View ${overflowCount} more team members`}
              title={`See all ${realOperators.length} team members`}
              className={cn(
                "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border text-xs font-semibold shadow-md transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                tone.card,
              )}
            >
              +{overflowCount}
            </button>
          )}

          {stackOps.map((op, idx) => {
            const opId = op.id ?? `op_${idx + 1}`;
            const label = op.name.trim() || `Rep ${idx + 1}`;
            const bubbleStyle = {
              backgroundColor: op.avatarUrl ? "#ffffff" : resolved.accentColor,
              ["--wa-bubble-accent" as string]: resolved.accentColor,
              ["--wa-bubble-delay" as string]: `${idx * 0.28}s`,
            } as React.CSSProperties;

            const avatarButton = (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setPreviewNotice(null);
                  if (previewMode) {
                    toast.info(`Preview: opens WhatsApp chat with ${label}.`);
                    return;
                  }
                  if (onSelectOperator) {
                    onSelectOperator(opId, label);
                  } else {
                    onOpenChange?.(true);
                  }
                }}
                aria-label={`Chat with ${label} on WhatsApp`}
                title={`Chat with ${label}`}
                style={bubbleStyle}
                className={cn(
                  "group relative flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full text-xs font-semibold text-white ring-2 ring-white shadow-lg transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-60",
                  animClass,
                )}
              >
                {op.avatarUrl ? (
                  <img
                    src={op.avatarUrl}
                    alt={label}
                    className="size-full rounded-full object-cover"
                  />
                ) : (
                  <span>{getInitials(label)}</span>
                )}
                {resolved.showOnlineDot && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 size-3 rounded-full bg-emerald-500 ring-2 ring-white"
                  />
                )}
              </button>
            );

            const labelPill = resolved.showRepLabels ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  if (previewMode) {
                    toast.info(`Preview: opens WhatsApp chat with ${label}.`);
                    return;
                  }
                  if (onSelectOperator) {
                    onSelectOperator(opId, label);
                  } else {
                    onOpenChange?.(true);
                  }
                }}
                className={cn(
                  "max-w-[140px] cursor-pointer truncate rounded-full border px-2.5 py-1 text-[11px] font-medium shadow-sm transition-colors hover:opacity-95 focus-visible:outline-none focus-visible:ring-2",
                  tone.card,
                )}
              >
                {label}
              </button>
            ) : null;

            return (
              <div
                key={opId}
                className={cn(
                  "flex items-center gap-2",
                  isLeft ? "flex-row-reverse" : "flex-row",
                )}
              >
                {labelPill}
                {avatarButton}
              </div>
            );
          })}
        </div>
      );
    }

    return (
      <button
        type="button"
        draggable={directEdit}
        onDragStart={() => {
          if (directEdit) {
            onSelectPart?.("bubble");
            onBubbleDragStateChange?.(true);
          }
        }}
        onDragEnd={() => {
          if (directEdit) {
            onBubbleDragStateChange?.(false);
          }
        }}
        onClick={() => {
          setPreviewNotice(null);
          if (directEdit) {
            onSelectPart?.("bubble");
          }
          onOpenChange?.(true);
        }}
        aria-label={`Open ${resolved.brandName} chat`}
        title={directEdit ? "Drag to snap corner, or click to open" : `Open ${resolved.brandName} chat`}
        className={cn(
          "group relative flex size-14 shrink-0 cursor-pointer items-center justify-center rounded-full ring-2 ring-white shadow-lg transition-all duration-200 hover:scale-105 hover:shadow-xl active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
          animClass,
          directEdit && "cursor-grab active:cursor-grabbing",
          directEdit && selectedPart === "bubble" && "ring-2 ring-blue-600 ring-offset-2",
          className,
        )}
        style={
          {
            backgroundColor: showCustomImage ? "#ffffff" : resolved.accentColor,
            ["--wa-bubble-accent" as string]: resolved.accentColor,
            ["--wa-bubble-delay" as string]: "0s",
          } as React.CSSProperties
        }
      >
        {showCustomImage && resolved.avatarUrl ? (
          <img
            src={resolved.avatarUrl}
            alt={resolved.brandName}
            className="size-full rounded-full object-cover"
          />
        ) : (
          <RotatorPresetIcon
            preset={resolved.avatarPreset}
            className="size-6 text-white transition-transform duration-200 group-hover:scale-105"
          />
        )}
        {resolved.showOnlineDot && (
          <span
            aria-hidden="true"
            className="absolute right-0 bottom-0 flex size-3.5 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-white"
          >
            <span className="size-2 animate-ping rounded-full bg-emerald-300 opacity-75" />
          </span>
        )}
      </button>
    );
  }

  const firstOperatorWithRole = realOperators.find(
    (op) => op.roleLabel?.trim() || op.name.trim(),
  );
  const operatorSummary =
    realOperators.length === 1
      ? [
          firstOperatorWithRole?.name.trim(),
          firstOperatorWithRole?.roleLabel?.trim(),
        ]
          .filter(Boolean)
          .join(" • ")
      : firstOperatorWithRole?.roleLabel?.trim()
        ? `${firstOperatorWithRole.roleLabel.trim()} + ${realOperators.length - 1} more`
        : `${realOperators.length} specialists online`;

  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-2xl border transition-colors",
        mode === "floating" ? "max-w-[340px] shadow-2xl" : "max-w-[400px] shadow-md",
        tone.card,
        className,
      )}
    >
      {/* Branded Header Banner */}
      <div
        className="flex items-center justify-between gap-3 px-4 py-3.5 text-white"
        style={{ backgroundColor: resolved.accentColor }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            role={directEdit ? "button" : undefined}
            tabIndex={directEdit ? 0 : undefined}
            title={directEdit ? "Click to choose avatar icon in toolbar" : undefined}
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
              "relative flex size-11 shrink-0 items-center justify-center rounded-full bg-white/18 ring-2 ring-white/30 transition-all",
              directEdit && "cursor-pointer hover:ring-blue-500",
              directEdit && selectedPart === "avatar" && "ring-2 ring-blue-600 ring-offset-1 ring-offset-black/20",
            )}
          >
            {showCustomImage && resolved.avatarUrl ? (
              <img
                src={resolved.avatarUrl}
                alt={resolved.brandName}
                className="size-full rounded-full object-cover"
              />
            ) : (
              <RotatorPresetIcon
                preset={resolved.avatarPreset}
                className="size-5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]"
              />
            )}
            {resolved.showOnlineDot && (
              <span
                aria-hidden="true"
                className="absolute right-0 bottom-0 flex size-3 items-center justify-center rounded-full bg-emerald-400 ring-2 ring-white"
              >
                <span className="size-2 animate-ping rounded-full bg-emerald-200 opacity-75" />
              </span>
            )}
          </div>
          <div className="min-w-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]">
            <CanvaInlineText
              enabled={directEdit}
              selected={selectedPart === "brandName"}
              label="Brand Name"
              value={resolved.brandName}
              onSelect={() => onSelectPart?.("brandName")}
              onCommit={(val) =>
                onUpdateDesign?.({ brandName: val.trim() || "WhatsApp Desk" })
              }
            >
              <p className="truncate text-sm font-semibold leading-tight text-white">
                {resolved.brandName}
              </p>
            </CanvaInlineText>
            <p className="mt-0.5 truncate text-[11px] font-medium text-white/90">
              {resolved.showOnlineDot
                ? "Typically replies in minutes"
                : "WhatsApp Concierge"}
            </p>
          </div>
        </div>

        {mode === "floating" && onOpenChange && (
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close chat widget"
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Authentic Incoming Chat Bubble Body */}
      <div className={cn("space-y-3 px-4 py-4", tone.chatCanvas)}>
        <div
          className={cn(
            "relative max-w-[94%] space-y-1 rounded-2xl rounded-tl-sm px-3.5 py-2.5",
            tone.bubble,
          )}
        >
          <p className="text-[11px] font-semibold tracking-tight opacity-65">
            {resolved.brandName}
          </p>
          <CanvaInlineText
            enabled={directEdit}
            selected={selectedPart === "greetingTitle"}
            label="Greeting Title"
            value={resolved.greetingTitle}
            onSelect={() => onSelectPart?.("greetingTitle")}
            onCommit={(val) =>
              onUpdateDesign?.({ greetingTitle: val.trim() || "Chat with our team" })
            }
          >
            <h3 className="text-sm font-semibold leading-snug">
              {resolved.greetingTitle}
            </h3>
          </CanvaInlineText>
          <CanvaInlineText
            enabled={directEdit}
            selected={selectedPart === "greetingMessage"}
            label="Greeting Message"
            value={resolved.greetingMessage}
            multiline
            onSelect={() => onSelectPart?.("greetingMessage")}
            onCommit={(val) =>
              onUpdateDesign?.({
                greetingMessage:
                  val.trim() ||
                  "Have a question? Tap below to start a WhatsApp chat with our team.",
              })
            }
          >
            <p className={cn("text-xs leading-relaxed", tone.muted)}>
              {resolved.greetingMessage}
            </p>
          </CanvaInlineText>
          <p className={cn("pt-0.5 text-right text-[10px]", tone.muted)}>
            Just now
          </p>
        </div>

        {resolved.showOperatorAvatars && visibleOperators.length > 0 && (
          <div className="flex items-center gap-2.5 rounded-xl bg-black/5 px-3 py-2 dark:bg-white/5">
            <div className="flex -space-x-2">
              {visibleOperators.map((op, idx) => {
                const label = op.roleLabel?.trim()
                  ? `${op.name} (${op.roleLabel.trim()})`
                  : op.name;
                return (
                  <div
                    key={op.id ?? `${op.name}-${idx}`}
                    title={label}
                    aria-label={label}
                    className={cn(
                      "relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-[10px] font-semibold ring-2",
                      tone.avatarRing,
                      tone.avatarFallback,
                    )}
                  >
                    {op.avatarUrl ? (
                      <img
                        src={op.avatarUrl}
                        alt={op.name}
                        className="size-full object-cover"
                      />
                    ) : (
                      <span>{getInitials(op.name)}</span>
                    )}
                  </div>
                );
              })}
              {extraOperatorCount > 0 && (
                <div
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ring-2",
                    tone.avatarRing,
                    tone.avatarFallback,
                  )}
                >
                  +{extraOperatorCount}
                </div>
              )}
            </div>
            <p className={cn("min-w-0 truncate text-[11px] font-medium", tone.muted)}>
              {operatorSummary}
            </p>
          </div>
        )}
      </div>

      {/* High-Conversion CTA Footer */}
      <div className={cn("space-y-3 border-t p-3.5", tone.divider, tone.footer)}>
        {directEdit ? (
          <CanvaInlineText
            enabled
            selected={selectedPart === "cta"}
            label="Button Copy"
            value={resolved.ctaLabel}
            onSelect={() => onSelectPart?.("cta")}
            onCommit={(val) =>
              onUpdateDesign?.({ ctaLabel: val.trim() || "Chat on WhatsApp" })
            }
          >
            <div
              className="flex h-11 w-full items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-white shadow-sm transition-all"
              style={{ backgroundColor: resolved.accentColor }}
            >
              <WhatsAppLogoSvg className="size-4 shrink-0" />
              <span className="truncate drop-shadow-[0_1px_1px_rgba(0,0,0,0.16)]">
                {resolved.ctaLabel}
              </span>
            </div>
          </CanvaInlineText>
        ) : (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleCtaPress}
            className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-white shadow-sm transition-all hover:opacity-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70"
            style={{ backgroundColor: resolved.accentColor }}
          >
            {isSubmitting ? (
              <Spinner className="size-4 text-white" />
            ) : (
              <WhatsAppLogoSvg className="size-4 shrink-0" />
            )}
            <span className="truncate drop-shadow-[0_1px_1px_rgba(0,0,0,0.16)]">
              {resolved.ctaLabel}
            </span>
          </button>
        )}

        {errorMsg && (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
            {errorMsg}
          </p>
        )}

        {fallbackWaUrl && (
          <div
            className={cn(
              "flex flex-col gap-1.5 rounded-xl border px-3 py-2.5 text-xs",
              tone.fallbackBox,
            )}
          >
            <p className={tone.muted}>
              {assignedOperatorName
                ? `Connected to ${assignedOperatorName}.`
                : "Your WhatsApp chat is ready."}
            </p>
            <a
              href={fallbackWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-2"
              style={{ color: resolved.accentColor }}
            >
              <ExternalLink className="size-3.5 shrink-0" />
              <span>Open WhatsApp directly</span>
            </a>
          </div>
        )}

        {previewMode && previewNotice && (
          <p className={cn("text-center text-[11px]", tone.muted)}>
            {previewNotice}
          </p>
        )}
      </div>
    </div>
  );
}
