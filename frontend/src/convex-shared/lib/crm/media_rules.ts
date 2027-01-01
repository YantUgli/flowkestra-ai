export const MAX_MEDIA_BYTES = {
  image: 10 * 1024 * 1024,
  pdf: 15 * 1024 * 1024,
  document: 15 * 1024 * 1024,
  audio: 16 * 1024 * 1024,
  video: 16 * 1024 * 1024,
} as const;

export const MAX_AUTO_TRANSCRIBE_AUDIO_BYTES = 6 * 1024 * 1024;

export type MediaKind = keyof typeof MAX_MEDIA_BYTES;

const BLOCKED_EXTENSIONS = new Set([
  ".svg",
  ".html",
  ".htm",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".exe",
  ".bat",
  ".sh",
  ".ps1",
  ".php",
  ".xml",
]);

const BLOCKED_MIME_TYPES = new Set([
  "image/svg+xml",
  "text/html",
  "application/javascript",
  "text/javascript",
  "application/x-javascript",
  "application/x-msdownload",
  "application/x-sh",
  "application/x-php",
  "text/xml",
  "application/xml",
]);

const MIME_ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "application/csv": "text/csv",
  "audio/x-m4a": "audio/m4a",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/x-pn-wav": "audio/wav",
};

const ALLOWED_MIME_KIND: Record<string, MediaKind> = {
  // Image
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "image/gif": "image",
  // PDF
  "application/pdf": "pdf",
  // Document
  "application/msword": "document",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "document",
  "application/vnd.ms-excel": "document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "document",
  "text/csv": "document",
  "text/plain": "document",
  // Audio
  "audio/ogg": "audio",
  "audio/mpeg": "audio",
  "audio/mp3": "audio",
  "audio/mp4": "audio",
  "audio/m4a": "audio",
  "audio/webm": "audio",
  "audio/wav": "audio",
  "audio/aac": "audio",
  "audio/opus": "audio",
  // Video
  "video/mp4": "video",
  "video/webm": "video",
};

const ALLOWED_EXTENSION_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv",
  ".txt": "text/plain",
  ".ogg": "audio/ogg",
  ".opus": "audio/opus",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/m4a",
  ".wav": "audio/wav",
  ".aac": "audio/aac",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

function extractExtension(fileName?: string): string | null {
  if (!fileName) return null;
  const cleaned = fileName.trim().replace(/[. ]+$/, "").toLowerCase();
  const base = cleaned.split(/[\\/]/).pop() ?? "";
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx <= 0) return null;
  return base.slice(dotIdx);
}

function normalizeBaseMime(raw?: string): string {
  const base = (raw ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  return MIME_ALIASES[base] ?? base;
}

export function sanitizeMediaFileName(fileName?: string): string | undefined {
  if (!fileName) return undefined;
  const base = fileName.trim().split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]+/g, "_").trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, 180);
}

export function validateMediaFile(input: {
  mimeType: string;
  fileName?: string;
  sizeBytes: number;
}):
  | { ok: true; kind: MediaKind; mimeType: string }
  | { ok: false; error: string } {
  const ext = extractExtension(input.fileName);
  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return { ok: false, error: `File type ${ext} is not allowed for security reasons.` };
  }

  let mimeType = normalizeBaseMime(input.mimeType);
  if (mimeType && BLOCKED_MIME_TYPES.has(mimeType)) {
    return { ok: false, error: `File format ${mimeType} is not allowed for security reasons.` };
  }

  if ((!mimeType || mimeType === "application/octet-stream") && ext) {
    const inferred = ALLOWED_EXTENSION_MIME[ext];
    if (inferred) {
      mimeType = inferred;
    }
  }

  const kind = ALLOWED_MIME_KIND[mimeType];
  if (!kind) {
    return {
      ok: false,
      error: mimeType
        ? `Unsupported file format: ${mimeType}.`
        : "Unsupported or missing file format.",
    };
  }

  if (
    typeof input.sizeBytes !== "number" ||
    !Number.isFinite(input.sizeBytes) ||
    input.sizeBytes <= 0
  ) {
    return { ok: false, error: "File size must be a positive number." };
  }

  const maxBytes = MAX_MEDIA_BYTES[kind];
  if (input.sizeBytes > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      error: `File is too large for ${kind} (max ${maxMb} MB).`,
    };
  }

  return { ok: true, kind, mimeType };
}

export function defaultMediaPlaceholder(kind: MediaKind, fileName?: string): string {
  switch (kind) {
    case "image":
      return "[Photo]";
    case "audio":
      return "[Voice note]";
    case "video":
      return "[Video]";
    case "pdf":
    case "document": {
      const clean = sanitizeMediaFileName(fileName);
      return clean ? `[Document: ${clean.slice(0, 120)}]` : "[Document]";
    }
  }
}
