import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

const HOST_STORAGE_KEY = "omni.facilitator.hostOrigin";
const FALLBACK_LIVE_ORIGIN = "https://flowkestra-ai.vercel.app";

function isLocalhostOrigin(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "[::1]"
    );
  } catch {
    return false;
  }
}

function resolveDevLanOrigin(): string {
  return "";
}

function resolveInitialHostOrigin(): {
  origin: string;
  mode: "local_wifi" | "live_fallback" | "current";
} {
  const devLan = resolveDevLanOrigin();
  try {
    const saved = localStorage.getItem(HOST_STORAGE_KEY)?.trim();
    if (saved && /^https?:\/\//i.test(saved)) {
      return {
        origin: saved.replace(/\/+$/, ""),
        mode: "current",
      };
    }
  } catch {
    // Ignore storage read errors in restricted contexts.
  }
  const envOrigin = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim();
  if (typeof window !== "undefined" && window.location.protocol.startsWith("http")) {
    if (!isLocalhostOrigin(window.location.origin)) {
      return {
        origin: window.location.origin.replace(/\/+$/, ""),
        mode: "current",
      };
    }
    if (devLan) {
      return {
        origin: devLan,
        mode: "local_wifi",
      };
    }
    if (envOrigin && /^https?:\/\//i.test(envOrigin) && !isLocalhostOrigin(envOrigin)) {
      return {
        origin: envOrigin.replace(/\/+$/, ""),
        mode: "live_fallback",
      };
    }
    return {
      origin: FALLBACK_LIVE_ORIGIN,
      mode: "live_fallback",
    };
  }
  if (envOrigin && /^https?:\/\//i.test(envOrigin)) {
    return {
      origin: envOrigin.replace(/\/+$/, ""),
      mode: "current",
    };
  }
  return { origin: FALLBACK_LIVE_ORIGIN, mode: "current" };
}

type FacilitatorQrButtonProps = {
  roomId: Id<"rooms">;
  threadId?: Id<"projectThreads">;
  className?: string;
  bare?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
};

export default function FacilitatorQrButton({
  roomId,
  threadId,
  className,
  bare = false,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: FacilitatorQrButtonProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen ?? internalOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) {
        setInternalOpen(next);
      }
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );
  const [qrResult, setQrResult] = useState<{ url: string; dataUrl: string } | null>(null);
  const ensuringRef = useRef(false);
  const [copied, setCopied] = useState(false);
  const initialHost = useMemo(() => resolveInitialHostOrigin(), []);
  const [hostOrigin, setHostOrigin] = useState(initialHost.origin);
  const [showHostEditor, setShowHostEditor] = useState(false);

  const linkState = useQuery(api.facilitator.getDesktopLinkState, { roomId });
  const ensureLink = useMutation(api.facilitator.ensureFacilitatorLink);
  const rotateLink = useMutation(api.facilitator.rotateFacilitatorLink);

  const token = linkState?.token ?? null;

  useEffect(() => {
    if (!isOpen || token || ensuringRef.current) return;
    ensuringRef.current = true;
    void ensureLink({ roomId })
      .catch((err) => {
        toast.error(getErrorMessage(err, "Could not prepare QR link"));
      })
      .finally(() => {
        ensuringRef.current = false;
      });
  }, [isOpen, token, ensureLink, roomId]);

  const handleOpen = () => {
    setOpen(true);
  };

  const normalizedOrigin = useMemo(() => {
    const trimmed = hostOrigin.trim().replace(/\/+$/, "");
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return initialHost.origin;
  }, [hostOrigin, initialHost.origin]);

  const phoneUrl = useMemo(() => {
    if (!token) return "";
    const qs = threadId ? `?t=${encodeURIComponent(threadId)}` : "";
    return `${normalizedOrigin}/facilitate/${encodeURIComponent(token)}${qs}`;
  }, [normalizedOrigin, threadId, token]);

  const localTabUrl = useMemo(() => {
    if (!token) return "";
    const qs = threadId ? `?t=${encodeURIComponent(threadId)}` : "";
    const origin =
      typeof window !== "undefined" && window.location.protocol.startsWith("http")
        ? window.location.origin.replace(/\/+$/, "")
        : normalizedOrigin;
    return `${origin}/facilitate/${encodeURIComponent(token)}${qs}`;
  }, [normalizedOrigin, threadId, token]);

  useEffect(() => {
    if (!isOpen || !phoneUrl) return;
    let cancelled = false;
    void QRCode.toDataURL(phoneUrl, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrResult({ url: phoneUrl, dataUrl });
      })
      .catch(() => {
        if (!cancelled) setQrResult(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, phoneUrl]);

  const qrDataUrl =
    isOpen && phoneUrl && qrResult?.url === phoneUrl ? qrResult.dataUrl : null;

  const handleCopy = async () => {
    if (!phoneUrl) return;
    try {
      await navigator.clipboard.writeText(phoneUrl);
      setCopied(true);
      toast.success("Copied private facilitator link");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy link");
    }
  };

  const handleRotate = async () => {
    try {
      await rotateLink({ roomId });
      toast.success("QR link refreshed — any previous phone link is now locked.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not refresh QR link"));
    }
  };

  const handleSaveHostOrigin = (nextValue: string) => {
    setHostOrigin(nextValue);
    try {
      const cleaned = nextValue.trim().replace(/\/+$/, "");
      if (cleaned && /^https?:\/\//i.test(cleaned)) {
        localStorage.setItem(HOST_STORAGE_KEY, cleaned);
      } else {
        localStorage.removeItem(HOST_STORAGE_KEY);
      }
    } catch {
      // Ignore storage write errors.
    }
  };

  return (
    <>
      {!hideTrigger && (
        <Button
          type="button"
          size="icon"
          variant={bare ? "ghost" : "secondary"}
          onClick={handleOpen}
          aria-label="Open Private Facilitator Phone QR Code"
          title={
            linkState?.hasUnread
              ? "Facilitator Phone QR · New private coaching tip available"
              : "Facilitator Phone QR · Scan to open private coach on phone"
          }
          className={cn(
            bare
              ? "relative size-7 shrink-0 cursor-pointer rounded-full border-0 bg-transparent text-primary shadow-none hover:bg-transparent hover:text-primary/80"
              : "relative size-7 shrink-0 cursor-pointer border border-primary/40 bg-primary/10 text-primary hover:bg-primary/15",
            className,
          )}
        >
          <QrCode className="size-3.5" />
          {linkState?.hasUnread && (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-background"
            />
          )}
        </Button>
      )}

      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Smartphone className="size-4 text-primary" />
              <span>Private Facilitator Phone Window</span>
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Scan this QR code with your phone to get private facilitation tips and quietly guide
              the AI without showing anything in the main chat.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center gap-4 pt-1">
            <div className="flex size-56 items-center justify-center rounded-xl border bg-white p-3 shadow-xs">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR code to open Private Facilitator Coach on phone"
                  className="size-full rounded object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-500">
                  <Loader2 className="size-6 animate-spin" />
                  <span className="text-xs">Preparing QR code...</span>
                </div>
              )}
            </div>

            <div className="flex w-full items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 cursor-pointer gap-1.5 text-xs"
                disabled={!phoneUrl}
                onClick={() => void handleCopy()}
              >
                {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                <span>{copied ? "Copied!" : "Copy link"}</span>
              </Button>
              {localTabUrl && (
                <Button asChild type="button" variant="outline" size="sm" className="flex-1 gap-1.5 text-xs">
                  <a href={localTabUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-3.5" />
                    <span>Open tab</span>
                  </a>
                </Button>
              )}
              <ConfirmDeleteButton
                size="sm"
                variant="outline"
                ariaLabel="Refresh QR link"
                title="Refresh QR code link?"
                description="Refreshing creates a brand-new QR code and immediately locks out anyone still holding the previous link."
                confirmLabel="Refresh link"
                className="cursor-pointer gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                disabled={!token}
                onConfirm={handleRotate}
              >
                <RefreshCw className="size-3.5" />
                <span>Refresh</span>
              </ConfirmDeleteButton>
            </div>

            <div className="w-full rounded-lg border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p>
                    Locked to this session while Facilitation Mode is ON. Turning Facilitation Mode
                    OFF immediately pauses phone access.
                  </p>
                  {initialHost.mode === "local_wifi" && (
                    <p className="text-[10px] text-primary">
                      Using your local Wi-Fi link (<strong>{normalizedOrigin}</strong>). Keep your
                      phone on the same Wi-Fi network.{" "}
                      <button
                        type="button"
                        onClick={() => setShowHostEditor((v) => !v)}
                        className="cursor-pointer underline hover:text-foreground"
                      >
                        {showHostEditor ? "Hide host" : "Change host"}
                      </button>
                    </p>
                  )}
                  {initialHost.mode === "live_fallback" && (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400">
                      Phones cannot open <code>localhost</code> links, so the QR uses{" "}
                      <strong>{normalizedOrigin}</strong>.{" "}
                      <button
                        type="button"
                        onClick={() => setShowHostEditor((v) => !v)}
                        className="cursor-pointer underline hover:text-foreground"
                      >
                        {showHostEditor ? "Hide host" : "Change host"}
                      </button>
                    </p>
                  )}
                  {initialHost.mode === "current" && (
                    <button
                      type="button"
                      onClick={() => setShowHostEditor((v) => !v)}
                      className="cursor-pointer text-[10px] underline hover:text-foreground"
                    >
                      {showHostEditor ? "Hide host setting" : "Change host URL"}
                    </button>
                  )}
                </div>
              </div>

              {showHostEditor && (
                <div className="mt-2.5 space-y-1 border-t pt-2">
                  <Label htmlFor="facilitator-host-input" className="text-[10px] font-medium">
                    Phone Link Host (HTTPS or your computer&apos;s Wi-Fi IP)
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id="facilitator-host-input"
                      value={hostOrigin}
                      onChange={(e) => handleSaveHostOrigin(e.target.value)}
                      placeholder="https://flowkestra-ai.vercel.app or http://192.168.1.x:5173"
                      className="h-7 text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 cursor-pointer px-2 text-[10px]"
                      onClick={() => {
                        const defaultOrigin = resolveDevLanOrigin() || FALLBACK_LIVE_ORIGIN;
                        handleSaveHostOrigin(defaultOrigin);
                        try {
                          localStorage.removeItem(HOST_STORAGE_KEY);
                        } catch {
                          // Ignore storage errors.
                        }
                      }}
                    >
                      Reset
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
