import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation } from "convex/react";
import type { Block } from "@blocknote/core";
import { SideMenuExtension, SuggestionMenu } from "@blocknote/core/extensions";
import {
  DragHandleMenu,
  FormattingToolbar,
  FormattingToolbarController,
  SideMenu,
  SideMenuController,
  getFormattingToolbarItems,
  useBlockNoteEditor,
  useComponentsContext,
  useCreateBlockNote,
  useDictionary,
  useExtension,
  useExtensionState,
  usePortalElement,
} from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import { GripVertical, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { cn } from "@/lib/utils.ts";
import { useOptionalWorkspaceEditorBridge } from "@/views/workspace/_lib/workspace-editor-bridge-core.ts";

type NotionBlockEditorProps = {
  value: string;
  disabled?: boolean;
  fullWidth?: boolean;
  frameless?: boolean;
  header?: React.ReactNode;
  quoteSourceLabel?: string;
  registerBridge?: boolean;
  onRegisterApplyPush?: (fn: ((markdown: string) => () => void) | null) => void;
  onSelectionActive?: () => void;
  onChange: (nextMarkdown: string) => void;
};

type HeadingItem = {
  id: string;
  level: 1 | 2 | 3;
  text: string;
};

function readDocumentDarkTheme(): boolean {
  if (typeof document === "undefined") return true;
  return document.documentElement.classList.contains("dark");
}

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i;
const AUDIO_EXT_RE = /\.(mp3|wav|m4a|aac|flac|oga|ogg)(\?|#|$)/i;

function fixParsedMediaBlocks(blocks: Block[]): Block[] {
  return blocks.map((b) => {
    const nextChildren =
      Array.isArray(b.children) && b.children.length > 0
        ? fixParsedMediaBlocks(b.children)
        : b.children;

    if (b.type === "image") {
      const props = (b.props ?? {}) as { name?: string; caption?: string; url?: string };
      const candidates = [props.name, props.caption, props.url].filter(
        (s): s is string => typeof s === "string" && s.length > 0,
      );
      if (candidates.some((s) => VIDEO_EXT_RE.test(s.trim()))) {
        return { ...b, type: "video", children: nextChildren } as Block;
      }
      if (candidates.some((s) => AUDIO_EXT_RE.test(s.trim()))) {
        return { ...b, type: "audio", children: nextChildren } as Block;
      }
    }
    return nextChildren === b.children ? b : { ...b, children: nextChildren };
  });
}

function extractInlineText(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((node) => {
      if (node && typeof node === "object" && "text" in node && typeof (node as { text?: unknown }).text === "string") {
        return (node as { text: string }).text;
      }
      return "";
    })
    .join("")
    .trim();
}

function collectHeadings(blocks: Block[]): HeadingItem[] {
  const out: HeadingItem[] = [];
  const walk = (list: Block[]) => {
    for (const b of list) {
      if (b.type === "heading") {
        const rawLevel = (b.props as { level?: number } | undefined)?.level ?? 1;
        const level: 1 | 2 | 3 = rawLevel === 2 ? 2 : rawLevel >= 3 ? 3 : 1;
        const text = extractInlineText(b.content);
        if (text) {
          out.push({ id: b.id, level, text });
        }
      }
      if (Array.isArray(b.children) && b.children.length > 0) {
        walk(b.children);
      }
    }
  };
  walk(blocks);
  return out;
}

function areHeadingsEqual(a: HeadingItem[], b: HeadingItem[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i]!.id !== b[i]!.id || a[i]!.level !== b[i]!.level || a[i]!.text !== b[i]!.text) {
      return false;
    }
  }
  return true;
}

function SlimAddBlockButton() {
  const Components = useComponentsContext();
  const dict = useDictionary();
  const editor = useBlockNoteEditor();
  const suggestionMenu = useExtension(SuggestionMenu);
  const block = useExtensionState(SideMenuExtension, {
    editor,
    selector: (state) => state?.block,
  });

  const handleAddBlock = useCallback(() => {
    if (!block) return;
    if (Array.isArray(block.content) && block.content.length === 0) {
      editor.setTextCursorPosition(block);
      suggestionMenu.openSuggestionMenu("/");
    } else {
      const inserted = editor.insertBlocks([{ type: "paragraph" }], block, "after")[0];
      if (inserted) {
        editor.setTextCursorPosition(inserted);
        suggestionMenu.openSuggestionMenu("/");
      }
    }
  }, [block, editor, suggestionMenu]);

  if (!Components || block === undefined) return null;

  return (
    <Components.SideMenu.Button
      className="bn-button w-5 px-0.5"
      label={dict.side_menu.add_block_label}
      onClick={handleAddBlock}
      icon={<Plus className="size-3.5" strokeWidth={1.35} data-test="dragHandleAdd" />}
    />
  );
}

function SlimDragHandleButton() {
  const Components = useComponentsContext();
  const portalElement = usePortalElement();
  const dict = useDictionary();
  const editor = useBlockNoteEditor();
  const sideMenu = useExtension(SideMenuExtension);
  const block = useExtensionState(SideMenuExtension, {
    editor,
    selector: (state) => state?.block,
  });

  if (!Components || block === undefined) return null;

  return (
    <Components.Generic.Menu.Root
      onOpenChange={(open) => {
        if (open) {
          sideMenu.freezeMenu();
        } else {
          sideMenu.unfreezeMenu();
        }
      }}
      position="left"
      portalElement={portalElement}
    >
      <Components.Generic.Menu.Trigger>
        <Components.SideMenu.Button
          label={dict.side_menu.drag_handle_label}
          draggable
          onDragStart={(e) => sideMenu.blockDragStart(e, block)}
          onDragEnd={sideMenu.blockDragEnd}
          className="bn-button w-5 px-0.5"
          icon={<GripVertical className="size-3.5" strokeWidth={1.35} data-test="dragHandle" />}
        />
      </Components.Generic.Menu.Trigger>
      <DragHandleMenu />
    </Components.Generic.Menu.Root>
  );
}

function SlimSideMenu() {
  return (
    <SideMenu>
      <SlimAddBlockButton />
      <SlimDragHandleButton />
    </SideMenu>
  );
}

function AskAiToolbarButton({
  quoteSourceLabel,
  getSelectionText,
}: {
  quoteSourceLabel?: string;
  getSelectionText: () => string;
}) {
  const Components = useComponentsContext();
  const bridge = useOptionalWorkspaceEditorBridge();
  if (!Components || !bridge) return null;

  return (
    <Components.FormattingToolbar.Button
      mainTooltip="Quote selection to Ask AI"
      label="Ask AI"
      icon={<Sparkles className="size-3.5 text-primary" />}
      onClick={() => {
        const selected = getSelectionText().trim();
        if (!selected) return;
        bridge.addQuote({
          sourceLabel: quoteSourceLabel ?? "Document",
          text: selected,
        });
      }}
    >
      Ask AI
    </Components.FormattingToolbar.Button>
  );
}

export default function NotionBlockEditor({
  value,
  disabled = false,
  fullWidth = true,
  frameless = false,
  header,
  quoteSourceLabel,
  registerBridge = false,
  onRegisterApplyPush,
  onSelectionActive,
  onChange,
}: NotionBlockEditorProps) {
  const editorId = useId();
  const { workspaceId } = useParams();
  const generateUploadUrl = useMutation(api.project_board.generateUploadUrl);
  const resolveStorageUrl = useMutation(api.project_board.resolveStorageUrl);
  const bridge = useOptionalWorkspaceEditorBridge();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>(value);
  const lastHydratedValueRef = useRef<string>(value);
  const initialHydratedRef = useRef<boolean>(false);
  const isHydratingRef = useRef<boolean>(false);
  const hasFocusRef = useRef<boolean>(false);
  const onChangeRef = useRef(onChange);
  const onSelectionActiveRef = useRef(onSelectionActive);
  const [isDark, setIsDark] = useState<boolean>(readDocumentDarkTheme);
  const [headings, setHeadings] = useState<HeadingItem[]>([]);
  const [hoveredHeadingId, setHoveredHeadingId] = useState<string | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
    onSelectionActiveRef.current = onSelectionActive;
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    const obs = new MutationObserver(() => {
      setIsDark(readDocumentDarkTheme());
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const uploadFile = useCallback(
    async (file: File): Promise<string> => {
      if (!workspaceId) {
        return URL.createObjectURL(file);
      }
      const uploadUrl = await generateUploadUrl({
        workspaceId: workspaceId as Id<"workspaces">,
      });
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!res.ok) {
        toast.error("Could not upload file");
        throw new Error("Could not upload file");
      }
      const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
      const url = await resolveStorageUrl({
        workspaceId: workspaceId as Id<"workspaces">,
        storageId,
      });
      if (!url) {
        toast.error("Could not resolve uploaded file URL");
        throw new Error("Could not resolve uploaded file URL");
      }
      return url;
    },
    [generateUploadUrl, resolveStorageUrl, workspaceId],
  );

  const editor = useCreateBlockNote({ uploadFile });

  const refreshHeadings = useCallback(() => {
    const next = collectHeadings(editor.document);
    setHeadings((prev) => (areHeadingsEqual(prev, next) ? prev : next));
  }, [editor]);

  // Hydrate initial Markdown into BlockNote and sync external value updates (e.g. tab switch or AI push).
  useEffect(() => {
    if (
      initialHydratedRef.current &&
      (value === lastHydratedValueRef.current ||
        value === lastEmittedRef.current ||
        hasFocusRef.current)
    ) {
      return;
    }
    initialHydratedRef.current = true;
    lastHydratedValueRef.current = value;
    isHydratingRef.current = true;
    try {
      const rawParsed = value.trim() ? editor.tryParseMarkdownToBlocks(value) : [];
      const parsed = fixParsedMediaBlocks(rawParsed);
      if (parsed.length > 0) {
        editor.replaceBlocks(editor.document, parsed);
      } else if (editor.document.length > 0) {
        editor.replaceBlocks(editor.document, [{ type: "paragraph", content: "" }]);
      }
      // Capture BlockNote's normalized Markdown as baseline so lossless/whitespace
      // differences during hydration never trigger a false autosave.
      lastEmittedRef.current = editor.blocksToMarkdownLossy(editor.document);
    } finally {
      isHydratingRef.current = false;
    }
    const initialHeadings = collectHeadings(editor.document);
    setHeadings((prev) =>
      areHeadingsEqual(prev, initialHeadings) ? prev : initialHeadings,
    );
  }, [editor, value]);

  const applyDirectPush = useCallback(
    (incomingMarkdown: string): (() => void) => {
      const prevBlocks = editor.document;
      const rawParsed = incomingMarkdown.trim()
        ? editor.tryParseMarkdownToBlocks(incomingMarkdown)
        : [];
      const parsed = fixParsedMediaBlocks(rawParsed);
      if (parsed.length > 0) {
        try {
          const cursorBlock = editor.getTextCursorPosition().block;
          editor.insertBlocks(parsed, cursorBlock, "after");
        } catch {
          const tail = editor.document[editor.document.length - 1];
          if (tail) {
            editor.insertBlocks(parsed, tail, "after");
          } else {
            editor.replaceBlocks(editor.document, parsed);
          }
        }
      }
      const nextMd = editor.blocksToMarkdownLossy(editor.document);
      lastEmittedRef.current = nextMd;
      onChangeRef.current(nextMd);
      refreshHeadings();
      return () => {
        editor.replaceBlocks(editor.document, prevBlocks);
        const revertedMd = editor.blocksToMarkdownLossy(editor.document);
        lastEmittedRef.current = revertedMd;
        onChangeRef.current(revertedMd);
        refreshHeadings();
      };
    },
    [editor, refreshHeadings],
  );

  useEffect(() => {
    if (!onRegisterApplyPush) return;
    if (disabled) {
      onRegisterApplyPush(null);
      return;
    }
    onRegisterApplyPush((md) => applyDirectPush(md));
    return () => onRegisterApplyPush(null);
  }, [disabled, onRegisterApplyPush, applyDirectPush]);

  useEffect(() => {
    if (!registerBridge || !bridge || disabled) return;
    return bridge.registerCenterPane({
      id: `doc:${editorId}`,
      label: quoteSourceLabel || "Document",
      applyPush: async (payload) => applyDirectPush(payload.markdown),
    });
  }, [registerBridge, bridge, disabled, editorId, quoteSourceLabel, applyDirectPush]);

  const getSelectionText = useCallback((): string => {
    try {
      const selected = editor.getSelectedText();
      if (selected.trim()) return selected;
    } catch {
      // Fallback to DOM selection if editor selection is unavailable.
    }
    return typeof window !== "undefined" ? window.getSelection()?.toString() ?? "" : "";
  }, [editor]);

  const scrollToHeading = (blockId: string) => {
    const el = containerRef.current?.querySelector(`[data-id="${CSS.escape(blockId)}"]`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div
      ref={containerRef}
      data-quote-source={quoteSourceLabel ?? "Document"}
      onMouseUp={() => {
        const text = getSelectionText().trim();
        if (text) onSelectionActiveRef.current?.();
      }}
      onKeyUp={() => {
        const text = getSelectionText().trim();
        if (text) onSelectionActiveRef.current?.();
      }}
      className={cn(
        "relative flex h-full w-full flex-col overflow-hidden",
        fullWidth ? "max-w-none" : "max-w-none",
        !frameless && "rounded-xl border bg-card",
      )}
    >
      {header}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          className="min-w-0 flex-1 overflow-y-auto px-3 py-3 md:px-5"
          onFocusCapture={() => {
            hasFocusRef.current = true;
          }}
          onBlurCapture={(e) => {
            const nextTarget = e.relatedTarget;
            if (!(nextTarget instanceof Node) || !e.currentTarget.contains(nextTarget)) {
              hasFocusRef.current = false;
            }
          }}
        >
          <BlockNoteView
            editor={editor}
            editable={!disabled}
            theme={isDark ? "dark" : "light"}
            formattingToolbar={false}
            sideMenu={false}
            onChange={() => {
              if (isHydratingRef.current) {
                refreshHeadings();
                return;
              }
              const md = editor.blocksToMarkdownLossy(editor.document);
              if (md !== lastEmittedRef.current) {
                lastEmittedRef.current = md;
                onChangeRef.current(md);
              }
              refreshHeadings();
            }}
            className="min-h-[320px] w-full [&_.bn-editor]:w-full [&_.bn-editor]:max-w-none [&_.bn-editor]:bg-transparent [&_.bn-editor]:px-0 [&_.bn-formatting-toolbar]:max-w-[min(92vw,520px)] [&_.bn-formatting-toolbar]:flex-wrap"
          >
            <SideMenuController sideMenu={() => <SlimSideMenu />} />
            <FormattingToolbarController
              formattingToolbar={() => (
                <FormattingToolbar>
                  {getFormattingToolbarItems()}
                  <AskAiToolbarButton
                    quoteSourceLabel={quoteSourceLabel}
                    getSelectionText={getSelectionText}
                  />
                </FormattingToolbar>
              )}
            />
          </BlockNoteView>
        </div>

        {/* Right-side Notion-style Heading Minimap */}
        {headings.length >= 2 && (
          <nav
            aria-label="Document outline minimap"
            className="hidden w-6 shrink-0 flex-col items-end justify-center gap-1.5 border-l border-border/40 py-4 pr-2 sm:flex"
          >
            {headings.map((h) => {
              const widthClass =
                h.level === 1 ? "w-3.5" : h.level === 2 ? "w-2.5" : "w-1.5";
              const isHovered = hoveredHeadingId === h.id;
              return (
                <div
                  key={h.id}
                  className="relative flex items-center"
                  onMouseEnter={() => setHoveredHeadingId(h.id)}
                  onMouseLeave={() => setHoveredHeadingId(null)}
                >
                  {isHovered && (
                    <span className="pointer-events-none absolute right-6 z-20 max-w-[200px] truncate rounded-md border bg-popover px-2 py-1 text-[11px] font-medium text-popover-foreground shadow-md">
                      {h.text}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Jump to ${h.text}`}
                    onClick={() => scrollToHeading(h.id)}
                    className={cn(
                      "h-0.5 cursor-pointer rounded-full transition-all",
                      widthClass,
                      isHovered
                        ? "bg-primary"
                        : "bg-muted-foreground/40 hover:bg-foreground/70",
                    )}
                  />
                </div>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
