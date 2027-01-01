import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import { DEFAULT_UU_PDP_CONSENT } from "@/convex/lib/pdp_compliance.ts";
import {
  normalizeHexColor,
  type CrmFormDesignSpec,
  type CrmFormFieldMapTo,
  type CrmFormFieldSpec,
  type CrmFormFieldType,
  type CrmFormPatchPayload,
  type CrmFormPricingMode,
} from "@/convex/lib/crm_form_calc.ts";

export type IntakeStatus = "active" | "paused";
export type AfterSubmitAction = "message" | "redirect" | "whatsapp";

export type EditableTrackingState = {
  enabled: boolean;
  triggerEvent: string;
  gtmContainerIds: string[];
  metaPixelIds: string[];
  metaAccessToken: string;
  hasMetaAccessToken: boolean;
  testEventCode: string;
  tiktokPixelIds: string[];
  openMetaEvents: string[];
  openGtmEnabled: boolean;
  openTiktokEvents: string[];
  convertMetaEvents: string[];
  convertGtmEnabled: boolean;
  convertTiktokEvents: string[];
};

export function createDefaultTrackingState(): EditableTrackingState {
  return {
    enabled: false,
    triggerEvent: "Lead",
    gtmContainerIds: [],
    metaPixelIds: [],
    metaAccessToken: "",
    hasMetaAccessToken: false,
    testEventCode: "",
    tiktokPixelIds: [],
    openMetaEvents: ["PageView"],
    openGtmEnabled: true,
    openTiktokEvents: [],
    convertMetaEvents: ["Lead"],
    convertGtmEnabled: true,
    convertTiktokEvents: ["SubmitForm"],
  };
}

export function trackingStateToMutationArg(t: EditableTrackingState) {
  return {
    enabled: t.enabled,
    triggerEvent: t.convertMetaEvents[0] || t.triggerEvent || "Lead",
    ...(t.gtmContainerIds[0] ? { gtmContainerId: t.gtmContainerIds[0] } : {}),
    gtmContainerIds: t.gtmContainerIds,
    ...(t.metaPixelIds[0] ? { metaPixelId: t.metaPixelIds[0] } : {}),
    metaPixelIds: t.metaPixelIds,
    tiktokPixelIds: t.tiktokPixelIds,
    openMetaEvents: t.openMetaEvents,
    openGtmEnabled: t.openGtmEnabled,
    openTiktokEvents: t.openTiktokEvents,
    convertMetaEvents: t.convertMetaEvents,
    convertGtmEnabled: t.convertGtmEnabled,
    convertTiktokEvents: t.convertTiktokEvents,
    ...(t.metaAccessToken.trim() ? { metaAccessToken: t.metaAccessToken.trim() } : {}),
    ...(t.testEventCode.trim() ? { testEventCode: t.testEventCode.trim() } : {}),
  };
}

export type FormOperatorDraft = {
  id: string;
  userId?: Id<"users">;
  name: string;
  phone: string;
  active: boolean;
  weight?: number;
};

export type LeadFormDraftState = {
  formId?: Id<"crmLeadForms">;
  name: string;
  title: string;
  description: string;
  slug: string;
  status: IntakeStatus;
  pipelineId: string;
  stageId: string;
  fields: CrmFormFieldSpec[];
  design: CrmFormDesignSpec;
  submitButtonText: string;
  afterSubmitAction: AfterSubmitAction;
  successMessage: string;
  redirectUrl: string;
  whatsappChannelId?: Id<"whatsappChannels">;
  whatsappNumber: string;
  whatsappMessageTemplate: string;
  assigneeMode: "none" | "rotator";
  rotationMode: "round_robin" | "random";
  operators: FormOperatorDraft[];
  notifyAgentWhatsapp: boolean;
  tracking: EditableTrackingState;
  embedMode: "form_only" | "full_page";
  embedAutoResize: boolean;
  unbundledConsent: {
    enabled: boolean;
    requireServiceConsent: boolean;
    serviceConsentLabel: string;
    marketingConsentEnabled: boolean;
    marketingConsentLabel: string;
    crossBorderConsentEnabled: boolean;
    crossBorderConsentLabel: string;
  };
};

export function computeFormSteps(
  fields: CrmFormFieldSpec[],
  formLayout?: "single" | "multi_step",
): CrmFormFieldSpec[][] {
  if (formLayout !== "multi_step" || fields.length <= 1) {
    return [fields];
  }
  const hasExplicitBreak = fields.some((f, idx) => idx > 0 && Boolean(f.startNewStep));
  if (hasExplicitBreak) {
    const steps: CrmFormFieldSpec[][] = [];
    let current: CrmFormFieldSpec[] = [];
    for (let i = 0; i < fields.length; i += 1) {
      const f = fields[i]!;
      if (i > 0 && f.startNewStep && current.length > 0) {
        steps.push(current);
        current = [f];
      } else {
        current.push(f);
      }
    }
    if (current.length > 0) steps.push(current);
    return steps.length > 0 ? steps : [fields];
  }

  if (fields.length >= 4) {
    const contactIdx = fields.findIndex(
      (f, idx) =>
        idx > 0 &&
        (f.mapTo === "name" || f.mapTo === "phone" || f.mapTo === "email"),
    );
    if (contactIdx > 0 && contactIdx < fields.length) {
      return [fields.slice(0, contactIdx), fields.slice(contactIdx)];
    }
  }
  return [fields];
}

export function buildHtmlFromFields(draft: {
  title?: string;
  description?: string;
  fields: CrmFormFieldSpec[];
  submitButtonText?: string;
}): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const inputsHtml = draft.fields
    .map((f) => {
      const req = f.required ? "required" : "";
      const star = f.required ? ' <span style="color:#ef4444">*</span>' : "";
      if (f.type === "select") {
        const opts = (f.options ?? [])
          .map((o) => `<option value="${esc(o)}">${esc(o)}</option>`)
          .join("");
        return `<div class="omni-field"><label>${esc(f.label)}${star}</label><select name="${esc(f.id)}" ${req}><option value="">Select...</option>${opts}</select></div>`;
      }
      if (f.type === "textarea") {
        return `<div class="omni-field"><label>${esc(f.label)}${star}</label><textarea name="${esc(f.id)}" rows="3" placeholder="${esc(f.placeholder ?? "")}" ${req}></textarea></div>`;
      }
      if (f.type === "checkbox" && f.options?.length) {
        const checks = f.options
          .map(
            (o) =>
              `<label class="omni-check"><input type="checkbox" name="${esc(f.id)}" value="${esc(o)}" /> <span>${esc(o)}</span></label>`,
          )
          .join("");
        return `<div class="omni-field"><label>${esc(f.label)}${star}</label><div class="omni-check-list">${checks}</div></div>`;
      }
      const htmlType =
        f.type === "email"
          ? "email"
          : f.type === "phone"
            ? "tel"
            : f.type === "number"
              ? "number"
              : "text";
      return `<div class="omni-field"><label>${esc(f.label)}${star}</label><input type="${htmlType}" name="${esc(f.id)}" placeholder="${esc(f.placeholder ?? "")}" ${req} /></div>`;
    })
    .join("\n  ");

  return `<div class="omni-custom-card">
  <h2>${esc(draft.title || "Get in Touch")}</h2>
  ${draft.description ? `<p class="omni-subtitle">${esc(draft.description)}</p>` : ""}
  ${inputsHtml}
  <button type="submit" class="omni-submit-btn">${esc(draft.submitButtonText || "Submit")}</button>
</div>`;
}

export const DEFAULT_FORM_CUSTOM_CSS = `.omni-custom-card { display: flex; flex-direction: column; gap: 14px; }
.omni-custom-card h2 { font-size: 1.35rem; font-weight: 700; margin: 0; }
.omni-subtitle { font-size: 0.9rem; opacity: 0.78; margin: 0 0 4px; }
.omni-field { display: flex; flex-direction: column; gap: 6px; }
.omni-field > label { font-size: 0.85rem; font-weight: 600; }
.omni-field input, .omni-field select, .omni-field textarea {
  width: 100%; border-radius: 8px; border: 1px solid rgba(148,163,184,0.45);
  padding: 9px 12px; font-size: 0.875rem; background: transparent;
}
.omni-check-list { display: flex; flex-direction: column; gap: 6px; }
.omni-check { display: flex; align-items: center; gap: 8px; font-size: 0.85rem; cursor: pointer; }
.omni-check input { width: auto; }
.omni-submit-btn {
  margin-top: 4px; border-radius: 9999px; border: 0; padding: 11px 18px;
  background: #2563eb; color: #fff; font-weight: 600; cursor: pointer;
}`;

export function slugifyFormName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function createStarterDraft(
  kind: "form" | "quote_calculator",
  pipelines: Doc<"crmPipelines">[] | undefined,
): LeadFormDraftState {
  const defaultPipeline =
    pipelines?.find((p) => p.isDefault) ?? pipelines?.[0];
  const suffix = String(Date.now()).slice(-4);

  if (kind === "quote_calculator") {
    return {
      name: "Instant Project Quote",
      title: "Get an Instant Project Estimate",
      description:
        "Choose your package tier and project size below to see your estimated budget immediately.",
      slug: `project-quote-${suffix}`,
      status: "active",
      pipelineId: defaultPipeline?._id ?? "",
      stageId: defaultPipeline?.stages[0]?.id ?? "",
      design: {
        mode: "quote_calculator",
        layout: "split_hero",
        accentColor: "#10b981",
        surfaceTone: "light",
        badgeText: "Instant Quote",
        heroHighlight: "Transparent pricing calculated live as you customize.",
        currency: "IDR",
        basePrice: 1_500_000,
        estimateLabel: "Estimated Investment",
        estimateRangePercent: 10,
        showBreakdown: true,
      },
      fields: [
        {
          id: "package_tier",
          label: "Package Tier",
          type: "radio",
          required: true,
          options: ["Standard", "Premium", "Signature"],
          pricingMode: "fixed_option",
          optionPrices: {
            Standard: 2_500_000,
            Premium: 5_000_000,
            Signature: 9_500_000,
          },
          defaultValue: "Standard",
          mapTo: "notes",
        },
        {
          id: "area_sqm",
          label: "Estimated Area",
          type: "slider",
          required: true,
          min: 10,
          max: 120,
          step: 5,
          defaultValue: 25,
          unitLabel: "m²",
          pricingMode: "per_unit",
          unitPrice: 450_000,
          mapTo: "notes",
        },
        {
          id: "full_name",
          label: "Full Name",
          type: "text",
          required: true,
          placeholder: "Your full name",
          mapTo: "name",
        },
        {
          id: "phone",
          label: "WhatsApp / Phone",
          type: "phone",
          required: true,
          placeholder: "+62 812...",
          mapTo: "phone",
        },
      ],
      submitButtonText: "Request My Quote",
      afterSubmitAction: "message",
      successMessage:
        "Thank you! Our team received your quote request and will message you on WhatsApp shortly.",
      redirectUrl: "",
      whatsappNumber: "",
      whatsappMessageTemplate:
        "Hi! My name is {{name}} and I just generated an estimate ({{estimate}}).",
      assigneeMode: "none",
      rotationMode: "round_robin",
      operators: [],
      notifyAgentWhatsapp: false,
      tracking: createDefaultTrackingState(),
      embedMode: "full_page",
      embedAutoResize: true,
      unbundledConsent: { ...DEFAULT_UU_PDP_CONSENT },
    };
  }

  return {
    name: "New Lead Form",
    title: "Request Information",
    description:
      "Leave your details below and our team will reach out right away.",
    slug: `lead-form-${suffix}`,
    status: "active",
    pipelineId: defaultPipeline?._id ?? "",
    stageId: defaultPipeline?.stages[0]?.id ?? "",
    design: {
      mode: "form",
      layout: "centered",
      formLayout: "single",
      nextButtonText: "Next",
      backButtonText: "Back",
      accentColor: "#10b981",
      surfaceTone: "light",
      currency: "IDR",
    },
    fields: [
      {
        id: "full_name",
        label: "Full Name",
        type: "text",
        required: true,
        placeholder: "Your full name",
        mapTo: "name",
      },
      {
        id: "phone",
        label: "WhatsApp / Phone",
        type: "phone",
        required: true,
        placeholder: "+62 812...",
        mapTo: "phone",
      },
      {
        id: "notes",
        label: "How can we help?",
        type: "textarea",
        required: false,
        placeholder: "Tell us briefly what you need...",
        mapTo: "notes",
      },
    ],
    submitButtonText: "Submit",
    afterSubmitAction: "message",
    successMessage: "Thank you! Your information has been submitted.",
    redirectUrl: "",
    whatsappNumber: "",
    whatsappMessageTemplate: "",
    assigneeMode: "none",
    rotationMode: "round_robin",
    operators: [],
    notifyAgentWhatsapp: false,
    tracking: createDefaultTrackingState(),
    embedMode: "full_page",
    embedAutoResize: true,
    unbundledConsent: { ...DEFAULT_UU_PDP_CONSENT },
  };
}

export function docToDraft(
  form: Doc<"crmLeadForms"> & {
    tracking?: {
      enabled: boolean;
      triggerEvent?: string;
      gtmContainerId?: string;
      gtmContainerIds?: string[];
      metaPixelId?: string;
      metaPixelIds?: string[];
      testEventCode?: string;
      hasMetaAccessToken?: boolean;
      tiktokPixelIds?: string[];
      openMetaEvents?: string[];
      openGtmEnabled?: boolean;
      openTiktokEvents?: string[];
      convertMetaEvents?: string[];
      convertGtmEnabled?: boolean;
      convertTiktokEvents?: string[];
    };
  },
  pipelines: Doc<"crmPipelines">[] | undefined,
): LeadFormDraftState {
  const defaultPipeline =
    pipelines?.find((p) => p._id === form.pipelineId) ??
    pipelines?.find((p) => p.isDefault) ??
    pipelines?.[0];

  const baseTrack = createDefaultTrackingState();
  const ft = form.tracking;
  const gtmIds = ft?.gtmContainerIds ?? (ft?.gtmContainerId ? [ft.gtmContainerId] : []);
  const metaIds = ft?.metaPixelIds ?? (ft?.metaPixelId ? [ft.metaPixelId] : []);

  return {
    formId: form._id,
    name: form.name,
    title: form.title ?? form.name,
    description: form.description ?? "",
    slug: form.slug,
    status: form.status,
    pipelineId: form.pipelineId || defaultPipeline?._id || "",
    stageId: form.stageId || defaultPipeline?.stages[0]?.id || "",
    fields: form.fields.map((f) => ({
      id: f.id,
      label: f.label,
      type: f.type as CrmFormFieldType,
      required: f.required,
      startNewStep: f.startNewStep,
      placeholder: f.placeholder,
      options: f.options,
      mapTo: (f.mapTo as CrmFormFieldMapTo | undefined) ?? "none",
      helpText: f.helpText,
      defaultValue: f.defaultValue,
      min: f.min,
      max: f.max,
      step: f.step,
      unitLabel: f.unitLabel,
      pricingMode: f.pricingMode as CrmFormPricingMode | undefined,
      unitPrice: f.unitPrice,
      optionPrices: f.optionPrices,
    })),
    design: {
      mode: form.design?.mode ?? "form",
      layout: form.design?.layout ?? "centered",
      formLayout: form.design?.formLayout ?? "single",
      nextButtonText: form.design?.nextButtonText ?? "Next",
      backButtonText: form.design?.backButtonText ?? "Back",
      accentColor: normalizeHexColor(form.design?.accentColor, "#10b981"),
      surfaceTone: form.design?.surfaceTone ?? "light",
      badgeText: form.design?.badgeText,
      heroHighlight: form.design?.heroHighlight,
      currency: form.design?.currency ?? "IDR",
      basePrice: form.design?.basePrice,
      estimateLabel: form.design?.estimateLabel,
      estimateRangePercent: form.design?.estimateRangePercent,
      showBreakdown: form.design?.showBreakdown ?? true,
      designNotes: form.design?.designNotes,
      useCustomCode: Boolean(form.design?.useCustomCode),
      customHtml: form.design?.customHtml ?? "",
      customCss: form.design?.customCss ?? "",
    },
    submitButtonText: form.submitButtonText ?? "Submit",
    afterSubmitAction: form.afterSubmitAction,
    successMessage:
      form.successMessage ?? "Thank you! Your information has been submitted.",
    redirectUrl: form.redirectUrl ?? "",
    whatsappChannelId: form.whatsappChannelId,
    whatsappNumber: form.whatsappNumber ?? "",
    whatsappMessageTemplate: form.whatsappMessageTemplate ?? "",
    assigneeMode: form.assigneeMode ?? "none",
    rotationMode: form.rotationMode ?? "round_robin",
    operators: (form.operators ?? []).map((op, i) => ({
      id: op.id ?? `op_${i + 1}`,
      userId: op.userId,
      name: op.name,
      phone: op.phone,
      active: op.active ?? true,
      weight: op.weight ?? 1,
    })),
    notifyAgentWhatsapp: Boolean(form.notifyAgentWhatsapp),
    tracking: ft
      ? {
          enabled: ft.enabled,
          triggerEvent: ft.triggerEvent ?? "Lead",
          gtmContainerIds: gtmIds,
          metaPixelIds: metaIds,
          metaAccessToken: "",
          hasMetaAccessToken: Boolean(ft.hasMetaAccessToken),
          testEventCode: ft.testEventCode ?? "",
          tiktokPixelIds: ft.tiktokPixelIds ?? [],
          openMetaEvents: ft.openMetaEvents ?? (metaIds.length > 0 ? ["PageView"] : []),
          openGtmEnabled: ft.openGtmEnabled ?? gtmIds.length > 0,
          openTiktokEvents: ft.openTiktokEvents ?? [],
          convertMetaEvents: ft.convertMetaEvents ?? [ft.triggerEvent ?? "Lead"],
          convertGtmEnabled: ft.convertGtmEnabled ?? gtmIds.length > 0,
          convertTiktokEvents:
            ft.convertTiktokEvents ??
            ((ft.tiktokPixelIds?.length ?? 0) > 0 ? ["SubmitForm"] : []),
        }
      : baseTrack,
    embedMode: form.embedMode ?? "full_page",
    embedAutoResize: form.embedAutoResize ?? true,
    unbundledConsent: {
      enabled: Boolean(form.unbundledConsent?.enabled),
      requireServiceConsent:
        form.unbundledConsent?.requireServiceConsent ??
        DEFAULT_UU_PDP_CONSENT.requireServiceConsent,
      serviceConsentLabel:
        form.unbundledConsent?.serviceConsentLabel ??
        DEFAULT_UU_PDP_CONSENT.serviceConsentLabel,
      marketingConsentEnabled:
        form.unbundledConsent?.marketingConsentEnabled ??
        DEFAULT_UU_PDP_CONSENT.marketingConsentEnabled,
      marketingConsentLabel:
        form.unbundledConsent?.marketingConsentLabel ??
        DEFAULT_UU_PDP_CONSENT.marketingConsentLabel,
      crossBorderConsentEnabled:
        form.unbundledConsent?.crossBorderConsentEnabled ??
        DEFAULT_UU_PDP_CONSENT.crossBorderConsentEnabled,
      crossBorderConsentLabel:
        form.unbundledConsent?.crossBorderConsentLabel ??
        DEFAULT_UU_PDP_CONSENT.crossBorderConsentLabel,
    },
  };
}

export function applyPatchToDraft(
  prev: LeadFormDraftState,
  patch: CrmFormPatchPayload,
): LeadFormDraftState {
  const nextName = patch.name?.trim() || prev.name;
  const nextSlug =
    patch.slug?.trim() ||
    prev.slug ||
    slugifyFormName(nextName);

  const mergedDesign: CrmFormDesignSpec = {
    ...prev.design,
    ...(patch.design ?? {}),
  };

  let nextFields: CrmFormFieldSpec[] =
    patch.fields && patch.fields.length > 0 ? [...patch.fields] : [...prev.fields];

  if (patch.removeFieldIds && patch.removeFieldIds.length > 0) {
    const removeSet = new Set(patch.removeFieldIds.map((id) => id.toLowerCase()));
    nextFields = nextFields.filter(
      (f) => !removeSet.has(f.id.toLowerCase()) && !removeSet.has(f.label.toLowerCase()),
    );
  }

  if (patch.addFields && patch.addFields.length > 0) {
    for (const incoming of patch.addFields) {
      const existingIdx = nextFields.findIndex(
        (f) =>
          f.id.toLowerCase() === incoming.id.toLowerCase() ||
          f.label.toLowerCase() === incoming.label.toLowerCase(),
      );
      if (existingIdx >= 0) {
        nextFields[existingIdx] = { ...nextFields[existingIdx], ...incoming };
      } else {
        // Place contact fields cleanly near the end or insert custom questions before Full Name if Full Name/Phone are last
        const firstContactIdx = nextFields.findIndex(
          (f) => f.mapTo === "name" || f.mapTo === "phone",
        );
        if (
          firstContactIdx >= 0 &&
          incoming.mapTo !== "name" &&
          incoming.mapTo !== "phone"
        ) {
          nextFields.splice(firstContactIdx, 0, incoming);
        } else {
          nextFields.push(incoming);
        }
      }
    }
  }

  return {
    ...prev,
    name: nextName,
    slug: nextSlug,
    title: patch.title !== undefined ? patch.title : prev.title,
    description:
      patch.description !== undefined ? patch.description : prev.description,
    submitButtonText: patch.submitButtonText ?? prev.submitButtonText,
    afterSubmitAction: patch.afterSubmitAction ?? prev.afterSubmitAction,
    successMessage: patch.successMessage ?? prev.successMessage,
    redirectUrl: patch.redirectUrl ?? prev.redirectUrl,
    whatsappNumber: patch.whatsappNumber ?? prev.whatsappNumber,
    whatsappMessageTemplate:
      patch.whatsappMessageTemplate ?? prev.whatsappMessageTemplate,
    design: mergedDesign,
    fields: nextFields.length > 0 ? nextFields : prev.fields,
  };
}

export type FormsHubSummaryItem = {
  _id: string;
  name: string;
  slug: string;
  status: string;
};

const FORM_STUDIO_STEP_GUIDE = [
  "Guided Step-by-Step Workflow (use plain English — 1 to 2 short questions per turn):",
  "  1. Call `design_crm_form` right away to populate sensible defaults live in Forms Studio as an unsaved draft with 1-click Undo (use `addFields`/`removeFieldIds` when refining existing fields).",
  "  2. Step 1 (Questions): confirm form mode (Lead Form vs Quote Calculator), layout (single page vs multi-step wizard), headline, and required fields (e.g. name, phone, email, or pricing questions).",
  "  3. Step 2 (Style): confirm look & feel — accent color, surface tone (light / dark / warm), card layout, button label, and estimate settings if Quote Calculator.",
  "  4. Step 3 (Where Leads Go): confirm CRM Pipeline & Stage, plus what happens after submit (thank-you message, redirect URL, or WhatsApp handoff — check that a WhatsApp number is set if using WhatsApp mode).",
  "  5. Implementation (getting it live): once the owner clicks Save, `/f/<slug>` becomes live — guide them to copy the public link, copy the embed snippet inside Share & Embed (for their website or landing page), or attach the form inside a Campaign step. NEVER claim a form is live or saved until saved.",
].join("\n");

function formatFormStudioStepLabel(activeTab: string): string {
  switch (activeTab) {
    case "fields":
    case "questions":
    case "builder":
      return "Questions";
    case "design":
    case "style":
      return "Style";
    case "routing":
    case "where_leads_go":
      return "Where Leads Go";
    case "share":
    case "embed":
      return "Share & Embed";
    case "tracking":
      return "Tracking";
    default:
      return activeTab.trim();
  }
}

export function buildFormsHubContextSummary(
  forms?: FormsHubSummaryItem[],
): string {
  const count = forms?.length ?? 0;
  const savedSummary =
    forms && forms.length > 0
      ? forms
          .slice(0, 8)
          .map((f) => `${f.name} (/f/${f.slug}, formId="${f._id}", ${f.status})`)
          .join("; ")
      : "none yet";
  return [
    `Active Screen: Forms Overview (${count} saved: ${savedSummary}).`,
    "If the user wants to create a Lead Form, Multi-Step Qualification Wizard, Custom HTML Form, or Quote Calculator, call `design_crm_form` immediately to open Forms Studio and draft sensible defaults live (unsaved preview with 1-click Undo), or guide them to click New Form / Quote Calculator.",
    FORM_STUDIO_STEP_GUIDE,
  ].join("\n");
}

export function buildStudioContextSummary(
  draft: LeadFormDraftState,
  isDirty: boolean,
  formsCount: number,
  activePipelineName?: string,
  activeStageName?: string,
  activeTab?: string,
  formsList?: FormsHubSummaryItem[],
): string {
  const saveStateLine = draft.formId
    ? isDirty
      ? `formId="${draft.formId}" (saved form with unsaved draft edits — owner must click Save to update /f/${draft.slug || "..."})`
      : `formId="${draft.formId}" (saved)`
    : `new unsaved draft (no formId yet — owner must click Save to make /f/${draft.slug || "..."} live)`;

  const stepSegment = activeTab?.trim()
    ? ` · Step "${formatFormStudioStepLabel(activeTab)}"`
    : "";
  const modeLabel =
    draft.design.mode === "quote_calculator" ? "Quote Calculator" : "Lead Form";
  const layoutLabel =
    draft.design.formLayout === "multi_step" ? "multi_step" : "single";

  const fieldSummaries =
    draft.fields.length > 0
      ? draft.fields.map((f) => {
          const parts: string[] = [f.type];
          if (f.required) parts.push("required");
          if (f.options && f.options.length > 0) {
            parts.push(
              `${f.options.length} option${f.options.length === 1 ? "" : "s"}`,
            );
          }
          if (f.startNewStep && draft.design.formLayout === "multi_step") {
            parts.push("new step");
          }
          return `${f.label} (${parts.join(", ")})`;
        })
      : ["none"];

  const pipelineLabel = activePipelineName || draft.pipelineId || "unset";
  const stageLabel = activeStageName || draft.stageId || "unset";

  const hasWhatsappNumber =
    draft.whatsappNumber.replace(/\D/g, "").length >= 6 ||
    Boolean(draft.whatsappChannelId);
  const afterSubmitLine =
    draft.afterSubmitAction === "whatsapp"
      ? hasWhatsappNumber
        ? `whatsapp (${draft.whatsappNumber.trim() || "connected channel"})`
        : "whatsapp (MISSING WhatsApp number — ask owner for their WhatsApp number or connected channel)"
      : draft.afterSubmitAction === "redirect"
        ? `redirect (${draft.redirectUrl.trim() || "MISSING redirect URL"})`
        : `message ("${draft.successMessage.trim().slice(0, 80) || "Thank you!"}")`;

  const savedListLine =
    formsList && formsList.length > 0
      ? `Saved Forms (${formsCount}): ${formsList
          .slice(0, 8)
          .map((f) => `${f.name} (/f/${f.slug}, ${f.status})`)
          .join("; ")}`
      : `Saved Forms Count: ${formsCount}`;

  const extraDesignBits: string[] = [
    `accentColor="${draft.design.accentColor ?? "#10b981"}"`,
    `surfaceTone="${draft.design.surfaceTone ?? "light"}"`,
    `cardLayout="${draft.design.layout ?? "centered"}"`,
  ];
  if (draft.design.mode === "quote_calculator") {
    extraDesignBits.push(
      `currency="${draft.design.currency ?? "IDR"}"`,
      `basePrice=${draft.design.basePrice ?? 0}`,
    );
  }
  if (draft.design.useCustomCode) {
    extraDesignBits.push("useCustomCode=true");
  }

  return [
    `Active Screen: Forms Studio${stepSegment} (${saveStateLine}).`,
    `Current Draft: Name="${draft.name || "(untitled)"}" | URL="/f/${draft.slug || "..."}" | Status="${draft.status}" | Mode="${modeLabel}" | Layout="${layoutLabel}" | Button="${draft.submitButtonText || "Submit"}"`,
    `Public Copy: Headline="${draft.title || "(empty)"}" | Subtitle="${(draft.description || "").trim().slice(0, 140) || "(empty)"}"`,
    `Style: ${extraDesignBits.join(", ")}.`,
    `Fields (${draft.fields.length}): ${fieldSummaries.join("; ")}.`,
    `Where Leads Go: Pipeline="${pipelineLabel}" | Stage="${stageLabel}" | After Submit=${afterSubmitLine}.`,
    savedListLine,
    FORM_STUDIO_STEP_GUIDE,
  ]
    .join("\n")
    .slice(0, 4000);
}
