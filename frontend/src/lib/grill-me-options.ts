export type GrillMeOption = {
  id: string;
  label: string;
  recommended: boolean;
};

const NUMBER_OR_LETTER_RE = /^\s*(?:\*{0,2}(?:(\d+)|([A-Da-d]))[.)]\*{0,2})\s+(.+)$/;
const BULLET_OPTION_RE = /^\s*[-*•]\s+(.+)$/;
const BOLD_DESC_OPTION_RE = /^\*\*(?:[^*]+:\*\*|[^*]+\*\*\s*[—–:-])\s*\S+/;
const OTHER_OPTION_RE = /^(?:\*{1,2})?(?:other|lainnya)(?:\b|[:—–-])/i;
const MAX_CONCISE_BULLET_CHARS = 140;

function matchOptionLine(
  line: string,
): { raw: string; kind: "numbered" | "bullet" } | null {
  const numMatch = NUMBER_OR_LETTER_RE.exec(line);
  if (numMatch) {
    return { raw: numMatch[3]!.trim(), kind: "numbered" };
  }
  const bulletMatch = BULLET_OPTION_RE.exec(line);
  if (bulletMatch) {
    return { raw: bulletMatch[1]!.trim(), kind: "bullet" };
  }
  return null;
}

function cleanOptionLabel(raw: string): { label: string; recommended: boolean } {
  const recommended = /\(recommended\)/i.test(raw);
  const label = raw
    .replace(/\*{0,2}\(recommended\)\*{0,2}\s*[-:—]?\s*/i, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^\*\*|\*\*$/g, "")
    .trim();
  return { label, recommended };
}

/**
 * Splits an agent's `/grill-me` facilitation message into:
 * - `bodyText`: the framing & question WITHOUT the trailing option lines (preventing duplicate bullets + cards)
 * - `options`: the 2–5 interactive clickable card options
 */
export function extractGrillMeMessage(content: string): {
  bodyText: string;
  options: GrillMeOption[];
} {
  const trimmedEnd = content.trimEnd();
  if (!trimmedEnd.trim()) return { bodyText: content, options: [] };
  const lines = trimmedEnd.split(/\r?\n/);

  const tryExtractFromIndex = (endIdx: number) => {
    const collected: Array<{ lineIdx: number; raw: string; kind: "numbered" | "bullet" }> = [];
    let nonOptionStartIdx = endIdx;
    for (let i = endIdx; i >= 0; i--) {
      const line = lines[i]!;
      if (!line.trim()) {
        if (collected.length > 0) continue;
        nonOptionStartIdx = i - 1;
        continue;
      }
      const matched = matchOptionLine(line);
      if (matched) {
        collected.unshift({ lineIdx: i, raw: matched.raw, kind: matched.kind });
        nonOptionStartIdx = i - 1;
      } else {
        break;
      }
    }

    if (collected.length < 2 || collected.length > 5) return null;

    const allNumbered = collected.every((o) => o.kind === "numbered");
    const hasRecommended = collected.some((o) => /\(recommended\)/i.test(o.raw));
    const preamble = lines.slice(0, nonOptionStartIdx + 1).join("\n");
    const hasQuestion = preamble.includes("?");
    const allConcise = collected.every((o) => o.raw.length <= MAX_CONCISE_BULLET_CHARS);
    const hasOther = collected.some((o) => OTHER_OPTION_RE.test(o.raw));
    const allBoldDesc = collected.every((o) => BOLD_DESC_OPTION_RE.test(o.raw));

    if (allNumbered) {
      if (!hasRecommended && !hasQuestion) return null;
    } else {
      // Bullet lists stay Markdown unless marked (Recommended) or formatted as concise clarifying options.
      const isStructuredClarifyingBullets =
        hasQuestion && allConcise && (allBoldDesc || hasOther);
      if (!hasRecommended && !isStructuredClarifyingBullets) return null;
    }

    const optionLineSet = new Set(collected.map((c) => c.lineIdx));
    const remainingLines = lines
      .filter((_, idx) => !optionLineSet.has(idx))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trimEnd();

    const options: GrillMeOption[] = collected.map((item, idx) => {
      const cleaned = cleanOptionLabel(item.raw);
      return {
        id: `opt-${idx + 1}`,
        label: cleaned.label,
        recommended: cleaned.recommended,
      };
    });

    return { bodyText: remainingLines, options };
  };

  // First try right from the bottom of the message.
  const direct = tryExtractFromIndex(lines.length - 1);
  if (direct) return direct;

  // Fallback: allow 1 short trailing CTA line after the options (e.g., "Pick an option below:").
  let lastNonEmpty = lines.length - 1;
  while (lastNonEmpty >= 0 && !lines[lastNonEmpty]!.trim()) lastNonEmpty--;
  if (
    lastNonEmpty >= 2 &&
    lines[lastNonEmpty]!.trim().length <= 140 &&
    !matchOptionLine(lines[lastNonEmpty]!)
  ) {
    const withTrailingNote = tryExtractFromIndex(lastNonEmpty - 1);
    if (withTrailingNote) return withTrailingNote;
  }

  return { bodyText: content, options: [] };
}

/**
 * Extracts trailing 2–5 multiple-choice options from an agent's `/grill-me` facilitation message.
 */
export function parseGrillMeOptions(content: string): GrillMeOption[] {
  return extractGrillMeMessage(content).options;
}
