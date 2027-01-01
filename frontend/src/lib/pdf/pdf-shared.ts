import { rgb, type PDFFont, type RGB } from "pdf-lib";

/** Strips non-printable ASCII control characters from filenames and labels. */
export function stripControlChars(input: string): string {
  let out = "";
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 0x20 && code !== 0x7f) {
      out += ch;
    }
  }
  return out;
}

/** Normalizes text into WinAnsi-safe characters supported by standard PDF fonts. */
export function toWinAnsiSafeText(input: string): string {
  const normalized = input
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "  ")
    .replace(/\u2192/g, "->")
    .replace(/\u2190/g, "<-")
    .replace(/\u2194/g, "<->")
    .replace(/[\u2713\u2714\u2705]/g, "[x]")
    .replace(/[\u2022\u25cf]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00a0/g, " ");

  let out = "";
  for (const ch of normalized) {
    const code = ch.codePointAt(0) ?? 0;
    if (code === 0x0a || (code >= 0x20 && code <= 0xff)) {
      out += ch;
    } else {
      out += " ";
    }
  }
  return out;
}

/** Sanitizes a raw title into a safe `.pdf` download filename. */
export function sanitizePdfFilename(rawTitle?: string, fallbackName = "document"): string {
  const withoutExt = stripControlChars(rawTitle ?? "")
    .replace(/\.pdf$/i, "")
    .replace(/[<>:"/\\|?*]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.\-\s]+|[.\-\s]+$/g, "")
    .slice(0, 96);

  return `${withoutExt || fallbackName}.pdf`;
}

/** Triggers a client-side browser download for a generated PDF byte buffer. */
export function triggerPdfDownload(bytes: Uint8Array, filename: string): void {
  if (typeof document === "undefined" || typeof URL === "undefined") return;
  const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

/** Converts a hex string (#RGB, #RRGGBB, #RRGGBBAA) into a `pdf-lib` RGB color. */
export function hexToRgb(hex: string | undefined, fallback: RGB): RGB {
  if (!hex) return fallback;
  let clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3 || clean.length === 4) {
    clean = clean
      .slice(0, 3)
      .split("")
      .map((c) => c + c)
      .join("");
  } else if (clean.length === 8) {
    clean = clean.slice(0, 6);
  }
  if (!/^[0-9a-f]{6}$/i.test(clean)) return fallback;
  const num = Number.parseInt(clean, 16);
  return rgb(
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  );
}

/** Word-wraps WinAnsi-normalized text to fit inside `maxWidth`. */
export function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string[] {
  const safe = toWinAnsiSafeText(text);
  const rawLines = safe.split("\n");
  const wrapped: string[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      wrapped.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) wrapped.push(current);
        if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
          current = word;
        } else {
          let chunk = "";
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk) {
              wrapped.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) wrapped.push(current);
  }

  return wrapped;
}
