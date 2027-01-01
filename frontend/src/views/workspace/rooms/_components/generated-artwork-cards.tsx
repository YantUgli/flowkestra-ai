import { useState } from "react";
import { useMutation } from "convex/react";
import { BookmarkCheck, BookmarkPlus, Download, Maximize2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export type GeneratedArtworkItem = {
  id: string;
  storageId: Id<"_storage">;
  url?: string | null;
  prompt: string;
  title?: string;
  aspectRatio: string;
  model: string;
  appliedTo?: string;
};

function toSocialAspectRatio(ratio: string): "1:1" | "4:5" | "9:16" | "16:9" {
  if (ratio === "1:1" || ratio === "4:5" || ratio === "9:16" || ratio === "16:9") {
    return ratio;
  }
  return "4:5";
}

/** Interactive chat cards for AI-generated artworks with Expand, Download PNG, and Save to Library. */
export default function GeneratedArtworkCards({
  artworks,
  workspaceId,
}: {
  artworks?: GeneratedArtworkItem[];
  workspaceId?: Id<"workspaces">;
}) {
  const saveCustomTemplate = useMutation(api.social.saveCustomTemplate);
  const [expanded, setExpanded] = useState<GeneratedArtworkItem | null>(null);
  const [savingIds, setSavingIds] = useState<Record<string, boolean>>({});
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  if (!artworks || artworks.length === 0) return null;

  const handleDownload = async (art: GeneratedArtworkItem) => {
    if (!art.url) return;
    const filename = `${(art.title || "omni-artwork").toLowerCase().replace(/[^a-z0-9-_]+/g, "-")}.png`;
    try {
      const res = await fetch(art.url);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = filename;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      window.open(art.url, "_blank", "noopener,noreferrer");
    }
  };

  const handleSaveToTemplates = async (art: GeneratedArtworkItem) => {
    if (!workspaceId || savingIds[art.id] || savedIds[art.id]) return;
    setSavingIds((prev) => ({ ...prev, [art.id]: true }));
    try {
      await saveCustomTemplate({
        workspaceId,
        name: art.title?.trim() || "AI Artwork",
        category: "Product Showcase",
        imageStorageId: art.storageId,
        defaultBackgroundColor: "#0f172a",
        defaultTextColor: "#ffffff",
        defaultAccentColor: "#16a34a",
        aspectRatio: toSocialAspectRatio(art.aspectRatio),
      });
      setSavedIds((prev) => ({ ...prev, [art.id]: true }));
      toast.success("Saved artwork to Social Templates Library!");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save artwork"));
    } finally {
      setSavingIds((prev) => ({ ...prev, [art.id]: false }));
    }
  };

  return (
    <>
      <div className="mt-2 grid gap-2">
        {artworks.map((art) => (
          <div
            key={art.id}
            className="overflow-hidden rounded-xl border border-border/80 bg-card/80 shadow-2xs"
          >
            {art.url ? (
              <button
                type="button"
                onClick={() => setExpanded(art)}
                className="group relative block w-full cursor-pointer overflow-hidden bg-muted/40 text-left"
                title="Click to inspect full artwork"
              >
                <img
                  src={art.url}
                  alt={art.title || art.prompt}
                  className="max-h-56 w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                />
                <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
                  <Maximize2 className="size-2.5" />
                  Expand
                </span>
              </button>
            ) : (
              <div className="flex h-28 items-center justify-center bg-muted/30 text-xs text-muted-foreground">
                Artwork stored ({art.aspectRatio})
              </div>
            )}

            <div className="space-y-2 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="truncate text-xs font-semibold">
                  {art.title || "Generated Artwork"}
                </span>
                <div className="flex items-center gap-1">
                  <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px]">
                    <Sparkles className="size-2.5 text-primary" />
                    AI Image
                  </Badge>
                  <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                    {art.aspectRatio}
                  </Badge>
                </div>
              </div>

              {art.appliedTo && (
                <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  Applied to {art.appliedTo}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {art.url && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleDownload(art)}
                    className="h-7 cursor-pointer gap-1 text-[11px]"
                  >
                    <Download className="size-3" />
                    <span>Download PNG</span>
                  </Button>
                )}
                {workspaceId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={Boolean(savingIds[art.id]) || Boolean(savedIds[art.id])}
                    onClick={() => void handleSaveToTemplates(art)}
                    className="h-7 cursor-pointer gap-1 text-[11px]"
                  >
                    {savedIds[art.id] ? (
                      <>
                        <BookmarkCheck className="size-3 text-emerald-500" />
                        <span>Saved to Library</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="size-3" />
                        <span>Save to Templates</span>
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={Boolean(expanded)} onOpenChange={(open) => !open && setExpanded(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{expanded?.title || "Generated Artwork"}</DialogTitle>
            <DialogDescription className="line-clamp-2 text-xs">
              {expanded?.prompt}
            </DialogDescription>
          </DialogHeader>
          {expanded?.url && (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border bg-muted/20">
                <img
                  src={expanded.url}
                  alt={expanded.title || expanded.prompt}
                  className="max-h-[70vh] w-full object-contain"
                />
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {workspaceId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={Boolean(savedIds[expanded.id])}
                    onClick={() => void handleSaveToTemplates(expanded)}
                    className="cursor-pointer gap-1.5"
                  >
                    <BookmarkPlus className="size-3.5" />
                    <span>
                      {savedIds[expanded.id] ? "Saved to Library" : "Save to Templates"}
                    </span>
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleDownload(expanded)}
                  className="cursor-pointer gap-1.5"
                >
                  <Download className="size-3.5" />
                  <span>Download PNG</span>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
