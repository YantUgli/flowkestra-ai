import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Copy,
  CreditCard,
  FileDown,
  Heading2,
  Italic,
  Maximize2,
  Minimize2,
  Minus,
  PenTool,
  Plus,
  RectangleHorizontal,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Underline,
  Waves,
} from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { STUDIO_ACTIVE_SOFT } from "@/components/studio-ui.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  A4_SHEET_HEIGHT_PX,
  A4_SHEET_WIDTH_PX,
  computeFitWidthScale,
} from "@/lib/document-preview-zoom.ts";
import {
  buildDocumentEditIframeSrcDoc,
  buildDocumentIframeSrcDoc,
  buildSampleDocPreviewData,
  restoreSlotsFromEditedHtml,
  type DocSampleMergeEntry,
  type DocSelectedElementInfo,
  type DocTemplateKind,
  type DocumentRenderBrandKit,
} from "@/lib/document-studio-engine.ts";
import { cn } from "@/lib/utils.ts";
import type { DocCanvasMode } from "./doc-studio-types.ts";

const DOC_FONT_OPTIONS = [
  "Plus Jakarta Sans",
  "Inter",
  "Playfair Display",
  "Space Grotesk",
  "DM Sans",
  "Merriweather",
  "Georgia",
];

export type DocStudioPreviewPaneProps = {
  canvasMode: DocCanvasMode;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  title: string;
  kind: DocTemplateKind;
  prefix: string;
  currency: string;
  taxRate: number;
  validityDays: number;
  headerTitle?: string;
  introText?: string;
  termsText?: string;
  footerNote?: string;
  html: string;
  css: string;
  googleFonts: string[];
  sampleMergeValues: DocSampleMergeEntry[];
  brandKit: DocumentRenderBrandKit;
  isViewer?: boolean;
  printing?: boolean;
  onPrintPdf: () => void;
  onInlineHtmlEdit?: (nextRawHtml: string) => void;
  onAskGiaWithPrompt?: (prompt: string) => void;
};

export function DocStudioPreviewPane({
  canvasMode,
  inspectorOpen,
  onToggleInspector,
  title,
  kind,
  prefix,
  currency,
  taxRate,
  validityDays,
  headerTitle,
  introText,
  termsText,
  footerNote,
  html,
  css,
  googleFonts,
  sampleMergeValues,
  brandKit,
  isViewer = false,
  printing = false,
  onPrintPdf,
  onInlineHtmlEdit,
  onAskGiaWithPrompt,
}: DocStudioPreviewPaneProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const editIframeRef = useRef<HTMLIFrameElement>(null);
  const editorNonce = useId();
  const [fitWidth, setFitWidth] = useState(true);
  const [fitScale, setFitScale] = useState(0.84);
  const [selectedEl, setSelectedEl] = useState<DocSelectedElementInfo | null>(
    null,
  );
  const [externalEditRev, setExternalEditRev] = useState(0);

  // Track the exact HTML last emitted by our inline Edit iframe so typing
  // never causes a full iframe reload / lost cursor focus.
  const lastLocalEditHtmlRef = useRef<string>(html);
  const [editSnapshotHtml, setEditSnapshotHtml] = useState<string>(html);

  const isEditMode = canvasMode === "edit" && !isViewer;

  useEffect(() => {
    if (html !== lastLocalEditHtmlRef.current) {
      lastLocalEditHtmlRef.current = html;
      // External edit (Undo/Redo, GIA patch, Starter switch, Code drawer)
      window.setTimeout(() => {
        setEditSnapshotHtml(html);
        setExternalEditRev((r) => r + 1);
        setSelectedEl(null);
      }, 0);
    }
  }, [html]);

  useEffect(() => {
    if (!isEditMode) {
      window.setTimeout(() => setSelectedEl(null), 0);
    }
  }, [isEditMode]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const recalc = () => {
      const avail = Math.max(260, el.clientWidth - 48);
      setFitScale(computeFitWidthScale(avail, A4_SHEET_WIDTH_PX));
    };

    const raf = window.requestAnimationFrame(recalc);
    if (typeof ResizeObserver === "undefined") {
      return () => window.cancelAnimationFrame(raf);
    }
    const observer = new ResizeObserver(recalc);
    observer.observe(el);
    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [inspectorOpen, isEditMode]);

  const sampleDoc = useMemo(
    () =>
      buildSampleDocPreviewData({
        kind,
        name: title || "Document",
        prefix,
        currency,
        taxRate,
        validityDays,
        headerTitle,
        introText,
        termsText,
        footerNote,
      }),
    [
      kind,
      title,
      prefix,
      currency,
      taxRate,
      validityDays,
      headerTitle,
      introText,
      termsText,
      footerNote,
    ],
  );

  const isBlank = !html.trim();

  const previewSrcDoc = useMemo(
    () =>
      buildDocumentIframeSrcDoc({
        title: title || "Document Preview",
        html: isBlank ? '<div class="doc-sheet"></div>' : html,
        css,
        googleFonts,
        doc: sampleDoc,
        brandKit,
        customValues: sampleMergeValues,
        mode: "preview",
        showMissingPlaceholders: true,
      }),
    [title, html, isBlank, css, googleFonts, sampleDoc, brandKit, sampleMergeValues],
  );

  // Build edit iframe source strictly from the snapshot HTML so inline typing stays smooth.
  const editSrcDoc = useMemo(() => {
    if (!isEditMode) return "";
    return buildDocumentEditIframeSrcDoc({
      title: title || "Document Editor",
      html: editSnapshotHtml.trim()
        ? editSnapshotHtml
        : '<div class="doc-sheet"></div>',
      css,
      googleFonts,
      doc: sampleDoc,
      brandKit,
      customValues: sampleMergeValues,
      editorNonce,
    });
  }, [
    isEditMode,
    editSnapshotHtml,
    title,
    css,
    googleFonts,
    sampleDoc,
    brandKit,
    sampleMergeValues,
    editorNonce,
  ]);

  // Receive click/select & live HTML updates strictly from our own sandboxed Edit iframe.
  useEffect(() => {
    if (!isEditMode) return;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== editIframeRef.current?.contentWindow) return;
      const data = event.data;
      if (
        !data ||
        typeof data !== "object" ||
        data.source !== "omni-doc-editor" ||
        data.nonce !== editorNonce
      ) {
        return;
      }
      if (data.type === "select") {
        setSelectedEl((data.info as DocSelectedElementInfo | null) ?? null);
        return;
      }
      if (data.type === "htmlChange" && typeof data.bodyHtml === "string") {
        const nextRaw = restoreSlotsFromEditedHtml(data.bodyHtml);
        if (nextRaw && nextRaw !== lastLocalEditHtmlRef.current) {
          lastLocalEditHtmlRef.current = nextRaw;
          onInlineHtmlEdit?.(nextRaw);
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [isEditMode, editorNonce, onInlineHtmlEdit]);

  type DocEditCmd =
    | "updateStyle"
    | "clearSelection"
    | "moveOrder"
    | "duplicateSelected"
    | "deleteSelected"
    | "insertBlock";

  const postEditCmd = (
    cmd: DocEditCmd,
    payload?: {
      nodeId?: string;
      patch?: Record<string, string | number>;
      direction?: "up" | "down";
      blockType?: "heading" | "text" | "divider" | "banner" | "wave" | "slot";
      slotToken?: string;
    },
  ) => {
    const win = editIframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      {
        target: "omni-doc-frame",
        nonce: editorNonce,
        cmd,
        ...(payload ?? {}),
      },
      "*",
    );
  };

  const renderOrderAndActions = (
    el: DocSelectedElementInfo,
    opts?: { allowCloneDelete?: boolean },
  ) => {
    const allowCloneDelete = opts?.allowCloneDelete ?? !el.isSmartBlock;
    return (
      <>
        <div className="flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5">
          <button
            type="button"
            title="Move up"
            aria-label="Move element up"
            disabled={!el.canMoveUp}
            onClick={() =>
              postEditCmd("moveOrder", { nodeId: el.nodeId, direction: "up" })
            }
            className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowUp className="size-3.5" />
          </button>
          <button
            type="button"
            title="Move down"
            aria-label="Move element down"
            disabled={!el.canMoveDown}
            onClick={() =>
              postEditCmd("moveOrder", { nodeId: el.nodeId, direction: "down" })
            }
            className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowDown className="size-3.5" />
          </button>
        </div>
        {allowCloneDelete && (
          <div className="flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5">
            <button
              type="button"
              title="Duplicate element"
              aria-label="Duplicate element"
              onClick={() =>
                postEditCmd("duplicateSelected", { nodeId: el.nodeId })
              }
              className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Copy className="size-3.5" />
            </button>
            <ConfirmDeleteButton
              itemType="element"
              title="Remove selected element?"
              description="This removes the element from your current document draft. You can click Undo anytime."
              confirmLabel="Remove"
              ariaLabel="Delete selected element"
              size="icon"
              variant="ghost"
              className="size-6 cursor-pointer rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onConfirm={() =>
                postEditCmd("deleteSelected", { nodeId: el.nodeId })
              }
            >
              <Trash2 className="size-3.5" />
            </ConfirmDeleteButton>
          </div>
        )}
      </>
    );
  };

  const renderAddMenu = () => (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 shrink-0 cursor-pointer gap-1 rounded-md border-border bg-background px-2 text-[11px] font-medium hover:bg-foreground/5"
        >
          <Plus className="size-3.5 text-primary" />
          <span>Add</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48 bg-card">
        <DropdownMenuItem
          onClick={() => postEditCmd("insertBlock", { blockType: "heading" })}
          className="cursor-pointer gap-2 text-xs"
        >
          <Heading2 className="size-3.5 text-muted-foreground" />
          <span>Heading</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => postEditCmd("insertBlock", { blockType: "text" })}
          className="cursor-pointer gap-2 text-xs"
        >
          <Type className="size-3.5 text-muted-foreground" />
          <span>Text Paragraph</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => postEditCmd("insertBlock", { blockType: "divider" })}
          className="cursor-pointer gap-2 text-xs"
        >
          <Minus className="size-3.5 text-muted-foreground" />
          <span>Divider Line</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => postEditCmd("insertBlock", { blockType: "banner" })}
          className="cursor-pointer gap-2 text-xs"
        >
          <RectangleHorizontal className="size-3.5 text-primary" />
          <span>Accent Banner</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => postEditCmd("insertBlock", { blockType: "wave" })}
          className="cursor-pointer gap-2 text-xs"
        >
          <Waves className="size-3.5 text-primary" />
          <span>Wave Graphic</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() =>
            postEditCmd("insertBlock", {
              blockType: "slot",
              slotToken: "signatureBlock",
            })
          }
          className="cursor-pointer gap-2 text-xs"
        >
          <PenTool className="size-3.5 text-muted-foreground" />
          <span>Signature Block</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() =>
            postEditCmd("insertBlock", {
              blockType: "slot",
              slotToken: "bankBlock",
            })
          }
          className="cursor-pointer gap-2 text-xs"
        >
          <CreditCard className="size-3.5 text-muted-foreground" />
          <span>Bank Block</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const activeScale = fitWidth ? fitScale : 1;
  const scaledW = Math.round(A4_SHEET_WIDTH_PX * activeScale);
  const scaledH = Math.round(A4_SHEET_HEIGHT_PX * activeScale);

  const fontOptions = useMemo(() => {
    const set = new Set<string>(DOC_FONT_OPTIONS);
    if (selectedEl?.styles.fontFamily) set.add(selectedEl.styles.fontFamily);
    return Array.from(set);
  }, [selectedEl]);

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-muted/35">
      {/* Sub-Header Toolbar — exact twin of Landing Page Studio Preview / Edit bar */}
      {isEditMode ? (
        <div className="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-card px-3 py-1 text-xs">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {renderAddMenu()}
            {selectedEl ? (
              selectedEl.isSmartBlock ? (
                <>
                  <span className="inline-flex h-7 items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2.5 text-[11px] font-medium text-primary">
                    <Sparkles className="size-3" />
                    <span>
                      {selectedEl.blockName === "items"
                        ? "Repeatable items rows"
                        : `Smart slot: ${selectedEl.blockName || "auto block"}`}
                    </span>
                  </span>
                  {renderOrderAndActions(selectedEl, {
                    allowCloneDelete: false,
                  })}
                  {onAskGiaWithPrompt && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        onAskGiaWithPrompt(
                          selectedEl.blockName === "items"
                            ? `Restyle the {{#items}} line-items table of my "${title}" template so it looks sharper and matches my Brand Kit, while keeping {{#items}}...{{/items}} and separate totals intact.`
                            : `Restyle the "${selectedEl.blockName || "items"}" area of my "${title}" template so it looks cleaner and matches my Brand Kit, while keeping the smart slot intact.`,
                        )
                      }
                      className="h-7 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      <Sparkles className="size-3 text-primary" />
                      <span>Ask GIA to restyle</span>
                    </Button>
                  )}
                </>
              ) : selectedEl.isGraphic ? (
                <>
                  <span className="inline-flex h-7 items-center rounded-md border border-border/70 bg-muted/60 px-2 text-[10.5px] font-medium uppercase tracking-wide text-muted-foreground">
                    {selectedEl.tag === "svg"
                      ? "Graphic"
                      : selectedEl.tag === "hr"
                        ? "Divider"
                        : "Banner"}
                  </span>

                  <label
                    className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-2"
                    title="Fill color"
                  >
                    <span className="text-[11px] text-muted-foreground">
                      Fill
                    </span>
                    <input
                      type="color"
                      aria-label="Graphic fill color"
                      value={
                        /^#[0-9a-fA-F]{6}$/.test(selectedEl.styles.fill)
                          ? selectedEl.styles.fill
                          : /^#[0-9a-fA-F]{6}$/.test(
                                selectedEl.styles.backgroundColor,
                              )
                            ? selectedEl.styles.backgroundColor
                            : "#2563eb"
                      }
                      onChange={(e) =>
                        postEditCmd("updateStyle", {
                          nodeId: selectedEl.nodeId,
                          patch:
                            selectedEl.tag === "svg"
                              ? { fill: e.target.value }
                              : {
                                  fill: e.target.value,
                                  backgroundColor: e.target.value,
                                },
                        })
                      }
                      className="size-4 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>

                  <label
                    className="flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2"
                    title="Opacity"
                  >
                    <span className="text-[11px] text-muted-foreground">
                      Opacity
                    </span>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      aria-label="Graphic opacity"
                      value={Math.round(
                        (selectedEl.styles.opacity ?? 1) * 100,
                      )}
                      onChange={(e) =>
                        postEditCmd("updateStyle", {
                          nodeId: selectedEl.nodeId,
                          patch: { opacity: Number(e.target.value) / 100 },
                        })
                      }
                      className="h-1 w-16 cursor-pointer accent-primary"
                    />
                    <span className="w-8 text-right font-mono text-[10.5px] tabular-nums text-muted-foreground">
                      {Math.round((selectedEl.styles.opacity ?? 1) * 100)}%
                    </span>
                  </label>

                  {renderOrderAndActions(selectedEl)}
                </>
              ) : (
                <>
                  <Select
                    value={selectedEl.styles.fontFamily || "Plus Jakarta Sans"}
                    onValueChange={(v) =>
                      postEditCmd("updateStyle", {
                        nodeId: selectedEl.nodeId,
                        patch: { fontFamily: v },
                      })
                    }
                  >
                    <SelectTrigger className="h-7 w-[138px] bg-background text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-card">
                      {fontOptions.map((f) => (
                        <SelectItem key={f} value={f} className="text-xs">
                          {f}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="flex items-center rounded-md border border-border bg-background">
                    <button
                      type="button"
                      aria-label="Decrease font size"
                      onClick={() =>
                        postEditCmd("updateStyle", {
                          nodeId: selectedEl.nodeId,
                          patch: {
                            fontSize: Math.max(8, selectedEl.styles.fontSize - 1),
                          },
                        })
                      }
                      className="cursor-pointer px-1.5 py-1 hover:bg-muted"
                    >
                      <Minus className="size-3" />
                    </button>
                    <span className="w-7 text-center font-mono text-[11px] tabular-nums">
                      {selectedEl.styles.fontSize}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase font size"
                      onClick={() =>
                        postEditCmd("updateStyle", {
                          nodeId: selectedEl.nodeId,
                          patch: {
                            fontSize: Math.min(72, selectedEl.styles.fontSize + 1),
                          },
                        })
                      }
                      className="cursor-pointer px-1.5 py-1 hover:bg-muted"
                    >
                      <Plus className="size-3" />
                    </button>
                  </div>

                  <label
                    className="flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border bg-background px-2"
                    title="Text Color"
                  >
                    <span className="font-serif text-[11px] font-bold">A</span>
                    <input
                      type="color"
                      value={selectedEl.styles.color || "#0f172a"}
                      onChange={(e) =>
                        postEditCmd("updateStyle", {
                          nodeId: selectedEl.nodeId,
                          patch: { color: e.target.value },
                        })
                      }
                      className="size-4 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>

                  <div className="flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5">
                    <button
                      type="button"
                      title="Bold"
                      onClick={() =>
                        postEditCmd("updateStyle", {
                          nodeId: selectedEl.nodeId,
                          patch: {
                            fontWeight:
                              Number(selectedEl.styles.fontWeight) >= 700
                                ? "400"
                                : "700",
                          },
                        })
                      }
                      className={cn(
                        "cursor-pointer rounded p-1",
                        Number(selectedEl.styles.fontWeight) >= 700
                          ? STUDIO_ACTIVE_SOFT
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Bold className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Italic"
                      onClick={() =>
                        postEditCmd("updateStyle", {
                          nodeId: selectedEl.nodeId,
                          patch: {
                            fontStyle:
                              selectedEl.styles.fontStyle === "italic"
                                ? "normal"
                                : "italic",
                          },
                        })
                      }
                      className={cn(
                        "cursor-pointer rounded p-1",
                        selectedEl.styles.fontStyle === "italic"
                          ? STUDIO_ACTIVE_SOFT
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Italic className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Underline"
                      onClick={() =>
                        postEditCmd("updateStyle", {
                          nodeId: selectedEl.nodeId,
                          patch: {
                            textDecoration:
                              selectedEl.styles.textDecoration === "underline"
                                ? "none"
                                : "underline",
                          },
                        })
                      }
                      className={cn(
                        "cursor-pointer rounded p-1",
                        selectedEl.styles.textDecoration === "underline"
                          ? STUDIO_ACTIVE_SOFT
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Underline className="size-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5">
                    {(["left", "center", "right"] as const).map((al) => {
                      const Icon =
                        al === "left"
                          ? AlignLeft
                          : al === "center"
                            ? AlignCenter
                            : AlignRight;
                      return (
                        <button
                          key={al}
                          type="button"
                          title={`Align ${al}`}
                          onClick={() =>
                            postEditCmd("updateStyle", {
                              nodeId: selectedEl.nodeId,
                              patch: { textAlign: al },
                            })
                          }
                          className={cn(
                            "cursor-pointer rounded p-1",
                            selectedEl.styles.textAlign === al
                              ? STUDIO_ACTIVE_SOFT
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <Icon className="size-3.5" />
                        </button>
                      );
                    })}
                  </div>

                  {renderOrderAndActions(selectedEl)}
                </>
              )
            ) : (
              <span className="pl-1 text-[11px] text-muted-foreground">
                Click to select or drag · Double-click text to type
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <div className="inline-flex items-center gap-0.5 rounded-lg bg-foreground/5 p-0.5">
              <button
                type="button"
                onClick={() => setFitWidth(true)}
                className={cn(
                  "inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] transition-colors",
                  fitWidth
                    ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Minimize2 className="size-3" />
                <span className="hidden sm:inline">Fit</span>
              </button>
              <button
                type="button"
                onClick={() => setFitWidth(false)}
                className={cn(
                  "inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] transition-colors",
                  !fitWidth
                    ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Maximize2 className="size-3" />
                <span className="hidden sm:inline">100%</span>
              </button>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={printing}
              onClick={onPrintPdf}
              title="Preview & Export PDF"
              className="h-7 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
            >
              {printing ? (
                <Spinner className="size-3" />
              ) : (
                <FileDown className="size-3.5 text-primary" />
              )}
              <span className="hidden md:inline">Export PDF</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={inspectorOpen ? "secondary" : "ghost"}
              onClick={onToggleInspector}
              aria-label={inspectorOpen ? "Hide Inspector" : "Show Inspector"}
              aria-pressed={inspectorOpen}
              className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
            >
              <SlidersHorizontal className="size-3.5" />
              <span className="hidden sm:inline">Inspector</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-background/80 px-3 py-1.5">
          <div className="hidden w-20 sm:block" />
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="inline-flex items-center gap-0.5 rounded-lg bg-foreground/5 p-0.5">
              <button
                type="button"
                onClick={() => setFitWidth(true)}
                className={cn(
                  "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors",
                  fitWidth
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                    : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                )}
              >
                <Minimize2 className="size-3.5" />
                <span>Fit Width</span>
              </button>
              <button
                type="button"
                onClick={() => setFitWidth(false)}
                className={cn(
                  "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors",
                  !fitWidth
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                    : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                )}
              >
                <Maximize2 className="size-3.5" />
                <span>100%</span>
              </button>
            </div>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={printing}
              onClick={onPrintPdf}
              className="h-7 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
            >
              {printing ? (
                <Spinner className="size-3" />
              ) : (
                <FileDown className="size-3.5 text-primary" />
              )}
              <span>Export PDF</span>
            </Button>

            <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 text-[10.5px] font-medium whitespace-nowrap text-emerald-700 dark:text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              <span>{isBlank ? "Blank A4" : "A4 Ready · Sample data"}</span>
            </span>
          </div>

          <Button
            type="button"
            size="sm"
            variant={inspectorOpen ? "secondary" : "ghost"}
            onClick={onToggleInspector}
            aria-label={inspectorOpen ? "Hide Inspector" : "Show Inspector"}
            aria-pressed={inspectorOpen}
            className="h-7 shrink-0 cursor-pointer gap-1 px-2 text-[11px]"
          >
            <SlidersHorizontal className="size-3.5" />
            <span className="hidden sm:inline">Inspector</span>
          </Button>
        </div>
      )}

      {/* Full-Stage Crisp White A4 Canvas (renders a plain blank A4 sheet when empty) */}
      <div
        ref={stageRef}
        className="flex min-h-0 flex-1 overflow-auto bg-muted/40 px-4 py-6 sm:px-6"
        onClick={() => {
          if (isEditMode) {
            setSelectedEl(null);
            postEditCmd("clearSelection");
          }
        }}
      >
        <div
          className="mx-auto shrink-0"
          style={{ width: `${scaledW}px`, minHeight: `${scaledH}px` }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="overflow-hidden rounded-[4px] bg-white shadow-2xl ring-1 ring-black/10 dark:ring-white/10"
            style={{
              width: `${A4_SHEET_WIDTH_PX}px`,
              height: `${A4_SHEET_HEIGHT_PX}px`,
              transform: `scale(${activeScale})`,
              transformOrigin: "top left",
            }}
          >
            {isEditMode ? (
              <iframe
                ref={editIframeRef}
                key={`doc-edit-${externalEditRev}`}
                sandbox="allow-scripts"
                title={`A4 editor: ${title || "Document"}`}
                srcDoc={editSrcDoc}
                className="block size-full border-0 bg-white"
              />
            ) : (
              <iframe
                sandbox=""
                title={`A4 preview: ${title || "Document"}`}
                srcDoc={previewSrcDoc}
                className="block size-full border-0 bg-white"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
