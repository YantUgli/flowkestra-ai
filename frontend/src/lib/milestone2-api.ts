import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";

export const ACTION_INBOX_API = {
  getPendingCount: api.action_inbox.getPendingCount,
  listPending: api.action_inbox.listPending,
  listResolvedHistory: api.action_inbox.listResolvedHistory,
  resolveItem: api.action_inbox.resolveItem,
  bulkDismissPending: api.action_inbox.bulkDismissPending,
} as const;

export const TRIGGERS_API = {
  listByAgent: api.triggers.listByAgent,
  listRunsByTrigger: api.triggers.listRunsByTrigger,
  create: api.triggers.create,
  toggle: api.triggers.toggle,
  remove: api.triggers.remove,
  rotateWebhookSecret: api.triggers.rotateWebhookSecret,
  testFire: api.triggers.testFire,
} as const;

export const NOTIFICATIONS_API = {
  listMine: api.notifications.listMine,
  getUnreadCount: api.notifications.getUnreadCount,
  markRead: api.notifications.markRead,
  markAllRead: api.notifications.markAllRead,
} as const;

export type NotificationItem = FunctionReturnType<
  typeof api.notifications.listMine
>[number];

export type ActionInboxPendingCount = FunctionReturnType<
  typeof api.action_inbox.getPendingCount
>;
export type ActionInboxListResponse = FunctionReturnType<
  typeof api.action_inbox.listPending
>;
export type ActionInboxItem = ActionInboxListResponse["items"][number];
export type ActionInboxHistoryResponse = FunctionReturnType<
  typeof api.action_inbox.listResolvedHistory
>;
export type ActionInboxHistoryItem = ActionInboxHistoryResponse["items"][number];
export type ActionInboxSourceKind = ActionInboxItem["sourceKind"];
export type WorkspaceRole = ActionInboxListResponse["myRole"];
export type ResolveActionInboxArgs = FunctionArgs<
  typeof api.action_inbox.resolveItem
>;
export type BulkDismissActionInboxArgs = FunctionArgs<
  typeof api.action_inbox.bulkDismissPending
>;

export type ActionInboxScope = "all" | "sales_ops";
export type ActionInboxFilterTab = "all" | ActionInboxSourceKind;

export type ActionInboxFilterOption = Readonly<{
  id: ActionInboxFilterTab;
  label: string;
}>;

export const ALL_ACTION_INBOX_FILTER_TABS: ReadonlyArray<ActionInboxFilterOption> =
  [
    { id: "all", label: "All" },
    { id: "human_handoff", label: "Handoffs" },
    { id: "document_approval", label: "Documents" },
    { id: "automation_proposal", label: "Automations" },
    { id: "stage_suggestion", label: "Pipeline" },
    { id: "trigger_proposal", label: "Triggers" },
    { id: "brain_promotion", label: "Brain" },
  ];

export const SALES_OPS_FILTER_TABS: ReadonlyArray<ActionInboxFilterOption> = [
  { id: "all", label: "All" },
  { id: "human_handoff", label: "Handoffs" },
  { id: "document_approval", label: "Documents" },
  { id: "automation_proposal", label: "Automations" },
  { id: "stage_suggestion", label: "Pipeline" },
];

/** Normalizes relative or workspace-prefixed deep-link routes to `/w/:workspaceId/...`. */
export function normalizeWorkspaceRoute(
  workspaceId: Id<"workspaces">,
  route: string,
): string {
  if (
    route === `/w/${workspaceId}` ||
    route.startsWith(`/w/${workspaceId}/`)
  ) {
    return route;
  }
  const normalized = route.startsWith("/") ? route : `/${route}`;
  return `/w/${workspaceId}${normalized}`;
}

export type SanitizedTriggerItem = FunctionReturnType<
  typeof api.triggers.listByAgent
>[number];
export type TriggerRunItem = FunctionReturnType<
  typeof api.triggers.listRunsByTrigger
>[number];
export type TriggerSafetyMode = NonNullable<SanitizedTriggerItem["safetyMode"]>;
export type TriggerRunStatus = NonNullable<
  SanitizedTriggerItem["lastRunStatus"]
>;
export type CreateTriggerArgs = FunctionArgs<typeof api.triggers.create>;
export type CreateTriggerResult = Omit<
  FunctionReturnType<typeof api.triggers.create>,
  "nextRunAt"
> & {
  nextRunAt?: number | null;
};
export type RotateWebhookSecretResult = FunctionReturnType<
  typeof api.triggers.rotateWebhookSecret
>;
