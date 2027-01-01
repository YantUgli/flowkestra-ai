import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  Send,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { WhatsAppLogoSvg } from "@/components/rotator-widget-card.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";
import { getInitials } from "./crm-shared-helpers.ts";

function formatDisplayPhone(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, "");
  if (!digits) return "Add WhatsApp number";
  if (digits.length <= 4) return `+${digits}`;
  if (digits.startsWith("62")) {
    return `+62 ${digits.slice(2, 5)}-${digits.slice(5, 9)}${digits.length > 9 ? `-${digits.slice(9)}` : ""}`;
  }
  return `+${digits.slice(0, 2)} ${digits.slice(2, 6)}${digits.length > 6 ? `-${digits.slice(6)}` : ""}`;
}

export function WaQrCodeCard({
  url,
  slug,
  isSaved = true,
  isDirty = false,
  compact = false,
  htmlSnippet,
  onCopyLink,
  onCopyHtml,
}: {
  url: string;
  slug: string;
  isSaved?: boolean;
  isDirty?: boolean;
  compact?: boolean;
  htmlSnippet?: string;
  onCopyLink?: () => void;
  onCopyHtml?: () => void;
}) {
  const [qrPngUrl, setQrPngUrl] = useState<string>("");
  const [showHtmlSnippet, setShowHtmlSnippet] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!url) return;
    void QRCode.toDataURL(url, {
      width: 1024,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: "#111827",
        light: "#ffffff",
      },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrPngUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrPngUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  const safeFileBase = (slug || "whatsapp-link").replace(/[^a-z0-9-_]+/gi, "-");

  const handleDownloadPng = () => {
    if (!qrPngUrl) {
      toast.error("QR code is still generating.");
      return;
    }
    const anchor = document.createElement("a");
    anchor.href = qrPngUrl;
    anchor.download = `${safeFileBase}-qr.png`;
    anchor.click();
    toast.success("Downloaded high-res PNG QR code");
  };

  const handleDownloadSvg = async () => {
    try {
      const svgText = await QRCode.toString(url, {
        type: "svg",
        margin: 1,
        errorCorrectionLevel: "M",
        color: {
          dark: "#111827",
          light: "#ffffff",
        },
      });
      const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = `${safeFileBase}-qr.svg`;
      anchor.click();
      URL.revokeObjectURL(blobUrl);
      toast.success("Downloaded print-ready SVG QR code");
    } catch {
      toast.error("Could not export SVG QR code");
    }
  };

  return (
    <div className="min-w-0 max-w-full space-y-3 rounded-xl border border-border/70 bg-card/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <QrCode className="size-3.5 shrink-0 text-primary" />
          <p className="truncate text-xs font-semibold text-foreground">
            Share Link &amp; QR Code
          </p>
        </div>
        {!compact &&
          (isSaved && !isDirty ? (
            <Badge
              variant="outline"
              className="border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
            >
              Live &amp; Ready
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
            >
              {isSaved ? "Unsaved changes" : "Save to activate"}
            </Badge>
          ))}
      </div>

      {/* Full Readable Share URL + Actions Stacked Cleanly (zero clipping) */}
      <div className="space-y-2">
        <div
          aria-label="Shareable WhatsApp URL"
          className="w-full min-w-0 rounded-lg border border-border/70 bg-muted/40 px-2.5 py-2 font-mono text-[11px] leading-relaxed text-foreground select-all [overflow-wrap:anywhere]"
        >
          {url}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 min-w-0 flex-1 cursor-pointer gap-1.5 rounded-lg border-border/80 bg-card/60 px-2.5 text-xs font-medium text-foreground hover:bg-accent"
            onClick={onCopyLink}
          >
            <Copy className="size-3 shrink-0" />
            <span>Copy Link</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            asChild={isSaved}
            disabled={!isSaved}
            className="h-7 shrink-0 gap-1.5 rounded-lg border-border/80 bg-card/60 px-2.5 text-xs font-medium text-foreground hover:bg-accent"
            title={isSaved ? "Test link in new tab" : "Save first to test link"}
            aria-label="Test WhatsApp link"
          >
            {isSaved ? (
              <a href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3 shrink-0" />
                <span>Open</span>
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5 opacity-45">
                <ExternalLink className="size-3 shrink-0" />
                <span>Open</span>
              </span>
            )}
          </Button>
        </div>
      </div>

      {/* Real-Time QR Code Preview + Vector/Raster Exports */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border/60 bg-muted/20 p-2.5">
        <div className="flex size-[92px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1.5 shadow-xs">
          {qrPngUrl ? (
            <img
              src={qrPngUrl}
              alt={`QR code for /wa/${slug}`}
              className="size-full object-contain"
            />
          ) : (
            <QrCode className="size-8 text-slate-400" />
          )}
        </div>

        <div className="min-w-[120px] flex-1 space-y-1.5">
          <p className="text-[11px] font-medium text-foreground">
            Ready for flyers, menus &amp; packaging
          </p>
          <p className="text-[10px] leading-snug text-muted-foreground">
            Scanning opens WhatsApp with your pre-filled message.
          </p>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 cursor-pointer gap-1 rounded-md border-border/80 bg-card/60 px-2 text-[10px] hover:bg-accent"
              onClick={handleDownloadPng}
            >
              <Download className="size-3" />
              <span>PNG</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 cursor-pointer gap-1 rounded-md border-border/80 bg-card/60 px-2 text-[10px] hover:bg-accent"
              onClick={() => void handleDownloadSvg()}
            >
              <Download className="size-3" />
              <span>SVG</span>
            </Button>
          </div>
        </div>
      </div>

      {htmlSnippet && onCopyHtml && (
        <div className="border-t border-border/60 pt-2">
          <button
            type="button"
            onClick={() => setShowHtmlSnippet((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between text-[11px] font-medium text-muted-foreground hover:text-foreground"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Code2 className="size-3 shrink-0 text-primary" />
              <span className="truncate">
                Website HTML button link (optional)
              </span>
            </span>
            {showHtmlSnippet ? (
              <ChevronDown className="size-3.5 shrink-0" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0" />
            )}
          </button>
          {showHtmlSnippet && (
            <div className="mt-2 space-y-1.5">
              <pre className="w-full max-w-full overflow-x-auto rounded-md border border-border/60 bg-muted/40 p-2 font-mono text-[10px] leading-relaxed">
                {htmlSnippet}
              </pre>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6 w-full cursor-pointer gap-1 rounded-md border-border/80 bg-card/60 text-[10px] hover:bg-accent"
                onClick={onCopyHtml}
              >
                <Copy className="size-3" />
                <span>Copy HTML Link</span>
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function WaLinkPreviewPane({
  title,
  phoneDigits,
  messagePreview,
  slug,
  publicUrl,
  htmlSnippet,
  avatarUrl,
  isSaved,
  isDirty,
  onCopyLink,
  onCopyHtml,
}: {
  title: string;
  phoneDigits: string;
  messagePreview: string;
  slug: string;
  publicUrl: string;
  htmlSnippet: string;
  avatarUrl?: string | null;
  isSaved: boolean;
  isDirty: boolean;
  onCopyLink: () => void;
  onCopyHtml: () => void;
}) {
  const displayName = title.trim() || "Your Business";
  const displayPhone = formatDisplayPhone(phoneDigits);
  const displayMessage =
    messagePreview.trim() || "Hi! I'd like to ask about your products.";

  return (
    <div className="min-w-0 max-w-full space-y-4">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <Smartphone className="size-3.5 text-emerald-500" />
          Customer Phone Preview
        </span>
        <span className="text-[10px] text-muted-foreground">Live as you type</span>
      </div>

      {/* Compact Realistic WhatsApp Mobile Chat Mockup */}
      <div className="mx-auto w-full max-w-[276px] overflow-hidden rounded-[26px] border-[3px] border-zinc-800/85 bg-[#ECE5DD] text-slate-900 shadow-lg dark:border-zinc-700">
        {/* Status Bar */}
        <div className="flex items-center justify-between bg-[#075E54] px-4 pt-2 pb-1 text-[10px] font-semibold text-white/90">
          <span>9:41</span>
          <div className="flex items-center gap-1">
            <span className="inline-block h-1.5 w-2.5 rounded-xs bg-white/85" />
            <span className="inline-block size-1.5 rounded-full bg-white/85" />
          </div>
        </div>

        {/* WhatsApp Top Bar */}
        <div className="flex items-center gap-2.5 bg-[#075E54] px-3 py-2 text-white shadow-xs">
          <div className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-500 text-xs font-bold text-white ring-1 ring-white/30">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="size-full object-cover"
              />
            ) : (
              <span>{getInitials(displayName, "WA")}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <p className="truncate text-xs font-semibold leading-tight">
                {displayName}
              </p>
              <WhatsAppLogoSvg className="size-3 shrink-0 text-emerald-300" />
            </div>
            <p className="truncate text-[10px] text-emerald-100/90">
              {displayPhone}
            </p>
          </div>
        </div>

        {/* WhatsApp Chat Wallpaper Area */}
        <div
          className="flex min-h-[152px] flex-col justify-between p-3"
          style={{
            backgroundColor: "#EFEAE2",
            backgroundImage:
              "radial-gradient(rgba(0,0,0,0.045) 1px, transparent 0)",
            backgroundSize: "12px 12px",
          }}
        >
          <div className="mx-auto max-w-full rounded-lg bg-[#FFF5C4]/95 px-2.5 py-1 text-center text-[10px] leading-snug text-slate-700 shadow-2xs [overflow-wrap:anywhere]">
            Customer taps{" "}
            <span className="font-mono font-semibold [overflow-wrap:anywhere]">
              /wa/{slug}
            </span>{" "}
            and sees this message ready to send
          </div>

          <div
            className={cn(
              "ml-auto max-w-[88%] rounded-xl rounded-tr-xs bg-[#D9FDD3] px-3 py-2 text-xs text-slate-900 shadow-xs",
            )}
          >
            <p className="whitespace-pre-wrap break-words leading-snug">
              {displayMessage}
            </p>
            <p className="mt-1 text-right text-[9px] text-slate-500">
              Preview draft
            </p>
          </div>
        </div>

        {/* Authentic Bottom WhatsApp Composer Bar */}
        <div className="flex items-center gap-1.5 bg-[#F0F2F5] px-2.5 py-2">
          <div className="min-w-0 flex-1 rounded-full bg-white px-3 py-1.5 shadow-2xs">
            <p className="truncate text-[11px] text-slate-700">
              {displayMessage}
            </p>
          </div>
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-white shadow-xs">
            <Send className="size-3.5 -translate-x-px translate-y-px" />
          </div>
        </div>
      </div>

      {/* Share URL & Real-Time QR Card */}
      <WaQrCodeCard
        url={publicUrl}
        slug={slug}
        isSaved={isSaved}
        isDirty={isDirty}
        htmlSnippet={htmlSnippet}
        onCopyLink={onCopyLink}
        onCopyHtml={onCopyHtml}
      />
    </div>
  );
}
