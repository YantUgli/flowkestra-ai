import { useQuery } from "convex/react";
import { Link, useParams } from "react-router-dom";
import { History } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import DecisionLineageList from "@/components/decision-lineage-list.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty.tsx";
import { useAgentDraft } from "../_lib/use-agent-draft.ts";

export default function HistorySection() {
  const { roomId } = useParams();
  const { agent } = useAgentDraft();
  const scorecardHref = roomId
    ? `/w/${agent.workspaceId}/rooms/${roomId}/agents/${agent._id}/analytics?tab=overview`
    : `/w/${agent.workspaceId}/agents/${agent._id}/analytics?tab=overview`;
  const entries = useQuery(api.governance.listLineage, {
    workspaceId: agent.workspaceId,
    agentId: agent._id,
  });

  if (entries === undefined) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
    );
  }

  const allowedCount = (entries ?? []).filter((e) => e.outcome === "allowed").length;
  const blockedCount = (entries ?? []).filter((e) => e.outcome === "blocked").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Live audit trail of SOP lookups, memory updates, and accuracy checks by {agent.name}.
        </p>
        <div className="flex shrink-0 items-center gap-3 text-xs font-medium">
          <Link to={scorecardHref} className="text-primary hover:underline">
            Scorecard
          </Link>
          <Link to={`/w/${agent.workspaceId}/governance`} className="text-primary hover:underline">
            Company governance
          </Link>
        </div>
      </div>

      {entries.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">Total events</p>
            <p className="pt-0.5 text-lg font-semibold tabular-nums">{entries.length}</p>
          </div>
          <div className="rounded-lg border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">Allowed</p>
            <p className="pt-0.5 text-lg font-semibold tabular-nums text-emerald-500">{allowedCount}</p>
          </div>
          <div className="rounded-lg border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">Blocked</p>
            <p className="pt-0.5 text-lg font-semibold tabular-nums text-destructive">{blockedCount}</p>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <History />
            </EmptyMedia>
            <EmptyTitle>No activity recorded yet</EmptyTitle>
            <EmptyDescription>
              Entries appear automatically when {agent.name} looks up SOPs, searches docs, updates memory, or runs accuracy checks.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link
              to={`/w/${agent.workspaceId}/governance`}
              className="text-xs font-medium text-primary hover:underline"
            >
              Open Company Governance &amp; Checks
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <DecisionLineageList
          entries={entries}
          showAgentFilter={false}
          exportPrefix={`${agent.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-history`}
        />
      )}
    </div>
  );
}
