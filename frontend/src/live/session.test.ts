import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { getApiBase, getToken, setToken } from "../compat/store.ts";
import {
  clearLiveSession,
  isLiveSession,
  openWorkspaceRoom,
  liveClient,
  liveClientFor,
  readLiveSession,
  setLiveRole,
  startLiveSession,
} from "./session.ts";
import type { DemoResponse } from "./types.ts";

interface FakeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear(): void;
}

function createFakeStorage(): FakeStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    clear: () => {
      data.clear();
    },
  };
}

const DEMO_PAYLOAD: DemoResponse = {
  perusahaan: { id: "co_123", nama: "Toko Demo" },
  akun: [
    { peran: "owner", nama: "Owner Demo", token: "tok_owner" },
    { peran: "kreatif", nama: "Kreatif Demo", token: "tok_kreatif" },
    { peran: "marketing", nama: "Marketing Demo", token: "tok_marketing" },
    { peran: "sales", nama: "Sales Demo", token: "tok_sales" },
  ],
  sisa_proses_ai: 20,
};

let originalWindow: typeof globalThis.window | undefined;
let originalFetch: typeof globalThis.fetch;
let storage: FakeStorage;

beforeEach(() => {
  originalWindow = globalThis.window;
  originalFetch = globalThis.fetch;
  storage = createFakeStorage();
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: storage },
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalWindow === undefined) {
    Reflect.deleteProperty(globalThis, "window");
  } else {
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  }
});

describe("live session", () => {
  it("starts a demo session with owner role and the owner token", async () => {
    const calls: { url: string; method?: string; auth: string | null }[] = [];
    globalThis.fetch = async (input, init) => {
      calls.push({
        url: String(input),
        method: init?.method,
        auth: new Headers(init?.headers).get("Authorization"),
      });
      return new Response(JSON.stringify(DEMO_PAYLOAD), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    };

    const session = await startLiveSession();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, `${getApiBase()}/api/v1/demo`);
    assert.equal(calls[0].method, "POST");
    assert.equal(calls[0].auth, null);
    assert.equal(session.peran, "owner");
    assert.equal(session.perusahaan.id, "co_123");
    assert.equal(getToken(), "tok_owner");
    assert.equal(isLiveSession(), true);
  });

  it("switches roles and uses the matching bearer token for API calls", async () => {
    const authHeaders: (string | null)[] = [];
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/v1/demo")) {
        return new Response(JSON.stringify(DEMO_PAYLOAD), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      }
      authHeaders.push(new Headers(init?.headers).get("Authorization"));
      return new Response(
        JSON.stringify({
          nama: "Test",
          peran: "sales",
          perusahaan: DEMO_PAYLOAD.perusahaan,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    await startLiveSession();
    await liveClient().getMe();
    setLiveRole("sales");
    assert.equal(getToken(), "tok_sales");
    assert.equal(readLiveSession()?.peran, "sales");
    await liveClient().getMe();
    await liveClientFor("kreatif").getMe();

    assert.deepEqual(authHeaders, [
      "Bearer tok_owner",
      "Bearer tok_sales",
      "Bearer tok_kreatif",
    ]);
  });

  it("clears the live session and its token", async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify(DEMO_PAYLOAD), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });

    await startLiveSession();
    assert.equal(isLiveSession(), true);

    clearLiveSession();
    assert.equal(readLiveSession(), null);
    assert.equal(getToken(), null);
    assert.equal(isLiveSession(), false);
    assert.throws(() => liveClient());
  });

  it("reports not live when baseUrl does not match current API base", () => {
    storage.setItem(
      "fk_live_session_v1",
      JSON.stringify({
        baseUrl: "https://other-server.example.com",
        perusahaan: DEMO_PAYLOAD.perusahaan,
        akun: DEMO_PAYLOAD.akun,
        peran: "owner",
      }),
    );
    setToken("tok_owner");

    assert.equal(readLiveSession()?.baseUrl, "https://other-server.example.com");
    assert.equal(isLiveSession(), false);
    assert.throws(() => liveClient());
  });

  it("handles corrupt JSON in storage gracefully", () => {
    storage.setItem("fk_live_session_v1", "{not-valid-json");
    setToken("tok_owner");

    assert.equal(readLiveSession(), null);
    assert.equal(isLiveSession(), false);
    assert.throws(() => liveClient());
  });

  it("reports not live when token belongs to another account", async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify(DEMO_PAYLOAD), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });

    await startLiveSession();
    setToken("fk_local_other");
    assert.equal(isLiveSession(), false);
  });

  it("keeps the email session for the owner and uses room tokens for other roles", async () => {
    setToken("email_session");
    const calls: { url: string; auth: string | null }[] = [];
    globalThis.fetch = async (input, init) => {
      calls.push({ url: String(input), auth: new Headers(init?.headers).get("Authorization") });
      return new Response(JSON.stringify(DEMO_PAYLOAD), { status: 200 });
    };

    await openWorkspaceRoom("co_123");
    assert.deepEqual(calls, [
      { url: `${getApiBase()}/api/v1/workspaces/co_123/ruang-campaign`, auth: "Bearer email_session" },
    ]);
    assert.equal(getToken(), "email_session");
    assert.equal(isLiveSession(), true);
    setLiveRole("kreatif");
    assert.equal(getToken(), "tok_kreatif");
    setLiveRole("owner");
    assert.equal(getToken(), "email_session");
  });
});
