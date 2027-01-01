import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate } from "react-router-dom";
import {
  ExternalLink,
  Eye,
  Pencil,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  BusinessDocumentPreviewDialog,
  type BusinessDocPreviewData,
} from "@/components/business-document-preview.tsx";
import { formatDocMoney } from "@/lib/doc-format.ts";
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
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { normalizeWorkspaceRoute } from "@/lib/milestone2-api.ts";
import ApprovalsTwoColumn from "./approvals/approvals-two-column.tsx";

type QueueLineItem = {
  name: string;
  qty: number;
  unitPrice: number;
  total: number;
  unit?: string;
};

type QueueItem = {
  _id: Id<"approvalQueueItems">;
  kind: string;
  status: "pending" | "approved" | "rejected";
  title: string;
  summary: string;
  customerName: string;
  customerPhone?: string;
  draftMessage: string;
  requestedBy: string;
  sourceRoute?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  document: {
    _id: Id<"businessDocuments">;
    docNumber: string;
    kind: "quotation" | "invoice" | "letter" | "proposal";
    title: string;
    customerName: string;
    customerPhone?: string;
    customerEmail?: string;
    customerCompany?: string;
    items: QueueLineItem[];
    bodyText?: string;
    currency: string;
    subtotal: number;
    discount: number;
    taxRate: number;
    taxAmount: number;
    total: number;
    validUntil?: string;
    status: string;
    createdAt: string;
    headerTitle?: string;
    introText?: string;
    termsText?: string;
    footerNote?: string;
    publishedHtml?: string;
    publishedCss?: string;
    publishedGoogleFonts?: string[];
  } | null;
};

export function ApprovalQueueCardList({
  workspaceId,
  conversationId,
  compact = false,
}: {
  workspaceId: Id<"workspaces">;
  conversationId?: Id<"crmConversations">;
  compact?: boolean;
}) {
  const navigate = useNavigate();
  const brandData = useQuery(api.documents.getBrandAndTemplates, { workspaceId });
  const items = useQuery(api.documents.listApprovalQueue, {
    workspaceId,
    status: "pending",
    ...(conversationId ? { conversationId } : {}),
  }) as QueueItem[] | undefined;

  const approveAndSend = useMutation(api.documents.approveAndSendQueueItem);
  const rejectItem = useMutation(api.documents.rejectQueueItem);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<BusinessDocPreviewData | null>(null);
  const [editingItem, setEditingItem] = useState<QueueItem | null>(null);
  const [editMessage, setEditMessage] = useState("");
  const [editItems, setEditItems] = useState<QueueLineItem[]>([]);
  const [editDiscount, setEditDiscount] = useState(0);

  if (!items || items.length === 0) return null;

  const brandKit = brandData?.brandKit ?? { companyName: "Your Company" };

  const openEdit = (item: QueueItem) => {
    setEditingItem(item);
    setEditMessage(item.draftMessage);
    setEditItems(item.document?.items ? item.document.items.map((x) => ({ ...x })) : []);
    setEditDiscount(item.document?.discount ?? 0);
  };

  const handleApprove = async (item: QueueItem) => {
    setBusyId(item._id);
    try {
      await approveAndSend({ approvalId: item._id });
      toast.success(`Approved & sent ${item.document?.docNumber ?? item.title}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not approve & send"));
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEditAndSend = async () => {
    if (!editingItem) return;
    setBusyId(editingItem._id);
    try {
      await approveAndSend({
        approvalId: editingItem._id,
        editedMessage: editMessage,
        editedItems: editItems,
        editedDiscount: editDiscount,
      });
      toast.success(`Updated, approved & sent ${editingItem.document?.docNumber ?? ""}`);
      setEditingItem(null);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not send edited quote"));
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (item: QueueItem) => {
    setBusyId(item._id);
    try {
      await rejectItem({ approvalId: item._id, reason: "Held by reviewer" });
      toast.info("Moved to Hold / Rejected");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not reject item"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className={compact ? "space-y-2" : "space-y-3"}>
        {items.map((item) => {
          const isBusy = busyId === item._id;
          return (
            <div
              key={item._id}
              className="rounded-xl border border-border/80 border-l-2 border-l-amber-500/75 bg-card/45 p-4 ring-1 ring-inset ring-foreground/[0.04]"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/60 text-amber-500">
                    <ShieldCheck className="size-4" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{item.title}</span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        <span className="size-1.5 rounded-full bg-amber-400" />
                        Needs Approval
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.customerName}
                      {item.customerPhone ? ` · ${item.customerPhone}` : ""} · {item.summary} · by{" "}
                      {item.requestedBy}
                    </p>
                  </div>
                </div>
                {item.document && (
                  <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    {formatDocMoney(item.document.total, item.document.currency)}
                  </span>
                )}
              </div>

              <div className="mt-3 rounded-lg border border-border/60 bg-background/50 px-3 py-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Draft message: </span>
                {item.draftMessage}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {item.document && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setPreviewDoc(item.document)}
                    className="h-7 cursor-pointer gap-1 border-border/75 bg-background/50 px-2.5 text-xs"
                  >
                    <Eye className="size-3.5" />
                    Preview Quote
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void handleApprove(item)}
                  className="h-7 cursor-pointer gap-1 bg-foreground px-2.5 text-xs font-medium text-background hover:bg-foreground/90"
                >
                  <Send className="size-3.5" />
                  {isBusy ? "Sending..." : "Approve & Send"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => openEdit(item)}
                  className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                >
                  <Pencil className="size-3.5" />
                  Edit & Send
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isBusy}
                  onClick={() => void handleReject(item)}
                  className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-destructive"
                >
                  <XCircle className="size-3.5" />
                  Reject / Hold
                </Button>
                {item.sourceRoute && !conversationId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => navigate(item.sourceRoute!)}
                    className="ml-auto h-7 cursor-pointer gap-1 px-2 text-xs text-primary"
                  >
                    <ExternalLink className="size-3.5" />
                    Open Source
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit & Send Dialog */}
      <Dialog open={editingItem !== null} onOpenChange={(o) => !o && setEditingItem(null)}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto bg-card">
          <DialogHeader>
            <DialogTitle>Edit & Send {editingItem?.document?.docNumber}</DialogTitle>
            <DialogDescription>
              Adjust line items, discount, or cover message before sending to{" "}
              {editingItem?.customerName}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {editItems.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs">Line Items</Label>
                <div className="grid grid-cols-12 gap-2 px-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  <span className="col-span-6">Item</span>
                  <span className="col-span-2">Qty</span>
                  <span className="col-span-4">Unit Price</span>
                </div>
                {editItems.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <Input
                      className="col-span-6 text-xs"
                      value={row.name}
                      onChange={(e) => {
                        const next = [...editItems];
                        next[idx] = { ...row, name: e.target.value };
                        setEditItems(next);
                      }}
                    />
                    <Input
                      type="number"
                      className="col-span-2 text-xs"
                      value={row.qty}
                      onChange={(e) => {
                        const qty = Math.max(1, Number(e.target.value) || 1);
                        const next = [...editItems];
                        next[idx] = { ...row, qty, total: qty * row.unitPrice };
                        setEditItems(next);
                      }}
                    />
                    <Input
                      type="number"
                      className="col-span-4 text-xs"
                      value={row.unitPrice}
                      onChange={(e) => {
                        const unitPrice = Math.max(0, Number(e.target.value) || 0);
                        const next = [...editItems];
                        next[idx] = { ...row, unitPrice, total: row.qty * unitPrice };
                        setEditItems(next);
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-xs">Discount ({editingItem?.document?.currency ?? "IDR"})</Label>
              <Input
                type="number"
                value={editDiscount}
                onChange={(e) => setEditDiscount(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            {editingItem?.document && (() => {
              const currency = editingItem.document.currency ?? "IDR";
              const subtotal = editItems.reduce((sum, r) => sum + r.qty * r.unitPrice, 0);
              const net = Math.max(0, subtotal - editDiscount);
              const taxRate = editingItem.document.taxRate ?? 0;
              const tax = Math.round(net * (taxRate / 100));
              const finalTotal = net + tax;
              return (
                <div className="space-y-1 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatDocMoney(subtotal, currency)}</span>
                  </div>
                  {editDiscount > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Discount</span>
                      <span className="font-mono tabular-nums">-{formatDocMoney(editDiscount, currency)}</span>
                    </div>
                  )}
                  {taxRate > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Tax ({taxRate}%)</span>
                      <span className="font-mono tabular-nums">{formatDocMoney(tax, currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t pt-1 font-semibold text-foreground">
                    <span>Final Total</span>
                    <span className="font-mono tabular-nums">{formatDocMoney(finalTotal, currency)}</span>
                  </div>
                </div>
              );
            })()}
            <div className="space-y-1">
              <Label className="text-xs">Message to Customer</Label>
              <Textarea
                rows={4}
                value={editMessage}
                onChange={(e) => setEditMessage(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingItem(null)}>
              Cancel
            </Button>
            <Button
              disabled={busyId === editingItem?._id}
              onClick={() => void handleSaveEditAndSend()}
              className="cursor-pointer bg-foreground text-background hover:bg-foreground/90"
            >
              <Send className="mr-1.5 size-3.5" />
              Approve & Send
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
    </>
  );
}

export default function ApprovalsQueueTab({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const navigate = useNavigate();

  return (
    <ApprovalsTwoColumn
      workspaceId={workspaceId}
      onOpenRoute={(route) =>
        navigate(normalizeWorkspaceRoute(workspaceId, route))
      }
    />
  );
}
