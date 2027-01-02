import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { ConvexError } from "./convex-values.ts";
import { UNHANDLED } from "./rpc-helpers.ts";
import { dispatchServerMutation, dispatchServerQuery } from "./server-actions.ts";
import { dispatchOverride } from "./server-overrides.ts";
import { dispatchView } from "./server-views.ts";
import { fastapiFetch, setToken } from "./store.ts";

let calls: { method?: string; path: string; body: unknown }[];
let replies: Record<string, unknown>;
let notFound: Set<string>;
let failures: Record<string, { status: number; body: unknown }>;
const realFetch = globalThis.fetch;

beforeEach(() => {
  const saved = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  };
  Object.defineProperty(globalThis, "window", { value: { localStorage }, configurable: true });
  calls = [];
  replies = {};
  notFound = new Set();
  failures = {};
  globalThis.fetch = async (input, init) => {
    const path = new URL(String(input)).pathname.replace("/api/v1", "");
    calls.push({ method: init?.method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (notFound.has(path)) {
      return new Response(JSON.stringify({ detail: "Not found" }), { status: 404 });
    }
    if (failures[path]) {
      return new Response(JSON.stringify(failures[path].body), { status: failures[path].status });
    }
    return new Response(JSON.stringify(replies[path] ?? {}), { status: 200 });
  };
  setToken("server-token");
});

afterEach(() => {
  globalThis.fetch = realFetch;
  Reflect.deleteProperty(globalThis, "window");
});

test("sends a plain JSON object, not an encoded string", async () => {
  await dispatchServerMutation("crm:toggleContactTag", { workspaceId: "w1", contactId: "c1", tag: "baru" });
  assert.deepEqual(calls[0], {
    method: "POST",
    path: "/workspaces/w1/crm/contacts/actions",
    body: { ids: ["c1"], action: "toggle_tag", tag: "baru" },
  });
});

test("keeps the previous canvas content so an edit can be undone", async () => {
  replies["/records/i1"] = { content: "lama" };
  await dispatchServerMutation("projects:updateCanvasItem", { itemId: "i1", content: "baru" });
  assert.deepEqual(calls.at(-1)?.body, { data: { content: "baru", previousContent: "lama" } });
});

test("leaves unknown calls and browser-only accounts to the older dispatcher", async () => {
  assert.equal(await dispatchServerMutation("crm:launchBroadcast", { workspaceId: "w1" }), UNHANDLED);
  assert.equal(await dispatchServerQuery("toString", {}), UNHANDLED);
  setToken("fk_local_usr");
  assert.equal(await dispatchServerMutation("crm:toggleContactTag", { workspaceId: "w1" }), UNHANDLED);
  assert.equal(calls.length, 0);
});

test("overlapping reads share one request, but never across a write or an account change", async () => {
  await Promise.all([fastapiFetch("/a"), fastapiFetch("/a"), fastapiFetch("/b")]);
  assert.deepEqual(calls.map((call) => call.path), ["/a", "/b"]);
  calls = [];
  const before = fastapiFetch("/a");
  const write = fastapiFetch("/a", { method: "POST", body: {} });
  await Promise.all([before, write, fastapiFetch("/a")]);
  assert.equal(calls.filter((call) => call.method !== "POST").length, 2);
  calls = [];
  const first = fastapiFetch("/a");
  setToken("another-account");
  await Promise.all([first, fastapiFetch("/a")]);
  assert.equal(calls.length, 2);
});

test("a saved form sends emptied fields as null and keeps the rest", async () => {
  replies["/crm/forms/f1"] = { id: "f1" };
  const saved = await dispatchOverride("crm_intake:upsertLeadForm", {
    workspaceId: "w1", formId: "f1", name: "Daftar", description: undefined, embedMode: "form_only",
  });
  assert.equal(saved, "f1");
  assert.deepEqual(calls[0], {
    method: "PATCH", path: "/crm/forms/f1", body: { name: "Daftar", description: null, embed_mode: "form_only" },
  });
});

test("an explicit undefined assignee means unassigned, a missing one means unchanged", async () => {
  await dispatchOverride("crm:updateContact", { workspaceId: "w1", contactId: "c1", assignedTo: undefined });
  await dispatchOverride("crm:updateContact", { workspaceId: "w1", contactId: "c1", name: "Sari", notes: undefined });
  assert.deepEqual(calls.map((call) => call.body), [{ assigned_to: null }, { name: "Sari" }]);
});

test("dismissing a stage suggestion never approves it", async () => {
  await dispatchOverride("crm:resolveStageSuggestion", { workspaceId: "w1", suggestionId: "s1", decision: "dismiss" });
  assert.deepEqual(calls[0].body, { action: "dismiss" });
});

test("account takeover actions say they are unavailable instead of looking finished", async () => {
  await assert.rejects(dispatchOverride("saas/admin_actions:setOwnerPassword", { workspaceId: "w1", newPassword: "x" }), /belum tersedia/);
  assert.equal(calls.length, 0);
});

test("the screen shows the role the server reports", async () => {
  replies["/workspaces/w1/members"] = { members: [{ user_id: "u1", phone_number: "62" }], my_role: "member", my_user_id: "u1" };
  assert.deepEqual(await dispatchView("members:getMyMembership", { workspaceId: "w1" }), {
    role: "member", phoneNumber: "62", userId: "u1",
  });
  assert.deepEqual(await dispatchView("knowledge:getPermissions", { workspaceId: "w1" }), { isAdmin: false });
});

test("rules and SOPs are found by the id the screens send", async () => {
  await dispatchOverride("rules:setEnabled", { id: "r1", enabled: false });
  await dispatchOverride("rules:remove", { id: "r1" });
  await dispatchOverride("sops:remove", { id: "s1" });
  assert.deepEqual(calls.map((call) => `${call.method} ${call.path}`), [
    "PATCH /rules/r1/enabled", "DELETE /rules/r1", "DELETE /sops/s1",
  ]);
});

test("an agent can go back to reading everything", async () => {
  await dispatchOverride("agents:updateVaultAssignments", { agentId: "a1", assignedDocIds: null, assignedSopIds: ["s1"] });
  assert.deepEqual(calls[0], {
    method: "PUT", path: "/agents/a1/vault", body: { assigned_doc_ids: null, assigned_sop_ids: ["s1"] },
  });
});

test("form progress is sent without the visitor's answers", async () => {
  await dispatchOverride("crm_intake:upsertPublicFormSession", {
    slug: "daftar", sessionToken: "t1", stepReached: 1, totalSteps: 2, values: { n: "Sari" },
  });
  assert.deepEqual(calls[0], {
    method: "POST", path: "/public/forms/daftar/progress", body: { session_token: "t1", step_reached: 1, total_steps: 2 },
  });
});

test("a visitor who ticks nothing is not recorded as agreeing", async () => {
  await dispatchOverride("crm_intake:submitPublicLeadForm", { slug: "daftar", values: { n: "Sari" } });
  await dispatchOverride("crm_intake:submitPublicLeadForm", {
    slug: "daftar", values: {}, consentAudit: { serviceAccepted: true, marketingAccepted: false, crossBorderAccepted: false },
  });
  assert.deepEqual(calls.map((call) => {
    const body = call.body as Record<string, unknown>;
    return [body.service_accepted, body.marketing_accepted];
  }), [[false, false], [true, false]]);
});

test("a visitor only sees times that are still open", async () => {
  replies["/public/booking/konsul"] = { slots: [
    { start_at: "a", end_at: "b", label: "09:00 - 09:30", available: false, remaining_seats: 0 },
    { start_at: "c", end_at: "d", label: "09:30 - 10:00", available: true, remaining_seats: 1 },
  ] };
  const { slots } = await dispatchOverride("crm_bookings:getPublicAvailableSlots", { slug: "konsul", date: "2030-01-07" });
  assert.deepEqual(slots.map((slot: Record<string, unknown>) => [slot.time, slot.startAt, slot.spotsLeft]), [["09:30", "c", 1]]);
});

test("ensuring marketing projects creates or reuses the marketing app room", async () => {
  replies["/workspaces/w1/rooms/ensure-app"] = { id: "app_w1_marketing", name: "Marketing" };
  await dispatchOverride("marketing:ensureMarketingProjects", { workspaceId: "w1" });
  assert.deepEqual(calls[0], {
    method: "POST",
    path: "/workspaces/w1/rooms/ensure-app",
    body: { areaKey: "marketing", name: "Marketing" },
  });
});

test("listMarketingProjects reads the marketing room without creating it", async () => {
  replies["/rooms/app_w1_marketing"] = { id: "app_w1_marketing", name: "Marketing" };
  replies["/workspaces/w1/campaigns"] = [{ id: "c1", name: "Promo" }];
  const existing = await dispatchView("marketing:listMarketingProjects", { workspaceId: "w1" });
  assert.equal(existing.evergreen._id, "app_w1_marketing");
  assert.equal(existing.campaigns[0]._id, "c1");
  assert.ok(calls.every((call) => (call.method ?? "GET") === "GET"));

  calls = [];
  notFound.add("/rooms/app_w2_marketing");
  replies["/workspaces/w2/campaigns"] = [];
  const missing = await dispatchView("marketing:listMarketingProjects", { workspaceId: "w2" });
  assert.equal(missing.evergreen, null);
  assert.deepEqual(missing.campaigns, []);
  assert.ok(calls.every((call) => (call.method ?? "GET") === "GET"));
});

test("revenue summary uses workspace default currency and falls back to IDR", async () => {
  replies["/workspaces/w1/crm/settings"] = { default_currency: "USD" };
  replies["/workspaces/w1/crm/contacts"] = [];
  const usd = await dispatchView("crm:getRevenueAttributionSummary", { workspaceId: "w1" });
  assert.equal(usd.currency, "USD");

  replies["/workspaces/w2/crm/contacts"] = [];
  const fallback = await dispatchView("crm:getRevenueAttributionSummary", { workspaceId: "w2" });
  assert.equal(fallback.currency, "IDR");
});

test("agent wizard maps start, step, and complete requests and responses", async () => {
  replies["/workspaces/w1/agent-wizard/start"] = { thread_id: "t1", wizard_id: "wiz1" };
  const startedWithoutPrompt = await dispatchOverride("agent_wizard:startGuidedCreation", { workspaceId: "w1" });
  const startedWithPrompt = await dispatchOverride("agent_wizard:startGuidedCreation", {
    workspaceId: "w1", initialPrompt: "Bantu balas chat",
  });
  assert.deepEqual(startedWithoutPrompt, { threadId: "t1", wizardId: "wiz1" });
  assert.deepEqual(startedWithPrompt, { threadId: "t1", wizardId: "wiz1" });
  assert.deepEqual(calls.slice(0, 2), [
    { method: "POST", path: "/workspaces/w1/agent-wizard/start", body: {} },
    { method: "POST", path: "/workspaces/w1/agent-wizard/start", body: { initial_prompt: "Bantu balas chat" } },
  ]);

  const card = { wizardId: "wiz1", step: "extra_rules", stepIndex: 1, totalSteps: 2, exampleValue: "Contoh" };
  replies["/workspaces/w1/agent-wizard/wiz1/step"] = { card };
  const stepped = await dispatchOverride("agent_wizard:stepGuidedCreation", {
    workspaceId: "w1", threadId: "t1", wizardId: "wiz1", action: "next", whatWhen: "Balas prospek", extraRules: undefined,
  });
  assert.deepEqual(stepped, card);
  assert.deepEqual(calls[2], {
    method: "POST", path: "/workspaces/w1/agent-wizard/wiz1/step", body: { action: "next", what_when: "Balas prospek" },
  });

  replies["/workspaces/w1/agent-wizard/wiz1/complete"] = { agent_id: "a1", agent_name: "Rina" };
  const completed = await dispatchOverride("agent_wizard:completeGuidedCreation", {
    workspaceId: "w1", threadId: "t1", wizardId: "wiz1", whatWhen: "Balas prospek", extraRules: "Selalu sopan",
  });
  assert.deepEqual(completed, { route: "/agents/a1", agentName: "Rina" });
  assert.deepEqual(calls[3], {
    method: "POST",
    path: "/workspaces/w1/agent-wizard/wiz1/complete",
    body: { what_when: "Balas prospek", extra_rules: "Selalu sopan" },
  });
});

test("agent wizard turns HTTP errors into ConvexError and lets network errors pass through", async () => {
  failures["/workspaces/w1/agent-wizard/wiz1/complete"] = {
    status: 400, body: { detail: "Nama agen sudah dipakai" },
  };
  await assert.rejects(
    dispatchOverride("agent_wizard:completeGuidedCreation", {
      workspaceId: "w1", threadId: "t1", wizardId: "wiz1", whatWhen: "Balas prospek",
    }),
    (err: unknown) => {
      assert.ok(err instanceof ConvexError);
      assert.deepEqual(err.data, { message: "Nama agen sudah dipakai" });
      return true;
    },
  );

  const networkError = new TypeError("Failed to fetch");
  globalThis.fetch = async () => {
    throw networkError;
  };
  await assert.rejects(
    dispatchOverride("agent_wizard:startGuidedCreation", { workspaceId: "w1" }),
    (err: unknown) => err === networkError,
  );
});

test("browser overrides map navigate, act, and pdf paths, bodies, and responses", async () => {
  const snap = {
    url: "https://contoh.id/page",
    title: "Contoh",
    text: "Halo",
    screenshot_data_url: "data:image/png;base64,AAAA",
    viewport: { width: 1280, height: 800 },
  };
  const expectedSnap = {
    ok: true,
    url: snap.url,
    title: snap.title,
    text: snap.text,
    interactiveElements: [],
    screenshotDataUrl: snap.screenshot_data_url,
    viewport: snap.viewport,
  };
  replies["/workspaces/w1/browser/navigate"] = snap;
  replies["/workspaces/w1/browser/act"] = snap;
  replies["/rooms/r1/browser/navigate"] = snap;
  replies["/rooms/r1/browser/act"] = snap;
  replies["/workspaces/w1/browser/pdf"] = { pdf_base64: "JVBERi0=" };

  assert.deepEqual(
    await dispatchOverride("browser_actions:navigateWorkspace", {
      workspaceId: "w1", itemId: "lp-1", url: "https://contoh.id",
    }),
    expectedSnap,
  );
  assert.deepEqual(
    await dispatchOverride("browser_actions:actWorkspace", {
      workspaceId: "w1", action: "click", x: 123.6, y: 4500.4,
    }),
    expectedSnap,
  );
  assert.deepEqual(
    await dispatchOverride("browser_actions:navigate", {
      roomId: "r1", url: "https://contoh.id/room",
    }),
    expectedSnap,
  );
  assert.deepEqual(
    await dispatchOverride("browser_actions:act", {
      roomId: "r1", itemId: "web-1", action: "scroll", deltaY: -5200.7,
    }),
    expectedSnap,
  );
  assert.deepEqual(
    await dispatchOverride("browser_actions:exportVisualDocumentPdf", {
      workspaceId: "w1", title: "Invoice", fullHtml: "<h1>Invoice</h1>",
    }),
    { ok: true, pdfBase64: "JVBERi0=", byteLength: 5 },
  );

  assert.deepEqual(calls, [
    { method: "POST", path: "/workspaces/w1/browser/navigate", body: { url: "https://contoh.id", item_id: "lp-1" } },
    { method: "POST", path: "/workspaces/w1/browser/act", body: { action: "click", x: 124, y: 4000 } },
    { method: "POST", path: "/rooms/r1/browser/navigate", body: { url: "https://contoh.id/room" } },
    { method: "POST", path: "/rooms/r1/browser/act", body: { action: "scroll", item_id: "web-1", delta_y: -4000 } },
    { method: "POST", path: "/workspaces/w1/browser/pdf", body: { html: "<h1>Invoice</h1>" } },
  ]);
});

test("browser overrides return ok false on HTTP errors and rethrow lost connections", async () => {
  failures["/workspaces/w1/browser/navigate"] = {
    status: 409,
    body: { detail: { code: "SESI_SIBUK", message: "Sesi sedang dipakai" } },
  };
  assert.deepEqual(
    await dispatchOverride("browser_actions:navigateWorkspace", {
      workspaceId: "w1", url: "https://contoh.id",
    }),
    { ok: false, url: "", title: "", text: "", interactiveElements: [], error: "Sesi sedang dipakai" },
  );

  failures["/workspaces/w1/browser/pdf"] = {
    status: 409,
    body: { detail: { code: "PDF_GAGAL", message: "HTML ditolak" } },
  };
  assert.deepEqual(
    await dispatchOverride("browser_actions:exportVisualDocumentPdf", {
      workspaceId: "w1", title: "Doc", fullHtml: "<p>x</p>",
    }),
    { ok: false, error: "HTML ditolak" },
  );

  const networkError = new TypeError("Failed to fetch");
  globalThis.fetch = async () => {
    throw networkError;
  };
  await assert.rejects(
    dispatchOverride("browser_actions:act", { roomId: "r1", action: "reload" }),
    (err: unknown) => err === networkError,
  );
  await assert.rejects(
    dispatchOverride("browser_actions:exportVisualDocumentPdf", {
      workspaceId: "w1", title: "Doc", fullHtml: "<p>x</p>",
    }),
    (err: unknown) => err === networkError,
  );
});

test("browser overrides send back the latest resume note of the same browser only", async () => {
  const snap = {
    url: "https://contoh.id/", title: "", text: "", screenshot_data_url: "data:,", viewport: { width: 1280, height: 800 },
  };
  replies["/rooms/r9/browser/navigate"] = { ...snap, resume: "catatan-1" };
  replies["/rooms/r9/browser/act"] = { ...snap, resume: "catatan-2" };

  const first = await dispatchOverride("browser_actions:navigate", { roomId: "r9", itemId: "web-1", url: snap.url });
  assert.equal("resume" in (first as object), false);
  await dispatchOverride("browser_actions:act", { roomId: "r9", itemId: "web-1", action: "reload" });
  await dispatchOverride("browser_actions:act", { roomId: "r9", itemId: "web-1", action: "back" });
  await dispatchOverride("browser_actions:act", { roomId: "r9", itemId: "web-2", action: "back" });

  assert.deepEqual(calls.map((call) => call.body), [
    { url: snap.url, item_id: "web-1" },
    { action: "reload", item_id: "web-1", resume: "catatan-1" },
    { action: "back", item_id: "web-1", resume: "catatan-2" },
    { action: "back", item_id: "web-2" },
  ]);
});

test("rooms:send sends snapshot separately, cuts long fields, and handles absent values", async () => {
  const longContext = "c".repeat(6500);
  const longSnapshot = "s".repeat(31000);
  const longId = "x".repeat(95);

  await dispatchOverride("rooms:send", {
    roomId: "r1",
    threadId: "t1",
    content: "Buka halaman kontak",
    pageContext: longContext,
    uiSnapshot: longSnapshot,
    canAct: true,
    presetPrompt: true,
    screenId: longId,
    chainId: longId,
  });
  await dispatchOverride("rooms:send", {
    roomId: "r2",
    content: "Halo dari lounge",
    pageContext: { title: "Lounge", url: "/lounge" },
  });

  assert.deepEqual(calls[0], {
    method: "POST",
    path: "/rooms/r1/messages",
    body: {
      content: "Buka halaman kontak",
      threadId: "t1",
      agentId: null,
      model: null,
      pageContext: longContext.slice(0, 6000),
      uiSnapshot: longSnapshot.slice(0, 30000),
      canAct: true,
      presetPrompt: true,
      screenId: longId.slice(0, 80),
      chainId: longId.slice(0, 80),
      attachmentName: null,
    },
  });
  assert.deepEqual(calls[1], {
    method: "POST",
    path: "/rooms/r2/messages",
    body: {
      content: "Halo dari lounge",
      threadId: null,
      agentId: null,
      model: null,
      pageContext: JSON.stringify({ title: "Lounge", url: "/lounge" }),
      uiSnapshot: null,
      canAct: false,
      screenId: null,
      chainId: null,
      attachmentName: null,
    },
  });
});

test("ui plan overrides map method, path, body, drop screenshotDataUrl, and omit absent fields", async () => {
  replies["/room-messages/m1/ui-plan"] = { status: "completed" };
  replies["/room-messages/m2/ui-plan/inspection"] = { status: "ok", agent_message: { id: "a2" } };

  const res1 = await dispatchOverride("rooms:resolveUiActionPlan", {
    messageId: "m1",
    planId: "p1",
    status: "approved",
  });
  await dispatchOverride("rooms:resolveUiActionPlan", {
    messageId: "m1",
    planId: "p1",
    status: "stopped",
    completedSteps: 2,
    error: "Dihentikan",
  });

  const hugeCtx = JSON.stringify({
    title: "Kontak",
    text: "t".repeat(6500),
    screenshotDataUrl: `data:image/png;base64,${"A".repeat(20000)}`,
  });
  const longSnap = "u".repeat(31000);
  const res2 = await dispatchOverride("rooms:submitUiInspectionResult", {
    messageId: "m2",
    planId: "p2",
    uiSnapshot: longSnap,
    pageContext: hugeCtx,
  });
  await dispatchOverride("rooms:submitUiInspectionResult", {
    messageId: "m2",
    planId: "p2",
    pageContext: "n".repeat(6500),
    error: "Gagal baca",
  });
  await dispatchOverride("rooms:submitUiInspectionResult", {
    messageId: "m2",
    planId: "p3",
  });

  assert.deepEqual(res1, { status: "completed" });
  assert.deepEqual(res2, { status: "ok", agent_message: { id: "a2" } });

  assert.deepEqual(calls[0], {
    method: "PATCH",
    path: "/room-messages/m1/ui-plan",
    body: { planId: "p1", status: "approved" },
  });
  assert.deepEqual(calls[1], {
    method: "PATCH",
    path: "/room-messages/m1/ui-plan",
    body: { planId: "p1", status: "stopped", completedSteps: 2, error: "Dihentikan" },
  });

  const inspectBody = calls[2].body as Record<string, string>;
  assert.equal(calls[2].method, "POST");
  assert.equal(calls[2].path, "/room-messages/m2/ui-plan/inspection");
  assert.equal(inspectBody.planId, "p2");
  assert.equal(inspectBody.uiSnapshot.length, 30000);
  assert.equal(inspectBody.pageContext.length, 6000);
  assert.equal(inspectBody.pageContext.includes("screenshotDataUrl"), false);
  assert.equal("error" in inspectBody, false);

  assert.deepEqual(calls[3], {
    method: "POST",
    path: "/room-messages/m2/ui-plan/inspection",
    body: { planId: "p2", pageContext: "n".repeat(6000), error: "Gagal baca" },
  });
  assert.deepEqual(calls[4], {
    method: "POST",
    path: "/room-messages/m2/ui-plan/inspection",
    body: { planId: "p3" },
  });
});

test("ui plan overrides forward 403 server message as ConvexError", async () => {
  failures["/room-messages/m1/ui-plan"] = {
    status: 403,
    body: { detail: "Hanya peminta yang boleh menyetujui rencana ini" },
  };
  failures["/room-messages/m2/ui-plan/inspection"] = {
    status: 403,
    body: { detail: "Akses ditolak untuk inspeksi" },
  };

  await assert.rejects(
    dispatchOverride("rooms:resolveUiActionPlan", { messageId: "m1", planId: "p1", status: "approved" }),
    (err: unknown) => {
      assert.ok(err instanceof ConvexError);
      assert.deepEqual(err.data, { message: "Hanya peminta yang boleh menyetujui rencana ini" });
      return true;
    },
  );
  await assert.rejects(
    dispatchOverride("rooms:submitUiInspectionResult", { messageId: "m2", planId: "p2" }),
    (err: unknown) => {
      assert.ok(err instanceof ConvexError);
      assert.deepEqual(err.data, { message: "Akses ditolak untuk inspeksi" });
      return true;
    },
  );
});
