export const MAX_UNTRUSTED_PAYLOAD_CHARS = 8_000;
export const MAX_WEBHOOK_BODY_BYTES = 65_536;
export const WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS = 300;

export function generateWebhookSecret(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `trg_${hex}`;
}

export function maskWebhookSecret(secret?: string): string | null {
  if (!secret || secret.length < 6) return secret ? "trg_••••" : null;
  return `${secret.slice(0, 4)}••••${secret.slice(-4)}`;
}

export function buildTriggerWebhookUrl(triggerId: string): string {
  const base = (process.env.CONVEX_SITE_URL ?? "").trim().replace(/\/+$/, "");
  return `${base}/webhooks/triggers/${triggerId}`;
}

export async function sha256Bytes(text: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return new Uint8Array(digest);
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = await sha256Bytes(text);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time byte-array equality check (prevents secret timing side-channels). */
export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}

/** Constant-time string verification via fixed-length SHA-256 digests. */
export async function timingSafeEqualHashed(expected: string, candidate: string): Promise<boolean> {
  const [a, b] = await Promise.all([sha256Bytes(expected), sha256Bytes(candidate)]);
  return timingSafeEqualBytes(a, b);
}

export async function verifyWebhookAuth(params: {
  expectedSecret?: string;
  headerSecret?: string;
  signatureHeader?: string;
  timestampHeader?: string;
  rawBody: string;
  nowMs?: number;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const expected = params.expectedSecret?.trim();
  if (!expected) return { ok: false, reason: "Missing configured secret" };

  if (params.signatureHeader) {
    const match = params.signatureHeader.trim().match(/^sha256=([0-9a-f]{64})$/i);
    if (!match) return { ok: false, reason: "Malformed signature header" };
    const providedHex = match[1]!.toLowerCase();

    const tsRaw = params.timestampHeader?.trim();
    if (tsRaw) {
      const tsSec = Number(tsRaw);
      const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
      if (!Number.isFinite(tsSec) || Math.abs(nowSec - tsSec) > WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS) {
        return { ok: false, reason: "Stale or invalid webhook timestamp" };
      }
    }

    const signedPayload = tsRaw ? `${tsRaw}.${params.rawBody}` : params.rawBody;
    const expectedHex = await hmacSha256Hex(expected, signedPayload);
    const matched = await timingSafeEqualHashed(expectedHex, providedHex);
    return matched ? { ok: true } : { ok: false, reason: "Signature mismatch" };
  }

  const candidate = params.headerSecret?.trim();
  if (!candidate) return { ok: false, reason: "Missing webhook secret" };
  const matched = await timingSafeEqualHashed(expected, candidate);
  return matched ? { ok: true } : { ok: false, reason: "Secret mismatch" };
}

/**
 * Strips delimiter breakout tags, caps length, and wraps external webhook/event
 * text inside `<untrusted_webhook_payload>` for placement strictly in the user turn.
 */
export function wrapUntrustedTriggerPayload(raw: string): string {
  const stripped = raw
    .replace(/<\/?untrusted_webhook_payload\b[^>]*>/gi, "")
    .slice(0, MAX_UNTRUSTED_PAYLOAD_CHARS);
  return `<untrusted_webhook_payload>\n${stripped}\n</untrusted_webhook_payload>`;
}

export const TRIGGER_RUN_RESULT_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    output: { type: "string" },
    proposedAction: {
      type: "object",
      additionalProperties: false,
      properties: {
        kind: {
          type: "string",
          enum: ["none", "send_whatsapp_team", "post_room_message", "create_crm_task"],
        },
        title: { type: "string" },
        summary: { type: "string" },
        content: { type: "string" },
        targetPhone: { type: ["string", "null"] },
        roomId: { type: ["string", "null"] },
        contactId: { type: ["string", "null"] },
      },
      required: ["kind", "title", "summary", "content", "targetPhone", "roomId", "contactId"],
    },
  },
  required: ["summary", "output", "proposedAction"],
};

export type TriggerProposedActionKind =
  | "none"
  | "send_whatsapp_team"
  | "post_room_message"
  | "create_crm_task";

export type ParsedTriggerRunResult = {
  summary: string;
  output: string;
  proposedAction: {
    kind: TriggerProposedActionKind;
    title: string;
    summary: string;
    content: string;
    targetPhone?: string;
    roomId?: string;
    contactId?: string;
  };
};

const VALID_PROPOSED_KINDS = new Set<TriggerProposedActionKind>([
  "none",
  "send_whatsapp_team",
  "post_room_message",
  "create_crm_task",
]);

export function parseTriggerRunResult(raw: string): ParsedTriggerRunResult {
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Trigger model output must be a JSON object");
  }
  const summary =
    typeof parsed.summary === "string" && parsed.summary.trim()
      ? parsed.summary.trim().slice(0, 400)
      : "Trigger execution completed.";
  const output =
    typeof parsed.output === "string" ? parsed.output.trim().slice(0, 4000) : summary;

  const rawAction = parsed.proposedAction;
  if (!rawAction || typeof rawAction !== "object") {
    throw new Error("Missing proposedAction in trigger output");
  }
  const act = rawAction as Record<string, unknown>;
  if (typeof act.kind !== "string" || !VALID_PROPOSED_KINDS.has(act.kind as TriggerProposedActionKind)) {
    throw new Error(`Unsupported proposedAction kind: ${String(act.kind)}`);
  }

  const kind = act.kind as TriggerProposedActionKind;
  const title =
    typeof act.title === "string" && act.title.trim()
      ? act.title.trim().slice(0, 120)
      : kind === "none"
        ? "No action"
        : kind;
  const actionSummary =
    typeof act.summary === "string" && act.summary.trim()
      ? act.summary.trim().slice(0, 240)
      : summary.slice(0, 240);
  const content =
    typeof act.content === "string" ? act.content.trim().slice(0, 3000) : "";

  return {
    summary,
    output,
    proposedAction: {
      kind,
      title,
      summary: actionSummary,
      content,
      ...(typeof act.targetPhone === "string" && act.targetPhone.trim()
        ? { targetPhone: act.targetPhone.trim().slice(0, 32) }
        : {}),
      ...(typeof act.roomId === "string" && act.roomId.trim()
        ? { roomId: act.roomId.trim().slice(0, 80) }
        : {}),
      ...(typeof act.contactId === "string" && act.contactId.trim()
        ? { contactId: act.contactId.trim().slice(0, 80) }
        : {}),
    },
  };
}
