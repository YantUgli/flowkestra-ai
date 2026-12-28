import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDefaultGrowthWorkbench,
  buildStandaloneLandingHtml,
  buildUtmUrl,
  calculateTaxEstimate,
  generateAiLandingDraft,
  generateDeterministicQrMatrix,
} from "./growthWorkbench.ts";

describe("growth workbench helpers (WA, Landing AI, Widget, UTM, QR, Tax)", () => {
  it("generates AI landing drafts adapted to B2C, UMKM, and B2B while respecting discount", () => {
    const b2b = generateAiLandingDraft({
      modelBisnis: "b2b",
      companyName: "Artha Solusi",
      mainProduct: "Paket Karton",
      unitPrice: 2400000,
      discountPct: 10,
      promoCode: "ARTHA10",
      audience: "procurement",
      benefits: "Faktur PPN, dijamin termurah, kirim mingguan",
      forbiddenTerms: "dijamin termurah",
    });
    assert.equal(b2b.template, "b2b_solusi");
    assert.equal(b2b.badgePromo.includes("10%"), true);
    assert.equal(
      b2b.manfaat.join(" ").toLowerCase().includes("dijamin termurah"),
      false,
    );
  });

  it("escapes unsafe HTML payloads when exporting standalone landing page HTML", () => {
    const defaults = buildDefaultGrowthWorkbench({
      idPrefix: "t1",
      modelBisnis: "b2c",
      companyName: "Brand <script>alert(1)</script>",
      mainProduct: "Serum",
      unitPrice: 129000,
      discountPct: 10,
      promoCode: "GLOW10",
    });
    defaults.landingPage.headlineA = '<img src=x onerror="alert(1)">Promo!';
    const html = buildStandaloneLandingHtml(
      defaults.landingPage,
      "Brand <script>alert(1)</script>",
      defaults.leadWidget,
    );
    assert.equal(html.includes("<script>alert(1)</script>"), false);
    assert.equal(html.includes("&lt;img src=x"), true);
    assert.equal(html.includes("fk-lead-form"), true);
  });

  it("builds valid UTM tracking URLs preserving existing query params", () => {
    const url = buildUtmUrl({
      baseUrl: "https://brand.example/promo?ref=bio",
      source: "Instagram Ads",
      medium: "paid social",
      campaign: "Serum Januari",
      content: "video a",
    });
    assert.equal(url.includes("ref=bio"), true);
    assert.equal(url.includes("utm_source=instagram-ads"), true);
    assert.equal(url.includes("utm_medium=paid-social"), true);
    assert.equal(url.includes("utm_campaign=serum-januari"), true);
  });

  it("computes deterministic tax estimates (0.5% PPh Final UMKM and 11% PPN PKP)", () => {
    const tax = calculateTaxEstimate(10000000, "b2b");
    assert.equal(tax.pphFinalUmkm, 50000);
    assert.equal(tax.ppnPkp, 1100000);
  });

  it("generates a deterministic 21x21 QR matrix with corner finder squares", () => {
    const m1 = generateDeterministicQrMatrix("https://brand.example/?utm_source=ig");
    const m2 = generateDeterministicQrMatrix("https://brand.example/?utm_source=ig");
    assert.equal(m1.length, 21);
    assert.equal(m1[0].length, 21);
    assert.equal(m1[0][0], true);
    assert.equal(m1[2][2], true);
    assert.equal(m1[0][20], true);
    assert.deepEqual(m1, m2);
  });
});
