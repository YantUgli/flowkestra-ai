import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerRoleQuestion,
  computeBriefVersionDiff,
  createEmptyBrief,
  extractExplicitBudget,
  parseBriefChatMessage,
} from "./briefChatEngine.ts";
import type { BriefResponse, ProductCatalogItem, ProfileMock } from "./types.ts";

const PRODUCTS: ProductCatalogItem[] = [
  { id: "prd_1", nama: "Serum Contoh 30 ml", hargaNormal: 129000, batasDiskonPersen: 15 },
  { id: "prd_2", nama: "Toner Hydrating 100 ml", hargaNormal: 95000, batasDiskonPersen: 10 },
];

const PROFILE: ProfileMock = {
  status: "dikonfirmasi",
  versi: 1,
  diperbarui_oleh: "Owner",
  url_halaman: "https://brand-contoh.example",
  bagian: [
    { kunci: "nama", label: "Nama perusahaan", nilai: "Brand Contoh", sumber: "Owner", wajib: true },
    { kunci: "batas_diskon_persen", label: "Batas diskon", nilai: "15%", sumber: "Owner", wajib: true },
    { kunci: "kata_terlarang", label: "Kata terlarang", nilai: "pasti sembuh", sumber: "Owner", wajib: true },
    { kunci: "manfaat_boleh_diklaim", label: "Manfaat", nilai: "Membantu melembapkan kulit", sumber: "Owner", wajib: true },
  ],
};

describe("briefChatEngine", () => {
  it("never parses age range 20-30 as budget Rp30", () => {
    assert.equal(extractExplicitBudget("Audiensnya perempuan 20-30 tahun"), null);
    assert.equal(extractExplicitBudget("Diskon 15% target 60 order"), null);
    assert.equal(extractExplicitBudget("Anggaran 2.5 juta"), 2500000);
    assert.equal(extractExplicitBudget("budget Rp 3.000.000"), 3000000);
    assert.equal(extractExplicitBudget("dana 500rb"), 500000);
  });

  it("updates audiens without polluting anggaran_rupiah on empty brief", () => {
    const empty = createEmptyBrief({
      id: "brf_new",
      campaignId: "cmp_new",
      batasDiskonPersen: 15,
    });
    const res = parseBriefChatMessage({
      text: "Audiensnya perempuan 20-30 tahun dengan kulit kusam",
      brief: empty,
      products: PRODUCTS,
      companyDiscountCap: 15,
      companyName: "Brand Contoh",
    });
    assert.equal(res.updatedBrief.isi.audiens, "Perempuan 20-30 tahun dengan kulit kusam");
    assert.equal(res.updatedBrief.isi.anggaran_rupiah, null);
    assert.equal(res.updatedBrief.hitungan.bisa_diajukan, false);
  });

  it("binds selected product price and enforces per-company discount cap (T-03)", () => {
    const empty = createEmptyBrief({
      id: "brf_toner",
      campaignId: "cmp_toner",
      batasDiskonPersen: 15,
    });
    const res = parseBriefChatMessage({
      text: "Buatkan brief untuk Toner Hydrating 100 ml dengan diskon campaign 20% dan anggaran 2 juta",
      brief: empty,
      products: PRODUCTS,
      companyDiscountCap: 15,
      companyName: "Brand Contoh",
    });
    assert.equal(res.updatedBrief.isi.produk, "Toner Hydrating 100 ml");
    assert.equal(res.updatedBrief.isi.harga_normal, 95000);
    assert.equal(res.updatedBrief.hitungan.batas_diskon_persen, 15);
    assert.equal(res.updatedBrief.isi.diskon_persen, null);
    assert.ok(res.rejectedReasons.some((r) => r.includes("15%") && r.includes("perusahaan")));
    assert.equal(res.updatedBrief.isi.anggaran_rupiah, 2000000);
    assert.ok((res.researchFindings?.length ?? 0) >= 2);
  });

  it("answers Sales role chat with exact max discount 15% from active brief", () => {
    const brief: BriefResponse = {
      id: "brf_1",
      campaign_id: "cmp_1",
      versi: 1,
      status: "disetujui",
      isi: {
        nama_campaign: "Serum Januari",
        tujuan: "Repeat order",
        audiens: "Perempuan 20-30 tahun",
        produk: "Serum Contoh 30 ml",
        harga_normal: 129000,
        diskon_persen: 10,
        diskon_sales_maks_persen: 15,
        kode_promo: "GLOW10",
        channel: ["Instagram", "WhatsApp"],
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

    const reply = answerRoleQuestion({
      role: "sales",
      text: "Berapa diskon maksimal yang boleh saya kasih?",
      companyName: "Brand Contoh",
      profile: PROFILE,
      products: PRODUCTS,
      brief,
    });
    assert.match(reply, /15%/);
    assert.match(reply, /10%/);
  });

  it("computes readable diff between brief versions", () => {
    const v1 = createEmptyBrief({
      id: "brf_1",
      campaignId: "cmp_1",
      namaCampaign: "Serum Januari",
      batasDiskonPersen: 15,
    });
    const v2: BriefResponse = {
      ...structuredClone(v1),
      id: "brf_2",
      versi: 2,
      isi: { ...v1.isi, anggaran_rupiah: 3000000, diskon_persen: 10 },
    };
    const diff = computeBriefVersionDiff(v1, v2);
    assert.ok(diff.some((d) => d.field === "anggaran_rupiah" && d.before === "Belum diisi" && d.after === "Rp3.000.000"));
    assert.ok(diff.some((d) => d.field === "diskon_persen" && d.after === "10%"));
  });
});
