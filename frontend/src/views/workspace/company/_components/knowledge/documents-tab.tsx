import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { Eye, FileText, Plus, Shield, Users } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { KNOWLEDGE_LIMITS } from "@/convex/lib/knowledge.ts";
import { PLANS } from "@/convex/lib/plans.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import DocumentPreviewDialog from "@/components/document-preview-dialog.tsx";
import DocumentUploadDialog from "@/components/document-upload-dialog.tsx";
import { VisibilityToggle } from "@/components/visibility-toggle.tsx";
import { formatFileSize } from "@/lib/document-parser.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  COMPANY_SCOPE_OPTIONS,
  getAccessScopeLabel,
  type CompanyScopeOption,
} from "./memory-console-types.ts";

export default function DocumentsTab({ workspaceId }: { workspaceId: Id<"workspaces"> }) {
  const docs = useQuery(api.knowledge.listDocs, { workspaceId });
  const perms = useQuery(api.knowledge.getPermissions, { workspaceId });
  const isAdmin = perms?.isAdmin ?? false;
  const manualDocs = docs?.filter((d) => !d.sourceKind || d.sourceKind === "manual");
  const billing = useQuery(api.billing.get, { workspaceId });
  const maxDocs = billing
    ? (PLANS[billing.plan].limits.knowledgeDocs ?? KNOWLEDGE_LIMITS.maxDocs)
    : KNOWLEDGE_LIMITS.maxDocs;
  const addDoc = useMutation(api.knowledge.addDoc);
  const removeDoc = useMutation(api.knowledge.removeDoc);
  const setDocVisibility = useMutation(api.knowledge.setDocVisibility);
  const setDocAccessScope = useMutation(api.knowledge.setDocAccessScope);
  const [adding, setAdding] = useState(false);
  const [previewDocId, setPreviewDocId] = useState<Id<"knowledgeDocs"> | null>(null);
  const previewDoc = useQuery(
    api.knowledge.getDoc,
    previewDocId ? { docId: previewDocId } : "skip",
  );

  const handleRemove = async (docId: Id<"knowledgeDocs">) => {
    try {
      await removeDoc({ docId });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete the document"));
    }
  };

  const atDocLimit = manualDocs !== undefined && manualDocs.length >= maxDocs;

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">
              Documents{manualDocs ? ` (${manualDocs.length}/${maxDocs})` : ""}
            </h2>
            <p className="text-xs text-muted-foreground">
              Policies, price lists, and reference files your agents search automatically when answering questions.
            </p>
          </div>
          {atDocLimit && billing?.plan === "free" ? (
            <Button asChild size="sm" className="cursor-pointer">
              <Link to={`/w/${workspaceId}/settings?tab=billing`}>
                Upgrade to add more
              </Link>
            </Button>
          ) : (
            <Button
              size="sm"
              className="cursor-pointer"
              disabled={atDocLimit}
              title={atDocLimit ? `Document limit reached (${maxDocs}). Upgrade to add more.` : undefined}
              onClick={() => setAdding(true)}
            >
              <Plus className="size-4" /> Add document
            </Button>
          )}
        </div>
        {manualDocs !== undefined && manualDocs.length >= maxDocs && billing?.plan === "free" && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs">
            <span>
              You&apos;ve reached your <strong>Free Plan</strong> limit ({maxDocs} documents). Upgrade to expand your Company Vault.
            </span>
            <Button asChild size="sm" className="h-7 shrink-0 px-2.5 text-xs">
              <Link to={`/w/${workspaceId}/settings?tab=billing`}>Upgrade →</Link>
            </Button>
          </div>
        )}
        {manualDocs === undefined ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : manualDocs.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileText />
              </EmptyMedia>
              <EmptyTitle>No documents yet</EmptyTitle>
              <EmptyDescription>Add a policy, price list or FAQ so agents can answer from it.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm" className="cursor-pointer" onClick={() => setAdding(true)}>
                <Plus className="size-4" /> Add document
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <ul className="space-y-2">
            {manualDocs.map((d) => {
              const ext = d.fileName?.split(".").pop()?.toUpperCase();
              const sizeLabel = formatFileSize(d.fileSize);
              const docScope = (d.accessScope ?? "org") as string;
              const docDept = "department" in d ? (d.department as string | undefined) : undefined;
              return (
                <li
                  key={d._id}
                  className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3"
                >
                  <FileText className="size-4 shrink-0 text-primary" />
                  <div className="min-w-40 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium">{d.title}</p>
                      {ext && (
                        <Badge variant="secondary" className="shrink-0 text-[10px]">
                          {ext}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {sizeLabel ? `${sizeLabel} · ` : ""}
                      {d.charCount.toLocaleString()} characters · {d.chunkCount} {d.chunkCount === 1 ? "passage" : "passages"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isAdmin && docScope !== "private" ? (
                      <Select
                        value={docScope}
                        onValueChange={(next) => {
                          const nextScope = next as CompanyScopeOption;
                          void setDocAccessScope({
                            docId: d._id,
                            accessScope: nextScope,
                            department: nextScope === "team" ? docDept : undefined,
                          })
                            .then(() =>
                              toast.success(
                                `"${d.title}" is now visible to ${getAccessScopeLabel(nextScope, docDept)}`,
                              ),
                            )
                            .catch((err) =>
                              toast.error(getErrorMessage(err, "Could not update who can see this")),
                            );
                        }}
                      >
                        <SelectTrigger
                          size="sm"
                          aria-label={`Who can see ${d.title}`}
                          title="Who can see this document"
                          className="h-6 w-auto gap-1 rounded-full border-border/80 bg-background px-2.5 py-0 text-[11px] font-medium text-muted-foreground shadow-none hover:border-primary/40 hover:bg-foreground/5 hover:text-foreground data-[size=sm]:h-6 [&_svg]:size-3"
                        >
                          {docScope === "restricted" ? (
                            <Shield className="size-2.5 shrink-0" />
                          ) : docScope === "team" ? (
                            <Users className="size-2.5 shrink-0" />
                          ) : null}
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {COMPANY_SCOPE_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className="text-xs">
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge
                        variant="outline"
                        className="h-6 shrink-0 gap-1 rounded-full px-2 text-[10px] font-normal text-muted-foreground"
                      >
                        {docScope === "restricted" || docScope === "private" ? (
                          <Shield className="size-2.5" />
                        ) : docScope === "team" ? (
                          <Users className="size-2.5" />
                        ) : null}
                        {getAccessScopeLabel(docScope, docDept)}
                      </Badge>
                    )}
                    <VisibilityToggle
                      value={d.visibility ?? "internal"}
                      onChange={(visibility) => {
                        void setDocVisibility({ docId: d._id, visibility })
                          .then(() =>
                            toast.success(
                              visibility === "external"
                                ? `"${d.title}" is now Client-Safe (external channels can read it)`
                                : `"${d.title}" is now Internal Only`,
                            ),
                          )
                          .catch((err) => toast.error(getErrorMessage(err, "Could not update visibility")));
                      }}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      className="cursor-pointer gap-1 text-xs"
                      onClick={() => setPreviewDocId(d._id)}
                    >
                      <Eye className="size-3.5" /> View
                    </Button>
                    <ConfirmDeleteButton
                      itemName={d.title}
                      itemType="company document"
                      onConfirm={() => handleRemove(d._id)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <DocumentUploadDialog
        open={adding}
        onOpenChange={setAdding}
        title="Add company knowledge document"
        description="Upload PDF, Word (.docx), Excel (.xlsx/.csv), Markdown, or text files — or paste content directly."
        onSave={async (payload) => {
          await addDoc({ workspaceId, ...payload });
        }}
      />

      <DocumentPreviewDialog
        open={previewDocId !== null}
        onOpenChange={(open) => !open && setPreviewDocId(null)}
        doc={previewDoc}
        subtitle="Company Knowledge & Memory (inherited by all agents)"
      />
    </div>
  );
}
