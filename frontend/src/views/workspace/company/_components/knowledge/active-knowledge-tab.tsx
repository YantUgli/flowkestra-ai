import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Eye, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import DocumentPreviewDialog from "@/components/document-preview-dialog.tsx";
import { VisibilityToggle } from "@/components/visibility-toggle.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

type KnowledgeDoc = Doc<"knowledgeDocs">;

function isPromotedMirror(doc: KnowledgeDoc): boolean {
  return (
    doc.sourceKind === "foundation" ||
    doc.sourceKind === "strategy_session" ||
    doc.sourceKind === "strategy_report"
  );
}

function getSourceEditUrl(workspaceId: Id<"workspaces">, doc: KnowledgeDoc): string {
  if (doc.sourceKind === "strategy_session") {
    if (doc.strategySessionId) {
      return `/w/${workspaceId}/marketing?tab=foundations&session=${encodeURIComponent(String(doc.strategySessionId))}`;
    }
    return `/w/${workspaceId}/marketing?tab=foundations`;
  }
  if (doc.sourceKind === "strategy_report") {
    return `/w/${workspaceId}/marketing?tab=foundations`;
  }
  return `/w/${workspaceId}/marketing?tab=foundations&view=playbook${
    doc.foundationStageId ? `&doc=${encodeURIComponent(doc.foundationStageId)}` : ""
  }`;
}

function getSourceName(doc: KnowledgeDoc): string {
  return doc.sourceKind === "strategy_session" || doc.sourceKind === "strategy_report"
    ? "Marketing → Strategy Room"
    : "Marketing → Foundations Playbook";
}

function SyncedBadge() {
  return (
    <Badge
      variant="outline"
      className="shrink-0 gap-1.5 border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
    >
      <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
      Synced
    </Badge>
  );
}

function PromotedGroup({
  title,
  description,
  docs,
  workspaceId,
  onPreview,
  onVisibilityChange,
}: {
  title: string;
  description: string;
  docs: KnowledgeDoc[];
  workspaceId: Id<"workspaces">;
  onPreview: (docId: Id<"knowledgeDocs">) => void;
  onVisibilityChange: (doc: KnowledgeDoc, visibility: "internal" | "external") => void;
}) {
  if (docs.length === 0) return null;

  return (
    <section className="space-y-2.5">
      <div>
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <span className="rounded-full bg-foreground/8 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {docs.length}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <ul className="space-y-2">
        {docs.map((doc) => (
          <li
            key={doc._id}
            className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3 sm:flex-nowrap"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-medium">{doc.title}</p>
                <SyncedBadge />
              </div>
              <p className="text-xs text-muted-foreground">
                {doc.charCount.toLocaleString()} characters · {doc.chunkCount}{" "}
                {doc.chunkCount === 1 ? "passage" : "passages"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <VisibilityToggle
                value={doc.visibility ?? "internal"}
                onChange={(visibility) => onVisibilityChange(doc, visibility)}
              />
              <Button
                size="sm"
                variant="ghost"
                className="cursor-pointer gap-1 text-xs"
                onClick={() => onPreview(doc._id)}
              >
                <Eye className="size-3.5" /> View
              </Button>
              <Button
                asChild
                size="sm"
                variant="ghost"
                className="cursor-pointer gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <Link to={getSourceEditUrl(workspaceId, doc)}>
                  Open <ArrowUpRight className="size-3" />
                </Link>
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ActiveKnowledgeTab({ workspaceId }: { workspaceId: Id<"workspaces"> }) {
  const docs = useQuery(api.knowledge.listDocs, { workspaceId });
  const setDocVisibility = useMutation(api.knowledge.setDocVisibility);
  const [previewDocId, setPreviewDocId] = useState<Id<"knowledgeDocs"> | null>(null);
  const previewDoc = useQuery(
    api.knowledge.getDoc,
    previewDocId ? { docId: previewDocId } : "skip",
  );

  const promotedDocs = useMemo(
    () => (docs ?? []).filter(isPromotedMirror),
    [docs],
  );

  const playbookDocs = useMemo(
    () =>
      promotedDocs.filter(
        (d) =>
          d.sourceKind === "foundation" ||
          (d.sourceKind !== "strategy_session" &&
            d.sourceKind !== "strategy_report" &&
            d.promotedModule === "marketing_playbook"),
      ),
    [promotedDocs],
  );

  const strategyDocs = useMemo(
    () =>
      promotedDocs
        .filter(
          (d) =>
            d.sourceKind === "strategy_session" ||
            d.sourceKind === "strategy_report" ||
            d.promotedModule === "strategy_room" ||
            d.promotedModule === "marketing_strategy",
        )
        .sort((a, b) => {
          const aMs = a.updatedAt ? Date.parse(a.updatedAt) : a._creationTime;
          const bMs = b.updatedAt ? Date.parse(b.updatedAt) : b._creationTime;
          const safeA = Number.isFinite(aMs) ? aMs : a._creationTime;
          const safeB = Number.isFinite(bMs) ? bMs : b._creationTime;
          return safeB - safeA;
        }),
    [promotedDocs],
  );

  const selectedListDoc = previewDocId ? promotedDocs.find((d) => d._id === previewDocId) : undefined;
  const activePreviewMeta = previewDoc ?? selectedListDoc;
  const resolvedPreviewDoc =
    previewDoc && previewDoc.content?.trim()
      ? { ...previewDoc, body: previewDoc.content }
      : previewDoc;

  const handleVisibilityChange = (doc: KnowledgeDoc, visibility: "internal" | "external") => {
    void setDocVisibility({ docId: doc._id, visibility })
      .then(() =>
        toast.success(
          visibility === "external"
            ? `"${doc.title}" is now Client-Safe (external channels can read it)`
            : `"${doc.title}" is now Internal Only`,
        ),
      )
      .catch((err) => toast.error(getErrorMessage(err, "Could not update visibility")));
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-sm font-semibold">Synced Company Knowledge</h2>
        <p className="text-xs text-muted-foreground">
          Documents and playbook cards switched to <strong>Synced</strong> across Foundations and Strategy Room appear here automatically. Turn any item back to <strong>Draft</strong> in its source room to remove it.
        </p>
      </div>

      {docs === undefined ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : promotedDocs.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Sparkles />
            </EmptyMedia>
            <EmptyTitle>No Synced documents yet</EmptyTitle>
            <EmptyDescription>
              Turn on the <strong>Synced</strong> toggle on any Strategy Room plan or Foundations Playbook card to mirror it here for your AI team.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex flex-wrap justify-center gap-2">
            <Button asChild size="sm" variant="outline" className="cursor-pointer">
              <Link to={`/w/${workspaceId}/marketing?tab=foundations`}>Open Strategy Room</Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="cursor-pointer">
              <Link to={`/w/${workspaceId}/marketing?tab=foundations&view=playbook`}>
                Open Foundations Playbook
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="space-y-6">
          <PromotedGroup
            title="Company Truth · Marketing Playbook"
            description="Synced cards from your 14-stage Foundations Playbook — treated by your AI team as current standing company truth."
            docs={playbookDocs}
            workspaceId={workspaceId}
            onPreview={setPreviewDocId}
            onVisibilityChange={handleVisibilityChange}
          />
          <PromotedGroup
            title="Current Standing Plans · Strategy Room"
            description="Whole-document plans and working sessions synced from Strategy Room — referenced by AI as your current standing position."
            docs={strategyDocs}
            workspaceId={workspaceId}
            onPreview={setPreviewDocId}
            onVisibilityChange={handleVisibilityChange}
          />
        </div>
      )}

      <DocumentPreviewDialog
        open={previewDocId !== null}
        onOpenChange={(open) => !open && setPreviewDocId(null)}
        doc={resolvedPreviewDoc}
        subtitle={
          activePreviewMeta
            ? `Synced from ${getSourceName(activePreviewMeta)} (read-only in Vault)`
            : "Synced Company Knowledge"
        }
        badges={<SyncedBadge />}
        banner={
          activePreviewMeta ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/20 bg-emerald-500/[0.06] px-5 py-2.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2 text-foreground/85">
                <span
                  className="size-1.5 shrink-0 rounded-full bg-emerald-500"
                  aria-hidden="true"
                />
                <span>
                  Synced from {getSourceName(activePreviewMeta)}. Edit or toggle back to Draft there.
                </span>
              </div>
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-7 shrink-0 border-emerald-500/30 bg-background/80 px-2.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-800 dark:text-emerald-300 dark:hover:text-emerald-200"
              >
                <Link
                  to={getSourceEditUrl(workspaceId, activePreviewMeta)}
                  onClick={() => setPreviewDocId(null)}
                >
                  Open in source →
                </Link>
              </Button>
            </div>
          ) : undefined
        }
      />
    </div>
  );
}
