import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Gift,
  Lock,
  MessageSquare,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import BrandMark from "@/components/brand-mark.tsx";
import ThemeToggle from "@/components/theme-toggle.tsx";

export type AuthShellMode = "signIn" | "signUp" | "reset" | "admin";

interface AuthSplitShellProps {
  mode: AuthShellMode;
  brandName: string;
  trialDays: number;
  selectedPlan?: string | null;
  selectedInterval?: string | null;
  referralCode?: string | null;
  topRightSwitch?: ReactNode;
  children: ReactNode;
}

const PLAN_LABELS: Record<string, string> = {
  free: "Free",
  starter: "Starter",
  pro: "Pro",
  business: "Business",
  enterprise: "Enterprise",
};

export function AuthSplitShell({
  mode,
  brandName,
  trialDays,
  selectedPlan,
  selectedInterval,
  referralCode,
  topRightSwitch,
  children,
}: AuthSplitShellProps) {
  const planKey = selectedPlan?.trim().toLowerCase() ?? "";
  const formattedPlan = planKey ? PLAN_LABELS[planKey] ?? selectedPlan : null;
  const intervalLabel = selectedInterval === "yearly" ? "Yearly" : "Monthly";

  const heroCopy =
    mode === "admin"
      ? {
          badge: "PLATFORM OPERATOR CONSOLE",
          headline: "Govern every tenant, plan, and guardrail from one command center.",
          subhead:
            "Review bank transfer orders, manage credit wallets, rotate write-only vault secrets, and audit platform lineage.",
        }
      : mode === "signUp"
        ? {
            badge: `FREE ${trialDays}-DAY TRIAL · NO CREDIT CARD`,
            headline: "Hire an AI workforce that operates inside your company.",
            subhead:
              "Connect WhatsApp CRM, draft letterhead quotations automatically, and approve high-impact actions in one click.",
          }
        : mode === "reset"
          ? {
              badge: "ACCOUNT RECOVERY",
              headline: "Regain access to your company workspaces securely.",
              subhead:
                "We send a one-time verification code via your platform mail server so you can set a fresh password in seconds.",
            }
          : {
              badge: "HUMAN-IN-THE-LOOP AI WORKFORCE",
              headline: "Your AI specialists kept working while you were away.",
              subhead:
                "Step back into your calm inbox, review staged quotations and approvals, and co-pilot live browser tasks.",
            };

  return (
    <div className="grid min-h-screen bg-background text-foreground lg:grid-cols-[1.08fr_1fr]">
      {/* Left Showcase Stage (matches Home cobalt-blue & dark-slate aesthetic) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#090d16] p-10 text-slate-50 lg:flex xl:p-14">
        {/* Ambient architectural grid & blue glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(148,163,184,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.08)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_top_left,black_35%,transparent_80%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 size-[460px] rounded-full bg-primary/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 right-[-10%] size-[420px] rounded-full bg-sky-500/15 blur-3xl"
        />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-slate-50 transition-opacity hover:opacity-90"
          >
            <BrandMark />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/15 px-3 py-1 text-[11px] font-medium tracking-wider text-blue-300">
            <span className="size-1.5 rounded-full bg-primary" />
            {heroCopy.badge}
          </span>
        </div>

        {/* Center Editorial Story & Live Workflow Preview */}
        <div className="relative z-10 my-auto space-y-7 py-8">
          {(formattedPlan && planKey !== "free") || referralCode ? (
            <div className="flex flex-wrap gap-2">
              {formattedPlan && planKey !== "free" && (
                <div className="inline-flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/15 px-3 py-1.5 text-xs text-blue-200">
                  <Sparkles className="size-3.5 shrink-0 text-blue-300" />
                  <span>
                    Selected <strong>{formattedPlan}</strong> ({intervalLabel}) —
                    continues right after workspace setup
                  </span>
                </div>
              )}
              {referralCode && (
                <div className="inline-flex items-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-200">
                  <Gift className="size-3.5 shrink-0 text-amber-300" />
                  <span>
                    Referral <strong>{referralCode}</strong> active — bonus AI
                    credits unlocked
                  </span>
                </div>
              )}
            </div>
          ) : null}

          <div className="space-y-3.5">
            <h1 className="font-serif text-4xl font-semibold leading-[1.08] tracking-tight text-balance text-white xl:text-[2.75rem]">
              {heroCopy.headline}
            </h1>
            <p className="max-w-lg text-sm leading-relaxed text-slate-300/90 xl:text-base">
              {heroCopy.subhead}
            </p>
          </div>

          {/* Live Inquiry -> Auto-Quote -> Approval Preview Card */}
          <div className="max-w-lg space-y-3 rounded-2xl border border-slate-700/60 bg-slate-900/65 p-4 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-slate-700/60 pb-2.5 text-[11px] text-slate-400">
              <span className="font-medium uppercase tracking-wider text-slate-300">
                {mode === "admin"
                  ? "Platform Governance Architecture"
                  : "Live Inquiry-to-Approval Loop"}
              </span>
              <span className="text-blue-400">
                {mode === "admin" ? "Zero-Trust RBAC" : "Real-time sync"}
              </span>
            </div>

            {mode === "admin" ? (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-start gap-3 rounded-xl border border-slate-700/60 bg-slate-950/60 p-3">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div>
                    <p className="font-medium text-slate-100">
                      Strict Multi-Tenant Isolation
                    </p>
                    <p className="text-slate-400">
                      Every business workspace runs with isolated data, credit
                      wallets, and subscription lifecycles.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-slate-700/60 bg-slate-950/60 p-3">
                  <Lock className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div>
                    <p className="font-medium text-slate-100">
                      Write-Only Platform Secret Vault
                    </p>
                    <p className="text-slate-400">
                      API keys &amp; SMTP credentials are encrypted server-side
                      and audited on every change.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-start gap-3 rounded-xl border border-slate-700/60 bg-slate-950/60 p-3">
                  <MessageSquare className="mt-0.5 size-4 shrink-0 text-blue-400" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-100">
                        WhatsApp Inquiry · PT Nusantara
                      </span>
                      <span className="text-[10px] text-slate-400">Just now</span>
                    </div>
                    <p className="truncate text-slate-400">
                      &ldquo;Can you send an official quote for 25 annual seats?&rdquo;
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-slate-700/60 bg-slate-950/60 p-3">
                  <FileText className="mt-0.5 size-4 shrink-0 text-sky-400" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-100">
                        GIA drafted QT-2048
                      </span>
                      <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-300">
                        Staged
                      </span>
                    </div>
                    <p className="text-slate-400">
                      Matched Catalog pricing &amp; applied your company letterhead.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-primary/35 bg-primary/15 px-3 py-2.5">
                  <div className="flex items-center gap-2 text-blue-100">
                    <CheckCircle2 className="size-4 shrink-0 text-blue-400" />
                    <span className="font-medium">
                      1-Click Human Approval &amp; Ledger Sync
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-blue-300">
                    Approve →
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Trust Metrics */}
          <div className="grid grid-cols-3 gap-4 border-t border-slate-800/80 pt-5">
            <div>
              <p className="text-lg font-semibold text-white">100%</p>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Tenant Isolated
              </p>
            </div>
            <div>
              <p className="text-lg font-semibold text-blue-400">1-Click</p>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                HITL Approvals
              </p>
            </div>
            <div>
              <p className="text-lg font-semibold text-white">24/7</p>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                SOP Specialists
              </p>
            </div>
          </div>
        </div>

        {/* Left Footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
          <span>&copy; {new Date().getFullYear()} {brandName}</span>
          <div className="flex items-center gap-4">
            <Link to="/pricing" className="hover:text-slate-200">
              Pricing
            </Link>
            <Link to="/privacy" className="hover:text-slate-200">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-slate-200">
              Terms
            </Link>
          </div>
        </div>
      </aside>

      {/* Right Form Panel */}
      <div className="flex min-h-screen flex-col justify-between bg-background px-6 py-6 sm:px-10 lg:px-12">
        {/* Top Navigation Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 lg:hidden"
              aria-label="Home"
            >
              <BrandMark />
            </Link>
            <Link
              to="/"
              className="hidden items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground lg:inline-flex"
            >
              <ArrowLeft className="size-3.5" />
              Back to home
            </Link>
          </div>

          <div className="flex items-center gap-3 text-xs">
            {topRightSwitch}
            <ThemeToggle />
          </div>
        </header>

        {/* Main Form Container */}
        <main className="mx-auto my-auto w-full max-w-[420px] py-8">
          {children}
        </main>

        {/* Bottom Legal Footer */}
        <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-[11px] text-muted-foreground">
          <span>&copy; {new Date().getFullYear()} {brandName}</span>
          <span aria-hidden="true">·</span>
          <Link to="/privacy" className="hover:text-foreground">
            Privacy Policy
          </Link>
          <Link to="/terms" className="hover:text-foreground">
            Terms of Service
          </Link>
          <Link to="/data-deletion" className="hover:text-foreground">
            Data Deletion
          </Link>
        </footer>
      </div>
    </div>
  );
}
