/**
 * Shared public tracking runtime for Lead Forms (/f/:slug) and WhatsApp Links (/wa/:slug).
 * Injects Google Tag Manager, Meta Pixel (multi-ID), TikTok Pixel (multi-ID), and legacy GA4,
 * and dispatches deduplicated conversion events for "open" and "convert" stages.
 */

export type UnifiedPublicTrackingConfig = {
  enabled?: boolean;
  triggerEvent?: string;
  gtmContainerId?: string;
  gtmContainerIds?: string[];
  metaPixelId?: string;
  metaPixelIds?: string[];
  tiktokPixelIds?: string[];
  openMetaEvents?: string[];
  openGtmEnabled?: boolean;
  openTiktokEvents?: string[];
  convertMetaEvents?: string[];
  convertGtmEnabled?: boolean;
  convertTiktokEvents?: string[];
  /** Legacy workspace-level fallback IDs from crmSettings */
  ga4MeasurementId?: string;
};

type FbqFn = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[];
  loaded?: boolean;
  version?: string;
  push?: (...args: unknown[]) => void;
};

type TtqFn = {
  track?: (event: string, data?: Record<string, unknown>) => void;
  page?: () => void;
  load?: (pixelId: string) => void;
  methods?: string[];
  _i?: Record<string, unknown>;
  push?: (args: unknown[]) => void;
};

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    fbq?: FbqFn;
    _fbq?: FbqFn;
    ttq?: TtqFn;
    gtag?: (...args: unknown[]) => void;
    __omniInjectedGtm?: Record<string, boolean>;
    __omniInjectedMeta?: Record<string, boolean>;
    __omniInjectedTiktok?: Record<string, boolean>;
    __omniInjectedGa4?: Record<string, boolean>;
  }
}

export function getMetaPixelIds(cfg?: UnifiedPublicTrackingConfig): string[] {
  if (!cfg) return [];
  const ids = [...(cfg.metaPixelIds ?? []), ...(cfg.metaPixelId ? [cfg.metaPixelId] : [])];
  return Array.from(new Set(ids.map((s) => s.trim()).filter((s) => /^\d{5,25}$/.test(s))));
}

export function getGtmIds(cfg?: UnifiedPublicTrackingConfig): string[] {
  if (!cfg) return [];
  const ids = [...(cfg.gtmContainerIds ?? []), ...(cfg.gtmContainerId ? [cfg.gtmContainerId] : [])];
  return Array.from(
    new Set(ids.map((s) => s.trim().toUpperCase()).filter((s) => /^GTM-[A-Z0-9]{4,16}$/.test(s))),
  );
}

export function getTiktokPixelIds(cfg?: UnifiedPublicTrackingConfig): string[] {
  if (!cfg) return [];
  return Array.from(
    new Set(
      (cfg.tiktokPixelIds ?? [])
        .map((s) => s.trim())
        .filter((s) => /^[A-Za-z0-9_-]{6,32}$/.test(s)),
    ),
  );
}

export function hasActiveBrowserConversionTags(
  cfg?: UnifiedPublicTrackingConfig,
): boolean {
  if (!cfg?.enabled) return false;
  return (
    getMetaPixelIds(cfg).length > 0 ||
    getGtmIds(cfg).length > 0 ||
    getTiktokPixelIds(cfg).length > 0 ||
    Boolean(cfg.ga4MeasurementId)
  );
}

export function readTrackingCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const parts = document.cookie ? document.cookie.split(";") : [];
  for (const raw of parts) {
    const idx = raw.indexOf("=");
    if (idx === -1) continue;
    const key = raw.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(raw.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export function captureBrowserAttribution(): {
  fbp?: string;
  fbc?: string;
  fbclid?: string;
  userAgent?: string;
  eventSourceUrl?: string;
} {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.search);
  return {
    fbp: readTrackingCookie("_fbp"),
    fbc: readTrackingCookie("_fbc"),
    fbclid: params.get("fbclid") || undefined,
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
    eventSourceUrl: window.location.href,
  };
}

function ensureFbqBootstrapped() {
  if (typeof window === "undefined") return;
  if (!window.fbq) {
    const n: FbqFn = function (...args: unknown[]) {
      if (n.callMethod) {
        n.callMethod(...args);
      } else {
        n.queue = n.queue ?? [];
        n.queue.push(args);
      }
    };
    n.push = n;
    n.loaded = true;
    n.version = "2.0";
    n.queue = [];
    window.fbq = n;
    window._fbq = n;
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(s);
  }
}

function ensureTtqBootstrapped(pixelIds: string[]) {
  if (typeof window === "undefined" || pixelIds.length === 0) return;
  if (!window.ttq) {
    const w = window as unknown as Record<string, unknown>;
    const ttqObj: Record<string, unknown> = {
      _i: {},
      _t: {},
      _o: {},
      methods: [
        "page",
        "track",
        "identify",
        "instances",
        "debug",
        "on",
        "off",
        "once",
        "ready",
        "alias",
        "group",
        "enableCookie",
        "disableCookie",
      ],
    };
    const arr: unknown[] = [];
    const queueCall = (method: string) => {
      return (...args: unknown[]) => {
        arr.push([method, ...args]);
      };
    };
    for (const m of ttqObj.methods as string[]) {
      ttqObj[m] = queueCall(m);
    }
    w.ttq = Object.assign(arr, ttqObj);
  }
  window.__omniInjectedTiktok = window.__omniInjectedTiktok ?? {};
  for (const tid of pixelIds) {
    if (window.__omniInjectedTiktok[tid]) continue;
    window.__omniInjectedTiktok[tid] = true;
    window.ttq?.load?.(tid);
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(tid)}&lib=ttq`;
    document.head.appendChild(script);
  }
}

export function injectTrackingScripts(cfg?: UnifiedPublicTrackingConfig) {
  if (typeof window === "undefined" || !cfg) return;
  const gtmIds = getGtmIds(cfg);
  const metaIds = getMetaPixelIds(cfg);
  const ttIds = getTiktokPixelIds(cfg);

  if (gtmIds.length > 0) {
    window.dataLayer = window.dataLayer ?? [];
    window.__omniInjectedGtm = window.__omniInjectedGtm ?? {};
    for (const gtmId of gtmIds) {
      if (window.__omniInjectedGtm[gtmId]) continue;
      window.__omniInjectedGtm[gtmId] = true;
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      const s = document.createElement("script");
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`;
      document.head.appendChild(s);
    }
  }

  if (metaIds.length > 0) {
    ensureFbqBootstrapped();
    window.__omniInjectedMeta = window.__omniInjectedMeta ?? {};
    for (const pid of metaIds) {
      if (window.__omniInjectedMeta[pid]) continue;
      window.__omniInjectedMeta[pid] = true;
      window.fbq?.("init", pid);
    }
  }

  if (ttIds.length > 0) {
    ensureTtqBootstrapped(ttIds);
  }

  if (
    cfg.ga4MeasurementId &&
    /^G-[A-Z0-9]+$/i.test(cfg.ga4MeasurementId.trim())
  ) {
    const gaId = cfg.ga4MeasurementId.trim().toUpperCase();
    window.__omniInjectedGa4 = window.__omniInjectedGa4 ?? {};
    if (!window.__omniInjectedGa4[gaId]) {
      window.__omniInjectedGa4[gaId] = true;
      const s = document.createElement("script");
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
      document.head.appendChild(s);
      window.dataLayer = window.dataLayer ?? [];
      window.gtag = function (...args: unknown[]) {
        window.dataLayer?.push(args as unknown as Record<string, unknown>);
      };
      window.gtag("js", new Date());
      window.gtag("config", gaId);
    }
  }
}

export function fireTrackingStageEvents(
  cfg: UnifiedPublicTrackingConfig | undefined,
  stage: "open" | "convert",
  opts: {
    eventId?: string;
    slug?: string;
    contentName?: string;
    value?: number;
    currency?: string;
    operatorName?: string;
    gtmConvertEvent?: string;
  } = {},
) {
  if (typeof window === "undefined" || !cfg) return;
  const gtmIds = getGtmIds(cfg);
  const metaIds = getMetaPixelIds(cfg);
  const ttIds = getTiktokPixelIds(cfg);

  if (stage === "open") {
    if (gtmIds.length > 0 && cfg.openGtmEnabled !== false) {
      window.dataLayer = window.dataLayer ?? [];
      window.dataLayer.push({
        event: "landing_view",
        slug: opts.slug,
        content_name: opts.contentName,
      });
    }
    if (metaIds.length > 0 && cfg.enabled !== false) {
      const openEvents =
        cfg.openMetaEvents && cfg.openMetaEvents.length > 0
          ? cfg.openMetaEvents
          : ["PageView"];
      for (const ev of openEvents) {
        if (ev === "PageView") {
          window.fbq?.("track", "PageView");
        } else {
          window.fbq?.("track", ev, {
            content_name: opts.contentName,
          });
        }
      }
    }
    if (ttIds.length > 0 && cfg.enabled !== false) {
      window.ttq?.page?.();
      for (const ev of cfg.openTiktokEvents ?? []) {
        window.ttq?.track?.(ev, { content_name: opts.contentName });
      }
    }
    return;
  }

  // Convert stage ("submit" or "click")
  if (gtmIds.length > 0 && cfg.convertGtmEnabled !== false) {
    window.dataLayer = window.dataLayer ?? [];
    window.dataLayer.push({
      event: opts.gtmConvertEvent ?? "generate_lead",
      event_id: opts.eventId,
      slug: opts.slug,
      content_name: opts.contentName,
      ...(opts.operatorName ? { operator_name: opts.operatorName } : {}),
      ...(opts.value !== undefined && opts.value > 0
        ? { value: opts.value, currency: opts.currency ?? "IDR" }
        : {}),
    });
  }

  if (metaIds.length > 0) {
    const convertEvents =
      cfg.convertMetaEvents && cfg.convertMetaEvents.length > 0
        ? cfg.convertMetaEvents
        : [cfg.triggerEvent ?? "Lead"];
    const payload: Record<string, unknown> = {
      ...(opts.contentName ? { content_name: opts.contentName } : {}),
      ...(opts.operatorName ? { operator_name: opts.operatorName } : {}),
      ...(opts.value !== undefined && opts.value > 0
        ? { value: opts.value, currency: opts.currency ?? "IDR" }
        : {}),
    };
    const eventOpts = opts.eventId ? { eventID: opts.eventId } : undefined;
    for (const ev of convertEvents) {
      if (eventOpts) {
        window.fbq?.("track", ev, payload, eventOpts);
      } else {
        window.fbq?.("track", ev, payload);
      }
    }
  }

  if (ttIds.length > 0) {
    const ttEvents =
      cfg.convertTiktokEvents && cfg.convertTiktokEvents.length > 0
        ? cfg.convertTiktokEvents
        : ["SubmitForm"];
    for (const ev of ttEvents) {
      window.ttq?.track?.(ev, {
        ...(opts.contentName ? { content_name: opts.contentName } : {}),
        ...(opts.value !== undefined && opts.value > 0
          ? { value: opts.value, currency: opts.currency ?? "IDR" }
          : {}),
      });
    }
  }

  if (cfg.ga4MeasurementId && window.gtag) {
    window.gtag("event", "generate_lead", {
      content_name: opts.contentName,
      ...(opts.value !== undefined && opts.value > 0
        ? { value: opts.value, currency: opts.currency ?? "IDR" }
        : {}),
    });
  }
}
