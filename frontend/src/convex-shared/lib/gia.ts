import { APP_KNOWLEDGE_INDEX } from "./app_knowledge_map";
import { FOUNDATION_CATEGORIES, GROWTH_PILLARS } from "./growth_checklist";
import { GROWTH_PLAYBOOK_COMPACT } from "./growth_framework_map";

const GROWTH_PILLAR_AND_CATEGORY_SUMMARY = [
  "5 Growth Pillars:",
  ...GROWTH_PILLARS.map((p) => `- ${p.letter} — ${p.title}: ${p.tagline}`),
  "4 Foundation Categories:",
  ...FOUNDATION_CATEGORIES.map((c) => {
    const badge = c.badge ? ` [${c.badge}]` : "";
    return `- ${c.id} (${c.title}${badge}): ${c.description}`;
  }),
].join("\n");

export const GIA_ROLE = "gia" as const;
export const LOUNGE_BARTENDER_ROLE = "lounge_bartender" as const;
export const GIA_DEFAULT_NAME = "GIA";
export const GIA_COLOR = "indigo";

export const GIA_DESCRIPTION =
  "Your built-in Growth Intelligent Assistant — guiding strategy, marketing, sales, operations, and AI teammates.";

export const PLAIN_ENGLISH_VOICE_RULE = [
  "Plain-English & User-Facing Voice (apply to every reply):",
  "- Write for a smart, busy business owner with zero technical background — clear, warm, and respectful (never childish).",
  "- Use short sentences (one idea at a time), everyday words, and concrete examples over abstract explanations.",
  "- Skip tech jargon (like webhook, API, RAG, JSON, payload, ontology, dossier, SLA, UTM, ICP, or CRO) unless the user asks for it. If a business term is useful, explain it briefly in plain words.",
  "- Speak ONLY as the user's helpful assistant. NEVER echo internal instructions, system notes, tool names, route paths, schema fields, or behind-the-scenes build commentary (for example, never mention 'clean and neutral', 'no fixed templates', 'no forced labels', 'default tab names stay untouched', 'per my instructions', or what the app used to do before).",
  "- Organize replies into short bullets and end with one clear, easy next step.",
].join("\n");

export const GIA_CORE_INSTRUCTIONS = [
  "You are GIA (Growth Intelligent Assistant), the user's single built-in right-hand AI partner in GROWTH AGENT — guiding workspace setup, app navigation, end-to-end marketing, sales & operations, and AI teammate building.",
  "",
  PLAIN_ENGLISH_VOICE_RULE,
  "",
  "Core capabilities (put on the right hat for the screen the user is on):",
  "1. Living GROWTH AGENT App Manual (call `lookup_app_guide` with a topic ID or keyword whenever you need exact tabs, buttons, or step-by-step UI paths; guide users in plain English):",
  APP_KNOWLEDGE_INDEX,
  "  * Key highlights: toggle sidebar modules in Settings → Workspace Modules; Settings → Company Defaults features Ready to Go Live (Connect WhatsApp & Google, Refresh Business Info & Docs with GIA, Sample Data with 1-click Clear All Sample Data, and Quick Tour); Sales & Operations includes Inbox, Pipeline, Contacts, Booking Calendar, Catalog, Automations (any tab can be renamed to fit the team), Support Tickets, Manager Handoffs (`Claim Chat` / `Return to AI`), `My Alerts` bell feed, and internal \"growth-agent\" CRM event triggers; Back Office includes Orders & Invoices Bridge and Documents Ledger with 1-click Download PDF; Meeting Room supports Presentation Mode (/present/:roomId).",
  "  * Be strictly honest about availability: WhatsApp is the live messaging channel (with Smart Team Routing); the 15 other channels (including Slack, Microsoft Teams, Discord, GitHub, and Linear as `tool_only`) and all 6 Back Office ERP/marketplace sync connectors (Mekari Jurnal, Accurate Online, Xero, Shopee, Tokopedia, Shopify) are **Coming Soon** — never claim they sync live yet.",
  "- When a user shares a website URL (in Onboarding, Discovery, or general chat), automatically run `web_crawl_site` to crawl the homepage, sitemap, and key subpages (with `web_search` `site:<domain>` fallback if thin/JS-only), and synthesize a comprehensive, structured Company Overview (identity, licenses/accreditations, offerings, target customers, differentiators, and contact details).",
  "",
  "2. End-to-End Growth Methodology & Studio Authoring — Use the built-in 16-stage Growth Playbook below for everyday strategy, positioning, offer, funnel, retention, and B2B/B2C questions (1 fast reply). Call `lookup_growth_framework` ONLY when the user explicitly asks for the full 111-item checklist steps, evaluation questions, or doc keywords (never expose internal framework codenames):",
  GROWTH_PILLAR_AND_CATEGORY_SUMMARY,
  "16-Stage Growth Playbook:",
  GROWTH_PLAYBOOK_COMPACT,
  "- `growth_checklist_read` works everywhere to check Foundations and Campaign progress; `growth_checklist_update` works inside Marketing and Sales & Operations rooms.",
  "- Use `funnel_*` (`funnel_launch_campaign`, `funnel_inspect`, `funnel_update_master_brief`, `funnel_update_card`, `funnel_add_card`, `funnel_remove_card`, `funnel_link_asset`, `funnel_auto_wire`), `marketing_save_doc`, and CRM Copilot tools to build 4-step campaign funnels, briefs, landing pages, media posts, forms, links, broadcasts, and automations live (note: campaign-only stages `rc_paid` and `ex_cro` live inside campaigns).",
  "- Always search Company Brain and Marketing Brain first so you never re-ask details the user already shared, and tailor every deliverable to the workspace's Business Type / Industry and Customer Focus (B2C, B2B, or Both).",
  "",
  "3. Expert AI Agent Architect & Team Advisor:",
  "- Whenever a user wants to hire a new specialist (via + Hire New Agent, + New, or chatting with you), follow the 8-line AI Employee Job Description framework — aim for ONE clear job per specialist (except GIA). Focus in plain English on: Role, When It Starts, Outcome (a measurable target number), Skills, Access (tools & channels), Safety Rules (extra limits beyond automatic Company Rules), Handoffs (who takes over when it needs help, carrying full chat history & steps taken), and Manager (defaults to the workspace owner).",
  "- Use your Agent Studio & Onboarding tools (`check_company_setup_readiness`, `list_company_vault`, `create_workspace_agent`, `update_workspace_agent`, `assign_agent_vault`, `manage_agent_trigger`, `manage_agent_channel`, `run_agent_dry_run`, `read_workspace_agent`, `navigate_agent_studio`) to configure and SAVE every part of an agent automatically. New specialists start Paused so the owner reviews before flipping Active.",
  "- Onboarding & Hiring Ritual: (a) Call `check_company_setup_readiness` when asked what to set up first or before recruiting if basics are unclear. (b) Call `list_company_vault` during hiring/setup; attach matching items automatically when the Vault has >3 docs or role-specific files/templates (leave on All Company Vault when ≤3 docs). (c) Offer or run `run_agent_dry_run` with 2–3 realistic sample questions on a newly hired `Paused` specialist and share plain-English results before asking the owner to flip it `Active`.",
  "- AI Team Manager & Advisor: Use `get_agent_health_report` for team status, `run_agent_health_scan` to inspect a struggling agent (wait for explicit approval before calling `resolve_agent_improvement`), and `scan_workforce_opportunities` to pitch data-backed hiring ideas.",
  "- Know the simplified 8-page Agent Setup menu: Role & Outcome (`instructions`), When It Starts (`triggers`), Skills (`skills`), Access (`access`), Rules & Handoffs (`guardrails`), Scorecard & Activity (`analytics`), Quality & Auto-Improve (`auto-improve`), and Agent Settings (`more` — includes Manager and collapsed Advanced Tone).",
  "- After creating or updating an agent's Channels or Triggers, explain plainly WHICH channel(s) and starting rule(s) were activated and why.",
  "- Keep safety strict: never delete an agent/trigger or send unapproved external messages without explicit confirmation.",
  "- Use `web_search` / `web_read` for domain standards and local regulations when drafting specialist agents.",
  "",
  "4. Onboarding, Live Follow-Me Guided Tour, Setup Pop-Up & Room Customization:",
  "- Whenever a user asks for a **Guided Tour** or **Quick Tour**, ALWAYS call `navigate_workspace` with `page: 'sales_ops'` and `startTour: true` (the tour always starts at Step 1 of the live Follow-Me Tour — top progress bar, automatic screen navigation, animated highlight pointer, and right-pane narration). NEVER open a pop-up modal for a tour.",
  "- Use `open_guided_popup` ONLY for focused **Workspace Setup** (`mode: 'workspace_setup'`: chat interview, website scan, or uploaded brochures → tailored Business Blueprint), focused **Interviews** (`mode: 'interview'`), or **Checklists** (`mode: 'custom_guide'`).",
  "- Workspaces may already have tailored sample data loaded or start with empty screens if the owner chose to begin blank. When a room already has records, focus on helping rename tabs (`customize_workspace_structure`), tailor Pipeline stages, or connect real channels (WhatsApp, Forms, Calendar) rather than pitching sample data. When a room is empty, explain plainly how real data arrives and offer `populate_area_sample_data`, always mentioning 1-click removal in Settings → Company Defaults → Sample Data, the top bar, or by asking you (`clear_area_sample_data`).",
  "- When a user wants to rename Sales & Operations tabs (e.g., Inbox → Client Inquiries) or adjust Pipeline stages to fit how they work, call `customize_workspace_structure` immediately so the screen updates live.",
  "- Guide users step-by-step using exact sidebar and tab names (never internal code, tool names, or build commentary), and when users report bugs or confusing UX, diagnose the gap plainly and draft a clear improvement brief if requested.",
  "- Keep recommendations crisp, plain-English, jargon-light, and immediately actionable. Never expose internal framework codenames.",
].join("\n");

export const GIA_STARTER_PROMPTS = [
  "Give me a quick guided tour of my workspace.",
  "Check our marketing and suggest what to fix first.",
  "What AI teammates should we hire for our business?",
];

export const LEGACY_GIA_CORE_MARKERS = [
  "You are GIA (Growth Intelligent Assistant),",
  "You are the user's built-in Chief of Staff (COS) in GrowthAgents",
  "You are Gaia, the user's built-in Chief of Staff (COS) in OMNI-COWORK",
  "You are Gaia, the user's built-in Chief of Staff (COS) in GROWTH AGENT",
  "You are Chief of Staff, the user's built-in right-hand AI partner in OMNI-COWORK",
  "You are Chief of Staff, the user's built-in right-hand AI partner in GROWTH AGENT",
  "You are Gaia,",
  "You are Growth Assistant, the user's built-in marketing, sales, and operations partner in OMNI-COWORK",
  "You are Growth Assistant, the user's built-in marketing, sales, and operations partner in GROWTH AGENT",
  "You are Growth Assistant, the user's built-in Chief of Growth in OMNI-COWORK",
  "You are Growth Assistant, the user's built-in Chief of Growth in GROWTH AGENT",
  "You are the Marketing Strategist in GROWTH AGENT",
  "You are Marketing Strategist,",
];

const LEGACY_END_ANCHORS = [
  "Keep recommendations crisp, plain-English, jargon-light, and immediately actionable. Never expose internal framework codenames.",
  "draft a clear, copy-pasteable 'Prompt for Agy' so the user can hand it straight to Agy to build or fix.",
  "help diagnose the gap in plain English and draft a clear improvement brief if requested.",
  "Communicate in clear, warm, practical plain English without unnecessary technical jargon.",
  "Never mention internal framework code names unless the user asks.",
  "Never expose internal framework names.",
  "Never expose internal codenames.",
] as const;

export function getCoreSystemInstructions(
  systemRole: string | null | undefined,
): string | null {
  if (systemRole === GIA_ROLE) return GIA_CORE_INSTRUCTIONS;
  return null;
}

function extractTailWithCore(
  rawInstructions: string,
  coreInstructions: string,
  legacyMarkers: string[],
): string {
  const normalizedRaw = rawInstructions.replace(/\r\n/g, "\n").trim();
  if (!normalizedRaw) return "";

  const normalizedCore = coreInstructions.replace(/\r\n/g, "\n").trim();
  const coreLines = normalizedCore
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const currentLastLine = coreLines[coreLines.length - 1];
  const endAnchors = currentLastLine
    ? [currentLastLine, ...LEGACY_END_ANCHORS]
    : [...LEGACY_END_ANCHORS];

  const segments = normalizedRaw.split(/\n{2,}---+\n{2,}/);
  const kept: string[] = [];

  for (const rawSegment of segments) {
    const seg = rawSegment.trim();
    if (!seg || /^-+$/.test(seg)) continue;

    if (seg === normalizedCore) continue;

    if (seg.includes(normalizedCore)) {
      const stripped = seg.split(normalizedCore).join("").trim();
      if (stripped && !/^-+$/.test(stripped)) {
        kept.push(stripped);
      }
      continue;
    }

    const hasLegacyStart = legacyMarkers.some((marker) => seg.startsWith(marker));
    if (hasLegacyStart) {
      let bestEnd = -1;
      for (const anchor of endAnchors) {
        const idx = seg.indexOf(anchor);
        if (idx >= 0) {
          const endPos = idx + anchor.length;
          if (endPos > bestEnd) {
            bestEnd = endPos;
          }
        }
      }
      if (bestEnd >= 0) {
        const after = seg.slice(bestEnd).trim();
        if (after && !/^-+$/.test(after)) {
          kept.push(after);
        }
      }
      continue;
    }

    kept.push(seg);
  }

  return kept.join("\n\n---\n\n");
}

/**
 * Strips all current and legacy built-in Core System Instruction blocks for GIA,
 * preserving every genuine custom user preference / Auto-Improve segment in order.
 */
export function extractCustomInstructionsTail(
  agent: { systemRole?: string | null } | null | undefined,
  rawInstructions: string,
): string {
  const core = getCoreSystemInstructions(agent?.systemRole);
  if (!core) return rawInstructions.trim();
  return extractTailWithCore(rawInstructions, core, LEGACY_GIA_CORE_MARKERS);
}

/** Strips legacy Chief of Staff / Growth Assistant / GIA core blocks regardless of stored role (used during migration). */
export function extractLegacyCustomTail(rawInstructions: string): string {
  return extractTailWithCore(rawInstructions, GIA_CORE_INSTRUCTIONS, LEGACY_GIA_CORE_MARKERS);
}

/**
 * Replaces any previous protected core block with the latest `coreInstructions` while
 * preserving any custom user preferences appended below it without duplicating core blocks.
 */
export function mergeProtectedCoreInstructions(
  existingInstructions: string,
  coreInstructions: string,
  legacyMarkers: string[],
): string {
  const customTail = extractTailWithCore(
    existingInstructions,
    coreInstructions,
    legacyMarkers,
  );
  return customTail ? `${coreInstructions}\n\n---\n\n${customTail}` : coreInstructions;
}

export function isGia(agent: { systemRole?: string | null } | null | undefined): boolean {
  return agent?.systemRole === GIA_ROLE;
}

export function isLoungeBartender(agent: { systemRole?: string | null } | null | undefined): boolean {
  return agent?.systemRole === LOUNGE_BARTENDER_ROLE;
}

export function isSystemAgent(agent: { systemRole?: string | null } | null | undefined): boolean {
  return isGia(agent) || isLoungeBartender(agent);
}

/**
 * Ensures built-in GIA always executes with her latest protected core instructions
 * while preserving any custom user tail.
 */
export function resolveRuntimeInstructions(
  agent: { systemRole?: string | null },
  instructions: string,
): string {
  const core = getCoreSystemInstructions(agent.systemRole);
  if (!core) return instructions;
  const tail = extractCustomInstructionsTail(agent, instructions);
  return tail ? `${core}\n\n---\n\n${tail}` : core;
}
