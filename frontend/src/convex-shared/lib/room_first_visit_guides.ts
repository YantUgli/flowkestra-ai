/**
 * Shared plain-English metadata for GIA's gentle, once-only first-visit welcome
 * across customizable workspace rooms/tabs.
 * Pure TypeScript so both Convex backend tools and React UI share one source of truth.
 */

export const CUSTOMIZABLE_AREA_KEYS = [
  "inbox",
  "pipeline",
  "contacts",
  "bookings",
  "catalog",
  "automations",
  "campaigns",
  "links",
  "forms",
  "chatbots",
  "broadcasts",
  "landing",
  "social",
  "calendar",
] as const;

export type CustomizableAreaKey = (typeof CUSTOMIZABLE_AREA_KEYS)[number];

const CUSTOMIZABLE_AREA_SET = new Set<string>(CUSTOMIZABLE_AREA_KEYS);

export function isCustomizableAreaKey(value: string | null | undefined): value is CustomizableAreaKey {
  return Boolean(value && CUSTOMIZABLE_AREA_SET.has(value));
}

export type AreaFirstVisitGuide = {
  key: CustomizableAreaKey;
  defaultLabel: string;
  section: "sales_ops" | "marketing" | "creative_social";
  whyEmpty: string;
  howPopulated: string;
  sampleSummary: string;
  canRenameTab: boolean;
  canCustomizeStages: boolean;
  connectPrompt: string;
};

export const AREA_FIRST_VISIT_GUIDES: Record<CustomizableAreaKey, AreaFirstVisitGuide> = {
  inbox: {
    key: "inbox",
    defaultLabel: "Inbox",
    section: "sales_ops",
    whyEmpty: "Your Inbox is empty right now because no WhatsApp line or lead intake is sending live chats yet.",
    howPopulated: "Once you connect WhatsApp (in Settings → Channels) or publish a Lead Form, customer conversations appear here automatically.",
    sampleSummary: "3 realistic customer conversations tailored to your business",
    canRenameTab: true,
    canCustomizeStages: false,
    connectPrompt: "Walk me through connecting WhatsApp or a Lead Form so real chats arrive in my Inbox.",
  },
  pipeline: {
    key: "pipeline",
    defaultLabel: "Pipeline",
    section: "sales_ops",
    whyEmpty: "Your Pipeline has no deals yet because no leads have been added or captured from forms and WhatsApp.",
    howPopulated: "Leads from WhatsApp chats, Lead Forms, and Booking links land here automatically — or you can add deals manually.",
    sampleSummary: "3–4 realistic deals across your pipeline stages tailored to your business",
    canRenameTab: true,
    canCustomizeStages: true,
    connectPrompt: "How do real leads flow into my Pipeline automatically?",
  },
  contacts: {
    key: "contacts",
    defaultLabel: "Contacts",
    section: "sales_ops",
    whyEmpty: "Your Contacts directory is empty because no customers have messaged you, filled a form, or been imported yet.",
    howPopulated: "Contacts are created automatically from WhatsApp, Lead Forms, and Bookings — or you can import a CSV anytime.",
    sampleSummary: "3–4 realistic sample contacts and companies tailored to your business",
    canRenameTab: true,
    canCustomizeStages: false,
    connectPrompt: "Show me the fastest way to add or import real Contacts here.",
  },
  bookings: {
    key: "bookings",
    defaultLabel: "Booking Calendar",
    section: "sales_ops",
    whyEmpty: "Your Booking Calendar is empty because no booking links, open time slots, or sessions have been created yet.",
    howPopulated: "Create a booking link or open time slots here, share the link, and confirmed appointments land straight on this calendar.",
    sampleSummary: "a tailored booking link, open time slots, and 2 sample bookings",
    canRenameTab: true,
    canCustomizeStages: false,
    connectPrompt: "Help me set up my first real Booking Calendar link and open hours.",
  },
  catalog: {
    key: "catalog",
    defaultLabel: "Catalog",
    section: "sales_ops",
    whyEmpty: "Your Catalog is empty because you haven't listed your products, services, or packages yet.",
    howPopulated: "Adding your real offers and prices here lets GIA and your AI team quote accurately in Inbox and proposals.",
    sampleSummary: "3 realistic sample services or packages tailored to your business",
    canRenameTab: true,
    canCustomizeStages: false,
    connectPrompt: "Help me add our real services, packages, and prices into Catalog.",
  },
  automations: {
    key: "automations",
    defaultLabel: "Automations",
    section: "sales_ops",
    whyEmpty: "No follow-up automations are turned on yet.",
    howPopulated: "Automations watch for new leads or unanswered chats and draft polite follow-ups for your approval.",
    sampleSummary: "2 practical follow-up automation drafts tailored to your business",
    canRenameTab: true,
    canCustomizeStages: false,
    connectPrompt: "Suggest the single most useful real follow-up automation for my business.",
  },
  campaigns: {
    key: "campaigns",
    defaultLabel: "Campaigns",
    section: "marketing",
    whyEmpty: "You haven't launched a marketing campaign yet.",
    howPopulated: "Each campaign connects your goal, offer, traffic posts, lead capture, and follow-up into one visual 4-step funnel.",
    sampleSummary: "1 complete sample campaign plan tailored to your business",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Help me plan my first real marketing campaign in 1 minute.",
  },
  links: {
    key: "links",
    defaultLabel: "Links",
    section: "marketing",
    whyEmpty: "No WhatsApp tracking or rotator links have been created yet.",
    howPopulated: "Create a tracked WhatsApp link to put in your Instagram bio, ads, or website and route leads to your team.",
    sampleSummary: "2 sample WhatsApp tracking links tailored to your business",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Help me create my first real WhatsApp tracking link.",
  },
  forms: {
    key: "forms",
    defaultLabel: "Forms",
    section: "marketing",
    whyEmpty: "You don't have any lead capture forms yet.",
    howPopulated: "Publish a form here, share its link or embed it on a landing page, and every submission lands straight in Contacts & Pipeline.",
    sampleSummary: "1 sample inquiry form tailored to your business",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Help me create my first real Lead Capture Form.",
  },
  chatbots: {
    key: "chatbots",
    defaultLabel: "AI Chatbot",
    section: "marketing",
    whyEmpty: "No website AI chatbot widget is set up yet.",
    howPopulated: "Configure a chat widget here and paste one snippet onto your website to answer visitor questions and capture leads 24/7.",
    sampleSummary: "1 sample website chatbot tailored to your business",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Help me set up a real Website AI Chatbot for our site.",
  },
  broadcasts: {
    key: "broadcasts",
    defaultLabel: "Broadcasts",
    section: "marketing",
    whyEmpty: "No WhatsApp announcement or broadcast drafts exist yet.",
    howPopulated: "Draft a broadcast to send targeted updates or offers to tagged contacts via your connected WhatsApp line.",
    sampleSummary: "2 sample broadcast drafts tailored to your business",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Help me draft a real WhatsApp Broadcast for our customers.",
  },
  landing: {
    key: "landing",
    defaultLabel: "Landing Pages",
    section: "creative_social",
    whyEmpty: "No landing pages have been drafted yet.",
    howPopulated: "Describe your offer to GIA and I'll draft a live landing page connected directly to your Lead Forms or WhatsApp.",
    sampleSummary: "1 sample landing page tailored to your business",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Help me design a real Landing Page for our main offer.",
  },
  social: {
    key: "social",
    defaultLabel: "Media Studio",
    section: "creative_social",
    whyEmpty: "No social post drafts exist in Media Studio yet.",
    howPopulated: "Ask GIA to draft LinkedIn carousels, Instagram posts, or promo visuals grounded in your Brand Voice.",
    sampleSummary: "2 realistic sample social post drafts tailored to your business",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Draft our first real social media post based on our business.",
  },
  calendar: {
    key: "calendar",
    defaultLabel: "Posting Calendar",
    section: "creative_social",
    whyEmpty: "Your Posting Calendar has no scheduled posts yet.",
    howPopulated: "Posts you create in Media Studio or plan with GIA appear here on a calm schedule with shareable approval links.",
    sampleSummary: "2 scheduled sample social posts tailored to your business",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Help me plan a realistic weekly Posting Calendar for my business.",
  },
};
