import crypto from "node:crypto";
import http from "node:http";
import { createBrowserManager } from "./browser.js";
import { ServiceError, isPublicAddress } from "./network.js";
import { MAX_RESUME_CHARS, createResumeCodec } from "./resume.js";

const MAX_BODY_BYTES = 1_048_576;
const MIN_SECRET_LENGTH = 32;
const ALLOWED_ACTIONS = new Set(["click", "type", "scroll", "back", "forward", "reload"]);

const ERRORS = {
  TIDAK_BERWENANG: { status: 401, pesan: "Kunci layanan browser tidak cocok." },
  TIDAK_DITEMUKAN: { status: 404, pesan: "Alamat layanan tidak ada." },
  SESI_BERAKHIR: { status: 409, pesan: "Sesi browser sudah berakhir. Buka lagi halamannya." },
  TERLALU_BESAR: { status: 413, pesan: "Isinya terlalu besar." },
  PERMINTAAN_TIDAK_SAH: { status: 422, pesan: "Permintaan tidak sah." },
  URL_TIDAK_SESUAI: {
    status: 422,
    pesan: "Alamat halaman tidak bisa dipakai. Pakai alamat http atau https.",
  },
  ALAMAT_DIBLOKIR: { status: 422, pesan: "Alamat di jaringan internal tidak bisa dibuka." },
  ALAMAT_TIDAK_DITEMUKAN: {
    status: 422,
    pesan: "Alamat itu tidak ditemukan. Periksa lagi ejaannya.",
  },
  BROWSER_GALAT: { status: 500, pesan: "Browser di server mengalami gangguan. Coba lagi." },
  HALAMAN_GAGAL: {
    status: 502,
    pesan: "Halaman itu tidak bisa dibuka. Coba lagi atau pakai alamat lain.",
  },
  BROWSER_PENUH: {
    status: 503,
    pesan: "Browser sedang dipakai banyak orang. Coba lagi sebentar.",
  },
  HALAMAN_LAMBAT: { status: 504, pesan: "Halaman itu terlalu lama terbuka. Coba lagi." },
};

function sendJson(res, status, payload) {
  if (res.headersSent) {
    if (!res.destroyed) res.destroy();
    return;
  }
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": String(Buffer.byteLength(body)),
  });
  res.end(body);
}

function sendError(res, code) {
  const entry = ERRORS[code] ?? ERRORS.BROWSER_GALAT;
  const resolvedCode = ERRORS[code] ? code : "BROWSER_GALAT";
  sendJson(res, entry.status, {
    error: {
      kode: resolvedCode,
      pesan: entry.pesan,
    },
  });
}

function digestSecret(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function isAuthorized(req, expectedDigest) {
  const header = req.headers.authorization;
  if (typeof header !== "string") return false;
  const match = /^Bearer (.+)$/.exec(header);
  if (!match) return false;
  const actualDigest = digestSecret(match[1]);
  return crypto.timingSafeEqual(expectedDigest, actualDigest);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    req.on("data", (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.resume();
        fail(new ServiceError("TERLALU_BESAR"));
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (settled) return;
      settled = true;
      if (total === 0) {
        reject(new ServiceError("PERMINTAAN_TIDAK_SAH"));
        return;
      }
      let parsed;
      try {
        parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        reject(new ServiceError("PERMINTAAN_TIDAK_SAH"));
        return;
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        reject(new ServiceError("PERMINTAAN_TIDAK_SAH"));
        return;
      }
      resolve(parsed);
    });

    req.on("error", () => fail(new ServiceError("PERMINTAAN_TIDAK_SAH")));
  });
}

function isNonEmptyString(value, maxLength) {
  return typeof value === "string" && value.length >= 1 && value.length <= maxLength;
}

function validateResume(body) {
  if (body.resume === undefined || body.resume === null) return null;
  if (!isNonEmptyString(body.resume, MAX_RESUME_CHARS)) {
    throw new ServiceError("PERMINTAAN_TIDAK_SAH");
  }
  return body.resume;
}

function validateNavigate(body) {
  if (!isNonEmptyString(body.session_id, 300) || !isNonEmptyString(body.url, 2_000)) {
    throw new ServiceError("PERMINTAAN_TIDAK_SAH");
  }
  return { sessionId: body.session_id, url: body.url, resume: validateResume(body) };
}

function validateAct(body) {
  if (!isNonEmptyString(body.session_id, 300)) {
    throw new ServiceError("PERMINTAAN_TIDAK_SAH");
  }
  if (typeof body.action !== "string" || !ALLOWED_ACTIONS.has(body.action)) {
    throw new ServiceError("PERMINTAAN_TIDAK_SAH");
  }

  const payload = { action: body.action };
  if (body.action === "click") {
    if (
      typeof body.x !== "number" ||
      !Number.isFinite(body.x) ||
      body.x < 0 ||
      body.x > 1280 ||
      typeof body.y !== "number" ||
      !Number.isFinite(body.y) ||
      body.y < 0 ||
      body.y > 4000
    ) {
      throw new ServiceError("PERMINTAAN_TIDAK_SAH");
    }
    payload.x = body.x;
    payload.y = body.y;
  } else if (body.action === "type") {
    if (!isNonEmptyString(body.text, 2_000)) {
      throw new ServiceError("PERMINTAAN_TIDAK_SAH");
    }
    if (body.submit !== undefined && typeof body.submit !== "boolean") {
      throw new ServiceError("PERMINTAAN_TIDAK_SAH");
    }
    payload.text = body.text;
    payload.submit = body.submit ?? false;
  } else if (body.action === "scroll") {
    if (typeof body.delta_y !== "number" || !Number.isFinite(body.delta_y)) {
      throw new ServiceError("PERMINTAAN_TIDAK_SAH");
    }
    payload.delta_y = Math.max(-4_000, Math.min(4_000, body.delta_y));
  }

  return { sessionId: body.session_id, payload, resume: validateResume(body) };
}

function validatePdf(body) {
  if (!isNonEmptyString(body.html, 480_000)) {
    throw new ServiceError("PERMINTAAN_TIDAK_SAH");
  }
  return { html: body.html };
}

export function createService(options = {}) {
  const {
    secret,
    isAllowed = isPublicAddress,
    ports = [80, 443],
    maxSessions = 4,
    evictAfterMs = 0,
    idleMs = 600_000,
    operationTimeoutMs = 40_000,
    sandbox = true,
    executablePath = undefined,
  } = options;

  if (typeof secret !== "string" || secret.length < MIN_SECRET_LENGTH) {
    throw new Error("BROWSER_SERVICE_SECRET harus berupa teks minimal 32 karakter.");
  }

  const expectedDigest = digestSecret(secret);
  const browser = createBrowserManager({
    resumeCodec: createResumeCodec(secret),
    isAllowed,
    ports,
    maxSessions,
    evictAfterMs,
    idleMs,
    operationTimeoutMs,
    sandbox,
    executablePath,
  });

  const server = http.createServer(async (req, res) => {
    const startMs = performance.now();
    // Tidak memakai new URL: alamat seperti "//" membuatnya gagal dan mematikan proses.
    const path = (req.url ?? "/").split("?", 1)[0];
    const method = req.method ?? "GET";

    res.once("finish", () => {
      console.log(`${method} ${path} ${res.statusCode} ${Math.round(performance.now() - startMs)}ms`);
    });

    try {
      if (method === "GET" && path === "/sehat") {
        sendJson(res, 200, { status: "ok" });
        return;
      }

      if (
        method !== "POST" ||
        (path !== "/sessions/navigate" && path !== "/sessions/act" && path !== "/pdf")
      ) {
        sendError(res, "TIDAK_DITEMUKAN");
        return;
      }

      if (!isAuthorized(req, expectedDigest)) {
        sendError(res, "TIDAK_BERWENANG");
        return;
      }

      const body = await readJsonBody(req);

      if (path === "/sessions/navigate") {
        const { sessionId, url: targetUrl, resume } = validateNavigate(body);
        const snapshot = await browser.navigate(sessionId, targetUrl, resume);
        sendJson(res, 200, snapshot);
      } else if (path === "/sessions/act") {
        const { sessionId, payload, resume } = validateAct(body);
        const snapshot = await browser.act(sessionId, payload, resume);
        sendJson(res, 200, snapshot);
      } else {
        const { html } = validatePdf(body);
        const result = await browser.renderPdf(html);
        sendJson(res, 200, result);
      }
    } catch (err) {
      if (err instanceof ServiceError && ERRORS[err.code]) {
        sendError(res, err.code);
      } else {
        console.error(err);
        sendError(res, "BROWSER_GALAT");
      }
    }
  });

  async function listen(port = 0, host = "127.0.0.1") {
    return new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, host, () => {
        server.off("error", reject);
        const addr = server.address();
        resolve(typeof addr === "object" && addr ? addr.port : port);
      });
    });
  }

  async function close() {
    server.closeAllConnections?.();
    const serverClosed = server.listening
      ? new Promise((resolve) => server.close(() => resolve()))
      : Promise.resolve();
    await Promise.all([serverClosed, browser.close()]);
  }

  return { listen, close };
}
