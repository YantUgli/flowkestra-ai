import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDefaultIntegrations,
  buildDefaultRagDocuments,
  createDefaultRagSettings,
  estimateChunkCount,
  FEATURE_TOUR_STEPS,
  inferOnboardingSuggestion,
  searchRagSnippets,
} from "./settingsRag.ts";

describe("settings RAG, integrations, AI onboarding helper, and feature tour", () => {
  it("estimates token chunks and searches matching active RAG documents cleanly", () => {
    const settings = createDefaultRagSettings();
    const docs = buildDefaultRagDocuments(
      "Kopi Nusantara",
      "Kopi Susu 1 Liter",
      20,
      "https://kopi.example",
    );
    assert.equal(docs.length, 3);
    assert.ok(estimateChunkCount("kata ".repeat(600), 500, 80) >= 2);

    const hits = searchRagSnippets("aturan promo diskon kopi", docs, settings);
    assert.ok(hits.length >= 1);
    assert.match(hits[0]?.judul ?? "", /Kopi Nusantara/);

    const muted = searchRagSnippets("diskon", docs, { ...settings, aktif: false });
    assert.equal(muted.length, 0);
  });

  it("infers tailored Indonesian onboarding fields and initializes default channel connectors", () => {
    const fnb = inferOnboardingSuggestion("Kopi Senja", "Minuman kafe");
    assert.match(fnb.pembeliUtama, /kopi|kuliner/i);
    assert.equal(fnb.batasDiskonPersen, "20");

    const integrations = buildDefaultIntegrations("Kopi Senja", false);
    const codes = integrations.map((i) => i.kode);
    assert.ok(codes.includes("google_ads"));
    assert.ok(codes.includes("meta_ads"));
    assert.ok(codes.includes("whatsapp"));
    assert.equal(FEATURE_TOUR_STEPS.length, 7);
  });
});
