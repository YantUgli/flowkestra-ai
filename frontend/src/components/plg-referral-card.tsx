import { useQuery } from "convex/react";
import { Copy, Gift, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.tsx";

export function PlgReferralCard({
  workspaceId,
  compact = false,
}: {
  workspaceId: Id<"workspaces">;
  compact?: boolean;
}) {
  const status = useQuery(api.plg.getReferralStatus, { workspaceId });
  if (!status) return null;
  if (compact && !status.unlocked) return null;

  const shareUrl = `${window.location.origin}/diagnostic?ref=${encodeURIComponent(status.referralCode)}`;

  const handleCopy = () => {
    void navigator.clipboard.writeText(shareUrl);
    toast.success("Referral link copied! Both workspaces get +500 AI credits.");
  };

  return (
    <Card className={status.unlocked ? "border-emerald-500/40 bg-emerald-500/5" : ""}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gift className="size-4 text-emerald-500" />
            <CardTitle className="text-base">
              {status.unlocked
                ? "Peak-Value Milestone Reached — Earn +500 AI Credits"
                : "Double-Sided Referral Bonus (+500 AI Credits)"}
            </CardTitle>
          </div>
          <Badge
            variant="outline"
            className={
              status.unlocked
                ? "border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400"
                : "text-[10px]"
            }
          >
            {status.unlocked ? "Unlocked" : "Unlocks at 10 Won Deals or 50 Bookings"}
          </Badge>
        </div>
        <CardDescription>
          Invite another team: both your workspace and theirs receive +{status.bonusPerReferral} AI credits when they activate.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
          <span>
            Won Deals: <strong className="text-foreground">{status.wonDealsCount}</strong>/{status.wonDealsTarget} · Bookings:{" "}
            <strong className="text-foreground">{status.bookingsCount}</strong>/{status.bookingsTarget}
          </span>
          <span>
            Earned: <strong className="text-foreground">+{status.totalBonusCreditsEarned} credits</strong> ({status.referralsAwarded} referrals)
          </span>
        </div>
        {status.unlocked && (
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 truncate rounded-md border bg-background px-2.5 py-1.5 text-[11px]">
              {shareUrl}
            </code>
            <Button
              type="button"
              size="sm"
              onClick={handleCopy}
              className="cursor-pointer gap-1.5"
            >
              <Copy className="size-3.5" />
              Copy Invite Link
            </Button>
          </div>
        )}
        {!status.unlocked && (
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" />
            Close {Math.max(0, status.wonDealsTarget - status.wonDealsCount)} more Won Deal(s) or log{" "}
            {Math.max(0, status.bookingsTarget - status.bookingsCount)} more Booking(s) to unlock your invite link.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
