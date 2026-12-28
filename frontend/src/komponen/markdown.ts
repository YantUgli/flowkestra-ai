export type MarkdownNode =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "paragraph"; text: string }
  | { type: "blockquote"; text: string }
  | { type: "code"; code: string }
  | {
      type: "list";
      ordered: boolean;
      items: { text: string; checked?: boolean; lineIndex?: number }[];
    }
  | { type: "table"; headers: string[]; rows: string[][] };

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("-")) return false;
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(trimmed);
}

export function parseMarkdownBlocks(markdown: string): MarkdownNode[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const nodes: MarkdownNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    /* Code fence */
    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      nodes.push({ type: "code", code: codeLines.join("\n") });
      continue;
    }

    /* Headings # .. ### */
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      nodes.push({ type: "heading", level, text: headingMatch[2].trim() });
      i += 1;
      continue;
    }

    /* GFM Table */
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowTrimmed = lines[i].trim();
        if (!rowTrimmed || !rowTrimmed.includes("|")) break;
        const cells = splitTableRow(rowTrimmed);
        while (cells.length < headers.length) cells.push("");
        rows.push(cells.slice(0, headers.length));
        i += 1;
      }
      nodes.push({ type: "table", headers, rows });
      continue;
    }

    /* Blockquote */
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      nodes.push({ type: "blockquote", text: quoteLines.join(" ") });
      continue;
    }

    /* Unordered / Checklist / Ordered list */
    const bulletMatch = trimmed.match(/^[-*]\s+(?:\[([ xX])\]\s+)?(.+)$/);
    const orderedMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (bulletMatch || orderedMatch) {
      const ordered = Boolean(orderedMatch && !bulletMatch);
      const items: { text: string; checked?: boolean; lineIndex?: number }[] = [];

      while (i < lines.length) {
        const cur = lines[i].trim();
        if (!cur) break;
        if (!ordered) {
          const m = cur.match(/^[-*]\s+(?:\[([ xX])\]\s+)?(.+)$/);
          if (!m) break;
          const checkChar = m[1];
          items.push({
            text: m[2].trim(),
            checked:
              checkChar !== undefined
                ? checkChar.toLowerCase() === "x"
                : undefined,
            lineIndex: i,
          });
        } else {
          const m = cur.match(/^\d+[.)]\s+(.+)$/);
          if (!m) break;
          items.push({ text: m[1].trim(), lineIndex: i });
        }
        i += 1;
      }
      nodes.push({ type: "list", ordered, items });
      continue;
    }

    /* Paragraph */
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith("#") ||
        next.startsWith(">") ||
        next.startsWith("```") ||
        /^[-*]\s+/.test(next) ||
        /^\d+[.)]\s+/.test(next) ||
        (next.includes("|") &&
          i + 1 < lines.length &&
          isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    nodes.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return nodes;
}

export function toggleMarkdownChecklistLine(
  markdown: string,
  lineIndex: number,
): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  if (lineIndex < 0 || lineIndex >= lines.length) return markdown;
  const line = lines[lineIndex];
  const updated = line.replace(/^(\s*[-*]\s+\[)([ xX])(\]\s+.*)$/, (_, a, mark, b) => {
    const nextMark = mark === " " ? "x" : " ";
    return `${a}${nextMark}${b}`;
  });
  lines[lineIndex] = updated;
  return lines.join("\n");
}
