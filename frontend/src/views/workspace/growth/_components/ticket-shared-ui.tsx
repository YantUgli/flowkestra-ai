import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  CreditCard,
  Flame,
  HelpCircle,
  Package,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { cn } from "@/lib/utils.ts";

export type TicketStage =
  | "new"
  | "ai_investigating"
  | "waiting_customer"
  | "escalated_human"
  | "resolved";

export type TicketPriority = "urgent" | "high" | "medium" | "low";

export type TicketCategory =
  | "billing_refund"
  | "delivery"
  | "technical"
  | "complaint"
  | "general";

export type TicketSource =
  | "whatsapp"
  | "chatbot"
  | "manual"
  | "ai_copilot";

export const TICKET_STAGES: ReadonlyArray<{
  id: TicketStage;
  name: string;
  color: string;
  description: string;
}> = [
  {
    id: "new",
    name: "New Ticket",
    color: "#64748b",
    description: "Freshly logged customer issues",
  },
  {
    id: "ai_investigating",
    name: "AI Investigating",
    color: "#3b82f6",
    description: "AI is assisting or collecting info",
  },
  {
    id: "waiting_customer",
    name: "Waiting on Customer",
    color: "#f59e0b",
    description: "Replied and awaiting customer response",
  },
  {
    id: "escalated_human",
    name: "Escalated / Human",
    color: "#ef4444",
    description: "Refunds, disputes & escalations requiring review",
  },
  {
    id: "resolved",
    name: "Resolved",
    color: "#10b981",
    description: "Issue confirmed resolved",
  },
];

export const TICKET_PRIORITY_META: Record<
  TicketPriority,
  {
    label: string;
    badgeClass: string;
    slaLabel: string;
  }
> = {
  urgent: {
    label: "Urgent",
    badgeClass:
      "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300",
    slaLabel: "1h SLA",
  },
  high: {
    label: "High",
    badgeClass:
      "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
    slaLabel: "4h SLA",
  },
  medium: {
    label: "Medium",
    badgeClass:
      "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300",
    slaLabel: "12h SLA",
  },
  low: {
    label: "Low",
    badgeClass:
      "border-slate-400/40 bg-slate-500/10 text-muted-foreground",
    slaLabel: "24h SLA",
  },
};

export const TICKET_CATEGORY_META: Record<
  TicketCategory,
  {
    label: string;
    Icon: typeof CreditCard;
  }
> = {
  billing_refund: { label: "Billing / Refund", Icon: CreditCard },
  delivery: { label: "Delivery", Icon: Package },
  technical: { label: "Technical", Icon: Wrench },
  complaint: { label: "Complaint", Icon: ShieldAlert },
  general: { label: "General", Icon: HelpCircle },
};

export function TicketPriorityBadge({
  priority,
  compact = false,
}: {
  priority: TicketPriority;
  compact?: boolean;
}) {
  const meta = TICKET_PRIORITY_META[priority] ?? TICKET_PRIORITY_META.medium;
  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1 font-medium",
        compact ? "px-1.5 py-0 text-[10px]" : "px-2 py-0.5 text-[11px]",
        meta.badgeClass,
      )}
    >
      {priority === "urgent" && <Flame className="size-2.5" />}
      <span>{meta.label}</span>
    </Badge>
  );
}

export function TicketCategoryBadge({
  category,
  compact = false,
}: {
  category: TicketCategory;
  compact?: boolean;
}) {
  const meta = TICKET_CATEGORY_META[category] ?? TICKET_CATEGORY_META.general;
  const Icon = meta.Icon;
  return (
    <Badge
      variant="secondary"
      className={cn(
        "gap-1 font-normal",
        compact ? "px-1.5 py-0 text-[10px]" : "px-2 py-0.5 text-[11px]",
      )}
    >
      <Icon className="size-2.5" />
      <span>{meta.label}</span>
    </Badge>
  );
}

export function TicketStagePill({
  stage,
  onChangeStage,
  compact = false,
}: {
  stage: TicketStage;
  onChangeStage?: (next: TicketStage) => void | Promise<void>;
  compact?: boolean;
}) {
  const current =
    TICKET_STAGES.find((s) => s.id === stage) ?? TICKET_STAGES[0]!;

  if (!onChangeStage) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border bg-background px-2 py-0.5 font-medium",
          compact ? "text-[10px]" : "text-xs",
        )}
      >
        <span
          className="size-2 rounded-full"
          style={{ backgroundColor: current.color }}
        />
        <span>{current.name}</span>
      </span>
    );
  }

  return (
    <Select
      value={stage}
      onValueChange={(v) => void onChangeStage(v as TicketStage)}
    >
      <SelectTrigger
        size="sm"
        className={cn(
          "w-auto gap-1.5 rounded-full border bg-background px-2.5 font-medium shadow-none",
          compact ? "h-6 text-[10px]" : "h-7 text-xs",
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TICKET_STAGES.map((s) => (
          <SelectItem key={s.id} value={s.id}>
            <span className="flex items-center gap-2">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span>{s.name}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function TicketSlaBadge({
  slaDueAt,
  resolvedAt,
  compact = false,
}: {
  slaDueAt: string;
  resolvedAt?: string;
  compact?: boolean;
}) {
  if (resolvedAt) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 font-medium text-emerald-700 dark:text-emerald-300",
          compact ? "px-1.5 py-0 text-[10px]" : "px-2 py-0.5 text-[11px]",
        )}
      >
        <CheckCircle2 className="size-2.5" />
        <span>Resolved</span>
      </span>
    );
  }

  const dueMs = Date.parse(slaDueAt);
  if (Number.isNaN(dueMs)) return null;
  const diffMs = dueMs - Date.now();
  const absMins = Math.max(1, Math.round(Math.abs(diffMs) / 60_000));

  const formatSpan = (mins: number) => {
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hours < 24) return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
    const days = Math.floor(hours / 24);
    return `${days}d`;
  };

  if (diffMs < 0) {
    return (
      <span
        title={`SLA due at ${new Date(dueMs).toLocaleString()}`}
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 font-medium text-rose-700 dark:text-rose-300",
          compact ? "px-1.5 py-0 text-[10px]" : "px-2 py-0.5 text-[11px]",
        )}
      >
        <AlertTriangle className="size-2.5" />
        <span>Overdue {formatSpan(absMins)}</span>
      </span>
    );
  }

  const isWarning = diffMs < 60 * 60_000;
  return (
    <span
      title={`SLA due at ${new Date(dueMs).toLocaleString()}`}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border font-medium",
        isWarning
          ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
        compact ? "px-1.5 py-0 text-[10px]" : "px-2 py-0.5 text-[11px]",
      )}
    >
      <Clock className="size-2.5" />
      <span>{formatSpan(absMins)} left</span>
    </span>
  );
}

export function TicketSourceChip({
  source,
  createdByAi,
}: {
  source: TicketSource;
  createdByAi: boolean;
}) {
  const sourceLabel =
    source === "whatsapp"
      ? "WhatsApp"
      : source === "chatbot"
        ? "AI Chatbot"
        : source === "ai_copilot"
          ? "AI Co-Pilot"
          : "Manual";
  return (
    <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
      {createdByAi && <Bot className="size-3 text-sky-500" />}
      <span>{createdByAi ? `AI · ${sourceLabel}` : sourceLabel}</span>
    </span>
  );
}

export function formatResolutionDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return "—";
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.round((minutes / 60) * 10) / 10;
  return `${hrs}h`;
}
