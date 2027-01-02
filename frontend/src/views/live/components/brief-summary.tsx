import { summarizeBrief } from "@/live/decision.ts";
import type { BriefResponse } from "@/live/types.ts";

export function BriefSummary({ brief }: { brief: BriefResponse }) {
  const { rows, projection } = summarizeBrief(brief);

  return (
    <div className="space-y-3">
      <dl className="divide-y rounded-lg border bg-background">
        {rows.map((row) => (
          <div
            key={row.label}
            className="grid grid-cols-1 gap-0.5 px-3 py-2.5 sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:items-baseline sm:gap-4"
          >
            <dt className="text-xs font-medium text-muted-foreground sm:text-sm">
              {row.label}
            </dt>
            <dd className="min-w-0 break-words text-sm font-medium text-foreground tabular-nums">
              <span>{row.value}</span>
              {row.note && (
                <p className="mt-0.5 text-xs font-normal text-muted-foreground">
                  {row.note}
                </p>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {projection && (
        <p className="text-sm text-muted-foreground">{projection}</p>
      )}
    </div>
  );
}
