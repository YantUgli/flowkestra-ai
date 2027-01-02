import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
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
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  getErrorMessage,
  getQueueItemPath,
  getQueueKindLabel,
} from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import type { BriefResponse, LiveRole, QueueItem } from "@/live/types.ts";
import { useAction } from "@/live/use-action.ts";
import { useLiveResource, useLiveSession } from "@/live/use-live.ts";
import {
  BriefDecisionPanel,
  type BriefDecisionOutcome,
} from "./components/brief-decision-panel.tsx";
import { BriefSummary } from "./components/brief-summary.tsx";
import { ActionError } from "./components/campaign-shared.tsx";
import { ContinueAs } from "./components/continue-as.tsx";
import {
  LiveErrorState,
  LiveLoadingBlock,
  LiveNoSessionState,
  LivePageShell,
  QueueStatusBadge,
  StreamStepsPanel,
} from "./components/live-page-shell.tsx";

interface ApprovalResult {
  briefId: string;
  campaignId: string | null;
  judul: string;
  outcome: BriefDecisionOutcome;
}

function ApprovalResultCard({
  workspaceId,
  result,
  onShared,
}: {
  workspaceId: string;
  result: ApprovalResult;
  onShared: (briefId: string) => void;
}) {
  const { busy, error, steps, run } = useAction();
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const campaignPath = result.campaignId
    ? `/w/${workspaceId}/live/campaign/${result.campaignId}`
    : undefined;

  const retryShare = async () => {
    const ok = await run("tugas", (onEvent, signal) =>
      liveClient().createTasks(result.briefId, onEvent, signal),
    );
    if (ok && mountedRef.current) {
      onShared(result.briefId);
    }
  };

  if (result.outcome === "shared") {
    return (
      <Card className="min-w-0 gap-3 border-primary/30 py-4">
        <CardHeader className="px-4 pb-0 sm:px-6">
          <CardTitle className="text-base font-semibold">Brief disetujui</CardTitle>
          <CardDescription className="text-sm text-foreground">
            {`${result.judul}: tugas Marketing dan Sales sudah dibagi.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 px-4 sm:px-6">
          {campaignPath && (
            <Button asChild variant="outline" size="sm">
              <Link to={`${campaignPath}?tab=peta`}>Lihat pembagian tugas</Link>
            </Button>
          )}
          <ContinueAs
            role="marketing"
            to={campaignPath ? `${campaignPath}?tab=konten` : undefined}
          />
          <ContinueAs
            role="sales"
            to={campaignPath ? `${campaignPath}?tab=pelanggan` : undefined}
          />
        </CardContent>
      </Card>
    );
  }

  if (result.outcome === "share_failed") {
    return (
      <Card className="min-w-0 gap-3 border-destructive/40 py-4">
        <CardHeader className="px-4 pb-0 sm:px-6">
          <CardTitle className="text-base font-semibold">
            Brief disetujui, tetapi tugasnya belum terbagi
          </CardTitle>
          <CardDescription className="text-sm text-foreground">
            {`${result.judul}: persetujuan Anda sudah tersimpan.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 px-4 sm:px-6">
          <StreamStepsPanel
            title="Membagi tugas ke Marketing dan Sales"
            steps={steps}
            running={busy === "tugas"}
          />
          <ActionError message={error} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy !== null}
            onClick={() => void retryShare()}
            className="cursor-pointer"
          >
            {busy === "tugas" && <Spinner className="size-3.5" />}
            Bagi tugas lagi
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="min-w-0 gap-3 py-4">
      <CardHeader className="px-4 pb-0 sm:px-6">
        <CardTitle className="text-base font-semibold">
          Catatan Anda sudah dikirim ke Kreatif
        </CardTitle>
        <CardDescription className="text-sm text-foreground">
          {result.judul}
        </CardDescription>
      </CardHeader>
      <CardContent className="px-4 sm:px-6">
        <ContinueAs role="kreatif" to={campaignPath} />
      </CardContent>
    </Card>
  );
}

function OwnerBriefCardContent({
  item,
  targetUrl,
  onDecided,
  onConflict,
}: {
  item: QueueItem;
  targetUrl: string | null;
  onDecided: (item: QueueItem, outcome: BriefDecisionOutcome) => void;
  onConflict: () => void;
}) {
  const briefResource = useLiveResource<BriefResponse>(
    () => liveClient().getBrief(item.id),
    [item.id],
  );

  if (briefResource.loading && !briefResource.data) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Memuat ringkasan brief">
        <Skeleton className="h-32 w-full rounded-lg" />
        <Skeleton className="h-12 w-full rounded-lg" />
      </div>
    );
  }

  if (briefResource.error || !briefResource.data) {
    return (
      <LiveErrorState
        message={
          briefResource.error
            ? getErrorMessage(briefResource.error)
            : "Data brief tidak ditemukan."
        }
        onRetry={briefResource.reload}
      />
    );
  }

  return (
    <div className="space-y-4">
      <BriefSummary brief={briefResource.data} />
      <BriefDecisionPanel
        briefId={item.id}
        label={item.judul}
        compact
        onDecided={(_updated, outcome) => onDecided(item, outcome)}
        onConflict={onConflict}
      />
      {targetUrl && (
        <div>
          <Link
            to={targetUrl}
            className="inline-flex items-center gap-1 py-1 text-sm font-medium text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span>Baca brief lengkap</span>
            <ArrowUpRight className="size-3.5 shrink-0" />
          </Link>
        </div>
      )}
    </div>
  );
}

function QueueItemCard({
  workspaceId,
  role,
  item,
  onDecided,
  onReload,
}: {
  workspaceId: string;
  role: LiveRole;
  item: QueueItem;
  onDecided: (item: QueueItem, outcome: BriefDecisionOutcome) => void;
  onReload: () => void;
}) {
  const targetUrl = getQueueItemPath(workspaceId, item);
  const showBriefDecision = role === "owner" && item.jenis === "brief";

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

      {(showBriefDecision || targetUrl !== null) && (
        <CardContent className="px-4 sm:px-6">
          {showBriefDecision ? (
            <OwnerBriefCardContent
              item={item}
              targetUrl={targetUrl}
              onDecided={onDecided}
              onConflict={onReload}
            />
          ) : targetUrl ? (
            <Button asChild variant="outline" size="sm">
              <Link to={targetUrl}>
                {`Buka ${getQueueKindLabel(item.jenis).toLowerCase()}`}
              </Link>
            </Button>
          ) : null}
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
  const [results, setResults] = useState<ApprovalResult[]>([]);
  const resource = useLiveResource<QueueItem[]>(
    () => liveClient().getQueue(),
    [companyId, role],
  );

  const handleDecided = (item: QueueItem, outcome: BriefDecisionOutcome) => {
    setResults((prev) => [
      {
        briefId: item.id,
        campaignId: item.campaign_id,
        judul: item.judul,
        outcome,
      },
      ...prev.filter((entry) => entry.briefId !== item.id),
    ]);
  };

  const handleResultShared = (briefId: string) => {
    setResults((prev) =>
      prev.map((entry) =>
        entry.briefId === briefId ? { ...entry, outcome: "shared" } : entry,
      ),
    );
  };

  const decidedBriefIds = new Set(results.map((entry) => entry.briefId));
  const visibleItems = (resource.data ?? []).filter(
    (item) => !(item.jenis === "brief" && decidedBriefIds.has(item.id)),
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">
          Persetujuan
        </h1>
        <p className="text-sm text-muted-foreground">
          {role === "owner"
            ? "Yang menunggu keputusan Anda."
            : "Yang menunggu tindakan Anda."}
        </p>
      </div>

      {results.length > 0 && (
        <div role="status" className="space-y-3">
          {results.map((result) => (
            <ApprovalResultCard
              key={result.briefId}
              workspaceId={workspaceId}
              result={result}
              onShared={handleResultShared}
            />
          ))}
        </div>
      )}

      {resource.loading && !resource.data ? (
        <LiveLoadingBlock rows={3} />
      ) : resource.error ? (
        <LiveErrorState
          message={getErrorMessage(resource.error)}
          onRetry={resource.reload}
        />
      ) : visibleItems.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CheckCircle2 />
            </EmptyMedia>
            <EmptyTitle>Tidak ada yang menunggu</EmptyTitle>
            <EmptyDescription>
              Kalau ada pekerjaan baru, daftarnya muncul di sini.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => (
            <QueueItemCard
              key={`${item.jenis}-${item.id}`}
              workspaceId={workspaceId}
              role={role}
              item={item}
              onDecided={handleDecided}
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
