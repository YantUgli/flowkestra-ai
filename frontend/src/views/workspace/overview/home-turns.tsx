import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import type { Turn } from "@/live/home.ts";
import type { LiveRole } from "@/live/types.ts";
import { ContinueAs } from "@/views/live/components/continue-as.tsx";
import { LiveErrorState } from "@/views/live/components/live-page-shell.tsx";

const DEFAULT_VISIBLE_REST = 5;

export function getEmptyTurnHeadline(role: LiveRole): string {
  switch (role) {
    case "owner":
      return "Tidak ada yang perlu diputuskan.";
    case "kreatif":
      return "Tidak ada brief yang perlu dikerjakan.";
    case "marketing":
    case "sales":
      return "Tidak ada tugas yang menunggu.";
  }
}

export function HomeTurns({
  workspaceId,
  role,
  turns,
  newestApprovedCampaignId,
  errorMessage,
  onRetry,
}: {
  workspaceId: string;
  role: LiveRole;
  turns: Turn[];
  newestApprovedCampaignId: string | null;
  errorMessage: string | null;
  onRetry: () => void;
}) {
  const [showAll, setShowAll] = useState(false);

  const first = turns[0];
  const rest = turns.slice(1);
  const visibleRest = showAll ? rest : rest.slice(0, DEFAULT_VISIBLE_REST);
  const hiddenCount = Math.max(0, rest.length - DEFAULT_VISIBLE_REST);

  return (
    <section className="space-y-3" aria-labelledby="home-turns-heading">
      <h2 id="home-turns-heading" className="text-base font-semibold text-foreground">
        Giliran Anda
      </h2>

      {errorMessage && (
        <LiveErrorState message={errorMessage} onRetry={onRetry} />
      )}

      {first ? (
        <div className="space-y-3">
          <div className="space-y-4 rounded-xl border bg-card p-5 text-card-foreground">
            <div className="space-y-1">
              <p className="text-base font-semibold text-foreground break-words">
                {first.title}
              </p>
              <p className="text-sm text-muted-foreground break-words">
                {first.detail}
              </p>
            </div>
            <div>
              <Button asChild>
                <Link to={first.path}>
                  {first.action}
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
          </div>

          {visibleRest.length > 0 && (
            <ul className="divide-y rounded-xl border bg-card text-card-foreground">
              {visibleRest.map((turn) => (
                <li key={turn.id}>
                  <Link
                    to={turn.path}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:flex-nowrap"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-sm font-medium text-foreground break-words">
                        {turn.title}
                      </p>
                      <p className="text-xs text-muted-foreground break-words">
                        {turn.detail}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-primary">
                      {turn.action}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {hiddenCount > 0 && !showAll && (
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowAll(true)}
                className="cursor-pointer"
              >
                Lihat {hiddenCount} lainnya
              </Button>
            </div>
          )}
        </div>
      ) : !errorMessage ? (
        <div className="space-y-3 rounded-xl border bg-card p-5 text-card-foreground">
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              {getEmptyTurnHeadline(role)}
            </p>
            {role === "owner" && (
              <p className="text-sm text-muted-foreground">
                Kalau ada brief yang diajukan, kartunya muncul di sini.
              </p>
            )}
            {role === "marketing" && (
              <p className="text-sm text-muted-foreground">
                Tugas baru muncul setelah Owner menyetujui brief.
              </p>
            )}
          </div>
          {role === "owner" && (
            <ContinueAs
              role="kreatif"
              to={`/w/${workspaceId}/live/campaign`}
              label="Buat campaign sebagai Kreatif"
            />
          )}
          {role === "kreatif" && (
            <div>
              <Button asChild variant="outline" size="sm">
                <Link to={`/w/${workspaceId}/live/campaign`}>Buat campaign</Link>
              </Button>
            </div>
          )}
          {role === "sales" && newestApprovedCampaignId && (
            <div>
              <Button asChild variant="outline" size="sm">
                <Link
                  to={`/w/${workspaceId}/live/campaign/${newestApprovedCampaignId}?tab=pelanggan`}
                >
                  Impor order
                </Link>
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
