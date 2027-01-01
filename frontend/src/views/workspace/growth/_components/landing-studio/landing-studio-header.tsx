import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Code2,
  Copy,
  CopyPlus,
  Download,
  ExternalLink,
  EyeOff,
  FolderKanban,
  Globe,
  History,
  Link2,
  MoreHorizontal,
  Pencil,
  Redo2,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import {
  buildBusinessPrefixedLandingSlug,
  extractLandingSlugParts,
} from "@/convex/lib/landing_slug.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { STUDIO_ORANGE_OUTLINE } from "@/components/studio-ui.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";
import {
  LANDING_CALM_TAB_ACTIVE,
  LANDING_CALM_TAB_INACTIVE,
  type LandingStudioCanvasMode,
} from "./landing-studio-types.ts";

export type LandingStudioHeaderProps = {
  title: string;
  slug: string;
  status: "draft" | "published";
  dirty: boolean;
  saving: boolean;
  canUndo: boolean;
  canRedo: boolean;
  aiUndoHighlight?: boolean;
  canvasMode: LandingStudioCanvasMode;
  isLegacyCanva?: boolean;
  campaignName?: string;
  businessName?: string;
  enforceBusinessPrefix?: boolean;
  slugManuallyEdited?: boolean;
  copiedSlug?: string | null;
  onBack: () => void;
  onRenameTitle: (nextTitle: string) => void;
  onChangeSlug: (nextSlug: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onChangeCanvasMode: (mode: LandingStudioCanvasMode) => void;
  onAskAi: () => void;
  onSaveDraft: () => void;
  onOpenPublishDialog: () => void;
  onRequestUnpublish?: () => void;
  onCopyLiveUrl: () => void;
  onExportHtml: () => void;
  onOpenCodeDrawer?: () => void;
  onOpenVersionsTab?: () => void;
  onOpenReferenceBrowser?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => Promise<void>;
};

function sanitizePathSegment(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-");
}

export function LandingStudioHeader({
  title,
  slug,
  status,
  dirty,
  saving,
  canUndo,
  canRedo,
  aiUndoHighlight = false,
  canvasMode,
  isLegacyCanva = false,
  campaignName,
  businessName,
  enforceBusinessPrefix = false,
  slugManuallyEdited = false,
  copiedSlug,
  onBack,
  onRenameTitle,
  onChangeSlug,
  onUndo,
  onRedo,
  onChangeCanvasMode,
  onAskAi,
  onSaveDraft,
  onOpenPublishDialog,
  onRequestUnpublish,
  onCopyLiveUrl,
  onExportHtml,
  onOpenCodeDrawer,
  onOpenVersionsTab,
  onOpenReferenceBrowser,
  onDuplicate,
  onDelete,
}: LandingStudioHeaderProps) {
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState(slug);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const isLive = status === "published";
  const displayTitle = title.trim() || "Untitled Page";
  const publicPath = `/p/${slug || "my-page"}`;

  const commitTitle = () => {
    if (titleDraft === null) return;
    const cleaned = titleDraft.trim().slice(0, 120);
    if (cleaned && cleaned !== title) {
      onRenameTitle(cleaned);
    }
    setTitleDraft(null);
  };

  const slugParts = extractLandingSlugParts(slug, businessName);
  const lockedPrefix =
    enforceBusinessPrefix && slugParts.prefix ? slugParts.prefix : "";

  const openLinkDialog = () => {
    setLinkDraft(lockedPrefix ? slugParts.pagePart : slug);
    setLinkDialogOpen(true);
  };

  const commitLink = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanedPart = sanitizePathSegment(linkDraft).replace(/^-+|-+$/g, "");
    if (!cleanedPart) return;
    const finalSlug = lockedPrefix
      ? buildBusinessPrefixedLandingSlug(cleanedPart, businessName)
      : cleanedPart;
    onChangeSlug(finalSlug);
    setLinkDialogOpen(false);
  };

  const cleanedLinkDraftPart = sanitizePathSegment(linkDraft).replace(/^-+|-+$/g, "");
  const sanitizedLinkPreview = lockedPrefix
    ? buildBusinessPrefixedLandingSlug(cleanedLinkDraftPart || "my-page", businessName)
    : cleanedLinkDraftPart || "my-page";

  return (
    <>
      <header className="@container flex h-12 shrink-0 items-center justify-between gap-1.5 border-b border-border/70 bg-background px-2.5 sm:px-4">
        {/* Left: Back, Status Pill, Quiet Save Indicator & Optional Title */}
        <div className="flex min-w-0 items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={saving}
            onClick={onBack}
            title="Back to Landing Pages"
            aria-label="Back to Landing Pages"
            className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-1.5 text-xs font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden @[660px]:inline">Pages</span>
          </Button>

          <button
            type="button"
            onClick={onOpenPublishDialog}
            title={
              isLive
                ? "This page is live — click to review or update"
                : "Draft only — click to review and publish"
            }
            className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border/80 bg-card px-2 text-[11px] font-medium whitespace-nowrap text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span
              aria-hidden="true"
              className={cn(
                "size-1.5 rounded-full",
                isLive
                  ? "bg-emerald-500"
                  : "border-[1.5px] border-muted-foreground/60 bg-transparent",
              )}
            />
            <span>{isLive ? "Live" : "Draft"}</span>
          </button>

          {dirty && (
            <span
              title="Unsaved changes"
              className="inline-flex shrink-0 items-center gap-1 text-[11px] whitespace-nowrap text-amber-600 dark:text-amber-400"
            >
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-amber-500"
              />
              <span className="hidden @[800px]:inline">Unsaved</span>
            </span>
          )}

          {titleDraft !== null ? (
            <Input
              autoFocus
              value={titleDraft}
              maxLength={120}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitTitle();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setTitleDraft(null);
                }
              }}
              aria-label="Page title"
              className="h-7 w-40 min-w-0 max-w-[220px] rounded-md px-2 text-xs font-medium sm:w-48"
            />
          ) : (
            <button
              type="button"
              onClick={() => setTitleDraft(title)}
              title={`Rename "${displayTitle}"`}
              className={cn(
                "group min-w-0 max-w-[200px] cursor-text items-center gap-1 rounded-md px-1 py-0.5 text-left text-xs hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isLegacyCanva ? "hidden @[520px]:flex" : "hidden @[940px]:flex",
              )}
            >
              <span className="truncate font-medium text-foreground">
                {displayTitle}
              </span>
              <Pencil className="size-3 shrink-0 text-muted-foreground/70 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100" />
            </button>
          )}

          {campaignName && (
            <span
              title={`Campaign: ${campaignName}`}
              className="hidden max-w-[150px] shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/70 px-2 py-0.5 text-[11px] text-muted-foreground @[1080px]:inline-flex"
            >
              <FolderKanban className="size-3 shrink-0 opacity-70" />
              <span className="truncate">{campaignName}</span>
            </span>
          )}
        </div>

        {/* Right: Mode Toggle, Undo/Redo, Ask GIA, Save, Publish & Overflow */}
        <div className="flex shrink-0 items-center gap-1">
          {!isLegacyCanva && (
            <>
              <div
                role="group"
                aria-label="Page view mode"
                className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-lg bg-foreground/[0.04] p-0.5"
              >
                {(
                  [
                    { id: "preview", label: "Preview" },
                    { id: "edit", label: "Edit" },
                  ] as const
                ).map((opt) => {
                  const active = canvasMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeCanvasMode(opt.id)}
                      className={cn(
                        "inline-flex h-6 shrink-0 cursor-pointer items-center rounded-md px-2 text-xs whitespace-nowrap transition-colors",
                        active
                          ? LANDING_CALM_TAB_ACTIVE
                          : LANDING_CALM_TAB_INACTIVE,
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {canvasMode === "reference" && (
                <button
                  type="button"
                  onClick={() => onChangeCanvasMode("preview")}
                  title="Return to page preview"
                  className={cn(
                    "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs whitespace-nowrap transition-colors",
                    LANDING_CALM_TAB_ACTIVE,
                  )}
                >
                  <Globe className="size-3" />
                  <span className="hidden @[720px]:inline">Reference</span>
                  <X className="size-3 opacity-70" />
                </button>
              )}
            </>
          )}

          {(canUndo || canRedo) && (
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={!canUndo}
                onClick={onUndo}
                aria-label="Undo"
                title={aiUndoHighlight && canUndo ? "Undo last AI change" : "Undo"}
                className={cn(
                  "size-7 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:opacity-35",
                  aiUndoHighlight &&
                    canUndo &&
                    cn("border", STUDIO_ORANGE_OUTLINE),
                )}
              >
                <Undo2 className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={!canRedo}
                onClick={onRedo}
                aria-label="Redo"
                title="Redo"
                className="size-7 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:opacity-35"
              >
                <Redo2 className="size-3.5" />
              </Button>
            </div>
          )}

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onAskAi}
            title="Ask GIA"
            aria-label="Ask GIA"
            className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2 text-xs whitespace-nowrap"
          >
            <Sparkles className="size-3.5 text-primary" />
            <span className="hidden @[560px]:inline">Ask GIA</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={saving || !dirty}
            onClick={onSaveDraft}
            className={cn(
              "h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2 text-xs whitespace-nowrap",
              !dirty && !saving && "text-muted-foreground",
            )}
          >
            {saving ? (
              <Spinner className="size-3" />
            ) : !dirty ? (
              <Check className="size-3 text-emerald-500" />
            ) : null}
            <span>{saving ? "Saving…" : dirty ? "Save" : "Saved"}</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="default"
            onClick={onOpenPublishDialog}
            className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap"
          >
            <span>{isLive ? "Update Live" : "Publish"}</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="More page actions"
                title="More page actions"
                className="size-7 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <div className="px-2 py-1.5 text-[11px] text-muted-foreground">
                <p className="truncate font-medium text-foreground">{displayTitle}</p>
                <p className="truncate font-mono">{publicPath}</p>
                {campaignName && (
                  <p className="mt-0.5 flex items-center gap-1 truncate">
                    <FolderKanban className="size-3 shrink-0 opacity-70" />
                    <span className="truncate">{campaignName}</span>
                  </p>
                )}
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={() => setTitleDraft(title)}
              >
                <Pencil className="size-3.5" />
                <span>Rename Page</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={onCopyLiveUrl}
              >
                {copiedSlug === slug ? (
                  <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                <span>{copiedSlug === slug ? "Link Copied" : "Copy Page Link"}</span>
              </DropdownMenuItem>
              {isLive && (
                <DropdownMenuItem asChild className="cursor-pointer">
                  <a
                    href={publicPath}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="size-3.5" />
                    <span>Open Live Page ↗</span>
                  </a>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={openLinkDialog}
              >
                <Link2 className="size-3.5" />
                <span>Edit Page Link</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {isLive && onRequestUnpublish && (
                <DropdownMenuItem
                  className="cursor-pointer text-amber-700 focus:text-amber-700 dark:text-amber-300 dark:focus:text-amber-300"
                  onClick={onRequestUnpublish}
                >
                  <EyeOff className="size-3.5" />
                  <span>Unpublish (Move to Draft)</span>
                </DropdownMenuItem>
              )}
              {onOpenReferenceBrowser && (
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={onOpenReferenceBrowser}
                >
                  <Globe className="size-3.5" />
                  <span>Open Reference Website</span>
                </DropdownMenuItem>
              )}
              {onOpenVersionsTab && (
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={onOpenVersionsTab}
                >
                  <History className="size-3.5" />
                  <span>Version Backups</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={onExportHtml}
              >
                <Download className="size-3.5" />
                <span>Download HTML File</span>
              </DropdownMenuItem>
              {!isLegacyCanva && onOpenCodeDrawer && (
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={onOpenCodeDrawer}
                >
                  <Code2 className="size-3.5" />
                  <span>Developer Code (HTML &amp; CSS)</span>
                </DropdownMenuItem>
              )}
              {(onDuplicate || onDelete) && <DropdownMenuSeparator />}
              {onDuplicate && (
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={onDuplicate}
                >
                  <CopyPlus className="size-3.5" />
                  <span>Duplicate Page</span>
                </DropdownMenuItem>
              )}
              {onDelete && (
                <DropdownMenuItem
                  variant="destructive"
                  className="cursor-pointer"
                  onClick={() => setDeleteDialogOpen(true)}
                >
                  <Trash2 className="size-3.5" />
                  <span>Delete Page</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Safe dialog for editing the page link */}
      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={commitLink} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Edit Page Link</DialogTitle>
              <DialogDescription>
                Choose the short web address visitors use to open this page.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2">
              <div className="flex items-center overflow-hidden rounded-xl border border-border/80 bg-background px-3 focus-within:border-primary/60">
                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                  /p/{lockedPrefix ? `${lockedPrefix}-` : ""}
                </span>
                <Input
                  autoFocus
                  value={linkDraft}
                  onChange={(e) =>
                    setLinkDraft(sanitizePathSegment(e.target.value))
                  }
                  placeholder="my-offer-page"
                  aria-label="Page link path"
                  className="h-9 border-0 bg-transparent px-1 font-mono text-xs shadow-none focus-visible:ring-0"
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                Full link:{" "}
                <span className="font-mono text-foreground">
                  /p/{sanitizedLinkPreview}
                </span>
              </p>
              {lockedPrefix && (
                <p className="text-[11px] text-muted-foreground">
                  Includes your Official Business Name prefix (<code className="rounded bg-muted px-1">{lockedPrefix}-</code>) so every public link clearly identifies your business.
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                {slugManuallyEdited
                  ? "Custom link saved — renaming the page won't change it."
                  : "Currently updates automatically when you rename the page."}
              </p>
              {isLive && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  This page is live. Changing its link means older shared links will stop working.
                </p>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLinkDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!sanitizePathSegment(linkDraft).replace(/^-+|-+$/g, "")}
              >
                Save Link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {onDelete && (
        <ConfirmDeleteDialog
          open={deleteDialogOpen}
          onOpenChange={setDeleteDialogOpen}
          title={`Delete "${displayTitle}"?`}
          description="This permanently removes the landing page and its saved drafts. This cannot be undone."
          onConfirm={onDelete}
        />
      )}
    </>
  );
}
