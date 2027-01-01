import { useMemo, useState } from "react";
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Paperclip,
} from "lucide-react";
import {
  calculateFormQuote,
  formatCurrencyAmount,
  formatQuoteEstimateText,
  normalizeHexColor,
  parseCheckboxSelections,
  type CrmFormFieldSpec,
} from "@/convex/lib/crm_form_calc.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { cn } from "@/lib/utils.ts";
import type { LeadFormDraftState } from "../form-studio-types.ts";
import { FormLivePreviewPane } from "./form-live-preview-pane.tsx";
import type { FormViewport, PreviewConsentState } from "./forms-helpers.ts";

export function UnifiedFormPreview({
  draft,
  stepGroups,
  isSaved,
  isDirty,
  viewport,
  onChangeViewport,
  aiNotice,
  canUndo,
  saving,
  editDirectly,
  selectedCanvasId,
  previewValues,
  previewConsent,
  previewSubmitNote,
  onUndo,
  onSave,
  onSetEditDirectly,
  onSelectCanvasElement,
  onChangePreviewValue,
  onChangePreviewConsent,
  onPreviewSubmit,
  onCommitDraftChange,
  onUpdateFieldById,
  onMoveFieldById,
  onDuplicateFieldById,
  onRemoveFieldById,
  onAddNewField,
}: {
  draft: LeadFormDraftState;
  stepGroups: CrmFormFieldSpec[][];
  isSaved: boolean;
  isDirty: boolean;
  viewport: FormViewport;
  onChangeViewport: (viewport: FormViewport) => void;
  aiNotice: string | null;
  canUndo: boolean;
  saving: boolean;
  editDirectly: boolean;
  selectedCanvasId: string | null;
  previewValues: Record<string, string>;
  previewConsent: PreviewConsentState;
  previewSubmitNote: string | null;
  onUndo: () => void;
  onSave: () => void;
  onSetEditDirectly: (direct: boolean) => void;
  onSelectCanvasElement: (id: string | null) => void;
  onChangePreviewValue: (fieldId: string, next: string) => void;
  onChangePreviewConsent: (next: PreviewConsentState) => void;
  onPreviewSubmit: (e: React.FormEvent) => void;
  onCommitDraftChange: (
    updater: (prev: LeadFormDraftState) => LeadFormDraftState,
  ) => void;
  onUpdateFieldById: (fieldId: string, patch: Partial<CrmFormFieldSpec>) => void;
  onMoveFieldById: (fieldId: string, dir: -1 | 1) => void;
  onDuplicateFieldById: (fieldId: string) => void;
  onRemoveFieldById: (fieldId: string) => void;
  onAddNewField: () => void;
}) {
  const [expandedOpen, setExpandedOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  const tone = draft.design.surfaceTone ?? "light";
  const accentColor = normalizeHexColor(draft.design.accentColor, "#10b981");
  const isMultiStep =
    draft.design.formLayout === "multi_step" && stepGroups.length > 1;
  const stepCount = Math.max(1, stepGroups.length);
  const safeStep = isMultiStep ? Math.min(currentStep, stepCount - 1) : 0;
  const visibleFields = isMultiStep
    ? (stepGroups[safeStep] ?? draft.fields)
    : draft.fields;
  const isLastStep = !isMultiStep || safeStep >= stepCount - 1;

  const quote = useMemo(
    () =>
      calculateFormQuote(
        { fields: draft.fields, design: draft.design },
        previewValues,
      ),
    [draft.fields, draft.design, previewValues],
  );
  const quoteEstimateText = formatQuoteEstimateText(quote);
  const showQuoteCard = draft.design.mode === "quote_calculator" || quote.enabled;

  const isLiveClean = isSaved && !isDirty && draft.status === "active";
  const statusText = isLiveClean
    ? "Live"
    : isSaved && !isDirty
      ? "Paused"
      : isSaved
        ? "Unsaved"
        : "Draft";

  const surfaceClass =
    tone === "dark"
      ? "border-zinc-800 bg-zinc-950 text-zinc-100"
      : tone === "warm"
        ? "border-amber-200/80 bg-[#FDF8F2] text-stone-900"
        : "border-border/80 bg-white text-slate-900";

  const mutedTextClass =
    tone === "dark"
      ? "text-zinc-400"
      : tone === "warm"
        ? "text-stone-600"
        : "text-slate-500";

  const inputClass =
    tone === "dark"
      ? "border-zinc-700 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500"
      : tone === "warm"
        ? "border-stone-300/80 bg-white text-stone-900 placeholder:text-stone-400"
        : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400";

  const optionRowClass =
    tone === "dark"
      ? "border-zinc-800 bg-zinc-900/70 hover:bg-zinc-900"
      : tone === "warm"
        ? "border-stone-200/90 bg-white/80 hover:bg-white"
        : "border-slate-200 bg-slate-50/70 hover:bg-slate-50";

  return (
    <section
      aria-label="Live preview"
      className="mt-2 min-w-0 space-y-2 border-t border-border/60 pt-3"
    >
      {/* Calm Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[11px] font-semibold text-muted-foreground">
            Live Preview
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">
            <span
              className={cn(
                "size-1.5 rounded-full",
                isLiveClean ? "bg-emerald-500" : "bg-amber-500",
              )}
            />
            <span>{statusText}</span>
          </span>
        </div>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          data-skip-blur-save=""
          onClick={() => setExpandedOpen(true)}
          title="Open full interactive preview canvas"
          className="h-6 shrink-0 cursor-pointer gap-1 rounded-md px-1.5 text-[10.5px] font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <Maximize2 className="size-3" />
          <span>Expand</span>
        </Button>
      </div>

      {/* Compact Inline Form Card */}
      <div
        className={cn(
          "min-w-0 space-y-3 rounded-xl border p-3 shadow-xs transition-colors",
          surfaceClass,
        )}
      >
        {/* Header Metadata */}
        <div className="min-w-0 space-y-1.5">
          {draft.design.badgeText?.trim() && (
            <span
              className="inline-block max-w-full truncate rounded-full px-2 py-0.5 text-[9.5px] font-semibold tracking-wide"
              style={{
                backgroundColor: `${accentColor}1a`,
                color: accentColor,
              }}
            >
              {draft.design.badgeText}
            </span>
          )}

          <p className="break-words text-xs font-semibold leading-snug">
            {draft.title?.trim() || draft.name || "Untitled Form"}
          </p>

          {draft.description?.trim() && (
            <p
              className={cn(
                "line-clamp-3 break-words text-[10.5px] leading-relaxed",
                mutedTextClass,
              )}
            >
              {draft.description}
            </p>
          )}
        </div>

        {/* Multi-step Hint */}
        {isMultiStep && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-medium">
              <span className={mutedTextClass}>
                Step {safeStep + 1} of {stepCount}
              </span>
              <span className={mutedTextClass}>
                {Math.round(((safeStep + 1) / stepCount) * 100)}%
              </span>
            </div>
            <div
              className={cn(
                "h-1 w-full overflow-hidden rounded-full",
                tone === "dark" ? "bg-zinc-800" : "bg-slate-200/80",
              )}
            >
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${((safeStep + 1) / stepCount) * 100}%`,
                  backgroundColor: accentColor,
                }}
              />
            </div>
          </div>
        )}

        {draft.design.useCustomCode ? (
          <div
            className={cn(
              "space-y-2 rounded-lg border border-dashed p-2.5 text-center text-[10.5px]",
              tone === "dark"
                ? "border-zinc-700 text-zinc-400"
                : "border-border text-muted-foreground",
            )}
          >
            <p>Custom HTML/CSS is active.</p>
            <button
              type="button"
              data-skip-blur-save=""
              onClick={() => setExpandedOpen(true)}
              className="cursor-pointer font-medium underline underline-offset-2"
              style={{ color: accentColor }}
            >
              Expand to preview
            </button>
          </div>
        ) : (
          <form onSubmit={onPreviewSubmit} className="min-w-0 space-y-2.5">
            {visibleFields.length === 0 ? (
              <p className={cn("py-2 text-center text-[10.5px]", mutedTextClass)}>
                No questions yet — add one in Questions.
              </p>
            ) : (
              visibleFields.map((field) => (
                <MiniPreviewField
                  key={field.id}
                  field={field}
                  value={previewValues[field.id] ?? ""}
                  accentColor={accentColor}
                  currency={quote.currency}
                  showPricing={showQuoteCard}
                  inputClass={inputClass}
                  optionRowClass={optionRowClass}
                  mutedTextClass={mutedTextClass}
                  onChange={(next) => onChangePreviewValue(field.id, next)}
                />
              ))
            )}

            {/* Live Quote Estimate */}
            {showQuoteCard && (
              <div
                className={cn(
                  "min-w-0 rounded-lg border p-2",
                  tone === "dark"
                    ? "border-zinc-800 bg-zinc-900/90"
                    : "border-border/70 bg-background/70",
                )}
              >
                <div className="flex items-center gap-1 text-[10px] font-medium">
                  <Calculator
                    className="size-3 shrink-0"
                    style={{ color: accentColor }}
                  />
                  <span className={cn("truncate", mutedTextClass)}>
                    {draft.design.estimateLabel?.trim() || "Estimated Quote"}
                  </span>
                </div>
                <p
                  className="mt-0.5 break-words text-xs font-bold tabular-nums"
                  style={{ color: accentColor }}
                >
                  {quoteEstimateText || "Select options to estimate"}
                </p>
              </div>
            )}

            {/* Step Nav or Submit CTA */}
            <div className="flex items-center gap-1.5 pt-0.5">
              {isMultiStep && safeStep > 0 && (
                <button
                  type="button"
                  onClick={() => setCurrentStep((s) => Math.max(0, s - 1))}
                  className={cn(
                    "inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border px-2 text-[11px] font-medium transition-colors",
                    tone === "dark"
                      ? "border-zinc-700 text-zinc-200 hover:bg-zinc-900"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50",
                  )}
                  aria-label="Previous step"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
              )}

              {isLastStep ? (
                <button
                  type="submit"
                  className="flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-center truncate rounded-lg px-3 text-[11px] font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
                  style={{ backgroundColor: accentColor }}
                >
                  <span className="truncate">
                    {draft.submitButtonText?.trim() || "Submit"}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentStep((s) => Math.min(stepCount - 1, s + 1))
                  }
                  className="flex h-8 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg px-3 text-[11px] font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
                  style={{ backgroundColor: accentColor }}
                >
                  <span className="truncate">
                    {draft.design.nextButtonText?.trim() || "Next"}
                  </span>
                  <ChevronRight className="size-3.5 shrink-0" />
                </button>
              )}
            </div>
          </form>
        )}

        {previewSubmitNote && (
          <p className="break-words rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[10px] leading-snug text-emerald-700 dark:text-emerald-300">
            {previewSubmitNote}
          </p>
        )}
      </div>

      {/* Full-Canvas Expand Modal mounting FormLivePreviewPane */}
      <Dialog open={expandedOpen} onOpenChange={setExpandedOpen}>
        <DialogContent className="flex h-[85vh] w-[95vw] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
          <DialogHeader className="shrink-0 border-b border-border/70 px-4 py-3 pr-10 text-left">
            <DialogTitle className="truncate text-sm font-semibold">
              {draft.name || "Form Preview"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Click directly on any question to edit inline, or switch to Test
              Live to try the full experience.
            </DialogDescription>
          </DialogHeader>

          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden">
            <FormLivePreviewPane
              draft={draft}
              viewport={viewport}
              onChangeViewport={onChangeViewport}
              stepCount={stepGroups.length}
              aiNotice={aiNotice}
              canUndo={canUndo}
              dirty={isDirty}
              saving={saving}
              editDirectly={editDirectly}
              selectedCanvasId={selectedCanvasId}
              previewValues={previewValues}
              previewConsent={previewConsent}
              previewSubmitNote={previewSubmitNote}
              onUndo={onUndo}
              onSave={onSave}
              onSetEditDirectly={onSetEditDirectly}
              onSelectCanvasElement={onSelectCanvasElement}
              onChangePreviewValue={onChangePreviewValue}
              onChangePreviewConsent={onChangePreviewConsent}
              onPreviewSubmit={onPreviewSubmit}
              onCommitDraftChange={onCommitDraftChange}
              onUpdateFieldById={onUpdateFieldById}
              onMoveFieldById={onMoveFieldById}
              onDuplicateFieldById={onDuplicateFieldById}
              onRemoveFieldById={onRemoveFieldById}
              onAddNewField={onAddNewField}
            />
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function MiniPreviewField({
  field,
  value,
  accentColor,
  currency,
  showPricing,
  inputClass,
  optionRowClass,
  mutedTextClass,
  onChange,
}: {
  field: CrmFormFieldSpec;
  value: string;
  accentColor: string;
  currency: string;
  showPricing: boolean;
  inputClass: string;
  optionRowClass: string;
  mutedTextClass: string;
  onChange: (next: string) => void;
}) {
  const options = (field.options ?? []).filter((o) => o.trim().length > 0);
  const inputId = `mini-preview-${field.id}`;

  const renderPriceTag = (opt: string) => {
    if (!showPricing || field.pricingMode !== "fixed_option") return null;
    const price = field.optionPrices?.[opt];
    if (typeof price !== "number" || !Number.isFinite(price)) return null;
    return (
      <span className={cn("shrink-0 text-[9.5px] tabular-nums", mutedTextClass)}>
        {formatCurrencyAmount(price, currency)}
      </span>
    );
  };

  return (
    <div className="min-w-0 space-y-1">
      <label
        htmlFor={inputId}
        className="block break-words text-[10.5px] font-medium leading-tight"
      >
        {field.label}
        {field.required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>

      {field.type === "textarea" ? (
        <textarea
          id={inputId}
          rows={2}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder || "Type your answer..."}
          className={cn(
            "w-full min-w-0 resize-none rounded-md border px-2 py-1.5 text-[11px] leading-snug outline-none focus:ring-1",
            inputClass,
          )}
        />
      ) : field.type === "select" ? (
        <select
          id={inputId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            "h-7 w-full min-w-0 rounded-md border px-2 text-[11px] outline-none",
            inputClass,
          )}
        >
          <option value="">{field.placeholder || "Select an option..."}</option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      ) : field.type === "radio" ? (
        <div className="space-y-1">
          {options.length === 0 ? (
            <p className={cn("text-[10px]", mutedTextClass)}>No options yet</p>
          ) : (
            options.map((opt) => {
              const effectiveValue =
                value || (field.defaultValue !== undefined ? String(field.defaultValue) : "");
              const selected = effectiveValue === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onChange(opt)}
                  className={cn(
                    "flex w-full min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-md border px-2 py-1 text-left text-[10.5px] transition-colors",
                    optionRowClass,
                  )}
                  style={
                    selected
                      ? {
                          borderColor: accentColor,
                          backgroundColor: `${accentColor}14`,
                        }
                      : undefined
                  }
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="size-2.5 shrink-0 rounded-full border"
                      style={{
                        borderColor: selected ? accentColor : undefined,
                        backgroundColor: selected ? accentColor : "transparent",
                      }}
                    />
                    <span className="truncate">{opt}</span>
                  </span>
                  {renderPriceTag(opt)}
                </button>
              );
            })
          )}
        </div>
      ) : field.type === "checkbox" ? (
        <div className="space-y-1">
          {options.length === 0 ? (
            <p className={cn("text-[10px]", mutedTextClass)}>No options yet</p>
          ) : (
            options.map((opt) => {
              const selectedList = parseCheckboxSelections(value);
              const checked = selectedList.includes(opt);
              return (
                <label
                  key={opt}
                  className={cn(
                    "flex w-full min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-md border px-2 py-1 text-[10.5px] transition-colors",
                    optionRowClass,
                  )}
                  style={
                    checked
                      ? {
                          borderColor: accentColor,
                          backgroundColor: `${accentColor}14`,
                        }
                      : undefined
                  }
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const next = checked
                          ? selectedList.filter((item) => item !== opt)
                          : [...selectedList, opt];
                        onChange(next.join(", "));
                      }}
                      className="size-3 shrink-0 cursor-pointer rounded"
                      style={{ accentColor }}
                    />
                    <span className="truncate">{opt}</span>
                  </span>
                  {renderPriceTag(opt)}
                </label>
              );
            })
          )}
        </div>
      ) : field.type === "slider" ? (
        (() => {
          const min = field.min ?? 0;
          const max = field.max ?? 100;
          const step = field.step ?? 1;
          const numericVal =
            value !== ""
              ? Number(value)
              : field.defaultValue !== undefined
                ? Number(field.defaultValue)
                : min;
          const safeVal = Number.isFinite(numericVal) ? numericVal : min;
          return (
            <div className="space-y-1">
              <input
                id={inputId}
                type="range"
                min={min}
                max={max}
                step={step}
                value={safeVal}
                onChange={(e) => onChange(e.target.value)}
                className="w-full cursor-pointer"
                style={{ accentColor }}
              />
              <div className="flex items-center justify-between gap-1 text-[10px]">
                <span className="font-semibold tabular-nums">
                  {safeVal}
                  {field.unitLabel ? ` ${field.unitLabel}` : ""}
                </span>
                {showPricing &&
                  field.pricingMode === "per_unit" &&
                  typeof field.unitPrice === "number" && (
                    <span className={cn("truncate tabular-nums", mutedTextClass)}>
                      × {formatCurrencyAmount(field.unitPrice, currency)}
                    </span>
                  )}
              </div>
            </div>
          );
        })()
      ) : field.type === "file" ? (
        <div
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-md border border-dashed px-2 py-2 text-[10px]",
            inputClass,
            mutedTextClass,
          )}
        >
          <Paperclip className="size-3 shrink-0" />
          <span className="truncate">File upload</span>
        </div>
      ) : (
        <input
          id={inputId}
          type={
            field.type === "phone"
              ? "tel"
              : field.type === "datetime"
                ? "datetime-local"
                : field.type
          }
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}...`}
          className={cn(
            "h-7 w-full min-w-0 rounded-md border px-2 text-[11px] outline-none",
            inputClass,
          )}
        />
      )}
    </div>
  );
}
