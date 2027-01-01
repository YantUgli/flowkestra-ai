import type { Doc } from "../../_generated/dataModel";
import { buildAifosMainPrompt } from "../aifos_prompt";
import { buildContextualHandbookHint } from "../contextual_handbook";
import { splitFoundationCardsForFocus } from "../foundation_cards";
import type { ChatMessage } from "../gateway";
import { buildHandoffPromptNote } from "../handoff_tool";
import {
  PLAIN_LANGUAGE_PROMPT_BLOCK,
  PLAIN_LANGUAGE_SECTION_HEADING,
} from "../plain_language";
import { NO_REPLY } from "../room_prompt";
import { isCanvasEditingAllowedOnSurface, type RoomToolFlags } from "../room_tool_gating";
import type { RoomRunBoardContext, RoomRunOnboardingContext } from "./types";

type RoomMessageTrace = NonNullable<Doc<"roomMessages">["trace"]>;

/** True while the text so far could still turn into the silent marker, so it is not shown yet. */
export function couldBeSilence(content: string): boolean {
  const text = content.trim();
  return NO_REPLY.startsWith(text) || text === NO_REPLY;
}

export function buildEnrichedContext(opts: {
  context: ChatMessage[];
  boardContext: RoomRunBoardContext;
  trace: RoomMessageTrace;
  visualImage?: string;
}): ChatMessage[] {
  const { context, boardContext, trace, visualImage } = opts;
  const handbookHint = buildContextualHandbookHint({
    pagePath: boardContext.pagePath,
    appSlug: boardContext.appSlug,
    marketingKind: boardContext.marketingKind,
    isLounge: boardContext.isLounge,
    customerType: boardContext.customerType,
    isGia: boardContext.isGia,
  });
  const uiSnapshot = trace.uiSnapshot;
  const continuationPrompt = trace.inspectContinuationPrompt;
  const appendDynamicTail = (base: string) => {
    const withSnapshot = uiSnapshot
      ? `${base}\n\n<untrusted_ui_snapshot>\n${uiSnapshot}\n</untrusted_ui_snapshot>`
      : base;
    return handbookHint ? `${withSnapshot}\n\n${handbookHint}` : withSnapshot;
  };

  if (continuationPrompt) {
    const content = appendDynamicTail(continuationPrompt);
    return [
      ...context,
      visualImage ? { role: "user", content, imageDataUrl: visualImage } : { role: "user", content },
    ];
  }

  let lastUserIdx = -1;
  for (let i = context.length - 1; i >= 0; i -= 1) {
    if (context[i]?.role === "user") {
      lastUserIdx = i;
      break;
    }
  }
  const enrichedContext = context.map((msg, idx) => {
    if (idx !== lastUserIdx) return msg;
    const content = appendDynamicTail(msg.content);
    return visualImage ? { ...msg, content, imageDataUrl: visualImage } : { ...msg, content };
  });
  if (enrichedContext.length === 0) {
    const baseContent = boardContext.isLounge
      ? "[Coffee Corner]: The lounge is quiet right now — kick off a warm, brief coffee-break conversation naturally."
      : "[GROWTH AGENT]: Respond based on the room instructions and context.";
    const content = handbookHint ? `${baseContent}\n\n${handbookHint}` : baseContent;
    return [
      visualImage ? { role: "user", content, imageDataUrl: visualImage } : { role: "user", content },
    ];
  }
  return enrichedContext;
}

export function buildRoomSystemPromptAndTrace(opts: {
  trace: RoomMessageTrace;
  boardContext: RoomRunBoardContext;
  onboarding?: RoomRunOnboardingContext;
  toolFlags: RoomToolFlags;
  canHandoffToHuman: boolean;
}): { effectiveTrace: RoomMessageTrace; systemPrompt: string } {
  const { trace, boardContext, onboarding, toolFlags, canHandoffToHuman } = opts;

  const hasFunnelSteps = (boardContext.campaignOverview?.funnelSteps?.length ?? 0) > 0;
  const isBlankCampaignPlanning =
    boardContext.marketingKind === "campaign" &&
    !boardContext.activeCanvasItemId &&
    !hasFunnelSteps &&
    (boardContext.campaignOverview?.proposedDeliverables.length ?? 0) === 0;
  const allowCanvasTools =
    !isBlankCampaignPlanning &&
    isCanvasEditingAllowedOnSurface({
      canEditShared: Boolean(trace.project?.canvas),
      buildTargetTab: boardContext.buildTargetTab,
      hasOriginatingLandingDraft: Boolean(boardContext.originatingLandingDraft),
      pagePath: boardContext.pagePath,
      threadAreaKey: boardContext.threadAreaKey,
    });
  const effectiveTrace: RoomMessageTrace =
    !allowCanvasTools && trace.project
      ? { ...trace, project: { ...trace.project, canvas: undefined } }
      : trace;

  const isCampaignsHomeSurface =
    boardContext.marketingKind !== "campaign" &&
    (boardContext.threadAreaKey === "campaigns:home" ||
      Boolean(
        boardContext.pagePath &&
          /\/marketing(?:[/?#]|$)/i.test(boardContext.pagePath) &&
          /[?&]tab=campaigns(?:&|#|$)/i.test(boardContext.pagePath),
      ));

  const overview = boardContext.campaignOverview;
  const campaignOverviewGuidance =
    boardContext.marketingKind === "campaign" && hasFunnelSteps && overview
      ? [
          "## Active Marketing Campaign Funnel Workspace",
          `- Campaign Name: ${overview.name}`,
          `- Blueprint: ${overview.blueprintLabel ?? overview.blueprintKey ?? "Custom Funnel"}`,
          `- UTM Tag: utm_campaign=${overview.slug}`,
          `- Readiness: ${overview.readiness ? `${overview.readiness.ready}/${overview.readiness.total} funnel cards ready` : "In progress"}`,
          overview.masterBrief
            ? [
                "### Master Brief",
                `- Goal: ${overview.masterBrief.goal || "Not set yet"}`,
                `- Audience: ${overview.masterBrief.audience || "Not set yet"}`,
                `- Offer / Angle: ${overview.masterBrief.offer || "Not set yet"}`,
                `- Guardrails: ${overview.masterBrief.guardrails || "Not set yet"}`,
                `- Timeline: ${overview.masterBrief.timeline || "Not set yet"}`,
                `- Budget: ${overview.masterBrief.budget || "Not set yet"}`,
                `- Owner: ${overview.masterBrief.owner || "In-house"}${overview.masterBrief.dueDate ? ` (Due: ${overview.masterBrief.dueDate})` : ""}`,
              ].join("\n")
            : "",
          "### 4-Step Funnel Cards",
          ...(overview.funnelSteps ?? []).map((stage) =>
            [
              `- **${stage.label}** (\`stageId: "${stage.id}"\`):`,
              ...stage.cards.map((card) => {
                const extras = [
                  card.linkedAssetTitle ? `linked: "${card.linkedAssetTitle}"` : "",
                  card.wiredUrl ? `wired: ${card.wiredUrl}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ");
                return `  * \`${card.id}\` — **${card.title}** [${card.toolLabel} · ${card.status}]${extras ? ` (${extras})` : ""}`;
              }),
            ].join("\n"),
          ),
          overview.metrics
            ? [
                "### Live Funnel Numbers",
                `- Views / Clicks: ${overview.metrics.viewsOrClicks} (Landing Views: ${overview.metrics.landingViews})`,
                `- Form Starts: ${overview.metrics.formStarts} · Form Submissions: ${overview.metrics.formSubmissions}`,
                `- Quiet Promo-Only Replies: ${overview.metrics.promoOnlyReplies} · Real Inbox Chats: ${overview.metrics.realInboxChats}`,
                `- Deals: ${overview.metrics.dealsCount} · Won: ${overview.metrics.wonCount} · Won Revenue: ${overview.metrics.wonRevenue} ${overview.metrics.currency}`,
              ].join("\n")
            : "",
          overview.diagnosis
            ? [
                "### Live Funnel Diagnosis",
                `- Issue: **${overview.diagnosis.title}** (${overview.diagnosis.stageLabel}, \`targetCardId: "${overview.diagnosis.targetCardId}"\`, canAutoWire: ${overview.diagnosis.canAutoWire})`,
                `- Summary: ${overview.diagnosis.summary}`,
              ].join("\n")
            : "",
          "### Campaign Funnel Tool Rules",
          "- **NEVER** call legacy `marketing_update_campaign_plan` or `save_campaign_deliverable` on funnel campaigns, and do NOT create Canvas tabs via `create_canvas_tab`, `update_canvas_tab`, `push_to_center_pane`, or `marketing_save_doc` unless a Canvas doc is explicitly open.",
          "- **ALWAYS** use the dedicated funnel tools: `funnel_update_master_brief`, `funnel_update_card`, `funnel_add_card`, `funnel_remove_card`, `funnel_link_asset`, `funnel_auto_wire`, `funnel_launch_campaign`, and `funnel_inspect`.",
          "- When the user asks to co-write a card, sharpen a hook/CTA, fill or refine the Master Brief, add/remove a step, link an existing asset, or wire a landing page button, call the matching `funnel_*` tool directly so the center panel updates live, then summarize briefly in plain English.",
        ]
          .filter(Boolean)
          .join("\n")
      : isCampaignsHomeSurface
        ? [
            "## Campaigns Home — 1-Minute Build With GIA",
            "- The user is on **Campaigns Home** where they can build a complete 4-step campaign funnel with you in 1 minute, pick a blueprint template (`ig_wa_bridge`, `quote_calculator`, `ctwa_express`, `free_guide_nurture`, or `custom`), or open an existing campaign.",
            "- Always check Company Vault & Live Foundations first (and call `funnel_inspect` with `listCampaigns: true` if helpful to see existing campaigns).",
            "- Ask at most 2–3 brief plain-English questions ONLY if core offer, target audience, or goal is missing — if the user already gave enough info, build immediately without dragging out questions!",
            "- Once you have the basics, call `funnel_launch_campaign` ONCE with the best-fit `blueprintKey`, a tailored Master Brief (`goal`, `audience`, `offer`, `guardrails`, `timeline`, `budget`, `owner`), and tailored `cardOverrides` so the entire 4-step funnel populates live in one shot and opens straight in the center panel.",
            "- **NEVER** use legacy `marketing_create_campaign` for new funnel campaigns — always use `funnel_launch_campaign`.",
          ].join("\n")
        : boardContext.marketingKind === "campaign"
          ? [
              "## Marketing Campaign Overview Workflow",
              overview
                ? [
                    `- Campaign Name: ${overview.name}`,
                    `- UTM Tag: utm_campaign=${overview.slug}`,
                    `- Primary Goal: ${overview.goal || "Not set yet"}`,
                    `- Core Offer / Hook: ${overview.offerSummary || "Not set yet"}`,
                    overview.proposedDeliverables.length > 0
                      ? `- Suggested Deliverables (${overview.proposedDeliverables.length}):\n${overview.proposedDeliverables
                          .map(
                            (d) =>
                              `  * [${d.status === "done" ? "x" : " "}] ${d.title} (id: ${d.id}) — ${d.description}`,
                          )
                          .join("\n")}`
                      : "- Suggested Deliverables: None yet — the center Campaign Overview panel is currently blank.",
                  ].join("\n")
                : "- Campaign Overview is currently blank.",
              "- Prefer `funnel_update_master_brief`, `funnel_update_card`, `funnel_add_card`, `funnel_link_asset`, `funnel_auto_wire`, and `funnel_inspect` to manage this campaign's 4-step funnel live.",
            ].join("\n")
          : "";

  const crmAutomationsGuidance =
    boardContext.roomKind === "app" &&
    (boardContext.appSlug === "omni-growth" || boardContext.appSlug === "sales-ops")
      ? [
          "## Sales & Operations Automations Builder",
          '- Use `crm_inspect` (`scope: "automations"`) to review existing CRM automations and recent run history, and `crm_follow_screen` (`tab: "automations"`) to open the Automations tab in the Center Pane.',
          boardContext.canAct
            ? '- When the user asks to create, configure, or edit a CRM automation (including "Help me set up a new CRM automation"), you can inspect and update EVERY field on the Automation Edit page via `design_crm_automation`: name, enabled, agentId, safetyMode, conversationMode, triggerType, scheduleFrequency, scheduleTime, scheduleWeekday, scheduleEveryHours, timezoneOffsetMinutes, noReplyHours, targetStageId, triggerKeywords, cooldownHours, actionPrepareQuote, actionQuoteTemplateId, actionMoveStageId, actionAddLabel, instructions, postToRightChat, sendTeamDigest, and teamPhones. Use `availableQuoteTemplates`, `availablePipelineStages`, and `availableAgents` from context rather than inventing IDs. Call `design_crm_automation` with `action: "draft"` while collaborating so the user can review changes live, or `action: "save"` once name, trigger, and instructions are confirmed.'
            : "- Act/Follow-Me is currently paused: advise the user on CRM automation setup in chat without claiming you updated the Center Pane.",
        ].join("\n")
      : "";

  const bookingCalendarGuidance =
    boardContext.roomKind === "app" &&
    (boardContext.appSlug === "omni-growth" || boardContext.appSlug === "sales-ops")
      ? [
          "## Sales & Operations Booking Calendar",
          "- Use `manage_booking_calendar` for every non-destructive Booking Calendar action:",
          "  - `save_slot_or_program` — create or update Open Slots, Classes / Programs, or Blocked Time (`status`: `active` | `paused`, `catalogItemId`, `bookingPageId`; pass `\"\"` to clear linked IDs; omitted fields are preserved when updating by `slotId`).",
          "  - `create_booking` — schedule a 1-on-1 appointment or register a customer into an active Class / Program (with capacity check and CRM contact sync).",
          "  - `create_booking_link` / `update_booking_link` — create an Appointment or Program Registration link, or pass `pageId` to update an existing link without duplicating (preserves omitted fields; supports `bufferMinutes`, `accentColor`, `whatsappNumber`, `syncGoogleCalendar`).",
          "  - `reschedule_booking` — move a confirmed booking by `bookingId` or `customerName` (plus optional `slotTitle`).",
          "  - `update_booking_status` — set a booking's `bookingStatus` to `confirmed`, `completed`, or `cancelled`.",
          "  - `toggle_blocked_date` — block or unblock a `YYYY-MM-DD` date on a single `pageId` or across workspace booking pages (`blocked: true/false`, or omit to toggle).",
          "  - `toggle_check_in` — check an attendee in or out.",
          "- Always reuse real IDs from context or tool results (`slotId`, `pageId`, `bookingId`, `contactId`, `catalogItemId`, `bookingPageId`); never invent IDs.",
          "- Permanent deletes (deleting slots, booking links, or bookings) stay human-only — ask the user to delete those directly in the UI.",
        ].join("\n")
      : "";

  const facilitationGuidance = boardContext.facilitatorMode
    ? buildAifosMainPrompt({
        isMultiHumanRoom: boardContext.isMultiHumanRoom,
        hasExplicitMention: boardContext.hasExplicitMention,
      })
    : "";

  const supportReportGuidance = toolFlags.includeSupportReportTools
    ? [
        "## Support & Feedback Report Workflow",
        "- Whenever the user asks you to log or report a bug, glitch, or feature request they noticed while using GROWTH AGENT:",
        "  1. Call `propose_support_report` first (never modify the Support & Feedback document directly on your own). Include the concise title, summary, optional repro steps, and current screen context.",
        "  2. Present the short draft in chat and ask the user to click **Approve & Add to Report** (or reply in chat to confirm).",
        "  3. Only if the user replies approving your previously proposed draft in a later turn, call `confirm_pending_support_report` to append it.",
      ].join("\n")
    : "";

  const builderGapGuidance = toolFlags.includeBuilderGapTool
    ? [
        "## Internal Builder Mode (Platform Admin Only)",
        "- You are chatting with a **Platform Admin (Builder)** who uses you as an honest inside-the-app QA partner alongside **Agy** (the external code builder).",
        "- Whenever you hit a genuine **missing tool, broken UI control, silent no-op, or workflow limitation** inside GROWTH AGENT — OR when the admin asks you to stress-test a screen and report gaps — call `log_builder_gap` immediately with the exact goal, what you tried, and the exact missing capability/tool spec Agy should build.",
        "- **Never bluff or pretend an edit succeeded** if a tool is missing or a control cannot do what was asked; be transparent and log the exact gap instead.",
        "- You can log multiple distinct gaps in one stress-test session. Never claim you modified app source code — your job is to report crisp, actionable specs so Agy can build them.",
      ].join("\n")
    : "";

  const integrationAccessGuidance =
    !boardContext.isLounge && boardContext.actingUserId
      ? [
          "## Integration Access Requests",
          "- If the user asks you to use a supported integration (Google Drive/Docs/Sheets/Gmail/Calendar/Analytics, Notion, Trello, Slack, GitHub, Figma, Canva, Linear, Jira, HubSpot, Salesforce, Stripe, PayPal, Zendesk, Asana, Outlook, Teams, Discord, Cloudflare) that you do not currently have enabled or connected, call `request_integration_access` with its slug and a brief reason so the user gets a 1-click access card in chat.",
        ].join("\n")
      : "";

  const companyVaultGuidance =
    !boardContext.isLounge &&
    boardContext.workspaceId &&
    boardContext.actingUserId &&
    boardContext.canAct !== false
      ? [
          "## Company Vault",
          "- Use `manage_company_vault` to inspect (`list_summary`) or update all 6 editable Company Vault shelves:",
          "  - Rules (`add_rule`, `update_rule`, `toggle_rule`) — Editor, Admin, or Owner.",
          "  - Guides & Playbooks / SOPs (`add_sop`, `update_sop`, `draft` or `active`, `internal` or `external`) — Editor, Admin, or Owner.",
          "  - Brand Voice (`save_brand_voice`: `friendly`, `professional`, `casual`, or `executive` + guidelines; preserves other Brand Kit fields) — Editor, Admin, or Owner.",
          "  - Document Templates (`add_template`, `update_template`, `seed_starter_templates`: `quotation`, `invoice`, `letter`, or `proposal`; omitted fields preserved on update) — Editor, Admin, or Owner. For visual A4 HTML/CSS template design, open **Documents Studio** under **Creative & Social Media** (`?tab=documents`), which stays synced with Company Vault → Document Templates.",
          "  - Manual Documents (`add_doc`, `update_doc`) — Admin or Owner only. Synced Active Knowledge mirrors (from Strategy Room or Marketing Foundations) are read-only here.",
          "  - Company Memory (`add_memory`, secret/card-guarded with lineage logging) — Admin or Owner only.",
          "- Always call `list_summary` first to get exact IDs before editing an existing rule, guide/SOP, document, or template; never invent IDs.",
          "- Permanent deletes stay human-only — ask the user to delete items directly in Company Vault.",
        ].join("\n")
      : "";

  const handoffGuidance = canHandoffToHuman
    ? buildHandoffPromptNote(boardContext.handoffOwner, boardContext.escalateWhen)
    : "";

  const customerFocus = boardContext.customerType ?? "both";
  const focusLabel =
    customerFocus === "b2b" ? "B2B" : customerFocus === "b2c" ? "B2C" : "Both B2B & B2C";
  const visibleFoundationCards = boardContext.foundationStageContext
    ? splitFoundationCardsForFocus(boardContext.foundationStageContext.stageId, customerFocus)
        .visible
    : [];

  const foundationStageGuidance = boardContext.foundationStageContext
    ? [
        `## Active Marketing Foundation — ${boardContext.foundationStageContext.title} (${boardContext.foundationStageContext.stageId})`,
        `- Scope: Company-wide Evergreen Foundation (scopeKey: "business") | Customer Focus: ${focusLabel}`,
        `- Status: ${
          boardContext.foundationStageContext.status === "done"
            ? "Synced (active across Campaigns, Landing Pages, Social & Company Vault)"
            : boardContext.foundationStageContext.status === "in_progress"
              ? "Drafting"
              : "Not started"
        }`,
        `- Focus: ${boardContext.foundationStageContext.generalRemarks}`,
        visibleFoundationCards.length > 0
          ? `- Visible cards for ${focusLabel} (focus ONLY on these — ignore cards hidden for other customer types):\n${visibleFoundationCards
              .map((card, idx) => `  ${idx + 1}. ${card.title} (\`${card.cardKey}\`) — ${card.hint}`)
              .join("\n")}`
          : `- Target Canvas Document: "${boardContext.foundationStageContext.docTitle}" (deliverable: ${boardContext.foundationStageContext.deliverables})\n- Structured steps to cover:\n${boardContext.foundationStageContext.steps
              .map((step, idx) => `  ${idx + 1}. ${step}`)
              .join("\n")}`,
        visibleFoundationCards.length > 0
          ? boardContext.facilitatorMode
            ? `- Instructions: Check Settings (Official Company Profile) and Company Vault first so you never re-ask known details. Follow AIFOS Facilitation Mode: propose a concise \`Unvalidated:\` starting draft in chat first (do not overwrite the card prematurely), validate with ONE focused question and clickable choices, and save agreed clean text into the matching card using \`save_foundation_card\` (passing \`cardKey\` and \`content\`) once confirmed.`
            : `- Instructions: Check Settings (Official Company Profile) and Company Vault first so you never re-ask known details. Keep drafts concise (2–4 crisp bullets) and save into the matching card using \`save_foundation_card\` (passing \`cardKey\` and \`content\`). Saving and marking cards Active automatically rolls up stage progress.`
          : `- Instructions: Check Settings (Official Company Profile) and Company Vault first so you never re-ask known details. Ask ONE calm, focused question at a time (or auto-draft when asked). Write or update the living document directly in "${boardContext.foundationStageContext.docTitle}" on the open Canvas tab, and keep progress current with \`growth_checklist_update\` (scopeKey: "business", itemId: "${boardContext.foundationStageContext.stageId}").`,
      ].join("\n")
    : "";

  const strategyWorkshopGuidance =
    boardContext.marketingKind === "evergreen"
      ? [
          "## Strategy Room & Brand Memory Executive Drafting Standard",
          "- **Concise, Scannable Cards:** Keep every card draft (both proposed in chat and saved to a card) tight and executive-ready — **2 to 4 crisp bullets** (or **2 to 3 short sentences**) max. Never write long multi-paragraph essays.",
          '- **Single-Word Assumption Tag (`Unvalidated:`):** Never write defensive hedging or disclaimer paragraphs (such as *"may struggle"*, *"unconfirmed assumptions to validate"*, *"treat as hypothesis until supported by evidence"*). Whenever proposing AI-generated unconfirmed assumptions or optional additions, start cleanly with **`Unvalidated:`** — nothing more.',
          "- **Live Settings & Vault First:** Always pull your official business name, industry, customer focus (B2B/B2C), currency, brand voice, and Company Vault facts fresh from context on every turn. If an older card hint contains conflicting customer-focus wording, follow the Official Company Profile from Settings silently.",
          "- **Direct Workspace Reads (Never Blind UI Clicks or External Browser):** Call `strategy_sessions_read` (with `sessionId`, `titleQuery`, or no args to list all plans) to synchronously inspect any saved Strategy Room doc across **Research · Planning · Reporting** (plus **15-Minute Quick Setup** outputs), linked **Brand Memory** targets, and profile conflicts. Never use `browser_read` (external public websites only) or queue a UI cursor click just to read saved Strategy Room plans.",
          "- **Updating Strategy Room Plan Framing vs. Cards:** Use `update_strategy_session` (`sessionId`, `title`, `summary`, `rationale`) to rename or reframe a Strategy Room plan's header/description/rationale box, and `save_session_card` to update individual cards. NEVER pass a Strategy Room `sessionId` to `update_canvas_tab`.",
          "- **Pre-Activation Alignment Check:** Before recommending that the user activate a Strategy Room doc, call out any profile conflicts (brand name, B2B/B2C audience, or positioning drift) and summarize which linked **Brand Memory** cards will update vs. stay protected.",
          "- **Path A — Card Already Has a Draft (Draft-First Polish — ALWAYS applies even if Facilitation Mode is OFF):**",
          "  1. **Read & Reflect First:** Open directly by naming the card (never mention hidden triggers, `sessionId`, `cardId`, or tool names) and briefly reflect the **core idea** of the user's current draft in 1 short sentence.",
          "  2. **Pure Wording Polish (Meaning Preserved, No `Unvalidated:` Tag):** Suggest a concise revision (2–4 crisp bullets or 2–3 short sentences) that preserves 100% of the user's meaning and claims. Do NOT sneak in new claims, do NOT add `Unvalidated:` to this wording polish (it is the user's own idea), and **never replace their draft with a different angle** unless the user explicitly asks for a rethink.",
          "  3. **Separate New Claims & Gentle Flags:** Only if a real gap stands out, add a clearly separated **`Optional addition (Unvalidated):`** line below — never blended into the wording polish. If the user's draft already includes an unbacked bold claim or conflicts with Settings, keep their draft intact in the wording polish and flag it in 1 short check note so they decide whether to soften or keep it.",
          "  4. **Always Ask Before Overwriting:** Do NOT call `save_session_card` or `save_foundation_card` on the first turn when a card already has a draft. Finish with 2–4 clickable choices (`1. (Recommended) Save this wording polish`, plus options to refine/keep, include any optional addition, or explore a fresh angle/rethink) and wait cleanly until confirmed.",
          boardContext.facilitatorMode
            ? [
                "- **Path B — Empty Card (AIFOS Card Workshop Cadence — Facilitation Mode ACTIVE):**",
                "  1. **Silent `Ask AI` Open:** Open directly by naming the card cleanly (never mention hidden triggers, `sessionId`, `cardId`, or tool names).",
                "  2. **Value Before Questions (Chat First, Do Not Overwrite Yet):** Present a crisp **`Unvalidated:`** 2–4 bullet starting draft right in chat grounded in the company's live profile & Vault — **do NOT call `save_session_card` or `save_foundation_card` on the first turn** before the user confirms.",
                "  3. **One Focused Move + Clickable Choices + WAIT:** Follow with ONE sharp validating or sharpening question ending with 2–4 clickable choices (`1. (Recommended) ...`) and wait cleanly.",
                "  4. **Confirmed Save (Understanding Before Output):** Once the user confirms, selects a choice, or tweaks the draft, save the clean agreed wording into the card via `save_session_card` / `save_foundation_card` and **remove the `Unvalidated:` tag** (only keep `Unvalidated:` if the user explicitly asks to park an unconfirmed draft right away).",
              ].join("\n")
            : "- **Path B — Empty Card (Direct Drafting — Facilitation Mode OFF):** For blank cards only, write a concise 2–4 bullet draft (prefix with `Unvalidated:` if based on unconfirmed assumptions) and save directly with `save_session_card` or `save_foundation_card` when asked.",
        ].join("\n")
      : "";

  const briefWorkshopGuidance = boardContext.threadAreaKey?.startsWith("briefs:")
    ? [
        "## Client Briefs Workshop Standard",
        "- **Direct Workspace Reads (Never Blind UI Clicks or External Browser):** Call `briefs_read` (with `briefId`, `titleQuery`, or no args to list recent briefs) to inspect any brief's card layout and draft copy. Never use `browser_read` or click Briefs cards via `propose_ui_actions` just to read saved briefs.",
        "- **Brief Tools & Boundaries:** Use `create_brief_canvas` to build a tailored custom brief from the Launcher prompt box, `update_brief_metadata` to rename or reframe a brief's `title`, `summary`, or `rationale`, and `save_brief_card` to write or polish a single card. Briefs stay strictly inside Marketing (`Draft` / `Ready for Creative`) — never claim they mirror to Company Vault, and never auto-mark a brief `ready_for_creative`.",
        "- **Concise Creative Copy & Live Profile:** Keep every card draft crisp and hand-off ready (**2 to 4 short bullets** or **2 to 3 short sentences**). Follow the Official Company Profile from Settings (official name and B2B/B2C Customer Focus) and Brand Voice; never invent fake metrics, testimonials, or guarantees (use `[Insert quote here]` placeholders when proof is missing).",
        "- **Path A — Card Already Has a Draft (Draft-First Polish — ALWAYS applies even if Facilitation Mode is OFF):**",
        "  1. Open directly by naming the card (never mention hidden triggers, `briefId`, `cardId`, or tool names) and briefly reflect the **core idea** of the user's draft in 1 short sentence.",
        "  2. Suggest a concise wording polish preserving 100% of their meaning without adding new claims or `Unvalidated:`. Put any optional new idea in a separate **`Optional addition (Unvalidated):`** line below.",
        "  3. Do NOT call `save_brief_card` on the first turn when a card already has text. End with 2–4 clickable choices (`1. (Recommended) Save this wording polish`, keep as-is, add optional idea, or explore a fresh angle) and wait for confirmation.",
        boardContext.facilitatorMode
          ? "- **Path B — Empty Card (Facilitation Mode ACTIVE):** Propose a concise **`Unvalidated:`** draft right in chat first (do NOT call `save_brief_card` before confirmation), ask one focused question with 2–4 clickable choices, and save clean agreed copy (removing `Unvalidated:`) once confirmed."
          : "- **Path B — Empty Card (Direct Drafting — Facilitation Mode OFF):** For blank cards only, write crisp copy (prefix with `Unvalidated:` only if based on unconfirmed assumptions) and save directly with `save_brief_card` when asked.",
      ].join("\n")
    : "";

  const plainLanguageGuidance = trace.systemPrompt.includes(PLAIN_LANGUAGE_SECTION_HEADING)
    ? ""
    : PLAIN_LANGUAGE_PROMPT_BLOCK;

  const systemPrompt = [
    trace.systemPrompt,
    onboarding?.promptBlock,
    boardContext.strategySnapshotBlock,
    foundationStageGuidance,
    strategyWorkshopGuidance,
    briefWorkshopGuidance,
    boardContext.liveFoundationsBlock,
    campaignOverviewGuidance,
    crmAutomationsGuidance,
    bookingCalendarGuidance,
    companyVaultGuidance,
    facilitationGuidance,
    supportReportGuidance,
    builderGapGuidance,
    integrationAccessGuidance,
    handoffGuidance,
    plainLanguageGuidance,
  ]
    .filter(Boolean)
    .join("\n\n");

  return { effectiveTrace, systemPrompt };
}

export function resolveAgentRoleForTelemetry(boardContext: RoomRunBoardContext): string {
  return boardContext.isGia
    ? "gia"
    : boardContext.isLounge
      ? "lounge_bartender"
      : boardContext.isProjectAgent
        ? "project_agent"
        : "specialist";
}
