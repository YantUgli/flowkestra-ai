import { Bot, FileText, Globe, MessageCircle, User, X } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { cn } from "@/lib/utils.ts";
import { resolveWhatsappWindowBadge } from "./inbox/inbox-helpers.ts";

export {
  formatDealMoney,
  type WhatsappWindowState,
  computeWhatsappWindow,
  filterSlashQuickReplies,
  fillQuickReplyVars,
  CONTACT_FIELD_TYPE_OPTIONS,
  CONTACT_FIELD_TYPE_LABELS,
  normalizeCustomFieldKey,
  createUniqueCustomFieldKey,
  sortContactFieldDefinitions,
  formatRelativeTime,
  slugify,
  isTaskOverdue,
  getInitials,
  formatUpdatedLabel,
} from "./crm-shared-helpers.ts";

/**
 * Calm Executive Surface & CTA tokens (neutral grey, subtle inset rim, sans-serif clarity).
 */
export const CALM_CARD_CLASS =
  "rounded-xl border border-border/80 bg-card/45 ring-1 ring-inset ring-foreground/[0.045] shadow-xs";

export const CALM_INTERACTIVE_CARD_CLASS =
  "rounded-xl border border-border/80 bg-card/45 ring-1 ring-inset ring-foreground/[0.045] shadow-xs transition-all duration-150 hover:border-foreground/25 hover:bg-card/75 hover:ring-foreground/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/25";

export const CALM_INK_BTN_CLASS =
  "cursor-pointer gap-1.5 bg-foreground text-background hover:bg-foreground/90 font-medium";

const AVATAR_TONES = [
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function getToneIndex(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % AVATAR_TONES.length;
}

export function ContactAvatar({
  name,
  source,
  size = "md",
  unread = false,
  className,
}: {
  name: string;
  source?: "whatsapp" | "manual" | "import" | "form" | "chatbot";
  size?: "xs" | "sm" | "md" | "lg";
  unread?: boolean;
  className?: string;
}) {
  const sizeClass =
    size === "xs"
      ? "size-6 text-[10px]"
      : size === "sm"
        ? "size-8 text-xs"
        : size === "lg"
          ? "size-11 text-sm"
          : "size-9 text-xs";

  const tone = AVATAR_TONES[getToneIndex(name || "contact")];

  const badgeIcon =
    source === "whatsapp" ? (
      <span
        title="WhatsApp"
        className="flex size-3.5 items-center justify-center rounded-full border border-background bg-emerald-500 text-white"
      >
        <MessageCircle className="size-2" />
      </span>
    ) : source === "chatbot" ? (
      <span
        title="AI Chatbot"
        className="flex size-3.5 items-center justify-center rounded-full border border-background bg-sky-500 text-white"
      >
        <Bot className="size-2" />
      </span>
    ) : source === "form" ? (
      <span
        title="Lead Form"
        className="flex size-3.5 items-center justify-center rounded-full border border-background bg-violet-500 text-white"
      >
        <FileText className="size-2" />
      </span>
    ) : source === "import" ? (
      <span
        title="Imported"
        className="flex size-3.5 items-center justify-center rounded-full border border-background bg-muted-foreground text-background"
      >
        <Globe className="size-2" />
      </span>
    ) : source === "manual" ? (
      <span
        title="Manual"
        className="flex size-3.5 items-center justify-center rounded-full border border-background bg-slate-500 text-white"
      >
        <User className="size-2" />
      </span>
    ) : null;

  return (
    <div className={cn("relative inline-flex shrink-0 items-center justify-center", className)}>
      <div
        className={cn(
          "flex items-center justify-center rounded-full border font-semibold tracking-tight select-none",
          sizeClass,
          tone,
        )}
      >
        {getInitials(name)}
      </div>
      {badgeIcon && <span className="absolute -right-0.5 -bottom-0.5">{badgeIcon}</span>}
      {unread && (
        <span className="absolute -top-0.5 -left-0.5 size-2.5 rounded-full border-2 border-background bg-primary" />
      )}
    </div>
  );
}

export type CrmStageItem = {
  id: string;
  name: string;
  color: string;
  order: number;
};

export function StagePill({
  stageId,
  stages,
  onChangeStage,
  compact = false,
}: {
  stageId: string;
  stages: CrmStageItem[];
  onChangeStage?: (nextStageId: string) => void | Promise<void>;
  compact?: boolean;
}) {
  const current = stages.find((s) => s.id === stageId);
  const dotColor = current?.color ?? "#64748b";
  const label = current?.name ?? stageId;

  if (!onChangeStage || stages.length === 0) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-border/60 bg-background/50 font-medium text-foreground/90",
          compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs",
        )}
      >
        <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: dotColor }} />
        <span className="truncate">{label}</span>
      </span>
    );
  }

  return (
    <div onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <Select
        value={stageId}
        onValueChange={(val) => {
          if (val !== stageId) void onChangeStage(val);
        }}
      >
        <SelectTrigger
          className={cn(
            "cursor-pointer gap-1.5 rounded-md border-transparent bg-transparent font-medium text-foreground/90 shadow-none hover:border-border/70 hover:bg-muted/50",
            compact ? "h-6 px-2 text-[11px]" : "h-7 px-2.5 text-xs",
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: dotColor }} />
            <SelectValue>{label}</SelectValue>
          </span>
        </SelectTrigger>
        <SelectContent>
          {stages
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((s) => (
              <SelectItem key={s.id} value={s.id} className="text-xs">
                <span className="flex items-center gap-2">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span>{s.name}</span>
                </span>
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function WhatsappWindowBadge({
  lastInboundAt,
  ctwaFreeUntil,
  className,
}: {
  lastInboundAt?: string | number | null;
  ctwaFreeUntil?: number | null;
  className?: string;
}) {
  const info = resolveWhatsappWindowBadge({ lastInboundAt, ctwaFreeUntil });
  if (!info) return null;

  const tone =
    info.tone === "emerald"
      ? "text-emerald-600/90 dark:text-emerald-400/90"
      : info.tone === "amber"
        ? "text-amber-600/90 dark:text-amber-400/90"
        : "text-muted-foreground/65";

  return (
    <span
      title={info.tooltip}
      className={cn(
        "inline-flex items-center gap-1 text-[11px] font-medium tabular-nums",
        tone,
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="size-3.5 shrink-0"
      >
        <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
        <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
      </svg>
      <span>{info.label}</span>
    </span>
  );
}

export const TAG_COLORS: Record<
  string,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  emerald: {
    label: "Green",
    badgeClass:
      "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  sky: {
    label: "Sky",
    badgeClass:
      "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    dotClass: "bg-sky-500",
  },
  amber: {
    label: "Amber",
    badgeClass:
      "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  violet: {
    label: "Violet",
    badgeClass:
      "border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300",
    dotClass: "bg-violet-500",
  },
  rose: {
    label: "Rose",
    badgeClass:
      "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    dotClass: "bg-rose-500",
  },
  blue: {
    label: "Blue",
    badgeClass:
      "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300",
    dotClass: "bg-blue-500",
  },
  indigo: {
    label: "Indigo",
    badgeClass:
      "border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
  },
  slate: {
    label: "Neutral",
    badgeClass: "border-border bg-muted/50 text-foreground",
    dotClass: "bg-slate-400",
  },
};

export function buildTagColorMap(
  tags: ReadonlyArray<{ name: string; color: string }> | undefined,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const t of tags ?? []) {
    map.set(t.name.trim().toLowerCase(), t.color);
  }
  return map;
}

export function getTagStyle(
  tagName: string,
  colorByTagLower?: Map<string, string>,
) {
  const key = colorByTagLower?.get(tagName.trim().toLowerCase()) ?? "slate";
  return TAG_COLORS[key] ?? TAG_COLORS.slate;
}

export function TagBadge({
  name,
  color,
  colorByTagLower,
  onRemove,
  compact = false,
  className,
}: {
  name: string;
  color?: string;
  colorByTagLower?: Map<string, string>;
  onRemove?: () => void;
  compact?: boolean;
  className?: string;
}) {
  const style =
    (color ? TAG_COLORS[color] : undefined) ??
    getTagStyle(name, colorByTagLower);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-border/55 bg-muted/45 font-medium leading-none text-muted-foreground",
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-[11px]",
        className,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", style.dotClass)} />
      <span className="max-w-[140px] truncate">{name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          aria-label={`Remove tag ${name}`}
          className="ml-0.5 cursor-pointer rounded p-0.5 text-muted-foreground/75 hover:bg-foreground/10 hover:text-foreground"
        >
          <X className="size-2.5" />
        </button>
      )}
    </span>
  );
}
