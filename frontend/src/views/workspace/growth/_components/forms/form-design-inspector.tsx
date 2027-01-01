import { Code2 } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import {
  buildHtmlFromFields,
  DEFAULT_FORM_CUSTOM_CSS,
  type LeadFormDraftState,
} from "../form-studio-types.ts";
import { ACCENT_SWATCHES } from "./forms-helpers.ts";

export function FormDesignInspector({
  draft,
  onCommitDraftChange,
}: {
  draft: LeadFormDraftState;
  onCommitDraftChange: (
    updater: (prev: LeadFormDraftState) => LeadFormDraftState,
  ) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-lg border bg-card p-3.5 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">Form Mode</Label>
          <Select
            value={draft.design.mode ?? "form"}
            onValueChange={(v) =>
              onCommitDraftChange((prev) => ({
                ...prev,
                design: {
                  ...prev.design,
                  mode: v as "form" | "quote_calculator",
                },
              }))
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="form">Lead Form</SelectItem>
              <SelectItem value="quote_calculator">Quote Calculator</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Card Layout</Label>
          <Select
            value={draft.design.layout ?? "centered"}
            onValueChange={(v) =>
              onCommitDraftChange((prev) => ({
                ...prev,
                design: {
                  ...prev.design,
                  layout: v as "centered" | "split_hero" | "compact",
                },
              }))
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="centered">Centered</SelectItem>
              <SelectItem value="split_hero">Split Hero</SelectItem>
              <SelectItem value="compact">Compact</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Surface Tone</Label>
          <Select
            value={draft.design.surfaceTone ?? "light"}
            onValueChange={(v) =>
              onCommitDraftChange((prev) => ({
                ...prev,
                design: {
                  ...prev.design,
                  surfaceTone: v as "light" | "dark" | "warm",
                },
              }))
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="light">Clean White</SelectItem>
              <SelectItem value="dark">Modern Dark</SelectItem>
              <SelectItem value="warm">Warm Cream</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Accent Color</Label>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {ACCENT_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    design: { ...prev.design, accentColor: hex },
                  }))
                }
                style={{ backgroundColor: hex }}
                className={cn(
                  "size-5 cursor-pointer rounded-full border",
                  draft.design.accentColor?.toLowerCase() === hex.toLowerCase()
                    ? "ring-2 ring-primary ring-offset-1"
                    : "",
                )}
                aria-label={`Color ${hex}`}
              />
            ))}
            <Input
              type="color"
              value={draft.design.accentColor ?? "#10b981"}
              onChange={(e) =>
                onCommitDraftChange((prev) => ({
                  ...prev,
                  design: {
                    ...prev.design,
                    accentColor: e.target.value,
                  },
                }))
              }
              className="h-6 w-8 cursor-pointer p-0.5"
              aria-label="Custom color"
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Badge Text</Label>
          <Input
            value={draft.design.badgeText ?? ""}
            onChange={(e) =>
              onCommitDraftChange((prev) => ({
                ...prev,
                design: { ...prev.design, badgeText: e.target.value },
              }))
            }
            placeholder="Optional badge..."
            className="h-8 text-xs"
          />
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Hero Highlight</Label>
          <Input
            value={draft.design.heroHighlight ?? ""}
            onChange={(e) =>
              onCommitDraftChange((prev) => ({
                ...prev,
                design: {
                  ...prev.design,
                  heroHighlight: e.target.value,
                },
              }))
            }
            placeholder="Value proposition bullet..."
            className="h-8 text-xs"
          />
        </div>
      </div>

      {draft.design.mode === "quote_calculator" && (
        <div className="grid gap-3 rounded-lg border bg-card p-3.5 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs">Currency</Label>
            <Input
              value={draft.design.currency ?? "IDR"}
              onChange={(e) =>
                onCommitDraftChange((prev) => ({
                  ...prev,
                  design: {
                    ...prev.design,
                    currency: e.target.value.toUpperCase(),
                  },
                }))
              }
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Base Package Price</Label>
            <Input
              type="number"
              value={draft.design.basePrice ?? 0}
              onChange={(e) =>
                onCommitDraftChange((prev) => ({
                  ...prev,
                  design: {
                    ...prev.design,
                    basePrice: Number(e.target.value) || 0,
                  },
                }))
              }
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Estimate Label</Label>
            <Input
              value={draft.design.estimateLabel ?? "Estimated Quote"}
              onChange={(e) =>
                onCommitDraftChange((prev) => ({
                  ...prev,
                  design: {
                    ...prev.design,
                    estimateLabel: e.target.value,
                  },
                }))
              }
              className="h-8 text-xs"
            />
          </div>
          <div className="flex items-center justify-between pt-4">
            <Label className="text-xs">Show breakdown</Label>
            <Switch
              checked={draft.design.showBreakdown !== false}
              onCheckedChange={(checked) =>
                onCommitDraftChange((prev) => ({
                  ...prev,
                  design: { ...prev.design, showBreakdown: checked },
                }))
              }
            />
          </div>
        </div>
      )}

      {/* Custom HTML / CSS (Power Users — collapsed when off) */}
      <div className="space-y-3 rounded-xl border border-border/70 bg-card p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold">Custom HTML &amp; CSS</p>
            <p className="text-[11px] text-muted-foreground">
              Optional — override the form layout with your own code or ask AI from the header.
            </p>
          </div>
          <Switch
            checked={Boolean(draft.design.useCustomCode)}
            onCheckedChange={(checked) =>
              onCommitDraftChange((prev) => ({
                ...prev,
                design: {
                  ...prev.design,
                  useCustomCode: checked,
                  customHtml:
                    checked && !prev.design.customHtml?.trim()
                      ? buildHtmlFromFields(prev)
                      : prev.design.customHtml,
                  customCss:
                    checked && !prev.design.customCss?.trim()
                      ? DEFAULT_FORM_CUSTOM_CSS
                      : prev.design.customCss,
                },
              }))
            }
            aria-label="Enable custom HTML mode"
          />
        </div>

        {draft.design.useCustomCode && (
          <div className="space-y-2.5 border-t border-border/60 pt-3">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 cursor-pointer rounded-lg text-xs"
              onClick={() =>
                onCommitDraftChange((prev) => ({
                  ...prev,
                  design: {
                    ...prev.design,
                    useCustomCode: true,
                    customHtml: buildHtmlFromFields(prev),
                    customCss:
                      prev.design.customCss?.trim() || DEFAULT_FORM_CUSTOM_CSS,
                  },
                }))
              }
            >
              <Code2 className="mr-1.5 size-3" />
              Rebuild HTML from current questions
            </Button>

            <div className="space-y-1">
              <Label className="text-[11px]">Custom HTML</Label>
              <Textarea
                rows={8}
                value={draft.design.customHtml ?? ""}
                onChange={(e) =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    design: {
                      ...prev.design,
                      customHtml: e.target.value,
                    },
                  }))
                }
                className="font-mono text-[11px]"
                placeholder="<div class='omni-custom-card'>...</div>"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Custom CSS</Label>
              <Textarea
                rows={5}
                value={draft.design.customCss ?? ""}
                onChange={(e) =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    design: {
                      ...prev.design,
                      customCss: e.target.value,
                    },
                  }))
                }
                className="font-mono text-[11px]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
