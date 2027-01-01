import { useEffect, useRef, useState } from "react";
import { ChevronDown, Lock, Plus } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { CONFIG_LIMITS, DUTY_LIMITS } from "@/convex/lib/agent_config.ts";
import { extractCustomInstructionsTail } from "@/convex/lib/gia.ts";
import {
  insertIntoMarkdownBlocks,
  type MarkdownBlockSelection,
} from "@/lib/center-pane-insert.ts";
import { cn } from "@/lib/utils.ts";
import { useOptionalWorkspaceEditorBridge } from "@/views/workspace/_lib/workspace-editor-bridge-core.ts";
import { useAgentDraft } from "../_lib/use-agent-draft.ts";
import { CONFIG_UI_LIMITS } from "../_lib/limits.ts";
import { joinBlocks, newBlockId, parseBlocks, type InstructionBlock as Block } from "../_lib/instruction-blocks.ts";
import SectionCard from "../_components/section-card.tsx";
import InstructionBlock from "../_components/instructions/instruction-block.tsx";

const LIMIT = CONFIG_UI_LIMITS.instructions;

const GIA_CORE_SUMMARY: Array<{ label: string; text: string }> = [
  {
    label: "App guide & onboarding",
    text: "Walks your team through setup and explains any screen in plain English using the live GROWTH AGENT guide — and flags Coming Soon features honestly.",
  },
  {
    label: "5-pillar growth playbook & studios",
    text: "Covers Groundworks, Reach, Acquisition, Conversion, and Expansion, and drafts campaigns, briefs, forms, links, and automations live.",
  },
  {
    label: "AI teammate architect",
    text: "Helps hire and set up specialists with a simple Job Description (new specialists start Paused for review).",
  },
  {
    label: "Vault-first & safety",
    text: "Searches Company Vault first, reads websites you share, and never deletes agents or sends external messages without approval.",
  },
];

export default function InstructionsSection() {
  const { agent, draft, setField } = useAgentDraft();
  const bridge = useOptionalWorkspaceEditorBridge();
  const isBuiltIn = agent.systemRole === "gia";
  const coreSummary = isBuiltIn ? GIA_CORE_SUMMARY : null;
  const effectiveCustomText = isBuiltIn
    ? extractCustomInstructionsTail(agent, draft.instructions)
    : draft.instructions;
  const syncKey = `${agent.systemRole ?? ""}\0${draft.instructions}`;
  const [coreOpen, setCoreOpen] = useState(false);
  const [blocks, setBlocks] = useState<Block[]>(() => parseBlocks(effectiveCustomText));
  // Track the raw role+draft key so external updates re-split only the custom tail without losing cursor focus on trailing whitespace.
  const [synced, setSynced] = useState(syncKey);
  const [editingId, setEditingId] = useState<string | null>(null);
  const activeSelRef = useRef<MarkdownBlockSelection | null>(null);
  const lastCommittedRef = useRef(draft.instructions);

  if (syncKey !== synced) {
    setSynced(syncKey);
    setBlocks(parseBlocks(effectiveCustomText));
    setEditingId(null);
  }

  const commit = (next: Block[]) => {
    const joined = joinBlocks(next);
    lastCommittedRef.current = joined;
    setBlocks(next);
    setSynced(`${agent.systemRole ?? ""}\0${joined}`);
    setField("instructions", joined);
  };

  const blocksRef = useRef(blocks);
  const commitRef = useRef(commit);

  useEffect(() => {
    blocksRef.current = blocks;
    commitRef.current = commit;
  });

  useEffect(() => {
    if (draft.instructions !== lastCommittedRef.current) {
      lastCommittedRef.current = draft.instructions;
      activeSelRef.current = null;
    }
  }, [draft.instructions]);

  // Clicking empty space outside instruction blocks clears active editing & selection,
  // while preserving them when clicking into the right-pane chat or quote overlay.
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (
        target.closest("[data-instruction-block]") ||
        target.closest("[data-right-pane]") ||
        target.closest("[data-chat-composer]") ||
        target.closest("[data-quote-overlay]") ||
        target.closest("[role='dialog']") ||
        target.closest("[role='alertdialog']")
      ) {
        return;
      }
      setEditingId(null);
      activeSelRef.current = null;
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  // Register as active center-pane target for direct AI pushes.
  useEffect(() => {
    if (!bridge) return;
    return bridge.registerCenterPane({
      id: `agent-instructions-${agent._id}`,
      label: isBuiltIn ? "Workspace Preferences & Notes" : "Instructions",
      applyPush: (payload) => {
        const prevBlocks = blocksRef.current;
        const nextBlocks = insertIntoMarkdownBlocks(
          prevBlocks,
          activeSelRef.current,
          payload.markdown,
          newBlockId,
        );
        const joinedLength = joinBlocks(nextBlocks).length;
        if (joinedLength > LIMIT) {
          throw new Error(
            `${isBuiltIn ? "Workspace preferences" : "Instructions"} exceed the ${LIMIT.toLocaleString()} character limit (${joinedLength.toLocaleString()} chars).`,
          );
        }
        commitRef.current(nextBlocks);
        return () => {
          commitRef.current(prevBlocks);
        };
      },
    });
  }, [bridge, agent._id, isBuiltIn]);

  const length = joinBlocks(blocks).length;
  const update = (id: string, text: string) => commit(blocks.map((b) => (b.id === id ? { ...b, text } : b)));
  const remove = (id: string) => commit(blocks.filter((b) => b.id !== id));
  const move = (index: number, dir: -1 | 1) => {
    const next = [...blocks];
    [next[index], next[index + dir]] = [next[index + dir], next[index]];
    commit(next);
  };
  const add = () => {
    const block = { id: newBlockId(), text: "" };
    setBlocks([...blocks, block]);
    setEditingId(block.id);
  };

  const roleTitleLen = (draft.roleTitle ?? "").length;
  const descriptionLen = (draft.description ?? "").length;
  const outcomeLen = (draft.outcome ?? "").length;

  const instructionsList = (
    <div className="space-y-3" data-quote-source="Instructions">
      {blocks.map((block, i) => (
        <InstructionBlock
          key={block.id}
          text={block.text}
          editing={editingId === block.id}
          // Leaves room for the other blocks so the total never passes the limit.
          maxLength={LIMIT - (length - block.text.length)}
          isFirst={i === 0}
          isLast={i === blocks.length - 1}
          onChange={(text) => update(block.id, text)}
          onToggleEdit={() => {
            const nextId = editingId === block.id ? null : block.id;
            setEditingId(nextId);
            if (!nextId) activeSelRef.current = null;
          }}
          onSelectionChange={(start, end) => {
            activeSelRef.current = { blockId: block.id, start, end };
          }}
          onMove={(dir) => move(i, dir)}
          onDelete={() => remove(block.id)}
        />
      ))}
      <Button type="button" variant="secondary" className="w-full cursor-pointer" onClick={add}>
        <Plus className="size-4" /> {isBuiltIn ? "Add preference" : "Add section"}
      </Button>
    </div>
  );

  return (
    <div className="space-y-5">
      {isBuiltIn && (
        <div className="rounded-lg border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Built-in GIA:</span> Core instructions stay up to date automatically from the app (including the full GROWTH AGENT guide, 5-pillar growth framework, and Agent Setup playbook). Add your workspace preferences below.
        </div>
      )}
      <SectionCard
        title="Overview"
        hint="Define what role this employee fills and the measurable result it owns."
      >
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="agent-role-title">Role Title</Label>
            {roleTitleLen > 0 && (
              <span
                className={cn(
                  "text-xs text-muted-foreground tabular-nums",
                  roleTitleLen >= DUTY_LIMITS.roleTitle && "text-destructive",
                )}
              >
                {roleTitleLen} / {DUTY_LIMITS.roleTitle}
              </span>
            )}
          </div>
          <Input
            id="agent-role-title"
            value={draft.roleTitle ?? ""}
            maxLength={DUTY_LIMITS.roleTitle}
            placeholder="e.g. Customer Onboarding Specialist"
            onChange={(e) => setField("roleTitle", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="agent-role-summary">Role Summary</Label>
            {descriptionLen > 0 && (
              <span
                className={cn(
                  "text-xs text-muted-foreground tabular-nums",
                  descriptionLen >= CONFIG_UI_LIMITS.description && "text-destructive",
                )}
              >
                {descriptionLen} / {CONFIG_UI_LIMITS.description}
              </span>
            )}
          </div>
          <Textarea
            id="agent-role-summary"
            value={draft.description}
            maxLength={CONFIG_UI_LIMITS.description}
            placeholder="One sentence describing what this employee owns."
            className="min-h-16"
            onChange={(e) => setField("description", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="agent-outcome-target">Outcome Target</Label>
            {outcomeLen > 0 && (
              <span
                className={cn(
                  "text-xs text-muted-foreground tabular-nums",
                  outcomeLen >= CONFIG_LIMITS.outcome && "text-destructive",
                )}
              >
                {outcomeLen} / {CONFIG_LIMITS.outcome}
              </span>
            )}
          </div>
          <Textarea
            id="agent-outcome-target"
            value={draft.outcome ?? ""}
            maxLength={CONFIG_LIMITS.outcome}
            placeholder="e.g. Onboarding completed within 7 days for 80% of new accounts."
            className="min-h-20"
            onChange={(e) => setField("outcome", e.target.value)}
          />
        </div>
      </SectionCard>

      {isBuiltIn && coreSummary && (
        <Collapsible
          open={coreOpen}
          onOpenChange={setCoreOpen}
          className="rounded-lg border bg-card"
        >
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className={cn(
                "flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                coreOpen ? "rounded-t-lg" : "rounded-lg",
              )}
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    Core System Instructions{" "}
                    <span className="font-normal text-muted-foreground">(always up to date from code)</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Read-only · managed automatically by GROWTH AGENT
                  </p>
                </div>
              </div>
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 text-muted-foreground transition-transform",
                  coreOpen && "rotate-180",
                )}
              />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="border-t px-4 py-3.5">
            <ul
              aria-label="Read-only core system instructions summary"
              className="space-y-2 rounded-md border bg-muted/30 p-3.5 text-xs leading-relaxed text-muted-foreground"
            >
              {coreSummary.map((item) => (
                <li key={item.label} className="flex gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/60" aria-hidden="true" />
                  <span>
                    <span className="font-medium text-foreground">{item.label}:</span>{" "}
                    {item.text}
                  </span>
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}

      <section className="space-y-3 pt-1">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-foreground">
            {isBuiltIn ? "Workspace Preferences & Notes" : "Instructions"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {isBuiltIn
              ? "Add rules, tone notes, or automatic learnings for this workspace. Never overwrites core instructions."
              : "Click any section below to edit how this employee does its work."}
          </p>
        </div>

        {instructionsList}

        {(!isBuiltIn || blocks.length > 0) && (
          <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
            <span>
              {blocks.length}{" "}
              {blocks.length === 1
                ? isBuiltIn
                  ? "preference"
                  : "section"
                : isBuiltIn
                  ? "preferences"
                  : "sections"}
            </span>
            <span className={cn("tabular-nums", length >= LIMIT && "text-destructive")}>
              {length.toLocaleString()} / {LIMIT.toLocaleString()} characters
            </span>
          </div>
        )}
      </section>

      <p className="pb-2 text-center text-xs text-muted-foreground">
        Try it on the right. Changes apply before you save.
      </p>
    </div>
  );
}
