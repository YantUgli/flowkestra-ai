import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAction } from "convex/react";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Lock,
  Maximize2,
  Minimize2,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { BrowserSnapshot } from "@/convex/browser_actions.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import {
  exportLandingPageToStandaloneHtml,
  type EditableLandingPage,
} from "./landing-page-types.ts";
import { LandingHtmlRenderer } from "./landing-html-renderer.tsx";

function normalizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/p/") || /^omni:\/\//i.test(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(candidate);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname.includes(".") && u.hostname !== "localhost") return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function LandingBrowserCanvas({
  workspaceId,
  page,
  viewport,
  onQueuePrompt,
  onStartPrompt,
  onBrowserContextChange,
}: {
  workspaceId: Id<"workspaces">;
  page: EditableLandingPage;
  viewport: "desktop" | "tablet" | "mobile";
  onQueuePrompt?: (prompt: string) => void;
  onStartPrompt?: (prompt: string) => void;
  onBrowserContextChange?: (summary: string | undefined) => void;
}) {
  const navigateWorkspace = useAction(api.browser_actions.navigateWorkspace);
  const actWorkspace = useAction(api.browser_actions.actWorkspace);

  const hasBuiltHtml = Boolean(page.htmlContent?.trim());
  const sessionKey = page.pageId ?? page.slug ?? "draft";

  const [viewSource, setViewSource] = useState<"auto" | "draft" | "external">("auto");
  const [addressInput, setAddressInput] = useState<string>(
    page.referenceUrl?.trim() || (hasBuiltHtml ? `/p/${page.slug}` : ""),
  );
  const [liveBrowser, setLiveBrowser] = useState<BrowserSnapshot | null>(null);
  const [browserBusy, setBrowserBusy] = useState(false);
  const [browserTypeText, setBrowserTypeText] = useState("");
  const [replayNonce, setReplayNonce] = useState(0);
  const [expanded, setExpanded] = useState(false);

  // Switch cleanly back to built draft whenever AI pushes a new HTML revision
  const lastHtmlLenRef = useRef(page.htmlContent?.length ?? 0);
  useEffect(() => {
    const len = page.htmlContent?.trim().length ?? 0;
    if (len > 0 && len !== lastHtmlLenRef.current) {
      queueMicrotask(() => {
        setViewSource("draft");
        setAddressInput(`/p/${page.slug}`);
        setReplayNonce((n) => n + 1);
      });
    } else if (len === 0 && lastHtmlLenRef.current > 0) {
      queueMicrotask(() => {
        setViewSource("auto");
        setAddressInput("");
      });
    }
    lastHtmlLenRef.current = len;
  }, [page.htmlContent, page.slug]);

  const activeMode: "draft" | "external" | "blank" =
    viewSource === "external" && (liveBrowser || normalizeExternalUrl(addressInput))
      ? "external"
      : viewSource === "draft" && hasBuiltHtml
        ? "draft"
        : hasBuiltHtml
          ? "draft"
          : liveBrowser
            ? "external"
            : "blank";

  // Measure available stage width so desktop HTML scales cleanly to fit without right-edge clipping
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(1120);
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const rafId = window.requestAnimationFrame(() => {
      if (el.clientWidth > 120) {
        setStageWidth(Math.floor(el.clientWidth));
      }
    });
    if (typeof ResizeObserver === "undefined") {
      return () => window.cancelAnimationFrame(rafId);
    }
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (typeof w === "number" && w > 120) {
        setStageWidth(Math.floor(w));
      }
    });
    ro.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [activeMode, expanded, viewport]);

  const desktopScale = useMemo(() => {
    if (viewport !== "desktop") return 1;
    // Allow smooth fit-to-frame scaling on narrower laptop split-panes (down to 0.28)
    // so 1440px desktop pages never clip along the right edge.
    return Math.max(0.28, Math.min(1, Math.max(1, stageWidth - 2) / 1440));
  }, [viewport, stageWidth]);

  useEffect(() => {
    if (!onBrowserContextChange) return;
    if (activeMode === "external" && liveBrowser?.ok) {
      onBrowserContextChange(
        `Reference Website Open URL: ${liveBrowser.url} | Title: ${liveBrowser.title}\nVisible Excerpt: ${(liveBrowser.text || "").slice(0, 1200)}`,
      );
      return;
    }
    if (activeMode === "blank") {
      onBrowserContextChange("Reference Website View is open (blank ready tab). Waiting for user URL or design instructions.");
      return;
    }
    onBrowserContextChange(undefined);
  }, [activeMode, liveBrowser, onBrowserContextChange]);

  const openExternalUrl = useCallback(
    async (rawUrl: string) => {
      const target = normalizeExternalUrl(rawUrl);
      if (!target) {
        toast.error("Enter a valid public https:// website URL");
        return;
      }
      setAddressInput(target);
      setViewSource("external");
      setBrowserBusy(true);
      try {
        const snap = await navigateWorkspace({
          workspaceId,
          itemId: sessionKey,
          url: target,
        });
        setLiveBrowser(snap);
        if (!snap.ok) {
          toast.error(snap.error || "Could not load that website right now");
        }
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not load that website right now"));
      } finally {
        setBrowserBusy(false);
      }
    },
    [navigateWorkspace, workspaceId, sessionKey],
  );

  const handleExternalAct = useCallback(
    async (args: {
      action: "click" | "type" | "press" | "scroll" | "back" | "forward" | "reload";
      x?: number;
      y?: number;
      text?: string;
      submit?: boolean;
      deltaY?: number;
    }) => {
      if (activeMode !== "external") {
        if (args.action === "reload" && activeMode === "draft") {
          setReplayNonce((n) => n + 1);
        }
        return;
      }
      setBrowserBusy(true);
      try {
        const snap = await actWorkspace({
          workspaceId,
          itemId: sessionKey,
          ...args,
        });
        setLiveBrowser(snap);
        if (snap.ok && snap.url) {
          setAddressInput(snap.url);
        }
      } catch (err) {
        toast.error(getErrorMessage(err, "Browser action failed"));
      } finally {
        setBrowserBusy(false);
      }
    },
    [activeMode, actWorkspace, workspaceId, sessionKey],
  );

  const handleOpenInNewTab = () => {
    if (activeMode === "external" && liveBrowser?.ok && liveBrowser.url) {
      window.open(liveBrowser.url, "_blank", "noopener,noreferrer");
      return;
    }
    if (hasBuiltHtml) {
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

  const handleOmniboxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = addressInput.trim();
    if (!trimmed || trimmed.startsWith("/p/")) {
      if (hasBuiltHtml) {
        setViewSource("draft");
        setReplayNonce((n) => n + 1);
      }
      return;
    }
    void openExternalUrl(trimmed);
  };

  const chromeShell = (
    <div
      className={cn(
        "flex flex-col overflow-hidden border bg-background shadow-2xl transition-all",
        expanded
          ? "fixed inset-3 z-50 rounded-2xl"
          : viewport === "mobile"
            ? "mx-auto h-full w-[398px] rounded-[28px] border-4 border-foreground/20 bg-[#09090b]"
            : viewport === "tablet"
              ? "mx-auto h-full w-full max-w-[772px] rounded-[20px] border-2 border-foreground/15 bg-[#09090b]"
              : "h-full w-full rounded-xl",
      )}
    >
      {/* CHROMIUM BROWSER ADDRESS BAR */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b bg-muted/35 px-3 py-1.5">
        <div className="hidden items-center gap-1.5 pr-1.5 sm:flex" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-rose-500/80" />
          <span className="size-2.5 rounded-full bg-amber-400/85" />
          <span className="size-2.5 rounded-full bg-emerald-500/85" />
        </div>

        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 cursor-pointer"
            title="Back"
            disabled={browserBusy || activeMode !== "external"}
            onClick={() => void handleExternalAct({ action: "back" })}
          >
            <ArrowLeft className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 cursor-pointer"
            title="Forward"
            disabled={browserBusy || activeMode !== "external"}
            onClick={() => void handleExternalAct({ action: "forward" })}
          >
            <ArrowRight className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 cursor-pointer"
            title="Reload & replay animations"
            disabled={browserBusy}
            onClick={() => void handleExternalAct({ action: "reload" })}
          >
            <RefreshCw className={cn("size-3.5", browserBusy && "animate-spin")} />
          </Button>
        </div>

        <form onSubmit={handleOmniboxSubmit} className="relative flex min-w-[180px] flex-1 items-center">
          <Lock className="pointer-events-none absolute left-2.5 size-3 text-emerald-500" />
          <Input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="Paste a website URL to inspect or borrow its layout (e.g. https://example.com)..."
            aria-label="Browser address bar"
            className="h-7 rounded-full border-border/70 bg-background pr-16 pl-7 font-mono text-[11px]"
          />
          <button
            type="submit"
            disabled={browserBusy}
            className="absolute right-1 cursor-pointer rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-foreground hover:bg-accent"
          >
            Go
          </button>
        </form>

        {hasBuiltHtml && liveBrowser && (
          <div className="flex items-center rounded-full border bg-background p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setViewSource("draft");
                setAddressInput(`/p/${page.slug}`);
              }}
              className={cn(
                "cursor-pointer rounded-full px-2 py-0.5 font-medium",
                activeMode === "draft" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              Built Page
            </button>
            <button
              type="button"
              onClick={() => {
                setViewSource("external");
                if (liveBrowser.url) setAddressInput(liveBrowser.url);
              }}
              className={cn(
                "cursor-pointer rounded-full px-2 py-0.5 font-medium",
                activeMode === "external" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              Reference
            </button>
          </div>
        )}

        {activeMode === "external" && liveBrowser?.ok && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              onQueuePrompt?.(
                `Use ${liveBrowser.url} as layout inspiration and build this Landing Page for our business with matching sections, visual polish, and smooth animations (grounded in our Company Vault facts).`,
              )
            }
            className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
            title="Ask AI to build a page inspired by this site"
          >
            <Wand2 className="size-3 text-blue-500" />
            <span>Clone Site</span>
          </Button>
        )}

        {activeMode === "draft" && viewport === "desktop" && (
          <Badge variant="outline" className="hidden text-[10px] text-muted-foreground xl:inline-flex">
            1440px · {Math.round(desktopScale * 100)}%
          </Badge>
        )}
        {activeMode === "draft" && viewport === "tablet" && (
          <Badge variant="outline" className="hidden text-[10px] text-muted-foreground sm:inline-flex">
            Tablet · 768px
          </Badge>
        )}

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 cursor-pointer"
          title={expanded ? "Restore panel size" : "Expand browser view"}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
        </Button>

        {(hasBuiltHtml || liveBrowser?.ok) && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 cursor-pointer"
            title="Open live page in real browser tab"
            onClick={handleOpenInNewTab}
          >
            <ExternalLink className="size-3.5" />
          </Button>
        )}
      </div>

      {/* BROWSER VIEWPORT CONTENT */}
      {activeMode === "external" ? (
        <div
          ref={stageContainerRef}
          className="flex min-h-0 flex-1 flex-col bg-zinc-950"
          data-live-browser-url={liveBrowser?.ok ? liveBrowser.url : addressInput}
          data-live-browser-title={liveBrowser?.ok ? liveBrowser.title : "Reference Website"}
          data-live-browser-text={liveBrowser?.ok ? liveBrowser.text : ""}
        >
          {liveBrowser?.ok && liveBrowser.screenshotDataUrl ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/90 px-3 py-1 text-[11px] text-zinc-300">
                <span className="flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-emerald-400" />
                  Live Reference View ({liveBrowser.viewport?.width ?? 1280}×{liveBrowser.viewport?.height ?? 800}) · Click or scroll right on the page
                </span>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!browserTypeText.trim()) return;
                    const txt = browserTypeText;
                    setBrowserTypeText("");
                    void handleExternalAct({ action: "type", text: txt, submit: true });
                  }}
                >
                  <Input
                    value={browserTypeText}
                    onChange={(e) => setBrowserTypeText(e.target.value)}
                    placeholder="Type into focused input + Enter..."
                    className="h-6 w-52 border-zinc-700 bg-zinc-950 text-[11px] text-white"
                  />
                </form>
              </div>
              <div
                className="relative min-h-0 flex-1 overflow-auto bg-zinc-950"
                onWheel={(e) => {
                  if (browserBusy || Math.abs(e.deltaY) < 40) return;
                  if (e.shiftKey) {
                    e.preventDefault();
                    void handleExternalAct({ action: "scroll", deltaY: e.deltaY });
                  }
                }}
              >
                <img
                  src={liveBrowser.screenshotDataUrl}
                  alt={liveBrowser.title || "Live Reference Page"}
                  onClick={(e) => {
                    if (browserBusy) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const vpWidth = liveBrowser.viewport?.width ?? 1280;
                    const vpHeight = liveBrowser.viewport?.height ?? 800;
                    const x = Math.round(((e.clientX - rect.left) / rect.width) * vpWidth);
                    const y = Math.round(((e.clientY - rect.top) / rect.height) * vpHeight);
                    void handleExternalAct({ action: "click", x, y });
                  }}
                  className="mx-auto block w-full max-w-[1440px] cursor-crosshair select-none"
                />
                {browserBusy && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                    <Spinner className="size-6 text-white" />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-zinc-400">
              {browserBusy ? (
                <>
                  <Spinner className="size-6 text-blue-400" />
                  <p className="text-xs">Loading {addressInput}...</p>
                </>
              ) : (
                <>
                  <Globe className="size-8 text-zinc-500" />
                  <p className="max-w-md text-xs leading-relaxed text-zinc-300">
                    {liveBrowser?.error ||
                      "Could not load that website right now. You can still paste its link or a screenshot in the chat on the right and AI will build your page."}
                  </p>
                  {normalizeExternalUrl(addressInput) && (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-7 cursor-pointer gap-1.5 text-xs"
                        onClick={() => void openExternalUrl(addressInput)}
                      >
                        <RefreshCw className="size-3" />
                        <span>Retry</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 cursor-pointer gap-1.5 border-zinc-700 bg-transparent text-xs text-zinc-200 hover:bg-zinc-800"
                        onClick={() => {
                          const target = normalizeExternalUrl(addressInput);
                          if (target) {
                            window.open(target, "_blank", "noopener,noreferrer");
                          }
                        }}
                      >
                        <ExternalLink className="size-3" />
                        <span>Open in New Tab</span>
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      ) : activeMode === "draft" ? (
        <div
          ref={stageContainerRef}
          className="relative min-h-0 flex-1 overflow-hidden bg-[#09090b]"
        >
          {viewport === "desktop" ? (
            <div
              className="relative mx-auto h-full overflow-hidden"
              style={{
                width: Math.max(240, Math.floor(1440 * desktopScale)),
              }}
            >
              <div
                style={{
                  width: 1440,
                  height: `${100 / desktopScale}%`,
                  transform: desktopScale < 1 ? `scale(${desktopScale})` : undefined,
                  transformOrigin: "top left",
                }}
              >
                <LandingHtmlRenderer
                  key={`lp-live-${replayNonce}`}
                  page={page}
                  className="h-full w-[1440px]"
                />
              </div>
            </div>
          ) : (
            <LandingHtmlRenderer
              key={`lp-live-mob-${replayNonce}`}
              page={page}
              className="h-full w-full"
            />
          )}
        </div>
      ) : (
        /* BLANK READY TAB */
        <div
          ref={stageContainerRef}
          className="flex min-h-0 flex-1 flex-col items-center justify-center bg-gradient-to-b from-background via-background to-muted/20 p-6 text-center"
        >
          <div className="w-full max-w-xl space-y-5 rounded-2xl border bg-card/70 p-6 shadow-sm backdrop-blur-sm">
            <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/10">
              <Globe className="size-5 text-blue-500" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold tracking-tight">
                Live Reference View Ready
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Paste any public website link in the bar above to browse it for layout inspiration, or ask AI in the chat on the right to design your page from scratch.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  onQueuePrompt?.(
                    "Inspect https:// as layout inspiration and build this Landing Page for our business with matching sections, visual polish, and smooth animations.",
                  )
                }
                className="h-8 cursor-pointer gap-1.5 bg-blue-600 text-xs font-medium text-white hover:bg-blue-700"
              >
                <Globe className="size-3.5" />
                Clone a Website URL
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  onStartPrompt?.(
                    "I want to build a brand-new landing page from scratch. Please read my Foundations & Campaign context and interview me briefly on the hero offer, sections, and visual style before drafting.",
                  )
                }
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <Sparkles className="size-3.5 text-blue-500" />
                Interview Me from Foundations
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  onQueuePrompt?.(
                    "Design a high-converting landing page from scratch with matching sections, visual polish, smooth animations, social proof, FAQ, and clear buttons. My page is about: ",
                  )
                }
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <Wand2 className="size-3.5" />
                Build from Scratch
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (expanded) {
    return (
      <>
        <div
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs"
          onClick={() => setExpanded(false)}
          aria-hidden="true"
        />
        {chromeShell}
      </>
    );
  }

  return chromeShell;
}
