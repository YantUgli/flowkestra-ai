import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api.js";
import { Input } from "@/components/ui/input.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Search, ScrollText } from "lucide-react";

const ACTION_LABELS: Record<string, string> = {
  support_view: "Login as Owner",
  soft_delete_workspace: "Soft Delete",
  restore_workspace: "Restore Business",
  reset_owner_password: "Reset Password",
  adjust_credits: "Adjust Credits",
  update_subscription: "Update Plan",
  approve_order: "Approve Order",
  reject_order: "Reject Order",
  update_platform_settings: "Platform Settings",
};

function formatActionLabel(action: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  return action
    .split("_")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
}

export function AuditLogTab() {
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");

  const result = useQuery(api.saas.admin.listAuditLogs, {
    action: actionFilter,
    search: search.trim() || undefined,
    limit: 200,
  });

  const logs = result?.logs ?? [];
  const actions = result?.actions ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by admin email, summary, or target ID..."
              className="pl-9"
            />
          </div>

          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Filter by action" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Actions</SelectItem>
              {actions.map((act) => (
                <SelectItem key={act} value={act}>
                  {formatActionLabel(act)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <p className="text-xs text-muted-foreground">
          {result === undefined ? "Loading..." : `${result.total} log ${result.total === 1 ? "entry" : "entries"}`}
        </p>
      </div>

      {result === undefined ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-12 w-full rounded-lg" />
          <Skeleton className="h-12 w-full rounded-lg" />
        </div>
      ) : logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-12 text-center">
          <ScrollText className="mb-2 size-8 text-muted-foreground/60" />
          <p className="text-sm font-medium">No audit log entries match your filter</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Admin actions such as Login as Owner, plan updates, and deletions are recorded here automatically.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Date &amp; Time</th>
                <th className="px-4 py-3 font-medium">Admin</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Summary</th>
                <th className="px-4 py-3 font-medium">Target</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {logs.map((log) => (
                <tr key={log._id} className="hover:bg-muted/30">
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                    {log.actorEmail}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <Badge variant="secondary" className="text-[11px] font-normal">
                      {formatActionLabel(log.action)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-foreground">{log.summary}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-muted-foreground">
                    {log.targetType} · {log.targetId.slice(0, 12)}
                    {log.targetId.length > 12 ? "…" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
