/* eslint-disable @typescript-eslint/no-explicit-any */
import { fastapiFetch } from "./store.ts";

export const UNHANDLED = Symbol("UNHANDLED");

export function toCamelKey(k: string): string {
  return k.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

export function toDoc(row: any): any {
  if (!row || typeof row !== "object") return row;
  if (Array.isArray(row)) return row.map(toDoc);
  const out: Record<string, any> = {};
  for (const [k, val] of Object.entries(row)) {
    const ck = toCamelKey(k);
    out[ck] = val && typeof val === "object" ? toDoc(val) : val;
  }
  if (row.id !== undefined && out._id === undefined) {
    out._id = row.id;
  }
  if (out._creationTime === undefined) {
    const ts = row.created_at ? Date.parse(row.created_at) : Date.now();
    out._creationTime = Number.isFinite(ts) ? ts : Date.now();
  }
  return out;
}

export function asArray(val: any, ...keys: string[]): any[] {
  if (Array.isArray(val)) return val;
  if (val && typeof val === "object") {
    for (const k of [...keys, "items", "data", "rows"]) {
      if (Array.isArray(val[k])) return val[k];
    }
  }
  return [];
}

export async function safeGet<T = any>(path: string, fallback: T): Promise<T> {
  try {
    return await fastapiFetch<T>(path);
  } catch {
    return fallback;
  }
}

export function cleanBody(obj: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function extractId(res: any): any {
  if (res && typeof res === "object") {
    return res.id ?? res._id ?? res;
  }
  return res;
}

/** Reads agent fields that the server stores inside `config`, with top-level values taking precedence. */
export function pickAgentConfigFields(raw: Record<string, any>): {
  outcome: string;
  handoffOwner: string;
  managerUserId: string | undefined;
  useWorkspaceDefaults: boolean;
} {
  const cfg =
    raw.config && typeof raw.config === "object" && !Array.isArray(raw.config)
      ? raw.config
      : {};
  const outcome = raw.outcome !== undefined ? raw.outcome : cfg.outcome;
  const handoffOwner = raw.handoffOwner !== undefined ? raw.handoffOwner : cfg.handoffOwner;
  const managerUserId = raw.managerUserId !== undefined ? raw.managerUserId : cfg.managerUserId;
  const useWorkspaceDefaults =
    raw.useWorkspaceDefaults !== undefined ? raw.useWorkspaceDefaults : cfg.useWorkspaceDefaults;
  return {
    outcome: typeof outcome === "string" ? outcome : "",
    handoffOwner: typeof handoffOwner === "string" ? handoffOwner : "",
    managerUserId:
      typeof managerUserId === "string" && managerUserId.trim() ? managerUserId : undefined,
    useWorkspaceDefaults: typeof useWorkspaceDefaults === "boolean" ? useWorkspaceDefaults : false,
  };
}

const BACKGROUND_CALLS = new Set([
  "crm:ensureDefaults",
  "crm:markConversationRead",
  "crm_copilot:markFollowDirectiveApplied",
  "documents:ensureStarterTemplates",
  "facilitator:markPhoneViewed",
  "landing_pages:recordLandingPageView",
  "marketing:ensureMarketingProjects",
  "onboarding:endTour",
  "onboarding:markKnowledgePushed",
  "onboarding:stepTour",
  "projects:ensureBoardTab",
  "rooms:markGuidedPopupApplied",
  "rooms:markWorkspaceNavApplied",
  "rooms:setCurrentPresenter",
]);

/** Calls the screens make by themselves. They may be skipped quietly, unlike something the user clicked. */
export function isBackgroundCall(rpcKey: string): boolean {
  return BACKGROUND_CALLS.has(rpcKey);
}

export class NotAvailableError extends Error {
  constructor() {
    super("Fitur ini belum tersedia di server. Tidak ada yang disimpan.");
    this.name = "NotAvailableError";
  }
}
