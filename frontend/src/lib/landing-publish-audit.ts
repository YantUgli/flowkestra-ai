import {
  buildBusinessPrefixedLandingSlug,
  buildBusinessSlugPrefix,
} from "@/convex/lib/landing_slug.ts";
import {
  extractOmniFormSlugs,
  extractPageSectionsList,
} from "@/lib/landing-html-engine.ts";
import type { EditableLandingPage } from "@/views/workspace/growth/_components/landing-page-types.ts";

export type LandingAuditAssetInventory = {
  forms: Array<{ _id: string; name: string; slug: string; status?: string }>;
  whatsappLinks: Array<{ _id: string; name: string; slug: string; status?: string }>;
  bookingPages: Array<{ _id: string; name: string; slug: string; status?: string }>;
  /** Official Business Name used to validate URL slug prefix before first publish. */
  businessName?: string;
};

export type PrePublishCheckStatus = "pass" | "warning" | "error";

export type PrePublishCheckItem = {
  id: string;
  label: string;
  status: PrePublishCheckStatus;
  detail: string;
  fixHint?: string;
};

export type PrePublishAuditReport = {
  passCount: number;
  warningCount: number;
  errorCount: number;
  checks: PrePublishCheckItem[];
  diffSummary: string;
  hasChangesSincePublish: boolean;
  aiFixPrompt: string | null;
};

export type VerifiedDestinationMatch =
  | {
      verified: true;
      kind: "form" | "whatsapp" | "booking" | "section" | "external";
      label: string;
    }
  | {
      verified: false;
      reason: string;
    };

export function verifyLandingHref(
  rawHref: string | undefined,
  assets: LandingAuditAssetInventory,
  sectionAnchors: Set<string>,
): VerifiedDestinationMatch {
  const href = (rawHref ?? "").trim();
  if (!href || href === "#") {
    return {
      verified: false,
      reason: href === "#" ? 'Placeholder "#" link has no target' : "Empty link destination",
    };
  }

  // Standard HTML5 top-of-document anchor ("#top") is always valid even without an explicit id="top".
  if (href.toLowerCase() === "#top") {
    return { verified: true, kind: "section", label: "Top of page (#top)" };
  }

  if (href.startsWith("#")) {
    const anchor = href.slice(1).trim();
    if (!anchor) return { verified: false, reason: "Empty section anchor" };
    if (sectionAnchors.size === 0 || sectionAnchors.has(anchor) || sectionAnchors.has(anchor.toLowerCase())) {
      return { verified: true, kind: "section", label: `Section #${anchor}` };
    }
    return {
      verified: false,
      reason: `Section "#${anchor}" was not found on this page`,
    };
  }

  const normalizedInternal = href
    .replace(/^https?:\/\/[^/]+/i, "")
    .split(/[?#]/, 1)[0]
    ?.trim() ?? "";

  const formMatch = /^\/f\/([a-z0-9-]+)$/i.exec(normalizedInternal);
  if (formMatch) {
    const slug = formMatch[1]!.toLowerCase();
    const found = assets.forms.find((f) => f.slug.toLowerCase() === slug);
    if (!found) {
      return { verified: false, reason: `Flowkestra Form "/f/${slug}" does not exist` };
    }
    if (found.status && found.status !== "active") {
      return { verified: false, reason: `Flowkestra Form "${found.name}" is paused` };
    }
    return { verified: true, kind: "form", label: `Form · ${found.name}` };
  }

  const waMatch = /^\/wa\/([a-z0-9-]+)$/i.exec(normalizedInternal);
  if (waMatch) {
    const slug = waMatch[1]!.toLowerCase();
    const found = assets.whatsappLinks.find((w) => w.slug.toLowerCase() === slug);
    if (!found) {
      return { verified: false, reason: `WhatsApp Link "/wa/${slug}" does not exist` };
    }
    if (found.status && found.status !== "active") {
      return { verified: false, reason: `WhatsApp Link "${found.name}" is paused` };
    }
    return { verified: true, kind: "whatsapp", label: `WhatsApp · ${found.name}` };
  }

  const bookMatch = /^\/book\/([a-z0-9-]+)$/i.exec(normalizedInternal);
  if (bookMatch) {
    const slug = bookMatch[1]!.toLowerCase();
    const found = assets.bookingPages.find((b) => b.slug.toLowerCase() === slug);
    if (!found) {
      return { verified: false, reason: `Booking Page "/book/${slug}" does not exist` };
    }
    if (found.status && found.status !== "active") {
      return { verified: false, reason: `Booking Page "${found.name}" is paused` };
    }
    return { verified: true, kind: "booking", label: `Booking · ${found.name}` };
  }

  if (/^(https?:\/\/|mailto:|tel:)/i.test(href)) {
    return { verified: true, kind: "external", label: href.replace(/^https?:\/\//i, "").slice(0, 32) };
  }

  return { verified: false, reason: `Unrecognized link target "${href}"` };
}

function extractCtaLinks(html: string): Array<{ label: string; href: string }> {
  const out: Array<{ label: string; href: string }> = [];
  if (!html.trim()) return out;

  if (typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div id="r">${html}</div>`, "text/html");
    const root = doc.getElementById("r");
    if (root) {
      root.querySelectorAll("a").forEach((el) => {
        const href = (el.getAttribute("href") ?? "").trim();
        const label =
          (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 48) || "Link";
        out.push({ label, href });
      });
      return out;
    }
  }

  const re = /<a\b[^>]*\bhref=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null && out.length < 40) {
    const label = m[2]!.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 48) || "Link";
    out.push({ label, href: (m[1] ?? "").trim() });
  }
  return out;
}

function summarizeDraftVsPublishedDiff(page: EditableLandingPage): {
  summary: string;
  hasChanges: boolean;
} {
  const pub = page.publishedSnapshot;
  if (!pub || page.status !== "published") {
    const secCount =
      page.renderMode === "html"
        ? extractPageSectionsList(page.htmlContent ?? "").length
        : page.sections.length;
    return {
      summary: `First live publish (${secCount} section${secCount === 1 ? "" : "s"} ready for /p/${page.slug}).`,
      hasChanges: true,
    };
  }

  const notes: string[] = [];
  if (pub.title !== page.title) notes.push("title updated");
  if (pub.slug !== page.slug) notes.push(`URL changed to /p/${page.slug}`);
  if (pub.accentColor !== page.accentColor) notes.push("brand accent updated");

  if (page.renderMode === "html") {
    const prevHtml = (pub.htmlContent ?? "").trim();
    const nextHtml = (page.htmlContent ?? "").trim();
    const prevCss = (pub.cssContent ?? "").trim();
    const nextCss = (page.cssContent ?? "").trim();
    const prevSecs = extractPageSectionsList(prevHtml);
    const nextSecs = extractPageSectionsList(nextHtml);
    if (nextSecs.length !== prevSecs.length) {
      const delta = nextSecs.length - prevSecs.length;
      notes.push(
        delta > 0
          ? `+${delta} new section${delta === 1 ? "" : "s"}`
          : `${delta} section${delta === -1 ? "" : "s"} removed`,
      );
    } else if (prevHtml !== nextHtml) {
      notes.push("page copy/layout edited");
    }
    if (prevCss !== nextCss) notes.push("styling updated");
  }

  if (notes.length === 0) {
    return {
      summary: "Matches your currently published live version (no unpublished edits).",
      hasChanges: false,
    };
  }
  return {
    summary: `Changes since live: ${notes.join(" · ")}.`,
    hasChanges: true,
  };
}

export function runLandingPrePublishCheck(
  page: EditableLandingPage,
  assets: LandingAuditAssetInventory,
): PrePublishAuditReport {
  const checks: PrePublishCheckItem[] = [];
  const fixItems: string[] = [];

  const isHtml = page.renderMode === "html";
  const html = page.htmlContent ?? "";
  const css = page.cssContent ?? "";

  // 1. Page Content Readiness
  const hasContent = isHtml ? html.trim().length > 40 : page.sections.length > 0;
  if (!hasContent) {
    checks.push({
      id: "content",
      label: "Page content ready",
      status: "error",
      detail: "Your landing page is currently empty. Add at least one section before publishing.",
    });
  } else {
    const secCount = isHtml
      ? extractPageSectionsList(html).length
      : page.sections.length;
    const count = secCount || 1;
    checks.push({
      id: "content",
      label: "Page content ready",
      status: "pass",
      detail: `${count} section${count === 1 ? "" : "s"} ready to render.`,
    });
  }

  // 2. CTA & Link Destinations
  if (isHtml) {
    const sections = extractPageSectionsList(html);
    const anchorSet = new Set<string>(["top"]);
    for (const s of sections) {
      if (s.anchor) {
        anchorSet.add(s.anchor);
        anchorSet.add(s.anchor.toLowerCase());
      }
      if (s.id) {
        anchorSet.add(s.id);
        anchorSet.add(s.id.toLowerCase());
      }
    }
    // Also collect every explicit `id="..."` attribute anywhere in the HTML (e.g. <main id="main">, <div id="faq">)
    const idAttrRe = /\bid\s*=\s*(?:"([^"]+)"|'([^']+)')/gi;
    let idMatch: RegExpExecArray | null;
    while ((idMatch = idAttrRe.exec(html)) !== null) {
      const idVal = (idMatch[1] || idMatch[2] || "").trim();
      if (idVal) {
        anchorSet.add(idVal);
        anchorSet.add(idVal.toLowerCase());
      }
    }
    // Support accessible skip links targeting `#main` when a <main> landmark is present
    if (/<main\b/i.test(html)) {
      anchorSet.add("main");
    }
    const ctas = extractCtaLinks(html);
    const broken: string[] = [];
    for (const cta of ctas) {
      const res = verifyLandingHref(cta.href, assets, anchorSet);
      if (!res.verified) {
        broken.push(`"${cta.label}" (${res.reason})`);
      }
    }
    if (broken.length > 0) {
      checks.push({
        id: "cta_links",
        label: "CTA & link destinations",
        status: "error",
        detail: `${broken.length} link${broken.length === 1 ? "" : "s"} need attention: ${broken.slice(0, 3).join("; ")}${broken.length > 3 ? ` (+${broken.length - 3} more)` : ""}.`,
        fixHint: "Update broken button links using the Verified Destination Picker or ask GIA to fix them.",
      });
      fixItems.push(`Fix these broken CTA links: ${broken.slice(0, 4).join("; ")}`);
    } else if (ctas.length > 0) {
      checks.push({
        id: "cta_links",
        label: "CTA & link destinations",
        status: "pass",
        detail: `All ${ctas.length} button/link destination${ctas.length === 1 ? "" : "s"} point to valid targets.`,
      });
    } else {
      checks.push({
        id: "cta_links",
        label: "CTA & link destinations",
        status: "warning",
        detail: "No clickable CTA buttons or links found on the page yet.",
      });
    }

    // 3. Embedded OMNI Forms
    const formSlugs = extractOmniFormSlugs(html);
    if (formSlugs.length > 0) {
      const missingForms: string[] = [];
      for (const slug of formSlugs) {
        const found = assets.forms.find((f) => f.slug.toLowerCase() === slug);
        if (!found) missingForms.push(`"${slug}" (not found)`);
        else if (found.status && found.status !== "active") {
          missingForms.push(`"${found.name}" (paused)`);
        }
      }
      if (missingForms.length > 0) {
        checks.push({
          id: "forms",
          label: "Embedded Flowkestra Forms",
          status: "error",
          detail: `Embedded form issue: ${missingForms.join(", ")}.`,
        });
        fixItems.push(`Fix missing/paused embedded form slots: ${missingForms.join(", ")}`);
      } else {
        checks.push({
          id: "forms",
          label: "Embedded Flowkestra Forms",
          status: "pass",
          detail: `${formSlugs.length} embedded form${formSlugs.length === 1 ? "" : "s"} verified active and ready to capture leads.`,
        });
      }
    }

    // 4. Mobile Overflow Risk Check
    const wideFixedMatch = /\bwidth\s*:\s*(\d{3,4})px/gi;
    let wideRisk = false;
    let wm: RegExpExecArray | null;
    while ((wm = wideFixedMatch.exec(html)) !== null) {
      if (Number(wm[1]) > 420) {
        wideRisk = true;
        break;
      }
    }
    if (!wideRisk && /\bmin-width\s*:\s*(\d{3,4})px/i.test(css)) {
      const minW = Number(/\bmin-width\s*:\s*(\d{3,4})px/i.exec(css)?.[1] ?? 0);
      if (minW > 420) wideRisk = true;
    }
    if (wideRisk) {
      checks.push({
        id: "mobile",
        label: "Mobile layout safety",
        status: "warning",
        detail: "Detected a fixed width wider than 420px — preview on Mobile (390px) to ensure zero horizontal scrolling.",
      });
      fixItems.push("Make any fixed pixel widths responsive (max-width: 100%) so Mobile 390px has zero horizontal overflow.");
    } else {
      checks.push({
        id: "mobile",
        label: "Mobile layout safety",
        status: "pass",
        detail: "No oversized fixed widths detected for mobile screens.",
      });
    }
  }

  // 5. Business-Prefixed URL Check (for new / never-published pages)
  const businessPrefix = buildBusinessSlugPrefix(assets.businessName);
  if (businessPrefix && !page.publishedSnapshot && page.status !== "published") {
    const normalizedSlug = page.slug.trim().toLowerCase();
    const expectedFull = buildBusinessPrefixedLandingSlug(
      normalizedSlug || page.title,
      assets.businessName,
    );
    if (normalizedSlug.startsWith(`${businessPrefix}-`)) {
      checks.push({
        id: "business_slug",
        label: "Public business web address",
        status: "pass",
        detail: `Will publish at /p/${normalizedSlug} (includes your business prefix "${businessPrefix}-").`,
      });
    } else {
      checks.push({
        id: "business_slug",
        label: "Public business web address",
        status: "warning",
        detail: `Will automatically include your business prefix on first publish: /p/${expectedFull}.`,
      });
    }
  }

  // 6. SEO & Share Essentials (advisory)
  if (!page.seoDescription.trim()) {
    checks.push({
      id: "seo",
      label: "Google & WhatsApp preview",
      status: "warning",
      detail: "Add a short summary under Edit → Publish & Extras so links look sharp when shared on Google and WhatsApp.",
    });
  } else {
    checks.push({
      id: "seo",
      label: "Google & WhatsApp preview",
      status: "pass",
      detail: `Title & summary ready${page.ogImageUrl ? " with share preview image" : ""}.`,
    });
  }

  const passCount = checks.filter((c) => c.status === "pass").length;
  const warningCount = checks.filter((c) => c.status === "warning").length;
  const errorCount = checks.filter((c) => c.status === "error").length;
  const diff = summarizeDraftVsPublishedDiff(page);

  const aiFixPrompt =
    fixItems.length > 0
      ? `Before publishing "${page.title}", please fix these Pre-Publish Check issues surgically using design_landing_page:\n${fixItems.map((it, i) => `${i + 1}. ${it}`).join("\n")}`
      : null;

  return {
    passCount,
    warningCount,
    errorCount,
    checks,
    diffSummary: diff.summary,
    hasChangesSincePublish: diff.hasChanges,
    aiFixPrompt,
  };
}
