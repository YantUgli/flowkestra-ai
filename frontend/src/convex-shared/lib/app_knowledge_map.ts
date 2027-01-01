import type { ToolDefinition } from "./gateway";

export type AppKnowledgeTopic = {
  id: string;
  title: string;
  route: string;
  summary: string;
  details: string;
};

export const APP_KNOWLEDGE_TOPICS: readonly AppKnowledgeTopic[] = [
  {
    id: "navigation",
    title: "Navigation & Workspace Shell",
    route: "/w/:workspaceId",
    summary: "Left Sidebar (Home, Workrooms, Departments, AI Office [AI Team, Company Vault], Settings [incl. Privacy & Compliance], Help & Support), merged company switcher, top-bar WhatsApp On/Off pill, and single profile menu.",
    details: [
      "Left Sidebar: Top bar shows GROWTH AGENT and a WhatsApp icon + On/Off switch (pauses/resumes incoming WhatsApp messages). Directly below is one merged Company Header & Workspace Switcher. Navigation flows from Home → Workrooms (Projects, Meeting Room) → Departments (Marketing, Creative & Social Media, Sales & Ops, Back Office — toggled via Settings → Workspace Modules) → AI Office (2 clean items: AI Team and Company Vault). Privacy & Compliance (UU PDP / ROPA / DPIA) lives under Settings → Privacy & Compliance (/settings?tab=privacy). Footer has Settings, Help & Support, and a single Profile menu (My Account, Light/Dark mode, Sign Out).",
      "2-Row Top Bar (inside rooms): Row 1 shows clickable breadcrumbs matching the sidebar + `⋮` Room Tools on the right; Row 2 shows open view tabs, `+ New`, and `Present` on the right. Non-room pages have no `⋮` menu.",
      "Right-Pane Co-Pilot: Persistent AI chat with Scoped Directory Brain selector, Rules & Memory view, multi-chat history, and 'Act' Follow-Me mode (operates UI with human approval before sensitive sends, payments, or deletions).",
      "Chrome Extension Side Panel: Companion sidebar for chatting with GROWTH AGENT alongside any browser tab.",
    ].join("\n"),
  },
  {
    id: "business-overview",
    title: "Business Overview",
    route: "/w/:workspaceId",
    summary: "Executive workspace home summarizing AI Workforce, Team, Project Suites, Needs Attention, Sales, Marketing, Back Office, and AI Credits.",
    details:
      "Home / Business Overview (/w/:workspaceId) is the workspace home screen showing AI Workforce status (paired with GIA's Briefing on AI Team for daily health & hiring suggestions and GIA's live team monitoring & self-improvement tools), Team & Permissions, Projects & Knowledge, Needs Attention alerts, Sales & Ops snapshot, Marketing funnel, Back Office billing & sync status, and AI Credits.",
  },
  {
    id: "agents",
    title: "Agents Roster & Agent Studio",
    route: "/w/:workspaceId/agents",
    summary: "Hire & manage AI employees (GIA's Briefing, pure-chat hiring & live team health with GIA, Active ↔ Paused switch, 8-line Job Description, 8-page Agent Setup).",
    details: [
      "AI Team / Agents Roster (/agents): Calm two-column room matching Strategy Room. Left column holds **Overview & Briefing** (default), **Hire a Specialist** (5 ready-made role blueprints tailored via GIA + custom task input), quiet **Import Agent** link, and searchable/filterable **Your AI Team** list (All / Active / Paused, hover delete with confirmation for custom agents; GIA is built-in and protected). Clicking any teammate opens their full **Job Description** (/agents/:agentId) directly (with 8-page Agent Setup one click away). Overview puts **GIA's Briefing** first above Active / Paused / Needs Review stats and a **Quick-Hire** box; click **+ Hire New Agent** in the top bar or chat with GIA anytime (new specialist agents start Paused so the owner reviews and tests first). Aim for one clear job per specialist, except GIA.",
      "Built-in assistant: GIA (Growth Intelligent Assistant) stays Active and uses code-managed, read-only Core System Instructions (custom workspace preferences live cleanly below).",
      "Active ↔ Paused switch & auto-save: Specialist agents have an Active ↔ Paused toggle with serialized auto-save so edits never overwrite one another.",
      "Calm 8-line Job Description: Role, Trigger, Outcome, Skills, Access, Rules, Handoffs, Manager — click Role, Outcome, Handoffs, or Manager inline to edit right away.",
      "8-page Agent Setup menu: Job Definition — Role & Outcome (Overview + Instructions), When It Starts (including internal \"growth-agent\" CRM event triggers with no webhook URL required), Skills, Access (merging Apps & Tools with Read/Write labels, Channels including Smart WhatsApp Team Routing and 2-way Website Chatbots, and Knowledge & Files with per-agent Company Vault Docs, Guides & Templates assignment or All Company Vault inheritance), Rules & Handoffs (Can Decide Alone, Manager Handoffs with Claim Chat / Return to AI, Ask a Human When, and Knowledge Boundaries); Oversight — Scorecard & Activity, Quality & Auto-Improve; Settings — Agent Settings (Manager + collapsed Advanced Tone sliders). Legacy URLs (/personality, /integrations, /channels, /files, /history, /evaluate, /issues) redirect safely.",
    ].join("\n"),
  },
  {
    id: "project-suites",
    title: "Project Suites",
    route: "/w/:workspaceId/rooms/:roomId",
    summary: "Dedicated project rooms with multi-chat threads, 2-row top bar, BlockNote Docs, Interactive Screen, Browser, and Library (`⋮`).",
    details:
      "Projects / Project Suites (/rooms, /rooms/:id): Multi-chat threads, sticky Lead Agent memory & handovers (e.g. '@GIA handover to <Agent>'), 2-row top bar (clickable breadcrumbs + `⋮` on row 1; horizontal view tabs, `+ New`, and `Present` on row 2), full-width Notion-style BlockNote Docs (`/` slash menu supports local Image, Video, Audio, and File uploads), Interactive Screen (full-width single-frame cards), Browser (live/reader/web search), two-way quoting, and `⋮` → Library.",
  },
  {
    id: "meeting-room",
    title: "Meeting Room & Presentation Mode",
    route: "/w/:workspaceId/meeting",
    summary: "Shared team room with Interactive Screen, Full-Screen & 2nd-Monitor Presentation Mode (/present/:roomId), Facilitation QR Coach, and Library.",
    details:
      "Meeting Room (/meeting): Shared team workspace with the Interactive Screen (full-width single-frame cards & AI board editing), `⋮` → Library (`ROOM.md`, `MEMORY.md`, ROOM FILES, Save to Library), Discovery Settings, guided Setup Checklist, Full-Screen & 2nd-Monitor Presentation Mode (/present/:roomId with floating marking bar, slide-in chat, and 1-click Download PDF), and Facilitation Mode (structured card-only multiple-choice options and scannable QR Private Phone Coach).",
  },
  {
    id: "library",
    title: "Room Library & Save to Library",
    route: "/w/:workspaceId/rooms/:roomId",
    summary: "Single-pane room Library (`⋮` → Library) storing SYSTEM FILES (ROOM.md, MEMORY.md) and ROOM FILES flat at root.",
    details:
      "Library: Open from the `⋮` Room Tools menu in any Project Suite, Meeting Room, Marketing Foundations, or Campaign Project Room. Displays a single-pane flat Root list under SYSTEM FILES (`ROOM.md`, `MEMORY.md`), KNOWLEDGE BASE (`KNOWLEDGE.md` + source docs/notes/web imports), and ROOM FILES (saved Docs, Interactive Screen exports, uploaded files). Click any item to open and edit full screen, rename inline, upload, or delete (with confirmation). Use Save to Library (`FolderPlus` icon) on Docs, Interactive Screen blocks/toolbar, or Browser to save directly to ROOM FILES.",
  },
  {
    id: "lounge",
    title: "The Lounge",
    route: "/w/:workspaceId/lounge",
    summary: "Currently hidden from navigation and routes.",
    details:
      "The Lounge is currently hidden from the app for now (direct /lounge links redirect to Home).",
  },
  {
    id: "marketing",
    title: "Marketing",
    route: "/w/:workspaceId/marketing",
    summary: "Marketing (/marketing: 7 tabs) + Creative & Social Media (/creative-social: Landing Pages, Media Studio, Posting Calendar & Documents).",
    details: [
      "Marketing (/marketing — 7 tabs) & Creative & Social Media (/creative-social — 4 tabs):",
      "- Overview: Calm Marketing pulse strip, GIA's Briefing, active campaigns summary, and top results & sources.",
      "- Strategy Room: 3-shelf Strategy Room (**Research · Planning · Reporting**), **15-Minute Quick Setup**, custom plan builder, Present Mode, and Export PDF. Active docs file to Company Vault → Active Knowledge; **Brand Memory** (14 Foundations) syncs 2-way.",
      "- Campaigns: Calm 2-column Funnel Workspace (?tab=campaigns) replacing the old Briefs tab (old ?tab=briefs links redirect here). Starts with 4 Proven Funnel Blueprints (IG / FB → WhatsApp, Quote Calculator, Click-to-WA Ad, Free Guide Nurture) + Blank Campaign. Left rail pins the Master Campaign Brief card above 1. Attract → 4. Convert cards with icon-only Edit / Link / Send Brief actions. Center sheet edits Goal, Hook, Draft Copy & Brief, CTA & Auto-Wire, Linked Assets (Link Live with separate UTM & Used in N campaigns badge, or Make a Copy safe Draft), and Agency Handoff (Copy / PDF / Mark Sent). Includes Build / Live Results toggle with GIA Funnel Check, Present Mode for large screens, and ← Back to Campaign return bar in native tools. Campaign-only stages (`rc_paid`, `ex_cro`) run inside campaigns.",
      "- Landing Pages (Creative & Social Media, tab label: Landing Pages): Calm Brand-Kit-aware landing page builder with a Hero AI creator (build from idea or import/match a website URL kept separate from Company Vault facts), 4 Quick-Start goals, clean Preview (Desktop/Tablet/Mobile + Replay Motion) vs Edit modes, a 2-row studio header with overflow menu, and a 3-tab inspector — Sections (clickable Page Outline to jump, reorder, duplicate, delete, or redesign one section with AI), Design (Brand Look presets, backgrounds, columns, scroll motion, inline blocks), and Publish & Extras (button/form link checks, floating AI Chatbot & WhatsApp bubbles, live Google/WhatsApp share preview, campaign tag, and version checkpoints), plus a plain-English Pre-Publish Check and optional Developer Code drawer.",
      "- Media Studio (Creative & Social Media, tab label: Media Studio): Clean Brand-Kit-locked post & carousel studio (no cluttered built-in template dump) with 1-sentence AI post/carousel creator, Simple vs optional Fine-Tune layer editing modes, Carousel Flow continuity, Safe Smart Resize, 1-click Export All Slides PNG, Match-a-Style popup (Pinterest/screenshot AI extractor), Your Brand Templates, Platform Remix, Campaign tagging, and direct handoff to Posting Calendar.",
      "- Posting Calendar (Creative & Social Media, tab label: Posting Calendar): Dedicated Month / Week / Queue / 3×3 Grid scheduler with drag-and-drop rescheduling, collapsible Unscheduled Ideas & Drafts tray, Best-Time chips, soft busy-day & gap hints, Needs Review → Approved sign-off workflow with review notes, Marketing Campaign tagging/filtering, duplicate to next week, Quick Preview & Schedule Drawer, and Ask AI Gap-Finder.",
      "- Documents (Creative & Social Media, tab label: Documents, ?tab=documents): Visual A4 Studio for Quotations, Invoices, Proposals & Letters with smart fill-in slots, brand accent sync, print-to-PDF, draft vs. published safety, and direct sync to Company Vault.",
      "- Chatbots (tab label: AI Chatbot): Calm AI Chatbot Home launcher (4 quick starter bots, All/Active/Paused filters, search, clickable rows) opening into a unified 2-row Studio header (Active/Paused, Undo/Redo, Ask AI, Save, inline rename, overflow menu) with agent linking, URL persistence (?tab=chatbots&bot=<id>), and 3 plain-English tabs — Agent & Greeting, Look & Avatar, and Embed & Chats.",
      "- Links (/wa/:slug): Calm Links Home launcher (Short Link & QR, Website Chat Button, 4 quick starter templates, All/Active/Paused filters, search, clickable rows) opening into a unified 2-row Studio header (Active/Paused, Copy Link, QR, Ask AI, Save, inline title) with URL persistence (?link=<id>) and 3 plain-English tabs — Link & Message, Website Button (floating bubble or inline card), and Team Sharing (take turns equally, send more to top reps, or random).",
      "- Forms (/f/:slug): Calm Forms Home launcher (Lead Form, Quote Calculator, 4 quick starters, All/Live/Paused filters, search, clickable rows) opening into a unified 2-row Studio header (Builder/Submissions, Live/Paused, Ask AI, Save, inline rename, overflow menu) with URL persistence (?tab=forms&form=<id>) and 5 plain-English tabs — Questions (with Quote Calculator option prices & multipliers), Style, Where Leads Go (pipeline, team sharing, privacy checkboxes), Ad Tracking, and Share & Embed — plus Submissions & drop-off follow-up.",
      "- Broadcasts: Calm Broadcasts Home launcher (3 quick starter broadcasts, live Running in Background controls with Pause/Resume/Stop and automatic next-morning daily-limit rollover, Broadcast History with search, All/Active/Completed/Stopped/Failed filters, closed-loop ROI strip showing promo-only replies vs. real chats, deals moved, and won revenue, Save ROI to Brain, Reuse, confirmed Delete) opening into a focused 2-column Composer (Channel & Audience, Message & Follow-ups, collapsed Safety Limits, sticky WhatsApp preview, Ask AI, and pre-send safety/cost confirmation summary).",
    ].join("\n"),
  },
  {
    id: "sales-ops",
    title: "Sales & Operations",
    route: "/w/:workspaceId/sales-ops",
    summary: "Overview, Inbox, Pipeline, Contacts, Bookings (/book/:slug + Google Calendar), Reminders, Automations, Approvals Queue, Tickets, Catalog, Settings, and Alerts.",
    details: [
      "Sales & Operations (/sales-ops): Overview (default Command Center landing screen with KPI scorecards, Needs Attention triage for approvals/handoffs/SLA tickets/tasks, pipeline stage breakdown, upcoming bookings, and channel readiness).",
      "Unified Inbox: WhatsApp & Web Form chats with Contact 360 drawer, Quiet Campaign Capture Gate (keeps 1-word promo replies like YES/INFO/PRICE out of Inbox while capturing them in Contact 360° & Broadcast stats until a real conversation starts), Tag Manager, Whisper notes, Quick Replies, Smart WhatsApp Team Routing, and Manager Handoffs (`Claim Chat` to take over from AI / `Return to AI` to hand back).",
      "Alerts & Notifications: `My Alerts` bell feed tracks live handoffs, approvals, and team assignments; managers can also opt in to verified-phone Manager WhatsApp alerts.",
      "Pipeline, Contacts, Bookings & 2-way Google Calendar (/book/:slug for Appointments & multi-day Programs), Reminders, and Automations (including internal \"growth-agent\" CRM event triggers — no webhook URL required).",
      "Approvals Queue (human review, handoff Claim Chat / Return to AI actions, and unified A4 preview + Download PDF), Support Tickets, Catalog, and Settings (custom tab names & pipeline stages).",
    ].join("\n"),
  },
  {
    id: "back-office",
    title: "Back Office",
    route: "/w/:workspaceId/back-office",
    summary: "3 tabs: Documents Ledger (default, live A4 + Download PDF), Orders & Invoices Bridge (live tracking; external sync Coming Soon), and 1-Click Connectors (Coming Soon).",
    details: [
      "Back Office (/back-office) — 3 tabs in order:",
      "- Documents Ledger (Live, default tab): Create, manage, and preview branded A4 Quotations, Invoices, Proposals & Letters with floating preview, Fit Width toggle, pinch-to-zoom, and 1-click Download PDF.",
      "- Orders & Invoices Bridge (Live for tracking): Tracks Won Deals ready to sync from Sales & Operations (automatic syncing to external accounting ledgers is Coming Soon).",
      "- 1-Click Connectors (Coming Soon): All 6 external ERP & marketplace sync connectors — Mekari Jurnal (Coming Soon), Accurate Online (Coming Soon), Xero (Coming Soon), Shopee (Coming Soon), Tokopedia (Coming Soon), and Shopify (Coming Soon) — are not live yet.",
    ].join("\n"),
  },
  {
    id: "knowledge-base",
    title: "Knowledge Base",
    route: "/w/:workspaceId/knowledge",
    summary: "Company Vault (/knowledge): calm two-column shelves — Documents, Guides & Playbooks, Document Templates, Brand Voice & Rules, Memory, Synced Knowledge, and Connection Map.",
    details:
      "Company Vault (/knowledge, under AI Office): Calm two-column shelves (`?tab=docs|guides|templates|rules|memory|active|graph`). Card #1 includes **Scan & Upload** (matching Settings → Company Defaults) to scan business info/docs with GIA or upload files. Right-pane AI can manage Rules, Guides, Brand Voice, Document Templates, and (for Admins) Manual Docs & Company Memory; permanent deletes stay human-only. Shelves: Documents (`?tab=docs`, Client-Safe/Internal, access scopes, A4 preview & PDF, RAG indexing), Guides & Playbooks (`?tab=guides`, draft/active SOPs), Document Templates (`?tab=templates`, quote/invoice/letter templates, Brand Kit & Design in Studio link to Creative & Social Media → Documents), Brand Voice & Rules (`?tab=rules`, tone & starter rules), Memory (`?tab=memory`, Active, Waiting for Review, Needs Recheck, History & secret blocking), Synced Knowledge (`?tab=active`, read-only Strategy Room & Foundations mirrors), and Connection Map (`?tab=graph`).",
  },
  {
    id: "playbooks",
    title: "Playbooks & Rules",
    route: "/w/:workspaceId/sops",
    summary: "Legacy /sops route redirects into Company Vault → Brand Voice & Rules (`?tab=rules`), with Guides & Playbooks on `?tab=guides`.",
    details:
      "Playbooks & Rules (/sops): Redirects directly into Company Vault → Brand Voice & Rules (`/knowledge?tab=rules`) where you manage Company Brand Voice and Company Rules with starter templates. The other calm two-column shelves live right beside it: Documents (`?tab=docs`), Guides & Playbooks (`?tab=guides`), Document Templates (`?tab=templates`), Memory (`?tab=memory`), Synced Knowledge (`?tab=active`), and Connection Map (`?tab=graph`).",
  },
  {
    id: "governance",
    title: "Activity & Audits",
    route: "/w/:workspaceId/governance",
    summary: "Legacy /governance route redirects into Settings → Audits & Privacy (?tab=audits) with AI Accuracy Checks, Activity & Lineage, and Privacy & Compliance.",
    details:
      "Activity & Audits (/governance): Redirects directly into Settings → Audits & Privacy (/settings?tab=audits) featuring 3 sub-tabs: AI Accuracy Checks (workspace-wide SOP accuracy audits), Activity & Lineage (decision audit log with CSV export), and Privacy & Compliance (UU PDP, ROPA, and DPIA exports). Each Agent also keeps its own Scorecard & Activity and Quality & Auto-Improve pages inside AI Team → Agent Setup.",
  },
  {
    id: "settings",
    title: "Settings",
    route: "/w/:workspaceId/settings",
    summary: "7 tabs: Company Defaults (default, incl. Ready to Go Live — Connect WhatsApp & Google, Refresh Business Info & Docs with GIA, and Sample Data clear — plus Company Profile & Agent Defaults), Team & Permissions, WhatsApp / Channels (up to 4 WhatsApp numbers with Customer CRM, Backup & Internal Team roles, Department labels, Group @mention allowlist, 30-day silent history import, and Date-Range Chat Insights), Integrations, Billing Plan, Workspace Modules, Audits & Privacy. Global Ctrl+K Command Bar jumps anywhere.",
    details: [
      "Settings (/settings) — 7 tabs in order (plus Global Ctrl+K Command Bar to jump anywhere in the workspace):",
      "- Company Defaults (?tab=defaults, default tab): Ready to Go Live card (Connect WhatsApp & Google, Refresh Business Info & Docs via GIA's Guided Pop-Up, Sample Data status & 1-click Clear All Sample Data, and Quick Tour), Company Profile & Logos (business type, customer focus, currency, and brand assets), Agent Defaults, and Danger Zone.",
      "- Team & Permissions (/members or ?tab=team): Invites & Owner/Admin/Member/Viewer roles.",
      "- WhatsApp (?tab=whatsapp or ?tab=channels): **WhatsApp** is the live messaging channel (**Settings > WhatsApp**), supporting up to **4 company WhatsApp numbers** per workspace with Smart Team Routing, **Customer CRM / Backup / Internal Team** line roles, custom **Department** labels (e.g., Sales, Support), a Promote to Primary switch, optional **GIA Quick-Reply Buttons** toggle (Official Meta Cloud / Coexistence with automatic plain-text fallback on QR lines), a default-OFF **Group @mention allowlist** for Internal Team groups (AI only replies when @mentioned in approved groups), opt-in **30/60/90-day silent history import** (no AI auto-replies or automations fired during import), and **Date-Range Chat Insights** (AI summaries of customer questions, objections, buying signals, trends, and suggested training sent to Company Vault or Memory Waiting for Review). The other 15 channels are **Coming Soon** for inbound messaging: Instagram DM (Coming Soon), Facebook Messenger (Coming Soon), TikTok DM (Coming Soon), Telegram (Coming Soon), LINE (Coming Soon), Website Live Chat channel connector (Coming Soon — use Marketing → Chatbots for the 2-way Website Chatbot widget), Email Inbox (Coming Soon), SMS / Voice (Coming Soon), Google Chat (Coming Soon), X (Coming Soon), plus tool-only (`tool_only`) integrations whose inbound messaging channel is Coming Soon: Slack (tool_only / Coming Soon), Microsoft Teams (tool_only / Coming Soon), Discord (tool_only / Coming Soon), GitHub (tool_only / Coming Soon), and Linear (tool_only / Coming Soon).",
      "- Integrations (?tab=integrations): Google Workspace OAuth & API integrations.",
      "- Billing Plan (?tab=billing): SaaS Billing Profile, usage meters, AI Credit Wallet, referrals, plan upgrades.",
      "- Workspace Modules (?tab=modules): Toggle Marketing, Creative & Social Media, Sales & Operations, and Back Office on/off (plus expandable tab-level switches inside Marketing, Creative & Social Media, and Sales & Operations).",
      "- Audits & Privacy (?tab=audits or ?tab=privacy): AI Accuracy Checks, Activity & Lineage audit trail, and UU PDP Privacy & Compliance (ROPA & DPIA).",
    ].join("\n"),
  },
  {
    id: "support",
    title: "Support, Personal Settings & Admin",
    route: "/w/:workspaceId/support",
    summary: "Support & Feedback (/support), Personal Settings (/account), and Super Admin Portal (/admin).",
    details:
      "Help & Support (/support): Bug & feature request reporting with screenshot attachments. My Account (/account, inside the profile menu at bottom left): user profile & preferences. Admin Portal (/admin): Super Admin platform management, Login as Owner, and Audit Log.",
  },
];

export const APP_KNOWLEDGE_INDEX = APP_KNOWLEDGE_TOPICS.map(
  (t) => `- ${t.id} (${t.title}): ${t.summary}`,
).join("\n");

export function lookupAppGuide(topicQuery?: string): string {
  const q = (topicQuery ?? "").trim().toLowerCase();
  if (!q) {
    return `Available GROWTH AGENT app topics:\n${APP_KNOWLEDGE_INDEX}`;
  }

  const exact = APP_KNOWLEDGE_TOPICS.find(
    (t) => t.id === q || t.title.toLowerCase() === q,
  );
  if (exact) {
    return `### ${exact.title} (${exact.route})\n${exact.details}`;
  }

  const matches = APP_KNOWLEDGE_TOPICS.filter(
    (t) =>
      t.id.includes(q) ||
      t.title.toLowerCase().includes(q) ||
      t.summary.toLowerCase().includes(q) ||
      t.details.toLowerCase().includes(q),
  );
  if (matches.length > 0) {
    return matches
      .slice(0, 3)
      .map((m) => `### ${m.title} (${m.route})\n${m.details}`)
      .join("\n\n");
  }

  return `No exact match for "${topicQuery}". Here is the full topic index:\n${APP_KNOWLEDGE_INDEX}`;
}

export const LOOKUP_APP_GUIDE_TOOL_NAME = "lookup_app_guide" as const;

export const LOOKUP_APP_GUIDE_TOOL_DEFINITION: ToolDefinition = {
  type: "function",
  function: {
    name: LOOKUP_APP_GUIDE_TOOL_NAME,
    description:
      "Look up up-to-date GROWTH AGENT UI navigation, exact tabs, menus, buttons, and workflows for any app area.",
    parameters: {
      type: "object",
      properties: {
        topic: {
          type: "string",
          description:
            "App topic ID or keyword (e.g. 'library', 'project-suites', 'meeting-room', 'marketing', 'sales-ops', 'back-office', 'settings', 'agents', 'knowledge-base'). Omit for full index.",
        },
      },
    },
  },
};
