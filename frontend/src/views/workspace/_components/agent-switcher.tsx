import { useQuery } from "convex/react";
import { useNavigate, useParams } from "react-router-dom";
import { Check, ChevronsUpDown, LayoutGrid } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import AgentAvatar from "@/components/agent-avatar.tsx";
import { DEFAULT_SECTION } from "@/lib/agent-nav.ts";
import { useOpenAgentBrief } from "../_lib/use-open-agent-brief.ts";

export default function AgentSwitcher({
  workspaceId,
  agentId,
  roomId,
}: {
  workspaceId: Id<"workspaces">;
  agentId: Id<"agents">;
  roomId?: Id<"rooms">;
}) {
  const workspaceAgents = useQuery(api.agents.list, roomId ? "skip" : { workspaceId });
  const projectAgents = useQuery(api.agents.listByProjectRoom, roomId ? { roomId } : "skip");
  const agents = roomId ? projectAgents : workspaceAgents;
  const navigate = useNavigate();
  const { section } = useParams();
  const { openAgentBrief } = useOpenAgentBrief(workspaceId);

  if (agents === undefined) return <Skeleton className="h-7 w-44 shrink-0 rounded-md" />;
  const current = agents.find((a) => a._id === agentId);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Switch agent"
        className="inline-flex h-7 max-w-[230px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border bg-card px-2 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {current && (
          <AgentAvatar
            name={current.name}
            color={current.color}
            size="sm"
            isGia={"systemRole" in current && current.systemRole === "gia"}
          />
        )}
        <span className="min-w-0 flex-1 truncate">
          {current?.name ?? "Select agent"}
        </span>
        {current && (
          <span
            className={
              current.enabled
                ? "size-1.5 shrink-0 rounded-full bg-emerald-500"
                : "size-1.5 shrink-0 rounded-full bg-muted-foreground/50"
            }
            aria-hidden="true"
          />
        )}
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {agents.map((a) => (
          <DropdownMenuItem
            key={a._id}
            className="cursor-pointer gap-2"
            onSelect={() => {
              if (a._id === agentId) return;
              void openAgentBrief(a._id, {
                section: section ?? DEFAULT_SECTION,
                roomId,
                preserveTab: true,
              });
            }}
          >
            <AgentAvatar
              name={a.name}
              color={a.color}
              size="sm"
              isGia={"systemRole" in a && a.systemRole === "gia"}
            />
            <span className="min-w-0 flex-1 truncate">{a.name}</span>
            <span
              className={
                a.enabled
                  ? "size-1.5 shrink-0 rounded-full bg-emerald-500"
                  : "size-1.5 shrink-0 rounded-full bg-muted-foreground/50"
              }
              title={a.enabled ? "Active" : "Paused"}
            />
            {a._id === agentId && <Check className="size-3.5 shrink-0 text-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="cursor-pointer"
          onSelect={() => navigate(`/w/${workspaceId}/agents`)}
        >
          <LayoutGrid className="size-4" /> All AI Team agents
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
