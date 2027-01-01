import { internal } from "../../_generated/api";
import type { Doc, Id } from "../../_generated/dataModel";
import type {
  FunnelAssetKind,
  FunnelCardStatus,
  FunnelStageId,
} from "../campaign_funnel";
import type { ToolDefinition } from "../gateway";
import type { RoomToolDispatchResult, RoomToolHandlerContext } from "./types";

type MarketingFolder =
  | "positioning"
  | "icp"
  | "offer"
  | "messaging"
  | "campaign"
  | "content"
  | "funnel"
  | "other";

export const FUNNEL_INSPECT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "funnel_inspect",
    description:
      "Inspect the active 4-step campaign funnel (Master Brief, all 4 stages & cards with exact cardIds, live asset links, live UTM metrics, and diagnosis), OR list all funnel campaigns on Campaigns Home, OR list existing workspace assets available to link for a given assetKind.",
    parameters: {
      type: "object",
      properties: {
        roomId: {
          type: "string",
          description:
            "Optional campaign room ID to inspect. Defaults to the current campaign room when inside a campaign.",
        },
        listCampaigns: {
          type: "boolean",
          description:
            "Set true to list all active funnel campaigns in this workspace with readiness and live metrics.",
        },
        listAssetsKind: {
          type: "string",
          enum: [
            "social_post",
            "landing_page",
            "lead_form",
            "rotator_link",
            "broadcast",
            "chatbot",
          ],
          description:
            "Optional: return existing workspace assets of this kind so you can link one via funnel_link_asset.",
        },
      },
    },
  },
};

export const FUNNEL_LAUNCH_CAMPAIGN_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "funnel_launch_campaign",
    description:
      "Launch a complete 4-step Marketing Campaign Funnel (1. Attract → 2. Capture → 3. Nurture → 4. Convert) in ONE shot with a tailored Master Brief and optional per-card copy overrides, then open it straight in the center panel. Blueprint cardIds: ig_wa_bridge=[reel_hook, launch_ad, landing_page, quote_form, quiet_capture, follow_up_broadcast, pipeline_revenue]; quote_calculator=[teaser_post, calc_page, calc_form, wa_followup, pipeline_revenue]; ctwa_express=[ctwa_ad, wa_rotator, quiet_capture, reminder_bc, pipeline_revenue]; free_guide_nurture=[guide_post, optin_page, optin_form, nurture_bc, pipeline_revenue]; custom=[hook_post, capture_page, nurture_followup, pipeline_revenue].",
    parameters: {
      type: "object",
      properties: {
        blueprintKey: {
          type: "string",
          enum: [
            "ig_wa_bridge",
            "quote_calculator",
            "ctwa_express",
            "free_guide_nurture",
            "custom",
          ],
          description: "Best-fit funnel blueprint for the user's campaign.",
        },
        name: {
          type: "string",
          description: "Clear, plain-English campaign name (max 120 chars).",
        },
        goal: { type: "string", description: "Primary measurable campaign goal." },
        audience: { type: "string", description: "Target audience for this campaign." },
        offer: { type: "string", description: "Core offer, promo, or irresistible hook." },
        guardrails: {
          type: "string",
          description: "Brand voice, tone, and must-follow guardrails.",
        },
        timeline: { type: "string", description: "Campaign dates or duration." },
        budget: { type: "string", description: "Estimated ad/production budget." },
        owner: { type: "string", description: "Lead owner or agency (e.g. 'In-house')." },
        cardOverrides: {
          type: "array",
          description:
            "Optional tailored copy for blueprint cards so the entire funnel populates live in one shot.",
          items: {
            type: "object",
            properties: {
              cardId: { type: "string", description: "Exact blueprint cardId." },
              title: { type: "string" },
              goal: { type: "string" },
              hook: { type: "string" },
              draftBrief: { type: "string" },
              cta: { type: "string" },
            },
            required: ["cardId"],
          },
        },
      },
      required: ["blueprintKey", "name"],
    },
  },
};

export const FUNNEL_UPDATE_MASTER_BRIEF_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "funnel_update_master_brief",
    description:
      "Update the campaign's Master Brief fields (name, goal, audience, offer, guardrails, timeline, budget, owner, dueDate) live in the center panel. Only pass fields you want to change.",
    parameters: {
      type: "object",
      properties: {
        roomId: {
          type: "string",
          description: "Optional campaign room ID (defaults to current campaign room).",
        },
        name: { type: "string" },
        goal: { type: "string" },
        audience: { type: "string" },
        offer: { type: "string" },
        guardrails: { type: "string" },
        timeline: { type: "string" },
        budget: { type: "string" },
        owner: { type: "string" },
        dueDate: { type: "string" },
      },
    },
  },
};

export const FUNNEL_UPDATE_CARD_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "funnel_update_card",
    description:
      "Update a funnel card's title, goal, hook, draftBrief, cta, owner, dueDate, status, or externalUrl live in the center panel. Only pass fields you want to update.",
    parameters: {
      type: "object",
      properties: {
        roomId: {
          type: "string",
          description: "Optional campaign room ID (defaults to current campaign room).",
        },
        cardId: {
          type: "string",
          description: "Exact cardId from the funnel workspace.",
        },
        title: { type: "string" },
        goal: { type: "string" },
        hook: { type: "string" },
        draftBrief: { type: "string" },
        cta: { type: "string" },
        owner: { type: "string" },
        dueDate: { type: "string" },
        status: {
          type: "string",
          enum: ["not_started", "draft", "brief_sent", "live"],
        },
        externalUrl: { type: "string" },
      },
      required: ["cardId"],
    },
  },
};

export const FUNNEL_ADD_CARD_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "funnel_add_card",
    description:
      "Add a new card to one of the 4 funnel stages (attract, capture, nurture, convert) live in the center panel.",
    parameters: {
      type: "object",
      properties: {
        roomId: {
          type: "string",
          description: "Optional campaign room ID (defaults to current campaign room).",
        },
        stageId: {
          type: "string",
          enum: ["attract", "capture", "nurture", "convert"],
        },
        title: { type: "string", description: "Plain-English card title." },
        assetKind: {
          type: "string",
          enum: [
            "social_post",
            "landing_page",
            "lead_form",
            "rotator_link",
            "broadcast",
            "chatbot",
            "quiet_capture",
            "pipeline",
            "external_ad",
          ],
        },
        goal: { type: "string" },
        hook: { type: "string" },
        draftBrief: { type: "string" },
        cta: { type: "string" },
      },
      required: ["stageId", "title", "assetKind"],
    },
  },
};

export const FUNNEL_REMOVE_CARD_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "funnel_remove_card",
    description:
      "Remove a card from the active campaign funnel live in the center panel.",
    parameters: {
      type: "object",
      properties: {
        roomId: {
          type: "string",
          description: "Optional campaign room ID (defaults to current campaign room).",
        },
        cardId: { type: "string", description: "Exact cardId to remove." },
      },
      required: ["cardId"],
    },
  },
};

export const FUNNEL_LINK_ASSET_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "funnel_link_asset",
    description:
      "Link an existing workspace asset (live_shared or copy_draft) into a funnel card, or unlink the currently attached asset from a card. Call funnel_inspect with listAssetsKind first if you need exact asset IDs.",
    parameters: {
      type: "object",
      properties: {
        roomId: {
          type: "string",
          description: "Optional campaign room ID (defaults to current campaign room).",
        },
        cardId: { type: "string", description: "Exact funnel cardId." },
        action: {
          type: "string",
          enum: ["link", "unlink"],
          description: "Defaults to 'link'. Use 'unlink' to detach an asset.",
        },
        assetKind: {
          type: "string",
          enum: [
            "social_post",
            "landing_page",
            "lead_form",
            "rotator_link",
            "broadcast",
            "chatbot",
          ],
          description: "Required when action is 'link'.",
        },
        assetId: {
          type: "string",
          description: "Exact workspace asset ID (required when action is 'link').",
        },
        mode: {
          type: "string",
          enum: ["live_shared", "copy_draft"],
          description:
            "'live_shared' reuses the live asset directly; 'copy_draft' clones an isolated draft copy for this campaign.",
        },
      },
      required: ["cardId"],
    },
  },
};

export const FUNNEL_AUTO_WIRE_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "funnel_auto_wire",
    description:
      "Auto-wire a linked Landing Page card's CTA button straight to a Step 2 Form or WhatsApp Link with campaign UTM tracking.",
    parameters: {
      type: "object",
      properties: {
        roomId: {
          type: "string",
          description: "Optional campaign room ID (defaults to current campaign room).",
        },
        cardId: {
          type: "string",
          description: "Exact cardId of the Landing Page card.",
        },
        targetCardId: {
          type: "string",
          description:
            "Optional cardId of the Step 2 Form or WhatsApp Link card (defaults to the first linked capture target).",
        },
      },
      required: ["cardId"],
    },
  },
};

export const GROWTH_CHECKLIST_READ_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "growth_checklist_read",
    description:
      "Read the workspace's Growth System Checklist progress (completion % per stage and pending items) for Foundations (Company-Wide) or a Campaign from any workspace room.",
    parameters: {
      type: "object",
      properties: {
        scopeKey: {
          type: "string",
          description:
            "Optional: 'business' for Foundations (Company-Wide), or a specific Campaign room ID. Defaults to the current Foundations/Campaign room or 'business'.",
        },
      },
    },
  },
};

export const STRATEGY_SNAPSHOT_READ_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "strategy_snapshot_read",
    description:
      "Read the complete Marketing & Growth Snapshot (all 5 sections: 01 Business Summary & Positioning, 02 Market & Competitor Analysis, 03 Ideal Customer & Offer, 04 Business Model Canvas, 05 Channels & Quick Wins) from top to bottom, including any Profile Alignment Warnings against Settings.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
};

export const STRATEGY_SESSIONS_READ_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "strategy_sessions_read",
    description:
      "Synchronously list saved Strategy Room plans or inspect a specific plan's full details directly from workspace data (title, status, every card's draft text, linked Marketing Playbook fields, existing Playbook statuses, Brand Playbook X/14 explanation, and any Settings profile conflicts). ALWAYS use this tool instead of clicking Strategy Room cards via propose_ui_actions or calling browser_read.",
    parameters: {
      type: "object",
      properties: {
        sessionId: {
          type: "string",
          description:
            "Optional exact Strategy Room session ID to read every card and alignment check in full. Omit both parameters to list all saved plans.",
        },
        titleQuery: {
          type: "string",
          description:
            "Optional plan title (or partial title, e.g. 'Custom Five-Part Lean Canvas') to open and read in full when you don't know the sessionId yet.",
        },
      },
    },
  },
};

export const MARKETING_CREATE_CAMPAIGN_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "marketing_create_campaign",
    description:
      "Create a new Marketing Campaign workspace in Campaigns (starts with a blank Campaign Overview and no starter Canvas docs unless proposedDeliverables are provided).",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Campaign name, e.g. Q4 Year-End Discount" },
        goal: { type: "string", description: "Primary campaign goal (leads, bookings, sales)" },
        offerSummary: { type: "string", description: "Summary of the discount, offer, or hook" },
        proposedDeliverables: {
          type: "array",
          description: "Optional tailored deliverables to display as cards in the Campaign Overview.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              folder: {
                type: "string",
                enum: [
                  "positioning",
                  "icp",
                  "offer",
                  "messaging",
                  "campaign",
                  "content",
                  "funnel",
                  "other",
                ],
              },
              description: { type: "string" },
            },
            required: ["title", "description"],
          },
        },
      },
      required: ["name"],
    },
  },
};

export const SAVE_CAMPAIGN_DELIVERABLE_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "save_campaign_deliverable",
    description:
      "Save or replace the full draft text inside a Campaign's Suggested Deliverable card (whether collapsed, expanded, or showing formatted text). ALWAYS use this tool instead of propose_ui_actions when writing or replacing deliverable card copy.",
    parameters: {
      type: "object",
      properties: {
        deliverableId: {
          type: "string",
          description: "Exact deliverable ID from Campaign Overview when available.",
        },
        deliverableTitle: {
          type: "string",
          description:
            "Deliverable card title (e.g. 'Audience & Qualification') when deliverableId is unknown.",
        },
        content: {
          type: "string",
          description:
            "Clean, complete replacement copy for the deliverable card (plain markdown allowed; rendered formatted in the app).",
        },
      },
      required: ["content"],
    },
  },
};

export const MARKETING_UPDATE_CAMPAIGN_PLAN_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "marketing_update_campaign_plan",
    description:
      "Populate or customize the current Marketing Campaign's Overview panel with its Summary Header (campaign name, UTM tag, primary goal, core offer/hook) and tailored Suggested Deliverables cards. Use this during Campaign Planning instead of creating Canvas documents.",
    parameters: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Finalized campaign title, e.g. Google Search Ads Lead Generation — Jan 2027",
        },
        utmCampaign: {
          type: "string",
          description:
            "Optional UTM slug override (snake_case), e.g. google_search_ads_lead_generation_jan_2027",
        },
        goal: { type: "string", description: "Clear, measurable primary campaign goal" },
        offerSummary: {
          type: "string",
          description: "Core offer, hook, launch date, and conversion destination",
        },
        proposedDeliverables: {
          type: "array",
          description:
            "Tailored campaign deliverables shown as individual cards in Campaign Overview (each titled '<Campaign Name> — <Deliverable Name>').",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              title: { type: "string", description: "Format: '<Campaign Name> — <Deliverable Title>'" },
              folder: {
                type: "string",
                enum: [
                  "positioning",
                  "icp",
                  "offer",
                  "messaging",
                  "campaign",
                  "content",
                  "funnel",
                  "other",
                ],
              },
              description: {
                type: "string",
                description: "Crisp 1-sentence scope of what this deliverable covers.",
              },
            },
            required: ["title", "description"],
          },
        },
      },
    },
  },
};

export const MARKETING_SAVE_DOC_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "marketing_save_doc",
    description:
      "Save a Foundation or Campaign document directly into Marketing (Foundations or Campaign Canvas, synced to Company Brain).",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Document title" },
        folder: {
          type: "string",
          enum: [
            "positioning",
            "icp",
            "offer",
            "messaging",
            "campaign",
            "content",
            "funnel",
            "other",
          ],
        },
        campaignId: {
          type: "string",
          description: "Optional campaign ID if this doc belongs to a specific campaign.",
        },
        content: { type: "string", description: "Full Markdown content of the deliverable." },
      },
      required: ["title", "folder", "content"],
    },
  },
};

export const SAVE_FOUNDATION_CARD_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "save_foundation_card",
    description:
      "Write or update a single structured Marketing Playbook card. Keep saved text concise (2–4 crisp bullets or 2–3 short sentences, zero disclaimer paragraphs; use a single 'Unvalidated:' prefix only if explicitly parking an unconfirmed draft, and omit it once validated). NEVER overwrite an existing user draft on the first turn without explicit user confirmation (even if Facilitation Mode is OFF), and never swap the user's angle for a different one unless they request a rethink. On empty cards when Facilitation Mode is active, propose & validate in chat first before saving unless the user explicitly asks to save right away. Keeps its Draft or Active status and syncs unlocked Strategy Room fields.",
    parameters: {
      type: "object",
      properties: {
        cardKey: {
          type: "string",
          description: "Exact cardKey from Active Marketing Foundation (e.g. 'gw_value_proposition').",
        },
        content: {
          type: "string",
          description: "Concise plain-English card text (2–4 crisp bullets or 2–3 short sentences; max 12,000 chars).",
        },
      },
      required: ["cardKey", "content"],
    },
  },
};

export const CREATE_STRATEGY_CANVAS_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "create_strategy_canvas",
    description:
      "Assemble a tailored, mixed-framework Strategy Room plan on demand for any marketing challenge (e.g., combining Golden Circle, Lean Canvas, SWOT, JTBD, STP, 4Ps, 5W1H, or AARRR). Always pair EVERY business framework or term with a short, timeless, domain-focused plain-English `hint` (e.g., 'Describe the urgent problems customers face today and why they matter.') — NEVER bake repetitive disclaimer boilerplate (like 'label unconfirmed assumptions' or 'treat as hypotheses') into card hints. Link matching `foundationCardKey`s (such as 'gw_moat_strategy', 'gw_offer_snapshot', 'gw_jtbd_map', 'gw_competitor_matrix', 'gw_value_proposition', 'gw_icp_firmographic', 'gw_icp_psychographic', 'gw_core_pricing', 'gw_kpi_targets', 'aq_forms_rotators') so existing Marketing Playbook cards pre-fill automatically. Strictly follow the Official Company Profile from Settings: use the Settings Official Business Name (never a scanned reference brand name) and match the Settings Customer Focus — if the workspace is B2B only, NEVER write B2C/consumer instructions in card hints; if B2C only, NEVER write B2B/enterprise instructions; only separate B2B & B2C when Customer Focus is Both.",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Clear, plain-English canvas title (max 140 chars).",
        },
        summary: {
          type: "string",
          description: "One-line plain-English summary of what this canvas helps decide.",
        },
        rationale: {
          type: "string",
          description:
            "Brief plain-English explanation of which frameworks were mixed and why they fit this challenge.",
        },
        cycleStage: {
          type: "string",
          enum: ["research", "strategy", "creation", "execution", "reporting"],
          description: "Marketing Cycle stage this exercise belongs to.",
        },
        scope: {
          type: "string",
          enum: ["company", "campaign"],
          description:
            "'company' for company-wide exercises (e.g. SWOT, quarterly review) or 'campaign' for a specific launch.",
        },
        groups: {
          type: "array",
          description: "Up to 6 logical sections (max 16 cards total).",
          items: {
            type: "object",
            properties: {
              heading: {
                type: "string",
                description: "Section heading (e.g. 'Part 1 · Golden Circle').",
              },
              hint: {
                type: "string",
                description: "Plain-English explanation of this section's framework/purpose.",
              },
              cards: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    cardId: {
                      type: "string",
                      description: "Short snake_case identifier unique within this canvas.",
                    },
                    title: {
                      type: "string",
                      description: "Plain-English card title.",
                    },
                    hint: {
                      type: "string",
                      description:
                        "Required plain-English explanation of any marketing term and what to write.",
                    },
                    placeholder: {
                      type: "string",
                      description: "Optional example prompt inside the editor.",
                    },
                    foundationCardKey: {
                      type: "string",
                      description:
                        "Optional exact Marketing Foundation cardKey (e.g. 'gw_moat_strategy', 'gw_offer_snapshot', 'gw_jtbd_map', 'gw_competitor_matrix') to pre-fill and link with Foundations.",
                    },
                    memoryKind: {
                      type: "string",
                      enum: ["decision", "client_fact", "preference", "constraint"],
                      description:
                        "Memory category used when the user marks this card Synced.",
                    },
                    segment: {
                      type: "string",
                      enum: ["all", "b2b", "b2c"],
                      description:
                        "Customer focus filter: 'all' (default), 'b2b', or 'b2c'.",
                    },
                    content: {
                      type: "string",
                      description:
                        "Optional initial plain-English draft text (never auto-synced without human approval).",
                    },
                  },
                  required: ["cardId", "title", "hint"],
                },
              },
            },
            required: ["heading", "hint", "cards"],
          },
        },
      },
      required: ["title", "summary", "cycleStage", "scope", "groups"],
    },
  },
};

export const UPDATE_STRATEGY_SESSION_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "update_strategy_session",
    description:
      "Update a Strategy Room plan's header metadata — its `title`, `summary` (subtitle), and/or `rationale` (framing callout box above the cards). Use this whenever the user asks to rename, reframe, or update the plan description/rationale; NEVER use `update_canvas_tab` for Strategy Room plans. Preserves all cards and current Draft/Active status.",
    parameters: {
      type: "object",
      properties: {
        sessionId: {
          type: "string",
          description: "Exact Strategy Room session ID (from strategy_sessions_read).",
        },
        title: {
          type: "string",
          description: "Optional updated plan title (max 140 chars).",
        },
        summary: {
          type: "string",
          description: "Optional updated 1-line plan summary/subtitle (max 500 chars).",
        },
        rationale: {
          type: "string",
          description:
            "Optional updated framing/rationale note displayed in the blue-accent callout box above the cards (max 800 chars; pass empty string to clear).",
        },
      },
      required: ["sessionId"],
    },
  },
};

export const SAVE_SESSION_CARD_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "save_session_card",
    description:
      "Write or refine the text inside a single card of an active Strategy Room plan. Keep saved text concise (2–4 crisp bullets or 2–3 short sentences, zero disclaimer paragraphs; use a single 'Unvalidated:' prefix only if explicitly parking an unconfirmed draft, and omit it once validated). NEVER overwrite an existing user draft on the first turn without explicit user confirmation (even if Facilitation Mode is OFF), and never swap the user's angle for a different one unless they request a rethink. On empty cards when Facilitation Mode is active, propose & validate in chat first before saving unless the user explicitly asks to save right away. Preserves the card's current Draft/Active status and never auto-flips to Active without human approval.",
    parameters: {
      type: "object",
      properties: {
        sessionId: {
          type: "string",
          description: "Exact Strategy Room session ID.",
        },
        cardId: {
          type: "string",
          description: "Exact cardId inside the Strategy Room session.",
        },
        content: {
          type: "string",
          description: "Concise plain-English card text (2–4 crisp bullets or 2–3 short sentences; max 12,000 chars).",
        },
      },
      required: ["sessionId", "cardId", "content"],
    },
  },
};

export const BRIEFS_READ_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "briefs_read",
    description:
      "Synchronously list Client Briefs or inspect a specific brief's full card layout and draft copy directly from workspace data (title, format, status, every card's text, and linked Marketing Playbook fields). ALWAYS use this tool instead of clicking Briefs cards via propose_ui_actions or calling browser_read.",
    parameters: {
      type: "object",
      properties: {
        briefId: {
          type: "string",
          description:
            "Optional exact brief ID to read every card in full. Omit both parameters to list recent briefs.",
        },
        titleQuery: {
          type: "string",
          description:
            "Optional brief title (or partial title) to open and read in full when you do not know the briefId yet.",
        },
      },
    },
  },
};

export const CREATE_BRIEF_CANVAS_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "create_brief_canvas",
    description:
      "Create a tailored Client Brief card layout on demand (up to 6 logical groups, max 16 cards total). Always pair every section and card with a short, plain-English `hint` — NEVER bake defensive disclaimer boilerplate into hints. Link matching `foundationCardKey`s (such as 'gw_value_proposition', 'gw_offer_snapshot', 'gw_moat_strategy', 'gw_brand_voice', 'gw_icp_firmographic', 'gw_icp_psychographic', 'gw_jtbd_map', 'gw_core_pricing', 'gw_risk_reversal', 'cv_case_studies', 'cv_testimonials', 'rc_topic_clusters', 'rc_search_intent') so Playbook cards pre-fill automatically when blank. Strictly follow the Official Company Profile from Settings and its B2B/B2C Customer Focus — if B2B only, NEVER write consumer/B2C instructions; if B2C only, NEVER write enterprise/B2B instructions. Always starts as `draft`; never auto-mark `ready_for_creative`.",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Clear, plain-English brief title (max 140 chars).",
        },
        summary: {
          type: "string",
          description: "One-line plain-English summary of what this creative brief covers.",
        },
        rationale: {
          type: "string",
          description:
            "Optional short note explaining why this brief structure fits the deliverable.",
        },
        briefType: {
          type: "string",
          enum: [
            "landing_page",
            "pitch_deck",
            "social_posts",
            "blog_article",
            "youtube_script",
            "campaign_broadcast",
            "custom",
          ],
          description: "Closest brief format (defaults to 'custom').",
        },
        groups: {
          type: "array",
          description: "Up to 6 logical sections (max 16 cards total).",
          items: {
            type: "object",
            properties: {
              heading: { type: "string", description: "Section heading." },
              hint: { type: "string", description: "Short plain-English section hint." },
              cards: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    cardId: {
                      type: "string",
                      description: "Short snake_case identifier unique within this brief.",
                    },
                    title: { type: "string", description: "Plain-English card title." },
                    hint: {
                      type: "string",
                      description: "Short plain-English explanation of what to write in this card.",
                    },
                    placeholder: {
                      type: "string",
                      description: "Optional example prompt inside the editor.",
                    },
                    foundationCardKey: {
                      type: "string",
                      description:
                        "Optional exact Marketing Playbook cardKey to pre-fill when blank.",
                    },
                    segment: {
                      type: "string",
                      enum: ["all", "b2b", "b2c"],
                      description: "Customer focus filter: 'all' (default), 'b2b', or 'b2c'.",
                    },
                    content: {
                      type: "string",
                      description: "Optional concise starting draft copy (always stays Draft).",
                    },
                  },
                  required: ["cardId", "title", "hint"],
                },
              },
            },
            required: ["heading", "hint", "cards"],
          },
        },
      },
      required: ["title", "summary", "groups"],
    },
  },
};

export const UPDATE_BRIEF_METADATA_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "update_brief_metadata",
    description:
      "Update a Client Brief's header metadata — `title`, `summary`, and/or `rationale` framing note. Preserves all cards and current Draft / Ready for Creative status.",
    parameters: {
      type: "object",
      properties: {
        briefId: {
          type: "string",
          description: "Exact Client Brief ID (from briefs_read).",
        },
        title: { type: "string", description: "Optional updated brief title (max 140 chars)." },
        summary: {
          type: "string",
          description: "Optional updated 1-line summary (max 500 chars).",
        },
        rationale: {
          type: "string",
          description:
            "Optional updated framing/rationale note (max 800 chars; pass empty string to clear).",
        },
      },
      required: ["briefId"],
    },
  },
};

export const SAVE_BRIEF_CARD_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "save_brief_card",
    description:
      "Write or refine copy inside a single card of an active Client Brief. Keep copy concise and ready for designers/writers (2–4 crisp bullets or 2–3 short sentences, zero disclaimer paragraphs; use a single 'Unvalidated:' prefix only if explicitly parking an unconfirmed draft, and omit it once validated). NEVER overwrite an existing user draft on the first turn without explicit user confirmation (even if Facilitation Mode is OFF), and never swap the user's angle for a different one unless asked. On empty cards when Facilitation Mode is active, propose & validate in chat first before saving unless the user asks to save right away. Preserves the brief's status and never auto-marks `ready_for_creative`.",
    parameters: {
      type: "object",
      properties: {
        briefId: { type: "string", description: "Exact Client Brief ID." },
        cardId: { type: "string", description: "Exact cardId inside the brief." },
        content: {
          type: "string",
          description: "Concise plain-English card copy (max 12,000 chars).",
        },
      },
      required: ["briefId", "cardId", "content"],
    },
  },
};

export const GROWTH_CHECKLIST_UPDATE_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "growth_checklist_update",
    description:
      "Update the status, completion %, or note of a Growth System Checklist stage (To Do, In Progress, Done, or N/A) for Foundations (Company-Wide) or a Campaign. Updates run inside Marketing and Sales & Operations rooms.",
    parameters: {
      type: "object",
      properties: {
        itemId: {
          type: "string",
          description:
            "Stage ID from growth_checklist_read (e.g. 'gw_discovery', 'gw_positioning', 'rc_paid').",
        },
        status: {
          type: "string",
          enum: ["todo", "in_progress", "done", "na"],
          description: "New status for the stage.",
        },
        progressPct: {
          type: "number",
          description:
            "Completion percentage (0 to 100) for the stage as steps are completed (e.g. 25, 50, 75, 100).",
        },
        docTitle: {
          type: "string",
          description:
            "Optional title of the Canvas document created for this stage so 'See Document' jumps directly to it.",
        },
        scopeKey: {
          type: "string",
          description:
            "Optional: 'business' or Campaign room ID. Defaults to current Campaign room or 'business'.",
        },
        note: {
          type: "string",
          description: "Optional short marketer note or summary of what was completed.",
        },
      },
      required: ["itemId", "status"],
    },
  },
};

function parseDeliverablesInput(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      id: typeof item.id === "string" ? item.id : undefined,
      title: typeof item.title === "string" ? item.title : "",
      folder: typeof item.folder === "string" ? (item.folder as MarketingFolder) : undefined,
      description: typeof item.description === "string" ? item.description : "",
    }))
    .filter((item) => item.title.trim().length > 0);
}

export async function handleMarketingTool(
  toolCtx: RoomToolHandlerContext,
  name: string,
  rawArguments: string,
): Promise<RoomToolDispatchResult> {
  const { ctx, messageId, boardContext } = toolCtx;

  const resolveCampaignRoomId = (rawRoomId: unknown): Id<"rooms"> | undefined => {
    if (typeof rawRoomId === "string" && rawRoomId.trim()) {
      return rawRoomId.trim() as Id<"rooms">;
    }
    if (boardContext.marketingKind === "campaign") {
      return boardContext.roomId;
    }
    return undefined;
  };

  const VALID_FUNNEL_ASSET_KINDS = new Set<FunnelAssetKind>([
    "social_post",
    "landing_page",
    "lead_form",
    "rotator_link",
    "broadcast",
    "chatbot",
    "quiet_capture",
    "pipeline",
    "external_ad",
  ]);
  const VALID_LINKABLE_ASSET_KINDS = new Set<FunnelAssetKind>([
    "social_post",
    "landing_page",
    "lead_form",
    "rotator_link",
    "broadcast",
    "chatbot",
  ]);
  const VALID_FUNNEL_STAGES = new Set<FunnelStageId>([
    "attract",
    "capture",
    "nurture",
    "convert",
  ]);
  const VALID_CARD_STATUSES = new Set<FunnelCardStatus>([
    "not_started",
    "draft",
    "brief_sent",
    "live",
  ]);

  if (name === "funnel_inspect" && boardContext.workspaceId) {
    let parsed: { roomId?: unknown; listCampaigns?: unknown; listAssetsKind?: unknown };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      return "Invalid JSON arguments for funnel_inspect.";
    }
    if (typeof parsed.listAssetsKind === "string" && parsed.listAssetsKind.trim()) {
      const kind = parsed.listAssetsKind.trim() as FunnelAssetKind;
      if (!VALID_LINKABLE_ASSET_KINDS.has(kind)) {
        return "listAssetsKind must be one of social_post, landing_page, lead_form, rotator_link, broadcast, chatbot.";
      }
      const assets = await ctx.runQuery(internal.campaign_funnels.listLinkableAssetsInternal, {
        workspaceId: boardContext.workspaceId,
        assetKind: kind,
      });
      return JSON.stringify({ ok: true, assetKind: kind, assets });
    }
    const targetRoomId = resolveCampaignRoomId(parsed.roomId);
    if (parsed.listCampaigns === true || !targetRoomId) {
      const data = await ctx.runQuery(internal.campaign_funnels.listFunnelCampaignsInternal, {
        workspaceId: boardContext.workspaceId,
      });
      return JSON.stringify({ ok: true, ...data });
    }
    const workspace = await ctx.runQuery(internal.campaign_funnels.getFunnelWorkspaceInternal, {
      workspaceId: boardContext.workspaceId,
      roomId: targetRoomId,
    });
    if (!workspace) {
      return "Campaign funnel workspace not found for that roomId.";
    }
    return JSON.stringify({ ok: true, workspace });
  }

  if (name === "funnel_launch_campaign" && boardContext.workspaceId) {
    if (!boardContext.actingUserId) {
      return "Cannot launch a campaign without an active workspace editor.";
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments || "{}") as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for funnel_launch_campaign.";
    }
    const blueprintKey =
      typeof parsed.blueprintKey === "string" && parsed.blueprintKey.trim()
        ? parsed.blueprintKey.trim()
        : "ig_wa_bridge";
    const campaignName = typeof parsed.name === "string" ? parsed.name.trim() : "";
    if (!campaignName) {
      return "Campaign name is required for funnel_launch_campaign.";
    }
    const rawOverrides = Array.isArray(parsed.cardOverrides) ? parsed.cardOverrides : undefined;
    const cardOverrides = rawOverrides
      ?.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item) => ({
        cardId: typeof item.cardId === "string" ? item.cardId.trim() : "",
        ...(typeof item.title === "string" ? { title: item.title } : {}),
        ...(typeof item.goal === "string" ? { goal: item.goal } : {}),
        ...(typeof item.hook === "string" ? { hook: item.hook } : {}),
        ...(typeof item.draftBrief === "string" ? { draftBrief: item.draftBrief } : {}),
        ...(typeof item.cta === "string" ? { cta: item.cta } : {}),
      }))
      .filter((item) => item.cardId.length > 0);
    try {
      const res = await ctx.runMutation(internal.campaign_funnels.launchFunnelCampaignInternal, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        blueprintKey,
        name: campaignName,
        ...(typeof parsed.goal === "string" ? { goal: parsed.goal } : {}),
        ...(typeof parsed.audience === "string" ? { audience: parsed.audience } : {}),
        ...(typeof parsed.offer === "string" ? { offer: parsed.offer } : {}),
        ...(typeof parsed.guardrails === "string" ? { guardrails: parsed.guardrails } : {}),
        ...(typeof parsed.timeline === "string" ? { timeline: parsed.timeline } : {}),
        ...(typeof parsed.budget === "string" ? { budget: parsed.budget } : {}),
        ...(typeof parsed.owner === "string" ? { owner: parsed.owner } : {}),
        ...(cardOverrides && cardOverrides.length > 0 ? { cardOverrides } : {}),
      });
      const route = `/marketing?tab=campaigns&campaign=${res.roomId}`;
      await ctx.runMutation(internal.rooms.setWorkspaceNavDirective, {
        messageId,
        page: "campaigns",
        route,
        label: res.name,
      });
      return JSON.stringify({ ok: true, ...res, route });
    } catch (err) {
      return err instanceof Error ? err.message : "Could not launch funnel campaign.";
    }
  }

  if (name === "funnel_update_master_brief" && boardContext.workspaceId) {
    if (!boardContext.actingUserId) {
      return "Cannot update Master Brief without an active workspace editor.";
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments || "{}") as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for funnel_update_master_brief.";
    }
    const targetRoomId = resolveCampaignRoomId(parsed.roomId);
    if (!targetRoomId) {
      return "roomId is required when calling funnel_update_master_brief outside a campaign room.";
    }
    try {
      const res = await ctx.runMutation(internal.campaign_funnels.updateMasterBriefInternal, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        roomId: targetRoomId,
        ...(typeof parsed.name === "string" ? { name: parsed.name } : {}),
        ...(typeof parsed.goal === "string" ? { goal: parsed.goal } : {}),
        ...(typeof parsed.audience === "string" ? { audience: parsed.audience } : {}),
        ...(typeof parsed.offer === "string" ? { offer: parsed.offer } : {}),
        ...(typeof parsed.guardrails === "string" ? { guardrails: parsed.guardrails } : {}),
        ...(typeof parsed.timeline === "string" ? { timeline: parsed.timeline } : {}),
        ...(typeof parsed.budget === "string" ? { budget: parsed.budget } : {}),
        ...(typeof parsed.owner === "string" ? { owner: parsed.owner } : {}),
        ...(typeof parsed.dueDate === "string" ? { dueDate: parsed.dueDate } : {}),
      });
      return JSON.stringify(res);
    } catch (err) {
      return err instanceof Error ? err.message : "Could not update campaign Master Brief.";
    }
  }

  if (name === "funnel_update_card" && boardContext.workspaceId) {
    if (!boardContext.actingUserId) {
      return "Cannot update a funnel card without an active workspace editor.";
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments || "{}") as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for funnel_update_card.";
    }
    const targetRoomId = resolveCampaignRoomId(parsed.roomId);
    const cardId = typeof parsed.cardId === "string" ? parsed.cardId.trim() : "";
    if (!targetRoomId || !cardId) {
      return "Both a campaign roomId (or active campaign room) and cardId are required.";
    }
    const rawStatus =
      typeof parsed.status === "string" && VALID_CARD_STATUSES.has(parsed.status as FunnelCardStatus)
        ? (parsed.status as FunnelCardStatus)
        : undefined;
    try {
      const res = await ctx.runMutation(internal.campaign_funnels.updateFunnelCardInternal, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        roomId: targetRoomId,
        cardId,
        ...(typeof parsed.title === "string" ? { title: parsed.title } : {}),
        ...(typeof parsed.goal === "string" ? { goal: parsed.goal } : {}),
        ...(typeof parsed.hook === "string" ? { hook: parsed.hook } : {}),
        ...(typeof parsed.draftBrief === "string" ? { draftBrief: parsed.draftBrief } : {}),
        ...(typeof parsed.cta === "string" ? { cta: parsed.cta } : {}),
        ...(typeof parsed.owner === "string" ? { owner: parsed.owner } : {}),
        ...(typeof parsed.dueDate === "string" ? { dueDate: parsed.dueDate } : {}),
        ...(rawStatus ? { status: rawStatus } : {}),
        ...(typeof parsed.externalUrl === "string" ? { externalUrl: parsed.externalUrl } : {}),
      });
      return JSON.stringify(res);
    } catch (err) {
      return err instanceof Error ? err.message : "Could not update funnel card.";
    }
  }

  if (name === "funnel_add_card" && boardContext.workspaceId) {
    if (!boardContext.actingUserId) {
      return "Cannot add a funnel card without an active workspace editor.";
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments || "{}") as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for funnel_add_card.";
    }
    const targetRoomId = resolveCampaignRoomId(parsed.roomId);
    const stageId = typeof parsed.stageId === "string" ? parsed.stageId.trim() : "";
    const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
    const assetKind = typeof parsed.assetKind === "string" ? parsed.assetKind.trim() : "";
    if (!targetRoomId) {
      return "roomId is required when adding a card outside a campaign room.";
    }
    if (!VALID_FUNNEL_STAGES.has(stageId as FunnelStageId)) {
      return "stageId must be one of attract, capture, nurture, convert.";
    }
    if (!title) {
      return "Card title is required.";
    }
    if (!VALID_FUNNEL_ASSET_KINDS.has(assetKind as FunnelAssetKind)) {
      return "Invalid assetKind for funnel_add_card.";
    }
    try {
      const res = await ctx.runMutation(internal.campaign_funnels.addFunnelCardInternal, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        roomId: targetRoomId,
        stageId: stageId as FunnelStageId,
        title,
        assetKind: assetKind as FunnelAssetKind,
        ...(typeof parsed.goal === "string" ? { goal: parsed.goal } : {}),
        ...(typeof parsed.hook === "string" ? { hook: parsed.hook } : {}),
        ...(typeof parsed.draftBrief === "string" ? { draftBrief: parsed.draftBrief } : {}),
        ...(typeof parsed.cta === "string" ? { cta: parsed.cta } : {}),
      });
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return err instanceof Error ? err.message : "Could not add funnel card.";
    }
  }

  if (name === "funnel_remove_card" && boardContext.workspaceId) {
    if (!boardContext.actingUserId) {
      return "Cannot remove a funnel card without an active workspace editor.";
    }
    let parsed: { roomId?: unknown; cardId?: unknown };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      return "Invalid JSON arguments for funnel_remove_card.";
    }
    const targetRoomId = resolveCampaignRoomId(parsed.roomId);
    const cardId = typeof parsed.cardId === "string" ? parsed.cardId.trim() : "";
    if (!targetRoomId || !cardId) {
      return "Both a campaign roomId (or active campaign room) and cardId are required.";
    }
    try {
      const res = await ctx.runMutation(internal.campaign_funnels.removeFunnelCardInternal, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        roomId: targetRoomId,
        cardId,
      });
      return JSON.stringify(res);
    } catch (err) {
      return err instanceof Error ? err.message : "Could not remove funnel card.";
    }
  }

  if (name === "funnel_link_asset" && boardContext.workspaceId) {
    if (!boardContext.actingUserId) {
      return "Cannot link or unlink an asset without an active workspace editor.";
    }
    let parsed: {
      roomId?: unknown;
      cardId?: unknown;
      action?: unknown;
      assetKind?: unknown;
      assetId?: unknown;
      mode?: unknown;
    };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      return "Invalid JSON arguments for funnel_link_asset.";
    }
    const targetRoomId = resolveCampaignRoomId(parsed.roomId);
    const cardId = typeof parsed.cardId === "string" ? parsed.cardId.trim() : "";
    if (!targetRoomId || !cardId) {
      return "Both a campaign roomId (or active campaign room) and cardId are required.";
    }
    const action = parsed.action === "unlink" ? "unlink" : "link";
    try {
      if (action === "unlink") {
        const res = await ctx.runMutation(
          internal.campaign_funnels.unlinkAssetFromCardInternal,
          {
            workspaceId: boardContext.workspaceId,
            userId: boardContext.actingUserId,
            roomId: targetRoomId,
            cardId,
          },
        );
        return JSON.stringify(res);
      }
      const assetKind = typeof parsed.assetKind === "string" ? parsed.assetKind.trim() : "";
      const assetId = typeof parsed.assetId === "string" ? parsed.assetId.trim() : "";
      if (!VALID_LINKABLE_ASSET_KINDS.has(assetKind as FunnelAssetKind) || !assetId) {
        return "Valid assetKind and assetId are required when action is 'link'.";
      }
      const mode = parsed.mode === "copy_draft" ? "copy_draft" : "live_shared";
      const res = await ctx.runMutation(internal.campaign_funnels.linkExistingAssetInternal, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        roomId: targetRoomId,
        cardId,
        assetKind: assetKind as FunnelAssetKind,
        assetId,
        mode,
      });
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return err instanceof Error ? err.message : "Could not link or unlink funnel asset.";
    }
  }

  if (name === "funnel_auto_wire" && boardContext.workspaceId) {
    if (!boardContext.actingUserId) {
      return "Cannot auto-wire a landing page without an active workspace editor.";
    }
    let parsed: { roomId?: unknown; cardId?: unknown; targetCardId?: unknown };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      return "Invalid JSON arguments for funnel_auto_wire.";
    }
    const targetRoomId = resolveCampaignRoomId(parsed.roomId);
    const cardId = typeof parsed.cardId === "string" ? parsed.cardId.trim() : "";
    const targetCardId =
      typeof parsed.targetCardId === "string" && parsed.targetCardId.trim()
        ? parsed.targetCardId.trim()
        : undefined;
    if (!targetRoomId || !cardId) {
      return "Both a campaign roomId (or active campaign room) and cardId are required.";
    }
    try {
      const res = await ctx.runMutation(internal.campaign_funnels.autoWireLandingCtaInternal, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        roomId: targetRoomId,
        cardId,
        ...(targetCardId ? { targetCardId } : {}),
      });
      return JSON.stringify(res);
    } catch (err) {
      return err instanceof Error ? err.message : "Could not auto-wire landing page CTA.";
    }
  }

  if (name === "marketing_create_campaign" && boardContext.workspaceId) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for marketing_create_campaign.";
    }
    const campaignName = typeof parsed.name === "string" ? parsed.name.trim() : "";
    if (!campaignName) return "Campaign name is required.";
    const rawDelivs = parseDeliverablesInput(parsed.proposedDeliverables);
    const res = await ctx.runMutation(internal.marketing.createCampaignInternal, {
      workspaceId: boardContext.workspaceId,
      name: campaignName,
      goal: typeof parsed.goal === "string" ? parsed.goal : undefined,
      offerSummary: typeof parsed.offerSummary === "string" ? parsed.offerSummary : undefined,
      ...(rawDelivs ? { proposedDeliverables: rawDelivs } : {}),
    });
    return JSON.stringify({
      ok: true,
      campaignId: res.campaignId,
      roomId: res.roomId,
      utmCampaign: res.slug,
      suggestedDeliverables: res.deliverables.map((d) => ({
        id: d.id,
        title: d.title,
        folder: d.folder,
        description: d.description,
      })),
    });
  }

  if (name === "marketing_update_campaign_plan" && boardContext.workspaceId) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments || "{}") as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for marketing_update_campaign_plan.";
    }
    const rawDelivs = parseDeliverablesInput(parsed.proposedDeliverables);
    const res = await ctx.runMutation(internal.marketing.updateCampaignPlanInternal, {
      workspaceId: boardContext.workspaceId,
      roomId: boardContext.marketingKind === "campaign" ? boardContext.roomId : undefined,
      campaignId: boardContext.marketingCampaignId,
      name: typeof parsed.name === "string" ? parsed.name : undefined,
      utmCampaign: typeof parsed.utmCampaign === "string" ? parsed.utmCampaign : undefined,
      goal: typeof parsed.goal === "string" ? parsed.goal : undefined,
      offerSummary: typeof parsed.offerSummary === "string" ? parsed.offerSummary : undefined,
      ...(rawDelivs ? { proposedDeliverables: rawDelivs } : {}),
    });
    return JSON.stringify({ ok: true, ...res });
  }

  if (name === "marketing_save_doc" && boardContext.workspaceId) {
    const hasFunnelSteps = (boardContext.campaignOverview?.funnelSteps?.length ?? 0) > 0;
    const isBlankCampaignPlanningNow =
      boardContext.marketingKind === "campaign" &&
      !boardContext.activeCanvasItemId &&
      !hasFunnelSteps &&
      (boardContext.campaignOverview?.proposedDeliverables.length ?? 0) === 0;
    if (isBlankCampaignPlanningNow) {
      return "Campaign Planning is currently in Overview mode (no Canvas should be created yet). Call `marketing_update_campaign_plan` instead to populate the Campaign Summary Header and Suggested Deliverables cards.";
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for marketing_save_doc.";
    }
    const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
    const content = typeof parsed.content === "string" ? parsed.content : "";
    const folder = typeof parsed.folder === "string" ? parsed.folder : "other";
    if (!title || !content) return "Both title and content are required.";
    const explicitCampaignId =
      typeof parsed.campaignId === "string" && parsed.campaignId.trim()
        ? (parsed.campaignId as Doc<"marketingCampaigns">["_id"])
        : undefined;
    const res = await ctx.runMutation(internal.marketing.saveDocInternal, {
      workspaceId: boardContext.workspaceId,
      campaignId: explicitCampaignId,
      folder: folder as MarketingFolder,
      title,
      content,
      ...(!explicitCampaignId && boardContext.foundationStageContext?.stageId
        ? { foundationStageId: boardContext.foundationStageContext.stageId }
        : {}),
    });
    return JSON.stringify({ ok: true, docId: res.docId, title: res.title });
  }

  if (name === "growth_checklist_read" && boardContext.workspaceId) {
    let parsed: { scopeKey?: unknown };
    try {
      parsed = JSON.parse(rawArguments || "{}") as { scopeKey?: unknown };
    } catch {
      parsed = {};
    }
    const rawScope = typeof parsed.scopeKey === "string" ? parsed.scopeKey.trim() : "";
    const useDefaultCampaign =
      !rawScope ||
      rawScope === "current campaign" ||
      rawScope === "current" ||
      rawScope === "campaign";
    const defaultRoomId =
      boardContext.marketingKind === "campaign" ? boardContext.roomId : undefined;
    const scopeKey = useDefaultCampaign ? undefined : rawScope;
    const state = await ctx.runQuery(internal.growth_checklist.getChecklistInternal, {
      workspaceId: boardContext.workspaceId,
      roomId: scopeKey ? undefined : defaultRoomId,
      scopeKey,
    });
    return JSON.stringify(state ?? { error: "Checklist unavailable" });
  }

  if (name === "strategy_snapshot_read" && boardContext.workspaceId) {
    const snapshotText = await ctx.runQuery(internal.strategy_report.getSnapshotForAgent, {
      workspaceId: boardContext.workspaceId,
    });
    return snapshotText;
  }

  if (name === "strategy_sessions_read" && boardContext.workspaceId) {
    let parsed: { sessionId?: unknown; titleQuery?: unknown };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      parsed = {};
    }
    const sessionId =
      typeof parsed.sessionId === "string" && parsed.sessionId.trim()
        ? parsed.sessionId.trim()
        : undefined;
    const titleQuery =
      typeof parsed.titleQuery === "string" && parsed.titleQuery.trim()
        ? parsed.titleQuery.trim()
        : undefined;
    const data = await ctx.runQuery(internal.strategy_sessions.readSessionsForAgentInternal, {
      workspaceId: boardContext.workspaceId,
      ...(sessionId ? { sessionId } : {}),
      ...(titleQuery ? { titleQuery } : {}),
    });
    return JSON.stringify(data);
  }

  if (name === "save_foundation_card" && boardContext.workspaceId) {
    let parsed: { cardKey?: unknown; content?: unknown };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      return "Invalid JSON arguments for save_foundation_card.";
    }
    const cardKey = typeof parsed.cardKey === "string" ? parsed.cardKey.trim() : "";
    const content = typeof parsed.content === "string" ? parsed.content : "";
    if (!cardKey) return "cardKey is required.";
    try {
      const res = await ctx.runMutation(internal.foundations.saveFoundationCardInternal, {
        workspaceId: boardContext.workspaceId,
        cardKey,
        content,
        actorUserId: boardContext.actingUserId,
      });
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return err instanceof Error ? err.message : "Could not save Foundation card.";
    }
  }

  if (name === "create_strategy_canvas" && boardContext.workspaceId) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments || "{}") as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for create_strategy_canvas.";
    }
    const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
    const summary = typeof parsed.summary === "string" ? parsed.summary.trim() : "";
    const cycleStageRaw = typeof parsed.cycleStage === "string" ? parsed.cycleStage.trim() : "";
    const scopeRaw = typeof parsed.scope === "string" ? parsed.scope.trim() : "";
    const validStages = ["research", "strategy", "creation", "execution", "reporting"] as const;
    const validScopes = ["company", "campaign"] as const;
    const validMemKinds = ["decision", "client_fact", "preference", "constraint"] as const;
    const validSegments = ["all", "b2b", "b2c"] as const;

    if (!title || !summary) {
      return "Both title and summary are required for create_strategy_canvas.";
    }
    if (!validStages.includes(cycleStageRaw as (typeof validStages)[number])) {
      return "cycleStage must be one of research, strategy, creation, execution, reporting.";
    }
    if (!validScopes.includes(scopeRaw as (typeof validScopes)[number])) {
      return "scope must be either company or campaign.";
    }
    const rawGroups = Array.isArray(parsed.groups) ? parsed.groups : [];
    const groups = rawGroups
      .filter((g): g is Record<string, unknown> => Boolean(g) && typeof g === "object")
      .map((g) => ({
        heading: typeof g.heading === "string" ? g.heading : "",
        hint: typeof g.hint === "string" ? g.hint : "",
        cards: (Array.isArray(g.cards) ? g.cards : [])
          .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === "object")
          .map((c) => {
            const memKind =
              typeof c.memoryKind === "string" &&
              validMemKinds.includes(c.memoryKind as (typeof validMemKinds)[number])
                ? (c.memoryKind as (typeof validMemKinds)[number])
                : undefined;
            const seg =
              typeof c.segment === "string" &&
              validSegments.includes(c.segment as (typeof validSegments)[number])
                ? (c.segment as (typeof validSegments)[number])
                : undefined;
            return {
              cardId: typeof c.cardId === "string" ? c.cardId : "",
              title: typeof c.title === "string" ? c.title : "",
              hint: typeof c.hint === "string" ? c.hint : "",
              ...(typeof c.placeholder === "string" ? { placeholder: c.placeholder } : {}),
              ...(typeof c.foundationCardKey === "string"
                ? { foundationCardKey: c.foundationCardKey }
                : {}),
              ...(memKind ? { memoryKind: memKind } : {}),
              ...(seg ? { segment: seg } : {}),
              ...(typeof c.content === "string" ? { content: c.content } : {}),
            };
          }),
      }));

    if (groups.length === 0) {
      return "At least one group with cards is required for create_strategy_canvas.";
    }

    try {
      const res = await ctx.runMutation(
        internal.strategy_sessions.createCustomSessionInternal,
        {
          workspaceId: boardContext.workspaceId,
          actorUserId: boardContext.actingUserId,
          title,
          summary,
          ...(typeof parsed.rationale === "string" && parsed.rationale.trim()
            ? { rationale: parsed.rationale.trim() }
            : {}),
          cycleStage: cycleStageRaw as (typeof validStages)[number],
          scope: scopeRaw as (typeof validScopes)[number],
          ...(scopeRaw === "campaign" && boardContext.marketingKind === "campaign"
            ? { campaignRoomId: boardContext.roomId }
            : {}),
          groups,
        },
      );
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return err instanceof Error ? err.message : "Could not create Strategy Room canvas.";
    }
  }

  if (name === "update_strategy_session" && boardContext.workspaceId) {
    let parsed: {
      sessionId?: unknown;
      title?: unknown;
      summary?: unknown;
      rationale?: unknown;
    };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      return "Invalid JSON arguments for update_strategy_session.";
    }
    const sessionId = typeof parsed.sessionId === "string" ? parsed.sessionId.trim() : "";
    if (!sessionId) {
      return "sessionId is required for update_strategy_session.";
    }
    const hasUpdate =
      typeof parsed.title === "string" ||
      typeof parsed.summary === "string" ||
      typeof parsed.rationale === "string";
    if (!hasUpdate) {
      return "Provide at least one of title, summary, or rationale to update.";
    }
    try {
      const res = await ctx.runMutation(
        internal.strategy_sessions.updateSessionMetadataInternal,
        {
          workspaceId: boardContext.workspaceId,
          sessionId: sessionId as Doc<"strategySessions">["_id"],
          ...(typeof parsed.title === "string" ? { title: parsed.title } : {}),
          ...(typeof parsed.summary === "string" ? { summary: parsed.summary } : {}),
          ...(typeof parsed.rationale === "string" ? { rationale: parsed.rationale } : {}),
          actorUserId: boardContext.actingUserId,
        },
      );
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return err instanceof Error ? err.message : "Could not update Strategy Room plan framing.";
    }
  }

  if (name === "save_session_card" && boardContext.workspaceId) {
    let parsed: { sessionId?: unknown; cardId?: unknown; content?: unknown };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      return "Invalid JSON arguments for save_session_card.";
    }
    const sessionId = typeof parsed.sessionId === "string" ? parsed.sessionId.trim() : "";
    const cardId = typeof parsed.cardId === "string" ? parsed.cardId.trim() : "";
    const content = typeof parsed.content === "string" ? parsed.content : "";
    if (!sessionId || !cardId) {
      return "Both sessionId and cardId are required for save_session_card.";
    }
    try {
      const res = await ctx.runMutation(internal.strategy_sessions.saveSessionCardInternal, {
        workspaceId: boardContext.workspaceId,
        sessionId: sessionId as Doc<"strategySessions">["_id"],
        cardId,
        content,
        actorUserId: boardContext.actingUserId,
      });
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return err instanceof Error ? err.message : "Could not save Strategy Session card.";
    }
  }

  if (name === "briefs_read" && boardContext.workspaceId) {
    let parsed: { briefId?: unknown; titleQuery?: unknown };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      parsed = {};
    }
    const briefId =
      typeof parsed.briefId === "string" && parsed.briefId.trim()
        ? parsed.briefId.trim()
        : undefined;
    const titleQuery =
      typeof parsed.titleQuery === "string" && parsed.titleQuery.trim()
        ? parsed.titleQuery.trim()
        : undefined;
    const data = await ctx.runQuery(internal.marketing_briefs.readBriefsForAgentInternal, {
      workspaceId: boardContext.workspaceId,
      ...(briefId ? { briefId } : {}),
      ...(titleQuery ? { titleQuery } : {}),
    });
    return JSON.stringify(data);
  }

  if (name === "create_brief_canvas" && boardContext.workspaceId) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments || "{}") as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for create_brief_canvas.";
    }
    const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
    const summary = typeof parsed.summary === "string" ? parsed.summary.trim() : "";
    if (!title || !summary) {
      return "Both title and summary are required for create_brief_canvas.";
    }
    const validBriefTypes = [
      "landing_page",
      "pitch_deck",
      "social_posts",
      "blog_article",
      "youtube_script",
      "campaign_broadcast",
      "custom",
    ] as const;
    const validSegments = ["all", "b2b", "b2c"] as const;
    const rawBriefType = typeof parsed.briefType === "string" ? parsed.briefType.trim() : "";
    const briefType = validBriefTypes.includes(rawBriefType as (typeof validBriefTypes)[number])
      ? (rawBriefType as (typeof validBriefTypes)[number])
      : "custom";

    const rawGroups = Array.isArray(parsed.groups) ? parsed.groups : [];
    const groups = rawGroups
      .filter((g): g is Record<string, unknown> => Boolean(g) && typeof g === "object")
      .map((g) => ({
        heading: typeof g.heading === "string" ? g.heading : "",
        hint: typeof g.hint === "string" ? g.hint : "",
        cards: (Array.isArray(g.cards) ? g.cards : [])
          .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === "object")
          .map((c) => {
            const seg =
              typeof c.segment === "string" &&
              validSegments.includes(c.segment as (typeof validSegments)[number])
                ? (c.segment as (typeof validSegments)[number])
                : undefined;
            return {
              cardId: typeof c.cardId === "string" ? c.cardId : "",
              title: typeof c.title === "string" ? c.title : "",
              hint: typeof c.hint === "string" ? c.hint : "",
              ...(typeof c.placeholder === "string" ? { placeholder: c.placeholder } : {}),
              ...(typeof c.foundationCardKey === "string"
                ? { foundationCardKey: c.foundationCardKey }
                : {}),
              ...(seg ? { segment: seg } : {}),
              ...(typeof c.content === "string" ? { content: c.content } : {}),
            };
          }),
      }));

    if (groups.length === 0) {
      return "At least one group with cards is required for create_brief_canvas.";
    }

    try {
      const res = await ctx.runMutation(
        internal.marketing_briefs.createCustomBriefInternal,
        {
          workspaceId: boardContext.workspaceId,
          actorUserId: boardContext.actingUserId,
          title,
          summary,
          ...(typeof parsed.rationale === "string" && parsed.rationale.trim()
            ? { rationale: parsed.rationale.trim() }
            : {}),
          briefType,
          groups,
        },
      );
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return err instanceof Error ? err.message : "Could not create Client Brief canvas.";
    }
  }

  if (name === "update_brief_metadata" && boardContext.workspaceId) {
    let parsed: {
      briefId?: unknown;
      title?: unknown;
      summary?: unknown;
      rationale?: unknown;
    };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      return "Invalid JSON arguments for update_brief_metadata.";
    }
    const briefId = typeof parsed.briefId === "string" ? parsed.briefId.trim() : "";
    if (!briefId) {
      return "briefId is required for update_brief_metadata.";
    }
    const hasUpdate =
      typeof parsed.title === "string" ||
      typeof parsed.summary === "string" ||
      typeof parsed.rationale === "string";
    if (!hasUpdate) {
      return "Provide at least one of title, summary, or rationale to update.";
    }
    try {
      const res = await ctx.runMutation(
        internal.marketing_briefs.updateBriefMetadataInternal,
        {
          workspaceId: boardContext.workspaceId,
          briefId: briefId as Doc<"marketingBriefs">["_id"],
          ...(typeof parsed.title === "string" ? { title: parsed.title } : {}),
          ...(typeof parsed.summary === "string" ? { summary: parsed.summary } : {}),
          ...(typeof parsed.rationale === "string" ? { rationale: parsed.rationale } : {}),
          actorUserId: boardContext.actingUserId,
        },
      );
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return err instanceof Error ? err.message : "Could not update Client Brief metadata.";
    }
  }

  if (name === "save_campaign_deliverable" && boardContext.workspaceId) {
    let parsed: { deliverableId?: unknown; deliverableTitle?: unknown; content?: unknown };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      return "Invalid JSON arguments for save_campaign_deliverable.";
    }
    const deliverableId =
      typeof parsed.deliverableId === "string" ? parsed.deliverableId.trim() : "";
    const deliverableTitle =
      typeof parsed.deliverableTitle === "string" ? parsed.deliverableTitle.trim() : "";
    const content = typeof parsed.content === "string" ? parsed.content : "";
    if (!deliverableId && !deliverableTitle) {
      return "Provide deliverableId or deliverableTitle for save_campaign_deliverable.";
    }
    try {
      const res = await ctx.runMutation(internal.marketing.saveDeliverableContentInternal, {
        workspaceId: boardContext.workspaceId,
        roomId: boardContext.roomId,
        ...(deliverableId ? { deliverableId } : {}),
        ...(deliverableTitle ? { deliverableTitle } : {}),
        content,
        actorUserId: boardContext.actingUserId,
      });
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return err instanceof Error ? err.message : "Could not save campaign deliverable.";
    }
  }

  if (name === "save_brief_card" && boardContext.workspaceId) {
    let parsed: { briefId?: unknown; cardId?: unknown; content?: unknown };
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      return "Invalid JSON arguments for save_brief_card.";
    }
    const briefId = typeof parsed.briefId === "string" ? parsed.briefId.trim() : "";
    const cardId = typeof parsed.cardId === "string" ? parsed.cardId.trim() : "";
    const content = typeof parsed.content === "string" ? parsed.content : "";
    if (!briefId || !cardId) {
      return "Both briefId and cardId are required for save_brief_card.";
    }
    try {
      const res = await ctx.runMutation(internal.marketing_briefs.saveBriefCardInternal, {
        workspaceId: boardContext.workspaceId,
        briefId: briefId as Doc<"marketingBriefs">["_id"],
        cardId,
        content,
        actorUserId: boardContext.actingUserId,
      });
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return err instanceof Error ? err.message : "Could not save Client Brief card.";
    }
  }

  if (name === "growth_checklist_update" && boardContext.workspaceId) {
    let parsed: {
      itemId?: unknown;
      status?: unknown;
      progressPct?: unknown;
      docTitle?: unknown;
      scopeKey?: unknown;
      note?: unknown;
    };
    try {
      parsed = JSON.parse(rawArguments) as typeof parsed;
    } catch {
      return "Invalid JSON arguments for growth_checklist_update.";
    }
    const itemId = typeof parsed.itemId === "string" ? parsed.itemId.trim() : "";
    const status = typeof parsed.status === "string" ? parsed.status.trim() : "";
    if (!itemId || !["todo", "in_progress", "done", "na"].includes(status)) {
      return "Valid itemId and status (todo, in_progress, done, na) are required.";
    }
    const rawScope = typeof parsed.scopeKey === "string" ? parsed.scopeKey.trim() : "";
    const scopeKey =
      rawScope &&
      rawScope !== "current campaign" &&
      rawScope !== "current" &&
      rawScope !== "campaign"
        ? rawScope
        : boardContext.marketingKind === "campaign"
          ? String(boardContext.roomId)
          : "business";
    const res = await ctx.runMutation(internal.growth_checklist.updateChecklistInternal, {
      workspaceId: boardContext.workspaceId,
      scopeKey,
      itemId,
      status: status as "todo" | "in_progress" | "done" | "na",
      progressPct: typeof parsed.progressPct === "number" ? parsed.progressPct : undefined,
      docTitle: typeof parsed.docTitle === "string" ? parsed.docTitle : undefined,
      note: typeof parsed.note === "string" ? parsed.note : undefined,
    });
    return JSON.stringify({ ok: true, ...res });
  }

  return undefined;
}
