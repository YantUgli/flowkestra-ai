import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { LiveApiError } from "@/live/client.ts";
import { getErrorMessage } from "@/live/forms.ts";
import { describeResults } from "@/live/home.ts";
import { liveClient } from "@/live/session.ts";
import type { CampaignSummary, EvaluationResponse, LiveRole } from "@/live/types.ts";
import { useLiveResource } from "@/live/use-live.ts";
import { LiveErrorState } from "@/views/live/components/live-page-shell.tsx";

export function HomeResults({
  workspaceId,
  companyId,
  role,
  campaign,
}: {
  workspaceId: string;
  companyId: string;
  role: LiveRole;
  campaign: CampaignSummary;
}) {
  const evaluationResource = useLiveResource<EvaluationResponse | null>(
    async () => {
      try {
        return await liveClient().getEvaluation(campaign.id);
      } catch (err) {
        if (err instanceof LiveApiError && err.status === 409) {
          return null;
        }
        throw err;
      }
    },
    [companyId, role, campaign.id],
  );

  if (evaluationResource.loading) return null;

  if (evaluationResource.error) {
    return (
      <section className="space-y-3" aria-labelledby="home-results-heading">
        <h2 id="home-results-heading" className="text-base font-semibold text-foreground">
          Hasil
        </h2>
        <LiveErrorState
          message={getErrorMessage(evaluationResource.error)}
          onRetry={evaluationResource.reload}
        />
      </section>
    );
  }

  if (!evaluationResource.data) return null;

  const summary = describeResults(evaluationResource.data);

  return (
    <section className="space-y-3" aria-labelledby="home-results-heading">
      <h2 id="home-results-heading" className="text-base font-semibold text-foreground">
        Hasil
      </h2>
      <div className="space-y-3 rounded-xl border bg-card p-5 text-card-foreground">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground break-words">
            {campaign.nama}
          </p>
          <p className="text-lg font-semibold tabular-nums text-foreground break-words">
            {summary.headline}
          </p>
        </div>
        <ul className="space-y-1 text-sm text-muted-foreground">
          {summary.lines.map((line, index) => (
            <li key={index} className="break-words">
              {line}
            </li>
          ))}
        </ul>
        <div>
          <Link
            to={`/w/${workspaceId}/live/campaign/${campaign.id}?tab=hasil`}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Lihat rincian hasil
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
