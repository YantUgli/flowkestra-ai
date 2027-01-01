import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { resolveWorkspaceAreaFromPath } from "@/convex/lib/thread_areas.ts";
import { findSection } from "@/lib/agent-nav.ts";
import { ALL_SECTIONS } from "@/lib/company-nav.ts";
import { useOptionalAgentDraft } from "../agent/_lib/use-agent-draft.ts";
import { useRightPane } from "../_lib/use-right-pane.ts";
import ProjectChatPanel from "../rooms/_components/project-chat-panel.tsx";

function extractAgentTabSlug(pathname: string): string | undefined {
  const parts = pathname.split("/").filter(Boolean);
  const idx = parts.indexOf("agents");
  if (idx >= 0 && parts.length > idx + 2) {
    return parts[idx + 2];
  }
  return undefined;
}

type VaultShelfKey =
  | "docs"
  | "guides"
  | "templates"
  | "rules"
  | "memory"
  | "active"
  | "graph";

function normalizeVaultShelf(raw?: string | null): VaultShelfKey {
  if (raw === "guides") return "guides";
  if (raw === "templates" || raw === "brand-templates") return "templates";
  if (raw === "rules") return "rules";
  if (raw === "memory") return "memory";
  if (raw === "active") return "active";
  if (raw === "graph") return "graph";
  return "docs";
}

const VAULT_SHELF_META: Record<
  VaultShelfKey,
  { title: string; details: string }
> = {
  docs: {
    title: "Company Vault · Documents",
    details:
      "Viewing manual Company Vault reference documents (PDFs, policies, price lists). Use manage_company_vault (add_doc / update_doc — Admin/Owner only) to add or edit text documents; permanent deletes stay human-only.",
  },
  guides: {
    title: "Company Vault · Guides & Playbooks",
    details:
      "Viewing Guides & Playbooks (SOPs). Use manage_company_vault (add_sop / update_sop) to create or edit draft/active procedures and internal/client-safe visibility; permanent deletes stay human-only.",
  },
  templates: {
    title: "Company Vault · Document Templates",
    details:
      "Viewing Quotation, Invoice, Proposal, and Letter templates. Use manage_company_vault (add_template / update_template / seed_starter_templates) to create, edit, or mark default templates; permanent deletes stay human-only.",
  },
  rules: {
    title: "Company Vault · Brand Voice & Rules",
    details:
      "Viewing Company Brand Voice (tone & writing guidelines) and Company Rules. Use manage_company_vault (save_brand_voice / add_rule / update_rule / toggle_rule) to update them directly; permanent deletes stay human-only.",
  },
  memory: {
    title: "Company Vault · Memory",
    details:
      "Viewing shared Company Memory (Active, Waiting for Review, Needs Recheck, History). Use manage_company_vault (add_memory — Admin/Owner only, secrets auto-blocked) to save new facts or decisions; permanent deletes stay human-only.",
  },
  active: {
    title: "Company Vault · Synced Knowledge",
    details:
      "Viewing read-only synced plans and Foundations mirrors from Marketing (Strategy Room & Foundations Playbook). These cannot be edited directly via manage_company_vault — guide the user to Marketing to update their source.",
  },
  graph: {
    title: "Company Vault · Connection Map",
    details:
      "Viewing the visual Connection Map linking the company, projects, agents, and saved memories.",
  },
};

function isSyncedMirrorDoc(sourceKind?: string): boolean {
  return (
    sourceKind === "foundation" ||
    sourceKind === "strategy_session" ||
    sourceKind === "strategy_report"
  );
}

function describeWorkspacePage(pathname: string, agentName?: string, tab?: string | null): {
  title: string;
  details: string;
} {
  if (agentName) {
    const tabSlug = extractAgentTabSlug(pathname);
    if (!tabSlug) {
      return {
        title: `${agentName} · Job Description`,
        details: `Viewing "${agentName}" on their 8-line Job Description page (Role, Trigger, Outcome, Skills, Access, Rules, Handoffs, Manager). Use update_workspace_agent (roleTitle, description, outcome, handoffOwner, managerUserId, enabled, canDoAlone, escalateWhen, upsertGuardrail) to update their role sheet directly. Use upsertDuty/removeDutyId only for multi-duty generalists or GIA.`,
      };
    }
    const section = findSection(tabSlug);
    const tabLabel = section?.label ?? "Agent Setup";
    return {
      title: `${agentName} · ${tabLabel}`,
      details: `Configuring AI agent "${agentName}" inside Agent Setup on tab "${tabLabel}".`,
    };
  }
  if (pathname.endsWith("/sops")) {
    return {
      title: "Playbooks & Rules",
      details: "Viewing Company Brand Voice, Company Rules, and Guides & Playbooks.",
    };
  }
  if (pathname.endsWith("/meeting")) {
    return {
      title: "Meeting Room",
      details: "Viewing the Meeting Room overview card. Click the card to open the live interactive screen, docs, and meeting chat.",
    };
  }
  if (pathname.endsWith("/knowledge")) {
    return VAULT_SHELF_META[normalizeVaultShelf(tab)];
  }
  if (pathname.endsWith("/governance")) {
    return {
      title: "Activity & Audits",
      details: "Viewing Action History and rule checks.",
    };
  }
  if (pathname.endsWith("/support")) {
    return {
      title: "Support & Feedback",
      details:
        "Viewing and editing the personal account-wide Support & Feedback living bug and feature request report.",
    };
  }
  if (pathname.endsWith("/account")) {
    return {
      title: "Personal Settings",
      details: "Viewing My Personal Memory, Style preferences, and WhatsApp clearance.",
    };
  }
  if (pathname.endsWith("/settings")) {
    switch (tab) {
      case "modules":
        return {
          title: "Settings · Workspace Modules",
          details: "Viewing and toggling which workspace modules appear in the left sidebar.",
        };
      case "integrations":
        return {
          title: "Settings · Integrations",
          details: "Viewing workspace Google and third-party API integrations.",
        };
      case "whatsapp":
      case "channels":
        return {
          title: "Settings · Channels",
          details:
            "Viewing WhatsApp numbers (up to 4), Customer CRM / Backup / Internal Team roles, Department labels, Internal Group @mention allowlists, silent chat history import, and Date-Range Chat Insights.",
        };
      case "team":
        return {
          title: "Settings · Team & Permissions",
          details: "Viewing company team members, invitations, and permissions.",
        };
      case "billing":
        return {
          title: "Settings · Billing Plan",
          details: "Viewing company subscription plan, billing profile, usage meters, and billing.",
        };
      case "defaults":
      default:
        return {
          title: "Settings · Company Defaults",
          details: "Viewing unified company profile, logos, agent defaults, sample data status, and danger zone.",
        };
    }
  }
  const matched = ALL_SECTIONS.find((s) => pathname.endsWith(`/${s.slug}`));
  if (matched) {
    return {
      title: matched.label,
      details: matched.description,
    };
  }
  if (pathname.endsWith("/agents")) {
    return {
      title: "Agents Roster",
      details: "Viewing the company's AI Agents Roster.",
    };
  }
  if (pathname.endsWith("/rooms")) {
    return {
      title: "Projects",
      details: "Viewing all Project Suites in this workspace.",
    };
  }
  return {
    title: "Business Overview",
    details:
      "Viewing the executive dashboard across AI workforce, human staff, approvals, revenue, and workspace health.",
  };
}

function resolveBrainRoomConfig(areaKey: string): { appSlug: string; name: string } {
  if (areaKey === "back-office") {
    return { appSlug: "back-office", name: "Back Office" };
  }
  if (areaKey === "agents") {
    return { appSlug: "agents", name: "Agents & Hiring" };
  }
  return { appSlug: "workspace-office", name: "Workspace Office" };
}

export default function WorkspaceOfficeChatPanel({
  agentId,
  agentName,
}: {
  agentId?: Id<"agents">;
  agentName?: string;
}) {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const { pathname } = useLocation();
  const draftCtx = useOptionalAgentDraft();
  const rightPane = useRightPane();

  const ensureAppRoom = useMutation(api.rooms.ensureAppRoom);
  const ensureMajorAreaThread = useMutation(api.projects.ensureMajorAreaThread);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedThreadId = searchParams.get("thread") as Id<"projectThreads"> | null;
  const area = useMemo(() => resolveWorkspaceAreaFromPath(pathname), [pathname]);
  const brainRoom = useMemo(() => resolveBrainRoomConfig(area.areaKey), [area.areaKey]);
  const roomSlugKey = wsId ? `${wsId}:${brainRoom.appSlug}` : "";

  const ensuredRef = useRef<Record<string, boolean>>({});
  const [roomIdsBySlug, setRoomIdsBySlug] = useState<Record<string, Id<"rooms">>>({});
  const officeRoomId =
    (roomSlugKey ? roomIdsBySlug[roomSlugKey] : undefined) ??
    (brainRoom.appSlug === "workspace-office" && wsId
      ? (rightPane?.getOfficeRoomId(wsId) ?? null)
      : null);

  useEffect(() => {
    if (!wsId || !roomSlugKey || officeRoomId || ensuredRef.current[roomSlugKey]) return;
    ensuredRef.current[roomSlugKey] = true;
    void ensureAppRoom({
      workspaceId: wsId,
      appSlug: brainRoom.appSlug,
      name: brainRoom.name,
    })
      .then((id) => {
        setRoomIdsBySlug((prev) => ({ ...prev, [roomSlugKey]: id }));
        if (brainRoom.appSlug === "workspace-office") {
          rightPane?.setOfficeRoomId(wsId, id);
        }
      })
      .catch(() => {
        delete ensuredRef.current[roomSlugKey];
      });
  }, [wsId, roomSlugKey, officeRoomId, brainRoom.appSlug, brainRoom.name, ensureAppRoom, rightPane]);

  useEffect(() => {
    if (wsId && officeRoomId && brainRoom.appSlug === "workspace-office") {
      rightPane?.setOfficeRoomId(wsId, officeRoomId);
    }
  }, [wsId, officeRoomId, brainRoom.appSlug, rightPane]);

  const room = useQuery(api.rooms.get, officeRoomId ? { roomId: officeRoomId } : "skip");
  const roomThreads = useQuery(
    api.projects.listThreads,
    officeRoomId ? { roomId: officeRoomId } : "skip",
  );
  const validRequestedThreadId =
    requestedThreadId &&
    (roomThreads === undefined || roomThreads.some((t) => t._id === requestedThreadId))
      ? requestedThreadId
      : undefined;
  const storedAreaThreadId =
    wsId && rightPane?.getAreaThreadId ? rightPane.getAreaThreadId(wsId, area.areaKey) : undefined;
  const validStoredAreaThreadId =
    storedAreaThreadId &&
    roomThreads?.some((t) => t._id === storedAreaThreadId && !t.archivedAt)
      ? storedAreaThreadId
      : undefined;
  const [ensuredThreadByArea, setEnsuredThreadByArea] = useState<
    Record<string, Id<"projectThreads">>
  >({});
  const areaCacheKey = wsId && officeRoomId ? `${wsId}:${officeRoomId}:${area.areaKey}` : "";
  const ensuredForArea = ensuredThreadByArea[areaCacheKey];
  const validEnsuredThreadId =
    ensuredForArea &&
    (roomThreads === undefined || roomThreads.some((t) => t._id === ensuredForArea))
      ? ensuredForArea
      : undefined;
  const effectiveThreadId =
    validRequestedThreadId ??
    validEnsuredThreadId ??
    validStoredAreaThreadId;
  const ensuringAreaRef = useRef<string | null>(null);

  useEffect(() => {
    if (!wsId || !officeRoomId || roomThreads === undefined) return;
    if (validRequestedThreadId || validEnsuredThreadId || validStoredAreaThreadId) return;
    if (ensuringAreaRef.current === areaCacheKey) return;
    ensuringAreaRef.current = areaCacheKey;
    void ensureMajorAreaThread({
      roomId: officeRoomId,
      areaKey: area.areaKey,
      defaultTitle: area.label,
    })
      .then((id) => {
        setEnsuredThreadByArea((prev) => ({ ...prev, [areaCacheKey]: id }));
        rightPane?.setAreaThreadId?.(wsId, area.areaKey, id);
      })
      .catch(() => {
        ensuringAreaRef.current = null;
      });
  }, [
    wsId,
    officeRoomId,
    roomThreads,
    validRequestedThreadId,
    validEnsuredThreadId,
    validStoredAreaThreadId,
    areaCacheKey,
    ensureMajorAreaThread,
    area.areaKey,
    area.label,
    rightPane,
  ]);

  useEffect(() => {
    if (!wsId || !validRequestedThreadId || !roomThreads || !rightPane?.setAreaThreadId) return;
    const matched = roomThreads.find((t) => t._id === validRequestedThreadId);
    if (matched && matched.title !== "Guided Tour" && matched.title !== "Onboarding") {
      rightPane.setAreaThreadId(wsId, area.areaKey, validRequestedThreadId);
    }
  }, [wsId, area.areaKey, validRequestedThreadId, roomThreads, rightPane]);

  const rawTab = searchParams.get("tab");
  const isKnowledgePage = Boolean(wsId && pathname.endsWith("/knowledge"));
  const vaultShelf = normalizeVaultShelf(rawTab);

  const vaultIdentity = useQuery(
    api.workspaces.getBusinessIdentity,
    isKnowledgePage ? { workspaceId: wsId } : "skip",
  );
  const vaultDocs = useQuery(
    api.knowledge.listDocs,
    isKnowledgePage ? { workspaceId: wsId } : "skip",
  );
  const vaultSops = useQuery(
    api.sops.list,
    isKnowledgePage ? { workspaceId: wsId } : "skip",
  );
  const vaultRules = useQuery(
    api.rules.list,
    isKnowledgePage ? { workspaceId: wsId } : "skip",
  );
  const vaultBrandData = useQuery(
    api.documents.getBrandAndTemplates,
    isKnowledgePage ? { workspaceId: wsId } : "skip",
  );
  const vaultMemoryOverview = useQuery(
    api.knowledge.listCompanyMemoryOverview,
    isKnowledgePage && vaultShelf === "memory" ? { workspaceId: wsId } : "skip",
  );

  const vaultContextText = isKnowledgePage
    ? (() => {
        const manualDocs = (vaultDocs ?? []).filter(
          (d) => !d.sourceKind || d.sourceKind === "manual",
        );
        const syncedDocs = (vaultDocs ?? []).filter((d) =>
          isSyncedMirrorDoc(d.sourceKind),
        );
        const sops = vaultSops ?? [];
        const rules = vaultRules ?? [];
        const templates = vaultBrandData?.templates ?? [];
        const brandKit = vaultBrandData?.brandKit;

        const lines: string[] = [
          `Active Shelf: ${VAULT_SHELF_META[vaultShelf].title} (?tab=${vaultShelf})`,
          `Vault Counts: ${manualDocs.length} manual docs, ${sops.length} guides/SOPs, ${rules.length} rules, ${templates.length} templates, ${syncedDocs.length} synced mirrors`,
        ];
        if (vaultIdentity) {
          lines.push(
            `Official Profile: ${vaultIdentity.businessName} (${vaultIdentity.customerType})`,
          );
        }

        if (vaultShelf === "docs") {
          lines.push("", "### Manual Documents (use docId with update_doc)");
          if (manualDocs.length === 0) {
            lines.push("(none yet)");
          } else {
            for (const d of manualDocs.slice(0, 30)) {
              lines.push(
                `- id=${d._id} | "${d.title}" | visibility=${d.visibility ?? "internal"} | scope=${d.accessScope ?? "org"}${d.department ? ` | dept=${d.department}` : ""}${d.summary ? ` | summary=${d.summary.slice(0, 140)}` : ""}`,
              );
            }
          }
        } else if (vaultShelf === "guides") {
          lines.push("", "### Guides & Playbooks / SOPs (use sopId with update_sop)");
          if (sops.length === 0) {
            lines.push("(none yet)");
          } else {
            for (const s of sops.slice(0, 35)) {
              lines.push(
                `- id=${s._id} | "${s.title}" | status=${s.status} | visibility=${s.visibility ?? "internal"}${s.department ? ` | dept=${s.department}` : ""}`,
              );
            }
          }
        } else if (vaultShelf === "templates") {
          lines.push("", "### Document Templates (use templateId with update_template)");
          if (templates.length === 0) {
            lines.push("(none yet — can call seed_starter_templates or add_template)");
          } else {
            for (const t of templates.slice(0, 30)) {
              lines.push(
                `- id=${t._id} | kind=${t.kind} | "${t.name}" | prefix=${t.prefix} | ${t.currency} | tax=${t.taxRate}% | valid=${t.validityDays}d${t.isDefault ? " | DEFAULT" : ""}`,
              );
            }
          }
        } else if (vaultShelf === "rules") {
          lines.push(
            "",
            `### Brand Voice: tone=${brandKit?.brandVoiceTone ?? "(unset)"} | notes=${(brandKit?.brandVoiceNotes ?? "").trim().slice(0, 500) || "(none)"}`,
            "",
            "### Company Rules (use ruleId with update_rule / toggle_rule)",
          );
          if (rules.length === 0) {
            lines.push("(none yet)");
          } else {
            for (const r of rules.slice(0, 35)) {
              lines.push(
                `- id=${r._id} | enabled=${r.enabled} | "${r.title}" | ${r.text.slice(0, 180)}`,
              );
            }
          }
        } else if (vaultShelf === "memory") {
          const activeMems = vaultMemoryOverview?.active ?? [];
          lines.push(
            "",
            `### Company Memory (active=${activeMems.length}, waitingReview=${vaultMemoryOverview?.proposed.length ?? 0}, needsRecheck=${vaultMemoryOverview?.needsRecheck.length ?? 0})`,
          );
          if (activeMems.length === 0) {
            lines.push("(no active company memories yet)");
          } else {
            for (const m of activeMems.slice(0, 30)) {
              lines.push(
                `- id=${m._id} | kind=${m.kind ?? "fact"} | scope=${m.accessScope ?? "org"} | ${m.text.slice(0, 180)}`,
              );
            }
          }
        } else if (vaultShelf === "active") {
          lines.push("", "### Synced Knowledge Mirrors (read-only)");
          if (syncedDocs.length === 0) {
            lines.push("(none yet)");
          } else {
            for (const d of syncedDocs.slice(0, 30)) {
              lines.push(
                `- "${d.title}" | source=${d.sourceKind} | visibility=${d.visibility ?? "internal"}`,
              );
            }
          }
        }

        lines.push(
          "",
          "Tool Note: Call manage_company_vault (`list_summary`, `add_rule`, `update_rule`, `toggle_rule`, `add_sop`, `update_sop`, `save_brand_voice`, `add_template`, `update_template`, `seed_starter_templates`, Admin-only `add_doc`/`update_doc`/`add_memory`). Permanent deletes stay human-only.",
        );
        return `\n\n${lines.join("\n")}`;
      })()
    : "";

  const page = describeWorkspacePage(pathname, agentName, rawTab);
  const pageContext = useMemo(() => {
    const url = typeof window !== "undefined" ? window.location.href : pathname;
    let draftSummary = "";
    if (agentId && draftCtx) {
      const fullInstructions = draftCtx.draft.instructions ?? "";
      const maxInstrChars = 8_000;
      const liveInstructions = fullInstructions.slice(0, maxInstrChars);
      const headerJson = JSON.stringify({
        openAgentId: draftCtx.agent._id,
        openAgentName: draftCtx.agent.name,
        hasUnsavedChanges: draftCtx.isDirty,
        roleTitle: draftCtx.draft.roleTitle ?? "",
        liveDescription: draftCtx.draft.description,
        outcome: draftCtx.draft.outcome ?? "",
        handoffOwner: draftCtx.draft.handoffOwner ?? "",
        managerUserId: draftCtx.draft.managerUserId ?? null,
        model: draftCtx.draft.model,
        enabled: draftCtx.draft.enabled,
        integrations: draftCtx.draft.integrations ?? [],
        tags: draftCtx.draft.tags,
        starterPromptsCount: draftCtx.draft.starterPrompts.length,
        traits: draftCtx.draft.traits,
        skillsCount: draftCtx.draft.skills?.length ?? 0,
        guardrailsCount: draftCtx.draft.guardrails?.length ?? 0,
        liveInstructionsLength: fullInstructions.length,
        liveInstructionsTruncated: fullInstructions.length > maxInstrChars,
      });
      draftSummary = [
        `\nOpen Agent Live Config (${draftCtx.agent.name}): ${headerJson}`,
        `### Current Open Agent Live Instructions (${draftCtx.isDirty ? "unsaved changes pending" : "current"})`,
        liveInstructions.trim()
          ? liveInstructions
          : "(Instructions are currently empty on this open agent page.)",
        ...(fullInstructions.length > maxInstrChars
          ? [`[NOTE: Full instructions are ${fullInstructions.length} characters and were truncated at ${maxInstrChars} characters.]`]
          : []),
      ].join("\n");
    }
    return {
      title: page.title,
      url,
      text: `${page.details}${vaultContextText}${draftSummary}`.slice(0, 11_500),
    };
  }, [page.title, page.details, pathname, agentId, draftCtx, vaultContextText]);

  if (!officeRoomId || !room) {
    return (
      <div className="space-y-3 p-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <ProjectChatPanel
      key={officeRoomId}
      workspaceId={wsId}
      roomId={officeRoomId}
      roomName={room.name}
      majorAreaKey={area.areaKey}
      activeThreadId={effectiveThreadId}
      onSelectThread={(nextId) => {
        if (requestedThreadId) {
          const nextParams = new URLSearchParams(searchParams);
          nextParams.delete("thread");
          setSearchParams(nextParams, { replace: true });
        }
        if (wsId) {
          if (nextId) {
            setEnsuredThreadByArea((prev) => ({ ...prev, [areaCacheKey]: nextId }));
          }
          rightPane?.setAreaThreadId?.(wsId, area.areaKey, nextId);
        }
      }}
      participants={room.participants}
      participantUserIds={room.participantUserIds}
      currentPresenter={room.currentPresenter}
      isArchived={room.status === "archived"}
      archiving={false}
      onToggleArchive={() => {}}
      isApp
      pageContext={pageContext}
    />
  );
}
