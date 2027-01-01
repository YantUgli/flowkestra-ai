import { useState } from "react";
import { useQuery } from "convex/react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  BookOpen,
  Brain,
  FileText,
  LayoutTemplate,
  Network,
  RefreshCw,
  ShieldCheck,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { getCompanyIndustryLabel } from "@/convex/lib/company_context.ts";
import BusinessScanModal from "@/components/business-scan-modal.tsx";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";
import TopBar from "../../../_components/top-bar.tsx";
import SopList from "../sop-list.tsx";
import ActiveKnowledgeTab from "./active-knowledge-tab.tsx";
import BrandTemplatesTab from "./brand-templates-tab.tsx";
import DocumentsTab from "./documents-tab.tsx";
import MemoryTab from "./memory-tab.tsx";
import OntologyGraphTab from "./ontology-graph-tab.tsx";
import RulesBrandVoiceTab from "./rules-brand-voice-tab.tsx";

type VaultShelf =
  | "docs"
  | "guides"
  | "templates"
  | "rules"
  | "memory"
  | "active"
  | "graph";

type ShelfItem = {
  id: VaultShelf;
  label: string;
  icon: LucideIcon;
  count?: number;
};

type ShelfGroup = {
  label: string;
  items: ShelfItem[];
};

function normalizeVaultShelf(raw: string | null): VaultShelf {
  if (raw === "guides") return "guides";
  if (raw === "templates" || raw === "brand-templates") return "templates";
  if (raw === "rules") return "rules";
  if (raw === "memory") return "memory";
  if (raw === "active") return "active";
  if (raw === "graph") return "graph";
  // Default and legacy "documents" normalize to "docs".
  return "docs";
}

function isSyncedMirror(sourceKind?: string): boolean {
  return (
    sourceKind === "foundation" ||
    sourceKind === "strategy_session" ||
    sourceKind === "strategy_report"
  );
}

function formatCustomerType(customerType?: string): string {
  if (customerType === "b2b") return "B2B";
  if (customerType === "b2c") return "B2C";
  return "B2B & B2C";
}

export default function KnowledgePage() {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const [searchParams, setSearchParams] = useSearchParams();
  const [scanOpen, setScanOpen] = useState(false);

  const activeShelf = normalizeVaultShelf(searchParams.get("tab"));

  const businessIdentity = useQuery(api.workspaces.getBusinessIdentity, {
    workspaceId: wsId,
  });
  const perms = useQuery(api.knowledge.getPermissions, { workspaceId: wsId });
  const docs = useQuery(api.knowledge.listDocs, { workspaceId: wsId });
  const sops = useQuery(api.sops.list, { workspaceId: wsId });
  const rules = useQuery(api.rules.list, { workspaceId: wsId });
  const brandData = useQuery(api.documents.getBrandAndTemplates, {
    workspaceId: wsId,
  });
  const isAdmin = perms?.isAdmin ?? false;

  const manualDocsCount = docs
    ? docs.filter((d) => !d.sourceKind || d.sourceKind === "manual").length
    : undefined;
  const syncedDocsCount = docs
    ? docs.filter((d) => isSyncedMirror(d.sourceKind)).length
    : undefined;
  const guidesCount = sops?.length;
  const rulesCount = rules?.length;
  const templatesCount = brandData?.templates.length;

  const selectShelf = (shelf: VaultShelf) => {
    setSearchParams(shelf === "docs" ? {} : { tab: shelf }, { replace: true });
  };

  const profileSummary = businessIdentity
    ? [
        businessIdentity.businessName,
        getCompanyIndustryLabel(businessIdentity.industry),
        formatCustomerType(businessIdentity.customerType),
      ]
        .filter(Boolean)
        .join(" · ")
    : "Loading company profile…";

  const stats: Array<{ label: string; value: number | undefined }> = [
    { label: "Docs", value: manualDocsCount },
    { label: "Guides", value: guidesCount },
    { label: "Rules", value: rulesCount },
    { label: "Templates", value: templatesCount },
  ];

  const shelfGroups: ShelfGroup[] = [
    {
      label: "Library",
      items: [
        { id: "docs", label: "Documents", icon: FileText, count: manualDocsCount },
        {
          id: "guides",
          label: "Guides & Playbooks",
          icon: BookOpen,
          count: guidesCount,
        },
        {
          id: "templates",
          label: "Document Templates",
          icon: LayoutTemplate,
          count: templatesCount,
        },
      ],
    },
    {
      label: "AI Guidance",
      items: [
        {
          id: "rules",
          label: "Brand Voice & Rules",
          icon: ShieldCheck,
          count: rulesCount,
        },
        { id: "memory", label: "Memory", icon: Brain },
        {
          id: "active",
          label: "Synced Knowledge",
          icon: RefreshCw,
          count: syncedDocsCount,
        },
      ],
    },
    {
      label: "Visual",
      items: [{ id: "graph", label: "Connection Map", icon: Network }],
    },
  ];

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Company Vault" />
      <div className="@container flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[640px]:flex-row">
          {/* Left Shaded Rail */}
          <aside className="flex max-h-[38%] min-h-0 shrink-0 flex-col gap-3 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[640px]:max-h-none @[640px]:w-[252px] @[640px]:border-r @[640px]:border-b-0 @[820px]:w-[280px]">
            {/* Card #1: Company Vault Summary */}
            <div className="space-y-2.5 rounded-xl border border-border/80 bg-sidebar-accent p-3 shadow-[inset_2.5px_0_0_var(--primary)]">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-sidebar-accent-foreground">
                    Company Vault
                  </h2>
                  <Link
                    to={`/w/${wsId}/settings?tab=defaults`}
                    className="inline-flex h-5 shrink-0 items-center gap-0.5 rounded-md border border-primary/50 bg-primary/10 px-1.5 text-[10px] font-medium text-primary transition-colors hover:bg-primary/15"
                  >
                    <span>Settings</span>
                    <ArrowUpRight className="size-2.5" />
                  </Link>
                </div>
                <p className="text-[11px] leading-snug text-muted-foreground">
                  {profileSummary}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="flex items-center justify-between gap-1 rounded-lg bg-foreground/[0.05] px-2.5 py-1.5"
                  >
                    <span className="text-[10px] text-muted-foreground">
                      {stat.label}
                    </span>
                    <span className="text-xs font-semibold text-sidebar-accent-foreground tabular-nums">
                      {stat.value ?? "—"}
                    </span>
                  </div>
                ))}
              </div>

              {isAdmin && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setScanOpen(true)}
                  className="h-8 w-full cursor-pointer gap-1.5 border-border/80 bg-background/70 text-xs font-medium hover:bg-background"
                >
                  <Upload className="size-3.5 text-primary" />
                  Scan &amp; Upload Docs
                </Button>
              )}
            </div>

            {/* Grouped Shelf Navigation */}
            <nav
              aria-label="Company Vault shelves"
              className="space-y-4 border-t border-border/60 pt-2.5"
            >
              {shelfGroups.map((group) => (
                <div key={group.label} className="space-y-1">
                  <p className="px-2.5 pb-0.5 text-[11px] font-medium text-muted-foreground">
                    {group.label}
                  </p>
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeShelf === item.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            aria-current={active ? "page" : undefined}
                            onClick={() => selectShelf(item.id)}
                            className={cn(
                              "flex h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                              active
                                ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                                : "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <Icon className="size-3.5 shrink-0" />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.count !== undefined && (
                              <span className="shrink-0 rounded-full bg-foreground/8 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                                {item.count}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
          </aside>

          {/* Right Calm Stage */}
          <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 md:p-8">
            <div
              className={cn(
                "mx-auto",
                activeShelf === "graph" ? "max-w-none" : "max-w-4xl",
              )}
            >
              {activeShelf === "docs" && <DocumentsTab workspaceId={wsId} />}

              {activeShelf === "guides" && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="font-serif text-2xl font-semibold tracking-tight">
                      Guides &amp; Playbooks
                    </h2>
                  </div>
                  <SopList embedded />
                </div>
              )}

              {activeShelf === "templates" && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="font-serif text-2xl font-semibold tracking-tight">
                      Document Templates
                    </h2>
                  </div>
                  <BrandTemplatesTab workspaceId={wsId} embedded />
                </div>
              )}

              {activeShelf === "rules" && (
                <RulesBrandVoiceTab workspaceId={wsId} />
              )}

              {activeShelf === "memory" && (
                <MemoryTab
                  workspaceId={wsId}
                  onOpenConnectionMap={() => selectShelf("graph")}
                />
              )}

              {activeShelf === "active" && (
                <ActiveKnowledgeTab workspaceId={wsId} />
              )}

              {activeShelf === "graph" && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="font-serif text-2xl font-semibold tracking-tight">
                      Connection Map
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Visual map of how your company, projects, agents, and saved memories connect.
                    </p>
                  </div>
                  <OntologyGraphTab workspaceId={wsId} />
                </div>
              )}
            </div>
          </main>
        </div>
      </div>

      <BusinessScanModal
        open={scanOpen}
        onOpenChange={setScanOpen}
        workspaceId={wsId}
      />
    </div>
  );
}
