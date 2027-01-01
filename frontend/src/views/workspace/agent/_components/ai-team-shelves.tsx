import { useState } from "react";
import { ChevronDown, Sparkles, UserPlus } from "lucide-react";
import { AGENT_ROLE_TEMPLATES, type AgentRoleTemplate } from "@/convex/lib/templates.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";

function buildRoleDraftPrompt(tpl: AgentRoleTemplate): string {
  const skillList = tpl.skills.map((s) => s.name).join(", ");
  return [
    `I'd like to hire a ${tpl.name} (${tpl.roleTitle}).`,
    `Job summary: ${tpl.description}`,
    `Target outcome: ${tpl.outcome}`,
    skillList ? `Suggested skills: ${skillList}.` : "",
    "Please tailor this role to my business, check which Company Vault docs and channels fit, and save them as Paused so I can review and test first.",
  ]
    .filter(Boolean)
    .join(" ");
}

export function HireSpecialistShelf({
  startingHire,
  onStartGuidedHire,
}: {
  startingHire: boolean;
  onStartGuidedHire: (initialPrompt?: string) => void;
}) {
  const [expandedSlug, setExpandedSlug] = useState<string | null>(
    AGENT_ROLE_TEMPLATES[0]?.slug ?? null,
  );
  const [customRole, setCustomRole] = useState("");

  const handleSubmitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customRole.trim();
    if (!cleaned || startingHire) return;
    onStartGuidedHire(
      `I'd like to hire a new AI specialist to handle: "${cleaned}". Please tailor the role to my business, check which Company Vault docs and channels fit, and save them as Paused so I can review and test first.`,
    );
    setCustomRole("");
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-start gap-3.5 border-b border-border/60 pb-4">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
          <UserPlus className="size-5" />
        </div>
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Hire a Specialist
          </h1>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Pick a proven role below or describe any task in plain English. GIA will tailor the
            role to your company and save them as Paused so you can review and test first.
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {AGENT_ROLE_TEMPLATES.map((tpl) => {
          const isExpanded = expandedSlug === tpl.slug;
          return (
            <div
              key={tpl.slug}
              className={cn(
                "rounded-xl border transition-colors",
                isExpanded
                  ? "border-primary/50 bg-card/60 shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                  : "border-border/50 bg-card/40 hover:bg-accent/40",
              )}
            >
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setExpandedSlug((prev) => (prev === tpl.slug ? null : tpl.slug))}
                className="flex w-full cursor-pointer flex-col gap-1.5 p-3.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AgentAvatar name={tpl.name} color={tpl.color} size="sm" />
                    <span className="min-w-0 truncate text-xs font-semibold text-foreground">
                      {tpl.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
                    <span>
                      {tpl.skills.length} {tpl.skills.length === 1 ? "skill" : "skills"} ·{" "}
                      {tpl.guardrails.length} {tpl.guardrails.length === 1 ? "rule" : "rules"}
                    </span>
                    <ChevronDown
                      className={cn(
                        "size-4 transition-transform duration-150",
                        isExpanded && "rotate-180 text-foreground",
                      )}
                    />
                  </div>
                </div>
                <p className="pr-6 pl-7 text-xs leading-snug text-muted-foreground">
                  {tpl.description}
                </p>
              </button>

              {isExpanded && (
                <div className="space-y-3.5 border-t border-border/60 px-3.5 pt-3.5 pb-4">
                  <div className="@container">
                    <div className="grid grid-cols-1 gap-2 @[480px]:grid-cols-2">
                      <div className="space-y-1.5 rounded-xl border border-border/50 bg-background/60 p-3">
                        <div className="text-[11px] font-semibold text-foreground">
                          Included Skills
                        </div>
                        <ul className="space-y-1 text-[11px] text-muted-foreground">
                          {tpl.skills.map((skill) => (
                            <li key={skill.id} className="truncate">
                              · {skill.name}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="space-y-1.5 rounded-xl border border-border/50 bg-background/60 p-3">
                        <div className="text-[11px] font-semibold text-foreground">
                          Safety Rules &amp; Start
                        </div>
                        <ul className="space-y-1 text-[11px] text-muted-foreground">
                          {tpl.guardrails.map((rule) => (
                            <li key={rule.id} className="truncate">
                              · {rule.name}
                            </li>
                          ))}
                          {tpl.defaultTrigger && (
                            <li className="truncate">· Starts on {tpl.defaultTrigger.name}</li>
                          )}
                        </ul>
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-muted-foreground">
                    <span className="font-medium text-foreground">Target outcome:</span>{" "}
                    {tpl.outcome}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      Saved as <strong className="font-medium text-foreground">Paused</strong> so
                      you can test before going live.
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={startingHire}
                      onClick={() => onStartGuidedHire(buildRoleDraftPrompt(tpl))}
                      className="h-8 shrink-0 cursor-pointer gap-1.5 text-xs"
                    >
                      {startingHire ? (
                        <Spinner className="size-3.5" />
                      ) : (
                        <Sparkles className="size-3.5" />
                      )}
                      <span>Draft with GIA</span>
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <form
        onSubmit={handleSubmitCustom}
        className="flex items-center gap-2 border-t border-border/60 pt-4"
      >
        <Input
          value={customRole}
          onChange={(e) => setCustomRole(e.target.value)}
          disabled={startingHire}
          placeholder="Describe a custom role (e.g. follow up on overdue invoices)…"
          aria-label="Describe a custom AI specialist role"
          className="h-9 min-w-0 flex-1 rounded-xl border-border/70 bg-card/40 text-xs focus-visible:border-primary/60"
        />
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={startingHire || customRole.trim().length === 0}
          className="h-9 shrink-0 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/60 px-3.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-45"
        >
          {startingHire ? (
            <Spinner className="size-3.5" />
          ) : (
            <Sparkles className="size-3.5 text-primary" />
          )}
          <span>Draft with GIA</span>
        </Button>
      </form>
    </div>
  );
}
