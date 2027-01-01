import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { useNavigate } from "react-router-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.tsx";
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
import { Switch } from "@/components/ui/switch.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { BusinessCreditBurnChart } from "./admin-charts.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

type SortKey =
  | "name"
  | "planSlug"
  | "ownerName"
  | "creditBalance"
  | "status"
  | "daysRemaining"
  | "createdAt"
  | "deletedAt";

type AdminBusinessRow = NonNullable<
  ReturnType<typeof useQuery<typeof api.saas.admin.listBusinesses>>
>[number];

function BusinessHealthUsageTab({ business }: { business: AdminBusinessRow }) {
  const health = useQuery(api.saas.admin.getBusinessHealth, {
    workspaceId: business.workspaceId,
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "AI Agents", val: business.agentCount },
          { label: "Team Seats", val: business.memberCount },
          { label: "Channels", val: business.channelCount },
          { label: "Broadcasts", val: business.broadcastCount },
          { label: "AI Replies / mo", val: business.monthlyMessages },
          { label: "Credits Spent", val: business.lifetimeSpent.toLocaleString() },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{stat.label}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{stat.val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold">Support &amp; Inbox Health</h3>
        {health === undefined ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-[74px] w-full rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Open Tickets", val: health.tickets.open },
              { label: "Pending Tickets", val: health.tickets.pending },
              { label: "Resolved Tickets", val: health.tickets.resolved },
              { label: "Active Conversations (mo)", val: health.conversationsThisMonth },
            ].map((stat) => (
              <Card key={stat.label}>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">
                    {stat.val.toLocaleString()}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {health === undefined ? (
        <Skeleton className="h-[280px] w-full rounded-xl" />
      ) : (
        <BusinessCreditBurnChart
          dailyCreditBurn={health.dailyCreditBurn}
          totalCredits30d={health.totalCredits30d}
          totalRuns30d={health.totalRuns30d}
        />
      )}
    </div>
  );
}

export function BusinessesTab({
  viewDeleted: controlledViewDeleted,
  onViewDeletedChange,
}: {
  viewDeleted?: boolean;
  onViewDeletedChange?: (next: boolean) => void;
} = {}) {
  const navigate = useNavigate();
  const businesses = useQuery(api.saas.admin.listBusinesses, {});
  const catalog = useQuery(api.saas.admin.listCatalog, {});
  const overrideSub = useMutation(api.saas.admin.overrideBusinessSubscription);
  const adjustCredits = useMutation(api.saas.admin.adjustBusinessCredits);
  const startSupportView = useMutation(api.saas.admin.startSupportView);
  const toggleSuspended = useMutation(api.saas.admin.toggleBusinessSuspended);
  const extendRetention = useMutation(api.saas.admin.extendBusinessRetention);
  const overrideExpiry = useMutation(api.saas.admin.overrideBusinessExpiry);
  const updateOwner = useMutation(api.saas.admin.updateBusinessOwner);
  const createBusiness = useMutation(api.saas.admin.adminCreateBusiness);
  const softDeleteBusiness = useMutation(api.saas.admin.softDeleteBusiness);
  const restoreBusiness = useMutation(api.saas.admin.restoreDeletedBusiness);
  const setOwnerPassword = useAction(api.saas.admin_actions.setOwnerPassword);

  const [search, setSearch] = useState("");
  const [groupByOwner, setGroupByOwner] = useState(false);
  const [internalViewDeleted, setInternalViewDeleted] = useState(false);
  const isViewDeletedControlled = controlledViewDeleted !== undefined;
  const viewDeleted = isViewDeletedControlled ? controlledViewDeleted : internalViewDeleted;
  const [sortKey, setSortKey] = useState<SortKey>(viewDeleted ? "deletedAt" : "createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<Id<"workspaces"> | null>(null);

  const [newBiz, setNewBiz] = useState({
    businessName: "",
    ownerName: "",
    ownerEmail: "",
    ownerPhone: "",
    planSlug: "free",
    startingCredits: "500",
  });

  // Detail view local drafts
  const [detailDraft, setDetailDraft] = useState<{
    workspaceId: Id<"workspaces">;
    planSlug: string;
    status: "trialing" | "active" | "past_due" | "expired" | "canceled";
    expiresAt: string;
    clearSuspension: boolean;
    retentionUntil: string;
    creditDelta: string;
    creditNote: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone: string;
    newPassword: string;
    confirmPassword: string;
  } | null>(null);
  const [savingRetention, setSavingRetention] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [prevViewDeleted, setPrevViewDeleted] = useState(viewDeleted);

  if (prevViewDeleted !== viewDeleted) {
    setPrevViewDeleted(viewDeleted);
    setSelectedId(null);
    setDetailDraft(null);
    setSortKey(viewDeleted ? "deletedAt" : "createdAt");
    setSortDir("desc");
  }

  const setViewDeleted = (next: boolean) => {
    if (onViewDeletedChange) onViewDeletedChange(next);
    if (!isViewDeletedControlled) setInternalViewDeleted(next);
  };

  if (!businesses) return <Skeleton className="h-64 w-full rounded-xl" />;

  const selectedBiz = selectedId
    ? businesses.find((b) => b.workspaceId === selectedId) ?? null
    : null;

  const openDetail = (b: (typeof businesses)[number]) => {
    const expiryIso = b.trialEndsAt ?? b.currentPeriodEnd;
    setSelectedId(b.workspaceId);
    setDetailDraft({
      workspaceId: b.workspaceId,
      planSlug: b.planSlug,
      status: b.status as "active",
      expiresAt: expiryIso ? expiryIso.slice(0, 10) : "",
      clearSuspension: false,
      retentionUntil: b.dataRetainedUntil ? b.dataRetainedUntil.slice(0, 10) : "",
      creditDelta: "500",
      creditNote: "Admin bonus",
      ownerName: b.ownerName,
      ownerEmail: b.ownerEmail,
      ownerPhone: b.ownerPhone ?? "",
      newPassword: "",
      confirmPassword: "",
    });
  };

  // Full Business & Owner Detail View
  if (selectedBiz && detailDraft) {
    const isSuspended = Boolean(selectedBiz.suspendedAt);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
          <div className="flex items-center gap-3">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSelectedId(null);
                setDetailDraft(null);
              }}
              className="cursor-pointer gap-1.5 text-xs"
            >
              <ArrowLeft className="size-3.5" /> Back
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold">{selectedBiz.name}</h2>
                <Badge variant="secondary" className="text-[10px] uppercase">
                  {selectedBiz.planSlug}
                </Badge>
                <Badge variant="outline" className="text-[10px] capitalize">
                  {isSuspended ? "Suspended" : selectedBiz.status}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Signed up {new Date(selectedBiz.createdAt).toLocaleDateString()} · Owner:{" "}
                {selectedBiz.ownerName} ({selectedBiz.ownerEmail || "no email"})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs">
              <span>{isSuspended ? "Suspended" : "Active"}</span>
              <Switch
                checked={!isSuspended}
                onCheckedChange={async (active) => {
                  try {
                    await toggleSuspended({
                      workspaceId: selectedBiz.workspaceId,
                      suspended: !active,
                    });
                    toast.success(active ? `Activated ${selectedBiz.name}` : `Suspended ${selectedBiz.name}`);
                  } catch (err) {
                    toast.error(getErrorMessage(err, "Could not toggle status"));
                  }
                }}
              />
            </div>
            <Button
              size="sm"
              variant="secondary"
              className="cursor-pointer gap-1.5 text-xs"
              onClick={async () => {
                try {
                  await startSupportView({ workspaceId: selectedBiz.workspaceId });
                  navigate(`/w/${selectedBiz.workspaceId}`);
                } catch (err) {
                  toast.error(getErrorMessage(err, "Could not log in as Owner"));
                }
              }}
            >
              <LogIn className="size-3.5" /> Login as Owner
            </Button>
          </div>
        </div>

        <Tabs defaultValue="plan" className="space-y-4">
          <TabsList>
            <TabsTrigger value="plan" className="cursor-pointer text-xs">
              Plan &amp; Credits
            </TabsTrigger>
            <TabsTrigger value="usage" className="cursor-pointer text-xs">
              Usage Summary
            </TabsTrigger>
            <TabsTrigger value="owner" className="cursor-pointer text-xs">
              Owner Account &amp; Password
            </TabsTrigger>
          </TabsList>

          <TabsContent value="plan" className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Subscription &amp; Expiry</CardTitle>
                <CardDescription className="text-xs">
                  Override plan tier, status, or expiration date.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Plan</Label>
                    <Select
                      value={detailDraft.planSlug}
                      onValueChange={(v) => setDetailDraft({ ...detailDraft, planSlug: v })}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(catalog?.plans ?? []).map((p) => (
                          <SelectItem key={p.slug} value={p.slug}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Status</Label>
                    <Select
                      value={detailDraft.status}
                      onValueChange={(v) =>
                        setDetailDraft({
                          ...detailDraft,
                          status: v as typeof detailDraft.status,
                        })
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="trialing">Trialing (14d)</SelectItem>
                        <SelectItem value="past_due">Past Due</SelectItem>
                        <SelectItem value="expired">Expired</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {isSuspended && !selectedBiz.deletedAt && (
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-2 text-xs">
                    <input
                      type="checkbox"
                      checked={detailDraft.clearSuspension}
                      onChange={(e) =>
                        setDetailDraft({ ...detailDraft, clearSuspension: e.target.checked })
                      }
                      className="size-3.5 accent-primary"
                    />
                    <span>Also clear suspension lock</span>
                  </label>
                )}

                <Button
                  size="sm"
                  className="w-full cursor-pointer"
                  onClick={async () => {
                    try {
                      await overrideSub({
                        workspaceId: selectedBiz.workspaceId,
                        planSlug: detailDraft.planSlug,
                        interval: "monthly",
                        status: detailDraft.status,
                        trialDays: detailDraft.status === "trialing" ? 14 : undefined,
                        clearSuspension: detailDraft.clearSuspension || undefined,
                      });
                      toast.success("Subscription updated");
                    } catch (err) {
                      toast.error(getErrorMessage(err, "Could not update subscription"));
                    }
                  }}
                >
                  Save Plan Override
                </Button>

                <div className="space-y-2 border-t pt-3">
                  <Label>Override Expiry Date</Label>
                  <div className="flex gap-2">
                    <Input
                      type="date"
                      value={detailDraft.expiresAt}
                      onChange={(e) =>
                        setDetailDraft({ ...detailDraft, expiresAt: e.target.value })
                      }
                      className="h-8 flex-1 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 cursor-pointer text-xs"
                      onClick={async () => {
                        if (!detailDraft.expiresAt) return;
                        try {
                          await overrideExpiry({
                            workspaceId: selectedBiz.workspaceId,
                            expiresAt: `${detailDraft.expiresAt}T23:59:59.000Z`,
                            clearSuspension: detailDraft.clearSuspension || undefined,
                          });
                          toast.success("Expiry date updated");
                        } catch (err) {
                          toast.error(getErrorMessage(err, "Could not update expiry"));
                        }
                      }}
                    >
                      Update Expiry
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {isSuspended && !selectedBiz.deletedAt && (
              <Card className="border-amber-500/30">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <ShieldAlert className="size-4 text-amber-500" />
                    Suspension &amp; Retention
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Paused account data is preserved for 12 months by default and can be extended.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Suspended on</span>
                      <span className="font-medium">
                        {selectedBiz.suspendedAt
                          ? new Date(selectedBiz.suspendedAt).toLocaleDateString()
                          : "—"}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-muted-foreground">Reason</span>
                      <span className="text-right font-medium">
                        {selectedBiz.suspendedReason || "Suspended by Admin"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Data retained until</span>
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        {selectedBiz.dataRetainedUntil
                          ? new Date(selectedBiz.dataRetainedUntil).toLocaleDateString()
                          : "—"}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Extend Retention Deadline</Label>
                    <div className="flex gap-2">
                      <Input
                        type="date"
                        value={detailDraft.retentionUntil}
                        onChange={(e) =>
                          setDetailDraft({ ...detailDraft, retentionUntil: e.target.value })
                        }
                        className="h-8 flex-1 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={savingRetention || !detailDraft.retentionUntil}
                        className="h-8 cursor-pointer text-xs"
                        onClick={async () => {
                          if (!detailDraft.retentionUntil) return;
                          setSavingRetention(true);
                          try {
                            await extendRetention({
                              workspaceId: selectedBiz.workspaceId,
                              dataRetainedUntil: `${detailDraft.retentionUntil}T23:59:59.000Z`,
                            });
                            toast.success("Data retention deadline extended");
                          } catch (err) {
                            toast.error(getErrorMessage(err, "Could not extend retention"));
                          } finally {
                            setSavingRetention(false);
                          }
                        }}
                      >
                        {savingRetention ? "Saving..." : "Extend Retention"}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Universal AI Credits</CardTitle>
                <CardDescription className="text-xs">
                  Current balance: <strong>{selectedBiz.creditBalance.toLocaleString()}</strong> credits
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex gap-2">
                  <Input
                    type="number"
                    value={detailDraft.creditDelta}
                    onChange={(e) =>
                      setDetailDraft({ ...detailDraft, creditDelta: e.target.value })
                    }
                    className="h-8 w-28 text-xs"
                  />
                  <Input
                    value={detailDraft.creditNote}
                    onChange={(e) =>
                      setDetailDraft({ ...detailDraft, creditNote: e.target.value })
                    }
                    placeholder="Reason..."
                    className="h-8 flex-1 text-xs"
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full cursor-pointer"
                  onClick={async () => {
                    try {
                      await adjustCredits({
                        workspaceId: selectedBiz.workspaceId,
                        delta: Number(detailDraft.creditDelta || 0),
                        note: detailDraft.creditNote || "Admin adjustment",
                      });
                      toast.success("Credits adjusted");
                    } catch (err) {
                      toast.error(getErrorMessage(err, "Could not adjust credits"));
                    }
                  }}
                >
                  Apply Credit Adjustment
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="usage">
            <BusinessHealthUsageTab business={selectedBiz} />
          </TabsContent>

          <TabsContent value="owner" className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Owner Profile</CardTitle>
                <CardDescription className="text-xs">
                  Update the business owner&apos;s name, email, or phone number.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="space-y-1">
                  <Label>Owner Name</Label>
                  <Input
                    value={detailDraft.ownerName}
                    onChange={(e) =>
                      setDetailDraft({ ...detailDraft, ownerName: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Owner Email</Label>
                  <Input
                    value={detailDraft.ownerEmail}
                    onChange={(e) =>
                      setDetailDraft({ ...detailDraft, ownerEmail: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Owner Phone</Label>
                  <Input
                    value={detailDraft.ownerPhone}
                    onChange={(e) =>
                      setDetailDraft({ ...detailDraft, ownerPhone: e.target.value })
                    }
                    placeholder="+62 812..."
                  />
                </div>
                <Button
                  size="sm"
                  className="w-full cursor-pointer"
                  onClick={async () => {
                    try {
                      await updateOwner({
                        workspaceId: selectedBiz.workspaceId,
                        ownerName: detailDraft.ownerName,
                        ownerEmail: detailDraft.ownerEmail,
                        ownerPhone: detailDraft.ownerPhone || undefined,
                      });
                      toast.success("Owner account updated");
                    } catch (err) {
                      toast.error(getErrorMessage(err, "Could not update owner"));
                    }
                  }}
                >
                  Save Profile
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <KeyRound className="size-4 text-primary" />
                  Change Owner Password
                </CardTitle>
                <CardDescription className="text-xs">
                  Reset the owner&apos;s password directly. They can sign in with this new password immediately.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="space-y-1">
                  <Label>New Password (min 8 characters)</Label>
                  <div className="relative">
                    <Input
                      type={showPass ? "text" : "password"}
                      value={detailDraft.newPassword}
                      onChange={(e) =>
                        setDetailDraft({ ...detailDraft, newPassword: e.target.value })
                      }
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute top-2 right-2.5 cursor-pointer text-muted-foreground hover:text-foreground"
                      aria-label="Toggle password visibility"
                    >
                      {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Confirm Password</Label>
                  <Input
                    type={showPass ? "text" : "password"}
                    value={detailDraft.confirmPassword}
                    onChange={(e) =>
                      setDetailDraft({ ...detailDraft, confirmPassword: e.target.value })
                    }
                    placeholder="••••••••"
                  />
                </div>
                <Button
                  size="sm"
                  disabled={savingPassword}
                  className="w-full cursor-pointer"
                  onClick={async () => {
                    if (detailDraft.newPassword.length < 8) {
                      toast.error("Password must be at least 8 characters.");
                      return;
                    }
                    if (detailDraft.newPassword !== detailDraft.confirmPassword) {
                      toast.error("Passwords do not match.");
                      return;
                    }
                    setSavingPassword(true);
                    try {
                      await setOwnerPassword({
                        workspaceId: selectedBiz.workspaceId,
                        newPassword: detailDraft.newPassword,
                      });
                      toast.success("Owner password updated");
                      setDetailDraft({ ...detailDraft, newPassword: "", confirmPassword: "" });
                    } catch (err) {
                      toast.error(getErrorMessage(err, "Could not update password"));
                    } finally {
                      setSavingPassword(false);
                    }
                  }}
                >
                  {savingPassword ? "Updating..." : "Set New Password"}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    );
  }

  const deletedCount = businesses.filter((b) => Boolean(b.deletedAt)).length;
  const filtered = businesses
    .filter((b) => (viewDeleted ? Boolean(b.deletedAt) : !b.deletedAt))
    .filter(
      (b) =>
        b.name.toLowerCase().includes(search.toLowerCase()) ||
        b.ownerEmail.toLowerCase().includes(search.toLowerCase()) ||
        b.ownerName.toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "creditBalance" || sortKey === "createdAt") {
        return (a[sortKey] - b[sortKey]) * dir;
      }
      if (sortKey === "daysRemaining") {
        if (a.daysRemaining === null && b.daysRemaining === null) return 0;
        if (a.daysRemaining === null) return 1;
        if (b.daysRemaining === null) return -1;
        return (a.daysRemaining - b.daysRemaining) * dir;
      }
      if (sortKey === "deletedAt") {
        return (a.deletedAt ?? "").localeCompare(b.deletedAt ?? "") * dir;
      }
      if (sortKey === "status") {
        const aStatus = a.suspendedAt ? "suspended" : a.status;
        const bStatus = b.suspendedAt ? "suspended" : b.status;
        return aStatus.localeCompare(bStatus) * dir;
      }
      return a[sortKey].localeCompare(b[sortKey]) * dir;
    });

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "createdAt" || key === "deletedAt" || key === "creditBalance" ? "desc" : "asc");
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="size-3 opacity-40" />;
    return sortDir === "asc" ? (
      <ArrowUp className="size-3 text-primary" />
    ) : (
      <ArrowDown className="size-3 text-primary" />
    );
  };

  const groupedByOwner = new Map<string, typeof filtered>();
  if (groupByOwner) {
    for (const b of filtered) {
      const key = `${b.ownerName} (${b.ownerEmail || "no email"})`;
      groupedByOwner.set(key, [...(groupedByOwner.get(key) ?? []), b]);
    }
  }

  const renderTable = (rows: typeof filtered) => (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-left text-xs">
        <thead className="border-b bg-muted/40 text-[11px] font-semibold uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5">#</th>
            <th className="px-4 py-2.5">
              <button
                type="button"
                onClick={() => handleSort("name")}
                className="flex cursor-pointer items-center gap-1 hover:text-foreground"
              >
                Business {renderSortIcon("name")}
              </button>
            </th>
            <th className="px-4 py-2.5">
              <button
                type="button"
                onClick={() => handleSort("planSlug")}
                className="flex cursor-pointer items-center gap-1 hover:text-foreground"
              >
                Plan {renderSortIcon("planSlug")}
              </button>
            </th>
            <th className="px-4 py-2.5">
              <button
                type="button"
                onClick={() => handleSort("ownerName")}
                className="flex cursor-pointer items-center gap-1 hover:text-foreground"
              >
                Owner {renderSortIcon("ownerName")}
              </button>
            </th>
            <th className="px-4 py-2.5">
              <button
                type="button"
                onClick={() => handleSort("creditBalance")}
                className="flex cursor-pointer items-center gap-1 hover:text-foreground"
              >
                Credits &amp; Usage {renderSortIcon("creditBalance")}
              </button>
            </th>
            <th className="px-4 py-2.5">
              <button
                type="button"
                onClick={() => handleSort("status")}
                className="flex cursor-pointer items-center gap-1 hover:text-foreground"
              >
                Status {renderSortIcon("status")}
              </button>
            </th>
            <th className="px-4 py-2.5">
              <button
                type="button"
                onClick={() => handleSort("daysRemaining")}
                className="flex cursor-pointer items-center gap-1 hover:text-foreground"
              >
                Expiry / Time Left {renderSortIcon("daysRemaining")}
              </button>
            </th>
            <th className="px-4 py-2.5">
              <button
                type="button"
                onClick={() => handleSort(viewDeleted ? "deletedAt" : "createdAt")}
                className="flex cursor-pointer items-center gap-1 hover:text-foreground"
              >
                {viewDeleted ? "Deleted Date" : "Signup Date"}{" "}
                {renderSortIcon(viewDeleted ? "deletedAt" : "createdAt")}
              </button>
            </th>
            <th className="px-4 py-2.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">
                {viewDeleted ? "No deleted accounts found." : "No businesses match your search."}
              </td>
            </tr>
          ) : (
            rows.map((b, idx) => {
              const isSuspended = Boolean(b.suspendedAt);
              return (
                <tr key={b.workspaceId} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-mono text-muted-foreground">{idx + 1}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openDetail(b)}
                      className="cursor-pointer font-semibold text-primary hover:underline"
                    >
                      {b.name}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="secondary" className="text-[10px] uppercase">
                      {b.planSlug}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{b.ownerName}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {b.ownerEmail || "no email"}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    <strong className="text-foreground">{b.creditBalance.toLocaleString()}</strong> cr ·{" "}
                    {b.memberCount} seats · {b.agentCount} agents
                  </td>
                  <td className="px-4 py-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant="outline"
                          className={
                            b.deletedAt
                              ? "border-destructive/40 bg-destructive/10 text-[10px] text-destructive"
                              : isSuspended
                                ? "border-destructive/40 text-[10px] text-destructive"
                                : "border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-500"
                          }
                        >
                          {b.deletedAt ? "Archived" : isSuspended ? "Suspended" : "Active"}
                        </Badge>
                        {!b.deletedAt && (
                          <Switch
                            checked={!isSuspended}
                            onCheckedChange={async (active) => {
                              try {
                                await toggleSuspended({
                                  workspaceId: b.workspaceId,
                                  suspended: !active,
                                });
                                toast.success(
                                  active ? `Activated ${b.name}` : `Suspended ${b.name}`,
                                );
                              } catch (err) {
                                toast.error(getErrorMessage(err, "Could not toggle status"));
                              }
                            }}
                          />
                        )}
                      </div>
                      {isSuspended && !b.deletedAt && b.dataRetainedUntil && (
                        <p className="text-[10px] text-muted-foreground">
                          Retained until {new Date(b.dataRetainedUntil).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </td>
                  <td
                    className="px-4 py-3"
                    title={
                      b.planExpiresAt
                        ? `Expires ${new Date(b.planExpiresAt).toLocaleDateString()}`
                        : undefined
                    }
                  >
                    {b.daysRemaining === null ? (
                      <span className="text-muted-foreground">No expiry</span>
                    ) : (
                      <div className="space-y-1.5">
                        <span
                          className={
                            b.daysRemaining === 0
                              ? "font-medium text-destructive"
                              : b.daysRemaining <= 7
                                ? "font-medium text-amber-600 dark:text-amber-400"
                                : "text-foreground"
                          }
                        >
                          {b.daysRemaining === 0
                            ? "Expired"
                            : `${b.daysRemaining} ${b.daysRemaining === 1 ? "day" : "days"} left`}
                        </span>
                        {b.elapsedPct !== null && (
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                            <div
                              className={
                                b.daysRemaining === 0
                                  ? "h-full rounded-full bg-destructive"
                                  : b.daysRemaining <= 7
                                    ? "h-full rounded-full bg-amber-500"
                                    : "h-full rounded-full bg-primary"
                              }
                              style={{ width: `${Math.min(100, Math.max(0, b.elapsedPct))}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {viewDeleted && b.deletedAt
                      ? new Date(b.deletedAt).toLocaleDateString()
                      : new Date(b.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {viewDeleted ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            try {
                              await restoreBusiness({ workspaceId: b.workspaceId });
                              toast.success(`Restored "${b.name}"`);
                            } catch (err) {
                              toast.error(getErrorMessage(err, "Could not restore business"));
                            }
                          }}
                          className="h-7 cursor-pointer gap-1 px-2 text-xs text-emerald-500 hover:text-emerald-400"
                        >
                          <RotateCcw className="size-3" /> Restore
                        </Button>
                      ) : (
                        <>
                          <ConfirmDeleteButton
                            title={`Delete "${b.name}"?`}
                            description="This will deactivate, archive, and soft-delete this business account. You can view or restore it anytime under View Deleted Accounts."
                            onConfirm={async () => {
                              await softDeleteBusiness({ workspaceId: b.workspaceId });
                              toast.success(`Soft-deleted and archived "${b.name}"`);
                            }}
                          />
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Manage Business & Owner"
                            onClick={() => openDetail(b)}
                            className="size-7 cursor-pointer"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Login as Owner (no password needed)"
                            onClick={async () => {
                              try {
                                await startSupportView({ workspaceId: b.workspaceId });
                                navigate(`/w/${b.workspaceId}`);
                              } catch (err) {
                                toast.error(getErrorMessage(err, "Could not log in as Owner"));
                              }
                            }}
                            className="size-7 cursor-pointer text-amber-500 hover:text-amber-400"
                          >
                            <LogIn className="size-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
            <Input
              placeholder="Search business or owner..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-64 pl-8 text-xs"
            />
          </div>
          <Button
            size="sm"
            variant={groupByOwner ? "secondary" : "outline"}
            onClick={() => setGroupByOwner((v) => !v)}
            className="h-8 cursor-pointer text-xs"
          >
            {groupByOwner ? "Grouped by Owner ✓" : "Group by Owner"}
          </Button>
          {!isViewDeletedControlled && (
            <Button
              size="sm"
              variant={viewDeleted ? "destructive" : "outline"}
              onClick={() => {
                const next = !viewDeleted;
                setViewDeleted(next);
              }}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              <Trash2 className="size-3.5" />
              <span>
                {viewDeleted
                  ? "Back to Active Businesses"
                  : `View Deleted Accounts${deletedCount > 0 ? ` (${deletedCount})` : ""}`}
              </span>
            </Button>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {filtered.length} {viewDeleted ? "deleted" : "businesses"}
          </span>
          <Button
            size="sm"
            onClick={() => setCreateOpen(true)}
            className="h-8 cursor-pointer gap-1 text-xs"
          >
            <Plus className="size-3.5" /> Add Business
          </Button>
        </div>
      </div>

      {groupByOwner ? (
        <div className="space-y-4">
          {[...groupedByOwner.entries()].map(([ownerLabel, items]) => (
            <div key={ownerLabel} className="space-y-2 rounded-xl border bg-muted/15 p-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Owner: {ownerLabel}</span>
                <Badge variant="outline" className="text-[10px]">
                  {items.length} business{items.length === 1 ? "" : "es"}
                </Badge>
              </div>
              {renderTable(items)}
            </div>
          ))}
        </div>
      ) : (
        renderTable(filtered)
      )}

      {/* + Add Business Wizard Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md bg-card">
          <DialogHeader>
            <DialogTitle>Add Business &amp; Owner</DialogTitle>
            <DialogDescription>
              Create a new business workspace and link it to an owner account.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label>Business Name</Label>
              <Input
                value={newBiz.businessName}
                onChange={(e) => setNewBiz({ ...newBiz, businessName: e.target.value })}
                placeholder="PT Maju Jaya"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Owner Name</Label>
                <Input
                  value={newBiz.ownerName}
                  onChange={(e) => setNewBiz({ ...newBiz, ownerName: e.target.value })}
                  placeholder="Budi Santoso"
                />
              </div>
              <div className="space-y-1">
                <Label>Owner Phone</Label>
                <Input
                  value={newBiz.ownerPhone}
                  onChange={(e) => setNewBiz({ ...newBiz, ownerPhone: e.target.value })}
                  placeholder="+62 812..."
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Owner Email</Label>
              <Input
                type="email"
                value={newBiz.ownerEmail}
                onChange={(e) => setNewBiz({ ...newBiz, ownerEmail: e.target.value })}
                placeholder="owner@company.com"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Initial Plan</Label>
                <Select
                  value={newBiz.planSlug}
                  onValueChange={(v) => setNewBiz({ ...newBiz, planSlug: v })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(catalog?.plans ?? []).map((p) => (
                      <SelectItem key={p.slug} value={p.slug}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Starting Credits</Label>
                <Input
                  type="number"
                  value={newBiz.startingCredits}
                  onChange={(e) => setNewBiz({ ...newBiz, startingCredits: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={creating}
              onClick={async () => {
                setCreating(true);
                try {
                  await createBusiness({
                    businessName: newBiz.businessName,
                    ownerName: newBiz.ownerName,
                    ownerEmail: newBiz.ownerEmail,
                    ownerPhone: newBiz.ownerPhone || undefined,
                    planSlug: newBiz.planSlug,
                    startingCredits: Number(newBiz.startingCredits || 0),
                  });
                  toast.success(`Created "${newBiz.businessName}"`);
                  setCreateOpen(false);
                  setNewBiz({
                    businessName: "",
                    ownerName: "",
                    ownerEmail: "",
                    ownerPhone: "",
                    planSlug: "free",
                    startingCredits: "500",
                  });
                } catch (err) {
                  toast.error(getErrorMessage(err, "Could not create business"));
                } finally {
                  setCreating(false);
                }
              }}
            >
              {creating ? "Creating..." : "Create Business"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
