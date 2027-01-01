import type {
  ContactFieldDefinition,
  ContactFieldType,
} from "@/convex/lib/crm/shared.ts";

export function formatDealMoney(value?: number, currency = "USD"): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "";
  const code = (currency || "USD").trim().toUpperCase();
  if (code === "IDR") {
    return `Rp ${Math.round(value).toLocaleString("en-US")}`;
  }
  if (code === "USD") {
    return `$${value.toLocaleString("en-US")}`;
  }
  return `${code} ${value.toLocaleString("en-US")}`;
}

export type WhatsappWindowState = {
  state: "open" | "closing_soon" | "closed" | "unknown";
  label: string;
  remainingMs: number;
};

const WINDOW_24H_MS = 24 * 60 * 60 * 1000;
const CLOSING_SOON_MS = 2 * 60 * 60 * 1000;

export function computeWhatsappWindow(
  lastInboundAt?: string | null,
  nowMs = Date.now(),
): WhatsappWindowState {
  if (!lastInboundAt) {
    return {
      state: "unknown",
      label: "No inbound msg",
      remainingMs: 0,
    };
  }
  const inboundMs = Date.parse(lastInboundAt);
  if (Number.isNaN(inboundMs)) {
    return { state: "unknown", label: "Window unknown", remainingMs: 0 };
  }
  const remainingMs = inboundMs + WINDOW_24H_MS - nowMs;
  if (remainingMs <= 0) {
    return {
      state: "closed",
      label: "24h closed (Template)",
      remainingMs: 0,
    };
  }
  const totalMins = Math.max(1, Math.floor(remainingMs / 60_000));
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const timeText = hours >= 1 ? `${hours}h${mins > 0 ? ` ${mins}m` : ""} left` : `${mins}m left`;

  if (remainingMs <= CLOSING_SOON_MS) {
    return {
      state: "closing_soon",
      label: `Closing · ${timeText}`,
      remainingMs,
    };
  }
  return {
    state: "open",
    label: `24h Open · ${timeText}`,
    remainingMs,
  };
}

export function filterSlashQuickReplies<
  T extends { shortcut: string; title: string; body: string },
>(items: T[], draftText: string): T[] {
  if (!draftText.startsWith("/")) return [];
  const afterSlash = draftText.slice(1);
  if (/\s/.test(afterSlash)) return [];
  const q = afterSlash.trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    (item) =>
      item.shortcut.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.body.toLowerCase().includes(q),
  );
}

export function fillQuickReplyVars(
  body: string,
  vars: { name?: string; company?: string; phone?: string },
): string {
  const fullName = vars.name?.trim() || "there";
  const firstName = fullName.split(/\s+/)[0] || fullName;
  const company = vars.company?.trim() || "your team";
  const phone = vars.phone?.trim() ? `+${vars.phone.replace(/^\+/, "")}` : "";
  return body
    .replace(/\{\{\s*(?:name|contact_name|full_name)\s*\}\}/gi, fullName)
    .replace(/\{\{\s*first_name\s*\}\}/gi, firstName)
    .replace(/\{\{\s*company\s*\}\}/gi, company)
    .replace(/\{\{\s*phone\s*\}\}/gi, phone);
}

const RESERVED_FIELD_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const CONTACT_FIELD_TYPE_OPTIONS: ReadonlyArray<{
  value: ContactFieldType;
  label: string;
}> = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown" },
  { value: "url", label: "URL" },
];

export const CONTACT_FIELD_TYPE_LABELS: Record<ContactFieldType, string> = {
  text: "Text",
  number: "Number",
  date: "Date",
  select: "Dropdown",
  url: "URL",
};

/**
 * Converts a human-readable label into a valid CRM custom field key
 * matching `^[a-z][a-z0-9_]{0,39}$`.
 */
export function normalizeCustomFieldKey(label: string): string {
  const cleaned = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");

  let key = cleaned || "field";
  if (!/^[a-z]/.test(key) || RESERVED_FIELD_KEYS.has(key)) {
    key = `f_${key}`;
  }
  return key.slice(0, 40).replace(/_+$/g, "") || "field";
}

/**
 * Generates a unique custom field key from `label` that does not collide with `existingKeys`.
 */
export function createUniqueCustomFieldKey(
  label: string,
  existingKeys: ReadonlySet<string>,
): string {
  const base = normalizeCustomFieldKey(label);
  if (!existingKeys.has(base)) return base;

  let index = 2;
  while (index < 10_000) {
    const suffix = `_${index}`;
    const candidate = `${base.slice(0, 40 - suffix.length)}${suffix}`;
    if (!existingKeys.has(candidate)) return candidate;
    index += 1;
  }
  return `${base.slice(0, 32)}_${Date.now().toString().slice(-7)}`;
}

/** Returns custom field definitions sorted stably by `order`. */
export function sortContactFieldDefinitions(
  defs: readonly ContactFieldDefinition[] | undefined,
): ContactFieldDefinition[] {
  if (!defs || defs.length === 0) return [];
  return defs.slice().sort((a, b) => a.order - b.order);
}

/** Formats an ISO timestamp into a compact relative age string (e.g. "2h ago"). */
export function formatRelativeTime(iso?: string): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "—";
  const diffMs = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

/** Converts a name or label into a URL-safe slug (max 80 chars by default). */
export function slugify(value: string, maxLength = 80): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength);
}

/** Returns true if a CRM task due date (YYYY-MM-DD or ISO timestamp) is in the past. */
export function isTaskOverdue(dueAt?: string, nowMs = Date.now()): boolean {
  if (!dueAt) return false;
  const trimmed = dueAt.trim();
  if (!trimmed) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split("-").map(Number);
    const endOfDay = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
    return endOfDay < nowMs;
  }
  const ts = Date.parse(trimmed);
  return !Number.isNaN(ts) && ts < nowMs;
}

/** Extracts up to 2 uppercase initials from a name or label. */
export function getInitials(name: string, fallback = "?"): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

const SHORT_MONTH_DAY_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

/**
 * Formats an ISO timestamp into a human-friendly "Updated ..." status label
 * (e.g., "Updated just now", "Updated 15m ago", "Updated today", "Live · Updated yesterday").
 */
export function formatUpdatedLabel(
  iso: string | undefined,
  status?: "live" | "draft" | "todo",
  nowMs = Date.now(),
): string {
  if (status === "todo" && !iso) return "Not started";
  const fallback = status === "live" ? "Live" : status ? "Drafting" : "Not updated";
  if (!iso) return fallback;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return fallback;

  const diffMs = Math.max(0, nowMs - parsed);
  const diffMins = Math.floor(diffMs / 60_000);
  let relative: string;
  if (diffMins < 2) {
    relative = "Updated just now";
  } else if (diffMins < 60) {
    relative = `Updated ${diffMins}m ago`;
  } else {
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) {
      relative = "Updated today";
    } else {
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays === 1) {
        relative = "Updated yesterday";
      } else if (diffDays < 14) {
        relative = `Updated ${diffDays} days ago`;
      } else {
        relative = `Updated ${SHORT_MONTH_DAY_FORMATTER.format(new Date(parsed))}`;
      }
    }
  }
  return status === "live" ? `Live · ${relative}` : relative;
}
