import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCsvString,
  calculateUnitEconomics,
  evaluateCaptionGuardrails,
  parseNumericRupiah,
  parseOrderCsvText,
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
});
