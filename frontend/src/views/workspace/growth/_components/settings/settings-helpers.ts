export type SettingsSectionKey = "general" | "pipeline" | "rules";

export type EditableStage = {
  id: string;
  name: string;
  color: string;
  order: number;
};

export const STAGE_COLORS = [
  "#6366f1",
  "#0ea5e9",
  "#f59e0b",
  "#8b5cf6",
  "#10b981",
  "#ef4444",
  "#ec4899",
  "#64748b",
] as const;

export const SETTINGS_SECTIONS: Array<{
  key: SettingsSectionKey;
  label: string;
}> = [
  { key: "general", label: "Workspace & Tabs" },
  { key: "pipeline", label: "Pipeline & Tags" },
  { key: "rules", label: "Handoff & Team" },
];

export function slugifyStageId(name: string, existingIds: Set<string>): string {
  const base =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 32) || "stage";
  if (!existingIds.has(base)) return base;
  let n = 2;
  while (existingIds.has(`${base}_${n}`)) n += 1;
  return `${base}_${n}`;
}
