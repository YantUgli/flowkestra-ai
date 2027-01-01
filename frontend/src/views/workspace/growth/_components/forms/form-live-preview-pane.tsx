import {
  Monitor,
  MousePointerClick,
  Play,
  Plus,
  Smartphone,
  Sparkles,
  Tablet,
} from "lucide-react";
import type { CrmFormFieldSpec } from "@/convex/lib/crm_form_calc.ts";
import LeadFormRenderer from "@/components/crm/lead-form-renderer.tsx";
import {
  STUDIO_ACTIVE_BTN,
  STUDIO_GREEN_OUTLINE,
} from "@/components/studio-ui.tsx";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";
import type { LeadFormDraftState } from "../form-studio-types.ts";
import {
  type FormViewport,
  type PreviewConsentState,
} from "./forms-helpers.ts";

export function FormLivePreviewPane({
  draft,
  viewport,
  onChangeViewport,
  stepCount,
  aiNotice,
  canUndo,
  dirty,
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
  viewport: FormViewport;
  onChangeViewport: (viewport: FormViewport) => void;
  stepCount: number;
  aiNotice: string | null;
  canUndo: boolean;
  dirty: boolean;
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
  return (
    <div className="min-h-0 overflow-y-auto bg-muted/30 p-4 md:p-6">
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-3">
        {aiNotice && (
          <div className="flex w-full max-w-2xl flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2 text-xs">
            <span className="flex items-center gap-2 font-medium text-foreground">
              <Sparkles className="size-3.5 shrink-0 text-primary" />
              <span>{aiNotice}</span>
            </span>
            <div className="flex items-center gap-1.5">
              {canUndo && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={onUndo}
                  className="h-6 cursor-pointer px-2 text-xs"
                >
                  Undo
                </Button>
              )}
              {dirty && (
                <Button
                  type="button"
                  size="sm"
                  onClick={onSave}
                  disabled={saving}
                  className="h-6 cursor-pointer px-2.5 text-xs"
                >
                  Save
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Calm Single Preview Control Strip (no duplicate Style controls) */}
        <div className="flex w-full max-w-2xl flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/90 px-3 py-1.5">
          {!draft.design.useCustomCode ? (
            <div
              className="inline-flex items-center gap-0.5 rounded-lg bg-muted/40 p-0.5"
              role="group"
              aria-label="Form preview mode"
            >
              <button
                type="button"
                onClick={() => onSetEditDirectly(true)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                  editDirectly
                    ? STUDIO_ACTIVE_BTN
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <MousePointerClick className="size-3" />
                <span>Edit Directly</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetEditDirectly(false);
                  onSelectCanvasElement(null);
                }}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                  !editDirectly
                    ? STUDIO_ACTIVE_BTN
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Play className="size-3" />
                <span>Test Live</span>
              </button>
            </div>
          ) : (
            <span className="text-[11px] font-medium text-muted-foreground">
              Custom HTML/CSS preview
            </span>
          )}

          <div className="flex items-center gap-2">
            {/* Desktop / Tablet / Mobile Switcher */}
            <div
              className="hidden items-center gap-0.5 rounded-lg bg-muted/40 p-0.5 md:inline-flex"
              role="group"
              aria-label="Preview screen size"
            >
              <button
                type="button"
                onClick={() => onChangeViewport("desktop")}
                className={cn(
                  "cursor-pointer rounded-md p-1 transition-colors",
                  viewport === "desktop"
                    ? STUDIO_ACTIVE_BTN
                    : "text-muted-foreground hover:text-foreground",
                )}
                aria-label="Desktop preview"
                title="Desktop"
              >
                <Monitor className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeViewport("tablet")}
                className={cn(
                  "cursor-pointer rounded-md p-1 transition-colors",
                  viewport === "tablet"
                    ? STUDIO_ACTIVE_BTN
                    : "text-muted-foreground hover:text-foreground",
                )}
                aria-label="Tablet preview"
                title="Tablet"
              >
                <Tablet className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeViewport("mobile")}
                className={cn(
                  "cursor-pointer rounded-md p-1 transition-colors",
                  viewport === "mobile"
                    ? STUDIO_ACTIVE_BTN
                    : "text-muted-foreground hover:text-foreground",
                )}
                aria-label="Mobile preview"
                title="Mobile"
              >
                <Smartphone className="size-3.5" />
              </button>
            </div>

            {!draft.design.useCustomCode && editDirectly && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onAddNewField}
                disabled={draft.fields.length >= 30}
                className="h-7 cursor-pointer gap-1 rounded-lg px-2.5 text-[11px]"
              >
                <Plus className="size-3" />
                <span>Question</span>
              </Button>
            )}
          </div>
        </div>

        {previewSubmitNote && (
          <div
            className={cn(
              "w-full max-w-2xl rounded-xl border px-4 py-2.5 text-xs",
              STUDIO_GREEN_OUTLINE,
            )}
          >
            {previewSubmitNote}
          </div>
        )}

        <div
          className={cn(
            "w-full transition-all",
            viewport === "mobile"
              ? "max-w-[390px] rounded-[28px] border-4 border-foreground/15 bg-background p-3 shadow-lg"
              : viewport === "tablet"
                ? "max-w-[600px] rounded-2xl border-2 border-foreground/15 bg-background/70 p-3 shadow-md"
                : "max-w-2xl",
          )}
        >
          <LeadFormRenderer
            title={draft.title || draft.name}
            description={draft.description}
            fields={draft.fields}
            design={draft.design}
            unbundledConsent={draft.unbundledConsent}
            consentState={previewConsent}
            onConsentChange={onChangePreviewConsent}
            submitButtonText={draft.submitButtonText}
            values={previewValues}
            onChange={onChangePreviewValue}
            onSubmit={onPreviewSubmit}
            previewMode
            forceCompactViewport={viewport === "mobile"}
            directEdit={editDirectly && !draft.design.useCustomCode}
            selectedElementId={selectedCanvasId}
            onSelectElement={onSelectCanvasElement}
            onUpdateFormMeta={(patch) =>
              onCommitDraftChange((prev) => ({
                ...prev,
                ...(patch.title !== undefined ? { title: patch.title } : {}),
                ...(patch.description !== undefined
                  ? { description: patch.description }
                  : {}),
                ...(patch.submitButtonText !== undefined
                  ? { submitButtonText: patch.submitButtonText }
                  : {}),
                design: {
                  ...prev.design,
                  ...(patch.badgeText !== undefined
                    ? { badgeText: patch.badgeText }
                    : {}),
                  ...(patch.heroHighlight !== undefined
                    ? { heroHighlight: patch.heroHighlight }
                    : {}),
                },
              }))
            }
            onUpdateField={onUpdateFieldById}
            onMoveField={onMoveFieldById}
            onDuplicateField={onDuplicateFieldById}
            onRemoveField={onRemoveFieldById}
            onAddField={onAddNewField}
          />
        </div>

        <p className="text-center font-mono text-[11px] text-muted-foreground">
          Public URL: /f/{draft.slug}
          {draft.design.formLayout === "multi_step"
            ? ` · Multi-step (${stepCount} steps)`
            : " · Single page"}
          {draft.design.useCustomCode ? " · Custom HTML/CSS Active" : ""}
        </p>
      </div>
    </div>
  );
}
