import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { formatRupiah, getErrorMessage } from "@/live/forms.ts";
import { formatNumber, METRIC_LABELS, RESULT_STATUS_LABELS, STAGE_LABELS } from "@/live/labels.ts";
import { liveClient } from "@/live/session.ts";
import type { LiveRole } from "@/live/types.ts";
import { useAction } from "@/live/use-action.ts";
import { useLiveResource } from "@/live/use-live.ts";
import { ActionError, CsvImport } from "./campaign-shared.tsx";
import { LiveErrorState, LiveLoadingBlock, StreamStepsPanel } from "./live-page-shell.tsx";

export function CampaignResultsTab({ campaignId, role }: { campaignId: string; role: LiveRole }) {
  const evaluation = useLiveResource(() => liveClient().getEvaluation(campaignId), [campaignId, role]);
  const { busy, error, steps, run } = useAction();

  const explain = async () => {
    if (await run("jelaskan", (onEvent, signal) => liveClient().explainEvaluation(campaignId, onEvent, signal))) {
      evaluation.reload();
    }
  };

  return (
    <div className="space-y-6">
      {evaluation.error ? (
        <LiveErrorState message={getErrorMessage(evaluation.error)} onRetry={evaluation.reload} />
      ) : !evaluation.data ? (
        <LiveLoadingBlock />
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              {evaluation.data.selesai ? "Campaign sudah selesai." : "Campaign belum selesai, jadi angkanya masih bisa berubah."}
            </p>
            <p className="text-sm">
              Omzet <span className="text-lg font-semibold tabular-nums">{formatRupiah(evaluation.data.omzet)}</span>
            </p>
          </div>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full min-w-lg text-sm">
              <thead className="border-b text-left text-muted-foreground">
                <tr>
                  <th className="p-3 font-medium">Tahap</th>
                  <th className="p-3 font-medium">Ukuran</th>
                  <th className="p-3 text-right font-medium">Target</th>
                  <th className="p-3 text-right font-medium">Hasil</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {evaluation.data.tahap.map((stage) => (
                  <tr key={stage.tahap}>
                    <td className="p-3">{STAGE_LABELS[stage.tahap]}</td>
                    <td className="p-3">{METRIC_LABELS[stage.ukuran]}</td>
                    <td className="p-3 text-right tabular-nums">{formatNumber(stage.target)}</td>
                    <td className="p-3 text-right tabular-nums">{formatNumber(stage.hasil)}</td>
                    <td className="p-3">
                      <Badge variant={stage.status === "tidak_tercapai" ? "destructive" : stage.status === "tercapai" ? "default" : "secondary"}>
                        {RESULT_STATUS_LABELS[stage.status]}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {evaluation.data.penjelasan && (
            <section className="space-y-2 rounded-xl border bg-card p-4 text-sm">
              <h2 className="font-medium">Penjelasan AI</h2>
              <p className="whitespace-pre-wrap">{evaluation.data.penjelasan}</p>
              {evaluation.data.saran && <p className="whitespace-pre-wrap text-muted-foreground">{evaluation.data.saran}</p>}
            </section>
          )}
          {role === "owner" && (
            <Button type="button" disabled={busy !== null} onClick={() => void explain()}>
              {busy && <Spinner />} {evaluation.data.penjelasan ? "Jelaskan ulang" : "Jelaskan hasil dengan AI"}
            </Button>
          )}
          <StreamStepsPanel title="AI membaca hasil" steps={steps} running={busy !== null} />
          <ActionError message={error} />
        </>
      )}
      {role === "marketing" && (
        <CsvImport
          title="Impor reach harian"
          columns="tanggal, reach"
          onImport={(csv) => liveClient().importReach(campaignId, csv)}
          onDone={evaluation.reload}
        />
      )}
    </div>
  );
}
