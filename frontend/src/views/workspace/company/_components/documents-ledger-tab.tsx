import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, Eye, FileText, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  BusinessDocumentPreviewDialog,
  type BusinessDocPreviewData,
} from "@/components/business-document-preview.tsx";
import { formatDocMoney } from "@/lib/doc-format.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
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
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

type DocKind = "quotation" | "invoice" | "letter" | "proposal";
type DocStatus =
  | "draft"
  | "waiting_approval"
  | "sent"
  | "accepted"
  | "paid"
  | "rejected"
  | "expired";

const STATUS_BADGE_CLASS: Record<DocStatus, string> = {
  draft: "bg-slate-500/15 text-slate-400",
  waiting_approval: "bg-amber-500/15 text-amber-500",
  sent: "bg-blue-500/15 text-blue-500",
  accepted: "bg-emerald-500/15 text-emerald-500",
  paid: "bg-emerald-500/15 text-emerald-500",
  rejected: "bg-rose-500/15 text-rose-500",
  expired: "bg-muted text-muted-foreground",
};

export default function DocumentsLedgerTab({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const navigate = useNavigate();
  const docs = useQuery(api.documents.listBusinessDocuments, { workspaceId });
  const brandData = useQuery(api.documents.getBrandAndTemplates, { workspaceId });
  const createDoc = useMutation(api.documents.createBusinessDocument);
  const updateStatus = useMutation(api.documents.updateBusinessDocumentStatus);
  const deleteDoc = useMutation(api.documents.deleteBusinessDocument);

  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | DocKind>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | DocStatus>("all");
  const [previewDoc, setPreviewDoc] = useState<BusinessDocPreviewData | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [newKind, setNewKind] = useState<DocKind>("quotation");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [title, setTitle] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState(1);
  const [itemPrice, setItemPrice] = useState(0);
  const [bodyText, setBodyText] = useState("");
  const [stageForApproval, setStageForApproval] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (docs ?? []).filter((d) => {
      if (kindFilter !== "all" && d.kind !== kindFilter) return false;
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.docNumber.toLowerCase().includes(q) ||
        d.customerName.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q)
      );
    });
  }, [docs, kindFilter, statusFilter, search]);

  const handleCreate = async () => {
    if (!customerName.trim() || !title.trim()) {
      toast.error("Customer name and document title are required.");
      return;
    }
    setSaving(true);
    try {
      const items =
        newKind === "letter"
          ? []
          : [
              {
                name: itemName.trim() || title.trim(),
                qty: Math.max(1, itemQty),
                unitPrice: Math.max(0, itemPrice),
                total: Math.max(1, itemQty) * Math.max(0, itemPrice),
                unit: "unit",
              },
            ];
      const res = await createDoc({
        workspaceId,
        kind: newKind,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || undefined,
        title: title.trim(),
        items,
        bodyText: bodyText.trim() || undefined,
        stageForApproval,
        sourceKind: "back_office",
      });
      toast.success(`Created ${res.docNumber}`);
      setCreateOpen(false);
      setCustomerName("");
      setCustomerPhone("");
      setTitle("");
      setItemName("");
      setItemQty(1);
      setItemPrice(0);
      setBodyText("");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not create document"));
    } finally {
      setSaving(false);
    }
  };

  const brandKit = brandData?.brandKit ?? { companyName: "Your Company" };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search QT#, customer, title..."
              className="h-8 w-56 pl-8 text-xs"
            />
          </div>
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as "all" | DocKind)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="all">All Types</option>
            <option value="quotation">Quotations</option>
            <option value="invoice">Invoices</option>
            <option value="letter">Official Letters</option>
            <option value="proposal">Proposals</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | DocStatus)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="waiting_approval">Waiting Approval</option>
            <option value="sent">Sent</option>
            <option value="accepted">Accepted</option>
            <option value="paid">Paid</option>
            <option value="rejected">Rejected</option>
            <option value="expired">Expired</option>
          </select>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => setCreateOpen(true)}
          className="cursor-pointer gap-1.5"
        >
          <Plus className="size-3.5" />
          New Document
        </Button>
      </div>

      {!docs ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-lg" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/40 p-10 text-center">
          <FileText className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium">No documents tracked yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Quotations, invoices, and official letters drafted by your agents or team appear here automatically.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Number</th>
                <th className="px-4 py-2.5">Customer &amp; Title</th>
                <th className="px-4 py-2.5">Amount</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Audit</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((doc) => (
                <tr key={doc._id} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-mono font-semibold">
                    <div>{doc.docNumber}</div>
                    <Badge variant="outline" className="mt-0.5 text-[10px] capitalize">
                      {doc.kind}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{doc.customerName}</div>
                    <div className="text-muted-foreground">{doc.title}</div>
                  </td>
                  <td className="px-4 py-3 font-mono font-medium">
                    {doc.kind === "letter" ? "—" : formatDocMoney(doc.total, doc.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={doc.status}
                      onChange={async (e) => {
                        try {
                          await updateStatus({
                            documentId: doc._id,
                            status: e.target.value as DocStatus,
                          });
                          toast.success(`Updated ${doc.docNumber} status`);
                        } catch (err) {
                          toast.error(getErrorMessage(err, "Could not update status"));
                        }
                      }}
                      className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${STATUS_BADGE_CLASS[doc.status]}`}
                    >
                      <option value="draft">Draft</option>
                      <option value="waiting_approval">Waiting Approval</option>
                      <option value="sent">Sent</option>
                      <option value="accepted">Accepted</option>
                      <option value="paid">Paid</option>
                      <option value="rejected">Rejected</option>
                      <option value="expired">Expired</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 text-[11px] text-muted-foreground">
                    <div>Drafted: {doc.draftedBy}</div>
                    {doc.approvedBy && <div>Approved: {doc.approvedBy}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setPreviewDoc(doc)}
                        className="h-7 cursor-pointer gap-1 px-2 text-xs"
                      >
                        <Eye className="size-3.5" />
                        Preview
                      </Button>
                      {doc.conversationId && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            navigate(
                              `/w/${workspaceId}/sales-ops?tab=inbox&conversation=${doc.conversationId}`,
                            )
                          }
                          className="h-7 cursor-pointer gap-1 px-2 text-xs text-primary"
                          title="Open source chat"
                        >
                          <ExternalLink className="size-3.5" />
                        </Button>
                      )}
                      <ConfirmDeleteButton
                        title="Delete document?"
                        description={`Delete ${doc.docNumber}? This removes it from the tracking ledger.`}
                        onConfirm={async () => {
                          await deleteDoc({ documentId: doc._id });
                          toast.success(`Deleted ${doc.docNumber}`);
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* New Document Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg bg-card">
          <DialogHeader>
            <DialogTitle>New Business Document</DialogTitle>
            <DialogDescription>
              Uses your Company Letterhead &amp; default template automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Document Type</Label>
                <select
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as DocKind)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="quotation">Quotation</option>
                  <option value="invoice">Invoice</option>
                  <option value="letter">Official Letter</option>
                  <option value="proposal">Proposal</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Customer Name</Label>
                <Input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Budi Santoso"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">WhatsApp / Phone (optional)</Label>
                <Input
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+62 812..."
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Title / Subject</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="50x Packaging A Quote"
                />
              </div>
            </div>
            {newKind === "letter" ? (
              <div className="space-y-1">
                <Label className="text-xs">Letter Body</Label>
                <Textarea
                  rows={4}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  placeholder="Write the official letter content..."
                />
              </div>
            ) : (
              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-6 space-y-1">
                  <Label className="text-xs">Line Item</Label>
                  <Input
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="Packaging Box A"
                  />
                </div>
                <div className="col-span-2 space-y-1">
                  <Label className="text-xs">Qty</Label>
                  <Input
                    type="number"
                    value={itemQty}
                    onChange={(e) => setItemQty(Math.max(1, Number(e.target.value) || 1))}
                  />
                </div>
                <div className="col-span-4 space-y-1">
                  <Label className="text-xs">Unit Price</Label>
                  <Input
                    type="number"
                    value={itemPrice}
                    onChange={(e) => setItemPrice(Math.max(0, Number(e.target.value) || 0))}
                  />
                </div>
              </div>
            )}
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={stageForApproval}
                onChange={(e) => setStageForApproval(e.target.checked)}
              />
              Send to Human Approval Queue before finalizing
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button disabled={saving} onClick={() => void handleCreate()}>
              {saving ? "Creating..." : "Create Document"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BusinessDocumentPreviewDialog
        open={previewDoc !== null}
        onOpenChange={(o) => !o && setPreviewDoc(null)}
        brandKit={brandKit}
        doc={previewDoc}
        workspaceId={workspaceId}
      />
    </div>
  );
}
