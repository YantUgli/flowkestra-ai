import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import type { LeadFormDraftState } from "../form-studio-types.ts";
import { FORM_TEMPLATES } from "../form-templates.ts";
import type { PipelineItem } from "./forms-helpers.ts";

export function FormsDialogs({
  pipelines,
  draft,
  templatesOpen,
  onTemplatesOpenChange,
  onApplyTemplate,
  deleteOpen,
  onDeleteOpenChange,
  onConfirmDelete,
  pendingLeaveOpen,
  onClosePendingLeave,
  onConfirmPendingLeave,
}: {
  pipelines: PipelineItem[];
  draft: LeadFormDraftState | null;
  templatesOpen: boolean;
  onTemplatesOpenChange: (open: boolean) => void;
  onApplyTemplate: (next: LeadFormDraftState, label: string) => void;
  deleteOpen: boolean;
  onDeleteOpenChange: (open: boolean) => void;
  onConfirmDelete: () => void;
  pendingLeaveOpen: boolean;
  onClosePendingLeave: () => void;
  onConfirmPendingLeave: () => void;
}) {
  return (
    <>
      {/* Templates Gallery Dialog */}
      <Dialog open={templatesOpen} onOpenChange={onTemplatesOpenChange}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Choose a Form or Quote Template</DialogTitle>
            <DialogDescription>
              Start from a multi-step wizard, instant quote calculator, WhatsApp capture, or blank form. Customize every detail or ask your AI teammate afterward.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {FORM_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() =>
                  onApplyTemplate(tpl.buildDraft(pipelines), tpl.name)
                }
                className="flex cursor-pointer flex-col justify-between rounded-xl border bg-card p-4 text-left transition hover:border-primary hover:bg-primary/5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{tpl.name}</span>
                    <Badge variant="secondary" className="shrink-0 text-[10px]">
                      {tpl.badge}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{tpl.tagline}</p>
                </div>
                <span className="mt-3 text-xs font-medium text-primary">
                  Use this template →
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete / Discard Confirmation */}
      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={onDeleteOpenChange}
        title={draft?.formId ? "Delete Lead Form?" : "Discard Unsaved Draft?"}
        description={
          draft?.formId
            ? `Are you sure you want to delete "${draft.name}" (/f/${draft.slug})? Existing CRM contacts are preserved.`
            : "This unsaved form draft will be discarded."
        }
        confirmLabel={draft?.formId ? "Delete Form" : "Discard"}
        onConfirm={onConfirmDelete}
      />

      <ConfirmDeleteDialog
        open={pendingLeaveOpen}
        onOpenChange={(open) => {
          if (!open) onClosePendingLeave();
        }}
        title="Discard unsaved form changes?"
        description={`You have unsaved edits to "${draft?.name ?? "this form"}". Continue without saving?`}
        confirmLabel="Discard & Continue"
        onConfirm={onConfirmPendingLeave}
      />
    </>
  );
}
