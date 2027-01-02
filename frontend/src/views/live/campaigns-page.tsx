import { useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ChevronRight, FolderKanban, Plus } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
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
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { LiveApiError } from "@/live/client.ts";
import {
  canCreateCampaign,
  EMPTY_VALUE_LABEL,
  formatDateId,
  getErrorMessage,
} from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import type { CampaignSummary, LiveRole } from "@/live/types.ts";
import { useLiveResource, useLiveSession } from "@/live/use-live.ts";
import {
  BriefStatusBadge,
  LiveErrorState,
  LiveLoadingBlock,
  LiveNoSessionState,
  LivePageShell,
} from "./components/live-page-shell.tsx";

function LiveCampaignsContent({
  workspaceId,
  companyId,
  role,
}: {
  workspaceId: string;
  companyId: string;
  role: LiveRole;
}) {
  const navigate = useNavigate();
  const nameInputId = useId();
  const allowedToCreate = canCreateCampaign(role);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [needsProfileConfirm, setNeedsProfileConfirm] = useState(false);

  const resource = useLiveResource<CampaignSummary[]>(
    () => liveClient().listCampaigns(),
    [companyId, role],
  );

  const handleCreate = async () => {
    if (!allowedToCreate || creating) return;
    setCreateError(null);
    setNeedsProfileConfirm(false);
    setCreating(true);
    try {
      const trimmed = name.trim();
      const created = await liveClient().createCampaign(
        trimmed === "" ? undefined : trimmed,
      );
      setName("");
      toast.success("Campaign baru dibuat.");
      navigate(`/w/${workspaceId}/live/campaign/${created.id}`);
    } catch (err) {
      setCreateError(getErrorMessage(err));
      if (
        err instanceof LiveApiError &&
        err.kode === "PROFIL_BELUM_DIKONFIRMASI"
      ) {
        setNeedsProfileConfirm(true);
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">
          Campaign
        </h1>
        <p className="text-sm text-muted-foreground">
          Buat campaign baru, susun brief bersama AI, lalu ajukan ke Owner.
        </p>
      </div>

      <Card className="gap-4 py-5">
        <CardHeader className="px-4 pb-0 sm:px-6">
          <CardTitle className="text-base font-semibold">
            Buat campaign baru
          </CardTitle>
          <CardDescription className="text-xs">
            {allowedToCreate
              ? "Berikan nama singkat agar mudah dikenali tim."
              : "Hanya Kreatif yang dapat membuat campaign baru."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 px-4 sm:px-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreate();
            }}
            className="space-y-2"
          >
            <Label htmlFor={nameInputId}>Nama campaign</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id={nameInputId}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="Contoh: Promo Akhir Bulan"
                disabled={!allowedToCreate || creating}
                className="bg-background"
              />
              <Button
                type="submit"
                disabled={!allowedToCreate || creating}
                className="shrink-0 cursor-pointer"
              >
                {creating ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Plus className="size-3.5" />
                )}
                Buat campaign
              </Button>
            </div>
          </form>

          {createError && (
            <Alert variant="destructive">
              <AlertCircle />
              <AlertTitle>Campaign belum bisa dibuat</AlertTitle>
              <AlertDescription className="space-y-2 break-words">
                <p>{createError}</p>
                {needsProfileConfirm && (
                  <Link
                    to={`/w/${workspaceId}/live/profil`}
                    className="inline-flex text-xs font-medium underline underline-offset-4"
                  >
                    Buka profil perusahaan
                  </Link>
                )}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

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
              <FolderKanban />
            </EmptyMedia>
            <EmptyTitle>Belum ada campaign</EmptyTitle>
            <EmptyDescription>
              {allowedToCreate
                ? "Buat campaign pertama setelah Owner mengonfirmasi profil perusahaan."
                : "Campaign yang dibuat tim Kreatif akan tampil di sini."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="space-y-2">
          {resource.data.map((campaign) => (
            <li key={campaign.id}>
              <Link
                to={`/w/${workspaceId}/live/campaign/${campaign.id}`}
                className="flex min-w-0 cursor-pointer items-center justify-between gap-3 rounded-lg border bg-card p-4 transition-colors hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-foreground">
                      {campaign.nama || EMPTY_VALUE_LABEL}
                    </p>
                    {campaign.brief_terakhir ? (
                      <>
                        <BriefStatusBadge
                          status={campaign.brief_terakhir.status}
                        />
                        <Badge variant="outline">
                          Versi {campaign.brief_terakhir.versi}
                        </Badge>
                      </>
                    ) : (
                      <Badge variant="outline">{EMPTY_VALUE_LABEL}</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Dibuat {formatDateId(campaign.dibuat_pada)}
                  </p>
                </div>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function LiveCampaignsPage() {
  const { workspaceId = "" } = useParams();
  const session = useLiveSession();

  return (
    <LivePageShell
      breadcrumbs={[
        {
          label: session?.perusahaan.nama ?? "Ruang Demo",
          to: workspaceId ? `/w/${workspaceId}` : undefined,
        },
        { label: "Campaign" },
      ]}
      role={session?.peran}
    >
      {!session ? (
        <LiveNoSessionState />
      ) : (
        <LiveCampaignsContent
          key={`${session.perusahaan.id}:${session.peran}`}
          workspaceId={workspaceId}
          companyId={session.perusahaan.id}
          role={session.peran}
        />
      )}
    </LivePageShell>
  );
}
