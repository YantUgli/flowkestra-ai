import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCsvString,
  calculateUnitEconomics,
  evaluateCaptionGuardrails,
  extractProfileFromUrl,
  formatAuditTimestamp,
  getMissingMandatoryProfileFields,
  parseNumericRupiah,
  parseOrderCsvText,
  parseReachCsvText,
  SAMPLE_REACH_CSV,
} from "./workspaceHelpers.ts";

describe("workspace business helpers (finance, guardrails, csv)", () => {
  it("calculates unit economics strictly when COGS exists and stays null when missing", () => {
    assert.equal(parseNumericRupiah("Belum diisi"), null);
    assert.equal(parseNumericRupiah("Rp45.000"), 45000);

    const missing = calculateUnitEconomics({
      hargaNormal: 129000,
      diskonPersen: 10,
      cogsRupiah: null,
      biayaAdminRupiah: 5000,
      anggaranRupiah: 2500000,
      targetOrder: 60,
    });
    assert.equal(missing.hargaPromo, 116100);
    assert.equal(missing.marginPerUnit, null);
    assert.equal(missing.breakEvenOrder, null);

    const ready = calculateUnitEconomics({
      hargaNormal: 129000,
      diskonPersen: 10,
      cogsRupiah: 45000,
      biayaAdminRupiah: 5000,
      anggaranRupiah: 2500000,
      targetOrder: 60,
    });
    assert.equal(ready.totalBiayaPerUnit, 50000);
    assert.equal(ready.marginPerUnit, 66100);
    assert.equal(ready.breakEvenOrder, 38);
    assert.equal(ready.projectedNetProfit, 66100 * 60 - 2500000);
    assert.equal(ready.safeMaxDiscountPercent, 61);
  });

  it("evaluates live caption guardrails cleanly across discount, promo code, forbidden terms, and limits", () => {
    const pass = evaluateCaptionGuardrails({
      isi: "Serum glowing natural! Pakai kode GLOW10 diskon 10% minggu ini.",
      diskonPersen: 10,
      briefDiskonPersen: 10,
      kodePromo: "GLOW10",
      kataTerlarangCsv: "pasti sembuh, permanen",
      platform: "instagram",
    });
    assert.equal(pass.allPass, true);

    const fail = evaluateCaptionGuardrails({
      isi: "Dijamin pasti sembuh! Hemat besar hari ini.",
      diskonPersen: 20,
      briefDiskonPersen: 10,
      kodePromo: "GLOW10",
      kataTerlarangCsv: "pasti sembuh, permanen",
      platform: "instagram",
    });
    assert.equal(fail.allPass, false);
    assert.equal(fail.checks.find((c) => c.id === "P-01")?.pass, false);
    assert.equal(fail.checks.find((c) => c.id === "kode_promo")?.pass, false);
    assert.equal(fail.checks.find((c) => c.id === "kata_terlarang")?.pass, false);
  });

  it("parses order CSV safely and neutralizes formula injection when exporting CSV", () => {
    const bad = parseOrderCsvText("tanggal,produk\n2026-12-01,Serum");
    assert.equal(bad.ok, false);

    const good = parseOrderCsvText(
      "nama,tanggal,izin_dihubungi,dikomplain,produk\nRina,2026-11-20,ya,tidak,Serum\nBudi,2026-08-01,,tidak,Serum\nSari,2026-12-20,ya,ya,Serum",
    );
    assert.equal(good.ok, true);
    assert.equal(good.customers.length, 3);
    assert.equal(good.customers[0].boleh_dihubungi, true);
    assert.equal(good.customers[0].segmen, "waktunya_beli");
    assert.equal(good.customers[1].boleh_dihubungi, false);
    assert.equal(good.customers[1].segmen, "lama_hilang");
    assert.equal(good.customers[2].segmen, "perlu_manusia");

    const csv = buildCsvString(["Nama", "Catatan"], [["=SUM(A1)", 'Halo "Tim"']]);
    assert.match(csv, /"'=SUM\(A1\)"/);
    assert.match(csv, /"Halo ""Tim"""/);
  });

  it("parses §8.5 CSV format with dedup, §7.3 segmentation, and promo revenue summary", () => {
    const sample = [
      "nomor,tanggal,nama,no_hp,boleh_dihubungi,produk,jumlah,total,kode_promo,dikomplain",
      "ORD-1001,2026-10-01,Dewi,080000000101,ya,Serum Contoh 30 ml,1,116100,GLOW10,tidak",
      "ORD-1002,2026-11-02,Dewi,080000000101,ya,Serum Contoh 30 ml,1,116100,GLOW10,tidak",
      "ORD-1003,2026-11-23,Dewi,080000000101,ya,Serum Contoh 30 ml,2,232200,GLOW10,tidak",
      "ORD-1004,2026-08-10,Budi,080000000102,ya,Toner Hydrating 100 ml,1,85500,TONER10,tidak",
      "ORD-1005,2026-12-20,Sari,080000000103,ya,Serum Contoh 30 ml,1,129000,,ya",
      "ORD-1006,2026-12-18,Andi,080000000104,tidak,Serum Contoh 30 ml,1,116100,GLOW10,tidak",
      "ORD-1003,2026-11-23,Dewi,080000000101,ya,Serum Contoh 30 ml,2,232200,GLOW10,tidak",
    ].join("\n");
    const res = parseOrderCsvText(sample, "contoh-85.csv");
    assert.equal(res.ok, true);
    assert.ok(res.report);
    assert.equal(res.report.duplikatDilewati, 1);
    assert.equal(res.report.orderTersimpan, 6);
    assert.equal(res.report.pelangganTanpaIzin, 1);
    const glow = res.report.promoSummary.find((p) => p.kodePromo === "GLOW10");
    assert.ok(glow);
    assert.equal(glow.jumlahOrder, 4);
    assert.equal(glow.totalOmzet, 580500);
    const budi = res.customers.find((c) => c.nama === "Budi");
    assert.equal(budi?.segmen, "data_kurang");
    const sari = res.customers.find((c) => c.nama === "Sari");
    assert.equal(sari?.segmen, "perlu_manusia");
  });

  it("parses reach CSV with max-per-date dedup and campaign period filtering", () => {
    const res = parseReachCsvText(SAMPLE_REACH_CSV, {
      start: "2027-01-18",
      end: "2027-01-25",
      fileName: "reach-jan.csv",
    });
    assert.equal(res.ok, true);
    assert.ok(res.report);
    assert.equal(res.report.diperbarui, 1);
    assert.equal(res.report.diLuarPeriode, 1);
    assert.equal(res.totalReach, 3200 + 4100 + 3800 + 5400 + 4700);
  });

  it("extracts profile drafts from /brand-contoh and rejects invalid URLs", () => {
    const bad = extractProfileFromUrl("bukan-url");
    assert.equal(bad.ok, false);
    const brand = extractProfileFromUrl("/brand-contoh");
    assert.equal(brand.ok, true);
    assert.equal(brand.sourceLabel, "Diekstrak dari /brand-contoh");
    assert.equal(brand.products?.length, 2);
  });

  it("formats WIB audit timestamps and validates mandatory profile fields", () => {
    const ts = formatAuditTimestamp(new Date("2026-12-29T02:15:00Z"));
    assert.equal(ts, "29 Des 2026, 09:15 WIB");

    const missing = getMissingMandatoryProfileFields(
      {
        status: "draf",
        versi: 1,
        diperbarui_oleh: null,
        url_halaman: "",
        bagian: [
          { kunci: "nama", label: "Nama perusahaan", nilai: "Brand A", sumber: "Owner", wajib: true },
          { kunci: "no_wa", label: "Nomor WhatsApp", nilai: "Belum diisi", sumber: "Menunggu", wajib: true },
        ],
      },
      [],
    );
    assert.deepEqual(missing, ["Nomor WhatsApp", "Daftar produk & baseline batas diskon"]);
  });
});
