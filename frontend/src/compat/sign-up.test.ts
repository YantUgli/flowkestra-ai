import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { registerAccount, signInErrorMessage } from "./sign-up.ts";
import { getToken } from "./store.ts";

interface RecordedCall {
  method?: string;
  path: string;
  body: unknown;
  authorization: string | null;
}

let calls: RecordedCall[];
let replies: Record<string, { status?: number; body: unknown }>;
let failures: Record<string, Error>;
const realFetch = globalThis.fetch;

beforeEach(() => {
  const saved = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  };
  Object.defineProperty(globalThis, "window", {
    value: { localStorage },
    configurable: true,
  });
  calls = [];
  replies = {};
  failures = {};
  globalThis.fetch = async (input, init) => {
    const path = new URL(String(input)).pathname.replace("/api/v1", "");
    const headers = new Headers(init?.headers);
    calls.push({
      method: init?.method,
      path,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      authorization: headers.get("Authorization"),
    });
    if (failures[path]) {
      throw failures[path];
    }
    const reply = replies[path] ?? { status: 200, body: {} };
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
    });
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
  Reflect.deleteProperty(globalThis, "window");
});

test("registerAccount creates account and saves phone with the new token", async () => {
  replies["/auth/register"] = {
    status: 201,
    body: {
      token: "tok-new-123",
      user: { id: "u1" },
      default_workspace: { id: "ws1", name: "Toko Melati", role: "owner" },
    },
  };
  replies["/workspaces/ws1/members/phone"] = {
    status: 200,
    body: { ok: true },
  };

  const result = await registerAccount({
    name: "Sari",
    email: "sari@melati.id",
    password: "secretpassword",
    workspaceName: "Toko Melati",
    phone: "+6281234567890",
  });

  assert.deepEqual(result, { token: "tok-new-123" });
  assert.equal(getToken(), "tok-new-123");
  assert.deepEqual(calls, [
    {
      method: "POST",
      path: "/auth/register",
      body: {
        name: "Sari",
        email: "sari@melati.id",
        password: "secretpassword",
        workspace_name: "Toko Melati",
      },
      authorization: null,
    },
    {
      method: "PATCH",
      path: "/workspaces/ws1/members/phone",
      body: { phone_number: "+6281234567890" },
      authorization: "Bearer tok-new-123",
    },
  ]);
});

test("registerAccount passes empty string workspaceName as-is and defaults only when undefined", async () => {
  replies["/auth/register"] = {
    status: 201,
    body: { token: "tok-1", user: { id: "u1" }, default_workspace: null },
  };

  await registerAccount({
    name: "Budi",
    email: "budi@contoh.id",
    password: "password123",
    workspaceName: "",
  });
  await registerAccount({
    name: "Sari",
    email: "sari@contoh.id",
    password: "password123",
  });
  await registerAccount({
    name: "",
    email: "tanpa@contoh.id",
    password: "password123",
  });

  assert.deepEqual(
    calls.map((c) => (c.body as { workspace_name: string }).workspace_name),
    ["", "Sari Workspace", "My Workspace"],
  );
});

test("registerAccount skips phone PATCH when phone is missing or default_workspace is null", async () => {
  replies["/auth/register"] = {
    status: 201,
    body: {
      token: "tok-a",
      user: { id: "u1" },
      default_workspace: { id: "ws1", name: "Toko", role: "owner" },
    },
  };
  await registerAccount({
    name: "Sari",
    email: "sari@contoh.id",
    password: "password123",
    workspaceName: "Toko",
  });
  await registerAccount({
    name: "Sari",
    email: "sari2@contoh.id",
    password: "password123",
    workspaceName: "Toko",
    phone: "   ",
  });

  replies["/auth/register"] = {
    status: 201,
    body: {
      token: "tok-b",
      user: { id: "u2" },
      default_workspace: null,
    },
  };
  await registerAccount({
    name: "Tamu",
    email: "tamu@contoh.id",
    password: "password123",
    workspaceName: "",
    phone: "+6281234567890",
  });

  assert.equal(calls.length, 3);
  assert.ok(calls.every((c) => c.path === "/auth/register"));
});

test("registerAccount still returns token when phone PATCH fails", async () => {
  replies["/auth/register"] = {
    status: 201,
    body: {
      token: "tok-http-fail",
      user: { id: "u1" },
      default_workspace: { id: "ws1", name: "Toko", role: "owner" },
    },
  };
  replies["/workspaces/ws1/members/phone"] = {
    status: 500,
    body: { detail: "Server error" },
  };

  const first = await registerAccount({
    name: "Sari",
    email: "sari@contoh.id",
    password: "password123",
    workspaceName: "Toko",
    phone: "+6281234567890",
  });
  assert.deepEqual(first, { token: "tok-http-fail" });
  assert.equal(calls.length, 2);

  calls = [];
  replies["/auth/register"] = {
    status: 201,
    body: {
      token: "tok-net-fail",
      user: { id: "u2" },
      default_workspace: { id: "ws2", name: "Toko 2", role: "owner" },
    },
  };
  failures["/workspaces/ws2/members/phone"] = new TypeError("Failed to fetch");

  const second = await registerAccount({
    name: "Budi",
    email: "budi@contoh.id",
    password: "password123",
    workspaceName: "Toko 2",
    phone: "+6281298765432",
  });
  assert.deepEqual(second, { token: "tok-net-fail" });
  assert.equal(calls.length, 2);
});

function httpError(message: string, status: number): Error & { status: number } {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

test("signInErrorMessage translates every branch accurately", () => {
  assert.equal(
    signInErrorMessage(httpError("An account with this email already exists", 409), "signUp"),
    "Email ini sudah terdaftar. Silakan masuk.",
  );

  for (const raw of [
    "InvalidAccountId",
    "InvalidSecret",
    "Invalid credentials",
    "Invalid email or password",
  ]) {
    assert.equal(signInErrorMessage(httpError(raw, 401), "signIn"), "Email atau kata sandi salah.");
    assert.equal(signInErrorMessage(httpError(raw, 401), "signUp"), "Email atau kata sandi salah.");
    assert.equal(
      signInErrorMessage(httpError(raw, 401), "admin"),
      "Incorrect admin email or password.",
    );
  }

  assert.equal(
    signInErrorMessage(httpError("Terlalu banyak percobaan. Coba lagi dalam 5 menit.", 429), "signIn"),
    "Terlalu banyak percobaan. Coba lagi dalam 5 menit.",
  );

  assert.equal(
    signInErrorMessage(new TypeError("Failed to fetch"), "signIn"),
    "Server tidak bisa dihubungi. Periksa internet Anda, lalu coba lagi.",
  );
  assert.equal(
    signInErrorMessage(null, "signUp"),
    "Server tidak bisa dihubungi. Periksa internet Anda, lalu coba lagi.",
  );
  assert.equal(
    signInErrorMessage(Object.assign(new Error("Offline"), { status: "none" }), "admin"),
    "Server tidak bisa dihubungi. Periksa internet Anda, lalu coba lagi.",
  );

  assert.equal(
    signInErrorMessage(httpError("Validation error", 400), "signUp"),
    "Akun belum bisa dibuat. Periksa isian Anda, lalu coba lagi.",
  );
  assert.equal(
    signInErrorMessage(httpError("Internal error", 500), "signIn"),
    "Belum bisa masuk. Periksa email dan kata sandi Anda.",
  );
  assert.equal(
    signInErrorMessage(httpError("Internal error", 500), "admin"),
    "Belum bisa masuk. Periksa email dan kata sandi Anda.",
  );
});
