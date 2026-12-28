import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatNumberId,
  formatRupiah,
  getFieldLabel,
  MOCK_BRIEF_V1,
  MOCK_CAPTION_ASSET,
  MOCK_DEMO,
  MOCK_EVALUATION_DEC,
} from "./mock.ts";

describe("mock data §8.3", () => {
  it("keeps all four demo accounts and initial AI quota", () => {
    assert.equal(MOCK_DEMO.akun.length, 4);
    assert.deepEqual(
      MOCK_DEMO.akun.map((a) => a.peran),
      ["owner", "kreatif", "marketing", "sales"],
    );
    assert.equal(MOCK_DEMO.sisa_proses_ai, 40);
  });

  it("matches Rancangan Teknis §8.3 brief, caption, and evaluation values", () => {
    assert.equal(MOCK_BRIEF_V1.hitungan.harga_promo, 116100);
    assert.equal(MOCK_BRIEF_V1.hitungan.bisa_diajukan, false);
    assert.equal(MOCK_CAPTION_ASSET.status, "ditahan");
    assert.equal(MOCK_CAPTION_ASSET.pelanggaran[0]?.aturan, "P-01");
    assert.equal(MOCK_EVALUATION_DEC.omzet, 7430400);
  });

  it("formats rupiah, counts, and human field labels without snake_case leaks", () => {
    assert.equal(formatRupiah(129000), "Rp129.000");
    assert.equal(formatRupiah(null), "Belum diisi");
    assert.equal(formatNumberId(14200), "14.200");
    assert.equal(getFieldLabel("anggaran_rupiah"), "Anggaran");
    assert.equal(getFieldLabel("unknown_col").includes("_"), false);
  });
});
