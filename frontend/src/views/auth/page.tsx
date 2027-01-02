import { useContext, useEffect, useRef, useState } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Gift,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import { CompatAuthContext } from "@/compat/convex-react.tsx";
import { LiveApiError } from "@/live/client.ts";
import { startLiveSession } from "@/live/session.ts";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { PasswordInput } from "@/components/ui/password-input.tsx";
import { saveBrowserCredential } from "@/lib/credential-store.ts";
import {
  buildAuthUrl,
  COUNTRY_DIAL_CODES,
  evaluatePasswordStrength,
  normalizeWhatsappNumber,
  sanitizeAuthRedirect,
  savePendingPlanIntent,
} from "@/lib/auth-helpers.ts";
import { cn } from "@/lib/utils.ts";
import { AuthSplitShell, type AuthShellMode } from "./auth-shell.tsx";

type FieldKey = "name" | "phone" | "email" | "password" | "resetCode" | "terms";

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

function GoogleGlyph() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.62H1.29a11.99 11.99 0 0 0 0 10.76l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

export function AuthExperience({
  forcedMode,
}: {
  forcedMode?: AuthShellMode;
}) {
  const location = useLocation();
  const routeMode: AuthShellMode =
    forcedMode ??
    (location.pathname.startsWith("/signup")
      ? "signUp"
      : location.pathname.startsWith("/forgot-password")
        ? "reset"
        : "signIn");

  return <AuthExperienceForm key={routeMode} routeMode={routeMode} />;
}

function AuthExperienceForm({ routeMode }: { routeMode: AuthShellMode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, isLoading, refreshAuth } = useContext(CompatAuthContext);
  const { signIn } = useAuthActions();
  const publicCfg = useQuery(api.saas.admin.getPublicAuthConfig, {});

  const brandName = publicCfg?.brandName || "GROWTH AGENT";
  const trialDays = publicCfg?.defaultTrialDays ?? 14;
  const googleAuthEnabled = Boolean(publicCfg?.googleAuthEnabled);
  const publicSignupsPaused = publicCfg?.publicSignupsEnabled === false;

  const redirectParam = searchParams.get("redirect");
  const planParam = searchParams.get("plan");
  const intervalParam =
    searchParams.get("interval") === "yearly" ? "yearly" : "monthly";
  const urlRefParam = searchParams.get("ref");
  const emailParam = searchParams.get("email");
  const plgBannerText = readPlgContextBanner(searchParams);

  const safeRedirect = sanitizeAuthRedirect(
    redirectParam,
    routeMode === "admin" ? "/admin" : "/",
  );

  const [resetStep, setResetStep] = useState<"request" | "verify">("request");
  const [name, setName] = useState("");
  const [dialCode, setDialCode] = useState("+62");
  const [phoneInput, setPhoneInput] = useState("");
  const [email, setEmail] = useState(() => emailParam?.trim() ?? "");
  const [password, setPassword] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [referralCode, setReferralCode] = useState(() => {
    if (urlRefParam?.trim()) return urlRefParam.trim();
    if (typeof window !== "undefined") {
      return window.localStorage.getItem("omni_plg_ref") ?? "";
    }
    return "";
  });
  const [showReferralInput, setShowReferralInput] = useState(() =>
    Boolean(
      urlRefParam?.trim() ||
        (typeof window !== "undefined" &&
          window.localStorage.getItem("omni_plg_ref")),
    ),
  );
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [demoSubmitting, setDemoSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const enteringDemoRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<FieldKey, string>>
  >({});

  const formRef = useRef<HTMLFormElement>(null);

  // Persist incoming referral or plan intent immediately
  useEffect(() => {
    if (urlRefParam?.trim() && typeof window !== "undefined") {
      window.localStorage.setItem("omni_plg_ref", urlRefParam.trim());
    }
  }, [urlRefParam]);

  useEffect(() => {
    if (planParam?.trim() && planParam !== "free") {
      savePendingPlanIntent({ plan: planParam.trim(), interval: intervalParam });
    }
  }, [planParam, intervalParam]);

  // Redirect away from public auth routes once signed in (admin portal handles its own view switch)
  useEffect(() => {
    if (!isLoading && isAuthenticated && routeMode !== "admin" && !enteringDemoRef.current) {
      navigate(safeRedirect, { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate, routeMode, safeRedirect]);

  const sharedUrlParams = {
    redirect: redirectParam,
    plan: planParam,
    interval: searchParams.get("interval"),
    ref: referralCode || urlRefParam,
    email: email.trim() || undefined,
  };

  const validateSingleField = (key: FieldKey, currentValues?: {
    name?: string;
    phoneInput?: string;
    email?: string;
    password?: string;
    resetCode?: string;
    agreedTerms?: boolean;
  }): string | undefined => {
    const vName = currentValues?.name ?? name;
    const vPhone = currentValues?.phoneInput ?? phoneInput;
    const vEmail = (currentValues?.email ?? email).trim();
    const vPassword = currentValues?.password ?? password;
    const vResetCode = (currentValues?.resetCode ?? resetCode).trim();
    const vTerms = currentValues?.agreedTerms ?? agreedTerms;

    if (key === "name" && routeMode === "signUp") {
      if (!vName.trim()) return "Please enter your full name.";
    }
    if (key === "phone" && routeMode === "signUp") {
      if (vPhone.trim() && !normalizeWhatsappNumber(dialCode, vPhone)) {
        return "Enter a valid WhatsApp number (at least 7 digits).";
      }
    }
    if (key === "email") {
      if (!vEmail) return "Please enter your email address.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vEmail)) {
        return "Enter an email address in the format you@company.com.";
      }
    }
    if (key === "password") {
      if (routeMode === "reset" && resetStep === "request") return undefined;
      if (!vPassword) return "Please enter your password.";
      if (
        (routeMode === "signUp" ||
          (routeMode === "reset" && resetStep === "verify")) &&
        vPassword.length < 8
      ) {
        return "Use at least 8 characters for your password.";
      }
    }
    if (key === "resetCode" && routeMode === "reset" && resetStep === "verify") {
      if (!vResetCode) return "Enter the verification code sent to your email.";
    }
    if (key === "terms" && routeMode === "signUp") {
      if (!vTerms) {
        return "Please accept the Terms of Service and Privacy Policy to create your account.";
      }
    }
    return undefined;
  };

  const handleFieldBlur = (key: FieldKey, edited: boolean) => {
    if (!edited && !touched[key]) return;
    setTouched((prev) => ({ ...prev, [key]: true }));
    const err = validateSingleField(key);
    setFieldErrors((prev) => ({ ...prev, [key]: err }));
  };

  const clearFieldErrorOnInput = (
    key: FieldKey,
    overrides: Parameters<typeof validateSingleField>[1],
  ) => {
    if (!fieldErrors[key]) return;
    const nextErr = validateSingleField(key, overrides);
    if (!nextErr) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const focusFirstInvalidControl = (errors: Partial<Record<FieldKey, string>>) => {
    const order: Array<{ key: FieldKey; id: string }> = [
      { key: "name", id: "auth-full-name" },
      { key: "phone", id: "auth-whatsapp" },
      { key: "email", id: "auth-email" },
      { key: "resetCode", id: "auth-reset-code" },
      { key: "password", id: "auth-password" },
      { key: "terms", id: "auth-terms" },
    ];
    for (const item of order) {
      if (errors[item.key]) {
        const el = document.getElementById(item.id);
        el?.focus();
        break;
      }
    }
  };

  const handleEnterDemo = async () => {
    setFormError(null);
    setDemoSubmitting(true);
    enteringDemoRef.current = true;
    try {
      const session = await startLiveSession();
      await refreshAuth();
      window.location.assign(
        `/w/${encodeURIComponent(session.perusahaan.id)}/live/campaign`,
      );
    } catch (err) {
      enteringDemoRef.current = false;
      setFormError(
        err instanceof LiveApiError
          ? err.pesan
          : err instanceof Error
            ? err.message
            : "Tidak bisa terhubung ke server Flowkestra.",
      );
      setDemoSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setGoogleSubmitting(true);
    try {
      if (referralCode.trim() && typeof window !== "undefined") {
        window.localStorage.setItem("omni_plg_ref", referralCode.trim());
      }
      await signIn("google", { redirectTo: safeRedirect });
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Could not start Google sign-in. Please use email and password.",
      );
      setGoogleSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const activeKeys: FieldKey[] =
      routeMode === "signUp"
        ? ["name", "phone", "email", "password", "terms"]
        : routeMode === "reset"
          ? resetStep === "request"
            ? ["email"]
            : ["email", "resetCode", "password"]
          : ["email", "password"];

    const nextErrors: Partial<Record<FieldKey, string>> = {};
    const nextTouched: Partial<Record<FieldKey, boolean>> = {};
    for (const k of activeKeys) {
      nextTouched[k] = true;
      const err = validateSingleField(k);
      if (err) nextErrors[k] = err;
    }
    setTouched((prev) => ({ ...prev, ...nextTouched }));
    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      focusFirstInvalidControl(nextErrors);
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();

    if (routeMode === "reset" && resetStep === "request") {
      try {
        setSubmitting(true);
        const fd = new FormData();
        fd.set("email", trimmedEmail);
        fd.set("flow", "reset");
        await signIn("password", fd);
        setResetStep("verify");
        setPassword("");
        setResetCode("");
        toast.success("Verification code sent! Check your inbox.");
      } catch (err) {
        setFormError(
          err instanceof Error
            ? err.message
            : "Could not send password reset email.",
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (routeMode === "reset" && resetStep === "verify") {
      try {
        setSubmitting(true);
        const fd = new FormData();
        fd.set("email", trimmedEmail);
        fd.set("code", resetCode.trim());
        fd.set("newPassword", password);
        fd.set("flow", "reset-verification");
        await signIn("password", fd);
        await saveBrowserCredential(trimmedEmail, password);
        toast.success("Password updated! Taking you inside...");
        navigate(safeRedirect, { replace: true });
      } catch {
        setFormError("Invalid or expired verification code. Please try again.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    try {
      setSubmitting(true);
      if (referralCode.trim() && typeof window !== "undefined") {
        window.localStorage.setItem("omni_plg_ref", referralCode.trim());
      }

      const fd = new FormData();
      fd.set("email", trimmedEmail);
      fd.set("password", password);
      fd.set("flow", routeMode === "signUp" ? "signUp" : "signIn");

      if (routeMode === "signUp") {
        if (name.trim()) fd.set("name", name.trim());
        const normalizedPhone = normalizeWhatsappNumber(dialCode, phoneInput);
        if (normalizedPhone) fd.set("phone", normalizedPhone);
      }

      await signIn("password", fd);
      await saveBrowserCredential(
        trimmedEmail,
        password,
        name.trim() || undefined,
      );

      if (routeMode === "signUp") {
        toast.success(`Welcome to ${brandName}! Let's set up your company.`);
      }
      if (routeMode !== "admin") {
        navigate(safeRedirect, { replace: true });
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : "";
      if (
        raw.includes("InvalidAccountId") ||
        raw.includes("InvalidSecret") ||
        raw.includes("Invalid credentials")
      ) {
        setFormError(
          routeMode === "admin"
            ? "Incorrect admin email or password."
            : "Incorrect email or password. First time here? Start a free trial below.",
        );
      } else if (raw.includes("already exists")) {
        setFormError(
          "An account with this email already exists. Sign in instead or reset your password.",
        );
      } else {
        setFormError(
          routeMode === "signUp"
            ? "Could not create your account. Please verify your details and try again."
            : "Could not sign in. Please double-check your email and password.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const strength = evaluatePasswordStrength(password);
  const strengthColors = [
    "bg-muted",
    "bg-destructive",
    "bg-amber-500",
    "bg-emerald-500/80",
    "bg-emerald-500",
  ] as const;

  const topRightSwitch =
    routeMode === "admin" ? (
      <span className="text-muted-foreground">
        Not an operator?{" "}
        <Link
          to="/login"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          User sign in →
        </Link>
      </span>
    ) : routeMode === "signUp" ? (
      <span className="text-muted-foreground">
        Already have an account?{" "}
        <Link
          to={buildAuthUrl("/login", sharedUrlParams)}
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Sign in →
        </Link>
      </span>
    ) : publicSignupsPaused ? null : (
      <span className="text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link
          to={buildAuthUrl("/signup", sharedUrlParams)}
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Start free trial →
        </Link>
      </span>
    );

  return (
    <AuthSplitShell
      mode={routeMode}
      brandName={brandName}
      trialDays={trialDays}
      selectedPlan={planParam}
      selectedInterval={intervalParam}
      referralCode={referralCode.trim() || null}
      topRightSwitch={topRightSwitch}
    >
      <div className="space-y-6">
        {routeMode === "signUp" && publicSignupsPaused ? (
          <div className="space-y-5 rounded-xl border border-border bg-card p-6">
            <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Lock className="size-4" />
            </div>
            <div className="space-y-1.5">
              <h1
                id="auth-form-heading"
                className="font-serif text-xl font-semibold tracking-tight sm:text-2xl"
              >
                Signups are paused
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                New public signups are currently paused. Please contact support or use an invite link.
              </p>
              {publicCfg?.supportEmail && (
                <p className="pt-1 text-xs text-muted-foreground">
                  Support:{" "}
                  <a
                    href={`mailto:${publicCfg.supportEmail}`}
                    className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
                  >
                    {publicCfg.supportEmail}
                  </a>
                </p>
              )}
            </div>
            <Button asChild className="h-10 w-full cursor-pointer font-medium">
              <Link to={buildAuthUrl("/login", sharedUrlParams)}>
                Back to Sign In
              </Link>
            </Button>
          </div>
        ) : (
        <>
        {/* Heading */}
        <div className="space-y-1.5">
          {routeMode === "admin" && (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
              <ShieldCheck className="size-3.5" />
              Platform Super Admin
            </div>
          )}
          {routeMode === "signUp" && (
            <div className="mb-1 inline-flex items-center gap-1.5 text-xs font-medium text-primary">
              <Sparkles className="size-3.5" />
              Free {trialDays}-day trial · no credit card required
            </div>
          )}
          <h1
            id="auth-form-heading"
            className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl"
          >
            {routeMode === "admin"
              ? "Admin sign in"
              : routeMode === "signUp"
                ? `Create your ${brandName} account`
                : routeMode === "reset"
                  ? resetStep === "request"
                    ? "Reset your password"
                    : "Enter verification code"
                  : `Sign in to ${brandName}`}
          </h1>
          <p className="text-sm text-muted-foreground">
            {routeMode === "admin"
              ? `Reserved panel for ${brandName} SaaS operators.`
              : routeMode === "signUp"
                ? "Set up your owner profile first, then launch your isolated company workspace."
                : routeMode === "reset"
                  ? resetStep === "request"
                    ? "Enter your account email and we'll send a 1-hour reset code."
                    : `Enter the code sent to ${email.trim().toLowerCase()} and choose a new password.`
                  : "Manage conversations, AI specialists, and approvals in one workspace."}
          </p>
        </div>

        {(routeMode === "signUp" || routeMode === "signIn") && plgBannerText && (
          <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-foreground">
            <Sparkles className="size-3.5 shrink-0 text-primary" />
            <span className="leading-snug">{plgBannerText}</span>
          </div>
        )}

        {/* Polite screen-reader live status region */}
        <div aria-live="polite" className="sr-only">
          {formError ?? ""}
        </div>

        {/* Live Demo Entry */}
        {(routeMode === "signIn" || routeMode === "signUp") && (
          <div className="space-y-2 rounded-lg border border-primary/25 bg-primary/5 p-3.5">
            <Button
              type="button"
              disabled={demoSubmitting || submitting || googleSubmitting}
              onClick={() => void handleEnterDemo()}
              className="h-10 w-full cursor-pointer gap-2 font-medium"
            >
              {demoSubmitting && <Loader2 className="size-4 animate-spin" />}
              <span>
                {demoSubmitting
                  ? "Menyiapkan ruang demo..."
                  : "Masuk ke ruang demo"}
              </span>
              {!demoSubmitting && <ArrowRight className="size-4" />}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Membuat ruang demo baru di server. Tidak perlu akun.
            </p>
          </div>
        )}

        {/* Google Federated Login (when configured on server) */}
        {googleAuthEnabled &&
          (routeMode === "signIn" || routeMode === "signUp") && (
            <div className="space-y-4">
              <Button
                type="button"
                variant="outline"
                disabled={googleSubmitting || submitting}
                onClick={() => void handleGoogleSignIn()}
                className="h-10 w-full cursor-pointer gap-2.5 font-medium"
              >
                {googleSubmitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <GoogleGlyph />
                )}
                Continue with Google
              </Button>
              <div className="relative flex items-center py-0.5">
                <div className="grow border-t border-border" />
                <span className="mx-3 shrink text-[11px] uppercase tracking-wider text-muted-foreground">
                  or continue with email
                </span>
                <div className="grow border-t border-border" />
              </div>
            </div>
          )}

        <form
          ref={formRef}
          method="post"
          action={location.pathname}
          aria-labelledby="auth-form-heading"
          autoComplete="on"
          noValidate
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-4"
        >
          {/* Full Name (Sign Up) */}
          {routeMode === "signUp" && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-full-name">
                Full name <span aria-hidden="true" className="text-destructive">*</span>
              </Label>
              <Input
                id="auth-full-name"
                name="name"
                type="text"
                required
                maxLength={100}
                autoComplete="name"
                enterKeyHint="next"
                placeholder="Your full name"
                value={name}
                disabled={submitting}
                aria-invalid={fieldErrors.name ? "true" : "false"}
                aria-describedby={
                  fieldErrors.name ? "auth-full-name-error" : undefined
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  clearFieldErrorOnInput("name", { name: val });
                }}
                onBlur={() => handleFieldBlur("name", name.length > 0)}
                className="h-10"
              />
              {fieldErrors.name && (
                <p
                  id="auth-full-name-error"
                  className="flex items-center gap-1.5 text-xs text-destructive"
                >
                  <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                  <span>{fieldErrors.name}</span>
                </p>
              )}
            </div>
          )}

          {/* WhatsApp Number (Sign Up) */}
          {routeMode === "signUp" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="auth-whatsapp">WhatsApp number</Label>
                <span
                  id="auth-whatsapp-hint"
                  className="text-[11px] text-muted-foreground"
                >
                  For trial &amp; billing alerts
                </span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  id="auth-dial-code"
                  name="dialCode"
                  aria-label="Country dial code"
                  value={dialCode}
                  disabled={submitting}
                  onChange={(e) => setDialCode(e.target.value)}
                  className="h-10 shrink-0 cursor-pointer rounded-md border border-input bg-background px-2.5 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {COUNTRY_DIAL_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <Input
                  id="auth-whatsapp"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  enterKeyHint="next"
                  placeholder="812xxxxxxxx"
                  value={phoneInput}
                  disabled={submitting}
                  aria-invalid={fieldErrors.phone ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.phone
                      ? "auth-whatsapp-hint auth-whatsapp-error"
                      : "auth-whatsapp-hint"
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setPhoneInput(val);
                    clearFieldErrorOnInput("phone", { phoneInput: val });
                  }}
                  onBlur={() => handleFieldBlur("phone", phoneInput.length > 0)}
                  className="h-10 flex-1"
                />
              </div>
              {fieldErrors.phone && (
                <p
                  id="auth-whatsapp-error"
                  className="flex items-center gap-1.5 text-xs text-destructive"
                >
                  <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                  <span>{fieldErrors.phone}</span>
                </p>
              )}
            </div>
          )}

          {/* Email */}
          <div className="space-y-1.5">
            <Label htmlFor="auth-email">
              Email{" "}
              {routeMode === "signUp" && (
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              )}
            </Label>
            <Input
              id="auth-email"
              name="email"
              type="email"
              required
              spellCheck={false}
              autoComplete="username"
              enterKeyHint={
                routeMode === "reset" && resetStep === "request"
                  ? "done"
                  : "next"
              }
              placeholder="you@company.com"
              value={email}
              disabled={submitting}
              aria-invalid={fieldErrors.email ? "true" : "false"}
              aria-describedby={fieldErrors.email ? "auth-email-error" : undefined}
              onChange={(e) => {
                const val = e.target.value;
                setEmail(val);
                clearFieldErrorOnInput("email", { email: val });
              }}
              onBlur={() => handleFieldBlur("email", email.length > 0)}
              className="h-10"
            />
            {fieldErrors.email && (
              <p
                id="auth-email-error"
                className="flex items-center gap-1.5 text-xs text-destructive"
              >
                <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                <span>{fieldErrors.email}</span>
              </p>
            )}
          </div>

          {/* One-Time Reset Code */}
          {routeMode === "reset" && resetStep === "verify" && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-reset-code">Verification code</Label>
              <Input
                id="auth-reset-code"
                name="code"
                type="text"
                inputMode="numeric"
                required
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="one-time-code"
                enterKeyHint="next"
                placeholder="Enter code from your email"
                value={resetCode}
                disabled={submitting}
                aria-invalid={fieldErrors.resetCode ? "true" : "false"}
                aria-describedby={
                  fieldErrors.resetCode ? "auth-reset-code-error" : undefined
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setResetCode(val);
                  clearFieldErrorOnInput("resetCode", { resetCode: val });
                }}
                onBlur={() =>
                  handleFieldBlur("resetCode", resetCode.length > 0)
                }
                className="h-10 font-mono tracking-wider"
              />
              {fieldErrors.resetCode && (
                <p
                  id="auth-reset-code-error"
                  className="flex items-center gap-1.5 text-xs text-destructive"
                >
                  <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                  <span>{fieldErrors.resetCode}</span>
                </p>
              )}
            </div>
          )}

          {/* Password */}
          {!(routeMode === "reset" && resetStep === "request") && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="auth-password">
                  {routeMode === "reset" ? "New password" : "Password"}{" "}
                  {routeMode === "signUp" && (
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  )}
                </Label>
                {(routeMode === "signIn" || routeMode === "admin") && (
                  <Link
                    to={buildAuthUrl("/forgot-password", {
                      redirect:
                        routeMode === "admin" ? "/admin" : redirectParam,
                      email: email.trim() || undefined,
                    })}
                    className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>

              {(routeMode === "signUp" ||
                (routeMode === "reset" && resetStep === "verify")) && (
                <p
                  id="auth-password-rules"
                  className="text-[11px] text-muted-foreground"
                >
                  Minimum 8 characters. Use the eye icon to verify your password.
                </p>
              )}

              <PasswordInput
                id="auth-password"
                name="password"
                required
                minLength={
                  routeMode === "signUp" ||
                  (routeMode === "reset" && resetStep === "verify")
                    ? 8
                    : undefined
                }
                autoComplete={
                  routeMode === "signUp" ||
                  (routeMode === "reset" && resetStep === "verify")
                    ? "new-password"
                    : "current-password"
                }
                enterKeyHint="done"
                placeholder={
                  routeMode === "signUp" ||
                  (routeMode === "reset" && resetStep === "verify")
                    ? "Create a strong password"
                    : "••••••••••••"
                }
                value={password}
                disabled={submitting}
                aria-invalid={fieldErrors.password ? "true" : "false"}
                aria-describedby={
                  [
                    routeMode === "signUp" ||
                    (routeMode === "reset" && resetStep === "verify")
                      ? "auth-password-rules"
                      : "",
                    fieldErrors.password ? "auth-password-error" : "",
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setPassword(val);
                  clearFieldErrorOnInput("password", { password: val });
                }}
                onBlur={() => handleFieldBlur("password", password.length > 0)}
                className="h-10"
              />

              {/* Live 4-bar Password Strength Meter (Sign Up & Reset) */}
              {(routeMode === "signUp" ||
                (routeMode === "reset" && resetStep === "verify")) && (
                <div className="space-y-1 pt-0.5">
                  <div
                    aria-hidden="true"
                    className="grid grid-cols-4 gap-1.5"
                  >
                    {[1, 2, 3, 4].map((segment) => (
                      <div
                        key={segment}
                        className={cn(
                          "h-1 rounded-full transition-colors",
                          password.length > 0 && strength.score >= segment
                            ? strengthColors[strength.score]
                            : "bg-muted",
                        )}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>
                      {password.length > 0
                        ? `Strength: ${strength.label}`
                        : strength.hint}
                    </span>
                    <span className="font-mono">{password.length}/8+</span>
                  </div>
                </div>
              )}

              {fieldErrors.password && (
                <p
                  id="auth-password-error"
                  className="flex items-center gap-1.5 text-xs text-destructive"
                >
                  <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                  <span>{fieldErrors.password}</span>
                </p>
              )}
            </div>
          )}

          {/* Optional Referral Code (Sign Up) */}
          {routeMode === "signUp" && (
            <div className="space-y-1.5">
              {!showReferralInput ? (
                <button
                  type="button"
                  onClick={() => setShowReferralInput(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <Gift className="size-3.5 text-primary" />
                  Have a referral or partner code?
                  <ChevronDown className="size-3.5" />
                </button>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="auth-referral" className="text-xs">
                    Referral code{" "}
                    <span className="font-normal text-muted-foreground">
                      (optional)
                    </span>
                  </Label>
                  <Input
                    id="auth-referral"
                    name="referralCode"
                    type="text"
                    maxLength={40}
                    spellCheck={false}
                    autoCapitalize="none"
                    autoCorrect="off"
                    enterKeyHint="done"
                    placeholder="Enter invite code (if any)"
                    value={referralCode}
                    disabled={submitting}
                    onChange={(e) => setReferralCode(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              )}
            </div>
          )}

          {/* Terms & Privacy Agreement Checkbox (Sign Up) — label placed immediately after input */}
          {routeMode === "signUp" && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-start gap-2.5">
                <input
                  id="auth-terms"
                  name="terms"
                  type="checkbox"
                  required
                  checked={agreedTerms}
                  disabled={submitting}
                  aria-invalid={fieldErrors.terms ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.terms ? "auth-terms-error" : undefined
                  }
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAgreedTerms(checked);
                    clearFieldErrorOnInput("terms", { agreedTerms: checked });
                  }}
                  className="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <label
                  htmlFor="auth-terms"
                  className="cursor-pointer text-xs leading-relaxed text-muted-foreground"
                >
                  I agree to the{" "}
                  <Link
                    to="/terms"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
                  >
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link
                    to="/privacy"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
                  >
                    Privacy Policy
                  </Link>{" "}
                  of {brandName}.
                </label>
              </div>
              {fieldErrors.terms && (
                <p
                  id="auth-terms-error"
                  className="flex items-center gap-1.5 text-xs text-destructive"
                >
                  <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                  <span>{fieldErrors.terms}</span>
                </p>
              )}
            </div>
          )}

          {/* Form-level Server Error */}
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
            >
              <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Submit Button */}
          <Button
            type="submit"
            disabled={submitting}
            className="h-10 w-full cursor-pointer gap-2 font-medium"
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : null}
            <span>
              {routeMode === "admin"
                ? "Sign in to Admin Console"
                : routeMode === "signUp"
                  ? "Create account"
                  : routeMode === "reset"
                    ? resetStep === "request"
                      ? "Send verification code"
                      : "Update password & sign in"
                    : "Sign in"}
            </span>
            {!submitting && <ArrowRight className="size-4" />}
          </Button>
        </form>

        {/* Bottom Contextual Switch */}
        <div className="text-center text-xs text-muted-foreground">
          {routeMode === "admin" ? (
            <p>
              Looking for your company workspace?{" "}
              <Link
                to="/login"
                className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                Sign in as user here
              </Link>
            </p>
          ) : routeMode === "reset" ? (
            <p>
              Remembered your password?{" "}
              <Link
                to={buildAuthUrl("/login", sharedUrlParams)}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Back to sign in
              </Link>
            </p>
          ) : routeMode === "signUp" ? (
            <p>
              Already have a workspace account?{" "}
              <Link
                to={buildAuthUrl("/login", sharedUrlParams)}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Sign in
              </Link>
            </p>
          ) : publicSignupsPaused ? null : (
            <p>
              New to {brandName}?{" "}
              <Link
                to={buildAuthUrl("/signup", sharedUrlParams)}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Start your {trialDays}-day free trial
              </Link>
            </p>
          )}
        </div>
        </>
        )}
      </div>
    </AuthSplitShell>
  );
}

export default function AuthPage() {
  return <AuthExperience />;
}
