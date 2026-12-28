import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { INITIAL_BUSINESSES } from "../api/mock.ts";
import { buildAgenticStrategyAction } from "./StrategyAiAgent.ts";

describe("agentic strategy canvas planner", () => {
  it("targets explicit stage mentioned in user instruction and outputs editable Markdown", () => {
    const biz = INITIAL_BUSINESSES[0];
    const plan = buildAgenticStrategyAction({
      prompt: "Buat rencana execute 7 hari untuk Instagram dan TikTok",
      activeStage: "audit",
      blocks: biz.strategyBlocks,
      businessName: biz.nama,
      brief: biz.briefs[0],
      evaluation: biz.evaluation,
      agentName: "Agent Designer",
      agentRules: "Gunakan satu pesan utama per konten.",
    });

    assert.equal(plan.targetStage, "execute");
    assert.equal(plan.operation, "update");
    assert.ok(plan.updatedContent?.includes("## Rencana Eksekusi"));
    assert.ok(plan.updatedContent?.includes("| Tahap | Kanal |"));
    assert.ok(plan.updatedContent?.includes("- [ ]"));
  });

  it("creates a new checklist Markdown block when requested", () => {
    const biz = INITIAL_BUSINESSES[0];
    const plan = buildAgenticStrategyAction({
      prompt: "Tambah dokumen baru checklist persiapan campaign",
      activeStage: "audit",
      blocks: biz.strategyBlocks,
      businessName: biz.nama,
      brief: biz.briefs[0],
      evaluation: biz.evaluation,
      agentName: "Flowkestra Utama",
      agentRules: "Patuhi batas diskon 15%.",
    });

    assert.equal(plan.operation, "add");
    assert.ok(plan.newBlock?.isi.includes("- [ ]"));
    assert.ok(plan.newBlock?.isi.includes("GLOW10"));
  });
});
