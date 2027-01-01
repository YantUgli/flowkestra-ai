import { useState } from "react";
import { Clock, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import {
  renderBroadcastMessage,
  type BroadcastFollowUpStep,
} from "./broadcasts-helpers.ts";

export function UnifiedBroadcastPreview({
  activeChannelLabel,
  avatarInitials,
  sampleRecipient,
  previewText,
  followUpSteps,
  selectedTemplateName,
}: {
  activeChannelLabel: string;
  avatarInitials?: string;
  sampleRecipient: { name: string; company?: string };
  previewText: string;
  followUpSteps: BroadcastFollowUpStep[];
  selectedTemplateName?: string | null;
}) {
  const [expandedOpen, setExpandedOpen] = useState(false);

  const initials = (avatarInitials?.trim() || activeChannelLabel.trim() || "WA")
    .slice(0, 2)
    .toUpperCase();
  const firstFollowUp = followUpSteps[0] ?? null;
  const firstFollowUpPreview = firstFollowUp
    ? renderBroadcastMessage(firstFollowUp.messageTemplate, sampleRecipient)
    : "";

  return (
    <section
      aria-label="WhatsApp preview"
      className="mt-2 min-w-0 space-y-2 border-t border-border/60 pt-3"
    >
      {/* Calm Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-[11px] font-semibold text-muted-foreground">
            WhatsApp Preview
          </span>
          <span className="truncate text-[10px] text-muted-foreground/80">
            To: {sampleRecipient.name}
          </span>
        </div>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setExpandedOpen(true)}
          title="Open full WhatsApp preview"
          className="h-6 shrink-0 cursor-pointer gap-1 rounded-md px-1.5 text-[10.5px] font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <Maximize2 className="size-3" />
          <span>Expand</span>
        </Button>
      </div>

      {/* Compact Rail Preview */}
      <div className="w-full min-w-0 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-xs">
        <div className="flex min-w-0 items-center gap-2 border-b border-zinc-800 bg-emerald-950/80 px-2.5 py-2">
          <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-semibold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] font-semibold leading-tight">
              {activeChannelLabel}
            </div>
            <div className="truncate text-[9.5px] text-emerald-300/80">
              {selectedTemplateName
                ? `Template: ${selectedTemplateName}`
                : `Sample: ${sampleRecipient.name}`}
            </div>
          </div>
        </div>

        <div className="space-y-2 bg-zinc-900/70 p-2.5">
          <div className="ml-auto max-w-[94%] rounded-xl rounded-tr-xs bg-emerald-800/85 px-2.5 py-1.5 text-[11px] leading-snug text-zinc-50 shadow-xs">
            <p className="line-clamp-5 whitespace-pre-wrap break-words">
              {previewText || (
                <span className="text-zinc-300/70">
                  Preview will appear here...
                </span>
              )}
            </p>
            <div className="mt-1 text-right text-[9px] text-emerald-200/70">
              Now ✓✓
            </div>
          </div>

          {firstFollowUp && (
            <button
              type="button"
              onClick={() => setExpandedOpen(true)}
              className="flex w-full min-w-0 cursor-pointer flex-col gap-0.5 rounded-lg border border-emerald-500/25 bg-emerald-950/55 px-2.5 py-1.5 text-left transition-colors hover:border-emerald-500/45 hover:bg-emerald-950/75"
            >
              <span className="flex items-center gap-1 text-[10px] font-medium text-emerald-300">
                <Clock className="size-2.5 shrink-0" />
                <span className="truncate">
                  +{followUpSteps.length} follow-up
                  {followUpSteps.length === 1 ? "" : "s"} if no reply
                </span>
              </span>
              <span className="line-clamp-1 break-words text-[10px] text-zinc-300/80">
                +{firstFollowUp.delayHours}h:{" "}
                {firstFollowUpPreview || "Draft follow-up message..."}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Full Preview Modal */}
      <Dialog open={expandedOpen} onOpenChange={setExpandedOpen}>
        <DialogContent className="flex max-h-[85vh] w-[95vw] max-w-lg flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="shrink-0 border-b border-border/70 px-4 py-3 pr-10 text-left">
            <DialogTitle className="truncate text-sm font-semibold">
              WhatsApp Preview
            </DialogTitle>
            <DialogDescription className="text-xs">
              Sample message rendered for {sampleRecipient.name}
              {sampleRecipient.company ? ` (${sampleRecipient.company})` : ""}.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-sm">
              <div className="flex min-w-0 items-center gap-2.5 border-b border-zinc-800 bg-emerald-950/80 px-4 py-3">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-semibold text-white">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold">
                    {activeChannelLabel}
                  </div>
                  <div className="truncate text-[10.5px] text-emerald-300/80">
                    To: {sampleRecipient.name}
                    {selectedTemplateName
                      ? ` · Template: ${selectedTemplateName}`
                      : ""}
                  </div>
                </div>
              </div>

              <div className="space-y-3 bg-zinc-900/70 p-4">
                <div className="ml-auto max-w-[90%] rounded-xl rounded-tr-xs bg-emerald-800/85 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-50 shadow-xs">
                  <p className="whitespace-pre-wrap break-words">
                    {previewText || (
                      <span className="text-zinc-300/70">
                        Preview will appear here...
                      </span>
                    )}
                  </p>
                  <div className="mt-1 text-right text-[9.5px] text-emerald-200/70">
                    Now ✓✓
                  </div>
                </div>

                {followUpSteps.map((step, idx) => (
                  <div
                    key={step.id}
                    className="ml-auto max-w-[90%] rounded-xl rounded-tr-xs border border-emerald-500/30 bg-emerald-950/60 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-100"
                  >
                    <div className="mb-1 flex items-center gap-1 text-[10px] font-medium text-emerald-300">
                      <Clock className="size-2.5 shrink-0" />
                      <span>
                        Follow-up #{idx + 1} · +{step.delayHours}h if no reply
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words">
                      {renderBroadcastMessage(
                        step.messageTemplate,
                        sampleRecipient,
                      ) || (
                        <span className="text-zinc-300/70">
                          Draft follow-up message...
                        </span>
                      )}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
