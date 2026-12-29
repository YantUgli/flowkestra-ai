import type { AssetViolation, BriefResponse, CustomerSegment } from "./types.ts";

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const MONTH_ALIASES: [string[], number][] = [
  [["januari", "january", "jan"], 1],
  [["februari", "february", "feb"], 2],
  [["maret", "march", "mar"], 3],
  [["april", "apr"], 4],
  [["mei", "may"], 5],
  [["juni", "june", "jun"], 6],
  [["juli", "july", "jul"], 7],
  [["agustus", "august", "agu", "agt", "ags", "aug"], 8],
  [["september", "sept", "sep"], 9],
  [["oktober", "october", "okt", "oct"], 10],
  [["november", "nov"], 11],
  [["desember", "december", "des", "dec"], 12],
];

const MONTH_MAP = new Map<string, number>();
for (const [aliases, num] of MONTH_ALIASES) {
  for (const alias of aliases) MONTH_MAP.set(alias, num);
}
const MONTH_PATTERN = [...MONTH_MAP.keys()]
  .sort((a, b) => b.length - a.length)
  .join("|");

const RANGE_SEP = String.raw`\s*(?:[-\u2010\u2011\u2012\u2013\u2014\u2212~]|sampai(?:\s+dengan)?|hingga|s[./]?d\.?)\s*`;
const NUM_PATTERN = String.raw`\d+(?:[.,]\d+)*`;
const PCT_SIGN = String.raw`(?:%|(?<![^\W\d_])(?:persen|percent|pct)\b)`;
const PRICE_UNIT = String.raw`(?:ribuan|ribu|rban|rb|k|juta|jt)\b`;
const DONE_MARK = "\u0000";

const PERCENT_RE = new RegExp(
  String.raw`(?:(?<![\d.,])(\d{1,3}(?:[.,]\d{1,2})?)\s*%?${RANGE_SEP})?(?<!\d)(${NUM_PATTERN})\s*${PCT_SIGN}`,
  "gi",
);
const PERCENT_WORD_RE = new RegExp(PCT_SIGN, "gi");
const DISCOUNT_WORD_RE =
  /\b(?:(?:di)?diskon(?:nya|an)?|discount|disc|potongan(?:nya)?|korting|(?:setengah|separuh)\s+harga|half\s+price)\b/i;

const PRICE_RE = new RegExp(
  String.raw`(?<currency>(?:rp|idr)\.?\s*)?(?<!\d)(?<!\d[.,])(?<number>${NUM_PATTERN})(?:\s*(?<unit>${PRICE_UNIT})|(?=${RANGE_SEP}${NUM_PATTERN}\s*(?<rangeUnit>${PRICE_UNIT})))?`,
  "gi",
);
const THOUSANDS_RE = /^[1-9]\d{0,2}(?:[.,]\d{3})+(?:[.,]0{1,2})?$/;
const BEFORE_PRICE_RE =
  /\b(?:(?:se)?harga(?:nya)?(?:\s+(?:normal|asli|awal|promo|diskon|spesial|khusus))?|cuman?|hanya|jadi|bayar)\W{0,3}$/i;
const AFTER_PRICE_RE = /^\s*(?:saja|aja|doang|perak|rupiah)\b/i;

const CODE_WORD_RE = /^(?:kode|code|voucher|kupon)(?:nya)?$/i;
const NOT_A_CODE = new Set([
  "yang",
  "ini",
  "itu",
  "dan",
  "saat",
  "untuk",
  "promo",
  "voucher",
  "kupon",
  "diskon",
  "unik",
  "kamu",
  "anda",
  "spesial",
  "khusus",
]);
const TOKEN_RE = new RegExp(String.raw`${DONE_MARK}|[a-zA-Z0-9][\w-]*`, "g");

const ISO_DATE_RE = /(?<!\d)(?<year>\d{4})([-/])(?<month>\d{1,2})\2(?<day>\d{1,2})(?!\d)/g;
const NAMED_DATE_RE = new RegExp(
  String.raw`(?:(?<!\w)(?<first>\d{1,2})${RANGE_SEP})?(?<!\d)(?<day>\d{1,2})\s*(?<month>${MONTH_PATTERN})\b(?:[.,]?\s*(?<year>(?:19|20)\d{2}|['’]\d{2})(?!\d))?`,
  "gi",
);
const SLASH_DATE_RE = new RegExp(
  String.raw`(?:(?<!\w)(?<first>\d{1,2})${RANGE_SEP})?(?<!\d)(?<day>\d{1,2})\/(?<month>\d{1,2})(?:\/(?<year>\d{4}|\d{2}))?(?!\d)`,
  "g",
);
const DOTTED_DATE_RE =
  /(?<!\d)(?<day>\d{1,2})([.-])(?<month>\d{1,2})\2(?<year>\d{4}|\d{2})(?!\d)/g;
const DAY_ONLY_RE = new RegExp(
  String.raw`\b(?<label>(?:tanggal|tgl)\.?)\s*(?:(?<first>\d{1,2})${RANGE_SEP})?(?<day>\d{1,2})(?!\d)`,
  "gi",
);

function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "")
    .replaceAll(DONE_MARK, "");
}

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatRp(amount: number): string {
  return `Rp${new Intl.NumberFormat("id-ID").format(Math.round(amount))}`;
}

function calcPromoPrice(normal: number, discount: number): number {
  return Math.round(normal * (1 - discount / 100));
}

function parseIsoDate(raw: string | null): { y: number; m: number; d: number } | null {
  if (!raw) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function formatLongDate(d: { y: number; m: number; d: number }): string {
  return `${d.d} ${MONTH_NAMES[d.m - 1] ?? d.m} ${d.y}`;
}

function parsePriceValue(numRaw: string, unit?: string): number {
  const lowerUnit = (unit ?? "").toLowerCase();
  if (lowerUnit === "juta" || lowerUnit === "jt") {
    const [whole, fraction = ""] = numRaw.replace(",", ".").split(".");
    const parsed = Number(`${whole}.${fraction.replace(/\./g, "") || "0"}`);
    return Math.round(parsed * 1_000_000);
  }
  if (lowerUnit) {
    const isDecimal = /^\d+[.,]\d{1,2}$/.test(numRaw);
    const cleaned = isDecimal ? numRaw.replace(",", ".") : numRaw.replace(/[.,]/g, "");
    return Math.round(Number(cleaned) * 1_000);
  }
  const stripped = numRaw.replace(/(?<=\d{3})[.,]0{1,2}$/, "").replace(/[.,]/g, "");
  return Math.round(Number(stripped));
}

function lettersOnly(token: string): string {
  return token.replace(/[^a-zA-Z]/g, "").toLowerCase();
}

function looksLikeCode(token: string): boolean {
  if (token.length < 3 || NOT_A_CODE.has(token.toLowerCase())) return false;
  const hasLetter = /[a-zA-Z]/.test(token);
  const hasDigit = /\d/.test(token);
  return hasLetter && (hasDigit || token === token.toUpperCase());
}

export function parseForbiddenTerms(rawCsv: string): string[] {
  return rawCsv
    .split(/[,;\n]+/)
    .map((term) => term.trim())
    .filter((term) => term.length >= 2 && !/^belum diisi/i.test(term));
}

function uniquePush(target: AssetViolation[], aturan: string, pesan: string) {
  if (!target.some((v) => v.aturan === aturan && v.pesan === pesan)) {
    target.push({ aturan, pesan });
  }
}

export function checkAsset(input: {
  jenis: "caption" | "pesan";
  isi: string;
  diskonPersen: number;
  brief: BriefResponse | null;
  kataTerlarangCsv: string;
  recipient?: { boleh_dihubungi: boolean; segmen?: CustomerSegment } | null;
  enforceApprovedBrief?: boolean;
}): AssetViolation[] {
  const violations: AssetViolation[] = [];
  const text = normalizeText(input.isi ?? "");
  const brief = input.brief;
  const enforceApproved = input.enforceApprovedBrief !== false;

  if (!brief) {
    uniquePush(violations, "P-08", "Brief yang menjadi acuan belum tersedia.");
    return violations;
  }

  const content = brief.isi;
  const cap = brief.hitungan.batas_diskon_persen;
  const maxSales =
    content.diskon_sales_maks_persen !== null
      ? Math.min(content.diskon_sales_maks_persen, cap)
      : null;

  // P-01: Discount matches campaign (caption) or <= sales max (pesan)
  if (input.jenis === "caption") {
    const expected = content.diskon_persen;
    if (expected === null || Number(input.diskonPersen) !== Number(expected)) {
      const label = expected === null ? "yang belum diisi" : `${expected}%`;
      uniquePush(
        violations,
        "P-01",
        `Diskon ${input.diskonPersen}% tidak sama dengan diskon campaign ${label}`,
      );
    }
  } else {
    if (maxSales === null || Number(input.diskonPersen) > Number(maxSales)) {
      const label = maxSales === null ? "yang belum diisi" : `${maxSales}%`;
      uniquePush(
        violations,
        "P-01",
        `Diskon ${input.diskonPersen}% melebihi total diskon maksimal Sales ${label}`,
      );
    }
  }

  // P-02: Percentages written in text match asset discount; discount word requires readable %
  const pctNumbers: string[] = [];
  for (const match of text.matchAll(PERCENT_RE)) {
    if (match[1]) pctNumbers.push(match[1]);
    if (match[2]) pctNumbers.push(match[2]);
  }
  for (const numText of pctNumbers) {
    const readable = /^\d+(?:[.,]\d{1,2})?$/.test(numText);
    const numVal = Number(numText.replace(",", "."));
    if (!readable || numVal !== Number(input.diskonPersen)) {
      uniquePush(
        violations,
        "P-02",
        `Angka ${numText}% di teks tidak sama dengan diskon aset ${input.diskonPersen}%`,
      );
    }
  }
  let pctWordWithoutDigit = false;
  for (const match of text.matchAll(PERCENT_WORD_RE)) {
    const idx = match.index ?? 0;
    const before = text.slice(0, idx).trimEnd();
    const lastChar = before.slice(-1);
    if (!/\d/.test(lastChar)) {
      pctWordWithoutDigit = true;
      break;
    }
  }
  if (pctWordWithoutDigit || (pctNumbers.length === 0 && DISCOUNT_WORD_RE.test(text))) {
    uniquePush(violations, "P-02", "Diskon disebut tanpa angka persen yang terbaca");
  }

  // P-03: Prices written in text must match normal price or promo price at asset discount
  const normal = content.harga_normal;
  for (const match of text.matchAll(PRICE_RE)) {
    const groups = match.groups ?? {};
    const numRaw = groups.number ?? "";
    const startIdx = match.index ?? 0;
    const prevChar = startIdx > 0 ? text[startIdx - 1] : "";
    const afterLetter = /[a-zA-Z]/.test(prevChar);
    const unit =
      groups.unit || (groups.rangeUnit && !afterLetter ? groups.rangeUnit : undefined);
    const afterText = text.slice(startIdx + match[0].length);
    const beforeSlice = text.slice(Math.max(0, startIdx - 40), startIdx);
    const isPlainPrice =
      /^[1-9]\d{3,6}$/.test(numRaw) &&
      (BEFORE_PRICE_RE.test(beforeSlice) || AFTER_PRICE_RE.test(afterText));

    if (groups.currency || unit || THOUSANDS_RE.test(numRaw) || isPlainPrice) {
      const priceVal = parsePriceValue(numRaw, unit);
      if (!Number.isFinite(priceVal) || priceVal <= 0) continue;
      if (normal === null) {
        uniquePush(
          violations,
          "P-03",
          `Harga ${formatRp(priceVal)} tidak bisa dicocokkan karena harga normal belum diisi`,
        );
      } else {
        const promoVal = calcPromoPrice(normal, input.diskonPersen);
        if (priceVal !== normal && priceVal !== promoVal) {
          uniquePush(
            violations,
            "P-03",
            `Harga ${formatRp(priceVal)} bukan harga normal ${formatRp(normal)} atau harga setelah diskon ${formatRp(promoVal)}`,
          );
        }
      }
    }
  }

  // P-04: Promo codes in text must match brief kode_promo
  const expectedCode = normalizeText(content.kode_promo ?? "").trim();
  let codeText = text;
  if (expectedCode) {
    const reExpected = new RegExp(
      String.raw`(?<!\w)${escapeRegExp(expectedCode)}(?!\w|-(?!(?:nya|mu|ku)\b)\w)`,
      "gi",
    );
    codeText = codeText.replace(reExpected, DONE_MARK);
  }
  const expectedLetters = lettersOnly(expectedCode);
  const tokens = codeText.match(TOKEN_RE) ?? [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === DONE_MARK) continue;
    const sameLetters =
      expectedLetters.length >= 2 && lettersOnly(token) === expectedLetters;
    let found: string | null =
      sameLetters && /\d/.test(token) ? token : null;
    if (!found && CODE_WORD_RE.test(token)) {
      const nearby = tokens.slice(i + 1, i + 5);
      found =
        nearby.find(
          (t) =>
            t === DONE_MARK ||
            looksLikeCode(t) ||
            (expectedLetters.length > 0 && lettersOnly(t) === expectedLetters),
        ) ?? null;
    }
    if (!found && /^[A-Z]{2,}[0-9]{1,4}$/.test(token)) {
      found = token;
    }
    if (found && found !== DONE_MARK) {
      uniquePush(
        violations,
        "P-04",
        `Kode ${found} tidak sama dengan kode promo ${expectedCode || "yang belum diisi"}`,
      );
    }
  }

  // P-05: Dates in text must match start or end date of brief
  const allowedDates = [
    parseIsoDate(content.tanggal_mulai),
    parseIsoDate(content.tanggal_selesai),
  ].filter((item): item is { y: number; m: number; d: number } => item !== null);
  const allowedLabel =
    allowedDates.length > 0
      ? allowedDates.map(formatLongDate).join(" dan ")
      : "belum diisi";

  let dateText = text;
  const datePatterns: { re: RegExp; kind: "iso" | "named" | "slash" | "dotted" | "day" }[] = [
    { re: ISO_DATE_RE, kind: "iso" },
    { re: NAMED_DATE_RE, kind: "named" },
    { re: SLASH_DATE_RE, kind: "slash" },
    { re: DOTTED_DATE_RE, kind: "dotted" },
    { re: DAY_ONLY_RE, kind: "day" },
  ];
  for (const { re, kind } of datePatterns) {
    for (const match of dateText.matchAll(re)) {
      if (match[0] === "24/7") continue;
      const g = match.groups ?? {};
      const monthRaw = g.month ?? null;
      const monthVal = monthRaw
        ? (MONTH_MAP.get(monthRaw.toLowerCase()) ?? Number(monthRaw))
        : null;
      let yearVal: number | null = g.year
        ? Number(g.year.replace(/^['’]/, ""))
        : null;
      if (yearVal !== null && yearVal < 100) yearVal += 2000;

      const days = [g.first, g.day].filter((v): v is string => Boolean(v));
      for (const dayStr of days) {
        const dayVal = Number(dayStr);
        const written =
          kind === "named"
            ? [dayStr, monthRaw, g.year].filter(Boolean).join(" ")
            : kind === "day"
              ? `${g.label ?? "tanggal"} ${dayStr}`
              : match[0];
        const ok = allowedDates.some(
          (ad) =>
            dayVal === ad.d &&
            (monthVal === null || monthVal === ad.m) &&
            (yearVal === null || yearVal === ad.y),
        );
        if (!ok) {
          uniquePush(
            violations,
            "P-05",
            `Tanggal "${written}" bukan tanggal mulai atau selesai campaign (${allowedLabel})`,
          );
        }
      }
    }
    dateText = dateText.replace(re, DONE_MARK);
  }

  // P-06: Forbidden words (handles #underscore and -nya/-mu/-ku suffix)
  const forbiddenTerms = parseForbiddenTerms(input.kataTerlarangCsv);
  for (const term of forbiddenTerms) {
    const phrase = normalizeText(term)
      .split(/\s+/)
      .filter(Boolean)
      .map(escapeRegExp)
      .join(String.raw`[\s_]+`);
    if (!phrase) continue;
    const re = new RegExp(
      String.raw`(?<![a-zA-Z0-9])${phrase}(?:nya|mu|ku)?(?![a-zA-Z0-9])`,
      "i",
    );
    if (re.test(text)) {
      uniquePush(violations, "P-06", `Kata "${term}" tidak boleh dipakai`);
    }
  }

  // P-07: Recipient consent (for Sales messages)
  if (input.jenis === "pesan" && input.recipient) {
    if (!input.recipient.boleh_dihubungi) {
      uniquePush(violations, "P-07", "Penerima tidak mengizinkan dihubungi");
    } else if (input.recipient.segmen === "perlu_manusia") {
      uniquePush(
        violations,
        "P-07",
        "Pelanggan perlu ditangani manual oleh Sales",
      );
    }
  }

  // P-08: Approved brief active check
  if (enforceApproved && brief.status !== "disetujui") {
    uniquePush(
      violations,
      "P-08",
      `Brief acuan v${brief.versi} belum disetujui Owner (status: ${brief.status})`,
    );
  }

  return violations;
}
