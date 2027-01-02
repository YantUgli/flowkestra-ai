import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import dgram from "node:dgram";
import http from "node:http";
import net from "node:net";
import test from "node:test";
import { chromium } from "playwright-core";
import { createService } from "../src/server.js";

const SECRET = "rahasia-layanan-browser-untuk-pengujian-123456";

function readJpegSize(buf) {
  assert.equal(buf[0], 0xff, "JPEG SOI byte 0");
  assert.equal(buf[1], 0xd8, "JPEG SOI byte 1");
  let offset = 2;
  while (offset < buf.length - 8) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (buf[offset] === 0xff) offset += 1;
    const marker = buf[offset];
    offset += 1;
    if (
      marker === 0xd8 ||
      marker === 0xd9 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      continue;
    }
    const segmentLength = buf.readUInt16BE(offset);
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return {
        height: buf.readUInt16BE(offset + 3),
        width: buf.readUInt16BE(offset + 5),
      };
    }
    offset += segmentLength;
  }
  throw new Error("Penanda SOF JPEG tidak ditemukan.");
}

function decodeDataUrl(dataUrl) {
  const prefix = "data:image/jpeg;base64,";
  assert.ok(dataUrl.startsWith(prefix), "screenshot harus berupa JPEG data URL");
  return Buffer.from(dataUrl.slice(prefix.length), "base64");
}

async function requestJson(port, path, { method = "POST", token = SECRET, body } = {}) {
  const headers = {};
  if (token !== null) {
    headers.authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers["content-type"] = "application/json";
  }
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

function listenServer(server, port, host) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve(server.address().port);
    });
  });
}

function closeServer(server) {
  server.closeAllConnections?.();
  return new Promise((resolve) => server.close(() => resolve()));
}

/** Warna foto (merah, hijau, biru) di tengah lebar halaman, pada setiap tinggi yang diminta. */
async function colorsAt(dataUrl, heights) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    return await page.evaluate(
      async ({ src, ys }) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d");
        canvas.drawImage(image, 0, 0);
        return ys.map((y) => {
          const [red, green, blue] = canvas.getImageData(image.width / 2, y, 1, 1).data;
          return { [red]: "merah", [green]: "hijau", [blue]: "biru" }[Math.max(red, green, blue)];
        });
      },
      { src: dataUrl, ys: heights },
    );
  } finally {
    await browser.close();
  }
}

/** PID tab Chrome milik proses tes ini. */
function rendererPids() {
  const rows = execFileSync("ps", ["-eo", "pid,ppid,args"], { encoding: "utf8" })
    .split("\n")
    .map((line) => line.trim().split(/\s+/));
  const mine = new Set([String(process.pid)]);
  for (let size = 0; size !== mine.size; ) {
    size = mine.size;
    for (const [pid, ppid] of rows) if (mine.has(ppid)) mine.add(pid);
  }
  return rows.filter((row) => mine.has(row[0]) && row.includes("--type=renderer")).map((row) => Number(row[0]));
}

async function getClosedPort() {
  const temp = http.createServer();
  const port = await listenServer(temp, 0, "127.0.0.1");
  await closeServer(temp);
  return port;
}

test("browser service memenuhi semua kriteria penerimaan", async (t) => {
  const fixtureHits = [];
  let internalHits = 0;
  let reloadCount = 0;
  let submittedQuery = null;
  let scriptPingCount = 0;

  let fixturePort = 0;
  let udpPort = 0;
  let udpPackets = 0;

  const fixture = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? "/", `http://127.0.0.1:${fixturePort}`);
    fixtureHits.push(reqUrl.pathname);

    if (reqUrl.pathname === "/short") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html><head><title>Halaman Pendek</title></head><body><h1>Halo Dunia</h1></body></html>");
      return;
    }

    if (reqUrl.pathname === "/tall") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html>
        <html>
          <head>
            <title>Halaman Tinggi</title>
            <style>
              html { scroll-behavior: smooth; }
              body { margin: 0; height: 2500px; font-family: sans-serif; }
              #target-link { position: absolute; left: 40px; top: 1800px; width: 260px; height: 60px; display: block; background: #eee; }
            </style>
          </head>
          <body>
            <h1>Awal Tinggi</h1>
            <a id="target-link" href="/target">Buka Target</a>
          </body>
        </html>`);
      return;
    }

    if (reqUrl.pathname === "/target") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html><head><title>Target</title></head><body><h1>Sampai di Target</h1></body></html>");
      return;
    }

    if (reqUrl.pathname === "/form") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html>
        <html>
          <head><title>Formulir</title><style>body { margin: 0; }</style></head>
          <body>
            <form method="GET" action="/submitted">
              <input name="q" style="position:absolute;left:40px;top:40px;width:260px;height:40px" />
            </form>
          </body>
        </html>`);
      return;
    }

    if (reqUrl.pathname === "/submitted") {
      submittedQuery = reqUrl.searchParams.get("q");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><head><title>Terkirim</title></head><body><p>${submittedQuery ?? ""}</p></body></html>`);
      return;
    }

    if (reqUrl.pathname === "/links") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html>
        <html>
          <head><title>Tautan</title><style>body { margin: 0; } a { display: block; position: absolute; left: 40px; width: 240px; height: 50px; background: #ddd; }</style></head>
          <body>
            <a href="/second" style="top:40px">Halaman Kedua</a>
            <a href="/popup-target" target="_blank" style="top:120px">Tab Baru</a>
          </body>
        </html>`);
      return;
    }

    if (reqUrl.pathname === "/second") {
      reloadCount += 1;
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><head><title>Kedua</title></head><body><h1>Kunjungan ${reloadCount}</h1></body></html>`);
      return;
    }

    if (reqUrl.pathname === "/popup-target") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html><head><title>Popup</title></head><body><h1>Dari Tab Baru</h1></body></html>");
      return;
    }

    if (reqUrl.pathname === "/attack") {
      const internalBase = `127.0.0.2:${fixturePort}`;
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html>
        <html>
          <head><title>Uji Blokir</title></head>
          <body>
            <img src="http://${internalBase}/img.png" />
            <iframe src="http://${internalBase}/frame"></iframe>
            <script>
              fetch("http://${internalBase}/fetch").catch(() => {});
              try { new WebSocket("ws://${internalBase}/ws"); } catch {}
            </script>
            <p>Uji SSRF</p>
          </body>
        </html>`);
      return;
    }

    if (reqUrl.pathname === "/redirect-internal") {
      res.writeHead(302, { location: `http://127.0.0.2:${fixturePort}/redirected` });
      res.end();
      return;
    }

    if (reqUrl.pathname === "/sticky") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><title>Sticky</title><body style="margin:0;background:#00f">
        <header id="bar" style="position:sticky;top:0;height:60px;background:#f00"></header>
        <div onclick="document.title = bar.style.position + ' ' + this.style.visibility"
          style="position:fixed;bottom:0;width:100%;height:60px;background:#0f0"></div>
        <div style="height:2000px"></div>`);
      return;
    }

    if (reqUrl.pathname === "/slow-links") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end('<!doctype html><title>Awal</title><a href="/slow-redirect" style="display:block;height:100px">Lambat</a>');
      return;
    }

    if (reqUrl.pathname === "/slow-redirect") {
      setTimeout(() => {
        res.writeHead(302, { location: "/slow-target" });
        res.end();
      }, 900);
      return;
    }

    if (reqUrl.pathname === "/slow-target") {
      setTimeout(() => {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end("<!doctype html><title>Akhirnya</title>");
      }, 900);
      return;
    }

    if (reqUrl.pathname === "/webrtc") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><title>WebRTC</title><script>
        const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:127.0.0.2:${udpPort}" }] });
        pc.createDataChannel("x");
        pc.createOffer().then((offer) => pc.setLocalDescription(offer));
      </script>`);
      return;
    }

    if (reqUrl.pathname === "/js-redirect") {
      const wait = Number(reqUrl.searchParams.get("wait"));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><title>Pindah</title><script>
        onload = () => setTimeout(() => { location = "/target"; }, ${wait});
      </script>`);
      return;
    }

    if (reqUrl.pathname === "/bad-header") {
      // Ditulis langsung ke socket karena Node menolak mengirim header seperti ini.
      res.socket.end("HTTP/1.1 200 O\x01K\r\nX-Rusak: a\x01b\r\nContent-Type: text/html\r\n\r\n<title>Rusak</title>");
      return;
    }

    if (reqUrl.pathname === "/hang") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html><head><title>Hang</title></head><body><script>while (true) {}</script></body></html>");
      return;
    }

    if (reqUrl.pathname === "/pdf-ping") {
      scriptPingCount += 1;
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("ping");
      return;
    }

    if (reqUrl.pathname === "/race-a" || reqUrl.pathname === "/race-b") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><head><title>${reqUrl.pathname}</title></head><body><p>${reqUrl.pathname}</p></body></html>`);
      return;
    }

    res.writeHead(404);
    res.end("tidak ada");
  });

  fixturePort = await listenServer(fixture, 0, "127.0.0.1");

  const internalServer = http.createServer((_req, res) => {
    internalHits += 1;
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("rahasia");
  });
  internalServer.on("upgrade", (_req, socket) => {
    internalHits += 1;
    socket.destroy();
  });
  await listenServer(internalServer, fixturePort, "127.0.0.2");

  const udpServer = dgram.createSocket("udp4");
  udpServer.on("message", () => {
    udpPackets += 1;
  });
  udpPort = await new Promise((resolve) => {
    udpServer.bind(0, "127.0.0.2", () => resolve(udpServer.address().port));
  });

  const closedPort = await getClosedPort();

  const service = createService({
    secret: SECRET,
    isAllowed: (ip) => ip === "127.0.0.1",
    ports: [fixturePort, closedPort],
    maxSessions: 8,
    operationTimeoutMs: 3_500,
  });
  const servicePort = await service.listen(0, "127.0.0.1");

  const defaultService = createService({ secret: SECRET });
  const defaultPort = await defaultService.listen(0, "127.0.0.1");

  t.after(async () => {
    udpServer.close();
    await Promise.all([
      service.close(),
      defaultService.close(),
      closeServer(fixture),
      closeServer(internalServer),
    ]);
  });

  await t.test("1. autentikasi, /sehat, dan validasi panjang secret", async () => {
    assert.throws(() => createService({ secret: "pendek" }));

    const health = await requestJson(servicePort, "/sehat", { method: "GET", token: null });
    assert.equal(health.status, 200);
    assert.deepEqual(health.data, { status: "ok" });

    const missing = await requestJson(servicePort, "/sessions/navigate", {
      token: null,
      body: { session_id: "a", url: `http://127.0.0.1:${fixturePort}/short` },
    });
    assert.equal(missing.status, 401);
    assert.equal(missing.data.error.kode, "TIDAK_BERWENANG");

    const wrong = await requestJson(servicePort, "/sessions/navigate", {
      token: "bukan-rahasia-yang-benar-1234567890",
      body: { session_id: "a", url: `http://127.0.0.1:${fixturePort}/short` },
    });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.data.error.kode, "TIDAK_BERWENANG");
  });

  await t.test("2. navigate mengembalikan ukuran JPEG asli sesuai viewport", async () => {
    const shortRes = await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-size", url: `http://127.0.0.1:${fixturePort}/short` },
    });
    assert.equal(shortRes.status, 200);
    assert.equal(shortRes.data.title, "Halaman Pendek");
    assert.match(shortRes.data.text, /Halo Dunia/);
    assert.equal(shortRes.data.url, `http://127.0.0.1:${fixturePort}/short`);
    assert.deepEqual(
      readJpegSize(decodeDataUrl(shortRes.data.screenshot_data_url)),
      shortRes.data.viewport,
    );
    assert.deepEqual(shortRes.data.viewport, { width: 1280, height: 800 });

    const tallRes = await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-size", url: `http://127.0.0.1:${fixturePort}/tall` },
    });
    assert.equal(tallRes.status, 200);
    assert.equal(tallRes.data.title, "Halaman Tinggi");
    assert.ok(tallRes.data.viewport.height >= 2400 && tallRes.data.viewport.height <= 2600);
    assert.deepEqual(
      readJpegSize(decodeDataUrl(tallRes.data.screenshot_data_url)),
      tallRes.data.viewport,
    );
  });

  await t.test("3. klik tautan di y > 800 dengan scroll-behavior smooth", async () => {
    const clickRes = await requestJson(servicePort, "/sessions/act", {
      body: { session_id: "s-size", action: "click", x: 120, y: 1830 },
    });
    assert.equal(clickRes.status, 200);
    assert.equal(clickRes.data.url, `http://127.0.0.1:${fixturePort}/target`);
    assert.match(clickRes.data.text, /Sampai di Target/);
  });

  await t.test("4. klik input dan ketik dengan submit", async () => {
    const navRes = await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-form", url: `http://127.0.0.1:${fixturePort}/form` },
    });
    assert.equal(navRes.status, 200);

    const focusRes = await requestJson(servicePort, "/sessions/act", {
      body: { session_id: "s-form", action: "click", x: 100, y: 60 },
    });
    assert.equal(focusRes.status, 200);

    const typeRes = await requestJson(servicePort, "/sessions/act", {
      body: { session_id: "s-form", action: "type", text: "halo flowkestra", submit: true },
    });
    assert.equal(typeRes.status, 200);
    assert.equal(submittedQuery, "halo flowkestra");
    assert.match(typeRes.data.text, /halo flowkestra/);
  });

  await t.test("5. target=_blank, back, forward, dan reload", async () => {
    const start = await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-nav", url: `http://127.0.0.1:${fixturePort}/links` },
    });
    assert.equal(start.status, 200);

    // Back di halaman pertama harus tetap bertahan di halaman pertama.
    const backFirst = await requestJson(servicePort, "/sessions/act", {
      body: { session_id: "s-nav", action: "back" },
    });
    assert.equal(backFirst.status, 200);
    assert.equal(backFirst.data.url, `http://127.0.0.1:${fixturePort}/links`);

    const second = await requestJson(servicePort, "/sessions/act", {
      body: { session_id: "s-nav", action: "click", x: 100, y: 65 },
    });
    assert.equal(second.status, 200);
    assert.equal(second.data.url, `http://127.0.0.1:${fixturePort}/second`);
    const firstVisitCount = reloadCount;

    const reloaded = await requestJson(servicePort, "/sessions/act", {
      body: { session_id: "s-nav", action: "reload" },
    });
    assert.equal(reloaded.status, 200);
    assert.ok(reloadCount > firstVisitCount);

    const back = await requestJson(servicePort, "/sessions/act", {
      body: { session_id: "s-nav", action: "back" },
    });
    assert.equal(back.status, 200);
    assert.equal(back.data.url, `http://127.0.0.1:${fixturePort}/links`);

    const forward = await requestJson(servicePort, "/sessions/act", {
      body: { session_id: "s-nav", action: "forward" },
    });
    assert.equal(forward.status, 200);
    assert.equal(forward.data.url, `http://127.0.0.1:${fixturePort}/second`);

    await requestJson(servicePort, "/sessions/act", {
      body: { session_id: "s-nav", action: "back" },
    });

    const popup = await requestJson(servicePort, "/sessions/act", {
      body: { session_id: "s-nav", action: "click", x: 100, y: 145 },
    });
    assert.equal(popup.status, 200);
    assert.equal(popup.data.url, `http://127.0.0.1:${fixturePort}/popup-target`);
    assert.match(popup.data.text, /Dari Tab Baru/);
  });

  await t.test("6. blokir jaringan internal, redirect, WebSocket, dan URL tidak sesuai", async () => {
    internalHits = 0;
    const attack = await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-ssrf", url: `http://127.0.0.1:${fixturePort}/attack` },
    });
    assert.equal(attack.status, 200);

    await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-ssrf", url: `http://127.0.0.1:${fixturePort}/redirect-internal` },
    });
    assert.equal(internalHits, 0);

    // WebRTC memakai UDP, jadi tidak ikut tersaring oleh proxy.
    await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-ssrf", url: `http://127.0.0.1:${fixturePort}/webrtc` },
    });
    await new Promise((resolve) => setTimeout(resolve, 800));
    assert.equal(udpPackets, 0);

    const directBlocked = await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-ssrf", url: `http://127.0.0.2:${fixturePort}/` },
    });
    assert.equal(directBlocked.status, 422);
    assert.equal(directBlocked.data.error.kode, "ALAMAT_DIBLOKIR");

    for (const url of ["http://127.0.0.1/", "http://localhost/", "http://[::1]/"]) {
      const res = await requestJson(defaultPort, "/sessions/navigate", {
        body: { session_id: "s-default", url },
      });
      assert.equal(res.status, 422, `Harus 422 untuk ${url}`);
      assert.equal(res.data.error.kode, "ALAMAT_DIBLOKIR", `Harus ALAMAT_DIBLOKIR untuk ${url}`);
    }

    for (const url of [
      "file:///etc/hostname",
      "javascript:alert(1)",
      "http://user:pass@example.com/",
    ]) {
      const res = await requestJson(defaultPort, "/sessions/navigate", {
        body: { session_id: "s-default", url },
      });
      assert.equal(res.status, 422, `Harus 422 untuk ${url}`);
      assert.equal(res.data.error.kode, "URL_TIDAK_SESUAI", `Harus URL_TIDAK_SESUAI untuk ${url}`);
    }
  });

  await t.test("7. halaman yang memblokir main thread menghasilkan 504 lalu sesi bisa dipakai lagi", async () => {
    const hang = await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-hang", url: `http://127.0.0.1:${fixturePort}/hang` },
    });
    assert.equal(hang.status, 504);
    assert.equal(hang.data.error.kode, "HALAMAN_LAMBAT");

    const recover = await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-hang", url: `http://127.0.0.1:${fixturePort}/short` },
    });
    assert.equal(recover.status, 200);
    assert.equal(recover.data.title, "Halaman Pendek");
  });

  await t.test("8. act tanpa sesi memberi 409, dua navigate bersamaan pada id sama memakai satu sesi", async () => {
    const missing = await requestJson(servicePort, "/sessions/act", {
      body: { session_id: "tidak-ada", action: "reload" },
    });
    assert.equal(missing.status, 409);
    assert.equal(missing.data.error.kode, "SESI_BERAKHIR");

    const beforeCount = fixtureHits.length;
    const [r1, r2] = await Promise.all([
      requestJson(servicePort, "/sessions/navigate", {
        body: { session_id: "s-race", url: `http://127.0.0.1:${fixturePort}/race-a` },
      }),
      requestJson(servicePort, "/sessions/navigate", {
        body: { session_id: "s-race", url: `http://127.0.0.1:${fixturePort}/race-b` },
      }),
    ]);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    const seen = fixtureHits.slice(beforeCount);
    assert.ok(seen.includes("/race-a"));
    assert.ok(seen.includes("/race-b"));
  });

  await t.test("9. batas maxSessions dan evictAfterMs", async () => {
    const strict = createService({
      secret: SECRET,
      isAllowed: (ip) => ip === "127.0.0.1",
      ports: [fixturePort],
      maxSessions: 1,
      evictAfterMs: 60_000,
    });
    const strictPort = await strict.listen(0, "127.0.0.1");

    const evicting = createService({
      secret: SECRET,
      isAllowed: (ip) => ip === "127.0.0.1",
      ports: [fixturePort],
      maxSessions: 1,
      evictAfterMs: 0,
    });
    const evictingPort = await evicting.listen(0, "127.0.0.1");

    try {
      const first = await requestJson(strictPort, "/sessions/navigate", {
        body: { session_id: "satu", url: `http://127.0.0.1:${fixturePort}/short` },
      });
      assert.equal(first.status, 200);

      const second = await requestJson(strictPort, "/sessions/navigate", {
        body: { session_id: "dua", url: `http://127.0.0.1:${fixturePort}/short` },
      });
      assert.equal(second.status, 503);
      assert.equal(second.data.error.kode, "BROWSER_PENUH");

      const e1 = await requestJson(evictingPort, "/sessions/navigate", {
        body: { session_id: "awal", url: `http://127.0.0.1:${fixturePort}/short` },
      });
      assert.equal(e1.status, 200);

      const e2 = await requestJson(evictingPort, "/sessions/navigate", {
        body: { session_id: "ganti", url: `http://127.0.0.1:${fixturePort}/short` },
      });
      assert.equal(e2.status, 200);
    } finally {
      await Promise.all([strict.close(), evicting.close()]);
    }
  });

  await t.test("10. PDF menonaktifkan script dan memblokir gambar internal", async () => {
    internalHits = 0;
    scriptPingCount = 0;
    const html = `<!doctype html><html><body>
      <h1>Dokumen Uji</h1>
      <script>fetch("http://127.0.0.1:${fixturePort}/pdf-ping");</script>
      <img src="http://127.0.0.2:${fixturePort}/rahasia.png" />
    </body></html>`;

    const pdfRes = await requestJson(servicePort, "/pdf", { body: { html } });
    assert.equal(pdfRes.status, 200);
    const pdfBuf = Buffer.from(pdfRes.data.pdf_base64, "base64");
    assert.equal(pdfBuf.subarray(0, 4).toString("ascii"), "%PDF");
    assert.equal(scriptPingCount, 0);
    assert.equal(internalHits, 0);
  });

  await t.test("11. setelah koneksi ditolak, sesi yang sama bisa membuka halaman normal", async () => {
    const refused = await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-recover", url: `http://127.0.0.1:${closedPort}/` },
    });
    assert.equal(refused.status, 502);
    assert.equal(refused.data.error.kode, "HALAMAN_GAGAL");
    const ok = await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-recover", url: `http://127.0.0.1:${fixturePort}/short` },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.title, "Halaman Pendek");
  });

  await t.test("12. permintaan dan situs yang rusak tidak mematikan layanan", async () => {
    const answer = await new Promise((resolve, reject) => {
      const socket = net.connect(servicePort, "127.0.0.1", () => {
        socket.write("GET // HTTP/1.1\r\nHost: a\r\nConnection: close\r\n\r\n");
      });
      socket.once("data", (chunk) => resolve(String(chunk)));
      socket.once("error", reject);
    });
    assert.match(answer, /^HTTP\/1\.1 404 /);

    const broken = await requestJson(servicePort, "/sessions/navigate", {
      body: { session_id: "s-rusak", url: `http://127.0.0.1:${fixturePort}/bad-header` },
    });
    assert.ok([200, 502].includes(broken.status), `status ${broken.status}`);

    const health = await requestJson(servicePort, "/sehat", { method: "GET", token: null });
    assert.equal(health.status, 200);
  });

  await t.test("13. halaman yang pindah sendiri saat difoto tetap terjawab", async () => {
    const own = createService({
      secret: SECRET,
      isAllowed: (ip) => ip === "127.0.0.1",
      ports: [fixturePort],
    });
    const ownPort = await own.listen(0, "127.0.0.1");
    try {
      const results = await Promise.all(
        [500, 520, 540, 560].map((wait) =>
          requestJson(ownPort, "/sessions/navigate", {
            body: { session_id: `pindah-${wait}`, url: `http://127.0.0.1:${fixturePort}/js-redirect?wait=${wait}` },
          }),
        ),
      );
      assert.deepEqual(results.map((result) => result.status), [200, 200, 200, 200]);
    } finally {
      await own.close();
    }
  });

  await t.test("14. tab yang crash diganti sesi baru", async () => {
    const own = createService({
      secret: SECRET,
      isAllowed: (ip) => ip === "127.0.0.1",
      ports: [fixturePort],
    });
    const ownPort = await own.listen(0, "127.0.0.1");
    const before = new Set(rendererPids());
    try {
      const open = () =>
        requestJson(ownPort, "/sessions/navigate", {
          body: { session_id: "crash", url: `http://127.0.0.1:${fixturePort}/short` },
        });
      assert.equal((await open()).status, 200);
      for (const pid of rendererPids()) if (!before.has(pid)) process.kill(pid, "SIGKILL");
      await new Promise((resolve) => setTimeout(resolve, 300));

      const act = await requestJson(ownPort, "/sessions/act", { body: { session_id: "crash", action: "reload" } });
      assert.equal(act.status, 409);
      assert.equal((await open()).status, 200);
    } finally {
      await own.close();
    }
  });

  await t.test("15. foto disusun per layar tanpa mengulang elemen sticky dan fixed", async () => {
    const own = createService({
      secret: SECRET,
      isAllowed: (ip) => ip === "127.0.0.1",
      ports: [fixturePort],
    });
    const ownPort = await own.listen(0, "127.0.0.1");
    try {
      const opened = await requestJson(ownPort, "/sessions/navigate", {
        body: { session_id: "sticky", url: `http://127.0.0.1:${fixturePort}/sticky` },
      });
      assert.deepEqual(opened.data.viewport, { width: 1280, height: 2060 });
      assert.deepEqual(
        await colorsAt(opened.data.screenshot_data_url, [30, 400, 770, 830, 1290, 1630, 2030]),
        ["merah", "biru", "hijau", "biru", "biru", "biru", "biru"],
      );

      // Banner ada di layar pertama foto, jadi bisa diklik di situ meskipun halamannya sedang tergulir.
      await requestJson(ownPort, "/sessions/act", { body: { session_id: "sticky", action: "click", x: 9, y: 1500 } });
      const clicked = await requestJson(ownPort, "/sessions/act", {
        body: { session_id: "sticky", action: "click", x: 600, y: 770 },
      });
      assert.equal(clicked.data.title, "sticky", "gaya asli halaman harus dikembalikan sesudah difoto");
    } finally {
      await own.close();
    }
  });

  await t.test("16. tautan ke server yang lambat ditunggu sampai halaman tujuannya", async () => {
    const own = createService({
      secret: SECRET,
      isAllowed: (ip) => ip === "127.0.0.1",
      ports: [fixturePort],
    });
    const ownPort = await own.listen(0, "127.0.0.1");
    try {
      await requestJson(ownPort, "/sessions/navigate", {
        body: { session_id: "lambat", url: `http://127.0.0.1:${fixturePort}/slow-links` },
      });
      const clicked = await requestJson(ownPort, "/sessions/act", {
        body: { session_id: "lambat", action: "click", x: 30, y: 30 },
      });
      assert.equal(clicked.data.title, "Akhirnya");
    } finally {
      await own.close();
    }
  });
});
