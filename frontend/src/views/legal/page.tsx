import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api.js";
import SiteHeader from "@/components/site-header.tsx";
import SiteFooter from "@/components/site-footer.tsx";

type LegalTopic = "terms" | "privacy" | "data-deletion";

function resolveTopic(pathname: string): LegalTopic {
  if (pathname.startsWith("/privacy")) return "privacy";
  if (pathname.startsWith("/data-deletion")) return "data-deletion";
  return "terms";
}

export default function LegalPage() {
  const location = useLocation();
  const topic = resolveTopic(location.pathname);
  const publicCfg = useQuery(api.saas.admin.getPublicAuthConfig, {});
  const brand = publicCfg?.brandName || "GROWTH AGENT";
  const supportEmail = publicCfg?.supportEmail || "askgrowthteam@gmail.com";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Back to {brand}
          </Link>
          <nav aria-label="Legal documents" className="flex items-center gap-4 text-xs">
            <Link
              to="/terms"
              className={
                topic === "terms"
                  ? "font-semibold text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }
            >
              Terms of Service
            </Link>
            <Link
              to="/privacy"
              className={
                topic === "privacy"
                  ? "font-semibold text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }
            >
              Privacy Policy
            </Link>
            <Link
              to="/data-deletion"
              className={
                topic === "data-deletion"
                  ? "font-semibold text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }
            >
              Data Deletion
            </Link>
          </nav>
        </div>

        <article className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-xs md:p-10">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-primary">
            <ShieldCheck className="size-4" />
            <span>{brand} Trust &amp; Governance</span>
          </div>

          {topic === "terms" && (
            <>
              <h1 className="font-serif text-3xl font-semibold tracking-tight md:text-4xl">
                Terms of Service
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Welcome to {brand}. By creating an account or operating a company
                workspace, you agree to these operational terms governing tenant
                workspaces, AI specialist actions, and subscription billing.
              </p>
              <div className="space-y-4 text-sm leading-relaxed text-foreground/90">
                <section className="space-y-1.5">
                  <h2 className="text-base font-semibold">1. Isolated Company Workspaces</h2>
                  <p className="text-muted-foreground">
                    Each company workspace you create operates in an isolated tenant
                    boundary with its own agents, SOPs, CRM records, documents, and
                    credit wallet. Workspace owners control member access and roles.
                  </p>
                </section>
                <section className="space-y-1.5">
                  <h2 className="text-base font-semibold">2. Human-in-the-Loop AI Operations</h2>
                  <p className="text-muted-foreground">
                    AI specialists assist your team by drafting replies, quotations,
                    and actions based on your configured Company Brain and rules. You
                    remain responsible for reviewing high-impact external communications,
                    quotations, and customer outreach sent from your connected channels.
                  </p>
                </section>
                <section className="space-y-1.5">
                  <h2 className="text-base font-semibold">3. Trials, Plans &amp; Credits</h2>
                  <p className="text-muted-foreground">
                    New workspaces begin with the platform trial allowance configured
                    at signup. Paid subscriptions and credit top-ups take effect upon
                    verified gateway payment or manual transfer approval.
                  </p>
                </section>
              </div>
            </>
          )}

          {topic === "privacy" && (
            <>
              <h1 className="font-serif text-3xl font-semibold tracking-tight md:text-4xl">
                Privacy Policy
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {brand} is built with strict tenant isolation so your company knowledge,
                customer conversations, and documents stay private to your workspace.
              </p>
              <div className="space-y-4 text-sm leading-relaxed text-foreground/90">
                <section className="space-y-1.5">
                  <h2 className="text-base font-semibold">1. Information We Store</h2>
                  <p className="text-muted-foreground">
                    We store your account profile (name, email, optional WhatsApp phone
                    number) and the business workspace artifacts you or your team create,
                    upload, or connect (SOPs, CRM contacts, quotations, and audit logs).
                  </p>
                </section>
                <section className="space-y-1.5">
                  <h2 className="text-base font-semibold">2. No Cross-Tenant Training or Leakage</h2>
                  <p className="text-muted-foreground">
                    Data inside one company workspace is never shared with or visible to
                    other companies on the platform. Integration tokens and platform
                    credentials are stored server-side and never exposed in browser
                    responses.
                  </p>
                </section>
                <section className="space-y-1.5">
                  <h2 className="text-base font-semibold">3. Transactional Communications</h2>
                  <p className="text-muted-foreground">
                    We use your email and optional WhatsApp number solely for account
                    security (such as password reset codes), workspace invitations, and
                    critical billing or account status notices.
                  </p>
                </section>
              </div>
            </>
          )}

          {topic === "data-deletion" && (
            <>
              <h1 className="font-serif text-3xl font-semibold tracking-tight md:text-4xl">
                Data Deletion Instructions
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                You have full control over your company workspaces, connected channels,
                and personal account data on {brand}.
              </p>
              <div className="space-y-4 text-sm leading-relaxed text-foreground/90">
                <section className="space-y-1.5">
                  <h2 className="text-base font-semibold">1. Disconnect Channels &amp; Delete Records</h2>
                  <p className="text-muted-foreground">
                    Workspace owners can disconnect WhatsApp or Google Workspace
                    integrations and permanently delete documents, CRM contacts, or the
                    workspace itself from Workspace Settings at any time.
                  </p>
                </section>
                <section className="space-y-1.5">
                  <h2 className="text-base font-semibold">2. Full Account Removal Request</h2>
                  <p className="text-muted-foreground">
                    To request complete deletion of your user profile and associated
                    records, email{" "}
                    <a
                      href={`mailto:${supportEmail}`}
                      className="font-medium text-primary underline underline-offset-4"
                    >
                      {supportEmail}
                    </a>{" "}
                    from your registered email address with the subject{" "}
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                      Data Deletion Request
                    </code>
                    .
                  </p>
                </section>
              </div>
            </>
          )}
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
