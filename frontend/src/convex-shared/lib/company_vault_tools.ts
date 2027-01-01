import type { ToolDefinition } from "./gateway";

export const MANAGE_COMPANY_VAULT_TOOL_NAME = "manage_company_vault";

export const MANAGE_COMPANY_VAULT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: MANAGE_COMPANY_VAULT_TOOL_NAME,
    description:
      "Inspect and update the workspace Company Vault: list Rules, Guides & Playbooks (SOPs), Brand Voice, Document Templates, manual Documents, and active Company Memory; add, edit, or toggle Company Rules (Editor/Admin/Owner); add or edit Guides & Playbooks (Editor/Admin/Owner); save Brand Voice tone and guidelines without overwriting Brand Kit details (Editor/Admin/Owner); add, edit, or seed starter Document Templates (Editor/Admin/Owner); add or edit manual Company Vault Documents (add_doc, update_doc — Admin/Owner only; synced Active Knowledge mirrors are read-only); and add Company Memory (add_memory — Admin/Owner only, secret-guarded). Permanent deletes stay human-only.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: [
            "list_summary",
            "add_rule",
            "update_rule",
            "toggle_rule",
            "add_sop",
            "update_sop",
            "save_brand_voice",
            "add_template",
            "update_template",
            "seed_starter_templates",
            "add_doc",
            "update_doc",
            "add_memory",
          ],
          description:
            "Which Company Vault action to execute. Admin/Owner only: add_doc, update_doc, add_memory. Permanent deletes stay human-only.",
        },
        ruleId: {
          type: "string",
          description: "Exact companyRules ID for update_rule or toggle_rule.",
        },
        sopId: {
          type: "string",
          description: "Exact sops ID for update_sop.",
        },
        docId: {
          type: "string",
          description: "Exact manual knowledgeDocs ID for update_doc.",
        },
        templateId: {
          type: "string",
          description: "Exact companyDocTemplates ID for update_template.",
        },
        title: {
          type: "string",
          description: "Title for add_rule/update_rule, add_sop/update_sop, or add_doc/update_doc.",
        },
        text: {
          type: "string",
          description:
            "Rule wording for add_rule/update_rule (max 1000 chars), or Company Memory note for add_memory (max 500 chars).",
        },
        enabled: {
          type: "boolean",
          description:
            "For add_rule/update_rule/toggle_rule: enabled state. When omitted on toggle_rule, flips the current state.",
        },
        body: {
          type: "string",
          description: "Full procedure body for add_sop/update_sop, or full document content for add_doc/update_doc.",
        },
        department: {
          type: "string",
          description:
            "Optional department label for Guides & Playbooks, Documents, or Company Memory (pass '' to clear on update).",
        },
        status: {
          type: "string",
          enum: ["draft", "active"],
          description: "Guide / Playbook status for add_sop (default 'draft') or update_sop.",
        },
        visibility: {
          type: "string",
          enum: ["internal", "external"],
          description:
            "Audience visibility for Guides & Playbooks or Documents: 'internal' (team only, default) or 'external' (client-safe).",
        },
        brandVoiceTone: {
          type: "string",
          enum: ["friendly", "professional", "casual", "executive"],
          description: "Default Brand Voice tone for save_brand_voice (omitted preserves current tone).",
        },
        brandVoiceNotes: {
          type: "string",
          description: "Brand Voice writing guidelines for save_brand_voice (max 1500 chars; omitted preserves current notes).",
        },
        summary: {
          type: "string",
          description: "Optional short summary for add_doc or update_doc (max 320 chars; auto-generated if omitted on add_doc).",
        },
        accessScope: {
          type: "string",
          enum: ["org", "team", "restricted", "private"],
          description:
            "Who can see a manual Document (add_doc/update_doc) or Company Memory (add_memory): 'org' (Everyone on Team, default), 'team' (Department / Room), 'restricted' (Admins & Owners Only), or 'private'.",
        },
        kind: {
          type: "string",
          enum: ["quotation", "invoice", "letter", "proposal"],
          description: "Document template kind for add_template or update_template.",
        },
        name: {
          type: "string",
          description: "Template name for add_template or update_template (max 100 chars).",
        },
        prefix: {
          type: "string",
          description: "Document number prefix for add_template or update_template (e.g. 'QT', 'INV', max 8 chars).",
        },
        currency: {
          type: "string",
          description: "3-8 char currency code for add_template or update_template (default 'IDR' on add_template).",
        },
        taxRate: {
          type: "number",
          description: "Tax percentage (0-100) for add_template or update_template.",
        },
        validityDays: {
          type: "number",
          description: "Validity window in days (1-365) for add_template or update_template.",
        },
        headerTitle: {
          type: "string",
          description: "Document header heading for add_template or update_template (max 100 chars).",
        },
        introText: {
          type: "string",
          description: "Opening paragraph for add_template or update_template (max 1200 chars).",
        },
        termsText: {
          type: "string",
          description: "Terms and conditions for add_template or update_template (max 2000 chars).",
        },
        footerNote: {
          type: "string",
          description: "Footer note for add_template or update_template (max 400 chars).",
        },
        coverMessageTemplate: {
          type: "string",
          description:
            "WhatsApp/email cover message template for add_template or update_template (supports {{customerName}}, {{docNumber}}, {{total}}, {{validUntil}}; max 1500 chars).",
        },
        isDefault: {
          type: "boolean",
          description:
            "Whether this template is the default for its kind on add_template or update_template.",
        },
        memoryKind: {
          type: "string",
          enum: [
            "decision",
            "client_fact",
            "preference",
            "constraint",
            "procedure",
            "open_question",
          ],
          description: "Optional Company Memory category for add_memory.",
        },
        rationale: {
          type: "string",
          description: "Optional reasoning/context behind a Company Memory for add_memory (max 600 chars).",
        },
      },
      required: ["action"],
    },
  },
};
