import { useState } from "react";
import { useQuery } from "convex/react";
import { AlertTriangle, Check, Copy, Link2, Printer, Send, Zap } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  FUNNEL_ASSET_TOOL_META,
  FUNNEL_STAGE_LABELS,
  type FunnelAssetKind,
  type FunnelStageId,
} from "@/convex/lib/campaign_funnel.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";

export function LinkExistingAssetDialog({
  open,
  onOpenChange,
  workspaceId,
  cardTitle,
  assetKind,
  onSelectMode,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
  cardTitle: string;
  assetKind: FunnelAssetKind;
  onSelectMode: (assetId: string, mode: "live_shared" | "copy_draft") => Promise<void>;
}) {
  const assets = useQuery(
    api.campaign_funnels.listLinkableAssets,
    open ? { workspaceId, assetKind } : "skip",
  );
  const [selectedAssetId, setSelectedAssetId] = useState<string>("");
  const [submitting, setSubmitting] = useState<"live_shared" | "copy_draft" | null>(null);

  const effectiveAssetId =
    selectedAssetId && assets?.some((a) => a.id === selectedAssetId)
      ? selectedAssetId
      : assets?.[0]?.id ?? "";

  const handleApply = async (mode: "live_shared" | "copy_draft") => {
    if (!effectiveAssetId || submitting) return;
    setSubmitting(mode);
    try {
      await onSelectMode(effectiveAssetId, mode);
      onOpenChange(false);
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Link2 className="size-4 text-primary" />
            <span>Link existing asset</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Reuse an asset inside <strong className="text-foreground">{cardTitle}</strong>. Choose whether to share it live with separate tracking or clone a safe Draft copy.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {assets === undefined ? (
            <div className="flex items-center justify-center py-6 text-xs text-muted-foreground">
              <Spinner className="mr-2 size-4" />
              <span>Loading assets...</span>
            </div>
          ) : assets.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-muted/20 p-4 text-center text-xs text-muted-foreground">
              No {FUNNEL_ASSET_TOOL_META[assetKind].toolLabel} found yet. Click the Edit icon on this card to create your first one!
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label className="text-xs">Pick {FUNNEL_ASSET_TOOL_META[assetKind].toolLabel} item</Label>
                <Select value={effectiveAssetId} onValueChange={setSelectedAssetId}>
                  <SelectTrigger className="w-full min-w-0 text-xs">
                    <SelectValue placeholder="Choose an item..." />
                  </SelectTrigger>
                  <SelectContent>
                    {assets.map((item) => (
                      <SelectItem key={item.id} value={item.id} className="text-xs">
                        <span className="flex items-center gap-2">
                          <span>{item.title}</span>
                          <span className="text-muted-foreground">
                            ({item.isLive ? "Live" : item.status})
                          </span>
                          {item.usedInCampaignCount > 0 && (
                            <span className="text-muted-foreground">
                              · {item.usedInCampaignCount} camp.
                            </span>
                          )}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {(() => {
                const preferReuseLive =
                  assetKind === "lead_form" ||
                  assetKind === "rotator_link" ||
                  assetKind === "chatbot";
                const reuseLiveOption = {
                  mode: "live_shared" as const,
                  title: "Reuse Live",
                  badge: preferReuseLive ? "Recommended · Shared" : "Shared",
                  busyLabel: "Linking...",
                  recommended: preferReuseLive,
                  description:
                    "Shares the exact live asset with a separate campaign tracking tag so stats stay separated. Shows a safety badge across campaigns.",
                };
                const copyDraftOption = {
                  mode: "copy_draft" as const,
                  title: preferReuseLive
                    ? "Make a Copy"
                    : "Make a Copy for This Campaign",
                  badge: !preferReuseLive ? "Recommended · Safe Draft" : "Safe Draft",
                  busyLabel: "Copying...",
                  recommended: !preferReuseLive,
                  description:
                    "Clones into a fresh Draft tagged to this campaign so you can change copy or offers without touching any live campaign.",
                };
                const orderedOptions = preferReuseLive
                  ? [reuseLiveOption, copyDraftOption]
                  : [copyDraftOption, reuseLiveOption];

                return (
                  <div className="space-y-2">
                    {orderedOptions.map((opt) => (
                      <button
                        key={opt.mode}
                        type="button"
                        disabled={!effectiveAssetId || submitting !== null}
                        onClick={() => void handleApply(opt.mode)}
                        className={cn(
                          "w-full cursor-pointer rounded-xl border p-3 text-left transition-colors disabled:opacity-60",
                          opt.recommended
                            ? "border-primary/40 bg-primary/5 hover:border-primary/60"
                            : "bg-background hover:border-primary/40",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">{opt.title}</span>
                          <Badge
                            variant={opt.recommended ? "secondary" : "outline"}
                            className="text-[10px]"
                          >
                            {submitting === opt.mode ? opt.busyLabel : opt.badge}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {opt.description}
                        </p>
                      </button>
                    ))}
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function SendFunnelBriefDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  briefText,
  defaultOwner,
  canEdit,
  onMarkSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle: string;
  briefText: string;
  defaultOwner: string;
  canEdit: boolean;
  onMarkSent: (owner: string) => Promise<void>;
}) {
  const [owner, setOwner] = useState(defaultOwner);
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(briefText);
      setCopied(true);
      toast.success("Brief copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy automatically — please select and copy");
    }
  };

  const handlePrint = () => {
    const win = window.open("", "_blank", "width=780,height=900");
    if (!win) {
      toast.error("Pop-up blocked — allow pop-ups to print or save as PDF");
      return;
    }
    const safe = briefText
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    win.document.write(
      `<!doctype html><html><head><title>${title}</title><style>body{font-family:system-ui,sans-serif;padding:36px;color:#111;line-height:1.55;max-width:720px;margin:0 auto}pre{white-space:pre-wrap;font-family:inherit;font-size:13px}h1{font-size:18px;margin-bottom:4px}.sub{color:#666;font-size:12px;margin-bottom:20px}</style></head><body><h1>${title}</h1><div class="sub">${subtitle}</div><pre>${safe}</pre></body></html>`,
    );
    win.document.close();
    win.focus();
    win.print();
  };

  const handleSend = async () => {
    setSending(true);
    try {
      await onMarkSent(owner.trim() || defaultOwner || "Agency");
      onOpenChange(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Send className="size-4 text-primary" />
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="text-xs">{subtitle}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="send-brief-owner" className="text-xs">
              Recipient / Agency
            </Label>
            <Input
              id="send-brief-owner"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              disabled={!canEdit}
              placeholder="e.g. Studio Ruang (Agency)"
              className="text-xs"
            />
          </div>

          <pre className="max-h-64 overflow-y-auto rounded-xl border bg-muted/20 p-3.5 font-sans text-xs leading-relaxed whitespace-pre-wrap text-foreground">
            {briefText}
          </pre>
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 sm:justify-between">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopy()}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
              <span>{copied ? "Copied" : "Copy Brief"}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePrint}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              <Printer className="size-3.5" />
              <span>PDF / Print</span>
            </Button>
          </div>
          {canEdit && (
            <Button
              type="button"
              size="sm"
              disabled={sending}
              onClick={() => void handleSend()}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              {sending ? <Spinner className="size-3.5" /> : <Send className="size-3.5" />}
              <span>Mark Sent to Agency</span>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AddFunnelCardDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (input: {
    stageId: FunnelStageId;
    title: string;
    assetKind: FunnelAssetKind;
  }) => Promise<void>;
}) {
  const [stageId, setStageId] = useState<FunnelStageId>("attract");
  const [assetKind, setAssetKind] = useState<FunnelAssetKind>("social_post");
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onAdd({ stageId, title: title.trim(), assetKind });
      setTitle("");
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">Add funnel card</DialogTitle>
          <DialogDescription className="text-xs">
            Add another post, page, form, link, broadcast, or ad slot to your funnel.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 py-1">
          <div className="space-y-1.5">
            <Label className="text-xs">Funnel Stage</Label>
            <Select value={stageId} onValueChange={(v) => setStageId(v as FunnelStageId)}>
              <SelectTrigger className="w-full min-w-0 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(FUNNEL_STAGE_LABELS) as FunnelStageId[]).map((k) => (
                  <SelectItem key={k} value={k} className="text-xs">
                    {FUNNEL_STAGE_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Tool / Card Type</Label>
            <Select
              value={assetKind}
              onValueChange={(v) => setAssetKind(v as FunnelAssetKind)}
            >
              <SelectTrigger className="w-full min-w-0 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(FUNNEL_ASSET_TOOL_META) as FunnelAssetKind[]).map((k) => (
                  <SelectItem key={k} value={k} className="text-xs">
                    {FUNNEL_ASSET_TOOL_META[k].toolLabel}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-card-title" className="text-xs">
              Card Title
            </Label>
            <Input
              id="add-card-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Story Reminder Sequence"
              className="text-xs"
              autoFocus
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!title.trim() || saving}
              className="h-8 text-xs"
            >
              {saving && <Spinner className="mr-1.5 size-3.5" />}
              Add Card
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export type PreLaunchWarning = {
  id: string;
  title: string;
  detail: string;
  cardId?: string;
};

export function PreLaunchCheckDialog({
  open,
  onOpenChange,
  campaignName,
  warnings,
  autoWireCardId,
  onAutoWire,
  onJumpToCard,
  onGoLiveAnyway,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campaignName: string;
  warnings: PreLaunchWarning[];
  autoWireCardId?: string | null;
  onAutoWire?: (cardId: string) => Promise<void>;
  onJumpToCard?: (cardId: string) => void;
  onGoLiveAnyway: () => Promise<void>;
}) {
  const [wiring, setWiring] = useState(false);
  const [launching, setLaunching] = useState(false);

  const handleAutoWire = async () => {
    if (!autoWireCardId || !onAutoWire || wiring) return;
    setWiring(true);
    try {
      await onAutoWire(autoWireCardId);
    } finally {
      setWiring(false);
    }
  };

  const handleGoLive = async () => {
    if (launching) return;
    setLaunching(true);
    try {
      await onGoLiveAnyway();
      onOpenChange(false);
    } finally {
      setLaunching(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="size-4 text-amber-500" />
            <span>Quick check before going Live</span>
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            A couple of items in <strong className="text-foreground">{campaignName}</strong> still look unfinished. You can fix them now or go live anyway.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-1">
          {warnings.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              Everything looks ready to go Live!
            </div>
          ) : (
            warnings.slice(0, 3).map((item) => (
              <div
                key={item.id}
                className="space-y-1 rounded-xl border border-border/60 bg-card/50 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{item.title}</span>
                  {item.cardId && onJumpToCard && (
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToCard(item.cardId!);
                        onOpenChange(false);
                      }}
                      className="shrink-0 cursor-pointer text-[11px] font-medium text-primary hover:underline"
                    >
                      Open card →
                    </button>
                  )}
                </div>
                <p className="leading-relaxed text-muted-foreground">{item.detail}</p>
              </div>
            ))
          )}
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 sm:justify-between">
          <div>
            {autoWireCardId && onAutoWire && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={wiring || launching}
                onClick={() => void handleAutoWire()}
                className="h-8 cursor-pointer gap-1.5 border-primary/40 bg-card/70 text-xs font-medium hover:bg-accent"
              >
                {wiring ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Zap className="size-3.5 text-primary" />
                )}
                <span>Auto-Wire Now</span>
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={launching}
              onClick={() => onOpenChange(false)}
              className="h-8 cursor-pointer text-xs"
            >
              Keep as Draft
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={launching}
              onClick={() => void handleGoLive()}
              className="h-8 cursor-pointer gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              {launching ? (
                <Spinner className="size-3.5" />
              ) : (
                <span className="size-2 rounded-full bg-emerald-500" />
              )}
              <span>{warnings.length === 0 ? "Go Live" : "Go Live Anyway"}</span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
