import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Link2Off,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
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
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { formatShortDate, type CampaignOption } from "./calendar-types.ts";

type ReviewLinkRow = {
  _id: Id<"socialReviewLinks">;
  title: string;
  tokenPrefix: string;
  campaignId?: Id<"marketingCampaigns">;
  campaignName: string | null;
  startDate?: string;
  endDate?: string;
  includeIdeas: boolean;
  expiresAt: string;
  revokedAt?: string;
  isActive: boolean;
  isExpired: boolean;
  isRevoked: boolean;
  createdAt: string;
  counts: {
    total: number;
    waiting: number;
    approved: number;
    changesRequested: number;
  };
};

type NewlyCreatedLink = {
  linkId: Id<"socialReviewLinks">;
  title: string;
  url: string;
  expiresAt: string;
  matchedPostCount: number;
};

const EXPIRY_OPTIONS = [
  { value: "7", label: "7 days" },
  { value: "14", label: "14 days" },
  { value: "30", label: "30 days" },
] as const;

function getDefaultTitle(monthCursor: Date): string {
  const monthYear = monthCursor.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });
  return `${monthYear} Review`;
}

function formatExpiryDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateRangeLabel(startDate?: string, endDate?: string): string | null {
  if (startDate && endDate) {
    return `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`;
  }
  if (startDate) return `From ${formatShortDate(startDate)}`;
  if (endDate) return `Until ${formatShortDate(endDate)}`;
  return null;
}

function ShareApprovalContent({
  workspaceId,
  campaigns,
  defaultMonthCursor,
  onClose,
}: {
  workspaceId: Id<"workspaces">;
  campaigns: CampaignOption[];
  defaultMonthCursor: Date;
  onClose: () => void;
}) {
  const links = useQuery(api.social_review.listReviewLinks, {
    workspaceId,
  }) as ReviewLinkRow[] | undefined;

  const createReviewLink = useMutation(api.social_review.createReviewLink);
  const revokeReviewLink = useMutation(api.social_review.revokeReviewLink);
  const deleteReviewLink = useMutation(api.social_review.deleteReviewLink);

  const [title, setTitle] = useState(() => getDefaultTitle(defaultMonthCursor));
  const [campaignId, setCampaignId] = useState<string>("__all__");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [includeIdeas, setIncludeIdeas] = useState(false);
  const [expiryDays, setExpiryDays] = useState<string>("14");
  const [creating, setCreating] = useState(false);
  const [newlyCreated, setNewlyCreated] = useState<NewlyCreatedLink | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const hasInvalidDateRange =
    Boolean(startDate) && Boolean(endDate) && startDate > endDate;
  const hasDateFilter = Boolean(startDate) || Boolean(endDate);
  const trimmedTitle = title.trim();

  const handleCopyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      toast.success("Share link copied");
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      toast.error("Could not copy automatically — please select and copy the link");
    }
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedTitle) {
      toast.error("Give your link a short name first");
      return;
    }
    if (hasInvalidDateRange) {
      toast.error("End date must be on or after the start date");
      return;
    }

    setCreating(true);
    try {
      const result = (await createReviewLink({
        workspaceId,
        title: trimmedTitle,
        ...(campaignId !== "__all__"
          ? { campaignId: campaignId as Id<"marketingCampaigns"> }
          : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
        includeIdeas,
        expiryDays: Number(expiryDays),
      })) as {
        linkId: Id<"socialReviewLinks">;
        token: string;
        title: string;
        tokenPrefix: string;
        expiresAt: string;
        matchedPostCount: number;
      };

      const url = `${window.location.origin}/review/${result.token}`;
      setNewlyCreated({
        linkId: result.linkId,
        title: result.title,
        url,
        expiresAt: result.expiresAt,
        matchedPostCount: result.matchedPostCount,
      });
      setCopiedUrl(false);
      toast.success("Private share link is ready");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not create share link"));
    } finally {
      setCreating(false);
    }
  };

  const handleTurnOffLink = async (linkId: Id<"socialReviewLinks">) => {
    try {
      await revokeReviewLink({ workspaceId, linkId });
      setNewlyCreated((prev) => (prev?.linkId === linkId ? null : prev));
      toast.success("Share link turned off");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not turn off share link"));
    }
  };

  const handleDeleteLink = async (linkId: Id<"socialReviewLinks">) => {
    try {
      await deleteReviewLink({ workspaceId, linkId });
      setNewlyCreated((prev) => (prev?.linkId === linkId ? null : prev));
      toast.success("Link record deleted");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete link record"));
    }
  };

  return (
    <>
      <DialogHeader className="gap-1.5 pr-6">
        <DialogTitle className="text-base font-semibold tracking-tight">
          Share for Approval
        </DialogTitle>
        <DialogDescription className="text-xs leading-relaxed">
          Send a private, no-login link so clients or teammates can approve
          posts or ask for edits.
        </DialogDescription>
      </DialogHeader>

      <div className="max-h-[66vh] space-y-5 overflow-y-auto pr-1">
        {/* Section 1: Newly Created Link Banner */}
        {newlyCreated ? (
          <div className="space-y-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                  Link Ready — Copy Now
                </p>
                <p className="text-[11px] leading-relaxed text-emerald-900/80 dark:text-emerald-100/80">
                  For security, this full private link is only shown once right
                  after you create it. If you ever misplace it, you can create a
                  new link anytime.
                </p>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Dismiss new link banner"
                onClick={() => setNewlyCreated(null)}
                className="size-6 shrink-0 cursor-pointer text-emerald-800/70 hover:bg-emerald-500/15 hover:text-emerald-900 dark:text-emerald-200/70 dark:hover:text-emerald-100"
              >
                <X className="size-3.5" />
              </Button>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-card px-2.5 py-1.5">
              <Input
                readOnly
                value={newlyCreated.url}
                aria-label="New private share link"
                onFocus={(e) => e.currentTarget.select()}
                className="h-7 flex-1 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-emerald-900/80 dark:text-emerald-100/80">
                {newlyCreated.matchedPostCount === 0
                  ? "No matching posts yet — new ones will appear automatically."
                  : `Covers ${newlyCreated.matchedPostCount} ${newlyCreated.matchedPostCount === 1 ? "post" : "posts"} · Expires ${formatExpiryDate(newlyCreated.expiresAt)}`}
              </p>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleCopyLink(newlyCreated.url)}
                  className="h-8 cursor-pointer gap-1.5 rounded-lg px-3 text-xs"
                >
                  {copiedUrl ? (
                    <Check className="size-3.5" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  {copiedUrl ? "Copied!" : "Copy Link"}
                </Button>
                <Button
                  asChild
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 cursor-pointer gap-1.5 rounded-lg border-border/80 bg-card px-3 text-xs"
                >
                  <a
                    href={newlyCreated.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="size-3.5" />
                    Open Preview
                  </a>
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Section 2: Create a Link Form */}
        <form
          onSubmit={(e) => void handleCreateLink(e)}
          className="space-y-3.5 rounded-xl border border-border/70 bg-background/60 p-3.5"
        >
          <div className="space-y-0.5">
            <h3 className="text-xs font-semibold text-foreground">
              Create a private link
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Choose which posts people can review before you share.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="share-link-title"
              className="text-xs font-medium text-foreground"
            >
              Link name
            </Label>
            <Input
              id="share-link-title"
              value={title}
              disabled={creating}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., January Content Review"
              className="h-9 rounded-lg border-border/80 bg-card text-xs"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label
                htmlFor="share-link-campaign"
                className="text-xs font-medium text-foreground"
              >
                Campaign
              </Label>
              <Select
                value={campaignId}
                disabled={creating}
                onValueChange={setCampaignId}
              >
                <SelectTrigger
                  id="share-link-campaign"
                  className="h-9 w-full rounded-lg border-border/80 bg-card text-xs"
                >
                  <SelectValue placeholder="All campaigns" />
                </SelectTrigger>
                <SelectContent className="border-border bg-card">
                  <SelectItem value="__all__" className="text-xs">
                    All campaigns
                  </SelectItem>
                  {campaigns.map((camp) => (
                    <SelectItem key={camp.id} value={camp.id} className="text-xs">
                      {camp.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="share-link-expiry"
                className="text-xs font-medium text-foreground"
              >
                Link expires in
              </Label>
              <Select
                value={expiryDays}
                disabled={creating}
                onValueChange={setExpiryDays}
              >
                <SelectTrigger
                  id="share-link-expiry"
                  className="h-9 w-full rounded-lg border-border/80 bg-card text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-border bg-card">
                  {EXPIRY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">
                Date range <span className="font-normal text-muted-foreground">(optional)</span>
              </span>
              {hasDateFilter ? (
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => {
                    setStartDate("");
                    setEndDate("");
                  }}
                  className="cursor-pointer text-[11px] font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline disabled:opacity-50"
                >
                  Clear dates
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label
                  htmlFor="share-link-start"
                  className="text-[11px] text-muted-foreground"
                >
                  From
                </Label>
                <Input
                  id="share-link-start"
                  type="date"
                  value={startDate}
                  disabled={creating}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-9 rounded-lg border-border/80 bg-card text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor="share-link-end"
                  className="text-[11px] text-muted-foreground"
                >
                  To
                </Label>
                <Input
                  id="share-link-end"
                  type="date"
                  value={endDate}
                  disabled={creating}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-9 rounded-lg border-border/80 bg-card text-xs"
                />
              </div>
            </div>
            {hasInvalidDateRange ? (
              <p className="text-[11px] text-destructive">
                End date must be on or after the start date.
              </p>
            ) : null}
          </div>

          <label
            htmlFor="share-link-ideas"
            className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border/60 bg-card/70 px-3 py-2.5 transition-colors hover:bg-foreground/[0.02]"
          >
            <Checkbox
              id="share-link-ideas"
              checked={includeIdeas}
              disabled={creating}
              onCheckedChange={(checked) => setIncludeIdeas(checked === true)}
              className="mt-0.5"
            />
            <span className="min-w-0 space-y-0.5">
              <span className="block text-xs font-medium text-foreground">
                Include unscheduled ideas
              </span>
              <span className="block text-[11px] leading-snug text-muted-foreground">
                Off by default so reviewers only see planned or drafted posts.
              </span>
            </span>
          </label>

          <div className="flex justify-end pt-0.5">
            <Button
              type="submit"
              size="sm"
              disabled={creating || !trimmedTitle || hasInvalidDateRange}
              className="h-9 cursor-pointer gap-2 rounded-lg px-4 text-xs"
            >
              {creating ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Link2 className="size-3.5" />
              )}
              {creating ? "Creating link…" : "Create Share Link"}
            </Button>
          </div>
        </form>

        {/* Section 3: Active & Past Links List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-foreground">
              Active &amp; past links
            </h3>
            {links && links.length > 0 ? (
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {links.filter((l) => l.isActive).length} active
              </span>
            ) : null}
          </div>

          {links === undefined ? (
            <div className="space-y-2">
              <Skeleton className="h-20 w-full rounded-xl" />
              <Skeleton className="h-20 w-full rounded-xl" />
            </div>
          ) : links.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/70 px-4 py-6 text-center">
              <p className="text-xs font-medium text-foreground">
                No share links yet
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Create one above to gather feedback from clients or teammates.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {links.map((link) => {
                const dateLabel = formatDateRangeLabel(
                  link.startDate,
                  link.endDate,
                );
                const statusBadge = link.isActive
                  ? {
                      label: "Active",
                      className:
                        "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                    }
                  : link.isExpired
                    ? {
                        label: "Expired",
                        className:
                          "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                      }
                    : {
                        label: "Turned off",
                        className:
                          "border-border bg-muted text-muted-foreground",
                      };

                return (
                  <div
                    key={link._id}
                    className="space-y-2.5 rounded-xl border border-border/70 bg-background/60 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {link.title}
                          </p>
                          <Badge
                            variant="outline"
                            className={cn(
                              "h-4 rounded-full px-2 text-[10px] font-medium",
                              statusBadge.className,
                            )}
                          >
                            {statusBadge.label}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex h-5 items-center rounded-full border border-border/70 bg-card px-2 text-[10px] font-medium text-muted-foreground">
                            {link.campaignName ?? "All campaigns"}
                          </span>
                          {dateLabel ? (
                            <span className="inline-flex h-5 items-center rounded-full border border-border/70 bg-card px-2 text-[10px] font-medium text-muted-foreground">
                              {dateLabel}
                            </span>
                          ) : null}
                          {link.includeIdeas ? (
                            <span className="inline-flex h-5 items-center rounded-full border border-border/70 bg-card px-2 text-[10px] font-medium text-muted-foreground">
                              Includes ideas
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {link.isActive ? (
                          <ConfirmDeleteButton
                            title="Turn off this share link?"
                            description="Anyone opening this link will no longer see your posts. You can always create a new link later."
                            confirmLabel="Turn off link"
                            ariaLabel={`Turn off ${link.title}`}
                            size="sm"
                            variant="outline"
                            className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-[11px] text-muted-foreground hover:border-amber-500/40 hover:bg-amber-500/10 hover:text-amber-800 dark:hover:text-amber-200"
                            onConfirm={() => handleTurnOffLink(link._id)}
                          >
                            <Link2Off className="size-3.5" />
                            <span>Turn off</span>
                          </ConfirmDeleteButton>
                        ) : null}

                        <ConfirmDeleteButton
                          title="Delete this link record?"
                          description={`Remove "${link.title}" from your links list. Your posts and review notes stay safe.`}
                          confirmLabel="Delete"
                          ariaLabel={`Delete ${link.title}`}
                          size="icon"
                          variant="ghost"
                          className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                          onConfirm={() => handleDeleteLink(link._id)}
                        >
                          <Trash2 className="size-3.5" />
                        </ConfirmDeleteButton>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2">
                      <span className="text-[11px] text-muted-foreground">
                        {link.isRevoked
                          ? "Turned off early"
                          : link.isExpired
                            ? `Expired ${formatExpiryDate(link.expiresAt)}`
                            : `Expires ${formatExpiryDate(link.expiresAt)}`}
                      </span>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-medium tabular-nums">
                        <span className="rounded-full border border-border/70 bg-card px-2 py-0.5 text-muted-foreground">
                          {link.counts.waiting} Waiting
                        </span>
                        <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                          {link.counts.approved} Approved
                        </span>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5",
                            link.counts.changesRequested > 0
                              ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                              : "border-border/70 bg-card text-muted-foreground",
                          )}
                        >
                          {link.counts.changesRequested} Changes Requested
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <DialogFooter className="border-t border-border/70 pt-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          className="h-9 cursor-pointer rounded-lg px-4 text-xs"
        >
          Done
        </Button>
      </DialogFooter>
    </>
  );
}

export function CalendarShareApprovalDialog({
  open,
  onOpenChange,
  workspaceId,
  campaigns,
  defaultMonthCursor,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
  campaigns: CampaignOption[];
  defaultMonthCursor: Date;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-xl">
        {open ? (
          <ShareApprovalContent
            workspaceId={workspaceId}
            campaigns={campaigns}
            defaultMonthCursor={defaultMonthCursor}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
