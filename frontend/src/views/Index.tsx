import { useEffect, useState } from "react";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  FileText,
  MessageSquare,
  Plus,
  Receipt,
  Sparkles,
  Users,
} from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { SignInButton } from "@/components/ui/signin.tsx";
import BrandMark from "@/components/brand-mark.tsx";
import ThemeToggle from "@/components/theme-toggle.tsx";
import { useOptionalGiaPopup } from "@/components/gia-guided-popup/use-gia-popup.ts";
import CreateWorkspaceForm from "@/components/create-workspace-form.tsx";
import SiteFooter from "@/components/site-footer.tsx";

const FEATURES = [
  {
    icon: Users,
    title: "A workforce, not a bot",
    body: "GIA and SOP-backed specialists with clear roles, memory, and guardrails.",
  },
  {
    icon: MessageSquare,
    title: "WhatsApp CRM & Auto-Quotes",
    body: "Turn WhatsApp & social DMs into pipeline deals, quote drafts on your letterhead, and 1-click human approvals.",
  },
  {
    icon: Sparkles,
    title: "Chrome Co-Pilot & Projects",
    body: "Bring your AI team onto any web page via Chrome Side Panel, plus isolated Project Suites for client work.",
  },
];

const CORE_MODULES = [
  {
    icon: Bot,
    title: "AI Leadership & SOPs",
    body: "Built-in GIA coordinates specialists trained on your Company Vault, playbooks, and rules.",
  },
  {
    icon: MessageSquare,
    title: "WhatsApp Growth CRM",
    body: "Calm omnichannel Inbox, Kanban Pipeline, Catalog pricing, and event-driven Automations with anti-spam cooldowns.",
  },
  {
    icon: Receipt,
    title: "Back Office & Brand Templates",
    body: "Store your letterhead once and generate branded A4 Quotations, Invoices, and Proposals in Documents Ledger (accounting sync for Jurnal, Accurate & Xero coming soon).",
  },
  {
    icon: Sparkles,
    title: "Chrome Side Panel Co-Pilot",
    body: "Read pages, capture visual context, draft replies, and let your agent act safely on live browser tabs with Act Mode.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    icon: MessageSquare,
    title: "Lead asks on WhatsApp",
    body: "A customer requests pricing or a quotation in your omnichannel Inbox.",
  },
  {
    step: "02",
    icon: FileText,
    title: "AI drafts Quote from Template",
    body: "GIA matches Catalog prices, applies your letterhead, and stages an Approval Card.",
  },
  {
    step: "03",
    icon: CheckCircle2,
    title: "1-Click Approve & Track",
    body: "You review, edit if needed, click Approve & Send, and it logs automatically in Back Office.",
  },
];


function readPlgContextBanner(searchParams: URLSearchParams): string | null {
  let rawDiagnostic = searchParams.get("diagnostic");
  let rawClone = searchParams.get("clone");
  if (typeof window !== "undefined") {
    try {
      if (!rawDiagnostic) {
        rawDiagnostic = window.localStorage.getItem("omni_plg_diagnostic");
      }
      if (!rawClone) {
        rawClone = window.localStorage.getItem("omni_plg_clone");
      }
    } catch {
      // Ignore storage access errors.
    }
  }
  if (rawDiagnostic?.trim()) {
    const trimmed = rawDiagnostic.trim().slice(0, 500);
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const host = new URL(candidate).hostname.replace(/^www\./i, "");
      if (host && host.includes(".")) {
        return `Your website scan for ${host} will start automatically once you're in.`;
      }
    } catch {
      // Ignore malformed URL.
    }
  }
  if (rawClone?.trim()) {
    const trimmed = rawClone.trim().slice(0, 120);
    if (/^(form|booking):[a-z0-9][a-z0-9_-]{0,99}$/i.test(trimmed)) {
      return "Ready to clone your template into your new workspace.";
    }
  }
  return null;
}

function CompanyEntry({ plgBannerText }: { plgBannerText: string | null }) {
  const workspaces = useQuery(api.workspaces.listMine, {});
  const navigate = useNavigate();
  const giaPopup = useOptionalGiaPopup();
  const [addingCompany, setAddingCompany] = useState(false);
  const [launchingFirstCompany, setLaunchingFirstCompany] = useState(false);

  useEffect(() => {
    if (launchingFirstCompany) return;
    if (workspaces && workspaces.length === 1) {
      navigate(`/w/${workspaces[0]._id}`, { replace: true });
    }
  }, [workspaces, launchingFirstCompany, navigate]);

  if (workspaces === undefined) return <Skeleton className="h-24 w-full" />;

  if (workspaces.length === 1 && !launchingFirstCompany) {
    return (
      <div className="space-y-2 rounded-xl border bg-card p-5">
        <p className="font-serif text-lg font-semibold">
          Opening {workspaces[0].name}...
        </p>
        <p className="text-sm text-muted-foreground">
          Taking you to your dedicated company workspace.
        </p>
      </div>
    );
  }

  if (workspaces.length === 0 || launchingFirstCompany) {
    return (
      <div className="space-y-4 rounded-xl border bg-card p-5">
        {plgBannerText && (
          <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-foreground">
            <Sparkles className="size-3.5 shrink-0 text-primary" />
            <span className="leading-snug">{plgBannerText}</span>
          </div>
        )}
        <CreateWorkspaceForm onLaunchingChange={setLaunchingFirstCompany} />
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border bg-card p-5">
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Your companies
        </p>
        {workspaces.map((w) => {
          const isSuspended = Boolean(w.suspendedAt);
          const preservedUntil = w.dataRetainedUntil
            ? new Date(w.dataRetainedUntil).toLocaleDateString(undefined, {
                year: "numeric",
                month: "short",
                day: "numeric",
              })
            : null;
          return (
            <Link
              key={w._id}
              to={`/w/${w._id}`}
              className="flex cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm hover:border-primary/50"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium">{w.name}</span>
                  {isSuspended && (
                    <Badge
                      variant="outline"
                      className="shrink-0 border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                    >
                      Paused · Renew
                    </Badge>
                  )}
                </div>
                {isSuspended && preservedUntil && (
                  <p className="text-[11px] text-muted-foreground">
                    Preserved until {preservedUntil}
                  </p>
                )}
              </div>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          );
        })}
      </div>
      <div className="space-y-3 border-t pt-3">
        <p className="text-xs text-muted-foreground">
          Each company runs with isolated data and its own subscription.
        </p>
        {addingCompany ? (
          <div className="space-y-2">
            <CreateWorkspaceForm onCreated={() => setAddingCompany(false)} />
            <button
              type="button"
              onClick={() => setAddingCompany(false)}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (giaPopup) {
                giaPopup.openPopup({
                  mode: "workspace_setup",
                  title: "Create New Workspace with GIA",
                  subtitle: "Chat, paste your website, or attach brochures.",
                  allowCloneWorkspace: true,
                });
              } else {
                setAddingCompany(true);
              }
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <Plus className="size-3.5" />
            Add another company
          </button>
        )}
      </div>
    </div>
  );
}

export default function Index() {
  const [searchParams] = useSearchParams();
  const plgBannerText = readPlgContextBanner(searchParams);

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
      
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 right-[-10%] size-[520px] rounded-full bg-primary/20 blur-3xl" />
      
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <BrandMark />
        <div className="flex items-center gap-2">
          <Link to="/pricing" className="cursor-pointer px-2 text-sm text-muted-foreground hover:text-foreground">
            Pricing
          </Link>
          <ThemeToggle />
          <Unauthenticated>
            <Button asChild variant="ghost" size="sm">
              <Link to="/login">Sign In</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/signup">Start Free Trial</Link>
            </Button>
          </Unauthenticated>
          <Authenticated>
            <SignInButton size="sm" variant="outline" />
          </Authenticated>
        </div>
      </header>

      <main className="relative mx-auto grid max-w-6xl gap-12 px-6 pb-20 pt-12 lg:grid-cols-[1.2fr_1fr] lg:pt-24">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}>
          
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-primary">
            Dedicated AI Workforce
          </p>
          <h1 className="pt-4 font-serif text-5xl font-semibold leading-[1.02] tracking-tight text-balance md:text-6xl">
            Hire a team of AI agents that work inside your company.
          </h1>
          <p className="max-w-xl pt-5 text-lg text-muted-foreground">
            Train SOP-backed specialists, run WhatsApp &amp; Omnichannel CRM with auto-quotes and human approvals, connect your Back Office, and work side-by-side inside Chrome.
          </p>
          <div className="grid gap-4 pt-10 sm:grid-cols-3">
            {FEATURES.map((f, i) =>
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + i * 0.08, ease: "easeOut" }}
              className="space-y-2 border-l-2 border-primary/40 pl-3">
              
                <f.icon className="size-4 text-primary" />
                <p className="text-sm font-semibold">{f.title}</p>
                <p className="text-xs text-muted-foreground">{f.body}</p>
              </motion.div>
            )}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.5, ease: "easeOut" }}
          className="lg:pt-10">
          
          <AuthLoading>
            <Skeleton className="h-40 w-full" />
          </AuthLoading>
          <Unauthenticated>
            <div className="space-y-5 rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                  <Sparkles className="size-3" />
                  Free 14-day trial · no credit card
                </span>
                <p className="pt-1 font-serif text-2xl font-semibold text-foreground">
                  Launch your AI company workspace
                </p>
                <p className="text-sm text-muted-foreground">
                  Set up your isolated Company Brain, connect WhatsApp CRM, and deploy your first specialist in minutes.
                </p>
              </div>

              {plgBannerText && (
                <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-foreground">
                  <Sparkles className="size-3.5 shrink-0 text-primary" />
                  <span className="leading-snug">{plgBannerText}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <Button asChild className="h-10 w-full gap-2 font-medium">
                  <Link to="/signup">
                    Start free trial
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-10 w-full">
                  <Link to="/login">Sign in to existing workspace</Link>
                </Button>
              </div>

              <ul className="space-y-1.5 border-t border-border pt-3.5 text-xs text-muted-foreground">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                  <span>100% isolated data, SOPs, and credit wallet per company</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                  <span>WhatsApp Inbox, Auto-Quotes &amp; 1-click human approvals</span>
                </li>
              </ul>
            </div>
          </Unauthenticated>
          <Authenticated>
            <CompanyEntry plgBannerText={plgBannerText} />
          </Authenticated>
        </motion.div>
      </main>

      {/* Below-the-fold: Core Modules & Inquiry-to-Approval Showcase */}
      <section className="relative mx-auto max-w-6xl space-y-12 border-t border-border/60 px-6 py-16">
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-primary">
            Everything Your Business Needs
          </p>
          <h2 className="font-serif text-3xl font-semibold tracking-tight md:text-4xl">
            From WhatsApp inquiry to approved quotation — in one workspace.
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Stop stitching together chatbots, spreadsheets, and disconnected CRMs. Your AI team operates your sales pipeline, document templates, and Chrome tabs together.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CORE_MODULES.map((mod) => (
            <div
              key={mod.title}
              className="rounded-xl border border-border bg-card/70 p-5 shadow-xs transition-colors hover:border-primary/40"
            >
              <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <mod.icon className="size-4" />
              </div>
              <h3 className="mt-3 text-sm font-semibold">{mod.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{mod.body}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card/50 p-6 md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-primary">
                Human-in-the-Loop Workflow
              </p>
              <h3 className="mt-1 font-serif text-2xl font-semibold">
                How Auto-Quote &amp; Approval works
              </h3>
            </div>
            <Link
              to="/pricing"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              View plans &amp; pricing <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className="space-y-2 border-l-2 border-primary/30 pl-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <span className="font-mono">{item.step}</span>
                  <item.icon className="size-3.5" />
                </div>
                <p className="text-sm font-semibold">{item.title}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>);

}