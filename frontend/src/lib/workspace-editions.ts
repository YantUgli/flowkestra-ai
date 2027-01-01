import {
  ALL_SALES_OPS_MODULES,
  MAX_TAB_LABEL_LENGTH,
  PIPELINE_INDUSTRY_PRESETS,
  resolveEditionConfig,
  TAB_NAMING_PRESETS,
  type PipelineIndustryPreset,
  type SalesOpsTabKey,
  type TabNamingPreset,
} from "@/convex/lib/workspace_customization_presets.ts";

export {
  ALL_SALES_OPS_MODULES,
  MAX_TAB_LABEL_LENGTH,
  PIPELINE_INDUSTRY_PRESETS,
  resolveEditionConfig,
  TAB_NAMING_PRESETS,
  type PipelineIndustryPreset,
  type SalesOpsTabKey,
  type TabNamingPreset,
};

export type MarketingTabKey = "forms" | "links" | "broadcasts";

export type IndustryEdition = TabNamingPreset;

export const INDUSTRY_EDITION_OPTIONS: Array<{ id: string; label: string }> =
  Object.values(TAB_NAMING_PRESETS).map((preset) => ({
    id: preset.id,
    label: preset.label,
  }));

export const COMMON_CURRENCY_OPTIONS: Array<{ code: string; label: string }> = [
  { code: "USD", label: "USD — US Dollar" },
  { code: "IDR", label: "IDR — Indonesian Rupiah" },
  { code: "SGD", label: "SGD — Singapore Dollar" },
  { code: "EUR", label: "EUR — Euro" },
  { code: "GBP", label: "GBP — British Pound" },
  { code: "AUD", label: "AUD — Australian Dollar" },
  { code: "MYR", label: "MYR — Malaysian Ringgit" },
  { code: "JPY", label: "JPY — Japanese Yen" },
];

/**
 * Resolves visible Sales & Operations tabs and display labels with priority:
 * customTabLabels -> industry preset -> default module label.
 */
export function resolveIndustryEdition(
  industry: string | undefined,
  enabledModules: string[] | undefined,
  customTabLabels?: Record<string, string> | null,
): {
  edition: IndustryEdition;
  visibleTabs: SalesOpsTabKey[];
  getLabel: (key: SalesOpsTabKey) => string;
  getDefaultLabel: (key: SalesOpsTabKey) => string;
  isCustomLabel: (key: SalesOpsTabKey) => boolean;
} {
  const resolved = resolveEditionConfig(industry, enabledModules, customTabLabels);
  const defaultResolved = customTabLabels
    ? resolveEditionConfig(industry, enabledModules)
    : resolved;

  const getDefaultLabel = (key: SalesOpsTabKey) => defaultResolved.getLabel(key);
  const isCustomLabel = (key: SalesOpsTabKey) =>
    Boolean(customTabLabels?.[key]?.trim());

  return {
    edition: resolved.edition,
    visibleTabs: resolved.visibleTabs,
    getLabel: resolved.getLabel,
    getDefaultLabel,
    isCustomLabel,
  };
}
