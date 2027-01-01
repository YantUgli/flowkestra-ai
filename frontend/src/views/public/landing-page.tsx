import { useEffect, useRef } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import { Button } from "@/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { LandingHtmlRenderer } from "../workspace/growth/_components/landing-html-renderer.tsx";
import { LandingPageRenderer } from "../workspace/growth/_components/landing-page-renderer.tsx";
import type {
  LandingCanvasElement,
  LandingSection,
} from "../workspace/growth/_components/landing-page-types.ts";

export default function PublicLandingPage() {
  const { slug } = useParams<{ slug: string }>();
  const page = useQuery(
    api.landing_pages.getPublicLandingPageBySlug,
    slug ? { slug } : "skip",
  );
  const recordView = useMutation(api.landing_pages.recordLandingPageView);
  const trackedRef = useRef(false);

  useEffect(() => {
    if (!page || !slug) return;
    const resolvedTitle = page.seoTitle?.trim() || page.title;
    document.title = resolvedTitle;

    const upsertMeta = (attr: "name" | "property", key: string, content?: string | null) => {
      const existing = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!content) {
        if (existing && existing.dataset.omniLpMeta === "1") existing.remove();
        return;
      }
      const el = existing ?? document.createElement("meta");
      el.setAttribute(attr, key);
      el.setAttribute("content", content);
      el.dataset.omniLpMeta = "1";
      if (!existing) document.head.appendChild(el);
    };

    upsertMeta("name", "description", page.seoDescription);
    upsertMeta("property", "og:title", resolvedTitle);
    upsertMeta("property", "og:description", page.seoDescription);
    upsertMeta("property", "og:image", page.ogImageUrl);

    if (page.faviconUrl) {
      let iconEl = document.head.querySelector<HTMLLinkElement>('link[rel="icon"][data-omni-lp-icon="1"]');
      if (!iconEl) {
        iconEl = document.createElement("link");
        iconEl.rel = "icon";
        iconEl.dataset.omniLpIcon = "1";
        document.head.appendChild(iconEl);
      }
      iconEl.href = page.faviconUrl;
    }

    if (!trackedRef.current) {
      trackedRef.current = true;
      void recordView({ slug }).catch(() => {});
    }
  }, [page, slug, recordView]);

  if (page === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] text-white">
        <Spinner className="size-7 text-white/80" />
      </div>
    );
  }

  if (!page) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto mb-2 flex size-10 items-center justify-center rounded-full bg-muted">
              <AlertCircle className="size-5 text-muted-foreground" />
            </div>
            <CardTitle className="text-base">Landing Page Not Available</CardTitle>
            <CardDescription className="text-xs">
              This page may still be in draft mode or its URL has changed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" variant="outline">
              <Link to="/">Return Home</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (page.renderMode === "html" && page.htmlContent) {
    return (
      <main className="min-h-screen w-full bg-[#09090b]">
        <LandingHtmlRenderer
          page={{
            title: page.title,
            slug: page.slug,
            accentColor: page.accentColor,
            htmlContent: page.htmlContent,
            cssContent: page.cssContent,
            googleFonts: page.googleFonts,
            floatingOverlays: (page.floatingOverlays ?? []) as LandingCanvasElement[],
            floatingChatbotSlug: page.floatingChatbotSlug,
            floatingWhatsappSlug: page.floatingWhatsappSlug,
          }}
          isPublic
        />
      </main>
    );
  }

  return (
    <main className="min-h-screen w-full bg-[#09090b]">
      <LandingPageRenderer
        page={{
          title: page.title,
          slug: page.slug,
          showNavigation: page.showNavigation,
          resizeInMobile: page.resizeInMobile,
          accentColor: page.accentColor,
          floatingChatbotSlug: page.floatingChatbotSlug,
          floatingWhatsappSlug: page.floatingWhatsappSlug,
          sections: page.sections as LandingSection[],
        }}
        isPublic
      />
    </main>
  );
}
