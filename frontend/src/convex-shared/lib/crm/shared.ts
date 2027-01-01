import { ConvexError } from "convex/values";
import type { Id } from "../../_generated/dataModel";
import { cleanText } from "../validation";

export const DEFAULT_ESCALATION_KEYWORDS = [
  "refund",
  "complaint",
  "angry",
  "human",
  "manager",
  "speak to someone",
  "cancel",
  "urgent",
];

export const DEFAULT_CURRENCY = "USD";
export const DEFAULT_DEVICE_ALERT_WAIT_SECONDS = 120;
export const DEFAULT_DEVICE_ALERT_COOLDOWN_MINUTES = 30;
export const DEFAULT_BROADCAST_INTERVAL_SECONDS = 8;
export const DEFAULT_BROADCAST_JITTER_ENABLED = true;
export const DEFAULT_BROADCAST_DAILY_LIMIT_ENABLED = true;
export const DEFAULT_BROADCAST_DAILY_LIMIT = 50;
export const DEFAULT_BROADCAST_TIMEZONE_OFFSET_MINUTES = 420;

export const TAG_COLOR_OPTIONS = [
  "emerald",
  "sky",
  "amber",
  "violet",
  "rose",
  "blue",
  "indigo",
  "slate",
] as const;

export type TagColorOption = (typeof TAG_COLOR_OPTIONS)[number];

export const DEFAULT_TAG_DEFINITIONS: Array<{
  name: string;
  color: TagColorOption;
}> = [
  { name: "New Customer", color: "emerald" },
  { name: "New Order", color: "sky" },
  { name: "Follow Up", color: "amber" },
  { name: "Paid", color: "violet" },
  { name: "VIP", color: "rose" },
  { name: "Leads", color: "blue" },
  { name: "Enterprise", color: "indigo" },
];

const LEGACY_LABEL_NORMALIZATION: Record<string, string> = {
  "new customer": "New Customer",
  "new order": "New Order",
  "follow up": "Follow Up",
  paid: "Paid",
  vip: "VIP",
};

export function normalizeLegacyLabel(raw: string): string {
  const cleaned = raw.trim().slice(0, 40);
  if (!cleaned) return "";
  return LEGACY_LABEL_NORMALIZATION[cleaned.toLowerCase()] ?? cleaned;
}

export function mergeUnifiedTags(
  contactTags: string[],
  legacyLabels?: string[],
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const raw of [...contactTags, ...(legacyLabels ?? [])]) {
    const normalized = normalizeLegacyLabel(raw);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(normalized);
    if (merged.length >= 20) break;
  }
  return merged;
}

export const OPT_OUT_KEYWORDS = [
  "stop",
  "unsubscribe",
  "berhenti",
  "opt out",
  "optout",
  "batal",
  "quit",
] as const;

export const OPT_IN_KEYWORDS = [
  "start",
  "subscribe",
  "lanjut",
  "resubscribe",
  "opt in",
  "optin",
] as const;

export function detectOptOutKeyword(text: string): string | null {
  const normalized = text
    .trim()
    .toLowerCase()
    .replace(/[!.,?]+$/g, "")
    .replace(/\s+/g, " ");
  if (!normalized) return null;
  for (const kw of OPT_OUT_KEYWORDS) {
    if (normalized === kw) return kw;
  }
  return null;
}

export function detectOptInKeyword(text: string): string | null {
  const normalized = text
    .trim()
    .toLowerCase()
    .replace(/[!.,?]+$/g, "")
    .replace(/\s+/g, " ");
  if (!normalized) return null;
  for (const kw of OPT_IN_KEYWORDS) {
    if (normalized === kw) return kw;
  }
  return null;
}

export function extractTemplateVariables(body: string): string[] {
  const vars = new Set<string>();
  const curlyRe = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  const bracketRe = /\[\s*([a-zA-Z0-9_]+)\s*\]/g;
  let m: RegExpExecArray | null;
  while ((m = curlyRe.exec(body)) !== null) {
    if (m[1]) vars.add(m[1].toLowerCase());
  }
  while ((m = bracketRe.exec(body)) !== null) {
    if (m[1]) vars.add(m[1].toLowerCase());
  }
  return Array.from(vars);
}

export const DELIVERY_RANK: Record<string, number> = {
  queued: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 1,
};

export const DEFAULT_STAGES = [
  { id: "new_lead", name: "New Lead", color: "#6366f1", order: 0 },
  { id: "contacted", name: "Contacted", color: "#0ea5e9", order: 1 },
  { id: "qualified", name: "Qualified", color: "#f59e0b", order: 2 },
  { id: "proposal", name: "Proposal", color: "#8b5cf6", order: 3 },
  { id: "won", name: "Won", color: "#10b981", order: 4 },
  { id: "lost", name: "Lost", color: "#64748b", order: 5 },
];

export function normalizePhone(raw?: string): string | undefined {
  if (!raw) return undefined;
  const digits = raw.replace(/\D/g, "");
  return digits.length > 0 ? digits.slice(0, 24) : undefined;
}

export function jidToPhone(
  jid: string,
  explicitPhone?: string,
): string | undefined {
  const fromExplicit = normalizePhone(explicitPhone);
  if (fromExplicit) return fromExplicit;
  const lower = jid.toLowerCase();
  // Never interpret WhatsApp internal privacy IDs (@lid), group JIDs, or broadcasts as phone numbers.
  if (
    lower.endsWith("@lid") ||
    lower.endsWith("@g.us") ||
    lower.endsWith("@broadcast")
  ) {
    return undefined;
  }
  const raw = (jid.split("@")[0] ?? "").split(":")[0] ?? "";
  return normalizePhone(raw);
}

export function cleanOptionalText(
  value: string | undefined,
  field: string,
  max: number,
): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return cleanText(trimmed, field, { min: 1, max });
}

export function cleanTagColor(color: string | undefined): TagColorOption {
  const lowered = (color ?? "").trim().toLowerCase();
  if ((TAG_COLOR_OPTIONS as readonly string[]).includes(lowered)) {
    return lowered as TagColorOption;
  }
  return "slate";
}

export function cleanTags(tags: string[] | undefined): string[] {
  if (!tags) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const cleaned = normalizeLegacyLabel(raw);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= 20) break;
  }
  return result;
}

export function cleanKeywords(keywords: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of keywords) {
    const cleaned = raw.trim().toLowerCase().slice(0, 60);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= 50) break;
  }
  return result;
}

export function cleanAlertNumbers(numbers: string[] | undefined): string[] {
  if (!numbers) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of numbers) {
    const normalized = normalizePhone(raw);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
    if (result.length >= 20) break;
  }
  return result;
}

export function clampInt(
  value: number | undefined,
  min: number,
  max: number,
  fallback: number,
): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function assertSameWorkspace<
  T extends { workspaceId: Id<"workspaces"> },
>(
  doc: T | null,
  expectedWorkspaceId: Id<"workspaces"> | undefined,
  label: string,
): T {
  if (!doc) {
    throw new ConvexError({ code: "NOT_FOUND", message: `${label} not found` });
  }
  if (expectedWorkspaceId && doc.workspaceId !== expectedWorkspaceId) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: `${label} does not belong to this workspace`,
    });
  }
  return doc;
}

export const MAX_CONTACT_FIELD_DEFINITIONS = 20;
export const MAX_CONTACT_CUSTOM_FIELD_VALUE_LENGTH = 500;
export const MAX_CONTACT_CUSTOM_FIELD_OPTIONS = 25;
const MAX_CONTACT_CUSTOM_FIELDS_KEYS = 25;
const MAX_CONTACT_CUSTOM_FIELD_KEY_LENGTH = 60;
const RESERVED_RECORD_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export type ContactFieldType = "text" | "number" | "date" | "select" | "url";

export type ContactFieldDefinition = {
  key: string;
  label: string;
  type: ContactFieldType;
  options?: string[];
  required?: boolean;
  order: number;
};

const VALID_CONTACT_FIELD_TYPES = new Set<ContactFieldType>([
  "text",
  "number",
  "date",
  "select",
  "url",
]);

/** Validates and normalizes a workspace custom contact field key (snake_case, max 40 chars). */
export function cleanContactFieldKey(raw: string): string {
  const normalized = raw.trim().toLowerCase();
  if (RESERVED_RECORD_KEYS.has(normalized)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Field key "${normalized}" is reserved`,
    });
  }
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(normalized)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message:
        "Field key must start with a lowercase letter and contain only letters, numbers, or underscores (max 40 characters)",
    });
  }
  return normalized;
}

/** Validates and normalizes workspace custom contact field definitions. */
export function cleanContactFieldDefinitions(
  defs: ContactFieldDefinition[],
): ContactFieldDefinition[] {
  if (defs.length > MAX_CONTACT_FIELD_DEFINITIONS) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `At most ${MAX_CONTACT_FIELD_DEFINITIONS} custom fields are allowed`,
    });
  }

  const seenKeys = new Set<string>();
  const cleaned: ContactFieldDefinition[] = [];

  for (let idx = 0; idx < defs.length; idx++) {
    const def = defs[idx]!;
    const key = cleanContactFieldKey(def.key);
    if (seenKeys.has(key)) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: `Duplicate custom field key "${key}"`,
      });
    }
    seenKeys.add(key);

    const label = cleanText(def.label, "Field label", { min: 1, max: 48 });
    if (!VALID_CONTACT_FIELD_TYPES.has(def.type)) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: `Unsupported field type "${String(def.type)}"`,
      });
    }

    let options: string[] | undefined;
    if (def.type === "select") {
      const seenOpts = new Set<string>();
      const deduped: string[] = [];
      for (const rawOpt of def.options ?? []) {
        const trimmed = rawOpt.trim();
        if (!trimmed) continue;
        const cleanOpt = cleanText(trimmed, "Select option", { min: 1, max: 60 });
        if (seenOpts.has(cleanOpt)) continue;
        seenOpts.add(cleanOpt);
        deduped.push(cleanOpt);
      }
      if (deduped.length === 0) {
        throw new ConvexError({
          code: "BAD_REQUEST",
          message: `Select field "${label}" requires at least 1 option`,
        });
      }
      if (deduped.length > MAX_CONTACT_CUSTOM_FIELD_OPTIONS) {
        throw new ConvexError({
          code: "BAD_REQUEST",
          message: `Select field "${label}" can have at most ${MAX_CONTACT_CUSTOM_FIELD_OPTIONS} options`,
        });
      }
      options = deduped;
    }

    cleaned.push({
      key,
      label,
      type: def.type,
      ...(options ? { options } : {}),
      ...(def.required !== undefined ? { required: Boolean(def.required) } : {}),
      order: idx,
    });
  }

  return cleaned;
}

/**
 * Validates and sanitizes contact custom field values against workspace definitions.
 * Empty values delete keys from the returned map; arbitrary existing Lead Form keys
 * (<= 60 chars, non-reserved) are preserved safely.
 */
export function sanitizeContactCustomFields(
  input: Record<string, string>,
  definitions: ContactFieldDefinition[],
  existingCustomFields?: Record<string, string>,
): Record<string, string> {
  const defByKey = new Map<string, ContactFieldDefinition>(
    definitions.map((d) => [d.key, d]),
  );
  const result: Record<string, string> = {};

  for (const [rawKey, rawVal] of Object.entries(input)) {
    const key = rawKey.trim();
    if (!key) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: "Custom field key is required",
      });
    }
    if (RESERVED_RECORD_KEYS.has(key)) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: `Custom field key "${key}" is reserved`,
      });
    }
    if (key.length > MAX_CONTACT_CUSTOM_FIELD_KEY_LENGTH) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: `Custom field key must be ${MAX_CONTACT_CUSTOM_FIELD_KEY_LENGTH} characters or fewer`,
      });
    }

    const trimmedVal = rawVal.trim();
    if (!trimmedVal) {
      continue;
    }

    const val = cleanText(trimmedVal, `Custom field "${key}"`, {
      min: 1,
      max: MAX_CONTACT_CUSTOM_FIELD_VALUE_LENGTH,
    });

    const def = defByKey.get(key);
    if (def) {
      if (def.type === "number" && !Number.isFinite(Number(val))) {
        throw new ConvexError({
          code: "BAD_REQUEST",
          message: `${def.label} must be a valid number`,
        });
      }
      if (def.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(val)) {
        throw new ConvexError({
          code: "BAD_REQUEST",
          message: `${def.label} must be a valid date (YYYY-MM-DD)`,
        });
      }
      if (def.type === "url" && !/^https?:\/\/.+/i.test(val)) {
        throw new ConvexError({
          code: "BAD_REQUEST",
          message: `${def.label} must start with https:// or http://`,
        });
      }
      if (def.type === "select") {
        const prevVal =
          existingCustomFields &&
          Object.prototype.hasOwnProperty.call(existingCustomFields, key)
            ? existingCustomFields[key]
            : undefined;
        if (val !== prevVal && !(def.options ?? []).includes(val)) {
          throw new ConvexError({
            code: "BAD_REQUEST",
            message: `${def.label} must be one of the configured options`,
          });
        }
      }
    }

    if (
      !Object.prototype.hasOwnProperty.call(result, key) &&
      Object.keys(result).length >= MAX_CONTACT_CUSTOM_FIELDS_KEYS
    ) {
      throw new ConvexError({
        code: "BAD_REQUEST",
        message: `Contacts can have at most ${MAX_CONTACT_CUSTOM_FIELDS_KEYS} custom fields`,
      });
    }
    result[key] = val;
  }

  return result;
}
