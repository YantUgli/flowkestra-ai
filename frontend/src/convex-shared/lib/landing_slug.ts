const MAX_LANDING_SLUG_LENGTH = 80;
const MAX_BUSINESS_PREFIX_LENGTH = 32;

/** Normalizes any string into a lowercase URL-safe slug segment. */
export function slugifyLandingSegment(raw: string, maxLen = 48): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen)
    .replace(/-+$/g, "");
}

/** Converts an Official Business Name into a clean URL prefix (e.g. "Polaris Consulting" -> "polaris-consulting"). */
export function buildBusinessSlugPrefix(businessName?: string | null): string {
  if (!businessName) return "";
  const cleaned = slugifyLandingSegment(businessName, MAX_BUSINESS_PREFIX_LENGTH);
  return cleaned.length >= 2 ? cleaned : "";
}

/**
 * Ensures a landing page slug starts with the URL-friendly Official Business Name prefix
 * without duplicating the prefix if already present, and stays within the 80-char limit.
 */
export function buildBusinessPrefixedLandingSlug(
  rawPagePart: string,
  businessName?: string | null,
): string {
  const prefix = buildBusinessSlugPrefix(businessName);
  const cleanedPage = slugifyLandingSegment(rawPagePart, MAX_LANDING_SLUG_LENGTH);

  if (!prefix) {
    return cleanedPage || "landing-page";
  }

  let pagePart = cleanedPage;
  if (pagePart === prefix) {
    pagePart = "";
  } else if (pagePart.startsWith(`${prefix}-`)) {
    pagePart = pagePart.slice(prefix.length + 1).replace(/^-+/, "");
  }

  const maxPageLen = Math.max(8, MAX_LANDING_SLUG_LENGTH - prefix.length - 1);
  const trimmedPage = pagePart.slice(0, maxPageLen).replace(/-+$/g, "");
  return trimmedPage ? `${prefix}-${trimmedPage}` : `${prefix}-page`;
}

/** Splits a full slug into its business prefix (if any) and editable page suffix for Studio UI. */
export function extractLandingSlugParts(
  fullSlug: string,
  businessName?: string | null,
): { prefix: string; pagePart: string; hasBusinessPrefix: boolean } {
  const prefix = buildBusinessSlugPrefix(businessName);
  const cleaned = slugifyLandingSegment(fullSlug, MAX_LANDING_SLUG_LENGTH);
  if (!prefix) {
    return { prefix: "", pagePart: cleaned, hasBusinessPrefix: false };
  }
  if (cleaned === prefix) {
    return { prefix, pagePart: "", hasBusinessPrefix: true };
  }
  if (cleaned.startsWith(`${prefix}-`)) {
    return {
      prefix,
      pagePart: cleaned.slice(prefix.length + 1),
      hasBusinessPrefix: true,
    };
  }
  return { prefix, pagePart: cleaned, hasBusinessPrefix: false };
}

/** Appends a numeric suffix (`-2`, `-3`, etc.) while keeping total length <= 80 chars and preserving any prefix. */
export function appendNumericSlugSuffix(baseSlug: string, attempt: number): string {
  const suffix = `-${attempt}`;
  const maxBase = Math.max(2, MAX_LANDING_SLUG_LENGTH - suffix.length);
  const trimmedBase = baseSlug.slice(0, maxBase).replace(/-+$/g, "");
  return `${trimmedBase}${suffix}`;
}
