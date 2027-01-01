export type ChannelAvailability = "live" | "tool_only" | "coming_soon";

export type ChannelDef = {
  slug: string;
  provider: string;
  name: string;
  description: string;
  availability: ChannelAvailability;
  tokenLabel: string;
  labelPlaceholder: string;
  needsBaseUrl?: boolean;
  baseUrlLabel?: string;
  baseUrlPlaceholder?: string;
  needsSecondary?: boolean;
  secondaryLabel?: string;
};

export const CHANNELS: ChannelDef[] = [
  {
    slug: "whatsapp",
    provider: "whatsapp",
    name: "WhatsApp",
    description: "Answer everyone who messages your business number",
    availability: "live",
    tokenLabel: "WhatsApp Token",
    labelPlaceholder: "Main WhatsApp",
  },
  {
    slug: "instagram",
    provider: "instagram",
    name: "Instagram DM",
    description: "Reply to DMs, story replies, and comment-to-DM leads",
    availability: "coming_soon",
    tokenLabel: "Instagram / Meta Page Access Token",
    labelPlaceholder: "@yourbrand Instagram",
  },
  {
    slug: "facebook-messenger",
    provider: "facebook_messenger",
    name: "Facebook Messenger",
    description: "Answer Facebook Page messages and Click-to-Messenger ads",
    availability: "coming_soon",
    tokenLabel: "Facebook Page Access Token",
    labelPlaceholder: "Company Facebook Page",
  },
  {
    slug: "tiktok",
    provider: "tiktok",
    name: "TikTok DM",
    description: "Reply to direct messages and TikTok Shop buyer inquiries",
    availability: "coming_soon",
    tokenLabel: "TikTok Business Access Token",
    labelPlaceholder: "TikTok Shop Account",
  },
  {
    slug: "telegram",
    provider: "telegram",
    name: "Telegram",
    description: "Answer direct customer chats and groups your bot is added to",
    availability: "coming_soon",
    tokenLabel: "Telegram Bot Token (@BotFather)",
    labelPlaceholder: "Support Telegram Bot",
  },
  {
    slug: "line",
    provider: "line",
    name: "LINE",
    description: "Answer customer chats via LINE Official Account",
    availability: "coming_soon",
    tokenLabel: "LINE Channel Access Token",
    labelPlaceholder: "LINE Official Account",
    needsSecondary: true,
    secondaryLabel: "LINE Channel Secret",
  },
  {
    slug: "website-chat",
    provider: "website_chat",
    name: "Website Live Chat",
    description: "Floating live chat widget embedded on your website",
    availability: "coming_soon",
    tokenLabel: "Widget Embed Key / Secret",
    labelPlaceholder: "Main Website Widget",
    needsBaseUrl: true,
    baseUrlLabel: "Website Domain URL",
    baseUrlPlaceholder: "https://yourcompany.com",
  },
  {
    slug: "email-inbox",
    provider: "email_inbox",
    name: "Email Inbox",
    description: "Route support@ or sales@ emails directly to your agent",
    availability: "coming_soon",
    tokenLabel: "IMAP / SMTP App Password or API Key",
    labelPlaceholder: "support@company.com",
    needsSecondary: true,
    secondaryLabel: "Inbox Email Address",
  },
  {
    slug: "sms-voice",
    provider: "sms_voice",
    name: "SMS / Voice",
    description: "Answer text messages and AI phone calls",
    availability: "coming_soon",
    tokenLabel: "Twilio / Provider Auth Token",
    labelPlaceholder: "Main Business Phone",
    needsSecondary: true,
    secondaryLabel: "Account SID / Phone Number",
  },
  {
    slug: "slack",
    provider: "slack",
    name: "Slack",
    description: "Answer in channels and threads when @-mentioned",
    availability: "tool_only",
    tokenLabel: "Slack Bot OAuth Token (xoxb-...)",
    labelPlaceholder: "Company Slack",
  },
  {
    slug: "teams",
    provider: "microsoft_teams",
    name: "Microsoft Teams",
    description: "Answer in Teams channels and chats when @-mentioned",
    availability: "tool_only",
    tokenLabel: "Microsoft Graph / Bot Token",
    labelPlaceholder: "Company Teams",
  },
  {
    slug: "discord",
    provider: "discord",
    name: "Discord",
    description: "Answer community channels and DMs when @-mentioned",
    availability: "tool_only",
    tokenLabel: "Discord Bot Token",
    labelPlaceholder: "Community Discord",
  },
  {
    slug: "google-chat",
    provider: "google_chat",
    name: "Google Chat",
    description: "Answer in spaces when @-mentioned",
    availability: "coming_soon",
    tokenLabel: "Google Chat Webhook / Service Token",
    labelPlaceholder: "Company Google Chat",
  },
  {
    slug: "github",
    provider: "github",
    name: "GitHub",
    description: "Answer in issue and pull request comment threads",
    availability: "tool_only",
    tokenLabel: "GitHub Personal Access Token",
    labelPlaceholder: "GitHub Org",
  },
  {
    slug: "linear",
    provider: "linear",
    name: "Linear",
    description: "Answer in issue comments and work on assigned issues",
    availability: "tool_only",
    tokenLabel: "Linear API Key (lin_api_...)",
    labelPlaceholder: "Engineering Linear",
  },
  {
    slug: "x",
    provider: "x",
    name: "X",
    description: "Answer public mentions and DMs from your account",
    availability: "coming_soon",
    tokenLabel: "X API Bearer / OAuth Token",
    labelPlaceholder: "@yourbrand on X",
  },
];
