"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { api, ApiError, type MarketingCatalog, type WorkspaceSummary } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { StrategyRoomTab } from "@/components/marketing/StrategyRoomTab";
import { FoundationsTab } from "@/components/marketing/FoundationsTab";
import { BriefsTab } from "@/components/marketing/BriefsTab";
import { CampaignsTab } from "@/components/marketing/CampaignsTab";
import { AdvisorDiscoveryTab } from "@/components/marketing/AdvisorDiscoveryTab";

const TABS = [
  { key: "strategy", label: "Strategy Room" },
  { key: "foundations", label: "Foundations" },
  { key: "briefs", label: "Briefs" },
  { key: "campaigns", label: "Campaigns" },
  { key: "advisor", label: "Advisor & Discovery" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function isTabKey(val: string | null): val is TabKey {
  return TABS.some((t) => t.key === val);
}

function MarketingStudioInner() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params?.workspaceId || "";
  const searchParams = useSearchParams();
  const router = useRouter();

  const tabParam = searchParams.get("tab");
  const activeTab: TabKey = isTabKey(tabParam) ? tabParam : "strategy";

  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const [catalog, setCatalog] = useState<MarketingCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    Promise.all([api.workspaces.get(workspaceId), api.marketing.catalog(workspaceId)])
      .then(([ws, cat]) => {
        if (!active) return;
        setWorkspace(ws);
        setCatalog(cat);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat Marketing Studio.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const selectTab = (key: TabKey) => {
    router.replace(`/w/${workspaceId}/marketing?tab=${key}`, { scroll: false });
  };

  const canEdit =
    workspace?.role === "owner" || workspace?.role === "admin" || workspace?.role === "member";

  return (
    <AppShell workspaceId={workspaceId}>
      <div className="space-y-6">
        <header className="space-y-1.5">
          <h1 className="text-2xl font-bold sm:text-3xl">Marketing Studio</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Strategy Room, fondasi playbook, brief dengan auto-prefill, kampanye funnel, serta
            advisor dan discovery.
          </p>
        </header>

        <div role="tablist" aria-label="Bagian Marketing Studio" className="fk-tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`mtab-${t.key}`}
              aria-selected={activeTab === t.key}
              aria-controls={`mpanel-${t.key}`}
              onClick={() => selectTab(t.key)}
              className="fk-tab"
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat Marketing Studio...</p>}
        {!loading && error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}

        {!loading && !error && workspace && (
          <div id={`mpanel-${activeTab}`} role="tabpanel" aria-labelledby={`mtab-${activeTab}`}>
            {activeTab === "strategy" && (
              <StrategyRoomTab workspaceId={workspaceId} canEdit={canEdit} catalog={catalog} />
            )}
            {activeTab === "foundations" && (
              <FoundationsTab workspaceId={workspaceId} canEdit={canEdit} catalog={catalog} />
            )}
            {activeTab === "briefs" && (
              <BriefsTab workspaceId={workspaceId} canEdit={canEdit} catalog={catalog} />
            )}
            {activeTab === "campaigns" && (
              <CampaignsTab workspaceId={workspaceId} canEdit={canEdit} catalog={catalog} />
            )}
            {activeTab === "advisor" && (
              <AdvisorDiscoveryTab workspaceId={workspaceId} canEdit={canEdit} />
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function MarketingStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] p-6">
          <p className="text-sm text-[var(--text-muted)]">Memuat Marketing Studio...</p>
        </div>
      }
    >
      <MarketingStudioInner />
    </Suspense>
  );
}
