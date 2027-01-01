import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet.tsx";
import { extractAndSanitizeDocumentHtmlAndCss } from "@/lib/document-studio-engine.ts";
import { cn } from "@/lib/utils.ts";
import {
  LANDING_CALM_TAB_ACTIVE,
  LANDING_CALM_TAB_BASE,
  LANDING_CALM_TAB_INACTIVE,
} from "../landing-studio/landing-studio-types.ts";

export type DocStudioCodeDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  html: string;
  css: string;
  isViewer: boolean;
  htmlTextareaRef: React.RefObject<HTMLTextAreaElement | null>;
  activeTab: "html" | "css";
  onActiveTabChange: (tab: "html" | "css") => void;
  onApplyCode: (next: { html: string; css: string }) => void;
  /** Latest HTML draft controlled externally when a Smart Slot inserts at cursor. */
  pendingInsertSlot?: { token: string; nonce: number } | null;
  onConsumeInsertSlot?: () => void;
};

export function DocStudioCodeDrawer({
  open,
  onOpenChange,
  html,
  css,
  isViewer,
  htmlTextareaRef,
  activeTab,
  onActiveTabChange,
  onApplyCode,
  pendingInsertSlot,
  onConsumeInsertSlot,
}: DocStudioCodeDrawerProps) {
  const [edits, setEdits] = useState<{
    baseHtml: string;
    baseCss: string;
    html: string;
    css: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const htmlDraft =
    open && edits && edits.baseHtml === html ? edits.html : html;
  const cssDraft =
    open && edits && edits.baseCss === css ? edits.css : css;

  const updateHtmlDraft = (next: string) => {
    setEdits({
      baseHtml: html,
      baseCss: css,
      html: next,
      css: cssDraft,
    });
  };

  const updateCssDraft = (next: string) => {
    setEdits({
      baseHtml: html,
      baseCss: css,
      html: htmlDraft,
      css: next,
    });
  };

  // Insert a Smart Slot chip cleanly at the active cursor position in HTML.
  useEffect(() => {
    if (!open || !pendingInsertSlot) return;
    const token = pendingInsertSlot.token;
    const timer = window.setTimeout(() => {
      onConsumeInsertSlot?.();
      onActiveTabChange("html");
      const el = htmlTextareaRef.current;
      setEdits((curr) => {
        const prevHtml = curr && curr.baseHtml === html ? curr.html : html;
        const prevCss = curr && curr.baseCss === css ? curr.css : css;
        if (!el) {
          return {
            baseHtml: html,
            baseCss: css,
            html: `${prevHtml}${prevHtml.endsWith(" ") ? "" : " "}${token}`,
            css: prevCss,
          };
        }
        const start = el.selectionStart ?? prevHtml.length;
        const end = el.selectionEnd ?? prevHtml.length;
        const nextHtml = `${prevHtml.slice(0, start)}${token}${prevHtml.slice(end)}`;
        window.requestAnimationFrame(() => {
          if (!htmlTextareaRef.current) return;
          const pos = start + token.length;
          htmlTextareaRef.current.focus();
          htmlTextareaRef.current.setSelectionRange(pos, pos);
        });
        return {
          baseHtml: html,
          baseCss: css,
          html: nextHtml,
          css: prevCss,
        };
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    open,
    html,
    css,
    pendingInsertSlot,
    onConsumeInsertSlot,
    onActiveTabChange,
    htmlTextareaRef,
  ]);

  const activeValue = activeTab === "html" ? htmlDraft : cssDraft;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeValue);
      setCopied(true);
      toast.success(`Copied ${activeTab.toUpperCase()}`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const handleApply = () => {
    const cleaned = extractAndSanitizeDocumentHtmlAndCss(htmlDraft, cssDraft);
    if (!cleaned.html.trim()) {
      toast.error("Document HTML cannot be empty.");
      return;
    }
    setEdits(null);
    onApplyCode(cleaned);
    toast.success("Updated document preview");
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setEdits(null);
        onOpenChange(next);
      }}
    >
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 border-l bg-card p-0 sm:max-w-[540px]"
      >
        <SheetHeader className="border-b border-border/70 px-4 py-3">
          <div className="flex items-center justify-between gap-2 pr-7">
            <SheetTitle className="text-sm font-semibold">
              Developer Code (HTML &amp; CSS)
            </SheetTitle>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleCopy()}
              className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-xs"
            >
              {copied ? (
                <Check className="size-3 text-emerald-500" />
              ) : (
                <Copy className="size-3" />
              )}
              <span>{copied ? "Copied" : "Copy"}</span>
            </Button>
          </div>
          <SheetDescription className="text-xs">
            Keep {"{{smartSlots}}"} intact so your company details, logos, and
            totals fill in automatically. Unsafe scripts are removed automatically
            when applied.
          </SheetDescription>

          <div
            role="tablist"
            aria-label="Code language"
            className="mt-2 flex items-center gap-1"
          >
            {(
              [
                { id: "html", label: "HTML Layout" },
                { id: "css", label: "CSS Styling" },
              ] as const
            ).map((tab) => {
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
                    active
                      ? LANDING_CALM_TAB_ACTIVE
                      : LANDING_CALM_TAB_INACTIVE,
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col p-4">
          {activeTab === "html" ? (
            <textarea
              ref={htmlTextareaRef}
              value={htmlDraft}
              readOnly={isViewer}
              onChange={(e) => updateHtmlDraft(e.target.value)}
              spellCheck={false}
              aria-label="Document HTML layout"
              className="min-h-0 flex-1 resize-none rounded-xl border border-border bg-background p-3 font-mono text-[11.5px] leading-relaxed text-foreground outline-none focus:border-primary/60"
            />
          ) : (
            <textarea
              value={cssDraft}
              readOnly={isViewer}
              onChange={(e) => updateCssDraft(e.target.value)}
              spellCheck={false}
              aria-label="Document CSS styling"
              className="min-h-0 flex-1 resize-none rounded-xl border border-border bg-background p-3 font-mono text-[11.5px] leading-relaxed text-foreground outline-none focus:border-primary/60"
            />
          )}
        </div>

        <SheetFooter className="flex-row items-center justify-between gap-2 border-t border-border/70 px-4 py-3">
          <p className="text-[11px] text-muted-foreground">
            {isViewer
              ? "View-only mode"
              : "Click a Smart Slot on the left to insert at cursor."}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-8 cursor-pointer text-xs"
            >
              Close
            </Button>
            {!isViewer && (
              <Button
                type="button"
                size="sm"
                onClick={handleApply}
                className="h-8 cursor-pointer text-xs"
              >
                Apply Code
              </Button>
            )}
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
