"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { api, ApiError, type WorkspaceSummary } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { LandingPagesTab } from "@/components/creative/LandingPagesTab";
import { SocialStudioTab } from "@/components/creative/SocialStudioTab";
import { DocumentsStudioTab } from "@/components/creative/DocumentsStudioTab";
import { ApprovalQueueTab } from "@/components/creative/ApprovalQueueTab";

const TABS = [
  { key: "landing", label: "Landing Pages" },
  { key: "social", label: "Social & Calendar" },
  { key: "documents", label: "Documents & Brand Kit" },
  { key: "approvals", label: "Approvals" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function isTabKey(val: string | null): val is TabKey {
  return TABS.some((t) => t.key === val);
}

function CreativeStudioInner() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params?.workspaceId || "";
  const searchParams = useSearchParams();
  const router = useRouter();

  const tabParam = searchParams.get("tab");
  const activeTab: TabKey = isTabKey(tabParam) ? tabParam : "landing";

  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approvalRefresh, setApprovalRefresh] = useState(0);

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    api.workspaces
      .get(workspaceId)
      .then((ws) => {
        if (!active) return;
        setWorkspace(ws);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat Creative Studio.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const selectTab = (key: TabKey) => {
    router.replace(`/w/${workspaceId}/creative?tab=${key}`, { scroll: false });
  };

  const role = workspace?.role || "viewer";
  const isAdmin = role === "owner" || role === "admin";
  const canEdit = role === "owner" || role === "admin" || role === "member";

  return (
    <AppShell workspaceId={workspaceId}>
      <div className="space-y-6">
        <header className="space-y-1.5">
          <h1 className="text-2xl font-bold sm:text-3xl">Creative & Docs Studio</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Kelola Landing Pages publik, konten sosial dengan tautan review klien, Brand Kit,
            dokumen quotation/invoice, dan antrean persetujuan.
          </p>
        </header>

        <div role="tablist" aria-label="Bagian Creative & Docs Studio" className="fk-tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`ctab-${t.key}`}
              aria-selected={activeTab === t.key}
              aria-controls={`cpanel-${t.key}`}
              onClick={() => selectTab(t.key)}
              className="fk-tab"
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat Creative Studio...</p>}
        {!loading && error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}

        {!loading && !error && workspace && (
          <div id={`cpanel-${activeTab}`} role="tabpanel" aria-labelledby={`ctab-${activeTab}`}>
            {activeTab === "landing" && (
              <LandingPagesTab workspaceId={workspaceId} canEdit={canEdit} />
            )}
            {activeTab === "social" && (
              <SocialStudioTab workspaceId={workspaceId} canEdit={canEdit} />
            )}
            {activeTab === "documents" && (
              <DocumentsStudioTab
                workspaceId={workspaceId}
                canEdit={canEdit}
                onSubmittedApproval={() => setApprovalRefresh((k) => k + 1)}
              />
            )}
            {activeTab === "approvals" && (
              <ApprovalQueueTab
                workspaceId={workspaceId}
                isAdmin={isAdmin}
                refreshKey={approvalRefresh}
              />
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function CreativeStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] p-6">
          <p className="text-sm text-[var(--text-muted)]">Memuat Creative Studio...</p>
        </div>
      }
    >
      <CreativeStudioInner />
    </Suspense>
  );
}
