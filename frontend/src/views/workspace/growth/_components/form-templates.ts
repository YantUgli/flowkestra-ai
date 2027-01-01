import type { Doc } from "@/convex/_generated/dataModel.d.ts";
import {
  createDefaultTrackingState,
  createStarterDraft,
  slugifyFormName,
  type LeadFormDraftState,
} from "./form-studio-types";

export type FormTemplateDefinition = {
  id: string;
  name: string;
  category: "Multi-Step" | "Quotation" | "WhatsApp" | "Events" | "Blank";
  tagline: string;
  badge: string;
  buildDraft: (pipelines: Doc<"crmPipelines">[] | undefined) => LeadFormDraftState;
};

export const FORM_TEMPLATES: FormTemplateDefinition[] = [
  {
    id: "multi-step-qualification",
    name: "Multi-Step Qualification Wizard",
    category: "Multi-Step",
    tagline:
      "2-step B2B/service qualification flow with multi-select checkboxes, dropdown timeline & instant contact capture.",
    badge: "Recommended · 2 Steps",
    buildDraft: (pipelines) => {
      const base = createStarterDraft("form", pipelines);
      const suffix = String(Date.now()).slice(-4);
      return {
        ...base,
        name: "B2B Qualification Wizard",
        title: "Tell Us About Your Needs",
        description:
          "Answer a few quick questions so our specialist team can prepare the right recommendation.",
        slug: `qualification-wizard-${suffix}`,
        design: {
          mode: "form",
          layout: "centered",
          formLayout: "multi_step",
          nextButtonText: "Next",
          backButtonText: "Back",
          accentColor: "#2563eb",
          surfaceTone: "light",
          currency: "IDR",
        },
        fields: [
          {
            id: "service_scope",
            label: "Which services or compliance areas do you need?",
            type: "checkbox",
            required: true,
            options: [
              "Water Pollution Control",
              "Air Emission Control",
              "Hazardous Waste Management",
              "Energy Management",
            ],
            mapTo: "none",
          },
          {
            id: "timeline",
            label: "When is your target timeline?",
            type: "select",
            required: true,
            options: [
              "Less than 1 month",
              "1–3 months",
              "3–6 months",
              "Just researching",
            ],
            mapTo: "none",
          },
          {
            id: "team_size",
            label: "Estimated number of personnel",
            type: "number",
            required: true,
            placeholder: "Enter number of team members...",
            min: 1,
            max: 5000,
            mapTo: "none",
          },
          {
            id: "full_name",
            label: "Full Name & Role",
            type: "text",
            required: true,
            startNewStep: true,
            placeholder: "e.g. Budi Santoso · HSE Manager",
            mapTo: "name",
          },
          {
            id: "company_name",
            label: "Company Name",
            type: "text",
            required: true,
            placeholder: "PT Maju Bersama",
            mapTo: "company",
          },
          {
            id: "whatsapp",
            label: "WhatsApp Number",
            type: "phone",
            required: true,
            placeholder: "628123456789",
            mapTo: "phone",
          },
        ],
        submitButtonText: "Get Recommendation",
        successMessage: "Thank you! Our team will contact you shortly.",
        tracking: createDefaultTrackingState(),
      };
    },
  },
  {
    id: "instant-quote-calculator",
    name: "Instant Project & Service Quotation",
    category: "Quotation",
    tagline:
      "Interactive package + quantity calculator with live price estimate & CRM deal value sync.",
    badge: "Quote Calculator",
    buildDraft: (pipelines) => createStarterDraft("quote_calculator", pipelines),
  },
  {
    id: "whatsapp-consultation",
    name: "WhatsApp Instant Consultation",
    category: "WhatsApp",
    tagline:
      "Fast lead capture that saves the contact into CRM and opens Company WhatsApp right away.",
    badge: "WhatsApp Handoff",
    buildDraft: (pipelines) => {
      const base = createStarterDraft("form", pipelines);
      const suffix = String(Date.now()).slice(-4);
      return {
        ...base,
        name: "WhatsApp Consultation Form",
        title: "Book a Free 15-Minute Consultation",
        description:
          "Share your details below and continue straight into WhatsApp with our advisor.",
        slug: `${slugifyFormName("wa-consultation")}-${suffix}`,
        design: {
          mode: "form",
          layout: "split_hero",
          formLayout: "single",
          accentColor: "#10b981",
          surfaceTone: "light",
          badgeText: "Fast Response",
          heroHighlight:
            "Get direct pricing and timeline clarity with a dedicated consultant on WhatsApp.",
          currency: "IDR",
        },
        fields: [
          {
            id: "full_name",
            label: "Your Name",
            type: "text",
            required: true,
            placeholder: "Full name",
            mapTo: "name",
          },
          {
            id: "whatsapp",
            label: "WhatsApp Number",
            type: "phone",
            required: true,
            placeholder: "62812...",
            mapTo: "phone",
          },
          {
            id: "topic",
            label: "What do you want to discuss?",
            type: "select",
            required: true,
            options: [
              "Request a Quotation",
              "Product Demo",
              "Implementation Support",
              "Partnership Inquiry",
            ],
            mapTo: "none",
          },
        ],
        submitButtonText: "Continue to WhatsApp",
        afterSubmitAction: "whatsapp",
        whatsappMessageTemplate:
          "Hi! I'm {{name}} and would love to schedule a quick consultation.",
      };
    },
  },
  {
    id: "event-webinar-registration",
    name: "Event & Webinar Registration",
    category: "Events",
    tagline:
      "Multi-session event signup with attendee email, WhatsApp reminders & session checkboxes.",
    badge: "Events",
    buildDraft: (pipelines) => {
      const base = createStarterDraft("form", pipelines);
      const suffix = String(Date.now()).slice(-4);
      return {
        ...base,
        name: "Live Workshop Registration",
        title: "Reserve Your Seat",
        description:
          "Pick the sessions you want to attend and receive your calendar & WhatsApp reminder.",
        slug: `workshop-signup-${suffix}`,
        design: {
          mode: "form",
          layout: "centered",
          formLayout: "single",
          accentColor: "#7c3aed",
          surfaceTone: "light",
          badgeText: "Free Live Session",
          currency: "IDR",
        },
        fields: [
          {
            id: "sessions",
            label: "Which sessions will you join?",
            type: "checkbox",
            required: true,
            options: [
              "Day 1 · Strategy & Setup",
              "Day 2 · Live Automation Workshop",
              "Send me the recording link",
            ],
            mapTo: "none",
          },
          {
            id: "full_name",
            label: "Full Name",
            type: "text",
            required: true,
            placeholder: "Full name",
            mapTo: "name",
          },
          {
            id: "email",
            label: "Work Email",
            type: "email",
            required: true,
            placeholder: "name@company.com",
            mapTo: "email",
          },
          {
            id: "phone",
            label: "WhatsApp for Reminder",
            type: "phone",
            required: true,
            placeholder: "62812...",
            mapTo: "phone",
          },
        ],
        submitButtonText: "Save My Seat",
        successMessage: "Seat confirmed! Watch your WhatsApp and email for joining details.",
      };
    },
  },
  {
    id: "blank-form",
    name: "Blank Lead Form",
    category: "Blank",
    tagline: "Clean 3-field canvas ready to customize manually or with your AI Co-Pilot.",
    badge: "Starter",
    buildDraft: (pipelines) => createStarterDraft("form", pipelines),
  },
];
