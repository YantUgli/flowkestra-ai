import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  PauseCircle,
} from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { CrmFormFieldSpec } from "@/convex/lib/crm_form_calc.ts";
import LeadFormRenderer from "@/components/crm/lead-form-renderer.tsx";
import { computeFormSteps } from "@/views/workspace/growth/_components/form-studio-types";
import { Button } from "@/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  captureBrowserAttribution,
  fireTrackingStageEvents,
  hasActiveBrowserConversionTags,
  injectTrackingScripts,
  type UnifiedPublicTrackingConfig,
} from "@/lib/tracking-runtime.ts";
import { cn } from "@/lib/utils.ts";

type SubmitResult = {
  afterSubmitAction: "message" | "redirect" | "whatsapp";
  successMessage: string;
  redirectUrl?: string;
  waUrl?: string;
  eventId?: string;
  assignedOperatorName?: string;
  estimateText?: string;
  dealValue?: number;
  currency?: string;
};

function getOrCreateSessionToken(slug: string): string {
  const randomId = () =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  if (typeof window === "undefined") return randomId();
  try {
    const key = `omni_form_sess_${slug}`;
    const existing = window.sessionStorage.getItem(key);
    if (existing && existing.length >= 6) return existing;
    const created = randomId();
    window.sessionStorage.setItem(key, created);
    return created;
  } catch {
    return randomId();
  }
}

function getSafeHttpUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export default function PublicLeadFormPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const isEmbed = searchParams.get("embed") === "1";
  const viewParam = searchParams.get("view");
  const utmSource = searchParams.get("utm_source") ?? undefined;
  const utmMedium = searchParams.get("utm_medium") ?? undefined;
  const utmCampaign = searchParams.get("utm_campaign") ?? undefined;

  const form = useQuery(
    api.crm_intake.getPublicLeadForm,
    slug ? { slug } : "skip",
  );
  const submitLeadForm = useMutation(api.crm_intake.submitPublicLeadForm);
  const upsertFormSession = useMutation(api.crm_intake.upsertPublicFormSession);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const openTrackedRef = useRef(false);
  const sessionTokenRef = useRef<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [consentState, setConsentState] = useState({
    serviceAccepted: false,
    marketingAccepted: false,
    crossBorderAccepted: false,
  });
  const [stepProgress, setStepProgress] = useState<{ step: number; total: number }>({
    step: 1,
    total: 1,
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<SubmitResult | null>(null);

  const ensureSessionToken = useCallback(() => {
    if (!sessionTokenRef.current && slug) {
      sessionTokenRef.current = getOrCreateSessionToken(slug);
    }
    return sessionTokenRef.current;
  }, [slug]);

  const effectiveTracking: UnifiedPublicTrackingConfig | undefined = useMemo(() => {
    if (!form) return undefined;
    if (form.tracking) {
      return {
        ...form.tracking,
        ga4MeasurementId: form.pixels?.ga4MeasurementId,
      };
    }
    if (
      form.pixels?.metaPixelId ||
      form.pixels?.ga4MeasurementId ||
      form.pixels?.tiktokPixelId
    ) {
      return {
        enabled: true,
        metaPixelIds: form.pixels.metaPixelId ? [form.pixels.metaPixelId] : [],
        tiktokPixelIds: form.pixels.tiktokPixelId
          ? [form.pixels.tiktokPixelId]
          : [],
        ga4MeasurementId: form.pixels.ga4MeasurementId,
        openMetaEvents: form.pixels.metaPixelId ? ["PageView"] : [],
        convertMetaEvents: form.pixels.metaPixelId ? ["Lead"] : [],
        convertTiktokEvents: form.pixels.tiktokPixelId ? ["SubmitForm"] : [],
      };
    }
    return undefined;
  }, [form]);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    if (form?.embedAutoResize === false) return;

    const postHeight = () => {
      const height = Math.ceil(node.getBoundingClientRect().height);
      window.parent.postMessage({ type: "omni-form-resize", slug, height }, "*");
    };

    postHeight();
    const observer = new ResizeObserver(() => {
      postHeight();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [form, submitResult, isEmbed, slug]);

  // Inject scripts & record open event + initial session once form loads
  useEffect(() => {
    if (!slug || !form || form.status !== "active") return;
    if (openTrackedRef.current) return;
    openTrackedRef.current = true;

    const steps = computeFormSteps(
      form.fields as CrmFormFieldSpec[],
      form.design?.formLayout,
    );
    setStepProgress({ step: 1, total: steps.length });

    if (effectiveTracking) {
      injectTrackingScripts(effectiveTracking);
      fireTrackingStageEvents(effectiveTracking, "open", {
        slug,
        contentName: form.name,
      });
    }

    const token = ensureSessionToken();
    if (token) {
      void upsertFormSession({
        slug,
        sessionToken: token,
        stepReached: 1,
        totalSteps: steps.length,
        utmSource,
        utmMedium,
        utmCampaign,
      }).catch(() => {});
    }
  }, [
    slug,
    form,
    effectiveTracking,
    ensureSessionToken,
    upsertFormSession,
    utmSource,
    utmMedium,
    utmCampaign,
  ]);

  // Debounced partial-draft autosave so abandoned leads appear in Lead Form Tracking
  useEffect(() => {
    if (!slug || !form || form.status !== "active" || submitResult) return;
    const token = sessionTokenRef.current;
    if (!token) return;
    const hasAnyValue = Object.values(values).some((v) => String(v ?? "").trim().length > 0);
    if (!hasAnyValue && stepProgress.step <= 1) return;

    const timer = window.setTimeout(() => {
      const scalarValues: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries(values)) {
        if (typeof v === "string" && !v.startsWith("data:") && v.trim()) {
          scalarValues[k] = v.slice(0, 500);
        }
      }
      void upsertFormSession({
        slug,
        sessionToken: token,
        stepReached: stepProgress.step,
        totalSteps: stepProgress.total,
        values: scalarValues,
        utmSource,
        utmMedium,
        utmCampaign,
      }).catch(() => {});
    }, 650);

    return () => window.clearTimeout(timer);
  }, [
    slug,
    form,
    values,
    stepProgress.step,
    stepProgress.total,
    submitResult,
    upsertFormSession,
    utmSource,
    utmMedium,
    utmCampaign,
  ]);

  const handleFieldChange = (fieldId: string, nextValue: string) => {
    setValues((prev) => ({ ...prev, [fieldId]: nextValue }));
  };

  const handleStepChange = useCallback((step: number, total: number) => {
    setStepProgress({ step, total });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug || !form) return;

    setSubmitError(null);
    for (const field of form.fields) {
      const raw = (
        values[field.id] ??
        (field.defaultValue !== undefined ? String(field.defaultValue) : "")
      ).trim();
      if (!raw) continue;
      if ((field.type === "phone" || field.mapTo === "phone") && raw.replace(/\D/g, "").length < 6) {
        setSubmitError(`${field.label} must contain at least 6 digits.`);
        return;
      }
      if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
        setSubmitError(`Please enter a valid email address for ${field.label}.`);
        return;
      }
      if (field.type === "url") {
        const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
        try {
          const parsed = new URL(candidate);
          if (!parsed.hostname.includes(".")) {
            setSubmitError(`Please enter a valid website URL for ${field.label}.`);
            return;
          }
        } catch {
          setSubmitError(`Please enter a valid website URL for ${field.label}.`);
          return;
        }
      }
    }

    if (
      form.unbundledConsent?.enabled &&
      form.unbundledConsent.requireServiceConsent &&
      !consentState.serviceAccepted
    ) {
      setSubmitError(
        "Please accept the required personal data processing consent (UU PDP).",
      );
      return;
    }

    setSubmitting(true);
    try {
      const payloadValues: Record<string, string | number | boolean> = {};
      for (const field of form.fields) {
        const raw =
          values[field.id] ??
          (field.defaultValue !== undefined ? String(field.defaultValue) : "");
        if ((field.type === "number" || field.type === "slider") && raw.trim() !== "") {
          const num = Number(raw);
          payloadValues[field.id] = Number.isFinite(num) ? num : raw;
        } else {
          payloadValues[field.id] = raw;
        }
      }

      const attr = captureBrowserAttribution();
      const clientEventId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `form_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

      const token = ensureSessionToken();
      const result = await submitLeadForm({
        slug,
        values: payloadValues,
        utmSource,
        utmMedium,
        utmCampaign,
        ...(token ? { sessionToken: token } : {}),
        ...(form.unbundledConsent?.enabled ? { consentAudit: consentState } : {}),
        eventId: clientEventId,
        ...attr,
      });

      setSubmitResult(result);

      if (effectiveTracking) {
        fireTrackingStageEvents(effectiveTracking, "convert", {
          eventId: result.eventId ?? clientEventId,
          slug,
          contentName: form.name,
          value: result.dealValue,
          currency: result.currency,
          operatorName: result.assignedOperatorName,
          gtmConvertEvent: "generate_lead",
        });
      }

      if (result.afterSubmitAction === "redirect") {
        const safeUrl = getSafeHttpUrl(result.redirectUrl);
        if (safeUrl) {
          const delay = hasActiveBrowserConversionTags(effectiveTracking) ? 550 : 0;
          if (delay > 0) {
            window.setTimeout(() => {
              window.location.replace(safeUrl);
            }, delay);
          } else {
            window.location.replace(safeUrl);
          }
        }
      }
    } catch (err) {
      setSubmitError(getErrorMessage(err, "Unable to submit form. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const formOnlyEmbed =
    isEmbed &&
    (viewParam === "form" || (!viewParam && form?.embedMode === "form_only"));
  const tone = form?.design?.surfaceTone ?? "light";
  const wrapperClass = formOnlyEmbed
    ? "w-full bg-transparent p-0"
    : isEmbed
      ? "w-full bg-transparent p-2"
      : cn(
          "flex min-h-screen items-center justify-center p-4",
          tone === "dark"
            ? "bg-slate-950"
            : tone === "warm"
              ? "bg-stone-100"
              : "bg-slate-100",
        );

  const cardToneClass =
    tone === "dark"
      ? "border-slate-800 bg-slate-900 text-slate-100"
      : tone === "warm"
        ? "border-amber-200/80 bg-[#fffcf7] text-stone-900"
        : "border-slate-200 bg-white text-slate-900";

  const cardClass = isEmbed
    ? cn("w-full border-0 shadow-none", tone === "dark" ? "bg-slate-900 text-slate-100" : tone === "warm" ? "bg-[#fffcf7] text-stone-900" : "bg-white text-slate-900")
    : form?.design?.layout === "split_hero"
      ? cn("w-full max-w-2xl", cardToneClass)
      : cn("w-full max-w-lg", cardToneClass);

  const renderContent = () => {
    if (!slug || form === null) {
      return (
        <Card className={cardClass}>
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircle className="size-5" />
            </div>
            <CardTitle className="text-xl">Form not found</CardTitle>
            <CardDescription>
              This form does not exist or has been removed.
            </CardDescription>
          </CardHeader>
          {!isEmbed && (
            <CardContent className="flex justify-center">
              <Button asChild variant="outline">
                <Link to="/">Go to home</Link>
              </Button>
            </CardContent>
          )}
        </Card>
      );
    }

    if (form === undefined) {
      return (
        <Card className={cardClass}>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <Spinner className="size-6 text-primary" />
            <p className="text-sm text-muted-foreground">Loading form...</p>
          </CardContent>
        </Card>
      );
    }

    if (form.status !== "active") {
      return (
        <Card className={cardClass}>
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex size-10 items-center justify-center rounded-full bg-amber-500/10 text-amber-600">
              <PauseCircle className="size-5" />
            </div>
            <CardTitle className="text-xl">{form.title}</CardTitle>
            <CardDescription>
              This form is currently paused and not accepting submissions.
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }

    if (submitResult) {
      const safeRedirect = getSafeHttpUrl(submitResult.redirectUrl);
      return (
        <Card className={cardClass}>
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex size-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
              <CheckCircle2 className="size-5" />
            </div>
            <CardTitle className="text-xl">Request Received!</CardTitle>
            <CardDescription
              className={cn(
                "text-base",
                tone === "dark" ? "text-slate-300" : "text-slate-600",
              )}
            >
              {submitResult.successMessage}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-3">
            {submitResult.estimateText && (
              <div className="space-y-1 text-center">
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                  {form.design?.estimateLabel?.trim() || "Estimated Quote"}:{" "}
                  {submitResult.estimateText}
                </p>
                {typeof form.design?.depositPercent === "number" &&
                  form.design.depositPercent > 0 &&
                  typeof submitResult.dealValue === "number" && (
                    <p className="text-xs text-slate-600">
                      Estimated {form.design.depositPercent}% Deposit:{" "}
                      <span className="font-semibold text-slate-900">
                        {submitResult.currency ?? form.design?.currency ?? "IDR"}{" "}
                        {Math.round(
                          (submitResult.dealValue * form.design.depositPercent) / 100,
                        ).toLocaleString()}
                      </span>
                    </p>
                  )}
              </div>
            )}
            {submitResult.afterSubmitAction === "whatsapp" && submitResult.waUrl && (
              <Button
                asChild
                className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
              >
                <a
                  href={submitResult.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle className="mr-2 size-4" />
                  Open WhatsApp
                </a>
              </Button>
            )}
            {submitResult.afterSubmitAction === "redirect" && safeRedirect && (
              <Button asChild variant="outline" className="w-full">
                <a href={safeRedirect} rel="noopener noreferrer">
                  <ExternalLink className="mr-2 size-4" />
                  Continue
                </a>
              </Button>
            )}
          </CardContent>
        </Card>
      );
    }

    return (
      <LeadFormRenderer
        title={form.title}
        description={form.description}
        fields={form.fields as CrmFormFieldSpec[]}
        design={form.design}
        unbundledConsent={form.unbundledConsent}
        consentState={consentState}
        onConsentChange={setConsentState}
        submitButtonText={form.submitButtonText}
        values={values}
        onChange={handleFieldChange}
        onStepChange={handleStepChange}
        onSubmit={(e) => void handleSubmit(e)}
        submitting={submitting}
        submitError={submitError}
        className={isEmbed ? "border-0 shadow-none" : cardClass}
      />
    );
  };

  return (
    <div ref={containerRef} className={wrapperClass}>
      <div className="flex w-full flex-col items-center">
        {renderContent()}
        {form?.showWatermark !== false && form?.referralCode && (
          <div className="mt-4 flex justify-center">
            <a
              href={`/?ref=${encodeURIComponent(form.referralCode)}&clone=form:${encodeURIComponent(form.slug)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/80 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-xs backdrop-blur-sm transition-colors hover:border-primary/40 hover:text-slate-900 dark:border-white/15 dark:bg-zinc-900/80 dark:text-zinc-300 dark:hover:text-white"
            >
              <span>Built &amp; Automated with</span>
              <strong className="font-semibold text-primary">GROWTH AGENT</strong>
              <span>— Clone free</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
