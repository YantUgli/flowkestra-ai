import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkAsset } from "./assetChecker.ts";
import type { BriefResponse } from "./types.ts";

const APPROVED_BRIEF: BriefResponse = {
  id: "brf_1",
  campaign_id: "cmp_1",
  versi: 1,
  status: "disetujui",
  isi: {
    nama_campaign: "Serum Januari",
    tujuan: "Repeat order & pembeli baru",
    audiens: "Perempuan 20-30 tahun",
    produk: "Serum Contoh 30 ml",
    harga_normal: 129000,
    diskon_persen: 10,
    diskon_sales_maks_persen: 15,
    kode_promo: "GLOW10",
    channel: ["Instagram", "TikTok", "WhatsApp"],
    anggaran_rupiah: 2500000,
    tanggal_mulai: "2027-01-18",
    tanggal_selesai: "2027-01-25",
    target_reach: 20000,
    target_klik_wa: 300,
    target_order: 60,
  },
  hitungan: {
    harga_promo: 116100,
    batas_diskon_persen: 15,
    bagian_kosong: [],
    bisa_diajukan: true,
  },
  catatan: null,
  diputuskan_oleh: "usr_owner_mock",
  diputuskan_pada: "2026-12-28T10:00:00Z",
};

describe("assetChecker P-01 through P-08", () => {
  it("passes clean caption matching approved brief", () => {
    const violations = checkAsset({
      jenis: "caption",
      isi: "Serum Contoh 30 ml diskon 10% (Rp116.100 dari Rp129.000). Pakai kode GLOW10 periode 18-25 Januari 2027.",
      diskonPersen: 10,
      brief: APPROVED_BRIEF,
      kataTerlarangCsv: "pasti sembuh, permanen",
    });
    assert.deepEqual(violations, []);
  });

  it("blocks PDF reproduction caption claiming 50%, HEMAT50, and Rp99.000 when input is 10", () => {
    const violations = checkAsset({
      jenis: "caption",
      isi: "Diskon 50% khusus minggu ini! Pakai kode HEMAT50 harga Rp99.000",
      diskonPersen: 10,
      brief: APPROVED_BRIEF,
      kataTerlarangCsv: "pasti sembuh",
    });
    const rules = new Set(violations.map((v) => v.aturan));
    assert.ok(rules.has("P-02"));
    assert.ok(rules.has("P-03"));
    assert.ok(rules.has("P-04"));
  });

  it("catches P-01, P-05, P-06, P-07, and P-08 violations", () => {
    const draftBrief: BriefResponse = { ...APPROVED_BRIEF, status: "draf" };
    const violations = checkAsset({
      jenis: "pesan",
      isi: "Promo diskon spesial tanggal 30 Januari 2027, bikin kulit pasti sembuhnya!",
      diskonPersen: 20,
      brief: draftBrief,
      kataTerlarangCsv: "pasti sembuh",
      recipient: { boleh_dihubungi: false },
    });
    const rules = new Set(violations.map((v) => v.aturan));
    assert.ok(rules.has("P-01"));
    assert.ok(rules.has("P-02"));
    assert.ok(rules.has("P-05"));
    assert.ok(rules.has("P-06"));
    assert.ok(rules.has("P-07"));
    assert.ok(rules.has("P-08"));
  });

  it("detects hashtag underscores in forbidden words", () => {
    const violations = checkAsset({
      jenis: "caption",
      isi: "Coba sekarang #obat_jerawat diskon 10% kode GLOW10",
      diskonPersen: 10,
      brief: APPROVED_BRIEF,
      kataTerlarangCsv: "obat jerawat",
    });
    assert.ok(violations.some((v) => v.aturan === "P-06"));
  });
});
