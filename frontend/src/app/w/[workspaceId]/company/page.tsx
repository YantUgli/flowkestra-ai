"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { api, ApiError, type WorkspaceSummary } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { KnowledgeTab } from "@/components/company/KnowledgeTab";
import { MemoryTab } from "@/components/company/MemoryTab";
import { RulesSopsTab } from "@/components/company/RulesSopsTab";
import { MembersTab } from "@/components/company/MembersTab";
import { GovernanceTab } from "@/components/company/GovernanceTab";
import { SettingsTab } from "@/components/company/SettingsTab";

const TABS = [
  { key: "knowledge", label: "Knowledge Vault" },
  { key: "memory", label: "Memory" },
  { key: "rules", label: "Rules & SOPs" },
  { key: "members", label: "Members & Invites" },
  { key: "governance", label: "Governance & Privacy" },
  { key: "settings", label: "Workspace Settings" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function isTabKey(val: string | null): val is TabKey {
  return TABS.some((t) => t.key === val);
}

function CompanyHubInner() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params?.workspaceId || "";
  const searchParams = useSearchParams();
  const router = useRouter();

  const tabParam = searchParams.get("tab");
  const activeTab: TabKey = isTabKey(tabParam) ? tabParam : "knowledge";
  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    api.workspaces
      .get(workspaceId)
      .then((data) => {
        if (!active) return;
        setWorkspace(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Gagal memuat data workspace.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const selectTab = (key: TabKey) => {
    router.replace(`/w/${workspaceId}/company?tab=${key}`, { scroll: false });
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = TABS[(index + 1) % TABS.length];
      selectTab(next.key);
      document.getElementById(`tab-${next.key}`)?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = TABS[(index - 1 + TABS.length) % TABS.length];
      selectTab(prev.key);
      document.getElementById(`tab-${prev.key}`)?.focus();
    }
  };

  const role = workspace?.role || "viewer";
  const isOwner = role === "owner";
  const isAdmin = role === "owner" || role === "admin";
  const canEdit = role === "owner" || role === "admin" || role === "member";

  return (
    <AppShell workspaceId={workspaceId}>
      <div className="space-y-6">
        <header className="space-y-1.5">
          <h1 className="text-2xl font-bold sm:text-3xl">Company Hub</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Pusat pengetahuan, memori, aturan operasional, anggota, dan tata kelola UU PDP untuk{" "}
            {workspace?.name || "workspace ini"}.
          </p>
        </header>

        <div role="tablist" aria-label="Bagian Company Hub" className="fk-tablist">
          {TABS.map((t, idx) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`tab-${t.key}`}
              aria-selected={activeTab === t.key}
              aria-controls={`panel-${t.key}`}
              tabIndex={activeTab === t.key ? 0 : -1}
              onClick={() => selectTab(t.key)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className="fk-tab"
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading && (
          <p className="text-sm text-[var(--text-muted)]">Memuat konteks Company Hub...</p>
        )}

        {!loading && error && (
          <div role="alert" className="fk-alert fk-alert-error">
            {error}
          </div>
        )}

        {!loading && !error && workspace && (
          <div id={`panel-${activeTab}`} role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
            {activeTab === "knowledge" && (
              <KnowledgeTab workspaceId={workspaceId} canEdit={canEdit} />
            )}
            {activeTab === "memory" && (
              <MemoryTab workspaceId={workspaceId} canEdit={canEdit} isAdmin={isAdmin} />
            )}
            {activeTab === "rules" && (
              <RulesSopsTab workspaceId={workspaceId} canEdit={canEdit} />
            )}
            {activeTab === "members" && (
              <MembersTab workspaceId={workspaceId} isOwner={isOwner} isAdmin={isAdmin} />
            )}
            {activeTab === "governance" && (
              <GovernanceTab workspaceId={workspaceId} canEdit={canEdit} />
            )}
            {activeTab === "settings" && (
              <SettingsTab
                workspace={workspace}
                isOwner={isOwner}
                isAdmin={isAdmin}
                onWorkspaceUpdated={setWorkspace}
              />
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function CompanyHubPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] p-6">
          <p className="text-sm text-[var(--text-muted)]">Memuat Company Hub...</p>
        </div>
      }
    >
      <CompanyHubInner />
    </Suspense>
  );
}
