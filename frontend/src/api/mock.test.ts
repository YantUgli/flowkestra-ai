import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatNumberId,
  formatRupiah,
  getFieldLabel,
  INITIAL_STRATEGY_BLOCKS,
  INITIAL_SUBAGENTS,
  MOCK_BRIEF_V1,
  MOCK_CAPTION_ASSET,
  MOCK_DEMO,
  MOCK_EVALUATION_DEC,
} from "./mock.ts";

describe("mock data §8.3 and agentic extensions", () => {
  it("keeps all four core demo accounts plus Finance proposal and AI quota", () => {
    const coreRoles = MOCK_DEMO.akun.filter((a) => !a.usulan).map((a) => a.peran);
    assert.deepEqual(coreRoles, ["owner", "kreatif", "marketing", "sales"]);
    const proposalRoles = MOCK_DEMO.akun.filter((a) => a.usulan).map((a) => a.peran);
    assert.deepEqual(proposalRoles, ["finance"]);
    assert.equal(MOCK_DEMO.sisa_proses_ai, 40);
  });

  it("matches Rancangan Teknis §8.3 brief, caption, and evaluation values", () => {
    assert.equal(MOCK_BRIEF_V1.hitungan.harga_promo, 116100);
    assert.equal(MOCK_BRIEF_V1.hitungan.bisa_diajukan, false);
    assert.equal(MOCK_CAPTION_ASSET.status, "ditahan");
    assert.equal(MOCK_CAPTION_ASSET.pelanggaran[0]?.aturan, "P-01");
    assert.equal(MOCK_EVALUATION_DEC.omzet, 7430400);
  });

  it("covers all four strategy stages and default subagents", () => {
    const stages = new Set(INITIAL_STRATEGY_BLOCKS.map((b) => b.tahap));
    assert.deepEqual([...stages].sort(), ["audit", "execute", "focus", "measure"]);
    assert.ok(INITIAL_SUBAGENTS.some((a) => a.id === "agent_utama"));
    assert.ok(INITIAL_SUBAGENTS.some((a) => a.id === "agent_designer"));
  });

  it("formats rupiah, counts, and human field labels without snake_case leaks", () => {
    assert.equal(formatRupiah(129000), "Rp129.000");
    assert.equal(formatRupiah(null), "Belum diisi");
    assert.equal(formatNumberId(14200), "14.200");
    assert.equal(getFieldLabel("anggaran_rupiah"), "Anggaran");
    assert.equal(getFieldLabel("unknown_col").includes("_"), false);
  });
});
