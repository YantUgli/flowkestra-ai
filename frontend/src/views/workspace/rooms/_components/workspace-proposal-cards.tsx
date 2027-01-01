import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate, useParams } from "react-router-dom";
import { Bot, Check, Navigation, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export type RoomAssistantProposal = {
  id: string;
  kind: "create_sop" | "create_rule" | "create_agent" | "update_agent" | "delete_canvas_tab";
  title: string;
  subtitle?: string;
  body: string;
  beforeText?: string;
  payloadJson?: string;
  agentId?: Id<"agents">;
  targetField?: string;
  status: "pending" | "applied" | "dismissed";
};

export type WorkspaceNavDirectiveItem = {
  id: string;
  page: string;
  route: string;
  label: string;
  status: "pending" | "applied";
};

export default function WorkspaceProposalCards({
  messageId,
  proposals,
  navDirective,
  workspaceId: workspaceIdProp,
  onNavigatePath,
}: {
  messageId: Id<"roomMessages">;
  proposals?: RoomAssistantProposal[];
  navDirective?: WorkspaceNavDirectiveItem;
  workspaceId?: Id<"workspaces">;
  onNavigatePath?: (path: string) => void;
}) {
  const { workspaceId: paramWorkspaceId } = useParams();
  const navigate = useNavigate();
  const workspaceId = workspaceIdProp ?? paramWorkspaceId;
  const goToPath = (path: string) => {
    if (onNavigatePath) {
      onNavigatePath(path);
    } else {
      navigate(path);
    }
  };
  const applyRoomProposal = useMutation(api.rooms.applyRoomProposal);
  const dismissRoomProposal = useMutation(api.rooms.dismissRoomProposal);
  const onboardingState = useQuery(
    api.onboarding.getState,
    workspaceId ? { workspaceId: workspaceId as Id<"workspaces"> } : "skip",
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const showNavDirective = Boolean(navDirective && workspaceId && !onboardingState?.tourActive);
  const hasProposals = Boolean(proposals && proposals.length > 0);
  if (!hasProposals && !showNavDirective) return null;

  return (
    <div className="space-y-2 pt-1">
      {showNavDirective && navDirective && workspaceId && (
        <button
          type="button"
          onClick={() => goToPath(`/w/${workspaceId}${navDirective.route}`)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background/80 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10"
        >
          <Navigation className="size-3" />
          <span>Open {navDirective.label}</span>
        </button>
      )}

      {hasProposals &&
        proposals!.map((p) => {
          let bp: {
            skills?: unknown[];
            guardrails?: unknown[];
            starterPrompts?: unknown[];
          } = {};
          if (p.kind === "create_agent" && p.payloadJson) {
            try {
              bp = JSON.parse(p.payloadJson) as typeof bp;
            } catch {
              bp = {};
            }
          }
          return (
            <div key={p.id} className="rounded-lg border bg-card p-3 text-xs shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    {p.kind === "create_agent" ? (
                      <Bot className="size-3.5 shrink-0 text-primary" />
                    ) : p.kind === "delete_canvas_tab" ? (
                      <Trash2 className="size-3.5 shrink-0 text-destructive" />
                    ) : (
                      <Sparkles className="size-3.5 shrink-0 text-primary" />
                    )}
                    <span className="truncate">{p.title}</span>
                  </div>
                  {p.subtitle && (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{p.subtitle}</p>
                  )}
                </div>
                <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] capitalize text-muted-foreground">
                  {p.status}
                </span>
              </div>

              {p.kind === "create_agent" && (
                <div className="mt-2 flex flex-wrap gap-1">
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    Instructions
                  </span>
                  {(bp.skills?.length ?? 0) > 0 && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {bp.skills!.length} Skills
                    </span>
                  )}
                  {(bp.guardrails?.length ?? 0) > 0 && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {bp.guardrails!.length} Guardrails
                    </span>
                  )}
                  {(bp.starterPrompts?.length ?? 0) > 0 && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {bp.starterPrompts!.length} Starter Prompts
                    </span>
                  )}
                </div>
              )}

              {p.kind !== "create_agent" && p.body && (
                <p className="mt-2 line-clamp-3 whitespace-pre-wrap rounded bg-muted/40 p-2 text-[11px] text-muted-foreground">
                  {p.body}
                </p>
              )}

              {p.status === "pending" && (
                <div className="mt-2.5 flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={p.kind === "delete_canvas_tab" ? "destructive" : "default"}
                    className="h-7 cursor-pointer gap-1 text-xs"
                    disabled={busyId === p.id}
                    onClick={() => {
                      setBusyId(p.id);
                      void applyRoomProposal({ messageId, proposalId: p.id })
                        .then((res) => {
                          toast.success(
                            res.kind === "create_agent"
                              ? `${p.title} created!`
                              : res.kind === "delete_canvas_tab"
                                ? `Deleted "${p.title.replace(/^Delete Canvas Tab:\s*/i, "")}" (verified removed)`
                                : `Updated ${p.title}`,
                          );
                          if (res.kind === "create_agent" && res.createdId && workspaceId) {
                            goToPath(`/w/${workspaceId}/agents/${res.createdId}/instructions`);
                          }
                        })
                        .catch((err) => {
                          toast.error(getErrorMessage(err, "Could not apply"));
                        })
                        .finally(() => setBusyId(null));
                    }}
                  >
                    {p.kind === "delete_canvas_tab" ? (
                      <Trash2 className="size-3" />
                    ) : (
                      <Check className="size-3" />
                    )}
                    {p.kind === "create_agent"
                      ? "Create & Open Agent"
                      : p.kind === "delete_canvas_tab"
                        ? "Approve Delete"
                        : "Apply Update"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 cursor-pointer text-xs text-muted-foreground"
                    disabled={busyId === p.id}
                    onClick={() => {
                      setBusyId(p.id);
                      void dismissRoomProposal({ messageId, proposalId: p.id }).finally(() =>
                        setBusyId(null),
                      );
                    }}
                  >
                    {p.kind === "delete_canvas_tab" ? "Keep Tab" : "Dismiss"}
                  </Button>
                </div>
              )}
            </div>
          );
        })}
    </div>
  );
}
