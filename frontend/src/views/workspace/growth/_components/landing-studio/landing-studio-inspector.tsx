import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CopyPlus,
  FileText,
  Globe,
  History,
  ImagePlus,
  MessageCircle,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Type,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { StudioSlider } from "@/components/studio-ui.tsx";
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
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  extractPageSectionsList,
  HTML_SECTION_SNIPPETS,
  OMNI_SCROLL_ANIMATION_OPTIONS,
  type HtmlSectionLayoutState,
  type HtmlSelectedElementInfo,
} from "@/lib/landing-html-engine.ts";
import { cn } from "@/lib/utils.ts";
import type {
  EditableLandingPage,
  LandingBrandKit,
  LandingVersionSnapshot,
} from "../landing-page-types.ts";
import {
  buildLandingBrandLooks,
  extractPageLinksHealth,
  LANDING_CALM_TAB_ACTIVE,
  LANDING_CALM_TAB_BASE,
  LANDING_CALM_TAB_INACTIVE,
  LANDING_INSPECTOR_TABS,
  type LandingBrandLookPreset,
  type LandingInspectorTab,
  type PageLinkHealthItem,
} from "./landing-studio-types.ts";

export type LandingStudioInspectorAssets = {
  forms: Array<{ _id: string; name: string; slug: string; status?: string }>;
  whatsappLinks: Array<{ _id: string; name: string; slug: string; status?: string }>;
  chatbots: Array<{ _id: string; name: string; slug: string; status?: string }>;
  bookingPages: Array<{ _id: string; name: string; slug: string; status?: string }>;
};

export type LandingStudioInspectorProps = {
  page: EditableLandingPage;
  activeTab: LandingInspectorTab;
  onTabChange: (tab: LandingInspectorTab) => void;
  onClose?: () => void;
  selectedHtmlEl: HtmlSelectedElementInfo | null;
  sectionOverlayDarken: number;
  onSectionOverlayDarkenChange: (value: number) => void;
  assets: LandingStudioInspectorAssets;
  brandKit?: LandingBrandKit | null;
  campaigns?: Array<{ _id: Id<"marketingCampaigns">; name: string }>;
  onChangePage: (next: EditableLandingPage) => void;
  onCommitPage: (next: EditableLandingPage) => void;
  onUploadImage: (file: File) => Promise<{ storageId: string; url: string | null }>;
  onSelectSection: (sectionId: string, sectionIndex: number) => void;
  onMoveSection: (sectionId: string, sectionIndex: number, direction: -1 | 1) => void;
  onDuplicateSection: (sectionId: string, sectionIndex: number) => void;
  onDeleteSection: (sectionId: string, sectionIndex: number) => void;
  onAppendSection: (html: string) => void;
  onApplyBrandLook: (preset: LandingBrandLookPreset) => void;
  onUpdateSectionBgColor: (color: string) => void;
  onPickSectionBgPhoto: () => void;
  onAskAiSectionBg: (sectionName: string) => void;
  onUpdateSectionLayout: (patch: Partial<HtmlSectionLayoutState>) => void;
  onUpdateScrollMotion: (animValue: string) => void;
  onInsertBlock: (
    kind: "text" | "button" | "image" | "form_embed" | "whatsapp_cta" | "booking_cta",
  ) => void;
  onAddFloatingBadge: () => void;
  onRestoreSnapshot: (snap: LandingVersionSnapshot) => void;
  onAskAgentSection?: (sectionName: string, sectionId: string) => void;
  onAskAiToFixLink?: (item: PageLinkHealthItem) => void;
};

const SECTION_DESCRIPTIONS: Record<string, string> = {
  hero: "Big headline, intro, buttons, and visual slot",
  features: "3-column card grid explaining key benefits",
  proof: "Highlighted stats with animated counters",
  faq: "Expandable common questions and answers",
  cta: "Strong closing band with one main button",
};

const ADD_BLOCK_TILES: Array<{
  kind: "text" | "button" | "image" | "form_embed" | "whatsapp_cta" | "booking_cta";
  label: string;
  hint: string;
  icon: typeof Type;
  accentClass: string;
}> = [
  {
    kind: "text",
    label: "Text",
    hint: "Copy paragraph",
    icon: Type,
    accentClass: "text-blue-600 dark:text-blue-400",
  },
  {
    kind: "button",
    label: "Button",
    hint: "Action link",
    icon: Plus,
    accentClass: "text-blue-600 dark:text-blue-400",
  },
  {
    kind: "image",
    label: "Photo",
    hint: "Upload visual",
    icon: ImagePlus,
    accentClass: "text-blue-600 dark:text-blue-400",
  },
  {
    kind: "form_embed",
    label: "Lead Form",
    hint: "Live CRM form",
    icon: FileText,
    accentClass: "text-emerald-600 dark:text-emerald-400",
  },
  {
    kind: "whatsapp_cta",
    label: "WhatsApp",
    hint: "Direct chat CTA",
    icon: MessageCircle,
    accentClass: "text-emerald-600 dark:text-emerald-400",
  },
  {
    kind: "booking_cta",
    label: "Booking",
    hint: "Schedule a call",
    icon: Calendar,
    accentClass: "text-violet-600 dark:text-violet-400",
  },
];

export function LandingStudioInspector({
  page,
  activeTab,
  onTabChange,
  onClose,
  selectedHtmlEl,
  sectionOverlayDarken,
  onSectionOverlayDarkenChange,
  assets,
  brandKit,
  campaigns,
  onChangePage,
  onCommitPage,
  onUploadImage,
  onSelectSection,
  onMoveSection,
  onDuplicateSection,
  onDeleteSection,
  onAppendSection,
  onApplyBrandLook,
  onUpdateSectionBgColor,
  onPickSectionBgPhoto,
  onAskAiSectionBg,
  onUpdateSectionLayout,
  onUpdateScrollMotion,
  onInsertBlock,
  onAddFloatingBadge,
  onRestoreSnapshot,
  onAskAgentSection,
  onAskAiToFixLink,
}: LandingStudioInspectorProps) {
  const [addSectionOpen, setAddSectionOpen] = useState(false);
  const [snapshotName, setSnapshotName] = useState("");
  const [uploadingAsset, setUploadingAsset] = useState<"og" | "favicon" | null>(null);
  const ogInputRef = useRef<HTMLInputElement | null>(null);
  const favInputRef = useRef<HTMLInputElement | null>(null);

  const sections = useMemo(
    () => extractPageSectionsList(page.htmlContent ?? ""),
    [page.htmlContent],
  );
  const brandLooks = useMemo(
    () => buildLandingBrandLooks(brandKit),
    [brandKit],
  );
  const linksHealth = useMemo(
    () => extractPageLinksHealth(page.htmlContent ?? "", assets),
    [page.htmlContent, assets],
  );

  const snapshots = page.versionSnapshots ?? [];

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    const label =
      snapshotName.trim() ||
      `Backup ${snapshots.length + 1} (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`;
    const nextSnap: LandingVersionSnapshot = {
      id: `snap_${Date.now().toString(36)}`,
      name: label.slice(0, 80),
      createdAt: new Date().toISOString(),
      title: page.title,
      htmlContent: page.htmlContent,
      cssContent: page.cssContent,
      googleFonts: page.googleFonts,
      accentColor: page.accentColor,
    };
    onCommitPage({
      ...page,
      versionSnapshots: [...snapshots, nextSnap].slice(-15),
    });
    setSnapshotName("");
    toast.success(`Saved backup "${nextSnap.name}"`);
  };

  const handleAssetUpload = async (
    kind: "og" | "favicon",
    file: File | undefined,
  ) => {
    if (!file) return;
    setUploadingAsset(kind);
    try {
      const { storageId, url } = await onUploadImage(file);
      if (kind === "og") {
        onCommitPage({
          ...page,
          ogImageStorageId: storageId,
          ogImageUrl: url,
        });
        toast.success("Share preview image updated");
      } else {
        onCommitPage({
          ...page,
          faviconStorageId: storageId,
          faviconUrl: url,
        });
        toast.success("Browser tab icon updated");
      }
    } catch {
      toast.error("Image upload failed");
    } finally {
      setUploadingAsset(null);
    }
  };

  const brokenCount = linksHealth.filter((item) => !item.status.verified).length;

  return (
    <aside
      aria-label="Page Inspector"
      className="flex h-full w-[312px] shrink-0 flex-col border-l bg-card/90 select-none"
    >
      <input
        ref={ogInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          void handleAssetUpload("og", f);
        }}
      />
      <input
        ref={favInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          void handleAssetUpload("favicon", f);
        }}
      />

      {/* Calm Tab Bar */}
      <div className="flex shrink-0 items-center justify-between gap-1 border-b px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-0.5" role="tablist" aria-label="Inspector sections">
          {LANDING_INSPECTOR_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={cn(
                  LANDING_CALM_TAB_BASE,
                  "px-2",
                  isActive ? LANDING_CALM_TAB_ACTIVE : LANDING_CALM_TAB_INACTIVE,
                )}
              >
                <span>{tab.label}</span>
                {tab.id === "extras" && brokenCount > 0 && (
                  <span
                    className="size-1.5 rounded-full bg-amber-500"
                    aria-label={`${brokenCount} ${brokenCount === 1 ? "link needs" : "links need"} attention`}
                  />
                )}
              </button>
            );
          })}
        </div>
        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Hide inspector"
            title="Hide inspector"
            className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </Button>
        )}
      </div>

      {/* Scrollable Inspector Content */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3.5 space-y-5">
        {activeTab === "sections" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold text-foreground">Page Outline</h3>
                <p className="text-[11px] text-muted-foreground">
                  Click a section to jump and edit it
                </p>
              </div>
              <span className="rounded-full bg-foreground/5 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {sections.length}
              </span>
            </div>

            {sections.length === 0 ? (
              <div className="rounded-xl border border-dashed p-4 text-center text-[11px] leading-relaxed text-muted-foreground">
                No sections yet. Add a starter section below or ask AI in the chat to build your page.
              </div>
            ) : (
              <div className="space-y-1">
                {sections.map((sec, idx) => {
                  const isActive =
                    selectedHtmlEl !== null &&
                    (selectedHtmlEl.sectionId === sec.id ||
                      selectedHtmlEl.sectionId === sec.anchor ||
                      selectedHtmlEl.sectionIndex === idx);
                  return (
                    <div
                      key={`${sec.id}-${idx}`}
                      className={cn(
                        "group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors",
                        isActive
                          ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                          : "text-foreground/85 hover:bg-foreground/5",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectSection(sec.id, idx)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                      >
                        <span className="w-4 shrink-0 text-[10px] font-mono text-muted-foreground tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="truncate text-xs font-medium">{sec.name}</span>
                      </button>

                      <div
                        className={cn(
                          "flex shrink-0 items-center gap-0.5 transition-opacity",
                          isActive
                            ? "opacity-100"
                            : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                        )}
                      >
                        {onAskAgentSection && (
                          <button
                            type="button"
                            onClick={() => onAskAgentSection(sec.name, sec.id)}
                            title="Redesign with AI"
                            aria-label={`Redesign ${sec.name} with AI`}
                            className="cursor-pointer rounded p-1 text-blue-600 hover:bg-foreground/10 dark:text-blue-400"
                          >
                            <Sparkles className="size-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={idx <= 0}
                          onClick={() => onMoveSection(sec.id, idx, -1)}
                          title="Move up"
                          aria-label={`Move ${sec.name} up`}
                          className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <ArrowUp className="size-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx >= sections.length - 1}
                          onClick={() => onMoveSection(sec.id, idx, 1)}
                          title="Move down"
                          aria-label={`Move ${sec.name} down`}
                          className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <ArrowDown className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateSection(sec.id, idx)}
                          title="Duplicate section"
                          aria-label={`Duplicate ${sec.name}`}
                          className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                        >
                          <CopyPlus className="size-3" />
                        </button>
                        {sections.length > 1 && (
                          <ConfirmDeleteButton
                            itemName={sec.name}
                            itemType="section"
                            title={`Delete "${sec.name}" section?`}
                            description="You can undo this anytime with the top Undo button."
                            ariaLabel={`Delete ${sec.name} section`}
                            onConfirm={() => onDeleteSection(sec.id, idx)}
                            size="icon"
                            variant="ghost"
                            className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setAddSectionOpen((v) => !v)}
                className="h-8 w-full cursor-pointer justify-between gap-1.5 border-dashed text-xs font-medium"
              >
                <span className="flex items-center gap-1.5">
                  <Plus className="size-3.5 text-primary" />
                  Add Section
                </span>
                {addSectionOpen ? (
                  <ChevronUp className="size-3.5 text-muted-foreground" />
                ) : (
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                )}
              </Button>

              {addSectionOpen && (
                <div className="space-y-1.5 rounded-xl border bg-background/80 p-2">
                  {HTML_SECTION_SNIPPETS.map((snip) => (
                    <button
                      key={snip.id}
                      type="button"
                      onClick={() => {
                        onAppendSection(snip.html);
                        setAddSectionOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-border hover:bg-foreground/5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-foreground">
                          {snip.label}
                        </p>
                        <p className="text-[11px] leading-snug text-muted-foreground">
                          {SECTION_DESCRIPTIONS[snip.id] ?? "Append ready-made section"}
                        </p>
                      </div>
                      <Plus className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "design" && (
          <div className="space-y-5">
            {/* Brand Look Presets */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Palette className="size-3.5 text-primary" />
                    Brand Looks
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    {brandKit
                      ? `Matched to ${brandKit.companyName}`
                      : "One-click color & surface feel"}
                  </p>
                </div>
                <span
                  className="size-4 shrink-0 rounded-full border border-border"
                  style={{ backgroundColor: page.accentColor || "#2563eb" }}
                  title={`Active accent ${page.accentColor}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {brandLooks.map((preset) => {
                  const isActiveSurface =
                    selectedHtmlEl?.sectionLayout?.surface === preset.sectionSurface;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onApplyBrandLook(preset)}
                      className={cn(
                        "flex cursor-pointer flex-col gap-1.5 rounded-xl border p-2 text-left transition-colors hover:bg-foreground/5",
                        isActiveSurface
                          ? "border-primary/50 bg-sidebar-accent shadow-[inset_2px_0_0_var(--primary)]"
                          : "border-border bg-background",
                      )}
                    >
                      <div
                        className="flex h-11 w-full flex-col justify-between rounded-lg border border-black/10 p-2"
                        style={{
                          backgroundColor: preset.surfaceBg,
                          color: preset.textColor,
                        }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="truncate text-[11px] font-bold leading-none"
                            style={{ fontFamily: `"${preset.headingFont}", sans-serif` }}
                          >
                            Aa
                          </span>
                          <span
                            className="size-2.5 shrink-0 rounded-full border border-white/40"
                            style={{ backgroundColor: preset.accentColor }}
                          />
                        </div>
                        <span
                          className="truncate text-[9px] leading-none opacity-80"
                          style={{ fontFamily: `"${preset.bodyFont}", sans-serif` }}
                        >
                          {preset.headingFont}
                        </span>
                      </div>
                      <span className="truncate text-[11px] font-semibold text-foreground">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Selected Section Styling */}
            <section className="space-y-3 border-t pt-4">
              <div>
                <h3 className="text-xs font-semibold text-foreground">
                  Selected Section
                </h3>
                {selectedHtmlEl ? (
                  <p className="text-[11px] text-muted-foreground">
                    Customizing <span className="font-medium text-foreground">{selectedHtmlEl.sectionName}</span>
                  </p>
                ) : (
                  <p className="mt-1 rounded-lg border border-dashed bg-muted/20 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                    Click any section on the page to customize its background, columns, or motion.
                  </p>
                )}
              </div>

              {selectedHtmlEl && (
                <div className="space-y-3">
                  {/* Backdrop color + Photo + AI Bg */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] text-muted-foreground">
                        Background Color
                      </Label>
                      <input
                        type="color"
                        aria-label="Section background color"
                        value={selectedHtmlEl.styles.backgroundColor || "#09090b"}
                        onChange={(e) => onUpdateSectionBgColor(e.target.value)}
                        className="h-6 w-9 cursor-pointer rounded border bg-background p-0.5"
                      />
                    </div>
                    <div className="flex gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={onPickSectionBgPhoto}
                        className="h-7 flex-1 cursor-pointer gap-1 text-[11px]"
                      >
                        <Upload className="size-3" />
                        Upload Photo
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onAskAiSectionBg(selectedHtmlEl.sectionName)}
                        className="h-7 flex-1 cursor-pointer gap-1 text-[11px]"
                      >
                        <Wand2 className="size-3 text-blue-600 dark:text-blue-400" />
                        AI Background
                      </Button>
                    </div>
                    <StudioSlider
                      label="Darken"
                      min={0}
                      max={85}
                      step={5}
                      value={sectionOverlayDarken}
                      showValue
                      valueSuffix="%"
                      onChange={onSectionOverlayDarkenChange}
                    />
                  </div>

                  {/* Columns */}
                  <div className="space-y-1.5">
                    <Label className="text-[11px] text-muted-foreground">Columns</Label>
                    <div className="grid grid-cols-5 gap-1">
                      {(
                        [
                          ["1", "1 Col"],
                          ["50-50", "50/50"],
                          ["60-40", "60/40"],
                          ["40-60", "40/60"],
                          ["3-col", "3 Col"],
                        ] as const
                      ).map(([val, lbl]) => {
                        const active =
                          (selectedHtmlEl.sectionLayout?.columns ?? "1") === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => onUpdateSectionLayout({ columns: val })}
                            className={cn(
                              "cursor-pointer rounded-md border px-1 py-1.5 text-[10px] font-medium transition-colors",
                              active
                                ? "border-primary/50 bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                                : "border-border bg-background text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                            )}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Spacing (Padding) */}
                  <div className="space-y-1.5">
                    <Label className="text-[11px] text-muted-foreground">
                      Spacing (Padding)
                    </Label>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ["compact", "Compact"],
                          ["comfortable", "Balanced"],
                          ["spacious", "Airy"],
                        ] as const
                      ).map(([val, lbl]) => {
                        const active =
                          (selectedHtmlEl.sectionLayout?.paddingY ?? "comfortable") === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => onUpdateSectionLayout({ paddingY: val })}
                            className={cn(
                              "cursor-pointer rounded-md border py-1.5 text-[11px] font-medium transition-colors",
                              active
                                ? "border-primary/50 bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                                : "border-border bg-background text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                            )}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Gap */}
                  <div className="space-y-1.5">
                    <Label className="text-[11px] text-muted-foreground">Gap</Label>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ["sm", "Tight"],
                          ["md", "Normal"],
                          ["lg", "Wide"],
                        ] as const
                      ).map(([val, lbl]) => {
                        const active =
                          (selectedHtmlEl.sectionLayout?.gap ?? "md") === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => onUpdateSectionLayout({ gap: val })}
                            className={cn(
                              "cursor-pointer rounded-md border py-1.5 text-[11px] font-medium transition-colors",
                              active
                                ? "border-primary/50 bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                                : "border-border bg-background text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                            )}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Scroll Motion */}
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Sparkles className="size-3 text-blue-600 dark:text-blue-400" />
                      Scroll Motion
                    </Label>
                    <Select
                      value={selectedHtmlEl.anim || "none"}
                      onValueChange={onUpdateScrollMotion}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Choose motion" />
                      </SelectTrigger>
                      <SelectContent>
                        {OMNI_SCROLL_ANIMATION_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </section>

            {/* Add Block Grid */}
            <section className="space-y-2.5 border-t pt-4">
              <div>
                <h3 className="text-xs font-semibold text-foreground">Add Block</h3>
                <p className="text-[11px] text-muted-foreground">
                  Drops cleanly into your selected section
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ADD_BLOCK_TILES.map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.kind}
                      type="button"
                      onClick={() => onInsertBlock(tile.kind)}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-left transition-colors hover:bg-foreground/5"
                    >
                      <Icon className={cn("size-4 shrink-0", tile.accentClass)} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-foreground">
                          {tile.label}
                        </p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {tile.hint}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onAddFloatingBadge}
                className="h-8 w-full cursor-pointer justify-start gap-2 px-2.5 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                <Square className="size-3.5" />
                <span>Add Floating Badge</span>
              </Button>
            </section>
          </div>
        )}

        {activeTab === "extras" && (
          <div className="space-y-5">
            {/* Button & Form Health */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-foreground">
                    Button &amp; Form Health
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    {linksHealth.length === 0
                      ? "No buttons or forms found yet"
                      : brokenCount === 0
                        ? "Every button and form is ready"
                        : `${brokenCount} ${brokenCount === 1 ? "item needs" : "items need"} attention`}
                  </p>
                </div>
                {linksHealth.length > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-medium",
                      brokenCount === 0
                        ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
                    )}
                  >
                    {linksHealth.length - brokenCount}/{linksHealth.length} OK
                  </span>
                )}
              </div>

              {linksHealth.length === 0 ? (
                <div className="rounded-lg border border-dashed px-3 py-2.5 text-[11px] text-muted-foreground">
                  Add a button, WhatsApp link, or Lead Form to verify its live destination here.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {linksHealth.map((item, idx) => (
                    <div
                      key={`${item.kind}-${item.label}-${item.target}-${idx}`}
                      className={cn(
                        "rounded-lg border px-2.5 py-2",
                        item.status.verified
                          ? "border-border bg-background"
                          : "border-amber-500/40 bg-amber-500/8",
                      )}
                    >
                      <div className="flex items-start gap-2">
                        {item.status.verified ? (
                          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-foreground">
                            {item.label}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {item.status.verified
                              ? item.status.label
                              : item.status.reason}
                          </p>
                          {!item.status.verified && onAskAiToFixLink && (
                            <button
                              type="button"
                              onClick={() => onAskAiToFixLink(item)}
                              className="mt-1 cursor-pointer text-[11px] font-medium text-amber-700 underline-offset-2 hover:underline dark:text-amber-300"
                            >
                              Ask AI to fix
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Floating Corner Helpers */}
            <section className="space-y-3 border-t pt-4">
              <div>
                <h3 className="text-xs font-semibold text-foreground">
                  Floating Corner Helpers
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Optional bubbles pinned to the corner of the live page
                </p>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  AI Chatbot Bubble
                </Label>
                <Select
                  value={page.floatingChatbotSlug ?? "__none__"}
                  onValueChange={(v) =>
                    onCommitPage({
                      ...page,
                      floatingChatbotSlug: v === "__none__" ? undefined : v,
                    })
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Off</SelectItem>
                    {assets.chatbots.map((b) => (
                      <SelectItem key={b._id} value={b.slug}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {page.floatingChatbotSlug &&
                  (() => {
                    const match = assets.chatbots.find(
                      (b) => b.slug === page.floatingChatbotSlug,
                    );
                    const isActive = match && match.status !== "paused";
                    return (
                      <p
                        className={cn(
                          "text-[10.5px]",
                          isActive
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400",
                        )}
                      >
                        {isActive
                          ? `● Active (/chat/${match.slug}) · Visible in preview`
                          : match
                            ? `● Paused (/chat/${match.slug}) — activate to show`
                            : `● Not found (/chat/${page.floatingChatbotSlug})`}
                      </p>
                    );
                  })()}
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  WhatsApp Bubble
                </Label>
                <Select
                  value={page.floatingWhatsappSlug ?? "__none__"}
                  onValueChange={(v) =>
                    onCommitPage({
                      ...page,
                      floatingWhatsappSlug: v === "__none__" ? undefined : v,
                    })
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Off</SelectItem>
                    {assets.whatsappLinks.map((w) => (
                      <SelectItem key={w._id} value={w.slug}>
                        {w.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {page.floatingWhatsappSlug &&
                  (() => {
                    const match = assets.whatsappLinks.find(
                      (w) => w.slug === page.floatingWhatsappSlug,
                    );
                    const isActive = match && match.status !== "paused";
                    return (
                      <p
                        className={cn(
                          "text-[10.5px]",
                          isActive
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400",
                        )}
                      >
                        {isActive
                          ? `● Active (/wa/${match.slug}) · Visible in preview`
                          : match
                            ? `● Paused (/wa/${match.slug}) — activate to show`
                            : `● Not found (/wa/${page.floatingWhatsappSlug})`}
                      </p>
                    );
                  })()}
              </div>
            </section>

            {/* Campaign Tag */}
            {campaigns && (
              <section className="space-y-2 border-t pt-4">
                <div>
                  <h3 className="text-xs font-semibold text-foreground">
                    Campaign Tag
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Optional — group this page under a marketing campaign
                  </p>
                </div>
                <Select
                  value={page.campaignId ?? "__none__"}
                  onValueChange={(v) =>
                    onCommitPage({
                      ...page,
                      campaignId:
                        v === "__none__"
                          ? undefined
                          : (v as Id<"marketingCampaigns">),
                    })
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No campaign</SelectItem>
                    {campaigns.map((c) => (
                      <SelectItem key={c._id} value={c._id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </section>
            )}

            {/* Google & WhatsApp Share Preview */}
            <section className="space-y-3 border-t pt-4">
              <div>
                <h3 className="text-xs font-semibold text-foreground">
                  Google &amp; WhatsApp Share Preview
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  How your link looks when shared or searched
                </p>
              </div>

              {/* Miniature live share card */}
              <div className="overflow-hidden rounded-xl border bg-background">
                {page.ogImageUrl ? (
                  <img
                    src={page.ogImageUrl}
                    alt="Share preview"
                    className="h-24 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-16 items-center justify-center bg-muted/40 text-[11px] text-muted-foreground">
                    No share image yet
                  </div>
                )}
                <div className="space-y-1 p-2.5">
                  <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    {page.faviconUrl ? (
                      <img
                        src={page.faviconUrl}
                        alt=""
                        className="size-3.5 shrink-0 rounded-xs object-contain"
                      />
                    ) : (
                      <Globe className="size-3 shrink-0" />
                    )}
                    <span className="truncate font-mono">
                      /p/{page.slug || "your-page"}
                    </span>
                  </div>
                  <p className="truncate text-xs font-semibold text-foreground">
                    {page.seoTitle?.trim() || page.title || "Untitled Page"}
                  </p>
                  <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                    {page.seoDescription?.trim() ||
                      "Add a short summary below so visitors know what this page offers."}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Page Title on Google
                  </Label>
                  <Input
                    value={page.seoTitle ?? ""}
                    onChange={(e) =>
                      onChangePage({ ...page, seoTitle: e.target.value })
                    }
                    placeholder={page.title || "Uses your page title"}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Short Summary
                  </Label>
                  <Input
                    value={page.seoDescription}
                    onChange={(e) =>
                      onChangePage({ ...page, seoDescription: e.target.value })
                    }
                    placeholder="One sentence describing your offer..."
                    className="h-8 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Share Preview Image
                    </Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploadingAsset === "og"}
                      onClick={() => ogInputRef.current?.click()}
                      className="h-8 w-full cursor-pointer gap-1 text-[11px]"
                    >
                      <ImagePlus className="size-3" />
                      {page.ogImageUrl ? "Replace" : "Upload"}
                    </Button>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Browser Tab Icon
                    </Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploadingAsset === "favicon"}
                      onClick={() => favInputRef.current?.click()}
                      className="h-8 w-full cursor-pointer gap-1 text-[11px]"
                    >
                      <Upload className="size-3" />
                      {page.faviconUrl ? "Replace" : "Upload"}
                    </Button>
                  </div>
                </div>
              </div>
            </section>

            {/* Version Backups */}
            <section className="space-y-2.5 border-t pt-4">
              <div>
                <h3 className="text-xs font-semibold text-foreground">
                  Version Backups
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Save named checkpoints before big changes
                </p>
              </div>

              <form onSubmit={handleSaveSnapshot} className="flex items-center gap-1.5">
                <Input
                  value={snapshotName}
                  onChange={(e) => setSnapshotName(e.target.value)}
                  placeholder="Before holiday promo"
                  className="h-8 flex-1 text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  className="h-8 shrink-0 cursor-pointer gap-1 px-2.5 text-[11px]"
                >
                  <BookmarkPlus className="size-3.5" />
                  Save
                </Button>
              </form>

              {snapshots.length === 0 ? (
                <div className="rounded-lg border border-dashed py-4 text-center text-[11px] text-muted-foreground">
                  <History className="mx-auto mb-1 size-4 opacity-60" />
                  No backups yet. Save one anytime to roll back safely.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {[...snapshots].reverse().map((snap) => (
                    <div
                      key={snap.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-background px-2.5 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-foreground">
                          {snap.name}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {new Date(snap.createdAt).toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          title="Restore this backup (can be undone)"
                          onClick={() => onRestoreSnapshot(snap)}
                          className="h-7 cursor-pointer gap-1 px-2 text-[11px] text-primary"
                        >
                          <RotateCcw className="size-3" />
                          Restore
                        </Button>
                        <ConfirmDeleteButton
                          itemName={snap.name}
                          itemType="version backup"
                          title={`Delete "${snap.name}" backup?`}
                          onConfirm={() => {
                            onCommitPage({
                              ...page,
                              versionSnapshots: snapshots.filter((s) => s.id !== snap.id),
                            });
                            toast.success("Backup deleted");
                          }}
                          className="size-7 text-muted-foreground hover:text-destructive"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </aside>
  );
}
