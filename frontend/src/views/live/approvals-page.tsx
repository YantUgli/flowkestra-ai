import { Link, useParams } from "react-router-dom";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { getErrorMessage, getQueueKindLabel } from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import type { LiveRole, QueueItem } from "@/live/types.ts";
import { useLiveResource, useLiveSession } from "@/live/use-live.ts";
import { BriefDecisionPanel } from "./components/brief-decision-panel.tsx";
import {
  LiveErrorState,
  LiveLoadingBlock,
  LiveNoSessionState,
  LivePageShell,
  QueueStatusBadge,
} from "./components/live-page-shell.tsx";

function QueueItemCard({
  workspaceId,
  role,
  item,
  onReload,
}: {
  workspaceId: string;
  role: LiveRole;
  item: QueueItem;
  onReload: () => void;
}) {
  const isUnconnected = item.jenis === "caption" || item.jenis === "pesan";
  const targetUrl =
    item.jenis === "profil"
      ? `/w/${workspaceId}/live/profil`
      : item.jenis === "brief" && item.campaign_id
        ? `/w/${workspaceId}/live/campaign/${item.campaign_id}`
        : null;

  return (
    <Card className="min-w-0 gap-4 py-4">
      <CardHeader className="px-4 pb-0 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{getQueueKindLabel(item.jenis)}</Badge>
              <QueueStatusBadge status={item.status} />
            </div>
            <CardTitle className="pt-1 text-base font-semibold break-words">
              {targetUrl ? (
                <Link
                  to={targetUrl}
                  className="inline-flex items-center gap-1 hover:text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span>{item.judul}</span>
                  <ArrowUpRight className="size-3.5 shrink-0" />
                </Link>
              ) : (
                item.judul
              )}
            </CardTitle>
            <CardDescription className="text-xs break-words">
              {item.alasan}
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      {(isUnconnected || (role === "owner" && item.jenis === "brief")) && (
        <CardContent className="px-4 sm:px-6">
          {isUnconnected && (
            <p className="rounded-lg border border-dashed bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              Layar ini belum tersambung.
            </p>
          )}
          {role === "owner" && item.jenis === "brief" && (
            <BriefDecisionPanel
              briefId={item.id}
              label={item.judul}
              compact
              onDecided={() => onReload()}
              onConflict={onReload}
            />
          )}
        </CardContent>
      )}
    </Card>
  );
}

function LiveApprovalsContent({
  workspaceId,
  companyId,
  role,
}: {
  workspaceId: string;
  companyId: string;
  role: LiveRole;
}) {
  const resource = useLiveResource<QueueItem[]>(
    () => liveClient().getQueue(),
    [companyId, role],
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">
          Persetujuan
        </h1>
        <p className="text-sm text-muted-foreground">
          Daftar pekerjaan yang sedang menunggu tindakan dari peran Anda.
        </p>
      </div>

      {resource.loading && !resource.data ? (
        <LiveLoadingBlock rows={3} />
      ) : resource.error ? (
        <LiveErrorState
          message={getErrorMessage(resource.error)}
          onRetry={resource.reload}
        />
      ) : !resource.data || resource.data.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CheckCircle2 />
            </EmptyMedia>
            <EmptyTitle>Antrean kosong</EmptyTitle>
            <EmptyDescription>
              Tidak ada item yang menunggu persetujuan atau tindak lanjut untuk peran ini saat ini.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="space-y-3">
          {resource.data.map((item) => (
            <QueueItemCard
              key={`${item.jenis}-${item.id}`}
              workspaceId={workspaceId}
              role={role}
              item={item}
              onReload={resource.reload}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function LiveApprovalsPage() {
  const { workspaceId = "" } = useParams();
  const session = useLiveSession();

  return (
    <LivePageShell
      breadcrumbs={[
        {
          label: session?.perusahaan.nama ?? "Ruang Demo",
          to: workspaceId ? `/w/${workspaceId}` : undefined,
        },
        { label: "Persetujuan" },
      ]}
      role={session?.peran}
    >
      {!session ? (
        <LiveNoSessionState />
      ) : (
        <LiveApprovalsContent
          key={`${session.perusahaan.id}:${session.peran}`}
          workspaceId={workspaceId}
          companyId={session.perusahaan.id}
          role={session.peran}
        />
      )}
    </LivePageShell>
  );
}
