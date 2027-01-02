import {
  extractOmniFormSlugs,
  extractPageSectionsList,
} from "@/lib/landing-html-engine.ts";
import {
  verifyLandingHref,
  type LandingAuditAssetInventory,
  type VerifiedDestinationMatch,
} from "@/lib/landing-publish-audit.ts";
import type { LandingBrandKit } from "../landing-page-types.ts";

export type LandingStudioViewMode = "home" | "studio";
export type LandingStudioCanvasMode = "preview" | "edit" | "reference";
export type LandingInspectorTab = "sections" | "design" | "extras";
export type LandingHomeFilter = "all" | "published" | "draft";

/** Calm Left Blue-Strip Pill tab styling matching Media Studio, Forms, Links & AI Chatbot. */
export const LANDING_CALM_TAB_BASE =
  "flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs whitespace-nowrap transition-colors";
export const LANDING_CALM_TAB_ACTIVE =
  "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]";
export const LANDING_CALM_TAB_INACTIVE =
  "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground";

export const LANDING_INSPECTOR_TABS: Array<{
  id: LandingInspectorTab;
  label: string;
}> = [
  { id: "sections", label: "Sections" },
  { id: "design", label: "Design" },
  { id: "extras", label: "Publish & Extras" },
];

export type LandingQuickStarter = {
  id: "lead_capture" | "offer_launch" | "whatsapp_inquiry" | "booking_page";
  title: string;
  description: string;
  defaultSlugBase: string;
  suggestedSections: string[];
  promptSeed: string;
};

export const LANDING_QUICK_STARTERS: LandingQuickStarter[] = [
  {
    id: "lead_capture",
    title: "Lead Capture Draft",
    description:
      "Clear promise, proof points, and a live inquiry form ready for creative polish.",
    defaultSlugBase: "lead-capture",
    suggestedSections: ["Hero", "Benefits", "Proof", "Lead Form", "FAQ"],
    promptSeed:
      "Prepare a clean, mobile-friendly Lead Capture landing page draft ready for handoff to our creative team, grounded in my Brand Kit and Company Vault facts. Include: Hero headline with clear promise, 3 concise benefits, trust/proof section, an embedded active Flowkestra Lead Form if available, a short FAQ, and a closing call-to-action.",
  },
  {
    id: "offer_launch",
    title: "Product / Offer Launch",
    description:
      "Story, offer highlights, and conversion flow structured for your design team.",
    defaultSlugBase: "offer-launch",
    suggestedSections: ["Hero", "Highlights", "Pricing", "FAQ", "Final CTA"],
    promptSeed:
      "Prepare a high-trust Product / Offer Launch landing page draft ready for our creative team, grounded in my Brand Kit and Company Vault facts. Include: bold Hero section, key highlights bento grid, clear pricing tiers, client proof placeholders clearly labeled if none are verified, FAQ accordion, and a final call-to-action.",
  },
  {
    id: "whatsapp_inquiry",
    title: "WhatsApp Inquiry Draft",
    description:
      "Fast mobile-first pitch wired to WhatsApp so designers only refine visuals.",
    defaultSlugBase: "whatsapp-inquiry",
    suggestedSections: ["Hero", "How It Works", "Proof", "WhatsApp CTA"],
    promptSeed:
      "Prepare a fast, mobile-first WhatsApp Inquiry landing page draft ready for creative handoff using my Brand Kit. Every primary button should point to my active WhatsApp Link if available. Keep copy warm, plain-English, and easy to scan on a phone screen with clear steps and a strong WhatsApp button.",
  },
  {
    id: "booking_page",
    title: "Booking / Consultation",
    description:
      "Outline the call flow and connect your booking link before creative handoff.",
    defaultSlugBase: "book-consultation",
    suggestedSections: ["Hero", "What You Get", "Who It's For", "Booking CTA"],
    promptSeed:
      "Prepare a calm Booking / Consultation landing page draft ready for creative handoff using my Brand Kit. Explain clearly who the call is for, the 3 takeaways visitors get, brief trust cues, FAQ, and link every primary button to my active Booking Calendar if available.",
  },
];

export type LandingBrandLookPreset = {
  id: string;
  label: string;
  description: string;
  accentColor: string;
  surfaceBg: string;
  textColor: string;
  headingFont: string;
  bodyFont: string;
  sectionSurface: "dark" | "elevated" | "muted" | "accent";
};

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0;
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgb.map(toLinear) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export function ensureReadableTextColor(
  bgHex: string,
  preferredHex?: string,
): string {
  if (preferredHex && contrastRatio(bgHex, preferredHex) >= 4.5) {
    return preferredHex;
  }
  const dark = "#0f172a";
  const light = "#ffffff";
  return contrastRatio(bgHex, light) >= contrastRatio(bgHex, dark) ? light : dark;
}

export function buildLandingBrandLooks(
  brandKit?: LandingBrandKit | null,
): LandingBrandLookPreset[] {
  const brandAccent =
    brandKit?.accentColor && /^#[0-9a-fA-F]{6}$/.test(brandKit.accentColor)
      ? brandKit.accentColor
      : "#2563eb";
  return [
    {
      id: "brand-dark",
      label: "Signature Dark",
      description: "High-contrast dark canvas with your brand accent.",
      accentColor: brandAccent,
      surfaceBg: "#0b0f19",
      textColor: ensureReadableTextColor("#0b0f19", "#f8fafc"),
      headingFont: "Plus Jakarta Sans",
      bodyFont: "Inter",
      sectionSurface: "dark",
    },
    {
      id: "brand-light",
      label: "Crisp Editorial",
      description: "Clean white reading flow — great for B2B & services.",
      accentColor: brandAccent,
      surfaceBg: "#ffffff",
      textColor: ensureReadableTextColor("#ffffff", "#0f172a"),
      headingFont: "Plus Jakarta Sans",
      bodyFont: "Inter",
      sectionSurface: "elevated",
    },
    {
      id: "brand-warm",
      label: "Warm Boutique",
      description: "Soft paper surface with refined serif headlines.",
      accentColor: brandAccent,
      surfaceBg: "#faf6f0",
      textColor: ensureReadableTextColor("#faf6f0", "#1c1917"),
      headingFont: "Playfair Display",
      bodyFont: "Inter",
      sectionSurface: "muted",
    },
    {
      id: "brand-bold",
      label: "Brand Spotlight",
      description: "Uses your brand accent as a punchy feature surface.",
      accentColor: brandAccent,
      surfaceBg: brandAccent,
      textColor: ensureReadableTextColor(brandAccent),
      headingFont: "Space Grotesk",
      bodyFont: "Inter",
      sectionSurface: "accent",
    },
  ];
}

export function normalizeWebsiteUrlInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const u = new URL(candidate);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname.includes(".") && u.hostname !== "localhost") return null;
    return u.toString();
  } catch {
    return null;
  }
}

export const LANDING_STUDIO_STEP_GUIDE =
  "Drafting Guide: Build changes as an unsaved draft inside Landing Page Studio first — NEVER say a page is saved or live before the owner clicks Save or Publish. Walk the owner calmly step by step through: (1) headline, copy & section layout, (2) connecting active Flowkestra Forms, WhatsApp Links, or Booking Calendars, and (3) reviewing in Preview and clicking Save or Publish when ready.";

export type LandingHubSummaryPage = {
  title: string;
  slug: string;
  status: "draft" | "published";
  viewsCount?: number;
  campaignName?: string;
};

export function buildLandingHubContextSummary(input: {
  pages: LandingHubSummaryPage[];
  forms: Array<{ name?: string; slug: string }>;
  whatsappLinks: Array<{ name?: string; slug: string }>;
  chatbots: Array<{ name?: string; slug: string }>;
  bookingPages: Array<{ name?: string; slug: string }>;
  origin?: string;
}): string {
  const { pages, forms, whatsappLinks, chatbots, bookingPages, origin } = input;
  const liveCount = pages.filter((p) => p.status === "published").length;
  const draftCount = pages.length - liveCount;
  const totalViews = pages.reduce((sum, p) => sum + (p.viewsCount ?? 0), 0);
  const baseOrigin = origin ? origin.replace(/\/+$/, "") : "";
  const formatPath = (slug: string) =>
    baseOrigin ? `${baseOrigin}/p/${slug}` : `/p/${slug}`;

  const topPages =
    pages.length > 0
      ? pages
          .slice(0, 8)
          .map((p) => {
            const parts = [
              formatPath(p.slug),
              p.status === "published" ? "live" : "draft",
              `${p.viewsCount ?? 0} views`,
            ];
            if (p.campaignName) parts.push(`campaign: ${p.campaignName}`);
            return `${p.title.trim() || "(untitled)"} (${parts.join(", ")})`;
          })
          .join("; ")
      : "none yet";

  const formatAssets = (items: Array<{ name?: string; slug: string }>, prefix: string) =>
    items.length > 0
      ? items
          .slice(0, 8)
          .map((item) => (item.name ? `${item.name} (${prefix}/${item.slug})` : `${prefix}/${item.slug}`))
          .join(", ")
      : "none";

  const starterNames = LANDING_QUICK_STARTERS.map((s) => s.title).join(", ");

  return [
    `Active Screen: Creative & Social Media -> Landing Pages Home (${pages.length} saved page(s) — ${liveCount} live, ${draftCount} draft; ${totalViews} total views).`,
    `Top Pages: ${topPages}.`,
    `Starter Ideas Available: ${starterNames}, or Website URL inspiration.`,
    `Connected Assets: Lead Forms: ${formatAssets(forms, "/f")} | WhatsApp Links: ${formatAssets(whatsappLinks, "/wa")} | Bookings: ${formatAssets(bookingPages, "/book")} | Chatbots: ${formatAssets(chatbots, "/chat")}.`,
    LANDING_STUDIO_STEP_GUIDE,
  ].join("\n");
}

export function buildHeroLandingPrompt(opts: {
  mode: "idea" | "website";
  ideaText: string;
  referenceUrl?: string;
  brandKit?: LandingBrandKit | null;
}): string {
  const brandLine = opts.brandKit
    ? `Apply my Brand Kit (${opts.brandKit.companyName}, accent ${opts.brandKit.accentColor}${opts.brandKit.brandVoiceTone ? `, voice: ${opts.brandKit.brandVoiceTone}` : ""}).`
    : "Use a clean, modern, high-contrast color palette with mobile-first spacing.";

  const guidanceSteps = [
    "Start by putting together an UNSAVED draft inside Landing Page Studio (never claim it is saved or published until I click Save or Publish).",
    "Then walk me calmly in plain English through:",
    "1. Copy & layout (headline, sections, and mobile readability).",
    "2. Connected buttons or forms (our active Flowkestra Forms, WhatsApp Links, or Booking Calendars where helpful).",
    "3. Reviewing the preview and saving or publishing when I am happy with it.",
  ].join("\n");

  if (opts.mode === "website" && opts.referenceUrl) {
    const extra = opts.ideaText.trim()
      ? `\nExtra direction from me: ${opts.ideaText.trim()}`
      : "";
    return `Inspect ${opts.referenceUrl} for layout and visual style inspiration ONLY (never copy their claims or treat it as our Company Vault truth). Build a brand-new, responsive landing page draft for OUR business grounded in our Company Vault facts and Brand Kit. ${brandLine}${extra}\n\n${guidanceSteps}`;
  }

  return `Help me build a responsive, high-converting landing page draft for: ${opts.ideaText.trim()}. ${brandLine} Write in clear, plain English and keep mobile width safe (no wide fixed boxes).\n\n${guidanceSteps}`;
}

export type PageLinkHealthItem = {
  kind: "link" | "form";
  label: string;
  target: string;
  status: VerifiedDestinationMatch;
};

export function extractPageLinksHealth(
  html: string,
  assets: LandingAuditAssetInventory,
): PageLinkHealthItem[] {
  const safeHtml = (html ?? "").trim();
  if (!safeHtml) return [];
  const items: PageLinkHealthItem[] = [];
  const sections = extractPageSectionsList(safeHtml);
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
  const idAttrRe = /\bid\s*=\s*(?:"([^"]+)"|'([^']+)')/gi;
  let idMatch: RegExpExecArray | null;
  while ((idMatch = idAttrRe.exec(safeHtml)) !== null) {
    const val = (idMatch[1] || idMatch[2] || "").trim();
    if (val) {
      anchorSet.add(val);
      anchorSet.add(val.toLowerCase());
    }
  }
  if (/<main\b/i.test(safeHtml)) anchorSet.add("main");

  // Links & buttons
  const seenKeys = new Set<string>();
  const linkRe = /<a\b[^>]*\bhref=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let lm: RegExpExecArray | null;
  while ((lm = linkRe.exec(safeHtml)) !== null && items.length < 30) {
    const href = (lm[1] ?? "").trim();
    const label =
      (lm[2] ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 40) ||
      "Button / Link";
    const key = `link:${label}:${href}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    items.push({
      kind: "link",
      label,
      target: href || "(empty)",
      status: verifyLandingHref(href, assets, anchorSet),
    });
  }

  // Embedded forms
  for (const slug of extractOmniFormSlugs(safeHtml)) {
    const found = assets.forms.find((f) => f.slug.toLowerCase() === slug);
    items.push({
      kind: "form",
      label: found ? found.name : `Form "${slug}"`,
      target: `/f/${slug}`,
      status: !found
        ? { verified: false, reason: `Form "/f/${slug}" not found` }
        : found.status && found.status !== "active"
          ? { verified: false, reason: `Form "${found.name}" is paused` }
          : { verified: true, kind: "form", label: `Live · ${found.name}` },
    });
  }

  return items;
}

export function formatRelativeUpdated(iso?: string): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  const diffMin = Math.floor((Date.now() - ts) / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
