import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import type { CrmFormFieldType } from "@/convex/lib/crm_form_calc.ts";
import {
  trackingStateToMutationArg,
  type LeadFormDraftState,
} from "../form-studio-types.ts";

export type FormStudioView = "hub" | "builder" | "analytics";
export type FormInspectorTab =
  | "content"
  | "design"
  | "routing"
  | "tracking"
  | "embed";
export type FormViewport = "desktop" | "tablet" | "mobile";

/** Calm, flat clickable row/card styling aligned with Strategy Room, Briefs, Campaigns & Links. */
export const CLICKABLE_CARD_CLASSES =
  "cursor-pointer rounded-xl border border-border/70 bg-card transition-colors hover:border-border hover:bg-foreground/[0.03] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** Standard Calm Left Blue-Strip Pill tab styling for horizontal menus. */
export const CALM_PILL_TAB_BASE =
  "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs transition-colors";
export const CALM_PILL_TAB_ACTIVE =
  "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]";
export const CALM_PILL_TAB_INACTIVE =
  "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground";

export const INSPECTOR_TAB_LABELS: Record<FormInspectorTab, string> = {
  content: "Questions",
  design: "Style",
  routing: "Where Leads Go",
  tracking: "Ad Tracking",
  embed: "Share & Embed",
};

export const FORM_QUICK_STARTER_IDS = [
  "multi-step-qualification",
  "instant-quote-calculator",
  "whatsapp-consultation",
  "event-webinar-registration",
] as const;

export const FORM_QUICK_STARTER_LABELS: Record<string, string> = {
  "multi-step-qualification": "Multi-Step Qualification",
  "instant-quote-calculator": "Instant Quote",
  "whatsapp-consultation": "WhatsApp Consultation",
  "event-webinar-registration": "Event Registration",
};

export function renameOptionPriceKey(
  optionPrices: Record<string, number> | undefined,
  oldLabel: string,
  newLabel: string,
): Record<string, number> | undefined {
  if (!optionPrices || oldLabel === newLabel) return optionPrices;
  const oldKey = oldLabel;
  if (!(oldKey in optionPrices)) return optionPrices;
  const next: Record<string, number> = {};
  for (const [k, v] of Object.entries(optionPrices)) {
    if (k === oldKey) {
      if (newLabel.trim().length > 0) {
        next[newLabel] = v;
      }
    } else {
      next[k] = v;
    }
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

export function removeOptionPriceKey(
  optionPrices: Record<string, number> | undefined,
  label: string,
): Record<string, number> | undefined {
  if (!optionPrices || !(label in optionPrices)) return optionPrices;
  const next = { ...optionPrices };
  delete next[label];
  return Object.keys(next).length > 0 ? next : undefined;
}

export type LeadFormListItem = FunctionReturnType<
  typeof api.crm_intake.listLeadForms
>[number];

export type PipelineItem = Doc<"crmPipelines">;

export type WhatsappChannelItem = FunctionReturnType<
  typeof api.channels.listWorkspaceChannels
>["channels"][number];

export type AvailableFormAgent = {
  userId: Id<"users">;
  name: string;
  phone: string;
};

export type PreviewConsentState = {
  serviceAccepted: boolean;
  marketingAccepted: boolean;
  crossBorderAccepted: boolean;
};

export const FIELD_TYPE_OPTIONS: { value: CrmFormFieldType; label: string }[] = [
  { value: "text", label: "Short text" },
  { value: "phone", label: "Phone / WhatsApp" },
  { value: "email", label: "Email" },
  { value: "textarea", label: "Long text" },
  { value: "select", label: "Dropdown" },
  { value: "radio", label: "Single choice (Radio)" },
  { value: "checkbox", label: "Multiple choice (Checkboxes)" },
  { value: "number", label: "Number" },
  { value: "slider", label: "Range slider" },
  { value: "date", label: "Date" },
  { value: "datetime", label: "Date & Time" },
  { value: "url", label: "Website URL" },
  { value: "file", label: "File attachment" },
];

export const ACCENT_SWATCHES = [
  "#10b981",
  "#2563eb",
  "#0d9488",
  "#f59e0b",
  "#ef4444",
  "#0f172a",
];

export const CANVAS_ACCENT_SWATCHES = [
  "#2563eb",
  "#16a34a",
  "#0d9488",
  "#0ea5e9",
  "#f59e0b",
  "#ec4899",
];

export function sanitizePhoneOptional(raw: string): string | undefined {
  const digits = raw.replace(/\D/g, "");
  return digits.length > 0 ? digits : undefined;
}

export function buildUpsertLeadFormArgs({
  workspaceId,
  draft,
  pipelineId,
  stageId,
  nextStatus,
}: {
  workspaceId: Id<"workspaces">;
  draft: LeadFormDraftState;
  pipelineId: Id<"crmPipelines">;
  stageId: string;
  nextStatus: "active" | "paused";
}) {
  return {
    workspaceId,
    formId: draft.formId,
    name: draft.name,
    slug: draft.slug,
    title: draft.title.trim() || undefined,
    description: draft.description.trim() || undefined,
    status: nextStatus,
    pipelineId,
    stageId,
    fields: draft.fields.map((f) => ({
      id: f.id,
      label: f.label,
      type: f.type,
      required: f.required,
      ...(f.startNewStep ? { startNewStep: true } : {}),
      placeholder: f.placeholder?.trim() || undefined,
      options:
        f.type === "select" || f.type === "radio" || f.type === "checkbox"
          ? f.options
          : undefined,
      mapTo: f.mapTo ?? "none",
      ...(f.helpText?.trim() ? { helpText: f.helpText.trim() } : {}),
      ...(f.defaultValue !== undefined ? { defaultValue: f.defaultValue } : {}),
      ...(f.min !== undefined ? { min: f.min } : {}),
      ...(f.max !== undefined ? { max: f.max } : {}),
      ...(f.step !== undefined ? { step: f.step } : {}),
      ...(f.unitLabel?.trim() ? { unitLabel: f.unitLabel.trim() } : {}),
      ...(f.pricingMode ? { pricingMode: f.pricingMode } : {}),
      ...(f.unitPrice !== undefined ? { unitPrice: f.unitPrice } : {}),
      ...(f.optionPrices && Object.keys(f.optionPrices).length > 0
        ? { optionPrices: f.optionPrices }
        : {}),
    })),
    design: draft.design,
    submitButtonText: draft.submitButtonText.trim() || undefined,
    afterSubmitAction: draft.afterSubmitAction,
    successMessage: draft.successMessage.trim() || undefined,
    redirectUrl:
      draft.afterSubmitAction === "redirect"
        ? draft.redirectUrl.trim() || undefined
        : undefined,
    whatsappChannelId: draft.whatsappChannelId,
    whatsappNumber:
      draft.afterSubmitAction === "whatsapp"
        ? sanitizePhoneOptional(draft.whatsappNumber)
        : undefined,
    whatsappMessageTemplate:
      draft.afterSubmitAction === "whatsapp"
        ? draft.whatsappMessageTemplate.trim() || undefined
        : undefined,
    assigneeMode: draft.assigneeMode,
    rotationMode: draft.rotationMode,
    operators: draft.operators.map((op) => ({
      id: op.id,
      ...(op.userId ? { userId: op.userId } : {}),
      name: op.name,
      phone: op.phone,
      active: op.active,
      weight: op.weight ?? 1,
    })),
    notifyAgentWhatsapp: draft.notifyAgentWhatsapp,
    tracking: trackingStateToMutationArg(draft.tracking),
    embedMode: draft.embedMode,
    embedAutoResize: draft.embedAutoResize,
    unbundledConsent: draft.unbundledConsent,
  };
}
