import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Kanban,
  Plus,
  Save,
  SlidersHorizontal,
  Tag,
} from "lucide-react";
import { toast } from "sonner";
import {
  MAX_CONTACT_CUSTOM_FIELD_OPTIONS,
  MAX_CONTACT_FIELD_DEFINITIONS,
  type ContactFieldDefinition,
  type ContactFieldType,
} from "@/convex/lib/crm/shared.ts";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { PIPELINE_INDUSTRY_PRESETS } from "@/lib/workspace-editions.ts";
import { CALM_INK_BTN_CLASS, TAG_COLORS, TagBadge } from "../crm-shared-ui.tsx";
import {
  CONTACT_FIELD_TYPE_LABELS,
  CONTACT_FIELD_TYPE_OPTIONS,
  createUniqueCustomFieldKey,
  sortContactFieldDefinitions,
} from "../crm-shared-helpers.ts";
import type { EditableStage } from "./settings-helpers.ts";
import { ScopeBadge, SettingsRow, SettingsSectionCard } from "./settings-primitives.tsx";

export type PipelineItem = {
  _id: Id<"crmPipelines">;
  name: string;
  isDefault?: boolean;
  stages: EditableStage[];
  updatedAt: string;
};

export type WorkspaceTagItem = {
  name: string;
  color: string;
  count: number;
};

export default function PipelineTagsSection({
  pipelines,
  defaultPipelineId,
  editedPipeline,
  stages,
  stagesDirty,
  savingStages,
  newStageName,
  newStageColor,
  onSelectDefaultPipeline,
  onSelectEditingPipeline,
  onChangeStageName,
  onChangeStageColor,
  onMoveStageOrder,
  onRemoveStage,
  onChangeNewStageName,
  onChangeNewStageColor,
  onAddStage,
  onResetStages,
  onSaveStages,
  onApplyStagePreset,
  tags,
  onUpsertTag,
  onDeleteTag,
  customFields,
  onSaveCustomFields,
}: {
  pipelines: PipelineItem[];
  defaultPipelineId: string;
  editedPipeline: PipelineItem | null;
  stages: EditableStage[];
  stagesDirty: boolean;
  savingStages: boolean;
  newStageName: string;
  newStageColor: string;
  onSelectDefaultPipeline: (pipelineId: string) => Promise<void>;
  onSelectEditingPipeline: (pipelineId: Id<"crmPipelines">) => void;
  onChangeStageName: (stageId: string, name: string) => void;
  onChangeStageColor: (stageId: string, color: string) => void;
  onMoveStageOrder: (index: number, delta: -1 | 1) => void;
  onRemoveStage: (stageId: string) => void;
  onChangeNewStageName: (name: string) => void;
  onChangeNewStageColor: (color: string) => void;
  onAddStage: () => void;
  onResetStages: () => void;
  onSaveStages: () => Promise<void>;
  onApplyStagePreset: (stages: EditableStage[]) => void;
  tags: WorkspaceTagItem[];
  onUpsertTag: (args: {
    name: string;
    color: string;
    previousName?: string;
  }) => Promise<unknown>;
  onDeleteTag: (name: string) => Promise<unknown>;
  customFields: ContactFieldDefinition[];
  onSaveCustomFields: (definitions: ContactFieldDefinition[]) => Promise<unknown>;
}) {
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("emerald");
  const [savingTag, setSavingTag] = useState(false);

  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState<ContactFieldType>("text");
  const [newFieldOptions, setNewFieldOptions] = useState("");
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [savingCustomFields, setSavingCustomFields] = useState(false);

  const orderedCustomFields = sortContactFieldDefinitions(customFields);
  const customFieldLimitReached =
    orderedCustomFields.length >= MAX_CONTACT_FIELD_DEFINITIONS;

  const persistCustomFields = async (
    nextDefs: ContactFieldDefinition[],
    successMessage: string,
  ): Promise<boolean> => {
    setSavingCustomFields(true);
    try {
      await onSaveCustomFields(
        nextDefs.map((def, idx) => ({ ...def, order: idx })),
      );
      toast.success(successMessage);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save custom fields"));
      return false;
    } finally {
      setSavingCustomFields(false);
    }
  };

  const handleMoveCustomField = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= orderedCustomFields.length) return;
    const next = orderedCustomFields.slice();
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    await persistCustomFields(next, `Moved "${moved.label}"`);
  };

  const handleAddCustomField = async () => {
    if (customFieldLimitReached) {
      toast.error(
        `At most ${MAX_CONTACT_FIELD_DEFINITIONS} custom fields are allowed`,
      );
      return;
    }
    const cleanLabel = newFieldLabel.trim();
    if (!cleanLabel) {
      toast.error("Field label is required");
      return;
    }
    if (cleanLabel.length > 48) {
      toast.error("Field label must be 48 characters or fewer");
      return;
    }

    let options: string[] | undefined;
    if (newFieldType === "select") {
      const seen = new Set<string>();
      const parsed: string[] = [];
      for (const rawOpt of newFieldOptions.split(",")) {
        const cleanOpt = rawOpt.trim();
        if (!cleanOpt || seen.has(cleanOpt)) continue;
        seen.add(cleanOpt);
        parsed.push(cleanOpt);
      }
      if (parsed.length === 0) {
        toast.error("Dropdown fields require at least one option");
        return;
      }
      if (parsed.length > MAX_CONTACT_CUSTOM_FIELD_OPTIONS) {
        toast.error(
          `Dropdown fields can have at most ${MAX_CONTACT_CUSTOM_FIELD_OPTIONS} options`,
        );
        return;
      }
      options = parsed;
    }

    const existingKeys = new Set(orderedCustomFields.map((f) => f.key));
    const key = createUniqueCustomFieldKey(cleanLabel, existingKeys);
    const nextField: ContactFieldDefinition = {
      key,
      label: cleanLabel,
      type: newFieldType,
      ...(options ? { options } : {}),
      ...(newFieldRequired ? { required: true } : {}),
      order: orderedCustomFields.length,
    };

    const ok = await persistCustomFields(
      [...orderedCustomFields, nextField],
      `Added custom field "${cleanLabel}"`,
    );
    if (ok) {
      setNewFieldLabel("");
      setNewFieldType("text");
      setNewFieldOptions("");
      setNewFieldRequired(false);
    }
  };

  return (
    <div className="space-y-5">
      <SettingsSectionCard
        title="Pipeline & Stages"
        description="Choose the default sales pipeline and customize Kanban stage names, colors, and order."
        icon={<Kanban className="size-4" />}
        scopeBadge={<ScopeBadge tone="crm_default" label="CRM Default" />}
        headerRight={
          <div className="flex flex-wrap items-center gap-2">
            {pipelines.length > 1 && editedPipeline && (
              <Select
                value={editedPipeline._id}
                onValueChange={(val) =>
                  onSelectEditingPipeline(val as Id<"crmPipelines">)
                }
              >
                <SelectTrigger className="h-8 w-[165px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {pipelines.map((p) => (
                    <SelectItem key={p._id} value={p._id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {stagesDirty && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onResetStages}
                className="h-8 cursor-pointer text-xs text-muted-foreground"
              >
                Discard
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={!stagesDirty || savingStages || stages.length === 0}
              onClick={() => void onSaveStages()}
              className={cn(
                "h-8 text-xs",
                stagesDirty ? CALM_INK_BTN_CLASS : "cursor-default gap-1.5",
              )}
              variant={stagesDirty ? "default" : "outline"}
            >
              <Save className="size-3.5" />
              <span>{savingStages ? "Saving..." : "Save Stages"}</span>
            </Button>
          </div>
        }
        bodyClassName="divide-y divide-border/60"
      >
        <SettingsRow
          title="Default Pipeline"
          description="New contacts and incoming WhatsApp leads are placed into this pipeline automatically."
        >
          <Select
            value={defaultPipelineId}
            onValueChange={(val) => void onSelectDefaultPipeline(val)}
          >
            <SelectTrigger aria-label="Default Pipeline" className="w-full sm:w-56">
              <SelectValue placeholder="Select default pipeline" />
            </SelectTrigger>
            <SelectContent>
              {pipelines.map((p) => (
                <SelectItem key={p._id} value={p._id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingsRow>

        <SettingsRow
          title="Industry Stage Preset"
          description="Load recommended stage names and colors into your draft, then click Save Stages to apply."
        >
          <Select
            value=""
            onValueChange={(presetId) => {
              const preset = PIPELINE_INDUSTRY_PRESETS.find((p) => p.id === presetId);
              if (!preset) return;
              onApplyStagePreset(preset.stages);
              toast.success("Loaded preset stages into draft. Click Save Stages to apply.");
            }}
          >
            <SelectTrigger aria-label="Industry Stage Preset" className="w-full sm:w-56">
              <SelectValue placeholder="Load industry preset..." />
            </SelectTrigger>
            <SelectContent>
              {PIPELINE_INDUSTRY_PRESETS.map((preset) => (
                <SelectItem key={preset.id} value={preset.id}>
                  {preset.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingsRow>

        <div className="divide-y divide-border/60">
          {stages.map((stage, index) => (
            <div
              key={stage.id}
              className="flex items-center gap-2.5 px-5 py-2.5"
            >
              <input
                type="color"
                value={stage.color}
                onChange={(e) => onChangeStageColor(stage.id, e.target.value)}
                aria-label={`Color for ${stage.name}`}
                className="size-7 shrink-0 cursor-pointer rounded-md border border-border/75 bg-transparent p-0.5"
              />
              <Input
                value={stage.name}
                onChange={(e) => onChangeStageName(stage.id, e.target.value)}
                className="h-8 min-w-[160px] flex-1 border-transparent bg-transparent px-2 text-sm shadow-none hover:border-border/70 focus-visible:border-border focus-visible:bg-background"
              />
              <div className="flex shrink-0 items-center gap-0.5">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={index === 0}
                  onClick={() => onMoveStageOrder(index, -1)}
                  aria-label={`Move ${stage.name} up`}
                  className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={index === stages.length - 1}
                  onClick={() => onMoveStageOrder(index, 1)}
                  aria-label={`Move ${stage.name} down`}
                  className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <ArrowDown className="size-3.5" />
                </Button>
                <ConfirmDeleteButton
                  itemType="stage"
                  itemName={stage.name}
                  size="icon"
                  disabled={stages.length <= 1}
                  className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                  onConfirm={() => onRemoveStage(stage.id)}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 bg-muted/15 px-5 py-3">
          <input
            type="color"
            value={newStageColor}
            onChange={(e) => onChangeNewStageColor(e.target.value)}
            aria-label="New stage color"
            className="size-7 shrink-0 cursor-pointer rounded-md border border-border/75 bg-transparent p-0.5"
          />
          <Input
            value={newStageName}
            onChange={(e) => onChangeNewStageName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onAddStage();
              }
            }}
            placeholder="New stage name (e.g. Demo Scheduled)..."
            className="h-8 min-w-[180px] flex-1 text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!newStageName.trim()}
            onClick={onAddStage}
            className="h-8 cursor-pointer gap-1 text-xs"
          >
            <Plus className="size-3.5" />
            <span>Add Stage</span>
          </Button>
        </div>
      </SettingsSectionCard>

      <SettingsSectionCard
        title="Contact Tags"
        description="Manage CRM & Inbox tags in one place. Click a tag's color dot to pick its color; changes apply across Contact 360°, Inbox filters, Pipeline, and Contacts."
        icon={<Tag className="size-4" />}
        scopeBadge={<ScopeBadge tone="crm_default" label={`${tags.length} tags`} />}
        bodyClassName="space-y-4 px-5 py-4"
      >
        <div className="flex flex-wrap gap-2">
          {tags.map((t) => {
            const colorMeta = TAG_COLORS[t.color] ?? TAG_COLORS.slate;
            return (
              <div
                key={t.name}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border/75 bg-background/60 py-1 pr-1.5 pl-2 transition-colors hover:border-foreground/20"
              >
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Color for ${t.name} (${colorMeta.label})`}
                      title={`Color: ${colorMeta.label} (click to change)`}
                      className="flex size-5 cursor-pointer items-center justify-center rounded-md hover:bg-muted"
                    >
                      <span
                        className={cn(
                          "size-2.5 rounded-full ring-1 ring-inset ring-black/10",
                          colorMeta.dotClass,
                        )}
                      />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-40 p-1.5">
                    <p className="px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      Tag Color
                    </p>
                    <div className="space-y-0.5">
                      {Object.entries(TAG_COLORS).map(([colorKey, meta]) => {
                        const selected = t.color === colorKey;
                        return (
                          <button
                            key={colorKey}
                            type="button"
                            onClick={async () => {
                              try {
                                await onUpsertTag({
                                  name: t.name,
                                  color: colorKey,
                                  previousName: t.name,
                                });
                                toast.success(`Updated color for "${t.name}"`);
                              } catch (err) {
                                toast.error(
                                  getErrorMessage(err, "Could not update tag color"),
                                );
                              }
                            }}
                            className={cn(
                              "flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-xs transition-colors hover:bg-muted",
                              selected && "bg-muted font-medium",
                            )}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "size-2.5 rounded-full",
                                  meta.dotClass,
                                )}
                              />
                              <span>{meta.label}</span>
                            </span>
                            {selected && (
                              <Check className="size-3.5 text-foreground" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>

                <TagBadge
                  name={t.name}
                  color={t.color}
                  className="border-transparent bg-transparent px-0 py-0 text-xs text-foreground [&>span:first-child]:hidden"
                />

                <span
                  className="rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums"
                  title={`${t.count} contact(s) using this tag`}
                >
                  {t.count}
                </span>

                <ConfirmDeleteButton
                  itemType="tag"
                  itemName={t.name}
                  title={`Delete tag "${t.name}"?`}
                  description={`This removes "${t.name}" from your workspace tag list and from ${t.count} contact(s).`}
                  size="icon"
                  variant="ghost"
                  className="size-6 cursor-pointer text-muted-foreground/80 hover:text-destructive"
                  onConfirm={async () => {
                    await onDeleteTag(t.name);
                    toast.success(`Deleted tag "${t.name}"`);
                  }}
                />
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3.5">
          <Input
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && newTagName.trim() && !savingTag) {
                e.preventDefault();
                const clean = newTagName.trim();
                setSavingTag(true);
                void onUpsertTag({ name: clean, color: newTagColor })
                  .then(() => {
                    setNewTagName("");
                    toast.success(`Tag "${clean}" saved`);
                  })
                  .catch((err) =>
                    toast.error(getErrorMessage(err, "Could not save tag")),
                  )
                  .finally(() => setSavingTag(false));
              }
            }}
            placeholder="New tag name (e.g. Hot Lead, Refunded)"
            className="h-8 max-w-xs text-xs"
          />
          <Select value={newTagColor} onValueChange={setNewTagColor}>
            <SelectTrigger aria-label="New tag color" className="h-8 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(TAG_COLORS).map(([colorKey, meta]) => (
                <SelectItem key={colorKey} value={colorKey} className="text-xs">
                  <span className="flex items-center gap-2">
                    <span className={`size-2 rounded-full ${meta.dotClass}`} />
                    <span>{meta.label}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={savingTag || !newTagName.trim()}
            onClick={async () => {
              const clean = newTagName.trim();
              if (!clean) return;
              setSavingTag(true);
              try {
                await onUpsertTag({ name: clean, color: newTagColor });
                setNewTagName("");
                toast.success(`Tag "${clean}" saved`);
              } catch (err) {
                toast.error(getErrorMessage(err, "Could not save tag"));
              } finally {
                setSavingTag(false);
              }
            }}
            className="h-8 cursor-pointer gap-1.5 text-xs"
          >
            <Plus className="size-3.5" />
            <span>Add Tag</span>
          </Button>
        </div>
      </SettingsSectionCard>

      <SettingsSectionCard
        title="Custom Contact Fields"
        description="Define custom properties shown in Contacts, Contact 360°, and CSV exports."
        icon={<SlidersHorizontal className="size-4" />}
        scopeBadge={<ScopeBadge tone="crm_default" label="CRM Default" />}
        headerRight={
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {orderedCustomFields.length}/{MAX_CONTACT_FIELD_DEFINITIONS}
          </span>
        }
        bodyClassName="divide-y divide-border/60"
      >
        {orderedCustomFields.length === 0 ? (
          <p className="px-5 py-6 text-center text-xs text-muted-foreground">
            No custom contact fields yet. Add fields below (e.g. Budget, Industry, Renewal Date).
          </p>
        ) : (
          <div className="divide-y divide-border/60">
            {orderedCustomFields.map((field, index) => (
              <div
                key={field.key}
                className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-2.5"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {field.label}
                    </span>
                    <span className="rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {field.key}
                    </span>
                    <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                      {CONTACT_FIELD_TYPE_LABELS[field.type]}
                    </Badge>
                    {field.required && (
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[10px] text-amber-700 dark:text-amber-300"
                      >
                        Required
                      </Badge>
                    )}
                  </div>
                  {field.type === "select" &&
                    field.options &&
                    field.options.length > 0 && (
                      <p className="truncate text-[11px] text-muted-foreground">
                        Options: {field.options.join(", ")}
                      </p>
                    )}
                </div>

                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={savingCustomFields || index === 0}
                    onClick={() => void handleMoveCustomField(index, -1)}
                    aria-label={`Move ${field.label} up`}
                    className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={
                      savingCustomFields ||
                      index === orderedCustomFields.length - 1
                    }
                    onClick={() => void handleMoveCustomField(index, 1)}
                    aria-label={`Move ${field.label} down`}
                    className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    <ArrowDown className="size-3.5" />
                  </Button>
                  <ConfirmDeleteButton
                    itemType="custom field"
                    itemName={field.label}
                    description={`Removes "${field.label}" from CRM field definitions. Existing contact values are kept safely in the database.`}
                    size="icon"
                    variant="ghost"
                    disabled={savingCustomFields}
                    className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                    onConfirm={async () => {
                      await persistCustomFields(
                        orderedCustomFields.filter((f) => f.key !== field.key),
                        `Deleted custom field "${field.label}"`,
                      );
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 bg-muted/15 px-5 py-3">
          <Input
            value={newFieldLabel}
            maxLength={48}
            disabled={customFieldLimitReached || savingCustomFields}
            onChange={(e) => setNewFieldLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && newFieldLabel.trim() && !savingCustomFields) {
                e.preventDefault();
                void handleAddCustomField();
              }
            }}
            placeholder="Field label (e.g. Budget, Renewal Date)"
            aria-label="New custom field label"
            className="h-8 min-w-[180px] flex-1 text-xs"
          />
          <Select
            value={newFieldType}
            disabled={customFieldLimitReached || savingCustomFields}
            onValueChange={(val) => setNewFieldType(val as ContactFieldType)}
          >
            <SelectTrigger aria-label="New custom field type" className="h-8 w-32 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CONTACT_FIELD_TYPE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} className="text-xs">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {newFieldType === "select" && (
            <Input
              value={newFieldOptions}
              disabled={customFieldLimitReached || savingCustomFields}
              onChange={(e) => setNewFieldOptions(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newFieldLabel.trim() && !savingCustomFields) {
                  e.preventDefault();
                  void handleAddCustomField();
                }
              }}
              placeholder="Options (comma-separated, e.g. Small, Medium, Enterprise)"
              aria-label="Dropdown field options"
              className="h-8 min-w-[220px] flex-1 text-xs"
            />
          )}
          <div className="flex items-center gap-1.5 px-1">
            <Checkbox
              id="new-custom-field-required"
              checked={newFieldRequired}
              disabled={customFieldLimitReached || savingCustomFields}
              onCheckedChange={(checked) => setNewFieldRequired(Boolean(checked))}
            />
            <Label
              htmlFor="new-custom-field-required"
              className="cursor-pointer text-xs font-normal text-muted-foreground"
            >
              Required
            </Label>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              customFieldLimitReached ||
              savingCustomFields ||
              !newFieldLabel.trim()
            }
            onClick={() => void handleAddCustomField()}
            className="h-8 cursor-pointer gap-1 text-xs"
          >
            <Plus className="size-3.5" />
            <span>Add Field</span>
          </Button>
        </div>
      </SettingsSectionCard>
    </div>
  );
}
