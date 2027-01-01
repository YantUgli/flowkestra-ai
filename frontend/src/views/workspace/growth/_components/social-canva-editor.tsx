import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  BookmarkPlus,
  Circle,
  CopyPlus,
  Eye,
  ImagePlus,
  Italic,
  Lock,
  Minus,
  Plus,
  RectangleHorizontal,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Type,
  Underline,
  Unlock,
  Upload,
  X,
} from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import {
  STUDIO_ACTIVE_SOFT,
  StudioSlider,
} from "@/components/studio-ui.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Input } from "@/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { cn } from "@/lib/utils.ts";
import {
  CANVA_FONT_OPTIONS,
  generateDefaultElementsForSlide,
  type SocialCanvasElement,
} from "./social-canvas-types.ts";
import { renderCanvaLayerContent } from "./social-post-preview.tsx";
import type {
  EditableSocialSlide,
  SocialAspectRatio,
} from "./social-templates.ts";

type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

type DragSession =
  | {
      mode: "move";
      elementId: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      moved: boolean;
      beforeSlide: EditableSocialSlide;
    }
  | {
      mode: "resize";
      elementId: string;
      handle: ResizeHandle;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      moved: boolean;
      beforeSlide: EditableSocialSlide;
    }
  | {
      mode: "rotate";
      elementId: string;
      centerPxX: number;
      centerPxY: number;
      startAngle: number;
      origRotation: number;
      moved: boolean;
      beforeSlide: EditableSocialSlide;
    };

const ASPECT_RATIO_CLASS: Record<SocialAspectRatio, string> = {
  "1:1": "aspect-square",
  "4:5": "aspect-[4/5]",
  "9:16": "aspect-[9/16]",
  "16:9": "aspect-video",
};

const ASPECT_BASE_WIDTH: Record<SocialAspectRatio, number> = {
  "1:1": 400,
  "4:5": 360,
  "9:16": 280,
  "16:9": 500,
};

function syncSlideSummaryFromElements(
  slide: EditableSocialSlide,
  elements: SocialCanvasElement[],
): EditableSocialSlide {
  const headlineEl = elements.find((e) => e.role === "headline");
  const bodyEl = elements.find((e) => e.role === "body");
  const eyebrowEl = elements.find((e) => e.role === "eyebrow");
  const ctaEl = elements.find((e) => e.role === "cta");
  return {
    ...slide,
    elements,
    ...(headlineEl?.text !== undefined ? { headline: headlineEl.text } : {}),
    ...(bodyEl?.text !== undefined ? { body: bodyEl.text } : {}),
    ...(eyebrowEl?.text !== undefined ? { eyebrow: eyebrowEl.text } : {}),
    ...(ctaEl?.text !== undefined ? { cta: ctaEl.text } : {}),
  };
}

export function SocialCanvaEditor({
  slides,
  activeSlideIndex,
  aspectRatio,
  brandHandle,
  previewOpen = false,
  onPreviewOpenChange,
  onSelectSlide,
  onUpdateSlide,
  onCommitSlideChange,
  onAddSlide,
  onDuplicateSlide,
  onDeleteSlide,
  onUndo,
  onRedo,
  onSaveAsTemplate,
  savingTemplate,
  onUploadBgPhoto,
  onUploadElementImage,
  onGenerateAiBg,
  generatingBg,
  uploadingPhoto,
  renderFeedPreview,
  renderPostDetails,
  embeddedMode = false,
  inspectorOpen = true,
  onToggleInspector,
  slideControls,
}: {
  slides: EditableSocialSlide[];
  activeSlideIndex: number;
  aspectRatio: SocialAspectRatio;
  brandHandle: string;
  previewOpen?: boolean;
  onPreviewOpenChange?: (open: boolean) => void;
  onSelectSlide: (idx: number) => void;
  onUpdateSlide: (nextSlide: EditableSocialSlide) => void;
  onCommitSlideChange: (
    beforeSlide: EditableSocialSlide,
    afterSlide: EditableSocialSlide,
  ) => void;
  onAddSlide: () => void;
  onDuplicateSlide: (idx: number) => void;
  onDeleteSlide: (idx: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveAsTemplate?: () => void;
  savingTemplate?: boolean;
  onUploadBgPhoto: (file: File) => void;
  onUploadElementImage: (file: File, replaceElementId?: string) => void;
  onGenerateAiBg: (prompt: string) => void;
  generatingBg?: boolean;
  uploadingPhoto?: boolean;
  renderFeedPreview?: () => React.ReactNode;
  renderPostDetails?: () => React.ReactNode;
  embeddedMode?: boolean;
  inspectorOpen?: boolean;
  onToggleInspector?: () => void;
  slideControls?: React.ReactNode;
}) {
  const slide = slides[activeSlideIndex] ?? slides[0];
  const elements = useMemo(
    () =>
      slide
        ? slide.elements && slide.elements.length > 0
          ? slide.elements
          : generateDefaultElementsForSlide(slide, brandHandle)
        : [],
    [slide, brandHandle],
  );

  const defaultZoom = embeddedMode ? 110 : 95;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<"preview" | "details">("preview");
  const [zoom, setZoom] = useState(defaultZoom);
  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const [bgPrompt, setBgPrompt] = useState("");
  const [boardSize, setBoardSize] = useState({ w: 360, h: 450 });

  const boardRef = useRef<HTMLDivElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const elementImgInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetIdRef = useRef<string | undefined>(undefined);
  const beforeEditSlideRef = useRef<EditableSocialSlide | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const justDraggedRef = useRef(false);
  const latestSlideRef = useRef(slide);
  const latestElementsRef = useRef(elements);
  useEffect(() => {
    latestSlideRef.current = slide;
    latestElementsRef.current = elements;
  });

  useEffect(() => {
    const el = boardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBoardSize({ w: rect.width, h: rect.height });
      }
    };
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, [aspectRatio, zoom, previewOpen, inspectorOpen, embeddedMode]);

  const selectedElement = useMemo(
    () => elements.find((e) => e.id === selectedId) ?? null,
    [elements, selectedId],
  );

  const fontScale = Math.max(0.14, Math.min(boardSize.w, boardSize.h) / 1080);

  const applyElementsWithUndo = (nextElements: SocialCanvasElement[]) => {
    if (!slide) return;
    const beforeSlide: EditableSocialSlide = { ...slide, elements };
    const afterSlide = syncSlideSummaryFromElements(slide, nextElements);
    onCommitSlideChange(beforeSlide, afterSlide);
  };

  const updateSingleElement = (
    id: string,
    patch: Partial<SocialCanvasElement>,
    recordUndo = true,
  ) => {
    const nextElements = elements.map((el) =>
      el.id === id ? { ...el, ...patch } : el,
    );
    if (recordUndo) {
      applyElementsWithUndo(nextElements);
    } else if (slide) {
      onUpdateSlide(syncSlideSummaryFromElements(slide, nextElements));
    }
  };

  const addNewElement = (kind: "text" | "pill" | "rect" | "circle") => {
    const id = `el_${Date.now().toString(36)}`;
    let nextEl: SocialCanvasElement;
    if (kind === "text") {
      nextEl = {
        id,
        kind: "text",
        role: "custom",
        x: 15,
        y: 38,
        width: 70,
        height: 16,
        rotation: 0,
        opacity: 1,
        text: "Double-click to edit",
        fontFamily: "Poppins",
        fontSize: 44,
        fontWeight: "700",
        textAlign: "center",
        color: slide?.imageUrl ? "#ffffff" : slide?.textColor || "#ffffff",
      };
    } else if (kind === "pill") {
      nextEl = {
        id,
        kind: "pill",
        role: "custom",
        x: 25,
        y: 62,
        width: 50,
        height: 8.5,
        rotation: 0,
        opacity: 1,
        text: "New Button",
        fontFamily: "Poppins",
        fontSize: 26,
        fontWeight: "700",
        textAlign: "center",
        color: "#ffffff",
        backgroundColor: slide?.accentColor || "#16a34a",
        borderRadius: 999,
      };
    } else if (kind === "circle") {
      nextEl = {
        id,
        kind: "shape",
        role: "custom",
        shapeType: "circle",
        x: 35,
        y: 35,
        width: 28,
        height: 28,
        rotation: 0,
        opacity: 0.9,
        backgroundColor: slide?.accentColor || "#16a34a",
      };
    } else {
      nextEl = {
        id,
        kind: "shape",
        role: "custom",
        shapeType: "rect",
        x: 12,
        y: 25,
        width: 76,
        height: 45,
        rotation: 0,
        opacity: 0.75,
        backgroundColor: "#0f172a",
        borderRadius: 24,
      };
    }
    applyElementsWithUndo([...elements, nextEl]);
    setSelectedId(id);
    setEditingTextId(kind === "text" || kind === "pill" ? id : null);
  };

  const duplicateSelected = () => {
    if (!selectedElement) return;
    const copyId = `el_${Date.now().toString(36)}`;
    const copy: SocialCanvasElement = {
      ...selectedElement,
      id: copyId,
      role: "custom",
      locked: false,
      x: Math.min(82, selectedElement.x + 4),
      y: Math.min(82, selectedElement.y + 4),
    };
    applyElementsWithUndo([...elements, copy]);
    setSelectedId(copyId);
  };

  const deleteSelected = () => {
    if (!selectedElement || selectedElement.locked) return;
    applyElementsWithUndo(elements.filter((e) => e.id !== selectedElement.id));
    setSelectedId(null);
    setEditingTextId(null);
  };

  const reorderSelected = (dir: "forward" | "backward") => {
    if (!selectedElement) return;
    const idx = elements.findIndex((e) => e.id === selectedElement.id);
    if (idx === -1) return;
    const nextIdx =
      dir === "forward"
        ? Math.min(elements.length - 1, idx + 1)
        : Math.max(0, idx - 1);
    if (nextIdx === idx) return;
    const copy = [...elements];
    const [removed] = copy.splice(idx, 1);
    if (removed) copy.splice(nextIdx, 0, removed);
    applyElementsWithUndo(copy);
  };

  // Pointer drag / resize / rotate lifecycle
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const session = dragRef.current;
      const board = boardRef.current;
      const curSlide = latestSlideRef.current;
      if (!session || !board || !curSlide) return;
      const rect = board.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const curElements = latestElementsRef.current;

      if (session.mode === "move") {
        const dxPct = ((e.clientX - session.startX) / rect.width) * 100;
        const dyPct = ((e.clientY - session.startY) / rect.height) * 100;
        if (!session.moved && Math.hypot(e.clientX - session.startX, e.clientY - session.startY) < 4) {
          return;
        }
        session.moved = true;
        let nextX = Math.max(-20, Math.min(95, session.origX + dxPct));
        let nextY = Math.max(-10, Math.min(95, session.origY + dyPct));

        // Magnetic center & margin snap guides
        let guideX: number | null = null;
        let guideY: number | null = null;
        const centerX = nextX + session.origW / 2;
        const centerY = nextY + session.origH / 2;
        if (Math.abs(centerX - 50) < 2) {
          nextX = 50 - session.origW / 2;
          guideX = 50;
        } else if (Math.abs(nextX - 8) < 1.6) {
          nextX = 8;
          guideX = 8;
        } else if (Math.abs(nextX + session.origW - 92) < 1.6) {
          nextX = 92 - session.origW;
          guideX = 92;
        }
        if (Math.abs(centerY - 50) < 2) {
          nextY = 50 - session.origH / 2;
          guideY = 50;
        } else if (Math.abs(nextY - 8) < 1.6) {
          nextY = 8;
          guideY = 8;
        } else if (Math.abs(nextY + session.origH - 92) < 1.6) {
          nextY = 92 - session.origH;
          guideY = 92;
        }
        setSnapGuides({ x: guideX, y: guideY });

        const nextEls = curElements.map((el) =>
          el.id === session.elementId
            ? { ...el, x: Number(nextX.toFixed(2)), y: Number(nextY.toFixed(2)) }
            : el,
        );
        onUpdateSlide(syncSlideSummaryFromElements(curSlide, nextEls));
      } else if (session.mode === "resize") {
        const dxPct = ((e.clientX - session.startX) / rect.width) * 100;
        const dyPct = ((e.clientY - session.startY) / rect.height) * 100;
        session.moved = true;
        let nextX = session.origX;
        let nextY = session.origY;
        let nextW = session.origW;
        let nextH = session.origH;
        const h = session.handle;
        if (h.includes("e")) nextW = Math.max(8, session.origW + dxPct);
        if (h.includes("s")) nextH = Math.max(4, session.origH + dyPct);
        if (h.includes("w")) {
          const wDelta = Math.min(session.origW - 8, dxPct);
          nextX = session.origX + wDelta;
          nextW = session.origW - wDelta;
        }
        if (h.includes("n")) {
          const hDelta = Math.min(session.origH - 4, dyPct);
          nextY = session.origY + hDelta;
          nextH = session.origH - hDelta;
        }
        const nextEls = curElements.map((el) =>
          el.id === session.elementId
            ? {
                ...el,
                x: Number(nextX.toFixed(2)),
                y: Number(nextY.toFixed(2)),
                width: Number(nextW.toFixed(2)),
                height: Number(nextH.toFixed(2)),
              }
            : el,
        );
        onUpdateSlide(syncSlideSummaryFromElements(curSlide, nextEls));
      } else if (session.mode === "rotate") {
        session.moved = true;
        const curAngle = Math.atan2(
          e.clientY - session.centerPxY,
          e.clientX - session.centerPxX,
        );
        const deltaDeg = ((curAngle - session.startAngle) * 180) / Math.PI;
        let deg = Math.round((session.origRotation + deltaDeg) % 360);
        if (Math.abs(deg) < 5) deg = 0;
        if (Math.abs(deg - 90) < 4) deg = 90;
        if (Math.abs(deg + 90) < 4) deg = -90;
        if (Math.abs(Math.abs(deg) - 180) < 4) deg = deg > 0 ? 180 : -180;
        const nextEls = curElements.map((el) =>
          el.id === session.elementId ? { ...el, rotation: deg } : el,
        );
        onUpdateSlide(syncSlideSummaryFromElements(curSlide, nextEls));
      }
    };

    const onPointerUp = () => {
      const session = dragRef.current;
      dragRef.current = null;
      setSnapGuides({ x: null, y: null });
      if (session?.moved && latestSlideRef.current) {
        justDraggedRef.current = true;
        window.setTimeout(() => {
          justDraggedRef.current = false;
        }, 0);
        onCommitSlideChange(session.beforeSlide, {
          ...latestSlideRef.current,
          elements: latestElementsRef.current,
        });
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [onUpdateSlide, onCommitSlideChange]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editingTextId) {
      if (e.key === "Escape") {
        e.preventDefault();
        setEditingTextId(null);
      }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) onRedo();
      else onUndo();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
      e.preventDefault();
      duplicateSelected();
      return;
    }
    if (e.key === "Escape") {
      setSelectedId(null);
      return;
    }
    if (!selectedElement || selectedElement.locked) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      deleteSelected();
      return;
    }
    const step = e.shiftKey ? 3 : 1;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      updateSingleElement(selectedElement.id, { x: selectedElement.x - step });
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      updateSingleElement(selectedElement.id, { x: selectedElement.x + step });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      updateSingleElement(selectedElement.id, { y: selectedElement.y - step });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      updateSingleElement(selectedElement.id, { y: selectedElement.y + step });
    }
  };

  if (!slide) return null;

  const overlayPct = Math.round(
    (typeof slide.overlayOpacity === "number" ? slide.overlayOpacity : 0.45) * 100,
  );

  const baseArtboardW = ASPECT_BASE_WIDTH[aspectRatio] ?? 360;
  const scaledArtboardW = Math.round(baseArtboardW * (zoom / 100));

  const renderSelectedElementControls = (compactFloating: boolean) => {
    if (!selectedElement) return null;
    if (selectedElement.kind === "text" || selectedElement.kind === "pill") {
      return (
        <>
          <Select
            value={selectedElement.fontFamily || "Poppins"}
            onValueChange={(v) =>
              updateSingleElement(selectedElement.id, { fontFamily: v })
            }
          >
            <SelectTrigger className="h-7 w-[140px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CANVA_FONT_OPTIONS.map((f) => (
                <SelectItem key={f.family} value={f.family}>
                  <span style={{ fontFamily: `"${f.family}", sans-serif` }}>
                    {f.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex items-center rounded-md border bg-background">
            <button
              type="button"
              aria-label="Decrease font size"
              onClick={() =>
                updateSingleElement(selectedElement.id, {
                  fontSize: Math.max(14, (selectedElement.fontSize ?? 36) - 4),
                })
              }
              className="cursor-pointer px-1.5 py-1 hover:bg-muted"
            >
              <Minus className="size-3" />
            </button>
            <span className="w-8 text-center font-mono text-[11px]">
              {selectedElement.fontSize ?? 36}
            </span>
            <button
              type="button"
              aria-label="Increase font size"
              onClick={() =>
                updateSingleElement(selectedElement.id, {
                  fontSize: Math.min(180, (selectedElement.fontSize ?? 36) + 4),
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
              aria-label="Text Color"
              value={selectedElement.color || "#ffffff"}
              onChange={(e) =>
                updateSingleElement(selectedElement.id, { color: e.target.value })
              }
              className="size-4 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>

          {selectedElement.kind === "pill" && (
            <label
              className="flex h-7 cursor-pointer items-center gap-1 rounded-md border bg-background px-2"
              title="Button Fill Color"
            >
              <span className="text-[10px] text-muted-foreground">Fill</span>
              <input
                type="color"
                aria-label="Pill Fill Color"
                value={selectedElement.backgroundColor || "#2563eb"}
                onChange={(e) =>
                  updateSingleElement(selectedElement.id, {
                    backgroundColor: e.target.value,
                  })
                }
                className="size-4 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
          )}

          <div className="flex items-center gap-0.5 rounded-md border bg-background p-0.5">
            <button
              type="button"
              aria-label="Toggle bold"
              onClick={() =>
                updateSingleElement(selectedElement.id, {
                  fontWeight:
                    Number(selectedElement.fontWeight || "700") >= 700
                      ? "400"
                      : "800",
                })
              }
              className={cn(
                "cursor-pointer rounded p-1",
                Number(selectedElement.fontWeight || "700") >= 700
                  ? STUDIO_ACTIVE_SOFT
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Bold className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Toggle italic"
              onClick={() =>
                updateSingleElement(selectedElement.id, {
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
              aria-label="Toggle underline"
              onClick={() =>
                updateSingleElement(selectedElement.id, {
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
              aria-label="Toggle uppercase"
              onClick={() =>
                updateSingleElement(selectedElement.id, {
                  uppercase: !selectedElement.uppercase,
                })
              }
              className={cn(
                "cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-semibold",
                selectedElement.uppercase
                  ? STUDIO_ACTIVE_SOFT
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              aA
            </button>
          </div>

          <div className="flex items-center gap-0.5 rounded-md border bg-background p-0.5">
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
                  aria-label={`Align ${al}`}
                  onClick={() =>
                    updateSingleElement(selectedElement.id, { textAlign: al })
                  }
                  className={cn(
                    "cursor-pointer rounded p-1",
                    (selectedElement.textAlign || "left") === al
                      ? STUDIO_ACTIVE_SOFT
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5" />
                </button>
              );
            })}
          </div>

          <div className="rounded-md border bg-background px-2 py-1">
            <StudioSlider
              label="Opacity"
              min={20}
              max={100}
              value={Math.round((selectedElement.opacity ?? 1) * 100)}
              onChange={(val) =>
                updateSingleElement(selectedElement.id, { opacity: val / 100 })
              }
              className="w-28"
            />
          </div>

          <div
            className={cn(
              "flex items-center gap-1",
              !compactFloating && "ml-auto",
            )}
          >
            <Button
              type="button"
              size="icon"
              variant="ghost"
              title="Bring Forward"
              onClick={() => reorderSelected("forward")}
              className="size-7 cursor-pointer"
            >
              <ArrowUp className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              title="Send Backward"
              onClick={() => reorderSelected("backward")}
              className="size-7 cursor-pointer"
            >
              <ArrowDown className="size-3.5" />
            </Button>
          </div>
        </>
      );
    }

    return (
      <>
        <span className="font-medium text-muted-foreground capitalize">
          {selectedElement.kind} Layer
        </span>
        {selectedElement.kind === "shape" && (
          <>
            <label className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-2">
              <span className="text-[11px] text-muted-foreground">Fill</span>
              <input
                type="color"
                value={
                  selectedElement.backgroundColor &&
                  selectedElement.backgroundColor !== "transparent"
                    ? selectedElement.backgroundColor
                    : "#2563eb"
                }
                onChange={(e) =>
                  updateSingleElement(selectedElement.id, {
                    backgroundColor: e.target.value,
                  })
                }
                className="size-4 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
            <label className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-2">
              <span className="text-[11px] text-muted-foreground">Border</span>
              <input
                type="color"
                value={selectedElement.borderColor || "#ffffff"}
                onChange={(e) =>
                  updateSingleElement(selectedElement.id, {
                    borderColor: e.target.value,
                  })
                }
                className="size-4 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
          </>
        )}
        {selectedElement.kind === "image" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              replaceTargetIdRef.current = selectedElement.id;
              elementImgInputRef.current?.click();
            }}
            className="h-7 cursor-pointer gap-1 px-2 text-xs"
          >
            <Upload className="size-3" />
            <span>Replace Image</span>
          </Button>
        )}
        <div className="rounded-md border bg-background px-2 py-1">
          <StudioSlider
            label="Radius"
            min={0}
            max={120}
            value={Math.min(120, selectedElement.borderRadius ?? 16)}
            onChange={(val) =>
              updateSingleElement(selectedElement.id, { borderRadius: val })
            }
            className="w-28"
          />
        </div>
        <div className="rounded-md border bg-background px-2 py-1">
          <StudioSlider
            label="Opacity"
            min={15}
            max={100}
            value={Math.round((selectedElement.opacity ?? 1) * 100)}
            onChange={(val) =>
              updateSingleElement(selectedElement.id, { opacity: val / 100 })
            }
            className="w-28"
          />
        </div>
        <div
          className={cn(
            "flex items-center gap-1",
            !compactFloating && "ml-auto",
          )}
        >
          <Button
            type="button"
            size="icon"
            variant="ghost"
            title="Bring Forward"
            onClick={() => reorderSelected("forward")}
            className="size-7 cursor-pointer"
          >
            <ArrowUp className="size-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            title="Send Backward"
            onClick={() => reorderSelected("backward")}
            className="size-7 cursor-pointer"
          >
            <ArrowDown className="size-3.5" />
          </Button>
        </div>
      </>
    );
  };

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="flex min-h-0 flex-1 flex-col overflow-hidden outline-none"
    >
      <input
        ref={bgFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onUploadBgPhoto(f);
        }}
      />
      <input
        ref={elementImgInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) {
            onUploadElementImage(f, replaceTargetIdRef.current);
            replaceTargetIdRef.current = undefined;
          }
        }}
      />

      {embeddedMode ? (
        /* CALM WHISPER-QUIET SLIM SUB-BAR (Matches Landing Pages Studio h-9 bar) */
        <div className="@container flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-background px-3 text-xs">
          <p className="min-w-0 truncate text-[11px] text-muted-foreground">
            <span className="hidden @[740px]:inline">
              Click any text, button, or image to edit — double-click words to type directly.
            </span>
            <span className="hidden @[480px]:inline @[740px]:hidden">
              Double-click words to edit.
            </span>
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            {slideControls}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 cursor-pointer gap-1 rounded-md px-2 text-[11px] font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                >
                  <Plus className="size-3" />
                  <span>Add</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => addNewElement("text")}
                >
                  <Type className="size-3.5" />
                  <span>Text</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => addNewElement("pill")}
                >
                  <RectangleHorizontal className="size-3.5" />
                  <span>Button</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => addNewElement("rect")}
                >
                  <Square className="size-3.5" />
                  <span>Box</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => addNewElement("circle")}
                >
                  <Circle className="size-3.5" />
                  <span>Circle</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer"
                  disabled={uploadingPhoto}
                  onClick={() => {
                    replaceTargetIdRef.current = undefined;
                    elementImgInputRef.current?.click();
                  }}
                >
                  <ImagePlus className="size-3.5" />
                  <span>Logo</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer"
                  disabled={uploadingPhoto}
                  onClick={() => bgFileInputRef.current?.click()}
                >
                  <Upload className="size-3.5" />
                  <span>Image upload</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <div
              role="group"
              aria-label="Canvas zoom"
              className="hidden h-6 items-center rounded-md border border-border/60 bg-background/80 sm:flex"
            >
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoom <= 60}
                onClick={() => setZoom((z) => Math.max(60, z - 10))}
                className="flex h-full cursor-pointer items-center px-1.5 text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Minus className="size-2.5" />
              </button>
              <button
                type="button"
                title="Reset zoom"
                aria-label="Reset zoom"
                onClick={() => setZoom(defaultZoom)}
                className="h-full min-w-[38px] cursor-pointer px-1 text-[10.5px] font-medium text-muted-foreground tabular-nums hover:bg-foreground/5 hover:text-foreground"
              >
                {zoom}%
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoom >= 135}
                onClick={() => setZoom((z) => Math.min(135, z + 10))}
                className="flex h-full cursor-pointer items-center px-1.5 text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="size-2.5" />
              </button>
            </div>

            {onToggleInspector && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-pressed={Boolean(inspectorOpen)}
                onClick={onToggleInspector}
                className={cn(
                  "h-6 cursor-pointer gap-1 rounded-md px-2 text-[11px] transition-colors",
                  inspectorOpen
                    ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                    : "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                )}
              >
                <SlidersHorizontal className="size-3" />
                <span>Inspector</span>
              </Button>
            )}
          </div>
        </div>
      ) : (
        /* STANDALONE ROW 2: CONTEXTUAL FORMATTING & BACKGROUND BAR */
        <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-1.5 border-b bg-card/85 px-3 py-1.5 text-xs">
          {selectedElement ? (
            renderSelectedElementControls(false)
          ) : (
            <>
              <label className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-2">
                <span className="text-[11px] text-muted-foreground">
                  Canvas Bg
                </span>
                <input
                  type="color"
                  aria-label="Canvas Background Color"
                  value={slide.backgroundColor}
                  onChange={(e) =>
                    onCommitSlideChange(
                      { ...slide, elements },
                      { ...slide, elements, backgroundColor: e.target.value },
                    )
                  }
                  className="size-4 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>

              {slide.imageUrl && (
                <div className="rounded-md border bg-background px-2 py-1">
                  <StudioSlider
                    label="Darken"
                    min={0}
                    max={85}
                    value={overlayPct}
                    showValue
                    valueSuffix="%"
                    onChange={(val) =>
                      onCommitSlideChange(
                        { ...slide, elements },
                        { ...slide, elements, overlayOpacity: val / 100 },
                      )
                    }
                    className="w-32"
                  />
                </div>
              )}

              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                <Input
                  value={bgPrompt}
                  onChange={(e) => setBgPrompt(e.target.value)}
                  placeholder="Describe AI background (e.g. sunlit glass office)..."
                  className="h-7 max-w-xs min-w-[140px] flex-1 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={generatingBg}
                  onClick={() => {
                    onGenerateAiBg(bgPrompt);
                    setBgPrompt("");
                  }}
                  className="h-7 shrink-0 cursor-pointer gap-1 px-2 text-xs"
                >
                  {generatingBg ? (
                    <Spinner className="size-3" />
                  ) : (
                    <Sparkles className="size-3 text-blue-600 dark:text-blue-400" />
                  )}
                  <span>AI Bg</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={uploadingPhoto}
                  onClick={() => bgFileInputRef.current?.click()}
                  className="h-7 shrink-0 cursor-pointer gap-1 px-2 text-xs"
                >
                  <Upload className="size-3" />
                  <span>Photo</span>
                </Button>
                {slide.imageUrl && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    title="Clear background photo"
                    onClick={() =>
                      onCommitSlideChange(
                        { ...slide, elements },
                        {
                          ...slide,
                          elements,
                          imageStorageId: undefined,
                          imageUrl: null,
                        },
                      )
                    }
                    className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                  >
                    <X className="size-3.5" />
                  </Button>
                )}
              </div>
            </>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-2 border-l border-border/70 pl-2.5">
            {onSaveAsTemplate && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingTemplate}
                onClick={onSaveAsTemplate}
                className="h-7 cursor-pointer gap-1 px-2 text-xs"
              >
                {savingTemplate ? (
                  <Spinner className="size-3" />
                ) : (
                  <BookmarkPlus className="size-3 text-blue-600 dark:text-blue-400" />
                )}
                <span className="hidden xl:inline">Save Template</span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setDrawerTab("details");
                onPreviewOpenChange?.(true);
              }}
              className={cn(
                "h-7 cursor-pointer gap-1 px-2 text-xs",
                previewOpen && drawerTab === "details" && STUDIO_ACTIVE_SOFT,
              )}
            >
              <SlidersHorizontal className="size-3" />
              <span>Post Details</span>
            </Button>
          </div>
        </div>
      )}

      {/* MAIN STUDIO BODY: Slim Left Tool Rail (standalone only) + Center Artboard + Collapsible Right Drawer (standalone only) */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {!embeddedMode && (
          <aside className="flex w-[62px] shrink-0 flex-col items-center gap-1 border-r bg-card/75 py-2.5 select-none">
            <button
              type="button"
              onClick={() => addNewElement("text")}
              className="flex w-12 cursor-pointer flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
              title="Add Text"
            >
              <Type className="size-4 text-blue-600 dark:text-blue-400" />
              <span>Text</span>
            </button>
            <button
              type="button"
              onClick={() => addNewElement("pill")}
              className="flex w-12 cursor-pointer flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
              title="Add Button"
            >
              <Plus className="size-4 text-blue-600 dark:text-blue-400" />
              <span>Button</span>
            </button>
            <button
              type="button"
              onClick={() => addNewElement("rect")}
              className="flex w-12 cursor-pointer flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
              title="Add Box"
            >
              <Square className="size-4 text-blue-600 dark:text-blue-400" />
              <span>Box</span>
            </button>
            <button
              type="button"
              onClick={() => addNewElement("circle")}
              className="flex w-12 cursor-pointer flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
              title="Add Circle"
            >
              <Circle className="size-4 text-blue-600 dark:text-blue-400" />
              <span>Circle</span>
            </button>
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => {
                replaceTargetIdRef.current = undefined;
                elementImgInputRef.current?.click();
              }}
              className="flex w-12 cursor-pointer flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50"
              title="Add Logo or Image"
            >
              <ImagePlus className="size-4 text-blue-600 dark:text-blue-400" />
              <span>Logo</span>
            </button>

            <div className="my-1.5 h-px w-8 bg-border" />

            <button
              type="button"
              onClick={() => onDuplicateSlide(activeSlideIndex)}
              className="flex w-12 cursor-pointer flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
              title="Duplicate current slide"
            >
              <CopyPlus className="size-3.5" />
              <span>Dup</span>
            </button>
            {slides.length > 1 && (
              <ConfirmDeleteButton
                itemName={`Slide ${activeSlideIndex + 1}`}
                itemType="page"
                title={`Delete page ${activeSlideIndex + 1}?`}
                description="This removes this slide from your post. You can undo with the top Undo button."
                ariaLabel="Remove page"
                onConfirm={() => {
                  setSelectedId(null);
                  onDeleteSlide(activeSlideIndex);
                }}
                variant="ghost"
                size="icon"
                className="size-9 text-muted-foreground hover:text-destructive"
              />
            )}
          </aside>
        )}

        {/* Floating Contextual Element Formatting Pill (embeddedMode only, when element selected) */}
        {embeddedMode && selectedElement && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center px-3">
            <div
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-xl border border-border/80 bg-background/95 px-2.5 py-1.5 text-xs shadow-md backdrop-blur-xs"
            >
              {renderSelectedElementControls(true)}
            </div>
          </div>
        )}

        {/* CENTER ARTBOARD STAGE */}
        <div
          className={cn(
            "relative flex min-h-0 flex-1 flex-col overflow-auto select-none",
            embeddedMode ? "bg-muted/20 px-6 pt-14 pb-8" : "bg-muted/25 p-6",
          )}
          onClick={(e) => {
            if (!justDraggedRef.current && e.target === e.currentTarget) {
              setSelectedId(null);
              setEditingTextId(null);
            }
          }}
        >
          <div className="m-auto flex flex-col items-center justify-center py-4">
            <div
              ref={boardRef}
              onClick={(e) => {
                if (!justDraggedRef.current && e.target === e.currentTarget) {
                  setSelectedId(null);
                  setEditingTextId(null);
                }
              }}
              className={cn(
                "relative overflow-hidden rounded-xl border",
                embeddedMode ? "border-border/60 shadow-xl" : "shadow-2xl",
                ASPECT_RATIO_CLASS[aspectRatio] ?? "aspect-[4/5]",
              )}
              style={{
                width: `${scaledArtboardW}px`,
                backgroundColor: slide.backgroundColor,
              }}
            >
            {/* Slide Photo + Adjustable Scrim */}
            {slide.imageUrl && (
              <>
                <img
                  src={slide.imageUrl}
                  alt={slide.headline || "Slide background"}
                  draggable={false}
                  className="pointer-events-none absolute inset-0 size-full object-cover"
                />
                {overlayPct > 0 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: `linear-gradient(180deg, rgba(10,15,28,${((overlayPct / 100) * 0.65).toFixed(2)}) 0%, rgba(10,15,28,${Math.min(0.92, (overlayPct / 100) * 1.4).toFixed(2)}) 100%)`,
                    }}
                  />
                )}
              </>
            )}

            {!slide.imageUrl && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 size-44 rounded-full blur-2xl opacity-30"
                style={{ backgroundColor: slide.accentColor }}
              />
            )}

            {/* Magnetic Snap Guidelines */}
            {snapGuides.x !== null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 z-40 w-px bg-blue-500"
                style={{ left: `${snapGuides.x}%` }}
              />
            )}
            {snapGuides.y !== null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 z-40 h-px bg-blue-500"
                style={{ top: `${snapGuides.y}%` }}
              />
            )}

            {/* Interactive Elements */}
            {elements.map((el) => {
              const isSelected = el.id === selectedId;
              const isEditing = el.id === editingTextId;
              const canEditText = el.kind === "text" || el.kind === "pill";
              const fSize = Math.max(8, (el.fontSize ?? 36) * fontScale);

              return (
                <div
                  key={el.id}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedId(el.id);
                    if (isEditing || el.locked) return;
                    dragRef.current = {
                      mode: "move",
                      elementId: el.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: el.x,
                      origY: el.y,
                      origW: el.width,
                      origH: el.height,
                      moved: false,
                      beforeSlide: { ...slide, elements },
                    };
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setSelectedId(el.id);
                    if (canEditText && !el.locked) {
                      beforeEditSlideRef.current = { ...slide, elements };
                      setEditingTextId(el.id);
                    }
                  }}
                  className={cn(
                    "group absolute transition-shadow",
                    el.locked ? "cursor-default" : "cursor-move",
                    isSelected
                      ? "z-30 ring-2 ring-blue-600"
                      : "z-10 hover:ring-1 hover:ring-blue-500/60",
                  )}
                  style={{
                    left: `${el.x}%`,
                    top: `${el.y}%`,
                    width: `${el.width}%`,
                    height: `${el.height}%`,
                    opacity: el.opacity ?? 1,
                    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  }}
                >
                  {isEditing ? (
                    <textarea
                      autoFocus
                      value={el.text ?? ""}
                      onChange={(e) =>
                        updateSingleElement(
                          el.id,
                          { text: e.target.value },
                          false,
                        )
                      }
                      onBlur={() => {
                        setEditingTextId(null);
                        const before = beforeEditSlideRef.current;
                        beforeEditSlideRef.current = null;
                        if (before && latestSlideRef.current) {
                          onCommitSlideChange(before, {
                            ...latestSlideRef.current,
                            elements: latestElementsRef.current,
                          });
                        }
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      className="size-full resize-none border-0 bg-black/20 p-1 outline-none"
                      style={{
                        color: el.color || "#ffffff",
                        fontFamily: `"${el.fontFamily || "Poppins"}", Inter, sans-serif`,
                        fontSize: `${fSize}px`,
                        fontWeight: el.fontWeight || "700",
                        fontStyle: el.fontStyle || "normal",
                        textDecoration: el.textDecoration || "none",
                        textTransform: el.uppercase ? "uppercase" : "none",
                        textAlign: el.textAlign || "left",
                        lineHeight: 1.18,
                      }}
                    />
                  ) : (
                    renderCanvaLayerContent(el, fontScale)
                  )}

                  {/* Selected Canva Controls: Floating Pill + 8 Resize Handles + Rotate */}
                  {isSelected && !isEditing && (
                    <>
                      {/* Floating Quick Action Pill */}
                      <div
                        onPointerDown={(e) => e.stopPropagation()}
                        className="absolute -top-9 left-1/2 z-50 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-border/80 bg-background/95 px-1 py-0.5 text-foreground shadow-lg backdrop-blur-xs"
                      >
                        <button
                          type="button"
                          title={el.locked ? "Unlock" : "Lock"}
                          onClick={() =>
                            updateSingleElement(el.id, { locked: !el.locked })
                          }
                          className="cursor-pointer rounded-full p-1 hover:bg-muted"
                        >
                          {el.locked ? (
                            <Lock className="size-3 text-amber-500" />
                          ) : (
                            <Unlock className="size-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          title="Duplicate"
                          onClick={duplicateSelected}
                          className="cursor-pointer rounded-full p-1 hover:bg-muted"
                        >
                          <CopyPlus className="size-3" />
                        </button>
                        {!el.locked && (
                          <span
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <ConfirmDeleteButton
                              itemName={el.role ?? el.kind}
                              itemType="element"
                              title="Remove this element?"
                              description="You can also undo this anytime with the top Undo button."
                              ariaLabel="Delete element"
                              onConfirm={deleteSelected}
                              variant="ghost"
                              size="icon"
                              className="size-6 rounded-full text-destructive hover:bg-destructive/15"
                            />
                          </span>
                        )}
                      </div>

                      {!el.locked && (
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
                            ] as Array<[ResizeHandle, string]>
                          ).map(([handle, posClass]) => (
                            <span
                              key={handle}
                              onClick={(e) => e.stopPropagation()}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                dragRef.current = {
                                  mode: "resize",
                                  elementId: el.id,
                                  handle,
                                  startX: e.clientX,
                                  startY: e.clientY,
                                  origX: el.x,
                                  origY: el.y,
                                  origW: el.width,
                                  origH: el.height,
                                  moved: false,
                                  beforeSlide: { ...slide, elements },
                                };
                              }}
                              className={cn(
                                "absolute z-40 size-3 rounded-full border-2 border-blue-600 bg-white shadow-sm",
                                posClass,
                              )}
                            />
                          ))}

                          {/* Rotate Handle */}
                          <button
                            type="button"
                            title="Drag to rotate"
                            aria-label="Rotate element"
                            onClick={(e) => e.stopPropagation()}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              const board = boardRef.current;
                              if (!board) return;
                              const rect = board.getBoundingClientRect();
                              const cx = rect.left + ((el.x + el.width / 2) / 100) * rect.width;
                              const cy = rect.top + ((el.y + el.height / 2) / 100) * rect.height;
                              dragRef.current = {
                                mode: "rotate",
                                elementId: el.id,
                                centerPxX: cx,
                                centerPxY: cy,
                                startAngle: Math.atan2(e.clientY - cy, e.clientX - cx),
                                origRotation: el.rotation ?? 0,
                                moved: false,
                                beforeSlide: { ...slide, elements },
                              };
                            }}
                            className="absolute -bottom-8 left-1/2 z-40 flex size-6 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border border-border bg-white text-slate-800 shadow-md active:cursor-grabbing"
                          >
                            <RotateCw className="size-3" />
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              );
            })}
            </div>
          </div>
        </div>

        {/* COLLAPSIBLE RIGHT DRAWER: Feed Preview | Post Details */}
        {!embeddedMode && previewOpen && (
          <aside className="flex w-[330px] shrink-0 flex-col border-l bg-card xl:w-[360px]">
            <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
              <Tabs
                value={drawerTab}
                onValueChange={(v) => setDrawerTab(v as "preview" | "details")}
              >
                <TabsList variant="segmented">
                  <TabsTrigger value="preview">
                    <Eye className="size-3" />
                    <span>Feed Preview</span>
                  </TabsTrigger>
                  <TabsTrigger value="details">
                    <SlidersHorizontal className="size-3" />
                    <span>Post Details</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Close drawer"
                onClick={() => onPreviewOpenChange?.(false)}
                className="size-7 cursor-pointer text-muted-foreground"
              >
                <X className="size-3.5" />
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
              {drawerTab === "preview" ? renderFeedPreview?.() : renderPostDetails?.()}
            </div>
          </aside>
        )}
      </div>

      {/* BOTTOM CAROUSEL FILMSTRIP & MINIMALIST ZOOM SLIDER */}
      {!embeddedMode && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t bg-card px-3 py-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setEditingTextId(null);
                  onSelectSlide(idx);
                }}
                className={cn(
                  "flex h-7 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition",
                  idx === activeSlideIndex
                    ? STUDIO_ACTIVE_SOFT
                    : "bg-muted/30 text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  className="size-2.5 shrink-0 rounded-xs border border-white/20"
                  style={{ backgroundColor: s.backgroundColor }}
                />
                <span>Page {idx + 1}</span>
              </button>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSelectedId(null);
                onAddSlide();
              }}
              className="h-7 cursor-pointer gap-1 px-2 text-xs"
            >
              <Plus className="size-3" />
              <span>Add page</span>
            </Button>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <StudioSlider
              label="Zoom"
              min={60}
              max={135}
              value={zoom}
              showValue
              valueSuffix="%"
              onChange={setZoom}
              className="w-36"
            />
          </div>
        </div>
      )}
    </div>
  );
}
