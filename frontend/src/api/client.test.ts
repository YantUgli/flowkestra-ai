import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createFlowkestraClient,
  FlowkestraApiError,
  parseSseJson,
  parseSseStream,
  type SseEvent,
} from "./client.ts";

describe("Flowkestra FastAPI client (40 OpenAPI endpoints)", () => {
  it("sends Authorization Bearer header and builds query params accurately", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init });
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const client = createFlowkestraClient({
      baseUrl: "https://api.flowkestra.test/",
      token: "tok_owner_123",
      fetchImpl: mockFetch,
    });

    await client.listCustomers("waktunya_beli");
    assert.equal(calls.length, 1);
    assert.equal(
      calls[0].url,
      "https://api.flowkestra.test/api/v1/pelanggan?segmen=waktunya_beli",
    );
    const headers = new Headers(calls[0].init?.headers);
    assert.equal(headers.get("Authorization"), "Bearer tok_owner_123");
  });

  it("throws typed FlowkestraApiError from structured API error payload", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            kode: "HALAMAN_TIDAK_TERBACA",
            pesan: "Halaman belum bisa dibaca.",
            rincian: ["Periksa alamat HTTPS."],
          },
        }),
        { status: 422, headers: { "Content-Type": "application/json" } },
      );

    const client = createFlowkestraClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_owner",
      fetchImpl: mockFetch,
    });

    await assert.rejects(
      () => client.getProfile(),
      (err: unknown) => {
        assert.ok(err instanceof FlowkestraApiError);
        assert.equal(err.status, 422);
        assert.equal(err.kode, "HALAMAN_TIDAK_TERBACA");
        assert.deepEqual(err.rincian, ["Periksa alamat HTTPS."]);
        return true;
      },
    );
  });

  it("posts raw text/csv body for orders and campaign metrics", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init });
      return new Response(
        JSON.stringify({ baru: 2, diperbarui: 1, bermasalah: [] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const client = createFlowkestraClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_sales",
      fetchImpl: mockFetch,
    });

    const csv = "nomor,tanggal,nama\nORD-1,2026-12-01,Dewi";
    const result = await client.importOrdersCsv(csv);
    assert.equal(result.baru, 2);
    assert.equal(calls[0].url, "https://api.flowkestra.test/api/v1/impor/pesanan");
    assert.equal(calls[0].init?.body, csv);
    assert.equal(
      new Headers(calls[0].init?.headers).get("Content-Type"),
      "text/csv; charset=utf-8",
    );

    await client.importMetricsCsv("cmp_1", "tanggal,reach\n2026-12-01,500");
    assert.equal(
      calls[1].url,
      "https://api.flowkestra.test/api/v1/campaign/cmp_1/metrik",
    );
  });

  it("calls newly added queue, map, profile, task, and WhatsApp link endpoints", async () => {
    const calls: { url: string; method?: string; body?: BodyInit | null }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), method: init?.method, body: init?.body });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const client = createFlowkestraClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_1",
      fetchImpl: mockFetch,
    });

    await client.getQueue();
    await client.getCampaignMap("cmp_9");
    await client.updateProfile({ batas_diskon_persen: 15 });
    await client.confirmProfile();
    await client.updateTaskStatus("tsk_1", "selesai");
    await client.createWhatsAppLink("ast_7");

    assert.equal(calls[0].url, "https://api.flowkestra.test/api/v1/antrean");
    assert.equal(calls[1].url, "https://api.flowkestra.test/api/v1/campaign/cmp_9/peta");
    assert.equal(calls[2].method, "PATCH");
    assert.equal(calls[2].body, JSON.stringify({ batas_diskon_persen: 15 }));
    assert.equal(calls[3].url, "https://api.flowkestra.test/api/v1/profil/konfirmasi");
    assert.equal(calls[4].url, "https://api.flowkestra.test/api/v1/tugas/tsk_1");
    assert.equal(calls[5].url, "https://api.flowkestra.test/api/v1/aset/ast_7/tautan-wa");
  });

  it("parses chunked SSE streams via fetch ReadableStream (without EventSource)", async () => {
    const encoder = new TextEncoder();
    const chunks = [
      'event: mulai\ndata: {"proses_id":"prc_1"}\n\nevent: lang',
      'kah\ndata: {"urutan":1,"nama":"cari_web","ringkasan":"Riset"}\n\n',
      'event: selesai\ndata: {"proses_id":"prc_1"}\n\n',
    ];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });

    const events: SseEvent[] = [];
    await parseSseStream(stream, (event) => events.push(event));
    assert.deepEqual(events, [
      { event: "mulai", data: '{"proses_id":"prc_1"}' },
      {
        event: "langkah",
        data: '{"urutan":1,"nama":"cari_web","ringkasan":"Riset"}',
      },
      { event: "selesai", data: '{"proses_id":"prc_1"}' },
    ]);
    assert.deepEqual(
      parseSseJson<{ urutan: number; nama: string; ringkasan: string }>(events[1].data),
      { urutan: 1, nama: "cari_web", ringkasan: "Riset" },
    );
    assert.equal(parseSseJson("bukan-json"), null);
  });

  it("streams profile extraction and campaign chat via POST with Bearer token", async () => {
    const encoder = new TextEncoder();
    const calls: { url: string; headers: Headers; body?: BodyInit | null }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({
        url: String(input),
        headers: new Headers(init?.headers),
        body: init?.body,
      });
      return new Response(
        encoder.encode('event: gagal\ndata: {"kode":"HALAMAN_TIDAK_TERBACA","pesan":"Gagal"}\n\n'),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      );
    };

    const client = createFlowkestraClient({
      baseUrl: "https://api.flowkestra.test",
      token: "tok_owner",
      fetchImpl: mockFetch,
    });

    const seen: SseEvent[] = [];
    await client.extractProfileStream("https://contoh.id", (ev) => seen.push(ev));
    await client.sendCampaignMessageStream("cmp_1", "Halo AI", (ev) => seen.push(ev));

    assert.equal(calls[0].url, "https://api.flowkestra.test/api/v1/profil/ekstrak");
    assert.equal(calls[0].headers.get("Authorization"), "Bearer tok_owner");
    assert.equal(calls[0].headers.get("Accept"), "text/event-stream");
    assert.equal(calls[0].body, JSON.stringify({ url: "https://contoh.id" }));
    assert.equal(calls[1].url, "https://api.flowkestra.test/api/v1/campaign/cmp_1/pesan");
    assert.equal(seen.length, 2);
    assert.equal(seen[0].event, "gagal");
  });
});
