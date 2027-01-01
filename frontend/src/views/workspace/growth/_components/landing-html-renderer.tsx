import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Check, Copy, ExternalLink, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import { Button } from "@/components/ui/button.tsx";
import {
  buildLandingIframeSrcDoc,
  extractOmniFormSlugs,
} from "@/lib/landing-html-engine.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import type { EditableLandingPage } from "./landing-page-types.ts";
import {
  PublicFloatingChatbotOverlay,
  PublicFloatingWhatsappOverlay,
  renderLandingElementContent,
} from "./landing-page-renderer.tsx";

function resolveSafePreviewHref(rawHref: string): string | null {
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;
  if (/^\/(?:f|wa|book|p|chat)\/[a-z0-9][a-z0-9_-]{0,99}(?:[?#].*)?$/i.test(trimmed)) {
    return typeof window !== "undefined"
      ? `${window.location.origin}${trimmed}`
      : trimmed;
  }
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.protocol === "https:" ||
        parsed.protocol === "http:" ||
        parsed.protocol === "mailto:" ||
        parsed.protocol === "tel:"
      ) {
        return parsed.toString();
      }
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Full-fidelity renderer for HTML-First Continuous Landing Pages (used on public `/p/:slug`
 * and workspace Live Preview). Preserves animations, sticky nav, counters, FAQs, embedded OMNI Forms, and overlays.
 */
export type LandingViewportMetrics = {
  viewportWidth: number;
  scrollWidth: number;
  overflowPx: number;
  overflowCount: number;
  overflowSample: string[];
  brokenImagesCount: number;
  brokenImagesSample: string[];
};

export function LandingHtmlRenderer({
  page,
  isPublic = false,
  className,
  onViewportMetrics,
}: {
  page: Pick<
    EditableLandingPage,
    | "title"
    | "slug"
    | "accentColor"
    | "htmlContent"
    | "cssContent"
    | "googleFonts"
    | "floatingOverlays"
    | "floatingChatbotSlug"
    | "floatingWhatsappSlug"
  >;
  isPublic?: boolean;
  className?: string;
  onViewportMetrics?: (metrics: LandingViewportMetrics) => void;
}) {
  const srcDoc = useMemo(
    () =>
      buildLandingIframeSrcDoc({
        title: page.title,
        htmlContent: page.htmlContent ?? "",
        cssContent: page.cssContent ?? "",
        googleFonts: page.googleFonts,
        mode: isPublic ? "public" : "preview",
        accentColor: page.accentColor,
      }),
    [
      page.title,
      page.htmlContent,
      page.cssContent,
      page.googleFonts,
      page.accentColor,
      isPublic,
    ],
  );

  const embeddedFormSlugs = useMemo(
    () => extractOmniFormSlugs(page.htmlContent ?? ""),
    [page.htmlContent],
  );
  const embeddedForms = useQuery(
    api.crm_intake.getPublicLeadFormsBySlugs,
    embeddedFormSlugs.length > 0 ? { slugs: embeddedFormSlugs } : "skip",
  );
  const submitLeadForm = useMutation(api.crm_intake.submitPublicLeadForm);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const embeddedFormsRef = useRef(embeddedForms);
  const [previewClickedLink, setPreviewClickedLink] = useState<{
    href: string;
    label: string;
  } | null>(null);
  const [copiedPreviewUrl, setCopiedPreviewUrl] = useState(false);

  useEffect(() => {
    embeddedFormsRef.current = embeddedForms;
  }, [embeddedForms]);

  const overlays = page.floatingOverlays ?? [];

  // Push live form definitions into the sandboxed iframe whenever forms load or HTML updates
  useEffect(() => {
    if (!embeddedForms || embeddedForms.length === 0) return;
    const frame = iframeRef.current;
    if (!frame?.contentWindow) return;
    frame.contentWindow.postMessage(
      { target: "omni-lp-frame", cmd: "hydrateForms", forms: embeddedForms },
      "*",
    );
  }, [embeddedForms, srcDoc]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as
        | {
            source?: string;
            type?: string;
            scrollX?: number;
            scrollY?: number;
            sections?: unknown;
            slug?: string;
            values?: Record<string, string>;
            href?: string;
            label?: string;
            viewportWidth?: number;
            scrollWidth?: number;
            overflowPx?: number;
            overflowCount?: number;
            overflowSample?: string[];
            brokenImagesCount?: number;
            brokenImagesSample?: string[];
          }
        | undefined;
      if (!data || data.source !== "omni-lp-frame") return;
      const frame = iframeRef.current;
      if (!frame || ev.source !== frame.contentWindow) return;
      if (data.type === "viewportMetrics" && onViewportMetrics) {
        onViewportMetrics({
          viewportWidth: Math.round(Number(data.viewportWidth) || 0),
          scrollWidth: Math.round(Number(data.scrollWidth) || 0),
          overflowPx: Math.max(0, Math.round(Number(data.overflowPx) || 0)),
          overflowCount: Math.max(0, Math.round(Number(data.overflowCount) || 0)),
          overflowSample: Array.isArray(data.overflowSample)
            ? data.overflowSample.slice(0, 5).map(String)
            : [],
          brokenImagesCount: Math.max(
            0,
            Math.round(Number(data.brokenImagesCount) || 0),
          ),
          brokenImagesSample: Array.isArray(data.brokenImagesSample)
            ? data.brokenImagesSample.slice(0, 5).map(String)
            : [],
        });
        return;
      }
      if (data.type === "previewLinkClick" && !isPublic && typeof data.href === "string") {
        const resolved = resolveSafePreviewHref(data.href);
        if (!resolved) {
          toast.info("This button link has no valid destination yet.");
          return;
        }
        setCopiedPreviewUrl(false);
        setPreviewClickedLink({
          href: resolved,
          label:
            typeof data.label === "string" && data.label.trim()
              ? data.label.trim()
              : "CTA Link",
        });
        return;
      }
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
      } else if (data.type === "submitForm" && typeof data.slug === "string") {
        const formSlug = data.slug;
        const matchedSpec = embeddedFormsRef.current?.find(
          (f) => f.found && f.slug === formSlug,
        );
        const submitButtonText =
          matchedSpec && matchedSpec.found ? matchedSpec.submitButtonText : "Submit";

        if (!isPublic) {
          frame.contentWindow?.postMessage(
            {
              target: "omni-lp-frame",
              cmd: "formSubmitResult",
              slug: formSlug,
              ok: true,
              submitButtonText,
              message:
                "Preview test passed — no test lead was saved. Publish your page to accept live leads into CRM.",
            },
            "*",
          );
          return;
        }

        const safeValues: Record<string, string> = {};
        for (const [k, v] of Object.entries(data.values ?? {})) {
          if (typeof v === "string") safeValues[k] = v;
        }
        void submitLeadForm({
          slug: formSlug,
          values: safeValues,
        })
          .then((res) => {
            frame.contentWindow?.postMessage(
              {
                target: "omni-lp-frame",
                cmd: "formSubmitResult",
                slug: formSlug,
                ok: true,
                submitButtonText,
                message:
                  res.successMessage || "Thank you! Your inquiry has been received.",
                redirectUrl: res.redirectUrl ?? res.waUrl,
              },
              "*",
            );
          })
          .catch((error: unknown) => {
            frame.contentWindow?.postMessage(
              {
                target: "omni-lp-frame",
                cmd: "formSubmitResult",
                slug: formSlug,
                ok: false,
                submitButtonText,
                message: getErrorMessage(
                  error,
                  "Could not submit form. Please check your details and try again.",
                ),
              },
              "*",
            );
          });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [isPublic, submitLeadForm, onViewportMetrics]);

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-[#09090b]",
        isPublic ? "h-screen" : "h-full min-h-[640px]",
        className,
      )}
    >
      <iframe
        ref={iframeRef}
        data-omni-studio-frame={isPublic ? undefined : "landing"}
        title={page.title || "Landing Page Preview"}
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
        srcDoc={srcDoc}
        onLoad={() => {
          const specs = embeddedFormsRef.current;
          if (specs && specs.length > 0 && iframeRef.current?.contentWindow) {
            iframeRef.current.contentWindow.postMessage(
              { target: "omni-lp-frame", cmd: "hydrateForms", forms: specs },
              "*",
            );
          }
          if (!isPublic && iframeRef.current?.contentWindow) {
            window.setTimeout(() => {
              iframeRef.current?.contentWindow?.postMessage(
                { target: "omni-lp-frame", cmd: "requestViewportMetrics" },
                "*",
              );
            }, 300);
          }
        }}
        className="block size-full border-0"
      />

      {overlays.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          {overlays.map((el) => (
            <div
              key={el.id}
              className="pointer-events-auto absolute"
              style={{
                left: `${el.x}%`,
                top: `${el.y}%`,
                width: `${el.width}%`,
                height: `${el.height}%`,
                opacity: el.opacity ?? 1,
                transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
              }}
            >
              {renderLandingElementContent(el, 0.9, {
                accentColor: page.accentColor,
                livePublic: isPublic,
                interactive: isPublic,
              })}
            </div>
          ))}
        </div>
      )}

      {!isPublic && previewClickedLink && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-x-3 bottom-3 z-30 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/90 bg-background/95 px-3 py-2 text-xs text-foreground shadow-lg backdrop-blur"
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="truncate font-medium text-foreground">
              Preview CTA: {previewClickedLink.label}
            </p>
            <p className="truncate font-mono text-[11px] text-muted-foreground">
              {previewClickedLink.href}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard
                  .writeText(previewClickedLink.href)
                  .then(() => {
                    setCopiedPreviewUrl(true);
                    toast.success("CTA link copied");
                    window.setTimeout(() => setCopiedPreviewUrl(false), 1800);
                  })
                  .catch(() => toast.error("Could not copy CTA link"));
              }}
              className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
            >
              {copiedPreviewUrl ? (
                <Check className="size-3 text-emerald-500" />
              ) : (
                <Copy className="size-3" />
              )}
              <span>{copiedPreviewUrl ? "Copied" : "Copy URL"}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                const win = window.open(
                  previewClickedLink.href,
                  "_blank",
                  "noopener,noreferrer",
                );
                if (!win) {
                  toast.info(
                    "Browser blocked the new tab — use Copy URL to inspect the link.",
                  );
                }
              }}
              className="h-7 cursor-pointer gap-1 px-2.5 text-[11px]"
            >
              <ExternalLink className="size-3" />
              <span>Open Link</span>
            </Button>
            <button
              type="button"
              onClick={() => setPreviewClickedLink(null)}
              aria-label="Dismiss preview link bar"
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {page.floatingChatbotSlug && (
        <PublicFloatingChatbotOverlay
          slug={page.floatingChatbotSlug}
          preview={!isPublic}
        />
      )}
      {page.floatingWhatsappSlug && (
        <PublicFloatingWhatsappOverlay
          slug={page.floatingWhatsappSlug}
          preview={!isPublic}
          stackedAbove={Boolean(page.floatingChatbotSlug)}
        />
      )}
    </div>
  );
}
