import {
  Brain,
  Briefcase,
  FileText,
  Megaphone,
  Palette,
  Receipt,
  Settings,
  ShieldCheck,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

export type CompanySection = {
  slug: string;
  label: string;
  icon: LucideIcon;
  description: string;
};

/** The Workspace Apps */
export const WORKSPACE_APP_SECTIONS: CompanySection[] = [
  {
    slug: "marketing",
    label: "Marketing",
    icon: Megaphone,
    description: "Universal campaigns, lead forms, WhatsApp links, broadcasts, and ROI.",
  },
  {
    slug: "creative-social",
    label: "Creative & Social Media",
    icon: Palette,
    description: "Landing pages and social media content studio.",
  },
  {
    slug: "sales-ops",
    label: "Sales & Ops",
    icon: Briefcase,
    description: "Industry-tailored inbox, bookings, pipeline, catalog, and automations.",
  },
  {
    slug: "back-office",
    label: "Back Office",
    icon: Receipt,
    description: "Invoicing, deposit receipts, payments, and back-office admin.",
  },
  // Legacy compatibility route
  {
    slug: "omni-growth",
    label: "Omni-Growth",
    icon: TrendingUp,
    description: "AI-powered growth, campaigns, and customer acquisition.",
  },
  {
    slug: "omni-erp",
    label: "Back Office",
    icon: Receipt,
    description: "Invoicing, deposit receipts, payments, and back-office admin.",
  },
];

/** AI Office — Knowledge, Rules & Activity */
export const BRAIN_SECTIONS: CompanySection[] = [
  {
    slug: "knowledge",
    label: "Company Vault",
    icon: Brain,
    description: "Documents, guides, templates, brand voice, company rules, and memory your agents use.",
  },
  { slug: "sops", label: "Rules & Guides", icon: FileText, description: "Standard operating procedures, brand voice, and safety boundaries." },
  { slug: "governance", label: "Activity Log", icon: ShieldCheck, description: "Decision audit trail and accuracy checks against your rules." },
];

/** Workspace & Admin */
export const WORKSPACE_ADMIN_SECTIONS: CompanySection[] = [
  {
    slug: "settings",
    label: "Settings",
    icon: Settings,
    description: "Company defaults, team & permissions, channels, integrations, industry templates, billing, and modules.",
  },
];

export const ALL_SECTIONS: CompanySection[] = [
  ...WORKSPACE_APP_SECTIONS,
  ...BRAIN_SECTIONS,
  ...WORKSPACE_ADMIN_SECTIONS,
];
