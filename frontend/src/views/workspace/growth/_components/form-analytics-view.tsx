import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDeleteButton } from "@/components/confirm-delete";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  MessageCircle,
  RefreshCw,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/errors";

type DateRangeKey = "all" | "24h" | "7d" | "30d";

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function FormAnalyticsView({
  workspaceId,
  forms,
  initialFormId,
}: {
  workspaceId: Id<"workspaces">;
  forms: { _id: Id<"crmLeadForms">; name: string; slug: string }[];
  initialFormId?: Id<"crmLeadForms">;
}) {
  const [statusTab, setStatusTab] = useState<"leads" | "abandoned">("leads");
  const [search, setSearch] = useState("");
  const [formFilter, setFormFilter] = useState<string>(initialFormId ?? "all");
  const [prevInitialFormId, setPrevInitialFormId] = useState<string | undefined>(
    initialFormId,
  );
  if (prevInitialFormId !== initialFormId) {
    setPrevInitialFormId(initialFormId);
    setFormFilter(initialFormId ?? "all");
  }
  const [agentFilter, setAgentFilter] = useState<string>("all");
  const [dateRange, setDateRange] = useState<DateRangeKey>("all");
  const [inspectId, setInspectId] = useState<Id<"crmFormSessions"> | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const sessions = useQuery(api.crm_intake.listFormSessions, {
    workspaceId,
    limit: 250,
  });
  const membersData = useQuery(api.members.list, { workspaceId });
  const assignFormSession = useMutation(api.crm_intake.assignFormSession);
  const deleteFormSession = useMutation(api.crm_intake.deleteFormSession);

  const assignees = useMemo(() => {
    const out: { key: string; userId?: Id<"users">; name: string; phone?: string }[] = [];
    const seen = new Set<string>();
    for (const m of membersData?.members ?? []) {
      const uid = m.userId as Id<"users">;
      if (!uid || seen.has(uid)) continue;
      seen.add(uid);
      out.push({
        key: uid,
        userId: uid,
        name: m.name || m.email || "Team Member",
        phone: m.phoneNumber ?? undefined,
      });
    }
    return out;
  }, [membersData]);

  const metrics = useMemo(() => {
    const all = sessions ?? [];
    const total = all.length;
    const leads = all.filter((s) => s.status === "submitted").length;
    const abandonedAll = all.filter((s) => s.status !== "submitted");
    const cutoffMs = nowMs - 24 * 60 * 60 * 1000;
    let abandonedRecent = 0;
    let abandonedOlder = 0;
    for (const s of abandonedAll) {
      const ts = new Date(s.lastActiveAt).getTime();
      if (Number.isFinite(ts) && ts >= cutoffMs) {
        abandonedRecent += 1;
      } else {
        abandonedOlder += 1;
      }
    }
    const assigned = all.filter(
      (s) => Boolean(s.assignedTo || s.assignedOperatorName),
    ).length;

    return {
      total,
      leads,
      abandoned: abandonedAll.length,
      abandonedRecent,
      abandonedOlder,
      assigned,
    };
  }, [sessions, nowMs]);

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cutoff =
      dateRange === "24h"
        ? nowMs - 24 * 3600 * 1000
        : dateRange === "7d"
          ? nowMs - 7 * 24 * 3600 * 1000
          : dateRange === "30d"
            ? nowMs - 30 * 24 * 3600 * 1000
            : 0;

    return (sessions ?? []).filter((s) => {
      const isLead = s.status === "submitted";
      if (statusTab === "leads" && !isLead) return false;
      if (statusTab === "abandoned" && isLead) return false;
      if (formFilter !== "all" && s.formId !== formFilter) return false;
      if (agentFilter !== "all") {
        if (agentFilter === "__unassigned") {
          if (s.assignedTo || s.assignedOperatorName) return false;
        } else if (
          s.assignedTo !== agentFilter &&
          s.assignedOperatorName !== agentFilter
        ) {
          return false;
        }
      }
      if (cutoff > 0) {
        const ts = new Date(s.lastActiveAt).getTime();
        if (!Number.isFinite(ts) || ts < cutoff) return false;
      }
      if (q) {
        const haystack = [
          s.leadName,
          s.leadPhone,
          s.leadEmail,
          s.formName,
          s.assignedOperatorName,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [sessions, statusTab, formFilter, agentFilter, dateRange, search, nowMs]);

  const inspectedSession = useMemo(
    () => (sessions ?? []).find((s) => s._id === inspectId) ?? null,
    [sessions, inspectId],
  );

  const handleAssign = async (
    sessionId: Id<"crmFormSessions">,
    memberKey: string,
  ) => {
    try {
      if (memberKey === "__none") {
        await assignFormSession({ workspaceId, sessionId });
        toast.success("Assignee cleared");
        return;
      }
      const member = assignees.find((a) => a.key === memberKey);
      if (!member) return;
      await assignFormSession({
        workspaceId,
        sessionId,
        assignedTo: member.userId,
        assignedOperatorName: member.name,
        ...(member.phone ? { assignedOperatorPhone: member.phone } : {}),
      });
      toast.success(`Assigned to ${member.name}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update assignee"));
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              Form Submissions
            </h2>
            <p className="text-xs text-muted-foreground">
              Review submitted leads and follow up with visitors who started a form without finishing.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 cursor-pointer gap-1.5 text-xs"
            onClick={() => {
              setNowMs(Date.now());
              toast.success("Synced live form sessions");
            }}
          >
            <RefreshCw className="size-3.5" />
            <span>Refresh</span>
          </Button>
        </div>

        {/* 4 KPI Summary Cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Total form sessions</span>
                <FileSpreadsheet className="size-4 text-primary" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{metrics.total}</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Submitted Leads</span>
                <CheckCircle2 className="size-4 text-emerald-500" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{metrics.leads}</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Drop-offs</span>
                <AlertTriangle className="size-4 text-amber-500" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{metrics.abandoned}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {metrics.abandonedRecent} within 24h · {metrics.abandonedOlder} older
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Assigned</span>
                <UserCheck className="size-4 text-sky-500" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{metrics.assigned}</p>
            </CardContent>
          </Card>
        </div>

        {/* Sub-tabs + Filter Toolbar */}
        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              value={statusTab}
              onValueChange={(v) => setStatusTab(v as "leads" | "abandoned")}
            >
              <TabsList>
                <TabsTrigger value="leads" className="cursor-pointer gap-1.5 text-xs">
                  <span>Submitted Leads</span>
                  <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                    {metrics.leads}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="abandoned" className="cursor-pointer gap-1.5 text-xs">
                  <span>Drop-offs</span>
                  <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                    {metrics.abandoned}
                  </Badge>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, phone, email..."
                  className="h-8 w-48 pl-8 text-xs"
                />
              </div>

              <Select value={formFilter} onValueChange={setFormFilter}>
                <SelectTrigger className="h-8 w-44 text-xs">
                  <SelectValue placeholder="All forms" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All forms</SelectItem>
                  {forms.map((f) => (
                    <SelectItem key={f._id} value={f._id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={agentFilter} onValueChange={setAgentFilter}>
                <SelectTrigger className="h-8 w-40 text-xs">
                  <SelectValue placeholder="All agents" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All agents</SelectItem>
                  <SelectItem value="__unassigned">Unassigned</SelectItem>
                  {assignees.map((a) => (
                    <SelectItem key={a.key} value={a.key}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={dateRange}
                onValueChange={(v) => setDateRange(v as DateRangeKey)}
              >
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All time</SelectItem>
                  <SelectItem value="24h">Last 24 hours</SelectItem>
                  <SelectItem value="7d">Last 7 days</SelectItem>
                  <SelectItem value="30d">Last 30 days</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Session Rows */}
          {!sessions ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              Loading form sessions...
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="rounded-lg border border-dashed py-12 text-center">
              <Users className="mx-auto size-7 text-muted-foreground/60" />
              <p className="mt-2 text-sm font-medium">
                {statusTab === "leads"
                  ? "No submitted leads match these filters yet"
                  : "No unfinished drop-offs match these filters"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {statusTab === "leads"
                  ? "Submissions from your /f/ pages appear here automatically."
                  : "When a visitor starts typing on a multi-step or lead form without submitting, partial progress appears here so your team can follow up."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b text-[11px] text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Visitor / Lead</th>
                    <th className="py-2 pr-3 font-medium">Form &amp; Progress</th>
                    <th className="py-2 pr-3 font-medium">Assigned Agent</th>
                    <th className="py-2 pr-3 font-medium">Last Active</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredSessions.map((session) => {
                    const cleanPhone = session.leadPhone?.replace(/\D/g, "") ?? "";
                    const waFollowupText =
                      session.status === "submitted"
                        ? `Hi ${session.leadName || "there"}, following up on your ${session.formName} submission!`
                        : `Hi ${session.leadName || "there"}, we noticed you started "${session.formName}" — happy to help you finish or answer any questions!`;
                    const waUrl =
                      cleanPhone.length >= 6
                        ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waFollowupText)}`
                        : null;

                    return (
                      <tr key={session._id} className="hover:bg-muted/20">
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-foreground">
                            {session.leadName || "Anonymous Visitor"}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {[session.leadPhone, session.leadEmail]
                              .filter(Boolean)
                              .join(" · ") || "No contact captured yet"}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium">{session.formName}</div>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <Badge
                              variant={
                                session.status === "submitted" ? "default" : "secondary"
                              }
                              className="h-4 px-1.5 text-[10px]"
                            >
                              {session.status === "submitted"
                                ? "Submitted"
                                : `Step ${session.stepReached}/${session.totalSteps}`}
                            </Badge>
                            {session.partialValues &&
                              Object.keys(session.partialValues).length > 0 && (
                                <span className="text-[11px] text-muted-foreground">
                                  {Object.keys(session.partialValues).length} answers
                                </span>
                              )}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <Select
                            value={session.assignedTo ?? "__none"}
                            onValueChange={(val) => void handleAssign(session._id, val)}
                          >
                            <SelectTrigger className="h-7 w-40 text-xs">
                              <SelectValue placeholder="Unassigned">
                                {session.assignedOperatorName || "Unassigned"}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none">Unassigned</SelectItem>
                              {assignees.map((a) => (
                                <SelectItem key={a.key} value={a.key}>
                                  {a.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="py-2.5 pr-3 text-[11px] text-muted-foreground">
                          {formatShortTime(session.lastActiveAt)}
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-7 cursor-pointer"
                              title="Inspect answers"
                              aria-label="Inspect answers"
                              onClick={() => setInspectId(session._id)}
                            >
                              <Eye className="size-3.5" />
                            </Button>
                            {waUrl && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                asChild
                                className="h-7 gap-1 px-2 text-[11px]"
                              >
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <MessageCircle className="size-3 text-emerald-500" />
                                  <span>Follow up</span>
                                </a>
                              </Button>
                            )}
                            <ConfirmDeleteButton
                              itemName={session.leadName || session.formName}
                              itemType="form session"
                              size="icon"
                              className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                              onConfirm={() =>
                                deleteFormSession({
                                  workspaceId,
                                  sessionId: session._id,
                                })
                              }
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Inspect Partial Answers Dialog */}
      <Dialog
        open={Boolean(inspectedSession)}
        onOpenChange={(o) => {
          if (!o) setInspectId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {inspectedSession?.leadName || "Form Session Details"}
            </DialogTitle>
            <DialogDescription>
              {inspectedSession?.formName} ·{" "}
              {inspectedSession?.status === "submitted"
                ? "Submitted lead"
                : `Left at step ${inspectedSession?.stepReached} of ${inspectedSession?.totalSteps}`}
            </DialogDescription>
          </DialogHeader>
          {inspectedSession && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/20 p-3">
                <div>
                  <span className="text-muted-foreground">Phone:</span>{" "}
                  <span className="font-medium">{inspectedSession.leadPhone || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Email:</span>{" "}
                  <span className="font-medium">{inspectedSession.leadEmail || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">UTM Source:</span>{" "}
                  <span className="font-medium">{inspectedSession.utmSource || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Last Active:</span>{" "}
                  <span className="font-medium">
                    {formatShortTime(inspectedSession.lastActiveAt)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold">Captured Responses</p>
                {inspectedSession.partialValues &&
                Object.keys(inspectedSession.partialValues).length > 0 ? (
                  <div className="max-h-60 space-y-1.5 overflow-y-auto rounded-lg border p-3">
                    {Object.entries(inspectedSession.partialValues).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2 border-b pb-1 last:border-0 last:pb-0">
                        <span className="font-mono text-[11px] text-muted-foreground">{k}</span>
                        <span className="text-right font-medium">{v}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground">No field entries recorded yet.</p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
