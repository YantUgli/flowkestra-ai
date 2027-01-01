import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Calculator,
  ChevronDown,
  Copy,
  ExternalLink,
  FileText,
  LayoutTemplate,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { cn } from "@/lib/utils.ts";
import {
  FORM_TEMPLATES,
  type FormTemplateDefinition,
} from "../form-templates.ts";
import { FIELD_TYPE_OPTIONS, type LeadFormListItem } from "./forms-helpers.ts";

type StatusFilter = "all" | "active" | "paused";

type HomeView =
  | { kind: "overview" }
  | { kind: "templates" }
  | { kind: "form"; formId: Id<"crmLeadForms"> };

const FIELD_TYPE_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  FIELD_TYPE_OPTIONS.map((opt) => [opt.value, opt.label]),
);

const GIA_USE_CASES: readonly {
  label: string;
  prompt: string;
  starterMode: "form" | "quote_calculator";
}[] = [
  {
    label: "Lead Form to capture inquiries into my CRM pipeline",
    prompt:
      "Help me step by step create a clean lead form that captures customer inquiries straight into my CRM pipeline. Draft the questions live in the editor first, then guide me through any missing details, connecting where leads go, and putting the form live.",
    starterMode: "form",
  },
  {
    label: "Quote Calculator for instant price estimates",
    prompt:
      "Help me step by step create an interactive quote calculator that gives visitors an instant price estimate and saves the total into my CRM deal value. Draft the fields and pricing live in the editor first, then walk me through customizing prices and putting it live.",
    starterMode: "quote_calculator",
  },
  {
    label: "Booking or consultation request with WhatsApp follow-up",
    prompt:
      "Help me step by step create a booking or consultation request form that saves leads to my CRM and continues straight into WhatsApp follow-up. Draft it live in the editor first, then guide me through the questions, WhatsApp message, and going live.",
    starterMode: "form",
  },
] as const;

export function FormsHubView({
  forms,
  onOpenAnalytics,
  onOpenFormSubmissions,
  onCreateStarter,
  onApplyTemplate,
  onEditForm,
  onDeleteForm,
  onAskGia,
}: {
  forms: LeadFormListItem[];
  onOpenAnalytics: () => void;
  onOpenFormSubmissions: (formId: Id<"crmLeadForms">) => void;
  onOpenTemplates: () => void;
  onCreateStarter: (mode: "form" | "quote_calculator") => void;
  onApplyTemplate: (template: FormTemplateDefinition) => void;
  onEditForm: (formId: Id<"crmLeadForms">) => void;
  onDeleteForm: (formId: Id<"crmLeadForms">) => Promise<void>;
  onAskGia?: (
    prompt: string,
    starterMode?: "form" | "quote_calculator",
  ) => void;
}) {
  const [homeView, setHomeView] = useState<HomeView>({ kind: "overview" });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [giaPrompt, setGiaPrompt] = useState("");
  const [expandedTemplateId, setExpandedTemplateId] = useState<string | null>(
    null,
  );
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [homeView]);

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const stats = useMemo(() => {
    let liveCount = 0;
    let pausedCount = 0;
    let totalLeads = 0;
    let topForm: LeadFormListItem | null = null;

    for (const item of forms) {
      if (item.status === "active") liveCount += 1;
      else pausedCount += 1;
      const leads = item.submissionsCount ?? 0;
      totalLeads += leads;
      if (!topForm || leads > (topForm.submissionsCount ?? 0)) {
        topForm = item;
      }
    }

    return {
      total: forms.length,
      liveCount,
      pausedCount,
      totalLeads,
      topForm,
    };
  }, [forms]);

  const templatePreviews = useMemo(
    () =>
      FORM_TEMPLATES.map((template) => {
        const draft = template.buildDraft(undefined);
        const isQuote = draft.design.mode === "quote_calculator";
        const isMultiStep = draft.design.formLayout === "multi_step";
        return {
          template,
          isQuote,
          isMultiStep,
          questionCount: draft.fields.length,
          fields: draft.fields.map((f) => ({
            id: f.id,
            label: f.label,
            required: Boolean(f.required),
            typeLabel: FIELD_TYPE_LABELS[f.type] ?? f.type,
          })),
        };
      }),
    [],
  );

  const filteredForms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return forms.filter((f) => {
      if (statusFilter !== "all" && f.status !== statusFilter) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.slug.toLowerCase().includes(q) ||
        (f.title ?? "").toLowerCase().includes(q)
      );
    });
  }, [forms, statusFilter, searchQuery]);

  const selectedForm = useMemo(() => {
    if (homeView.kind !== "form") return null;
    return forms.find((f) => f._id === homeView.formId) ?? null;
  }, [homeView, forms]);

  const handleToggleSearch = () => {
    if (searchOpen) {
      setSearchQuery("");
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  };

  const handleAskGiaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = giaPrompt.trim();
    if (!clean) return;
    if (onAskGia) {
      onAskGia(clean);
      setGiaPrompt("");
    } else {
      onCreateStarter("form");
    }
  };

  const handleUseCaseClick = (useCase: (typeof GIA_USE_CASES)[number]) => {
    if (onAskGia) {
      onAskGia(useCase.prompt, useCase.starterMode);
      return;
    }
    onCreateStarter(useCase.starterMode);
  };

  const handleDelete = async (formId: Id<"crmLeadForms">) => {
    await onDeleteForm(formId);
    setHomeView((prev) =>
      prev.kind === "form" && prev.formId === formId
        ? { kind: "overview" }
        : prev,
    );
  };

  const handleCopyLink = (slug: string) => {
    const publicUrl = `${origin}/f/${slug}`;
    void navigator.clipboard.writeText(publicUrl);
    toast.success(`Copied /f/${slug}`);
  };

  return (
    <div className="@container h-full min-h-0 overflow-hidden">
      <div className="flex h-full min-h-0 flex-col @[480px]:flex-row">
        {/* LEFT COLUMN — Shaded Navigation & Saved Forms */}
        <aside
          aria-label="Forms navigation"
          className="flex max-h-72 w-full shrink-0 flex-col gap-3 overflow-y-auto border-b bg-muted/15 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[680px]:w-[336px] @[880px]:w-[352px] @[480px]:border-r @[480px]:border-b-0"
        >
          {/* Top Cards: Forms Overview, Starter Templates & Submissions */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setHomeView({ kind: "overview" })}
              className={cn(
                "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                homeView.kind === "overview"
                  ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                  : "border-border/40 bg-card/50 text-foreground/90 hover:bg-accent/50",
              )}
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                <FileText className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Forms Overview
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  Create with GIA &amp; stats
                </p>
              </div>
            </button>
          </div>

          <div className="space-y-1.5 border-t border-border/60 pt-2.5">
            <button
              type="button"
              onClick={() => setHomeView({ kind: "templates" })}
              className={cn(
                "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                homeView.kind === "templates"
                  ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                  : "border-border/40 bg-card/50 text-foreground/90 hover:bg-accent/50",
              )}
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                <LayoutTemplate className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Starter Templates
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  {FORM_TEMPLATES.length} ready-made presets
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenAnalytics}
              className="flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border border-border/40 bg-card/50 p-2.5 text-left text-foreground/90 transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                <BarChart3 className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Submissions
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  View all leads &amp; replies
                </p>
              </div>
            </button>
          </div>

          {/* Your Forms List */}
          <div className="space-y-2 border-t border-border/60 pt-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-muted-foreground">
                  Your Forms
                </span>
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                  {filteredForms.length}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleSearch}
                aria-label={searchOpen ? "Close search" : "Search forms"}
                title={searchOpen ? "Close search" : "Search forms"}
                className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
              >
                {searchOpen ? (
                  <X className="size-3.5" />
                ) : (
                  <Search className="size-3.5" />
                )}
              </button>
            </div>

            {searchOpen && (
              <Input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find form…"
                aria-label="Search forms"
                className="h-7 rounded-lg bg-background text-xs"
              />
            )}

            {/* Compact 3-button filter strip */}
            <div className="flex items-center gap-1 px-0.5">
              {(
                [
                  { key: "all", label: "All" },
                  { key: "active", label: "Live" },
                  { key: "paused", label: "Paused" },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setStatusFilter(item.key)}
                  className={cn(
                    "h-6 flex-1 cursor-pointer rounded-md px-1 text-[11px] transition-colors",
                    statusFilter === item.key
                      ? "bg-card font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                      : "text-muted-foreground hover:bg-accent/40 hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {filteredForms.length === 0 ? (
              <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
                {forms.length === 0 ? "No forms yet." : "No forms match."}
              </p>
            ) : (
              <div className="space-y-1.5">
                {filteredForms.map((f) => {
                  const isLive = f.status === "active";
                  const leads = f.submissionsCount ?? 0;
                  const isSelected =
                    homeView.kind === "form" && homeView.formId === f._id;

                  return (
                    <div
                      key={f._id}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        setHomeView({ kind: "form", formId: f._id })
                      }
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setHomeView({ kind: "form", formId: f._id });
                        }
                      }}
                      className={cn(
                        "group flex w-full min-w-0 cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        isSelected
                          ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                          : "border-border/40 bg-card/50 hover:bg-accent/50",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-1.5 size-2 shrink-0 rounded-full",
                          isLive
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/45",
                        )}
                        title={isLive ? "Live" : "Paused"}
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate text-xs font-semibold text-foreground">
                          {f.name}
                        </div>
                        <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                          {leads} {leads === 1 ? "lead" : "leads"} · /f/{f.slug}
                        </p>
                      </div>
                      <div
                        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ConfirmDeleteButton
                          itemName={f.name}
                          itemType="form"
                          title={`Delete "${f.name}"?`}
                          description={`This deletes /f/${f.slug}. Existing CRM contacts are preserved.`}
                          onConfirm={() => handleDelete(f._id)}
                          variant="ghost"
                          size="icon"
                          className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
                          ariaLabel={`Delete ${f.name}`}
                        >
                          <Trash2 className="size-3" />
                        </ConfirmDeleteButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN — Calm Open Canvas */}
        <main
          ref={mainRef}
          className="min-w-0 flex-1 overflow-y-auto bg-background p-5 sm:p-8"
        >
          {homeView.kind === "form" && selectedForm ? (
            /* C. SAVED FORM PREVIEW (before opening editor) */
            (() => {
              const isLive = selectedForm.status === "active";
              const isQuote = selectedForm.design?.mode === "quote_calculator";
              const leads = selectedForm.submissionsCount ?? 0;
              const headline = selectedForm.title?.trim() || selectedForm.name;

              return (
                <div className="mx-auto max-w-2xl space-y-6">
                  {/* Calm Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                        {isQuote ? (
                          <Calculator className="size-5" />
                        ) : (
                          <FileText className="size-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
                          {selectedForm.name}
                        </h1>
                        <div className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                          <span className="min-w-0 truncate font-mono">
                            /f/{selectedForm.slug}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyLink(selectedForm.slug)}
                            title="Copy public form link"
                            aria-label={`Copy link for ${selectedForm.name}`}
                            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                          >
                            <Copy className="size-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3 text-xs">
                        <span
                          className={cn(
                            "size-2 rounded-full",
                            isLive
                              ? "bg-emerald-500"
                              : "bg-muted-foreground/45",
                          )}
                        />
                        <span>{isLive ? "Live" : "Paused"}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onEditForm(selectedForm._id)}
                        title="Open form editor"
                        aria-label={`Edit ${selectedForm.name}`}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <span>Edit</span>
                        <ArrowUpRight className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Compact 3-stat pulse */}
                  <div className="@container">
                    <div className="grid grid-cols-1 gap-2.5 @[420px]:grid-cols-3">
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-xl font-semibold text-foreground tabular-nums">
                          {leads}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Total leads
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-xl font-semibold text-foreground tabular-nums">
                          {selectedForm.fields.length}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Questions
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-sm font-semibold leading-snug text-foreground">
                          {isQuote ? "Quote Calc" : "Lead Form"}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          Type
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Clean Preview Box */}
                  <div className="min-w-0 space-y-4 rounded-xl border border-border/70 bg-card/50 p-4 sm:p-5">
                    <div className="space-y-1">
                      <h2 className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
                        {headline}
                      </h2>
                      {selectedForm.description?.trim() && (
                        <p className="text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                          {selectedForm.description}
                        </p>
                      )}
                    </div>

                    {selectedForm.fields.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border/60 bg-background/40 px-3 py-4 text-center text-xs text-muted-foreground">
                        No questions added yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-border/50 rounded-xl border border-border/50 bg-background/60">
                        {selectedForm.fields.map((field) => (
                          <li
                            key={field.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                          >
                            <span className="min-w-0 flex-1 font-medium text-foreground/90 [overflow-wrap:anywhere]">
                              {field.label}
                              {field.required && (
                                <span
                                  className="ml-1 text-destructive"
                                  title="Required"
                                >
                                  *
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                              {FIELD_TYPE_LABELS[field.type] ?? field.type}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Calm secondary buttons */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onOpenFormSubmissions(selectedForm._id)}
                      className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      <BarChart3 className="size-3.5 text-primary" />
                      <span>Submissions</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleCopyLink(selectedForm.slug)}
                      className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      <Copy className="size-3.5 text-primary" />
                      <span>Copy Link</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      asChild
                      className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      <a
                        href={`/f/${selectedForm.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="size-3.5 text-primary" />
                        <span>Open Live Form</span>
                      </a>
                    </Button>
                  </div>
                </div>
              );
            })()
          ) : homeView.kind === "templates" ? (
            /* B. STARTER TEMPLATES (Single-open calm accordion) */
            <div className="mx-auto max-w-2xl space-y-6">
              <div className="flex items-start gap-3.5 border-b border-border/60 pb-4">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                  <LayoutTemplate className="size-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h1 className="text-xl font-semibold tracking-tight text-foreground">
                    Starter Templates
                  </h1>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Pick a ready-made preset to launch a lead form, multi-step
                    quiz, or instant quote calculator in minutes.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {templatePreviews.map(
                  ({
                    template,
                    isQuote,
                    isMultiStep,
                    questionCount,
                    fields,
                  }) => {
                    const isExpanded = expandedTemplateId === template.id;
                    const modeLabel = isQuote ? "Quote Calc" : "Lead Form";
                    const layoutLabel = isMultiStep
                      ? "Multi-step"
                      : "Single page";

                    return (
                      <div
                        key={template.id}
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
                          onClick={() =>
                            setExpandedTemplateId((prev) =>
                              prev === template.id ? null : template.id,
                            )
                          }
                          className="flex w-full cursor-pointer flex-col gap-1.5 p-3.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="min-w-0 truncate text-xs font-semibold text-foreground">
                              {template.name}
                            </span>
                            <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
                              <span className="tabular-nums">
                                {modeLabel} · {questionCount}{" "}
                                {questionCount === 1 ? "question" : "questions"}
                              </span>
                              <ChevronDown
                                className={cn(
                                  "size-4 transition-transform duration-150",
                                  isExpanded && "rotate-180 text-foreground",
                                )}
                              />
                            </div>
                          </div>
                          <p className="pr-6 text-xs leading-snug text-muted-foreground">
                            {template.tagline}
                          </p>
                        </button>

                        {isExpanded && (
                          <div className="space-y-3.5 border-t border-border/60 px-3.5 pt-3.5 pb-4">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground/85">
                                {modeLabel}
                              </span>
                              <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground/85">
                                {layoutLabel}
                              </span>
                              <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground/85 tabular-nums">
                                {questionCount}{" "}
                                {questionCount === 1 ? "question" : "questions"}
                              </span>
                            </div>

                            <div className="space-y-2 rounded-xl border border-border/50 bg-background/60 p-3">
                              <div className="text-[11px] font-semibold text-foreground">
                                Included questions
                              </div>
                              <ul className="space-y-1.5">
                                {fields.map((field) => (
                                  <li
                                    key={field.id}
                                    className="flex flex-wrap items-center justify-between gap-2 text-xs"
                                  >
                                    <span className="min-w-0 flex-1 text-foreground/90 [overflow-wrap:anywhere]">
                                      {field.label}
                                      {field.required && (
                                        <span
                                          className="ml-1 text-destructive"
                                          title="Required"
                                        >
                                          *
                                        </span>
                                      )}
                                    </span>
                                    <span className="shrink-0 text-[11px] text-muted-foreground">
                                      {field.typeLabel}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => onApplyTemplate(template)}
                                className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent"
                              >
                                <ArrowRight className="size-3.5" />
                                <span>Use Template</span>
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  },
                )}
              </div>
            </div>
          ) : (
            /* A. FORMS OVERVIEW (Default) */
            <div className="mx-auto max-w-2xl space-y-6">
              {/* Calm Header */}
              <div className="space-y-4 border-b border-border/60 pb-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                    <FileText className="size-5" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">
                      Lead Forms &amp; Calculators
                    </h1>
                    <p className="text-xs text-muted-foreground">
                      Turn visitors into qualified CRM leads and instant quotes.
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                  <p>
                    Create clean lead forms, multi-step quizzes, or instant
                    quote calculators that send leads straight to your CRM
                    Pipeline and WhatsApp — share via{" "}
                    <span className="font-mono text-foreground/80">
                      /f/your-link
                    </span>
                    , embed on your website, or plug into a Campaign.
                  </p>
                  <p>
                    GIA can guide you step by step with both creation and
                    implementation — drafting questions, styling the card,
                    connecting where leads go, and walking you through going
                    live.
                  </p>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    Example use cases
                  </div>
                  <ul className="space-y-2">
                    {GIA_USE_CASES.map((useCase) => (
                      <li
                        key={useCase.label}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/50 bg-card/30 px-3 py-2"
                      >
                        <span className="min-w-0 flex-1 text-xs leading-snug text-foreground/90">
                          {useCase.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUseCaseClick(useCase)}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-border/70 bg-background/80 px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          <Plus className="size-3 text-primary" />
                          <span>Try with GIA</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* GIA Front-and-Center Launcher */}
              <section
                aria-label="Build a form or calculator with GIA"
                className="space-y-3 rounded-2xl border border-border/70 bg-card/40 p-4 sm:p-5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Sparkles className="size-3.5 text-primary" />
                  <span>Tell GIA what form or calculator you want to create</span>
                </div>

                <div className="@container">
                  <form
                    onSubmit={handleAskGiaSubmit}
                    className="flex flex-col gap-2 @[460px]:flex-row @[460px]:items-center"
                  >
                    <Input
                      value={giaPrompt}
                      onChange={(e) => setGiaPrompt(e.target.value)}
                      placeholder="e.g. Multi-step quote form for services…"
                      aria-label="Describe the form or calculator you want GIA to build"
                      className="h-9 min-w-0 flex-1 rounded-xl border-border/70 bg-background text-xs focus-visible:border-primary/60"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      disabled={giaPrompt.trim().length === 0}
                      className="h-9 shrink-0 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-45"
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      <span>Build with GIA</span>
                    </Button>
                  </form>
                </div>

                <p className="text-[11px] leading-snug text-muted-foreground">
                  GIA opens the editor, drafts your setup live, and walks you
                  step by step to put it live.
                </p>
              </section>

              {/* Compact 3-stat live pulse */}
              <div className="@container">
                <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-3">
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {stats.liveCount}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Live forms
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {stats.totalLeads}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Total leads
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="line-clamp-2 min-h-[1.75rem] text-[13px] font-semibold leading-snug text-foreground">
                      {stats.topForm ? stats.topForm.name : "—"}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums">
                      {stats.topForm
                        ? `Top form · ${stats.topForm.submissionsCount ?? 0} ${(stats.topForm.submissionsCount ?? 0) === 1 ? "lead" : "leads"}`
                        : "Top form"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quiet quick action buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setHomeView({ kind: "templates" })}
                  className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <LayoutTemplate className="size-3.5 text-primary" />
                  <span>Starter Templates</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onCreateStarter("form")}
                  className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Plus className="size-3.5" />
                  <span>Blank Form</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onCreateStarter("quote_calculator")}
                  className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Plus className="size-3.5" />
                  <span>Quote Calculator</span>
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
