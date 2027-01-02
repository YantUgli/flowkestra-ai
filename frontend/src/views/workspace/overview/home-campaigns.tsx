import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { describeHolder, type CampaignMaps } from "@/live/home.ts";
import type { CampaignSummary } from "@/live/types.ts";
import { LiveErrorState } from "@/views/live/components/live-page-shell.tsx";

const MAX_VISIBLE = 5;

export function HomeCampaigns({
  workspaceId,
  campaigns,
  maps,
  errorMessage,
  onRetry,
}: {
  workspaceId: string;
  campaigns: CampaignSummary[];
  maps: CampaignMaps;
  errorMessage: string | null;
  onRetry: () => void;
}) {
  if (!errorMessage && campaigns.length === 0) return null;

  const visible = campaigns.slice(0, MAX_VISIBLE);

  return (
    <section className="space-y-3" aria-labelledby="home-campaigns-heading">
      <h2 id="home-campaigns-heading" className="text-base font-semibold text-foreground">
        Sedang berjalan
      </h2>

      {errorMessage ? (
        <LiveErrorState message={errorMessage} onRetry={onRetry} />
      ) : (
        <div className="space-y-2.5">
          <ul className="divide-y rounded-xl border bg-card text-card-foreground">
            {visible.map((campaign) => (
              <li key={campaign.id}>
                <Link
                  to={`/w/${workspaceId}/live/campaign/${campaign.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-foreground break-words">
                      {campaign.nama}
                    </p>
                    <p className="text-xs text-muted-foreground break-words">
                      {describeHolder(campaign, maps[campaign.id])}
                    </p>
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>

          {campaigns.length > MAX_VISIBLE && (
            <div>
              <Link
                to={`/w/${workspaceId}/live/campaign`}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                Lihat semua campaign
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
