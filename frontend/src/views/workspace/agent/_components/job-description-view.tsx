import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileText,
  LayoutTemplate,
  Pencil,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { cleanRoleBriefSummary } from "@/convex/lib/agent_channels.ts";
import { findIntegration, getIntegrationAccessLabel } from "@/convex/lib/integrations.ts";
import type { AgentDuty } from "@/convex/schema/agents.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";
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
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { useAgentDraft, type AgentConfig } from "../_lib/use-agent-draft.ts";

export type JobDescriptionViewProps = {
  workspaceId: Id<"workspaces">;
  roomId?: Id<"rooms">;
  onAskChief?: (prefill: string) => void;
};

type DisplayAccessItem = {
  key: string;
  label: string;
  accessLabel: string;
  isKnowledgeBase: boolean;
};

function formatRoleLabel(role: string): string {
  return role ? role[0].toUpperCase() + role.slice(1) : "";
}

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

function describeSchedulePreset(preset: string): string {
  switch (preset) {
    case "weekdays-9":
      return "every weekday at 9:00 AM";
    case "mondays-9":
      return "every Monday at 9:00 AM";
    case "biweekly-fri":
      return "every other Friday";
    case "monthly-1":
      return "monthly on the 1st";
    case "hourly":
      return "every hour";
    case "every-15":
      return "every 15 minutes";
    default:
      return "on schedule";
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatIntegrationLabel(slug: string, fallbackName: string): string {
  if (slug === "web" || fallbackName.trim().toLowerCase() === "web") {
    return "Web Search";
  }
  return fallbackName;
}

function stripMarkdownSections(raw: string): string {
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "";

  const withoutInline = normalized.replace(/\s+#{2,6}\s+[\s\S]*$/, "").trim();
  const lines = withoutInline.split("\n");
  const kept: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#{2,6}\s+/.test(trimmed)) {
      break;
    }
    if (/^#\s+/.test(trimmed)) {
      continue;
    }
    if (trimmed) {
      kept.push(trimmed);
    }
  }

  return kept.join(" ").trim();
}

function cleanExecutiveText(
  raw: string | null | undefined,
  agentName: string,
  maxLen = 240,
): string {
  if (!raw) return "";
  const stripped = stripMarkdownSections(raw);
  if (!stripped) return "";

  let cleaned = cleanRoleBriefSummary(stripped, "");
  if (!cleaned) return "";

  const escapedName = escapeRegExp(agentName.trim());
  if (escapedName) {
    cleaned = cleaned.replace(
      new RegExp(`^you\\s+are\\s+${escapedName},\\s*(?:the\\s+user's\\s+|an?\\s+|the\\s+)?`, "i"),
      "",
    );
  }
  cleaned = cleaned
    .replace(/^you\s+are\s+[^,.\n]{1,80},\s*(?:the\s+user's\s+|an?\s+|the\\s+)?/i, "")
    .replace(/\bbuilt-in\s+/gi, "")
    .replace(/\bGROWTH\s+AGENT\b/gi, "your workspace")
    .replace(/^[-–—:\s]+/, "")
    .trim();

  if (cleaned && /^[a-z]/.test(cleaned)) {
    cleaned = cleaned[0].toUpperCase() + cleaned.slice(1);
  }

  if (cleaned.length > maxLen) {
    const slice = cleaned.slice(0, maxLen - 1);
    const lastSpace = slice.lastIndexOf(" ");
    cleaned = `${(lastSpace > maxLen * 0.6 ? slice.slice(0, lastSpace) : slice).trim()}…`;
  }
  return cleaned;
}

type InlineEditableTextProps = {
  label: string;
  value: string;
  displayValue?: string;
  placeholder: string;
  multiline?: boolean;
  maxLength?: number;
  onSave: (nextValue: string) => Promise<void>;
};

function InlineEditableText({
  label,
  value,
  displayValue,
  placeholder,
  multiline = true,
  maxLength = 500,
  onSave,
}: InlineEditableTextProps) {
  const [editing, setEditing] = useState(false);
  const [localValue, setLocalValue] = useState(value);
  const [saving, setSaving] = useState(false);
  const closingRef = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
    }
  }, [editing]);

  const shownText = displayValue !== undefined ? displayValue : value;
  const isEmpty = !shownText.trim();

  const startEditing = () => {
    closingRef.current = false;
    setLocalValue(value);
    setEditing(true);
  };

  const cancelEditing = () => {
    closingRef.current = true;
    setLocalValue(value);
    setEditing(false);
  };

  const commitEditing = async () => {
    if (closingRef.current || saving) return;
    closingRef.current = true;
    const trimmed = localValue.trim();
    if (trimmed === value.trim()) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onSave(trimmed);
    } finally {
      setSaving(false);
      setEditing(false);
    }
  };

  if (editing) {
    return (
      <div className="space-y-1.5">
        {multiline ? (
          <textarea
            ref={(el) => {
              inputRef.current = el;
            }}
            aria-label={label}
            value={localValue}
            maxLength={maxLength}
            disabled={saving}
            rows={2}
            placeholder={placeholder}
            onChange={(e) => setLocalValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                cancelEditing();
              } else if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void commitEditing();
              }
            }}
            onBlur={() => {
              void commitEditing();
            }}
            className="w-full resize-none rounded-md border border-border bg-background px-2.5 py-1.5 text-sm leading-relaxed text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60"
          />
        ) : (
          <input
            ref={(el) => {
              inputRef.current = el;
            }}
            type="text"
            aria-label={label}
            value={localValue}
            maxLength={maxLength}
            disabled={saving}
            placeholder={placeholder}
            onChange={(e) => setLocalValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                cancelEditing();
              } else if (e.key === "Enter") {
                e.preventDefault();
                void commitEditing();
              }
            }}
            onBlur={() => {
              void commitEditing();
            }}
            className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60"
          />
        )}
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            disabled={saving}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              void commitEditing();
            }}
            className="cursor-pointer font-medium text-foreground underline-offset-4 hover:underline disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
          <span className="text-border">·</span>
          <button
            type="button"
            disabled={saving}
            onMouseDown={(e) => e.preventDefault()}
            onClick={cancelEditing}
            className="cursor-pointer text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={startEditing}
      aria-label={`Edit ${label}`}
      className="group/edit -mx-2 -my-1 flex w-[calc(100%+1rem)] cursor-pointer items-start justify-between gap-2 rounded-md px-2 py-1 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      <span
        className={cn(
          "min-w-0 flex-1 text-sm leading-relaxed",
          isEmpty ? "text-muted-foreground" : "text-foreground",
        )}
      >
        {isEmpty ? placeholder : shownText}
      </span>
      <Pencil
        className="mt-1 size-3 shrink-0 text-muted-foreground/70 opacity-0 transition-opacity group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100"
        aria-hidden="true"
      />
    </button>
  );
}

export default function JobDescriptionView({
  workspaceId,
  roomId,
}: JobDescriptionViewProps) {
  const { agent, draft, setField, save } = useAgentDraft();
  const summary = useQuery(api.agents.getJobDescriptionSummary, { agentId: agent._id });
  const companyDocs = useQuery(api.knowledge.listDocs, { workspaceId });
  const workspaceSops = useQuery(api.sops.list, { workspaceId });
  const brandAndTemplates = useQuery(api.documents.getBrandAndTemplates, { workspaceId });

  const duties = useMemo<AgentDuty[]>(() => draft.duties ?? [], [draft.duties]);
  const [openDutyIds, setOpenDutyIds] = useState<Record<string, boolean>>({});
  const [rulesDialogOpen, setRulesDialogOpen] = useState(false);
  const [docsDialogOpen, setDocsDialogOpen] = useState(false);
  const [savingManager, setSavingManager] = useState(false);

  const toggleDuty = (id: string) => {
    setOpenDutyIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const saveInlineField = async <
    K extends "description" | "outcome" | "handoffOwner" | "managerUserId",
  >(
    key: K,
    value: AgentConfig[K],
  ) => {
    const prev = draft[key];
    const next: AgentConfig = { ...draft, [key]: value };
    try {
      await save(next);
    } catch (error) {
      setField(key, prev);
      toast.error(getErrorMessage(error, "Could not save changes"));
    }
  };

  const setupBase = roomId
    ? `/w/${workspaceId}/rooms/${roomId}/agents/${agent._id}`
    : `/w/${workspaceId}/agents/${agent._id}`;

  const isActive = draft.enabled;
  const statusLabel = isActive ? "Active" : "Paused";

  // 1. Role
  const cleanedRole = cleanExecutiveText(draft.description, agent.name, 260);

  // 2. Trigger
  const activeTriggers = (summary?.triggers ?? []).filter((t) => t.enabled);
  const triggerSummary =
    activeTriggers.length > 0
      ? activeTriggers
          .map((t) =>
            t.kind === "scheduled" && t.schedulePreset
              ? `${t.name} (${describeSchedulePreset(t.schedulePreset)})`
              : t.name,
          )
          .join(" · ")
      : "When you message or mention it";

  // 4. Skills
  const enabledSkillNames = (draft.skills ?? [])
    .filter((s) => s.enabled)
    .map((s) => s.name.trim())
    .filter(Boolean);
  const derivedDutyCapabilities = duties
    .filter((d) => d.enabled !== false)
    .map((d) => d.title.trim())
    .filter(Boolean);
  const skillsSummary =
    enabledSkillNames.length > 0
      ? enabledSkillNames.join(" · ")
      : derivedDutyCapabilities.length > 0
        ? derivedDutyCapabilities.join(" · ")
        : "Core workspace chat & reasoning";

  // 5. Access & Company Vault scope
  const isVaultScoped =
    agent.assignedDocIds !== undefined ||
    agent.assignedSopIds !== undefined ||
    agent.assignedTemplateIds !== undefined;

  const activeSops = useMemo(
    () => (workspaceSops ?? []).filter((sop) => sop.status === "active"),
    [workspaceSops],
  );
  const allTemplates = useMemo(
    () => brandAndTemplates?.templates ?? [],
    [brandAndTemplates?.templates],
  );

  const visibleCompanyDocs = useMemo(() => {
    const docs = companyDocs ?? [];
    if (agent.assignedDocIds === undefined) return docs;
    const allowed = new Set(agent.assignedDocIds);
    return docs.filter((doc) => allowed.has(doc._id));
  }, [companyDocs, agent.assignedDocIds]);

  const visibleSops = useMemo(() => {
    if (agent.assignedSopIds === undefined) return activeSops;
    const allowed = new Set(agent.assignedSopIds);
    return activeSops.filter((sop) => allowed.has(sop._id));
  }, [activeSops, agent.assignedSopIds]);

  const visibleTemplates = useMemo(() => {
    if (!agent.assignedTemplateIds || agent.assignedTemplateIds.length === 0) return [];
    const allowed = new Set(agent.assignedTemplateIds);
    return allTemplates.filter((tpl) => allowed.has(tpl._id));
  }, [allTemplates, agent.assignedTemplateIds]);

  const vaultAccessLabel = useMemo(() => {
    if (isVaultScoped) {
      const docsCount =
        companyDocs !== undefined
          ? visibleCompanyDocs.length
          : (agent.assignedDocIds?.length ?? summary?.companyDocsCount ?? 0);
      const sopsCount =
        workspaceSops !== undefined
          ? visibleSops.length
          : (agent.assignedSopIds?.length ?? 0);
      const templatesCount =
        brandAndTemplates !== undefined
          ? visibleTemplates.length
          : (agent.assignedTemplateIds?.length ?? 0);

      const parts: string[] = [];
      if (docsCount > 0) {
        parts.push(
          agent.assignedDocIds !== undefined
            ? `${docsCount} assigned ${docsCount === 1 ? "doc" : "docs"}`
            : `All ${docsCount} ${docsCount === 1 ? "doc" : "docs"}`,
        );
      }
      if (sopsCount > 0) {
        parts.push(
          agent.assignedSopIds !== undefined
            ? `${sopsCount} ${sopsCount === 1 ? "guide" : "guides"}`
            : `All ${sopsCount} ${sopsCount === 1 ? "guide" : "guides"}`,
        );
      }
      if (templatesCount > 0) {
        parts.push(`${templatesCount} ${templatesCount === 1 ? "template" : "templates"}`);
      }
      return parts.length > 0 ? parts.join(" · ") : "Selected items";
    }

    if (companyDocs !== undefined) {
      return companyDocs.length > 0
        ? `All ${companyDocs.length} ${companyDocs.length === 1 ? "doc" : "docs"}`
        : "All docs & guides";
    }
    if (summary !== undefined) {
      return summary.companyDocsCount > 0
        ? `All ${summary.companyDocsCount} ${summary.companyDocsCount === 1 ? "doc" : "docs"}`
        : "All docs & guides";
    }
    return "All docs & guides";
  }, [
    isVaultScoped,
    companyDocs,
    workspaceSops,
    brandAndTemplates,
    visibleCompanyDocs.length,
    visibleSops.length,
    visibleTemplates.length,
    agent.assignedDocIds,
    agent.assignedSopIds,
    agent.assignedTemplateIds,
    summary,
  ]);

  const accessList = useMemo<DisplayAccessItem[]>(() => {
    const rawItems = summary?.accessItems;
    if (rawItems && rawItems.length > 0) {
      const normalized: DisplayAccessItem[] = rawItems.map((item) =>
        item.kind === "knowledge_base"
          ? {
              key: item.key,
              label: "Company Vault",
              accessLabel: vaultAccessLabel,
              isKnowledgeBase: true,
            }
          : {
              key: item.key,
              label: item.label,
              accessLabel: item.accessLabel,
              isKnowledgeBase: false,
            },
      );

      if (!normalized.some((item) => item.isKnowledgeBase)) {
        normalized.push({
          key: "knowledge_base",
          label: "Company Vault",
          accessLabel: vaultAccessLabel,
          isKnowledgeBase: true,
        });
      }
      return normalized;
    }

    const items: DisplayAccessItem[] = [
      {
        key: "workspace-chat",
        label: "Workspace Chat",
        accessLabel: "Read & Write",
        isKnowledgeBase: false,
      },
    ];

    for (const ch of summary?.connectedChannels ?? []) {
      items.push({
        key: `wa-${ch.id}`,
        label: `WhatsApp (${ch.label})`,
        accessLabel: "Read & Write",
        isKnowledgeBase: false,
      });
    }

    for (const slug of draft.integrations ?? []) {
      const def = findIntegration(slug);
      if (!def) continue;
      items.push({
        key: `int-${slug}`,
        label: formatIntegrationLabel(slug, def.name),
        accessLabel: getIntegrationAccessLabel(slug),
        isKnowledgeBase: false,
      });
    }

    items.push({
      key: "knowledge-base",
      label: "Company Vault",
      accessLabel: vaultAccessLabel,
      isKnowledgeBase: true,
    });

    return items;
  }, [summary?.accessItems, summary?.connectedChannels, draft.integrations, vaultAccessLabel]);

  // 6. Rules (shown ONCE on the page)
  const rulesCount = summary?.companyRulesCount;
  const followsRulesLabel =
    rulesCount !== undefined
      ? `Follows ${rulesCount} ${rulesCount === 1 ? "company rule" : "company rules"}`
      : "Follows company rules";
  const activeGuardrails = (draft.guardrails ?? []).filter((g) => g.enabled);
  const canDoAlone = draft.canDoAlone ?? [];

  // 7. Handoffs
  const escalateWhen = draft.escalateWhen ?? [];
  const escalationSummary =
    escalateWhen.length > 0
      ? escalateWhen.join(" · ")
      : "Sensitive, unclear, or approval-required requests";

  // 8. Manager
  const workspaceMembers = summary?.workspaceMembers ?? [];
  const defaultManagerName = summary?.manager?.displayName?.trim() || "Workspace Owner";
  const ownerMember = workspaceMembers.find((m) => m.role === "owner");
  const hasSelectedInMembers = draft.managerUserId
    ? workspaceMembers.some((m) => m.userId === draft.managerUserId)
    : true;

  const handleManagerChange = async (rawValue: string) => {
    const nextManagerId = rawValue ? (rawValue as Id<"users">) : undefined;
    setSavingManager(true);
    try {
      await saveInlineField("managerUserId", nextManagerId);
    } finally {
      setSavingManager(false);
    }
  };

  // Duties visibility rule: hidden for single-duty specialists; shown quietly only when multi-duty or GIA
  const showDutiesSection =
    duties.length > 0 && (duties.length > 1 || agent.systemRole === "gia");

  const companyRulesPreview = summary?.companyRulesPreview ?? [];
  const docsPreview = summary?.docsPreview ?? [];
  const companyDocsPreview = docsPreview.filter((d) => d.source === "company");
  const agentDocsPreview = docsPreview.filter((d) => d.source === "agent");
  const vaultDialogLoading =
    companyDocs === undefined &&
    workspaceSops === undefined &&
    brandAndTemplates === undefined &&
    summary === undefined;
  const resolvedCompanyDocs = useMemo(() => {
    if (companyDocs !== undefined) {
      return visibleCompanyDocs.map((doc) => ({
        id: String(doc._id),
        title: doc.title,
        summary: (doc.summary ?? "").trim(),
        visibility: doc.visibility ?? "internal",
      }));
    }
    if (agent.assignedDocIds !== undefined) {
      const allowed = new Set(agent.assignedDocIds.map(String));
      return companyDocsPreview
        .filter((doc) => allowed.has(doc.id))
        .map((doc) => ({ ...doc, visibility: undefined as "internal" | "external" | undefined }));
    }
    return companyDocsPreview.map((doc) => ({
      ...doc,
      visibility: undefined as "internal" | "external" | undefined,
    }));
  }, [companyDocs, visibleCompanyDocs, agent.assignedDocIds, companyDocsPreview]);
  const hasAnyVaultItems =
    resolvedCompanyDocs.length > 0 ||
    visibleSops.length > 0 ||
    visibleTemplates.length > 0 ||
    agentDocsPreview.length > 0;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 pb-20 md:px-8">
      <article>
        {/* Quiet header */}
        <header className="flex items-start justify-between gap-4 border-b border-border/60 pb-6">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <AgentAvatar
              name={agent.name}
              color={agent.color}
              isGia={agent.systemRole === "gia"}
              size="lg"
            />
            <div className="min-w-0">
              <h1 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                {agent.name}
              </h1>
              {draft.roleTitle?.trim() ? (
                <p className="pt-0.5 text-sm text-muted-foreground">{draft.roleTitle.trim()}</p>
              ) : null}
            </div>
          </div>

          <Badge
            variant="outline"
            className={cn(
              "mt-1 h-7 shrink-0 gap-1.5 rounded-full px-3 text-xs font-medium",
              isActive
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-border bg-muted text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                isActive ? "bg-emerald-500" : "bg-muted-foreground/50",
              )}
            />
            {statusLabel}
          </Badge>
        </header>

        {/* 8-line AI Employee Job Description */}
        <dl className="divide-y divide-border/60 border-b border-border/60">
          {/* 1. Role */}
          <div className="group grid grid-cols-1 gap-x-6 gap-y-1 py-4 sm:grid-cols-[120px_1fr]">
            <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">Role</dt>
            <dd className="min-w-0">
              <InlineEditableText
                label="Role"
                value={draft.description}
                displayValue={cleanedRole}
                placeholder="Click to add a one-sentence description of what this teammate owns."
                multiline
                maxLength={500}
                onSave={(nextVal) => saveInlineField("description", nextVal)}
              />
            </dd>
          </div>

          {/* 2. Trigger */}
          <div className="group grid grid-cols-1 gap-x-6 gap-y-1 py-4 sm:grid-cols-[120px_1fr]">
            <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">Trigger</dt>
            <dd className="flex min-w-0 items-start justify-between gap-3">
              <span className="text-sm leading-relaxed text-foreground">{triggerSummary}</span>
              <Link
                to={`${setupBase}/triggers`}
                className="inline-flex shrink-0 items-center gap-0.5 pt-0.5 text-xs text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100"
                aria-label="Edit triggers"
              >
                Edit
                <ArrowUpRight className="size-3" />
              </Link>
            </dd>
          </div>

          {/* 3. Outcome */}
          <div className="group grid grid-cols-1 gap-x-6 gap-y-1 py-4 sm:grid-cols-[120px_1fr]">
            <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">Outcome</dt>
            <dd className="min-w-0">
              <InlineEditableText
                label="Outcome"
                value={draft.outcome ?? ""}
                placeholder="Not set yet — click to add a target (e.g., '80% of updates sent every Friday by 4 PM')."
                multiline
                maxLength={300}
                onSave={(nextVal) => saveInlineField("outcome", nextVal)}
              />
            </dd>
          </div>

          {/* 4. Skills */}
          <div className="group grid grid-cols-1 gap-x-6 gap-y-1 py-4 sm:grid-cols-[120px_1fr]">
            <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">Skills</dt>
            <dd className="flex min-w-0 items-start justify-between gap-3">
              <span className="text-sm leading-relaxed text-foreground">{skillsSummary}</span>
              <Link
                to={`${setupBase}/skills`}
                className="inline-flex shrink-0 items-center gap-0.5 pt-0.5 text-xs text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100"
                aria-label="Edit skills"
              >
                Edit
                <ArrowUpRight className="size-3" />
              </Link>
            </dd>
          </div>

          {/* 5. Access */}
          <div className="grid grid-cols-1 gap-x-6 gap-y-1 py-4 sm:grid-cols-[120px_1fr]">
            <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">Access</dt>
            <dd className="min-w-0">
              <ul className="space-y-1 text-sm leading-relaxed text-foreground">
                {accessList.map((item) => (
                  <li key={item.key}>
                    {item.isKnowledgeBase ? (
                      <button
                        type="button"
                        onClick={() => setDocsDialogOpen(true)}
                        className="cursor-pointer text-left text-foreground transition-colors hover:text-primary hover:underline hover:decoration-border hover:underline-offset-4"
                      >
                        {item.label}{" "}
                        <span className="text-muted-foreground">({item.accessLabel})</span>
                      </button>
                    ) : (
                      <span>
                        {item.label}{" "}
                        <span className="text-muted-foreground">({item.accessLabel})</span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </dd>
          </div>

          {/* 6. Rules (shown ONCE on the entire page) */}
          <div className="grid grid-cols-1 gap-x-6 gap-y-1 py-4 sm:grid-cols-[120px_1fr]">
            <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">Rules</dt>
            <dd className="min-w-0 space-y-1 text-sm leading-relaxed text-foreground">
              <p>
                <button
                  type="button"
                  onClick={() => setRulesDialogOpen(true)}
                  className="cursor-pointer font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-primary hover:decoration-primary/60"
                >
                  {followsRulesLabel}
                </button>
                {activeGuardrails.length > 0 && (
                  <span className="text-muted-foreground">
                    {" · "}
                    {activeGuardrails
                      .map((g) => (g.rule.trim() ? `${g.name}: ${g.rule}` : g.name))
                      .join(" · ")}
                  </span>
                )}
              </p>
              {canDoAlone.length > 0 && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Can handle alone: {canDoAlone.join(" · ")}
                </p>
              )}
            </dd>
          </div>

          {/* 7. Handoffs */}
          <div className="group grid grid-cols-1 gap-x-6 gap-y-1 py-4 sm:grid-cols-[120px_1fr]">
            <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">Handoffs</dt>
            <dd className="min-w-0 space-y-1">
              <InlineEditableText
                label="Handoff owner"
                value={draft.handoffOwner ?? ""}
                placeholder="Workspace owner — click to specify who receives escalations."
                multiline={false}
                maxLength={100}
                onSave={(nextVal) => saveInlineField("handoffOwner", nextVal)}
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                When: {escalationSummary}. Carries full chat history &amp; steps already taken.
              </p>
            </dd>
          </div>

          {/* 8. Manager */}
          <div className="grid grid-cols-1 gap-x-6 gap-y-1 py-4 sm:grid-cols-[120px_1fr]">
            <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">Manager</dt>
            <dd className="min-w-0">
              <div className="relative inline-flex max-w-full items-center">
                <select
                  aria-label="Manager"
                  value={draft.managerUserId ?? ""}
                  disabled={savingManager}
                  onChange={(e) => {
                    void handleManagerChange(e.target.value);
                  }}
                  className="-mx-2 -my-1 cursor-pointer appearance-none rounded-md bg-transparent py-1 pl-2 pr-7 text-sm text-foreground transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60"
                >
                  <option value="">
                    {ownerMember ? `${ownerMember.displayName} (Default)` : defaultManagerName}
                  </option>
                  {!hasSelectedInMembers && draft.managerUserId && (
                    <option value={draft.managerUserId}>{defaultManagerName}</option>
                  )}
                  {workspaceMembers.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.role
                        ? `${member.displayName} (${formatRoleLabel(member.role)})`
                        : member.displayName}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-0.5 size-3.5 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
            </dd>
          </div>
        </dl>

        {/* Quiet collapsible duties list (only when multi-duty or GIA) */}
        {showDutiesSection && (
          <section aria-label="Assigned duties" className="border-b border-border/60 py-5">
            <h2 className="pb-2 text-xs font-medium text-muted-foreground">Assigned Duties</h2>
            <div className="divide-y divide-border/60">
              {duties.map((duty, idx) => {
                const isOpen = Boolean(openDutyIds[duty.id]);
                return (
                  <div key={duty.id}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleDuty(duty.id)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-muted/25"
                    >
                      <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
                        <span className="text-xs text-muted-foreground">{idx + 1}.</span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">
                            {duty.title}
                            {duty.enabled === false && (
                              <span className="ml-2 text-xs font-normal text-muted-foreground">
                                (Inactive)
                              </span>
                            )}
                          </p>
                          {duty.summary.trim() && (
                            <p className="pt-0.5 text-xs text-muted-foreground">{duty.summary}</p>
                          )}
                        </div>
                      </div>
                      <ChevronRight
                        className={cn(
                          "size-4 shrink-0 text-muted-foreground transition-transform duration-150",
                          isOpen && "rotate-90",
                        )}
                      />
                    </button>

                    {isOpen && (
                      <div className="space-y-2 pb-3.5 pl-6 text-xs leading-relaxed text-muted-foreground">
                        {(duty.triggerLabel.trim() || duty.channels.length > 0) && (
                          <p>
                            {[
                              duty.triggerLabel.trim() ? `When: ${duty.triggerLabel.trim()}` : "",
                              duty.channels.length > 0 ? duty.channels.join(", ") : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                        {duty.steps.length > 0 && (
                          <ol className="list-decimal space-y-1 pl-4 text-foreground/85">
                            {duty.steps.map((step, sIdx) => (
                              <li key={`${duty.id}-step-${sIdx}`}>
                                <span className="font-medium text-foreground">
                                  {step.title}
                                  {step.text.trim() ? ":" : ""}
                                </span>{" "}
                                {step.text}
                              </li>
                            ))}
                          </ol>
                        )}
                        {duty.doneCriteria.trim() && (
                          <p className="text-muted-foreground">
                            Done when: <span className="text-foreground/85">{duty.doneCriteria}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Subtle bottom footer links */}
        {(isActive || (summary && summary.health.pendingReviewCount > 0)) && (
          <footer className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-5 text-xs text-muted-foreground">
            {isActive && (
              <>
                <Link
                  to={`${setupBase}/analytics`}
                  className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
                >
                  Scorecard &amp; Analytics
                  <ArrowUpRight className="size-3" />
                </Link>
                <Link
                  to={`${setupBase}/analytics?tab=activity`}
                  className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
                >
                  Activity
                  <ArrowUpRight className="size-3" />
                </Link>
              </>
            )}
            {summary && summary.health.pendingReviewCount > 0 && (
              <Link
                to={`${setupBase}/auto-improve`}
                className="inline-flex items-center gap-1 text-amber-700 transition-colors hover:underline dark:text-amber-300"
              >
                {summary.health.pendingReviewCount} pending review
                <ArrowUpRight className="size-3" />
              </Link>
            )}
          </footer>
        )}
      </article>

      {/* Company Rules Read-Only Preview Dialog */}
      <Dialog open={rulesDialogOpen} onOpenChange={setRulesDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-primary" />
              Company Rules
            </DialogTitle>
            <DialogDescription>
              Active rules from Company Vault that {agent.name} follows automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] space-y-2.5 overflow-y-auto pr-1">
            {summary === undefined ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Loading company rules…
              </p>
            ) : companyRulesPreview.length > 0 ? (
              companyRulesPreview.map((rule) => (
                <div key={rule.id} className="rounded-lg bg-muted/35 px-3.5 py-2.5">
                  <p className="text-xs font-semibold text-foreground">{rule.title}</p>
                  {rule.text.trim() && (
                    <p className="pt-1 text-xs leading-relaxed text-muted-foreground">
                      {rule.text}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <p className="py-4 text-center text-xs text-muted-foreground">
                {rulesCount && rulesCount > 0
                  ? `${rulesCount} active rules are enabled. Open Company Vault to view them.`
                  : "No active company rules yet."}
              </p>
            )}
          </div>
          <DialogFooter className="items-center justify-between gap-2 sm:justify-between">
            <Link
              to={`/w/${workspaceId}/knowledge?tab=rules`}
              onClick={() => setRulesDialogOpen(false)}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Manage in Company Vault
              <ArrowUpRight className="size-3.5" />
            </Link>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setRulesDialogOpen(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Company Vault Read-Only Preview Dialog */}
      <Dialog open={docsDialogOpen} onOpenChange={setDocsDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <BookOpen className="size-4 text-primary" />
              Company Vault
            </DialogTitle>
            <DialogDescription>
              {isVaultScoped
                ? `Selected Company Vault items ${agent.name} can reference while working.`
                : `Inheriting all Company Vault docs and active guides for ${agent.name}.`}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">
            {vaultDialogLoading ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Loading Company Vault…
              </p>
            ) : !isVaultScoped && !hasAnyVaultItems ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                No Company Vault documents, guides, or templates added yet.
              </p>
            ) : (
              <>
                {(resolvedCompanyDocs.length > 0 || agent.assignedDocIds !== undefined) && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      {agent.assignedDocIds !== undefined ? "Assigned Docs" : "Company Vault Docs"}{" "}
                      ({resolvedCompanyDocs.length})
                    </p>
                    {resolvedCompanyDocs.length > 0 ? (
                      <div className="space-y-2">
                        {resolvedCompanyDocs.map((doc) => (
                          <div key={doc.id} className="rounded-lg bg-muted/35 px-3.5 py-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
                                <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                                <span className="truncate">{doc.title}</span>
                              </p>
                              {doc.visibility && (
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "shrink-0 text-[10px]",
                                    doc.visibility === "external"
                                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                      : "text-muted-foreground",
                                  )}
                                >
                                  {doc.visibility === "external" ? "Client-Safe" : "Internal"}
                                </Badge>
                              )}
                            </div>
                            {doc.summary && (
                              <p className="pt-1 text-xs leading-relaxed text-muted-foreground">
                                {doc.summary}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-lg bg-muted/25 px-3.5 py-2.5 text-xs text-muted-foreground">
                        No Company Vault documents assigned.
                      </p>
                    )}
                  </div>
                )}

                {(visibleSops.length > 0 || agent.assignedSopIds !== undefined) && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      {agent.assignedSopIds !== undefined ? "Assigned Guides" : "Active Guides"} (
                      {visibleSops.length})
                    </p>
                    {visibleSops.length > 0 ? (
                      <div className="space-y-2">
                        {visibleSops.map((sop) => (
                          <div key={sop._id} className="rounded-lg bg-muted/35 px-3.5 py-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
                                <BookOpen className="size-3.5 shrink-0 text-muted-foreground" />
                                <span className="truncate">{sop.title}</span>
                              </p>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {sop.department && (
                                  <span className="text-[11px] text-muted-foreground">
                                    {sop.department}
                                  </span>
                                )}
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "text-[10px]",
                                    sop.visibility === "external"
                                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                      : "text-muted-foreground",
                                  )}
                                >
                                  {sop.visibility === "external" ? "Client-Safe" : "Internal"}
                                </Badge>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-lg bg-muted/25 px-3.5 py-2.5 text-xs text-muted-foreground">
                        No guides assigned.
                      </p>
                    )}
                  </div>
                )}

                {agent.assignedTemplateIds !== undefined && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Assigned Templates ({visibleTemplates.length})
                    </p>
                    {visibleTemplates.length > 0 ? (
                      <div className="space-y-2">
                        {visibleTemplates.map((tpl) => (
                          <div
                            key={tpl._id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-muted/35 px-3.5 py-2.5"
                          >
                            <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
                              <LayoutTemplate className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="truncate">{tpl.name}</span>
                            </p>
                            <Badge variant="outline" className="shrink-0 text-[10px]">
                              {formatTemplateKind(tpl.kind)}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-lg bg-muted/25 px-3.5 py-2.5 text-xs text-muted-foreground">
                        No document templates assigned.
                      </p>
                    )}
                  </div>
                )}

                {agentDocsPreview.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      {agent.name}&apos;s Extra Files ({agentDocsPreview.length})
                    </p>
                    <div className="space-y-2">
                      {agentDocsPreview.map((doc) => (
                        <div key={doc.id} className="rounded-lg bg-muted/35 px-3.5 py-2.5">
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                            <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate">{doc.title}</span>
                          </p>
                          {doc.summary.trim() && (
                            <p className="pt-1 text-xs leading-relaxed text-muted-foreground">
                              {doc.summary}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          <DialogFooter className="items-center justify-between gap-2 sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <Link
                to={`${setupBase}/access?tab=files`}
                onClick={() => setDocsDialogOpen(false)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Change assignments
                <ArrowUpRight className="size-3.5" />
              </Link>
              <Link
                to={`/w/${workspaceId}/knowledge?tab=docs`}
                onClick={() => setDocsDialogOpen(false)}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground hover:underline"
              >
                Open Company Vault
                <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setDocsDialogOpen(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
