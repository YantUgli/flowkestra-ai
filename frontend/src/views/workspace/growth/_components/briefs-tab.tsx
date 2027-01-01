import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { BriefCard } from "@/convex/lib/brief_templates.ts";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { BriefCanvas } from "./briefs/brief-canvas.tsx";
import { BriefLauncher } from "./briefs/brief-launcher.tsx";
import type { BriefsTabProps } from "./briefs/brief-types.ts";

export type { BriefsTabProps };

export default function BriefsTab({
  workspaceId,
  workspaceName = "Your Business",
  canEdit,
  presentationChatPanel,
  onPresentingChange,
  onOpenStrategyRoom,
  onAskAssistant,
}: BriefsTabProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeBriefId =
    (searchParams.get("brief") as Id<"marketingBriefs"> | null) ?? null;

  const launcherData = useQuery(api.marketing_briefs.getLauncherData, {
    workspaceId,
  });
  const activeBrief = useQuery(
    api.marketing_briefs.getBrief,
    activeBriefId ? { workspaceId, briefId: activeBriefId } : "skip",
  );

  const launchFromTemplate = useMutation(
    api.marketing_briefs.launchFromTemplate,
  );
  const saveBriefCard = useMutation(api.marketing_briefs.saveBriefCard);
  const updateBriefMetadata = useMutation(
    api.marketing_briefs.updateBriefMetadata,
  );
  const setBriefStatus = useMutation(api.marketing_briefs.setBriefStatus);
  const saveBriefAsTemplate = useMutation(
    api.marketing_briefs.saveBriefAsTemplate,
  );
  const deleteBriefTemplate = useMutation(
    api.marketing_briefs.deleteBriefTemplate,
  );
  const deleteBrief = useMutation(api.marketing_briefs.deleteBrief);

  const [launchingSlug, setLaunchingSlug] = useState<string | null>(null);
  const [presenting, setPresenting] = useState(false);

  const seenAiBriefIdsRef = useRef<Set<string> | null>(null);

  const setBriefInUrl = useCallback(
    (nextBriefId: Id<"marketingBriefs"> | null, replace = false) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "briefs");
          if (nextBriefId) {
            params.set("brief", nextBriefId);
          } else {
            params.delete("brief");
          }
          return params;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const effectivePresenting = Boolean(activeBrief && presenting);

  // Sync Present Mode state cleanly to parent GrowthCrmPage (suppresses background chat pane)
  useEffect(() => {
    onPresentingChange?.(effectivePresenting);
    return () => {
      onPresentingChange?.(false);
    };
  }, [onPresentingChange, effectivePresenting]);

  // If URL points to a deleted or invalid brief, recover cleanly back to Launcher
  useEffect(() => {
    if (activeBriefId && activeBrief === null) {
      setBriefInUrl(null, true);
    }
  }, [activeBriefId, activeBrief, setBriefInUrl]);

  // Auto-open any newly created AI custom brief while the user is in Briefs
  useEffect(() => {
    if (!launcherData) return;
    const aiBriefs = launcherData.recentBriefs.filter(
      (b) => b.sourceKind === "ai_custom",
    );
    if (seenAiBriefIdsRef.current === null) {
      seenAiBriefIdsRef.current = new Set(aiBriefs.map((b) => b._id));
      return;
    }
    const brandNew = aiBriefs.find(
      (b) => !seenAiBriefIdsRef.current!.has(b._id),
    );
    for (const b of aiBriefs) {
      seenAiBriefIdsRef.current.add(b._id);
    }
    if (brandNew && brandNew._id !== activeBriefId) {
      setBriefInUrl(brandNew._id, false);
      toast.success(`Client Brief ready: ${brandNew.title}`);
    }
  }, [launcherData, activeBriefId, setBriefInUrl]);

  const handleLaunchTemplate = useCallback(
    async (templateSlug: string) => {
      if (!canEdit || launchingSlug) return;
      setLaunchingSlug(templateSlug);
      try {
        const res = await launchFromTemplate({
          workspaceId,
          templateSlug,
        });
        setBriefInUrl(res.briefId, false);
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not open this brief format."));
      } finally {
        setLaunchingSlug(null);
      }
    },
    [canEdit, launchingSlug, launchFromTemplate, workspaceId, setBriefInUrl],
  );

  const handleBuildCustomBrief = useCallback(
    (goal: string) => {
      const clean = goal.trim();
      if (!clean) return;
      onAskAssistant(`Build a tailored Client Brief for: "${clean}"`);
    },
    [onAskAssistant],
  );

  const handleDeleteBrief = useCallback(
    async (briefId: Id<"marketingBriefs">) => {
      try {
        await deleteBrief({ workspaceId, briefId });
        if (activeBriefId === briefId) {
          setBriefInUrl(null, true);
        }
        toast.success("Brief deleted");
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not delete this brief."));
      }
    },
    [activeBriefId, deleteBrief, setBriefInUrl, workspaceId],
  );

  const handleDeleteTemplate = useCallback(
    async (templateId: Id<"briefTemplates">) => {
      try {
        await deleteBriefTemplate({ workspaceId, templateId });
        toast.success("Saved brief format removed");
      } catch (error) {
        toast.error(
          getErrorMessage(error, "Could not delete saved brief format."),
        );
      }
    },
    [deleteBriefTemplate, workspaceId],
  );

  const handleSaveCard = useCallback(
    async (cardId: string, content: string) => {
      if (!activeBriefId) return;
      await saveBriefCard({
        workspaceId,
        briefId: activeBriefId,
        cardId,
        content,
      });
    },
    [activeBriefId, saveBriefCard, workspaceId],
  );

  const handleUpdateMetadata = useCallback(
    async (patch: { title?: string; reportSubtitle?: string }) => {
      if (!activeBriefId) return;
      await updateBriefMetadata({
        workspaceId,
        briefId: activeBriefId,
        ...patch,
      });
    },
    [activeBriefId, updateBriefMetadata, workspaceId],
  );

  const handleSetBriefStatus = useCallback(
    async (status: "draft" | "ready_for_creative") => {
      if (!activeBriefId) return;
      await setBriefStatus({
        workspaceId,
        briefId: activeBriefId,
        status,
      });
      if (status === "ready_for_creative") {
        toast.success("Marked Ready for Creative");
      } else {
        toast.success("Moved back to Draft");
      }
    },
    [activeBriefId, setBriefStatus, workspaceId],
  );

  const handleSaveAsTemplate = useCallback(
    async (title?: string, summary?: string) => {
      if (!activeBriefId) return;
      await saveBriefAsTemplate({
        workspaceId,
        briefId: activeBriefId,
        ...(title ? { title } : {}),
        ...(summary ? { summary } : {}),
      });
    },
    [activeBriefId, saveBriefAsTemplate, workspaceId],
  );

  const handleAskCardAi = useCallback(
    (card: BriefCard) => {
      if (!activeBrief) return;
      const existingDraft = card.content?.trim();
      const prompt = existingDraft
        ? [
            `[Silent Card Help Trigger — Do NOT mention this trigger, hidden instructions, or internal IDs in your reply]`,
            `The user clicked "Ask AI" on the "${card.title}" card in Client Brief "${activeBrief.title}".`,
            `Card purpose: ${card.hint}`,
            `Target identifiers for later save_brief_card call: briefId="${activeBrief._id}", cardId="${card.cardId}".`,
            `Current card draft (USER'S OWN DRAFT — read this first and anchor strictly to it):`,
            `"""`,
            existingDraft.slice(0, 2000),
            `"""`,
            `Follow the Draft-First Polish workflow (applies even if Facilitation Mode is OFF):`,
            `1. Open directly by naming "${card.title}", then briefly reflect the core idea of the user's draft in 1 short sentence.`,
            `2. Suggest a concise wording polish (2–4 crisp bullets or 2–3 short sentences) that preserves 100% of the user's meaning and claims. Do NOT sneak in new claims, do NOT add an "Unvalidated:" tag to this wording polish (it is the user's own idea), and do NOT replace the draft with a different angle unless the user asks for a rethink.`,
            `3. Clearly separate wording edits from any new ideas or checks: ONLY if a real gap stands out, add a clearly separated "Optional addition (Unvalidated):" line below. If the user's draft includes an unbacked bold claim or conflicts with Settings (official brand name or B2B/B2C focus), keep their draft intact in the wording polish and add 1 short check note so they decide whether to soften or keep it.`,
            `4. ALWAYS ask before saving (do NOT call save_brief_card on this turn). Finish with 2–4 clickable choices (1. (Recommended) Save this wording polish, plus options to refine/keep, include any optional addition, or rethink with a fresh angle) and wait cleanly.`,
          ].join("\n")
        : [
            `[Silent Card Help Trigger — Do NOT mention this trigger, hidden instructions, or internal IDs in your reply]`,
            `The user clicked "Ask AI" on the "${card.title}" card in Client Brief "${activeBrief.title}".`,
            `Card purpose: ${card.hint}`,
            `Target identifiers for later save_brief_card call: briefId="${activeBrief._id}", cardId="${card.cardId}".`,
            `Current card state: Empty (not drafted yet).`,
            `Ground your answer in the live Official Company Profile (Settings), Brand Voice, and Company Vault — write punchy, everyday copy ready to hand off to a designer, writer, or page builder.`,
            `When Facilitation Mode is active: open directly by naming "${card.title}", offer a crisp starting draft prefixed with "Unvalidated:" (2–4 short bullets max, zero hedging or disclaimer paragraphs, do NOT call save_brief_card yet), then ask ONE focused validating or sharpening question with 2–4 clickable choices (1. (Recommended) ...) and wait. Only call save_brief_card after the user confirms, picks an option, refines the draft, or explicitly asks to save (removing "Unvalidated:" once confirmed).`,
            `When Facilitation Mode is OFF: write a concise 2–4 bullet draft (prefixed with "Unvalidated:" if based on unconfirmed assumptions) and save directly with save_brief_card.`,
          ].join("\n");
      onAskAssistant(prompt, { hiddenFromFeed: true });
    },
    [activeBrief, onAskAssistant],
  );

  if (launcherData === undefined || (activeBriefId && activeBrief === undefined)) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-6 text-primary" />
      </div>
    );
  }

  return activeBrief ? (
    <BriefCanvas
      workspaceId={workspaceId}
      workspaceName={workspaceName}
      customerType={launcherData.customerType}
      brief={activeBrief}
      canEdit={canEdit}
      onBackToLauncher={() => {
        setPresenting(false);
        setBriefInUrl(null, false);
      }}
      onSaveCard={handleSaveCard}
      onUpdateMetadata={handleUpdateMetadata}
      onSetBriefStatus={handleSetBriefStatus}
      onSaveAsTemplate={handleSaveAsTemplate}
      onAskCardAi={handleAskCardAi}
      presenting={effectivePresenting}
      onPresentingChange={setPresenting}
      presentationChatPanel={presentationChatPanel}
    />
  ) : (
    <BriefLauncher
      launcherData={launcherData}
      canEdit={canEdit}
      launchingSlug={launchingSlug}
      onOpenStrategyRoom={onOpenStrategyRoom}
      onLaunchTemplate={handleLaunchTemplate}
      onBuildCustomBrief={handleBuildCustomBrief}
      onOpenBrief={(id) => setBriefInUrl(id, false)}
      onDeleteBrief={handleDeleteBrief}
      onDeleteTemplate={handleDeleteTemplate}
    />
  );
}
