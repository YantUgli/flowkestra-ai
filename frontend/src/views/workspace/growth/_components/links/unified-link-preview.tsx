import {
  CreditCard,
  MessageCircle,
  QrCode,
  Send,
  Smartphone,
} from "lucide-react";
import {
  RotatorWidgetCard,
  WhatsAppLogoSvg,
  type RotatorWidgetDesign,
  type RotatorWidgetOperator,
} from "@/components/rotator-widget-card.tsx";
import { cn } from "@/lib/utils.ts";
import { getInitials } from "../crm-shared-helpers.ts";
import { WaQrCodeCard } from "../wa-link-preview-pane.tsx";

export type UnifiedPreviewMode = "phone" | "qr" | "bubble" | "card";

const PREVIEW_TABS: readonly {
  id: UnifiedPreviewMode;
  label: string;
  icon: typeof Smartphone;
}[] = [
  { id: "phone", label: "Phone", icon: Smartphone },
  { id: "qr", label: "QR", icon: QrCode },
  { id: "bubble", label: "Bubble", icon: MessageCircle },
  { id: "card", label: "Card", icon: CreditCard },
] as const;

function formatDisplayPhone(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, "");
  if (!digits) return "Add WhatsApp number";
  if (digits.length <= 4) return `+${digits}`;
  if (digits.startsWith("62")) {
    return `+62 ${digits.slice(2, 5)}-${digits.slice(5, 9)}${digits.length > 9 ? `-${digits.slice(9)}` : ""}`;
  }
  return `+${digits.slice(0, 2)} ${digits.slice(2, 6)}${digits.length > 6 ? `-${digits.slice(6)}` : ""}`;
}

export function UnifiedLinkPreview({
  mode,
  onModeChange,
  title,
  phoneDigits,
  messagePreview,
  slug,
  publicUrl,
  avatarUrl,
  isSaved,
  isDirty,
  onCopyLink,
  design,
  operators,
  bubbleOpen,
  onBubbleOpenChange,
  showRoutingHint = false,
}: {
  mode: UnifiedPreviewMode;
  onModeChange: (mode: UnifiedPreviewMode) => void;
  title: string;
  phoneDigits: string;
  messagePreview: string;
  slug: string;
  publicUrl: string;
  avatarUrl?: string | null;
  isSaved: boolean;
  isDirty: boolean;
  onCopyLink: () => void;
  design: RotatorWidgetDesign;
  operators: RotatorWidgetOperator[];
  bubbleOpen: boolean;
  onBubbleOpenChange: (open: boolean) => void;
  showRoutingHint?: boolean;
}) {
  const displayName = title.trim() || "Your Business";
  const displayPhone = formatDisplayPhone(phoneDigits);
  const displayMessage =
    messagePreview.trim() || "Hi! I'd like to ask about your products.";
  const realOperators = operators.filter(
    (op) => op.active !== false && op.id !== "op_default",
  );
  const isBubbleLeft = design.position === "bottom_left";

  return (
    <section
      aria-label="Live preview"
      className="mt-2 min-w-0 space-y-2 border-t border-border/60 pt-3"
    >
      {/* Calm Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-[11px] font-semibold text-muted-foreground">
          Live Preview
        </span>
        <span className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <span
            className={cn(
              "size-1.5 rounded-full",
              isSaved && !isDirty ? "bg-emerald-500" : "bg-amber-500",
            )}
          />
          <span>
            {isSaved && !isDirty
              ? "Live"
              : isSaved
                ? "Unsaved"
                : "Draft"}
          </span>
        </span>
      </div>

      {/* 4 Compact Switcher Pills */}
      <div
        role="tablist"
        aria-label="Preview mode"
        className="grid grid-cols-4 gap-1 rounded-lg border border-border/50 bg-background/50 p-1"
      >
        {PREVIEW_TABS.map(({ id, label, icon: TabIcon }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onModeChange(id)}
              className={cn(
                "flex min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1.5 text-[10px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                active
                  ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_0_-2px_0_var(--primary)]"
                  : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
              )}
            >
              <TabIcon className="size-3 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Single Coordinated Preview Stage */}
      <div className="min-w-0">
        {mode === "phone" && (
          <div className="w-full overflow-hidden rounded-[22px] border-2 border-zinc-800/85 bg-[#ECE5DD] text-slate-900 shadow-md dark:border-zinc-700">
            {/* Phone Status Bar */}
            <div className="flex items-center justify-between bg-[#075E54] px-3 pt-1.5 pb-0.5 text-[9px] font-semibold text-white/90">
              <span>9:41</span>
              <div className="flex items-center gap-1">
                <span className="inline-block h-1.5 w-2 rounded-xs bg-white/85" />
                <span className="inline-block size-1.5 rounded-full bg-white/85" />
              </div>
            </div>

            {/* WhatsApp Header */}
            <div className="flex items-center gap-2 bg-[#075E54] px-2.5 py-1.5 text-white">
              <div className="relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-500 text-[10px] font-bold text-white ring-1 ring-white/30">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="size-full object-cover"
                  />
                ) : (
                  <span>{getInitials(displayName, "WA")}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <p className="truncate text-[11px] font-semibold leading-tight">
                    {displayName}
                  </p>
                  <WhatsAppLogoSvg className="size-2.5 shrink-0 text-emerald-300" />
                </div>
                <p className="truncate text-[9px] text-emerald-100/90">
                  {displayPhone}
                </p>
              </div>
            </div>

            {/* Chat Wallpaper */}
            <div
              className="flex min-h-[124px] flex-col justify-between gap-2 p-2.5"
              style={{
                backgroundColor: "#EFEAE2",
                backgroundImage:
                  "radial-gradient(rgba(0,0,0,0.045) 1px, transparent 0)",
                backgroundSize: "10px 10px",
              }}
            >
              <div className="mx-auto max-w-full rounded-md bg-[#FFF5C4]/95 px-2 py-1 text-center text-[9px] leading-snug text-slate-700 [overflow-wrap:anywhere]">
                {showRoutingHint && realOperators.length > 0
                  ? `Routed across ${realOperators.length} ${realOperators.length === 1 ? "rep" : "reps"}`
                  : `Customer opens /wa/${slug}`}
              </div>

              <div className="ml-auto max-w-[92%] rounded-xl rounded-tr-xs bg-[#D9FDD3] px-2.5 py-1.5 text-[11px] text-slate-900 shadow-2xs">
                <p className="whitespace-pre-wrap break-words leading-snug">
                  {displayMessage}
                </p>
                <p className="mt-0.5 text-right text-[8px] text-slate-500">
                  Preview
                </p>
              </div>
            </div>

            {/* Bottom Composer */}
            <div className="flex items-center gap-1.5 bg-[#F0F2F5] px-2 py-1.5">
              <div className="min-w-0 flex-1 rounded-full bg-white px-2.5 py-1 shadow-2xs">
                <p className="truncate text-[10px] text-slate-700">
                  {displayMessage}
                </p>
              </div>
              <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-white">
                <Send className="size-3 -translate-x-px translate-y-px" />
              </div>
            </div>
          </div>
        )}

        {mode === "qr" && (
          <WaQrCodeCard
            url={publicUrl}
            slug={slug}
            isSaved={isSaved}
            isDirty={isDirty}
            compact
            onCopyLink={onCopyLink}
          />
        )}

        {mode === "bubble" && (
          <div className="space-y-2 rounded-xl border border-dashed border-border/70 bg-muted/20 p-3">
            {bubbleOpen ? (
              <div className="min-w-0">
                <RotatorWidgetCard
                  design={design}
                  fallbackName={displayName}
                  operators={operators}
                  mode="floating"
                  open
                  onOpenChange={onBubbleOpenChange}
                  previewMode
                  className="max-w-full"
                />
              </div>
            ) : (
              <div
                className={cn(
                  "flex min-h-[168px] flex-col justify-between gap-3 p-2",
                  isBubbleLeft ? "items-start" : "items-end",
                )}
              >
                <p className="self-center text-[10px] text-muted-foreground">
                  Corner preview ({isBubbleLeft ? "bottom left" : "bottom right"})
                </p>
                <RotatorWidgetCard
                  design={design}
                  fallbackName={displayName}
                  operators={operators}
                  mode="floating"
                  open={false}
                  onOpenChange={onBubbleOpenChange}
                  previewMode
                />
              </div>
            )}
            <div className="flex justify-center pt-0.5">
              <button
                type="button"
                onClick={() => onBubbleOpenChange(!bubbleOpen)}
                className="cursor-pointer rounded-full border border-border/60 bg-background/70 px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground"
              >
                {bubbleOpen ? "Collapse to bubble" : "Open chat popup"}
              </button>
            </div>
          </div>
        )}

        {mode === "card" && (
          <div className="min-w-0 rounded-xl border border-dashed border-border/70 bg-muted/20 p-2.5">
            <RotatorWidgetCard
              design={design}
              fallbackName={displayName}
              operators={operators}
              mode="inline"
              previewMode
              className="max-w-full"
            />
          </div>
        )}
      </div>
    </section>
  );
}
