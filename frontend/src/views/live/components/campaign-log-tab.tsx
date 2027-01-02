import { getErrorMessage } from "@/live/forms.ts";
import { describeAction } from "@/live/labels.ts";
import { liveClient } from "@/live/session.ts";
import type { LiveRole } from "@/live/types.ts";
import { useLiveResource } from "@/live/use-live.ts";
import { RoleNotice } from "./campaign-shared.tsx";
import { LiveErrorState, LiveLoadingBlock } from "./live-page-shell.tsx";

export function CampaignLogTab({ campaignId, role }: { campaignId: string; role: LiveRole }) {
  const log = useLiveResource(() => liveClient().listLog(campaignId), [campaignId, role]);
  if (log.error) return <LiveErrorState message={getErrorMessage(log.error)} onRetry={log.reload} />;
  if (!log.data) return <LiveLoadingBlock />;
  if (log.data.length === 0) return <RoleNotice>Belum ada riwayat.</RoleNotice>;
  return (
    <ol className="divide-y rounded-xl border bg-card">
      {log.data.map((entry) => (
        <li key={entry.id} className="flex flex-wrap justify-between gap-2 p-3 text-sm">
          <span>
            <span className="font-medium">{entry.pelaku?.nama ?? "Sistem"}</span> {describeAction(entry)}
            {typeof entry.sesudah?.catatan === "string" && (
              <span className="block text-muted-foreground">“{entry.sesudah.catatan}”</span>
            )}
          </span>
          <time dateTime={entry.pada} className="text-muted-foreground">
            {new Date(entry.pada).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
          </time>
        </li>
      ))}
    </ol>
  );
}
