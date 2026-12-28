import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDefaultRoleModules,
  calculateQuotationTotals,
  summarizeCashflow,
  summarizeInvoices,
  summarizePipeline,
} from "./roleModules.ts";

describe("B2C, UMKM, and B2B role module helpers", () => {
  it("calculates quotation totals accurately with PPN 11% (B2B) and 0% (UMKM)", () => {
    const b2b = calculateQuotationTotals({
      jumlahUnit: 10,
      hargaSatuan: 200000,
      diskonPersen: 10,
      ppnPersen: 11,
    });
    assert.equal(b2b.subtotal, 2000000);
    assert.equal(b2b.nominalDiskon, 200000);
    assert.equal(b2b.dpp, 1800000);
    assert.equal(b2b.nominalPpn, 198000);
    assert.equal(b2b.total, 1998000);

    const umkm = calculateQuotationTotals({
      jumlahUnit: 5,
      hargaSatuan: 85000,
      diskonPersen: 0,
      ppnPersen: 0,
    });
    assert.equal(umkm.nominalPpn, 0);
    assert.equal(umkm.total, 425000);
  });

  it("summarizes sales pipeline totals and weighted forecast accurately", () => {
    const summary = summarizePipeline([
      {
        id: "d1",
        judul: "Deal A",
        kontak: "A",
        modelBisnis: "b2b",
        nilaiRupiah: 10000000,
        tahap: "penawaran",
        probabilitasPersen: 60,
        targetTutup: "2027-01-20",
        catatan: "",
      },
      {
        id: "d2",
        judul: "Deal B",
        kontak: "B",
        modelBisnis: "b2b",
        nilaiRupiah: 5000000,
        tahap: "menang",
        probabilitasPersen: 100,
        targetTutup: "2026-12-26",
        catatan: "",
      },
    ]);
    assert.equal(summary.totalAktifRupiah, 10000000);
    assert.equal(summary.tertimbangRupiah, 6000000);
    assert.equal(summary.menangRupiah, 5000000);
    assert.equal(summary.jumlahAktif, 1);
    assert.equal(summary.jumlahMenang, 1);
  });

  it("summarizes invoices and cashflow net balance by category", () => {
    const invSummary = summarizeInvoices([
      {
        id: "i1",
        nomor: "INV-1",
        pelanggan: "Klien 1",
        sumber: "PO",
        totalRupiah: 3000000,
        termin: "Net-30",
        jatuhTempo: "2026-12-20",
        status: "lunas",
        dibayarPada: "2026-12-19",
      },
      {
        id: "i2",
        nomor: "INV-2",
        pelanggan: "Klien 2",
        sumber: "PO",
        totalRupiah: 1500000,
        termin: "Net-30",
        jatuhTempo: "2026-12-24",
        status: "jatuh_tempo",
        dibayarPada: null,
      },
    ]);
    assert.equal(invSummary.totalLunas, 3000000);
    assert.equal(invSummary.totalJatuhTempo, 1500000);
    assert.equal(invSummary.jumlahJatuhTempo, 1);

    const cfSummary = summarizeCashflow([
      {
        id: "c1",
        tanggal: "2026-12-19",
        jenis: "masuk",
        kategori: "Penjualan",
        keterangan: "Bayar INV-1",
        nominalRupiah: 3000000,
      },
      {
        id: "c2",
        tanggal: "2026-12-20",
        jenis: "keluar",
        kategori: "Produksi / HPP",
        keterangan: "Bahan",
        nominalRupiah: 1200000,
      },
    ]);
    assert.equal(cfSummary.totalMasuk, 3000000);
    assert.equal(cfSummary.totalKeluar, 1200000);
    assert.equal(cfSummary.arusKasBersih, 1800000);
    assert.equal(cfSummary.perKategori.length, 2);
  });

  it("keeps default promo codes and quotations within business discount cap across models", () => {
    for (const model of ["b2c", "umkm", "b2b"] as const) {
      const cap = 12;
      const mod = buildDefaultRoleModules({
        idPrefix: `test_${model}`,
        modelBisnis: model,
        companyName: "Test Co",
        mainProduct: "Produk Uji",
        unitPrice: 100000,
        discountCap: cap,
        promoCode: "UJI10",
      });
      assert.ok(mod.promoCodes.every((p) => p.diskonPersen <= cap));
      assert.ok(mod.salesQuotations.every((q) => q.diskonPersen <= cap));
      assert.equal(mod.salesQuotations[0]?.ppnPersen, model === "b2b" ? 11 : 0);
    }
  });
});
