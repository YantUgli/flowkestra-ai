import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useParams } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  BookOpen,
  ChevronDown,
  ExternalLink,
  Eye,
  FileText,
  FolderKanban,
  LayoutTemplate,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import DocumentPreviewDialog from "@/components/document-preview-dialog.tsx";
import DocumentUploadDialog from "@/components/document-upload-dialog.tsx";
import { VisibilityToggle } from "@/components/visibility-toggle.tsx";
import { formatFileSize } from "@/lib/document-parser.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { useAgentDraft } from "../_lib/use-agent-draft.ts";
import SectionCard from "../_components/section-card.tsx";

type VaultScopeState = {
  assignedDocIds: Id<"knowledgeDocs">[] | undefined;
  assignedSopIds: Id<"sops">[] | undefined;
  assignedTemplateIds: Id<"companyDocTemplates">[] | undefined;
};

function formatTemplateKind(kind: string): string {
  switch (kind) {
    case "quotation":
      return "Quotation";
    case "invoice":
      return "Invoice";
    case "proposal":
      return "Proposal";
    case "letter":
      return "Letter";
    default:
      return kind ? kind[0].toUpperCase() + kind.slice(1) : "Template";
  }
}

function VisibilityBadge({ visibility }: { visibility?: "internal" | "external" }) {
  const isExternal = visibility === "external";
  return (
    <Badge
      variant="outline"
      className={cn(
        "shrink-0 text-[10px]",
        isExternal
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : "text-muted-foreground",
      )}
    >
      {isExternal ? "Client-Safe" : "Internal"}
    </Badge>
  );
}

export default function FilesSection() {
  const { workspaceId, agentId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const id = agentId as Id<"agents">;
  const { agent } = useAgentDraft();
  const isProjectAgent = agent.scope === "project";

  const data = useQuery(api.agent_files.listFiles, { agentId: id });
  const channelsView = useQuery(
    api.channels.getAgentChannelsView,
    isProjectAgent ? "skip" : { agentId: id },
  );
  const workspaceSops = useQuery(api.sops.list, isProjectAgent ? "skip" : { workspaceId: wsId });
  const brandAndTemplates = useQuery(
    api.documents.getBrandAndTemplates,
    isProjectAgent ? "skip" : { workspaceId: wsId },
  );
  const addAgentDoc = useMutation(api.agent_files.addAgentDoc);
  const removeAgentDoc = useMutation(api.agent_files.removeAgentDoc);
  const setAgentDocVisibility = useMutation(api.agent_files.setAgentDocVisibility);
  const updateVaultAssignments = useMutation(api.agents.updateVaultAssignments);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [extraFilesOpen, setExtraFilesOpen] = useState(false);
  const [optimisticVault, setOptimisticVault] = useState<{
    agentId: Id<"agents">;
    state: VaultScopeState;
  } | null>(null);
  const [savingVault, setSavingVault] = useState(false);
  const saveSeqRef = useRef(0);
  const [preview, setPreview] = useState<
    { kind: "company"; id: Id<"knowledgeDocs"> } | { kind: "agent"; id: Id<"agentDocs"> } | null
  >(null);

  const companyPreviewDoc = useQuery(
    api.knowledge.getDoc,
    preview?.kind === "company" ? { docId: preview.id } : "skip",
  );
  const agentPreviewDoc = useQuery(
    api.agent_files.getAgentDoc,
    preview?.kind === "agent" ? { docId: preview.id } : "skip",
  );
  const previewDoc = preview?.kind === "company" ? companyPreviewDoc : agentPreviewDoc;

  const canEdit = data?.canEdit ?? true;

  const companyDocs = useMemo(() => data?.companyDocs ?? [], [data?.companyDocs]);
  const activeSops = useMemo(
    () => (workspaceSops ?? []).filter((sop) => sop.status === "active"),
    [workspaceSops],
  );
  const templates = useMemo(
    () => brandAndTemplates?.templates ?? [],
    [brandAndTemplates?.templates],
  );
  const vaultLoading =
    data === undefined || workspaceSops === undefined || brandAndTemplates === undefined;

  const serverAssignments = useMemo<VaultScopeState>(
    () => ({
      assignedDocIds: agent.assignedDocIds,
      assignedSopIds: agent.assignedSopIds,
      assignedTemplateIds: agent.assignedTemplateIds,
    }),
    [agent.assignedDocIds, agent.assignedSopIds, agent.assignedTemplateIds],
  );
  const currentAssignments =
    optimisticVault && optimisticVault.agentId === id ? optimisticVault.state : serverAssignments;

  const isVaultScoped =
    currentAssignments.assignedDocIds !== undefined ||
    currentAssignments.assignedSopIds !== undefined ||
    currentAssignments.assignedTemplateIds !== undefined;

  const selectedDocIds = useMemo(() => {
    const valid = new Set(companyDocs.map((doc) => doc._id));
    if (currentAssignments.assignedDocIds === undefined) {
      return companyDocs.map((doc) => doc._id);
    }
    return currentAssignments.assignedDocIds.filter((docId) => valid.has(docId));
  }, [companyDocs, currentAssignments.assignedDocIds]);

  const selectedSopIds = useMemo(() => {
    const valid = new Set(activeSops.map((sop) => sop._id));
    if (currentAssignments.assignedSopIds === undefined) {
      return activeSops.map((sop) => sop._id);
    }
    return currentAssignments.assignedSopIds.filter((sopId) => valid.has(sopId));
  }, [activeSops, currentAssignments.assignedSopIds]);

  const selectedTemplateIds = useMemo(() => {
    const valid = new Set(templates.map((tpl) => tpl._id));
    if (currentAssignments.assignedTemplateIds === undefined) {
      return [] as Id<"companyDocTemplates">[];
    }
    return currentAssignments.assignedTemplateIds.filter((tplId) => valid.has(tplId));
  }, [templates, currentAssignments.assignedTemplateIds]);

  const selectedDocIdSet = useMemo(() => new Set(selectedDocIds), [selectedDocIds]);
  const selectedSopIdSet = useMemo(() => new Set(selectedSopIds), [selectedSopIds]);
  const selectedTemplateIdSet = useMemo(() => new Set(selectedTemplateIds), [selectedTemplateIds]);

  const commitVaultUpdate = async (
    nextState: VaultScopeState,
    payload: {
      assignedDocIds?: Id<"knowledgeDocs">[] | null;
      assignedSopIds?: Id<"sops">[] | null;
      assignedTemplateIds?: Id<"companyDocTemplates">[] | null;
    },
  ) => {
    const seq = ++saveSeqRef.current;
    setOptimisticVault({ agentId: id, state: nextState });
    setSavingVault(true);
    try {
      await updateVaultAssignments({ agentId: id, ...payload });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update Company Vault access"));
    } finally {
      if (saveSeqRef.current === seq) {
        setOptimisticVault(null);
        setSavingVault(false);
      }
    }
  };

  const handleSwitchToAllVault = () => {
    if (!canEdit || !isVaultScoped) return;
    void commitVaultUpdate(
      {
        assignedDocIds: undefined,
        assignedSopIds: undefined,
        assignedTemplateIds: undefined,
      },
      {
        assignedDocIds: null,
        assignedSopIds: null,
        assignedTemplateIds: null,
      },
    );
  };

  const handleSwitchToSelectedVault = () => {
    if (!canEdit || isVaultScoped || vaultLoading) return;
    const nextDocIds = selectedDocIds;
    const nextSopIds = selectedSopIds;
    const nextTemplateIds = selectedTemplateIds;
    void commitVaultUpdate(
      {
        assignedDocIds: nextDocIds,
        assignedSopIds: nextSopIds,
        assignedTemplateIds: nextTemplateIds,
      },
      {
        assignedDocIds: nextDocIds,
        assignedSopIds: nextSopIds,
        assignedTemplateIds: nextTemplateIds,
      },
    );
  };

  const handleToggleDoc = (docId: Id<"knowledgeDocs">) => {
    if (!canEdit) return;
    const nextDocIds = selectedDocIdSet.has(docId)
      ? selectedDocIds.filter((existing) => existing !== docId)
      : [...selectedDocIds, docId];
    void commitVaultUpdate(
      {
        ...currentAssignments,
        assignedDocIds: nextDocIds,
      },
      { assignedDocIds: nextDocIds },
    );
  };

  const handleToggleSop = (sopId: Id<"sops">) => {
    if (!canEdit) return;
    const nextSopIds = selectedSopIdSet.has(sopId)
      ? selectedSopIds.filter((existing) => existing !== sopId)
      : [...selectedSopIds, sopId];
    void commitVaultUpdate(
      {
        ...currentAssignments,
        assignedSopIds: nextSopIds,
      },
      { assignedSopIds: nextSopIds },
    );
  };

  const handleToggleTemplate = (templateId: Id<"companyDocTemplates">) => {
    if (!canEdit) return;
    const nextTemplateIds = selectedTemplateIdSet.has(templateId)
      ? selectedTemplateIds.filter((existing) => existing !== templateId)
      : [...selectedTemplateIds, templateId];
    void commitVaultUpdate(
      {
        ...currentAssignments,
        assignedTemplateIds: nextTemplateIds,
      },
      { assignedTemplateIds: nextTemplateIds },
    );
  };

  const externalChannelNames = (() => {
    if (isProjectAgent || !channelsView) return [] as string[];
    const names = new Set<string>();
    for (const ch of channelsView.workspaceChannels) {
      if (ch.isAllowed && ch.label?.trim()) {
        names.add(ch.label.trim());
      }
    }
    if (channelsView.dedicatedChannel) {
      names.add(channelsView.dedicatedChannel.label?.trim() || `${agent.name} Private Line`);
    }
    const widgets = (channelsView as { chatbotWidgets?: Array<{ name?: string }> }).chatbotWidgets;
    if (Array.isArray(widgets)) {
      for (const bot of widgets) {
        if (bot.name?.trim()) {
          names.add(bot.name.trim());
        }
      }
    }
    return [...names];
  })();

  const visibilityWarning =
    externalChannelNames.length > 0
      ? `${agent.name} answers external channels (${externalChannelNames.join(", ")}). Leave files as Internal Only to keep them private from customers — switch to Client-Safe only for info you are happy to share publicly.`
      : undefined;

  const handleRemove = async (docId: Id<"agentDocs">, title: string) => {
    try {
      await removeAgentDoc({ docId });
      toast.success(`Removed "${title}"`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not remove file"));
    }
  };

  return (
    <div className="space-y-4">
      <Tabs defaultValue="reference">
        <TabsList>
          <TabsTrigger value="reference" className="cursor-pointer">
            Reference
          </TabsTrigger>
          <TabsTrigger value="produced" className="cursor-pointer">
            Produced {data && data.producedItems.length > 0 ? `(${data.producedItems.length})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="reference" className="space-y-4 pt-2">
          {/* Company Vault Access (hidden for isolated Project-Built Agents) */}
          {!isProjectAgent && (
            <SectionCard
              title="Company Vault"
              hint="Choose whether this agent inherits your whole Company Vault or only selected documents, guides, and templates."
              action={
                <div
                  role="radiogroup"
                  aria-label="Company Vault access scope"
                  className="inline-flex items-center rounded-lg border border-border/70 bg-muted/40 p-0.5 text-xs"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!isVaultScoped}
                    disabled={!canEdit || vaultLoading}
                    onClick={handleSwitchToAllVault}
                    className={cn(
                      "cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                      !isVaultScoped
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    All Company Vault
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isVaultScoped}
                    disabled={!canEdit || vaultLoading}
                    onClick={handleSwitchToSelectedVault}
                    className={cn(
                      "cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                      isVaultScoped
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Selected items only
                  </button>
                </div>
              }
            >
              {data === undefined ? (
                <Skeleton className="h-14 w-full" />
              ) : !isVaultScoped ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {savingVault
                        ? "Saving…"
                        : [
                            `Inheriting ${companyDocs.length} ${companyDocs.length === 1 ? "doc" : "docs"}`,
                            workspaceSops !== undefined
                              ? `${activeSops.length} active ${activeSops.length === 1 ? "guide" : "guides"}`
                              : null,
                            brandAndTemplates !== undefined
                              ? `${templates.length} ${templates.length === 1 ? "template" : "templates"} available`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                    </span>
                    <Link
                      to={`/w/${wsId}/knowledge?tab=docs`}
                      className="font-medium text-primary hover:underline"
                    >
                      Manage in Company Vault →
                    </Link>
                  </div>

                  {companyDocs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No files in Company Vault yet. Documents uploaded in Company Vault appear here
                      automatically.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {companyDocs.map((doc) => {
                        const ext = doc.fileName?.split(".").pop()?.toUpperCase();
                        return (
                          <li
                            key={doc._id}
                            className="flex items-center justify-between gap-3 rounded-lg border bg-background/60 p-3"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <BookOpen className="size-4 shrink-0 text-primary" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="truncate text-sm font-medium">{doc.title}</p>
                                  {ext && (
                                    <Badge variant="outline" className="shrink-0 text-[10px]">
                                      {ext}
                                    </Badge>
                                  )}
                                  <Badge variant="secondary" className="shrink-0 text-[10px]">
                                    Inherited
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                  {doc.charCount.toLocaleString()} chars · {doc.chunkCount} passages
                                </p>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setPreview({ kind: "company", id: doc._id })}
                              className="cursor-pointer gap-1 text-xs"
                            >
                              <Eye className="size-3.5" /> View
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {savingVault
                        ? "Saving changes…"
                        : "Pick the exact Company Vault items this agent should use. Changes save automatically."}
                    </span>
                    <Link
                      to={`/w/${wsId}/knowledge?tab=docs`}
                      className="font-medium text-primary hover:underline"
                    >
                      Manage in Company Vault →
                    </Link>
                  </div>

                  {/* 1. Documents */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-medium text-muted-foreground">Documents</h3>
                      <span className="text-xs text-muted-foreground">
                        {selectedDocIds.length} of {companyDocs.length} selected
                      </span>
                    </div>
                    {companyDocs.length === 0 ? (
                      <p className="rounded-lg border border-dashed px-3 py-2.5 text-xs text-muted-foreground">
                        No documents in Company Vault yet.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {companyDocs.map((doc) => {
                          const checked = selectedDocIdSet.has(doc._id);
                          const ext = doc.fileName?.split(".").pop()?.toUpperCase();
                          return (
                            <li
                              key={doc._id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/60 px-3 py-2 transition-colors hover:bg-foreground/5"
                            >
                              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                                <Checkbox
                                  checked={checked}
                                  disabled={!canEdit}
                                  onCheckedChange={() => handleToggleDoc(doc._id)}
                                />
                                <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                                <span className="truncate text-sm font-medium text-foreground">
                                  {doc.title}
                                </span>
                                {ext && (
                                  <Badge variant="outline" className="shrink-0 text-[10px]">
                                    {ext}
                                  </Badge>
                                )}
                              </label>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <VisibilityBadge visibility={doc.visibility} />
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setPreview({ kind: "company", id: doc._id })}
                                  className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                                >
                                  <Eye className="size-3.5" /> View
                                </Button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* 2. Guides & Playbooks */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-medium text-muted-foreground">
                        Guides &amp; Playbooks
                      </h3>
                      {workspaceSops !== undefined && (
                        <span className="text-xs text-muted-foreground">
                          {selectedSopIds.length} of {activeSops.length} selected
                        </span>
                      )}
                    </div>
                    {workspaceSops === undefined ? (
                      <Skeleton className="h-10 w-full" />
                    ) : activeSops.length === 0 ? (
                      <p className="rounded-lg border border-dashed px-3 py-2.5 text-xs text-muted-foreground">
                        No active guides in Company Vault yet.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {activeSops.map((sop) => {
                          const checked = selectedSopIdSet.has(sop._id);
                          return (
                            <li
                              key={sop._id}
                              className="rounded-lg border border-border/60 bg-background/60 px-3 py-2 transition-colors hover:bg-foreground/5"
                            >
                              <label className="flex cursor-pointer items-center justify-between gap-3">
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                  <Checkbox
                                    checked={checked}
                                    disabled={!canEdit}
                                    onCheckedChange={() => handleToggleSop(sop._id)}
                                  />
                                  <BookOpen className="size-3.5 shrink-0 text-muted-foreground" />
                                  <span className="truncate text-sm font-medium text-foreground">
                                    {sop.title}
                                  </span>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  {sop.department && (
                                    <Badge
                                      variant="secondary"
                                      className="max-w-32 truncate text-[10px] font-normal"
                                    >
                                      {sop.department}
                                    </Badge>
                                  )}
                                  <VisibilityBadge visibility={sop.visibility} />
                                </div>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* 3. Document Templates */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-medium text-muted-foreground">
                        Document Templates
                      </h3>
                      {brandAndTemplates !== undefined && (
                        <span className="text-xs text-muted-foreground">
                          {selectedTemplateIds.length} of {templates.length} selected
                        </span>
                      )}
                    </div>
                    {brandAndTemplates === undefined ? (
                      <Skeleton className="h-10 w-full" />
                    ) : templates.length === 0 ? (
                      <p className="rounded-lg border border-dashed px-3 py-2.5 text-xs text-muted-foreground">
                        No document templates created yet.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {templates.map((tpl) => {
                          const checked = selectedTemplateIdSet.has(tpl._id);
                          return (
                            <li
                              key={tpl._id}
                              className="rounded-lg border border-border/60 bg-background/60 px-3 py-2 transition-colors hover:bg-foreground/5"
                            >
                              <label className="flex cursor-pointer items-center justify-between gap-3">
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                  <Checkbox
                                    checked={checked}
                                    disabled={!canEdit}
                                    onCheckedChange={() => handleToggleTemplate(tpl._id)}
                                  />
                                  <LayoutTemplate className="size-3.5 shrink-0 text-muted-foreground" />
                                  <span className="truncate text-sm font-medium text-foreground">
                                    {tpl.name}
                                  </span>
                                </div>
                                <Badge variant="outline" className="shrink-0 text-[10px]">
                                  {formatTemplateKind(tpl.kind)}
                                </Badge>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </SectionCard>
          )}

          {/* Agent-Specific Reference Files */}
          {data === undefined ? (
            <Skeleton className="h-14 w-full" />
          ) : data.agentDocs.length === 0 ? (
            <Collapsible
              open={extraFilesOpen}
              onOpenChange={setExtraFilesOpen}
              className="rounded-lg border bg-card"
            >
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-5 py-3.5 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span>Agent-only extra files (optional)</span>
                  <ChevronDown
                    className={cn(
                      "size-4 shrink-0 text-muted-foreground transition-transform",
                      extraFilesOpen && "rotate-180",
                    )}
                  />
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent className="border-t px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
                    Most files belong in Company Vault so your whole AI team can share them. Only
                    upload here if a file is private to this agent.
                  </p>
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setUploadOpen(true)}
                      className="cursor-pointer gap-1.5 text-xs"
                    >
                      <Plus className="size-3.5" /> Add file
                    </Button>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>
          ) : (
            <SectionCard
              title="Agent-only extra files"
              hint="Extra PDF, Word, Excel, CSV, or plain text files private to this agent."
              action={
                canEdit ? (
                  <Button
                    size="sm"
                    onClick={() => setUploadOpen(true)}
                    className="cursor-pointer gap-1"
                  >
                    <Plus className="size-3.5" /> Add file
                  </Button>
                ) : undefined
              }
            >
              <ul className="space-y-2">
                {data.agentDocs.map((doc) => {
                  const ext = doc.fileName?.split(".").pop()?.toUpperCase();
                  const sizeLabel = formatFileSize(doc.fileSize);
                  return (
                    <li
                      key={doc._id}
                      className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <FileText className="size-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-medium">{doc.title}</p>
                            {ext && (
                              <Badge variant="secondary" className="shrink-0 text-[10px]">
                                {ext}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {sizeLabel ? `${sizeLabel} · ` : ""}
                            {doc.charCount.toLocaleString()} chars · {doc.chunkCount} passages
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <VisibilityToggle
                          value={doc.visibility ?? "internal"}
                          disabled={!canEdit}
                          onChange={(visibility) => {
                            void setAgentDocVisibility({ docId: doc._id, visibility })
                              .then(() =>
                                toast.success(
                                  visibility === "external"
                                    ? `"${doc.title}" is now Client-Safe`
                                    : `"${doc.title}" is now Internal Only`,
                                ),
                              )
                              .catch((err) =>
                                toast.error(getErrorMessage(err, "Could not update visibility")),
                              );
                          }}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setPreview({ kind: "agent", id: doc._id })}
                          className="cursor-pointer gap-1 text-xs"
                        >
                          <Eye className="size-3.5" /> View
                        </Button>
                        {canEdit && (
                          <ConfirmDeleteButton
                            itemName={doc.title}
                            itemType="reference file"
                            className="size-8 cursor-pointer text-muted-foreground hover:text-destructive"
                            onConfirm={() => handleRemove(doc._id, doc.title)}
                          />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </SectionCard>
          )}
        </TabsContent>

        <TabsContent value="produced" className="pt-2">
          {data === undefined ? (
            <Skeleton className="h-24 w-full" />
          ) : data.producedItems.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FolderKanban />
                </EmptyMedia>
                <EmptyTitle>No produced files yet</EmptyTitle>
                <EmptyDescription>
                  Documents and deliverables created in Project Suites where this agent participates will appear here.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="space-y-2">
              {data.producedItems.map((item) => (
                <li
                  key={item._id}
                  className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium">{item.title}</p>
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {item.kind}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Suite: {item.roomName} · Updated{" "}
                      {formatDistanceToNow(new Date(item.updatedAt), { addSuffix: true })}
                    </p>
                  </div>
                  <Button asChild size="sm" variant="outline" className="shrink-0 gap-1 text-xs">
                    <Link to={`/w/${wsId}/rooms/${item.roomId}`}>
                      Open Suite <ExternalLink className="size-3" />
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>

      <DocumentPreviewDialog
        open={preview !== null}
        onOpenChange={(open) => !open && setPreview(null)}
        doc={previewDoc}
        subtitle={
          preview?.kind === "company"
            ? "Inherited from Company Vault"
            : "Agent-specific reference file"
        }
      />

      <DocumentUploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        title="Add agent reference file"
        description="Upload PDF, Word (.docx), Excel (.xlsx/.csv), Markdown, or text files — or paste notes for this agent."
        visibilityWarning={visibilityWarning}
        onSave={async (payload) => {
          await addAgentDoc({
            agentId: id,
            ...payload,
            visibility: payload.visibility ?? "internal",
          });
        }}
      />
    </div>
  );
}
