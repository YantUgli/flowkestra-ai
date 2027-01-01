import { SEND_FACILITATOR_BRIEF_TOOL } from "../../facilitator";
import { LOOKUP_APP_GUIDE_TOOL_DEFINITION } from "../app_knowledge_map";
import { ASSISTANT_TOOL_DEFINITIONS, ASSISTANT_TOOL_NAMES } from "../assistant_prompt";
import { MANAGE_BOOKING_CALENDAR_TOOL } from "../booking_agent_tools";
import { MANAGE_COMPANY_VAULT_TOOL } from "../company_vault_tools";
import { DESIGN_CRM_AUTOMATION_TOOL } from "../crm_automation_tools";
import { CRM_COPILOT_TOOL_DEFINITIONS } from "../crm_copilot_tools";
import {
  DESIGN_DOCUMENT_TEMPLATE_TOOL,
  MANAGE_DOCUMENT_STUDIO_TOOL,
} from "../document_studio_tools";
import type { ToolDefinition } from "../gateway";
import { LOOKUP_GROWTH_FRAMEWORK_TOOL_DEFINITION } from "../growth_framework_map";
import { HAND_OFF_TO_HUMAN_TOOL } from "../handoff_tool";
import { INTEGRATIONS } from "../integrations";
import {
  DESIGN_LANDING_PAGE_TOOL,
  DESIGN_SOCIAL_POST_TOOL,
  DESIGN_WEBSITE_CHATBOT_TOOL,
  DESIGN_WHATSAPP_LINK_TOOL,
  GENERATE_ARTWORK_TOOL,
} from "../marketing_studio_tools";
import {
  NAVIGATE_WORKSPACE_TOOL,
  UPDATE_ONBOARDING_DRAFT_TOOL,
} from "../onboarding_script";
import { isBoardAllowedForRoom } from "../project_context";
import type { RoomToolFlags } from "../room_tool_gating";
import { WORKSPACE_CUSTOMIZATION_TOOLS } from "./customization_tools";
import { INSPECT_REFERENCE_WEBSITE_TOOL } from "../web_tools";
import {
  BRIEFS_READ_TOOL,
  CREATE_BRIEF_CANVAS_TOOL,
  CREATE_STRATEGY_CANVAS_TOOL,
  FUNNEL_ADD_CARD_TOOL,
  FUNNEL_AUTO_WIRE_TOOL,
  FUNNEL_INSPECT_TOOL,
  FUNNEL_LAUNCH_CAMPAIGN_TOOL,
  FUNNEL_LINK_ASSET_TOOL,
  FUNNEL_REMOVE_CARD_TOOL,
  FUNNEL_UPDATE_CARD_TOOL,
  FUNNEL_UPDATE_MASTER_BRIEF_TOOL,
  GROWTH_CHECKLIST_READ_TOOL,
  GROWTH_CHECKLIST_UPDATE_TOOL,
  MARKETING_CREATE_CAMPAIGN_TOOL,
  MARKETING_SAVE_DOC_TOOL,
  MARKETING_UPDATE_CAMPAIGN_PLAN_TOOL,
  SAVE_CAMPAIGN_DELIVERABLE_TOOL,
  SAVE_BRIEF_CARD_TOOL,
  SAVE_FOUNDATION_CARD_TOOL,
  SAVE_SESSION_CARD_TOOL,
  STRATEGY_SESSIONS_READ_TOOL,
  STRATEGY_SNAPSHOT_READ_TOOL,
  UPDATE_BRIEF_METADATA_TOOL,
  UPDATE_STRATEGY_SESSION_TOOL,
} from "./marketing_tools";
import {
  ASSIGN_AGENT_VAULT_TOOL,
  CHECK_COMPANY_SETUP_READINESS_TOOL,
  CREATE_WORKSPACE_AGENT_TOOL,
  GET_AGENT_HEALTH_REPORT_TOOL,
  LIST_COMPANY_VAULT_TOOL,
  LIST_WORKSPACE_AGENTS_TOOL,
  MANAGE_AGENT_CHANNEL_TOOL,
  MANAGE_AGENT_TRIGGER_TOOL,
  NAVIGATE_AGENT_STUDIO_TOOL,
  READ_WORKSPACE_AGENT_TOOL,
  RESOLVE_AGENT_IMPROVEMENT_TOOL,
  RUN_AGENT_DRY_RUN_TOOL,
  RUN_AGENT_HEALTH_SCAN_TOOL,
  SCAN_WORKFORCE_OPPORTUNITIES_TOOL,
  UPDATE_WORKSPACE_AGENT_TOOL,
} from "./tool_schemas_agents";
import type { RoomRunBoardContext, RoomRunOnboardingContext } from "./types";

export const PRESENT_ON_BOARD_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "present_on_board",
    description:
      "Append a NEW block directly onto the shared Interactive Screen (both Normal and Presentation views) so everyone in the room can see and interact with it immediately. Use kind='html' for self-contained HTML/CSS/JS prototypes or demos, and kind='markdown' for structured notes or tables. To edit an EXISTING block, call update_board_block instead.",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Short, punchy title for this block on the Interactive Screen (3-8 words).",
        },
        kind: {
          type: "string",
          enum: ["html", "markdown"],
          description:
            "Block format: 'html' for interactive HTML/CSS/JS, or 'markdown' for formatted text.",
        },
        content: {
          type: "string",
          description:
            "Full self-contained HTML document/snippet or Markdown content to render on the Interactive Screen.",
        },
      },
      required: ["title", "kind", "content"],
    },
  },
};

export const UPDATE_BOARD_BLOCK_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "update_board_block",
    description:
      "Edit or update an EXISTING block on the room's Interactive Screen / Presentation Board immediately (works identically in Normal Board view and full-screen Presentation view). Pass blockId (or blockTitle) and either find+replace for surgical wording/bullet edits, or content to replace the full Markdown/HTML of that block.",
    parameters: {
      type: "object",
      properties: {
        blockId: {
          type: "string",
          description: "Exact blockId from the Interactive Screen / Presentation Board Blocks list.",
        },
        blockTitle: {
          type: "string",
          description: "Title of the target block when blockId is omitted.",
        },
        title: {
          type: "string",
          description: "Optional new title for the block.",
        },
        find: {
          type: "string",
          description: "Exact or quoted phrase inside the existing block to replace.",
        },
        replace: {
          type: "string",
          description: "Replacement text for the matched phrase.",
        },
        content: {
          type: "string",
          description:
            "Full updated Markdown or HTML content for the block (optional when using find+replace).",
        },
      },
    },
  },
};

export const PUSH_TO_CENTER_PANE_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "push_to_center_pane",
    description:
      "Push text or Markdown directly into the user's open center pane (Agent Instructions, Document, Board, or Code). Use # or ## headings to separate top-level sections (### stays inside the same block). Applied immediately—no approval card.",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Optional short label for this pushed content (max 120 chars).",
        },
        content: {
          type: "string",
          description: "Text or Markdown content to push directly into the open center pane.",
        },
      },
      required: ["content"],
    },
  },
};

export const EDIT_ACTIVE_BUILD_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "edit_active_build",
    description:
      "Directly update the active Build tab's live draft controls (Tone sliders, Cadence tags, Custom memory, Knowledge boundaries) WITHOUT saving, publishing, or pushing to client. Only pass fields you are changing; unrelated fields are preserved.",
    parameters: {
      type: "object",
      properties: {
        formality: { type: "number", description: "0-100 (Tone -> Formality)" },
        assertiveness: { type: "number", description: "0-100 (Tone -> Assertiveness)" },
        empathy: { type: "number", description: "0-100 (Tone -> Empathy)" },
        addCadenceTags: {
          type: "array",
          description: "Cadence habit tags to turn on/add without removing existing ones.",
          items: { type: "string" },
        },
        removeCadenceTags: {
          type: "array",
          description: "Cadence habit tags to turn off/remove.",
          items: { type: "string" },
        },
        cadenceTags: {
          type: "array",
          description: "Full replacement list of cadence tags (use only when replacing all).",
          items: { type: "string" },
        },
        memory: { type: "string", description: "Custom memory text." },
        knowledgeBoundaries: { type: "string", description: "Knowledge boundaries text." },
      },
    },
  },
};

const CRM_FORM_FIELD_ITEM_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string" },
    label: { type: "string" },
    type: {
      type: "string",
      enum: [
        "text",
        "phone",
        "email",
        "textarea",
        "select",
        "radio",
        "checkbox",
        "number",
        "slider",
        "date",
        "datetime",
        "url",
      ],
    },
    required: { type: "boolean" },
    startNewStep: {
      type: "boolean",
      description:
        "When design.formLayout is 'multi_step', start a new step page starting from this field.",
    },
    placeholder: { type: "string" },
    helpText: { type: "string" },
    options: { type: "array", items: { type: "string" } },
    mapTo: {
      type: "string",
      enum: ["name", "phone", "email", "company", "notes", "none"],
    },
    defaultValue: {
      type: "string",
      description: "Optional initial value (numbers can be written as strings like '20').",
    },
    min: { type: "number" },
    max: { type: "number" },
    step: { type: "number" },
    unitLabel: { type: "string" },
    pricingMode: {
      type: "string",
      enum: ["none", "fixed_option", "per_unit", "multiplier"],
    },
    unitPrice: { type: "number" },
    optionPrices: {
      type: "object",
      additionalProperties: { type: "number" },
    },
  },
  required: ["label", "type"],
};

export const DESIGN_CRM_FORM_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "design_crm_form",
    description:
      "Design or update the live interactive CRM Lead Form, Multi-Step Qualification Wizard, Custom HTML Form, or Price/Quote Calculator Widget in the center pane Forms Studio. Draft sensible defaults live immediately as an unsaved preview (1-click Undo) so the owner can see it right away, and use addFields/removeFieldIds to preserve existing fields (only pass fields when creating from scratch or replacing all fields). Ask 1–2 short plain-English questions per turn and guide the owner step by step through BOTH creation (Questions → Style → Where Leads Go) AND implementation (save to make /f/<slug> live, copy the public link, copy the embed snippet inside Share & Embed, or attach the form inside a Campaign step). NEVER claim a form is live or saved until the owner saves it.",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Short summary of this design change." },
        name: { type: "string", description: "Internal form name." },
        slug: { type: "string", description: "URL slug (lowercase letters, numbers, hyphens)." },
        title: { type: "string", description: "Public headline shown on the widget." },
        description: { type: "string", description: "Public subtitle/description." },
        submitButtonText: { type: "string", description: "CTA button label." },
        afterSubmitAction: { type: "string", enum: ["message", "redirect", "whatsapp"] },
        successMessage: { type: "string" },
        redirectUrl: { type: "string" },
        whatsappNumber: { type: "string" },
        whatsappMessageTemplate: {
          type: "string",
          description:
            "Optional pre-filled WhatsApp message; supports {{name}} and {{estimate}}.",
        },
        tags: { type: "array", items: { type: "string" } },
        design: {
          type: "object",
          properties: {
            mode: { type: "string", enum: ["form", "quote_calculator"] },
            layout: { type: "string", enum: ["centered", "split_hero", "compact"] },
            formLayout: {
              type: "string",
              enum: ["single", "multi_step"],
              description:
                "Use 'multi_step' for step-by-step qualification wizards with progress bar and Next/Back buttons.",
            },
            nextButtonText: {
              type: "string",
              description: "Next step CTA label when formLayout is 'multi_step'.",
            },
            backButtonText: {
              type: "string",
              description: "Previous step button label when formLayout is 'multi_step'.",
            },
            accentColor: { type: "string", description: "Hex color like #10b981 or #0f172a." },
            surfaceTone: { type: "string", enum: ["light", "dark", "warm"] },
            badgeText: { type: "string" },
            heroHighlight: { type: "string" },
            currency: { type: "string", description: "3-letter currency code e.g. IDR, USD, SGD." },
            basePrice: { type: "number" },
            estimateLabel: { type: "string" },
            estimateRangePercent: { type: "number" },
            showBreakdown: { type: "boolean" },
            useCustomCode: {
              type: "boolean",
              description:
                "Set true to render customHtml and customCss alongside the interactive form.",
            },
            customHtml: {
              type: "string",
              description:
                "Safe custom HTML markup (no scripts) for custom lead form layout/branding or styled inputs.",
            },
            customCss: {
              type: "string",
              description: "Scoped CSS styles for the custom HTML form container.",
            },
          },
        },
        addFields: {
          type: "array",
          description:
            "Add new fields (or update existing ones matching id/label) while keeping all other existing fields intact.",
          items: CRM_FORM_FIELD_ITEM_SCHEMA,
        },
        removeFieldIds: {
          type: "array",
          description: "IDs of existing fields to remove.",
          items: { type: "string" },
        },
        fields: {
          type: "array",
          description:
            "Full replacement list of fields (use only when creating a new form or intentionally replacing all fields).",
          items: CRM_FORM_FIELD_ITEM_SCHEMA,
        },
      },
    },
  },
};

export const BROWSER_OPEN_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "browser_open",
    description:
      "Open a public website URL in the Project's live headless browser and return its title, visible text, and numbered interactive elements.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "Public http/https URL to open." },
      },
      required: ["url"],
    },
  },
};

export const BROWSER_READ_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "browser_read",
    description:
      "Read the currently open website in the Project's live headless browser (title, URL, visible text, and numbered interactive elements).",
    parameters: {
      type: "object",
      properties: {},
    },
  },
};

export const BROWSER_ACT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "browser_act",
    description:
      "Interact with the live headless browser: click an elementIndex or selector, type text, press a key, scroll up/down, or navigate back/forward/reload.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["click", "type", "press", "scroll", "back", "forward", "reload"],
        },
        elementIndex: { type: "number", description: "1-based index from Interactive Elements." },
        selector: { type: "string", description: "Optional CSS selector." },
        text: { type: "string", description: "Text to type when action is 'type'." },
        submit: { type: "boolean", description: "Press Enter after typing." },
        key: { type: "string", description: "Key name when action is 'press' (e.g. Enter, Tab)." },
        direction: { type: "string", enum: ["up", "down"] },
      },
      required: ["action"],
    },
  },
};

export const TRANSFER_ROOM_LEAD_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "transfer_room_lead",
    description:
      "Immediately hand off lead responsibility for this room/chat to another participating agent when the user asks you to give way, pass the room, or let that agent lead. After calling this tool, end your reply with EXACTLY NO_REPLY so the new lead responds cleanly without you getting in the way.",
    parameters: {
      type: "object",
      properties: {
        targetAgentName: {
          type: "string",
          description: "Exact or short name of the participant agent taking over (e.g., AIFOS).",
        },
      },
      required: ["targetAgentName"],
      additionalProperties: false,
    },
  },
};

export const PROPOSE_UI_ACTIONS_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "propose_ui_actions",
    description:
      "Propose or execute a sequence of live UI cursor actions on the user's active screen (click, hover, press_key, type, toggle, select, scroll, or navigate to an internal '/' route). Only Delete, Send (external messages/broadcasts), or Pay actions — or plans when Act is paused — require approval before running.",
    parameters: {
      type: "object",
      properties: {
        summary: {
          type: "string",
          description: "Short plain-English summary of what this UI action plan will do (max 240 chars).",
        },
        mode: {
          type: "string",
          enum: ["execute", "inspect"],
          description:
            "Use 'inspect' when navigating or clicking to open another page, agent, or tab so you automatically receive the fresh screen snapshot and continue. Use 'execute' (default) for final edits or actions.",
        },
        destructive: {
          type: "boolean",
          description:
            "Set true ONLY if any step will Delete permanent data, Send an external message/broadcast, or Pay/charge/refund. Leave false for editing fields, removing tag chips/starter prompts, saving drafts, or publishing.",
        },
        steps: {
          type: "array",
          description: "Ordered list of 1 to 25 UI steps.",
          items: {
            type: "object",
            properties: {
              action: {
                type: "string",
                enum: [
                  "click",
                  "type",
                  "toggle",
                  "select",
                  "scroll",
                  "navigate",
                  "hover",
                  "press_key",
                ],
              },
              targetId: {
                type: "string",
                description:
                  "Element ID or data-agent-id from the UI snapshot (not needed for navigate).",
              },
              targetLabel: {
                type: "string",
                description: "Human-readable label of the button, field, toggle, or route.",
              },
              value: {
                type: "string",
                description:
                  "Text to type, option to select, 'true'/'false' for toggle, or 'up'/'down' for scroll.",
              },
              path: {
                type: "string",
                description: "Internal app route starting with '/' when action is 'navigate'.",
              },
              thought: {
                type: "string",
                description: "Brief cursor tooltip explaining why this step is taken.",
              },
              destructive: {
                type: "boolean",
                description:
                  "True ONLY if this step permanently Deletes data, Sends an external message/broadcast, or Pays/charges/refunds.",
              },
            },
            required: ["action", "targetLabel"],
            additionalProperties: false,
          },
        },
      },
      required: ["summary", "steps"],
      additionalProperties: false,
    },
  },
};

export const PROPOSE_SUPPORT_REPORT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "propose_support_report",
    description:
      "Draft a short, structured bug report or feature request card in chat for the user's approval before adding it to their account-wide Support & Feedback living document. Always use this first when a user asks to log a bug, problem, or feature request.",
    parameters: {
      type: "object",
      properties: {
        kind: {
          type: "string",
          enum: ["bug", "request"],
          description:
            "Use 'bug' for broken behavior/glitches/errors, or 'request' for feature requests/improvements.",
        },
        title: {
          type: "string",
          description: "Short, clear title for the bug or feature request (max 140 chars).",
        },
        summary: {
          type: "string",
          description: "Concise plain-English summary of what happened or what is requested.",
        },
        stepsOrContext: {
          type: "string",
          description: "Optional repro steps, expected vs actual behavior, or helpful context.",
        },
        severity: {
          type: "string",
          enum: ["low", "medium", "high"],
          description: "Optional severity for bugs or urgency for requests.",
        },
        pagePath: {
          type: "string",
          description: "Optional page path where the issue occurred (defaults to current screen path).",
        },
        pageTitle: {
          type: "string",
          description: "Optional screen or tab title (defaults to current screen title).",
        },
        screenshotUrl: {
          type: "string",
          description: "Optional screenshot URL if the user attached an image in chat.",
        },
      },
      required: ["kind", "title", "summary"],
      additionalProperties: false,
    },
  },
};

export const CONFIRM_SUPPORT_REPORT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "confirm_pending_support_report",
    description:
      "Append the previously proposed pending Support & Feedback report draft to the user's Support & Feedback document ONLY after the user explicitly approves it in a follow-up chat reply.",
    parameters: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
};

export const LOG_BUILDER_GAP_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "log_builder_gap",
    description:
      "Dev/Platform-Admin only: Log a structured capability gap, missing agent tool, broken UI control, or workflow limitation straight into the internal Builder Gap Inbox so Agy (the external developer agent) can build the fix. Use whenever you hit a genuine tool or UI limitation inside GROWTH AGENT, or during an expert stress-test mission. Never use for normal user errors, missing business data, or unconnected third-party integrations (use request_integration_access for integrations).",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Short, specific title for the missing capability or bug (max 140 chars).",
        },
        module: {
          type: "string",
          enum: [
            "landing_page_studio",
            "strategy_room",
            "social_studio",
            "forms_studio",
            "crm_inbox",
            "automations",
            "meeting_room",
            "agents_studio",
            "back_office",
            "other",
          ],
          description: "Module where the gap occurred.",
        },
        severity: {
          type: "string",
          enum: ["critical", "high", "medium"],
          description:
            "critical = blocks core workflow or silently fails; high = major friction or missing key control; medium = nice-to-have polish or efficiency gap.",
        },
        userGoal: {
          type: "string",
          description: "Plain-English goal the user or tester was trying to accomplish.",
        },
        whatAgentTried: {
          type: "string",
          description:
            "Exact tool, parameter, or UI control you tried and what actually happened (or why no suitable tool exists).",
        },
        missingCapability: {
          type: "string",
          description:
            "Exact tool, parameter, verification signal, or UI control you need Agy to build.",
        },
        suggestedFix: {
          type: "string",
          description: "Optional concise implementation or UX suggestion for Agy.",
        },
        screenPath: {
          type: "string",
          description: "Optional app path where this happened (defaults to current screen).",
        },
        screenTitle: {
          type: "string",
          description: "Optional screen or tab title (defaults to current screen).",
        },
      },
      required: ["title", "severity", "userGoal", "whatAgentTried", "missingCapability"],
      additionalProperties: false,
    },
  },
};

export const LIST_WORKSPACE_CANVAS_TABS_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "list_workspace_canvas_tabs",
    description:
      "Search or list Project Canvas tabs across ALL workspace rooms (including Project Suites, Marketing Campaigns, and hidden internal Marketing rooms) returning each tab's exact itemId, title, kind ('code' | 'doc' | 'web' | 'board'), owning room name, and updatedAt. Use this whenever a user asks to locate or clean up a Canvas tab.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Optional title, room name, or itemId search filter.",
        },
        kind: {
          type: "string",
          enum: ["doc", "code", "web", "board"],
          description: "Optional tab kind filter (e.g. 'code' for HTML drafts).",
        },
        includeArchivedRooms: {
          type: "boolean",
          description: "Set true to also search tabs inside archived rooms.",
        },
      },
      additionalProperties: false,
    },
  },
};

export const PROPOSE_DELETE_CANVAS_TAB_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "propose_delete_canvas_tab",
    description:
      "Stage a 1-click human confirmation card to permanently delete ONE specific Project Canvas tab by exact itemId (from list_workspace_canvas_tabs). Never deletes silently — the user must click Approve Delete on the card. Preserves all Marketing briefs, Landing Page Studio drafts, and other Canvas tabs.",
    parameters: {
      type: "object",
      properties: {
        itemId: {
          type: "string",
          description: "Exact projectCanvasItems ID returned by list_workspace_canvas_tabs.",
        },
        reason: {
          type: "string",
          description:
            "Short plain-English confirmation note explaining which tab will be removed and what stays untouched.",
        },
      },
      required: ["itemId", "reason"],
      additionalProperties: false,
    },
  },
};

export const REQUEST_INTEGRATION_ACCESS_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "request_integration_access",
    description:
      "Stage a 1-click inline integration access card in chat when the user asks for an external integration you lack or that is not yet connected.",
    parameters: {
      type: "object",
      properties: {
        slug: {
          type: "string",
          enum: INTEGRATIONS.filter((i) => i.slug !== "web").map((i) => i.slug),
          description: "The integration slug needed to fulfill the user's request.",
        },
        reason: {
          type: "string",
          description: "Brief explanation of what you want to do with this integration.",
        },
      },
      required: ["slug", "reason"],
      additionalProperties: false,
    },
  },
};

export const STAGE_WORKSPACE_BLUEPRINT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "stage_workspace_blueprint",
    description:
      "Scan a company website and/or business notes to draft a complete Workspace Blueprint card in chat for the Workspace Admin to review and apply.",
    parameters: {
      type: "object",
      properties: {
        websiteUrl: {
          type: "string",
          description: "Optional public https:// company website URL to scan.",
        },
        ownerPrompt: {
          type: "string",
          description: "Business description, services, pricing, or goals from the user.",
        },
        industryOverride: {
          type: "string",
          enum: ["clinic", "academy", "agency", "realestate", "general"],
        },
        customerTypeOverride: {
          type: "string",
          enum: ["b2c", "b2b", "both"],
        },
      },
      additionalProperties: false,
    },
  },
};

export function assembleRoomExtraTools(opts: {
  boardContext: RoomRunBoardContext;
  onboarding?: RoomRunOnboardingContext;
  toolFlags: RoomToolFlags;
  canHandoffToHuman: boolean;
  isChromeCompanion: boolean;
}): ToolDefinition[] {
  const { boardContext, onboarding, toolFlags, canHandoffToHuman, isChromeCompanion } = opts;
  const extraBoardTools: ToolDefinition[] = [LOOKUP_APP_GUIDE_TOOL_DEFINITION];
  if (toolFlags.includeGrowthFrameworkTool) {
    extraBoardTools.push(LOOKUP_GROWTH_FRAMEWORK_TOOL_DEFINITION);
  }
  if (canHandoffToHuman) {
    extraBoardTools.push(HAND_OFF_TO_HUMAN_TOOL);
  }
  if (toolFlags.includeSupportReportTools) {
    extraBoardTools.push(PROPOSE_SUPPORT_REPORT_TOOL, CONFIRM_SUPPORT_REPORT_TOOL);
  }
  if (toolFlags.includeBuilderGapTool) {
    extraBoardTools.push(LOG_BUILDER_GAP_TOOL);
  }
  if (boardContext.facilitatorMode) {
    extraBoardTools.push(SEND_FACILITATOR_BRIEF_TOOL);
  }
  if (!boardContext.isLounge) {
    if (boardContext.actingUserId && boardContext.workspaceId) {
      extraBoardTools.push(REQUEST_INTEGRATION_ACCESS_TOOL);
      if (boardContext.canAct !== false) {
        extraBoardTools.push(MANAGE_COMPANY_VAULT_TOOL);
      }
    }
    if (
      boardContext.isGia &&
      boardContext.actingUserId &&
      boardContext.workspaceId
    ) {
      extraBoardTools.push(
        STAGE_WORKSPACE_BLUEPRINT_TOOL,
        ...WORKSPACE_CUSTOMIZATION_TOOLS,
      );
    }
    extraBoardTools.push(
      TRANSFER_ROOM_LEAD_TOOL,
      BROWSER_OPEN_TOOL,
      BROWSER_READ_TOOL,
      BROWSER_ACT_TOOL,
      LIST_WORKSPACE_AGENTS_TOOL,
      READ_WORKSPACE_AGENT_TOOL,
    );
    if (!isChromeCompanion) {
      extraBoardTools.push(NAVIGATE_WORKSPACE_TOOL);
    }
    if (toolFlags.includeProposeUiActions) {
      extraBoardTools.push(PROPOSE_UI_ACTIONS_TOOL);
    }
    if (toolFlags.includeAgentStudioWriteTools) {
      extraBoardTools.push(
        CREATE_WORKSPACE_AGENT_TOOL,
        UPDATE_WORKSPACE_AGENT_TOOL,
        MANAGE_AGENT_TRIGGER_TOOL,
        MANAGE_AGENT_CHANNEL_TOOL,
        NAVIGATE_AGENT_STUDIO_TOOL,
        CHECK_COMPANY_SETUP_READINESS_TOOL,
        LIST_COMPANY_VAULT_TOOL,
        ASSIGN_AGENT_VAULT_TOOL,
        RUN_AGENT_DRY_RUN_TOOL,
        GET_AGENT_HEALTH_REPORT_TOOL,
        RUN_AGENT_HEALTH_SCAN_TOOL,
        RESOLVE_AGENT_IMPROVEMENT_TOOL,
        SCAN_WORKFORCE_OPPORTUNITIES_TOOL,
      );
    }
    if (boardContext.workspaceId) {
      extraBoardTools.push(
        GENERATE_ARTWORK_TOOL,
        GROWTH_CHECKLIST_READ_TOOL,
        STRATEGY_SNAPSHOT_READ_TOOL,
        STRATEGY_SESSIONS_READ_TOOL,
        BRIEFS_READ_TOOL,
        LIST_WORKSPACE_CANVAS_TABS_TOOL,
        PROPOSE_DELETE_CANVAS_TAB_TOOL,
      );
    }
    if (isChromeCompanion && boardContext.workspaceId) {
      extraBoardTools.push(...CRM_COPILOT_TOOL_DEFINITIONS);
      if (boardContext.canAct !== false) {
        extraBoardTools.push(MANAGE_BOOKING_CALENDAR_TOOL);
      }
    }
    if (
      !isChromeCompanion &&
      boardContext.canAct &&
      boardContext.hasPresentationBoard !== false &&
      !boardContext.buildTargetTab &&
      !boardContext.marketingKind &&
      isBoardAllowedForRoom(boardContext)
    ) {
      extraBoardTools.push(PRESENT_ON_BOARD_TOOL, UPDATE_BOARD_BLOCK_TOOL);
    }
    if (!isChromeCompanion && boardContext.canAct && boardContext.canPushToCenterPane) {
      extraBoardTools.push(PUSH_TO_CENTER_PANE_TOOL);
    }
    if (boardContext.canAct && boardContext.buildTargetTab === "personality") {
      extraBoardTools.push(EDIT_ACTIVE_BUILD_TOOL);
    }
    if (boardContext.canAct && boardContext.buildTargetTab === "crm-forms") {
      extraBoardTools.push(DESIGN_CRM_FORM_TOOL);
    }
    if (boardContext.canAct && boardContext.buildTargetTab === "crm-social") {
      extraBoardTools.push(DESIGN_SOCIAL_POST_TOOL);
    }
    if (boardContext.canAct && boardContext.buildTargetTab === "crm-chatbots") {
      extraBoardTools.push(DESIGN_WEBSITE_CHATBOT_TOOL);
    }
    if (boardContext.canAct && boardContext.buildTargetTab === "crm-links") {
      extraBoardTools.push(DESIGN_WHATSAPP_LINK_TOOL);
    }
    if (toolFlags.includeLandingPageTools) {
      extraBoardTools.push(DESIGN_LANDING_PAGE_TOOL, INSPECT_REFERENCE_WEBSITE_TOOL);
    }
    if (toolFlags.includeDocumentStudioTools) {
      extraBoardTools.push(DESIGN_DOCUMENT_TEMPLATE_TOOL, MANAGE_DOCUMENT_STUDIO_TOOL);
    }
    if (toolFlags.isGrowthHubRoom && boardContext.workspaceId) {
      extraBoardTools.push(...CRM_COPILOT_TOOL_DEFINITIONS);
      if (boardContext.canAct !== false) {
        extraBoardTools.push(MANAGE_BOOKING_CALENDAR_TOOL);
      }
      if (boardContext.canAct) {
        extraBoardTools.push(DESIGN_CRM_AUTOMATION_TOOL);
      }
    }
    if (toolFlags.includeMarketingAuthoringTools) {
      extraBoardTools.push(
        FUNNEL_INSPECT_TOOL,
        FUNNEL_LAUNCH_CAMPAIGN_TOOL,
        FUNNEL_UPDATE_MASTER_BRIEF_TOOL,
        FUNNEL_UPDATE_CARD_TOOL,
        FUNNEL_ADD_CARD_TOOL,
        FUNNEL_REMOVE_CARD_TOOL,
        FUNNEL_LINK_ASSET_TOOL,
        FUNNEL_AUTO_WIRE_TOOL,
        MARKETING_CREATE_CAMPAIGN_TOOL,
        MARKETING_UPDATE_CAMPAIGN_PLAN_TOOL,
        SAVE_CAMPAIGN_DELIVERABLE_TOOL,
        MARKETING_SAVE_DOC_TOOL,
        SAVE_FOUNDATION_CARD_TOOL,
        CREATE_STRATEGY_CANVAS_TOOL,
        UPDATE_STRATEGY_SESSION_TOOL,
        SAVE_SESSION_CARD_TOOL,
        CREATE_BRIEF_CANVAS_TOOL,
        UPDATE_BRIEF_METADATA_TOOL,
        SAVE_BRIEF_CARD_TOOL,
      );
    }
    if (toolFlags.isGrowthHubRoom && boardContext.workspaceId) {
      extraBoardTools.push(GROWTH_CHECKLIST_UPDATE_TOOL);
    }
    const proposalTools = ASSISTANT_TOOL_DEFINITIONS.filter((t) => {
      const toolName = t.function.name;
      if (
        toolName === ASSISTANT_TOOL_NAMES.rememberUserPreference ||
        toolName === ASSISTANT_TOOL_NAMES.pushToCenterPane ||
        toolName === ASSISTANT_TOOL_NAMES.editActiveBuild ||
        toolName === ASSISTANT_TOOL_NAMES.proposeAgent ||
        toolName === ASSISTANT_TOOL_NAMES.proposeAgentUpdate ||
        toolName === ASSISTANT_TOOL_NAMES.proposeAgentSkill
      ) {
        return false;
      }
      return true;
    });
    extraBoardTools.push(...proposalTools);
    if (onboarding?.active) {
      extraBoardTools.push(UPDATE_ONBOARDING_DRAFT_TOOL);
    }
  }
  return extraBoardTools;
}
