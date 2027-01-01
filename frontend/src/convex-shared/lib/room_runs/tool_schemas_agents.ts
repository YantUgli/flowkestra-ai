import type { ToolDefinition } from "../gateway";

export const LIST_WORKSPACE_AGENTS_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "list_workspace_agents",
    description:
      "List all AI agents in this workspace with their IDs, names, descriptions, roles, models, skills, and integration slugs.",
    parameters: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
};

export const READ_WORKSPACE_AGENT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "read_workspace_agent",
    description:
      "Read full configuration for one agent in this workspace (name, description, instructions, personality, guardrails, skills, triggers, channels, assigned Company Vault docs/guides/templates, linked Website Chatbots, starterPrompts, model, integration slugs, and active company rule titles).",
    parameters: {
      type: "object",
      properties: {
        agentId: {
          type: "string",
          description: "The Convex ID of the workspace agent to inspect.",
        },
      },
      required: ["agentId"],
      additionalProperties: false,
    },
  },
};

export const CREATE_WORKSPACE_AGENT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "create_workspace_agent",
    description:
      "Create and SAVE a brand-new specialist AI teammate in this workspace with full configuration (Name, Description, Instructions, Personality/Tone, Connected Apps, Skills, Guardrails, Triggers, Channels, and Starter Prompts), automatically open their Agent Studio in the center screen, and return a plain-English summary of activated Channels, Triggers, Tools, and Rules.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Clear role or friendly name (1-60 chars)." },
        roleTitle: {
          type: "string",
          description: "Short plain-English job title (e.g. 'Customer Activation Specialist').",
        },
        description: {
          type: "string",
          description: "One-sentence plain-English Role summary describing what this employee owns.",
        },
        outcome: {
          type: "string",
          description:
            "Measurable Outcome target with a number (e.g. 'Onboarding completed within 7 days for 80% of new accounts').",
        },
        handoffOwner: {
          type: "string",
          description: "Who receives escalations (e.g. 'Head of Operations' or 'Workspace Owner').",
        },
        canDoAlone: {
          type: "array",
          items: { type: "string" },
          description: "Plain-English list of decisions this employee can make alone.",
        },
        escalateWhen: {
          type: "array",
          items: { type: "string" },
          description:
            "Plain-English list of situations that hand off to a human (carrying full chat history & steps taken).",
        },
        instructions: {
          type: "string",
          description: "Full operating brief (Role, Workflow, Escalation rules) tailored to the company.",
        },
        whatWhenSummary: {
          type: "string",
          description:
            "User's plain-language goal and timing ('What do you want them to do and when?'). Used to auto-select Channels and Triggers.",
        },
        extraRules: {
          type: "string",
          description: "Optional extra agent-specific restriction beyond inherited Company Rules.",
        },
        integrations: {
          type: "array",
          description:
            "Integration slugs needed using hyphenated IDs (e.g. 'web', 'gmail', 'google-calendar', 'microsoft-teams'). Do not pass 'whatsapp' here — WhatsApp is activated via channel settings when autoActivateChannels is true.",
          items: { type: "string" },
        },
        managerUserId: {
          type: "string",
          description:
            "Optional workspace member userId who manages this agent (defaults to workspace owner).",
        },
        enabled: {
          type: "boolean",
          description:
            "Defaults to false (Paused) so the owner can test in Try [Agent] before flipping Active.",
        },
        starterPrompts: {
          type: "array",
          items: { type: "string" },
        },
        tags: {
          type: "array",
          items: { type: "string" },
        },
        traits: {
          type: "object",
          properties: {
            formality: { type: "number" },
            assertiveness: { type: "number" },
            empathy: { type: "number" },
            cadenceTags: { type: "array", items: { type: "string" } },
          },
        },
        skills: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              description: { type: "string" },
              instructions: { type: "string" },
            },
            required: ["name", "description"],
          },
        },
        guardrails: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              rule: { type: "string" },
            },
            required: ["name", "rule"],
          },
        },
        recommendedTrigger: {
          type: "object",
          description: "Optional background schedule or event trigger to activate automatically.",
          properties: {
            enabled: { type: "boolean" },
            kind: { type: "string", enum: ["scheduled", "webhook", "app"] },
            slug: { type: "string" },
            name: { type: "string" },
            summary: { type: "string" },
            schedulePreset: {
              type: "string",
              enum: ["weekdays-9", "mondays-9", "biweekly-fri", "monthly-1", "hourly", "every-15"],
            },
            eventType: { type: "string" },
            message: { type: "string" },
          },
        },
        autoActivateChannels: {
          type: "boolean",
          description:
            "Defaults to true: automatically enable matching workspace channels (e.g. WhatsApp) when implied by the role.",
        },
        assignedDocIds: {
          type: "array",
          items: { type: "string" },
          description:
            "Optional list of Company Vault document IDs (from list_company_vault) to assign to this agent. Omit to inherit All Company Vault.",
        },
        assignedSopIds: {
          type: "array",
          items: { type: "string" },
          description:
            "Optional list of Guides & Playbooks (SOP) IDs (from list_company_vault) to assign to this agent. Omit to inherit All Company Vault.",
        },
        assignedTemplateIds: {
          type: "array",
          items: { type: "string" },
          description:
            "Optional list of Document Template IDs (from list_company_vault) to assign to this agent. Omit to inherit All Company Vault.",
        },
      },
      required: ["name", "description", "instructions", "whatWhenSummary"],
    },
  },
};

export const UPDATE_WORKSPACE_AGENT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "update_workspace_agent",
    description:
      "Update and SAVE any part of an agent's Job Description or Agent Setup (Name, Role Title, Mission/Description, Assigned Duties/Tasks, Can Decide Alone, Escalate When, Role & Brief / Instructions, Tone & Personality, Connected Apps/Integrations, Skills, Guardrails, Starter Prompts, Tags, Model, or Daily Limits). Omit agentId to update the currently open agent.",
    parameters: {
      type: "object",
      properties: {
        agentId: {
          type: "string",
          description: "Optional agent ID (defaults to currently open agent).",
        },
        name: { type: "string" },
        roleTitle: {
          type: "string",
          description: "Short plain-English job title (e.g. 'Customer Growth Specialist').",
        },
        outcome: {
          type: "string",
          description: "Measurable Outcome target with a number (max 300 chars).",
        },
        handoffOwner: {
          type: "string",
          description: "Who receives escalations (max 100 chars).",
        },
        managerUserId: {
          type: ["string", "null"],
          description:
            "Workspace member userId who manages this agent, or null to reset to the workspace owner.",
        },
        description: { type: "string" },
        upsertDuty: {
          type: "object",
          description:
            "Add or update one Duty Card (a distinct job this teammate owns, with its own trigger, channels, steps, and done criteria).",
          properties: {
            id: { type: "string" },
            title: { type: "string" },
            summary: { type: "string" },
            triggerLabel: { type: "string" },
            channels: { type: "array", items: { type: "string" } },
            steps: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  text: { type: "string" },
                },
                required: ["title"],
              },
            },
            doneCriteria: { type: "string" },
            enabled: { type: "boolean" },
          },
          required: ["title"],
        },
        removeDutyId: {
          type: "string",
          description: "Optional ID of a Duty Card to remove.",
        },
        canDoAlone: {
          type: "array",
          items: { type: "string" },
          description: "Plain-English list of decisions this teammate can make without asking.",
        },
        escalateWhen: {
          type: "array",
          items: { type: "string" },
          description: "Plain-English list of situations where this teammate hands off to a human.",
        },
        instructions: {
          type: "string",
          description: "Full replacement for Role & Brief instructions.",
        },
        appendInstructions: {
          type: "string",
          description: "Add a new section/paragraph to existing instructions.",
        },
        starterPrompts: { type: "array", items: { type: "string" } },
        tags: { type: "array", items: { type: "string" } },
        model: { type: "string", enum: ["lite", "pro"] },
        useWorkspaceDefaults: { type: "boolean" },
        enabled: { type: "boolean" },
        traits: {
          type: "object",
          properties: {
            formality: { type: "number" },
            assertiveness: { type: "number" },
            empathy: { type: "number" },
            cadenceTags: { type: "array", items: { type: "string" } },
            memory: { type: "string" },
            knowledgeBoundaries: { type: "string" },
          },
        },
        integrations: {
          type: "array",
          description:
            "Full replacement list of hyphenated app integration slugs (e.g. 'web', 'gmail', 'google-calendar', 'microsoft-teams'). Do not pass 'whatsapp' — manage WhatsApp via manage_agent_channel.",
          items: { type: "string" },
        },
        addIntegrations: {
          type: "array",
          description:
            "Hyphenated app integration slugs to add (e.g. 'gmail', 'google-calendar', 'microsoft-teams'). Do not pass 'whatsapp'.",
          items: { type: "string" },
        },
        removeIntegrations: {
          type: "array",
          description: "Hyphenated app integration slugs to remove (e.g. 'google-calendar').",
          items: { type: "string" },
        },
        upsertSkill: {
          type: "object",
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            description: { type: "string" },
            instructions: { type: "string" },
            enabled: { type: "boolean" },
          },
          required: ["name", "description"],
        },
        upsertGuardrail: {
          type: "object",
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            rule: { type: "string" },
            enabled: { type: "boolean" },
          },
          required: ["name", "rule"],
        },
      },
    },
  },
};

export const MANAGE_AGENT_TRIGGER_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "manage_agent_trigger",
    description:
      "Create, toggle ON/OFF, or update an agent's Triggers (scheduled runs, webhooks, or app events). Never delete triggers without user confirmation in the UI.",
    parameters: {
      type: "object",
      properties: {
        agentId: {
          type: "string",
          description: "Optional agent ID (defaults to currently open agent).",
        },
        action: { type: "string", enum: ["create", "toggle", "update"] },
        triggerId: { type: "string", description: "Required for 'toggle' or 'update'." },
        kind: { type: "string", enum: ["scheduled", "webhook", "app"] },
        slug: { type: "string" },
        name: { type: "string" },
        summary: { type: "string" },
        schedulePreset: {
          type: "string",
          enum: ["weekdays-9", "mondays-9", "biweekly-fri", "monthly-1", "hourly", "every-15"],
        },
        eventType: { type: "string" },
        message: { type: "string" },
        enabled: { type: "boolean" },
        safetyMode: { type: "string", enum: ["approval", "auto"] },
      },
      required: ["action"],
    },
  },
};

export const MANAGE_AGENT_CHANNEL_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "manage_agent_channel",
    description:
      "List workspace channels for an agent, activate/deactivate WhatsApp channel routing ('set_access'), or update active hours and daily message caps ('set_override').",
    parameters: {
      type: "object",
      properties: {
        agentId: {
          type: "string",
          description: "Optional agent ID (defaults to currently open agent).",
        },
        action: { type: "string", enum: ["list", "set_access", "set_override"] },
        channelId: { type: "string" },
        allowed: { type: "boolean" },
        scheduleEnabled: { type: "boolean" },
        activeDays: { type: "array", items: { type: "number" } },
        startHour: { type: "number" },
        endHour: { type: "number" },
        dailyLimitEnabled: { type: "boolean" },
        dailyLimitCount: { type: "number" },
      },
      required: ["action"],
    },
  },
};

export const NAVIGATE_AGENT_STUDIO_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "navigate_agent_studio",
    description:
      "Open a specific Agent Studio page and tab in the user's middle workspace so they can see your setup live.",
    parameters: {
      type: "object",
      properties: {
        agentId: { type: "string", description: "Agent ID (defaults to currently open agent)." },
        section: {
          type: "string",
          enum: [
            "instructions",
            "triggers",
            "skills",
            "access",
            "guardrails",
            "analytics",
            "auto-improve",
            "more",
          ],
        },
        label: { type: "string" },
      },
      required: ["section"],
    },
  },
};

export const CHECK_COMPANY_SETUP_READINESS_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "check_company_setup_readiness",
    description:
      "Check what is already configured vs. still missing in this workspace (Company Profile, Brand Voice, WhatsApp lines, connected apps, Company Vault docs/guides/rules/templates, Website Chatbots, and active/paused specialist agents).",
    parameters: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
};

export const LIST_COMPANY_VAULT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "list_company_vault",
    description:
      "List Company Vault documents, Guides & Playbooks (SOPs), Document Templates, and Website Chatbots with their IDs so you can attach role-relevant items when hiring or updating an agent.",
    parameters: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
};

export const ASSIGN_AGENT_VAULT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "assign_agent_vault",
    description:
      "Assign specific Company Vault documents, Guides & Playbooks, Document Templates, or Website Chatbots to an agent (or pass resetAll: true to inherit All Company Vault). Omit agentId to update the currently open agent.",
    parameters: {
      type: "object",
      properties: {
        agentId: {
          type: "string",
          description: "Optional agent ID (defaults to currently open agent).",
        },
        resetAll: {
          type: "boolean",
          description:
            "When true, resets docs, guides, and templates back to Inherit All Company Vault.",
        },
        assignedDocIds: {
          type: "array",
          items: { type: "string" },
          description: "Company Vault document IDs from list_company_vault.",
        },
        assignedSopIds: {
          type: "array",
          items: { type: "string" },
          description: "Guide / Playbook (SOP) IDs from list_company_vault.",
        },
        assignedTemplateIds: {
          type: "array",
          items: { type: "string" },
          description: "Document Template IDs from list_company_vault.",
        },
        linkChatbotIds: {
          type: "array",
          items: { type: "string" },
          description: "Website Chatbot IDs from list_company_vault to link to this agent.",
        },
        unlinkChatbotIds: {
          type: "array",
          items: { type: "string" },
          description: "Website Chatbot IDs from list_company_vault to unlink from this agent.",
        },
      },
    },
  },
};

export const RUN_AGENT_DRY_RUN_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "run_agent_dry_run",
    description:
      "Run 1 to 3 realistic test scenarios against a workspace specialist agent (works while Paused) to verify answer quality and safety boundaries before flipping it Active, optionally saving them as baseline Accuracy Checks (defaults to true).",
    parameters: {
      type: "object",
      properties: {
        agentId: {
          type: "string",
          description: "Optional agent ID (defaults to currently open agent).",
        },
        scenarios: {
          type: "array",
          description: "1 to 3 realistic customer or team test questions with expected keywords.",
          items: {
            type: "object",
            properties: {
              question: { type: "string", description: "Realistic test question to ask the agent." },
              expectedKeywords: {
                type: "array",
                items: { type: "string" },
                description:
                  "Key words or facts expected in a good answer (or empty when shouldAbstain is true).",
              },
              shouldAbstain: {
                type: "boolean",
                description:
                  "Set true when testing a boundary where the agent should decline or escalate to a human.",
              },
            },
            required: ["question", "expectedKeywords"],
          },
        },
        saveAsChecks: {
          type: "boolean",
          description:
            "Defaults to true: save these scenarios as baseline Accuracy Checks for the agent.",
        },
      },
      required: ["scenarios"],
    },
  },
};

export const GET_AGENT_HEALTH_REPORT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "get_agent_health_report",
    description:
      "Read live health metrics across your AI team (or one specific agent): runs today vs. daily limit, 14-day run totals, Accuracy Checks pass/fail rates, failing questions, recent blocked actions, pending Quality & Auto-Improve fixes, and auto-applied fixes from the last 7 days.",
    parameters: {
      type: "object",
      properties: {
        agentId: {
          type: "string",
          description:
            "Optional agent ID to inspect a single specialist. Omit to inspect the whole AI team.",
        },
      },
      additionalProperties: false,
    },
  },
};

export const RUN_AGENT_HEALTH_SCAN_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "run_agent_health_scan",
    description:
      "Run a live Quality & Auto-Improve health scan on a specific workspace agent to diagnose recent issues or failing Accuracy Checks and draft pending improvement fixes for review.",
    parameters: {
      type: "object",
      properties: {
        agentId: {
          type: "string",
          description: "Required agent ID of the workspace agent to scan.",
        },
      },
      required: ["agentId"],
      additionalProperties: false,
    },
  },
};

export const RESOLVE_AGENT_IMPROVEMENT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "resolve_agent_improvement",
    description:
      "Approve, dismiss, or revert a specific Quality & Auto-Improve fix for an agent. ONLY call after the user explicitly asks to approve, dismiss, or undo a specific fix.",
    parameters: {
      type: "object",
      properties: {
        improvementId: {
          type: "string",
          description: "Required ID of the agent improvement suggestion to resolve.",
        },
        action: {
          type: "string",
          enum: ["approve", "dismiss", "revert"],
          description:
            "Action to take: 'approve' applies a pending fix, 'dismiss' rejects a pending fix, or 'revert' undoes an already-approved fix.",
        },
      },
      required: ["improvementId", "action"],
      additionalProperties: false,
    },
  },
};

export const SCAN_WORKFORCE_OPPORTUNITIES_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "scan_workforce_opportunities",
    description:
      "Refresh and read GIA's Briefing workforce recommendations (missing roles to hire, idle or paused specialists, pending fixes, and team workload gaps) backed by live workspace data.",
    parameters: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
};
