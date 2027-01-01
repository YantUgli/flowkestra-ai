import { useCallback, useEffect, useRef, useState } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { defaultMediaPlaceholder, type MediaKind } from "@/convex/lib/crm/media_rules.ts";
import { evaluateMetaWindow } from "@/convex/lib/whatsapp_rules.ts";

function toEpochMs(value?: string | number | null): number | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function formatWindowRemaining(remainingMs: number): string {
  const totalMins = Math.max(1, Math.floor(remainingMs / 60_000));
  const hours = Math.floor(totalMins / 60);
  if (hours >= 1) return `${hours}h`;
  return `${totalMins}m`;
}

const CLOSING_SOON_THRESHOLD_MS = 4 * 60 * 60 * 1000;

export type WhatsappWindowBadgeInfo = {
  status: "ctwa_72h" | "service_24h" | "template_required";
  tone: "emerald" | "amber" | "muted";
  label: string;
  tooltip: string;
  closed: boolean;
};

export function resolveWhatsappWindowBadge({
  lastInboundAt,
  ctwaFreeUntil,
  nowMs = Date.now(),
}: {
  lastInboundAt?: string | number | null;
  ctwaFreeUntil?: number | null;
  nowMs?: number;
}): WhatsappWindowBadgeInfo | null {
  const inboundMs = toEpochMs(lastInboundAt);
  const ctwaMs = toEpochMs(ctwaFreeUntil);
  if (inboundMs === undefined && ctwaMs === undefined) return null;

  const meta = evaluateMetaWindow({
    lastInboundAt: inboundMs,
    ctwaFreeUntil: ctwaMs,
    nowMs,
  });

  if (meta.status === "ctwa_72h") {
    const rem = formatWindowRemaining(meta.remainingMs);
    return {
      status: "ctwa_72h",
      tone: "emerald",
      label: `Free ${rem}`,
      tooltip: `72-hour Click-to-WhatsApp Ad Free Window is active (${rem} remaining). Free-form replies are free during this window.`,
      closed: false,
    };
  }

  if (meta.status === "service_24h") {
    const rem = formatWindowRemaining(meta.remainingMs);
    const closingSoon = meta.remainingMs < CLOSING_SOON_THRESHOLD_MS;
    return {
      status: "service_24h",
      tone: closingSoon ? "amber" : "emerald",
      label: `Free ${rem}`,
      tooltip: closingSoon
        ? `Free WhatsApp 24-hour reply window closing soon (${rem} left).`
        : `Free WhatsApp 24-hour reply window is open (${rem} left).`,
      closed: false,
    };
  }

  return {
    status: "template_required",
    tone: "muted",
    label: "0h",
    tooltip:
      "Free WhatsApp reply window ended (0h left). On Official Meta Cloud API, use an approved template to restart the chat.",
    closed: true,
  };
}

export const ACCEPT_MEDIA_EXTENSIONS =
  ".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.mp4,.webm,.mp3,.wav,.ogg,.m4a,.aac";

export type PendingMediaAttachment = {
  file: File;
  previewUrl: string | null;
  kind: MediaKind;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
};

export function formatFileSize(bytes?: number | null): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isDefaultMediaPlaceholder(
  content: string,
  kind?: MediaKind | null,
  fileName?: string | null,
): boolean {
  const trimmed = content.trim();
  if (!trimmed) return true;
  if (kind === "image") return trimmed === "[Photo]";
  if (kind === "audio") return trimmed === "[Voice note]";
  if (kind === "video") return trimmed === "[Video]";
  if (kind === "pdf" || kind === "document") {
    return (
      trimmed === "[Document]" ||
      trimmed === defaultMediaPlaceholder(kind, fileName ?? undefined) ||
      /^\[Document: [^\r\n]+\]$/.test(trimmed)
    );
  }
  return (
    trimmed === "[Photo]" ||
    trimmed === "[Voice note]" ||
    trimmed === "[Video]" ||
    trimmed === "[Document]" ||
    /^\[Document: [^\r\n]+\]$/.test(trimmed)
  );
}

export const LIST_WIDTH_KEY = "ga:crm-inbox-list-width";
export const DEFAULT_LIST_WIDTH = 270;
export const MIN_LIST_WIDTH = 210;
export const MAX_LIST_WIDTH = 380;

export const INSPECTOR_WIDTH_KEY = "ga:crm-inbox-inspector-width";
export const INSPECTOR_OPEN_KEY = "ga:crm-inbox-inspector-open";
export const DEFAULT_INSPECTOR_WIDTH = 240;
export const MIN_INSPECTOR_WIDTH = 180;
export const MAX_INSPECTOR_WIDTH = 420;

export type InboxFilter = "all" | "unread" | "needs_human" | "resolved" | "archived";
export type ComposerMode = "reply" | "whisper";

export type InboxCopilotCommand = {
  id: string;
  conversationId?: string;
  contactId?: string;
  search?: string;
  draftReply?: string;
};

export type ReplyToMessageTarget = {
  id: Id<"crmMessages">;
  preview: string;
  sender: string;
};

export type InboxTicketDraft = {
  contactId: Id<"crmContacts">;
  conversationId?: Id<"crmConversations">;
  title: string;
  description: string;
};

export type InboxConversationItem = FunctionReturnType<
  typeof api.crm.listConversations
>[number];
export type InboxPipeline = FunctionReturnType<typeof api.crm.listPipelines>[number];
export type InboxReceivingStatus = FunctionReturnType<
  typeof api.crm.getWhatsappReceivingStatus
>;
export type InboxMember = FunctionReturnType<
  typeof api.members.list
>["members"][number];
export type InboxWorkspaceTag = FunctionReturnType<
  typeof api.crm.listWorkspaceTags
>["tags"][number];
export type InboxThreadData = NonNullable<
  FunctionReturnType<typeof api.crm.getConversation>
>;
export type InboxInitialContactData = NonNullable<
  FunctionReturnType<typeof api.crm.getContact>
>;
export type InboxActiveContact =
  | NonNullable<InboxThreadData["contact"]>
  | NonNullable<InboxInitialContactData["contact"]>;
export type InboxConversationDoc = InboxThreadData["conversation"];
export type InboxMessageItem = InboxThreadData["messages"][number];
export type InboxQuickReplyItem = FunctionReturnType<
  typeof api.crm_inbox_plus.listQuickReplies
>[number];
export type InboxAssetsData = FunctionReturnType<
  typeof api.crm_inbox_plus.getInboxAssets
>;
export type InboxOpenTicket = FunctionReturnType<
  typeof api.crm_tickets.getOpenTicketsByContact
>[number];
export type InboxChannelItem = FunctionReturnType<
  typeof api.channels.listWorkspaceChannels
>["channels"][number];
export type InboxThreadChannel = InboxThreadData["channel"];
export type InboxChannelFilter = "all" | Id<"whatsappChannels">;
export type InboxMetaTemplateSelection = FunctionReturnType<
  typeof api.crm.listTemplates
>[number];

export function buildInboxMetaTemplateBodyParams(
  variables: readonly string[],
  contact?: {
    name?: string | null;
    company?: string | null;
    phone?: string | null;
  } | null,
): string[] {
  const safeName = contact?.name?.trim() || "there";
  const safeCompany = contact?.company?.trim() || "your team";
  const safePhone = contact?.phone?.trim() || "";
  return variables.map((rawVar, idx) => {
    const key = rawVar.trim().toLowerCase();
    if (
      key === "name" ||
      key === "first_name" ||
      key === "customer_name" ||
      key === "1"
    ) {
      return safeName;
    }
    if (key === "company" || key === "business" || key === "2") {
      return safeCompany;
    }
    if (key === "phone" || key === "3") {
      return safePhone || safeName;
    }
    return idx === 0 ? safeName : idx === 1 ? safeCompany : safeName;
  });
}

export function renderInboxMetaTemplatePreview(
  body: string,
  variables: readonly string[],
  contact?: {
    name?: string | null;
    company?: string | null;
    phone?: string | null;
  } | null,
): string {
  const params = buildInboxMetaTemplateBodyParams(variables, contact);
  const safeName = contact?.name?.trim() || "there";
  const safeCompany = contact?.company?.trim() || "your team";
  const safePhone = contact?.phone?.trim() || "";
  return body
    .replace(/\[\s*name\s*\]|\{\{\s*name\s*\}\}/gi, safeName)
    .replace(/\[\s*company\s*\]|\{\{\s*company\s*\}\}/gi, safeCompany)
    .replace(/\[\s*phone\s*\]|\{\{\s*phone\s*\}\}/gi, safePhone)
    .replace(/\{\{\s*(\d+)\s*\}\}/g, (_match, numStr: string) => {
      const idx = Number(numStr) - 1;
      if (idx >= 0 && idx < params.length) return params[idx]!;
      if (numStr === "1") return safeName;
      if (numStr === "2") return safeCompany;
      return safeName;
    });
}

export function getChannelDisplayName(ch: {
  label: string;
  department?: string;
}): string {
  const dept = ch.department?.trim();
  return dept || ch.label.trim() || "WhatsApp";
}

export function resolveChannelBadgeLabel({
  department,
  label,
  hasMultipleCrmLines,
}: {
  department?: string | null;
  label?: string | null;
  hasMultipleCrmLines: boolean;
}): string | null {
  const dept = department?.trim();
  if (dept) return dept;
  if (!hasMultipleCrmLines) return null;
  const cleanLabel = label?.trim();
  return cleanLabel || null;
}

export function getChannelStatusDotClass(
  status?: "disconnected" | "qr_ready" | "connected" | "error",
): string {
  if (status === "connected") return "bg-emerald-500";
  if (status === "qr_ready") return "bg-amber-500";
  if (status === "error") return "bg-red-500";
  return "bg-muted-foreground/45";
}

export const WHATSAPP_EMOJI_GROUPS: Array<{ label: string; emojis: string[] }> = [
  {
    label: "Smileys & Reactions",
    emojis: [
      "😀", "😁", "😂", "🤣", "😊", "😍", "🥰", "😎",
      "🤔", "😅", "🙏", "🥳", "😇", "😉", "😌", "🤝",
      "👏", "👍", "👎", "🔥", "❤️", "✨", "🎉", "✅",
    ],
  },
  {
    label: "Business & Sales",
    emojis: [
      "💼", "📄", "📊", "💰", "💳", "📅", "⏰", "📞",
      "📍", "🚀", "⚡", "💡", "📦", "🧾", "⭐", "🎯",
    ],
  },
];

export function clampWidth(
  n: number,
  defaultWidth: number,
  minWidth: number,
  maxWidth: number,
): number {
  if (!Number.isFinite(n)) return defaultWidth;
  return Math.min(maxWidth, Math.max(minWidth, Math.round(n)));
}

export function readStoredInspectorOpen(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(INSPECTOR_OPEN_KEY) === "true";
}

export function usePersistedColumnWidth({
  storageKey,
  defaultWidth,
  minWidth,
  maxWidth,
  handleSide,
}: {
  storageKey: string;
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  /** Which side of the panel hosts the drag handle ("right" for left column, "left" for right column). */
  handleSide: "left" | "right";
}) {
  const [width, setWidth] = useState<number>(() => {
    if (typeof window === "undefined") return defaultWidth;
    const raw = window.localStorage.getItem(storageKey);
    return raw
      ? clampWidth(Number(raw), defaultWidth, minWidth, maxWidth)
      : defaultWidth;
  });
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef(0);
  const startWidthRef = useRef(defaultWidth);

  const updateWidth = useCallback(
    (next: number) => {
      const clamped = clampWidth(next, defaultWidth, minWidth, maxWidth);
      setWidth(clamped);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey, String(clamped));
      }
    },
    [storageKey, defaultWidth, minWidth, maxWidth],
  );

  useEffect(() => {
    if (!dragging) return;
    const handleMove = (e: PointerEvent) => {
      const delta =
        handleSide === "right"
          ? e.clientX - startXRef.current
          : startXRef.current - e.clientX;
      updateWidth(startWidthRef.current + delta);
    };
    const handleUp = () => setDragging(false);

    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [dragging, handleSide, updateWidth]);

  const startDrag = useCallback(
    (clientX: number) => {
      startXRef.current = clientX;
      startWidthRef.current = width;
      setDragging(true);
    },
    [width],
  );

  return {
    width,
    minWidth,
    maxWidth,
    dragging,
    updateWidth,
    resetWidth: useCallback(
      () => updateWidth(defaultWidth),
      [defaultWidth, updateWidth],
    ),
    startDrag,
  };
}

export type PersistedColumnWidth = ReturnType<typeof usePersistedColumnWidth>;

export function formatCompactRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return "now";
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  return new Date(ts).toLocaleDateString();
}

export function formatMessageTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function exportChatAsText(
  messages: readonly InboxMessageItem[],
  contactName: string,
): void {
  const lines = messages.map((m) => {
    const who =
      m.direction === "inbound"
        ? (m.senderName ?? contactName)
        : (m.senderName ?? "Team");
    return `[${new Date(m.createdAt).toLocaleString()}] ${who}: ${m.content}`;
  });
  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `chat-${contactName.replace(/[^a-z0-9-_]+/gi, "_")}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
