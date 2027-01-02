import {
  extractAndSanitizeLandingHtmlAndCss,
  extractInlineStyleBlocks,
  sanitizeGoogleFonts,
  sanitizeLandingCss,
  sanitizeLandingHtml,
  sanitizeSafePublicUrl,
} from "@/convex/lib/landing_html_sanitize.ts";
import type {
  HtmlDomMutation,
  HtmlSectionLayoutOp,
} from "@/convex/lib/marketing_studio_tools.ts";

export {
  extractAndSanitizeLandingHtmlAndCss,
  extractInlineStyleBlocks,
  sanitizeGoogleFonts,
  sanitizeLandingCss,
  sanitizeLandingHtml,
  sanitizeSafePublicUrl,
};

export type HtmlSectionLayoutState = {
  columns: "1" | "50-50" | "60-40" | "40-60" | "3-col";
  paddingY: "compact" | "comfortable" | "spacious";
  gap: "sm" | "md" | "lg";
  surface: "inherit" | "elevated" | "muted" | "dark" | "accent";
  radius: "sharp" | "rounded" | "soft";
};

export type HtmlSelectedElementInfo = {
  id: string;
  tag: string;
  kind: "text" | "button" | "image" | "section" | "container";
  isImageSlot: boolean;
  sectionId: string | null;
  sectionName: string;
  sectionIndex: number;
  sectionCount: number;
  sectionLayout?: HtmlSectionLayoutState;
  text: string;
  href: string;
  src: string;
  anim: string;
  styles: {
    fontFamily: string;
    fontSize: number;
    fontWeight: string;
    fontStyle: string;
    textDecoration: string;
    uppercase: boolean;
    textAlign: "left" | "center" | "right";
    color: string;
    backgroundColor: string;
    borderRadius: number;
    opacity: number;
    objectFit: string;
  };
};

export const OMNI_SCROLL_ANIMATION_OPTIONS: Array<{
  value: string;
  label: string;
}> = [
  { value: "none", label: "None" },
  { value: "fade-up", label: "Fade Up on Scroll" },
  { value: "fade-in", label: "Fade In" },
  { value: "slide-left", label: "Slide from Left" },
  { value: "slide-right", label: "Slide from Right" },
  { value: "zoom-in", label: "Zoom In" },
  { value: "stagger", label: "Stagger Children" },
];

export const OMNI_MOTION_CSS = `
*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; overflow-x: hidden; font-family: 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif; -webkit-font-smoothing: antialiased; }
img, svg { max-width: 100%; }

/* Crisp default styling for OMNI starter & inserted section snippets (overridden by any custom page CSS) */
.omni-sec { padding: 72px 24px; }
.omni-sec-dark { background: #090d16; color: #f8fafc; }
.omni-sec-light { background: #f8fafc; color: #0f172a; }
.omni-wrap { max-width: 1140px; margin: 0 auto; width: 100%; }
.omni-hero-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 40px; align-items: center; }
.omni-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; margin-top: 28px; }
.omni-pill { display: inline-flex; align-items: center; padding: 5px 12px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; background: color-mix(in srgb, var(--omni-accent, #2563eb) 20%, transparent); color: #93c5fd; margin-bottom: 14px; }
.omni-eyebrow { display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--omni-accent, #2563eb); margin-bottom: 10px; }
.omni-h1 { margin: 0 0 16px; font-size: clamp(32px, 4.4vw, 54px); font-weight: 800; line-height: 1.08; letter-spacing: -0.025em; }
.omni-h2 { margin: 0 0 14px; font-size: clamp(26px, 3vw, 38px); font-weight: 800; line-height: 1.15; letter-spacing: -0.02em; }
.omni-lead { margin: 0 0 24px; font-size: 17px; line-height: 1.65; opacity: 0.82; }
.omni-btn-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
.omni-btn { display: inline-flex; align-items: center; justify-content: center; padding: 12px 22px; border-radius: 999px; font-weight: 700; font-size: 14px; text-decoration: none; transition: transform 0.15s ease, opacity 0.15s ease; }
.omni-btn:hover { transform: translateY(-1px); opacity: 0.94; }
.omni-btn-primary { background: var(--omni-accent, #2563eb); color: #ffffff; }
.omni-btn-ghost { border: 1px solid rgba(148, 163, 184, 0.35); color: inherit; background: rgba(255, 255, 255, 0.04); }
.omni-card { border-radius: 16px; border: 1px solid rgba(148, 163, 184, 0.22); background: rgba(255, 255, 255, 0.04); padding: 22px; }
.omni-sec-light .omni-card { background: #ffffff; border-color: rgba(15, 23, 42, 0.08); box-shadow: 0 6px 20px rgba(15, 23, 42, 0.05); }
.omni-visual-card { min-height: 300px; border-radius: 20px; border: 1px dashed rgba(148, 163, 184, 0.4); background: linear-gradient(145deg, rgba(37, 99, 235, 0.18), rgba(15, 23, 42, 0.65)); display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; }
.omni-visual-label { font-size: 13px; font-weight: 600; opacity: 0.78; }
@media (max-width: 768px) {
  .omni-sec { padding: 48px 18px; }
  .omni-hero-grid, .omni-grid-3 { grid-template-columns: minmax(0, 1fr); gap: 20px; }
}

[data-omni-anim]:not([data-omni-anim="none"]) {
  opacity: 0;
  transition: opacity 0.7s cubic-bezier(0.22, 1, 0.36, 1),
              transform 0.7s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: opacity, transform;
}
[data-omni-anim="fade-up"] { transform: translate3d(0, 28px, 0); }
[data-omni-anim="fade-in"] { transform: none; }
[data-omni-anim="slide-left"] { transform: translate3d(-34px, 0, 0); }
[data-omni-anim="slide-right"] { transform: translate3d(34px, 0, 0); }
[data-omni-anim="zoom-in"] { transform: scale(0.94); }

[data-omni-anim].omni-revealed,
body.omni-edit-mode [data-omni-anim] {
  opacity: 1 !important;
  transform: none !important;
}

[data-omni-anim="stagger"] {
  opacity: 1 !important;
  transform: none !important;
}
[data-omni-anim="stagger"] > * {
  opacity: 0;
  transform: translate3d(0, 22px, 0);
  transition: opacity 0.6s cubic-bezier(0.22, 1, 0.36, 1),
              transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}
[data-omni-anim="stagger"].omni-revealed > *,
body.omni-edit-mode [data-omni-anim="stagger"] > * {
  opacity: 1 !important;
  transform: none !important;
}
[data-omni-anim="stagger"].omni-revealed > *:nth-child(1) { transition-delay: 0.04s; }
[data-omni-anim="stagger"].omni-revealed > *:nth-child(2) { transition-delay: 0.12s; }
[data-omni-anim="stagger"].omni-revealed > *:nth-child(3) { transition-delay: 0.2s; }
[data-omni-anim="stagger"].omni-revealed > *:nth-child(4) { transition-delay: 0.28s; }
[data-omni-anim="stagger"].omni-revealed > *:nth-child(5) { transition-delay: 0.36s; }

/* Native hydrated OMNI Lead Form slots ([data-omni-form]) */
.omni-embedded-form-shell {
  width: 100%;
  border-radius: 14px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(255, 255, 255, 0.96);
  color: #0f172a;
  padding: 22px;
  text-align: left;
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
}
.omni-embedded-form-title {
  margin: 0 0 4px;
  font-size: 18px;
  font-weight: 700;
  color: #0f172a;
}
.omni-embedded-form-desc {
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 1.5;
  color: #475569;
}
.omni-embedded-form-grid {
  display: grid;
  gap: 12px;
}
.omni-embedded-field label {
  display: block;
  margin-bottom: 5px;
  font-size: 12.5px;
  font-weight: 600;
  color: #1e293b;
}
.omni-embedded-field input,
.omni-embedded-field textarea,
.omni-embedded-field select {
  width: 100%;
  border-radius: 9px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #0f172a;
  padding: 10px 12px;
  font-size: 14px;
  font-family: inherit;
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.omni-embedded-field input:focus,
.omni-embedded-field textarea:focus,
.omni-embedded-field select:focus {
  border-color: var(--omni-accent, #2563eb);
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.14);
}

/* Figma/Webflow-style Section Layout Controls (Columns, Padding, Gap, Surface, Radius) */
[data-omni-pad="compact"] { padding-top: 36px !important; padding-bottom: 36px !important; }
[data-omni-pad="comfortable"] { padding-top: 68px !important; padding-bottom: 68px !important; }
[data-omni-pad="spacious"] { padding-top: 108px !important; padding-bottom: 108px !important; }

[data-omni-surface="elevated"] {
  background-color: #ffffff !important;
  color: #0f172a !important;
  box-shadow: 0 12px 36px rgba(15, 23, 42, 0.08);
}
[data-omni-surface="muted"] {
  background-color: #f4f6fa !important;
  color: #0f172a !important;
}
[data-omni-surface="dark"] {
  background-color: #090d16 !important;
  color: #f8fafc !important;
}
[data-omni-surface="accent"] {
  background: linear-gradient(135deg, color-mix(in srgb, var(--omni-accent, #2563eb) 16%, #0b1120), #0b1120) !important;
  color: #f8fafc !important;
}

[data-omni-radius="sharp"] [data-omni-card],
[data-omni-radius="sharp"] .omni-card,
[data-omni-radius="sharp"] .omni-inline-block { border-radius: 4px !important; }
[data-omni-radius="rounded"] [data-omni-card],
[data-omni-radius="rounded"] .omni-card,
[data-omni-radius="rounded"] .omni-inline-block { border-radius: 16px !important; }
[data-omni-radius="soft"] [data-omni-card],
[data-omni-radius="soft"] .omni-card,
[data-omni-radius="soft"] .omni-inline-block { border-radius: 28px !important; }

[data-omni-layout-grid="1"] {
  display: grid !important;
  align-items: start;
  width: 100%;
}
.omni-layout-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
[data-omni-cols="1"] [data-omni-layout-grid="1"],
[data-omni-layout-grid="1"][data-omni-cols="1"] { grid-template-columns: minmax(0, 1fr) !important; }
[data-omni-cols="50-50"] [data-omni-layout-grid="1"],
[data-omni-layout-grid="1"][data-omni-cols="50-50"] { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
[data-omni-cols="60-40"] [data-omni-layout-grid="1"],
[data-omni-layout-grid="1"][data-omni-cols="60-40"] { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) !important; }
[data-omni-cols="40-60"] [data-omni-layout-grid="1"],
[data-omni-layout-grid="1"][data-omni-cols="40-60"] { grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr) !important; }
[data-omni-cols="3-col"] [data-omni-layout-grid="1"],
[data-omni-layout-grid="1"][data-omni-cols="3-col"] { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }

[data-omni-gap="sm"] [data-omni-layout-grid="1"],
[data-omni-layout-grid="1"][data-omni-gap="sm"] { gap: 16px !important; }
[data-omni-gap="md"] [data-omni-layout-grid="1"],
[data-omni-layout-grid="1"][data-omni-gap="md"] { gap: 28px !important; }
[data-omni-gap="lg"] [data-omni-layout-grid="1"],
[data-omni-layout-grid="1"][data-omni-gap="lg"] { gap: 44px !important; }

@media (max-width: 768px) {
  [data-omni-layout-grid="1"] {
    grid-template-columns: minmax(0, 1fr) !important;
  }
}

/* Clean Inline Inserted Content Blocks (Flow-Respecting, Never Floating Over Text) */
.omni-inline-block {
  margin-top: 20px;
  max-width: 100%;
}
.omni-inline-cta-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 20px;
}
.omni-inline-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 13px 24px;
  border-radius: 999px;
  font-weight: 700;
  font-size: 15px;
  text-decoration: none;
  background: var(--omni-accent, #2563eb);
  color: #ffffff;
  transition: transform 0.15s ease, opacity 0.15s ease;
}
.omni-inline-cta:hover { transform: translateY(-1px); opacity: 0.94; }
.omni-inline-cta-wa { background: #16a34a; color: #ffffff; }
.omni-inline-photo {
  margin-top: 20px;
  border-radius: 16px;
  overflow: hidden;
  border: 1px dashed rgba(148, 163, 184, 0.45);
  min-height: 220px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(148, 163, 184, 0.1);
  color: inherit;
  font-size: 13px;
  font-weight: 500;
}
.omni-inline-form-wrap {
  margin-top: 22px;
  width: 100%;
  max-width: 640px;
}
.omni-layout-col-placeholder {
  border-radius: 14px;
  border: 1px dashed rgba(148, 163, 184, 0.45);
  padding: 24px;
  background: rgba(148, 163, 184, 0.06);
}
.omni-embedded-submit {
  margin-top: 6px;
  width: 100%;
  border: 0;
  border-radius: 10px;
  background: var(--omni-accent, #2563eb);
  color: #ffffff;
  padding: 12px 18px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.omni-embedded-submit:hover { opacity: 0.94; transform: translateY(-1px); }
.omni-embedded-submit:disabled { opacity: 0.6; cursor: wait; transform: none; }
.omni-embedded-status {
  margin-top: 10px;
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.5;
}
.omni-embedded-status-ok {
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #065f46;
}
.omni-embedded-status-err {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #991b1b;
}
body.omni-edit-mode .omni-embedded-form-shell {
  pointer-events: none;
}
[data-omni-anim="stagger"].omni-revealed > *:nth-child(6) { transition-delay: 0.44s; }

@media (prefers-reduced-motion: reduce) {
  [data-omni-anim], [data-omni-anim="stagger"] > *, [data-omni-marquee], [data-omni-float] {
    opacity: 1 !important;
    transform: none !important;
    transition: none !important;
    animation: none !important;
  }
}

@keyframes omni-marquee-scroll {
  0% { transform: translate3d(0, 0, 0); }
  100% { transform: translate3d(-50%, 0, 0); }
}

[data-omni-marquee] {
  display: flex;
  width: max-content;
  align-items: center;
  gap: 3rem;
  animation: omni-marquee-scroll var(--omni-marquee-speed, 24s) linear infinite;
  will-change: transform;
}

[data-omni-marquee]:hover {
  animation-play-state: paused;
}

@keyframes omni-float-kf {
  0%, 100% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(0, -8px, 0); }
}

[data-omni-float] {
  animation: omni-float-kf 5.5s ease-in-out infinite;
}

@keyframes omni-glow-pulse-kf {
  0%, 100% { opacity: 0.48; transform: scale(1); }
  50% { opacity: 0.8; transform: scale(1.04); }
}

[data-omni-glow-pulse] {
  animation: omni-glow-pulse-kf 7s ease-in-out infinite;
}

[data-omni-card-hover] {
  transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1),
              box-shadow 0.35s cubic-bezier(0.22, 1, 0.36, 1),
              border-color 0.25s ease;
}

[data-omni-card-hover]:hover {
  transform: translate3d(0, -4px, 0);
  box-shadow: 0 20px 44px -16px rgba(15, 23, 42, 0.16);
}

[data-omni-card-hover] img {
  transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

[data-omni-card-hover]:hover img {
  transform: scale(1.05);
}

header[data-omni-sticky-morph="light"] {
  transition: background-color 0.3s ease, border-color 0.3s ease, backdrop-filter 0.3s ease;
}

header[data-omni-sticky-morph="light"].omni-scrolled {
  background-color: rgba(255, 255, 255, 0.95) !important;
  backdrop-filter: blur(12px);
  border-bottom: 1px solid #e2e8f0;
  color: #0f172a !important;
}

header[data-omni-sticky-morph="light"].omni-scrolled a {
  color: #0f172a !important;
}

header[data-omni-sticky-morph="light"].omni-scrolled [data-omni-logo-wrap="light"],
header[data-omni-sticky-morph="light"].omni-scrolled [data-omni-logo-tone="light"] {
  background-color: #09090b;
  padding: 5px 12px;
  border-radius: 8px;
  color: #f8fafc !important;
}

header[data-omni-sticky-morph="light"].omni-scrolled [data-omni-logo-wrap="light"] a,
header[data-omni-sticky-morph="light"].omni-scrolled [data-omni-logo-tone="light"] a {
  color: #f8fafc !important;
}

[data-omni-wave-bg] {
  position: relative;
  overflow: hidden;
}

[data-omni-wave-canvas] {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
}

[data-omni-faq-panel] {
  display: none;
}
.omni-faq-open [data-omni-faq-panel] {
  display: block;
}
[data-omni-faq-btn] svg,
.omni-faq-chevron {
  transition: transform 0.25s ease;
}
.omni-faq-open [data-omni-faq-btn] svg,
.omni-faq-open .omni-faq-chevron {
  transform: rotate(180deg);
}
`;

export const OMNI_MOTION_RUNTIME_JS = `
(function () {
  "use strict";
  function revealElement(el) {
    if (!el || el.classList.contains("omni-revealed")) return;
    el.classList.add("omni-revealed");
    if (el.hasAttribute("data-omni-counter")) {
      animateCounter(el);
    }
    el.querySelectorAll("[data-omni-counter]").forEach(animateCounter);
  }

  function animateCounter(el) {
    if (!el || el.dataset.omniCounted === "1") return;
    var raw = el.getAttribute("data-omni-counter");
    if (!raw) return;
    var target = parseFloat(raw);
    if (!Number.isFinite(target)) return;
    el.dataset.omniCounted = "1";
    var prefix = el.getAttribute("data-omni-prefix") || "";
    var suffix = el.getAttribute("data-omni-suffix") || "";
    var decimals = (raw.split(".")[1] || "").length;
    var duration = 1100;
    var start = performance.now();
    function tick(now) {
      var t = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - t, 3);
      var cur = target * eased;
      el.textContent = prefix + (decimals > 0 ? cur.toFixed(decimals) : Math.round(cur).toLocaleString()) + suffix;
      if (t < 1) requestAnimationFrame(tick);
      else el.textContent = prefix + (decimals > 0 ? target.toFixed(decimals) : Math.round(target).toLocaleString()) + suffix;
    }
    requestAnimationFrame(tick);
  }

  function initObservers() {
    var animNodes = Array.prototype.slice.call(document.querySelectorAll("[data-omni-anim], [data-omni-counter]"));
    if (document.body.classList.contains("omni-edit-mode")) {
      animNodes.forEach(revealElement);
      return;
    }
    if (!("IntersectionObserver" in window)) {
      animNodes.forEach(revealElement);
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          revealElement(entry.target);
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -24px 0px" });
    animNodes.forEach(function (node) {
      var rect = node.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        revealElement(node);
      } else {
        io.observe(node);
      }
    });
    setTimeout(function () {
      animNodes.forEach(function (n) {
        var r = n.getBoundingClientRect();
        if (r.top < window.innerHeight) revealElement(n);
      });
    }, 500);
  }

  function bindInteractiveWidgets() {
    document.querySelectorAll("[data-omni-faq-btn]").forEach(function (btn) {
      if (btn.dataset.omniBound === "1") return;
      btn.dataset.omniBound = "1";
      btn.addEventListener("click", function (ev) {
        if (document.body.classList.contains("omni-edit-mode")) return;
        ev.preventDefault();
        var item = btn.closest("[data-omni-accordion-item]") || btn.parentElement;
        if (!item) return;
        item.classList.toggle("omni-faq-open");
      });
    });

    document.querySelectorAll("[data-omni-billing-toggle]").forEach(function (btn) {
      if (btn.dataset.omniBound === "1") return;
      btn.dataset.omniBound = "1";
      btn.addEventListener("click", function (ev) {
        if (document.body.classList.contains("omni-edit-mode")) return;
        ev.preventDefault();
        var nextYearly = btn.getAttribute("data-billing-state") !== "yearly";
        btn.setAttribute("data-billing-state", nextYearly ? "yearly" : "monthly");
        btn.setAttribute("aria-pressed", nextYearly ? "true" : "false");
        document.querySelectorAll("[data-price-monthly][data-price-yearly]").forEach(function (pEl) {
          pEl.textContent = pEl.getAttribute(nextYearly ? "data-price-yearly" : "data-price-monthly") || pEl.textContent;
        });
      });
    });

    document.querySelectorAll('a[href^="#"]').forEach(function (link) {
      if (link.dataset.omniBound === "1") return;
      link.dataset.omniBound = "1";
      link.addEventListener("click", function (ev) {
        if (document.body.classList.contains("omni-edit-mode")) {
          ev.preventDefault();
          return;
        }
        var targetId = (link.getAttribute("href") || "").slice(1);
        if (!targetId) return;
        if (targetId === "top") {
          ev.preventDefault();
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        var target = document.getElementById(targetId) || document.querySelector('[data-omni-section="' + targetId + '"]');
        if (target) {
          ev.preventDefault();
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    });

    if (!document.body.classList.contains("omni-edit-mode")) {
      var isStudioPreview = document.body.getAttribute("data-omni-mode") === "preview";
      document.querySelectorAll('a[href]').forEach(function (link) {
        var rawHref = (link.getAttribute("href") || "").trim();
        if (!rawHref || rawHref.charAt(0) === "#") return;
        if (/^https?:\\/\\//i.test(rawHref)) {
          link.setAttribute("target", "_blank");
          link.setAttribute("rel", "noopener noreferrer");
        }
        if (isStudioPreview && link.dataset.omniPreviewLinkBound !== "1") {
          link.dataset.omniPreviewLinkBound = "1";
          link.addEventListener("click", function (ev) {
            if (document.body.classList.contains("omni-edit-mode")) return;
            var hrefNow = (link.getAttribute("href") || "").trim();
            if (!hrefNow || hrefNow.charAt(0) === "#") return;
            ev.preventDefault();
            var label = (link.textContent || link.getAttribute("aria-label") || "CTA Link")
              .replace(/\\s+/g, " ")
              .trim()
              .slice(0, 80);
            try {
              window.parent.postMessage({
                source: "omni-lp-frame",
                type: "previewLinkClick",
                href: hrefNow,
                label: label || "CTA Link"
              }, "*");
            } catch {}
          });
        }
      });
    }

    document.querySelectorAll("[data-omni-marquee]").forEach(function (track) {
      if (track.dataset.omniMarqueeDuped === "1" || document.body.classList.contains("omni-edit-mode")) return;
      if (track.children.length > 0 && track.children.length <= 16) {
        track.dataset.omniMarqueeDuped = "1";
        var clones = [];
        for (var i = 0; i < track.children.length; i++) {
          var clone = track.children[i].cloneNode(true);
          clone.setAttribute("aria-hidden", "true");
          clones.push(clone);
        }
        clones.forEach(function (c) { track.appendChild(c); });
      }
    });

    document.querySelectorAll("[data-omni-carousel]").forEach(function (wrap) {
      if (wrap.dataset.omniBound === "1") return;
      wrap.dataset.omniBound = "1";
      var track = wrap.querySelector("[data-omni-carousel-track]") || wrap;
      var prev = wrap.querySelector("[data-omni-carousel-prev]");
      var next = wrap.querySelector("[data-omni-carousel-next]");
      if (prev) {
        prev.addEventListener("click", function (ev) {
          if (document.body.classList.contains("omni-edit-mode")) return;
          ev.preventDefault();
          track.scrollBy({ left: -360, behavior: "smooth" });
        });
      }
      if (next) {
        next.addEventListener("click", function (ev) {
          if (document.body.classList.contains("omni-edit-mode")) return;
          ev.preventDefault();
          track.scrollBy({ left: 360, behavior: "smooth" });
        });
      }
    });

    if (!document.body.classList.contains("omni-edit-mode") && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.querySelectorAll("[data-omni-wave-bg]").forEach(function (host) {
        if (host.dataset.omniWaveInit === "1") return;
        host.dataset.omniWaveInit = "1";
        var cvs = document.createElement("canvas");
        cvs.setAttribute("data-omni-wave-canvas", "1");
        cvs.setAttribute("aria-hidden", "true");
        host.insertBefore(cvs, host.firstChild);
        var ctx = cvs.getContext("2d");
        if (!ctx) return;
        var cs = getComputedStyle(host);
        var colA = cs.getPropertyValue("--omni-wave-a").trim() || "rgba(6, 145, 180, 0.24)";
        var colB = cs.getPropertyValue("--omni-wave-b").trim() || "rgba(232, 121, 29, 0.16)";
        var phase = 0;
        function drawWave() {
          var w = host.clientWidth || 1280;
          var h = host.clientHeight || 720;
          if (cvs.width !== w || cvs.height !== h) {
            cvs.width = w;
            cvs.height = h;
          }
          ctx.clearRect(0, 0, w, h);
          phase += 0.012;
          for (var band = 0; band < 3; band++) {
            ctx.beginPath();
            var baseY = h * (0.58 + band * 0.11);
            ctx.moveTo(0, h);
            for (var x = 0; x <= w; x += 24) {
              var y =
                baseY +
                Math.sin(x * 0.004 + phase + band * 1.2) * (34 + band * 12) +
                Math.cos(x * 0.0022 - phase * 0.8) * 18;
              ctx.lineTo(x, y);
            }
            ctx.lineTo(w, h);
            ctx.closePath();
            ctx.fillStyle = band === 1 ? colB : colA;
            ctx.globalAlpha = band === 2 ? 0.38 : 0.6;
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          requestAnimationFrame(drawWave);
        }
        requestAnimationFrame(drawWave);
      });
    }
  }

  function reportParentScroll() {
    if (!window.parent || window.parent === window) return;
    try {
      window.parent.postMessage({
        source: "omni-lp-frame",
        type: "scroll",
        scrollX: window.scrollX || window.pageXOffset || 0,
        scrollY: window.scrollY || window.pageYOffset || 0
      }, "*");
    } catch {}
  }

  function buildRegionSelector(el, secEl) {
    if (!el || !el.tagName) return "";
    var tag = el.tagName.toLowerCase();
    var idAttr = el.getAttribute("id");
    var core = idAttr ? "#" + idAttr : tag;
    if (!idAttr && el.classList && el.classList.length > 0) {
      var clsList = [];
      for (var i = 0; i < el.classList.length && clsList.length < 2; i++) {
        var c = el.classList[i];
        if (c && c.indexOf("omni-revealed") !== 0 && c.indexOf("omni-scrolled") !== 0 && c.indexOf("omni-faq-") !== 0) {
          clsList.push(c);
        }
      }
      if (clsList.length > 0) core += "." + clsList.join(".");
    }
    if (secEl && secEl !== el) {
      var sAttr = secEl.getAttribute("data-omni-section");
      var sId = secEl.getAttribute("id");
      if (sAttr) return '[data-omni-section="' + sAttr.replace(/"/g, "") + '"] ' + core;
      if (sId && !idAttr) return "#" + sId + " " + core;
    }
    return core;
  }

  function handleInspectRegion(msg) {
    var rect = msg && msg.rect;
    if (!rect || !window.parent || window.parent === window) return;
    var left = Number(rect.left) || 0;
    var top = Number(rect.top) || 0;
    var right = Number(rect.right) || 0;
    var bottom = Number(rect.bottom) || 0;
    function overlaps(r) {
      return r.width > 0 && r.height > 0 && r.left < right && r.right > left && r.top < bottom && r.bottom > top;
    }
    var sections = Array.prototype.slice.call(
      document.querySelectorAll("[data-omni-section], [data-omni-id], main > section, header, footer")
    );
    var bestSec = null;
    var bestArea = 0;
    sections.forEach(function (sec) {
      var r = sec.getBoundingClientRect();
      var ix = Math.max(0, Math.min(r.right, right) - Math.max(r.left, left));
      var iy = Math.max(0, Math.min(r.bottom, bottom) - Math.max(r.top, top));
      var area = ix * iy;
      if (area > bestArea) {
        bestArea = area;
        bestSec = sec;
      }
    });
    var sectionId = bestSec
      ? bestSec.getAttribute("data-omni-section") || bestSec.getAttribute("data-omni-id") || bestSec.getAttribute("id") || bestSec.tagName.toLowerCase()
      : "";
    var sectionName = bestSec
      ? bestSec.getAttribute("data-omni-name") || sectionId
      : "";

    var matched = [];
    var seenTexts = {};
    var candidates = document.querySelectorAll(
      "h1, h2, h3, h4, p, a, button, img, [data-omni-img-slot], [data-omni-card], .omni-card, [data-omni-badge], [data-omni-price], [data-omni-counter]"
    );
    for (var i = 0; i < candidates.length && matched.length < 8; i++) {
      var el = candidates[i];
      var r = el.getBoundingClientRect();
      if (!overlaps(r)) continue;
      var secParent = el.closest("[data-omni-section], [data-omni-id], section, header, footer") || bestSec;
      var tag = el.tagName.toLowerCase();
      var txt = tag === "img"
        ? (el.getAttribute("alt") || "Image")
        : (el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 140);
      if (!txt && !el.hasAttribute("data-omni-img-slot")) continue;
      var key = tag + "|" + txt;
      if (seenTexts[key]) continue;
      seenTexts[key] = true;
      matched.push({
        selector: buildRegionSelector(el, secParent),
        tag: tag,
        text: txt || "[Visual Card / Image Slot]"
      });
    }
    try {
      window.parent.postMessage({
        source: "omni-lp-frame",
        type: "regionInfo",
        requestId: msg.requestId,
        sectionId: sectionId,
        sectionName: sectionName,
        elements: matched
      }, "*");
    } catch {}
  }

  function handleScrollEffects() {
    var scrollY = window.scrollY || window.pageYOffset || 0;
    reportParentScroll();
    document.querySelectorAll("header").forEach(function (hdr) {
      if (scrollY > 24) hdr.classList.add("omni-scrolled");
      else hdr.classList.remove("omni-scrolled");
    });
    if (document.body.classList.contains("omni-edit-mode")) return;
    document.querySelectorAll("[data-omni-parallax]").forEach(function (el) {
      var speed = parseFloat(el.getAttribute("data-omni-parallax") || "0.15");
      if (!Number.isFinite(speed)) return;
      var rect = el.getBoundingClientRect();
      var offset = (rect.top - window.innerHeight * 0.5) * speed * -0.25;
      el.style.transform = "translate3d(0, " + offset.toFixed(1) + "px, 0)";
    });
  }

  function reportSectionOutline() {
    if (!window.parent || window.parent === window) return;
    try {
      var nodes = Array.prototype.slice.call(
        document.querySelectorAll("header, [data-omni-section], main > section, footer")
      );
      var seen = [];
      var sections = [];
      for (var i = 0; i < nodes.length && sections.length < 14; i++) {
        var n = nodes[i];
        if (seen.indexOf(n) !== -1) continue;
        seen.push(n);
        var sid = n.getAttribute("data-omni-section") || n.getAttribute("id") || (n.tagName.toLowerCase() + "-" + (i + 1));
        var sname = n.getAttribute("data-omni-name") || "";
        var h = n.querySelector("h1, h2, h3");
        var hText = h ? (h.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 72) : "";
        var label = [sname || sid, hText].filter(Boolean).join(": ");
        sections.push({
          sectionId: String(sid).slice(0, 48),
          label: String(label || sid).slice(0, 100),
        });
      }
      window.parent.postMessage({
        source: "omni-lp-frame",
        type: "outline",
        sections: sections
      }, "*");
    } catch {}
  }

  function normalizeSectionSearch(raw) {
    return String(raw || "")
      .toLowerCase()
      .replace(/^page section:\\s*/i, "")
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9\\s-]+/g, " ")
      .replace(/\\s+/g, " ")
      .trim();
  }

  function handleScrollToTarget(msg) {
    var targetEl = null;
    var rawWantedId = typeof msg.sectionId === "string" ? msg.sectionId.trim() : "";
    var wantedId = rawWantedId.replace(/^lp-sec-/i, "").toLowerCase();
    var wantedLabel = normalizeSectionSearch(msg.label);

    var sectionNodes = Array.prototype.slice.call(
      document.querySelectorAll("header, [data-omni-section], main > section, section, footer")
    );
    var availableSections = sectionNodes
      .map(function (el) {
        var sid = el.getAttribute("data-omni-section") || el.id || "";
        var sname = el.getAttribute("data-omni-name") || "";
        var heading = el.querySelector("h1, h2, h3");
        var hText = heading ? (heading.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 48) : "";
        return (sname || hText || sid).trim() + (sid ? " (lp-sec-" + sid + ")" : "");
      })
      .filter(Boolean)
      .slice(0, 12);

    if (wantedId) {
      targetEl =
        document.querySelector('[data-omni-section="' + wantedId.replace(/"/g, "") + '"]') ||
        document.getElementById(wantedId) ||
        sectionNodes.find(function (el) {
          return (
            (el.getAttribute("data-omni-section") || "").toLowerCase() === wantedId ||
            (el.id || "").toLowerCase() === wantedId
          );
        }) ||
        null;
    }

    if (!targetEl && wantedLabel) {
      // Pass 1: exact normalized match on data-omni-name or data-omni-section
      for (var i = 0; i < sectionNodes.length; i++) {
        var el = sectionNodes[i];
        var nId = normalizeSectionSearch(el.getAttribute("data-omni-section") || el.id || "");
        var nName = normalizeSectionSearch(el.getAttribute("data-omni-name") || "");
        if ((nName && nName === wantedLabel) || (nId && nId === wantedLabel)) {
          targetEl = el;
          break;
        }
      }
      // Pass 2: substring / heading / word-overlap match on sections
      if (!targetEl) {
        var wantedWords = wantedLabel.split(" ").filter(function (w) { return w.length >= 3; });
        var bestScore = 0;
        for (var j = 0; j < sectionNodes.length; j++) {
          var sec = sectionNodes[j];
          var sId = normalizeSectionSearch(sec.getAttribute("data-omni-section") || sec.id || "");
          var sName = normalizeSectionSearch(sec.getAttribute("data-omni-name") || "");
          var headingEl = sec.querySelector("h1, h2, h3");
          var sHeading = normalizeSectionSearch(headingEl ? headingEl.textContent : "");
          var haystack = (sName + " " + sId + " " + sHeading).trim();
          if (!haystack) continue;
          if (haystack.indexOf(wantedLabel) !== -1 || (sName && wantedLabel.indexOf(sName) !== -1)) {
            targetEl = sec;
            break;
          }
          if (wantedWords.length > 0) {
            var hits = 0;
            for (var wIdx = 0; wIdx < wantedWords.length; wIdx++) {
              if (haystack.indexOf(wantedWords[wIdx]) !== -1) hits += 1;
            }
            var ratio = hits / wantedWords.length;
            if (ratio >= 0.6 && hits > bestScore) {
              bestScore = hits;
              targetEl = sec;
            }
          }
        }
      }
      // Pass 3: fallback to specific headings/buttons/links
      if (!targetEl) {
        var innerNodes = document.querySelectorAll("h1, h2, h3, a, button");
        for (var k = 0; k < innerNodes.length; k++) {
          var node = innerNodes[k];
          var txt = normalizeSectionSearch(node.textContent || "");
          if (txt && (txt.indexOf(wantedLabel) !== -1 || wantedLabel.indexOf(txt.slice(0, 36)) !== -1)) {
            targetEl = node.closest("header, [data-omni-section], main > section, section, footer") || node;
            break;
          }
        }
      }
    }

    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "instant", block: "center" });
    } else if (!wantedId && !wantedLabel) {
      var dir = String(msg.direction || "down").toLowerCase();
      if (dir === "top") window.scrollTo({ top: 0, behavior: "smooth" });
      else if (dir === "bottom") window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
      else if (dir === "up") window.scrollBy({ top: -480, behavior: "smooth" });
      else window.scrollBy({ top: 480, behavior: "smooth" });
    }

    setTimeout(function () {
      reportParentScroll();
      var rect = null;
      var telemetry = null;
      if (targetEl) {
        var r = targetEl.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          rect = {
            left: Math.round(r.left),
            top: Math.round(r.top),
            width: Math.round(Math.min(window.innerWidth, r.width)),
            height: Math.round(Math.min(window.innerHeight * 0.65, r.height)),
          };
        }
        var secStyle = window.getComputedStyle(targetEl);
        var gridCandidate =
          targetEl.querySelector("[data-omni-layout-grid='1']") ||
          (secStyle.display === "grid" ? targetEl : targetEl.querySelector(".omni-wrap, [class*='grid']"));
        var gridStyle = gridCandidate ? window.getComputedStyle(gridCandidate) : null;
        var colTemplate = gridStyle && gridStyle.display === "grid" ? gridStyle.gridTemplateColumns : "";
        telemetry = {
          sectionId: targetEl.getAttribute("data-omni-section") || targetEl.id || "",
          sectionName: targetEl.getAttribute("data-omni-name") || "",
          viewportWidth: Math.round(window.innerWidth),
          computedColumns: colTemplate || "stack",
          paddingTop: secStyle.paddingTop,
          paddingBottom: secStyle.paddingBottom,
        };
      }
      try {
        window.parent.postMessage({
          source: "omni-lp-frame",
          type: "targetRect",
          requestId: msg.requestId,
          found: Boolean(targetEl),
          rect: rect,
          telemetry: telemetry,
          availableSections: availableSections
        }, "*");
      } catch {}
    }, 180);
  }

  window.__omniReplayMotion = function () {
    document.querySelectorAll("[data-omni-anim]").forEach(function (n) {
      n.classList.remove("omni-revealed");
    });
    document.querySelectorAll("[data-omni-counter]").forEach(function (n) {
      delete n.dataset.omniCounted;
    });
    requestAnimationFrame(function () {
      initObservers();
    });
  };

  function normalizeOmniFormSlug(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\\/\\/[^/]+/i, "")
      .replace(/^\\/?f\\//, "")
      .replace(/[?#].*$/, "")
      .replace(/[^a-z0-9-]/g, "");
  }

  function requestEmbeddedForms() {
    var slots = Array.prototype.slice.call(document.querySelectorAll("[data-omni-form]"));
    if (!slots.length) return;
    var slugs = [];
    slots.forEach(function (slot) {
      var slug = normalizeOmniFormSlug(slot.getAttribute("data-omni-form"));
      if (slug && slugs.indexOf(slug) === -1) slugs.push(slug);
    });
    if (!slugs.length) return;
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({
          source: "omni-lp-frame",
          type: "requestFormSpecs",
          slugs: slugs
        }, "*");
      } catch {}
    }
  }

  function renderEmbeddedFormInSlot(slot, spec) {
    slot.querySelectorAll('[data-omni-ephemeral="1"]').forEach(function (n) {
      n.remove();
    });
    var children = Array.prototype.slice.call(slot.children);
    children.forEach(function (ch) {
      if (ch.getAttribute("data-omni-ephemeral") === "1") return;
      if (spec && spec.found && spec.status === "active") {
        ch.setAttribute("data-omni-hidden-fallback", "1");
        ch.style.display = "none";
      } else if (ch.getAttribute("data-omni-hidden-fallback") === "1") {
        ch.style.display = "";
        ch.removeAttribute("data-omni-hidden-fallback");
      }
    });

    var shell = document.createElement("div");
    shell.className = "omni-embedded-form-shell";
    shell.setAttribute("data-omni-ephemeral", "1");
    shell.setAttribute("data-omni-noedit", "1");
    if (spec && spec.accentColor && /^#[0-9a-f]{6}$/i.test(spec.accentColor)) {
      shell.style.setProperty("--omni-accent", spec.accentColor);
    }

    if (!spec || !spec.found || spec.status !== "active") {
      var notice = document.createElement("div");
      notice.className = "omni-embedded-status omni-embedded-status-err";
      notice.textContent = spec && spec.found
        ? 'Form "' + spec.title + '" is currently paused.'
        : 'Flowkestra Form "' + (slot.getAttribute("data-omni-form") || "") + '" was not found.';
      shell.appendChild(notice);
      slot.appendChild(shell);
      return;
    }

    if (spec.title) {
      var h = document.createElement("h3");
      h.className = "omni-embedded-form-title";
      h.textContent = spec.title;
      shell.appendChild(h);
    }
    if (spec.description) {
      var p = document.createElement("p");
      p.className = "omni-embedded-form-desc";
      p.textContent = spec.description;
      shell.appendChild(p);
    }

    var formEl = document.createElement("form");
    formEl.className = "omni-embedded-form-grid";
    formEl.setAttribute("data-omni-embedded-slug", spec.slug);

    var fields = Array.isArray(spec.fields) && spec.fields.length
      ? spec.fields
      : [
          { key: "name", label: "Full Name", type: "text", required: true, placeholder: "Your name" },
          { key: "email", label: "Work Email", type: "email", required: true, placeholder: "you@company.com" },
          { key: "phone", label: "WhatsApp / Phone", type: "phone", required: false, placeholder: "+62..." }
        ];

    fields.forEach(function (field, idx) {
      var wrap = document.createElement("div");
      wrap.className = "omni-embedded-field";
      var fid = "omni_f_" + spec.slug + "_" + idx;
      var lbl = document.createElement("label");
      lbl.setAttribute("for", fid);
      lbl.textContent = (field.label || field.key) + (field.required ? " *" : "");
      wrap.appendChild(lbl);

      var input;
      if (field.type === "textarea") {
        input = document.createElement("textarea");
        input.rows = 3;
      } else if (field.type === "select" && Array.isArray(field.options) && field.options.length) {
        input = document.createElement("select");
        var opt0 = document.createElement("option");
        opt0.value = "";
        opt0.textContent = field.placeholder || "Select an option...";
        input.appendChild(opt0);
        field.options.forEach(function (opt) {
          var o = document.createElement("option");
          o.value = String(opt);
          o.textContent = String(opt);
          input.appendChild(o);
        });
      } else {
        input = document.createElement("input");
        input.type = field.type === "email" ? "email" : field.type === "number" ? "number" : field.type === "phone" ? "tel" : "text";
      }
      input.id = fid;
      input.name = field.key;
      if (field.placeholder && input.tagName !== "SELECT") {
        input.placeholder = field.placeholder;
      }
      if (field.required) input.required = true;
      wrap.appendChild(input);
      formEl.appendChild(wrap);
    });

    var btn = document.createElement("button");
    btn.type = "submit";
    btn.className = "omni-embedded-submit";
    btn.textContent = spec.submitButtonText || "Submit";
    formEl.appendChild(btn);

    var statusBox = document.createElement("div");
    statusBox.style.display = "none";
    formEl.appendChild(statusBox);

    formEl.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (document.body.classList.contains("omni-edit-mode")) return;
      var values = {};
      var fd = new FormData(formEl);
      fd.forEach(function (val, key) {
        values[key] = String(val || "").trim();
      });
      btn.disabled = true;
      btn.textContent = "Submitting...";
      statusBox.style.display = "none";
      if (window.parent && window.parent !== window) {
        try {
          window.parent.postMessage({
            source: "omni-lp-frame",
            type: "submitForm",
            slug: spec.slug,
            values: values
          }, "*");
        } catch {}
      }
    });

    shell.appendChild(formEl);
    slot.appendChild(shell);
  }

  function handleFormSpecsMessage(msg) {
    var map = {};
    (Array.isArray(msg.forms) ? msg.forms : []).forEach(function (f) {
      if (f && f.slug) map[normalizeOmniFormSlug(f.slug)] = f;
    });
    document.querySelectorAll("[data-omni-form]").forEach(function (slot) {
      var slug = normalizeOmniFormSlug(slot.getAttribute("data-omni-form"));
      if (!slug) return;
      renderEmbeddedFormInSlot(slot, map[slug] || { slug: slug, found: false });
    });
  }

  function handleFormSubmitResult(msg) {
    var slug = normalizeOmniFormSlug(msg.slug);
    document.querySelectorAll('form[data-omni-embedded-slug="' + slug + '"]').forEach(function (formEl) {
      var btn = formEl.querySelector("button[type=submit]");
      var statusBox = formEl.lastElementChild;
      if (btn) {
        btn.disabled = false;
        btn.textContent = msg.submitButtonText || "Submit";
      }
      if (statusBox) {
        statusBox.style.display = "block";
        statusBox.className = "omni-embedded-status " + (msg.ok ? "omni-embedded-status-ok" : "omni-embedded-status-err");
        statusBox.textContent = msg.message || (msg.ok ? "Thank you! Your inquiry has been received." : "Could not submit form. Please try again.");
      }
      if (msg.ok) {
        formEl.reset();
        if (msg.redirectUrl && /^https?:\\/\\//i.test(msg.redirectUrl)) {
          window.open(msg.redirectUrl, "_blank", "noopener,noreferrer");
        }
      }
    });
  }

  function reportViewportMetrics() {
    if (!window.parent || window.parent === window) return;
    try {
      var vw = Math.round(window.innerWidth || document.documentElement.clientWidth || 0);
      var sw = Math.round(document.documentElement.scrollWidth || vw);
      var overflowPx = Math.max(0, sw - vw);
      var overflowSample = [];
      var overflowCount = 0;
      if (overflowPx > 1) {
        var nodes = document.body ? document.body.querySelectorAll("*") : [];
        for (var i = 0; i < nodes.length; i += 1) {
          var el = nodes[i];
          if (!(el instanceof HTMLElement)) continue;
          var rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          if (rect.right > vw + 1) {
            overflowCount += 1;
            if (overflowSample.length < 5) {
              var tag = el.tagName.toLowerCase();
              var ident = el.id ? "#" + el.id : (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\\s+/)[0] : "");
              overflowSample.push(tag + ident + " (+" + Math.round(rect.right - vw) + "px)");
            }
          }
        }
      }
      var brokenImagesSample = [];
      var brokenImagesCount = 0;
      var imgs = document.querySelectorAll("img");
      for (var j = 0; j < imgs.length; j += 1) {
        var img = imgs[j];
        if (img.complete && img.naturalWidth === 0) {
          brokenImagesCount += 1;
          if (brokenImagesSample.length < 5) {
            var srcLabel = (img.getAttribute("alt") || img.getAttribute("src") || "image").slice(0, 60);
            brokenImagesSample.push(srcLabel);
          }
        }
      }
      window.parent.postMessage({
        source: "omni-lp-frame",
        type: "viewportMetrics",
        viewportWidth: vw,
        scrollWidth: sw,
        overflowPx: overflowPx,
        overflowCount: overflowCount,
        overflowSample: overflowSample,
        brokenImagesCount: brokenImagesCount,
        brokenImagesSample: brokenImagesSample
      }, "*");
    } catch {}
  }

  initObservers();
  bindInteractiveWidgets();
  requestEmbeddedForms();
  requestAnimationFrame(reportParentScroll);
  requestAnimationFrame(reportSectionOutline);
  setTimeout(reportViewportMetrics, 450);
  window.addEventListener("load", function () { setTimeout(reportViewportMetrics, 250); }, { once: true });
  window.addEventListener("resize", function () { setTimeout(reportViewportMetrics, 120); }, { passive: true });
  window.addEventListener("scroll", handleScrollEffects, { passive: true });
  window.addEventListener("message", function (ev) {
    var data = ev.data;
    if (!data || data.target !== "omni-lp-frame") return;
    if (data.cmd === "inspectRegion") handleInspectRegion(data);
    else if (data.cmd === "scrollToTarget") handleScrollToTarget(data);
    else if (data.cmd === "requestOutline") reportSectionOutline();
    else if (data.cmd === "requestViewportMetrics") reportViewportMetrics();
    else if (data.cmd === "hydrateForms") {
      handleFormSpecsMessage(data);
      setTimeout(reportViewportMetrics, 250);
    }
    else if (data.cmd === "formSubmitResult") handleFormSubmitResult(data);
  });
})();
`;

export const OMNI_VISUAL_EDITOR_CSS = `
body.omni-edit-mode {
  cursor: default;
}
body.omni-edit-mode [data-omni-editable]:hover {
  outline: 1.5px dashed #2563eb !important;
  outline-offset: 2px;
}
body.omni-edit-mode [data-omni-selected="1"] {
  outline: 2px solid #2563eb !important;
  outline-offset: 2px;
}
body.omni-edit-mode [data-omni-section-selected="1"] {
  outline: 2px dashed rgba(37, 99, 235, 0.7) !important;
  outline-offset: -3px;
}
body.omni-edit-mode [data-omni-editing="1"] {
  outline: 2px solid #2563eb !important;
  background: rgba(37, 99, 235, 0.08);
  cursor: text !important;
}
`;

export const OMNI_VISUAL_EDITOR_RUNTIME_JS = `
(function () {
  "use strict";
  document.body.classList.add("omni-edit-mode");

  var root = document.getElementById("omni-page-root");
  var idCounter = 1;
  var selectedId = null;
  var editingEl = null;

  function ensureStamps() {
    if (!root) return;
    root.querySelectorAll("header, main > section, section, footer").forEach(function (sec) {
      if (!sec.getAttribute("data-omni-id")) {
        sec.setAttribute("data-omni-id", sec.getAttribute("data-omni-section") || "sec_" + (idCounter++));
      }
      sec.setAttribute("data-omni-editable", "1");
    });
    root.querySelectorAll("h1,h2,h3,h4,h5,h6,p,a,button,img,span[data-omni-badge],li,[data-omni-card],[data-omni-img-slot]").forEach(function (el) {
      if (el.closest("[data-omni-noedit]")) return;
      if (!el.getAttribute("data-omni-id")) {
        el.setAttribute("data-omni-id", "el_" + (idCounter++));
      }
      el.setAttribute("data-omni-editable", "1");
    });
  }

  function rgbToHex(rgb) {
    if (!rgb || rgb === "transparent" || rgb === "rgba(0, 0, 0, 0)") return "";
    if (rgb.charAt(0) === "#") return rgb;
    var m = rgb.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/i);
    if (!m) return "#0f172a";
    var hex = "#" + [m[1], m[2], m[3]].map(function (x) {
      var h = parseInt(x, 10).toString(16);
      return h.length === 1 ? "0" + h : h;
    }).join("");
    return hex;
  }

  function getSectionsList() {
    if (!root) return [];
    return Array.prototype.slice.call(root.querySelectorAll("header, main > section, footer")).filter(function (s, idx, arr) {
      return arr.indexOf(s) === idx;
    });
  }

  function classifyElement(el) {
    var tag = el.tagName.toLowerCase();
    if (tag === "img" || el.hasAttribute("data-omni-img-slot")) return "image";
    if (tag === "a" || tag === "button") return "button";
    if (tag === "section" || tag === "header" || tag === "footer") return "section";
    if (/^h[1-6]$|^p$|^span$|^li$/.test(tag)) return "text";
    return "container";
  }

  function postSelection(el) {
    if (!el) {
      window.parent.postMessage({ source: "omni-lp-editor", type: "select", payload: null }, "*");
      return;
    }
    var sections = getSectionsList();
    var secEl = el.closest("header, main > section, section, footer");
    var secIdx = secEl ? sections.indexOf(secEl) : -1;
    var cs = window.getComputedStyle(el);
    var firstFont = (cs.fontFamily || "Inter").split(",")[0].replace(/['"]/g, "").trim();
    var payload = {
      id: el.getAttribute("data-omni-id") || "",
      tag: el.tagName.toLowerCase(),
      kind: classifyElement(el),
      isImageSlot: el.tagName.toLowerCase() === "img" || el.hasAttribute("data-omni-img-slot"),
      sectionId: secEl ? secEl.getAttribute("data-omni-id") : null,
      sectionName: secEl ? (secEl.getAttribute("data-omni-name") || secEl.getAttribute("data-omni-section") || secEl.tagName.toLowerCase()) : "Page",
      sectionIndex: secIdx,
      sectionCount: sections.length,
      sectionLayout: secEl ? {
        columns: secEl.getAttribute("data-omni-cols") || "1",
        paddingY: secEl.getAttribute("data-omni-pad") || "comfortable",
        gap: secEl.getAttribute("data-omni-gap") || "md",
        surface: secEl.getAttribute("data-omni-surface") || "inherit",
        radius: secEl.getAttribute("data-omni-radius") || "rounded"
      } : undefined,
      text: (el.innerText || "").trim().slice(0, 200),
      href: el.getAttribute("href") || "",
      src: el.tagName.toLowerCase() === "img" ? (el.getAttribute("src") || "") : "",
      anim: el.getAttribute("data-omni-anim") || (secEl ? (secEl.getAttribute("data-omni-anim") || "none") : "none"),
      styles: {
        fontFamily: firstFont,
        fontSize: Math.round(parseFloat(cs.fontSize) || 16),
        fontWeight: cs.fontWeight || "400",
        fontStyle: cs.fontStyle || "normal",
        textDecoration: (cs.textDecorationLine || cs.textDecoration || "none").indexOf("underline") !== -1 ? "underline" : "none",
        uppercase: cs.textTransform === "uppercase",
        textAlign: cs.textAlign === "center" ? "center" : cs.textAlign === "right" ? "right" : "left",
        color: rgbToHex(cs.color) || "#ffffff",
        backgroundColor: rgbToHex(cs.backgroundColor) || "",
        borderRadius: Math.round(parseFloat(cs.borderRadius) || 0),
        opacity: parseFloat(cs.opacity) || 1,
        objectFit: cs.objectFit || "cover"
      }
    };
    window.parent.postMessage({ source: "omni-lp-editor", type: "select", payload: payload }, "*");
  }

  function clearSelectionVisuals() {
    if (!root) return;
    root.querySelectorAll('[data-omni-selected="1"]').forEach(function (n) { n.removeAttribute("data-omni-selected"); });
    root.querySelectorAll('[data-omni-section-selected="1"]').forEach(function (n) { n.removeAttribute("data-omni-section-selected"); });
  }

  function selectByElement(el) {
    clearSelectionVisuals();
    selectedId = el ? el.getAttribute("data-omni-id") : null;
    if (el) {
      el.setAttribute("data-omni-selected", "1");
      var secEl = el.closest("header, main > section, section, footer");
      if (secEl && secEl !== el) secEl.setAttribute("data-omni-section-selected", "1");
    }
    postSelection(el);
  }

  function serializeCleanHtml(recordUndo) {
    if (!root) return;
    var clone = root.cloneNode(true);
    clone.querySelectorAll('[data-omni-ephemeral="1"]').forEach(function (ep) {
      ep.remove();
    });
    clone.querySelectorAll('[data-omni-hidden-fallback="1"]').forEach(function (fb) {
      fb.style.display = "";
      fb.removeAttribute("data-omni-hidden-fallback");
    });
    clone.querySelectorAll("*").forEach(function (node) {
      node.removeAttribute("data-omni-selected");
      node.removeAttribute("data-omni-section-selected");
      node.removeAttribute("data-omni-editing");
      node.removeAttribute("data-omni-editable");
      node.removeAttribute("contenteditable");
      node.classList.remove("omni-revealed", "omni-scrolled");
      delete node.dataset.omniBound;
      delete node.dataset.omniCounted;
    });
    window.parent.postMessage({
      source: "omni-lp-editor",
      type: "htmlChange",
      html: clone.innerHTML,
      recordUndo: Boolean(recordUndo)
    }, "*");
  }

  function findById(id) {
    if (!root || !id) return null;
    return root.querySelector('[data-omni-id="' + CSS.escape(id) + '"]');
  }

  ensureStamps();

  document.addEventListener("click", function (ev) {
    var target = ev.target && ev.target.closest ? ev.target.closest("[data-omni-editable]") : null;
    if (target && target.tagName && target.tagName.toLowerCase() === "a") {
      ev.preventDefault();
    }
    if (editingEl && editingEl !== target) {
      editingEl.blur();
    }
    if (target) {
      ev.stopPropagation();
      selectByElement(target);
    } else {
      selectByElement(null);
    }
  }, true);

  document.addEventListener("dblclick", function (ev) {
    var target = ev.target && ev.target.closest ? ev.target.closest("[data-omni-editable]") : null;
    if (!target) return;
    var kind = classifyElement(target);
    if (kind !== "text" && kind !== "button") return;
    ev.preventDefault();
    ev.stopPropagation();
    editingEl = target;
    target.setAttribute("contenteditable", "true");
    target.setAttribute("data-omni-editing", "1");
    target.focus();
  }, true);

  document.addEventListener("blur", function (ev) {
    var target = ev.target;
    if (!editingEl || target !== editingEl) return;
    target.removeAttribute("contenteditable");
    target.removeAttribute("data-omni-editing");
    editingEl = null;
    serializeCleanHtml(true);
    postSelection(target);
  }, true);

  document.addEventListener("keydown", function (ev) {
    if (!editingEl) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      editingEl.blur();
    }
  });

  window.addEventListener("message", function (ev) {
    var data = ev.data;
    if (!data || data.target !== "omni-lp-editor") return;
    var el = findById(data.elementId || selectedId);
    if (data.cmd === "deselect") {
      selectByElement(null);
      return;
    }
    if (data.cmd === "replayAnimations") {
      if (window.__omniReplayMotion) window.__omniReplayMotion();
      return;
    }
    if (data.cmd === "appendSection" && typeof data.html === "string" && root) {
      var container = root.querySelector("main") || root;
      var wrap = document.createElement("div");
      wrap.innerHTML = data.html;
      var newSec = wrap.firstElementChild;
      if (newSec) {
        container.appendChild(newSec);
        ensureStamps();
        serializeCleanHtml(true);
        selectByElement(newSec);
        newSec.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    if (data.cmd === "insertInlineBlock" && typeof data.html === "string" && root) {
      var targetSec = el ? (el.closest("header, main > section, section, footer") || null) : null;
      if (!targetSec) {
        var secs = getSectionsList();
        targetSec = secs.find(function (s) { return s.tagName.toLowerCase() === "section"; }) || secs[0] || null;
      }
      var holder = document.createElement("div");
      holder.innerHTML = data.html;
      var newBlock = holder.firstElementChild;
      if (!newBlock) return;
      if (targetSec) {
        var innerTarget = targetSec.querySelector("[data-omni-layout-grid='1']") || targetSec.querySelector(".omni-wrap") || targetSec;
        innerTarget.appendChild(newBlock);
      } else {
        var fallbackMain = root.querySelector("main") || root;
        var autoSec = document.createElement("section");
        autoSec.className = "omni-sec";
        autoSec.setAttribute("data-omni-section", "inline-" + Date.now().toString(36));
        autoSec.setAttribute("data-omni-name", "Content");
        autoSec.style.padding = "56px 24px";
        var wrapDiv = document.createElement("div");
        wrapDiv.className = "omni-wrap";
        wrapDiv.style.maxWidth = "1120px";
        wrapDiv.style.margin = "0 auto";
        wrapDiv.appendChild(newBlock);
        autoSec.appendChild(wrapDiv);
        fallbackMain.appendChild(autoSec);
      }
      ensureStamps();
      var focusNode = newBlock.matches && newBlock.matches("[data-omni-editable]")
        ? newBlock
        : (newBlock.querySelector("[data-omni-editable]") || newBlock);
      if (!focusNode.getAttribute("data-omni-id")) {
        focusNode.setAttribute("data-omni-id", "el_" + (idCounter++));
        focusNode.setAttribute("data-omni-editable", "1");
      }
      serializeCleanHtml(true);
      selectByElement(focusNode);
      if (newBlock.querySelector && (newBlock.matches("[data-omni-form]") || newBlock.querySelector("[data-omni-form]"))) {
        window.parent.postMessage({ source: "omni-lp-frame", type: "requestFormSpecs" }, "*");
      }
      if (focusNode.scrollIntoView) focusNode.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (data.cmd === "replaceSectionHtml" && typeof data.sectionId === "string" && typeof data.html === "string" && root) {
      var oldSec = root.querySelector('[data-omni-section="' + CSS.escape(data.sectionId) + '"]') || findById(data.sectionId);
      var temp = document.createElement("div");
      temp.innerHTML = data.html;
      var rep = temp.firstElementChild;
      if (oldSec && rep && oldSec.parentNode) {
        oldSec.parentNode.replaceChild(rep, oldSec);
        ensureStamps();
        serializeCleanHtml(true);
        selectByElement(rep);
      }
      return;
    }
    var findSectionTarget = function () {
      if (data.sectionId) {
        var secs = getSectionsList();
        for (var si = 0; si < secs.length; si++) {
          var cand = secs[si];
          if (
            cand.getAttribute("data-omni-section") === data.sectionId ||
            cand.getAttribute("id") === data.sectionId
          ) {
            return cand;
          }
        }
      }
      if (typeof data.sectionIndex === "number") {
        var allSecs = getSectionsList();
        if (allSecs[data.sectionIndex]) return allSecs[data.sectionIndex];
      }
      return el ? el.closest("header, main > section, section, footer") : null;
    };
    if (data.cmd === "selectSectionById") {
      var pickSec = findSectionTarget();
      if (pickSec) {
        try { pickSec.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
        selectByElement(pickSec);
      }
      return;
    }
    if (data.cmd === "moveSection") {
      var secToMove = findSectionTarget();
      if (secToMove && secToMove.parentNode) {
        if (data.direction === -1 && secToMove.previousElementSibling) {
          secToMove.parentNode.insertBefore(secToMove, secToMove.previousElementSibling);
        } else if (data.direction === 1 && secToMove.nextElementSibling) {
          secToMove.parentNode.insertBefore(secToMove.nextElementSibling, secToMove);
        }
        serializeCleanHtml(true);
        selectByElement(secToMove);
      }
      return;
    }
    if (data.cmd === "duplicateSection") {
      var secToDup = findSectionTarget();
      if (secToDup && secToDup.parentNode) {
        var dup = secToDup.cloneNode(true);
        dup.removeAttribute("data-omni-id");
        dup.querySelectorAll("[data-omni-id]").forEach(function (c) { c.removeAttribute("data-omni-id"); });
        secToDup.parentNode.insertBefore(dup, secToDup.nextSibling);
        ensureStamps();
        serializeCleanHtml(true);
        selectByElement(dup);
      }
      return;
    }
    if (data.cmd === "deleteSection") {
      var secToDel = findSectionTarget();
      if (secToDel && secToDel.parentNode && getSectionsList().length > 1) {
        secToDel.parentNode.removeChild(secToDel);
        serializeCleanHtml(true);
        selectByElement(null);
      }
      return;
    }
    if (!el) return;

    if (data.cmd === "updateStyle" && data.patch) {
      Object.keys(data.patch).forEach(function (k) {
        var val = data.patch[k];
        if (val === undefined || val === null) return;
        if (k === "fontFamily") el.style.fontFamily = '"' + val + '", sans-serif';
        else if (k === "fontSize") el.style.fontSize = val + "px";
        else if (k === "borderRadius") el.style.borderRadius = val + "px";
        else if (k === "textTransform") el.style.textTransform = val;
        else el.style[k] = String(val);
      });
      serializeCleanHtml(true);
      postSelection(el);
    } else if (data.cmd === "updateAttr" && data.name) {
      if (data.name === "src" && el.tagName.toLowerCase() !== "img") {
        el.style.backgroundImage = "url('" + String(data.value).replace(/'/g, "") + "')";
        el.style.backgroundSize = "cover";
        el.style.backgroundPosition = "center";
        el.setAttribute("data-omni-has-photo", "1");
      } else if (data.value === "" || data.value === null) {
        el.removeAttribute(data.name);
      } else {
        el.setAttribute(data.name, String(data.value));
      }
      serializeCleanHtml(true);
      postSelection(el);
    } else if (data.cmd === "setSectionLayout" && data.layout) {
      var laySec = el.closest("header, main > section, section, footer") || el;
      var lay = data.layout;
      if (lay.columns) {
        laySec.setAttribute("data-omni-cols", String(lay.columns));
        var gridHost = laySec.querySelector("[data-omni-layout-grid='1']") || laySec.querySelector(".omni-wrap") || laySec.firstElementChild;
        if (!gridHost || gridHost.tagName.toLowerCase() !== "div") {
          var createdGrid = document.createElement("div");
          createdGrid.className = "omni-wrap";
          while (laySec.firstChild) createdGrid.appendChild(laySec.firstChild);
          laySec.appendChild(createdGrid);
          gridHost = createdGrid;
        }
        gridHost.setAttribute("data-omni-layout-grid", "1");
        gridHost.setAttribute("data-omni-cols", String(lay.columns));
        var targetCount = lay.columns === "3-col" ? 3 : lay.columns === "1" ? 1 : 2;
        if (targetCount === 2 && gridHost.children.length > 2) {
          var kids = Array.prototype.slice.call(gridHost.children);
          var isAsymmetric = lay.columns === "60-40" || lay.columns === "40-60";
          var splitIdx = 0;
          var headTags = { H1: 1, H2: 1, H3: 1, H4: 1, P: 1, SPAN: 1, SMALL: 1, HEADER: 1 };
          while (splitIdx < kids.length - 1 && headTags[kids[splitIdx].tagName]) {
            splitIdx += 1;
          }
          if (splitIdx === 0 && (isAsymmetric || kids.length >= 3)) {
            var firstCls = (kids[0].className || "").toLowerCase();
            var secondTag = kids[1].tagName;
            var allRestCards = kids.slice(1).every(function (k) {
              return k.tagName === "ARTICLE" || k.tagName === secondTag;
            });
            if (
              isAsymmetric ||
              /intro|head|copy|lead|title|header/.test(firstCls) ||
              (kids[0].tagName !== "ARTICLE" && allRestCards)
            ) {
              splitIdx = 1;
            }
          }
          if (splitIdx > 0 && splitIdx < kids.length) {
            var colA = document.createElement("div");
            colA.className = "omni-layout-col";
            colA.setAttribute("data-omni-col", "1");
            var colB = document.createElement("div");
            colB.className = "omni-layout-col";
            colB.setAttribute("data-omni-col", "2");
            for (var cIdx = 0; cIdx < kids.length; cIdx++) {
              if (cIdx < splitIdx) colA.appendChild(kids[cIdx]);
              else colB.appendChild(kids[cIdx]);
            }
            gridHost.appendChild(colA);
            gridHost.appendChild(colB);
            ensureStamps();
          }
        }
        if (targetCount > 1 && gridHost.children.length < targetCount) {
          if (gridHost.children.length === 1 && gridHost.firstElementChild && gridHost.firstElementChild.tagName.toLowerCase() !== "div") {
            var col1 = document.createElement("div");
            col1.appendChild(gridHost.firstElementChild);
            gridHost.appendChild(col1);
          }
          while (gridHost.children.length < targetCount) {
            var extraCol = document.createElement("div");
            extraCol.className = "omni-layout-col-placeholder";
            extraCol.innerHTML = "<h3>Column " + (gridHost.children.length + 1) + "</h3><p>Double-click to edit or insert an image, form, or CTA here.</p>";
            gridHost.appendChild(extraCol);
          }
          ensureStamps();
        }
      }
      if (lay.paddingY) laySec.setAttribute("data-omni-pad", String(lay.paddingY));
      if (lay.gap) {
        laySec.setAttribute("data-omni-gap", String(lay.gap));
        var gh = laySec.querySelector("[data-omni-layout-grid='1']");
        if (gh) gh.setAttribute("data-omni-gap", String(lay.gap));
      }
      if (lay.surface) {
        if (lay.surface === "inherit") laySec.removeAttribute("data-omni-surface");
        else laySec.setAttribute("data-omni-surface", String(lay.surface));
      }
      if (lay.radius) laySec.setAttribute("data-omni-radius", String(lay.radius));
      serializeCleanHtml(true);
      postSelection(el);
    } else if (data.cmd === "setSectionBg") {
      var secTarget = el.closest("header, main > section, section, footer") || el;
      if (data.backgroundColor) {
        secTarget.style.backgroundColor = String(data.backgroundColor);
      }
      if (data.backgroundImageUrl) {
        secTarget.style.backgroundImage = "linear-gradient(rgba(10,15,28," + (data.overlayOpacity ?? 0.45) + "), rgba(10,15,28," + (data.overlayOpacity ?? 0.45) + ")), url('" + String(data.backgroundImageUrl).replace(/'/g, "") + "')";
        secTarget.style.backgroundSize = "cover";
        secTarget.style.backgroundPosition = "center";
      } else if (data.clearImage) {
        secTarget.style.backgroundImage = "";
      }
      serializeCleanHtml(true);
      postSelection(el);
    } else if (data.cmd === "deleteElement") {
      if (el.parentNode && el.tagName.toLowerCase() !== "section" && el.tagName.toLowerCase() !== "header" && el.tagName.toLowerCase() !== "footer") {
        el.parentNode.removeChild(el);
        serializeCleanHtml(true);
        selectByElement(null);
      }
    }
  });

  function notifyHeight() {
    var h = Math.max(
      document.documentElement ? document.documentElement.scrollHeight : 0,
      document.body ? document.body.scrollHeight : 0,
      720
    );
    window.parent.postMessage({ source: "omni-lp-editor", type: "resize", height: h }, "*");
  }

  if (typeof ResizeObserver !== "undefined" && document.body) {
    new ResizeObserver(notifyHeight).observe(document.body);
  }
  window.addEventListener("load", notifyHeight);
  setTimeout(notifyHeight, 120);
  setTimeout(notifyHeight, 600);
})();
`;

export function buildGoogleFontsLinkTag(fonts?: string[]): string {
  const clean = sanitizeGoogleFonts(fonts ?? []);
  if (clean.length === 0) return "";
  const families = clean
    .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700;800`)
    .join("&");
  return `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${families}&display=swap" />`;
}

export function buildLandingIframeSrcDoc(opts: {
  title: string;
  htmlContent: string;
  cssContent?: string;
  googleFonts?: string[];
  mode: "preview" | "edit" | "public";
  accentColor?: string;
}): string {
  const { html: safeHtml, css: safeCss } = extractAndSanitizeLandingHtmlAndCss(
    opts.htmlContent,
    opts.cssContent,
  );
  const fontsTag = buildGoogleFontsLinkTag(opts.googleFonts);
  const accent = /^#[0-9a-fA-F]{6}$/.test(opts.accentColor ?? "")
    ? opts.accentColor!
    : "#2563eb";
  const editModeScript =
    opts.mode === "edit" ? `<script>${OMNI_VISUAL_EDITOR_RUNTIME_JS}</script>` : "";
  const editModeCss = opts.mode === "edit" ? OMNI_VISUAL_EDITOR_CSS : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${opts.title.replace(/[<>&"]/g, "")}</title>
${fontsTag}
<style>
:root { --omni-accent: ${accent}; }
${OMNI_MOTION_CSS}
${safeCss}
${editModeCss}
</style>
</head>
<body data-omni-mode="${opts.mode}" class="${opts.mode === "edit" ? "omni-edit-mode" : ""}">
<div id="omni-page-root">${safeHtml}</div>
<script>${OMNI_MOTION_RUNTIME_JS}</script>
${editModeScript}
</body>
</html>`;
}

export function exportHtmlLandingPageStandalone(opts: {
  title: string;
  seoTitle?: string;
  seoDescription?: string;
  ogImageUrl?: string | null;
  faviconUrl?: string | null;
  htmlContent: string;
  cssContent?: string;
  googleFonts?: string[];
  accentColor?: string;
}): string {
  const { html: safeHtml, css: safeCss } = extractAndSanitizeLandingHtmlAndCss(
    opts.htmlContent,
    opts.cssContent,
  );
  const fontsTag = buildGoogleFontsLinkTag(opts.googleFonts);
  const accent = /^#[0-9a-fA-F]{6}$/.test(opts.accentColor ?? "")
    ? opts.accentColor!
    : "#2563eb";
  const resolvedTitle = (opts.seoTitle?.trim() || opts.title).replace(/[<>&"]/g, "");
  const safeDesc = opts.seoDescription?.trim().replace(/"/g, "&quot;") || "";
  const safeOgImg = opts.ogImageUrl ? sanitizeSafePublicUrl(opts.ogImageUrl) : undefined;
  const safeFavicon = opts.faviconUrl ? sanitizeSafePublicUrl(opts.faviconUrl) : undefined;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${resolvedTitle}</title>
${safeDesc ? `<meta name="description" content="${safeDesc}" />` : ""}
<meta property="og:title" content="${resolvedTitle}" />
${safeDesc ? `<meta property="og:description" content="${safeDesc}" />` : ""}
${safeOgImg ? `<meta property="og:image" content="${safeOgImg.replace(/"/g, "&quot;")}" />` : ""}
${safeFavicon ? `<link rel="icon" href="${safeFavicon.replace(/"/g, "&quot;")}" />` : ""}
${fontsTag}
<style>
:root { --omni-accent: ${accent}; }
${OMNI_MOTION_CSS}
${safeCss}
</style>
</head>
<body>
<div id="omni-page-root">${safeHtml}</div>
<script>${OMNI_MOTION_RUNTIME_JS}</script>
</body>
</html>`;
}

export const HTML_SECTION_SNIPPETS: Array<{
  id: string;
  label: string;
  html: string;
}> = [
  {
    id: "hero",
    label: "Hero Banner",
    html: `<section data-omni-section="hero-new" data-omni-name="Hero" class="omni-sec omni-sec-dark" data-omni-anim="fade-up">
  <div class="omni-wrap omni-hero-grid">
    <div>
      <span class="omni-pill" data-omni-badge="1">NEW RELEASE</span>
      <h1 class="omni-h1">Turn Visitors Into Booked Clients Automatically</h1>
      <p class="omni-lead">Launch a continuous high-converting web experience crafted by AI, connected directly to your CRM and WhatsApp pipeline.</p>
      <div class="omni-btn-row">
        <a href="#contact" class="omni-btn omni-btn-primary">Get Started Free</a>
        <a href="#features" class="omni-btn omni-btn-ghost">See How It Works</a>
      </div>
    </div>
    <div class="omni-visual-card" data-omni-img-slot="1" data-omni-parallax="0.12">
      <div class="omni-visual-inner">
        <span class="omni-visual-label">Click to Upload or Generate Artwork</span>
      </div>
    </div>
  </div>
</section>`,
  },
  {
    id: "features",
    label: "Bento Features",
    html: `<section id="features" data-omni-section="features-new" data-omni-name="Features" class="omni-sec omni-sec-light" data-omni-anim="fade-up">
  <div class="omni-wrap">
    <span class="omni-eyebrow">WHY TEAMS SWITCH</span>
    <h2 class="omni-h2">Everything Needed to Convert Cold Traffic</h2>
    <div class="omni-grid-3" data-omni-anim="stagger">
      <div class="omni-card" data-omni-card="1">
        <h3>Instant Speed</h3>
        <p>Sub-second loads with smooth scroll transitions across desktop and mobile.</p>
      </div>
      <div class="omni-card" data-omni-card="1">
        <h3>Native CRM Sync</h3>
        <p>Every form submission and WhatsApp inquiry flows directly to your sales team.</p>
      </div>
      <div class="omni-card" data-omni-card="1">
        <h3>AI Follow-Up</h3>
        <p>Automated nurturing and booking links turn curious clicks into qualified calls.</p>
      </div>
    </div>
  </div>
</section>`,
  },
  {
    id: "proof",
    label: "Stats & Proof",
    html: `<section data-omni-section="proof-new" data-omni-name="Social Proof" class="omni-sec omni-sec-dark" data-omni-anim="fade-up">
  <div class="omni-wrap">
    <div class="omni-stats-row" data-omni-anim="stagger">
      <div class="omni-stat">
        <div class="omni-stat-num" data-omni-counter="340" data-omni-suffix="%">340%</div>
        <div class="omni-stat-lbl">Higher Conversion Rate</div>
      </div>
      <div class="omni-stat">
        <div class="omni-stat-num" data-omni-counter="2400" data-omni-suffix="+">2,400+</div>
        <div class="omni-stat-lbl">Active Workspaces</div>
      </div>
      <div class="omni-stat">
        <div class="omni-stat-num" data-omni-counter="99" data-omni-suffix="%">99%</div>
        <div class="omni-stat-lbl">Mobile Speed Score</div>
      </div>
    </div>
  </div>
</section>`,
  },
  {
    id: "faq",
    label: "FAQ Accordion",
    html: `<section id="faq" data-omni-section="faq-new" data-omni-name="FAQ" class="omni-sec omni-sec-light" data-omni-anim="fade-up">
  <div class="omni-wrap omni-narrow">
    <h2 class="omni-h2">Frequently Asked Questions</h2>
    <div class="omni-faq-list" data-omni-accordion="1">
      <div class="omni-faq-item omni-faq-open" data-omni-accordion-item="1">
        <button type="button" class="omni-faq-btn" data-omni-faq-btn="1">How quickly can we launch our page?</button>
        <div class="omni-faq-panel" data-omni-faq-panel="1"><p>Publish live to a custom share link in under 5 minutes with full CRM and WhatsApp routing already wired up.</p></div>
      </div>
      <div class="omni-faq-item" data-omni-accordion-item="1">
        <button type="button" class="omni-faq-btn" data-omni-faq-btn="1">Can I edit copy, photos, and animations later?</button>
        <div class="omni-faq-panel" data-omni-faq-panel="1"><p>Yes — double-click any text, swap any visual with AI artwork or uploads, and reorder sections visually anytime.</p></div>
      </div>
    </div>
  </div>
</section>`,
  },
  {
    id: "cta",
    label: "Final CTA Banner",
    html: `<section id="contact" data-omni-section="cta-new" data-omni-name="CTA" class="omni-sec omni-sec-gradient" data-omni-anim="zoom-in">
  <div class="omni-wrap omni-center">
    <h2 class="omni-h2">Ready to Launch Your High-Converting Page?</h2>
    <p class="omni-lead">Start with your copy or let Flowkestra build your next campaign funnel live in seconds.</p>
    <a href="#top" class="omni-btn omni-btn-light">Book Strategy Call</a>
  </div>
</section>`,
  },
];

export const FLAGSHIP_HTML_STARTER: {
  title: string;
  googleFonts: string[];
  accentColor: string;
  htmlContent: string;
  cssContent: string;
} = {
  title: "Flagship Growth Page",
  googleFonts: ["Plus Jakarta Sans", "Instrument Serif"],
  accentColor: "#2563eb",
  htmlContent: `<header id="top" data-omni-section="header" data-omni-name="Header" class="omni-nav">
  <div class="omni-wrap omni-nav-inner">
    <a href="#top" class="omni-logo">Flowkestra</a>
    <nav class="omni-nav-links">
      <a href="#features">Solutions</a>
      <a href="#metrics">Results</a>
      <a href="#pricing">Pricing</a>
      <a href="#faq">FAQ</a>
    </nav>
    <a href="#contact" class="omni-btn omni-btn-primary omni-btn-sm">Start Free Trial</a>
  </div>
</header>
<main>
  <section data-omni-section="hero" data-omni-name="Hero" class="omni-sec omni-sec-dark" data-omni-anim="fade-up">
    <div class="omni-wrap omni-hero-grid">
      <div>
        <span class="omni-pill" data-omni-badge="1">NEXT-GEN CONVERSION ENGINE</span>
        <h1 class="omni-h1">Turn Every Click Into a High-Value Client Conversation</h1>
        <p class="omni-lead">One continuous, ultra-fast landing experience built around your brand story, connected natively to CRM pipelines, interactive quote forms, and instant WhatsApp routing.</p>
        <div class="omni-btn-row">
          <a href="#contact" class="omni-btn omni-btn-primary">Launch Your Page</a>
          <a href="#features" class="omni-btn omni-btn-ghost">Explore Features</a>
        </div>
      </div>
      <div class="omni-visual-card" data-omni-img-slot="1" data-omni-parallax="0.14">
        <div class="omni-visual-inner">
          <div class="omni-mock-badge">Live Funnel Sync</div>
          <div class="omni-mock-title">+218% Qualified Leads</div>
          <span class="omni-visual-label">Click here to upload photo or generate AI artwork</span>
        </div>
      </div>
    </div>
  </section>

  <section id="features" data-omni-section="features" data-omni-name="Solutions" class="omni-sec omni-sec-light" data-omni-anim="fade-up">
    <div class="omni-wrap">
      <span class="omni-eyebrow">BUILT FOR SPEED &amp; CLARITY</span>
      <h2 class="omni-h2">Why Growth Teams Choose Continuous Pages</h2>
      <div class="omni-grid-3" data-omni-anim="stagger">
        <div class="omni-card" data-omni-card="1">
          <h3>Agency-Grade Motion</h3>
          <p>Smooth scroll reveals, subtle parallax depth, and crisp responsive grids that shine on every screen size.</p>
        </div>
        <div class="omni-card" data-omni-card="1">
          <h3>Instant Visual Polish</h3>
          <p>Double-click any headline to rewrite, swap hero visuals with AI artwork, or add interactive overlays anytime.</p>
        </div>
        <div class="omni-card" data-omni-card="1">
          <h3>Zero Lost Leads</h3>
          <p>Wire Flowkestra Forms, WhatsApp Rotators, and AI Chatbots right into your page without touching code.</p>
        </div>
      </div>
    </div>
  </section>

  <section id="metrics" data-omni-section="metrics" data-omni-name="Metrics" class="omni-sec omni-sec-dark" data-omni-anim="fade-up">
    <div class="omni-wrap">
      <div class="omni-stats-row" data-omni-anim="stagger">
        <div class="omni-stat">
          <div class="omni-stat-num" data-omni-counter="320" data-omni-suffix="%">320%</div>
          <div class="omni-stat-lbl">Faster Launch Velocity</div>
        </div>
        <div class="omni-stat">
          <div class="omni-stat-num" data-omni-counter="48" data-omni-suffix="hr">48hr</div>
          <div class="omni-stat-lbl">Concept to Live Campaign</div>
        </div>
        <div class="omni-stat">
          <div class="omni-stat-num" data-omni-counter="99" data-omni-suffix="%">99%</div>
          <div class="omni-stat-lbl">Mobile Speed Experience</div>
        </div>
      </div>
    </div>
  </section>

  <section id="pricing" data-omni-section="pricing" data-omni-name="Pricing" class="omni-sec omni-sec-light" data-omni-anim="fade-up">
    <div class="omni-wrap">
      <div class="omni-pricing-head">
        <div>
          <span class="omni-eyebrow">SIMPLE PRICING</span>
          <h2 class="omni-h2">Start Lean, Scale Effortlessly</h2>
        </div>
        <button type="button" class="omni-btn omni-btn-ghost-dark" data-omni-billing-toggle="1">Toggle Monthly / Annual</button>
      </div>
      <div class="omni-grid-2" data-omni-anim="stagger">
        <div class="omni-card" data-omni-card="1">
          <h3>Growth Starter</h3>
          <div class="omni-price" data-price-monthly="$49/mo" data-price-yearly="$39/mo">$49/mo</div>
          <p>Unlimited landing pages, custom copy &amp; AI design studio, plus WhatsApp link tracking.</p>
          <a href="#contact" class="omni-btn omni-btn-primary">Choose Starter</a>
        </div>
        <div class="omni-card omni-card-featured" data-omni-card="1">
          <h3>Scale Suite</h3>
          <div class="omni-price" data-price-monthly="$129/mo" data-price-yearly="$99/mo">$129/mo</div>
          <p>Includes AI Artwork generation, full CRM pipeline sync, automated follow-ups, and AI Chatbots.</p>
          <a href="#contact" class="omni-btn omni-btn-primary">Choose Scale</a>
        </div>
      </div>
    </div>
  </section>

  <section id="faq" data-omni-section="faq" data-omni-name="FAQ" class="omni-sec omni-sec-light" data-omni-anim="fade-up">
    <div class="omni-wrap omni-narrow">
      <h2 class="omni-h2">Frequently Asked Questions</h2>
      <div class="omni-faq-list" data-omni-accordion="1">
        <div class="omni-faq-item omni-faq-open" data-omni-accordion-item="1">
          <button type="button" class="omni-faq-btn" data-omni-faq-btn="1">Can I edit every detail after the AI creates the page?</button>
          <div class="omni-faq-panel" data-omni-faq-panel="1"><p>Yes — click Edit Page to modify any headline, button, color, photo, scroll animation, or reorder sections without breaking layout.</p></div>
        </div>
        <div class="omni-faq-item" data-omni-accordion-item="1">
          <button type="button" class="omni-faq-btn" data-omni-faq-btn="1">Do the scroll animations work when published live?</button>
          <div class="omni-faq-panel" data-omni-faq-panel="1"><p>Every reveal, counter, parallax depth layer, and FAQ accordion is powered by our built-in motion engine on both preview and your live public link.</p></div>
        </div>
      </div>
    </div>
  </section>

  <section id="contact" data-omni-section="contact" data-omni-name="CTA" class="omni-sec omni-sec-gradient" data-omni-anim="zoom-in">
    <div class="omni-wrap omni-center">
      <h2 class="omni-h2">Ready to Launch Something Extraordinary?</h2>
      <p class="omni-lead">Publish to your shareable link in one click or export clean standalone HTML anytime.</p>
      <a href="#top" class="omni-btn omni-btn-light">Book a Demo</a>
    </div>
  </section>
</main>
<footer data-omni-section="footer" data-omni-name="Footer" class="omni-footer">
  <div class="omni-wrap omni-footer-inner">
    <span>Built with Flowkestra Landing Studio</span>
    <span>© 2026</span>
  </div>
</footer>`,
  cssContent: `body { font-family: "Plus Jakarta Sans", system-ui, sans-serif; color: #0f172a; background: #09090b; }
.omni-wrap { max-width: 1120px; margin: 0 auto; padding: 0 24px; }
.omni-narrow { max-width: 760px; }
.omni-center { text-align: center; }
.omni-nav { position: sticky; top: 0; z-index: 40; padding: 16px 0; background: rgba(9, 12, 22, 0.78); backdrop-filter: blur(12px); border-bottom: 1px solid rgba(255,255,255,0.08); color: #fff; }
.omni-nav-inner { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.omni-logo { font-weight: 800; font-size: 18px; color: #fff; text-decoration: none; letter-spacing: -0.02em; }
.omni-nav-links { display: flex; gap: 24px; }
.omni-nav-links a { color: rgba(255,255,255,0.78); text-decoration: none; font-size: 14px; font-weight: 500; transition: color .2s; }
.omni-nav-links a:hover { color: #fff; }
.omni-sec { padding: 88px 0; }
.omni-sec-dark { background: radial-gradient(circle at 75% 20%, rgba(37, 99, 235, 0.28), transparent 48%), #070b14; color: #f8fafc; }
.omni-sec-light { background: #ffffff; color: #0f172a; }
.omni-sec-gradient { background: linear-gradient(135deg, #1d4ed8 0%, #0f172a 100%); color: #ffffff; }
.omni-hero-grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 44px; align-items: center; }
.omni-pill { display: inline-block; padding: 6px 14px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; background: rgba(37,99,235,0.18); border: 1px solid rgba(96,165,250,0.45); color: #93c5fd; margin-bottom: 18px; }
.omni-eyebrow { display: inline-block; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; color: #2563eb; margin-bottom: 10px; }
.omni-h1 { font-family: "Plus Jakarta Sans", sans-serif; font-size: clamp(34px, 4.4vw, 56px); line-height: 1.08; font-weight: 800; letter-spacing: -0.03em; margin: 0 0 18px; }
.omni-h2 { font-size: clamp(26px, 3vw, 38px); line-height: 1.15; font-weight: 800; letter-spacing: -0.02em; margin: 0 0 28px; }
.omni-lead { font-size: 17px; line-height: 1.6; opacity: 0.82; margin: 0 0 28px; max-width: 58ch; }
.omni-btn-row { display: flex; flex-wrap: wrap; gap: 12px; }
.omni-btn { display: inline-flex; align-items: center; justify-content: center; padding: 13px 24px; border-radius: 10px; font-size: 14px; font-weight: 600; text-decoration: none; cursor: pointer; border: 1px solid transparent; transition: transform .18s ease, box-shadow .18s ease, background .18s ease; }
.omni-btn:hover { transform: translateY(-1px); }
.omni-btn-sm { padding: 9px 16px; font-size: 13px; }
.omni-btn-primary { background: var(--omni-accent, #2563eb); color: #ffffff; box-shadow: 0 10px 26px rgba(37, 99, 235, 0.3); }
.omni-btn-ghost { border-color: rgba(255,255,255,0.22); color: #ffffff; background: rgba(255,255,255,0.06); }
.omni-btn-ghost-dark { border-color: #cbd5e1; color: #0f172a; background: #f8fafc; }
.omni-btn-light { background: #ffffff; color: #0f172a; font-weight: 700; }
.omni-visual-card { min-height: 340px; border-radius: 22px; background: linear-gradient(155deg, rgba(37,99,235,0.28), rgba(14,165,233,0.14)), #0f172a; border: 1px solid rgba(255,255,255,0.14); display: flex; align-items: flex-end; padding: 28px; box-shadow: 0 24px 60px rgba(0,0,0,0.45); }
.omni-visual-inner { color: #fff; }
.omni-mock-badge { display: inline-block; font-size: 11px; font-weight: 600; padding: 4px 10px; border-radius: 999px; background: rgba(16,185,129,0.2); border: 1px solid rgba(16,185,129,0.45); color: #6ee7b7; margin-bottom: 10px; }
.omni-mock-title { font-size: 26px; font-weight: 800; margin-bottom: 6px; }
.omni-visual-label { font-size: 12px; opacity: 0.7; }
.omni-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; }
.omni-grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 24px; }
.omni-card { border-radius: 18px; border: 1px solid #e2e8f0; background: #f8fafc; padding: 26px; transition: transform .2s, box-shadow .2s; }
.omni-card:hover { transform: translateY(-3px); box-shadow: 0 14px 32px rgba(15,23,42,0.08); }
.omni-card h3 { margin: 0 0 10px; font-size: 18px; font-weight: 700; }
.omni-card p { margin: 0 0 18px; font-size: 14px; line-height: 1.6; color: #475569; }
.omni-card-featured { border-color: #2563eb; background: #eff6ff; }
.omni-pricing-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 24px; }
.omni-price { font-size: 34px; font-weight: 800; margin-bottom: 10px; color: #0f172a; }
.omni-stats-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; text-align: center; }
.omni-stat-num { font-size: clamp(32px, 4vw, 48px); font-weight: 800; color: #60a5fa; }
.omni-stat-lbl { font-size: 14px; opacity: 0.78; margin-top: 6px; }
.omni-faq-list { display: flex; flex-direction: column; gap: 12px; }
.omni-faq-item { border: 1px solid #e2e8f0; border-radius: 14px; background: #f8fafc; overflow: hidden; }
.omni-faq-btn { width: 100%; text-align: left; padding: 18px 20px; font-size: 15px; font-weight: 600; background: transparent; border: 0; cursor: pointer; color: #0f172a; }
.omni-faq-panel { padding: 0 20px 18px; font-size: 14px; line-height: 1.6; color: #475569; }
.omni-footer { background: #070b14; color: rgba(255,255,255,0.65); padding: 28px 0; font-size: 13px; border-top: 1px solid rgba(255,255,255,0.08); }
.omni-footer-inner { display: flex; justify-content: space-between; align-items: center; }
@media (max-width: 768px) {
  .omni-nav-links { display: none; }
  .omni-hero-grid, .omni-grid-3, .omni-grid-2, .omni-stats-row { grid-template-columns: 1fr; }
  .omni-sec { padding: 56px 0; }
}`,
};

function escapeAttrValue(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function findSectionElement(root: HTMLElement, sectionId: string): Element | null {
  const trimmed = sectionId.trim();
  if (!trimmed) return null;
  const esc = escapeAttrValue(trimmed);
  const direct =
    root.querySelector(`[data-omni-section="${esc}"]`) ??
    root.querySelector(`[data-omni-id="${esc}"]`) ??
    root.querySelector(`[id="${esc}"]`);
  if (direct) return direct;

  const lower = trimmed.toLowerCase();
  const candidates = Array.from(
    root.querySelectorAll("section, header, footer, [data-omni-section], [data-omni-id]"),
  );
  return (
    candidates.find((el) => {
      const s = (el.getAttribute("data-omni-section") ?? "").trim().toLowerCase();
      const d = (el.getAttribute("data-omni-id") ?? "").trim().toLowerCase();
      const n = (el.getAttribute("data-omni-name") ?? "").trim().toLowerCase();
      const id = (el.getAttribute("id") ?? "").trim().toLowerCase();
      return s === lower || d === lower || n === lower || id === lower;
    }) ?? null
  );
}

/**
 * Safely merges or replaces Landing Page CSS so partial CSS updates NEVER wipe existing styles.
 */
export function mergeLandingCssUpdate(
  existingCss: string,
  opts: {
    cssContent?: string;
    cssAppend?: string;
    replaceFullCss?: boolean;
    hasFullHtmlReplacement?: boolean;
  },
): string {
  let next = existingCss ?? "";
  if (opts.cssContent !== undefined) {
    const cleanCss = sanitizeLandingCss(opts.cssContent).trim();
    if (cleanCss) {
      if (opts.replaceFullCss || opts.hasFullHtmlReplacement || !next.trim()) {
        next = cleanCss;
      } else {
        next = `${next.trimEnd()}\n\n/* AI Style Update */\n${cleanCss}`;
      }
    }
  }
  if (opts.cssAppend) {
    const cleanAppend = sanitizeLandingCss(opts.cssAppend).trim();
    if (cleanAppend) {
      next = next.trim()
        ? `${next.trimEnd()}\n\n/* AI Style Update */\n${cleanAppend}`
        : cleanAppend;
    }
  }
  return next;
}

/**
 * Replaces a single section by `data-omni-section`, `data-omni-id`, `data-omni-name`, or `id`.
 */
export function replaceHtmlSectionById(
  currentHtml: string,
  sectionId: string,
  replacementHtml: string,
): { html: string; matched: boolean } {
  if (typeof DOMParser === "undefined") return { html: currentHtml, matched: false };
  const cleanReplacement = sanitizeLandingHtml(replacementHtml);
  if (!cleanReplacement) return { html: currentHtml, matched: false };
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="r">${currentHtml}</div>`, "text/html");
  const root = doc.getElementById("r");
  if (!root) return { html: currentHtml, matched: false };
  const target = findSectionElement(root, sectionId);
  if (!target || !target.parentNode) return { html: currentHtml, matched: false };
  const fragDoc = parser.parseFromString(cleanReplacement, "text/html");
  const replacementEl = fragDoc.body.firstElementChild;
  if (!replacementEl) return { html: currentHtml, matched: false };
  target.parentNode.replaceChild(doc.importNode(replacementEl, true), target);
  return { html: sanitizeLandingHtml(root.innerHTML), matched: true };
}

/**
 * Appends or inserts a sanitized HTML section cleanly without touching existing sections.
 */
export function appendHtmlSection(
  currentHtml: string,
  sectionHtml: string,
  afterSectionId?: string,
): string {
  const cleanSection = sanitizeLandingHtml(sectionHtml);
  if (!cleanSection) return currentHtml;
  if (typeof DOMParser === "undefined") {
    return currentHtml ? `${currentHtml}\n${cleanSection}` : cleanSection;
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="r">${currentHtml}</div>`, "text/html");
  const root = doc.getElementById("r");
  if (!root) return currentHtml;
  const fragDoc = parser.parseFromString(cleanSection, "text/html");
  const newNode = fragDoc.body.firstElementChild;
  if (!newNode) return currentHtml;
  const imported = doc.importNode(newNode, true);

  if (afterSectionId) {
    const anchor = findSectionElement(root, afterSectionId);
    if (anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(imported, anchor.nextSibling);
      return sanitizeLandingHtml(root.innerHTML);
    }
  }

  const mainEl = root.querySelector("main");
  if (mainEl) {
    mainEl.appendChild(imported);
    return sanitizeLandingHtml(root.innerHTML);
  }

  const footerEl = root.querySelector("footer");
  if (footerEl && footerEl.parentNode) {
    footerEl.parentNode.insertBefore(imported, footerEl);
    return sanitizeLandingHtml(root.innerHTML);
  }

  root.appendChild(imported);
  return sanitizeLandingHtml(root.innerHTML);
}

const MUTATION_SAFE_ATTR_RE = /^[a-zA-Z][a-zA-Z0-9:_-]{0,48}$/;
const MUTATION_BLOCKED_ATTR_RE = /^(?:on.*|srcdoc|style|xmlns)$/i;
const MUTATION_URI_ATTR_RE = /^(?:href|src|xlink:href|action|formaction|poster|data)$/i;
const MUTATION_DANGEROUS_URI_RE = /^\s*(?:javascript|vbscript|data:text\/html)/i;
const MUTATION_SAFE_CLASS_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const MUTATION_DANGEROUS_STYLE_RE =
  /(?:expression\s*\(|(?<![a-z0-9-])behavior\s*:|@import\b|javascript:|vbscript:|data:text\/html)/i;

/**
 * Applies surgical CSS-selector DOM mutations to existing Landing Page HTML while enforcing XSS safety.
 * Supports standard CSS combinators including `>` child selectors, and reports matched vs. missed selectors.
 */
export function applyDomMutationsToHtml(
  currentHtml: string,
  mutations: HtmlDomMutation[],
): {
  html: string;
  appliedCount: number;
  matchedSelectors: string[];
  missedSelectors: string[];
} {
  if (typeof DOMParser === "undefined" || !currentHtml || mutations.length === 0) {
    return {
      html: currentHtml,
      appliedCount: 0,
      matchedSelectors: [],
      missedSelectors: [],
    };
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="r">${currentHtml}</div>`, "text/html");
  const root = doc.getElementById("r");
  if (!root) {
    return {
      html: currentHtml,
      appliedCount: 0,
      matchedSelectors: [],
      missedSelectors: [],
    };
  }

  let appliedCount = 0;
  const matchedSelectors: string[] = [];
  const missedSelectors: string[] = [];

  for (const m of mutations) {
    if (
      !m.selector ||
      m.selector.includes("<") ||
      m.selector.includes("{") ||
      m.selector.includes("}") ||
      m.selector.includes(";")
    ) {
      if (m.selector) missedSelectors.push(m.selector);
      continue;
    }
    let matchedNodes: HTMLElement[];
    try {
      matchedNodes = Array.from(root.querySelectorAll<HTMLElement>(m.selector));
    } catch {
      missedSelectors.push(m.selector);
      continue;
    }
    if (matchedNodes.length === 0) {
      missedSelectors.push(m.selector);
      continue;
    }

    let selectorApplied = false;
    for (const el of matchedNodes) {
      let mutated = false;
      if (m.setText !== undefined) {
        el.textContent = m.setText;
        mutated = true;
      }
      if (m.setHtml !== undefined) {
        el.innerHTML = sanitizeLandingHtml(m.setHtml);
        mutated = true;
      }
      if (m.setAttrs) {
        for (const [k, v] of Object.entries(m.setAttrs)) {
          if (!MUTATION_SAFE_ATTR_RE.test(k) || MUTATION_BLOCKED_ATTR_RE.test(k)) continue;
          if (typeof v !== "string") continue;
          if (MUTATION_URI_ATTR_RE.test(k) && MUTATION_DANGEROUS_URI_RE.test(v)) continue;
          el.setAttribute(k, v.slice(0, 500));
          mutated = true;
        }
      }
      if (m.removeAttrs) {
        for (const k of m.removeAttrs) {
          if (!MUTATION_SAFE_ATTR_RE.test(k) || MUTATION_BLOCKED_ATTR_RE.test(k)) continue;
          el.removeAttribute(k);
          mutated = true;
        }
      }
      if (m.addClass) {
        for (const tok of m.addClass.split(/\s+/)) {
          if (MUTATION_SAFE_CLASS_RE.test(tok)) {
            el.classList.add(tok);
            mutated = true;
          }
        }
      }
      if (m.removeClass) {
        for (const tok of m.removeClass.split(/\s+/)) {
          if (MUTATION_SAFE_CLASS_RE.test(tok)) {
            el.classList.remove(tok);
            mutated = true;
          }
        }
      }
      if (m.setStyle) {
        for (const [prop, val] of Object.entries(m.setStyle)) {
          if (typeof val !== "string" || MUTATION_DANGEROUS_STYLE_RE.test(val)) continue;
          const kebab = prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
          if (!/^[a-z-]{2,40}$/.test(kebab)) continue;
          el.style.setProperty(kebab, val.trim().slice(0, 240));
          mutated = true;
        }
      }
      if (mutated) {
        appliedCount += 1;
        selectorApplied = true;
      }
    }
    if (selectorApplied) {
      matchedSelectors.push(m.selector);
    } else {
      missedSelectors.push(m.selector);
    }
  }

  return {
    html: appliedCount > 0 ? sanitizeLandingHtml(root.innerHTML) : currentHtml,
    appliedCount,
    matchedSelectors,
    missedSelectors,
  };
}

/** Extracts unique normalized `data-omni-form` slugs embedded anywhere in the Landing Page HTML. */
export function extractOmniFormSlugs(html: string): string[] {
  const safeHtml = (html ?? "").trim();
  if (!safeHtml) return [];
  const slugs = new Set<string>();
  const re = /data-omni-form=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(safeHtml)) !== null && slugs.size < 8) {
    const clean = match[1]!
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\/[^/]+/i, "")
      .replace(/^\/?f\//, "")
      .replace(/[?#].*$/, "")
      .replace(/[^a-z0-9-]/g, "");
    if (/^[a-z0-9][a-z0-9-]{1,79}$/.test(clean)) {
      slugs.add(clean);
    }
  }
  return Array.from(slugs);
}

/** Extracts section anchor IDs and human names for Verified Destination Picker & diffing. */
export function extractPageSectionsList(
  html: string,
): Array<{ id: string; anchor: string; name: string }> {
  const safeHtml = (html ?? "").trim();
  if (!safeHtml) return [];
  const out: Array<{ id: string; anchor: string; name: string }> = [];
  const seen = new Set<string>();

  if (typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div id="r">${safeHtml}</div>`, "text/html");
    const root = doc.getElementById("r");
    if (root) {
      root
        .querySelectorAll("section, header, footer, [data-omni-section]")
        .forEach((el) => {
          const idAttr = (el.getAttribute("id") ?? "").trim();
          const secAttr = (el.getAttribute("data-omni-section") ?? "").trim();
          const anchor = idAttr || secAttr;
          if (!anchor || seen.has(anchor)) return;
          seen.add(anchor);
          const name =
            (el.getAttribute("data-omni-name") ?? "").trim() ||
            el.querySelector("h1,h2,h3")?.textContent?.replace(/\s+/g, " ").trim().slice(0, 48) ||
            anchor;
          out.push({ id: secAttr || idAttr, anchor, name });
        });
      return out;
    }
  }

  const re = /<(?:section|header|footer)\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(safeHtml)) !== null && out.length < 24) {
    const attrs = m[1] ?? "";
    const idMatch = /\bid=["']([^"']+)["']/i.exec(attrs);
    const secMatch = /\bdata-omni-section=["']([^"']+)["']/i.exec(attrs);
    const nameMatch = /\bdata-omni-name=["']([^"']+)["']/i.exec(attrs);
    const anchor = (idMatch?.[1] ?? secMatch?.[1] ?? "").trim();
    if (!anchor || seen.has(anchor)) continue;
    seen.add(anchor);
    out.push({
      id: (secMatch?.[1] ?? idMatch?.[1] ?? anchor).trim(),
      anchor,
      name: (nameMatch?.[1] ?? anchor).trim(),
    });
  }
  return out;
}

export type SectionLayoutApplyResult = {
  html: string;
  appliedCount: number;
  matchedSections: string[];
  missedSections: string[];
  warnings?: string[];
};

const INTRO_TAG_SET = new Set(["H1", "H2", "H3", "H4", "P", "SPAN", "SMALL", "HEADER"]);

function groupGridChildrenIntoTwoColumns(
  doc: Document,
  gridHost: HTMLElement,
  columns: string,
): { grouped: boolean; reason?: string } {
  const kids = Array.from(gridHost.children);
  if (kids.length <= 2) return { grouped: false };
  const isAsymmetric = columns === "60-40" || columns === "40-60";

  let splitIdx = 0;
  while (splitIdx < kids.length - 1 && INTRO_TAG_SET.has(kids[splitIdx]!.tagName)) {
    splitIdx += 1;
  }
  if (splitIdx === 0) {
    const first = kids[0]!;
    const firstCls = (first.getAttribute("class") ?? "").toLowerCase();
    const rest = kids.slice(1);
    const secondTag = rest[0]?.tagName;
    const allRestArticles = rest.every((k) => k.tagName === "ARTICLE");
    const firstLooksLikeIntro =
      /intro|head|copy|lead|title|header|summary/.test(firstCls) ||
      (first.tagName !== "ARTICLE" && allRestArticles) ||
      (first.querySelector("h1, h2, h3") !== null && secondTag === "ARTICLE");
    if (isAsymmetric || firstLooksLikeIntro) {
      splitIdx = 1;
    }
  }

  if (splitIdx <= 0 || splitIdx >= kids.length) {
    return { grouped: false };
  }

  const col1 = doc.createElement("div");
  col1.className = "omni-layout-col";
  col1.setAttribute("data-omni-col", "1");
  const col2 = doc.createElement("div");
  col2.className = "omni-layout-col";
  col2.setAttribute("data-omni-col", "2");

  for (let i = 0; i < kids.length; i += 1) {
    if (i < splitIdx) col1.appendChild(kids[i]!);
    else col2.appendChild(kids[i]!);
  }
  gridHost.appendChild(col1);
  gridHost.appendChild(col2);
  return {
    grouped: true,
    reason: `Auto-grouped ${kids.length} children into 2 tracks (${splitIdx} lead item${splitIdx === 1 ? "" : "s"} in col 1, ${kids.length - splitIdx} in col 2).`,
  };
}

/** Applies structured AI `sectionLayoutOps` cleanly to matching HTML sections. */
export function applySectionLayoutToHtml(
  currentHtml: string,
  ops: HtmlSectionLayoutOp[],
): SectionLayoutApplyResult {
  if (!ops.length || typeof DOMParser === "undefined" || !currentHtml.trim()) {
    return {
      html: currentHtml,
      appliedCount: 0,
      matchedSections: [],
      missedSections: ops.map((o) => o.sectionId),
      warnings: [],
    };
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="r">${currentHtml}</div>`, "text/html");
  const root = doc.getElementById("r");
  if (!root) {
    return {
      html: currentHtml,
      appliedCount: 0,
      matchedSections: [],
      missedSections: ops.map((o) => o.sectionId),
      warnings: [],
    };
  }

  const matchedSections: string[] = [];
  const missedSections: string[] = [];
  const warnings: string[] = [];
  let appliedCount = 0;

  for (const op of ops) {
    const needle = op.sectionId.trim().toLowerCase().replace(/^lp-sec-/, "");
    const candidates = Array.from(
      root.querySelectorAll("section, header, footer, [data-omni-section], [data-omni-id]"),
    );
    const sec = candidates.find((el) => {
      const a = (el.getAttribute("data-omni-section") ?? "").trim().toLowerCase();
      const b = (el.getAttribute("id") ?? "").trim().toLowerCase();
      const c = (el.getAttribute("data-omni-id") ?? "").trim().toLowerCase();
      const d = (el.getAttribute("data-omni-name") ?? "").trim().toLowerCase();
      return a === needle || b === needle || c === needle || d === needle;
    });
    if (!sec) {
      missedSections.push(op.sectionId);
      continue;
    }

    if (op.columns) {
      sec.setAttribute("data-omni-cols", op.columns);
      let gridHost: HTMLElement | null = null;
      if (op.gridSelector) {
        try {
          gridHost = sec.querySelector<HTMLElement>(op.gridSelector);
        } catch {
          warnings.push(
            `Section "${op.sectionId}": invalid gridSelector "${op.gridSelector}" — fell back to section container.`,
          );
        }
      }
      if (!gridHost) {
        gridHost =
          sec.querySelector<HTMLElement>("[data-omni-layout-grid='1']") ??
          sec.querySelector<HTMLElement>(".omni-wrap") ??
          (sec.firstElementChild?.tagName.toLowerCase() === "div" && sec.children.length === 1
            ? (sec.firstElementChild as HTMLElement)
            : null);
      }
      if (!gridHost) {
        const created = doc.createElement("div");
        created.className = "omni-wrap";
        while (sec.firstChild) created.appendChild(sec.firstChild);
        sec.appendChild(created);
        gridHost = created;
      }
      gridHost.setAttribute("data-omni-layout-grid", "1");
      gridHost.setAttribute("data-omni-cols", op.columns);
      const targetCount = op.columns === "3-col" ? 3 : op.columns === "1" ? 1 : 2;
      if (targetCount === 2 && gridHost.children.length > 2) {
        const groupRes = groupGridChildrenIntoTwoColumns(doc, gridHost, op.columns);
        if (!groupRes.grouped && gridHost.children.length > 2) {
          warnings.push(
            `Section "${op.sectionId}" has ${gridHost.children.length} direct children inside a 2-column grid (wrapped into multiple rows).`,
          );
        }
      }
      if (targetCount > 1 && gridHost.children.length < targetCount) {
        while (gridHost.children.length < targetCount) {
          const col = doc.createElement("div");
          col.className = "omni-layout-col-placeholder";
          col.innerHTML = `<h3>Column ${gridHost.children.length + 1}</h3><p>Double-click to edit or insert content here.</p>`;
          gridHost.appendChild(col);
        }
      }
    }
    if (op.paddingY) sec.setAttribute("data-omni-pad", op.paddingY);
    if (op.gap) {
      sec.setAttribute("data-omni-gap", op.gap);
      const gh = sec.querySelector("[data-omni-layout-grid='1']");
      if (gh) gh.setAttribute("data-omni-gap", op.gap);
    }
    if (op.surface) {
      if (op.surface === "inherit") sec.removeAttribute("data-omni-surface");
      else sec.setAttribute("data-omni-surface", op.surface);
    }
    if (op.radius) sec.setAttribute("data-omni-radius", op.radius);

    matchedSections.push(op.sectionId);
    appliedCount += 1;
  }

  return {
    html: root.innerHTML,
    appliedCount,
    matchedSections,
    missedSections,
    warnings,
  };
}

function buildCompactElementSelector(el: Element, secId: string): string {
  const id = el.getAttribute("id");
  if (id && /^[a-zA-Z][a-zA-Z0-9_-]{0,48}$/.test(id)) return `#${id}`;
  const tag = el.tagName.toLowerCase();
  const safeClasses = Array.from(el.classList)
    .filter((c) => MUTATION_SAFE_CLASS_RE.test(c))
    .slice(0, 2);
  const clsSuffix = safeClasses.length > 0 ? `.${safeClasses.join(".")}` : "";
  const href = tag === "a" ? el.getAttribute("href") : null;
  const secPrefix =
    secId && /^[a-zA-Z0-9_-]+$/.test(secId)
      ? `[data-omni-section="${secId}"] `
      : "";
  if (href && href.length <= 60 && !href.includes('"')) {
    return `${secPrefix}${tag}${clsSuffix}[href="${href}"]`;
  }
  return `${secPrefix}${tag}${clsSuffix}`;
}

function clipForAgentContext(str: string, maxLen: number): string {
  const trimmed = str.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, maxLen)}\n<!-- ... truncated (${trimmed.length - maxLen} more chars) -->`;
}

/**
 * Extracts section IDs, live CTA button/link selectors, embedded OMNI Forms, CSS classes,
 * and bounded HTML/CSS snapshots for the AI Agent.
 */
export function extractHtmlLandingContext(html: string, css: string): string {
  const safeHtml = (html ?? "").trim();
  const safeCss = (css ?? "").trim();
  const sections: string[] = [];
  const ctaInventory: string[] = [];
  const embeddedForms: string[] = [];
  const classNames = new Set<string>();

  if (typeof DOMParser !== "undefined" && safeHtml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div id="r">${safeHtml}</div>`, "text/html");
    const root = doc.getElementById("r");
    if (root) {
      const bands = Array.from(
        root.querySelectorAll("header, main > section, footer, [data-omni-section], [data-omni-id]"),
      );
      const seen = new Set<Element>();
      bands.forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        const tag = el.tagName.toLowerCase();
        const secId =
          el.getAttribute("data-omni-section") ||
          el.getAttribute("data-omni-id") ||
          el.getAttribute("id") ||
          tag;
        const secName = el.getAttribute("data-omni-name") || secId;
        const heading =
          el.querySelector("h1, h2, h3")?.textContent?.replace(/\s+/g, " ").trim().slice(0, 72) ?? "";
        const headingNote = heading ? `: "${heading}"` : "";
        sections.push(`${sections.length + 1}. \`${secId}\` (<${tag}>, Name: "${secName}")${headingNote}`);
      });

      const ctaNodes = Array.from(root.querySelectorAll("a[href], button"));
      for (const el of ctaNodes) {
        if (ctaInventory.length >= 16) break;
        const txt = (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
        if (!txt) continue;
        const secEl = el.closest("[data-omni-section], section, header, footer");
        const secId =
          secEl?.getAttribute("data-omni-section") ||
          secEl?.getAttribute("id") ||
          secEl?.tagName.toLowerCase() ||
          "page";
        const href = el.getAttribute("href");
        const sel = buildCompactElementSelector(el, secId);
        ctaInventory.push(
          `- [${secId}] "${txt}"${href ? ` -> ${href}` : ""} (selector: \`${sel}\`)`,
        );
      }

      root.querySelectorAll("[data-omni-form]").forEach((el) => {
        const slug = (el.getAttribute("data-omni-form") ?? "").trim();
        if (slug) embeddedForms.push(`- <div data-omni-form="${slug}">`);
      });

      root.querySelectorAll("[class]").forEach((el) => {
        el.classList.forEach((cls) => {
          if (classNames.size < 45 && MUTATION_SAFE_CLASS_RE.test(cls)) {
            classNames.add(cls);
          }
        });
      });
    }
  } else if (safeHtml) {
    const secRe = /data-omni-section=["']([^"']+)["']/gi;
    let m: RegExpExecArray | null;
    while ((m = secRe.exec(safeHtml)) !== null && sections.length < 20) {
      sections.push(`${sections.length + 1}. \`${m[1]}\``);
    }
    const formSlugs = extractOmniFormSlugs(safeHtml);
    for (const s of formSlugs) {
      embeddedForms.push(`- <div data-omni-form="${s}">`);
    }
    const clsRe = /class=["']([^"']+)["']/gi;
    while ((m = clsRe.exec(safeHtml)) !== null && classNames.size < 45) {
      for (const tok of m[1].split(/\s+/)) {
        if (MUTATION_SAFE_CLASS_RE.test(tok)) classNames.add(tok);
      }
    }
  }

  return [
    "HTML Editing Rules (CRITICAL):",
    "- NEVER pass `title` or `slug` on edits unless the user explicitly asks to rename the page or URL.",
    "- To add/modify CSS, hover states, colors, or @keyframes while keeping existing styles, ALWAYS pass `cssAppend` (NEVER overwrite `cssContent` with a partial snippet!).",
    "- To edit text, toggle classes, update hrefs, or add `data-omni-anim` hooks on existing elements without rewriting the page, use `domMutations` targeting the exact selectors in `Buttons & CTAs on Page` below.",
    "- To redesign one whole band, use `replaceSectionHtml` with the exact `data-omni-section` ID below. To add a new band, use `appendSectionHtml`.",
    "- To embed an existing Flowkestra Lead Form directly inside a section, use `<div data-omni-form=\"exact-form-slug\"></div>` (automatically hydrated into a live interactive form!).",
    "- Pass full `htmlContent` + full `cssContent` ONLY for a brand-new page or complete full-page redesign.",
    sections.length > 0 ? `Sections on Page:\n${sections.join("\n")}` : "",
    ctaInventory.length > 0 ? `Buttons & CTAs on Page:\n${ctaInventory.join("\n")}` : "",
    embeddedForms.length > 0 ? `Embedded Flowkestra Forms on Page:\n${embeddedForms.join("\n")}` : "",
    classNames.size > 0
      ? `CSS Classes in Use: ${Array.from(classNames).map((c) => `.${c}`).join(", ")}`
      : "",
    safeHtml ? `Current HTML (${safeHtml.length} chars):\n\`\`\`html\n${clipForAgentContext(safeHtml, 8000)}\n\`\`\`` : "",
    safeCss ? `Current CSS (${safeCss.length} chars):\n\`\`\`css\n${clipForAgentContext(safeCss, 2800)}\n\`\`\`` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Extracts body HTML, inline `<style>` CSS, and Google Fonts families from a standalone
 * HTML Project Canvas code tab so it can be imported cleanly into Landing Page Studio
 * without carrying unsafe scripts or duplicate document wrappers.
 */
export function extractCanvasHtmlDraftForStudio(rawCode: string): {
  htmlContent: string;
  cssContent: string;
  googleFonts: string[];
  detectedTitle?: string;
} {
  const source = (rawCode ?? "").trim();
  if (!source) {
    return {
      htmlContent: "",
      cssContent: "",
      googleFonts: ["Plus Jakarta Sans", "Inter"],
    };
  }

  const styleChunks: string[] = [];
  const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let match: RegExpExecArray | null;
  while ((match = styleRe.exec(source)) !== null) {
    const css = (match[1] ?? "").trim();
    if (css) styleChunks.push(css);
  }

  const fonts = new Set<string>();
  const fontUrlRe = /fonts\.googleapis\.com\/css2?\?([^"'\s>]+)/gi;
  while ((match = fontUrlRe.exec(source)) !== null) {
    const query = match[1] ?? "";
    const famRe = /family=([^&:"';]+)/gi;
    let fm: RegExpExecArray | null;
    while ((fm = famRe.exec(query)) !== null) {
      const cleaned = decodeURIComponent(fm[1] ?? "")
        .replace(/\+/g, " ")
        .trim();
      if (cleaned && fonts.size < 4) fonts.add(cleaned);
    }
  }

  const titleMatch = source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const detectedTitle = titleMatch?.[1]?.replace(/\s+/g, " ").trim().slice(0, 120) || undefined;

  const bodyMatch = source.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const rawBody = bodyMatch ? (bodyMatch[1] ?? "") : source;
  const withoutDocShell = rawBody
    .replace(/<!doctype[^>]*>/gi, "")
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<\/?(?:html|body|meta|link|title)\b[^>]*>/gi, "")
    .trim();

  const htmlContent = sanitizeLandingHtml(withoutDocShell);
  const cssContent = sanitizeLandingCss(styleChunks.join("\n\n"));

  return {
    htmlContent,
    cssContent,
    googleFonts: fonts.size > 0 ? Array.from(fonts) : ["Plus Jakarta Sans", "Inter"],
    ...(detectedTitle ? { detectedTitle } : {}),
  };
}
