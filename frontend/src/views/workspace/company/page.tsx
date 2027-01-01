import { Suspense } from "react";
import { Navigate, useParams } from "react-router-dom";
import { Hourglass } from "lucide-react";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { resolveCartridgeEntry, resolveCompanySection } from "@/lib/workspace-apps.ts";
import TopBar from "../_components/top-bar.tsx";

function SectionSkeleton({ title }: { title: string }) {
  return (
    <div className="flex h-full flex-col">
      <TopBar title={title} />
      <div className="mx-auto w-full max-w-5xl space-y-4 p-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    </div>
  );
}

export default function CompanySectionPage({ slug }: { slug: string }) {
  const { workspaceId } = useParams();
  if (slug === "members") return <Navigate replace to={`/w/${workspaceId}/settings?tab=team`} />;
  if (slug === "billing") return <Navigate replace to={`/w/${workspaceId}/settings?tab=billing`} />;
  const section = resolveCompanySection(slug);
  if (!section) return <Navigate replace to={`/w/${workspaceId}`} />;
  if (slug === "omni-erp") return <Navigate replace to={`/w/${workspaceId}/back-office`} />;

  const cartridge = resolveCartridgeEntry(slug);
  if (cartridge) {
    const CartridgeComponent = cartridge.loadComponent;
    const sectionMode =
      slug === "marketing"
        ? ("marketing" as const)
        : slug === "creative-social"
          ? ("creative_social" as const)
          : slug === "sales-ops"
            ? ("sales_ops" as const)
            : slug === "omni-growth"
              ? ("all" as const)
              : undefined;
    return (
      <Suspense fallback={<SectionSkeleton title={section.label} />}>
        <CartridgeComponent {...(sectionMode ? { sectionMode } : {})} />
      </Suspense>
    );
  }

  const SectionIcon = section.icon ?? Hourglass;
  return (
    <div className="flex h-full flex-col">
      <TopBar title={section.label} />
      <div className="flex flex-1 items-center justify-center overflow-auto p-6">
        <div className="mx-auto max-w-md text-center">
          <Empty className="border-dashed">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SectionIcon />
              </EmptyMedia>
              <EmptyTitle>{section.label} · Coming soon</EmptyTitle>
              <EmptyDescription>{section.description}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </div>
      </div>
    </div>
  );
}
