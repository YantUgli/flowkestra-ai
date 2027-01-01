import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api.js";

export type WorkspaceChannelsData = FunctionReturnType<
  typeof api.channels.listWorkspaceChannels
>;
export type WorkspaceChannelItem = WorkspaceChannelsData["channels"][number];
export type WorkspaceAgentItem = WorkspaceChannelsData["agents"][number];
export type ChannelDetail = NonNullable<
  FunctionReturnType<typeof api.channels.getChannel>
>;
export type ChannelGroupItem = FunctionReturnType<
  typeof api.channels.listChannelGroups
>[number];
export type ChatReportItem = FunctionReturnType<
  typeof api.whatsapp_insights.listChatReports
>[number];

export type ChannelRole = "crm" | "backup" | "internal";
export type TransportMode = "qr" | "meta_cloud" | "meta_coexistence";
export type InsightsPreset = "30d" | "60d" | "90d" | "custom";

export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export const CHANNEL_ROLE_OPTIONS: Array<{
  value: ChannelRole;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: "crm",
    label: "Customer CRM",
    shortLabel: "CRM",
    description:
      "Answers customer DMs and saves every conversation inside Sales & Ops Inbox.",
  },
  {
    value: "backup",
    label: "Standby Backup",
    shortLabel: "Backup",
    description:
      "Stays paired and quiet until you promote it to Primary CRM.",
  },
  {
    value: "internal",
    label: "Internal Team",
    shortLabel: "Internal",
    description:
      "Private line for staff Q&A and approved WhatsApp groups (@mention only). Excluded from CRM.",
  },
];

export const HISTORY_IMPORT_OPTIONS = [
  { days: 30 as const, label: "Last 30 days", note: "Recommended" },
  { days: 60 as const, label: "Last 60 days", note: "2 months" },
  { days: 90 as const, label: "Last 90 days", note: "Full quarter" },
  { days: 0 as const, label: "Start fresh", note: "Skip import" },
];

export const TRAINING_KIND_LABELS: Record<
  "faq" | "objection_reply" | "playbook",
  string
> = {
  faq: "FAQ Answer",
  objection_reply: "Objection Reply",
  playbook: "Team Tip",
};

export function getRoleBadgeInfo(
  role: ChannelRole,
  isPrimary: boolean,
): { label: string; className: string } {
  if (role === "crm" && isPrimary) {
    return {
      label: "Primary CRM",
      className:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    };
  }
  if (role === "crm") {
    return {
      label: "Customer CRM",
      className: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    };
  }
  if (role === "backup") {
    return {
      label: "Backup",
      className:
        "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    };
  }
  return {
    label: "Internal Team",
    className:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  };
}

export function getStatusInfo(
  status: "disconnected" | "qr_ready" | "connected" | "error",
): { label: string; dotClass: string; textClass: string } {
  switch (status) {
    case "connected":
      return {
        label: "Connected",
        dotClass: "bg-emerald-500",
        textClass: "text-emerald-700 dark:text-emerald-400",
      };
    case "qr_ready":
      return {
        label: "Scan QR",
        dotClass: "bg-amber-500 animate-pulse",
        textClass: "text-amber-700 dark:text-amber-400",
      };
    case "error":
      return {
        label: "Needs attention",
        dotClass: "bg-destructive",
        textClass: "text-destructive",
      };
    default:
      return {
        label: "Disconnected",
        dotClass: "bg-muted-foreground/50",
        textClass: "text-muted-foreground",
      };
  }
}

export function describeTransport(mode: TransportMode): string {
  switch (mode) {
    case "meta_cloud":
      return "Official Meta Cloud API";
    case "meta_coexistence":
      return "WhatsApp Coexistence";
    default:
      return "QR / Linked Device";
  }
}

export function describeRouting(
  channel: Pick<
    WorkspaceChannelItem,
    "routingMode" | "defaultAgentId" | "allowedAgentIds"
  >,
  agentNameById: Map<string, string>,
): string {
  const lead = channel.defaultAgentId
    ? (agentNameById.get(channel.defaultAgentId) ?? "Unassigned")
    : "Unassigned";
  if (channel.routingMode === "team") {
    const count = channel.allowedAgentIds.length;
    return count > 0
      ? `${lead} + ${count} specialist${count === 1 ? "" : "s"}`
      : `Front-Desk: ${lead}`;
  }
  return `Single: ${lead}`;
}

export function toDateInputString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getPresetDateRange(preset: "30d" | "60d" | "90d"): {
  startDate: string;
  endDate: string;
} {
  const days = preset === "30d" ? 30 : preset === "60d" ? 60 : 90;
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (days - 1));
  return {
    startDate: toDateInputString(start),
    endDate: toDateInputString(end),
  };
}

export function formatFriendlyDate(value?: string): string {
  if (!value) return "";
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function parseTeamNumbersInput(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}
