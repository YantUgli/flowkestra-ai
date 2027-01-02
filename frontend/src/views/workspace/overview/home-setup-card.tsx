import { Link } from "react-router-dom";
import { CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import type { SetupProgress } from "@/live/home.ts";
import { isSetupPending } from "@/live/setup.ts";
import type { ProfileResponse } from "@/live/types.ts";

const NEXT_LABELS: Record<SetupProgress["next"], string> = {
  mulai: "Mulai",
  lanjut: "Lanjutkan",
  campaign: "Buat campaign pertama",
};

export function HomeSetupCard({
  workspaceId,
  profile,
  campaignCount,
  progress,
}: {
  workspaceId: string;
  profile: ProfileResponse | null;
  campaignCount: number;
  progress: SetupProgress;
}) {
  const profileDone = !isSetupPending(profile);
  const campaignDone = campaignCount > 0;
  const pct = Math.round((progress.done / progress.total) * 100);

  return (
    <section className="space-y-4 rounded-xl border bg-card p-5 text-card-foreground">
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">
            Persiapan: {progress.done} dari {progress.total} selesai
          </h2>
          <span className="text-xs tabular-nums text-muted-foreground">
            {pct}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Kemajuan persiapan"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.done}
          aria-valuetext={`${progress.done} dari ${progress.total} selesai`}
          className="h-1.5 overflow-hidden rounded-full bg-primary/20"
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <ul className="divide-y rounded-lg border">
        <li className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
          <span className="flex min-w-0 items-center gap-2.5">
            {profileDone ? (
              <CheckCircle2 className="size-4 shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <Circle className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            <span className="font-medium text-foreground">Data usaha</span>
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {profileDone
              ? "Selesai"
              : `${progress.answered} dari 5 pertanyaan terisi`}
          </span>
        </li>
        <li className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
          <span className="flex min-w-0 items-center gap-2.5">
            {campaignDone ? (
              <CheckCircle2 className="size-4 shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <Circle className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            <span className="font-medium text-foreground">Campaign pertama</span>
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {campaignDone ? "Selesai" : "Belum dibuat"}
          </span>
        </li>
      </ul>

      <div>
        <Button asChild>
          <Link to={`/w/${workspaceId}/live/persiapan`}>
            {NEXT_LABELS[progress.next]}
          </Link>
        </Button>
      </div>
    </section>
  );
}
