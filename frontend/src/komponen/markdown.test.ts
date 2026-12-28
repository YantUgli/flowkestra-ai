import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseMarkdownBlocks,
  toggleMarkdownChecklistLine,
} from "./markdown.ts";

describe("notion markdown parser and checklist toggle", () => {
  it("parses headings, lists, checklists, tables, and paragraphs", () => {
    const sample = [
      "## Rencana Konten",
      "",
      "Ringkasan strategi **Serum Contoh** dengan kode `GLOW10`.",
      "",
      "- [ ] Cek diskon 10%",
      "- [x] Kunci harga Rp116.100",
      "",
      "| Kanal | Fokus |",
      "| --- | --- |",
      "| Instagram | Edukasi kulit kusam |",
    ].join("\n");

    const nodes = parseMarkdownBlocks(sample);
    assert.equal(nodes[0]?.type, "heading");
    assert.equal(nodes[1]?.type, "paragraph");
    assert.equal(nodes[2]?.type, "list");
    if (nodes[2]?.type === "list") {
      assert.equal(nodes[2].items[0]?.checked, false);
      assert.equal(nodes[2].items[1]?.checked, true);
    }
    assert.equal(nodes[3]?.type, "table");
    if (nodes[3]?.type === "table") {
      assert.deepEqual(nodes[3].headers, ["Kanal", "Fokus"]);
      assert.deepEqual(nodes[3].rows[0], ["Instagram", "Edukasi kulit kusam"]);
    }
  });

  it("toggles checklist state cleanly by source line index", () => {
    const md = "## Daftar\n- [ ] Tugas satu\n- [x] Tugas dua";
    const checked = toggleMarkdownChecklistLine(md, 1);
    assert.equal(checked, "## Daftar\n- [x] Tugas satu\n- [x] Tugas dua");
    const unchecked = toggleMarkdownChecklistLine(checked, 2);
    assert.equal(unchecked, "## Daftar\n- [x] Tugas satu\n- [ ] Tugas dua");
  });
});
