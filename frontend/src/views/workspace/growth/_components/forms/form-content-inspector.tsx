import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Plus,
} from "lucide-react";
import type {
  CrmFormFieldMapTo,
  CrmFormFieldSpec,
  CrmFormFieldType,
  CrmFormPricingMode,
} from "@/convex/lib/crm_form_calc.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import {
  type LeadFormDraftState,
} from "../form-studio-types.ts";
import {
  FIELD_TYPE_OPTIONS,
  removeOptionPriceKey,
  renameOptionPriceKey,
} from "./forms-helpers.ts";

export function FormContentInspector({
  draft,
  stepGroups,
  expandedFieldId,
  onSetExpandedFieldId,
  onCommitDraftChange,
  onAddNewField,
  onMoveFieldAt,
  onRemoveFieldAt,
  onUpdateFieldAt,
}: {
  draft: LeadFormDraftState;
  stepGroups: CrmFormFieldSpec[][];
  expandedFieldId: string | null;
  onSetExpandedFieldId: (id: string | null) => void;
  onCommitDraftChange: (
    updater: (prev: LeadFormDraftState) => LeadFormDraftState,
  ) => void;
  onAddNewField: () => void;
  onMoveFieldAt: (index: number, dir: -1 | 1) => void;
  onRemoveFieldAt: (index: number) => void;
  onUpdateFieldAt: (index: number, patch: Partial<CrmFormFieldSpec>) => void;
}) {
  const isQuoteMode = draft.design.mode === "quote_calculator";
  const currencyCode = draft.design.currency ?? "IDR";

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Label className="text-xs">Public link</Label>
        <div className="flex items-center rounded-lg border bg-muted/30 pl-2.5">
          <span className="font-mono text-[11px] text-muted-foreground">/f/</span>
          <Input
            value={draft.slug}
            onChange={(e) =>
              onCommitDraftChange((prev) => ({
                ...prev,
                slug: e.target.value,
              }))
            }
            className="h-8 border-0 bg-transparent px-1 font-mono text-xs shadow-none focus-visible:ring-0"
          />
        </div>
        <p className="text-[11px] text-muted-foreground">
          Rename the internal form title right in the header above.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Visitor-facing heading</Label>
        <Input
          value={draft.title}
          onChange={(e) =>
            onCommitDraftChange((prev) => ({ ...prev, title: e.target.value }))
          }
          className="h-8 text-xs"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Description</Label>
        <Textarea
          rows={2}
          value={draft.description}
          onChange={(e) =>
            onCommitDraftChange((prev) => ({
              ...prev,
              description: e.target.value,
            }))
          }
          className="text-xs"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Submit button text</Label>
        <Input
          value={draft.submitButtonText}
          onChange={(e) =>
            onCommitDraftChange((prev) => ({
              ...prev,
              submitButtonText: e.target.value,
            }))
          }
          className="h-8 text-xs"
        />
      </div>

      {/* Form Layout (Single vs Multi-Step) */}
      <div className="space-y-2.5 rounded-lg border bg-muted/20 p-3">
        <div className="space-y-1">
          <Label className="text-xs">Form layout</Label>
          <Select
            value={draft.design.formLayout ?? "single"}
            onValueChange={(v) =>
              onCommitDraftChange((prev) => ({
                ...prev,
                design: {
                  ...prev.design,
                  formLayout: v as "single" | "multi_step",
                },
              }))
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="single">Single page</SelectItem>
              <SelectItem value="multi_step">Multi-step</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            {draft.design.formLayout === "multi_step"
              ? "Visitors fill the form step by step with Next/Back buttons."
              : "All fields appear together on one clean page."}
          </p>
        </div>

        {draft.design.formLayout === "multi_step" && (
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                Next button text
              </Label>
              <Input
                value={draft.design.nextButtonText ?? "Next"}
                onChange={(e) =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    design: {
                      ...prev.design,
                      nextButtonText: e.target.value,
                    },
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                Back button text
              </Label>
              <Input
                value={draft.design.backButtonText ?? "Back"}
                onChange={(e) =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    design: {
                      ...prev.design,
                      backButtonText: e.target.value,
                    },
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* Form Fields List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold">
            Form fields ({draft.fields.length}/30)
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onAddNewField}
            disabled={draft.fields.length >= 30}
            className="h-7 cursor-pointer gap-1 text-xs text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
          >
            <Plus className="size-3.5" />
            <span>Add field</span>
          </Button>
        </div>

        {stepGroups.map((group, sIdx) => {
          const stepOffset = stepGroups
            .slice(0, sIdx)
            .reduce((sum, prevGroup) => sum + prevGroup.length, 0);
          return (
            <div key={`step-grp-${sIdx}`} className="space-y-2">
              {draft.design.formLayout === "multi_step" && (
                <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  STEP {sIdx + 1}
                </p>
              )}
              {group.map((field, localIdx) => {
                const index = stepOffset + localIdx;
                const expanded = expandedFieldId === field.id;
                return (
                  <div key={field.id} className="rounded-lg border bg-card">
                    <div className="flex items-center justify-between gap-2 px-3 py-2">
                      <button
                        type="button"
                        onClick={() =>
                          onSetExpandedFieldId(expanded ? null : field.id)
                        }
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                      >
                        <span className="truncate text-xs font-medium">
                          {field.label}
                          {field.required && (
                            <span className="ml-0.5 text-destructive">*</span>
                          )}
                        </span>
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {FIELD_TYPE_OPTIONS.find(
                            (o) => o.value === field.type,
                          )?.label ?? field.type}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={index === 0}
                          onClick={() => onMoveFieldAt(index, -1)}
                          className="size-6 cursor-pointer"
                          aria-label="Move field up"
                        >
                          <ArrowUp className="size-3" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={index === draft.fields.length - 1}
                          onClick={() => onMoveFieldAt(index, 1)}
                          className="size-6 cursor-pointer"
                          aria-label="Move field down"
                        >
                          <ArrowDown className="size-3" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() =>
                            onSetExpandedFieldId(expanded ? null : field.id)
                          }
                          className="size-6 cursor-pointer"
                          aria-label={
                            expanded ? "Collapse field" : "Expand field"
                          }
                        >
                          {expanded ? (
                            <ChevronUp className="size-3.5" />
                          ) : (
                            <ChevronDown className="size-3.5" />
                          )}
                        </Button>
                        <ConfirmDeleteButton
                          itemName={field.label}
                          itemType="form field"
                          size="icon"
                          disabled={draft.fields.length <= 1}
                          className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
                          onConfirm={() => onRemoveFieldAt(index)}
                        />
                      </div>
                    </div>

                    {expanded && (
                      <div className="space-y-3 border-t p-3 text-xs">
                        <div className="space-y-1">
                          <Label className="text-[11px]">Label</Label>
                          <Input
                            value={field.label}
                            onChange={(e) =>
                              onUpdateFieldAt(index, {
                                label: e.target.value,
                              })
                            }
                            className="h-8 text-xs"
                          />
                        </div>

                        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                          <div className="space-y-1">
                            <Label className="text-[11px]">Type</Label>
                            <Select
                              value={field.type}
                              onValueChange={(t) => {
                                const nextType = t as CrmFormFieldType;
                                onUpdateFieldAt(index, {
                                  type: nextType,
                                  ...((nextType === "select" ||
                                    nextType === "radio" ||
                                    nextType === "checkbox") &&
                                  (!field.options ||
                                    field.options.length === 0)
                                    ? { options: ["Option 1", "Option 2"] }
                                    : {}),
                                });
                              }}
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {FIELD_TYPE_OPTIONS.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded border px-2.5 text-xs">
                            <Checkbox
                              checked={field.required}
                              onCheckedChange={(v) =>
                                onUpdateFieldAt(index, {
                                  required: v === true,
                                })
                              }
                            />
                            <span>Required</span>
                          </label>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label className="text-[11px]">
                              Save to contact as
                            </Label>
                            <Select
                              value={field.mapTo ?? "none"}
                              onValueChange={(m) =>
                                onUpdateFieldAt(index, {
                                  mapTo: m as CrmFormFieldMapTo,
                                })
                              }
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">
                                  Custom field / Notes
                                </SelectItem>
                                <SelectItem value="name">Name</SelectItem>
                                <SelectItem value="phone">
                                  WhatsApp / Phone
                                </SelectItem>
                                <SelectItem value="email">Email</SelectItem>
                                <SelectItem value="company">Company</SelectItem>
                                <SelectItem value="notes">Notes</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1">
                            <Label className="text-[11px]">Placeholder</Label>
                            <Input
                              value={field.placeholder ?? ""}
                              onChange={(e) =>
                                onUpdateFieldAt(index, {
                                  placeholder: e.target.value,
                                })
                              }
                              placeholder="Hint text..."
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>

                        {(field.type === "select" ||
                          field.type === "radio" ||
                          field.type === "checkbox") && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <Label className="text-[11px]">Choices</Label>
                              {isQuoteMode &&
                                (field.pricingMode === "fixed_option" ||
                                  field.pricingMode === "multiplier") && (
                                  <span className="text-[10px] text-muted-foreground">
                                    {field.pricingMode === "fixed_option"
                                      ? `Added price (${currencyCode})`
                                      : "Multiplier (e.g. 1.5×)"}
                                  </span>
                                )}
                            </div>
                            {(field.options ?? []).map((opt, oIdx) => {
                              const currentPrice = field.optionPrices?.[opt];
                              const showOptionPrice =
                                isQuoteMode &&
                                (field.pricingMode === "fixed_option" ||
                                  field.pricingMode === "multiplier");
                              return (
                                <div
                                  key={oIdx}
                                  className="flex items-center gap-1.5"
                                >
                                  <Input
                                    value={opt}
                                    onChange={(e) => {
                                      const nextLabel = e.target.value;
                                      const nextOpts = [...(field.options ?? [])];
                                      nextOpts[oIdx] = nextLabel;
                                      onUpdateFieldAt(index, {
                                        options: nextOpts,
                                        optionPrices: renameOptionPriceKey(
                                          field.optionPrices,
                                          opt,
                                          nextLabel,
                                        ),
                                      });
                                    }}
                                    className="h-7 flex-1 text-xs"
                                  />
                                  {showOptionPrice && (
                                    <div className="flex w-28 shrink-0 items-center rounded-md border bg-muted/20 px-1.5">
                                      <Input
                                        type="number"
                                        step={
                                          field.pricingMode === "multiplier"
                                            ? "0.1"
                                            : "1"
                                        }
                                        value={
                                          currentPrice !== undefined
                                            ? String(currentPrice)
                                            : ""
                                        }
                                        placeholder={
                                          field.pricingMode === "multiplier"
                                            ? "1.0"
                                            : "0"
                                        }
                                        onChange={(e) => {
                                          const raw = e.target.value.trim();
                                          const nextPrices = {
                                            ...(field.optionPrices ?? {}),
                                          };
                                          if (raw === "") {
                                            delete nextPrices[opt];
                                          } else {
                                            const parsed = Number(raw);
                                            if (Number.isFinite(parsed)) {
                                              nextPrices[opt] = parsed;
                                            }
                                          }
                                          onUpdateFieldAt(index, {
                                            optionPrices:
                                              Object.keys(nextPrices).length > 0
                                                ? nextPrices
                                                : undefined,
                                          });
                                        }}
                                        aria-label={
                                          field.pricingMode === "multiplier"
                                            ? `Multiplier for ${opt}`
                                            : `Price for ${opt}`
                                        }
                                        className="h-7 border-0 bg-transparent px-0 text-right text-xs tabular-nums shadow-none focus-visible:ring-0"
                                      />
                                      {field.pricingMode === "multiplier" && (
                                        <span className="pl-1 text-[10px] text-muted-foreground">
                                          ×
                                        </span>
                                      )}
                                    </div>
                                  )}
                                  <ConfirmDeleteButton
                                    itemName={opt || "this choice"}
                                    itemType="choice"
                                    disabled={(field.options?.length ?? 0) <= 1}
                                    ariaLabel="Remove choice"
                                    className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-destructive"
                                    onConfirm={() => {
                                      const nextOpts = (
                                        field.options ?? []
                                      ).filter((_, j) => j !== oIdx);
                                      onUpdateFieldAt(index, {
                                        options: nextOpts,
                                        optionPrices: removeOptionPriceKey(
                                          field.optionPrices,
                                          opt,
                                        ),
                                      });
                                    }}
                                  >
                                    ×
                                  </ConfirmDeleteButton>
                                </div>
                              );
                            })}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                onUpdateFieldAt(index, {
                                  options: [
                                    ...(field.options ?? []),
                                    `Option ${(field.options?.length ?? 0) + 1}`,
                                  ],
                                })
                              }
                              className="h-7 cursor-pointer gap-1 px-2 text-xs text-emerald-600 dark:text-emerald-400"
                            >
                              <Plus className="size-3" />
                              <span>Add choice</span>
                            </Button>
                          </div>
                        )}

                        {(field.type === "slider" ||
                          field.type === "number") && (
                          <div className="grid grid-cols-3 gap-2">
                            <div className="space-y-1">
                              <Label className="text-[11px]">Min</Label>
                              <Input
                                type="number"
                                value={field.min ?? 1}
                                onChange={(e) =>
                                  onUpdateFieldAt(index, {
                                    min: Number(e.target.value) || 0,
                                  })
                                }
                                className="h-7 text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[11px]">Max</Label>
                              <Input
                                type="number"
                                value={field.max ?? 100}
                                onChange={(e) =>
                                  onUpdateFieldAt(index, {
                                    max: Number(e.target.value) || 100,
                                  })
                                }
                                className="h-7 text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[11px]">Unit</Label>
                              <Input
                                value={field.unitLabel ?? ""}
                                onChange={(e) =>
                                  onUpdateFieldAt(index, {
                                    unitLabel: e.target.value,
                                  })
                                }
                                placeholder="pax"
                                className="h-7 text-xs"
                              />
                            </div>
                          </div>
                        )}

                        {isQuoteMode && (
                          <div className="space-y-2 rounded-lg border bg-muted/20 p-2.5">
                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1">
                                <Label className="text-[11px]">
                                  Pricing rule
                                </Label>
                                <Select
                                  value={field.pricingMode ?? "none"}
                                  onValueChange={(pm) =>
                                    onUpdateFieldAt(index, {
                                      pricingMode: pm as CrmFormPricingMode,
                                    })
                                  }
                                >
                                  <SelectTrigger className="h-7 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="none">None</SelectItem>
                                    <SelectItem value="per_unit">
                                      Price × number
                                    </SelectItem>
                                    <SelectItem value="fixed_option">
                                      Fixed price per choice
                                    </SelectItem>
                                    <SelectItem value="multiplier">
                                      Multiplier (e.g. 1.5×)
                                    </SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              {field.pricingMode === "per_unit" && (
                                <div className="space-y-1">
                                  <Label className="text-[11px]">
                                    Unit price ({currencyCode})
                                  </Label>
                                  <Input
                                    type="number"
                                    value={field.unitPrice ?? 0}
                                    onChange={(e) =>
                                      onUpdateFieldAt(index, {
                                        unitPrice: Number(e.target.value) || 0,
                                      })
                                    }
                                    className="h-7 text-xs tabular-nums"
                                  />
                                </div>
                              )}
                            </div>
                            {(field.pricingMode === "fixed_option" ||
                              field.pricingMode === "multiplier") &&
                              (field.type === "select" ||
                              field.type === "radio" ||
                              field.type === "checkbox" ? (
                                <p className="text-[10px] text-muted-foreground">
                                  {field.pricingMode === "fixed_option"
                                    ? "Enter the added price right next to each choice above."
                                    : "Enter a multiplier next to each choice above (for example, 1.5 adds 50%)."}
                                </p>
                              ) : (
                                <p className="text-[10px] text-amber-600 dark:text-amber-400">
                                  Change this question type to Dropdown, Single choice, or Multiple choice to set prices per choice.
                                </p>
                              ))}
                          </div>
                        )}

                        {draft.design.formLayout === "multi_step" &&
                          index > 0 && (
                            <label className="flex cursor-pointer items-center gap-2 border-t pt-2 text-xs">
                              <Checkbox
                                checked={Boolean(field.startNewStep)}
                                onCheckedChange={(v) =>
                                  onUpdateFieldAt(index, {
                                    startNewStep: v === true,
                                  })
                                }
                              />
                              <span>Start a new step at this field</span>
                            </label>
                          )}

                        <p className="text-[10px] text-muted-foreground">
                          ID: {field.id}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
