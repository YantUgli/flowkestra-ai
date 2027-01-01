export type MarketingBriefType =
  | "landing_page"
  | "pitch_deck"
  | "social_posts"
  | "blog_article"
  | "youtube_script"
  | "campaign_broadcast"
  | "custom";

export type BriefSourceKind =
  | "template"
  | "ai_custom"
  | "strategy_handoff"
  | "legacy_form";

export type BriefCardSegment = "all" | "b2b" | "b2c";

export interface BriefCardSpec {
  cardId: string;
  title: string;
  hint: string;
  placeholder?: string;
  foundationCardKey?: string;
  segment?: BriefCardSegment;
}

export interface BriefGroupSpec {
  heading: string;
  hint: string;
  cards: BriefCardSpec[];
}

export interface BriefCard extends BriefCardSpec {
  content: string;
  prefilledFromFoundation?: boolean;
}

export interface BriefGroup {
  heading: string;
  hint: string;
  cards: BriefCard[];
}

export interface BuiltInBriefTemplate {
  slug: string;
  briefType: Exclude<MarketingBriefType, "custom">;
  title: string;
  summary: string;
  rationale: string;
  speedLabel: string;
  recommendedStart?: boolean;
  groups: BriefGroupSpec[];
}

export interface LegacyBriefContentShape {
  headline: string;
  hook: string;
  targetReader: string;
  keyPoints: string[];
  sections: Array<{ heading: string; body: string }>;
  cta: string;
  creativeNotes: string;
}

export const BRIEF_FORMAT_LABELS: Readonly<Record<MarketingBriefType, string>> = {
  landing_page: "Landing Page",
  pitch_deck: "Pitch Deck",
  social_posts: "Social Posts",
  blog_article: "Blog Article",
  youtube_script: "YouTube Script",
  campaign_broadcast: "Campaign / Broadcast",
  custom: "Custom Brief",
};

const BRIEF_STATUS_LABELS: Readonly<Record<string, string>> = {
  draft: "Draft",
  ready_for_creative: "Ready for Creative",
  sent: "Sent",
};

/**
 * Single source of truth for the 6 built-in Client Brief formats.
 * Every Playbook link (`foundationCardKey`) maps directly to `FOUNDATION_CARD_MAP`
 * so opening a format quietly pre-fills context without duplicating effort.
 */
export const BUILT_IN_BRIEF_TEMPLATES: readonly BuiltInBriefTemplate[] = [
  {
    slug: "landing_page",
    briefType: "landing_page",
    title: "Landing Page",
    summary:
      "Hero promise, reader problem, main offer, proof, and a clear next step ready for design or page building.",
    rationale:
      "Organizes every essential block a designer or page builder needs from top fold to final call to action.",
    speedLabel: "Start here",
    recommendedStart: true,
    groups: [
      {
        heading: "Hero & Promise",
        hint: "What visitors see in the first 5 seconds",
        cards: [
          {
            cardId: "lp_headline",
            title: "Headline & Opening Promise",
            hint: "One crisp line saying what you help people achieve — paired with your Playbook.",
            placeholder: "Write the bold main headline and a short supporting subheadline...",
            foundationCardKey: "gw_value_proposition",
            segment: "all",
          },
          {
            cardId: "lp_audience",
            title: "Who It's For",
            hint: "The exact buyer who should read this page and feel understood right away.",
            placeholder: "Describe who visits this page and what situation brought them here...",
            foundationCardKey: "gw_icp_firmographic",
            segment: "all",
          },
          {
            cardId: "lp_pain",
            title: "Problem We Solve",
            hint: "The frustrating gap or headache keeping this buyer from moving forward today.",
            placeholder: "List the top 2–3 frustrations your offer fixes clearly...",
            foundationCardKey: "gw_icp_psychographic",
            segment: "all",
          },
        ],
      },
      {
        heading: "Story & Proof",
        hint: "Why your offer works and why buyers can trust you",
        cards: [
          {
            cardId: "lp_offer",
            title: "Main Offer & Pricing",
            hint: "What is included, how it works, and any starting price or package tiers.",
            placeholder: "Summarize the offer, simple 3-step flow, and clear pricing notes...",
            foundationCardKey: "gw_offer_snapshot",
            segment: "all",
          },
          {
            cardId: "lp_proof",
            title: "Proof, Stories & Guarantees",
            hint: "Your promise, risk-reversal policy, or customer quotes that build confidence.",
            placeholder: "Share real wins, short quotes, trial terms, or [Insert quote here]...",
            foundationCardKey: "gw_risk_reversal",
            segment: "all",
          },
        ],
      },
      {
        heading: "Action & Design Notes",
        hint: "What visitors click next and how the page should look and sound",
        cards: [
          {
            cardId: "lp_cta",
            title: "Call to Action & Next Step",
            hint: "The single button label and what happens right after someone clicks.",
            placeholder: "e.g., Book a Free Call → opens calendar link or WhatsApp chat...",
            segment: "all",
          },
          {
            cardId: "lp_notes",
            title: "Brand Voice & Design Notes",
            hint: "Tone of voice, photo direction, layout feel, and assets to hand off.",
            placeholder: "Note colors, photo mood, mobile priority, and words to avoid...",
            foundationCardKey: "gw_brand_voice",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "campaign_broadcast",
    briefType: "campaign_broadcast",
    title: "Campaign / Broadcast",
    summary:
      "Email, WhatsApp, or promo blast brief with offer details, message sequence, and quick-reply CTA.",
    rationale:
      "Structures a short, readable broadcast series so buyers understand the offer fast and know how to reply.",
    speedLabel: "Quick send",
    recommendedStart: true,
    groups: [
      {
        heading: "Offer & Audience",
        hint: "Who receives this message and why it matters right now",
        cards: [
          {
            cardId: "cb_audience",
            title: "Who It's For",
            hint: "The specific list, buyer segment, or warm leads getting this campaign.",
            placeholder: "e.g., Leads who inquired in the last 30 days but haven't booked...",
            foundationCardKey: "gw_icp_firmographic",
            segment: "all",
          },
          {
            cardId: "cb_offer",
            title: "Main Offer & Hook",
            hint: "What you're promoting and the one clear reason to act now.",
            placeholder: "Summarize the offer, key benefit, and deadline if any...",
            foundationCardKey: "gw_offer_snapshot",
            segment: "all",
          },
          {
            cardId: "cb_promo_timing",
            title: "Promo Window & Voucher Notes",
            hint: "Limited-time discount, voucher code, or shopping window for everyday buyers.",
            placeholder: "Note promo dates, code rules, or stock limits...",
            segment: "b2c",
          },
        ],
      },
      {
        heading: "Message Sequence",
        hint: "Short, easy-to-scan copy for each send in the campaign",
        cards: [
          {
            cardId: "cb_teaser",
            title: "Opening Teaser",
            hint: "First short subject line or WhatsApp opener that earns attention.",
            placeholder: "Write 1–2 punchy opening lines or email subject ideas...",
            segment: "all",
          },
          {
            cardId: "cb_main_message",
            title: "Main Broadcast Copy",
            hint: "The core message plus an optional friendly follow-up reminder.",
            placeholder: "Draft the main message and a brief last-call follow-up...",
            segment: "all",
          },
        ],
      },
      {
        heading: "CTA & Creative Notes",
        hint: "Exact reply prompt, links, and brand tone guardrails",
        cards: [
          {
            cardId: "cb_cta",
            title: "Call to Action & Reply Flow",
            hint: "Exact button label, link, or keyword reply (e.g., reply YES).",
            placeholder: "State the one action readers should take and who replies next...",
            segment: "all",
          },
          {
            cardId: "cb_notes",
            title: "Brand Voice & Visual Notes",
            hint: "Tone reminders, banner image idea, and opt-out footer note.",
            placeholder: "Keep copy warm and brief; attach 1 clean image if needed...",
            foundationCardKey: "gw_brand_voice",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "pitch_deck",
    briefType: "pitch_deck",
    title: "Pitch Deck",
    summary:
      "Slide-by-slide story outline for sales calls, client proposals, or partner conversations.",
    rationale:
      "Guides buyers cleanly from the problem they feel to your standout solution, pricing, and clear next step.",
    speedLabel: "Sales deck",
    groups: [
      {
        heading: "Opening & Problem",
        hint: "Frame the room around the buyer's real world before pitching",
        cards: [
          {
            cardId: "pd_opener",
            title: "Opening Hook & Title Slide",
            hint: "Deck title, clear promise, and why this conversation matters today.",
            placeholder: "Write the cover title and one-line opening takeaway...",
            foundationCardKey: "gw_value_proposition",
            segment: "all",
          },
          {
            cardId: "pd_problem",
            title: "The Problem Buyers Face",
            hint: "The cost of doing nothing and the bottlenecks your buyer already feels.",
            placeholder: "Highlight 2–3 sharp pain points in plain everyday language...",
            foundationCardKey: "gw_icp_psychographic",
            segment: "all",
          },
        ],
      },
      {
        heading: "Offer & Proof",
        hint: "Show how you solve it differently and back it with real results",
        cards: [
          {
            cardId: "pd_solution",
            title: "Your Solution & Edge",
            hint: "How your approach works and why buyers pick you over alternatives.",
            placeholder: "Outline 3 core solution slides and what sets you apart...",
            foundationCardKey: "gw_moat_strategy",
            segment: "all",
          },
          {
            cardId: "pd_pricing",
            title: "Packages & Pricing",
            hint: "Simple tiers, starting investment, and timeline to get started.",
            placeholder: "List recommended option, scope highlights, and pricing...",
            foundationCardKey: "gw_core_pricing",
            segment: "all",
          },
          {
            cardId: "pd_proof",
            title: "Customer Wins & Testimonials",
            hint: "Short before-and-after client stories or quotes (never invent stats).",
            placeholder: "Add 1–2 real customer stories or [Insert client win here]...",
            foundationCardKey: "cv_case_studies",
            segment: "all",
          },
        ],
      },
      {
        heading: "Close & Visual Notes",
        hint: "End with an easy yes and clean visual direction for the deck designer",
        cards: [
          {
            cardId: "pd_next_step",
            title: "Close, Next Step & Slide Style",
            hint: "Final ask, timeline, brand colors, and visual notes for slide design.",
            placeholder: "e.g., Approve pilot start date; clean light slides with bold stats...",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "social_posts",
    briefType: "social_posts",
    title: "Social Posts",
    summary:
      "Scroll-stopping hooks, carousel beats, ready-to-paste captions, and visual cues for social channels.",
    rationale:
      "Helps writers and designers batch a cohesive set of posts without staring at a blank slide.",
    speedLabel: "Batch content",
    groups: [
      {
        heading: "Audience & Hook",
        hint: "Who should stop scrolling and the opening lines that catch their eye",
        cards: [
          {
            cardId: "sp_audience",
            title: "Target Reader & Pain",
            hint: "Who these posts speak to and the moment they feel this problem.",
            placeholder: "Describe the reader and what makes them pause mid-scroll...",
            foundationCardKey: "gw_icp_firmographic",
            segment: "all",
          },
          {
            cardId: "sp_hook",
            title: "Scroll-Stopping Hooks",
            hint: "Draft 3–5 short opening lines, myths, or relatable questions.",
            placeholder: "1. ...\n2. ...\n3. ...",
            segment: "all",
          },
        ],
      },
      {
        heading: "Post & Carousel Beats",
        hint: "What each post teaches, proves, or asks",
        cards: [
          {
            cardId: "sp_themes",
            title: "Core Content Angles",
            hint: "Main recurring topics or angles keeping this batch connected to your brand.",
            placeholder: "List the 2–3 key themes covered in this set of posts...",
            foundationCardKey: "rc_topic_clusters",
            segment: "all",
          },
          {
            cardId: "sp_beats",
            title: "Post / Carousel Outline",
            hint: "Slide-by-slide beats or individual post summaries.",
            placeholder: "Post 1 (Value Carousel): Slide 1..., Slide 2...\nPost 2 (Story): ...",
            segment: "all",
          },
        ],
      },
      {
        heading: "Captions & Visual Cues",
        hint: "Closing action lines, format dimensions, and design notes",
        cards: [
          {
            cardId: "sp_cta",
            title: "Captions & Call to Action",
            hint: "Short caption notes and the exact save, comment, or DM prompt.",
            placeholder: "e.g., Comment GUIDE or tap link in bio to book...",
            segment: "all",
          },
          {
            cardId: "sp_visuals",
            title: "Visual Style & Brand Voice",
            hint: "Tone of voice, slide ratio (4:5 / 9:16), photo style, and font feel.",
            placeholder: "Note layout style, colors, headline length, and photo ideas...",
            foundationCardKey: "gw_brand_voice",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "blog_article",
    briefType: "blog_article",
    title: "Blog Article",
    summary:
      "Search-friendly topic angle, reader goal, clear section outline, and closing call to action.",
    rationale:
      "Keeps long-form writing focused, readable, and aligned with real questions customers search for.",
    speedLabel: "Long-form",
    groups: [
      {
        heading: "Angle & Reader",
        hint: "What the reader searched for and what success looks like for them",
        cards: [
          {
            cardId: "ba_topic",
            title: "Topic & Search Angle",
            hint: "Main question, keyword phrase, or search topic this article answers.",
            placeholder: "List the primary phrase and 2–3 related reader questions...",
            foundationCardKey: "rc_search_intent",
            segment: "all",
          },
          {
            cardId: "ba_reader",
            title: "Target Reader & Goal",
            hint: "Who is reading and the practical result they want after finishing.",
            placeholder: "Explain what the reader wants to solve or decide today...",
            foundationCardKey: "gw_jtbd_map",
            segment: "all",
          },
        ],
      },
      {
        heading: "Article Outline",
        hint: "Opening story and scannable headings from start to finish",
        cards: [
          {
            cardId: "ba_hook",
            title: "Title & Opening Story",
            hint: "Working article headline plus a short, relatable intro hook.",
            placeholder: "Write 1–2 headline options and the opening paragraph angle...",
            segment: "all",
          },
          {
            cardId: "ba_outline",
            title: "Main Sections & Key Points",
            hint: "3–5 clear subheadings with bullets on examples or steps to include.",
            placeholder: "1. Opening problem\n2. Practical steps\n3. Real example\n4. Summary...",
            segment: "all",
          },
        ],
      },
      {
        heading: "Wrap-Up & Notes",
        hint: "Next step after reading, tone guidelines, and cover graphic notes",
        cards: [
          {
            cardId: "ba_cta",
            title: "Closing CTA & Next Read",
            hint: "The helpful next step, free guide, or related article to link at the end.",
            placeholder: "e.g., Download checklist or chat with us on WhatsApp...",
            segment: "all",
          },
          {
            cardId: "ba_voice",
            title: "Tone & SEO Notes",
            hint: "Reading level, target word count, internal links, and cover visual note.",
            placeholder: "Friendly plain English, ~1,000 words, clean featured image...",
            foundationCardKey: "gw_brand_voice",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "youtube_script",
    briefType: "youtube_script",
    title: "YouTube Script",
    summary:
      "Cold-open hook, viewer promise, spoken teaching beats, B-roll ideas, and a crisp outro CTA.",
    rationale:
      "Locks the opening 20 seconds and visual cues early so filming and editing stay fast.",
    speedLabel: "Video script",
    groups: [
      {
        heading: "Hook & Promise",
        hint: "Grab attention fast and tell viewers why to keep watching",
        cards: [
          {
            cardId: "yt_hook",
            title: "Cold Open Hook (0:00–0:20)",
            hint: "Exact first 2–3 spoken lines showing the payoff or surprising angle.",
            placeholder: "Write the opening words spoken straight to camera...",
            segment: "all",
          },
          {
            cardId: "yt_promise",
            title: "Viewer Promise & Audience",
            hint: "Who this video helps and the main headache it clears up.",
            placeholder: "By the end of this video, viewers will know how to...",
            foundationCardKey: "gw_icp_psychographic",
            segment: "all",
          },
        ],
      },
      {
        heading: "Spoken Beats",
        hint: "Natural spoken talking points instead of stiff essay paragraphs",
        cards: [
          {
            cardId: "yt_points",
            title: "Teaching Points & Story",
            hint: "Core beats or steps in order so filming feels smooth and conversational.",
            placeholder: "Beat 1: ...\nBeat 2: ...\nBeat 3: ...",
            foundationCardKey: "rc_topic_clusters",
            segment: "all",
          },
          {
            cardId: "yt_proof",
            title: "Example or Customer Win",
            hint: "A short real story, demo, or quote showing the tip working in real life.",
            placeholder: "Share a real example or [Insert quick client quote here]...",
            foundationCardKey: "cv_testimonials",
            segment: "all",
          },
        ],
      },
      {
        heading: "Visuals & Outro",
        hint: "Editing cues, thumbnail idea, and where viewers go next",
        cards: [
          {
            cardId: "yt_broll",
            title: "B-Roll, Graphics & Thumbnail Idea",
            hint: "Screen shares, on-screen labels, thumbnail text (2–4 words), and mood.",
            placeholder: "Thumbnail idea + key shots or screen recordings to capture...",
            segment: "all",
          },
          {
            cardId: "yt_outro",
            title: "Recap & Outro CTA",
            hint: "One-line takeaway plus the next video, link, or comment prompt.",
            placeholder: "Recap the #1 takeaway and point viewers to one next step...",
            segment: "all",
          },
        ],
      },
    ],
  },
] as const;

export const BUILT_IN_BRIEF_TEMPLATE_MAP: ReadonlyMap<string, BuiltInBriefTemplate> = new Map(
  BUILT_IN_BRIEF_TEMPLATES.map((tpl) => [tpl.slug, tpl]),
);

export function computeBriefProgress(groups: readonly BriefGroup[]): {
  total: number;
  filled: number;
} {
  let total = 0;
  let filled = 0;
  for (const group of groups) {
    for (const card of group.cards) {
      total += 1;
      if (card.content.trim().length > 0) {
        filled += 1;
      }
    }
  }
  return { total, filled };
}

/**
 * Deterministically converts any legacy `marketingBriefs.content` record into
 * editable `BriefGroup[]` cards without losing a single word.
 */
export function convertLegacyContentToGroups(
  _briefType: MarketingBriefType,
  content: LegacyBriefContentShape,
): BriefGroup[] {
  const sectionCards: BriefCard[] = [];
  if (content.keyPoints.length > 0 || content.sections.length === 0) {
    sectionCards.push({
      cardId: "legacy_key_points",
      title: "Key Points",
      hint: "Short, punchy highlights to make sure the creative hits every key message.",
      placeholder: "- Point 1\n- Point 2\n- Point 3",
      content: content.keyPoints
        .filter((p) => p.trim().length > 0)
        .map((p) => `- ${p.trim()}`)
        .join("\n"),
    });
  }

  content.sections.forEach((sec, idx) => {
    sectionCards.push({
      cardId: `legacy_section_${idx + 1}`,
      title: sec.heading.trim() || `Section ${idx + 1}`,
      hint: "Draft copy, structure notes, or talking points for this section.",
      placeholder: "Write the section details here...",
      content: sec.body.trim(),
    });
  });

  if (content.sections.length === 0) {
    sectionCards.push({
      cardId: "legacy_section_1",
      title: "Main Copy & Outline",
      hint: "Outline the main flow, scenes, slides, or copy sections.",
      placeholder: "Write your main sections or beats here...",
      content: "",
    });
  }

  return [
    {
      heading: "Overview & Audience",
      hint: "Core headline, opening hook, and who this brief is written for",
      cards: [
        {
          cardId: "legacy_headline",
          title: "Headline",
          hint: "The main headline, title, or subject line leading this brief.",
          placeholder: "Write your clear headline promise...",
          content: content.headline.trim(),
        },
        {
          cardId: "legacy_hook",
          title: "Opening Hook",
          hint: "The first line or idea that earns attention immediately.",
          placeholder: "Write the opening hook...",
          content: content.hook.trim(),
        },
        {
          cardId: "legacy_audience",
          title: "Who It's For",
          hint: "The target reader or viewer this piece speaks to directly.",
          placeholder: "Describe the ideal reader...",
          content: content.targetReader.trim(),
        },
      ],
    },
    {
      heading: "Key Points & Sections",
      hint: "Core message beats and structured copy sections",
      cards: sectionCards,
    },
    {
      heading: "Call to Action & Creative Notes",
      hint: "Next step for the reader and hand-off guidance for your designer or writer",
      cards: [
        {
          cardId: "legacy_cta",
          title: "Call to Action",
          hint: "The single action readers should take next.",
          placeholder: "e.g., Book a call, reply YES, or tap the link...",
          content: content.cta.trim(),
        },
        {
          cardId: "legacy_notes",
          title: "Notes for Creative / Designer",
          hint: "Visual direction, tone notes, assets needed, or layout feel.",
          placeholder: "Add color, photo, format, or voice reminders...",
          content: content.creativeNotes.trim(),
        },
      ],
    },
  ];
}

function clampSingle(raw: string, maxLen: number): string {
  return raw.replace(/\r\n/g, "\n").trim().slice(0, maxLen);
}

function parseBulletLines(raw: string): string[] {
  return raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter((line) => line.length > 0)
    .slice(0, 8)
    .map((line) => line.slice(0, 240));
}

/**
 * Synchronizes card canvas edits back into the legacy `marketingBriefs.content`
 * object so existing queries, plain-text helpers, and advisor scans stay aligned.
 */
export function projectGroupsToLegacyContent(
  title: string,
  groups: readonly BriefGroup[],
): LegacyBriefContentShape {
  let headline = "";
  let hook = "";
  let targetReader = "";
  let cta = "";
  let creativeNotes = "";
  let keyPoints: string[] = [];
  let hasExplicitKeyPointsCard = false;
  const sections: Array<{ heading: string; body: string }> = [];

  for (const group of groups) {
    for (const card of group.cards) {
      const id = card.cardId;
      const body = card.content.trim();

      if (id === "legacy_key_points") {
        hasExplicitKeyPointsCard = true;
        if (body) {
          keyPoints = parseBulletLines(body);
        }
        continue;
      }

      if (id.startsWith("legacy_section_")) {
        if (body) {
          sections.push({
            heading: clampSingle(card.title, 120) || `Section ${sections.length + 1}`,
            body: clampSingle(body, 2000),
          });
        }
        continue;
      }

      if (
        !headline &&
        (id === "legacy_headline" ||
          /_headline$|_opener$/.test(id) ||
          /^headline|opening hook & title/i.test(card.title))
      ) {
        headline = clampSingle(body, 200);
        continue;
      }

      if (
        !hook &&
        (id === "legacy_hook" ||
          /_hook$|_teaser$/.test(id) ||
          /opening hook|cold open|teaser|scroll-stopping/i.test(card.title))
      ) {
        hook = clampSingle(body, 500);
        continue;
      }

      if (
        !targetReader &&
        (id === "legacy_audience" ||
          /_audience$|_reader$/.test(id) ||
          /who it's for|target reader|audience|ideal buyer/i.test(card.title))
      ) {
        targetReader = clampSingle(body, 300);
        continue;
      }

      if (
        !cta &&
        (id === "legacy_cta" ||
          /_cta$|_outro$|_next_step$/.test(id) ||
          /call to action|\bcta\b|outro|next step/i.test(card.title))
      ) {
        cta = clampSingle(body, 240);
        continue;
      }

      if (
        !creativeNotes &&
        (id === "legacy_notes" ||
          /_notes$|_visuals$|_broll$|_voice$/.test(id) ||
          /creative|designer|visual|b-roll|brand voice|tone & seo/i.test(card.title))
      ) {
        creativeNotes = clampSingle(body, 800);
        continue;
      }

      if (body && sections.length < 8) {
        sections.push({
          heading: clampSingle(card.title, 120) || `Section ${sections.length + 1}`,
          body: clampSingle(body, 2000),
        });
      }
    }
  }

  if (!hasExplicitKeyPointsCard && keyPoints.length === 0) {
    keyPoints = sections.slice(0, 6).map((sec) => {
      const snippet = sec.body.split("\n")[0]?.trim() ?? "";
      return clampSingle(`${sec.heading}: ${snippet}`, 240);
    });
  }

  return {
    headline: headline || clampSingle(title, 200),
    hook,
    targetReader,
    keyPoints: keyPoints.slice(0, 8),
    sections: sections.slice(0, 8),
    cta,
    creativeNotes,
  };
}

/** Formats grouped brief cards as crisp, copy-pasteable plain text for designers and writers. */
export function formatBriefGroupsAsPlainText(brief: {
  title: string;
  briefType: MarketingBriefType;
  status?: string;
  summary?: string;
  contextSources?: string[];
  groups: readonly BriefGroup[];
}): string {
  const formatLabel = BRIEF_FORMAT_LABELS[brief.briefType] ?? "Client Brief";
  const lines: string[] = [];

  lines.push(brief.title.trim() || `${formatLabel} Brief`);
  lines.push(`Format: ${formatLabel}`);
  if (brief.status && BRIEF_STATUS_LABELS[brief.status]) {
    lines.push(`Status: ${BRIEF_STATUS_LABELS[brief.status]}`);
  }
  if (brief.contextSources && brief.contextSources.length > 0) {
    lines.push(`Sources: ${brief.contextSources.join(" · ")}`);
  }
  if (brief.summary?.trim()) {
    lines.push(`Summary: ${brief.summary.trim()}`);
  }
  lines.push("");

  for (const group of brief.groups) {
    const filled = group.cards.filter((c) => c.content.trim().length > 0);
    if (filled.length === 0) continue;
    lines.push(group.heading.toUpperCase());
    for (const card of filled) {
      lines.push(card.title.trim());
      lines.push(card.content.trim());
      lines.push("");
    }
  }

  return lines.join("\n").trim();
}

/** Formats grouped brief cards as clean Markdown for exports or AI summaries. */
export function formatBriefGroupsAsMarkdown(brief: {
  title: string;
  briefType: MarketingBriefType;
  summary?: string;
  groups: readonly BriefGroup[];
}): string {
  const formatLabel = BRIEF_FORMAT_LABELS[brief.briefType] ?? "Client Brief";
  const blocks: string[] = [`# ${brief.title.trim() || `${formatLabel} Brief`}`];

  if (brief.summary?.trim()) {
    blocks.push(`_${brief.summary.trim()}_`);
  }
  blocks.push(`**Format:** ${formatLabel}`);

  for (const group of brief.groups) {
    const filled = group.cards.filter((c) => c.content.trim().length > 0);
    if (filled.length === 0) continue;
    const cardBlocks = filled.map(
      (c) => `### ${c.title.trim()}\n${c.content.trim()}`,
    );
    blocks.push(`## ${group.heading.trim()}\n\n${cardBlocks.join("\n\n")}`);
  }

  return blocks.join("\n\n").trim();
}
