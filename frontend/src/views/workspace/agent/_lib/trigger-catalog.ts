import { INTEGRATIONS, WEB_INTEGRATION } from "@/convex/lib/integrations.ts";

export type TriggerKind = "scheduled" | "webhook" | "app";

export type TriggerDef = {
  slug: string;
  name: string;
  description: string;
  category: string;
  kind: TriggerKind;
  events?: string[];
};

const APP_TRIGGER_META: Record<string, { description: string; events: string[] }> = {
  notion: {
    description: "Run when a Notion page or database item is created or updated.",
    events: ["Page created", "Page updated", "Database item added"],
  },
  trello: {
    description: "Run when a Trello card is created, moved, or commented on.",
    events: ["Card created", "Card moved to list", "Comment added"],
  },
  github: {
    description: "Run on new GitHub issues, pull requests, or pushes.",
    events: ["Issue opened", "Pull request opened", "Push to branch", "Issue comment"],
  },
  "google-docs": {
    description: "Run when a Google Doc is created or updated.",
    events: ["Document created", "Document updated", "Comment added"],
  },
  "google-drive": {
    description: "Run when a file is uploaded or updated in Google Drive.",
    events: ["File added to folder", "File updated", "File shared"],
  },
  "google-sheets": {
    description: "Run when a row is added or updated in Google Sheets.",
    events: ["Row added", "Row updated", "New sheet created"],
  },
  gmail: {
    description: "Run when a new email arrives or is labeled in Gmail.",
    events: ["New email received", "Email matching query", "Label applied"],
  },
  "google-calendar": {
    description: "Run when a Calendar event is created or about to start.",
    events: ["Event created", "Event starting soon (15m)", "Event updated"],
  },
  "google-analytics": {
    description: "Run when a GA4 traffic or conversion threshold is crossed.",
    events: ["Daily traffic spike", "Conversion goal reached", "Scheduled GA4 digest"],
  },
  linkedin: {
    description: "Run on new LinkedIn comments, mentions, or post milestones.",
    events: ["New comment on post", "Company page mention", "Post engagement milestone"],
  },
  canva: {
    description: "Run when a Canva design is created, updated, or exported.",
    events: ["Design created", "Design exported", "Design shared for review"],
  },
  figma: {
    description: "Run when a Figma file is updated or a new comment is posted.",
    events: ["File comment posted", "File version saved", "Library published"],
  },
  outlook: {
    description: "Run when a new email arrives in your Outlook inbox.",
    events: ["New email received", "Email flagged", "Calendar invite received"],
  },
  cloudflare: {
    description: "Run on Cloudflare Worker deployments, DNS changes, or alerts.",
    events: ["Worker deployed", "DNS record changed", "Error rate alert"],
  },
  paypal: {
    description: "Run when a PayPal payment, order, or invoice updates.",
    events: ["Payment completed", "Invoice paid", "Dispute opened"],
  },
  "microsoft-teams": {
    description: "Run when a message or @-mention is posted in Teams.",
    events: ["New channel message", "Bot @-mentioned", "Reaction added"],
  },
  discord: {
    description: "Run when a message or thread is posted in Discord.",
    events: ["New message in channel", "Bot @-mentioned", "New thread created"],
  },
  slack: {
    description: "Run when a message or @-mention is posted in Slack.",
    events: ["New channel message", "App @-mentioned", "Emoji reaction added"],
  },
  linear: {
    description: "Run when a Linear issue is created or changes status.",
    events: ["Issue created", "Issue status changed", "Comment added"],
  },
  jira: {
    description: "Run when a Jira issue is created, transitioned, or commented on.",
    events: ["Issue created", "Issue transitioned", "Comment added"],
  },
  hubspot: {
    description: "Run when a HubSpot contact, company, or deal changes.",
    events: ["Contact created", "Deal stage changed", "Form submitted"],
  },
  salesforce: {
    description: "Run when a Salesforce lead, contact, or opportunity updates.",
    events: ["Lead created", "Opportunity stage updated", "Case opened"],
  },
  stripe: {
    description: "Run when a Stripe payment, customer, or subscription updates.",
    events: ["Payment succeeded", "Payment failed", "Customer created", "Subscription canceled"],
  },
  zendesk: {
    description: "Run when a Zendesk support ticket is created or replied to.",
    events: ["Ticket created", "Customer replied", "Ticket escalated"],
  },
  asana: {
    description: "Run when an Asana task is created, assigned, or completed.",
    events: ["Task created", "Task assigned", "Task completed"],
  },
};

export const TRIGGER_CATALOG: TriggerDef[] = [
  {
    slug: "scheduled",
    name: "Scheduled",
    description: "Run the agent on a recurring schedule, in the timezone you pick.",
    category: "Built in",
    kind: "scheduled",
  },
  {
    slug: "webhook",
    name: "Webhook",
    description: "Run the agent whenever an event is posted to its URL.",
    category: "Built in",
    kind: "webhook",
  },
  {
    slug: "growth-agent",
    name: "Growth Agent Event",
    description: "Run automatically when a CRM lead, form submission, booking, or deal stage changes inside your workspace.",
    category: "Built in",
    kind: "app",
    events: ["New CRM Lead", "Form Submitted", "Booking Created", "Deal Stage Changed"],
  },
  ...INTEGRATIONS.filter((i) => i.slug !== WEB_INTEGRATION).map((i) => {
    const meta = APP_TRIGGER_META[i.slug];
    return {
      slug: i.slug,
      name: i.name,
      description: meta?.description ?? `Run when an event occurs in ${i.name}.`,
      category: i.category,
      kind: "app" as const,
      events: meta?.events ?? ["Record created", "Record updated"],
    };
  }),
];

export const TRIGGER_CATEGORIES = ["All", ...new Set(TRIGGER_CATALOG.map((t) => t.category))];

export type SchedulePreset = { id: string; label: string; summary: string };

export const SCHEDULE_PRESETS: SchedulePreset[] = [
  { id: "weekdays-9", label: "Weekdays at 9 AM", summary: "Every weekday at 9:00 AM" },
  { id: "mondays-9", label: "Mondays at 9 AM", summary: "Every Monday at 9:00 AM" },
  { id: "biweekly-fri", label: "Every other Friday", summary: "Every other Friday at 9:00 AM" },
  { id: "monthly-1", label: "1st of the month", summary: "On the 1st of every month at 9:00 AM" },
  { id: "hourly", label: "Every hour", summary: "At the start of every hour" },
  { id: "every-15", label: "Every 15 minutes", summary: "Every 15 minutes" },
  { id: "custom", label: "Custom", summary: "Custom schedule" },
];

export const TIMEZONES = [
  "UTC",
  "America/Los_Angeles",
  "America/New_York",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Jakarta",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export function findTriggerDef(slug: string): TriggerDef | undefined {
  return TRIGGER_CATALOG.find((t) => t.slug === slug);
}
