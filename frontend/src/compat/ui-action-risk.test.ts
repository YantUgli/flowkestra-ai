import assert from "node:assert/strict";
import { test } from "node:test";
import { isRiskyLabel } from "../lib/ui-action-risk.ts";

test("flags risky Indonesian and English labels as whole words", () => {
  for (const label of [
    "Hapus",
    "Kirim sekarang",
    "Schedule",
    "Setujui brief",
    "Bekerja sebagai",
    "Log out",
    "  sign   out  ",
    "Discard draft",
    "Clear All Sample Data",
    "Disconnect",
    "Tolak brief",
    "Leave workspace?",
  ]) {
    assert.equal(isRiskyLabel(label), true, `expected risky: ${label}`);
  }
});

test("allows benign labels, missing text, substrings, and text over 80 chars", () => {
  for (const label of [
    "Pelanggan",
    "Pengiriman",
    "Headline",
    "Simpan",
    "Approvals",
    "Clear search",
    "Clear filters",
    undefined,
    "",
    "   ",
    `kirim ${"a".repeat(75)}`,
  ]) {
    assert.equal(isRiskyLabel(label), false, `expected safe: ${String(label)}`);
  }

  const exactly80 = `kirim ${"a".repeat(74)}`;
  assert.equal(exactly80.length, 80);
  assert.equal(isRiskyLabel(exactly80), true);
  assert.equal(`kirim ${"a".repeat(75)}`.length, 81);
});
