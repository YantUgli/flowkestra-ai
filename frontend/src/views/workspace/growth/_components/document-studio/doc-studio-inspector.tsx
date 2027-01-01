import { useMemo, useState } from "react";
import {
  Check,
  Code2,
  Palette,
  ScanLine,
  Search,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import {
  DOCUMENT_FONT_PAIRS,
  DOCUMENT_SMART_SLOTS,
  DOCUMENT_SPACING_MODES,
  DOCUMENT_STARTER_PRESETS,
  extractCustomMergeKeys,
  sanitizeDocumentAccentColor,
  type DocSmartSlotDef,
  type DocStarterPreset,
  type DocTemplateKind,
  type DocumentRenderBrandKit,
} from "@/lib/document-studio-engine.ts";
import { cn } from "@/lib/utils.ts";
import {
  LANDING_CALM_TAB_ACTIVE,
  LANDING_CALM_TAB_BASE,
  LANDING_CALM_TAB_INACTIVE,
} from "../landing-studio/landing-studio-types.ts";
import {
  DOC_INSPECTOR_TABS,
  extractCurrentAccentFromCss,
  replaceCssAccentVar,
  replaceCssFontPair,
  replaceCssPaddingVars,
  type DocInspectorTab,
  type DocStudioDraft,
} from "./doc-studio-types.ts";

const SLOT_GROUPS: ReadonlyArray<string> = [
  "Company",
  "Document",
  "Customer",
  "Content",
  "Totals & Blocks",
];

const ITEM_ROW_SLOTS: ReadonlyArray<{
  key: string;
  label: string;
  example: string;
}> = [
  { key: "itemNumber", label: "Row # (1, 2…)", example: "1" },
  { key: "itemIndex", label: "Row Index (0, 1…)", example: "0" },
  { key: "itemName", label: "Item Name", example: "Brand Strategy" },
  { key: "itemUnit", label: "Unit", example: "pkg" },
  { key: "itemQty", label: "Qty", example: "2" },
  { key: "itemUnitPrice", label: "Unit Price", example: "Rp 1.250.000" },
  { key: "itemTotal", label: "Row Total", example: "Rp 2.500.000" },
];

const ITEMS_LOOP_SNIPPET = `{{#items}}<tr>
  <td>{{itemNumber}}</td>
  <td>{{itemName}} {{itemUnit}}</td>
  <td>{{itemQty}}</td>
  <td>{{itemUnitPrice}}</td>
  <td>{{itemTotal}}</td>
</tr>{{/items}}`;

const ACCENT_SWATCHES = [
  "#2563eb",
  "#0f766e",
  "#1e293b",
  "#7c3aed",
  "#b45309",
  "#be123c",
];

export type DocStudioInspectorProps = {
  draft: DocStudioDraft;
  brandKit: DocumentRenderBrandKit;
  activeTab: DocInspectorTab;
  onActiveTabChange: (tab: DocInspectorTab) => void;
  codeDrawerOpen: boolean;
  isViewer: boolean;
  onChangeDraft: (updater: (prev: DocStudioDraft) => DocStudioDraft) => void;
  onSwitchStarter: (preset: DocStarterPreset) => void;
  onOpenCodeDrawer: () => void;
  onInsertSlotIntoCode: (slotToken: string) => void;
  onAskGiaWithPrompt?: (prompt: string) => void;
  onOpenMatchStyle?: () => void;
  onClose?: () => void;
};

export function DocStudioInspector({
  draft,
  brandKit,
  activeTab,
  onActiveTabChange,
  codeDrawerOpen,
  isViewer,
  onChangeDraft,
  onSwitchStarter,
  onOpenCodeDrawer,
  onInsertSlotIntoCode,
  onAskGiaWithPrompt,
  onOpenMatchStyle,
  onClose,
}: DocStudioInspectorProps) {
  const [slotSearch, setSlotSearch] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pendingStarter, setPendingStarter] = useState<DocStarterPreset | null>(
    null,
  );
  const [spacingMode, setSpacingMode] = useState<
    "compact" | "comfortable" | "spacious"
  >("comfortable");

  const currentAccent = extractCurrentAccentFromCss(
    draft.designCss,
    brandKit.accentColor,
  );
  const brandAccent = sanitizeDocumentAccentColor(brandKit.accentColor);

  const filteredSlots = useMemo(() => {
    const q = slotSearch.trim().toLowerCase();
    if (!q) return DOCUMENT_SMART_SLOTS;
    return DOCUMENT_SMART_SLOTS.filter((slot) =>
      `${slot.key} ${slot.label} ${slot.group}`.toLowerCase().includes(q),
    );
  }, [slotSearch]);

  const customMergeKeys = useMemo(
    () => extractCustomMergeKeys(draft.designHtml),
    [draft.designHtml],
  );

  const sampleValueMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of draft.sampleMergeValues) {
      map.set(entry.key, entry.value);
    }
    return map;
  }, [draft.sampleMergeValues]);

  const handleAccentChange = (hex: string) => {
    if (isViewer) return;
    const clean = sanitizeDocumentAccentColor(hex);
    onChangeDraft((prev) => ({
      ...prev,
      designCss: replaceCssAccentVar(prev.designCss, clean),
    }));
  };

  const handleFontPairSelect = (pair: (typeof DOCUMENT_FONT_PAIRS)[number]) => {
    if (isViewer) return;
    onChangeDraft((prev) => ({
      ...prev,
      designGoogleFonts: [...pair.googleFonts],
      designCss: replaceCssFontPair(
        prev.designCss,
        pair.headingFont,
        pair.bodyFont,
      ),
    }));
  };

  const handleSpacingSelect = (
    mode: (typeof DOCUMENT_SPACING_MODES)[number],
  ) => {
    if (isViewer) return;
    setSpacingMode(mode.id);
    onChangeDraft((prev) => ({
      ...prev,
      designCss: replaceCssPaddingVars(prev.designCss, mode.padY, mode.padX),
    }));
  };

  const filteredItemRowSlots = useMemo(() => {
    const q = slotSearch.trim().toLowerCase();
    if (!q) return ITEM_ROW_SLOTS;
    return ITEM_ROW_SLOTS.filter((slot) =>
      `item row ${slot.key} ${slot.label}`.toLowerCase().includes(q),
    );
  }, [slotSearch]);

  const handleCopyToken = async (key: string, token: string) => {
    if (codeDrawerOpen && !isViewer) {
      onInsertSlotIntoCode(token);
      toast.success(`Inserted ${key} snippet at cursor`);
      return;
    }
    try {
      await navigator.clipboard.writeText(token);
      setCopiedKey(key);
      toast.success(`Copied ${key === "itemsLoop" ? "{{#items}}…{{/items}}" : token}`);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      toast.success(`Snippet ready: ${token.slice(0, 32)}…`);
    }
  };

  const handleSlotClick = async (slot: DocSmartSlotDef) => {
    const token = `{{${slot.key}}}`;
    await handleCopyToken(slot.key, token);
  };

  const handleCustomValueChange = (key: string, value: string) => {
    if (isViewer) return;
    onChangeDraft((prev) => {
      const next = prev.sampleMergeValues.filter((e) => e.key !== key);
      if (value.length > 0) {
        next.push({ key, value: value.slice(0, 400) });
      }
      return { ...prev, sampleMergeValues: next };
    });
  };

  const activeFontHeading = draft.designGoogleFonts[0] ?? "Plus Jakarta Sans";

  return (
    <>
      <aside
        aria-label="Document Studio Inspector"
        className="flex h-full w-[308px] shrink-0 flex-col overflow-hidden border-l border-border/70 bg-card/85 @[760px]:w-[324px]"
      >
        {/* Calm Left Blue-Strip Pill tab strip + Close button (matching Landing Page Inspector) */}
        <div
          role="tablist"
          aria-label="Inspector sections"
          className="flex shrink-0 items-center gap-1 border-b border-border/60 p-2"
        >
          {DOC_INSPECTOR_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onActiveTabChange(tab.id)}
                className={cn(
                  LANDING_CALM_TAB_BASE,
                  "flex-1 justify-center px-1.5 text-[11px]",
                  active
                    ? LANDING_CALM_TAB_ACTIVE
                    : LANDING_CALM_TAB_INACTIVE,
                )}
              >
                {tab.label}
              </button>
            );
          })}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Inspector"
              title="Close Inspector"
              className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5">
          {activeTab === "design" && (
            <>
              {/* Match a Style from Photo / PDF */}
              {onOpenMatchStyle && (
                <button
                  type="button"
                  disabled={isViewer}
                  onClick={onOpenMatchStyle}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2.5 text-left transition-colors hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    <ScanLine className="size-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground">
                      Match a Style (Photo / PDF)
                    </p>
                    <p className="truncate text-[10.5px] text-muted-foreground">
                      Copy artwork, colors &amp; fonts into Smart Slots
                    </p>
                  </div>
                </button>
              )}

              {/* Accent Color */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-semibold text-foreground">
                    Accent Color
                  </Label>
                  <button
                    type="button"
                    disabled={isViewer}
                    onClick={() => handleAccentChange(brandAccent)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary transition-colors hover:bg-primary/15 disabled:opacity-50"
                  >
                    <Palette className="size-2.5" />
                    <span>Use Brand Kit Color</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {ACCENT_SWATCHES.map((hex) => {
                    const selected =
                      currentAccent.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        disabled={isViewer}
                        aria-label={`Accent color ${hex}`}
                        onClick={() => handleAccentChange(hex)}
                        className={cn(
                          "flex size-7 cursor-pointer items-center justify-center rounded-full border transition-transform hover:scale-105 disabled:opacity-50",
                          selected
                            ? "border-foreground ring-2 ring-primary/40"
                            : "border-black/15 dark:border-white/20",
                        )}
                        style={{ backgroundColor: hex }}
                      >
                        {selected && (
                          <Check className="size-3 text-white drop-shadow" />
                        )}
                      </button>
                    );
                  })}
                  <label className="relative flex size-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-border bg-card text-[10px] text-muted-foreground hover:border-primary/60">
                    <input
                      type="color"
                      disabled={isViewer}
                      value={/^#[0-9a-fA-F]{6}$/.test(currentAccent) ? currentAccent : "#2563eb"}
                      onChange={(e) => handleAccentChange(e.target.value)}
                      aria-label="Pick custom accent color"
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                    +
                  </label>
                </div>
              </div>

              {/* Font Pair */}
              <div className="space-y-2 border-t border-border/60 pt-3.5">
                <Label className="text-xs font-semibold text-foreground">
                  Typography Pair
                </Label>
                <div className="space-y-1.5">
                  {DOCUMENT_FONT_PAIRS.map((pair) => {
                    const active = activeFontHeading === pair.headingFont;
                    return (
                      <button
                        key={pair.id}
                        type="button"
                        disabled={isViewer}
                        onClick={() => handleFontPairSelect(pair)}
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-colors disabled:opacity-50",
                          active
                            ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                            : "border-border/50 bg-card/50 hover:bg-foreground/5",
                        )}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-foreground">
                            {pair.label}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {pair.description}
                          </p>
                        </div>
                        {active && (
                          <Check className="size-3.5 shrink-0 text-primary" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Paper Spacing */}
              <div className="space-y-2 border-t border-border/60 pt-3.5">
                <Label className="text-xs font-semibold text-foreground">
                  Page Margins &amp; Breathing Room
                </Label>
                <div className="grid grid-cols-3 gap-1">
                  {DOCUMENT_SPACING_MODES.map((mode) => {
                    const active = spacingMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        disabled={isViewer}
                        onClick={() => handleSpacingSelect(mode)}
                        className={cn(
                          "h-8 cursor-pointer rounded-lg border text-xs transition-colors disabled:opacity-50",
                          active
                            ? "border-border/80 bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                            : "border-border/50 bg-card/50 text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                        )}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Starter Layout Switcher */}
              <div className="space-y-2 border-t border-border/60 pt-3.5">
                <Label className="text-xs font-semibold text-foreground">
                  Switch Starter Layout
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Swap the visual structure while keeping your document text and
                  tax settings.
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {DOCUMENT_STARTER_PRESETS.map((preset) => {
                    const active = draft.layoutPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isViewer}
                        onClick={() => setPendingStarter(preset)}
                        className={cn(
                          "cursor-pointer rounded-xl border p-2 text-left transition-colors disabled:opacity-50",
                          active
                            ? "border-border/80 bg-sidebar-accent shadow-[inset_2.5px_0_0_var(--primary)]"
                            : "border-border/50 bg-card/50 hover:bg-foreground/5",
                        )}
                      >
                        <p className="truncate text-[11px] font-semibold text-foreground">
                          {preset.title}
                        </p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {preset.kind}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Collapsed power control */}
              <div className="border-t border-border/60 pt-3.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onOpenCodeDrawer}
                  className="h-8 w-full cursor-pointer justify-start gap-2 rounded-xl text-xs"
                >
                  <Code2 className="size-3.5 text-muted-foreground" />
                  <span>Developer Code (HTML &amp; CSS)</span>
                </Button>
              </div>
            </>
          )}

          {activeTab === "slots" && (
            <div className="space-y-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">
                  Smart Fill-In Slots
                </p>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  These fill in automatically — totals never break. Click any
                  chip to {codeDrawerOpen ? "insert it at your cursor" : "copy it"}.
                </p>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={slotSearch}
                  onChange={(e) => setSlotSearch(e.target.value)}
                  placeholder="Search slots…"
                  aria-label="Search smart slots"
                  className="h-8 rounded-lg bg-background pl-8 text-xs"
                />
              </div>

              {filteredItemRowSlots.length > 0 && (
                <div className="space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-foreground">
                      Flexible Item Rows
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyToken("itemsLoop", ITEMS_LOOP_SNIPPET)
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-primary/40 bg-card px-2 py-0.5 text-[10px] font-medium text-primary transition-colors hover:bg-primary/10"
                    >
                      {copiedKey === "itemsLoop" ? (
                        <Check className="size-2.5 text-emerald-500" />
                      ) : (
                        <span>+</span>
                      )}
                      <span>
                        {codeDrawerOpen ? "Insert loop" : "Copy loop"}
                      </span>
                    </button>
                  </div>
                  <p className="text-[10.5px] leading-relaxed text-muted-foreground">
                    Wrap any table row in{" "}
                    <code className="rounded bg-card px-1 py-0.5 font-mono text-[10px] text-foreground">
                      {"{{#items}}…{{/items}}"}
                    </code>{" "}
                    to design custom columns, then place Totals separately below.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {filteredItemRowSlots.map((slot) => {
                      const isCopied = copiedKey === slot.key;
                      return (
                        <button
                          key={slot.key}
                          type="button"
                          onClick={() =>
                            void handleCopyToken(slot.key, `{{${slot.key}}}`)
                          }
                          title={`${slot.label} — example: ${slot.example}`}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border/70 bg-card px-2 py-1 text-[11px] text-foreground transition-colors hover:border-primary/50 hover:bg-primary/5"
                        >
                          {isCopied ? (
                            <Check className="size-3 text-emerald-500" />
                          ) : (
                            <span className="text-primary">+</span>
                          )}
                          <span className="font-medium">{slot.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {SLOT_GROUPS.map((group) => {
                const items = filteredSlots.filter(
                  (s) => (s.group as string) === group,
                );
                if (items.length === 0) return null;
                return (
                  <div key={group} className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-muted-foreground">
                      {group}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((slot) => {
                        const isCopied = copiedKey === slot.key;
                        return (
                          <button
                            key={slot.key}
                            type="button"
                            onClick={() => void handleSlotClick(slot)}
                            title={`${slot.label} — example: ${slot.example}`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border/70 bg-card px-2 py-1 text-[11px] text-foreground transition-colors hover:border-primary/50 hover:bg-primary/5"
                          >
                            {isCopied ? (
                              <Check className="size-3 text-emerald-500" />
                            ) : (
                              <span className="text-primary">+</span>
                            )}
                            <span className="font-medium">{slot.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {onAskGiaWithPrompt && (
                <div className="rounded-xl border border-border/60 bg-card/70 p-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    Prefer not to touch layout code? Ask GIA to place a block
                    for you:
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onAskGiaWithPrompt(
                        "Add {{bankBlock}} neatly next to the signature at the bottom of this document, keeping it clean A4 print-safe.",
                      )
                    }
                    className="mt-1.5 inline-flex cursor-pointer items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/15"
                  >
                    <Sparkles className="size-3" />
                    <span>Ask GIA to add payment block</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === "settings" && (
            <div className="space-y-3.5">
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-foreground">
                  Template Defaults
                </p>

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Template Name
                  </Label>
                  <Input
                    disabled={isViewer}
                    value={draft.name}
                    onChange={(e) =>
                      onChangeDraft((p) => ({ ...p, name: e.target.value }))
                    }
                    className="h-8 bg-background text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Type
                    </Label>
                    <select
                      disabled={isViewer}
                      value={draft.kind}
                      onChange={(e) =>
                        onChangeDraft((p) => ({
                          ...p,
                          kind: e.target.value as DocTemplateKind,
                        }))
                      }
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs disabled:opacity-50"
                    >
                      <option value="quotation">Quotation</option>
                      <option value="invoice">Invoice</option>
                      <option value="proposal">Proposal</option>
                      <option value="letter">Official Letter</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Prefix
                    </Label>
                    <Input
                      disabled={isViewer}
                      value={draft.prefix}
                      onChange={(e) =>
                        onChangeDraft((p) => ({
                          ...p,
                          prefix: e.target.value.toUpperCase().slice(0, 8),
                        }))
                      }
                      className="h-8 bg-background font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Currency
                    </Label>
                    <Input
                      disabled={isViewer}
                      value={draft.currency}
                      onChange={(e) =>
                        onChangeDraft((p) => ({
                          ...p,
                          currency: e.target.value.toUpperCase().slice(0, 6),
                        }))
                      }
                      className="h-8 bg-background font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Tax %
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      disabled={isViewer}
                      value={draft.taxRate}
                      onChange={(e) =>
                        onChangeDraft((p) => ({
                          ...p,
                          taxRate: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                        }))
                      }
                      className="h-8 bg-background text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Valid Days
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      max={365}
                      disabled={isViewer}
                      value={draft.validityDays}
                      onChange={(e) =>
                        onChangeDraft((p) => ({
                          ...p,
                          validityDays: Math.max(
                            1,
                            Math.min(365, Number(e.target.value) || 14),
                          ),
                        }))
                      }
                      className="h-8 bg-background text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Document Heading
                  </Label>
                  <Input
                    disabled={isViewer}
                    value={draft.headerTitle}
                    onChange={(e) =>
                      onChangeDraft((p) => ({ ...p, headerTitle: e.target.value }))
                    }
                    className="h-8 bg-background text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Intro Text
                  </Label>
                  <Textarea
                    rows={2}
                    disabled={isViewer}
                    value={draft.introText}
                    onChange={(e) =>
                      onChangeDraft((p) => ({ ...p, introText: e.target.value }))
                    }
                    className="bg-background text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Terms &amp; Conditions
                  </Label>
                  <Textarea
                    rows={3}
                    disabled={isViewer}
                    value={draft.termsText}
                    onChange={(e) =>
                      onChangeDraft((p) => ({ ...p, termsText: e.target.value }))
                    }
                    className="bg-background text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Footer Note
                  </Label>
                  <Input
                    disabled={isViewer}
                    value={draft.footerNote}
                    onChange={(e) =>
                      onChangeDraft((p) => ({ ...p, footerNote: e.target.value }))
                    }
                    className="h-8 bg-background text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">
                    WhatsApp Cover Message
                  </Label>
                  <Textarea
                    rows={2}
                    disabled={isViewer}
                    value={draft.coverMessageTemplate}
                    onChange={(e) =>
                      onChangeDraft((p) => ({
                        ...p,
                        coverMessageTemplate: e.target.value,
                      }))
                    }
                    className="bg-background text-xs"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-xs text-foreground">
                  <input
                    type="checkbox"
                    disabled={isViewer}
                    checked={draft.isDefault}
                    onChange={(e) =>
                      onChangeDraft((p) => ({
                        ...p,
                        isDefault: e.target.checked,
                      }))
                    }
                  />
                  <span>Use as default for {draft.kind} documents</span>
                </label>
              </div>

              {/* Custom Mail-Merge Fields */}
              <div className="space-y-2 border-t border-border/60 pt-3.5">
                <div className="flex items-center gap-1.5">
                  <Wand2 className="size-3.5 text-primary" />
                  <p className="text-xs font-semibold text-foreground">
                    Custom Mail-Merge Fields
                  </p>
                </div>
                {customMergeKeys.length === 0 ? (
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Add any custom placeholder like{" "}
                    <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">
                      {"{{effectiveDate}}"}
                    </code>{" "}
                    in your letter or ask GIA to add one — preview boxes will
                    appear here automatically.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] text-muted-foreground">
                      Preview-only sample values for the custom fields found in
                      this template.
                    </p>
                    {customMergeKeys.map((key) => (
                      <div key={key} className="space-y-1">
                        <Label className="font-mono text-[10.5px] text-muted-foreground">
                          {`{{${key}}}`}
                        </Label>
                        <Input
                          disabled={isViewer}
                          value={sampleValueMap.get(key) ?? ""}
                          placeholder={`Sample ${key}…`}
                          onChange={(e) =>
                            handleCustomValueChange(key, e.target.value)
                          }
                          className="h-8 bg-background text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>

      <AlertDialog
        open={pendingStarter !== null}
        onOpenChange={(open) => !open && setPendingStarter(null)}
      >
        <AlertDialogContent className="bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Switch layout to &ldquo;{pendingStarter?.title}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This replaces the current HTML and CSS design with the{" "}
              {pendingStarter?.title} starter layout. Your template name, tax
              settings, intro, and terms stay intact — and you can click Undo
              anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingStarter) {
                  onSwitchStarter(pendingStarter);
                }
                setPendingStarter(null);
              }}
            >
              Switch Layout
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
