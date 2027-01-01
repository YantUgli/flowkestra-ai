import { type ReactNode, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Building2,
  GitMerge,
  Link2,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { formatCurrencyAmount } from "@/convex/lib/crm_form_calc.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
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
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  CALM_CARD_CLASS,
  CALM_INK_BTN_CLASS,
  formatRelativeTime,
} from "./crm-shared-ui.tsx";
import {
  CalmSearchPopover,
  CalmToolbarHeader,
  CalmTooltipIconButton,
} from "./crm-toolbar-controls.tsx";

type MergeCandidate = {
  _id: Id<"crmCompanies">;
  name: string;
  contactCount: number;
};

type MergeConfirmState = {
  primary: MergeCandidate;
  secondaries: MergeCandidate[];
  clearSelectionOnSuccess?: boolean;
};

type NewCompanyFormState = {
  name: string;
  domain: string;
  website: string;
  industry: string;
  size: string;
  phone: string;
  address: string;
};

const EMPTY_FORM: NewCompanyFormState = {
  name: "",
  domain: "",
  website: "",
  industry: "",
  size: "",
  phone: "",
  address: "",
};

function buildMergeConfirm(
  candidates: MergeCandidate[],
  clearSelectionOnSuccess = false,
): MergeConfirmState | null {
  if (candidates.length < 2) return null;
  let primary = candidates[0]!;
  for (const candidate of candidates) {
    if (candidate.contactCount > primary.contactCount) {
      primary = candidate;
    }
  }
  const secondaries = candidates.filter((c) => c._id !== primary._id);
  if (secondaries.length === 0) return null;
  return { primary, secondaries, clearSelectionOnSuccess };
}

/**
 * B2B Companies directory table with duplicate-merge suggestions,
 * contact backfilling, bulk merge, and New Company creation.
 */
export default function CompaniesView({
  workspaceId,
  viewSwitcher,
  onOpenCompany360,
  onAskCopilot,
}: {
  workspaceId: Id<"workspaces">;
  viewSwitcher?: ReactNode;
  onOpenCompany360?: (companyId: Id<"crmCompanies">) => void;
  onAskCopilot?: (prompt: string) => void;
}) {
  const [search, setSearch] = useState("");
  const data = useQuery(api.crm_companies.listCompanies, {
    workspaceId,
    search: search.trim() || undefined,
  });

  const createCompany = useMutation(api.crm_companies.createCompany);
  const deleteCompany = useMutation(api.crm_companies.deleteCompany);
  const mergeCompanies = useMutation(api.crm_companies.mergeCompanies);
  const backfillCompanies = useMutation(
    api.crm_companies.backfillCompaniesFromContacts,
  );

  const [selectedIds, setSelectedIds] = useState<Set<Id<"crmCompanies">>>(
    new Set(),
  );
  const [syncing, setSyncing] = useState(false);
  const [mergeConfirm, setMergeConfirm] = useState<MergeConfirmState | null>(
    null,
  );
  const [merging, setMerging] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<NewCompanyFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const companies = useMemo(() => data?.companies ?? [], [data?.companies]);
  const currency = data?.currency ?? "USD";

  const visibleIdSet = useMemo(
    () => new Set(companies.map((c) => c._id)),
    [companies],
  );
  const activeSelectedIds = useMemo(
    () => Array.from(selectedIds).filter((id) => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet],
  );

  const allSelected =
    companies.length > 0 && activeSelectedIds.length === companies.length;

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(companies.map((c) => c._id)));
    }
  };

  const toggleSelected = (companyId: Id<"crmCompanies">) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(companyId)) next.delete(companyId);
      else next.add(companyId);
      return next;
    });
  };

  const handleSyncContacts = async () => {
    setSyncing(true);
    try {
      const res = await backfillCompanies({ workspaceId });
      if (res.linkedCount > 0) {
        toast.success(
          `Linked ${res.linkedCount} ${res.linkedCount === 1 ? "contact" : "contacts"} to companies`,
        );
      } else {
        toast.info("No additional unlinked contacts matched");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not sync contacts"));
    } finally {
      setSyncing(false);
    }
  };

  const handleConfirmMerge = async () => {
    if (!mergeConfirm) return;
    setMerging(true);
    try {
      const res = await mergeCompanies({
        workspaceId,
        primaryId: mergeConfirm.primary._id,
        secondaryIds: mergeConfirm.secondaries.map((s) => s._id),
      });
      toast.success(
        `Merged ${res.mergedCount + 1} companies into "${mergeConfirm.primary.name}"`,
      );
      if (mergeConfirm.clearSelectionOnSuccess) {
        setSelectedIds(new Set());
      }
      setMergeConfirm(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not merge companies"));
    } finally {
      setMerging(false);
    }
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      await createCompany({
        workspaceId,
        name: form.name.trim(),
        domain: form.domain.trim() || undefined,
        website: form.website.trim() || undefined,
        industry: form.industry.trim() || undefined,
        size: form.size.trim() || undefined,
        phone: form.phone.trim() || undefined,
        address: form.address.trim() || undefined,
      });
      toast.success("Company created");
      setForm(EMPTY_FORM);
      setCreateOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not create company"));
    } finally {
      setSaving(false);
    }
  };

  const openBulkMergeConfirm = () => {
    const selectedSet = new Set(activeSelectedIds);
    const orderedCandidates = companies
      .filter((c) => selectedSet.has(c._id))
      .map((c) => ({
        _id: c._id,
        name: c.name,
        contactCount: c.contactCount,
      }));
    const next = buildMergeConfirm(orderedCandidates, true);
    if (next) setMergeConfirm(next);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <CalmToolbarHeader
        left={
          <div className="flex min-w-0 items-center gap-3">
            {viewSwitcher}
            {data ? (
              <span className="text-xs font-medium text-foreground tabular-nums">
                {data.totalCount}{" "}
                <span className="font-normal text-muted-foreground">
                  {data.totalCount === 1 ? "company" : "companies"}
                </span>
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">Companies</span>
            )}
          </div>
        }
        right={
          <>
            <CalmSearchPopover
              value={search}
              onChange={setSearch}
              placeholder="Search companies, domain, industry..."
              tooltipLabel="Search companies"
            />

            {data && data.unlinkedCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={syncing}
                onClick={() => void handleSyncContacts()}
                className="h-8 cursor-pointer gap-1.5 border-border/75 bg-card/45 px-2.5 text-xs font-medium hover:border-foreground/25 hover:bg-card/80"
              >
                {syncing ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Link2 className="size-3.5" />
                )}
                <span>Sync Contacts ({data.unlinkedCount})</span>
              </Button>
            )}

            <CalmTooltipIconButton
              variant="ink"
              label="New Company"
              icon={<Plus className="size-4" />}
              onClick={() => {
                setForm(EMPTY_FORM);
                setCreateOpen(true);
              }}
            />
          </>
        }
      />

      {/* Bulk Action Bar */}
      {activeSelectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-primary/5 px-4 py-2">
          <div className="flex items-center gap-2 text-xs font-medium">
            <span>{activeSelectedIds.length} selected</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </Button>
          </div>
          <div className="flex items-center gap-2">
            {activeSelectedIds.length >= 2 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                onClick={openBulkMergeConfirm}
              >
                <GitMerge className="size-3" />
                <span>Merge ({activeSelectedIds.length})</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Duplicate Candidates Strip */}
      {data && data.duplicateGroups.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-amber-500/20 bg-amber-500/5 px-4 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
            <GitMerge className="size-3.5 shrink-0" />
            <span>Possible duplicates:</span>
          </span>
          {data.duplicateGroups.map((group) => {
            const namesLabel = group.companies.map((c) => c.name).join(" & ");
            return (
              <div
                key={group.coreKey}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-500/30 bg-background/80 px-2.5 py-1"
              >
                <span className="max-w-[260px] truncate font-medium text-foreground">
                  {namesLabel}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const next = buildMergeConfirm(group.companies, false);
                    if (next) setMergeConfirm(next);
                  }}
                  className="h-5 cursor-pointer gap-1 px-2 text-[11px]"
                >
                  Merge
                </Button>
              </div>
            );
          })}
        </div>
      )}

      {/* Table */}
      <div className="min-h-0 flex-1 overflow-auto p-4 md:p-5">
        {data === undefined ? (
          <div className="flex h-48 items-center justify-center">
            <Spinner className="size-6" />
          </div>
        ) : companies.length === 0 ? (
          <div
            className={`${CALM_CARD_CLASS} flex flex-col items-center justify-center gap-3 py-14 text-center`}
          >
            <Building2 className="size-8 text-muted-foreground/45" />
            <div className="space-y-1">
              <p className="text-sm font-medium">
                {search.trim()
                  ? "No companies match your search"
                  : "No companies yet"}
              </p>
              <p className="max-w-sm text-xs text-muted-foreground">
                {data.unlinkedCount > 0
                  ? `You have ${data.unlinkedCount} contacts with company info ready to sync.`
                  : "Add B2B accounts to roll up contacts, open pipeline, and won revenue."}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {data.unlinkedCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={syncing}
                  onClick={() => void handleSyncContacts()}
                  className="cursor-pointer gap-1.5 text-xs"
                >
                  <Link2 className="size-3.5" />
                  <span>Sync Contacts ({data.unlinkedCount})</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setForm(EMPTY_FORM);
                  setCreateOpen(true);
                }}
                className={CALM_INK_BTN_CLASS}
              >
                <Plus className="size-3.5" />
                <span>New Company</span>
              </Button>
              {onAskCopilot && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    onAskCopilot(
                      "Help me organize our B2B company accounts from existing CRM contacts.",
                    )
                  }
                  className="cursor-pointer gap-1.5 text-xs"
                >
                  <Sparkles className="size-3.5" />
                  <span>Ask AI Co-Pilot</span>
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className={`${CALM_CARD_CLASS} overflow-hidden`}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Select all companies"
                      checked={allSelected}
                      onCheckedChange={toggleAll}
                    />
                  </TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Industry / Size</TableHead>
                  <TableHead className="text-right">Contacts</TableHead>
                  <TableHead className="text-right">Open Pipeline</TableHead>
                  <TableHead className="text-right">Won Revenue</TableHead>
                  <TableHead>Last Activity</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.map((company) => {
                  const isSelected = selectedIds.has(company._id);
                  const industrySize = [company.industry, company.size]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <TableRow
                      key={company._id}
                      onDoubleClick={() => onOpenCompany360?.(company._id)}
                      className="cursor-pointer"
                    >
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          aria-label={`Select ${company.name}`}
                          checked={isSelected}
                          onCheckedChange={() => toggleSelected(company._id)}
                        />
                      </TableCell>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => onOpenCompany360?.(company._id)}
                          className="flex cursor-pointer items-center gap-2.5 text-left"
                        >
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-muted-foreground">
                            <Building2 className="size-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-medium hover:underline">
                                {company.name}
                              </span>
                              {company.isDemo && (
                                <Badge
                                  variant="outline"
                                  className="px-1.5 py-0 text-[10px] font-normal text-muted-foreground"
                                >
                                  Demo
                                </Badge>
                              )}
                            </div>
                            {company.domain && (
                              <div className="truncate text-xs text-muted-foreground">
                                {company.domain}
                              </div>
                            )}
                          </div>
                        </button>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {industrySize || "—"}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1 text-foreground">
                          <Users className="size-3 text-muted-foreground" />
                          {company.contactCount}
                        </span>
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium tabular-nums">
                        {company.openPipelineValue > 0
                          ? formatCurrencyAmount(
                              company.openPipelineValue,
                              currency,
                            )
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
                        {company.wonRevenue > 0
                          ? formatCurrencyAmount(company.wonRevenue, currency)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatRelativeTime(
                          company.lastContactedAt ?? company.updatedAt,
                        )}
                      </TableCell>
                      <TableCell
                        className="text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onOpenCompany360?.(company._id)}
                            className="h-7 cursor-pointer px-2 text-xs"
                          >
                            360°
                          </Button>
                          <ConfirmDeleteButton
                            itemType="company"
                            itemName={company.name}
                            description={`Delete "${company.name}"? Linked contacts will remain in your directory without a company link.`}
                            onConfirm={async () => {
                              await deleteCompany({
                                companyId: company._id,
                                workspaceId,
                              });
                              toast.success("Company deleted");
                            }}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Merge Confirmation Dialog */}
      <AlertDialog
        open={Boolean(mergeConfirm)}
        onOpenChange={(open) => {
          if (!merging && !open) setMergeConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Merge companies?</AlertDialogTitle>
            <AlertDialogDescription>
              {mergeConfirm ? (
                <>
                  Merge{" "}
                  <strong>
                    {mergeConfirm.secondaries.map((s) => s.name).join(", ")}
                  </strong>{" "}
                  into <strong>{mergeConfirm.primary.name}</strong>? All linked
                  contacts, tags, and notes will be consolidated onto{" "}
                  <strong>{mergeConfirm.primary.name}</strong>.
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={merging}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={merging}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmMerge();
              }}
            >
              {merging && <Spinner className="mr-1.5 size-3.5" />}
              Merge Companies
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* New Company Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <form onSubmit={(e) => void handleCreateCompany(e)}>
            <DialogHeader>
              <DialogTitle>New Company</DialogTitle>
              <DialogDescription>
                Add a B2B company account to track contacts, deals, and revenue.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="new-company-name">Company Name *</Label>
                <Input
                  id="new-company-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="PT Karya Wood"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="new-company-domain">Domain</Label>
                  <Input
                    id="new-company-domain"
                    value={form.domain}
                    onChange={(e) =>
                      setForm({ ...form, domain: e.target.value })
                    }
                    placeholder="karyawood.co.id"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-company-website">Website</Label>
                  <Input
                    id="new-company-website"
                    type="url"
                    value={form.website}
                    onChange={(e) =>
                      setForm({ ...form, website: e.target.value })
                    }
                    placeholder="https://karyawood.co.id"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="new-company-industry">Industry</Label>
                  <Input
                    id="new-company-industry"
                    value={form.industry}
                    onChange={(e) =>
                      setForm({ ...form, industry: e.target.value })
                    }
                    placeholder="Manufacturing"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-company-size">Company Size</Label>
                  <Input
                    id="new-company-size"
                    value={form.size}
                    onChange={(e) => setForm({ ...form, size: e.target.value })}
                    placeholder="50-200 employees"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-company-phone">Phone</Label>
                <Input
                  id="new-company-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="62215551234"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-company-address">Address</Label>
                <Input
                  id="new-company-address"
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                  placeholder="Jl. Sudirman No. 1, Jakarta"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saving || !form.name.trim()}
                className={CALM_INK_BTN_CLASS}
              >
                {saving && <Spinner className="mr-1.5 size-3.5" />}
                Create Company
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
