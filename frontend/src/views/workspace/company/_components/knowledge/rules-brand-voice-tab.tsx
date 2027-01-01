import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Check, MessageSquareText, Plus, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import RuleList from "../rule-list.tsx";

type BrandVoiceTone = "friendly" | "professional" | "casual" | "executive";

const TONE_OPTIONS: {
  value: BrandVoiceTone;
  label: string;
  description: string;
}[] = [
  {
    value: "friendly",
    label: "Friendly & Warm",
    description: "Helpful, approachable, and easy to read",
  },
  {
    value: "professional",
    label: "Professional & Crisp",
    description: "Polished, clear, and trustworthy",
  },
  {
    value: "casual",
    label: "Casual & Direct",
    description: "Relaxed, short, and conversational",
  },
  {
    value: "executive",
    label: "Executive & Concise",
    description: "Brief, structured, and results-focused",
  },
];

const STARTER_RULES: { title: string; text: string }[] = [
  {
    title: "Never promise unapproved discounts",
    text: "Never offer or confirm custom discounts, fee waivers, or special pricing without written approval from a manager.",
  },
  {
    title: "Escalate refunds & complaints to a human",
    text: "If a customer asks for a refund, threatens cancellation, or seems upset, acknowledge politely and hand off to a human teammate.",
  },
  {
    title: "No legal, medical, or tax advice",
    text: "Never give formal legal, medical, or tax advice. Explain general company policies only and refer specialist questions to a qualified advisor.",
  },
  {
    title: "Keep internal notes private",
    text: "Never share internal discussions, cost margins, or private team notes with external customers or clients.",
  },
];

export default function RulesBrandVoiceTab({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const data = useQuery(api.documents.getBrandAndTemplates, { workspaceId });
  const saveBrandVoice = useMutation(api.documents.saveBrandVoice);
  const rules = useQuery(api.rules.list, { workspaceId });
  const createRule = useMutation(api.rules.create);

  const savedTone: BrandVoiceTone | undefined = data?.brandKit?.brandVoiceTone;
  const savedNotes: string = data?.brandKit?.brandVoiceNotes ?? "";

  const [draftTone, setDraftTone] = useState<BrandVoiceTone | null>(null);
  const [draftNotes, setDraftNotes] = useState<string | null>(null);
  const [savingVoice, setSavingVoice] = useState(false);
  const [addingStarterTitle, setAddingStarterTitle] = useState<string | null>(null);

  const selectedTone = draftTone ?? savedTone;
  const voiceNotes = draftNotes ?? savedNotes;
  const isVoiceDirty =
    (draftTone !== null && draftTone !== savedTone) ||
    (draftNotes !== null && draftNotes !== savedNotes);

  const existingRuleTitles = new Set(
    (rules ?? []).map((r) => r.title.trim().toLowerCase()),
  );
  const availableStarters = STARTER_RULES.filter(
    (starter) => !existingRuleTitles.has(starter.title.trim().toLowerCase()),
  );

  const handleSaveVoice = async () => {
    setSavingVoice(true);
    try {
      await saveBrandVoice({
        workspaceId,
        brandVoiceTone: selectedTone,
        brandVoiceNotes: voiceNotes,
      });
      setDraftTone(null);
      setDraftNotes(null);
      toast.success("Company brand voice saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save brand voice"));
    } finally {
      setSavingVoice(false);
    }
  };

  const handleAddStarterRule = async (starter: { title: string; text: string }) => {
    if (addingStarterTitle) return;
    setAddingStarterTitle(starter.title);
    try {
      await createRule({
        workspaceId,
        title: starter.title,
        text: starter.text,
        enabled: true,
      });
      toast.success(`Added rule "${starter.title}"`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not add starter rule"));
    } finally {
      setAddingStarterTitle(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Company Brand Voice */}
      <section className="space-y-5 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <MessageSquareText className="mt-0.5 size-4 shrink-0 text-primary" />
            <div>
              <h2 className="text-sm font-semibold">Company Brand Voice</h2>
              <p className="pt-0.5 text-xs text-muted-foreground">
                Set how every AI teammate should sound across chats, emails, and customer replies.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isVoiceDirty && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={savingVoice}
                onClick={() => {
                  setDraftTone(null);
                  setDraftNotes(null);
                }}
                className="h-8 cursor-pointer text-xs text-muted-foreground"
              >
                Reset
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={!data || !isVoiceDirty || savingVoice}
              onClick={() => void handleSaveVoice()}
              className="h-8 cursor-pointer px-3 text-xs"
            >
              {savingVoice ? "Saving..." : isVoiceDirty ? "Save voice" : "Saved"}
            </Button>
          </div>
        </div>

        {!data ? (
          <div className="space-y-3">
            <div className="grid gap-2.5 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Company tone">
              {TONE_OPTIONS.map((option) => {
                const isSelected = selectedTone === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setDraftTone(option.value)}
                    className={cn(
                      "flex cursor-pointer items-start justify-between gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      isSelected
                        ? "border-primary/70 bg-foreground/5 text-foreground shadow-[inset_2px_0_0_var(--primary)]"
                        : "border-border/80 bg-background/60 text-foreground hover:bg-foreground/5",
                    )}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium">{option.label}</p>
                      <p className="text-xs text-muted-foreground">{option.description}</p>
                    </div>
                    <span
                      className={cn(
                        "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors",
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border/80 bg-transparent",
                      )}
                    >
                      {isSelected && <Check className="size-2.5" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="brand-voice-notes" className="text-xs font-medium text-foreground">
                Voice guidelines
              </Label>
              <Textarea
                id="brand-voice-notes"
                rows={3}
                maxLength={1500}
                value={voiceNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="e.g., Speak like a helpful local advisor. Keep messages short and skip stiff corporate jargon."
                className="rounded-xl border-border/80 bg-background/60 text-sm focus-visible:border-primary/60"
              />
              <p className="text-[11px] text-muted-foreground">
                Mention words to use, phrases to avoid, or how you greet customers.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Company Rules */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Company Rules</h2>
        </div>

        {rules !== undefined && availableStarters.length > 0 && (
          <div className="space-y-2 rounded-lg border border-border/70 bg-muted/25 px-4 py-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Sparkles className="size-3.5 text-primary" />
              <span>Quick Starter Rules</span>
              <span className="font-normal">— click to add in one step</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {availableStarters.map((starter) => {
                const isAdding = addingStarterTitle === starter.title;
                return (
                  <button
                    key={starter.title}
                    type="button"
                    disabled={addingStarterTitle !== null}
                    onClick={() => void handleAddStarterRule(starter)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border/80 bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-foreground/5 disabled:pointer-events-none disabled:opacity-50"
                  >
                    <Plus className="size-3 text-muted-foreground" />
                    <span>{isAdding ? "Adding..." : starter.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <RuleList embedded />
      </section>
    </div>
  );
}
