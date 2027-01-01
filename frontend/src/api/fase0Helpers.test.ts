import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildBriefChoicePrompt,
  buildCampaignMapStages,
  buildDecisionQueue,
  resolveMapCardStatus,
} from "./fase0Helpers.ts";
import { INITIAL_BUSINESSES } from "./mock.ts";
import { createEmptyBrief } from "./briefChatEngine.ts";
import type { AssetItem } from "./types.ts";

function makeAsset(id: string, status: AssetItem["status"], note?: string): AssetItem {
  return {
    id,
    jenis: "caption",
    brief_id: "brf_1",
    brief_versi: 1,
    pelanggan: null,
    isi: "Caption uji",
    diskon_persen: 10,
    status,
    pelanggaran: note ? [{ aturan: "P-01", pesan: note }] : [],
  };
}

describe("fase0Helpers", () => {
  it("resolves campaign map status strictly by priority: ditahan > lolos > disetujui > dipakai > kedaluwarsa", () => {
    assert.equal(resolveMapCardStatus([]).label, "Belum dikerjakan");
    assert.equal(
      resolveMapCardStatus([makeAsset("1", "kedaluwarsa")]).label,
      "Perlu dibuat ulang",
    );
    assert.equal(
      resolveMapCardStatus([makeAsset("1", "kedaluwarsa"), makeAsset("2", "dipakai")]).label,
      "Tayang atau terkirim",
    );
    assert.equal(
      resolveMapCardStatus([makeAsset("1", "dipakai"), makeAsset("2", "disetujui")]).label,
      "Disetujui",
    );
    assert.equal(
      resolveMapCardStatus([makeAsset("1", "disetujui"), makeAsset("2", "lolos")]).label,
      "Menunggu persetujuan",
    );
    assert.equal(
      resolveMapCardStatus([makeAsset("1", "lolos"), makeAsset("2", "ditahan", "Melebihi batas")]).label,
      "Ditahan",
    );
  });

  it("builds role-specific decision queues with reasons and no auto-reply claims", () => {
    const biz = structuredClone(INITIAL_BUSINESSES[0]);
    const kreatifQueue = buildDecisionQueue(biz, "kreatif");
    assert.ok(kreatifQueue.length >= 1);
    assert.ok(kreatifQueue.every((item) => item.peran === "kreatif" && item.alasan.length > 0));

    const marketingQueue = buildDecisionQueue(biz, "marketing");
    assert.ok(marketingQueue.every((item) => item.peran === "marketing"));

    const salesQueue = buildDecisionQueue(biz, "sales");
    assert.ok(salesQueue.every((item) => item.peran === "sales"));
    assert.ok(salesQueue.every((item) => !item.alasan.includes("\u2014")));
  });

  it("builds TOFU, MOFU, and BOFU stages for Peta Campaign", () => {
    const biz = structuredClone(INITIAL_BUSINESSES[0]);
    const stages = buildCampaignMapStages(biz);
    assert.deepEqual(
      stages.map((s) => s.tahap),
      ["TOFU", "MOFU", "BOFU"],
    );
    assert.ok(stages.every((s) => s.kartu.length >= 1));
  });

  it("generates bounded choice prompts respecting company discount cap", () => {
    const biz = structuredClone(INITIAL_BUSINESSES[0]);
    const brief = createEmptyBrief({
      id: "brf_empty",
      campaignId: "cmp_empty",
      batasDiskonPersen: 12,
    });

    brief.isi.nama_campaign = "Campaign Uji";
    brief.isi.tujuan = "Repeat order";
    brief.isi.audiens = "Perempuan 20-30";
    brief.isi.produk = "Serum Contoh 30 ml";
    brief.isi.harga_normal = 129000;
    brief.hitungan.bagian_kosong = ["diskon_persen"];

    const prompt = buildBriefChoicePrompt(brief, biz.profile, biz.products);
    assert.ok(prompt);
    assert.equal(prompt.field, "diskon_persen");
    assert.ok(prompt.pilihan.length >= 2 && prompt.pilihan.length <= 4);
    assert.ok(prompt.pilihan.some((opt) => opt.pesan.includes("12%")));
    assert.ok(!prompt.pilihan.some((opt) => opt.pesan.includes("15%")));
  });
});
