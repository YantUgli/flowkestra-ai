import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Asterisk,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  Sparkles,
} from "lucide-react";
import { CanvaInlineText } from "@/components/canva-inline-editable.tsx";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import {
  calculateFormQuote,
  formatCurrencyAmount,
  formatQuoteEstimateText,
  normalizeHexColor,
  parseCheckboxSelections,
  type CrmFormDesignSpec,
  type CrmFormFieldSpec,
} from "@/convex/lib/crm_form_calc.ts";
import { computeFormSteps } from "@/views/workspace/growth/_components/form-studio-types";
import { sanitizeFormHtml, sanitizeWidgetCss } from "@/lib/sanitize-widget-html";
import { Badge } from "@/components/ui/badge.tsx";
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
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";

export type UnbundledConsentConfig = {
  enabled: boolean;
  requireServiceConsent: boolean;
  serviceConsentLabel?: string;
  marketingConsentEnabled: boolean;
  marketingConsentLabel?: string;
  crossBorderConsentEnabled: boolean;
  crossBorderConsentLabel?: string;
};

export type UnbundledConsentState = {
  serviceAccepted: boolean;
  marketingAccepted: boolean;
  crossBorderAccepted: boolean;
};

export type LeadFormRendererProps = {
  title: string;
  description?: string;
  fields: CrmFormFieldSpec[];
  design?: CrmFormDesignSpec;
  unbundledConsent?: UnbundledConsentConfig;
  consentState?: UnbundledConsentState;
  onConsentChange?: (next: UnbundledConsentState) => void;
  submitButtonText?: string;
  values: Record<string, string>;
  onChange: (fieldId: string, nextValue: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  submitting?: boolean;
  submitError?: string | null;
  previewMode?: boolean;
  forceCompactViewport?: boolean;
  onStepChange?: (step: number, totalSteps: number) => void;
  directEdit?: boolean;
  selectedElementId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onUpdateFormMeta?: (patch: {
    title?: string;
    description?: string;
    submitButtonText?: string;
    badgeText?: string;
    heroHighlight?: string;
  }) => void;
  onUpdateField?: (fieldId: string, patch: Partial<CrmFormFieldSpec>) => void;
  onMoveField?: (fieldId: string, dir: -1 | 1) => void;
  onDuplicateField?: (fieldId: string) => void;
  onRemoveField?: (fieldId: string) => void;
  onAddField?: () => void;
  className?: string;
};

export default function LeadFormRenderer({
  title,
  description,
  fields,
  design,
  unbundledConsent,
  consentState,
  onConsentChange,
  submitButtonText = "Submit",
  values,
  onChange,
  onSubmit,
  submitting = false,
  submitError,
  previewMode = false,
  forceCompactViewport = false,
  onStepChange,
  directEdit = false,
  selectedElementId = null,
  onSelectElement,
  onUpdateFormMeta,
  onUpdateField,
  onMoveField,
  onDuplicateField,
  onRemoveField,
  onAddField,
  className,
}: LeadFormRendererProps) {
  const accent = normalizeHexColor(design?.accentColor, "#10b981");
  const tone = design?.surfaceTone ?? "light";
  const layout =
    forceCompactViewport && design?.layout === "split_hero"
      ? "centered"
      : (design?.layout ?? "centered");

  const steps = useMemo(
    () => computeFormSteps(fields, design?.formLayout),
    [fields, design?.formLayout],
  );
  const [stepIndex, setStepIndex] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const customHostRef = useRef<HTMLDivElement | null>(null);

  const totalSteps = steps.length;
  const safeStepIndex = Math.min(stepIndex, Math.max(0, totalSteps - 1));
  const isMultiStep = totalSteps > 1;
  const visibleFields = isMultiStep ? (steps[safeStepIndex] ?? fields) : fields;

  useEffect(() => {
    onStepChange?.(safeStepIndex + 1, totalSteps);
  }, [safeStepIndex, totalSteps, onStepChange]);

  const quote = useMemo(
    () => calculateFormQuote({ fields, design }, values),
    [fields, design, values],
  );
  const estimateText = formatQuoteEstimateText(quote);

  const sanitizedCustomHtml = useMemo(
    () => (design?.useCustomCode ? sanitizeFormHtml(design.customHtml) : ""),
    [design],
  );
  const sanitizedCustomCss = useMemo(
    () => (design?.useCustomCode ? sanitizeWidgetCss(design.customCss) : ""),
    [design],
  );
  const hasCustomSubmitButton = useMemo(
    () => /type\s*=\s*["']?submit["']?/i.test(sanitizedCustomHtml),
    [sanitizedCustomHtml],
  );
  const customModeActive = Boolean(design?.useCustomCode && sanitizedCustomHtml);
  const canDirectEdit = Boolean(directEdit && !customModeActive);

  const syncCustomInputs = () => {
    const host = customHostRef.current;
    if (!host) return;
    const elements = host.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >("input[name], select[name], textarea[name]");
    const checkboxGroups = new Map<string, string[]>();
    elements.forEach((el) => {
      const name = el.name?.trim();
      if (!name) return;
      if (el instanceof HTMLInputElement && el.type === "checkbox") {
        const list = checkboxGroups.get(name) ?? [];
        if (el.checked) list.push(el.value || "on");
        checkboxGroups.set(name, list);
      } else if (el instanceof HTMLInputElement && el.type === "radio") {
        if (el.checked) onChange(name, el.value);
      } else {
        onChange(name, el.value);
      }
    });
    checkboxGroups.forEach((list, name) => {
      onChange(name, list.join(", "));
    });
  };

  const validateFieldsSubset = (subset: CrmFormFieldSpec[]): string | null => {
    for (const f of subset) {
      const raw = (
        values[f.id] ?? (f.defaultValue !== undefined ? String(f.defaultValue) : "")
      ).trim();
      if (f.required) {
        if (f.type === "checkbox") {
          if (parseCheckboxSelections(raw).length === 0) {
            return `Please select at least one option for "${f.label}".`;
          }
        } else if (!raw) {
          return `Please fill out "${f.label}".`;
        }
      }
      if (!raw) continue;
      if (
        (f.type === "phone" || f.mapTo === "phone") &&
        raw.replace(/\D/g, "").length < 6
      ) {
        return `"${f.label}" must contain at least 6 digits.`;
      }
      if (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
        return `Please enter a valid email address for "${f.label}".`;
      }
    }
    return null;
  };

  const handleAdvanceStep = () => {
    const err = validateFieldsSubset(visibleFields);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError(null);
    setStepIndex((i) => Math.min(totalSteps - 1, i + 1));
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (customModeActive) {
      syncCustomInputs();
      onSubmit(e);
      return;
    }
    if (isMultiStep && safeStepIndex < totalSteps - 1) {
      handleAdvanceStep();
      return;
    }
    const err = validateFieldsSubset(visibleFields);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError(null);
    onSubmit(e);
  };

  const surfaceClasses =
    tone === "dark"
      ? "border-slate-800 bg-slate-950 text-slate-50"
      : tone === "warm"
        ? "border-amber-200/80 bg-[#fffcf5] text-stone-900"
        : "border-slate-200 bg-white text-slate-900";

  const mutedTextClass =
    tone === "dark"
      ? "text-slate-300"
      : tone === "warm"
        ? "text-stone-600"
        : "text-slate-600";

  const inputSurfaceClass =
    tone === "dark"
      ? "border-slate-700 bg-slate-900 text-slate-50 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50"
      : tone === "warm"
        ? "border-stone-300 bg-white text-stone-900 placeholder:text-stone-400 dark:border-stone-300 dark:bg-white dark:text-stone-900"
        : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 dark:border-slate-300 dark:bg-white dark:text-slate-900";

  const renderFieldLabel = (field: CrmFormFieldSpec, htmlForId?: string) => (
    <CanvaInlineText
      enabled={canDirectEdit}
      selected={selectedElementId === `label_${field.id}`}
      label="Field Label"
      value={field.label}
      onSelect={() => onSelectElement?.(field.id)}
      onCommit={(val) =>
        onUpdateField?.(field.id, { label: val.trim() || field.label })
      }
      className="inline-block max-w-full"
    >
      <Label htmlFor={htmlForId} className="text-sm font-medium">
        {field.label}
        {field.required && <span className="ml-0.5 text-destructive">*</span>}
      </Label>
    </CanvaInlineText>
  );

  const renderEditableFieldShell = (
    field: CrmFormFieldSpec,
    content: React.ReactNode,
  ) => {
    if (!canDirectEdit) return content;
    const overallIdx = fields.findIndex((f) => f.id === field.id);
    const isSelected = selectedElementId === field.id;
    return (
      <div
        key={field.id}
        onClick={(e) => {
          e.stopPropagation();
          onSelectElement?.(field.id);
        }}
        className={cn(
          "group/formfield relative -mx-2 rounded-xl p-2 transition-all",
          isSelected
            ? "bg-blue-600/[0.06] ring-2 ring-blue-600"
            : "hover:bg-blue-600/[0.03] hover:ring-1 hover:ring-blue-500/50",
        )}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "absolute -top-3.5 right-2 z-20 flex items-center gap-0.5 rounded-full border border-blue-500/40 bg-background/95 px-1.5 py-0.5 text-foreground shadow-md backdrop-blur transition-opacity",
            isSelected
              ? "opacity-100"
              : "pointer-events-none opacity-0 group-hover/formfield:pointer-events-auto group-hover/formfield:opacity-100",
          )}
        >
          <button
            type="button"
            disabled={overallIdx <= 0}
            title="Move field up"
            onClick={() => onMoveField?.(field.id, -1)}
            className="cursor-pointer rounded-full p-1 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowUp className="size-3" />
          </button>
          <button
            type="button"
            disabled={overallIdx < 0 || overallIdx >= fields.length - 1}
            title="Move field down"
            onClick={() => onMoveField?.(field.id, 1)}
            className="cursor-pointer rounded-full p-1 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowDown className="size-3" />
          </button>
          <button
            type="button"
            title={field.required ? "Mark optional" : "Mark required"}
            onClick={() => onUpdateField?.(field.id, { required: !field.required })}
            className={cn(
              "cursor-pointer rounded-full p-1 transition-colors",
              field.required
                ? "bg-blue-600/15 text-blue-600 dark:text-blue-400"
                : "hover:bg-muted text-muted-foreground",
            )}
          >
            <Asterisk className="size-3" />
          </button>
          <button
            type="button"
            title="Duplicate field"
            onClick={() => onDuplicateField?.(field.id)}
            className="cursor-pointer rounded-full p-1 hover:bg-muted"
          >
            <Copy className="size-3" />
          </button>
          <ConfirmDeleteButton
            itemName={field.label}
            itemType="field"
            title={`Remove "${field.label}"?`}
            description="This removes the question from this form. You can undo anytime with the top Undo button."
            ariaLabel={`Remove ${field.label}`}
            onConfirm={() => onRemoveField?.(field.id)}
            variant="ghost"
            size="icon"
            className="size-6 rounded-full text-destructive hover:bg-destructive/15"
          />
        </div>
        {content}
      </div>
    );
  };

  const headerBlock = (
    <div className={cn("space-y-2", layout === "compact" ? "space-y-1" : "space-y-2.5")}>
      {(design?.badgeText || canDirectEdit) && (
        <CanvaInlineText
          enabled={canDirectEdit}
          selected={selectedElementId === "badgeText"}
          label="Badge"
          value={design?.badgeText ?? ""}
          placeholder="e.g. Fast Quote"
          onSelect={() => onSelectElement?.("badgeText")}
          onCommit={(val) => onUpdateFormMeta?.({ badgeText: val.trim() })}
          className="inline-block"
        >
          {design?.badgeText ? (
            <Badge
              variant="outline"
              style={{ borderColor: `${accent}55`, color: accent, backgroundColor: `${accent}14` }}
              className="gap-1 text-[11px] font-medium"
            >
              <Sparkles className="size-3" />
              {design.badgeText}
            </Badge>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-current/25 px-2.5 py-0.5 text-[11px] opacity-60">
              <Plus className="size-3" />
              Add badge
            </span>
          )}
        </CanvaInlineText>
      )}
      <CanvaInlineText
        enabled={canDirectEdit}
        selected={selectedElementId === "title"}
        label="Form Title"
        value={title || "Untitled Form"}
        onSelect={() => onSelectElement?.("title")}
        onCommit={(val) =>
          onUpdateFormMeta?.({ title: val.trim() || "Untitled Form" })
        }
      >
        <h2
          className={cn(
            "font-semibold tracking-tight",
            layout === "compact" ? "text-lg" : "text-xl sm:text-2xl",
          )}
        >
          {title || "Untitled Form"}
        </h2>
      </CanvaInlineText>
      {(description || canDirectEdit) && (
        <CanvaInlineText
          enabled={canDirectEdit}
          selected={selectedElementId === "description"}
          label="Form Description"
          value={description ?? ""}
          multiline
          placeholder="Add a short subtitle or instruction..."
          onSelect={() => onSelectElement?.("description")}
          onCommit={(val) => onUpdateFormMeta?.({ description: val.trim() })}
        >
          <p
            className={cn(
              "text-sm leading-relaxed",
              description ? mutedTextClass : "italic opacity-45",
            )}
          >
            {description || "Double-click to add a short subtitle..."}
          </p>
        </CanvaInlineText>
      )}
      {design?.heroHighlight && (
        <CanvaInlineText
          enabled={canDirectEdit}
          selected={selectedElementId === "heroHighlight"}
          label="Trust Highlight"
          value={design.heroHighlight}
          onSelect={() => onSelectElement?.("heroHighlight")}
          onCommit={(val) =>
            onUpdateFormMeta?.({ heroHighlight: val.trim() })
          }
        >
          <div
            style={{ borderColor: `${accent}44`, backgroundColor: `${accent}10` }}
            className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs"
          >
            <CheckCircle2 style={{ color: accent }} className="mt-0.5 size-3.5 shrink-0" />
            <span>{design.heroHighlight}</span>
          </div>
        </CanvaInlineText>
      )}
    </div>
  );

  return (
    <div
      onClick={() => {
        if (canDirectEdit) onSelectElement?.(null);
      }}
      className={cn(
        "rounded-2xl border shadow-sm transition-colors",
        surfaceClasses,
        layout === "compact" ? "p-4 sm:p-5" : "p-5 sm:p-7",
        className,
      )}
    >
      <div
        className={cn(
          layout === "split_hero"
            ? "grid gap-6 md:grid-cols-5 md:items-start"
            : "space-y-5",
        )}
      >
        {layout === "split_hero" && (
          <div className="space-y-4 md:col-span-2 md:pt-1">{headerBlock}</div>
        )}

        <div className={cn(layout === "split_hero" ? "md:col-span-3" : "")}>
          {layout !== "split_hero" && !customModeActive && (
            <div className="mb-4">{headerBlock}</div>
          )}

          {isMultiStep && !customModeActive && (
            <div className="mb-4 space-y-1.5">
              <div className={cn("flex items-center justify-between text-xs font-medium", mutedTextClass)}>
                <span>
                  Step {safeStepIndex + 1} of {totalSteps}
                </span>
                <span>{Math.round(((safeStepIndex + 1) / totalSteps) * 100)}%</span>
              </div>
              <div
                className={cn(
                  "h-1.5 w-full overflow-hidden rounded-full",
                  tone === "dark" ? "bg-slate-800" : "bg-slate-200",
                )}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${((safeStepIndex + 1) / totalSteps) * 100}%`,
                    backgroundColor: accent,
                  }}
                />
              </div>
            </div>
          )}

          <form onSubmit={handleFormSubmit} className="space-y-4">
            {customModeActive ? (
              <div className="space-y-4">
                {sanitizedCustomCss && (
                  <style>{sanitizedCustomCss}</style>
                )}
                <div
                  ref={customHostRef}
                  className="omni-custom-form-host"
                  onInput={syncCustomInputs}
                  onChange={syncCustomInputs}
                  dangerouslySetInnerHTML={{ __html: sanitizedCustomHtml }}
                />
              </div>
            ) : (
              visibleFields.map((field) => {
                const currentValue =
                  values[field.id] ??
                  (field.defaultValue !== undefined ? String(field.defaultValue) : "");

                if (field.type === "checkbox") {
                  const selectedList = parseCheckboxSelections(currentValue);
                  const toggleOption = (opt: string) => {
                    const exists = selectedList.includes(opt);
                    const next = exists
                      ? selectedList.filter((item) => item !== opt)
                      : [...selectedList, opt];
                    onChange(field.id, next.join(", "));
                    if (stepError) setStepError(null);
                  };
                  return renderEditableFieldShell(
                    field,
                    <div key={field.id} className="space-y-2">
                      {renderFieldLabel(field)}
                      {field.helpText && (
                        <p className={cn("text-xs", mutedTextClass)}>{field.helpText}</p>
                      )}
                      <div className="space-y-2">
                        {(field.options ?? []).map((opt) => {
                          const checked = selectedList.includes(opt);
                          const optPrice = field.optionPrices?.[opt];
                          const priceBadge =
                            typeof optPrice === "number" && Number.isFinite(optPrice)
                              ? field.pricingMode === "multiplier"
                                ? `×${optPrice}`
                                : optPrice > 0
                                  ? `+${formatCurrencyAmount(optPrice, quote.currency)}`
                                  : "Included"
                              : null;
                          return (
                            <label
                              key={opt}
                              style={
                                checked
                                  ? { borderColor: accent, backgroundColor: `${accent}10` }
                                  : undefined
                              }
                              className={cn(
                                "flex cursor-pointer items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-xs font-medium transition",
                                tone === "dark"
                                  ? "border-slate-700 bg-slate-900/70 text-slate-100 hover:border-slate-500"
                                  : tone === "warm"
                                    ? "border-amber-200 bg-white text-stone-900 hover:border-amber-300"
                                    : "border-slate-200 bg-slate-50/70 text-slate-900 hover:border-slate-300 hover:bg-slate-100/70",
                              )}
                            >
                              <span className="flex items-center gap-2.5">
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={() => toggleOption(opt)}
                                />
                                <span>{opt}</span>
                              </span>
                              {priceBadge && (
                                <span
                                  style={checked ? { color: accent } : undefined}
                                  className={cn(
                                    "shrink-0 text-[11px] font-semibold tabular-nums",
                                    !checked && mutedTextClass,
                                  )}
                                >
                                  {priceBadge}
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </div>,
                  );
                }

              if (field.type === "slider") {
                const min = field.min ?? 1;
                const max = field.max ?? 100;
                const step = field.step ?? 1;
                const numeric =
                  currentValue !== "" && Number.isFinite(Number(currentValue))
                    ? Number(currentValue)
                    : min;

                return renderEditableFieldShell(
                  field,
                  <div key={field.id} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      {renderFieldLabel(field, `field-${field.id}`)}
                      <span
                        style={{ color: accent }}
                        className="text-sm font-semibold tabular-nums"
                      >
                        {numeric}
                        {field.unitLabel ? ` ${field.unitLabel}` : ""}
                      </span>
                    </div>
                    <input
                      id={`field-${field.id}`}
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={numeric}
                      onChange={(e) => onChange(field.id, e.target.value)}
                      style={{ accentColor: accent }}
                      className="h-2 w-full cursor-pointer rounded-lg accent-primary"
                    />
                    <div className={cn("flex justify-between text-[11px]", mutedTextClass)}>
                      <span>
                        {min}
                        {field.unitLabel ? ` ${field.unitLabel}` : ""}
                      </span>
                      {field.helpText && <span>{field.helpText}</span>}
                      <span>
                        {max}
                        {field.unitLabel ? ` ${field.unitLabel}` : ""}
                      </span>
                    </div>
                  </div>,
                );
              }

              if (field.type === "radio") {
                return renderEditableFieldShell(
                  field,
                  <div key={field.id} className="space-y-2">
                    {renderFieldLabel(field)}
                    {field.helpText && (
                      <p className={cn("text-xs", mutedTextClass)}>{field.helpText}</p>
                    )}
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(field.options ?? []).map((opt) => {
                        const selected = currentValue === opt;
                        const optPrice = field.optionPrices?.[opt];
                        const priceBadge =
                          typeof optPrice === "number" && Number.isFinite(optPrice)
                            ? field.pricingMode === "multiplier"
                              ? `×${optPrice}`
                              : optPrice > 0
                                ? `+${formatCurrencyAmount(optPrice, quote.currency)}`
                                : "Included"
                            : null;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => onChange(field.id, opt)}
                            style={
                              selected
                                ? { borderColor: accent, backgroundColor: `${accent}16` }
                                : undefined
                            }
                            className={cn(
                              "flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition",
                              selected
                                ? "ring-1"
                                : tone === "dark"
                                  ? "border-slate-700 bg-slate-900/70 text-slate-100 hover:border-slate-500"
                                  : tone === "warm"
                                    ? "border-amber-200 bg-white text-stone-900 hover:border-amber-300"
                                    : "border-slate-300 bg-slate-50 text-slate-900 hover:border-slate-400 hover:bg-slate-100",
                            )}
                          >
                            <span className="truncate">{opt}</span>
                            {priceBadge && (
                              <span
                                style={selected ? { color: accent } : undefined}
                                className={cn(
                                  "shrink-0 text-[11px] font-semibold tabular-nums",
                                  !selected && mutedTextClass,
                                )}
                              >
                                {priceBadge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>,
                );
              }

              return renderEditableFieldShell(
                field,
                <div key={field.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    {renderFieldLabel(field, `field-${field.id}`)}
                    {field.unitLabel && (
                      <span className={cn("text-xs", mutedTextClass)}>{field.unitLabel}</span>
                    )}
                  </div>
                  {field.type === "textarea" ? (
                    <Textarea
                      id={`field-${field.id}`}
                      required={field.required}
                      rows={3}
                      placeholder={field.placeholder ?? ""}
                      value={currentValue}
                      onChange={(e) => onChange(field.id, e.target.value)}
                      className={inputSurfaceClass}
                    />
                  ) : field.type === "select" ? (
                    <Select
                      value={currentValue}
                      onValueChange={(val) => onChange(field.id, val)}
                    >
                      <SelectTrigger id={`field-${field.id}`} className={inputSurfaceClass}>
                        <SelectValue
                          placeholder={field.placeholder || `Choose ${field.label}`}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {(field.options ?? []).map((opt) => {
                          const optPrice = field.optionPrices?.[opt];
                          const extra =
                            typeof optPrice === "number" && Number.isFinite(optPrice)
                              ? field.pricingMode === "multiplier"
                                ? ` (×${optPrice})`
                                : optPrice > 0
                                  ? ` (+${formatCurrencyAmount(optPrice, quote.currency)})`
                                  : ""
                              : "";
                          return (
                            <SelectItem key={opt} value={opt}>
                              {opt}
                              {extra}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  ) : field.type === "file" ? (
                    <div className="space-y-1.5">
                      <Input
                        id={`field-${field.id}`}
                        type="file"
                        accept="image/*,.pdf"
                        required={field.required && !currentValue}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) {
                            onChange(field.id, "");
                            return;
                          }
                          if (file.size > 1_500_000) {
                            onChange(field.id, `${file.name} (${Math.round(file.size / 1024)} KB)`);
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () => {
                            const result = typeof reader.result === "string" ? reader.result : file.name;
                            onChange(field.id, `${file.name}::${result.slice(0, 12000)}`);
                          };
                          if (file.type.startsWith("image/")) {
                            reader.readAsDataURL(file);
                          } else {
                            onChange(field.id, `${file.name} (${Math.round(file.size / 1024)} KB)`);
                          }
                        }}
                        className={cn("cursor-pointer file:mr-2 file:rounded file:border-0 file:bg-primary/10 file:px-2 file:py-0.5 file:text-xs file:font-medium file:text-primary", inputSurfaceClass)}
                      />
                      {currentValue && (
                        <p className={cn("text-[11px]", mutedTextClass)}>
                          Attached: {currentValue.split("::")[0]}
                        </p>
                      )}
                    </div>
                  ) : (
                    <Input
                      id={`field-${field.id}`}
                      type={
                        field.type === "email"
                          ? "email"
                          : field.type === "phone"
                            ? "tel"
                            : field.type === "number"
                              ? "number"
                              : field.type === "date"
                                ? "date"
                                : field.type === "datetime"
                                  ? "datetime-local"
                                  : field.type === "url"
                                    ? "url"
                                    : "text"
                      }
                      min={field.type === "number" ? field.min : undefined}
                      max={field.type === "number" ? field.max : undefined}
                      step={field.type === "number" ? field.step : undefined}
                      required={field.required}
                      placeholder={
                        field.placeholder ??
                        (field.type === "url" ? "https://example.com" : "")
                      }
                      value={currentValue}
                      onChange={(e) => onChange(field.id, e.target.value)}
                      className={inputSurfaceClass}
                    />
                  )}
                  {field.helpText && (
                    <p className={cn("text-[11px]", mutedTextClass)}>{field.helpText}</p>
                  )}
                </div>,
              );
              })
            )}

            {canDirectEdit && onAddField && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAddField();
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed py-2 text-xs font-medium transition-colors",
                  tone === "dark"
                    ? "border-slate-700 text-slate-300 hover:border-blue-500 hover:bg-blue-600/10 hover:text-white"
                    : "border-slate-300 text-slate-600 hover:border-blue-600 hover:bg-blue-600/5 hover:text-blue-600",
                )}
              >
                <Plus className="size-3.5" />
                <span>Add Field on Canvas</span>
              </button>
            )}

            {quote.enabled && (!isMultiStep || safeStepIndex === totalSteps - 1) && (
              <div
                style={{ borderColor: `${accent}55`, backgroundColor: `${accent}12` }}
                className="space-y-2 rounded-xl border p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-medium">
                    <Calculator style={{ color: accent }} className="size-3.5" />
                    {design?.estimateLabel?.trim() || "Estimated Quote"}
                  </span>
                  <span
                    style={{ color: accent }}
                    className="text-base font-bold tabular-nums sm:text-lg"
                  >
                    {estimateText || formatCurrencyAmount(0, quote.currency)}
                  </span>
                </div>
                {design?.showBreakdown !== false && quote.breakdown.length > 0 && (
                  <div
                    className={cn(
                      "space-y-1 border-t pt-2 text-[11px]",
                      tone === "dark" ? "border-slate-800 text-slate-300" : "border-border/60 text-muted-foreground",
                    )}
                  >
                    {quote.breakdown.map((line, i) => (
                      <div key={`${line.label}-${i}`} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {line.label}
                          {line.detail ? ` · ${line.detail}` : ""}
                        </span>
                        <span className="shrink-0 font-medium tabular-nums">
                          {formatCurrencyAmount(line.amount, quote.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(stepError || submitError) && (
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {stepError ?? submitError}
              </p>
            )}

            {unbundledConsent?.enabled &&
              (!isMultiStep || customModeActive || safeStepIndex === totalSteps - 1) && (
                <div className="space-y-2 rounded-lg border border-black/10 bg-black/[0.02] p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
                    Privacy &amp; Data Consent (UU PDP)
                  </p>
                  <label className="flex cursor-pointer items-start gap-2">
                    <Checkbox
                      checked={Boolean(consentState?.serviceAccepted)}
                      onCheckedChange={(checked) =>
                        onConsentChange?.({
                          serviceAccepted: Boolean(checked),
                          marketingAccepted: Boolean(consentState?.marketingAccepted),
                          crossBorderAccepted: Boolean(consentState?.crossBorderAccepted),
                        })
                      }
                      className="mt-0.5"
                    />
                    <span className="leading-snug">
                      {unbundledConsent.serviceConsentLabel ||
                        "I consent to my contact details being processed to fulfill this request/booking (UU PDP Law No. 27/2022)."}
                      {unbundledConsent.requireServiceConsent && (
                        <span className="ml-1 text-red-500">*</span>
                      )}
                    </span>
                  </label>
                  {unbundledConsent.marketingConsentEnabled && (
                    <label className="flex cursor-pointer items-start gap-2">
                      <Checkbox
                        checked={Boolean(consentState?.marketingAccepted)}
                        onCheckedChange={(checked) =>
                          onConsentChange?.({
                            serviceAccepted: Boolean(consentState?.serviceAccepted),
                            marketingAccepted: Boolean(checked),
                            crossBorderAccepted: Boolean(consentState?.crossBorderAccepted),
                          })
                        }
                        className="mt-0.5"
                      />
                      <span className="leading-snug">
                        {unbundledConsent.marketingConsentLabel ||
                          "I agree to receive promotional updates and follow-ups via WhatsApp or email (optional)."}
                      </span>
                    </label>
                  )}
                  {unbundledConsent.crossBorderConsentEnabled && (
                    <label className="flex cursor-pointer items-start gap-2">
                      <Checkbox
                        checked={Boolean(consentState?.crossBorderAccepted)}
                        onCheckedChange={(checked) =>
                          onConsentChange?.({
                            serviceAccepted: Boolean(consentState?.serviceAccepted),
                            marketingAccepted: Boolean(consentState?.marketingAccepted),
                            crossBorderAccepted: Boolean(checked),
                          })
                        }
                        className="mt-0.5"
                      />
                      <span className="leading-snug">
                        {unbundledConsent.crossBorderConsentLabel ||
                          "I acknowledge that AI-assisted responses may process inquiry text via secure international cloud sub-processors (Art. 56 UU PDP)."}
                      </span>
                    </label>
                  )}
                </div>
              )}

            {(!customModeActive || !hasCustomSubmitButton) && (
              <div className={cn("flex items-center gap-2", isMultiStep && safeStepIndex > 0 ? "" : "")}>
                {isMultiStep && !customModeActive && safeStepIndex > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setStepError(null);
                      setStepIndex((i) => Math.max(0, i - 1));
                    }}
                    className="cursor-pointer gap-1"
                  >
                    <ChevronLeft className="size-4" />
                    <span>{design?.backButtonText?.trim() || "Back"}</span>
                  </Button>
                )}

                {isMultiStep && !customModeActive && safeStepIndex < totalSteps - 1 ? (
                  <Button
                    type="button"
                    onClick={handleAdvanceStep}
                    style={{ backgroundColor: accent, color: "#ffffff" }}
                    className="flex-1 cursor-pointer gap-1 font-medium hover:opacity-90"
                  >
                    <span>{design?.nextButtonText?.trim() || "Next"}</span>
                    <ChevronRight className="size-4" />
                  </Button>
                ) : canDirectEdit ? (
                  <div className="flex-1">
                    <CanvaInlineText
                      enabled
                      selected={selectedElementId === "submitButton"}
                      label="Button Label"
                      value={submitButtonText || "Submit"}
                      onSelect={() => onSelectElement?.("submitButton")}
                      onCommit={(val) =>
                        onUpdateFormMeta?.({
                          submitButtonText: val.trim() || "Submit",
                        })
                      }
                    >
                      <div
                        style={{ backgroundColor: accent, color: "#ffffff" }}
                        className="flex h-9 w-full items-center justify-center rounded-md px-4 text-sm font-medium shadow-xs"
                      >
                        {submitButtonText ||
                          (previewMode ? "Test Submit Preview" : "Submit")}
                      </div>
                    </CanvaInlineText>
                  </div>
                ) : (
                  <Button
                    type="submit"
                    disabled={submitting}
                    style={{ backgroundColor: accent, color: "#ffffff" }}
                    className="flex-1 cursor-pointer font-medium hover:opacity-90"
                  >
                    {submitting ? (
                      <>
                        <Spinner className="mr-2 size-4" />
                        Submitting...
                      </>
                    ) : (
                      submitButtonText || (previewMode ? "Test Submit Preview" : "Submit")
                    )}
                  </Button>
                )}
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
