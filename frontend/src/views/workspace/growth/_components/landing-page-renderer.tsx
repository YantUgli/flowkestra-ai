/* eslint-disable react-refresh/only-export-components */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  CheckCircle2,
  ChevronDown,
  FileText,
} from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import { toast } from "sonner";
import {
  ChatbotWidgetCard,
  type ChatbotMessageItem,
} from "@/components/chatbot-widget-card.tsx";
import LeadFormRenderer from "@/components/crm/lead-form-renderer.tsx";
import {
  RotatorWidgetCard,
  WhatsAppLogoSvg,
} from "@/components/rotator-widget-card.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import {
  LANDING_DEFAULT_SECTION_HEIGHT,
  LANDING_DESKTOP_WIDTH,
  sanitizeSafeHref,
  type EditableLandingPage,
  type LandingCanvasElement,
  type LandingSection,
  type LandingTextEffect,
} from "./landing-page-types.ts";

function textEffectStyle(
  effect: LandingTextEffect | undefined,
  accent: string,
): React.CSSProperties {
  if (!effect || effect === "none") return {};
  if (effect === "shadow") {
    return { textShadow: "0 4px 18px rgba(0, 0, 0, 0.48)" };
  }
  if (effect === "lift") {
    return { filter: "drop-shadow(0 10px 22px rgba(0, 0, 0, 0.42))" };
  }
  if (effect === "glow") {
    return { textShadow: `0 0 22px ${accent}cc, 0 0 8px ${accent}88` };
  }
  if (effect === "outline") {
    return { WebkitTextStroke: "1.25px rgba(255,255,255,0.65)" };
  }
  return {};
}

function InteractiveFaqBlock({
  el,
  fontScale,
  compact = false,
}: {
  el: LandingCanvasElement;
  fontScale: number;
  compact?: boolean;
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const items = el.faqItems ?? [];

  return (
    <div
      className="flex size-full flex-col gap-2 overflow-y-auto pr-1"
      style={{ fontSize: `${Math.max(11, 15 * (compact ? 1 : fontScale))}px` }}
    >
      {items.map((fq, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div
            key={`${el.id}_fq_${idx}`}
            style={{
              backgroundColor: el.backgroundColor ?? "rgba(255,255,255,0.08)",
              borderColor: el.borderColor ?? "rgba(255,255,255,0.18)",
              color: el.color ?? "#ffffff",
              borderRadius: `${Math.max(8, (el.borderRadius ?? 16) * (compact ? 1 : fontScale))}px`,
            }}
            className="border transition-colors"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenIdx(isOpen ? null : idx);
              }}
              className="flex w-full cursor-pointer items-center justify-between gap-2 text-left font-semibold"
              style={{
                padding: `${Math.max(8, 12 * (compact ? 1 : fontScale))}px ${Math.max(10, 16 * (compact ? 1 : fontScale))}px`,
              }}
            >
              <span>{fq.q}</span>
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 transition-transform",
                  isOpen && "rotate-180",
                )}
              />
            </button>
            {isOpen && (
              <div
                className="opacity-85 leading-relaxed"
                style={{
                  padding: `0 ${Math.max(10, 16 * (compact ? 1 : fontScale))}px ${Math.max(10, 14 * (compact ? 1 : fontScale))}px`,
                  fontSize: `${Math.max(10, 13.5 * (compact ? 1 : fontScale))}px`,
                }}
              >
                {fq.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function EmbeddedLiveLeadForm({
  formSlug,
  accentColor,
}: {
  formSlug: string;
  accentColor: string;
}) {
  const form = useQuery(api.crm_intake.getPublicLeadForm, { slug: formSlug });
  const submitLeadForm = useMutation(api.crm_intake.submitPublicLeadForm);
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  if (form === undefined) {
    return (
      <div className="flex size-full items-center justify-center p-4 text-xs opacity-70">
        Loading form...
      </div>
    );
  }
  if (!form || form.status !== "active") {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-1.5 p-4 text-center text-xs opacity-75">
        <FileText className="size-5 opacity-70" />
        <span>Form &ldquo;{formSlug}&rdquo; is paused or unavailable.</span>
      </div>
    );
  }
  if (doneMsg) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-2 rounded-2xl bg-white/95 p-6 text-center text-slate-900">
        <CheckCircle2 className="size-8 text-emerald-600" />
        <p className="text-sm font-semibold">{doneMsg}</p>
      </div>
    );
  }

  return (
    <div className="size-full overflow-y-auto rounded-2xl">
      <LeadFormRenderer
        title={form.title || form.name}
        description={form.description}
        fields={form.fields}
        design={{ ...form.design, accentColor: form.design?.accentColor ?? accentColor }}
        submitButtonText={form.submitButtonText}
        values={values}
        onChange={(fid, val) => setValues((prev) => ({ ...prev, [fid]: val }))}
        submitting={submitting}
        submitError={submitError}
        onSubmit={async (e) => {
          e.preventDefault();
          setSubmitting(true);
          setSubmitError(null);
          try {
            const payloadValues: Record<string, string | number | boolean> = {};
            for (const f of form.fields) {
              payloadValues[f.id] = values[f.id] ?? "";
            }
            const res = await submitLeadForm({
              slug: formSlug,
              values: payloadValues,
            });
            setDoneMsg(res.successMessage || "Thank you! We received your inquiry.");
          } catch (err) {
            setSubmitError(getErrorMessage(err, "Unable to submit form right now."));
          } finally {
            setSubmitting(false);
          }
        }}
      />
    </div>
  );
}

/**
 * Shared visual renderer for every Canva Landing Page element (text, CTA button, shape, image,
 * FAQ accordion, WhatsApp CTA, and OMNI Lead Form card) used across Studio & Live `/p/:slug`.
 */
export function renderLandingElementContent(
  el: LandingCanvasElement,
  fontScale: number,
  opts?: {
    interactive?: boolean;
    livePublic?: boolean;
    accentColor?: string;
    onJumpSection?: (anchor: string) => void;
  },
) {
  const accent = opts?.accentColor ?? "#38bdf8";

  if (el.kind === "shape") {
    if (el.shapeType === "line") {
      return (
        <div className="flex size-full items-center">
          <div
            className="w-full rounded-full"
            style={{
              height: `${Math.max(2, 4 * fontScale)}px`,
              backgroundColor: el.backgroundColor || el.borderColor || accent,
            }}
          />
        </div>
      );
    }
    return (
      <div
        className="size-full"
        style={{
          backgroundColor: el.backgroundColor ?? accent,
          borderRadius:
            el.shapeType === "circle"
              ? "9999px"
              : `${Math.max(0, (el.borderRadius ?? 20) * fontScale)}px`,
          border: el.borderColor ? `1px solid ${el.borderColor}` : undefined,
          backdropFilter: "blur(8px)",
        }}
      />
    );
  }

  if (el.kind === "image") {
    return (
      <div
        className="flex size-full items-center justify-center overflow-hidden border border-white/15 bg-white/5"
        style={{
          borderRadius: `${Math.max(4, (el.borderRadius ?? 18) * fontScale)}px`,
        }}
      >
        {el.imageUrl ? (
          <img
            src={el.imageUrl}
            alt={el.text || "Landing visual"}
            className="size-full object-cover"
            draggable={false}
          />
        ) : (
          <span
            className="text-center font-medium opacity-70"
            style={{ fontSize: `${Math.max(10, 14 * fontScale)}px` }}
          >
            Image slot — double-click or upload photo
          </span>
        )}
      </div>
    );
  }

  if (el.kind === "faq_list") {
    return <InteractiveFaqBlock el={el} fontScale={fontScale} />;
  }

  if (el.kind === "form_embed") {
    if (opts?.livePublic && el.formSlug) {
      return <EmbeddedLiveLeadForm formSlug={el.formSlug} accentColor={accent} />;
    }
    return (
      <div
        style={{
          backgroundColor: el.backgroundColor ?? "rgba(255,255,255,0.08)",
          borderColor: el.borderColor ?? "rgba(255,255,255,0.22)",
          color: el.color ?? "#ffffff",
          borderRadius: `${Math.max(10, (el.borderRadius ?? 22) * fontScale)}px`,
          padding: `${Math.max(12, 22 * fontScale)}px`,
        }}
        className="flex size-full flex-col justify-between border backdrop-blur-md"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 font-semibold"
              style={{ fontSize: `${Math.max(11, 16 * fontScale)}px` }}
            >
              <FileText className="size-4" style={{ color: accent }} />
              {el.formSlug ? `Flowkestra Form: /f/${el.formSlug}` : "Flowkestra Lead Capture Form"}
            </span>
          </div>
          <div className="space-y-2 pt-2 opacity-80">
            <div className="rounded-lg border border-current/20 bg-black/15 px-3 py-2 text-[11px]">
              Your Full Name
            </div>
            <div className="rounded-lg border border-current/20 bg-black/15 px-3 py-2 text-[11px]">
              Work Email or WhatsApp #
            </div>
            <div className="rounded-lg border border-current/20 bg-black/15 px-3 py-2 text-[11px]">
              Project Notes
            </div>
          </div>
        </div>
        <div
          style={{
            backgroundColor: accent,
            borderRadius: "9999px",
            fontSize: `${Math.max(10, 14 * fontScale)}px`,
          }}
          className="mt-3 py-2 text-center font-semibold text-white"
        >
          {el.formSlug ? "Live Form Ready" : "Select a Flowkestra Form above"}
        </div>
      </div>
    );
  }

  if (el.kind === "button" || el.kind === "whatsapp_cta") {
    const isWa = el.kind === "whatsapp_cta";
    const resolvedHref = isWa && el.whatsappSlug
      ? `/wa/${el.whatsappSlug}`
      : sanitizeSafeHref(el.href);
    const pillStyle: React.CSSProperties = {
      fontFamily: `'${el.fontFamily || "Inter"}', sans-serif`,
      fontSize: `${Math.max(10, (el.fontSize ?? 18) * fontScale)}px`,
      fontWeight: el.fontWeight ?? "700",
      fontStyle: el.fontStyle ?? "normal",
      textDecoration: el.textDecoration ?? "none",
      textTransform: el.uppercase ? "uppercase" : "none",
      letterSpacing: el.letterSpacing ? `${el.letterSpacing}em` : undefined,
      color: el.color ?? "#ffffff",
      backgroundColor: el.backgroundColor ?? (isWa ? "#16a34a" : accent),
      borderColor: el.borderColor,
      borderWidth: el.borderColor ? "1px" : undefined,
      borderStyle: el.borderColor ? "solid" : undefined,
      borderRadius: `${Math.max(4, (el.borderRadius ?? 999) * fontScale)}px`,
      boxShadow:
        el.textEffect === "lift"
          ? "0 12px 24px -6px rgba(0,0,0,0.45)"
          : el.textEffect === "glow"
            ? `0 0 24px -2px ${el.backgroundColor ?? accent}`
            : undefined,
    };

    if (opts?.interactive) {
      return (
        <a
          href={resolvedHref}
          target={resolvedHref.startsWith("http") ? "_blank" : undefined}
          rel={resolvedHref.startsWith("http") ? "noopener noreferrer" : undefined}
          onClick={(e) => {
            if (resolvedHref.startsWith("#") && opts.onJumpSection) {
              e.preventDefault();
              opts.onJumpSection(resolvedHref.slice(1));
            }
          }}
          className="flex size-full items-center justify-center gap-2 px-3 text-center leading-tight transition-transform hover:scale-[1.02]"
          style={pillStyle}
        >
          {isWa && <WhatsAppLogoSvg className="size-4 shrink-0" />}
          <span className="truncate">{el.text ?? "Get Started"}</span>
        </a>
      );
    }

    return (
      <div
        className="flex size-full items-center justify-center gap-2 px-3 text-center leading-tight"
        style={pillStyle}
      >
        {isWa && <WhatsAppLogoSvg className="size-4 shrink-0" />}
        <span className="truncate">{el.text ?? "Get Started"}</span>
      </div>
    );
  }

  return (
    <div
      className="flex size-full flex-col justify-center overflow-hidden whitespace-pre-wrap break-words"
      style={{
        fontFamily: `'${el.fontFamily || "Inter"}', sans-serif`,
        fontSize: `${Math.max(10, (el.fontSize ?? 28) * fontScale)}px`,
        fontWeight: el.fontWeight ?? "400",
        fontStyle: el.fontStyle ?? "normal",
        textDecoration: el.textDecoration ?? "none",
        textTransform: el.uppercase ? "uppercase" : "none",
        textAlign: el.textAlign ?? "left",
        lineHeight: el.lineHeight ?? 1.25,
        letterSpacing: el.letterSpacing ? `${el.letterSpacing}em` : undefined,
        color: el.color ?? "#ffffff",
        ...textEffectStyle(el.textEffect, accent),
      }}
    >
      {el.text ?? ""}
    </div>
  );
}

export function PublicFloatingChatbotOverlay({
  slug,
  preview = false,
}: {
  slug: string;
  preview?: boolean;
}) {
  const chatbot = useQuery(api.chatbots.getPublicChatbot, { slug });
  const sendPublicMessage = useAction(api.chatbots.sendPublicChatbotMessage);
  const captureLead = useMutation(api.chatbots.capturePublicChatbotLead);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatbotMessageItem[]>([]);
  const [sending, setSending] = useState(false);
  const [leadCaptured, setLeadCaptured] = useState(false);
  const [sessionToken] = useState(
    () => `lp_chat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
  );

  if (!chatbot || chatbot.status !== "active") return null;

  return (
    <div
      className={cn(
        preview ? "absolute bottom-4 z-30" : "fixed bottom-5 z-50",
        chatbot.design.position === "bottom_left"
          ? preview
            ? "left-4"
            : "left-5"
          : preview
            ? "right-4"
            : "right-5",
      )}
    >
      <ChatbotWidgetCard
        config={chatbot}
        mode="floating"
        open={open}
        onOpenChange={setOpen}
        messages={messages}
        isSending={sending}
        hasLeadCaptured={leadCaptured}
        onSendMessage={async (text) => {
          setMessages((prev) => [
            ...prev,
            { id: `u_${Date.now()}`, role: "user", content: text },
          ]);
          setSending(true);
          try {
            const res = await sendPublicMessage({ slug, sessionToken, message: text });
            setMessages((prev) => [
              ...prev,
              { id: res.messageId, role: "assistant", content: res.reply },
            ]);
          } finally {
            setSending(false);
          }
        }}
        onCaptureLead={async (lead) => {
          await captureLead({ slug, sessionToken, ...lead });
          setLeadCaptured(true);
          return true;
        }}
      />
    </div>
  );
}

export function PublicFloatingWhatsappOverlay({
  slug,
  preview = false,
  stackedAbove = false,
}: {
  slug: string;
  preview?: boolean;
  stackedAbove?: boolean;
}) {
  const rotator = useQuery(api.crm_intake.getPublicRotatorLink, { slug });
  const resolveClick = useMutation(api.crm_intake.resolveRotatorClick);
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  if (!rotator || rotator.status !== "active") return null;

  return (
    <div
      className={cn(
        preview ? "absolute z-30" : "fixed z-50",
        stackedAbove
          ? preview
            ? "bottom-20"
            : "bottom-24"
          : preview
            ? "bottom-4"
            : "bottom-5",
        rotator.widgetDesign?.position === "bottom_left"
          ? preview
            ? "left-4"
            : "left-5"
          : preview
            ? "right-4"
            : "right-5",
      )}
    >
      <RotatorWidgetCard
        design={rotator.widgetDesign}
        fallbackName={rotator.name}
        operators={rotator.operators}
        mode="floating"
        open={open}
        onOpenChange={setOpen}
        isSubmitting={submitting}
        fallbackWaUrl={fallbackUrl}
        onCtaClick={async () => {
          if (preview) {
            toast.info(
              `Preview mode: "${rotator.name}" (/wa/${slug}) is attached. Publish the page to open live WhatsApp routing.`,
            );
            return;
          }
          setSubmitting(true);
          try {
            const res = await resolveClick({ slug });
            if (res.waUrl) {
              setFallbackUrl(res.waUrl);
              window.open(res.waUrl, "_blank", "noopener,noreferrer");
            }
          } finally {
            setSubmitting(false);
          }
        }}
      />
    </div>
  );
}

/**
 * Renders an entire multi-section OMNI Landing Page cleanly across Desktop proportional mode,
 * Smart Mobile Auto-Stack mode, Drawer Preview, and live hosted `/p/:slug`.
 */
export function LandingPageRenderer({
  page,
  forceMobile = false,
  isPublic = false,
  className,
}: {
  page: Pick<
    EditableLandingPage,
    | "title"
    | "slug"
    | "showNavigation"
    | "resizeInMobile"
    | "accentColor"
    | "floatingChatbotSlug"
    | "floatingWhatsappSlug"
    | "sections"
  >;
  forceMobile?: boolean;
  isPublic?: boolean;
  className?: string;
}) {
  const scopeId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(forceMobile ? 375 : 1200);

  useEffect(() => {
    const node = rootRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    });
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  const visibleSections = useMemo(
    () => page.sections.filter((s) => !s.hidden),
    [page.sections],
  );
  const useMobileStack =
    Boolean(page.resizeInMobile) && (forceMobile || containerWidth < 680);
  const desktopScale = Math.max(0.2, containerWidth / LANDING_DESKTOP_WIDTH);

  const scrollToSection = (secKey: string) => {
    const clean = secKey.replace(/^sec-/, "").toLowerCase();
    const matched = visibleSections.find(
      (s) => s.id.toLowerCase() === clean || s.name.toLowerCase() === clean,
    );
    const targetEl = document.getElementById(
      `${scopeId}-sec-${matched?.id ?? secKey}`,
    );
    targetEl?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const renderSection = (sec: LandingSection) => {
    const bgStyle: React.CSSProperties = {
      backgroundColor: sec.backgroundColor,
      ...(sec.backgroundGradient ? { backgroundImage: sec.backgroundGradient } : {}),
    };

    if (useMobileStack) {
      const mobileElements = sec.elements
        .filter((el) => el.kind !== "shape")
        .slice()
        .sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));

      return (
        <section
          key={sec.id}
          id={`${scopeId}-sec-${sec.id}`}
          className="relative overflow-hidden px-5 py-12"
          style={bgStyle}
        >
          {sec.backgroundImageUrl && (
            <img
              src={sec.backgroundImageUrl}
              alt=""
              className="pointer-events-none absolute inset-0 size-full object-cover"
            />
          )}
          {(sec.backgroundImageUrl || (sec.overlayOpacity ?? 0) > 0) && (
            <div
              className="pointer-events-none absolute inset-0 bg-black"
              style={{ opacity: sec.overlayOpacity ?? 0.38 }}
            />
          )}
          <div className="relative z-10 mx-auto flex max-w-md flex-col gap-4">
            {mobileElements.map((el) => {
              if (el.kind === "faq_list") {
                return <InteractiveFaqBlock key={el.id} el={el} fontScale={1} compact />;
              }
              if (el.kind === "form_embed" && isPublic && el.formSlug) {
                return (
                  <EmbeddedLiveLeadForm
                    key={el.id}
                    formSlug={el.formSlug}
                    accentColor={page.accentColor}
                  />
                );
              }
              if (el.kind === "button" || el.kind === "whatsapp_cta") {
                return (
                  <div key={el.id} className="h-11 w-full">
                    {renderLandingElementContent(el, 0.9, {
                      interactive: true,
                      livePublic: isPublic,
                      accentColor: page.accentColor,
                      onJumpSection: scrollToSection,
                    })}
                  </div>
                );
              }
              if (el.kind === "image") {
                return (
                  <div key={el.id} className="aspect-video w-full">
                    {renderLandingElementContent(el, 1, {
                      interactive: false,
                      accentColor: page.accentColor,
                    })}
                  </div>
                );
              }
              const scaledMobilePx =
                el.role === "headline"
                  ? 34
                  : el.role === "subheadline"
                    ? 16
                    : el.role === "eyebrow"
                      ? 12
                      : 15;
              return (
                <div
                  key={el.id}
                  style={{
                    fontFamily: `'${el.fontFamily || "Inter"}', sans-serif`,
                    fontSize: `${scaledMobilePx}px`,
                    fontWeight: el.fontWeight ?? "400",
                    color: el.color ?? "#ffffff",
                    lineHeight: el.lineHeight ?? 1.35,
                  }}
                  className="whitespace-pre-wrap break-words"
                >
                  {el.text}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    const secHeight = (sec.heightPx ?? LANDING_DEFAULT_SECTION_HEIGHT) * desktopScale;

    return (
      <section
        key={sec.id}
        id={`${scopeId}-sec-${sec.id}`}
        className="relative w-full overflow-hidden"
        style={{ ...bgStyle, height: `${secHeight}px` }}
      >
        {sec.backgroundImageUrl && (
          <img
            src={sec.backgroundImageUrl}
            alt=""
            className="pointer-events-none absolute inset-0 size-full object-cover"
          />
        )}
        {(sec.backgroundImageUrl || (sec.overlayOpacity ?? 0) > 0) && (
          <div
            className="pointer-events-none absolute inset-0 bg-black"
            style={{ opacity: sec.overlayOpacity ?? 0.38 }}
          />
        )}
        <div className="relative z-10 size-full">
          {sec.elements.map((el) => (
            <div
              key={el.id}
              style={{
                position: "absolute",
                left: `${el.x}%`,
                top: `${el.y}%`,
                width: `${el.width}%`,
                height: `${el.height}%`,
                transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                opacity: el.opacity ?? 1,
              }}
            >
              {renderLandingElementContent(el, desktopScale, {
                interactive: true,
                livePublic: isPublic,
                accentColor: page.accentColor,
                onJumpSection: scrollToSection,
              })}
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div
      ref={rootRef}
      className={cn(
        "relative w-full min-h-full overflow-x-clip bg-[#09090b] text-white",
        className,
      )}
    >
      {page.showNavigation && (
        <header className="sticky top-0 z-30 border-b border-white/10 bg-black/75 px-4 py-2.5 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <span className="truncate text-xs font-bold tracking-tight sm:text-sm">
              {page.title}
            </span>
            <nav className="flex flex-wrap items-center gap-3">
              {visibleSections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className="cursor-pointer text-[11px] font-medium text-white/80 transition-colors hover:text-white sm:text-xs"
                >
                  {sec.name}
                </button>
              ))}
            </nav>
          </div>
        </header>
      )}

      <div>{visibleSections.map(renderSection)}</div>

      {page.floatingChatbotSlug && (
        <PublicFloatingChatbotOverlay
          slug={page.floatingChatbotSlug}
          preview={!isPublic}
        />
      )}
      {page.floatingWhatsappSlug && (
        <PublicFloatingWhatsappOverlay
          slug={page.floatingWhatsappSlug}
          preview={!isPublic}
          stackedAbove={Boolean(page.floatingChatbotSlug)}
        />
      )}
    </div>
  );
}
