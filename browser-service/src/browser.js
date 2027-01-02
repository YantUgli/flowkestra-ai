import crypto from "node:crypto";
import { chromium } from "playwright-core";
import {
  REFUSAL_HEADER,
  ServiceError,
  createProxy,
  isPublicAddress,
  resolveAddress,
} from "./network.js";

const VIEWPORT_WIDTH = 1280;
const VIEWPORT_HEIGHT = 800;
const MAX_SCREENSHOT_HEIGHT = 4000;
const MAX_JPEG_BYTES = 2_500_000;
const MAX_PDF_BYTES = 3_000_000;
const MAX_CONCURRENT_PDFS = 2;
const MAX_TITLE_CHARS = 300;
const MAX_TEXT_CHARS = 12_000;
const NAV_TIMEOUT_MS = 20_000;
const ACTION_SETTLE_DELAY_MS = 400;
const ACTION_DCL_TIMEOUT_MS = 10_000;
const SETTLE_LOAD_TIMEOUT_MS = 3_000;
const SETTLE_IDLE_TIMEOUT_MS = 1_500;
const PDF_CONTENT_TIMEOUT_MS = 12_000;
const PDF_IDLE_TIMEOUT_MS = 3_000;
const SCREENSHOT_TIMEOUT_MS = 8_000;
const BAND_IMAGES_TIMEOUT_MS = 600;
const BAND_SETTLE_MS = 150;
const SLOT_WAIT_MS = 10_000;
const SLOT_POLL_MS = 200;
const MAX_HISTORY = 20;

function sleep(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

function isHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function validateNavigationUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ServiceError("URL_TIDAK_SESUAI");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ServiceError("URL_TIDAK_SESUAI");
  }
  if (parsed.username || parsed.password) {
    throw new ServiceError("URL_TIDAK_SESUAI");
  }
  return parsed;
}

function normalizeTitle(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TITLE_CHARS);
}

function normalizeText(value) {
  return String(value ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]*\n+/g, "\n\n")
    .trim()
    .slice(0, MAX_TEXT_CHARS);
}

async function withDeadline(ms, task, onTimeout) {
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      if (onTimeout) onTimeout();
      reject(new ServiceError("HALAMAN_LAMBAT"));
    }, ms);
    timer.unref();
  });

  const work = Promise.resolve().then(task);
  // Cegah unhandledRejection kalau tugas yang sudah melewati batas waktu baru gagal belakangan.
  work.catch(() => {});

  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

async function settlePage(page) {
  await page.waitForLoadState("load", { timeout: SETTLE_LOAD_TIMEOUT_MS }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: SETTLE_IDLE_TIMEOUT_MS }).catch(() => {});
}

/** Dijalankan di halaman. Elemen sticky dikembalikan ke tempat asalnya supaya tidak terulang di setiap bagian foto. */
function releaseSticky() {
  const held = [];
  for (const el of document.querySelectorAll("body *")) {
    const { position } = getComputedStyle(el);
    if (position !== "fixed" && position !== "sticky") continue;
    held.push({ el, position, style: el.getAttribute("style") });
    if (position === "sticky") {
      el.style.setProperty("position", "relative", "important");
      el.style.setProperty("inset", "auto", "important");
    }
  }
  return held;
}

/** Dijalankan di halaman. Elemen fixed cukup tampil di bagian pertama. */
function hideFixed(held) {
  for (const { el, position } of held) {
    if (position === "fixed") el.style.setProperty("visibility", "hidden", "important");
  }
}

function restoreStyles(held) {
  for (const { el, style } of held) {
    if (style === null) el.removeAttribute("style");
    else el.setAttribute("style", style);
  }
}

/** Dijalankan di halaman. Gambar yang baru dimuat saat digulir ditunggu sebentar. */
async function scrollToBand({ top, imagesMs, settleMs }) {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  window.scrollTo({ top, behavior: "instant" });
  await wait(settleMs);
  const pending = [...document.images].filter((img) => {
    const box = img.getBoundingClientRect();
    return !img.complete && box.bottom > 0 && box.top < window.innerHeight;
  });
  const loaded = pending.map(
    (img) =>
      new Promise((resolve) => {
        img.addEventListener("load", resolve, { once: true });
        img.addEventListener("error", resolve, { once: true });
      }),
  );
  await Promise.race([Promise.all(loaded), wait(imagesMs)]);
  return window.scrollY;
}

async function gotoWithRetry(page, url, isDead) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (isDead()) throw new ServiceError("HALAMAN_LAMBAT");
    try {
      const response = await page.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: NAV_TIMEOUT_MS,
      });
      const refusal = response?.headers()[REFUSAL_HEADER];
      if (refusal) {
        throw new ServiceError(refusal === "ALAMAT_DIBLOKIR" ? refusal : "HALAMAN_GAGAL");
      }
      return;
    } catch (err) {
      if (isDead()) throw new ServiceError("HALAMAN_LAMBAT");
      if (err instanceof ServiceError) throw err;
      const msg = err?.message ?? "";
      // Halaman sebelumnya bisa sedang pindah sendiri dan membatalkan navigasi ini.
      if (attempt === 0 && /interrupted by another navigation|ERR_ABORTED/.test(msg)) {
        await sleep(300);
        continue;
      }
      if (err?.name === "TimeoutError" || msg.includes("Timeout")) {
        if (isHttpUrl(page.url())) {
          return;
        }
        throw new ServiceError("HALAMAN_LAMBAT", err);
      }
      throw new ServiceError("HALAMAN_GAGAL", err);
    }
  }
}

function isMainNavigation(page, request) {
  try {
    return request.isNavigationRequest() && request.frame() === page.mainFrame();
  } catch {
    // frame() melempar galat kalau permintaannya lebih dulu ada daripada frame-nya.
    return false;
  }
}

/** Menunggu halaman tujuan. Tanpa ini, tautan ke server yang lambat menghasilkan foto halaman lama. */
function watchNavigation(page) {
  let latest = null;
  const onRequest = (request) => {
    if (isMainNavigation(page, request)) latest = request;
  };
  page.on("request", onRequest);
  return {
    async settle() {
      const giveUp = sleep(ACTION_DCL_TIMEOUT_MS);
      let waited = null;
      // Setiap redirect adalah permintaan baru, jadi diulang sampai yang terakhir selesai.
      while (latest !== waited) {
        waited = latest;
        await Promise.race([waited.response().then((res) => res?.finished()).catch(() => {}), giveUp]);
      }
    },
    stop: () => page.off("request", onRequest),
  };
}

function capturePopupUrl(popupPage) {
  let done = false;
  let resolveUrl;
  const promise = new Promise((resolve) => {
    resolveUrl = (url) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(url);
    };
  });

  const timer = setTimeout(() => resolveUrl(null), 1_000);
  timer.unref();

  const inspect = (candidate) => {
    if (isHttpUrl(candidate)) {
      resolveUrl(candidate);
    }
  };

  inspect(popupPage.url());
  popupPage.on("request", (req) => {
    if (isMainNavigation(popupPage, req)) {
      inspect(req.url());
    }
  });
  popupPage.on("framenavigated", (frame) => {
    if (frame === popupPage.mainFrame()) {
      inspect(frame.url());
    }
  });
  popupPage.once("close", () => resolveUrl(null));

  return promise.then(async (url) => {
    await popupPage.close().catch(() => {});
    return url;
  });
}

/** Dijalankan di halaman. Benar kalau kursor sedang berada di isian teks. */
function isTextFieldFocused() {
  const element = document.activeElement;
  if (!element) return false;
  if (element.isContentEditable || element.tagName === "TEXTAREA") return true;
  const buttons = ["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"];
  return element.tagName === "INPUT" && !buttons.includes(element.type);
}

async function clickAt(page, x, y) {
  const scrollY = await page.evaluate((targetY) => {
    // Layar pertama difoto dari posisi paling atas, lengkap dengan elemen fixed-nya.
    const top = targetY < window.innerHeight ? 0 : targetY - window.innerHeight / 2;
    window.scrollTo({ top, behavior: "instant" });
    return window.scrollY;
  }, y);
  await page.mouse.click(x, y - (Number(scrollY) || 0));
}

/** Menyesuaikan riwayat halaman sesi dengan alamat yang sekarang terbuka. */
function recordHistory(session, action, url) {
  const { history } = session;
  if (action === "back" && history[session.index - 1] !== undefined && history[session.index] !== url) {
    session.index -= 1;
    history[session.index] = url;
  } else if (action === "forward" && history[session.index + 1] !== undefined && history[session.index] !== url) {
    session.index += 1;
    history[session.index] = url;
  } else if (history[session.index] !== url) {
    history.splice(session.index + 1, history.length, url);
    if (history.length > MAX_HISTORY) history.shift();
    session.index = history.length - 1;
  }
}

export function createBrowserManager({
  resumeCodec,
  isAllowed = isPublicAddress,
  ports = [80, 443],
  maxSessions = 4,
  evictAfterMs = 0,
  idleMs = 600_000,
  operationTimeoutMs = 40_000,
  sandbox = true,
  executablePath = undefined,
} = {}) {
  const sessions = new Map();
  const queues = new Map();

  let closed = false;
  let proxy = null;
  let proxyUrl = null;
  let proxyPromise = null;
  let browser = null;
  let browserPromise = null;
  let activePdfs = 0;

  const idleIntervalMs = Math.min(30_000, Math.max(1_000, Math.floor(idleMs / 4)));
  const idleTimer = setInterval(() => {
    const now = Date.now();
    for (const [id, session] of sessions) {
      if (!session.busy && now - session.lastUsed >= idleMs) {
        sessions.delete(id);
        session.dead = true;
        session.context?.close().catch(() => {});
      }
    }
  }, idleIntervalMs);
  idleTimer.unref();

  async function ensureProxy() {
    if (proxyUrl) return proxyUrl;
    if (!proxyPromise) {
      proxyPromise = new Promise((resolve, reject) => {
        const srv = createProxy({ isAllowed, ports });
        srv.once("error", (err) => {
          proxyPromise = null;
          reject(err);
        });
        srv.listen(0, "127.0.0.1", () => {
          proxy = srv;
          const addr = srv.address();
          proxyUrl = `http://127.0.0.1:${addr.port}`;
          resolve(proxyUrl);
        });
      });
    }
    return proxyPromise;
  }

  function resetBrowser(targetBrowser) {
    if (browser === targetBrowser) {
      browser = null;
      browserPromise = null;
      for (const session of sessions.values()) {
        session.dead = true;
      }
      sessions.clear();
    }
  }

  async function ensureBrowser() {
    if (closed) {
      throw new ServiceError("BROWSER_GALAT");
    }
    if (browser && browser.isConnected()) {
      return browser;
    }
    if (!browserPromise) {
      browserPromise = (async () => {
        const serverUrl = await ensureProxy();
        const launchOptions = {
          headless: true,
          chromiumSandbox: sandbox,
          // Paksa alamat loopback tetap melewati proxy agar filter berlaku untuk semua alamat.
          proxy: { server: serverUrl, bypass: "<-loopback>" },
          // WebRTC memakai UDP yang tidak lewat proxy, jadi bisa mencapai jaringan internal.
          args: ["--force-webrtc-ip-handling-policy=disable_non_proxied_udp"],
        };
        if (executablePath) {
          launchOptions.executablePath = executablePath;
        }
        const instance = await chromium.launch(launchOptions);
        instance.on("disconnected", () => resetBrowser(instance));
        browser = instance;
        return instance;
      })().catch((err) => {
        browser = null;
        browserPromise = null;
        throw err;
      });
    }
    return browserPromise;
  }

  async function runInQueue(sessionId, fn) {
    const prev = queues.get(sessionId) ?? Promise.resolve();
    let release;
    const current = new Promise((resolve) => {
      release = resolve;
    });
    const tail = prev.then(() => current);
    queues.set(sessionId, tail);

    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (queues.get(sessionId) === tail) {
        queues.delete(sessionId);
      }
    }
  }

  function reserveSessionSlot(sessionId) {
    const existing = sessions.get(sessionId);
    if (existing && !existing.dead) {
      existing.busy = true;
      existing.lastUsed = Date.now();
      return { session: existing, isNew: false };
    }

    let victim = null;
    if (sessions.size >= maxSessions) {
      const now = Date.now();
      for (const candidate of sessions.values()) {
        if (!candidate.busy && now - candidate.lastUsed >= evictAfterMs) {
          if (!victim || candidate.lastUsed < victim.lastUsed) {
            victim = candidate;
          }
        }
      }
      if (!victim) {
        throw new ServiceError("BROWSER_PENUH");
      }
      sessions.delete(victim.id);
      victim.dead = true;
      victim.context?.close().catch(() => {});
    }

    const session = {
      id: sessionId,
      context: null,
      page: null,
      busy: true,
      dead: false,
      lastUsed: Date.now(),
      popupTasks: [],
      version: null,
      history: [],
      index: -1,
      focus: null,
      // Riwayat Chrome kosong di sesi yang dilanjutkan, jadi mundur dan maju memakai `history`.
      resumed: false,
    };
    sessions.set(sessionId, session);
    return { session, isNew: true };
  }

  /** Sesi di memori hanya dipakai kalau masih yang terbaru. Container lain bisa saja sudah melanjutkannya. */
  async function claimSession(sessionId, resume) {
    const local = sessions.get(sessionId);
    if (local && resume && local.version !== resume.version) killSession(local);

    const giveUpAt = Date.now() + SLOT_WAIT_MS;
    for (;;) {
      try {
        return reserveSessionSlot(sessionId);
      } catch (err) {
        const someoneIsBusy = Array.from(sessions.values()).some((candidate) => candidate.busy);
        if (!someoneIsBusy || Date.now() >= giveUpAt) throw err;
        await sleep(SLOT_POLL_MS);
      }
    }
  }

  async function restoreCookies(context, cookies) {
    try {
      await context.addCookies(cookies);
    } catch {
      // Satu cookie yang ditolak tidak boleh menghilangkan cookie lainnya.
      for (const cookie of cookies) await context.addCookies([cookie]).catch(() => {});
    }
  }

  async function initSession(session, resume = null) {
    const instance = await ensureBrowser();
    if (session.dead) throw new ServiceError("HALAMAN_LAMBAT");

    const context = await instance.newContext({
      viewport: { width: VIEWPORT_WIDTH, height: VIEWPORT_HEIGHT },
      locale: "id-ID",
      timezoneId: "Asia/Jakarta",
      acceptDownloads: false,
      serviceWorkers: "block",
    });

    if (session.dead) {
      context.close().catch(() => {});
      throw new ServiceError("HALAMAN_LAMBAT");
    }

    const page = await context.newPage();
    if (session.dead) {
      context.close().catch(() => {});
      throw new ServiceError("HALAMAN_LAMBAT");
    }

    context.on("page", (extra) => {
      if (extra === page) return;
      const task = capturePopupUrl(extra);
      session.popupTasks.push(task);
    });

    // Tab yang crash atau tertutup tidak bisa dipakai lagi. Permintaan berikutnya membuat sesi baru.
    page.once("crash", () => killSession(session));
    page.once("close", () => killSession(session));

    session.context = context;
    session.page = page;

    if (resume) {
      session.resumed = true;
      session.history = resume.history;
      session.index = resume.index;
      session.focus = resume.focus;
      await restoreCookies(context, resume.cookies);
    }
  }

  async function openPage(session, rawUrl, isDead) {
    const parsed = validateNavigationUrl(rawUrl);
    await resolveAddress(parsed.hostname, isAllowed);
    await gotoWithRetry(session.page, parsed.href, isDead);
    await settlePage(session.page);
  }

  /** Foto halaman beserta catatan untuk melanjutkan sesi ini di tempat lain. */
  async function finish(session, payload, isDead) {
    const { page, context } = session;
    const before = session.history[session.index];
    const inTextField = await page.evaluate(isTextFieldFocused).catch(() => false);
    const snapshot = await takeSnapshot(page, isDead);

    recordHistory(session, payload.action, snapshot.url);
    if (!inTextField || snapshot.url !== before) {
      session.focus = null;
    } else if (payload.action === "click") {
      session.focus = { x: payload.x, y: payload.y };
    }

    session.version = crypto.randomUUID();
    const resume = resumeCodec.seal(session.id, {
      version: session.version,
      history: session.history,
      index: session.index,
      focus: session.focus,
      cookies: await context.cookies().catch(() => []),
    });
    return { ...snapshot, resume };
  }

  function killSession(session) {
    if (session.dead) return;
    session.dead = true;
    if (sessions.get(session.id) === session) {
      sessions.delete(session.id);
    }
    session.context?.close().catch(() => {});
  }

  async function closeExtraPages(session) {
    if (!session.context || session.dead) return;
    for (const p of session.context.pages()) {
      if (p !== session.page) {
        await p.close().catch(() => {});
      }
    }
  }

  async function takeSnapshot(page, isDead) {
    try {
      return await captureSnapshot(page, isDead);
    } catch (err) {
      if (err instanceof ServiceError || isDead()) throw err;
      // Halaman sering pindah sendiri lewat JavaScript tepat saat difoto.
      await settlePage(page);
      return captureSnapshot(page, isDead);
    }
  }

  /**
   * Foto dari atas sampai `height`, diambil per layar lalu disusun. `fullPage` tidak dipakai: di sebagian
   * halaman (misalnya artikel Wikipedia yang panjang) Chrome macet, dan tab itu tidak pulih lagi.
   */
  async function photograph(page, height) {
    const bands = [];
    const startY = await page.evaluate(() => window.scrollY);
    const held = await page.evaluateHandle(releaseSticky);
    try {
      for (let top = 0; top < height; top += VIEWPORT_HEIGHT) {
        const y = await page.evaluate(scrollToBand, {
          top: Math.min(top, height - VIEWPORT_HEIGHT),
          imagesMs: BAND_IMAGES_TIMEOUT_MS,
          settleMs: BAND_SETTLE_MS,
        });
        const image = await page.screenshot({ type: "jpeg", quality: 90, timeout: SCREENSHOT_TIMEOUT_MS });
        bands.push({ top: Number(y) || 0, image });
        if (top === 0) await held.evaluate(hideFixed);
      }
    } finally {
      await held.evaluate(restoreStyles).catch(() => {});
      await page
        .evaluate((top) => window.scrollTo({ top, behavior: "instant" }), startY)
        .catch(() => {});
      await held.dispose().catch(() => {});
    }
    return composeBands(bands, height);
  }

  async function composeBands(bands, height) {
    const images = bands.map(
      ({ top, image }) =>
        `<img style="position:absolute;left:0;top:${top}px" src="data:image/jpeg;base64,${image.toString("base64")}">`,
    );
    const instance = await ensureBrowser();
    const context = await instance.newContext({
      viewport: { width: VIEWPORT_WIDTH, height },
      javaScriptEnabled: false,
    });
    try {
      const sheet = await context.newPage();
      await sheet.setContent(`<body style="margin:0;overflow:hidden">${images.join("")}`, { waitUntil: "load" });
      const options = { type: "jpeg", timeout: SCREENSHOT_TIMEOUT_MS };
      const photo = await sheet.screenshot({ ...options, quality: 70 });
      return photo.length > MAX_JPEG_BYTES ? await sheet.screenshot({ ...options, quality: 40 }) : photo;
    } finally {
      await context.close().catch(() => {});
    }
  }

  async function captureSnapshot(page, isDead) {
    if (isDead()) throw new ServiceError("HALAMAN_LAMBAT");
    if (!isHttpUrl(page.url())) {
      throw new ServiceError("HALAMAN_GAGAL");
    }

    const raw = await page.evaluate(() => ({
      title: String(document.title ?? ""),
      text: String(document.body?.innerText ?? ""),
      scrollHeight: Number(document.documentElement?.scrollHeight ?? 800),
    }));

    const title = normalizeTitle(raw?.title);
    const text = normalizeText(raw?.text);
    const rawHeight = Number(raw?.scrollHeight);
    const height = Number.isFinite(rawHeight)
      ? Math.min(MAX_SCREENSHOT_HEIGHT, Math.max(VIEWPORT_HEIGHT, Math.round(rawHeight)))
      : VIEWPORT_HEIGHT;

    const buffer = await photograph(page, height);

    return {
      url: page.url(),
      title,
      text,
      screenshot_data_url: `data:image/jpeg;base64,${buffer.toString("base64")}`,
      viewport: { width: VIEWPORT_WIDTH, height },
    };
  }

  async function navigate(sessionId, rawUrl, resumeToken) {
    const parsed = validateNavigationUrl(rawUrl);
    await resolveAddress(parsed.hostname, isAllowed);
    const resume = resumeCodec.open(sessionId, resumeToken);

    return runInQueue(sessionId, async () => {
      const { session, isNew } = await claimSession(sessionId, resume);
      const isDead = () => session.dead;

      try {
        return await withDeadline(
          operationTimeoutMs,
          async () => {
            if (isNew) {
              await initSession(session, resume);
            }
            session.popupTasks = [];
            await gotoWithRetry(session.page, parsed.href, isDead);
            await settlePage(session.page);
            await closeExtraPages(session);
            return finish(session, { action: "navigate" }, isDead);
          },
          () => killSession(session),
        );
      } catch (err) {
        if (isNew && !session.page) {
          killSession(session);
        }
        throw err;
      } finally {
        session.busy = false;
        session.lastUsed = Date.now();
      }
    });
  }

  async function act(sessionId, payload, resumeToken) {
    const resume = resumeCodec.open(sessionId, resumeToken);
    if (!sessions.has(sessionId) && !resume) {
      throw new ServiceError("SESI_BERAKHIR");
    }

    return runInQueue(sessionId, async () => {
      const current = sessions.get(sessionId);
      if (!resume && (!current || current.dead || !current.page)) {
        throw new ServiceError("SESI_BERAKHIR");
      }

      const { session, isNew } = await claimSession(sessionId, resume);
      session.popupTasks = [];
      const isDead = () => session.dead;
      const { action } = payload;
      let navigation = null;

      try {
        return await withDeadline(
          operationTimeoutMs,
          async () => {
            if (isNew) await initSession(session, resume);
            const { page } = session;

            if (session.resumed && (action === "back" || action === "forward")) {
              const target = session.index + (action === "back" ? -1 : 1);
              await openPage(session, session.history[target] ?? session.history[session.index], isDead);
              await closeExtraPages(session);
              return finish(session, payload, isDead);
            }

            if (isNew) {
              await openPage(session, session.history[session.index], isDead);
              if (action === "type" && session.focus) {
                await clickAt(page, session.focus.x, session.focus.y);
              }
            }

            navigation = watchNavigation(page);
            switch (action) {
              case "click": {
                await clickAt(page, payload.x, payload.y);
                break;
              }
              case "type": {
                await page.keyboard.type(payload.text);
                if (payload.submit) {
                  await page.keyboard.press("Enter");
                }
                break;
              }
              case "scroll": {
                await page.mouse.move(VIEWPORT_WIDTH / 2, VIEWPORT_HEIGHT / 2);
                await page.mouse.wheel(0, payload.delta_y);
                break;
              }
              case "back": {
                await page
                  .goBack({ waitUntil: "domcontentloaded", timeout: ACTION_DCL_TIMEOUT_MS })
                  .catch(() => {});
                if (!isHttpUrl(page.url())) {
                  await page
                    .goForward({ waitUntil: "domcontentloaded", timeout: ACTION_DCL_TIMEOUT_MS })
                    .catch(() => {});
                }
                break;
              }
              case "forward": {
                await page
                  .goForward({ waitUntil: "domcontentloaded", timeout: ACTION_DCL_TIMEOUT_MS })
                  .catch(() => {});
                break;
              }
              case "reload": {
                // Sesi yang baru dilanjutkan sudah memuat halamannya dari awal.
                if (isNew) break;
                await page
                  .reload({ waitUntil: "domcontentloaded", timeout: ACTION_DCL_TIMEOUT_MS })
                  .catch(() => {});
                break;
              }
              default:
                throw new ServiceError("PERMINTAAN_TIDAK_SAH");
            }

            await sleep(ACTION_SETTLE_DELAY_MS);

            let popupUrl = null;
            if (session.popupTasks.length > 0) {
              const tasks = session.popupTasks.splice(0);
              const urls = await Promise.all(tasks);
              for (const candidate of urls) {
                if (candidate && isHttpUrl(candidate)) {
                  popupUrl = candidate;
                }
              }
            }

            await closeExtraPages(session);

            if (popupUrl) {
              const parsed = validateNavigationUrl(popupUrl);
              await resolveAddress(parsed.hostname, isAllowed);
              await gotoWithRetry(page, parsed.href, isDead);
              await settlePage(page);
            } else {
              await navigation.settle();
              await page
                .waitForLoadState("domcontentloaded", { timeout: ACTION_DCL_TIMEOUT_MS })
                .catch(() => {});
              await settlePage(page);
            }

            await closeExtraPages(session);
            return finish(session, payload, isDead);
          },
          () => killSession(session),
        );
      } catch (err) {
        if (isNew && !session.page) {
          killSession(session);
        }
        throw err;
      } finally {
        navigation?.stop();
        session.busy = false;
        session.lastUsed = Date.now();
      }
    });
  }

  async function renderPdf(html) {
    if (activePdfs >= MAX_CONCURRENT_PDFS) {
      throw new ServiceError("BROWSER_PENUH");
    }
    activePdfs += 1;

    let context = null;
    let dead = false;
    const closeContext = () => {
      if (context) {
        const ctx = context;
        context = null;
        return ctx.close().catch(() => {});
      }
      return Promise.resolve();
    };

    try {
      return await withDeadline(
        operationTimeoutMs,
        async () => {
          const instance = await ensureBrowser();
          if (dead) throw new ServiceError("HALAMAN_LAMBAT");

          context = await instance.newContext({
            javaScriptEnabled: false,
            acceptDownloads: false,
            serviceWorkers: "block",
          });
          if (dead) {
            closeContext();
            throw new ServiceError("HALAMAN_LAMBAT");
          }

          const page = await context.newPage();
          try {
            await page.setContent(html, { waitUntil: "load", timeout: PDF_CONTENT_TIMEOUT_MS });
          } catch (err) {
            if (dead) throw new ServiceError("HALAMAN_LAMBAT");
            const msg = err?.message ?? "";
            if (err?.name !== "TimeoutError" && !msg.includes("Timeout")) {
              throw new ServiceError("HALAMAN_GAGAL", err);
            }
          }

          // Font dari stylesheet bisa baru diminta sesudah "load".
          await page.waitForLoadState("networkidle", { timeout: PDF_IDLE_TIMEOUT_MS }).catch(() => {});

          if (dead) throw new ServiceError("HALAMAN_LAMBAT");
          await page.emulateMedia({ media: "print" });
          const pdf = await page.pdf({
            format: "A4",
            printBackground: true,
            preferCSSPageSize: true,
            margin: { top: 0, right: 0, bottom: 0, left: 0 },
          });

          if (pdf.length > MAX_PDF_BYTES) {
            throw new ServiceError("TERLALU_BESAR");
          }

          return { pdf_base64: pdf.toString("base64") };
        },
        () => {
          dead = true;
          closeContext();
        },
      );
    } finally {
      activePdfs -= 1;
      await closeContext();
    }
  }

  async function close() {
    closed = true;
    clearInterval(idleTimer);

    const sessionList = Array.from(sessions.values());
    sessions.clear();
    await Promise.all(
      sessionList.map((session) => {
        session.dead = true;
        return session.context?.close().catch(() => {});
      }),
    );

    const currentBrowser = browser ?? (await browserPromise?.catch(() => null));
    browser = null;
    browserPromise = null;
    if (currentBrowser) {
      await currentBrowser.close().catch(() => {});
    }

    if (proxy) {
      const currentProxy = proxy;
      proxy = null;
      proxyUrl = null;
      proxyPromise = null;
      await new Promise((resolve) => currentProxy.close(() => resolve()));
    }
  }

  return { navigate, act, renderPdf, close };
}
