import { useRef, useState } from "react";
import {
  BookmarkPlus,
  History,
  ImagePlus,
  Palette,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import type {
  EditableLandingPage,
  LandingBrandKit,
  LandingVersionSnapshot,
} from "./landing-page-types.ts";

export function LandingSettingsPopover({
  page,
  assets,
  brandKit,
  onChangePage,
  onCommitPage,
  onUploadImage,
  onApplyBrandKit,
  onRestoreSnapshot,
  onClose,
}: {
  page: EditableLandingPage;
  assets: {
    chatbots: Array<{ _id: string; name: string; slug: string }>;
    whatsappLinks: Array<{ _id: string; name: string; slug: string }>;
  };
  brandKit?: LandingBrandKit | null;
  onChangePage: (next: EditableLandingPage) => void;
  onCommitPage: (next: EditableLandingPage) => void;
  onUploadImage: (file: File) => Promise<{ storageId: string; url: string | null }>;
  onApplyBrandKit: () => void;
  onRestoreSnapshot: (snap: LandingVersionSnapshot) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"widgets" | "seo" | "versions">("widgets");
  const [snapshotName, setSnapshotName] = useState("");
  const [uploadingAsset, setUploadingAsset] = useState<"og" | "favicon" | null>(null);
  const ogInputRef = useRef<HTMLInputElement | null>(null);
  const favInputRef = useRef<HTMLInputElement | null>(null);

  const snapshots = page.versionSnapshots ?? [];

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    const label =
      snapshotName.trim() || `Snapshot ${snapshots.length + 1} (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`;
    const nextSnap: LandingVersionSnapshot = {
      id: `snap_${Date.now().toString(36)}`,
      name: label.slice(0, 80),
      createdAt: new Date().toISOString(),
      title: page.title,
      htmlContent: page.htmlContent,
      cssContent: page.cssContent,
      googleFonts: page.googleFonts,
      accentColor: page.accentColor,
    };
    onCommitPage({
      ...page,
      versionSnapshots: [...snapshots, nextSnap].slice(-15),
    });
    setSnapshotName("");
    toast.success(`Saved snapshot "${nextSnap.name}"`);
  };

  const handleAssetUpload = async (
    kind: "og" | "favicon",
    file: File | undefined,
  ) => {
    if (!file) return;
    setUploadingAsset(kind);
    try {
      const { storageId, url } = await onUploadImage(file);
      if (kind === "og") {
        onCommitPage({
          ...page,
          ogImageStorageId: storageId,
          ogImageUrl: url,
        });
        toast.success("Social share image uploaded");
      } else {
        onCommitPage({
          ...page,
          faviconStorageId: storageId,
          faviconUrl: url,
        });
        toast.success("Favicon uploaded");
      }
    } catch {
      toast.error("Image upload failed");
    } finally {
      setUploadingAsset(null);
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="absolute bottom-0 left-14 z-50 w-80 space-y-3 rounded-xl border bg-popover p-3.5 shadow-2xl"
    >
      <input
        ref={ogInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          void handleAssetUpload("og", f);
        }}
      />
      <input
        ref={favInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          void handleAssetUpload("favicon", f);
        }}
      />

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">
          Page Settings &amp; Versions
        </span>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer text-muted-foreground hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList variant="segmented" className="w-full">
          <TabsTrigger value="widgets" className="flex-1 text-[11px]">
            Widgets
          </TabsTrigger>
          <TabsTrigger value="seo" className="flex-1 text-[11px]">
            SEO &amp; Share
          </TabsTrigger>
          <TabsTrigger value="versions" className="flex-1 text-[11px]">
            Versions ({snapshots.length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === "widgets" && (
        <div className="space-y-3">
          {brandKit && (
            <div className="rounded-lg border border-border/80 bg-muted/30 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <Palette className="size-3.5 text-primary" />
                  Company Brand Kit
                </span>
                <span
                  className="size-3.5 rounded-full border border-border"
                  style={{ backgroundColor: brandKit.accentColor }}
                  title={brandKit.accentColor}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                {brandKit.companyName} · Accent {brandKit.accentColor}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onApplyBrandKit}
                className="h-7 w-full cursor-pointer gap-1.5 text-[11px]"
              >
                <Sparkles className="size-3 text-primary" />
                Apply Brand Kit Accent
              </Button>
            </div>
          )}

          <div className="space-y-1">
            <Label className="text-[11px]">Floating AI Chatbot</Label>
            <Select
              value={page.floatingChatbotSlug ?? "__none__"}
              onValueChange={(v) =>
                onCommitPage({
                  ...page,
                  floatingChatbotSlug: v === "__none__" ? undefined : v,
                })
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None</SelectItem>
                {assets.chatbots.map((b) => (
                  <SelectItem key={b._id} value={b.slug}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-[11px]">Floating WhatsApp Bubble</Label>
            <Select
              value={page.floatingWhatsappSlug ?? "__none__"}
              onValueChange={(v) =>
                onCommitPage({
                  ...page,
                  floatingWhatsappSlug: v === "__none__" ? undefined : v,
                })
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None</SelectItem>
                {assets.whatsappLinks.map((w) => (
                  <SelectItem key={w._id} value={w.slug}>
                    {w.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {tab === "seo" && (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <Label className="text-[11px]">SEO Title (Browser Tab &amp; Google)</Label>
            <Input
              value={page.seoTitle ?? ""}
              onChange={(e) =>
                onChangePage({ ...page, seoTitle: e.target.value })
              }
              placeholder={page.title || "Defaults to page title"}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-[11px]">SEO Meta Description</Label>
            <Input
              value={page.seoDescription}
              onChange={(e) =>
                onChangePage({ ...page, seoDescription: e.target.value })
              }
              placeholder="Short summary for Google & WhatsApp previews..."
              className="h-8 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <div className="space-y-1">
              <Label className="text-[11px]">Social Share Image</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={uploadingAsset === "og"}
                onClick={() => ogInputRef.current?.click()}
                className="h-8 w-full cursor-pointer gap-1 text-[11px]"
              >
                <ImagePlus className="size-3" />
                {page.ogImageUrl ? "Replace OG" : "Upload OG"}
              </Button>
              {page.ogImageUrl && (
                <img
                  src={page.ogImageUrl}
                  alt="Social preview"
                  className="h-12 w-full rounded-md border object-cover"
                />
              )}
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">Browser Favicon</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={uploadingAsset === "favicon"}
                onClick={() => favInputRef.current?.click()}
                className="h-8 w-full cursor-pointer gap-1 text-[11px]"
              >
                <Upload className="size-3" />
                {page.faviconUrl ? "Replace Icon" : "Upload Icon"}
              </Button>
              {page.faviconUrl && (
                <div className="flex h-12 items-center justify-center rounded-md border bg-muted/30">
                  <img
                    src={page.faviconUrl}
                    alt="Favicon"
                    className="size-6 rounded object-contain"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "versions" && (
        <div className="space-y-2.5">
          <form onSubmit={handleSaveSnapshot} className="flex items-center gap-1.5">
            <Input
              value={snapshotName}
              onChange={(e) => setSnapshotName(e.target.value)}
              placeholder="e.g. Before 2-Col Hero"
              className="h-8 flex-1 text-xs"
            />
            <Button
              type="submit"
              size="sm"
              className="h-8 shrink-0 cursor-pointer gap-1 px-2.5 text-[11px]"
            >
              <BookmarkPlus className="size-3.5" />
              Save
            </Button>
          </form>

          {snapshots.length === 0 ? (
            <div className="rounded-lg border border-dashed py-5 text-center text-[11px] text-muted-foreground">
              <History className="mx-auto mb-1 size-4 opacity-60" />
              Save named checkpoints before big edits so you can roll back anytime.
            </div>
          ) : (
            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
              {[...snapshots].reverse().map((snap) => (
                <div
                  key={snap.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/20 px-2.5 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-foreground">
                      {snap.name}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {new Date(snap.createdAt).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      title="Restore this snapshot (Undoable)"
                      onClick={() => onRestoreSnapshot(snap)}
                      className="h-7 cursor-pointer gap-1 px-2 text-[11px] text-primary"
                    >
                      <RotateCcw className="size-3" />
                      Restore
                    </Button>
                    <ConfirmDeleteButton
                      itemName={snap.name}
                      itemType="version snapshot"
                      onConfirm={() => {
                        onCommitPage({
                          ...page,
                          versionSnapshots: snapshots.filter((s) => s.id !== snap.id),
                        });
                        toast.success("Snapshot deleted");
                      }}
                      className="size-7 text-muted-foreground hover:text-destructive"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
