import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import test from "node:test";
import { MAX_RESUME_CHARS, createResumeCodec } from "../src/resume.js";
import { createService } from "../src/server.js";

const SECRET = "rahasia-layanan-browser-untuk-pengujian-123456";

const PAGES = {
  "/a": () => `<title>A</title><a href="/b" style="position:absolute;left:20px;top:20px">ke B</a>`,
  "/b": (req) => `<title>B ${req.headers.cookie ?? "tanpa cookie"}</title>
    <form action="/cari"><input name="q" style="position:absolute;left:20px;top:20px;width:200px"></form>`,
  "/cari": (req, url) => `<title>Cari ${url.searchParams.get("q")} ${req.headers.cookie ?? "tanpa cookie"}</title>`,
};

async function startSite() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://situs");
    const render = PAGES[url.pathname];
    const headers = { "content-type": "text/html; charset=utf-8" };
    if (url.pathname === "/a") headers["set-cookie"] = "login=ya; HttpOnly; Path=/";
    res.writeHead(render ? 200 : 404, headers);
    res.end(`<!doctype html><html><head></head><body>${render ? render(req, url) : ""}</body></html>`);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

async function startContainer(sitePort, options = {}) {
  const service = createService({
    secret: SECRET,
    isAllowed: (ip) => ip === "127.0.0.1",
    ports: [sitePort],
    ...options,
  });
  const port = await service.listen(0, "127.0.0.1");
  const call = async (path, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/sessions/${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${SECRET}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };
  return { service, call };
}

test("sesi berlanjut walau setiap permintaan jatuh ke container lain", async (t) => {
  const site = await startSite();
  const sitePort = site.server.address().port;
  const one = await startContainer(sitePort);
  const two = await startContainer(sitePort);
  t.after(async () => {
    await Promise.all([one.service.close(), two.service.close()]);
    site.server.closeAllConnections();
    site.server.close();
  });

  const session_id = "ws:orang:page:default";
  let resume;
  const step = async (container, path, body, title) => {
    const { status, data } = await container.call(path, { session_id, resume, ...body });
    assert.equal(status, 200, JSON.stringify(data));
    assert.equal(data.title, title);
    resume = data.resume;
  };

  await step(one, "navigate", { url: `${site.base}/a` }, "A");
  assert.ok(!Buffer.from(resume, "base64url").includes("login"), "cookie tidak boleh terbaca di catatan");
  await step(two, "act", { action: "click", x: 30, y: 28 }, "B login=ya");
  // Container pertama masih menyimpan halaman A. Halaman lama itu tidak boleh dipakai.
  await step(one, "act", { action: "click", x: 60, y: 30 }, "B login=ya");
  await step(two, "act", { action: "type", text: "kopi", submit: true }, "Cari kopi login=ya");
  await step(one, "act", { action: "back" }, "B login=ya");
  await step(two, "act", { action: "back" }, "A");
  await step(one, "act", { action: "back" }, "A");
  await step(two, "act", { action: "forward" }, "B login=ya");
  await step(one, "act", { action: "reload" }, "B login=ya");
  await step(two, "navigate", { url: `${site.base}/cari?q=teh` }, "Cari teh login=ya");

  const stranger = await two.call("act", { session_id: "ws:orang-lain:page:default", resume, action: "reload" });
  assert.equal(stranger.status, 409);
  assert.equal(stranger.data.error.kode, "SESI_BERAKHIR");
  const broken = await two.call("act", { session_id: "baru", resume: "bukan-catatan", action: "reload" });
  assert.equal(broken.status, 409);
  const huge = await two.call("act", { session_id, resume: "x".repeat(MAX_RESUME_CHARS + 1), action: "reload" });
  assert.equal(huge.status, 422);
});

test("permintaan menunggu tempat kosong, dan sesi yang tergeser bisa dilanjutkan", async (t) => {
  const site = await startSite();
  const small = await startContainer(site.server.address().port, { maxSessions: 1 });
  t.after(async () => {
    await small.service.close();
    site.server.closeAllConnections();
    site.server.close();
  });

  const opened = await Promise.all(
    ["x", "y", "z"].map((session_id) => small.call("navigate", { session_id, url: `${site.base}/a` })),
  );
  assert.deepEqual(opened.map(({ status }) => status), [200, 200, 200]);

  const moved = await Promise.all(
    ["x", "y", "z"].map((session_id, i) =>
      small.call("act", { session_id, resume: opened[i].data.resume, action: "click", x: 30, y: 28 }),
    ),
  );
  assert.deepEqual(moved.map(({ data }) => data.title), ["B login=ya", "B login=ya", "B login=ya"]);
});

test("catatan yang kebesaran melepas cookie, dan kunci lain tidak bisa membukanya", () => {
  const codec = createResumeCodec(SECRET);
  const state = { version: "v1", history: ["https://contoh.id/"], index: 0, focus: null };
  const cookies = Array.from({ length: 40 }, (_, i) => ({
    name: `c${i}`,
    value: crypto.randomBytes(1_500).toString("hex"),
  }));

  const token = codec.seal("s", { ...state, cookies });
  assert.ok(token.length <= MAX_RESUME_CHARS);
  assert.deepEqual(codec.open("s", token).cookies, []);
  assert.deepEqual(codec.open("s", token).history, state.history);

  const small = codec.seal("s", { ...state, cookies: cookies.slice(0, 2) });
  assert.equal(codec.open("s", small).cookies.length, 2);
  assert.equal(codec.open("lain", small), null);
  assert.equal(createResumeCodec(`${SECRET}-lain`).open("s", small), null);
  assert.equal(codec.open("s", null), null);
});
