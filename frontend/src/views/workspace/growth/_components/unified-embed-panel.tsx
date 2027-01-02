import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Check, Code2, Copy, ExternalLink, Info } from "lucide-react";
import { toast } from "sonner";

type UnifiedEmbedPanelProps =
  | {
      mode: "form";
      slug: string;
      isSaved: boolean;
      isDirty: boolean;
      embedMode: "form_only" | "full_page";
      autoResize: boolean;
      onEmbedModeChange: (next: "form_only" | "full_page") => void;
      onAutoResizeChange: (next: boolean) => void;
    }
  | {
      mode: "rotator";
      slug: string;
      isSaved: boolean;
      isDirty: boolean;
      embedStyle: "floating_bubble" | "inline_card";
      autoResize: boolean;
      onEmbedStyleChange: (next: "floating_bubble" | "inline_card") => void;
      onAutoResizeChange: (next: boolean) => void;
    };

export function UnifiedEmbedPanel(props: UnifiedEmbedPanelProps) {
  const [copiedWhich, setCopiedWhich] = useState<"url" | "code" | null>(null);
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://flowkestra-ai.vercel.app";

  const directUrl =
    props.mode === "form"
      ? `${origin}/f/${props.slug || "lead-form"}`
      : `${origin}/wa/${props.slug || "sales-team"}`;

  const embedSnippet = useMemo(() => {
    const safeSlug = props.slug || (props.mode === "form" ? "lead-form" : "sales-team");
    if (props.mode === "form") {
      const iframeId = `omni-form-${safeSlug}`;
      const viewParam = props.embedMode === "form_only" ? "&view=form" : "&view=full";
      const src = `${origin}/f/${safeSlug}?embed=1${viewParam}`;
      if (!props.autoResize) {
        return `<iframe\n  id="${iframeId}"\n  src="${src}"\n  style="width:100%;height:560px;border:0;"\n  loading="lazy"\n></iframe>`;
      }
      return `<iframe\n  id="${iframeId}"\n  src="${src}"\n  style="width:100%;border:0;min-height:420px;"\n  loading="lazy"\n></iframe>\n<script>\n  (function () {\n    var frame = document.getElementById("${iframeId}");\n    if (frame && window.location.search) {\n      var srcUrl = new URL(frame.src);\n      var pageParams = new URLSearchParams(window.location.search);\n      ["utm_source", "utm_medium", "utm_campaign", "fbclid", "gclid"].forEach(function (k) {\n        var val = pageParams.get(k);\n        if (val) srcUrl.searchParams.set(k, val);\n      });\n      frame.src = srcUrl.toString();\n    }\n    window.addEventListener("message", function (e) {\n      if (!e.data || e.data.type !== "omni-form-resize" || e.data.slug !== "${safeSlug}") return;\n      var f = document.getElementById("${iframeId}");\n      if (f && e.data.height) f.style.height = e.data.height + "px";\n    });\n  })();\n</script>`;
    }

    if (props.embedStyle === "floating_bubble") {
      const iframeId = `omni-wa-widget-${safeSlug}`;
      const src = `${origin}/wa/${safeSlug}?embed=1&view=bubble`;
      return `<iframe\n  id="${iframeId}"\n  src="${src}"\n  style="position:fixed;right:20px;bottom:20px;width:360px;height:520px;border:0;z-index:999999;background:transparent;pointer-events:auto;"\n  allow="clipboard-write"\n></iframe>`;
    }

    const iframeId = `omni-wa-inline-${safeSlug}`;
    const src = `${origin}/wa/${safeSlug}?embed=1&view=inline`;
    if (!props.autoResize) {
      return `<iframe\n  id="${iframeId}"\n  src="${src}"\n  style="width:100%;max-width:420px;height:360px;border:0;background:transparent;"\n  allow="clipboard-write"\n></iframe>`;
    }
    return `<iframe\n  id="${iframeId}"\n  src="${src}"\n  style="width:100%;max-width:420px;height:320px;border:0;background:transparent;"\n  allow="clipboard-write"\n></iframe>\n<script>\n  (function () {\n    var el = document.getElementById("${iframeId}");\n    if (el && window.location.search) {\n      var p = new URLSearchParams(window.location.search);\n      var u = new URL(el.src);\n      ["utm_source", "utm_medium", "utm_campaign", "fbclid", "gclid"].forEach(function (k) {\n        var v = p.get(k);\n        if (v) u.searchParams.set(k, v);\n      });\n      el.src = u.toString();\n    }\n    window.addEventListener("message", function (e) {\n      if (!e.data || e.data.type !== "omni-rotator-resize" || e.data.slug !== "${safeSlug}") return;\n      var f = document.getElementById("${iframeId}");\n      if (f && e.data.height) f.style.height = e.data.height + "px";\n    });\n  })();\n</script>`;
  }, [origin, props]);

  const copyText = async (text: string, which: "url" | "code", label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWhich(which);
      toast.success(label);
      window.setTimeout(() => setCopiedWhich(null), 1800);
    } catch {
      toast.error("Failed to copy to clipboard");
    }
  };

  return (
    <div className="space-y-4">
      {(!props.isSaved || props.isDirty) && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>
            {props.isSaved
              ? "You have unsaved edits. Save changes so your live URL and embed code stay up to date."
              : "Save this item first so the public URL goes live."}
          </span>
        </div>
      )}

      {/* Direct Link */}
      <div className="min-w-0 space-y-2 rounded-lg border bg-card p-4">
        <Label className="text-xs font-semibold">Direct Public Link</Label>
        <div
          aria-label="Direct public URL"
          className="w-full min-w-0 rounded-lg border border-border/70 bg-muted/40 px-2.5 py-2 font-mono text-[11px] leading-relaxed text-foreground select-all [overflow-wrap:anywhere]"
        >
          {directUrl}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 min-w-0 flex-1 cursor-pointer gap-1.5 rounded-lg text-xs"
            onClick={() => void copyText(directUrl, "url", "Direct link copied")}
          >
            {copiedWhich === "url" ? (
              <Check className="size-3.5 text-emerald-500" />
            ) : (
              <Copy className="size-3.5" />
            )}
            <span>Copy Link</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            asChild
            className="h-7 shrink-0 gap-1.5 rounded-lg px-2.5 text-xs"
            title="Open live page"
            aria-label="Open live page"
          >
            <a href={directUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3.5" />
              <span>Open</span>
            </a>
          </Button>
        </div>
      </div>

      {/* Embed Mode Selector */}
      <div className="space-y-3 rounded-lg border bg-card p-4">
        <div>
          <h4 className="text-sm font-semibold">Website Embed Settings</h4>
          <p className="text-xs text-muted-foreground">
            Choose how it embeds inside WordPress, Webflow, Landing Pages, or Custom Sites.
          </p>
        </div>

        {props.mode === "form" ? (
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {
                  key: "form_only" as const,
                  title: "Form only",
                  desc: "Clean card with no page background",
                },
                {
                  key: "full_page" as const,
                  title: "Full page",
                  desc: "Full landing wrapper & framing",
                },
              ]
            ).map((opt) => {
              const active = props.embedMode === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => props.onEmbedModeChange(opt.key)}
                  className={`cursor-pointer rounded-lg border p-2.5 text-left transition ${
                    active
                      ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                      : "bg-background hover:bg-muted/40"
                  }`}
                >
                  <p className="text-xs font-semibold">{opt.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {
                  key: "floating_bubble" as const,
                  title: "Floating Bubble",
                  desc: "Fixed bottom-right WhatsApp bubble",
                },
                {
                  key: "inline_card" as const,
                  title: "Inline Card",
                  desc: "Embedded inside any page section",
                },
              ]
            ).map((opt) => {
              const active = props.embedStyle === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => props.onEmbedStyleChange(opt.key)}
                  className={`cursor-pointer rounded-lg border p-2.5 text-left transition ${
                    active
                      ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                      : "bg-background hover:bg-muted/40"
                  }`}
                >
                  <p className="text-xs font-semibold">{opt.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/20 px-3 py-2">
          <div>
            <Label htmlFor="embed-auto-resize" className="cursor-pointer text-xs font-medium">
              Iframe height adjusts automatically
            </Label>
            <p className="text-[11px] text-muted-foreground">
              Eliminates inner scrollbars &amp; forwards UTM/fbclid params automatically.
            </p>
          </div>
          <Switch
            id="embed-auto-resize"
            checked={props.autoResize}
            onCheckedChange={props.onAutoResizeChange}
          />
        </div>
      </div>

      {/* Embed Code */}
      <div className="space-y-2 rounded-lg border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Code2 className="size-3.5 text-primary" />
            <span>HTML Embed Snippet</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-7 cursor-pointer gap-1 text-xs"
            onClick={() => void copyText(embedSnippet, "code", "Embed snippet copied")}
          >
            {copiedWhich === "code" ? (
              <Check className="size-3 text-emerald-500" />
            ) : (
              <Copy className="size-3" />
            )}
            <span>Copy Snippet</span>
          </Button>
        </div>
        <pre className="max-h-56 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-all">
          {embedSnippet}
        </pre>
      </div>
    </div>
  );
}
