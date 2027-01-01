import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { ALL_SECTIONS, type CompanySection } from "./company-nav.ts";

export type AppCartridgeEntry = {
  slug: string;
  label: string;
  category: "workspace_app" | "company_brain" | "workspace_admin";
  defaultEnabled: boolean;
  loadComponent: LazyExoticComponent<ComponentType<{ sectionMode?: "marketing" | "creative_social" | "sales_ops" | "all" }>>;
};

const GrowthCrmLazy = lazy(() => import("../views/workspace/growth/page.tsx"));
const BackOfficeLazy = lazy(() => import("../views/workspace/company/_components/back-office-page.tsx"));
const KnowledgeLazy = lazy(() => import("../views/workspace/company/_components/knowledge/knowledge-page.tsx"));
const PlaybooksRulesLazy = lazy(() => import("../views/workspace/company/_components/playbooks-rules-page.tsx"));
const GovernanceLazy = lazy(() => import("../views/workspace/company/_components/governance/governance-page.tsx"));
const WorkspaceSettingsLazy = lazy(() => import("../views/workspace/company/_components/workspace-settings-page.tsx"));

/**
 * Central App Cartridge Registry (Track 1 Modular Workspace Foundation).
 * Every workspace module is registered here behind a lazy import boundary so visiting
 * one section never downloads or mounts unrelated modules.
 */
export const APP_CARTRIDGE_REGISTRY: Record<string, AppCartridgeEntry> = {
  marketing: {
    slug: "marketing",
    label: "Marketing",
    category: "workspace_app",
    defaultEnabled: true,
    loadComponent: GrowthCrmLazy,
  },
  "creative-social": {
    slug: "creative-social",
    label: "Creative & Social Media",
    category: "workspace_app",
    defaultEnabled: true,
    loadComponent: GrowthCrmLazy,
  },
  "sales-ops": {
    slug: "sales-ops",
    label: "Sales & Ops",
    category: "workspace_app",
    defaultEnabled: true,
    loadComponent: GrowthCrmLazy,
  },
  "omni-growth": {
    slug: "omni-growth",
    label: "Omni-Growth",
    category: "workspace_app",
    defaultEnabled: true,
    loadComponent: GrowthCrmLazy,
  },
  "back-office": {
    slug: "back-office",
    label: "Back Office",
    category: "workspace_app",
    defaultEnabled: true,
    loadComponent: BackOfficeLazy,
  },
  knowledge: {
    slug: "knowledge",
    label: "Company Vault",
    category: "company_brain",
    defaultEnabled: true,
    loadComponent: KnowledgeLazy,
  },
  sops: {
    slug: "sops",
    label: "Rules & Guides",
    category: "company_brain",
    defaultEnabled: true,
    loadComponent: PlaybooksRulesLazy,
  },
  governance: {
    slug: "governance",
    label: "Activity Log",
    category: "company_brain",
    defaultEnabled: true,
    loadComponent: GovernanceLazy,
  },
  settings: {
    slug: "settings",
    label: "Settings",
    category: "workspace_admin",
    defaultEnabled: true,
    loadComponent: WorkspaceSettingsLazy,
  },
};

export function resolveCompanySection(slug: string): CompanySection | undefined {
  return ALL_SECTIONS.find((s) => s.slug === slug);
}

export function resolveCartridgeEntry(slug: string): AppCartridgeEntry | undefined {
  return APP_CARTRIDGE_REGISTRY[slug];
}
