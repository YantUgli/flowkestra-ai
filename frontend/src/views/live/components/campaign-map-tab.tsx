import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/live/forms.ts";
import { formatNumber, METRIC_LABELS, RESULT_STATUS_LABELS, STAGE_LABELS } from "@/live/labels.ts";
import { liveClient } from "@/live/session.ts";
import type { LiveRole, StageCard } from "@/live/types.ts";
import { useAction } from "@/live/use-action.ts";
import { useLiveResource, useLiveSession } from "@/live/use-live.ts";
import { ActionError, AssetStatusBadge, RoleNotice } from "./campaign-shared.tsx";
import { canContinueAs, ContinueAs } from "./continue-as.tsx";
import { LiveErrorState, LiveLoadingBlock, StreamStepsPanel } from "./live-page-shell.tsx";

const STAGE_TAB: Record<StageCard["tahap"], string> = { TOFU: "konten", MOFU: "konten", BOFU: "pelanggan" };

export function CampaignMapTab({
  workspaceId,
  campaignId,
  role,
  activeBriefId,
  onOpenTab,
}: {
  workspaceId: string;
  campaignId: string;
  role: LiveRole;
  activeBriefId: string | null;
  onOpenTab: (tab: string) => void;
}) {
  const session = useLiveSession();
  const map = useLiveResource(
    () => (activeBriefId ? liveClient().getMap(campaignId) : Promise.resolve([])),
    [campaignId, role, activeBriefId],
  );
  const { busy, error, steps, run } = useAction();

  if (!activeBriefId) return <RoleNotice>Peta campaign muncul setelah Owner menyetujui brief.</RoleNotice>;
  if (map.error) return <LiveErrorState message={getErrorMessage(map.error)} onRetry={map.reload} />;
  if (!map.data) return <LiveLoadingBlock />;

  const hasTasks = map.data.some((card) => card.tugas.length > 0);
  const showContinueLine =
    role === "owner" &&
    hasTasks &&
    (canContinueAs(session, "marketing") || canContinueAs(session, "sales"));
  const campaignPath = `/w/${workspaceId}/live/campaign/${campaignId}`;

  const act = async (name: string, work: Parameters<typeof run>[1]) => {
    if (await run(name, work)) map.reload();
  };

  return (
    <div className="space-y-4">
      {!hasTasks &&
        (role === "owner" ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
            <p className="text-sm">Brief sudah disetujui, tetapi tugasnya belum dibagi.</p>
            <Button
              type="button"
              disabled={busy !== null}
              onClick={() =>
                void act("tugas", (onEvent, signal) => liveClient().createTasks(activeBriefId, onEvent, signal))
              }
            >
              {busy === "tugas" && <Spinner />} Bagi tugas
            </Button>
          </div>
        ) : (
          <RoleNotice>Menunggu Owner membagi tugas.</RoleNotice>
        ))}
      <StreamStepsPanel title="AI membagi tugas" steps={steps} running={busy === "tugas"} />
      <ActionError message={error} />
      <div className="grid gap-4 lg:grid-cols-3">
        {map.data.map((card) => (
          <section key={card.tahap} className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4">
            <div className="space-y-2">
              <h2 className="font-medium">{STAGE_LABELS[card.tahap]}</h2>
              <AssetStatusBadge status={card.status} />
              {card.alasan && <p className="text-sm text-destructive">{card.alasan}</p>}
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted-foreground">{METRIC_LABELS[card.hasil.ukuran]}</dt>
              <dd className="text-right font-medium tabular-nums">{formatNumber(card.hasil.hasil)}</dd>
              <dt className="text-muted-foreground">Target</dt>
              <dd className="text-right tabular-nums">{formatNumber(card.hasil.target)}</dd>
              <dt className="text-muted-foreground">Status</dt>
              <dd className="text-right">{RESULT_STATUS_LABELS[card.hasil.status]}</dd>
            </dl>
            <ul className="space-y-2 text-sm">
              {card.tugas.map((task) => (
                <li key={task.id}>
                  <label className="flex items-start gap-2">
                    <Checkbox
                      checked={task.status === "selesai"}
                      disabled={role !== task.peran || busy !== null}
                      onCheckedChange={(checked) =>
                        void act("status", async () => {
                          await liveClient().setTaskStatus(task.id, checked === true ? "selesai" : "belum");
                        })
                      }
                    />
                    <span>
                      {task.judul}{" "}
                      <span className="text-xs text-muted-foreground">
                        ({task.peran === "marketing" ? "Marketing" : "Sales"})
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <Button type="button" variant="outline" size="sm" className="mt-auto" onClick={() => onOpenTab(STAGE_TAB[card.tahap])}>
              {card.tahap === "BOFU" ? "Buka pelanggan & pesan" : "Buka caption & tautan"}
            </Button>
          </section>
        ))}
      </div>
      {showContinueLine && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Tugas yang belum ada orangnya bisa Anda kerjakan sendiri.</span>
          <ContinueAs role="marketing" to={`${campaignPath}?tab=konten`} />
          <ContinueAs role="sales" to={`${campaignPath}?tab=pelanggan`} />
        </div>
      )}
    </div>
  );
}
