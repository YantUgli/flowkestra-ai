export const META_GRAPH_API_VERSION = "v21.0";
export const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_API_VERSION}`;

const META_FETCH_TIMEOUT_MS = 15_000;

const ALLOWED_META_MEDIA_DOMAINS = [
  "fbsbx.com",
  "facebook.com",
  "whatsapp.net",
  "fbcdn.net",
] as const;

export type MetaMediaKind = "image" | "video" | "audio" | "pdf" | "document";

export type MetaPassThroughCategory =
  | "service_free"
  | "utility"
  | "authentication"
  | "marketing";

export type MetaSyncedTemplate = {
  id: string;
  name: string;
  status: string;
  category: string;
  language: string;
  body: string;
  rejectionReason?: string;
};

export function isMetaTransport(mode?: string): boolean {
  return mode === "meta_cloud" || mode === "meta_coexistence";
}

function sanitizeMetaError(raw: string, accessToken?: string): string {
  let cleaned = raw.replace(/\s+/g, " ").trim();
  if (accessToken && accessToken.length >= 6) {
    cleaned = cleaned.split(accessToken).join("[REDACTED]");
  }
  return cleaned.slice(0, 240) || "Meta Graph API error";
}

async function extractMetaErrorMessage(
  res: Response,
  accessToken?: string,
): Promise<string> {
  try {
    const raw = await res.text();
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as {
          error?: {
            message?: string;
            error_user_msg?: string;
            code?: number;
          };
        };
        const detail = parsed.error?.error_user_msg || parsed.error?.message;
        if (detail) {
          const codeTag =
            parsed.error?.code !== undefined ? ` (#${parsed.error.code})` : "";
          return sanitizeMetaError(
            `Meta Graph API ${res.status}${codeTag}: ${detail}`,
            accessToken,
          );
        }
      } catch {
        // Not JSON; fall through to raw text snippet.
      }
      return sanitizeMetaError(
        `Meta Graph API ${res.status}: ${raw}`,
        accessToken,
      );
    }
  } catch {
    // Ignore body read error.
  }
  return sanitizeMetaError(
    `Meta Graph API ${res.status}: ${res.statusText || "Request failed"}`,
    accessToken,
  );
}

function normalizeRecipientDigits(toPhone: string): string {
  return toPhone.replace(/\D/g, "");
}

function createTimeoutSignal(): AbortSignal {
  return AbortSignal.timeout(META_FETCH_TIMEOUT_MS);
}

export async function sendMetaTextMessage(params: {
  phoneNumberId: string;
  accessToken: string;
  toPhone: string;
  text: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const digits = normalizeRecipientDigits(params.toPhone);
  if (!digits) {
    return { ok: false, error: "Invalid recipient phone" };
  }
  try {
    const res = await fetch(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: digits,
          type: "text",
          text: { preview_url: false, body: params.text },
        }),
        signal: createTimeoutSignal(),
      },
    );
    if (!res.ok) {
      return {
        ok: false,
        error: await extractMetaErrorMessage(res, params.accessToken),
      };
    }
    const data = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
    };
    const messageId = data.messages?.[0]?.id?.trim() || undefined;
    return { ok: true, ...(messageId ? { messageId } : {}) };
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Meta Graph API error";
    return { ok: false, error: sanitizeMetaError(raw, params.accessToken) };
  }
}

export async function sendMetaMediaMessage(params: {
  phoneNumberId: string;
  accessToken: string;
  toPhone: string;
  kind: MetaMediaKind;
  mediaUrl: string;
  fileName?: string;
  caption?: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const digits = normalizeRecipientDigits(params.toPhone);
  if (!digits) {
    return { ok: false, error: "Invalid recipient phone" };
  }
  const mediaUrl = params.mediaUrl.trim();
  if (!/^https?:\/\//i.test(mediaUrl)) {
    return { ok: false, error: "Invalid media URL" };
  }

  const caption = params.caption?.trim().slice(0, 1024) || undefined;
  let bodyPayload: Record<string, unknown>;
  if (params.kind === "image") {
    bodyPayload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: digits,
      type: "image",
      image: {
        link: mediaUrl,
        ...(caption ? { caption } : {}),
      },
    };
  } else if (params.kind === "video") {
    bodyPayload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: digits,
      type: "video",
      video: {
        link: mediaUrl,
        ...(caption ? { caption } : {}),
      },
    };
  } else if (params.kind === "audio") {
    // Meta WhatsApp Cloud API does NOT accept caption on audio messages.
    bodyPayload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: digits,
      type: "audio",
      audio: {
        link: mediaUrl,
      },
    };
  } else {
    bodyPayload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: digits,
      type: "document",
      document: {
        link: mediaUrl,
        ...(params.fileName?.trim()
          ? { filename: params.fileName.trim().slice(0, 180) }
          : {}),
        ...(caption ? { caption } : {}),
      },
    };
  }

  try {
    const res = await fetch(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bodyPayload),
        signal: createTimeoutSignal(),
      },
    );
    if (!res.ok) {
      return {
        ok: false,
        error: await extractMetaErrorMessage(res, params.accessToken),
      };
    }
    const data = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
    };
    const messageId = data.messages?.[0]?.id?.trim() || undefined;
    return { ok: true, ...(messageId ? { messageId } : {}) };
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Meta Graph API error";
    return { ok: false, error: sanitizeMetaError(raw, params.accessToken) };
  }
}

export async function sendMetaTemplateMessage(params: {
  phoneNumberId: string;
  accessToken: string;
  toPhone: string;
  templateName: string;
  languageCode?: string;
  bodyParameters?: string[];
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const digits = normalizeRecipientDigits(params.toPhone);
  if (!digits) {
    return { ok: false, error: "Invalid recipient phone" };
  }
  const templateName = params.templateName.trim();
  if (!templateName) {
    return { ok: false, error: "Template name is required" };
  }
  const languageCode = params.languageCode?.trim() || "en";
  const bodyParameters = params.bodyParameters ?? [];

  const templateObj: Record<string, unknown> = {
    name: templateName,
    language: { code: languageCode },
    ...(bodyParameters.length > 0
      ? {
          components: [
            {
              type: "body",
              parameters: bodyParameters.map((p) => ({
                type: "text",
                text: p.slice(0, 1024),
              })),
            },
          ],
        }
      : {}),
  };

  try {
    const res = await fetch(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: digits,
          type: "template",
          template: templateObj,
        }),
        signal: createTimeoutSignal(),
      },
    );
    if (!res.ok) {
      return {
        ok: false,
        error: await extractMetaErrorMessage(res, params.accessToken),
      };
    }
    const data = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
    };
    const messageId = data.messages?.[0]?.id?.trim() || undefined;
    return { ok: true, ...(messageId ? { messageId } : {}) };
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Meta Graph API error";
    return { ok: false, error: sanitizeMetaError(raw, params.accessToken) };
  }
}

export async function verifyMetaPhoneNumber(params: {
  phoneNumberId: string;
  accessToken: string;
}): Promise<{
  ok: boolean;
  displayPhoneNumber?: string;
  verifiedName?: string;
  qualityRating?: string;
  error?: string;
}> {
  const phoneNumberId = params.phoneNumberId.trim();
  if (!phoneNumberId) {
    return { ok: false, error: "Meta Phone Number ID is required" };
  }
  try {
    const res = await fetch(
      `${META_GRAPH_BASE}/${encodeURIComponent(phoneNumberId)}?fields=display_phone_number,verified_name,quality_rating`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
        },
        signal: createTimeoutSignal(),
      },
    );
    if (!res.ok) {
      return {
        ok: false,
        error: await extractMetaErrorMessage(res, params.accessToken),
      };
    }
    const data = (await res.json().catch(() => ({}))) as {
      display_phone_number?: string;
      verified_name?: string;
      quality_rating?: string;
    };
    return {
      ok: true,
      ...(data.display_phone_number?.trim()
        ? { displayPhoneNumber: data.display_phone_number.trim() }
        : {}),
      ...(data.verified_name?.trim()
        ? { verifiedName: data.verified_name.trim() }
        : {}),
      ...(data.quality_rating?.trim()
        ? { qualityRating: data.quality_rating.trim() }
        : {}),
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Meta Graph API error";
    return { ok: false, error: sanitizeMetaError(raw, params.accessToken) };
  }
}

export async function fetchMetaMessageTemplates(params: {
  wabaId: string;
  accessToken: string;
  limit?: number;
}): Promise<{ ok: boolean; templates?: MetaSyncedTemplate[]; error?: string }> {
  const wabaId = params.wabaId.trim();
  if (!wabaId) {
    return { ok: false, error: "Meta WABA ID is required" };
  }
  const limit = Math.min(250, Math.max(1, Math.round(params.limit ?? 100)));
  try {
    const res = await fetch(
      `${META_GRAPH_BASE}/${encodeURIComponent(wabaId)}/message_templates?fields=id,name,status,category,language,components,rejected_reason&limit=${limit}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
        },
        signal: createTimeoutSignal(),
      },
    );
    if (!res.ok) {
      return {
        ok: false,
        error: await extractMetaErrorMessage(res, params.accessToken),
      };
    }
    const payload = (await res.json().catch(() => ({}))) as {
      data?: Array<{
        id?: string;
        name?: string;
        status?: string;
        category?: string;
        language?: string;
        rejected_reason?: string;
        components?: Array<{ type?: string; text?: string }>;
      }>;
    };

    const templates: MetaSyncedTemplate[] = [];
    for (const item of payload.data ?? []) {
      const id = item.id?.trim();
      const name = item.name?.trim();
      if (!id || !name) continue;
      const bodyComponent = (item.components ?? []).find(
        (c) => String(c.type ?? "").toUpperCase() === "BODY",
      );
      const body = bodyComponent?.text?.trim() ?? "";
      const rawReason = item.rejected_reason?.trim();
      const rejectionReason =
        rawReason && rawReason.toUpperCase() !== "NONE"
          ? rawReason.slice(0, 300)
          : undefined;
      templates.push({
        id,
        name,
        status: (item.status ?? "PENDING").trim().toUpperCase(),
        category: (item.category ?? "UTILITY").trim().toUpperCase(),
        language: (item.language ?? "en").trim(),
        body,
        ...(rejectionReason ? { rejectionReason } : {}),
      });
    }

    return { ok: true, templates };
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Meta Graph API error";
    return { ok: false, error: sanitizeMetaError(raw, params.accessToken) };
  }
}

export function isAllowedMetaMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_META_MEDIA_DOMAINS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`),
    );
  } catch {
    return false;
  }
}

async function readResponseBytesBounded(
  res: Response,
  maxBytes: number,
): Promise<{ ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; error: string }> {
  const contentLengthHeader = res.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, error: "Media file exceeds maximum allowed size." };
    }
  }

  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          return {
            ok: false,
            error: "Media file exceeds maximum allowed size.",
          };
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const merged = new Uint8Array(new ArrayBuffer(total));
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, bytes: merged };
  }

  const buf = await res.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    return { ok: false, error: "Media file exceeds maximum allowed size." };
  }
  const copied = new Uint8Array(new ArrayBuffer(buf.byteLength));
  copied.set(new Uint8Array(buf));
  return { ok: true, bytes: copied };
}

export async function downloadMetaMedia(params: {
  mediaId: string;
  accessToken: string;
  maxBytes: number;
}): Promise<{
  ok: boolean;
  bytes?: Uint8Array<ArrayBuffer>;
  mimeType?: string;
  error?: string;
}> {
  const mediaId = params.mediaId.trim();
  if (!mediaId) {
    return { ok: false, error: "Media ID is required" };
  }
  const maxBytes = Math.max(1, Math.round(params.maxBytes));

  try {
    const metaRes = await fetch(
      `${META_GRAPH_BASE}/${encodeURIComponent(mediaId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
        },
        signal: createTimeoutSignal(),
      },
    );
    if (!metaRes.ok) {
      return {
        ok: false,
        error: await extractMetaErrorMessage(metaRes, params.accessToken),
      };
    }

    const meta = (await metaRes.json().catch(() => ({}))) as {
      url?: string;
      mime_type?: string;
      file_size?: number;
    };
    if (!meta.url || !isAllowedMetaMediaUrl(meta.url)) {
      return {
        ok: false,
        error: "Blocked unsafe or missing Meta media download URL.",
      };
    }
    if (
      typeof meta.file_size === "number" &&
      Number.isFinite(meta.file_size) &&
      meta.file_size > maxBytes
    ) {
      return { ok: false, error: "Media file exceeds maximum allowed size." };
    }

    const binRes = await fetch(meta.url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
      },
      redirect: "error",
      signal: createTimeoutSignal(),
    });
    if (!binRes.ok) {
      return {
        ok: false,
        error: await extractMetaErrorMessage(binRes, params.accessToken),
      };
    }

    const bodyRead = await readResponseBytesBounded(binRes, maxBytes);
    if (!bodyRead.ok) {
      return { ok: false, error: bodyRead.error };
    }
    if (bodyRead.bytes.byteLength === 0) {
      return { ok: false, error: "Downloaded Meta media file is empty." };
    }

    const mimeType =
      meta.mime_type?.trim() ||
      binRes.headers.get("content-type")?.trim() ||
      undefined;

    return {
      ok: true,
      bytes: bodyRead.bytes,
      ...(mimeType ? { mimeType } : {}),
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Meta media download error";
    return { ok: false, error: sanitizeMetaError(raw, params.accessToken) };
  }
}

export async function sendMetaInteractiveButtons(params: {
  phoneNumberId: string;
  accessToken: string;
  toPhone: string;
  header?: string;
  body: string;
  footer?: string;
  buttons: Array<{ id: string; title: string }>;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const digits = normalizeRecipientDigits(params.toPhone);
  if (!digits) {
    return { ok: false, error: "Invalid recipient phone" };
  }
  const bodyText = params.body.trim();
  if (!bodyText) {
    return { ok: false, error: "Interactive message body is required" };
  }
  if (!params.buttons.length || params.buttons.length > 3) {
    return { ok: false, error: "Interactive button messages require 1 to 3 buttons" };
  }
  const headerText = params.header?.trim();
  const footerText = params.footer?.trim();
  try {
    const res = await fetch(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: digits,
          type: "interactive",
          interactive: {
            type: "button",
            ...(headerText ? { header: { type: "text", text: headerText } } : {}),
            body: { text: bodyText },
            ...(footerText ? { footer: { text: footerText } } : {}),
            action: {
              buttons: params.buttons.map((b) => ({
                type: "reply",
                reply: { id: b.id, title: b.title },
              })),
            },
          },
        }),
        signal: createTimeoutSignal(),
      },
    );
    if (!res.ok) {
      return {
        ok: false,
        error: await extractMetaErrorMessage(res, params.accessToken),
      };
    }
    const data = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
    };
    const messageId = data.messages?.[0]?.id?.trim() || undefined;
    return { ok: true, ...(messageId ? { messageId } : {}) };
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Meta Graph API error";
    return { ok: false, error: sanitizeMetaError(raw, params.accessToken) };
  }
}

export async function sendMetaInteractiveList(params: {
  phoneNumberId: string;
  accessToken: string;
  toPhone: string;
  header?: string;
  body: string;
  footer?: string;
  listButtonText: string;
  sections: Array<{
    title?: string;
    rows: Array<{ id: string; title: string; description?: string }>;
  }>;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const digits = normalizeRecipientDigits(params.toPhone);
  if (!digits) {
    return { ok: false, error: "Invalid recipient phone" };
  }
  const bodyText = params.body.trim();
  if (!bodyText) {
    return { ok: false, error: "Interactive message body is required" };
  }
  const listButtonText = params.listButtonText.trim();
  if (!listButtonText) {
    return { ok: false, error: "List button label is required" };
  }
  if (!params.sections.length) {
    return { ok: false, error: "Interactive list messages require at least 1 section" };
  }
  const headerText = params.header?.trim();
  const footerText = params.footer?.trim();
  try {
    const res = await fetch(
      `${META_GRAPH_BASE}/${encodeURIComponent(params.phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: digits,
          type: "interactive",
          interactive: {
            type: "list",
            ...(headerText ? { header: { type: "text", text: headerText } } : {}),
            body: { text: bodyText },
            ...(footerText ? { footer: { text: footerText } } : {}),
            action: {
              button: listButtonText,
              sections: params.sections.map((sec) => ({
                ...(sec.title?.trim() ? { title: sec.title.trim() } : {}),
                rows: sec.rows.map((r) => ({
                  id: r.id,
                  title: r.title,
                  ...(r.description?.trim() ? { description: r.description.trim() } : {}),
                })),
              })),
            },
          },
        }),
        signal: createTimeoutSignal(),
      },
    );
    if (!res.ok) {
      return {
        ok: false,
        error: await extractMetaErrorMessage(res, params.accessToken),
      };
    }
    const data = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
    };
    const messageId = data.messages?.[0]?.id?.trim() || undefined;
    return { ok: true, ...(messageId ? { messageId } : {}) };
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Meta Graph API error";
    return { ok: false, error: sanitizeMetaError(raw, params.accessToken) };
  }
}

export function estimateMetaPassThroughCents(
  category: MetaPassThroughCategory,
): number {
  switch (category) {
    case "service_free":
      return 0;
    case "utility":
      return 2;
    case "authentication":
      return 2;
    case "marketing":
      return 4;
  }
}
