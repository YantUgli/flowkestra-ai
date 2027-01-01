export type CampaignFolder =
  | "positioning"
  | "icp"
  | "offer"
  | "messaging"
  | "campaign"
  | "content"
  | "funnel"
  | "other";

export interface CampaignDeliverableTemplate {
  title: string;
  folder: CampaignFolder;
  description: string;
}

export interface BuiltInCampaignTemplate {
  slug: string;
  title: string;
  summary: string;
  defaultGoal: string;
  speedLabel: string;
  recommendedStart?: boolean;
  deliverables: readonly CampaignDeliverableTemplate[];
}

/**
 * Single source of truth for the 4 built-in Starter Launch Playbooks.
 * Each playbook pre-loads a focused 5-deliverable checklist so teams can move
 * straight from idea to execution.
 */
export const BUILT_IN_CAMPAIGN_TEMPLATES: readonly BuiltInCampaignTemplate[] = [
  {
    slug: "lead_gen_sprint",
    title: "Lead-Gen Sprint",
    summary:
      "Fast lead capture push with a sharp offer one-pager, landing page brief, lead form copy, WhatsApp follow-up, and ad angles.",
    defaultGoal:
      "Capture qualified leads quickly with one focused offer and instant WhatsApp follow-up.",
    speedLabel: "5 deliverables",
    recommendedStart: true,
    deliverables: [
      {
        title: "Offer & Hook One-Pager",
        folder: "offer",
        description:
          "Target audience, core problem, clear offer promise, CTA, and simple success target.",
      },
      {
        title: "Landing Page Brief",
        folder: "funnel",
        description:
          "Hero headline, proof points, simple offer steps, FAQ, and mobile-first conversion flow.",
      },
      {
        title: "Lead Form Copy",
        folder: "funnel",
        description:
          "Form intro, qualifying questions, privacy reassurance, and thank-you message.",
      },
      {
        title: "WhatsApp Follow-Up Message",
        folder: "messaging",
        description:
          "Instant reply message, friendly check-in follow-up, and booking or call link.",
      },
      {
        title: "Paid & Organic Ad Angles",
        folder: "content",
        description:
          "3 to 5 scroll-stopping hooks, short primary text options, and matching creative notes.",
      },
    ],
  },
  {
    slug: "product_launch",
    title: "Product / Service Launch",
    summary:
      "Structured launch kit covering positioning, hero landing page copy, social announcements, broadcast sequence, and objection FAQs.",
    defaultGoal:
      "Introduce a new product or service clearly and turn early attention into first buyers.",
    speedLabel: "5 deliverables",
    recommendedStart: true,
    deliverables: [
      {
        title: "Launch Positioning Brief",
        folder: "positioning",
        description:
          "Who the launch is for, what makes it different, key launch date, and core message.",
      },
      {
        title: "Hero Landing Page Copy",
        folder: "funnel",
        description:
          "Value headline, benefits breakdown, package details, proof placeholders, and launch CTA.",
      },
      {
        title: "Announcement Social Posts",
        folder: "content",
        description:
          "Teaser, launch-day reveal, behind-the-scenes story, and customer-fit posts with captions.",
      },
      {
        title: "Launch Broadcast Sequence",
        folder: "messaging",
        description:
          "Early-access notice, launch-day announcement, and friendly reminder for warm leads.",
      },
      {
        title: "FAQ & Objection Sheet",
        folder: "offer",
        description:
          "Clear plain-English answers to pricing, setup, timing, and guarantee questions.",
      },
    ],
  },
  {
    slug: "promo_blast",
    title: "Promo / Holiday Blast",
    summary:
      "Time-boxed promotional sprint with clear offer terms, teaser, main broadcast, last-call reminder, and promo banner caption.",
    defaultGoal:
      "Drive fast bookings or orders during a limited-time promotion or seasonal window.",
    speedLabel: "5 deliverables",
    deliverables: [
      {
        title: "Offer Terms & Hook",
        folder: "offer",
        description:
          "Discount or bundle details, promo dates, eligibility rules, and the main urgency hook.",
      },
      {
        title: "Teaser Message",
        folder: "messaging",
        description:
          "Short heads-up note for email or WhatsApp to warm up buyers before the promo opens.",
      },
      {
        title: "Main Promo Broadcast (Email / WhatsApp)",
        folder: "messaging",
        description:
          "Scannable launch message highlighting the deal, deadline, and one clear reply or link CTA.",
      },
      {
        title: "Last-Call Reminder",
        folder: "messaging",
        description:
          "Brief final-hours reminder sent to warm leads who have not redeemed the offer yet.",
      },
      {
        title: "Promo Banner & Social Caption",
        folder: "content",
        description:
          "Headline overlay copy, visual direction, and ready-to-paste social caption with deadline.",
      },
    ],
  },
  {
    slug: "webinar_event",
    title: "Webinar / Event Push",
    summary:
      "End-to-end event campaign from hook and agenda to registration brief, invite posts, reminders, and post-event replay follow-up.",
    defaultGoal:
      "Fill seats with right-fit attendees and convert post-event interest into booked calls.",
    speedLabel: "5 deliverables",
    deliverables: [
      {
        title: "Event Hook & Agenda",
        folder: "campaign",
        description:
          "Event promise, speaker bio notes, key takeaways, date/time, and live Q&A plan.",
      },
      {
        title: "Registration Page Brief",
        folder: "funnel",
        description:
          "Headline, who should attend, what attendees will learn, and friction-free sign-up CTA.",
      },
      {
        title: "Invite Social Posts",
        folder: "content",
        description:
          "Save-the-date post, topic highlight carousel, and final-day seat reminder captions.",
      },
      {
        title: "Reminder Sequence",
        folder: "messaging",
        description:
          "Confirmation message plus 24-hour and 1-hour reminders with the join link and tip.",
      },
      {
        title: "Post-Event Replay Follow-Up",
        folder: "messaging",
        description:
          "Thank-you note with replay link, key recap, and next-step invitation for attendees and no-shows.",
      },
    ],
  },
] as const;

export const BUILT_IN_CAMPAIGN_TEMPLATE_MAP: ReadonlyMap<string, BuiltInCampaignTemplate> =
  new Map(BUILT_IN_CAMPAIGN_TEMPLATES.map((tpl) => [tpl.slug, tpl]));

/**
 * Strips common Markdown syntax artifacts (headings, bold/italic markers, stray
 * `*Scope:**` wrappers, backticks, links, and leading list bullets) so campaign
 * subtitles always read cleanly in plain English.
 */
export function stripMarkdownSnippet(raw: string | undefined | null): string {
  if (!raw) return "";
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/```[^\n]*\n?([\s\S]*?)```/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*>\s+/gm, "")
    .replace(/^\s*(?:[-*+•]|\d+[.)])\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\*\*\*([^*\n]+)\*\*\*/g, "$1")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/(^|\s)_([^_\n]+)_(?=\s|$|[.,!?;:])/g, "$1$2")
    .replace(/`+/g, "")
    .replace(/\*+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalizes any UTM campaign value into a lowercase underscore slug for matching. */
export function normalizeUtmSlug(raw: string | undefined | null): string {
  if (!raw) return "";
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Converts a campaign title into a bounded, URL- and UTM-safe campaign slug. */
export function slugifyCampaignName(
  raw: string,
  fallbackPrefix = "campaign",
): string {
  const slug = normalizeUtmSlug(raw).slice(0, 48).replace(/_+$/g, "");
  return slug || `${fallbackPrefix}_${Date.now()}`;
}
