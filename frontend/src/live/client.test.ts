import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createLiveClient,
  LiveApiError,
  parseSseStream,
  type LiveStreamEvent,
} from "./client.ts";

describe("createLiveClient", () => {
  it("sends URL, method, Authorization header, and JSON body accurately", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init });
      return new Response(
        JSON.stringify({
          id: "brf_1",
          campaign_id: "cmp/1",
          versi: 1,
          status: "menunggu",
          isi: {},
          hitungan: {
            harga_promo: null,
            batas_diskon_persen: null,
            bagian_kosong: [],
            bisa_diajukan: true,
          },
          catatan: "Oke",
          diputuskan_oleh: null,
          diputuskan_pada: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const client = createLiveClient({
      baseUrl: "https://api.flowkestra.test/",
      token: "tok_owner_123",
      fetchImpl: mockFetch,
    });

    await client.decideBrief("brf/1", { keputusan: "setujui", catatan: "Oke" });
    await client.submitBrief("brf/1");
    await client.createBriefVersion("cmp/1");
    await client.updateProfile({ batas_diskon_persen: 15 });
    await client.getQueue();
    await client.getProcess("prc/1");

    assert.equal(calls[0].url, "https://api.flowkestra.test/api/v1/brief/brf%2F1/keputusan");
    assert.equal(calls[0].init?.method, "POST");
    assert.equal(
      new Headers(calls[0].init?.headers).get("Authorization"),
      "Bearer tok_owner_123",
    );
    assert.equal(
      new Headers(calls[0].init?.headers).get("Content-Type"),
      "application/json",
    );
    assert.equal(
      calls[0].init?.body,
      JSON.stringify({ keputusan: "setujui", catatan: "Oke" }),
    );
    assert.equal(calls[1].url, "https://api.flowkestra.test/api/v1/brief/brf%2F1/ajukan");
    assert.equal(calls[1].init?.method, "POST");
    assert.equal(calls[2].url, "https://api.flowkestra.test/api/v1/campaign/cmp%2F1/brief");
    assert.equal(calls[2].init?.method, "POST");
    assert.equal(calls[3].url, "https://api.flowkestra.test/api/v1/profil");
    assert.equal(calls[3].init?.method, "PATCH");
    assert.equal(calls[3].init?.body, JSON.stringify({ batas_diskon_persen: 15 }));
    assert.equal(calls[4].url, "https://api.flowkestra.test/api/v1/antrean");
    assert.equal(calls[5].url, "https://api.flowkestra.test/api/v1/proses/prc%2F1");
  });

  it("maps structured API error bodies to LiveApiError", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            kode: "VALIDASI_GAGAL",
            pesan: "Data brief belum lengkap.",
            rincian: ["Tujuan wajib diisi."],
          },
        }),
        { status: 422, headers: { "Content-Type": "application/json" } },
      );

    const client = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_owner",
      fetchImpl: mockFetch,
    });

    await assert.rejects(
      () => client.listCampaigns(),
      (err: unknown) => {
        assert.ok(err instanceof LiveApiError);
        assert.equal(err.status, 422);
        assert.equal(err.kode, "VALIDASI_GAGAL");
        assert.equal(err.pesan, "Data brief belum lengkap.");
        assert.deepEqual(err.rincian, ["Tujuan wajib diisi."]);
        return true;
      },
    );
  });

  it("maps network failures to LiveApiError with status 0 and kode JARINGAN", async () => {
    const mockFetch: typeof fetch = async () => {
      throw new TypeError("Failed to fetch");
    };

    const client = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_owner",
      fetchImpl: mockFetch,
    });

    await assert.rejects(
      () => client.getMe(),
      (err: unknown) => {
        assert.ok(err instanceof LiveApiError);
        assert.equal(err.status, 0);
        assert.equal(err.kode, "JARINGAN");
        assert.equal(err.pesan, "Tidak bisa terhubung ke server Flowkestra.");
        assert.deepEqual(err.rincian, []);
        return true;
      },
    );
  });

  it("returns null for 404 PROFIL_TIDAK_DITEMUKAN and throws for other 404s", async () => {
    const profileNotFoundFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            kode: "PROFIL_TIDAK_DITEMUKAN",
            pesan: "Profil belum dibuat.",
            rincian: [],
          },
        }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      );

    const client1 = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_owner",
      fetchImpl: profileNotFoundFetch,
    });
    assert.equal(await client1.getProfile(), null);

    const otherNotFoundFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            kode: "TIDAK_DITEMUKAN",
            pesan: "Campaign tidak ditemukan.",
            rincian: [],
          },
        }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      );

    const client2 = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_owner",
      fetchImpl: otherNotFoundFetch,
    });

    await assert.rejects(
      () => client2.getProfile(),
      (err: unknown) => {
        assert.ok(err instanceof LiveApiError);
        assert.equal(err.status, 404);
        assert.equal(err.kode, "TIDAK_DITEMUKAN");
        return true;
      },
    );

    await assert.rejects(
      () => client2.getCampaign("missing-id"),
      (err: unknown) => {
        assert.ok(err instanceof LiveApiError);
        assert.equal(err.status, 404);
        assert.equal(err.kode, "TIDAK_DITEMUKAN");
        return true;
      },
    );
  });

  it("parses SSE chunks split inside a line and inside a multi-byte UTF-8 character", async () => {
    const encoder = new TextEncoder();
    const raw =
      'event: mulai\ndata: {"proses_id":"prc_1","jenis":"ekstrak_profil"}\n\n' +
      'event: langkah\ndata: {"urutan":1,"nama":"baca","ringkasan":"Kopi \u2014 caf\u00e9 \ud83d\ude80","status":"selesai"}\n\n' +
      'event: selesai\ndata: {"proses_id":"prc_1","hasil":{"ok":true}}\n\n';
    const fullBytes = encoder.encode(raw);
    const euroOrEmDashIdx = fullBytes.indexOf(0xe2);
    assert.ok(euroOrEmDashIdx > 0);
    const part1 = fullBytes.slice(0, 20);
    const part2 = fullBytes.slice(20, euroOrEmDashIdx + 1);
    const part3 = fullBytes.slice(euroOrEmDashIdx + 1);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(part1);
        controller.enqueue(part2);
        controller.enqueue(part3);
        controller.close();
      },
    });

    const events: LiveStreamEvent[] = [];
    await parseSseStream(stream, (event) => events.push(event));

    assert.deepEqual(events, [
      {
        event: "mulai",
        data: { proses_id: "prc_1", jenis: "ekstrak_profil" },
      },
      {
        event: "langkah",
        data: {
          urutan: 1,
          nama: "baca",
          ringkasan: "Kopi \u2014 caf\u00e9 \ud83d\ude80",
          status: "selesai",
        },
      },
      {
        event: "selesai",
        data: { proses_id: "prc_1", hasil: { ok: true } },
      },
    ]);
  });

  it("rejects with LiveApiError when SSE emits gagal", async () => {
    const encoder = new TextEncoder();
    const mockFetch: typeof fetch = async () =>
      new Response(
        encoder.encode(
          'event: mulai\ndata: {"proses_id":"prc_2","jenis":"ekstrak_profil"}\n\n' +
            'event: gagal\ndata: {"kode":"HALAMAN_TIDAK_TERBACA","pesan":"Halaman gagal dibaca."}\n\n',
        ),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );

    const client = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_owner",
      fetchImpl: mockFetch,
    });

    const seen: LiveStreamEvent[] = [];
    await assert.rejects(
      () => client.extractProfile("https://contoh.id", (ev) => seen.push(ev)),
      (err: unknown) => {
        assert.ok(err instanceof LiveApiError);
        assert.equal(err.kode, "HALAMAN_TIDAK_TERBACA");
        assert.equal(err.pesan, "Halaman gagal dibaca.");
        return true;
      },
    );
    assert.equal(seen.length, 2);
    assert.equal(seen[1].event, "gagal");
  });

  it("rejects with ALIRAN_TERPUTUS when SSE stream ends without selesai or gagal", async () => {
    const encoder = new TextEncoder();
    const mockFetch: typeof fetch = async () =>
      new Response(
        encoder.encode(
          'event: mulai\ndata: {"proses_id":"prc_3","jenis":"susun_brief"}\n\n',
        ),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );

    const client = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_kreatif",
      fetchImpl: mockFetch,
    });

    await assert.rejects(
      () => client.sendMessage("cmp_1", "Buatkan brief", () => {}),
      (err: unknown) => {
        assert.ok(err instanceof LiveApiError);
        assert.equal(err.kode, "ALIRAN_TERPUTUS");
        assert.equal(err.pesan, "Sambungan terputus sebelum proses selesai.");
        return true;
      },
    );
  });

  it("rejects with ALIRAN_TERPUTUS when the connection drops mid-stream", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        new ReadableStream<Uint8Array>({
          pull(controller) {
            controller.error(new TypeError("network error"));
          },
        }),
        { status: 200 },
      );
    const client = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok",
      fetchImpl: mockFetch,
    });
    await assert.rejects(
      client.sendMessage("cmp_1", "Halo", () => {}),
      (err: unknown) => err instanceof LiveApiError && err.kode === "ALIRAN_TERPUTUS",
    );
  });

  it("resolves extractProfile and sendMessage after selesai event", async () => {
    const encoder = new TextEncoder();
    const calls: { url: string; body?: BodyInit | null; auth: string | null }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({
        url: String(input),
        body: init?.body,
        auth: new Headers(init?.headers).get("Authorization"),
      });
      return new Response(
        encoder.encode(
          'event: selesai\ndata: {"proses_id":"prc_4","hasil":{"ok":true}}\n\n',
        ),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    };

    const client = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_kreatif",
      fetchImpl: mockFetch,
    });

    await client.extractProfile("https://contoh.id", () => {});
    await client.sendMessage("cmp/4", "Halo AI", () => {});

    assert.equal(calls[0].url, "https://api.flowkestra.test/api/v1/profil/ekstrak");
    assert.equal(calls[0].body, JSON.stringify({ url: "https://contoh.id" }));
    assert.equal(calls[0].auth, "Bearer tok_kreatif");
    assert.equal(
      calls[1].url,
      "https://api.flowkestra.test/api/v1/campaign/cmp%2F4/pesan",
    );
    assert.equal(calls[1].body, JSON.stringify({ isi: "Halo AI" }));
  });

  it("resolves when selesai carries a list hasil", async () => {
    const encoder = new TextEncoder();
    const mockFetch: typeof fetch = async () =>
      new Response(
        encoder.encode(
          'event: selesai\ndata: {"proses_id":"prc_5","hasil":[{"id":"t_1"}]}\n\n',
        ),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );

    const client = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_kreatif",
      fetchImpl: mockFetch,
    });

    const events: LiveStreamEvent[] = [];
    await client.createTasks("brf_1", (ev) => events.push(ev));

    assert.deepEqual(events, [
      {
        event: "selesai",
        data: { proses_id: "prc_5", hasil: [{ id: "t_1" }] },
      },
    ]);
  });

  it("resolves when selesai has proses_id null and a list hasil", async () => {
    const encoder = new TextEncoder();
    const mockFetch: typeof fetch = async () =>
      new Response(
        encoder.encode(
          'event: selesai\ndata: {"proses_id":null,"hasil":[{"id":"t_existing"}]}\n\n',
        ),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );

    const client = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_kreatif",
      fetchImpl: mockFetch,
    });

    const events: LiveStreamEvent[] = [];
    await client.createTasks("brf_1", (ev) => events.push(ev));

    assert.deepEqual(events, [
      {
        event: "selesai",
        data: { proses_id: null, hasil: [{ id: "t_existing" }] },
      },
    ]);
  });

  it("rejects with ALIRAN_TERPUTUS when selesai is missing hasil", async () => {
    const encoder = new TextEncoder();
    const mockFetch: typeof fetch = async () =>
      new Response(
        encoder.encode(
          'event: mulai\ndata: {"proses_id":"prc_6","jenis":"susun_tugas"}\n\n' +
            'event: selesai\ndata: {"proses_id":"prc_6"}\n\n',
        ),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );

    const client = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_kreatif",
      fetchImpl: mockFetch,
    });

    const events: LiveStreamEvent[] = [];
    await assert.rejects(
      () => client.createTasks("brf_1", (ev) => events.push(ev)),
      (err: unknown) => {
        assert.ok(err instanceof LiveApiError);
        assert.equal(err.kode, "ALIRAN_TERPUTUS");
        assert.equal(err.pesan, "Sambungan terputus sebelum proses selesai.");
        return true;
      },
    );
    assert.equal(events.length, 1);
    assert.equal(events[0].event, "mulai");
  });

  it("getMyPhone sends workspace members request and resolves the current user's phone", async () => {
    const calls: { url: string; method?: string; auth: string | null }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({
        url: String(input),
        method: init?.method,
        auth: new Headers(init?.headers).get("Authorization"),
      });
      return new Response(
        JSON.stringify({
          my_user_id: "usr_me",
          members: [
            { user_id: "usr_other", phone_number: "081111111111" },
            { user_id: "usr_me", phone_number: " 0812 3456 7890 " },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const client = createLiveClient({
      baseUrl: "https://api.flowkestra.test/",
      token: "tok_owner_phone",
      fetchImpl: mockFetch,
    });

    assert.equal(await client.getMyPhone("ws/1"), "0812 3456 7890");
    assert.equal(
      calls[0].url,
      "https://api.flowkestra.test/api/v1/workspaces/ws%2F1/members",
    );
    assert.equal(calls[0].method, "GET");
    assert.equal(calls[0].auth, "Bearer tok_owner_phone");
  });

  it("getMyPhone returns null when phone is empty or own user is missing", async () => {
    const emptyPhoneFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          my_user_id: "usr_me",
          members: [{ user_id: "usr_me", phone_number: "   " }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );

    const client1 = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_owner",
      fetchImpl: emptyPhoneFetch,
    });
    assert.equal(await client1.getMyPhone("ws_1"), null);

    const missingUserFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          my_user_id: "usr_me",
          members: [{ user_id: "usr_other", phone_number: "081234567890" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );

    const client2 = createLiveClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_owner",
      fetchImpl: missingUserFetch,
    });
    assert.equal(await client2.getMyPhone("ws_1"), null);
  });
});
