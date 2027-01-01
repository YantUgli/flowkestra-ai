import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowUpRight,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

export type RoomBrainTab = "rules" | "memory" | "history";

type RoomBrainDrawerProps = {
  roomId: Id<"rooms">;
  roomName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: RoomBrainTab;
  readOnly?: boolean;
};

const KIND_LABELS: Record<string, string> = {
  decision: "Decision",
  client_fact: "Client Fact",
  preference: "Preference",
  constraint: "Constraint",
};

function formatTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function RoomBrainDrawer({
  roomId,
  roomName,
  open,
  onOpenChange,
  initialTab = "rules",
  readOnly = false,
}: RoomBrainDrawerProps) {
  const brain = useQuery(api.room_brain.getRoomBrain, open ? { roomId } : "skip");
  const auditMessages = useQuery(
    api.room_brain.listRoomAuditMessages,
    open ? { roomId, limit: 80 } : "skip",
  );

  const updateRoomBrief = useMutation(api.room_brain.updateRoomBrief);
  const acceptOrDismissRule = useMutation(api.room_brain.acceptOrDismissRuleProposal);
  const promoteMemory = useMutation(api.room_brain.promoteMemoryToCompany);
  const removeMemory = useMutation(api.projects.removeMemory);
  const addMemory = useMutation(api.projects.addMemory);

  const tabScopeKey = `${open ? "open" : "closed"}:${initialTab}`;
  const [tabOverride, setTabOverride] = useState<{
    key: string;
    tab: RoomBrainTab;
  } | null>(null);
  const activeTab = tabOverride?.key === tabScopeKey ? tabOverride.tab : initialTab;
  const setActiveTab = (tab: RoomBrainTab) => setTabOverride({ key: tabScopeKey, tab });

  const [briefEdit, setBriefEdit] = useState<{
    roomId: Id<"rooms">;
    value: string;
  } | null>(null);
  const briefDirty = briefEdit?.roomId === roomId;
  const briefDraft = briefDirty ? briefEdit.value : (brain?.roomBriefMarkdown ?? "");
  const [savingBrief, setSavingBrief] = useState(false);
  const [newFactText, setNewFactText] = useState("");
  const [newFactKind, setNewFactKind] = useState<
    "decision" | "client_fact" | "preference" | "constraint"
  >("client_fact");
  const [addingFact, setAddingFact] = useState(false);
  const [showSuperseded, setShowSuperseded] = useState(false);

  const isIsolated = brain?.isolationMode === "isolated_client";
  const pendingCount = brain?.pendingRuleProposals.length ?? 0;

  const handleSaveBrief = async () => {
    if (readOnly) return;
    setSavingBrief(true);
    try {
      await updateRoomBrief({
        roomId,
        roomBriefMarkdown: briefDraft,
      });
      setBriefEdit(null);
      toast.success("Saved ROOM.md rules");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save ROOM.md"));
    } finally {
      setSavingBrief(false);
    }
  };

  const handleToggleIsolation = async () => {
    if (!brain || readOnly) return;
    const next = isIsolated ? "hub" : "isolated_client";
    try {
      await updateRoomBrief({
        roomId,
        roomBriefMarkdown: briefDraft,
        isolationMode: next,
      });
      setBriefEdit(null);
      toast.success(
        next === "isolated_client"
          ? "Isolated Client Fence enabled — other clients' data stays strictly blocked."
          : "Switched to Internal Company Hub mode.",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update room isolation mode"));
    }
  };

  const handleRuleDecision = async (proposalId: string, accept: boolean) => {
    try {
      await acceptOrDismissRule({ roomId, proposalId, accept });
      setBriefEdit(null);
      toast.success(accept ? "Added rule to ROOM.md" : "Dismissed rule suggestion");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update rule suggestion"));
    }
  };

  const handleAddMemory = async () => {
    const trimmed = newFactText.trim();
    if (!trimmed || readOnly) return;
    setAddingFact(true);
    try {
      await addMemory({
        roomId,
        text: trimmed,
        kind: newFactKind,
      });
      setNewFactText("");
      toast.success("Saved to MEMORY.md");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save memory"));
    } finally {
      setAddingFact(false);
    }
  };

  const handlePromote = async (memoryId: Id<"projectMemories">) => {
    try {
      const res = await promoteMemory({ memoryId });
      toast.success(
        res.alreadyExists
          ? "Already saved in Company Vault"
          : "Promoted to Company Vault",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not promote memory"));
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
      >
        <SheetHeader className="border-b px-4 py-3.5 text-left">
          <div className="flex items-center justify-between gap-2 pr-6">
            <SheetTitle className="flex items-center gap-2 text-sm font-semibold">
              <Brain className="size-4 text-primary" />
              <span className="truncate">{roomName} · Brain</span>
            </SheetTitle>
            {brain && (
              <button
                type="button"
                disabled={readOnly}
                onClick={() => void handleToggleIsolation()}
                title={
                  isIsolated
                    ? "Isolated Client Fence ON — other client facts cannot enter this room. Click to toggle."
                    : "Internal Company Hub — shares workspace context safely. Click to enable strict client fence."
                }
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition",
                  isIsolated
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                )}
              >
                {isIsolated ? <Lock className="size-3" /> : <ShieldCheck className="size-3" />}
                <span>{isIsolated ? "Client Isolated" : "Company Hub"}</span>
              </button>
            )}
          </div>
          <SheetDescription className="text-xs">
            Scoped rules, learned facts from AI Librarian, and room-only conversation audit trail.
          </SheetDescription>
        </SheetHeader>

        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as RoomBrainTab)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="border-b px-4 py-2">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="rules" className="gap-1.5 text-xs">
                <span>ROOM.md</span>
                {pendingCount > 0 && (
                  <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                    {pendingCount}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="memory" className="gap-1.5 text-xs">
                <span>MEMORY.md</span>
                {brain && brain.memories.length > 0 && (
                  <span className="text-[10px] text-muted-foreground">
                    ({brain.memories.length})
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="history" className="gap-1.5 text-xs">
                <span>History</span>
                {auditMessages && auditMessages.length > 0 && (
                  <span className="text-[10px] text-muted-foreground">
                    ({auditMessages.length})
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {!brain ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            ) : (
              <>
                <TabsContent value="rules" className="mt-0 space-y-4">
                  {brain.pendingRuleProposals.length > 0 && (
                    <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                        <Sparkles className="size-3.5" />
                        <span>AI Librarian Suggested Rules ({brain.pendingRuleProposals.length})</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Captured from recent instructions in this room. Approve to add them permanently to ROOM.md.
                      </p>
                      <div className="space-y-2">
                        {brain.pendingRuleProposals.map((p) => (
                          <div
                            key={p.id}
                            className="space-y-1.5 rounded-md border bg-background p-2.5 text-xs"
                          >
                            <div className="font-medium">{p.title}</div>
                            <p className="text-muted-foreground">{p.ruleMarkdown}</p>
                            {p.reason && (
                              <p className="text-[11px] italic text-muted-foreground/80">
                                Why: {p.reason}
                              </p>
                            )}
                            {!readOnly && (
                              <div className="flex items-center gap-1.5 pt-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="default"
                                  className="h-6 cursor-pointer gap-1 px-2 text-[11px]"
                                  onClick={() => void handleRuleDecision(p.id, true)}
                                >
                                  <Check className="size-3" />
                                  Accept into ROOM.md
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground"
                                  onClick={() => void handleRuleDecision(p.id, false)}
                                >
                                  <X className="size-3" />
                                  Dismiss
                                </Button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-semibold">Room Brief & Playbook (ROOM.md)</h3>
                        <p className="text-[11px] text-muted-foreground">
                          Active whenever you chat in {roomName}. Keeps tone, ICP, boundaries, and rules crisp.
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {brain.docCount} {brain.docCount === 1 ? "doc" : "docs"}
                      </span>
                    </div>
                    <Textarea
                      value={briefDraft}
                      disabled={readOnly}
                      onChange={(e) => {
                        setBriefEdit({ roomId, value: e.target.value });
                      }}
                      rows={11}
                      placeholder={
                        isIsolated
                          ? "Write rules and identity for this client room (e.g., Target ICP, tone of voice, offer pricing, words never to use)..."
                          : "Write instructions and playbook rules for this room..."
                      }
                      className="font-mono text-xs leading-relaxed"
                    />
                    {!readOnly && (
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground">
                          {briefDirty ? "Unsaved edits" : "Up to date"}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          disabled={!briefDirty || savingBrief}
                          onClick={() => void handleSaveBrief()}
                          className="h-7 cursor-pointer gap-1.5 text-xs"
                        >
                          <Save className="size-3.5" />
                          {savingBrief ? "Saving..." : "Save ROOM.md"}
                        </Button>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="memory" className="mt-0 space-y-4">
                  {!readOnly && (
                    <div className="space-y-2 rounded-lg border bg-card p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium">Add Fact to {roomName}</span>
                        <select
                          value={newFactKind}
                          onChange={(e) =>
                            setNewFactKind(
                              e.target.value as
                                | "decision"
                                | "client_fact"
                                | "preference"
                                | "constraint",
                            )
                          }
                          className="rounded border bg-background px-1.5 py-0.5 text-[11px]"
                        >
                          <option value="client_fact">Client Fact</option>
                          <option value="decision">Decision</option>
                          <option value="preference">Preference</option>
                          <option value="constraint">Constraint</option>
                        </select>
                      </div>
                      <div className="flex gap-1.5">
                        <Input
                          value={newFactText}
                          onChange={(e) => setNewFactText(e.target.value)}
                          placeholder="e.g., Client ICP is B2B wellness clinics in Jakarta"
                          className="h-8 text-xs"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleAddMemory();
                            }
                          }}
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={!newFactText.trim() || addingFact}
                          onClick={() => void handleAddMemory()}
                          className="h-8 shrink-0 cursor-pointer gap-1 px-2.5 text-xs"
                        >
                          <Plus className="size-3.5" />
                          Add
                        </Button>
                      </div>
                    </div>
                  )}

                  {brain.memories.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                      No facts learned in {roomName} yet. Chat naturally or switch rooms — the silent AI Librarian logs lasting facts here automatically.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {brain.memories.map((mem) => (
                        <div
                          key={mem._id}
                          className="flex items-start justify-between gap-2 rounded-lg border bg-card p-2.5 text-xs"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                                {KIND_LABELS[mem.kind ?? "client_fact"] ?? "Fact"}
                              </Badge>
                              <Badge
                                variant="secondary"
                                className={cn(
                                  "h-4 px-1.5 text-[10px]",
                                  mem.source === "auto"
                                    ? "bg-primary/10 text-primary"
                                    : "text-muted-foreground",
                                )}
                              >
                                {mem.source === "auto"
                                  ? "Auto Librarian"
                                  : mem.source === "agent"
                                    ? mem.agentName ?? "Agent"
                                    : "Manual"}
                              </Badge>
                            </div>
                            <p className="leading-relaxed text-foreground">{mem.text}</p>
                          </div>
                          {!readOnly && (
                            <div className="flex shrink-0 items-center gap-1">
                              {!isIsolated && (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  title="Promote to Company Vault (all workspace rooms)"
                                  aria-label="Promote to Company Vault"
                                  className="size-7 cursor-pointer text-muted-foreground hover:text-primary"
                                  onClick={() => void handlePromote(mem._id)}
                                >
                                  <ArrowUpRight className="size-3.5" />
                                </Button>
                              )}
                              <ConfirmDeleteButton
                                size="icon"
                                className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                                itemType="memory fact"
                                itemName={mem.text.slice(0, 60)}
                                onConfirm={() => removeMemory({ memoryId: mem._id })}
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {brain.supersededMemories.length > 0 && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setShowSuperseded((v) => !v)}
                        className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                      >
                        {showSuperseded ? (
                          <ChevronDown className="size-3.5" />
                        ) : (
                          <ChevronRight className="size-3.5" />
                        )}
                        <span>
                          Superseded facts ({brain.supersededMemories.length})
                        </span>
                      </button>
                      {showSuperseded && (
                        <div className="mt-2 space-y-1.5">
                          {brain.supersededMemories.map((mem) => (
                            <div
                              key={mem._id}
                              className="rounded-md border border-dashed bg-muted/30 p-2 text-[11px] text-muted-foreground line-through"
                            >
                              {mem.text}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="history" className="mt-0 space-y-2">
                  {!auditMessages ? (
                    <div className="space-y-2">
                      <Skeleton className="h-14 w-full" />
                      <Skeleton className="h-14 w-full" />
                    </div>
                  ) : auditMessages.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                      No messages recorded in {roomName} yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {auditMessages.map((msg) => (
                        <div
                          key={msg._id}
                          className="space-y-1 rounded-lg border bg-card p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "font-semibold",
                                msg.senderType === "user" ? "text-foreground" : "text-primary",
                              )}
                            >
                              {msg.senderName}
                            </span>
                            <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                              <Clock className="size-3" />
                              {formatTime(msg.createdAt)}
                            </span>
                          </div>
                          <p className="line-clamp-4 whitespace-pre-wrap text-[11px] leading-relaxed text-muted-foreground">
                            {msg.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>
              </>
            )}
          </div>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
