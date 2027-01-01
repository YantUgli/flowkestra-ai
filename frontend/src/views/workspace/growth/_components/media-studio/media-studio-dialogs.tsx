import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ImagePlus,
  Palette,
  ShieldCheck,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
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
import { Textarea } from "@/components/ui/textarea.tsx";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { cn } from "@/lib/utils.ts";
import {
  SOCIAL_TEMPLATE_CATEGORIES,
  type SocialAspectRatio,
} from "../social-templates.ts";
import {
  getReadableTextColor,
  normalizeHex,
  type MediaBrandIdentity,
} from "./media-studio-types.ts";

export type MediaStyleReferenceItem = {
  _id: string;
  name: string;
  sourceType: "pinterest_url" | "upload";
  sourceUrl?: string;
  imageUrl?: string | null;
  palette: {
    backgroundColor: string;
    textColor: string;
    accentColor: string;
  };
  vibe: string;
  typographyStyle: string;
  layoutNotes: string;
};

const GENERIC_URL_SEGMENTS = new Set([
  "pin",
  "pins",
  "p",
  "reel",
  "reels",
  "story",
  "stories",
  "post",
  "posts",
  "share",
  "explore",
  "s",
]);

function toFriendlyTitle(raw: string, maxLen = 40): string {
  const cleaned = raw
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "";
  const titled = cleaned
    .split(" ")
    .map((word) =>
      word.length > 0 ? word.charAt(0).toUpperCase() + word.slice(1) : "",
    )
    .join(" ");
  return titled.length > maxLen ? titled.slice(0, maxLen).trim() : titled;
}

function deriveStyleName(
  file: File | null,
  sourceUrl: string,
  notes: string,
): string {
  if (file?.name) {
    const withoutExt = file.name.replace(/\.[^.]+$/, "");
    const friendly = toFriendlyTitle(withoutExt, 48);
    if (friendly.length >= 2) return friendly;
  }

  const trimmedUrl = sourceUrl.trim();
  if (trimmedUrl) {
    const candidate = /^https?:\/\//i.test(trimmedUrl)
      ? trimmedUrl
      : `https://${trimmedUrl}`;
    try {
      const parsed = new URL(candidate);
      const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
      const segments = parsed.pathname
        .split("/")
        .map((seg) => decodeURIComponent(seg).trim())
        .filter(Boolean);
      const meaningfulSegment = [...segments]
        .reverse()
        .find(
          (seg) =>
            seg.length >= 3 &&
            !/^\d+$/.test(seg) &&
            !GENERIC_URL_SEGMENTS.has(seg.toLowerCase()),
        );
      if (meaningfulSegment) {
        const friendly = toFriendlyTitle(meaningfulSegment, 36);
        if (friendly.length >= 3) return friendly;
      }
      if (host.includes("pinterest") || host === "pin.it") {
        return "Pinterest Style";
      }
      if (host.includes("instagram")) {
        return "Instagram Style";
      }
      const hostBase = host.split(".")[0] ?? "";
      const friendlyHost = toFriendlyTitle(hostBase, 28);
      if (friendlyHost) return `${friendlyHost} Style`;
    } catch {
      const fallback = toFriendlyTitle(trimmedUrl, 36);
      if (fallback.length >= 2) return fallback;
    }
  }

  const trimmedNotes = notes.trim();
  if (trimmedNotes) {
    const words = trimmedNotes.split(/\s+/).slice(0, 5).join(" ");
    const friendly = words.length > 40 ? words.slice(0, 40).trim() : words;
    if (friendly) {
      return friendly.charAt(0).toUpperCase() + friendly.slice(1);
    }
  }

  return "Custom Style";
}

function isDroppedImageFile(candidate: File): boolean {
  if (candidate.type.startsWith("image/")) return true;
  return /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(candidate.name);
}

export function MatchStyleDialog({
  open,
  onOpenChange,
  styleReferences,
  extracting,
  onExtractStyle,
  onUseStyle,
  onDeleteStyle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  styleReferences: MediaStyleReferenceItem[];
  extracting: boolean;
  onExtractStyle: (input: {
    name: string;
    sourceUrl: string;
    notes: string;
    file: File | null;
  }) => Promise<boolean | void>;
  onUseStyle: (styleRef: MediaStyleReferenceItem) => void;
  onDeleteStyle: (styleRefId: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const canSubmit =
    !extracting && Boolean(sourceUrl.trim() || notes.trim() || file);

  const resetForm = () => {
    setName("");
    setSourceUrl("");
    setNotes("");
    setFile(null);
    setIsDragging(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files).find(isDroppedImageFile);
    if (dropped) {
      setFile(dropped);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const finalName = name.trim() || deriveStyleName(file, sourceUrl, notes);
    const result = await onExtractStyle({
      name: finalName,
      sourceUrl: sourceUrl.trim(),
      notes: notes.trim(),
      file,
    });
    if (result !== false) {
      resetForm();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Match a Style</DialogTitle>
          <DialogDescription>
            Drop any post screenshot or paste a link — GIA pulls its colors and names it for you.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const picked = e.target.files?.[0] ?? null;
              setFile(picked);
            }}
          />

          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={cn(
              "space-y-3 rounded-2xl border border-dashed p-4 transition-colors",
              isDragging
                ? "border-primary/70 bg-primary/5"
                : "border-border/80 bg-muted/20",
            )}
          >
            {file ? (
              <div className="flex items-center justify-between gap-2.5 rounded-xl border border-border/70 bg-background px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <ImagePlus className="size-4 shrink-0 text-primary" />
                  <span className="truncate text-xs font-medium text-foreground">
                    {file.name}
                  </span>
                </button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Remove screenshot"
                  className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl py-4 text-center transition-colors hover:bg-foreground/[0.03] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="flex size-9 items-center justify-center rounded-xl border border-border/70 bg-background text-primary">
                  <ImagePlus className="size-4" />
                </div>
                <p className="text-xs font-medium text-foreground">
                  {isDragging
                    ? "Drop screenshot to pull its colors"
                    : "Drop a post screenshot here, or click to upload"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  PNG, JPG, or WebP
                </p>
              </button>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-3">
              <Input
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                aria-label="Pinterest or Instagram link"
                placeholder="Paste Pinterest or Instagram link…"
                className="h-8 min-w-[180px] flex-1 rounded-lg bg-background text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={!canSubmit}
                className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
              >
                {extracting ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Wand2 className="size-3.5" />
                )}
                <span>{extracting ? "Saving…" : "Save Style"}</span>
              </Button>
            </div>
          </div>

          <details className="rounded-xl border border-border/60 bg-background/60 px-3 py-2">
            <summary className="cursor-pointer text-xs font-medium text-muted-foreground select-none hover:text-foreground">
              Custom name &amp; notes
            </summary>
            <div className="mt-3 space-y-3 pb-1">
              <div className="space-y-1.5">
                <Label htmlFor="match-style-name" className="text-xs">
                  Custom name (optional)
                </Label>
                <Input
                  id="match-style-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Leave blank to name it automatically"
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="match-style-notes" className="text-xs">
                  Notes (optional)
                </Label>
                <Textarea
                  id="match-style-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Soft cream background, bold clean headline, calm spacing"
                  className="min-h-[68px] resize-none text-xs"
                />
              </div>
            </div>
          </details>
        </form>

        <div className="space-y-3 border-t border-border/60 pt-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-foreground">
              Saved Styles
            </h4>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {styleReferences.length} saved
            </span>
          </div>

          {styleReferences.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border/70 bg-muted/15 px-4 py-5 text-center text-xs text-muted-foreground">
              No saved styles yet. Drop a screenshot or paste a link above to reuse its colors anytime.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {styleReferences.map((ref) => {
                const bg = normalizeHex(ref.palette.backgroundColor, "#0f172a");
                const text = normalizeHex(ref.palette.textColor, "#ffffff");
                const accent = normalizeHex(ref.palette.accentColor, "#2563eb");
                return (
                  <div
                    key={ref._id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onUseStyle(ref)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onUseStyle(ref);
                      }
                    }}
                    className="group flex min-w-0 cursor-pointer flex-col justify-between gap-3 overflow-hidden rounded-xl border border-border/70 bg-card p-3.5 text-left transition-colors hover:border-border hover:bg-foreground/[0.03] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <div className="space-y-2">
                      {ref.imageUrl ? (
                        <div className="h-24 w-full overflow-hidden rounded-lg border border-border/60 bg-muted/30">
                          <img
                            src={ref.imageUrl}
                            alt={ref.name}
                            className="size-full object-cover"
                          />
                        </div>
                      ) : (
                        <div
                          className="flex h-10 w-full items-center gap-2 rounded-lg border border-border/60 px-3"
                          style={{ backgroundColor: bg }}
                        >
                          <span
                            className="h-1.5 w-8 rounded-full"
                            style={{ backgroundColor: accent }}
                          />
                          <span
                            className="h-1.5 w-14 rounded-full opacity-80"
                            style={{ backgroundColor: text }}
                          />
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {ref.name}
                          </p>
                          <p className="truncate text-[11px] text-primary">
                            {ref.vibe}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {[bg, text, accent].map((hex, idx) => (
                            <span
                              key={`${ref._id}-swatch-${idx}`}
                              className="size-3.5 rounded-full border border-border/80"
                              style={{ backgroundColor: hex }}
                              title={hex}
                            />
                          ))}
                        </div>
                      </div>

                      <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                        {ref.typographyStyle} · {ref.layoutNotes}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                      <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-2.5 text-[11px] font-medium text-primary transition-colors group-hover:bg-primary/15">
                        <Palette className="size-3" />
                        <span>Use Style</span>
                      </span>

                      <div
                        className="shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ConfirmDeleteButton
                          itemName={ref.name}
                          itemType="style reference"
                          size="icon"
                          variant="ghost"
                          className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                          onConfirm={() => onDeleteStyle(ref._id)}
                        >
                          <Trash2 className="size-3.5" />
                        </ConfirmDeleteButton>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function UploadBrandTemplateDialog({
  open,
  onOpenChange,
  uploading,
  onSaveTemplate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  uploading: boolean;
  onSaveTemplate: (input: {
    name: string;
    category: string;
    aspectRatio: SocialAspectRatio;
    file: File;
  }) => Promise<boolean | void>;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>(
    SOCIAL_TEMPLATE_CATEGORIES[0] ?? "Promo & Offer",
  );
  const [aspectRatio, setAspectRatio] = useState<SocialAspectRatio>("4:5");
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resetForm = () => {
    setName("");
    setCategory(SOCIAL_TEMPLATE_CATEGORIES[0] ?? "Promo & Offer");
    setAspectRatio("4:5");
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && !uploading) {
      resetForm();
    }
    onOpenChange(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || uploading) return;
    const result = await onSaveTemplate({
      name: name.trim() || "Brand Template",
      category,
      aspectRatio,
      file,
    });
    if (result !== false) {
      resetForm();
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Upload Brand Template</DialogTitle>
          <DialogDescription>
            Upload a PNG, JPG, or WebP layout from your designer or Canva so your team can reuse it anytime.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="brand-tpl-name" className="text-xs">
              Template name
            </Label>
            <Input
              id="brand-tpl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Monthly Promo Frame"
              className="text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SOCIAL_TEMPLATE_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Size</Label>
              <Select
                value={aspectRatio}
                onValueChange={(value) =>
                  setAspectRatio(value as SocialAspectRatio)
                }
              >
                <SelectTrigger className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="4:5">Portrait (4:5)</SelectItem>
                  <SelectItem value="1:1">Square (1:1)</SelectItem>
                  <SelectItem value="9:16">Vertical (9:16)</SelectItem>
                  <SelectItem value="16:9">Landscape (16:9)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0] ?? null;
                setFile(picked);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/80 bg-muted/20 p-5 text-center text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
            >
              <Upload className="size-5 text-muted-foreground" />
              <span className="max-w-full truncate font-medium">
                {file ? file.name : "Click to pick a PNG, JPG, or WebP image"}
              </span>
              {file && (
                <span className="text-[11px] text-muted-foreground">
                  Click to choose a different file
                </span>
              )}
            </button>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={uploading}
              onClick={() => handleOpenChange(false)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={uploading || !file}
              className="cursor-pointer gap-1.5"
            >
              {uploading && <Spinner className="size-3.5" />}
              <span>{uploading ? "Saving…" : "Save Template"}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function BrandLookDialog({
  open,
  onOpenChange,
  workspaceId,
  brand,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
  brand: MediaBrandIdentity;
}) {
  const accentHex = normalizeHex(brand.accentColor, "#2563eb");
  const accentFg = getReadableTextColor(accentHex);
  const displayName = brand.businessName.trim() || "Your Brand";
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Brand Look</DialogTitle>
          <DialogDescription>
            Every new post starts with the company look pulled from your workspace Settings.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-4 rounded-xl border border-border/70 bg-muted/20 p-4">
            <div className="flex items-center gap-3">
              {brand.logoUrl ? (
                <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/70 bg-background p-1">
                  <img
                    src={brand.logoUrl}
                    alt={`${displayName} logo`}
                    className="size-full object-contain"
                  />
                </div>
              ) : (
                <div
                  className="flex size-12 shrink-0 items-center justify-center rounded-xl text-base font-bold"
                  style={{ backgroundColor: accentHex, color: accentFg }}
                >
                  {initial}
                </div>
              )}

              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {displayName}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {brand.handle}
                </p>
              </div>
            </div>

            {brand.tagline.trim() && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {brand.tagline}
              </p>
            )}

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background px-3 py-2">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-5 rounded-md border border-black/10 dark:border-white/20"
                  style={{ backgroundColor: accentHex }}
                />
                <span className="text-xs font-medium text-foreground">
                  Main brand color
                </span>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                {accentHex.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-background p-3.5">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-foreground">
                Auto-contrast protection is on
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                When you change slide backgrounds, we automatically switch text between crisp dark and light shades so every post stays easy to read.
              </p>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="cursor-pointer"
          >
            Close
          </Button>
          <Button asChild className="cursor-pointer gap-1.5">
            <Link
              to={`/w/${workspaceId}/settings?tab=brand`}
              onClick={() => onOpenChange(false)}
            >
              <span>Edit in Brand Settings</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
