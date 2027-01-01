import { useQuery } from "convex/react";
import { useParams } from "react-router-dom";
import { ArrowRightLeft, CheckCircle2, FileText, Receipt } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { BackOfficeProviderId } from "@/convex/back_office.ts";
import { IntegrationActionCard } from "@/components/integration-action-card.tsx";
import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import TopBar from "../../_components/top-bar.tsx";
import DocumentsLedgerTab from "./documents-ledger-tab.tsx";

type ConnectorCatalogItem = {
  id: BackOfficeProviderId;
  name: string;
  category: "accounting" | "ecommerce";
  description: string;
};

const BACK_OFFICE_CATALOG: ConnectorCatalogItem[] = [
  {
    id: "mekari_jurnal",
    name: "Mekari Jurnal",
    category: "accounting",
    description: "Sync won deals & invoices directly into Mekari Jurnal ledgers.",
  },
  {
    id: "accurate_online",
    name: "Accurate Online",
    category: "accounting",
    description: "Push sales invoices, tax, and customer records to Accurate.",
  },
  {
    id: "xero",
    name: "Xero",
    category: "accounting",
    description: "Sync multi-currency invoices and contacts with Xero Accounting.",
  },
  {
    id: "shopee",
    name: "Shopee",
    category: "ecommerce",
    description: "Import Shopee Seller orders & buyer inquiries into Back Office.",
  },
  {
    id: "tokopedia",
    name: "Tokopedia",
    category: "ecommerce",
    description: "Sync Tokopedia Merchant orders and fulfillment status.",
  },
  {
    id: "shopify",
    name: "Shopify",
    category: "ecommerce",
    description: "Sync Shopify storefront orders, SKUs, and customer invoices.",
  },
];

export default function BackOfficePage() {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const overview = useQuery(api.back_office.getBackOfficeOverview, {
    workspaceId: wsId,
  });

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Back Office" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif text-3xl font-semibold tracking-tight">
                Back Office
              </h1>
              <Badge
                variant="outline"
                className="border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400"
              >
                Accounting &amp; E-Commerce Bridge
              </Badge>
            </div>
            <p className="pt-1 text-sm text-muted-foreground">
              Manage your live business documents in Documents Ledger. Mekari Jurnal, Accurate, Xero, Shopee, Tokopedia, and Shopify sync connectors are coming soon.
            </p>
          </div>

          {overview === undefined ? (
            <Skeleton className="h-64 w-full rounded-xl" />
          ) : (
            <Tabs defaultValue="documents" className="space-y-4">
              <TabsList>
                <TabsTrigger value="documents" className="cursor-pointer gap-1.5">
                  <FileText className="size-3.5" />
                  Documents Ledger
                </TabsTrigger>
                <TabsTrigger value="ledger" className="cursor-pointer gap-1.5">
                  <Receipt className="size-3.5" />
                  Orders &amp; Invoices Bridge
                </TabsTrigger>
                <TabsTrigger value="connectors" className="cursor-pointer gap-1.5">
                  <ArrowRightLeft className="size-3.5" />
                  1-Click Connectors
                </TabsTrigger>
              </TabsList>

              <TabsContent value="documents" className="space-y-6">
                <DocumentsLedgerTab workspaceId={wsId} />
              </TabsContent>

              <TabsContent value="connectors" className="space-y-6">
                <section className="space-y-2.5">
                  <div>
                    <h2 className="text-sm font-semibold">Accounting &amp; Finance</h2>
                    <p className="text-xs text-muted-foreground">
                      Push Won Deals and customer invoices to your accounting software.
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {BACK_OFFICE_CATALOG.filter((c) => c.category === "accounting").map(
                      (item) => (
                        <IntegrationActionCard
                          key={item.id}
                          slug={item.id}
                          title={item.name}
                          description={item.description}
                          className="bg-muted/30 opacity-60"
                          badge={
                            <Badge variant="outline" className="text-[10px]">
                              Coming Soon
                            </Badge>
                          }
                          disabled
                          actionLabel="Coming Soon"
                        />
                      ),
                    )}
                  </div>
                </section>

                <section className="space-y-2.5">
                  <div>
                    <h2 className="text-sm font-semibold">E-Commerce &amp; Marketplaces</h2>
                    <p className="text-xs text-muted-foreground">
                      Sync storefront &amp; marketplace orders alongside CRM pipelines.
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {BACK_OFFICE_CATALOG.filter((c) => c.category === "ecommerce").map(
                      (item) => (
                        <IntegrationActionCard
                          key={item.id}
                          slug={item.id}
                          title={item.name}
                          description={item.description}
                          className="bg-muted/30 opacity-60"
                          badge={
                            <Badge variant="outline" className="text-[10px]">
                              Coming Soon
                            </Badge>
                          }
                          disabled
                          actionLabel="Coming Soon"
                        />
                      ),
                    )}
                  </div>
                </section>
              </TabsContent>

              <TabsContent value="ledger" className="space-y-6">
                <section className="rounded-xl border bg-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold">
                        Won Deals Ready to Sync
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Automatic syncing to external accounting ledgers is coming soon.
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[10px] text-muted-foreground">
                      Coming Soon
                    </Badge>
                  </div>

                  {overview.wonDeals.length === 0 ? (
                    <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                      No Won Deals yet in Sales &amp; Operations. Move a deal to Won to track it here.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {overview.wonDeals.map((deal) => (
                        <div
                          key={deal._id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold">
                              {deal.name}
                              {deal.company ? ` · ${deal.company}` : ""}
                            </p>
                            <p className="text-muted-foreground">
                              {deal.currency} {deal.dealValue.toLocaleString()}
                            </p>
                          </div>
                          {deal.alreadySynced ? (
                            <Badge
                              variant="outline"
                              className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400"
                            >
                              <CheckCircle2 className="size-3" />
                              Synced
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-[10px] text-muted-foreground"
                            >
                              Coming Soon
                            </Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-xl border bg-card p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Recent Sync Activity</h2>
                  {overview.syncLogs.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No invoices or orders synced yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {overview.syncLogs.map((log) => (
                        <div
                          key={log._id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <IntegrationIcon
                              slug={log.provider}
                              className="size-7"
                            />
                            <div>
                              <p className="font-medium">{log.title}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {log.externalRef} · {log.currency}{" "}
                                {log.amount.toLocaleString()}
                              </p>
                            </div>
                          </div>
                          <Badge variant="secondary" className="text-[10px]">
                            {log.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
    </div>
  );
}
