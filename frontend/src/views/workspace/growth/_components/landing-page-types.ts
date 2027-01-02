import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type {
  LandingPageSectionPatchInput,
  LandingSectionBlueprintKind,
} from "@/convex/lib/marketing_studio_tools.ts";
import { exportHtmlLandingPageStandalone } from "@/lib/landing-html-engine.ts";

export type LandingCanvasElementKind =
  | "text"
  | "button"
  | "shape"
  | "image"
  | "form_embed"
  | "whatsapp_cta"
  | "faq_list";

export type LandingTextEffect = "none" | "shadow" | "lift" | "glow" | "outline";
export type LandingAnimateStyle = "none" | "fade_up" | "zoom_in" | "slide_left";
export type LandingShapeType = "rect" | "circle" | "pill" | "line";

export type LandingCanvasElement = {
  id: string;
  kind: LandingCanvasElementKind;
  role?: string;
  /** Position & size as percentage (0-100) within section desktop canvas. */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  opacity?: number;
  locked?: boolean;
  text?: string;
  fontFamily?: string;
  /** Design px assuming 1440px desktop section width. */
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  textDecoration?: string;
  uppercase?: boolean;
  textAlign?: "left" | "center" | "right";
  lineHeight?: number;
  letterSpacing?: number;
  textEffect?: LandingTextEffect;
  animate?: LandingAnimateStyle;
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderRadius?: number;
  shapeType?: LandingShapeType;
  imageStorageId?: Id<"_storage"> | string;
  imageUrl?: string | null;
  href?: string;
  formSlug?: string;
  whatsappSlug?: string;
  faqItems?: Array<{ q: string; a: string }>;
};

export type LandingSection = {
  id: string;
  name: string;
  hidden?: boolean;
  locked?: boolean;
  heightPx?: number;
  backgroundColor: string;
  backgroundGradient?: string;
  backgroundImageStorageId?: Id<"_storage"> | string;
  backgroundImageUrl?: string | null;
  overlayOpacity?: number;
  elements: LandingCanvasElement[];
};

export type LandingViewport = "desktop" | "tablet" | "mobile";

export type LandingPublishedSnapshot = {
  title: string;
  slug: string;
  htmlContent?: string;
  cssContent?: string;
  accentColor: string;
  publishedAt: string;
};

export type LandingVersionSnapshot = {
  id: string;
  name: string;
  createdAt: string;
  title: string;
  htmlContent?: string;
  cssContent?: string;
  googleFonts?: string[];
  accentColor: string;
};

export type LandingBrandKit = {
  companyName: string;
  tagline?: string;
  accentColor: string;
  logoUrl?: string | null;
  logoDarkUrl?: string | null;
  brandVoiceTone?: string | null;
};

export type EditableLandingPage = {
  pageId?: Id<"landingPages">;
  renderMode?: "canva" | "html";
  title: string;
  slug: string;
  status: "draft" | "published";
  campaignId?: Id<"marketingCampaigns">;
  templateId?: string;
  referenceImageStorageId?: Id<"_storage"> | string;
  referenceImageUrl?: string | null;
  referenceUrl?: string;
  referenceMode?: "style" | "clone";
  seoTitle?: string;
  seoDescription: string;
  ogImageStorageId?: Id<"_storage"> | string;
  ogImageUrl?: string | null;
  faviconStorageId?: Id<"_storage"> | string;
  faviconUrl?: string | null;
  showNavigation: boolean;
  resizeInMobile: boolean;
  accentColor: string;
  floatingChatbotSlug?: string;
  floatingWhatsappSlug?: string;
  htmlContent?: string;
  cssContent?: string;
  googleFonts?: string[];
  floatingOverlays?: LandingCanvasElement[];
  publishedSnapshot?: LandingPublishedSnapshot;
  versionSnapshots?: LandingVersionSnapshot[];
  sections: LandingSection[];
};

export const LANDING_DESKTOP_WIDTH = 1440;
export const LANDING_DEFAULT_SECTION_HEIGHT = 810;

export const LANDING_SECTION_GRADIENTS: Array<{
  label: string;
  backgroundColor: string;
  gradient?: string;
}> = [
  { label: "Obsidian Solid", backgroundColor: "#09090b" },
  {
    label: "Cobalt Glow",
    backgroundColor: "#050816",
    gradient:
      "radial-gradient(circle at 72% 88%, rgba(56, 189, 248, 0.72) 0%, rgba(29, 78, 216, 0.58) 34%, #020617 78%)",
  },
  {
    label: "Aurora Sky",
    backgroundColor: "#071426",
    gradient:
      "linear-gradient(165deg, #020617 18%, #0f172a 52%, #1d4ed8 86%, #60a5fa 100%)",
  },
  {
    label: "Emerald Velvet",
    backgroundColor: "#042f2e",
    gradient: "linear-gradient(155deg, #022c22 0%, #065f46 58%, #10b981 100%)",
  },
  {
    label: "Warm Boutique",
    backgroundColor: "#faf6f0",
    gradient: "linear-gradient(180deg, #fffdf9 0%, #f5efe6 100%)",
  },
  {
    label: "Editorial White",
    backgroundColor: "#ffffff",
  },
  {
    label: "Coral Sunset",
    backgroundColor: "#1f1218",
    gradient: "linear-gradient(150deg, #18181b 20%, #9d174d 68%, #f59e0b 100%)",
  },
];

export function slugifyLandingSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  return cleaned || `landing-${Date.now().toString(36).slice(-5)}`;
}

export function sanitizeSafeHref(raw?: string): string {
  if (!raw) return "#";
  const trimmed = raw.trim();
  if (!trimmed) return "#";
  if (trimmed.startsWith("#")) return trimmed;
  if (/^\/(?:f|wa|book|p|chat)\/[a-z0-9][a-z0-9_-]{0,99}$/i.test(trimmed)) return trimmed;
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return trimmed;
  return "#";
}

function makeUid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function cloneLandingSection(sec: LandingSection): LandingSection {
  return {
    ...sec,
    id: makeUid("sec"),
    elements: sec.elements.map((el) => ({
      ...el,
      id: makeUid("el"),
      ...(el.faqItems
        ? { faqItems: el.faqItems.map((fq) => ({ ...fq })) }
        : {}),
    })),
  };
}

export function buildBlueprintSection(
  blueprint: LandingSectionBlueprintKind,
  opts?: {
    name?: string;
    backgroundColor?: string;
    backgroundGradient?: string;
    textColor?: string;
    accentColor?: string;
    eyebrow?: string;
    headline?: string;
    subheadline?: string;
    body?: string;
    ctaLabel?: string;
    ctaHref?: string;
    items?: Array<{ title: string; description: string; price?: string }>;
    faqItems?: Array<{ q: string; a: string }>;
    formSlug?: string;
    whatsappSlug?: string;
  },
): LandingSection {
  const secId = makeUid("sec");
  const bg = opts?.backgroundColor ?? "#09090b";
  const fg =
    opts?.textColor ??
    (bg.toLowerCase().startsWith("#f") || bg.toLowerCase() === "#ffffff"
      ? "#0f172a"
      : "#ffffff");
  const accent = opts?.accentColor ?? "#38bdf8";
  const cardBg = fg === "#ffffff" ? "rgba(255,255,255,0.08)" : "#ffffff";
  const cardBorder = fg === "#ffffff" ? "rgba(255,255,255,0.16)" : "#e2e8f0";
  const mutedFg = fg === "#ffffff" ? "#cbd5e1" : "#475569";

  if (blueprint === "services") {
    const cards = (opts?.items && opts.items.length > 0
      ? opts.items
      : [
          {
            title: "Strategy & Positioning",
            description: "Clear messaging that turns cold clicks into qualified buyers.",
          },
          {
            title: "Conversion Architecture",
            description: "High-trust sections, fast proof, and frictionless lead capture.",
          },
          {
            title: "Automated Follow-Up",
            description: "Instant WhatsApp and AI concierge routing straight to your inbox.",
          },
        ]
    ).slice(0, 3);

    const elements: LandingCanvasElement[] = [
      {
        id: `${secId}_eyebrow`,
        kind: "shape",
        role: "accent_shape",
        shapeType: "rect",
        x: 72,
        y: 10,
        width: 22,
        height: 28,
        rotation: 0,
        opacity: 0.25,
        backgroundColor: accent,
        borderRadius: 28,
      },
      {
        id: `${secId}_h1`,
        kind: "text",
        role: "headline",
        x: 8,
        y: 10,
        width: 68,
        height: 15,
        text: opts?.headline || "What we do best.",
        fontFamily: "Plus Jakarta Sans",
        fontSize: 64,
        fontWeight: "700",
        textAlign: "left",
        lineHeight: 1.08,
        color: fg,
        animate: "fade_up",
      },
      {
        id: `${secId}_sub`,
        kind: "text",
        role: "subheadline",
        x: 8,
        y: 25,
        width: 56,
        height: 10,
        text:
          opts?.subheadline ||
          "Built around measurable business outcomes, not vanity metrics.",
        fontFamily: "Inter",
        fontSize: 22,
        fontWeight: "400",
        textAlign: "left",
        lineHeight: 1.45,
        color: mutedFg,
      },
    ];

    cards.forEach((card, idx) => {
      const colX = 8 + idx * 29;
      elements.push(
        {
          id: `${secId}_card_${idx}`,
          kind: "shape",
          role: "card_bg",
          shapeType: "rect",
          x: colX,
          y: 41,
          width: 26,
          height: 45,
          opacity: 1,
          backgroundColor: cardBg,
          borderColor: cardBorder,
          borderRadius: 24,
        },
        {
          id: `${secId}_num_${idx}`,
          kind: "text",
          role: "custom",
          x: colX + 2.5,
          y: 45,
          width: 21,
          height: 7,
          text: `0${idx + 1}`,
          fontFamily: "Space Grotesk",
          fontSize: 26,
          fontWeight: "700",
          textAlign: "left",
          color: accent,
        },
        {
          id: `${secId}_ct_${idx}`,
          kind: "text",
          role: "body",
          x: colX + 2.5,
          y: 54,
          width: 21,
          height: 11,
          text: card.title,
          fontFamily: "Plus Jakarta Sans",
          fontSize: 26,
          fontWeight: "700",
          textAlign: "left",
          lineHeight: 1.2,
          color: fg,
        },
        {
          id: `${secId}_cd_${idx}`,
          kind: "text",
          role: "body",
          x: colX + 2.5,
          y: 66,
          width: 21,
          height: 17,
          text: card.description,
          fontFamily: "Inter",
          fontSize: 18,
          fontWeight: "400",
          textAlign: "left",
          lineHeight: 1.45,
          color: mutedFg,
        },
      );
    });

    return {
      id: secId,
      name: opts?.name || "Services",
      heightPx: LANDING_DEFAULT_SECTION_HEIGHT,
      backgroundColor: bg,
      ...(opts?.backgroundGradient ? { backgroundGradient: opts.backgroundGradient } : {}),
      elements,
    };
  }

  if (blueprint === "proof") {
    const cards = (opts?.items && opts.items.length > 0
      ? opts.items
      : [
          {
            title: "Rina Kusuma · CEO, Lumina Clinic",
            description:
              "“We tripled inbound WhatsApp consultations in 30 days with zero extra ad spend.”",
          },
          {
            title: "Daniel Tan · Founder, Apex Studio",
            description:
              "“The cleanest launch workflow we have ever used. Visitors immediately book calls.”",
          },
        ]
    ).slice(0, 2);

    const elements: LandingCanvasElement[] = [
      {
        id: `${secId}_eyebrow`,
        kind: "button",
        role: "eyebrow",
        x: 38,
        y: 10,
        width: 24,
        height: 6,
        text: opts?.eyebrow || "TRUSTED BY TEAMS",
        fontFamily: "Inter",
        fontSize: 15,
        fontWeight: "700",
        uppercase: true,
        textAlign: "center",
        color: fg,
        backgroundColor: `${accent}29`,
        borderRadius: 999,
      },
      {
        id: `${secId}_h1`,
        kind: "text",
        role: "headline",
        x: 15,
        y: 19,
        width: 70,
        height: 15,
        text: opts?.headline || "What clients say after switching.",
        fontFamily: "Plus Jakarta Sans",
        fontSize: 56,
        fontWeight: "700",
        textAlign: "center",
        lineHeight: 1.1,
        color: fg,
      },
    ];

    cards.forEach((card, idx) => {
      const colX = 8 + idx * 44;
      elements.push(
        {
          id: `${secId}_pbg_${idx}`,
          kind: "shape",
          role: "card_bg",
          shapeType: "rect",
          x: colX,
          y: 41,
          width: 40,
          height: 44,
          backgroundColor: cardBg,
          borderColor: cardBorder,
          borderRadius: 24,
        },
        {
          id: `${secId}_pq_${idx}`,
          kind: "text",
          role: "body",
          x: colX + 3.5,
          y: 47,
          width: 33,
          height: 22,
          text: card.description,
          fontFamily: "Playfair Display",
          fontStyle: "italic",
          fontSize: 24,
          fontWeight: "400",
          textAlign: "left",
          lineHeight: 1.45,
          color: fg,
        },
        {
          id: `${secId}_pa_${idx}`,
          kind: "text",
          role: "custom",
          x: colX + 3.5,
          y: 74,
          width: 33,
          height: 7,
          text: card.title,
          fontFamily: "Inter",
          fontSize: 17,
          fontWeight: "700",
          textAlign: "left",
          color: accent,
        },
      );
    });

    return {
      id: secId,
      name: opts?.name || "Testimonials",
      heightPx: LANDING_DEFAULT_SECTION_HEIGHT,
      backgroundColor: bg,
      ...(opts?.backgroundGradient ? { backgroundGradient: opts.backgroundGradient } : {}),
      elements,
    };
  }

  if (blueprint === "pricing") {
    const tiers = (opts?.items && opts.items.length > 0
      ? opts.items
      : [
          {
            title: "Starter",
            price: "$290/mo",
            description: "Core setup, WhatsApp widget & lead form capture.",
          },
          {
            title: "Growth Pro",
            price: "$690/mo",
            description: "Full AI concierge, campaign funnels & CRM automation.",
          },
          {
            title: "Enterprise",
            price: "Custom",
            description: "Multi-brand rollout with dedicated onboarding team.",
          },
        ]
    ).slice(0, 3);

    const elements: LandingCanvasElement[] = [
      {
        id: `${secId}_h1`,
        kind: "text",
        role: "headline",
        x: 15,
        y: 8,
        width: 70,
        height: 14,
        text: opts?.headline || "Simple, transparent plans.",
        fontFamily: "Plus Jakarta Sans",
        fontSize: 58,
        fontWeight: "700",
        textAlign: "center",
        color: fg,
      },
      {
        id: `${secId}_sub`,
        kind: "text",
        role: "subheadline",
        x: 20,
        y: 22,
        width: 60,
        height: 8,
        text: opts?.subheadline || "Start lean and scale as your campaigns grow.",
        fontFamily: "Inter",
        fontSize: 21,
        textAlign: "center",
        color: mutedFg,
      },
    ];

    tiers.forEach((tier, idx) => {
      const colX = 8 + idx * 29;
      const featured = idx === 1;
      elements.push(
        {
          id: `${secId}_tbg_${idx}`,
          kind: "shape",
          role: "card_bg",
          shapeType: "rect",
          x: colX,
          y: 34,
          width: 26,
          height: 55,
          backgroundColor: featured ? accent : cardBg,
          borderColor: featured ? accent : cardBorder,
          borderRadius: 24,
        },
        {
          id: `${secId}_tn_${idx}`,
          kind: "text",
          role: "body",
          x: colX + 2.5,
          y: 39,
          width: 21,
          height: 7,
          text: tier.title,
          fontFamily: "Plus Jakarta Sans",
          fontSize: 22,
          fontWeight: "700",
          textAlign: "left",
          color: featured ? "#ffffff" : fg,
        },
        {
          id: `${secId}_tp_${idx}`,
          kind: "text",
          role: "custom",
          x: colX + 2.5,
          y: 47,
          width: 21,
          height: 11,
          text: tier.price || "$490",
          fontFamily: "Space Grotesk",
          fontSize: 38,
          fontWeight: "700",
          textAlign: "left",
          color: featured ? "#ffffff" : accent,
        },
        {
          id: `${secId}_td_${idx}`,
          kind: "text",
          role: "body",
          x: colX + 2.5,
          y: 60,
          width: 21,
          height: 15,
          text: tier.description,
          fontFamily: "Inter",
          fontSize: 17,
          textAlign: "left",
          lineHeight: 1.45,
          color: featured ? "rgba(255,255,255,0.92)" : mutedFg,
        },
        {
          id: `${secId}_tb_${idx}`,
          kind: "button",
          role: "cta",
          x: colX + 2.5,
          y: 78,
          width: 21,
          height: 7,
          text: "Choose Plan",
          href: opts?.ctaHref || "#contact",
          fontFamily: "Inter",
          fontSize: 16,
          fontWeight: "700",
          textAlign: "center",
          color: featured ? accent : "#ffffff",
          backgroundColor: featured ? "#ffffff" : accent,
          borderRadius: 999,
        },
      );
    });

    return {
      id: secId,
      name: opts?.name || "Pricing",
      heightPx: LANDING_DEFAULT_SECTION_HEIGHT,
      backgroundColor: bg,
      ...(opts?.backgroundGradient ? { backgroundGradient: opts.backgroundGradient } : {}),
      elements,
    };
  }

  if (blueprint === "faq") {
    const faqs =
      opts?.faqItems && opts.faqItems.length > 0
        ? opts.faqItems
        : [
            {
              q: "How fast can we launch our campaign?",
              a: "Most teams launch their complete page, form, and WhatsApp routing in under 48 hours.",
            },
            {
              q: "Do leads flow straight into our CRM Inbox?",
              a: "Yes — every embedded form submission and WhatsApp click automatically routes to Sales & Operations.",
            },
            {
              q: "Can we customize the copy and design anytime?",
              a: "Every headline, button, color, and image can be adjusted directly on this canvas with instant publish.",
            },
          ];

    return {
      id: secId,
      name: opts?.name || "FAQs",
      heightPx: LANDING_DEFAULT_SECTION_HEIGHT,
      backgroundColor: bg,
      ...(opts?.backgroundGradient ? { backgroundGradient: opts.backgroundGradient } : {}),
      elements: [
        {
          id: `${secId}_h1`,
          kind: "text",
          role: "headline",
          x: 8,
          y: 12,
          width: 34,
          height: 22,
          text: opts?.headline || "Questions? We have answers.",
          fontFamily: "Plus Jakarta Sans",
          fontSize: 54,
          fontWeight: "700",
          textAlign: "left",
          lineHeight: 1.1,
          color: fg,
        },
        {
          id: `${secId}_sub`,
          kind: "text",
          role: "subheadline",
          x: 8,
          y: 36,
          width: 32,
          height: 12,
          text:
            opts?.subheadline ||
            "Everything you need to know before getting started with our team.",
          fontFamily: "Inter",
          fontSize: 20,
          textAlign: "left",
          lineHeight: 1.45,
          color: mutedFg,
        },
        {
          id: `${secId}_faqs`,
          kind: "faq_list",
          role: "faq",
          x: 45,
          y: 12,
          width: 47,
          height: 74,
          color: fg,
          backgroundColor: cardBg,
          borderColor: cardBorder,
          borderRadius: 18,
          faqItems: faqs,
        },
      ],
    };
  }

  if (blueprint === "contact") {
    const hasForm = Boolean(opts?.formSlug);
    const hasWa = Boolean(opts?.whatsappSlug);
    const elements: LandingCanvasElement[] = [
      {
        id: `${secId}_eyebrow`,
        kind: "button",
        role: "eyebrow",
        x: 8,
        y: 12,
        width: 18,
        height: 6,
        text: opts?.eyebrow || "GET STARTED",
        fontFamily: "Inter",
        fontSize: 15,
        fontWeight: "700",
        uppercase: true,
        textAlign: "center",
        color: "#ffffff",
        backgroundColor: accent,
        borderRadius: 999,
      },
      {
        id: `${secId}_h1`,
        kind: "text",
        role: "headline",
        x: 8,
        y: 22,
        width: 40,
        height: 24,
        text: opts?.headline || "Ready to take the next step?",
        fontFamily: "Plus Jakarta Sans",
        fontSize: 56,
        fontWeight: "700",
        textAlign: "left",
        lineHeight: 1.1,
        color: fg,
      },
      {
        id: `${secId}_body`,
        kind: "text",
        role: "body",
        x: 8,
        y: 48,
        width: 38,
        height: 16,
        text:
          opts?.body ||
          "Fill out the quick form or reach our specialists directly on WhatsApp for a tailored walkthrough.",
        fontFamily: "Inter",
        fontSize: 20,
        textAlign: "left",
        lineHeight: 1.5,
        color: mutedFg,
      },
      hasWa
        ? {
            id: `${secId}_wa`,
            kind: "whatsapp_cta",
            role: "cta",
            x: 8,
            y: 68,
            width: 24,
            height: 8,
            text: opts?.ctaLabel || "Chat on WhatsApp",
            whatsappSlug: opts?.whatsappSlug,
            fontFamily: "Inter",
            fontSize: 18,
            fontWeight: "700",
            textAlign: "center",
            color: "#ffffff",
            backgroundColor: "#16a34a",
            borderRadius: 999,
          }
        : {
            id: `${secId}_cta`,
            kind: "button",
            role: "cta",
            x: 8,
            y: 68,
            width: 22,
            height: 8,
            text: opts?.ctaLabel || "Book a Discovery Call",
            href: opts?.ctaHref || "#",
            fontFamily: "Inter",
            fontSize: 18,
            fontWeight: "700",
            textAlign: "center",
            color: "#ffffff",
            backgroundColor: accent,
            borderRadius: 999,
          },
      {
        id: `${secId}_form`,
        kind: "form_embed",
        role: "form",
        x: 51,
        y: 10,
        width: 42,
        height: 78,
        text: hasForm ? `Form: ${opts?.formSlug}` : "Lead Capture Form",
        ...(opts?.formSlug ? { formSlug: opts.formSlug } : {}),
        color: fg,
        backgroundColor: cardBg,
        borderColor: cardBorder,
        borderRadius: 24,
      },
    ];

    return {
      id: secId,
      name: opts?.name || "Contact",
      heightPx: LANDING_DEFAULT_SECTION_HEIGHT,
      backgroundColor: bg,
      ...(opts?.backgroundGradient ? { backgroundGradient: opts.backgroundGradient } : {}),
      elements,
    };
  }

  // Default: Hero blueprint (Canva aesthetic with bold typography + geometric accent pills)
  const heroBg = opts?.backgroundColor ?? "#050816";
  const heroGrad =
    opts?.backgroundGradient ??
    "radial-gradient(circle at 72% 88%, rgba(56, 189, 248, 0.72) 0%, rgba(29, 78, 216, 0.58) 34%, #020617 78%)";
  const heroFg = opts?.textColor ?? "#ffffff";

  return {
    id: secId,
    name: opts?.name || "Home",
    heightPx: LANDING_DEFAULT_SECTION_HEIGHT,
    backgroundColor: heroBg,
    backgroundGradient: heroGrad,
    elements: [
      {
        id: `${secId}_blob1`,
        kind: "shape",
        role: "accent_shape",
        shapeType: "rect",
        x: 5,
        y: 52,
        width: 18,
        height: 36,
        opacity: 0.32,
        backgroundColor: accent,
        borderRadius: 36,
      },
      {
        id: `${secId}_blob2`,
        kind: "shape",
        role: "accent_shape",
        shapeType: "rect",
        x: 75,
        y: 22,
        width: 18,
        height: 34,
        opacity: 0.28,
        backgroundColor: "#ffffff",
        borderRadius: 36,
      },
      {
        id: `${secId}_eyebrow`,
        kind: "button",
        role: "eyebrow",
        x: 37,
        y: 17,
        width: 26,
        height: 6.5,
        text: opts?.eyebrow || "MODERN GROWTH SYSTEM",
        fontFamily: "Inter",
        fontSize: 15,
        fontWeight: "700",
        uppercase: true,
        textAlign: "center",
        color: heroFg,
        backgroundColor: "rgba(255,255,255,0.14)",
        borderColor: "rgba(255,255,255,0.28)",
        borderRadius: 999,
      },
      {
        id: `${secId}_h1`,
        kind: "text",
        role: "headline",
        x: 16,
        y: 27,
        width: 68,
        height: 26,
        text: opts?.headline || "Grow your\npresence.",
        fontFamily: "Poppins",
        fontSize: 88,
        fontWeight: "700",
        textAlign: "center",
        lineHeight: 1.02,
        textEffect: "shadow",
        animate: "fade_up",
        color: heroFg,
      },
      {
        id: `${secId}_sub`,
        kind: "text",
        role: "subheadline",
        x: 24,
        y: 55,
        width: 52,
        height: 15,
        text:
          opts?.subheadline ||
          "We help put your company on the digital map with high-converting pages, instant chat, and automated follow-up.",
        fontFamily: "Inter",
        fontSize: 24,
        fontWeight: "400",
        textAlign: "center",
        lineHeight: 1.45,
        color: heroFg === "#ffffff" ? "#e2e8f0" : "#475569",
      },
      {
        id: `${secId}_cta`,
        kind: "button",
        role: "cta",
        x: 39,
        y: 74,
        width: 22,
        height: 8.5,
        text: opts?.ctaLabel || "Get Started Today",
        href: opts?.ctaHref || "#contact",
        fontFamily: "Poppins",
        fontSize: 19,
        fontWeight: "700",
        textAlign: "center",
        textEffect: "lift",
        color: "#09090b",
        backgroundColor: "#ffffff",
        borderRadius: 999,
      },
    ],
  };
}

export const SECTION_BLUEPRINT_META: Array<{
  id: LandingSectionBlueprintKind;
  label: string;
  description: string;
}> = [
  { id: "hero", label: "Hero Banner", description: "Bold headline, subtitle & primary CTA" },
  { id: "services", label: "Services / Features", description: "3-column capability cards" },
  { id: "proof", label: "Testimonials / Proof", description: "Client quotes & trust highlights" },
  { id: "pricing", label: "Pricing Tiers", description: "3 plan cards with highlighted tier" },
  { id: "faq", label: "FAQs Accordion", description: "Interactive expandable Q&A block" },
  { id: "contact", label: "Contact & Form", description: "CTA + live Flowkestra Lead Form or WhatsApp" },
];

export type LandingStarterTemplate = {
  id: string;
  name: string;
  category: string;
  tagline: string;
  accentColor: string;
  previewBg: string;
  build: () => Pick<
    EditableLandingPage,
    | "templateId"
    | "title"
    | "seoDescription"
    | "showNavigation"
    | "resizeInMobile"
    | "accentColor"
    | "sections"
  >;
};

export const LANDING_STARTER_TEMPLATES: LandingStarterTemplate[] = [
  {
    id: "agency_saas_cobalt",
    name: "Agency & SaaS Growth",
    category: "High-Tech Gradient",
    tagline: "Dark cobalt glow matching Canva's flagship website look",
    accentColor: "#38bdf8",
    previewBg: "linear-gradient(155deg,#020617 20%,#1d4ed8 80%,#60a5fa 100%)",
    build: () => ({
      templateId: "agency_saas_cobalt",
      title: "Grow Your Presence",
      seoDescription: "Turn traffic into qualified pipeline with a high-converting growth system.",
      showNavigation: true,
      resizeInMobile: true,
      accentColor: "#38bdf8",
      sections: [
        buildBlueprintSection("hero", {
          name: "Home",
          headline: "Grow your\npresence.",
          subheadline:
            "We help put your company on the digital map with high-converting pages, instant chat, and automated follow-up.",
          ctaLabel: "Book Strategy Call",
          ctaHref: "#contact",
          accentColor: "#38bdf8",
        }),
        buildBlueprintSection("services", {
          name: "Services",
          backgroundColor: "#09090b",
          accentColor: "#38bdf8",
        }),
        buildBlueprintSection("faq", {
          name: "FAQs",
          backgroundColor: "#050816",
          backgroundGradient:
            "linear-gradient(180deg, #09090b 0%, #0f172a 70%, #1e3a8a 100%)",
          accentColor: "#38bdf8",
        }),
        buildBlueprintSection("contact", {
          name: "Contact",
          backgroundColor: "#020617",
          accentColor: "#38bdf8",
        }),
      ],
    }),
  },
  {
    id: "boutique_service_booking",
    name: "Service & Consultation",
    category: "Warm Editorial",
    tagline: "Warm ivory canvas with serif elegance and instant booking CTA",
    accentColor: "#059669",
    previewBg: "linear-gradient(160deg,#fffdf9 0%,#ecfdf5 60%,#059669 100%)",
    build: () => ({
      templateId: "boutique_service_booking",
      title: "Private Consultation",
      seoDescription: "Book a 1-on-1 consultation tailored to your goals.",
      showNavigation: true,
      resizeInMobile: true,
      accentColor: "#059669",
      sections: [
        buildBlueprintSection("hero", {
          name: "Home",
          backgroundColor: "#faf6f0",
          backgroundGradient: "linear-gradient(170deg, #fffdf9 0%, #f5efe6 65%, #d1fae5 100%)",
          textColor: "#1c1917",
          accentColor: "#059669",
          eyebrow: "BOUTIQUE ADVISORY",
          headline: "Clarity & results\nin every session.",
          subheadline: "Personalized strategy built around your team, timeline, and budget.",
          ctaLabel: "Reserve Consultation",
        }),
        buildBlueprintSection("services", {
          name: "Packages",
          backgroundColor: "#ffffff",
          textColor: "#1c1917",
          accentColor: "#059669",
          headline: "How we work together.",
        }),
        buildBlueprintSection("proof", {
          name: "Client Stories",
          backgroundColor: "#faf6f0",
          textColor: "#1c1917",
          accentColor: "#059669",
        }),
        buildBlueprintSection("contact", {
          name: "Book Now",
          backgroundColor: "#064e3b",
          textColor: "#ffffff",
          accentColor: "#10b981",
          headline: "Lock in your consultation slot.",
        }),
      ],
    }),
  },
  {
    id: "flash_promo_campaign",
    name: "Promo & Campaign Offer",
    category: "Direct Response",
    tagline: "Bold high-urgency offer page built to convert ad clicks",
    accentColor: "#f59e0b",
    previewBg: "linear-gradient(150deg,#18181b 25%,#9d174d 72%,#f59e0b 100%)",
    build: () => ({
      templateId: "flash_promo_campaign",
      title: "Limited Campaign Offer",
      seoDescription: "Claim our limited-time campaign bundle before seats fill up.",
      showNavigation: false,
      resizeInMobile: true,
      accentColor: "#f59e0b",
      sections: [
        buildBlueprintSection("hero", {
          name: "Offer",
          backgroundColor: "#18181b",
          backgroundGradient: "linear-gradient(145deg, #18181b 20%, #7c2d12 75%, #f59e0b 100%)",
          textColor: "#ffffff",
          accentColor: "#f59e0b",
          eyebrow: "LIMITED CAMPAIGN OFFER",
          headline: "Launch faster.\nSave 30% this month.",
          subheadline: "Everything your campaign needs to capture, qualify, and close leads from day one.",
          ctaLabel: "Claim Offer Now",
        }),
        buildBlueprintSection("pricing", {
          name: "Bundles",
          backgroundColor: "#09090b",
          textColor: "#ffffff",
          accentColor: "#f59e0b",
          headline: "Pick your campaign bundle.",
        }),
        buildBlueprintSection("faq", {
          name: "FAQs",
          backgroundColor: "#18181b",
          textColor: "#ffffff",
          accentColor: "#f59e0b",
        }),
        buildBlueprintSection("contact", {
          name: "Claim Deal",
          backgroundColor: "#09090b",
          textColor: "#ffffff",
          accentColor: "#f59e0b",
          headline: "Claim your spot before cutoff.",
        }),
      ],
    }),
  },
  {
    id: "webinar_lead_magnet",
    name: "Webinar & Lead Magnet",
    category: "Lead Capture",
    tagline: "Crisp white + indigo layout optimized for workshop signups",
    accentColor: "#4f46e5",
    previewBg: "linear-gradient(155deg,#eef2ff 0%,#6366f1 75%,#312e81 100%)",
    build: () => ({
      templateId: "webinar_lead_magnet",
      title: "Live Masterclass Signup",
      seoDescription: "Join our live practical workshop and get the full playbook.",
      showNavigation: true,
      resizeInMobile: true,
      accentColor: "#4f46e5",
      sections: [
        buildBlueprintSection("hero", {
          name: "Register",
          backgroundColor: "#eef2ff",
          backgroundGradient: "linear-gradient(160deg, #ffffff 10%, #e0e7ff 65%, #c7d2fe 100%)",
          textColor: "#0f172a",
          accentColor: "#4f46e5",
          eyebrow: "FREE LIVE WORKSHOP",
          headline: "Build a repeatable\ngrowth engine.",
          subheadline: "Live 45-minute walkthrough plus downloadable checklists and templates.",
          ctaLabel: "Save My Seat",
        }),
        buildBlueprintSection("services", {
          name: "Agenda",
          backgroundColor: "#ffffff",
          textColor: "#0f172a",
          accentColor: "#4f46e5",
          headline: "What you will walk away with.",
        }),
        buildBlueprintSection("proof", {
          name: "Speakers",
          backgroundColor: "#f8fafc",
          textColor: "#0f172a",
          accentColor: "#4f46e5",
          headline: "Past attendee feedback.",
        }),
        buildBlueprintSection("contact", {
          name: "Reserve Seat",
          backgroundColor: "#312e81",
          textColor: "#ffffff",
          accentColor: "#818cf8",
          headline: "Register in 15 seconds.",
        }),
      ],
    }),
  },
  {
    id: "product_launch_showcase",
    name: "Product Launch Showcase",
    category: "Sleek Showcase",
    tagline: "Minimal dark showcase with cyan accents and transparent tiers",
    accentColor: "#06b6d4",
    previewBg: "linear-gradient(155deg,#09090b 30%,#083344 75%,#06b6d4 100%)",
    build: () => ({
      templateId: "product_launch_showcase",
      title: "Product Release 2.0",
      seoDescription: "Meet our fastest, cleanest release built for modern operators.",
      showNavigation: true,
      resizeInMobile: true,
      accentColor: "#06b6d4",
      sections: [
        buildBlueprintSection("hero", {
          name: "Spotlight",
          backgroundColor: "#09090b",
          backgroundGradient: "radial-gradient(circle at 50% 85%, rgba(6,182,212,0.45) 0%, #09090b 70%)",
          textColor: "#ffffff",
          accentColor: "#06b6d4",
          eyebrow: "INTRODUCING VERSION 2.0",
          headline: "Engineered for\neffortless speed.",
          subheadline: "Smarter workflows, cleaner interface, and zero friction from click to close.",
          ctaLabel: "Reserve Early Access",
        }),
        buildBlueprintSection("services", {
          name: "Highlights",
          backgroundColor: "#09090b",
          textColor: "#ffffff",
          accentColor: "#06b6d4",
          headline: "Crafted in every detail.",
        }),
        buildBlueprintSection("pricing", {
          name: "Pricing",
          backgroundColor: "#0f172a",
          textColor: "#ffffff",
          accentColor: "#06b6d4",
        }),
        buildBlueprintSection("contact", {
          name: "Pre-Order",
          backgroundColor: "#09090b",
          textColor: "#ffffff",
          accentColor: "#06b6d4",
          headline: "Request a live product tour.",
        }),
      ],
    }),
  },
  {
    id: "minimal_bio_links",
    name: "Minimal Bio & Links",
    category: "Creator & Brand Hub",
    tagline: "Clean 2-section bio hub connecting socials, WhatsApp & inquiry form",
    accentColor: "#ec4899",
    previewBg: "linear-gradient(160deg,#fdf2f8 0%,#fce7f3 55%,#ec4899 100%)",
    build: () => ({
      templateId: "minimal_bio_links",
      title: "Brand Links Hub",
      seoDescription: "Explore our services, chat on WhatsApp, or book an inquiry.",
      showNavigation: false,
      resizeInMobile: true,
      accentColor: "#ec4899",
      sections: [
        buildBlueprintSection("hero", {
          name: "Welcome",
          backgroundColor: "#ffffff",
          backgroundGradient: "linear-gradient(170deg, #ffffff 0%, #fdf2f8 100%)",
          textColor: "#18181b",
          accentColor: "#ec4899",
          eyebrow: "OFFICIAL LINKS",
          headline: "Hello, we're\nready to help.",
          subheadline: "Tap below to explore our flagship offers or start a quick conversation.",
          ctaLabel: "Message Us Now",
        }),
        buildBlueprintSection("contact", {
          name: "Connect",
          backgroundColor: "#18181b",
          textColor: "#ffffff",
          accentColor: "#ec4899",
          headline: "Send us a quick note.",
        }),
      ],
    }),
  },
];

export function buildSectionFromAiPatch(
  input: LandingPageSectionPatchInput,
  fallbackIndex = 0,
): LandingSection {
  const blueprint: LandingSectionBlueprintKind =
    input.blueprint ??
    (input.faqItems && input.faqItems.length > 0
      ? "faq"
      : input.formSlug
        ? "contact"
        : fallbackIndex === 0
          ? "hero"
          : fallbackIndex === 1
            ? "services"
            : fallbackIndex === 2
              ? "faq"
              : "contact");

  return buildBlueprintSection(blueprint, {
    name: input.name,
    backgroundColor: input.backgroundColor,
    backgroundGradient: input.backgroundGradient,
    textColor: input.textColor,
    accentColor: input.accentColor,
    eyebrow: input.eyebrow,
    headline: input.headline,
    subheadline: input.subheadline,
    body: input.body,
    ctaLabel: input.ctaLabel,
    ctaHref: input.ctaHref,
    items: input.items,
    faqItems: input.faqItems,
    formSlug: input.formSlug,
    whatsappSlug: input.whatsappSlug,
  });
}

export function serializeElementsForMutation(elements: LandingCanvasElement[]) {
  return elements.map((el) => {
    const { imageUrl: _unusedImageUrl, imageStorageId, ...rest } = el;
    void _unusedImageUrl;
    return {
      ...rest,
      ...(imageStorageId
        ? { imageStorageId: imageStorageId as Id<"_storage"> }
        : {}),
    };
  });
}

export function serializeSectionsForMutation(sections: LandingSection[]) {
  return sections.map((sec) => ({
    id: sec.id,
    name: sec.name,
    ...(sec.hidden ? { hidden: true } : {}),
    ...(sec.locked ? { locked: true } : {}),
    ...(typeof sec.heightPx === "number" ? { heightPx: sec.heightPx } : {}),
    backgroundColor: sec.backgroundColor,
    ...(sec.backgroundGradient ? { backgroundGradient: sec.backgroundGradient } : {}),
    ...(sec.backgroundImageStorageId
      ? { backgroundImageStorageId: sec.backgroundImageStorageId as Id<"_storage"> }
      : {}),
    ...(typeof sec.overlayOpacity === "number"
      ? { overlayOpacity: sec.overlayOpacity }
      : {}),
    elements: serializeElementsForMutation(sec.elements),
  }));
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Generates a clean self-contained responsive HTML5 file for external hosting. */
export function exportLandingPageToStandaloneHtml(
  page: Pick<
    EditableLandingPage,
    | "renderMode"
    | "title"
    | "seoTitle"
    | "seoDescription"
    | "ogImageUrl"
    | "faviconUrl"
    | "showNavigation"
    | "resizeInMobile"
    | "accentColor"
    | "htmlContent"
    | "cssContent"
    | "googleFonts"
    | "sections"
  >,
): string {
  if (page.renderMode === "html" && page.htmlContent) {
    return exportHtmlLandingPageStandalone({
      title: page.title,
      seoTitle: page.seoTitle,
      seoDescription: page.seoDescription,
      ogImageUrl: page.ogImageUrl,
      faviconUrl: page.faviconUrl,
      htmlContent: page.htmlContent,
      cssContent: page.cssContent,
      googleFonts: page.googleFonts,
      accentColor: page.accentColor,
    });
  }
  const visibleSections = page.sections.filter((s) => !s.hidden);
  const fonts = new Set<string>(["Plus Jakarta Sans", "Inter"]);
  for (const s of visibleSections) {
    for (const el of s.elements) {
      if (el.fontFamily) fonts.add(el.fontFamily);
    }
  }
  const fontUrl = `https://fonts.googleapis.com/css2?${Array.from(fonts)
    .map((f) => `family=${encodeURIComponent(f)}:wght@400;600;700;800`)
    .join("&")}&display=swap`;

  const navHtml = page.showNavigation
    ? `<header class="omni-nav"><div class="omni-nav-inner"><span class="omni-brand">${escapeHtml(
        page.title,
      )}</span><nav>${visibleSections
        .map(
          (sec) =>
            `<a href="#sec-${escapeHtml(sec.id)}">${escapeHtml(sec.name)}</a>`,
        )
        .join("")}</nav></div></header>`
    : "";

  const sectionsHtml = visibleSections
    .map((sec) => {
      const height = sec.heightPx ?? LANDING_DEFAULT_SECTION_HEIGHT;
      const bgStyle = sec.backgroundGradient
        ? `background:${sec.backgroundGradient};background-color:${escapeHtml(sec.backgroundColor)};`
        : `background-color:${escapeHtml(sec.backgroundColor)};`;
      const elementsHtml = sec.elements
        .map((el) => {
          const posStyle = `left:${el.x}%;top:${el.y}%;width:${el.width}%;height:${el.height}%;transform:rotate(${el.rotation ?? 0}deg);opacity:${el.opacity ?? 1};`;
          if (el.kind === "shape") {
            return `<div class="omni-el omni-shape" style="${posStyle}background:${escapeHtml(
              el.backgroundColor ?? page.accentColor,
            )};border-radius:${el.shapeType === "circle" ? "9999px" : `${el.borderRadius ?? 20}px`};${
              el.borderColor ? `border:1px solid ${escapeHtml(el.borderColor)};` : ""
            }"></div>`;
          }
          if (el.kind === "image" && el.imageUrl) {
            return `<div class="omni-el" style="${posStyle}"><img src="${escapeHtml(
              el.imageUrl,
            )}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:${el.borderRadius ?? 16}px;" /></div>`;
          }
          if (el.kind === "faq_list" && el.faqItems) {
            const itemsHtml = el.faqItems
              .map(
                (fq) =>
                  `<details style="border:1px solid ${escapeHtml(
                    el.borderColor ?? "rgba(255,255,255,0.2)",
                  )};background:${escapeHtml(
                    el.backgroundColor ?? "rgba(255,255,255,0.06)",
                  )};border-radius:14px;padding:14px 18px;margin-bottom:10px;color:${escapeHtml(
                    el.color ?? "#fff",
                  )}"><summary style="cursor:pointer;font-weight:700;">${escapeHtml(
                    fq.q,
                  )}</summary><p style="margin:8px 0 0;opacity:0.85;">${escapeHtml(
                    fq.a,
                  )}</p></details>`,
              )
              .join("");
            return `<div class="omni-el omni-stackable" style="${posStyle}overflow:auto;">${itemsHtml}</div>`;
          }
          if (el.kind === "button" || el.kind === "whatsapp_cta") {
            const href = sanitizeSafeHref(
              el.kind === "whatsapp_cta" && el.whatsappSlug
                ? `https://wa.me/`
                : el.href,
            );
            return `<a class="omni-el omni-stackable" href="${escapeHtml(
              href,
            )}" style="${posStyle}display:flex;align-items:center;justify-content:center;text-decoration:none;border-radius:${
              el.borderRadius ?? 999
            }px;background:${escapeHtml(
              el.backgroundColor ?? page.accentColor,
            )};color:${escapeHtml(el.color ?? "#ffffff")};font-family:'${escapeHtml(
              el.fontFamily ?? "Inter",
            )}',sans-serif;font-weight:${escapeHtml(el.fontWeight ?? "700")};font-size:${
              el.fontSize ?? 18
            }px;">${escapeHtml(el.text ?? "Get Started")}</a>`;
          }
          return `<div class="omni-el omni-stackable" style="${posStyle}color:${escapeHtml(
            el.color ?? "#ffffff",
          )};font-family:'${escapeHtml(
            el.fontFamily ?? "Inter",
          )}',sans-serif;font-size:${el.fontSize ?? 24}px;font-weight:${escapeHtml(
            el.fontWeight ?? "400",
          )};line-height:${el.lineHeight ?? 1.35};text-align:${
            el.textAlign ?? "left"
          };white-space:pre-wrap;">${escapeHtml(el.text ?? "")}</div>`;
        })
        .join("");

      return `<section id="sec-${escapeHtml(sec.id)}" class="omni-sec" style="${bgStyle}min-height:${height}px;">${
        sec.backgroundImageUrl
          ? `<img class="omni-bg-img" src="${escapeHtml(sec.backgroundImageUrl)}" alt="" />`
          : ""
      }<div class="omni-stage">${elementsHtml}</div></section>`;
    })
    .join("");

  const mobileCss = page.resizeInMobile
    ? `@media (max-width:768px){.omni-sec{min-height:auto!important;padding:56px 20px!important}.omni-stage{height:auto!important;display:flex;flex-direction:column;gap:18px}.omni-shape{display:none!important}.omni-el.omni-stackable{position:static!important;width:100%!important;height:auto!important;transform:none!important;font-size:clamp(16px,4.5vw,38px)!important;text-align:left!important}}`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(page.title)}</title>
${page.seoDescription ? `<meta name="description" content="${escapeHtml(page.seoDescription)}" />` : ""}
<link rel="stylesheet" href="${fontUrl}" />
<style>
html{scroll-behavior:smooth}*{box-sizing:border-box}body{margin:0;font-family:'Inter',sans-serif;background:#09090b;color:#fff}
.omni-nav{position:sticky;top:0;z-index:50;backdrop-filter:blur(12px);background:rgba(9,9,11,0.78);border-bottom:1px solid rgba(255,255,255,0.1)}
.omni-nav-inner{max-width:1280px;margin:0 auto;padding:12px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px}
.omni-brand{font-weight:700;font-size:15px}.omni-nav nav{display:flex;gap:18px;flex-wrap:wrap}.omni-nav a{color:#e2e8f0;text-decoration:none;font-size:13px;font-weight:500}.omni-nav a:hover{color:#fff}
.omni-sec{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center}
.omni-bg-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.45}
.omni-stage{position:relative;width:100%;max-width:1440px;height:810px}
.omni-el{position:absolute}
${mobileCss}
</style>
</head>
<body>
${navHtml}
${sectionsHtml}
</body>
</html>`;
}
