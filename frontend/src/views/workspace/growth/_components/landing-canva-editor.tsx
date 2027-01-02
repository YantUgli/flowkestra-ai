import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  ChevronDown,
  ChevronUp,
  CopyPlus,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  ImagePlus,
  Italic,
  Layers,
  LayoutGrid,
  Link2,
  Lock,
  MessageCircle,
  Minus,
  Monitor,
  Paintbrush,
  Palette,
  Plus,
  RotateCw,
  Smartphone,
  Sparkles,
  Square,
  Strikethrough,
  Type,
  Underline,
  Unlock,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import {
  STUDIO_ACTIVE_BTN,
  STUDIO_ACTIVE_SOFT,
  STUDIO_GREEN_OUTLINE,
  STUDIO_PRIMARY_CTA,
  StudioSlider,
} from "@/components/studio-ui.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { cn } from "@/lib/utils.ts";
import { CANVA_FONT_OPTIONS } from "./social-canvas-types.ts";
import {
  buildBlueprintSection,
  cloneLandingSection,
  LANDING_DEFAULT_SECTION_HEIGHT,
  LANDING_DESKTOP_WIDTH,
  LANDING_SECTION_GRADIENTS,
  SECTION_BLUEPRINT_META,
  type EditableLandingPage,
  type LandingAnimateStyle,
  type LandingCanvasElement,
  type LandingSection,
  type LandingTextEffect,
} from "./landing-page-types.ts";
import {
  LandingPageRenderer,
  renderLandingElementContent,
} from "./landing-page-renderer.tsx";

type WorkspaceAssetList = {
  forms: Array<{ _id: string; name: string; slug: string; title: string; status: string }>;
  whatsappLinks: Array<{ _id: string; name: string; slug: string; status: string }>;
  chatbots: Array<{ _id: string; name: string; slug: string; status: string }>;
};

type DragSession =
  | {
      mode: "move";
      sectionId: string;
      elementId: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      moved: boolean;
      beforePage: EditableLandingPage;
    }
  | {
      mode: "resize";
      sectionId: string;
      elementId: string;
      handle: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      moved: boolean;
      beforePage: EditableLandingPage;
    }
  | {
      mode: "rotate";
      sectionId: string;
      elementId: string;
      centerPxX: number;
      centerPxY: number;
      startAngle: number;
      origRotation: number;
      moved: boolean;
      beforePage: EditableLandingPage;
    };

type CopiedElementStyle = Partial<
  Pick<
    LandingCanvasElement,
    | "fontFamily"
    | "fontSize"
    | "fontWeight"
    | "fontStyle"
    | "textDecoration"
    | "uppercase"
    | "color"
    | "backgroundColor"
    | "borderColor"
    | "borderRadius"
    | "textEffect"
    | "animate"
    | "opacity"
  >
>;

export function LandingCanvaEditor({
  page,
  activeSectionIndex,
  onSelectSectionIndex,
  onChangePage,
  onCommitPage,
  onUndoSnapshotPush,
  onUploadImage,
  onAskAiArtwork,
  onPublish,
  publishing,
  previewOpen,
  onPreviewOpenChange,
  assets,
  livePublicUrl,
}: {
  page: EditableLandingPage;
  activeSectionIndex: number;
  onSelectSectionIndex: (idx: number) => void;
  onChangePage: (next: EditableLandingPage) => void;
  onCommitPage: (next: EditableLandingPage) => void;
  onUndoSnapshotPush: (snapshot: EditableLandingPage) => void;
  onUploadImage: (file: File) => Promise<{ storageId: string; url: string | null }>;
  onAskAiArtwork: (sectionName: string) => void;
  onPublish: () => void;
  publishing?: boolean;
  previewOpen: boolean;
  onPreviewOpenChange: (open: boolean) => void;
  assets: WorkspaceAssetList;
  livePublicUrl?: string | null;
}) {
  const safeSectionIdx = Math.max(
    0,
    Math.min(activeSectionIndex, Math.max(0, page.sections.length - 1)),
  );
  const activeSection = page.sections[safeSectionIdx];

  const [selected, setSelected] = useState<{
    sectionId: string;
    elementId: string;
  } | null>(null);
  const [editingElId, setEditingElId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState("");
  const [copiedStyle, setCopiedStyle] = useState<CopiedElementStyle | null>(null);
  const [zoomPct, setZoomPct] = useState(72);
  const [gridOverviewOpen, setGridOverviewOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("mobile");
  const [openMenu, setOpenMenu] = useState<
    "add" | "blueprint" | "effects" | "animate" | "position" | "bg" | "faq" | null
  >(null);
  const [snapGuides, setSnapGuides] = useState<{
    sectionId: string;
    x: number | null;
    y: number | null;
  } | null>(null);
  const [stageAvailWidth, setStageAvailWidth] = useState(900);

  const stageWrapRef = useRef<HTMLDivElement>(null);
  const sectionBoardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dragRef = useRef<DragSession | null>(null);
  const justDraggedRef = useRef(false);
  const latestPageRef = useRef(page);
  const bgUploadInputRef = useRef<HTMLInputElement>(null);
  const elImageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    latestPageRef.current = page;
  });

  useEffect(() => {
    const node = stageWrapRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setStageAvailWidth(entry.contentRect.width);
        }
      }
    });
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  const selectedElement = useMemo(() => {
    if (!selected) return null;
    const sec = page.sections.find((s) => s.id === selected.sectionId);
    if (!sec) return null;
    return sec.elements.find((el) => el.id === selected.elementId) ?? null;
  }, [page.sections, selected]);

  // Measured desktop board width inside the stage
  const boardWidthPx = Math.max(
    360,
    Math.min(1080, Math.round((stageAvailWidth - 88) * (zoomPct / 100))),
  );
  const fontScale = boardWidthPx / LANDING_DESKTOP_WIDTH;

  const updateSectionAt = (
    sectionId: string,
    updater: (sec: LandingSection) => LandingSection,
    commit = true,
  ) => {
    const next: EditableLandingPage = {
      ...page,
      sections: page.sections.map((s) => (s.id === sectionId ? updater(s) : s)),
    };
    if (commit) onCommitPage(next);
    else onChangePage(next);
  };

  const updateSelectedElement = (
    patch: Partial<LandingCanvasElement>,
    commit = true,
  ) => {
    if (!selected) return;
    updateSectionAt(
      selected.sectionId,
      (sec) => ({
        ...sec,
        elements: sec.elements.map((el) =>
          el.id === selected.elementId ? { ...el, ...patch } : el,
        ),
      }),
      commit,
    );
  };

  // Drag / Resize / Rotate pointer lifecycle
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const sess = dragRef.current;
      const curPage = latestPageRef.current;
      if (!sess) return;
      const board = sectionBoardRefs.current[sess.sectionId];
      if (!board) return;
      const rect = board.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const sec = curPage.sections.find((s) => s.id === sess.sectionId);
      if (!sec) return;

      if (sess.mode === "move") {
        const dxPct = ((e.clientX - sess.startX) / rect.width) * 100;
        const dyPct = ((e.clientY - sess.startY) / rect.height) * 100;
        if (!sess.moved && Math.hypot(e.clientX - sess.startX, e.clientY - sess.startY) < 4) {
          return;
        }
        sess.moved = true;
        let nextX = Math.max(-20, Math.min(96, sess.origX + dxPct));
        let nextY = Math.max(-10, Math.min(96, sess.origY + dyPct));

        let guideX: number | null = null;
        let guideY: number | null = null;
        const centerX = nextX + sess.origW / 2;
        const centerY = nextY + sess.origH / 2;
        if (Math.abs(centerX - 50) < 1.8) {
          nextX = 50 - sess.origW / 2;
          guideX = 50;
        } else if (Math.abs(nextX - 8) < 1.5) {
          nextX = 8;
          guideX = 8;
        }
        if (Math.abs(centerY - 50) < 1.8) {
          nextY = 50 - sess.origH / 2;
          guideY = 50;
        }
        setSnapGuides({ sectionId: sess.sectionId, x: guideX, y: guideY });

        onChangePage({
          ...curPage,
          sections: curPage.sections.map((s) =>
            s.id === sess.sectionId
              ? {
                  ...s,
                  elements: s.elements.map((el) =>
                    el.id === sess.elementId
                      ? { ...el, x: Number(nextX.toFixed(2)), y: Number(nextY.toFixed(2)) }
                      : el,
                  ),
                }
              : s,
          ),
        });
      } else if (sess.mode === "resize") {
        const dxPct = ((e.clientX - sess.startX) / rect.width) * 100;
        const dyPct = ((e.clientY - sess.startY) / rect.height) * 100;
        sess.moved = true;
        let nextX = sess.origX;
        let nextY = sess.origY;
        let nextW = sess.origW;
        let nextH = sess.origH;
        const h = sess.handle;
        if (h.includes("e")) nextW = Math.max(6, sess.origW + dxPct);
        if (h.includes("s")) nextH = Math.max(4, sess.origH + dyPct);
        if (h.includes("w")) {
          const wDelta = Math.min(sess.origW - 6, dxPct);
          nextX = sess.origX + wDelta;
          nextW = sess.origW - wDelta;
        }
        if (h.includes("n")) {
          const hDelta = Math.min(sess.origH - 4, dyPct);
          nextY = sess.origY + hDelta;
          nextH = sess.origH - hDelta;
        }

        onChangePage({
          ...curPage,
          sections: curPage.sections.map((s) =>
            s.id === sess.sectionId
              ? {
                  ...s,
                  elements: s.elements.map((el) =>
                    el.id === sess.elementId
                      ? {
                          ...el,
                          x: Number(nextX.toFixed(2)),
                          y: Number(nextY.toFixed(2)),
                          width: Number(nextW.toFixed(2)),
                          height: Number(nextH.toFixed(2)),
                        }
                      : el,
                  ),
                }
              : s,
          ),
        });
      } else if (sess.mode === "rotate") {
        sess.moved = true;
        const angle =
          (Math.atan2(e.clientY - sess.centerPxY, e.clientX - sess.centerPxX) *
            180) /
          Math.PI;
        let nextRot = Math.round(sess.origRotation + (angle - sess.startAngle));
        if (Math.abs(nextRot) < 4) nextRot = 0;

        onChangePage({
          ...curPage,
          sections: curPage.sections.map((s) =>
            s.id === sess.sectionId
              ? {
                  ...s,
                  elements: s.elements.map((el) =>
                    el.id === sess.elementId ? { ...el, rotation: nextRot } : el,
                  ),
                }
              : s,
          ),
        });
      }
    };

    const onUp = () => {
      const sess = dragRef.current;
      dragRef.current = null;
      setSnapGuides(null);
      if (sess?.moved) {
        justDraggedRef.current = true;
        window.setTimeout(() => {
          justDraggedRef.current = false;
        }, 0);
        onUndoSnapshotPush(sess.beforePage);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [onChangePage, onUndoSnapshotPush]);

  const startMove = (
    e: React.PointerEvent,
    sec: LandingSection,
    el: LandingCanvasElement,
  ) => {
    if (e.button !== 0 || editingElId === el.id) return;
    e.stopPropagation();
    const sIdx = page.sections.findIndex((s) => s.id === sec.id);
    if (sIdx >= 0) onSelectSectionIndex(sIdx);
    setSelected({ sectionId: sec.id, elementId: el.id });
    setOpenMenu(null);

    if (sec.locked || el.locked) return;

    if (copiedStyle) {
      onCommitPage({
        ...page,
        sections: page.sections.map((s) =>
          s.id === sec.id
            ? {
                ...s,
                elements: s.elements.map((item) =>
                  item.id === el.id ? { ...item, ...copiedStyle } : item,
                ),
              }
            : s,
        ),
      });
      setCopiedStyle(null);
      toast.success("Style pasted to element");
      return;
    }

    dragRef.current = {
      mode: "move",
      sectionId: sec.id,
      elementId: el.id,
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

  const startResize = (
    e: React.PointerEvent,
    sec: LandingSection,
    el: LandingCanvasElement,
    handle: string,
  ) => {
    if (e.button !== 0 || sec.locked || el.locked) return;
    e.stopPropagation();
    dragRef.current = {
      mode: "resize",
      sectionId: sec.id,
      elementId: el.id,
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

  const startRotate = (
    e: React.PointerEvent,
    sec: LandingSection,
    el: LandingCanvasElement,
  ) => {
    if (e.button !== 0 || sec.locked || el.locked) return;
    e.stopPropagation();
    const board = sectionBoardRefs.current[sec.id];
    if (!board) return;
    const rect = board.getBoundingClientRect();
    const centerPxX = rect.left + ((el.x + el.width / 2) / 100) * rect.width;
    const centerPxY = rect.top + ((el.y + el.height / 2) / 100) * rect.height;
    const startAngle =
      (Math.atan2(e.clientY - centerPxY, e.clientX - centerPxX) * 180) / Math.PI;
    dragRef.current = {
      mode: "rotate",
      sectionId: sec.id,
      elementId: el.id,
      centerPxX,
      centerPxY,
      startAngle,
      origRotation: el.rotation ?? 0,
      moved: false,
      beforePage: page,
    };
  };

  const addElementToActiveSection = (
    kind: LandingCanvasElement["kind"],
    shapeType?: "rect" | "circle",
  ) => {
    if (!activeSection) return;
    const id = `el_${Date.now().toString(36).slice(-5)}`;
    let nextEl: LandingCanvasElement;
    if (kind === "button") {
      nextEl = {
        id,
        kind: "button",
        role: "cta",
        x: 38,
        y: 72,
        width: 24,
        height: 8,
        text: "Get Started Now",
        href: "#contact",
        fontFamily: "Inter",
        fontSize: 18,
        fontWeight: "700",
        textAlign: "center",
        color: "#ffffff",
        backgroundColor: page.accentColor || "#2563eb",
        borderRadius: 999,
      };
    } else if (kind === "whatsapp_cta") {
      nextEl = {
        id,
        kind: "whatsapp_cta",
        role: "cta",
        x: 37,
        y: 72,
        width: 26,
        height: 8,
        text: "Chat on WhatsApp",
        whatsappSlug: assets.whatsappLinks[0]?.slug,
        fontFamily: "Inter",
        fontSize: 18,
        fontWeight: "700",
        textAlign: "center",
        color: "#ffffff",
        backgroundColor: "#16a34a",
        borderRadius: 999,
      };
    } else if (kind === "form_embed") {
      nextEl = {
        id,
        kind: "form_embed",
        role: "form",
        x: 28,
        y: 20,
        width: 44,
        height: 64,
        text: "Lead Capture Form",
        formSlug: assets.forms[0]?.slug,
        color: "#ffffff",
        backgroundColor: "rgba(255,255,255,0.08)",
        borderColor: "rgba(255,255,255,0.22)",
        borderRadius: 22,
      };
    } else if (kind === "faq_list") {
      nextEl = {
        id,
        kind: "faq_list",
        role: "faq",
        x: 24,
        y: 24,
        width: 52,
        height: 60,
        color: "#ffffff",
        backgroundColor: "rgba(255,255,255,0.08)",
        borderColor: "rgba(255,255,255,0.2)",
        borderRadius: 16,
        faqItems: [
          {
            q: "How does onboarding work?",
            a: "Once you submit the form, our team schedules a 15-minute kickoff.",
          },
          {
            q: "Can I cancel anytime?",
            a: "Yes, flexible monthly plans with zero hidden fees.",
          },
        ],
      };
    } else if (kind === "shape") {
      nextEl = {
        id,
        kind: "shape",
        role: "accent_shape",
        shapeType: shapeType ?? "rect",
        x: 38,
        y: 34,
        width: 24,
        height: 28,
        opacity: 0.35,
        backgroundColor: page.accentColor || "#38bdf8",
        borderRadius: shapeType === "circle" ? 9999 : 24,
      };
    } else if (kind === "image") {
      elImageInputRef.current?.click();
      setOpenMenu(null);
      return;
    } else {
      nextEl = {
        id,
        kind: "text",
        role: "custom",
        x: 25,
        y: 38,
        width: 50,
        height: 14,
        text: "Double-click to edit headline",
        fontFamily: "Plus Jakarta Sans",
        fontSize: 44,
        fontWeight: "700",
        textAlign: "center",
        color: "#ffffff",
        lineHeight: 1.15,
      };
    }

    updateSectionAt(activeSection.id, (sec) => ({
      ...sec,
      elements: [...sec.elements, nextEl],
    }));
    setSelected({ sectionId: activeSection.id, elementId: nextEl.id });
    setOpenMenu(null);
  };

  const duplicateSelected = () => {
    if (!selected || !selectedElement) return;
    const clone: LandingCanvasElement = {
      ...selectedElement,
      id: `el_${Date.now().toString(36).slice(-5)}`,
      x: Math.min(88, selectedElement.x + 3),
      y: Math.min(88, selectedElement.y + 4),
    };
    updateSectionAt(selected.sectionId, (sec) => ({
      ...sec,
      elements: [...sec.elements, clone],
    }));
    setSelected({ sectionId: selected.sectionId, elementId: clone.id });
  };

  const deleteSelected = () => {
    if (!selected) return;
    updateSectionAt(selected.sectionId, (sec) => ({
      ...sec,
      elements: sec.elements.filter((el) => el.id !== selected.elementId),
    }));
    setSelected(null);
  };

  const reorderSelectedElement = (dir: "forward" | "backward") => {
    if (!selected) return;
    updateSectionAt(selected.sectionId, (sec) => {
      const idx = sec.elements.findIndex((el) => el.id === selected.elementId);
      if (idx < 0) return sec;
      const target =
        dir === "forward"
          ? Math.min(sec.elements.length - 1, idx + 1)
          : Math.max(0, idx - 1);
      if (target === idx) return sec;
      const copy = [...sec.elements];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item!);
      return { ...sec, elements: copy };
    });
  };

  const alignSelectedElement = (
    axis: "x" | "y",
    pos: "start" | "center" | "end",
  ) => {
    if (!selected || !selectedElement) return;
    if (axis === "x") {
      const nextX =
        pos === "start"
          ? 6
          : pos === "end"
            ? 94 - selectedElement.width
            : (100 - selectedElement.width) / 2;
      updateSelectedElement({ x: Number(nextX.toFixed(2)) });
    } else {
      const nextY =
        pos === "start"
          ? 8
          : pos === "end"
            ? 92 - selectedElement.height
            : (100 - selectedElement.height) / 2;
      updateSelectedElement({ y: Number(nextY.toFixed(2)) });
    }
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= page.sections.length) return;
    const copy = [...page.sections];
    const [sec] = copy.splice(idx, 1);
    copy.splice(target, 0, sec!);
    onCommitPage({ ...page, sections: copy });
    onSelectSectionIndex(target);
  };

  const addBlueprintSection = (blueprintId: Parameters<typeof buildBlueprintSection>[0]) => {
    const fresh = buildBlueprintSection(blueprintId, {
      accentColor: page.accentColor,
    });
    const insertIdx = safeSectionIdx + 1;
    const copy = [...page.sections];
    copy.splice(insertIdx, 0, fresh);
    onCommitPage({ ...page, sections: copy });
    onSelectSectionIndex(insertIdx);
    setSelected(null);
    setOpenMenu(null);
  };

  const handleImageElementUpload = async (file: File) => {
    if (!activeSection) return;
    try {
      const { storageId, url } = await onUploadImage(file);
      const id = `el_${Date.now().toString(36).slice(-5)}`;
      const imgEl: LandingCanvasElement = {
        id,
        kind: "image",
        role: "media",
        x: 56,
        y: 22,
        width: 34,
        height: 46,
        imageStorageId: storageId,
        imageUrl: url,
        borderRadius: 20,
      };
      updateSectionAt(activeSection.id, (sec) => ({
        ...sec,
        elements: [...sec.elements, imgEl],
      }));
      setSelected({ sectionId: activeSection.id, elementId: id });
      toast.success("Image added to section");
    } catch {
      toast.error("Could not upload image");
    }
  };

  const handleSectionBgUpload = async (file: File) => {
    if (!activeSection) return;
    try {
      const { storageId, url } = await onUploadImage(file);
      updateSectionAt(activeSection.id, (sec) => ({
        ...sec,
        backgroundImageStorageId: storageId,
        backgroundImageUrl: url,
        overlayOpacity: sec.overlayOpacity ?? 0.42,
      }));
      toast.success("Section background updated");
    } catch {
      toast.error("Could not upload section background");
    }
  };

  const commitInlineText = () => {
    if (!editingElId) return;
    updateSelectedElement({ text: editingDraft });
    setEditingElId(null);
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-muted/25">
      {/* Hidden file inputs */}
      <input
        ref={elImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImageElementUpload(f);
          e.target.value = "";
        }}
      />
      <input
        ref={bgUploadInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleSectionBgUpload(f);
          e.target.value = "";
        }}
      />

      {/* TOP CANVA CONTEXT FORMATTING BAR (mirrors Canva Website screenshot + OMNI Add bar) */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b bg-background/95 px-3 py-1.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-1.5">
          {selectedElement ? (
            <>
              {(selectedElement.kind === "text" ||
                selectedElement.kind === "button" ||
                selectedElement.kind === "whatsapp_cta") && (
                <>
                  {/* Font Selector */}
                  <Select
                    value={selectedElement.fontFamily || "Plus Jakarta Sans"}
                    onValueChange={(val) =>
                      updateSelectedElement({ fontFamily: val })
                    }
                  >
                    <SelectTrigger className="h-7 w-[138px] text-xs font-medium">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CANVA_FONT_OPTIONS.map((f) => (
                        <SelectItem key={f.family} value={f.family}>
                          <span style={{ fontFamily: f.family }}>{f.label}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* Font Size - / + */}
                  <div className="inline-flex h-7 items-center rounded-md border bg-background px-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElement({
                          fontSize: Math.max(11, (selectedElement.fontSize ?? 28) - 3),
                        })
                      }
                      className="cursor-pointer p-1 text-muted-foreground hover:text-foreground"
                      title="Decrease font size"
                    >
                      <Minus className="size-3" />
                    </button>
                    <span className="w-8 text-center text-xs font-semibold tabular-nums">
                      {Math.round(selectedElement.fontSize ?? 28)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElement({
                          fontSize: Math.min(130, (selectedElement.fontSize ?? 28) + 3),
                        })
                      }
                      className="cursor-pointer p-1 text-muted-foreground hover:text-foreground"
                      title="Increase font size"
                    >
                      <Plus className="size-3" />
                    </button>
                  </div>
                </>
              )}

              {/* Text & Fill Colors */}
              <label
                title="Text / Foreground color"
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border bg-background px-1.5 text-[11px] font-semibold"
              >
                <span>A</span>
                <span
                  className="size-3.5 rounded-sm border border-black/20"
                  style={{ backgroundColor: selectedElement.color ?? "#ffffff" }}
                />
                <input
                  type="color"
                  value={
                    selectedElement.color?.startsWith("#")
                      ? selectedElement.color.slice(0, 7)
                      : "#ffffff"
                  }
                  onChange={(e) => updateSelectedElement({ color: e.target.value })}
                  className="sr-only"
                />
              </label>

              {(selectedElement.kind === "button" ||
                selectedElement.kind === "whatsapp_cta" ||
                selectedElement.kind === "shape" ||
                selectedElement.kind === "form_embed") && (
                <label
                  title="Fill color"
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border bg-background px-1.5 text-[11px]"
                >
                  <Palette className="size-3 text-muted-foreground" />
                  <span
                    className="size-3.5 rounded-sm border border-black/20"
                    style={{
                      backgroundColor:
                        selectedElement.backgroundColor?.startsWith("#")
                          ? selectedElement.backgroundColor
                          : page.accentColor,
                    }}
                  />
                  <input
                    type="color"
                    value={
                      selectedElement.backgroundColor?.startsWith("#")
                        ? selectedElement.backgroundColor.slice(0, 7)
                        : page.accentColor
                    }
                    onChange={(e) =>
                      updateSelectedElement({ backgroundColor: e.target.value })
                    }
                    className="sr-only"
                  />
                </label>
              )}

              {/* B I U S aA & Align */}
              {(selectedElement.kind === "text" ||
                selectedElement.kind === "button" ||
                selectedElement.kind === "whatsapp_cta") && (
                <div className="inline-flex h-7 items-center rounded-md border bg-background p-0.5">
                  <button
                    type="button"
                    title="Bold"
                    onClick={() =>
                      updateSelectedElement({
                        fontWeight:
                          selectedElement.fontWeight === "700" ? "400" : "700",
                      })
                    }
                    className={cn(
                      "cursor-pointer rounded p-1",
                      selectedElement.fontWeight === "700"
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
                      updateSelectedElement({
                        fontStyle:
                          selectedElement.fontStyle === "italic" ? "normal" : "italic",
                      })
                    }
                    className={cn(
                      "cursor-pointer rounded p-1",
                      selectedElement.fontStyle === "italic"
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
                      updateSelectedElement({
                        textDecoration:
                          selectedElement.textDecoration === "underline"
                            ? "none"
                            : "underline",
                      })
                    }
                    className={cn(
                      "cursor-pointer rounded p-1",
                      selectedElement.textDecoration === "underline"
                        ? STUDIO_ACTIVE_SOFT
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Underline className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Strikethrough"
                    onClick={() =>
                      updateSelectedElement({
                        textDecoration:
                          selectedElement.textDecoration === "line-through"
                            ? "none"
                            : "line-through",
                      })
                    }
                    className={cn(
                      "cursor-pointer rounded p-1",
                      selectedElement.textDecoration === "line-through"
                        ? STUDIO_ACTIVE_SOFT
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Strikethrough className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Uppercase toggle"
                    onClick={() =>
                      updateSelectedElement({ uppercase: !selectedElement.uppercase })
                    }
                    className={cn(
                      "cursor-pointer rounded px-1 text-[10px] font-bold",
                      selectedElement.uppercase
                        ? STUDIO_ACTIVE_SOFT
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    aA
                  </button>
                </div>
              )}

              {selectedElement.kind === "text" && (
                <div className="inline-flex h-7 items-center rounded-md border bg-background p-0.5">
                  {(["left", "center", "right"] as const).map((al) => (
                    <button
                      key={al}
                      type="button"
                      title={`Align ${al}`}
                      onClick={() => updateSelectedElement({ textAlign: al })}
                      className={cn(
                        "cursor-pointer rounded p-1",
                        (selectedElement.textAlign ?? "left") === al
                          ? STUDIO_ACTIVE_SOFT
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {al === "left" ? (
                        <AlignLeft className="size-3.5" />
                      ) : al === "center" ? (
                        <AlignCenter className="size-3.5" />
                      ) : (
                        <AlignRight className="size-3.5" />
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* Effects / Animate / Position / Copy Style */}
              <div className="relative">
                <Button
                  type="button"
                  size="sm"
                  variant={openMenu === "effects" ? "secondary" : "ghost"}
                  onClick={() =>
                    setOpenMenu((m) => (m === "effects" ? null : "effects"))
                  }
                  className="h-7 cursor-pointer px-2 text-xs"
                >
                  Effects
                </Button>
                {openMenu === "effects" && (
                  <div className="absolute top-9 left-0 z-40 w-44 space-y-1 rounded-xl border bg-popover p-2 shadow-xl">
                    {(
                      [
                        { id: "none", label: "None" },
                        { id: "shadow", label: "Soft Shadow" },
                        { id: "lift", label: "Deep Lift" },
                        { id: "glow", label: "Accent Glow" },
                        { id: "outline", label: "Subtle Outline" },
                      ] as Array<{ id: LandingTextEffect; label: string }>
                    ).map((ef) => (
                      <button
                        key={ef.id}
                        type="button"
                        onClick={() => {
                          updateSelectedElement({ textEffect: ef.id });
                          setOpenMenu(null);
                        }}
                        className={cn(
                          "block w-full cursor-pointer rounded-md px-2 py-1 text-left text-xs",
                          (selectedElement.textEffect ?? "none") === ef.id
                            ? cn(STUDIO_ACTIVE_SOFT, "font-semibold")
                            : "hover:bg-muted",
                        )}
                      >
                        {ef.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <Button
                  type="button"
                  size="sm"
                  variant={openMenu === "animate" ? "secondary" : "ghost"}
                  onClick={() =>
                    setOpenMenu((m) => (m === "animate" ? null : "animate"))
                  }
                  className="h-7 cursor-pointer px-2 text-xs"
                >
                  Animate
                </Button>
                {openMenu === "animate" && (
                  <div className="absolute top-9 left-0 z-40 w-40 space-y-1 rounded-xl border bg-popover p-2 shadow-xl">
                    {(
                      [
                        { id: "none", label: "None" },
                        { id: "fade_up", label: "Fade Up" },
                        { id: "zoom_in", label: "Zoom In" },
                        { id: "slide_left", label: "Slide In" },
                      ] as Array<{ id: LandingAnimateStyle; label: string }>
                    ).map((an) => (
                      <button
                        key={an.id}
                        type="button"
                        onClick={() => {
                          updateSelectedElement({ animate: an.id });
                          setOpenMenu(null);
                        }}
                        className={cn(
                          "block w-full cursor-pointer rounded-md px-2 py-1 text-left text-xs",
                          (selectedElement.animate ?? "none") === an.id
                            ? cn(STUDIO_ACTIVE_SOFT, "font-semibold")
                            : "hover:bg-muted",
                        )}
                      >
                        {an.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <Button
                  type="button"
                  size="sm"
                  variant={openMenu === "position" ? "secondary" : "ghost"}
                  onClick={() =>
                    setOpenMenu((m) => (m === "position" ? null : "position"))
                  }
                  className="h-7 cursor-pointer px-2 text-xs"
                >
                  Position
                </Button>
                {openMenu === "position" && (
                  <div className="absolute top-9 left-0 z-40 w-48 space-y-2 rounded-xl border bg-popover p-2.5 shadow-xl">
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => reorderSelectedElement("forward")}
                        className="inline-flex cursor-pointer items-center justify-center gap-1 rounded border px-2 py-1 text-[11px] hover:bg-muted"
                      >
                        <ArrowUp className="size-3" /> Forward
                      </button>
                      <button
                        type="button"
                        onClick={() => reorderSelectedElement("backward")}
                        className="inline-flex cursor-pointer items-center justify-center gap-1 rounded border px-2 py-1 text-[11px] hover:bg-muted"
                      >
                        <ArrowDown className="size-3" /> Backward
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(["start", "center", "end"] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => alignSelectedElement("x", pos)}
                          className="cursor-pointer rounded border py-1 text-[10px] capitalize hover:bg-muted"
                        >
                          {pos === "start" ? "Left" : pos === "end" ? "Right" : "Center"}
                        </button>
                      ))}
                      {(["start", "center", "end"] as const).map((pos) => (
                        <button
                          key={`y-${pos}`}
                          type="button"
                          onClick={() => alignSelectedElement("y", pos)}
                          className="cursor-pointer rounded border py-1 text-[10px] capitalize hover:bg-muted"
                        >
                          {pos === "start" ? "Top" : pos === "end" ? "Bottom" : "Middle"}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <Button
                type="button"
                size="icon"
                variant={copiedStyle ? "secondary" : "ghost"}
                title={
                  copiedStyle
                    ? "Style copied — click any element to apply"
                    : "Copy style"
                }
                onClick={() => {
                  setCopiedStyle({
                    fontFamily: selectedElement.fontFamily,
                    fontSize: selectedElement.fontSize,
                    fontWeight: selectedElement.fontWeight,
                    fontStyle: selectedElement.fontStyle,
                    textDecoration: selectedElement.textDecoration,
                    uppercase: selectedElement.uppercase,
                    color: selectedElement.color,
                    backgroundColor: selectedElement.backgroundColor,
                    borderColor: selectedElement.borderColor,
                    borderRadius: selectedElement.borderRadius,
                    textEffect: selectedElement.textEffect,
                    animate: selectedElement.animate,
                    opacity: selectedElement.opacity,
                  });
                  toast.info("Style copied — click another element to paste it");
                }}
                className={cn(
                  "size-7 cursor-pointer",
                  copiedStyle && "ring-2 ring-blue-600 text-blue-600 dark:text-blue-400",
                )}
              >
                <Paintbrush className="size-3.5" />
              </Button>

              {/* OMNI Live Block Quick Links (Form / WhatsApp / Button Link / FAQ) */}
              {selectedElement.kind === "button" && (
                <Input
                  value={selectedElement.href ?? "#contact"}
                  onChange={(e) => updateSelectedElement({ href: e.target.value })}
                  placeholder="#contact or https://..."
                  className="h-7 w-36 text-xs"
                  title="Button click destination (#section or URL)"
                />
              )}

              {selectedElement.kind === "form_embed" && (
                <Select
                  value={selectedElement.formSlug ?? "__none__"}
                  onValueChange={(val) =>
                    updateSelectedElement({
                      formSlug: val === "__none__" ? undefined : val,
                    })
                  }
                >
                  <SelectTrigger className="h-7 w-40 text-xs">
                    <SelectValue placeholder="Pick Flowkestra Form" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No form linked</SelectItem>
                    {assets.forms.map((f) => (
                      <SelectItem key={f._id} value={f.slug}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {selectedElement.kind === "whatsapp_cta" && (
                <Select
                  value={selectedElement.whatsappSlug ?? "__none__"}
                  onValueChange={(val) =>
                    updateSelectedElement({
                      whatsappSlug: val === "__none__" ? undefined : val,
                    })
                  }
                >
                  <SelectTrigger className="h-7 w-40 text-xs">
                    <SelectValue placeholder="Pick WhatsApp" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Custom link</SelectItem>
                    {assets.whatsappLinks.map((w) => (
                      <SelectItem key={w._id} value={w.slug}>
                        {w.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {selectedElement.kind === "faq_list" && (
                <div className="relative">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setOpenMenu((m) => (m === "faq" ? null : "faq"))
                    }
                    className="h-7 cursor-pointer gap-1 px-2 text-xs"
                  >
                    <HelpCircle className="size-3" />
                    <span>Edit FAQs</span>
                  </Button>
                  {openMenu === "faq" && (
                    <div className="absolute top-9 right-0 z-40 w-80 space-y-2 rounded-xl border bg-popover p-3 shadow-xl">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">FAQ Items</span>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            updateSelectedElement({
                              faqItems: [
                                ...(selectedElement.faqItems ?? []),
                                { q: "New question?", a: "Clear answer here." },
                              ],
                            })
                          }
                          className="h-6 cursor-pointer px-2 text-[11px]"
                        >
                          + Add Q&amp;A
                        </Button>
                      </div>
                      <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                        {(selectedElement.faqItems ?? []).map((fq, idx) => (
                          <div key={idx} className="space-y-1 rounded-lg border p-2">
                            <div className="flex items-center gap-1">
                              <Input
                                value={fq.q}
                                onChange={(e) => {
                                  const next = [...(selectedElement.faqItems ?? [])];
                                  next[idx] = { ...fq, q: e.target.value };
                                  updateSelectedElement({ faqItems: next });
                                }}
                                className="h-7 text-xs font-medium"
                                placeholder="Question"
                              />
                              <ConfirmDeleteButton
                                itemName={fq.q || `FAQ ${idx + 1}`}
                                itemType="question"
                                title="Delete FAQ item?"
                                onConfirm={() =>
                                  updateSelectedElement({
                                    faqItems: (selectedElement.faqItems ?? []).filter(
                                      (_, i) => i !== idx,
                                    ),
                                  })
                                }
                                size="icon"
                                variant="ghost"
                                className="size-7 text-destructive"
                              />
                            </div>
                            <Input
                              value={fq.a}
                              onChange={(e) => {
                                const next = [...(selectedElement.faqItems ?? [])];
                                next[idx] = { ...fq, a: e.target.value };
                                updateSelectedElement({ faqItems: next });
                              }}
                              className="h-7 text-xs"
                              placeholder="Answer"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : activeSection ? (
            /* Section Background & Height Controls when clicking section */
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">
                Section:
              </span>
              <Input
                value={activeSection.name}
                onChange={(e) =>
                  updateSectionAt(activeSection.id, (s) => ({
                    ...s,
                    name: e.target.value,
                  }))
                }
                className="h-7 w-28 text-xs font-medium"
                placeholder="Section name"
              />

              <div className="relative">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setOpenMenu((m) => (m === "bg" ? null : "bg"))
                  }
                  className="h-7 cursor-pointer gap-1.5 px-2 text-xs"
                >
                  <span
                    className="size-3 rounded-sm border border-black/20"
                    style={{
                      background:
                        activeSection.backgroundGradient ??
                        activeSection.backgroundColor,
                    }}
                  />
                  <span>Backdrop</span>
                </Button>
                {openMenu === "bg" && (
                  <div className="absolute top-9 left-0 z-40 w-64 space-y-2.5 rounded-xl border bg-popover p-3 shadow-xl">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Solid Color</span>
                      <input
                        type="color"
                        value={activeSection.backgroundColor}
                        onChange={(e) =>
                          updateSectionAt(activeSection.id, (s) => ({
                            ...s,
                            backgroundColor: e.target.value,
                            backgroundGradient: undefined,
                          }))
                        }
                        className="h-6 w-10 cursor-pointer rounded border"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        Curated Gradients
                      </span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {LANDING_SECTION_GRADIENTS.map((g) => (
                          <button
                            key={g.label}
                            type="button"
                            title={g.label}
                            onClick={() => {
                              updateSectionAt(activeSection.id, (s) => ({
                                ...s,
                                backgroundColor: g.backgroundColor,
                                backgroundGradient: g.gradient,
                              }));
                              setOpenMenu(null);
                            }}
                            className="h-7 cursor-pointer rounded-md border border-black/15"
                            style={{
                              background: g.gradient ?? g.backgroundColor,
                            }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 border-t pt-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => bgUploadInputRef.current?.click()}
                        className="h-7 flex-1 cursor-pointer gap-1 text-[11px]"
                      >
                        <Upload className="size-3" />
                        <span>Upload Photo</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setOpenMenu(null);
                          onAskAiArtwork(activeSection.name);
                        }}
                        className="h-7 flex-1 cursor-pointer gap-1 text-[11px]"
                      >
                        <Wand2 className="size-3 text-primary" />
                        <span>AI Image</span>
                      </Button>
                    </div>
                    {activeSection.backgroundImageUrl && (
                      <div className="flex items-center justify-between gap-2 border-t pt-2 text-[11px]">
                        <StudioSlider
                          label="Darken"
                          min={0}
                          max={85}
                          step={5}
                          value={Math.round((activeSection.overlayOpacity ?? 0.38) * 100)}
                          showValue
                          valueSuffix="%"
                          onChange={(val) =>
                            updateSectionAt(activeSection.id, (s) => ({
                              ...s,
                              overlayOpacity: val / 100,
                            }))
                          }
                          className="flex-1"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateSectionAt(activeSection.id, (s) => ({
                              ...s,
                              backgroundImageStorageId: undefined,
                              backgroundImageUrl: null,
                            }))
                          }
                          className="cursor-pointer text-destructive hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="inline-flex h-7 items-center rounded-md border bg-background p-0.5">
                {[
                  { label: "Compact", h: 620 },
                  { label: "Standard", h: 810 },
                  { label: "Tall", h: 980 },
                ].map((opt) => (
                  <button
                    key={opt.h}
                    type="button"
                    onClick={() =>
                      updateSectionAt(activeSection.id, (s) => ({
                        ...s,
                        heightPx: opt.h,
                      }))
                    }
                    className={cn(
                      "cursor-pointer rounded px-2 py-0.5 text-[10px] font-medium",
                      (activeSection.heightPx ?? LANDING_DEFAULT_SECTION_HEIGHT) === opt.h
                        ? STUDIO_ACTIVE_BTN
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Right side: + Add Elements */}
        <div className="relative flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setOpenMenu((m) => (m === "add" ? null : "add"))}
            className={cn("h-7 cursor-pointer gap-1 px-2.5 text-xs", STUDIO_ACTIVE_SOFT)}
          >
            <Plus className="size-3.5" />
            <span>Add Element</span>
          </Button>
          {openMenu === "add" && (
            <div className="absolute top-9 right-0 z-40 grid w-64 grid-cols-2 gap-1.5 rounded-xl border bg-popover p-2.5 shadow-xl">
              <button
                type="button"
                onClick={() => addElementToActiveSection("text")}
                className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium hover:bg-muted"
              >
                <Type className="size-3.5 text-blue-600 dark:text-blue-400" /> Text Box
              </button>
              <button
                type="button"
                onClick={() => addElementToActiveSection("button")}
                className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium hover:bg-muted"
              >
                <Sparkles className="size-3.5 text-blue-600 dark:text-blue-400" /> CTA Button
              </button>
              <button
                type="button"
                onClick={() => addElementToActiveSection("image")}
                className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium hover:bg-muted"
              >
                <ImagePlus className="size-3.5 text-blue-600 dark:text-blue-400" /> Upload Photo
              </button>
              <button
                type="button"
                onClick={() => addElementToActiveSection("shape", "rect")}
                className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium hover:bg-muted"
              >
                <Square className="size-3.5 text-blue-600 dark:text-blue-400" /> Card / Box
              </button>
              <button
                type="button"
                onClick={() => addElementToActiveSection("form_embed")}
                className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium hover:bg-muted"
              >
                <FileText className="size-3.5 text-emerald-500" /> Flowkestra Form
              </button>
              <button
                type="button"
                onClick={() => addElementToActiveSection("whatsapp_cta")}
                className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium hover:bg-muted"
              >
                <MessageCircle className="size-3.5 text-emerald-500" /> WhatsApp CTA
              </button>
              <button
                type="button"
                onClick={() => addElementToActiveSection("faq_list")}
                className="col-span-2 flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
              >
                <HelpCircle className="size-3.5 text-sky-500" /> Interactive FAQ List
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MAIN WORKSPACE ROW: Left Slim Section Rail + Continuous Scroll Canvas + Collapsible Preview Drawer */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT SLIM SECTION RAIL (matches Canva screenshot) */}
        <div className="relative z-10 flex w-11 shrink-0 flex-col items-center gap-1.5 border-r bg-background/80 py-3">
          <button
            type="button"
            disabled={safeSectionIdx <= 0}
            onClick={() => moveSection(safeSectionIdx, -1)}
            title="Move section up"
            className="cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-35"
          >
            <ChevronUp className="size-4" />
          </button>
          <button
            type="button"
            disabled={safeSectionIdx >= page.sections.length - 1}
            onClick={() => moveSection(safeSectionIdx, 1)}
            title="Move section down"
            className="cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-35"
          >
            <ChevronDown className="size-4" />
          </button>

          <div className="my-1 h-px w-6 bg-border" />

          {activeSection && (
            <>
              <button
                type="button"
                onClick={() =>
                  updateSectionAt(activeSection.id, (s) => ({
                    ...s,
                    hidden: !s.hidden,
                  }))
                }
                title={activeSection.hidden ? "Show section" : "Hide section"}
                className="cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {activeSection.hidden ? (
                  <EyeOff className="size-4 text-amber-500" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  updateSectionAt(activeSection.id, (s) => ({
                    ...s,
                    locked: !s.locked,
                  }))
                }
                title={activeSection.locked ? "Unlock section" : "Lock section"}
                className="cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {activeSection.locked ? (
                  <Lock className="size-4 text-blue-600 dark:text-blue-400" />
                ) : (
                  <Unlock className="size-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  const cloned = cloneLandingSection(activeSection);
                  cloned.name = `${activeSection.name} Copy`;
                  const copy = [...page.sections];
                  copy.splice(safeSectionIdx + 1, 0, cloned);
                  onCommitPage({ ...page, sections: copy });
                  onSelectSectionIndex(safeSectionIdx + 1);
                }}
                title="Duplicate section"
                className="cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <CopyPlus className="size-4" />
              </button>

              {page.sections.length > 1 && (
                <ConfirmDeleteButton
                  itemName={activeSection.name}
                  itemType="section"
                  title={`Remove "${activeSection.name}" section?`}
                  description="You can undo this anytime with the top Undo button."
                  ariaLabel="Delete section"
                  onConfirm={() => {
                    const nextSecs = page.sections.filter(
                      (_, idx) => idx !== safeSectionIdx,
                    );
                    onCommitPage({ ...page, sections: nextSecs });
                    onSelectSectionIndex(Math.max(0, safeSectionIdx - 1));
                    setSelected(null);
                  }}
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground hover:text-destructive"
                />
              )}
            </>
          )}

          <div className="my-1 h-px w-6 bg-border" />

          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu((m) => (m === "blueprint" ? null : "blueprint"))
              }
              title="Add new section"
              className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-dashed border-blue-500/50 bg-blue-600/10 text-blue-600 hover:bg-blue-600/20 dark:text-blue-400"
            >
              <Plus className="size-4" />
            </button>
            {openMenu === "blueprint" && (
              <div className="absolute top-0 left-11 z-40 w-64 space-y-1.5 rounded-xl border bg-popover p-2.5 shadow-xl">
                <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  + Add Page Section
                </p>
                {SECTION_BLUEPRINT_META.map((bp) => (
                  <button
                    key={bp.id}
                    type="button"
                    onClick={() => addBlueprintSection(bp.id)}
                    className="block w-full cursor-pointer rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-muted"
                  >
                    <p className="text-xs font-semibold">{bp.label}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {bp.description}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* CENTER CONTINUOUS MULTI-SECTION ARTBOARD (OR GRID OVERVIEW) */}
        <div
          ref={stageWrapRef}
          onClick={(e) => {
            if (justDraggedRef.current || e.target !== e.currentTarget) return;
            setSelected(null);
            setEditingElId(null);
            setOpenMenu(null);
          }}
          className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6"
        >
          {gridOverviewOpen ? (
            <div
              className="mx-auto max-w-4xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  Page Sections Overview ({page.sections.length})
                </h3>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setGridOverviewOpen(false)}
                  className="h-7 cursor-pointer text-xs"
                >
                  Back to Canvas
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {page.sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    onClick={() => {
                      onSelectSectionIndex(idx);
                      setGridOverviewOpen(false);
                    }}
                    className={cn(
                      "cursor-pointer overflow-hidden rounded-xl border bg-card transition-all",
                      idx === safeSectionIdx
                        ? "ring-2 ring-blue-600"
                        : "hover:border-primary/60",
                    )}
                  >
                    <div
                      className="relative aspect-video w-full overflow-hidden"
                      style={{
                        backgroundColor: sec.backgroundColor,
                        ...(sec.backgroundGradient
                          ? { backgroundImage: sec.backgroundGradient }
                          : {}),
                      }}
                    >
                      {sec.elements.slice(0, 8).map((el) => (
                        <div
                          key={el.id}
                          style={{
                            position: "absolute",
                            left: `${el.x}%`,
                            top: `${el.y}%`,
                            width: `${el.width}%`,
                            height: `${el.height}%`,
                            opacity: el.opacity ?? 1,
                          }}
                        >
                          {renderLandingElementContent(el, 0.22, {
                            accentColor: page.accentColor,
                          })}
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between px-3 py-2 text-xs font-medium">
                      <span>
                        {idx + 1} - {sec.name}
                      </span>
                      {sec.hidden && (
                        <span className="text-[10px] text-amber-500">Hidden</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto flex flex-col items-center gap-4 pb-10">
              {page.sections.map((sec, idx) => {
                const isSecActive = idx === safeSectionIdx;
                const boardHeightPx = Math.round(
                  (sec.heightPx ?? LANDING_DEFAULT_SECTION_HEIGHT) * fontScale,
                );
                return (
                  <div key={sec.id} className="space-y-1">
                    {/* Crisp section label pill */}
                    <div className="flex items-center justify-between px-1 text-[11px] font-medium text-muted-foreground">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSectionIndex(idx);
                          setSelected(null);
                        }}
                        className={cn(
                          "cursor-pointer rounded px-1.5 py-0.5 transition-colors",
                          isSecActive
                            ? cn(STUDIO_ACTIVE_SOFT, "font-semibold")
                            : "hover:text-foreground",
                        )}
                      >
                        {idx + 1} - {sec.name}
                        {sec.hidden ? " (Hidden)" : ""}
                        {sec.locked ? " (Locked)" : ""}
                      </button>
                      <span className="text-[10px] opacity-60">
                        {Math.round(fontScale * 100)}% scale
                      </span>
                    </div>

                    {/* Artboard */}
                    <div
                      ref={(node) => {
                        sectionBoardRefs.current[sec.id] = node;
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (justDraggedRef.current || e.target !== e.currentTarget) return;
                        onSelectSectionIndex(idx);
                        setSelected(null);
                        setEditingElId(null);
                        setOpenMenu(null);
                      }}
                      style={{
                        width: `${boardWidthPx}px`,
                        height: `${boardHeightPx}px`,
                        backgroundColor: sec.backgroundColor,
                        ...(sec.backgroundGradient
                          ? { backgroundImage: sec.backgroundGradient }
                          : {}),
                      }}
                      className={cn(
                        "relative select-none overflow-hidden rounded-lg shadow-xl transition-shadow",
                        isSecActive
                          ? "ring-2 ring-blue-600"
                          : "ring-1 ring-border/70 hover:ring-primary/50",
                        sec.hidden && "opacity-45 grayscale",
                      )}
                    >
                      {sec.backgroundImageUrl && (
                        <img
                          src={sec.backgroundImageUrl}
                          alt=""
                          className="pointer-events-none absolute inset-0 size-full object-cover"
                        />
                      )}
                      {(sec.backgroundImageUrl || (sec.overlayOpacity ?? 0) > 0) && (
                        <div
                          className="pointer-events-none absolute inset-0 bg-black"
                          style={{ opacity: sec.overlayOpacity ?? 0.38 }}
                        />
                      )}

                      {/* Magnetic Snap Guides */}
                      {snapGuides?.sectionId === sec.id && snapGuides.x !== null && (
                        <div
                          className="pointer-events-none absolute inset-y-0 z-40 w-px bg-blue-500"
                          style={{ left: `${snapGuides.x}%` }}
                        />
                      )}
                      {snapGuides?.sectionId === sec.id && snapGuides.y !== null && (
                        <div
                          className="pointer-events-none absolute inset-x-0 z-40 h-px bg-blue-500"
                          style={{ top: `${snapGuides.y}%` }}
                        />
                      )}

                      {sec.elements.map((el) => {
                        const isSel =
                          selected?.sectionId === sec.id &&
                          selected?.elementId === el.id;
                        const isEditingText = isSel && editingElId === el.id;

                        return (
                          <div
                            key={el.id}
                            onClick={(e) => e.stopPropagation()}
                            onPointerDown={(e) => startMove(e, sec, el)}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              if (
                                !sec.locked &&
                                !el.locked &&
                                (el.kind === "text" ||
                                  el.kind === "button" ||
                                  el.kind === "whatsapp_cta")
                              ) {
                                setSelected({ sectionId: sec.id, elementId: el.id });
                                setEditingElId(el.id);
                                setEditingDraft(el.text ?? "");
                              }
                            }}
                            style={{
                              position: "absolute",
                              left: `${el.x}%`,
                              top: `${el.y}%`,
                              width: `${el.width}%`,
                              height: `${el.height}%`,
                              transform: el.rotation
                                ? `rotate(${el.rotation}deg)`
                                : undefined,
                              opacity: el.opacity ?? 1,
                            }}
                            className={cn(
                              "group/el cursor-move",
                              (sec.locked || el.locked) && "cursor-default",
                              isSel
                                ? "z-30 ring-2 ring-blue-600"
                                : "z-10 hover:ring-1 hover:ring-blue-500/70",
                            )}
                          >
                            {isEditingText ? (
                              <textarea
                                autoFocus
                                value={editingDraft}
                                onChange={(e) => setEditingDraft(e.target.value)}
                                onBlur={commitInlineText}
                                onPointerDown={(e) => e.stopPropagation()}
                                onKeyDown={(e) => {
                                  if (e.key === "Escape") {
                                    e.preventDefault();
                                    setEditingElId(null);
                                  } else if (
                                    e.key === "Enter" &&
                                    (e.metaKey || e.ctrlKey)
                                  ) {
                                    e.preventDefault();
                                    commitInlineText();
                                  }
                                }}
                                className="size-full resize-none rounded bg-black/75 p-1 text-center text-sm text-white outline-none ring-2 ring-blue-600"
                              />
                            ) : (
                              renderLandingElementContent(el, fontScale, {
                                accentColor: page.accentColor,
                              })
                            )}

                            {/* Floating Lock / Duplicate / Delete pill (mirrors Canva screenshot) */}
                            {isSel && !isEditingText && (
                              <div
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => e.stopPropagation()}
                                className="absolute -top-9 left-1/2 z-40 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-border bg-background/95 px-1.5 py-0.5 text-foreground shadow-lg backdrop-blur"
                              >
                                <button
                                  type="button"
                                  title={el.locked ? "Unlock" : "Lock"}
                                  onClick={() =>
                                    updateSelectedElement({ locked: !el.locked })
                                  }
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
                                  title="Duplicate element"
                                  onClick={duplicateSelected}
                                  className="cursor-pointer rounded-full p-1 hover:bg-muted"
                                >
                                  <CopyPlus className="size-3" />
                                </button>
                                {!el.locked && (
                                  <ConfirmDeleteButton
                                    itemName={el.role ?? el.kind}
                                    itemType="element"
                                    title="Remove this element?"
                                    description="You can also undo anytime with the top Undo button."
                                    ariaLabel="Delete element"
                                    onConfirm={deleteSelected}
                                    variant="ghost"
                                    size="icon"
                                    className="size-6 rounded-full text-destructive hover:bg-destructive/15"
                                  />
                                )}
                              </div>
                            )}

                            {/* 8 Canva Resize Handles + Rotate Handle */}
                            {isSel && !el.locked && !sec.locked && !isEditingText && (
                              <>
                                {(
                                  [
                                    ["nw", "-top-1.5 -left-1.5 cursor-nwse-resize"],
                                    ["n", "-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize"],
                                    ["ne", "-top-1.5 -right-1.5 cursor-nesw-resize"],
                                    ["e", "top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize"],
                                    ["se", "-bottom-1.5 -right-1.5 cursor-nwse-resize"],
                                    ["s", "-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize"],
                                    ["sw", "-bottom-1.5 -left-1.5 cursor-nesw-resize"],
                                    ["w", "top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize"],
                                  ] as const
                                ).map(([handle, posClass]) => (
                                  <span
                                    key={handle}
                                    onClick={(e) => e.stopPropagation()}
                                    onPointerDown={(e) =>
                                      startResize(e, sec, el, handle)
                                    }
                                    className={cn(
                                      "absolute z-40 size-2.5 rounded-full border-2 border-blue-600 bg-white shadow",
                                      posClass,
                                    )}
                                  />
                                ))}
                                <button
                                  type="button"
                                  title="Rotate element"
                                  onClick={(e) => e.stopPropagation()}
                                  onPointerDown={(e) => startRotate(e, sec, el)}
                                  className="absolute -bottom-7 left-1/2 z-40 flex size-5 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border bg-background text-foreground shadow active:cursor-grabbing"
                                >
                                  <RotateCw className="size-3" />
                                </button>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* COLLAPSIBLE PREVIEW DRAWER (Canva Website Builder Right Drawer: Desktop/Mobile + Resize in mobile + Show navigation + Publish) */}
        {previewOpen && (
          <aside className="flex w-[320px] shrink-0 flex-col border-l bg-background">
            <div className="flex items-center justify-between border-b px-3.5 py-2.5">
              <span className="text-xs font-semibold">Preview</span>
              <div className="flex items-center gap-1.5">
                <div className="inline-flex items-center rounded-lg border bg-muted/40 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("desktop")}
                    aria-label="Desktop preview"
                    className={cn(
                      "cursor-pointer rounded-md p-1.5 transition-colors",
                      previewDevice === "desktop"
                        ? STUDIO_ACTIVE_BTN
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Monitor className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("mobile")}
                    aria-label="Mobile preview"
                    className={cn(
                      "cursor-pointer rounded-md p-1.5 transition-colors",
                      previewDevice === "mobile"
                        ? STUDIO_ACTIVE_BTN
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Smartphone className="size-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onPreviewOpenChange(false)}
                  aria-label="Close preview drawer"
                  className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto bg-muted/30 p-3">
              <div
                className={cn(
                  "mx-auto overflow-hidden border shadow-lg transition-all",
                  previewDevice === "mobile"
                    ? "w-[260px] rounded-[28px] border-[5px] border-zinc-800 bg-black"
                    : "w-full rounded-xl border-border bg-black",
                )}
              >
                <div
                  className={cn(
                    "overflow-y-auto",
                    previewDevice === "mobile" ? "max-h-[430px]" : "max-h-[360px]",
                  )}
                >
                  <LandingPageRenderer
                    page={page}
                    forceMobile={previewDevice === "mobile"}
                  />
                </div>
              </div>
            </div>

            {/* Settings & Publish CTA */}
            <div className="space-y-3 border-t p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">Resize in mobile</span>
                <Switch
                  checked={page.resizeInMobile}
                  onCheckedChange={(checked) =>
                    onCommitPage({ ...page, resizeInMobile: checked })
                  }
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">Show navigation</span>
                <Switch
                  checked={page.showNavigation}
                  onCheckedChange={(checked) =>
                    onCommitPage({ ...page, showNavigation: checked })
                  }
                />
              </div>

              <div className="space-y-1.5 border-t pt-2.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Floating Website Assistant (Optional)
                </span>
                <Select
                  value={page.floatingChatbotSlug ?? "__none__"}
                  onValueChange={(val) =>
                    onCommitPage({
                      ...page,
                      floatingChatbotSlug: val === "__none__" ? undefined : val,
                    })
                  }
                >
                  <SelectTrigger className="h-7 text-xs">
                    <SelectValue placeholder="No floating AI Chatbot" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No AI Chatbot overlay</SelectItem>
                    {assets.chatbots.map((b) => (
                      <SelectItem key={b._id} value={b.slug}>
                        Chatbot: {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {livePublicUrl && page.status === "published" && (
                <a
                  href={livePublicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-medium transition-colors hover:bg-emerald-500/10",
                    STUDIO_GREEN_OUTLINE,
                  )}
                >
                  <Link2 className="size-3" />
                  <span className="truncate">{livePublicUrl}</span>
                </a>
              )}

              <Button
                type="button"
                disabled={publishing}
                onClick={onPublish}
                className={cn("w-full cursor-pointer", STUDIO_PRIMARY_CTA)}
              >
                {page.status === "published" ? "Update Live Page" : "Publish"}
              </Button>
            </div>
          </aside>
        )}
      </div>

      {/* BOTTOM SECTION FILMSTRIP & ZOOM BAR (matches Canva screenshot) */}
      <div className="z-20 flex flex-wrap items-center justify-between gap-3 border-t bg-background px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pb-0.5">
          {page.sections.map((sec, idx) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => {
                onSelectSectionIndex(idx);
                setSelected(null);
              }}
              className={cn(
                "group relative h-11 w-24 shrink-0 cursor-pointer overflow-hidden rounded-lg border text-left transition-all",
                idx === safeSectionIdx
                  ? "border-blue-600 ring-2 ring-blue-600/40"
                  : "border-border hover:border-primary/60",
              )}
              style={{
                backgroundColor: sec.backgroundColor,
                ...(sec.backgroundGradient
                  ? { backgroundImage: sec.backgroundGradient }
                  : {}),
              }}
            >
              <span className="absolute inset-x-0 bottom-0 truncate bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                {idx + 1} - {sec.name}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => addBlueprintSection("services")}
            title="Add new section"
            className="flex h-11 w-14 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-dashed border-border bg-muted/40 text-muted-foreground hover:border-blue-600 hover:text-blue-600 dark:hover:text-blue-400"
          >
            <Plus className="size-4" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 text-xs text-muted-foreground">
          <StudioSlider
            min={45}
            max={105}
            step={5}
            value={zoomPct}
            showValue
            valueSuffix="%"
            onChange={setZoomPct}
            aria-label="Canvas zoom"
            className="w-28"
          />
          <span className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium text-foreground">
            <Layers className="size-3" />
            <span>
              {safeSectionIdx + 1} / {page.sections.length}
            </span>
          </span>
          <Button
            type="button"
            size="icon"
            variant={gridOverviewOpen ? "secondary" : "ghost"}
            onClick={() => setGridOverviewOpen((v) => !v)}
            title="Grid overview"
            className="size-7 cursor-pointer"
          >
            <LayoutGrid className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
