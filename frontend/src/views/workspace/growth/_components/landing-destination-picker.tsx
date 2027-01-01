import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  FileText,
  Globe,
  Hash,
  Link2,
  MessageCircle,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import {
  verifyLandingHref,
  type LandingAuditAssetInventory,
} from "@/lib/landing-publish-audit.ts";
import { cn } from "@/lib/utils.ts";

export function LandingDestinationPicker({
  href,
  assets,
  pageSections,
  onSelectHref,
}: {
  href: string;
  assets: LandingAuditAssetInventory;
  pageSections: Array<{ id: string; anchor: string; name: string }>;
  onSelectHref: (nextHref: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [customInput, setCustomInput] = useState(href);

  const anchorSet = useMemo(() => {
    const s = new Set<string>();
    for (const sec of pageSections) {
      if (sec.anchor) s.add(sec.anchor);
      if (sec.id) s.add(sec.id);
    }
    return s;
  }, [pageSections]);

  const check = useMemo(
    () => verifyLandingHref(href, assets, anchorSet),
    [href, assets, anchorSet],
  );

  const applyChoice = (nextHref: string) => {
    setCustomInput(nextHref);
    onSelectHref(nextHref);
    setOpen(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setCustomInput(href);
          setOpen((v) => !v);
        }}
        title={check.verified ? `Verified destination: ${href}` : check.reason}
        className={cn(
          "flex h-7 max-w-[200px] cursor-pointer items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors",
          check.verified
            ? "border-emerald-500/35 bg-emerald-500/8 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
            : "border-amber-500/45 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300",
        )}
      >
        {check.verified ? (
          <CheckCircle2 className="size-3 shrink-0" />
        ) : (
          <AlertTriangle className="size-3 shrink-0" />
        )}
        <span className="truncate">
          {check.verified ? check.label : "Fix Button Link"}
        </span>
      </button>

      {open && (
        <div className="absolute top-9 left-0 z-50 w-72 space-y-2.5 rounded-xl border bg-popover p-3 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Link2 className="size-3.5 text-primary" />
              Where This Button Goes
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>

          {!check.verified && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
              {check.reason}
            </p>
          )}

          <div className="max-h-60 space-y-2.5 overflow-y-auto pr-0.5 text-xs">
            {/* WhatsApp Links */}
            {assets.whatsappLinks.length > 0 && (
              <div className="space-y-1">
                <p className="px-1 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                  WhatsApp Links
                </p>
                {assets.whatsappLinks.map((w) => {
                  const target = `/wa/${w.slug}`;
                  const active = href === target;
                  return (
                    <button
                      key={w._id}
                      type="button"
                      onClick={() => applyChoice(target)}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted",
                        active && "bg-primary/10 font-semibold text-primary",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <MessageCircle className="size-3.5 shrink-0 text-emerald-500" />
                        <span className="truncate">{w.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        /wa/{w.slug}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Lead Forms */}
            {assets.forms.length > 0 && (
              <div className="space-y-1">
                <p className="px-1 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                  Lead Forms
                </p>
                {assets.forms.map((f) => {
                  const target = `/f/${f.slug}`;
                  const active = href === target;
                  return (
                    <button
                      key={f._id}
                      type="button"
                      onClick={() => applyChoice(target)}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted",
                        active && "bg-primary/10 font-semibold text-primary",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <FileText className="size-3.5 shrink-0 text-blue-500" />
                        <span className="truncate">{f.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        /f/{f.slug}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Booking Calendars */}
            {assets.bookingPages.length > 0 && (
              <div className="space-y-1">
                <p className="px-1 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                  Booking Calendars
                </p>
                {assets.bookingPages.map((b) => {
                  const target = `/book/${b.slug}`;
                  const active = href === target;
                  return (
                    <button
                      key={b._id}
                      type="button"
                      onClick={() => applyChoice(target)}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted",
                        active && "bg-primary/10 font-semibold text-primary",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Calendar className="size-3.5 shrink-0 text-violet-500" />
                        <span className="truncate">{b.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        /book/{b.slug}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Scroll Targets on Page */}
            {pageSections.length > 0 && (
              <div className="space-y-1">
                <p className="px-1 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                  Jump to Section on Page
                </p>
                {pageSections.map((sec) => {
                  const target = `#${sec.anchor}`;
                  const active = href === target;
                  return (
                    <button
                      key={sec.anchor}
                      type="button"
                      onClick={() => applyChoice(target)}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted",
                        active && "bg-primary/10 font-semibold text-primary",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Hash className="size-3 shrink-0 text-muted-foreground" />
                        <span className="truncate">{sec.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        #{sec.anchor}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Custom URL */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (customInput.trim()) applyChoice(customInput.trim());
            }}
            className="flex items-center gap-1.5 border-t pt-2"
          >
            <Globe className="size-3.5 shrink-0 text-muted-foreground" />
            <Input
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="https://... or #section"
              className="h-7 flex-1 text-[11px]"
            />
            <Button type="submit" size="sm" className="h-7 cursor-pointer px-2 text-[11px]">
              Apply
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
