import { Component, lazy, Suspense, useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { DefaultProviders, PublicProviders } from "./components/providers/default.tsx";
import { GiaPopupProvider } from "./components/gia-guided-popup/gia-popup-context.tsx";
import { ALL_SECTIONS } from "./lib/company-nav.ts";

const Index = lazy(() => import("./views/Index.tsx"));
const AuthPage = lazy(() => import("./views/auth/page.tsx"));
const LegalPage = lazy(() => import("./views/legal/page.tsx"));
const InvitePage = lazy(() => import("./views/invite/page.tsx"));
const HandoffClaimPage = lazy(() => import("./views/handoff/page.tsx"));
const NotFound = lazy(() => import("./views/NotFound.tsx"));
const WorkspaceLayout = lazy(() => import("./views/workspace/layout.tsx"));
const BusinessOverviewPage = lazy(() => import("./views/workspace/overview/page.tsx"));
const WorkspaceHome = lazy(() => import("./views/workspace/page.tsx"));
const AgentPage = lazy(() => import("./views/workspace/agent/page.tsx"));
const RoomsPage = lazy(() => import("./views/workspace/rooms/page.tsx"));
const RoomPage = lazy(() => import("./views/workspace/rooms/room-detail/page.tsx"));
const MarketingProjectRoomPage = lazy(() => import("./views/workspace/growth/project-room-page.tsx"));
const MeetingHomePage = lazy(() => import("./views/workspace/meeting/home-page.tsx"));
const MeetingPage = lazy(() => import("./views/workspace/meeting/page.tsx"));
const BoardPresentPage = lazy(() => import("./views/workspace/present/page.tsx"));
const SupportFeedbackPage = lazy(() => import("./views/workspace/support/page.tsx"));
const CompanySectionPage = lazy(() => import("./views/workspace/company/page.tsx"));
const PersonalSettingsPage = lazy(async () => {
  const mod = await import("./views/workspace/company/_components/workspace-settings-page.tsx");
  return { default: mod.PersonalSettingsPage };
});
const PricingPage = lazy(() => import("./views/pricing/page.tsx"));
const PublicRotatorRedirectPage = lazy(() => import("./views/public/wa-rotator-page.tsx"));
const PublicLeadFormPage = lazy(() => import("./views/public/lead-form-page.tsx"));
const PublicBookingPage = lazy(() => import("./views/public/booking-page.tsx"));
const PublicChatbotWidgetPage = lazy(() => import("./views/public/chatbot-widget-page.tsx"));
const PublicLandingPage = lazy(() => import("./views/public/landing-page.tsx"));
const PublicDiagnosticPage = lazy(() => import("./views/public/diagnostic-page.tsx"));
const FacilitatorPhonePage = lazy(() => import("./views/public/facilitator-phone-page.tsx"));
const CalendarReviewPage = lazy(() => import("./views/public/calendar-review-page.tsx"));
const SaasAdminPortal = lazy(() => import("./saas/components/admin-portal.tsx"));
const LiveProfilePage = lazy(() => import("./views/live/profile-page.tsx"));
const LiveSetupPage = lazy(() => import("./views/live/setup-page.tsx"));
const LiveCampaignsPage = lazy(() => import("./views/live/campaigns-page.tsx"));
const LiveCampaignPage = lazy(() => import("./views/live/campaign-page.tsx"));
const LiveApprovalsPage = lazy(() => import("./views/live/approvals-page.tsx"));

const TRANSIENT_ERROR_RE = /timed out|timeout|network|failed to fetch|connection lost|service unavailable|\b50[234]\b/i;

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string; isTransient: boolean; autoRetrying: boolean; retryNonce: number }
> {
  state = {
    hasError: false,
    message: "",
    isTransient: false,
    autoRetrying: false,
    retryNonce: 0,
  };
  private retryTimer: number | null = null;
  private hasAutoRetried = false;

  static getDerivedStateFromError(error: unknown) {
    const raw = error instanceof Error ? error.message : "Unexpected screen error";
    return {
      hasError: true,
      message: raw,
      isTransient: TRANSIENT_ERROR_RE.test(raw),
    };
  }

  componentDidCatch(error: unknown) {
    console.error("[AppErrorBoundary]", error);
    const raw = error instanceof Error ? error.message : String(error ?? "");
    if (TRANSIENT_ERROR_RE.test(raw) && !this.hasAutoRetried) {
      this.hasAutoRetried = true;
      this.setState({ autoRetrying: true });
      this.retryTimer = window.setTimeout(() => {
        this.retryTimer = null;
        this.setState((prev) => ({
          hasError: false,
          message: "",
          isTransient: false,
          autoRetrying: false,
          retryNonce: prev.retryNonce + 1,
        }));
      }, 900);
    }
  }

  componentWillUnmount() {
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  render() {
    if (this.state.autoRetrying) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-2.5 bg-background p-6 text-foreground">
          <img src="/brand/fk-logo-symbol-multicolor.svg" alt="" className="size-9 object-contain" />
          <p className="text-xs font-medium text-muted-foreground">
            Reconnecting to Flowkestra...
          </p>
        </div>
      );
    }
    if (!this.state.hasError) {
      return <div key={this.state.retryNonce} className="contents">{this.props.children}</div>;
    }
    const friendlyMessage = this.state.isTransient
      ? "The server took a moment longer than usual to wake up. Please try again."
      : "Something interrupted this screen while loading. Reloading usually clears it right up.";
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background p-6 text-center text-foreground">
        <div className="rounded-lg border border-border bg-card px-5 py-4 max-w-sm space-y-2.5 shadow-sm">
          <p className="text-sm font-semibold">Flowkestra hit a loading snag</p>
          <p className="text-xs text-muted-foreground">{friendlyMessage}</p>
          <div className="flex items-center justify-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                this.setState((prev) => ({
                  hasError: false,
                  message: "",
                  isTransient: false,
                  autoRetrying: false,
                  retryNonce: prev.retryNonce + 1,
                }));
              }}
              className="inline-flex items-center justify-center rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground"
            >
              Reload page
            </button>
          </div>
          {this.state.message ? (
            <details className="pt-1 text-left">
              <summary className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground">
                Technical details
              </summary>
              <p className="mt-1 break-words rounded bg-muted/60 p-2 font-mono text-[10px] text-muted-foreground">
                {this.state.message}
              </p>
            </details>
          ) : null}
        </div>
      </div>
    );
  }
}

function RouteFallback() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-2.5 bg-background p-6 text-foreground">
      <img src="/brand/fk-logo-symbol-multicolor.svg" alt="" className="size-9 object-contain" />
      <p className="text-xs font-medium text-muted-foreground">Loading Flowkestra...</p>
    </div>
  );
}

function stripControlChars(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code >= 32 && code !== 127) {
      out += raw[i];
    }
  }
  return out;
}

function sanitizePlgRef(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = stripControlChars(raw).trim().slice(0, 64);
  return cleaned || null;
}

function sanitizePlgDiagnosticUrl(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = stripControlChars(raw).trim().slice(0, 500);
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.includes("://")
      ? ""
      : `https://${trimmed}`;
  if (!withProtocol) return null;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname || !parsed.hostname.includes(".")) return null;
    return parsed.toString().slice(0, 500);
  } catch {
    return null;
  }
}

function sanitizePlgClone(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = stripControlChars(raw).trim().slice(0, 120);
  const match = /^(form|booking):([a-z0-9][a-z0-9_-]{0,99})$/i.exec(trimmed);
  if (!match) return null;
  return `${match[1]!.toLowerCase()}:${match[2]}`;
}

function PlgParamCapture() {
  const { search } = useLocation();

  useEffect(() => {
    if (!search) return;
    const params = new URLSearchParams(search);
    try {
      const ref = sanitizePlgRef(params.get("ref"));
      if (ref) {
        window.localStorage.setItem("omni_plg_ref", ref);
      }
      const diagnostic = sanitizePlgDiagnosticUrl(params.get("diagnostic"));
      if (diagnostic) {
        window.localStorage.setItem("omni_plg_diagnostic", diagnostic);
      }
      const clone = sanitizePlgClone(params.get("clone"));
      if (clone) {
        window.localStorage.setItem("omni_plg_clone", clone);
      }
    } catch {
      // Ignore storage access errors in restricted browser contexts.
    }
  }, [search]);

  return null;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <PlgParamCapture />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route
              path="/facilitate/:token"
              element={
                <PublicProviders>
                  <FacilitatorPhonePage />
                </PublicProviders>
              }
            />
            <Route
              path="/review/:token"
              element={
                <PublicProviders>
                  <CalendarReviewPage />
                </PublicProviders>
              }
            />
            <Route
              path="*"
              element={
                <DefaultProviders>
                  <GiaPopupProvider>
                    <Routes>
                    <Route path="/" element={<Index />} />
                    <Route path="/login" element={<AuthPage />} />
                    <Route path="/signup" element={<AuthPage />} />
                    <Route path="/forgot-password" element={<AuthPage />} />
                    <Route path="/auth" element={<Navigate replace to="/login" />} />
                    <Route path="/dashboard" element={<Navigate replace to="/" />} />
                    <Route path="/terms" element={<LegalPage />} />
                    <Route path="/privacy" element={<LegalPage />} />
                    <Route path="/data-deletion" element={<LegalPage />} />
                    <Route path="/invite/:token" element={<InvitePage />} />
                    <Route path="/handoff/:token" element={<HandoffClaimPage />} />
                    <Route path="/pricing" element={<PricingPage />} />
                    <Route path="/diagnostic" element={<PublicDiagnosticPage />} />
                    <Route path="/wa/:slug" element={<PublicRotatorRedirectPage />} />
                    <Route path="/f/:slug" element={<PublicLeadFormPage />} />
                    <Route path="/book/:slug" element={<PublicBookingPage />} />
                    <Route path="/chat/:slug" element={<PublicChatbotWidgetPage />} />
                    <Route path="/p/:slug" element={<PublicLandingPage />} />
                    <Route path="/admin" element={<SaasAdminPortal />} />
                    <Route path="/w/:workspaceId/present/:roomId" element={<BoardPresentPage />} />
                    <Route path="/w/:workspaceId" element={<WorkspaceLayout />}>
                      <Route index element={<BusinessOverviewPage />} />
                      <Route path="live/profil" element={<LiveProfilePage />} />
                      <Route path="live/persiapan" element={<LiveSetupPage />} />
                      <Route path="live/campaign" element={<LiveCampaignsPage />} />
                      <Route path="live/campaign/:campaignId" element={<LiveCampaignPage />} />
                      <Route path="live/persetujuan" element={<LiveApprovalsPage />} />
                      <Route path="overview" element={<Navigate replace to=".." />} />
                      <Route path="rooms" element={<RoomsPage />} />
                      <Route path="rooms/:roomId" element={<RoomPage />} />
                      <Route path="marketing/projects/:roomId" element={<MarketingProjectRoomPage />} />
                      <Route path="rooms/:roomId/agents/:agentId" element={<AgentPage />} />
                      <Route path="rooms/:roomId/agents/:agentId/:section" element={<AgentPage />} />
                      <Route path="meeting" element={<MeetingHomePage />} />
                      <Route path="meeting/live" element={<MeetingPage />} />
                      <Route path="lounge" element={<Navigate replace to=".." />} />
                      <Route path="support" element={<SupportFeedbackPage />} />
                      <Route path="account" element={<PersonalSettingsPage />} />
                      <Route path="sops" element={<Navigate replace to="../knowledge?tab=rules" />} />
                      <Route path="rules" element={<Navigate replace to="../knowledge?tab=rules" />} />
                      <Route path="governance" element={<Navigate replace to="../settings?tab=audits" />} />
                      {ALL_SECTIONS.filter((s) => s.slug !== "sops" && s.slug !== "governance").map((s) => (
                        <Route key={s.slug} path={s.slug} element={<CompanySectionPage slug={s.slug} />} />
                      ))}
                      <Route path="projects" element={<Navigate replace to="../rooms" />} />
                      <Route path="vault" element={<Navigate replace to="../knowledge" />} />
                      <Route path="company" element={<Navigate replace to="../knowledge" />} />
                      <Route path="dashboard" element={<Navigate replace to=".." />} />
                      <Route path="team" element={<Navigate replace to="../settings?tab=team" />} />
                      <Route path="channels" element={<Navigate replace to="../settings?tab=channels" />} />
                      <Route path="integrations" element={<Navigate replace to="../settings?tab=integrations" />} />
                      <Route path="modules" element={<Navigate replace to="../settings?tab=modules" />} />
                      <Route path="members" element={<Navigate replace to="../settings?tab=team" />} />
                      <Route path="billing" element={<Navigate replace to="../settings?tab=billing" />} />
                      <Route path="agents" element={<WorkspaceHome />} />
                      <Route path="agents/:agentId" element={<AgentPage />} />
                      <Route path="agents/:agentId/:section" element={<AgentPage />} />
                    </Route>
                    {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                    <Route path="*" element={<NotFound />} />
                    </Routes>
                  </GiaPopupProvider>
                </DefaultProviders>
              }
            />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
