import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Building2,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Mail,
  Pencil,
  Plus,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  BusinessDocumentPreviewDialog,
  type BusinessDocPreviewData,
} from "@/components/business-document-preview.tsx";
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

type TemplateFormState = {
  templateId?: Id<"companyDocTemplates">;
  kind: DocKind;
  name: string;
  prefix: string;
  currency: string;
  taxRate: number;
  validityDays: number;
  headerTitle: string;
  introText: string;
  termsText: string;
  footerNote: string;
  coverMessageTemplate: string;
  isDefault: boolean;
};

const EMPTY_TEMPLATE: TemplateFormState = {
  kind: "quotation",
  name: "New Quotation Template",
  prefix: "QT",
  currency: "IDR",
  taxRate: 11,
  validityDays: 14,
  headerTitle: "OFFICIAL QUOTATION",
  introText: "Thank you for your inquiry. Please find our official quotation below:",
  termsText: "1. Prices valid for 14 days.\n2. 50% down payment upon confirmation.",
  footerNote: "Reply directly to our team if you have any questions.",
  coverMessageTemplate:
    "Hi {{customerName}}, here is your official quotation {{docNumber}} totaling {{total}} (valid until {{validUntil}}).",
  isDefault: false,
};

function buildSamplePreviewDoc(tpl: {
  kind: DocKind;
  name: string;
  prefix: string;
  currency: string;
  taxRate: number;
  validityDays: number;
  headerTitle: string;
  introText: string;
  termsText: string;
  footerNote: string;
  updatedAt: string;
  publishedHtml?: string;
  publishedCss?: string;
  publishedGoogleFonts?: string[];
  sampleMergeValues?: Array<{ key: string; value: string }>;
}): BusinessDocPreviewData {
  const subtotal = 5_000_000;
  const taxAmount = Math.round(subtotal * (tpl.taxRate / 100));
  const baseMs = new Date(tpl.updatedAt).getTime() || 1_765_400_000_000;
  return {
    docNumber: `${tpl.prefix}-2026-0001`,
    kind: tpl.kind,
    title: `Sample ${tpl.name}`,
    customerName: "Budi Santoso",
    customerCompany: "PT Maju Bersama",
    customerPhone: "+62 812-3456-7890",
    items:
      tpl.kind === "letter"
        ? []
        : [
            {
              name: "Standard Product / Service Package",
              qty: 10,
              unitPrice: 500_000,
              total: subtotal,
              unit: "pcs",
            },
          ],
    bodyText:
      tpl.kind === "letter"
        ? "We are pleased to confirm our partnership terms and look forward to working together."
        : undefined,
    currency: tpl.currency,
    subtotal,
    discount: 0,
    taxRate: tpl.taxRate,
    taxAmount,
    total: subtotal + taxAmount,
    validUntil: new Date(baseMs + tpl.validityDays * 86_400_000).toISOString().slice(0, 10),
    status: "draft",
    createdAt: tpl.updatedAt,
    headerTitle: tpl.headerTitle,
    introText: tpl.introText.replaceAll("{{customerName}}", "Budi Santoso"),
    termsText: tpl.termsText,
    footerNote: tpl.footerNote,
    publishedHtml: tpl.publishedHtml,
    publishedCss: tpl.publishedCss,
    publishedGoogleFonts: tpl.publishedGoogleFonts,
    sampleMergeValues: tpl.sampleMergeValues,
  };
}

export default function BrandTemplatesTab({
  workspaceId,
  embedded = false,
}: {
  workspaceId: Id<"workspaces">;
  embedded?: boolean;
}) {
  const data = useQuery(api.documents.getBrandAndTemplates, { workspaceId });
  const ensureStarterTemplates = useMutation(api.documents.ensureStarterTemplates);
  const upsertTemplate = useMutation(api.documents.upsertDocTemplate);
  const deleteTemplate = useMutation(api.documents.deleteDocTemplate);

  const [seeding, setSeeding] = useState(false);
  const [editingTpl, setEditingTpl] = useState<TemplateFormState | null>(null);
  const [savingTpl, setSavingTpl] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<BusinessDocPreviewData | null>(null);

  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-36 w-full rounded-xl" />
      </div>
    );
  }

  const brand = data.brandKit;
  const activePaperLogo = brand.logoLightUrl || brand.logoUrl || brand.logoDarkUrl || "";

  const handleSeedStarters = async () => {
    setSeeding(true);
    try {
      const res = await ensureStarterTemplates({ workspaceId });
      toast.success(
        res.seeded > 0
          ? `Added ${res.seeded} starter templates (Quotation, Invoice, Official Letter)`
          : "Starter templates already exist",
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not add starter templates"));
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!editingTpl) return;
    setSavingTpl(true);
    try {
      await upsertTemplate({
        workspaceId,
        templateId: editingTpl.templateId,
        kind: editingTpl.kind,
        name: editingTpl.name,
        prefix: editingTpl.prefix,
        currency: editingTpl.currency,
        taxRate: editingTpl.taxRate,
        validityDays: editingTpl.validityDays,
        headerTitle: editingTpl.headerTitle,
        introText: editingTpl.introText,
        termsText: editingTpl.termsText,
        footerNote: editingTpl.footerNote,
        coverMessageTemplate: editingTpl.coverMessageTemplate,
        isDefault: editingTpl.isDefault,
      });
      toast.success("Template saved");
      setEditingTpl(null);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save template"));
    } finally {
      setSavingTpl(false);
    }
  };

  const openSamplePreview = (tpl: (typeof data.templates)[number]) => {
    setPreviewDoc(buildSamplePreviewDoc(tpl));
  };

  return (
    <div className={embedded ? "space-y-4" : "space-y-6"}>
      {!embedded && (
        /* Inherited Company Profile Summary (managed in Settings -> Company Defaults) */
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5">
          <div className="flex min-w-0 items-center gap-3.5">
            {activePaperLogo ? (
              <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-1">
                <img src={activePaperLogo} alt={brand.companyName} className="h-full w-full object-contain" />
              </div>
            ) : (
              <div
                className="flex size-12 shrink-0 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: brand.accentColor || "#2563eb" }}
              >
                <Building2 className="size-5" />
              </div>
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-sm font-semibold">{brand.companyName}</h2>
                <Badge variant="secondary" className="text-[10px]">
                  Inherited from Settings → Company Defaults
                </Badge>
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {[brand.phone, brand.email, brand.taxId ? `Tax ID: ${brand.taxId}` : ""]
                  .filter(Boolean)
                  .join(" · ") || "Company logo, address, Tax ID, and bank details auto-fill into every template below."}
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="cursor-pointer gap-1.5 text-xs">
            <Link to={`/w/${workspaceId}/settings?tab=defaults`}>
              Edit Company Profile
              <ExternalLink className="size-3.5" />
            </Link>
          </Button>
        </div>
      )}

      {/* Document Templates */}
      <div className={embedded ? "space-y-4" : "rounded-xl border border-border bg-card p-5"}>
        <div
          className={
            embedded
              ? "flex flex-wrap items-center justify-between gap-3"
              : "flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4"
          }
        >
          <div>
            {!embedded && <h2 className="text-sm font-semibold">Master Document Templates</h2>}
            <p className={embedded ? "text-sm text-muted-foreground" : "text-xs text-muted-foreground"}>
              Standard formats your AI agents &amp; Back Office use to draft quotes, invoices, and letters.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              asChild
              size="sm"
              variant="outline"
              className="cursor-pointer gap-1 rounded-full border-primary/50 bg-primary/10 text-xs text-primary hover:bg-primary/15"
            >
              <Link to={`/w/${workspaceId}/creative-social?tab=documents`}>
                <Plus className="size-3.5" />
                Design in Studio
              </Link>
            </Button>
            {data.templates.length === 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={seeding}
                onClick={() => void handleSeedStarters()}
                className="cursor-pointer gap-1.5"
              >
                <Sparkles className="size-3.5 text-primary" />
                {seeding ? "Adding..." : "Load Starter Templates"}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => setEditingTpl({ ...EMPTY_TEMPLATE })}
              className="cursor-pointer gap-1.5"
            >
              <Plus className="size-3.5" />
              New Template
            </Button>
          </div>
        </div>

        {data.templates.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm font-medium">No document templates yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Load our ready-made Quotation, Invoice, and Official Letter templates in one click.
            </p>
            <Button
              type="button"
              size="sm"
              disabled={seeding}
              onClick={() => void handleSeedStarters()}
              className="mt-3 cursor-pointer gap-1.5"
            >
              <Sparkles className="size-3.5" />
              Load Starter Templates
            </Button>
          </div>
        ) : (
          <div className={embedded ? "@container" : "@container mt-4"}>
            <div className="grid gap-3 @[560px]:grid-cols-2">
            {data.templates.map((tpl) => {
              const Icon =
                tpl.kind === "invoice"
                  ? FileSpreadsheet
                  : tpl.kind === "letter"
                    ? Mail
                    : FileText;
              const hasPublishedVisual = Boolean(tpl.publishedHtml?.trim());
              const hasDraftVisual = Boolean(tpl.designHtml?.trim());
              return (
                <div
                  key={tpl._id}
                  className={
                    embedded
                      ? "flex flex-col justify-between rounded-lg border border-border bg-card p-4"
                      : "flex flex-col justify-between rounded-lg border border-border bg-background/60 p-4"
                  }
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Icon className="size-4 text-primary" />
                        <span className="text-sm font-semibold">{tpl.name}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        {hasPublishedVisual ? (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/50 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400"
                          >
                            Visual · Published
                          </Badge>
                        ) : hasDraftVisual ? (
                          <Badge
                            variant="outline"
                            className="border-amber-500/50 bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-400"
                          >
                            Visual · Draft only
                          </Badge>
                        ) : null}
                        <Badge variant="outline" className="text-[10px] uppercase">
                          {tpl.prefix}
                        </Badge>
                        {tpl.isDefault && (
                          <Badge className="bg-emerald-500/15 text-[10px] text-emerald-500">
                            Default
                          </Badge>
                        )}
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {tpl.currency} · Tax {tpl.taxRate}% · Valid {tpl.validityDays} days
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-border/60 pt-2.5">
                    <Link
                      to={`/w/${workspaceId}/creative-social?tab=documents&template=${tpl._id}`}
                      className="inline-flex h-7 items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-2.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/15"
                    >
                      <span>Design in Studio</span>
                      <ArrowUpRight className="size-3" />
                    </Link>
                    <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => openSamplePreview(tpl)}
                      className="h-7 cursor-pointer gap-1 px-2 text-xs"
                    >
                      <Eye className="size-3.5" />
                      Preview
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setEditingTpl({
                          templateId: tpl._id,
                          kind: tpl.kind,
                          name: tpl.name,
                          prefix: tpl.prefix,
                          currency: tpl.currency,
                          taxRate: tpl.taxRate,
                          validityDays: tpl.validityDays,
                          headerTitle: tpl.headerTitle,
                          introText: tpl.introText,
                          termsText: tpl.termsText,
                          footerNote: tpl.footerNote,
                          coverMessageTemplate: tpl.coverMessageTemplate,
                          isDefault: tpl.isDefault,
                        })
                      }
                      className="h-7 cursor-pointer gap-1 px-2 text-xs"
                    >
                      <Pencil className="size-3.5" />
                      Edit
                    </Button>
                    <ConfirmDeleteButton
                      title="Delete template?"
                      description={`Delete "${tpl.name}"? Existing generated documents will not be affected.`}
                      onConfirm={async () => {
                        await deleteTemplate({ templateId: tpl._id });
                        toast.success("Template deleted");
                      }}
                    />
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        )}
      </div>

      {/* Edit Template Dialog */}
      <Dialog open={editingTpl !== null} onOpenChange={(o) => !o && setEditingTpl(null)}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto bg-card">
          <DialogHeader>
            <DialogTitle>
              {editingTpl?.templateId ? "Edit Document Template" : "New Document Template"}
            </DialogTitle>
            <DialogDescription>
              Customize the format, tax rate, terms, and WhatsApp cover message.
            </DialogDescription>
          </DialogHeader>
          {editingTpl && (
            <div className="space-y-3 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Template Name</Label>
                  <Input
                    value={editingTpl.name}
                    onChange={(e) => setEditingTpl({ ...editingTpl, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Type</Label>
                  <select
                    value={editingTpl.kind}
                    onChange={(e) =>
                      setEditingTpl({ ...editingTpl, kind: e.target.value as DocKind })
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="quotation">Quotation</option>
                    <option value="invoice">Invoice</option>
                    <option value="letter">Official Letter</option>
                    <option value="proposal">Proposal</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Prefix</Label>
                  <Input
                    value={editingTpl.prefix}
                    onChange={(e) => setEditingTpl({ ...editingTpl, prefix: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Currency</Label>
                  <Input
                    value={editingTpl.currency}
                    onChange={(e) => setEditingTpl({ ...editingTpl, currency: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Tax %</Label>
                  <Input
                    type="number"
                    value={editingTpl.taxRate}
                    onChange={(e) =>
                      setEditingTpl({ ...editingTpl, taxRate: Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Valid Days</Label>
                  <Input
                    type="number"
                    value={editingTpl.validityDays}
                    onChange={(e) =>
                      setEditingTpl({ ...editingTpl, validityDays: Number(e.target.value) || 14 })
                    }
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Document Heading</Label>
                <Input
                  value={editingTpl.headerTitle}
                  onChange={(e) => setEditingTpl({ ...editingTpl, headerTitle: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Intro Text</Label>
                <Textarea
                  rows={2}
                  value={editingTpl.introText}
                  onChange={(e) => setEditingTpl({ ...editingTpl, introText: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Terms & Conditions</Label>
                <Textarea
                  rows={3}
                  value={editingTpl.termsText}
                  onChange={(e) => setEditingTpl({ ...editingTpl, termsText: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">
                  WhatsApp / Chat Cover Message (supports {"{{customerName}}"}, {"{{docNumber}}"}, {"{{total}}"})
                </Label>
                <Textarea
                  rows={2}
                  value={editingTpl.coverMessageTemplate}
                  onChange={(e) =>
                    setEditingTpl({ ...editingTpl, coverMessageTemplate: e.target.value })
                  }
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={editingTpl.isDefault}
                  onChange={(e) =>
                    setEditingTpl({ ...editingTpl, isDefault: e.target.checked })
                  }
                />
                Use as default template for {editingTpl.kind}
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingTpl(null)}>
              Cancel
            </Button>
            <Button disabled={savingTpl} onClick={() => void handleSaveTemplate()}>
              {savingTpl ? "Saving..." : "Save Template"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BusinessDocumentPreviewDialog
        open={previewDoc !== null}
        onOpenChange={(o) => !o && setPreviewDoc(null)}
        brandKit={brand}
        doc={previewDoc}
        workspaceId={workspaceId}
      />
    </div>
  );
}
