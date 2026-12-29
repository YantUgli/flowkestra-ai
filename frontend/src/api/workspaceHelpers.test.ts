import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCsvString,
  calculateUnitEconomics,
  evaluateCaptionGuardrails,
  formatAuditTimestamp,
  getMissingMandatoryProfileFields,
  parseNumericRupiah,
  parseOrderCsvText,
  SAMPLE_ORDER_CSV_85,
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
    const res = parseOrderCsvText(SAMPLE_ORDER_CSV_85, "contoh-85.csv");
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
