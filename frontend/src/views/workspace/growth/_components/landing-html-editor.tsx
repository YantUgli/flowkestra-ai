import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api.js";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  Copy,
  ExternalLink,
  Globe,
  Italic,
  Loader2,
  Lock,
  Minus,
  Monitor,
  Play,
  Plus,
  RotateCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  Underline,
  Unlock,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { STUDIO_ACTIVE_SOFT } from "@/components/studio-ui.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { cn } from "@/lib/utils.ts";
import {
  applySectionLayoutToHtml,
  buildLandingIframeSrcDoc,
  extractOmniFormSlugs,
  extractPageSectionsList,
  sanitizeLandingCss,
  sanitizeLandingHtml,
  type HtmlSectionLayoutState,
  type HtmlSelectedElementInfo,
} from "@/lib/landing-html-engine.ts";
import { CANVA_FONT_OPTIONS } from "./social-canvas-types.ts";
import {
  exportLandingPageToStandaloneHtml,
  type EditableLandingPage,
  type LandingBrandKit,
  type LandingCanvasElement,
  type LandingVersionSnapshot,
  type LandingViewport,
} from "./landing-page-types.ts";
import { renderLandingElementContent } from "./landing-page-renderer.tsx";
import { LandingBrowserCanvas } from "./landing-browser-canvas.tsx";
import { LandingDestinationPicker } from "./landing-destination-picker.tsx";
import {
  LandingHtmlRenderer,
  type LandingViewportMetrics,
} from "./landing-html-renderer.tsx";
import {
  LandingStudioInspector,
  type LandingStudioInspectorAssets,
} from "./landing-studio/landing-studio-inspector.tsx";
import type {
  LandingBrandLookPreset,
  LandingInspectorTab,
  PageLinkHealthItem,
} from "./landing-studio/landing-studio-types.ts";

type OverlayDragSession =
  | {
      mode: "move";
      id: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      moved: boolean;
      beforePage: EditableLandingPage;
    }
  | {
      mode: "resize";
      id: string;
      handle: "nw" | "ne" | "se" | "sw";
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      moved: boolean;
      beforePage: EditableLandingPage;
    };

export function LandingHtmlEditor({
  workspaceId,
  page,
  editorMode,
  viewport,
  onViewportChange,
  inspectorTab,
  onInspectorTabChange,
  inspectorOpen,
  onInspectorOpenChange,
  campaigns,
  onExitReferenceMode,
  codeDrawerOpen,
  onCodeDrawerOpenChange,
  onChangePage,
  onCommitPage,
  onUndoSnapshotPush,
  onUploadImage,
  onAskAiArtwork,
  onAskAgentSection,
  onQueuePrompt,
  onStartPrompt,
  onBrowserContextChange,
  onViewportMetricsChange,
  isBuildingWithGia = false,
  onDismissBuildingWithGia,
  selectedImageTargetRef,
  assets,
  brandKit,
}: {
  workspaceId: Id<"workspaces">;
  page: EditableLandingPage;
  editorMode: "preview" | "edit" | "reference";
  viewport: LandingViewport;
  onViewportChange?: (viewport: LandingViewport) => void;
  inspectorTab?: LandingInspectorTab;
  onInspectorTabChange?: (tab: LandingInspectorTab) => void;
  inspectorOpen?: boolean;
  onInspectorOpenChange?: (open: boolean) => void;
  campaigns?: Array<{ _id: Id<"marketingCampaigns">; name: string }>;
  onExitReferenceMode?: () => void;
  codeDrawerOpen: boolean;
  onCodeDrawerOpenChange: (open: boolean) => void;
  onChangePage: (next: EditableLandingPage) => void;
  onCommitPage: (next: EditableLandingPage) => void;
  onUndoSnapshotPush: (snapshot: EditableLandingPage) => void;
  onUploadImage: (file: File) => Promise<{ storageId: string; url: string | null }>;
  onAskAiArtwork: (sectionOrHint: string) => void;
  onAskAgentSection?: (sectionName: string, sectionId: string) => void;
  onQueuePrompt?: (prompt: string) => void;
  onStartPrompt?: (prompt: string) => void;
  onBrowserContextChange?: (summary: string | undefined) => void;
  onViewportMetricsChange?: (summary: string | undefined) => void;
  isBuildingWithGia?: boolean;
  onDismissBuildingWithGia?: () => void;
  selectedImageTargetRef?: React.MutableRefObject<
    ((imageUrl: string, title?: string) => void) | null
  >;
  assets: LandingStudioInspectorAssets;
  brandKit?: LandingBrandKit | null;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const previewStageContainerRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const overlayDragRef = useRef<OverlayDragSession | null>(null);

  const [iframeHeight, setIframeHeight] = useState(960);
  const [selectedHtmlEl, setSelectedHtmlEl] =
    useState<HtmlSelectedElementInfo | null>(null);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [photoTarget, setPhotoTarget] = useState<
    "element" | "section" | "overlay" | "inline_insert"
  >("element");
  const [sectionOverlayDarken, setSectionOverlayDarken] = useState(40);
  const [codeTab, setCodeTab] = useState<"html" | "css">("html");
  const [codeHtmlDraft, setCodeHtmlDraft] = useState(page.htmlContent ?? "");
  const [codeCssDraft, setCodeCssDraft] = useState(page.cssContent ?? "");
  const [previewReplayNonce, setPreviewReplayNonce] = useState(0);
  const [previewStageWidth, setPreviewStageWidth] = useState(1120);
  const [viewportMetrics, setViewportMetrics] =
    useState<LandingViewportMetrics | null>(null);

  const handleViewportMetrics = useCallback(
    (m: LandingViewportMetrics) => {
      setViewportMetrics(m);
      const parts = [
        `Preview Width Check: ${m.viewportWidth}px viewport, ${m.scrollWidth}px scrollWidth`,
        m.overflowPx > 1
          ? `OVERFLOW +${m.overflowPx}px (${m.overflowCount} elements${m.overflowSample.length ? `: ${m.overflowSample.join(", ")}` : ""})`
          : "No horizontal overflow",
        m.brokenImagesCount > 0
          ? `${m.brokenImagesCount} broken image${m.brokenImagesCount === 1 ? "" : "s"}${m.brokenImagesSample.length ? ` (${m.brokenImagesSample.join(", ")})` : ""}`
          : "All images loaded",
      ];
      onViewportMetricsChange?.(parts.join(" | "));
    },
    [onViewportMetricsChange],
  );

  // Uncontrolled fallbacks so callers omitting the new optional props work seamlessly
  const [uncontrolledViewport, setUncontrolledViewport] = useState<{
    forProp: LandingViewport;
    value: LandingViewport;
  } | null>(null);
  const effectiveViewport = onViewportChange
    ? viewport
    : uncontrolledViewport && uncontrolledViewport.forProp === viewport
      ? uncontrolledViewport.value
      : viewport;
  const handleSelectViewport = (next: LandingViewport) => {
    if (onViewportChange) {
      onViewportChange(next);
    } else {
      setUncontrolledViewport({ forProp: viewport, value: next });
    }
  };

  const [localInspectorTab, setLocalInspectorTab] =
    useState<LandingInspectorTab>("sections");
  const effectiveInspectorTab = inspectorTab ?? localInspectorTab;
  const handleInspectorTabChange = (tab: LandingInspectorTab) => {
    if (onInspectorTabChange) {
      onInspectorTabChange(tab);
    } else {
      setLocalInspectorTab(tab);
    }
  };

  const [localInspectorOpen, setLocalInspectorOpen] = useState<boolean>(() =>
    typeof window === "undefined" ? true : window.innerWidth >= 1024,
  );
  const effectiveInspectorOpen = inspectorOpen ?? localInspectorOpen;
  const handleInspectorOpenChange = (open: boolean) => {
    if (onInspectorOpenChange) {
      onInspectorOpenChange(open);
    } else {
      setLocalInspectorOpen(open);
    }
  };

  // Clear stale reference-site context whenever user leaves reference mode
  useEffect(() => {
    if (editorMode !== "reference") {
      onBrowserContextChange?.(undefined);
    }
  }, [editorMode, onBrowserContextChange]);

  // Measure preview stage width so 1440px desktop HTML scales cleanly without clipping
  useEffect(() => {
    if (editorMode !== "preview") return;
    const el = previewStageContainerRef.current;
    if (!el) return;
    const rafId = window.requestAnimationFrame(() => {
      if (el.clientWidth > 120) {
        setPreviewStageWidth(Math.floor(el.clientWidth));
      }
    });
    if (typeof ResizeObserver === "undefined") {
      return () => window.cancelAnimationFrame(rafId);
    }
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (typeof w === "number" && w > 120) {
        setPreviewStageWidth(Math.floor(w));
      }
    });
    ro.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [editorMode, effectiveViewport, page.htmlContent]);

  const previewDesktopScale = useMemo(() => {
    if (effectiveViewport !== "desktop") return 1;
    return Math.max(0.28, Math.min(1, Math.max(1, previewStageWidth - 2) / 1440));
  }, [effectiveViewport, previewStageWidth]);

  // Track latest rendered page in a ref without interrupting self-edits from iframe
  const pageRef = useRef(page);
  const lastExternalHtmlRef = useRef(page.htmlContent ?? "");
  const lastExternalCssRef = useRef(page.cssContent ?? "");
  const [committedIframeHtml, setCommittedIframeHtml] = useState(
    page.htmlContent ?? "",
  );
  const [iframeRevision, setIframeRevision] = useState(0);

  const embeddedFormSlugs = useMemo(
    () => extractOmniFormSlugs(committedIframeHtml),
    [committedIframeHtml],
  );
  const pageSections = useMemo(
    () => extractPageSectionsList(page.htmlContent ?? ""),
    [page.htmlContent],
  );
  const embeddedForms = useQuery(
    api.crm_intake.getPublicLeadFormsBySlugs,
    editorMode === "edit" && embeddedFormSlugs.length > 0
      ? { slugs: embeddedFormSlugs }
      : "skip",
  );
  const embeddedFormsRef = useRef(embeddedForms);
  useEffect(() => {
    embeddedFormsRef.current = embeddedForms;
  }, [embeddedForms]);

  useEffect(() => {
    if (editorMode !== "edit" || !embeddedForms || embeddedForms.length === 0) return;
    iframeRef.current?.contentWindow?.postMessage(
      { target: "omni-lp-frame", cmd: "hydrateForms", forms: embeddedForms },
      "*",
    );
  }, [editorMode, embeddedForms, iframeRevision]);

  const activeFontFamily = selectedHtmlEl?.styles.fontFamily;
  const availableFontOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: Array<{ family: string; label: string }> = [];
    const addFont = (family: string | undefined, label?: string) => {
      const clean = family?.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      options.push({ family: clean, label: label || clean });
    };
    for (const f of CANVA_FONT_OPTIONS) {
      addFont(f.family, f.label);
    }
    for (const gf of page.googleFonts ?? []) {
      addFont(gf);
    }
    if (activeFontFamily) {
      addFont(activeFontFamily);
    }
    return options;
  }, [page.googleFonts, activeFontFamily]);

  useEffect(() => {
    pageRef.current = page;
  });

  // Sync code drawer text & reload iframe only when HTML/CSS changes EXTERNALLY (AI / Undo / Page Switch)
  const incomingHtml = page.htmlContent ?? "";
  const incomingCss = page.cssContent ?? "";
  const selfCommitHtmlRef = useRef<string | null>(null);

  useEffect(() => {
    const cssChanged = incomingCss !== lastExternalCssRef.current;
    if (selfCommitHtmlRef.current === incomingHtml) {
      selfCommitHtmlRef.current = null;
      lastExternalHtmlRef.current = incomingHtml;
      if (cssChanged) {
        lastExternalCssRef.current = incomingCss;
        queueMicrotask(() => {
          setCodeCssDraft(incomingCss);
        });
      }
      return;
    }
    if (incomingHtml !== lastExternalHtmlRef.current) {
      lastExternalHtmlRef.current = incomingHtml;
      lastExternalCssRef.current = incomingCss;
      queueMicrotask(() => {
        setCodeHtmlDraft(incomingHtml);
        setCodeCssDraft(incomingCss);
        setCommittedIframeHtml(incomingHtml);
        setIframeRevision((r) => r + 1);
      });
    } else if (cssChanged) {
      lastExternalCssRef.current = incomingCss;
      queueMicrotask(() => {
        setCodeCssDraft(incomingCss);
      });
    }
  }, [incomingHtml, incomingCss]);

  useEffect(() => {
    if (editorMode !== "edit" && committedIframeHtml !== incomingHtml) {
      queueMicrotask(() => {
        setCommittedIframeHtml(incomingHtml);
      });
    }
  }, [editorMode, committedIframeHtml, incomingHtml]);

  // Compile srcDoc only when iframeRevision or external styling changes
  const editSrcDoc = useMemo(
    () =>
      buildLandingIframeSrcDoc({
        title: page.title,
        htmlContent: committedIframeHtml,
        cssContent: page.cssContent ?? "",
        googleFonts: page.googleFonts,
        mode: "edit",
        accentColor: page.accentColor,
      }),
    [
      committedIframeHtml,
      page.title,
      page.cssContent,
      page.googleFonts,
      page.accentColor,
    ],
  );

  const postEditorCmd = useCallback((msg: Record<string, unknown>) => {
    iframeRef.current?.contentWindow?.postMessage(
      { target: "omni-lp-editor", ...msg },
      "*",
    );
  }, []);

  // Expose image slot injector to parent when AI calls `generate_artwork`
  useEffect(() => {
    if (!selectedImageTargetRef) return;
    selectedImageTargetRef.current = (imageUrl: string) => {
      if (editorMode === "edit" && selectedHtmlEl) {
        if (selectedHtmlEl.isImageSlot) {
          postEditorCmd({
            cmd: "updateAttr",
            elementId: selectedHtmlEl.id,
            name: "src",
            value: imageUrl,
          });
        } else {
          postEditorCmd({
            cmd: "setSectionBg",
            elementId: selectedHtmlEl.id,
            backgroundImageUrl: imageUrl,
            overlayOpacity: sectionOverlayDarken / 100,
          });
        }
      }
    };
    return () => {
      if (selectedImageTargetRef) selectedImageTargetRef.current = null;
    };
  }, [
    selectedImageTargetRef,
    editorMode,
    selectedHtmlEl,
    sectionOverlayDarken,
    postEditorCmd,
  ]);

  // Listen to iframe scroll & section outline sync in Edit Page mode as well
  useEffect(() => {
    const onScrollMsg = (ev: MessageEvent) => {
      const data = ev.data as
        | { source?: string; type?: string; scrollX?: number; scrollY?: number; sections?: unknown }
        | undefined;
      if (!data || data.source !== "omni-lp-frame") return;
      const frame = iframeRef.current;
      if (!frame || ev.source !== frame.contentWindow) return;
      if (data.type === "scroll") {
        frame.dataset.omniScrollX = String(Math.round(Number(data.scrollX) || 0));
        frame.dataset.omniScrollY = String(Math.round(Number(data.scrollY) || 0));
      } else if (data.type === "outline" && Array.isArray(data.sections)) {
        frame.dataset.omniSectionsJson = JSON.stringify(data.sections.slice(0, 14));
      } else if (data.type === "requestFormSpecs") {
        const specs = embeddedFormsRef.current;
        if (specs && frame.contentWindow) {
          frame.contentWindow.postMessage(
            { target: "omni-lp-frame", cmd: "hydrateForms", forms: specs },
            "*",
          );
        }
      }
    };
    window.addEventListener("message", onScrollMsg);
    return () => window.removeEventListener("message", onScrollMsg);
  }, []);

  // Listen to iframe editor bridge events (selection, live HTML changes, auto-height)
  useEffect(() => {
    if (editorMode !== "edit") return;
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as
        | {
            source?: string;
            type?: string;
            height?: number;
            payload?: HtmlSelectedElementInfo | null;
            html?: string;
            recordUndo?: boolean;
          }
        | undefined;
      if (!data || data.source !== "omni-lp-editor") return;
      if (data.type === "resize" && typeof data.height === "number") {
        setIframeHeight(Math.max(720, Math.round(data.height) + 24));
      } else if (data.type === "select") {
        setSelectedHtmlEl(data.payload ?? null);
        if (data.payload) setSelectedOverlayId(null);
      } else if (data.type === "htmlChange" && typeof data.html === "string") {
        const clean = sanitizeLandingHtml(data.html);
        if (!clean) return;
        const cur = pageRef.current;
        if (data.recordUndo) {
          onUndoSnapshotPush(cur);
        }
        selfCommitHtmlRef.current = clean;
        setCodeHtmlDraft(clean);
        onChangePage({ ...cur, htmlContent: clean });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [editorMode, onChangePage, onUndoSnapshotPush]);

  // Handle Hybrid Canva Floating Overlay dragging & resizing
  const overlays = useMemo(
    () => page.floatingOverlays ?? [],
    [page.floatingOverlays],
  );
  const selectedOverlay = useMemo(
    () => overlays.find((o) => o.id === selectedOverlayId) ?? null,
    [overlays, selectedOverlayId],
  );

  const selectOverlayItem = useCallback(
    (id: string) => {
      setSelectedOverlayId(id);
      setSelectedHtmlEl(null);
      postEditorCmd({ cmd: "deselect" });
    },
    [postEditorCmd],
  );

  const startOverlayMove = (e: React.PointerEvent, el: LandingCanvasElement) => {
    e.stopPropagation();
    setSelectedOverlayId(el.id);
    setSelectedHtmlEl(null);
    postEditorCmd({ cmd: "deselect" });
    if (el.locked) return;
    overlayDragRef.current = {
      mode: "move",
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      moved: false,
      beforePage: page,
    };
  };

  const startOverlayResize = (
    e: React.PointerEvent,
    el: LandingCanvasElement,
    handle: "nw" | "ne" | "se" | "sw",
  ) => {
    e.stopPropagation();
    overlayDragRef.current = {
      mode: "resize",
      id: el.id,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
      moved: false,
      beforePage: page,
    };
  };

  useEffect(() => {
    const onPointerMove = (ev: PointerEvent) => {
      const drag = overlayDragRef.current;
      const stage = stageRef.current;
      if (!drag || !stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dxPct = ((ev.clientX - drag.startX) / rect.width) * 100;
      const dyPct = ((ev.clientY - drag.startY) / rect.height) * 100;
      if (Math.abs(ev.clientX - drag.startX) > 2 || Math.abs(ev.clientY - drag.startY) > 2) {
        drag.moved = true;
      }
      const cur = pageRef.current;
      const nextOverlays = (cur.floatingOverlays ?? []).map((el) => {
        if (el.id !== drag.id) return el;
        if (drag.mode === "move") {
          return {
            ...el,
            x: Math.max(-5, Math.min(92, Number((drag.origX + dxPct).toFixed(2)))),
            y: Math.max(0, Math.min(96, Number((drag.origY + dyPct).toFixed(2)))),
          };
        }
        let x = drag.origX;
        let y = drag.origY;
        let w = drag.origW;
        let h = drag.origH;
        if (drag.handle.includes("e")) w = Math.max(8, Math.min(95, drag.origW + dxPct));
        if (drag.handle.includes("s")) h = Math.max(3, Math.min(80, drag.origH + dyPct));
        if (drag.handle.includes("w")) {
          const nw = Math.max(8, drag.origW - dxPct);
          x = drag.origX + (drag.origW - nw);
          w = nw;
        }
        if (drag.handle.includes("n")) {
          const nh = Math.max(3, drag.origH - dyPct);
          y = drag.origY + (drag.origH - nh);
          h = nh;
        }
        return {
          ...el,
          x: Number(x.toFixed(2)),
          y: Number(y.toFixed(2)),
          width: Number(w.toFixed(2)),
          height: Number(h.toFixed(2)),
        };
      });
      onChangePage({ ...cur, floatingOverlays: nextOverlays });
    };

    const onPointerUp = () => {
      const drag = overlayDragRef.current;
      overlayDragRef.current = null;
      if (!drag || !drag.moved) return;
      onUndoSnapshotPush(drag.beforePage);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [onChangePage, onUndoSnapshotPush]);

  const insertInlineBlock = (
    kind: "text" | "button" | "image" | "form_embed" | "whatsapp_cta" | "booking_cta",
  ) => {
    const firstForm = assets.forms.find((f) => f.status !== "paused") ?? assets.forms[0];
    const firstWa =
      assets.whatsappLinks.find((w) => w.status !== "paused") ?? assets.whatsappLinks[0];
    const firstBook =
      assets.bookingPages.find((b) => b.status !== "paused") ?? assets.bookingPages[0];

    if (kind === "image") {
      setPhotoTarget("inline_insert");
      photoInputRef.current?.click();
      return;
    }

    let html = "";
    if (kind === "text") {
      html = `<div class="omni-inline-block"><p style="margin:0;font-size:16px;line-height:1.6;">Double-click to edit this copy block inside your section layout.</p></div>`;
    } else if (kind === "button") {
      const targetHref = firstForm
        ? `/f/${firstForm.slug}`
        : firstWa
          ? `/wa/${firstWa.slug}`
          : pageSections[pageSections.length - 1]
            ? `#${pageSections[pageSections.length - 1]!.anchor}`
            : "#contact";
      html = `<div class="omni-inline-cta-wrap"><a href="${targetHref}" class="omni-inline-cta">Get Started</a></div>`;
    } else if (kind === "form_embed") {
      if (!firstForm) {
        toast.info("Create a Flowkestra Lead Form first under Marketing → Forms.");
        return;
      }
      html = `<div class="omni-inline-form-wrap"><div data-omni-form="${firstForm.slug}"></div></div>`;
    } else if (kind === "whatsapp_cta") {
      if (!firstWa) {
        toast.info("Create a WhatsApp Link first under Marketing → Links.");
        return;
      }
      html = `<div class="omni-inline-cta-wrap"><a href="/wa/${firstWa.slug}" class="omni-inline-cta omni-inline-cta-wa">Chat on WhatsApp</a></div>`;
    } else if (kind === "booking_cta") {
      if (!firstBook) {
        toast.info("Create a Booking Calendar first under Sales & Ops → Bookings.");
        return;
      }
      html = `<div class="omni-inline-cta-wrap"><a href="/book/${firstBook.slug}" class="omni-inline-cta">Book a Call</a></div>`;
    }

    if (!html) return;
    postEditorCmd({
      cmd: "insertInlineBlock",
      elementId: selectedHtmlEl?.id,
      html,
    });
    toast.success("Block added to your section");
  };

  const applySectionLayoutPatch = (patch: Partial<HtmlSectionLayoutState>) => {
    if (!selectedHtmlEl) return;
    postEditorCmd({
      cmd: "setSectionLayout",
      elementId: selectedHtmlEl.id,
      layout: patch,
    });
  };

  const handleApplyBrandLook = (preset: LandingBrandLookPreset) => {
    const accentChanged = preset.accentColor !== page.accentColor;
    if (accentChanged) {
      let nextHtml = page.htmlContent;
      if (selectedHtmlEl?.sectionId && page.htmlContent) {
        const applied = applySectionLayoutToHtml(page.htmlContent, [
          {
            sectionId: selectedHtmlEl.sectionId,
            surface: preset.sectionSurface,
          },
        ]);
        if (applied.appliedCount > 0) nextHtml = applied.html;
      }
      onCommitPage({
        ...page,
        accentColor: preset.accentColor,
        htmlContent: nextHtml,
      });
    } else if (selectedHtmlEl) {
      postEditorCmd({
        cmd: "setSectionLayout",
        elementId: selectedHtmlEl.id,
        layout: { surface: preset.sectionSurface },
      });
      postEditorCmd({
        cmd: "setSectionBg",
        elementId: selectedHtmlEl.id,
        backgroundColor: preset.surfaceBg,
      });
    }
    toast.success(
      selectedHtmlEl
        ? `Applied "${preset.label}" look to ${selectedHtmlEl.sectionName}`
        : `Applied "${preset.label}" brand accent`,
    );
  };

  const handleRestoreSnapshot = (snap: LandingVersionSnapshot) => {
    onCommitPage({
      ...page,
      title: snap.title || page.title,
      htmlContent: snap.htmlContent ?? page.htmlContent,
      cssContent: snap.cssContent ?? page.cssContent,
      googleFonts: snap.googleFonts ?? page.googleFonts,
      accentColor: snap.accentColor || page.accentColor,
    });
    toast.success(`Restored backup "${snap.name}" (click Undo to revert)`);
  };

  const addFloatingOverlay = (
    kind: LandingCanvasElement["kind"],
    opts?: { text?: string; role?: string },
  ) => {
    const newId = `ov_${Date.now().toString(36)}`;
    const firstForm = assets.forms[0]?.slug;
    const firstWa = assets.whatsappLinks[0]?.slug;
    let nextEl: LandingCanvasElement;

    if (kind === "button") {
      nextEl = {
        id: newId,
        kind: "button",
        role: "cta",
        x: 38,
        y: 12,
        width: 22,
        height: 5,
        text: opts?.text ?? "Book Now",
        fontFamily: "Plus Jakarta Sans",
        fontSize: 16,
        fontWeight: "700",
        color: "#ffffff",
        backgroundColor: page.accentColor || "#2563eb",
        borderRadius: 999,
        href: "#contact",
      };
    } else if (kind === "shape") {
      nextEl = {
        id: newId,
        kind: "text",
        role: "badge",
        x: 36,
        y: 8,
        width: 28,
        height: 4,
        text: "LIMITED TIME OFFER",
        fontFamily: "Plus Jakarta Sans",
        fontSize: 13,
        fontWeight: "700",
        textAlign: "center",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        borderRadius: 999,
      };
    } else if (kind === "image") {
      nextEl = {
        id: newId,
        kind: "image",
        role: "overlay_image",
        x: 62,
        y: 10,
        width: 24,
        height: 16,
        borderRadius: 14,
      };
    } else if (kind === "form_embed") {
      nextEl = {
        id: newId,
        kind: "form_embed",
        x: 30,
        y: 55,
        width: 40,
        height: 22,
        formSlug: firstForm,
        borderRadius: 16,
      };
    } else if (kind === "whatsapp_cta") {
      nextEl = {
        id: newId,
        kind: "whatsapp_cta",
        x: 36,
        y: 50,
        width: 26,
        height: 5,
        text: "Chat on WhatsApp",
        backgroundColor: "#16a34a",
        color: "#ffffff",
        whatsappSlug: firstWa,
        borderRadius: 999,
      };
    } else {
      nextEl = {
        id: newId,
        kind: "text",
        x: 24,
        y: 10,
        width: 48,
        height: 6,
        text: "Double-click to edit overlay text",
        fontFamily: "Plus Jakarta Sans",
        fontSize: 24,
        fontWeight: "700",
        color: "#ffffff",
        textAlign: "center",
      };
    }

    const nextPage = {
      ...page,
      floatingOverlays: [...overlays, nextEl],
    };
    onCommitPage(nextPage);
    setSelectedOverlayId(newId);
    setSelectedHtmlEl(null);
    postEditorCmd({ cmd: "deselect" });

    if (kind === "image") {
      setPhotoTarget("overlay");
      photoInputRef.current?.click();
    }
  };

  const updateSelectedOverlay = (patch: Partial<LandingCanvasElement>) => {
    if (!selectedOverlay) return;
    onCommitPage({
      ...page,
      floatingOverlays: overlays.map((o) =>
        o.id === selectedOverlay.id ? { ...o, ...patch } : o,
      ),
    });
  };

  const handlePhotoChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { storageId, url } = await onUploadImage(file);
      if (!url) return;
      if (photoTarget === "inline_insert") {
        postEditorCmd({
          cmd: "insertInlineBlock",
          elementId: selectedHtmlEl?.id,
          html: `<div class="omni-inline-block"><img src="${url.replace(/"/g, "")}" alt="Uploaded visual" style="width:100%;height:auto;border-radius:14px;display:block;object-fit:cover;" /></div>`,
        });
        toast.success("Image inserted inline in section");
      } else if (photoTarget === "overlay" && selectedOverlay) {
        updateSelectedOverlay({ imageStorageId: storageId, imageUrl: url });
        toast.success("Overlay image updated");
      } else if (photoTarget === "section" && selectedHtmlEl) {
        postEditorCmd({
          cmd: "setSectionBg",
          elementId: selectedHtmlEl.id,
          backgroundImageUrl: url,
          overlayOpacity: sectionOverlayDarken / 100,
        });
        toast.success("Section background updated");
      } else if (selectedHtmlEl) {
        postEditorCmd({
          cmd: "updateAttr",
          elementId: selectedHtmlEl.id,
          name: "src",
          value: url,
        });
        toast.success("Image updated on page");
      }
    } catch {
      toast.error("Image upload failed");
    }
  };

  const handleOpenLiveTab = () => {
    if (page.htmlContent?.trim()) {
      const standalone = exportLandingPageToStandaloneHtml(page);
      const blob = new Blob([standalone], { type: "text/html;charset=utf-8" });
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      return;
    }
    if (page.status === "published" && page.slug) {
      window.open(`/p/${page.slug}`, "_blank", "noopener,noreferrer");
    }
  };

  const handleAskAiToFixLink = (item: PageLinkHealthItem) => {
    const issue = item.status.verified ? "" : item.status.reason;
    const prompt =
      item.kind === "form"
        ? `Please fix the embedded form "${item.label}" (${item.target}) on my "${page.title}" landing page. Problem: ${issue}. Connect it to an active Lead Form from my workspace.`
        : `Please fix the button/link "${item.label}" (${item.target}) on my "${page.title}" landing page. Problem: ${issue}. Update it to point to a valid active form, WhatsApp link, booking page, or section on this page.`;
    onQueuePrompt?.(prompt);
  };

  const renderCodeDrawer = () =>
    codeDrawerOpen && (
      <aside className="absolute inset-y-0 right-0 z-30 flex w-full max-w-[440px] flex-col border-l bg-background/95 shadow-2xl backdrop-blur-sm">
        <div className="flex items-center justify-between border-b px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground">
              Developer Code
            </span>
            <Tabs value={codeTab} onValueChange={(v) => setCodeTab(v as "html" | "css")}>
              <TabsList variant="segmented">
                {(["html", "css"] as const).map((t) => (
                  <TabsTrigger key={t} value={t} className="uppercase">
                    {t}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              title="Copy code"
              onClick={() => {
                void navigator.clipboard.writeText(
                  codeTab === "html" ? codeHtmlDraft : codeCssDraft,
                );
                toast.success(`Copied ${codeTab.toUpperCase()}!`);
              }}
              className="size-7 cursor-pointer"
            >
              <Copy className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Close code drawer"
              onClick={() => onCodeDrawerOpenChange(false)}
              className="size-7 cursor-pointer"
            >
              <X className="size-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
          <textarea
            value={codeTab === "html" ? codeHtmlDraft : codeCssDraft}
            onChange={(e) =>
              codeTab === "html"
                ? setCodeHtmlDraft(e.target.value)
                : setCodeCssDraft(e.target.value)
            }
            spellCheck={false}
            className="min-h-0 flex-1 resize-none rounded-lg border bg-muted/30 p-2.5 font-mono text-[11px] leading-relaxed outline-none focus:border-blue-600"
          />
          <Button
            type="button"
            size="sm"
            onClick={() => {
              const nextHtml = sanitizeLandingHtml(codeHtmlDraft);
              const nextCss = sanitizeLandingCss(codeCssDraft);
              onCommitPage({
                ...page,
                htmlContent: nextHtml,
                cssContent: nextCss,
              });
              lastExternalHtmlRef.current = nextHtml;
              setCommittedIframeHtml(nextHtml);
              setIframeRevision((r) => r + 1);
              toast.success("Applied code changes to page");
            }}
            className="w-full cursor-pointer bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Apply to Page
          </Button>
        </div>
      </aside>
    );

  // REFERENCE WEBSITE MODE: Full-stage live site browsing & layout cloning
  if (editorMode === "reference") {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-muted/20">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-muted/35 px-4 py-1.5 text-[11px] text-muted-foreground">
          <span className="flex min-w-0 items-center gap-2">
            <span className="size-1.5 shrink-0 rounded-full bg-blue-500" />
            <span>
              Reference Website Mode — browse any site for layout inspiration, or click Clone Site. Your Company Vault facts stay untouched.
            </span>
          </span>
          {onExitReferenceMode && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onExitReferenceMode}
              className="h-7 shrink-0 cursor-pointer gap-1 px-2 text-[11px] text-foreground hover:bg-foreground/5"
            >
              <ArrowLeft className="size-3" />
              <span>Back to Preview</span>
            </Button>
          )}
        </div>
        <div className="flex min-h-0 flex-1 items-stretch justify-center overflow-hidden p-0 md:p-2">
          <LandingBrowserCanvas
            workspaceId={workspaceId}
            page={page}
            viewport={effectiveViewport}
            onQueuePrompt={onQueuePrompt}
            onStartPrompt={onStartPrompt}
            onBrowserContextChange={onBrowserContextChange}
          />
        </div>
        {renderCodeDrawer()}
      </div>
    );
  }

  // PREVIEW MODE: Clean borderless frame — zero fake Chrome address bar
  if (editorMode === "preview") {
    const hasHtml = Boolean(page.htmlContent?.trim());
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-muted/25">
        <div className="flex min-h-10 shrink-0 flex-wrap items-center justify-center gap-2 border-b bg-background/80 px-3 py-1.5">
          <div className="inline-flex items-center gap-0.5 rounded-lg bg-foreground/5 p-0.5">
            {(
              [
                ["desktop", "Desktop", Monitor],
                ["tablet", "Tablet", Tablet],
                ["mobile", "Mobile", Smartphone],
              ] as const
            ).map(([val, label, Icon]) => {
              const active = effectiveViewport === val;
              return (
                <button
                  key={val}
                  type="button"
                  title={`${label} view`}
                  aria-label={`${label} view`}
                  onClick={() => handleSelectViewport(val)}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors",
                    active
                      ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                      : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
          </div>

          {hasHtml && (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setPreviewReplayNonce((n) => n + 1)}
                className="h-7 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
              >
                <Play className="size-3 text-blue-600 dark:text-blue-400" />
                <span>Replay Motion</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleOpenLiveTab}
                className="h-7 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
              >
                <ExternalLink className="size-3" />
                <span>Open Live Tab</span>
              </Button>
              {viewportMetrics && viewportMetrics.viewportWidth > 0 && (
                <span
                  title={
                    [
                      `${viewportMetrics.viewportWidth}px wide · scroll ${viewportMetrics.scrollWidth}px`,
                      viewportMetrics.overflowPx > 1
                        ? `Overflowing: ${viewportMetrics.overflowSample.join(", ") || `${viewportMetrics.overflowCount} elements`}`
                        : "No horizontal overflow",
                      viewportMetrics.brokenImagesCount > 0
                        ? `Broken images: ${viewportMetrics.brokenImagesSample.join(", ")}`
                        : "All images loaded",
                    ].join(" · ")
                  }
                  className={cn(
                    "inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-[10.5px] font-medium whitespace-nowrap tabular-nums",
                    viewportMetrics.overflowPx > 1 ||
                      viewportMetrics.brokenImagesCount > 0
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      : "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      viewportMetrics.overflowPx > 1 ||
                        viewportMetrics.brokenImagesCount > 0
                        ? "bg-amber-500"
                        : "bg-emerald-500",
                    )}
                  />
                  <span>
                    {viewportMetrics.viewportWidth}px ·{" "}
                    {viewportMetrics.overflowPx > 1
                      ? `+${viewportMetrics.overflowPx}px overflow`
                      : "No overflow"}
                    {viewportMetrics.brokenImagesCount > 0
                      ? ` · ${viewportMetrics.brokenImagesCount} broken img`
                      : ""}
                  </span>
                </span>
              )}
            </>
          )}
        </div>

        <div
          ref={previewStageContainerRef}
          className="flex min-h-0 flex-1 items-stretch justify-center overflow-hidden p-0 md:p-3"
        >
          {hasHtml ? (
            <div
              className={cn(
                "relative box-border overflow-hidden border bg-[#09090b] shadow-xl transition-all",
                effectiveViewport === "mobile"
                  ? "mx-auto h-full w-[398px] rounded-[28px] border-4 border-foreground/20 bg-[#09090b]"
                  : effectiveViewport === "tablet"
                    ? "mx-auto h-full w-full max-w-[772px] rounded-[20px] border-2 border-foreground/15 bg-[#09090b]"
                    : "h-full rounded-xl",
              )}
              style={
                effectiveViewport === "desktop"
                  ? { width: Math.max(240, Math.floor(1440 * previewDesktopScale)) }
                  : undefined
              }
            >
              {effectiveViewport === "desktop" ? (
                <div
                  style={{
                    width: 1440,
                    height: `${100 / previewDesktopScale}%`,
                    transform:
                      previewDesktopScale < 1
                        ? `scale(${previewDesktopScale})`
                        : undefined,
                    transformOrigin: "top left",
                  }}
                >
                  <LandingHtmlRenderer
                    key={`lp-preview-${previewReplayNonce}`}
                    page={page}
                    className="h-full w-[1440px]"
                    onViewportMetrics={handleViewportMetrics}
                  />
                </div>
              ) : (
                <div
                  className={cn(
                    "h-full w-full overflow-hidden bg-[#09090b]",
                    effectiveViewport === "mobile"
                      ? "rounded-[24px]"
                      : "rounded-[18px]",
                  )}
                >
                  <LandingHtmlRenderer
                    key={`lp-preview-narrow-${effectiveViewport}-${previewReplayNonce}`}
                    page={page}
                    className="h-full w-full"
                    onViewportMetrics={handleViewportMetrics}
                  />
                </div>
              )}
            </div>
          ) : isBuildingWithGia ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <div
                role="status"
                aria-live="polite"
                className="w-full max-w-md space-y-4 rounded-2xl border bg-card/80 p-6 text-center shadow-sm"
              >
                <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Loader2 className="size-5 animate-spin" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-semibold tracking-tight">
                    GIA is creating your landing page…
                  </h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Hang tight while GIA drafts your layout, copy, and links in the chat on the right. Your live preview will appear here automatically when ready.
                  </p>
                </div>
                {onDismissBuildingWithGia && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={onDismissBuildingWithGia}
                      className="cursor-pointer text-[11px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                    >
                      Show manual options instead
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <div className="w-full max-w-md space-y-4 rounded-2xl border bg-card/80 p-6 text-center shadow-sm">
                <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Sparkles className="size-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold tracking-tight">
                    Your page preview will appear here
                  </h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Describe what you want in the chat on the right, or import layout inspiration from any existing website.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      onQueuePrompt?.(
                        "Build a clean, mobile-friendly landing page using my Brand Kit and Company Vault facts. My offer is: ",
                      )
                    }
                    className="h-8 cursor-pointer gap-1.5 border border-primary/50 bg-primary/10 text-xs font-medium text-primary hover:bg-primary/15"
                  >
                    <Wand2 className="size-3.5" />
                    Ask AI to Build
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      onQueuePrompt?.(
                        "Inspect https:// as layout inspiration only (never copy their claims) and build a landing page for OUR business grounded in our Company Vault and Brand Kit.",
                      )
                    }
                    className="h-8 cursor-pointer gap-1.5 text-xs"
                  >
                    <Globe className="size-3.5" />
                    Import from Website
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {renderCodeDrawer()}
      </div>
    );
  }

  // EDIT PAGE MODE: Calm Formatting Bar + Seamless Canvas + 3-Tab Right Inspector
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-muted/20">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoChosen}
      />

      {/* Whisper-Quiet Contextual Formatting Bar */}
      <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-1.5 border-b bg-card px-3 py-1 text-xs">
        {selectedOverlay ? (
          <>
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              Floating Badge
            </span>
            {(selectedOverlay.kind === "text" || selectedOverlay.kind === "button") && (
              <>
                <Select
                  value={selectedOverlay.fontFamily ?? "Plus Jakarta Sans"}
                  onValueChange={(v) => updateSelectedOverlay({ fontFamily: v })}
                >
                  <SelectTrigger className="h-7 w-[144px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableFontOptions.map((f) => (
                      <SelectItem key={f.family} value={f.family}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex items-center rounded-md border bg-background">
                  <button
                    type="button"
                    aria-label="Decrease font size"
                    onClick={() =>
                      updateSelectedOverlay({
                        fontSize: Math.max(10, (selectedOverlay.fontSize ?? 18) - 2),
                      })
                    }
                    className="cursor-pointer px-1.5 py-1 hover:bg-muted"
                  >
                    <Minus className="size-3" />
                  </button>
                  <span className="w-8 text-center font-mono text-[11px]">
                    {selectedOverlay.fontSize ?? 18}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase font size"
                    onClick={() =>
                      updateSelectedOverlay({
                        fontSize: Math.min(96, (selectedOverlay.fontSize ?? 18) + 2),
                      })
                    }
                    className="cursor-pointer px-1.5 py-1 hover:bg-muted"
                  >
                    <Plus className="size-3" />
                  </button>
                </div>
                <label className="flex h-7 cursor-pointer items-center gap-1 rounded-md border bg-background px-2">
                  <span className="font-bold text-[11px]">A</span>
                  <input
                    type="color"
                    value={selectedOverlay.color ?? "#ffffff"}
                    onChange={(e) => updateSelectedOverlay({ color: e.target.value })}
                    className="size-4 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
                <label className="flex h-7 cursor-pointer items-center gap-1 rounded-md border bg-background px-2">
                  <span className="text-[10px] text-muted-foreground">Fill</span>
                  <input
                    type="color"
                    value={selectedOverlay.backgroundColor ?? "#2563eb"}
                    onChange={(e) =>
                      updateSelectedOverlay({ backgroundColor: e.target.value })
                    }
                    className="size-4 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
              </>
            )}
            <ConfirmDeleteButton
              itemName="floating badge"
              itemType="floating overlay"
              title="Remove floating badge?"
              onConfirm={() => {
                onCommitPage({
                  ...page,
                  floatingOverlays: overlays.filter((o) => o.id !== selectedOverlay.id),
                });
                setSelectedOverlayId(null);
              }}
              size="sm"
              variant="ghost"
              className="h-7 text-xs text-destructive"
            />
          </>
        ) : selectedHtmlEl &&
          (selectedHtmlEl.kind === "text" ||
            selectedHtmlEl.kind === "button" ||
            selectedHtmlEl.isImageSlot) ? (
          <>
            {(selectedHtmlEl.kind === "text" || selectedHtmlEl.kind === "button") && (
              <>
                <Select
                  value={selectedHtmlEl.styles.fontFamily || "Plus Jakarta Sans"}
                  onValueChange={(v) =>
                    postEditorCmd({
                      cmd: "updateStyle",
                      elementId: selectedHtmlEl.id,
                      patch: { fontFamily: v },
                    })
                  }
                >
                  <SelectTrigger className="h-7 w-[144px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableFontOptions.map((f) => (
                      <SelectItem key={f.family} value={f.family}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div className="flex items-center rounded-md border bg-background">
                  <button
                    type="button"
                    aria-label="Decrease font size"
                    onClick={() =>
                      postEditorCmd({
                        cmd: "updateStyle",
                        elementId: selectedHtmlEl.id,
                        patch: {
                          fontSize: Math.max(11, selectedHtmlEl.styles.fontSize - 2),
                        },
                      })
                    }
                    className="cursor-pointer px-1.5 py-1 hover:bg-muted"
                  >
                    <Minus className="size-3" />
                  </button>
                  <span className="w-8 text-center font-mono text-[11px]">
                    {selectedHtmlEl.styles.fontSize}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase font size"
                    onClick={() =>
                      postEditorCmd({
                        cmd: "updateStyle",
                        elementId: selectedHtmlEl.id,
                        patch: {
                          fontSize: Math.min(120, selectedHtmlEl.styles.fontSize + 2),
                        },
                      })
                    }
                    className="cursor-pointer px-1.5 py-1 hover:bg-muted"
                  >
                    <Plus className="size-3" />
                  </button>
                </div>

                <label
                  className="flex h-7 cursor-pointer items-center gap-1 rounded-md border bg-background px-2"
                  title="Text Color"
                >
                  <span className="font-serif text-[11px] font-bold">A</span>
                  <input
                    type="color"
                    value={selectedHtmlEl.styles.color || "#ffffff"}
                    onChange={(e) =>
                      postEditorCmd({
                        cmd: "updateStyle",
                        elementId: selectedHtmlEl.id,
                        patch: { color: e.target.value },
                      })
                    }
                    className="size-4 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>

                {selectedHtmlEl.kind === "button" && (
                  <>
                    <label
                      className="flex h-7 cursor-pointer items-center gap-1 rounded-md border bg-background px-2"
                      title="Button Fill"
                    >
                      <span className="text-[10px] text-muted-foreground">Fill</span>
                      <input
                        type="color"
                        value={selectedHtmlEl.styles.backgroundColor || "#2563eb"}
                        onChange={(e) =>
                          postEditorCmd({
                            cmd: "updateStyle",
                            elementId: selectedHtmlEl.id,
                            patch: { backgroundColor: e.target.value },
                          })
                        }
                        className="size-4 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                    <LandingDestinationPicker
                      href={selectedHtmlEl.href}
                      assets={assets}
                      pageSections={pageSections}
                      onSelectHref={(nextHref) =>
                        postEditorCmd({
                          cmd: "updateAttr",
                          elementId: selectedHtmlEl.id,
                          name: "href",
                          value: nextHref,
                        })
                      }
                    />
                  </>
                )}

                <div className="flex items-center gap-0.5 rounded-md border bg-background p-0.5">
                  <button
                    type="button"
                    title="Bold"
                    onClick={() =>
                      postEditorCmd({
                        cmd: "updateStyle",
                        elementId: selectedHtmlEl.id,
                        patch: {
                          fontWeight:
                            Number(selectedHtmlEl.styles.fontWeight) >= 700
                              ? "400"
                              : "700",
                        },
                      })
                    }
                    className={cn(
                      "cursor-pointer rounded p-1",
                      Number(selectedHtmlEl.styles.fontWeight) >= 700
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
                      postEditorCmd({
                        cmd: "updateStyle",
                        elementId: selectedHtmlEl.id,
                        patch: {
                          fontStyle:
                            selectedHtmlEl.styles.fontStyle === "italic"
                              ? "normal"
                              : "italic",
                        },
                      })
                    }
                    className={cn(
                      "cursor-pointer rounded p-1",
                      selectedHtmlEl.styles.fontStyle === "italic"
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
                      postEditorCmd({
                        cmd: "updateStyle",
                        elementId: selectedHtmlEl.id,
                        patch: {
                          textDecoration:
                            selectedHtmlEl.styles.textDecoration === "underline"
                              ? "none"
                              : "underline",
                        },
                      })
                    }
                    className={cn(
                      "cursor-pointer rounded p-1",
                      selectedHtmlEl.styles.textDecoration === "underline"
                        ? STUDIO_ACTIVE_SOFT
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Underline className="size-3.5" />
                  </button>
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
                          postEditorCmd({
                            cmd: "updateStyle",
                            elementId: selectedHtmlEl.id,
                            patch: { textAlign: al },
                          })
                        }
                        className={cn(
                          "cursor-pointer rounded p-1",
                          selectedHtmlEl.styles.textAlign === al
                            ? STUDIO_ACTIVE_SOFT
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <Icon className="size-3.5" />
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {selectedHtmlEl.isImageSlot && (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPhotoTarget("element");
                    photoInputRef.current?.click();
                  }}
                  className="h-7 cursor-pointer gap-1 px-2 text-xs"
                >
                  <Upload className="size-3" />
                  <span>Upload Photo</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    onAskAiArtwork(
                      `${selectedHtmlEl.sectionName} visual image slot`,
                    )
                  }
                  className="h-7 cursor-pointer gap-1 px-2 text-xs"
                >
                  <Wand2 className="size-3 text-blue-600 dark:text-blue-400" />
                  <span>AI Image</span>
                </Button>
              </div>
            )}
          </>
        ) : (
          <span className="truncate text-[11px] text-muted-foreground">
            Click any text, button, or section to edit — double-click words to type directly.
          </span>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => postEditorCmd({ cmd: "replayAnimations" })}
            className="h-7 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <Play className="size-3 text-blue-600 dark:text-blue-400" />
            <span className="hidden sm:inline">Replay Motion</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={effectiveInspectorOpen ? "secondary" : "ghost"}
            onClick={() => handleInspectorOpenChange(!effectiveInspectorOpen)}
            aria-label={effectiveInspectorOpen ? "Hide Inspector" : "Show Inspector"}
            aria-pressed={effectiveInspectorOpen}
            className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
          >
            <SlidersHorizontal className="size-3.5" />
            <span className="hidden sm:inline">Inspector</span>
          </Button>
        </div>
      </div>

      {/* MAIN BODY: Continuous Page Stage + Calm 3-Tab Right Inspector + Optional Code Drawer */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          className="flex min-h-0 flex-1 justify-center overflow-y-auto p-3 md:p-5"
          onClick={() => setSelectedOverlayId(null)}
        >
          <div
            ref={stageRef}
            className={cn(
              "relative overflow-hidden rounded-xl border bg-[#09090b] shadow-2xl transition-all",
              effectiveViewport === "mobile"
                ? "w-[392px]"
                : effectiveViewport === "tablet"
                  ? "w-[770px]"
                  : "w-full max-w-[1200px]",
            )}
            style={{ height: `${iframeHeight}px`, minHeight: "720px" }}
          >
            <iframe
              ref={iframeRef}
              data-omni-studio-frame="landing"
              key={`${page.pageId ?? "new"}_${iframeRevision}`}
              title={`${page.title} Visual Editor`}
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
              srcDoc={editSrcDoc}
              onLoad={() => {
                const specs = embeddedFormsRef.current;
                if (specs && specs.length > 0 && iframeRef.current?.contentWindow) {
                  iframeRef.current.contentWindow.postMessage(
                    { target: "omni-lp-frame", cmd: "hydrateForms", forms: specs },
                    "*",
                  );
                }
              }}
              className="block w-full border-0"
              style={{ height: `${iframeHeight}px` }}
            />

            {/* Hybrid Canva Floating Overlays Layer */}
            {overlays.map((el) => (
              <FloatingOverlayItem
                key={el.id}
                el={el}
                isSelected={el.id === selectedOverlayId}
                accentColor={page.accentColor}
                onSelect={() => selectOverlayItem(el.id)}
                onMoveStart={(e) => startOverlayMove(e, el)}
                onResizeStart={(e, handle) => startOverlayResize(e, el, handle)}
                onUpdate={updateSelectedOverlay}
                onDelete={() => {
                  onCommitPage({
                    ...page,
                    floatingOverlays: overlays.filter((o) => o.id !== el.id),
                  });
                  setSelectedOverlayId(null);
                }}
              />
            ))}
          </div>
        </div>

        {effectiveInspectorOpen && (
          <LandingStudioInspector
            page={page}
            activeTab={effectiveInspectorTab}
            onTabChange={handleInspectorTabChange}
            onClose={() => handleInspectorOpenChange(false)}
            selectedHtmlEl={selectedHtmlEl}
            sectionOverlayDarken={sectionOverlayDarken}
            onSectionOverlayDarkenChange={setSectionOverlayDarken}
            assets={assets}
            brandKit={brandKit}
            campaigns={campaigns}
            onChangePage={onChangePage}
            onCommitPage={onCommitPage}
            onUploadImage={onUploadImage}
            onSelectSection={(sectionId, sectionIndex) =>
              postEditorCmd({
                cmd: "selectSectionById",
                sectionId,
                sectionIndex,
              })
            }
            onMoveSection={(sectionId, sectionIndex, direction) =>
              postEditorCmd({
                cmd: "moveSection",
                sectionId,
                sectionIndex,
                direction,
              })
            }
            onDuplicateSection={(sectionId, sectionIndex) =>
              postEditorCmd({
                cmd: "duplicateSection",
                sectionId,
                sectionIndex,
              })
            }
            onDeleteSection={(sectionId, sectionIndex) =>
              postEditorCmd({
                cmd: "deleteSection",
                sectionId,
                sectionIndex,
              })
            }
            onAppendSection={(html) => {
              postEditorCmd({ cmd: "appendSection", html });
              toast.success("Section added to page");
            }}
            onApplyBrandLook={handleApplyBrandLook}
            onUpdateSectionBgColor={(color) => {
              if (!selectedHtmlEl) return;
              postEditorCmd({
                cmd: "setSectionBg",
                elementId: selectedHtmlEl.id,
                backgroundColor: color,
              });
            }}
            onPickSectionBgPhoto={() => {
              setPhotoTarget("section");
              photoInputRef.current?.click();
            }}
            onAskAiSectionBg={(sectionName) => onAskAiArtwork(sectionName)}
            onUpdateSectionLayout={applySectionLayoutPatch}
            onUpdateScrollMotion={(animValue) => {
              if (!selectedHtmlEl) return;
              postEditorCmd({
                cmd: "updateAttr",
                elementId: selectedHtmlEl.id,
                name: "data-omni-anim",
                value: animValue === "none" ? "" : animValue,
              });
            }}
            onInsertBlock={insertInlineBlock}
            onAddFloatingBadge={() => addFloatingOverlay("shape")}
            onRestoreSnapshot={handleRestoreSnapshot}
            onAskAgentSection={onAskAgentSection}
            onAskAiToFixLink={onQueuePrompt ? handleAskAiToFixLink : undefined}
          />
        )}

        {renderCodeDrawer()}
      </div>
    </div>
  );
}

function FloatingOverlayItem({
  el,
  isSelected,
  accentColor,
  onSelect,
  onMoveStart,
  onResizeStart,
  onUpdate,
  onDelete,
}: {
  el: LandingCanvasElement;
  isSelected: boolean;
  accentColor: string;
  onSelect: () => void;
  onMoveStart: (e: React.PointerEvent) => void;
  onResizeStart: (
    e: React.PointerEvent,
    handle: "nw" | "ne" | "se" | "sw",
  ) => void;
  onUpdate: (patch: Partial<LandingCanvasElement>) => void;
  onDelete: () => void;
}) {
  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerDown={onMoveStart}
      style={{
        left: `${el.x}%`,
        top: `${el.y}%`,
        width: `${el.width}%`,
        height: `${el.height}%`,
        opacity: el.opacity ?? 1,
        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
      }}
      className={cn(
        "absolute z-30 cursor-move select-none",
        isSelected
          ? "ring-2 ring-blue-600"
          : "hover:ring-1 hover:ring-blue-500/70",
      )}
    >
      {renderLandingElementContent(el, 0.85, { accentColor })}

      {isSelected && (
        <>
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute -top-8 left-1/2 z-40 flex -translate-x-1/2 items-center gap-0.5 rounded-full border bg-background/95 px-1.5 py-0.5 shadow-lg"
          >
            <button
              type="button"
              title={el.locked ? "Unlock" : "Lock"}
              onClick={() => onUpdate({ locked: !el.locked })}
              className="cursor-pointer rounded-full p-1 hover:bg-muted"
            >
              {el.locked ? (
                <Lock className="size-3 text-blue-600 dark:text-blue-400" />
              ) : (
                <Unlock className="size-3" />
              )}
            </button>
            <button
              type="button"
              title="Rotate 15°"
              onClick={() =>
                onUpdate({ rotation: ((el.rotation ?? 0) + 15) % 360 })
              }
              className="cursor-pointer rounded-full p-1 hover:bg-muted"
            >
              <RotateCw className="size-3" />
            </button>
            <ConfirmDeleteButton
              itemName="floating element"
              itemType="overlay"
              title="Remove floating element?"
              onConfirm={onDelete}
              size="icon"
              variant="ghost"
              className="size-6 rounded-full text-destructive"
            />
          </div>

          {!el.locked &&
            (
              [
                ["nw", "-top-1.5 -left-1.5 cursor-nwse-resize"],
                ["ne", "-top-1.5 -right-1.5 cursor-nesw-resize"],
                ["se", "-bottom-1.5 -right-1.5 cursor-nwse-resize"],
                ["sw", "-bottom-1.5 -left-1.5 cursor-nesw-resize"],
              ] as const
            ).map(([handle, posClass]) => (
              <span
                key={handle}
                onPointerDown={(e) => onResizeStart(e, handle)}
                className={cn(
                  "absolute z-40 size-2.5 rounded-full border-2 border-blue-600 bg-white shadow",
                  posClass,
                )}
              />
            ))}
        </>
      )}
    </div>
  );
}
