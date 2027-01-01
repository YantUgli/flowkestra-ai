"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { api, ApiError, type WorkspaceSummary } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { PipelineContactsTab } from "@/components/sales/PipelineContactsTab";
import { CompaniesCatalogTab } from "@/components/sales/CompaniesCatalogTab";
import { FormsRotatorsTab } from "@/components/sales/FormsRotatorsTab";
import { BookingsTab } from "@/components/sales/BookingsTab";
import { ChatbotsTab } from "@/components/sales/ChatbotsTab";
import { TicketsSupportTab } from "@/components/sales/TicketsSupportTab";

const TABS = [
  { key: "pipeline", label: "Pipeline & Contacts" },
  { key: "companies", label: "Companies & Catalog" },
  { key: "capture", label: "Forms & Links" },
  { key: "bookings", label: "Bookings" },
  { key: "chatbots", label: "Chatbots" },
  { key: "support", label: "Support Tickets & Feedback" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function isTabKey(val: string | null): val is TabKey {
  return TABS.some((t) => t.key === val);
}

function SalesOpsInner() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params?.workspaceId || "";
  const searchParams = useSearchParams();
  const router = useRouter();

  const tabParam = searchParams.get("tab");
  const activeTab: TabKey = isTabKey(tabParam) ? tabParam : "pipeline";

  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat Sales & Ops CRM.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const selectTab = (key: TabKey) => {
    router.replace(`/w/${workspaceId}/sales?tab=${key}`, { scroll: false });
  };

  const role = workspace?.role || "viewer";
  const canEdit = role === "owner" || role === "admin" || role === "member";
  const isAdmin = role === "owner" || role === "admin";

  return (
    <AppShell workspaceId={workspaceId}>
      <div className="space-y-6">
        <header className="space-y-1.5">
          <h1 className="text-2xl font-bold sm:text-3xl">Sales & Ops CRM</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Kelola pipeline kontak, perusahaan & katalog produk, lead form, WA rotator,
            kalender booking, chatbot website, dan tiket support pelanggan.
          </p>
        </header>

        <div role="tablist" aria-label="Bagian Sales & Ops CRM" className="fk-tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`stab-${t.key}`}
              aria-selected={activeTab === t.key}
              aria-controls={`spanel-${t.key}`}
              onClick={() => selectTab(t.key)}
              className="fk-tab"
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat modul CRM...</p>}
        {!loading && error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}

        {!loading && !error && workspace && (
          <div id={`spanel-${activeTab}`} role="tabpanel" aria-labelledby={`stab-${activeTab}`}>
            {activeTab === "pipeline" && (
              <PipelineContactsTab workspaceId={workspaceId} canEdit={canEdit} isAdmin={isAdmin} />
            )}
            {activeTab === "companies" && (
              <CompaniesCatalogTab workspaceId={workspaceId} canEdit={canEdit} />
            )}
            {activeTab === "capture" && (
              <FormsRotatorsTab workspaceId={workspaceId} canEdit={canEdit} />
            )}
            {activeTab === "bookings" && (
              <BookingsTab workspaceId={workspaceId} canEdit={canEdit} />
            )}
            {activeTab === "chatbots" && (
              <ChatbotsTab workspaceId={workspaceId} canEdit={canEdit} />
            )}
            {activeTab === "support" && (
              <TicketsSupportTab
                workspaceId={workspaceId}
                workspaceName={workspace.name}
                canEdit={canEdit}
              />
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function SalesOpsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[var(--text-muted)]">Memuat Sales & Ops CRM...</div>}>
      <SalesOpsInner />
    </Suspense>
  );
}
