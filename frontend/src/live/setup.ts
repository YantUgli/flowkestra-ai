import {
  formatIntegerInput,
  parseLineList,
  parseStrictInteger,
  type DiffResult,
  type FieldErrors,
  type ProductFormRow,
} from "./forms.ts";
import type {
  ProductChange,
  ProductInfo,
  ProfileChanges,
  ProfileContent,
  ProfileResponse,
} from "./types.ts";

export type SetupQuestion =
  | "usaha"
  | "pembeli"
  | "diskon"
  | "whatsapp"
  | "janji";

export type SetupScreen = "web" | SetupQuestion | "ringkasan" | "campaign";

export const SETUP_QUESTIONS: readonly SetupQuestion[] = [
  "usaha",
  "pembeli",
  "diskon",
  "whatsapp",
  "janji",
];

const SETUP_SCREENS: readonly SetupScreen[] = [
  "web",
  ...SETUP_QUESTIONS,
  "ringkasan",
  "campaign",
];

export const SETUP_QUESTION_LABELS: Record<SetupQuestion, string> = {
  usaha: "Usaha dan produk",
  pembeli: "Pembeli",
  diskon: "Batas diskon",
  whatsapp: "WhatsApp",
  janji: "Janji produk",
};

export type ToneKey = "santai" | "ramah" | "resmi";

export interface ToneOption {
  key: ToneKey;
  label: string;
  text: string;
}

export const TONE_OPTIONS: readonly ToneOption[] = [
  {
    key: "santai",
    label: "Santai",
    text: "Santai dan akrab, seperti mengobrol dengan teman.",
  },
  {
    key: "ramah",
    label: "Ramah",
    text: "Ramah dan sopan, dengan kalimat yang mudah dipahami.",
  },
  {
    key: "resmi",
    label: "Resmi",
    text: "Resmi dan rapi, dengan bahasa baku.",
  },
];

export const BANNED_SUGGESTIONS: readonly string[] = [
  "termurah",
  "nomor satu",
  "100% aman",
  "dijamin sembuh",
  "tanpa efek samping",
];

export const DISCOUNT_OPTIONS: readonly number[] = [0, 5, 10, 15, 20];

const MAX_SHORT_TEXT = 100;
const MAX_LONG_TEXT = 500;
const MAX_PRODUCTS = 20;
const MAX_LIST_ITEMS = 30;
const MAX_PRODUCT_PRICE = 1_000_000_000_000;
const WHATSAPP_PATTERN = /^62[0-9]{8,13}$/;
const SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
const OPENED_KEY_PREFIX = "fk_setup_opened:";

export interface SetupDraft {
  nama: string;
  produk: ProductFormRow[];
  pembeli_utama: string;
  gaya_bahasa: string;
  batas_diskon_persen: string;
  no_wa: string;
  manfaat_boleh_diklaim: string;
  manfaat_tidak_ada: boolean;
  kata_saran: string[];
  kata_lain: string;
  kata_tidak_ada: boolean;
}

function hasText(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim() !== "";
}

function normalizeText(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}

function deduplicateCaseInsensitive(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (trimmed === "") continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

function areStringArraysEqual(
  prev: string[] | null | undefined,
  next: string[],
): boolean {
  if (!Array.isArray(prev)) return false;
  const left = prev.map((item) => item.trim()).filter((item) => item.length > 0);
  if (left.length !== next.length) return false;
  return left.every((item, index) => item === next[index]);
}

function areBannedArraysEqual(
  prev: string[] | null | undefined,
  next: string[],
): boolean {
  if (!Array.isArray(prev)) return false;
  // Splitting suggestions from custom lines can reorder items; compare as a case-insensitive set to match backend deduplication.
  const left = deduplicateCaseInsensitive(prev)
    .map((item) => item.toLowerCase())
    .sort();
  const right = deduplicateCaseInsensitive(next)
    .map((item) => item.toLowerCase())
    .sort();
  if (left.length !== right.length) return false;
  return left.every((item, index) => item === right[index]);
}

function areProductsEqual(
  prev: ProductInfo[] | null | undefined,
  next: ProductChange[],
): boolean {
  if (!Array.isArray(prev)) return false;
  if (prev.length !== next.length) return false;
  return prev.every(
    (item, index) =>
      item.nama.trim() === next[index]!.nama &&
      (item.harga_normal ?? null) === (next[index]!.harga_normal ?? null),
  );
}

export function isSetupPending(profile: ProfileResponse | null): boolean {
  if (!profile) return true;
  return profile.versi === 1 && profile.status === "draf";
}

export function isQuestionAnswered(
  question: SetupQuestion,
  isi: ProfileContent,
): boolean {
  switch (question) {
    case "usaha":
      return (
        hasText(isi.nama) && Array.isArray(isi.produk) && isi.produk.length > 0
      );
    case "pembeli":
      return hasText(isi.pembeli_utama) && hasText(isi.gaya_bahasa);
    case "diskon":
      return (
        isi.batas_diskon_persen !== null &&
        isi.batas_diskon_persen !== undefined
      );
    case "whatsapp":
      return hasText(isi.no_wa);
    case "janji":
      return (
        Array.isArray(isi.manfaat_boleh_diklaim) &&
        Array.isArray(isi.kata_terlarang)
      );
  }
}

export function resumeScreen(profile: ProfileResponse | null): SetupScreen {
  if (!profile) return "web";
  if (!isSetupPending(profile)) return "campaign";
  const unanswered = SETUP_QUESTIONS.find(
    (question) => !isQuestionAnswered(question, profile.isi),
  );
  return unanswered ?? "ringkasan";
}

export function parseSetupScreen(raw: string | null): SetupScreen | null {
  if (!raw) return null;
  return SETUP_SCREENS.includes(raw as SetupScreen)
    ? (raw as SetupScreen)
    : null;
}

export function matchTone(text: string | null | undefined): ToneKey | null {
  const trimmed = normalizeText(text);
  if (trimmed === null) return null;
  const found = TONE_OPTIONS.find((option) => option.text === trimmed);
  return found ? found.key : null;
}

export function normalizeWebUrl(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === "") return "";
  if (SCHEME_PATTERN.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function isValidWhatsApp(raw: string): boolean {
  let cleaned = raw.replace(/[ \-.()]/g, "");
  if (cleaned.startsWith("+")) {
    cleaned = cleaned.slice(1);
  }
  if (cleaned.startsWith("0")) {
    cleaned = `62${cleaned.slice(1)}`;
  }
  return WHATSAPP_PATTERN.test(cleaned);
}

export function createSetupDraft(
  isi: ProfileContent | null | undefined,
  defaults: { nama: string; no_wa: string } = { nama: "", no_wa: "" },
): SetupDraft {
  const base = isi ?? {};
  const existingBanned = Array.isArray(base.kata_terlarang)
    ? base.kata_terlarang
    : null;
  const suggestedSelected: string[] = [];
  const otherBanned: string[] = [];

  if (existingBanned) {
    for (const item of existingBanned) {
      const trimmed = item.trim();
      if (trimmed === "") continue;
      const suggestion = BANNED_SUGGESTIONS.find(
        (candidate) => candidate.toLowerCase() === trimmed.toLowerCase(),
      );
      if (suggestion) {
        if (!suggestedSelected.includes(suggestion)) {
          suggestedSelected.push(suggestion);
        }
      } else {
        otherBanned.push(trimmed);
      }
    }
  }

  return {
    nama: hasText(base.nama) ? base.nama!.trim() : defaults.nama,
    produk:
      Array.isArray(base.produk) && base.produk.length > 0
        ? base.produk.map((item) => ({
            nama: item.nama,
            harga_normal: formatIntegerInput(item.harga_normal),
          }))
        : [{ nama: "", harga_normal: "" }],
    pembeli_utama: base.pembeli_utama ?? "",
    gaya_bahasa: base.gaya_bahasa ?? "",
    batas_diskon_persen: formatIntegerInput(base.batas_diskon_persen),
    no_wa: hasText(base.no_wa) ? base.no_wa!.trim() : defaults.no_wa,
    manfaat_boleh_diklaim: (base.manfaat_boleh_diklaim ?? []).join("\n"),
    manfaat_tidak_ada:
      Array.isArray(base.manfaat_boleh_diklaim) &&
      base.manfaat_boleh_diklaim.length === 0,
    kata_saran: suggestedSelected,
    kata_lain: otherBanned.join("\n"),
    kata_tidak_ada: existingBanned !== null && existingBanned.length === 0,
  };
}

export function setupChanges(
  question: SetupQuestion,
  draft: SetupDraft,
  isi: ProfileContent | null | undefined,
): DiffResult<ProfileChanges> {
  const base = isi ?? {};
  const changes: ProfileChanges = {};
  const errors: FieldErrors = {};

  switch (question) {
    case "usaha": {
      const name = draft.nama.trim();
      if (name === "") {
        errors.nama = "Isi nama usaha Anda.";
      } else if (name.length > MAX_SHORT_TEXT) {
        errors.nama = `Maksimal ${MAX_SHORT_TEXT} karakter.`;
      } else if (name !== normalizeText(base.nama)) {
        changes.nama = name;
      }

      const products: ProductChange[] = [];
      let productError: string | null = null;
      for (const row of draft.produk) {
        const productName = row.nama.trim();
        const rawPrice = row.harga_normal.trim();
        if (productName === "" && rawPrice === "") {
          continue;
        }
        if (productName === "") {
          productError = "Isi nama produknya.";
          break;
        }
        if (productName.length > MAX_SHORT_TEXT) {
          productError = `Maksimal ${MAX_SHORT_TEXT} karakter.`;
          break;
        }
        const priceResult = parseStrictInteger(rawPrice, {
          min: 1,
          max: MAX_PRODUCT_PRICE,
        });
        if (!priceResult.ok) {
          productError = priceResult.error;
          break;
        }
        products.push({ nama: productName, harga_normal: priceResult.value });
      }

      if (productError) {
        errors.produk = productError;
      } else if (products.length === 0) {
        errors.produk = "Isi minimal satu produk.";
      } else if (products.length > MAX_PRODUCTS) {
        errors.produk = `Maksimal ${MAX_PRODUCTS} isian.`;
      } else if (!areProductsEqual(base.produk, products)) {
        changes.produk = products;
      }
      break;
    }

    case "pembeli": {
      const buyer = draft.pembeli_utama.trim();
      if (buyer === "") {
        errors.pembeli_utama = "Isi siapa yang paling sering membeli.";
      } else if (buyer.length > MAX_LONG_TEXT) {
        errors.pembeli_utama = `Maksimal ${MAX_LONG_TEXT} karakter.`;
      } else if (buyer !== normalizeText(base.pembeli_utama)) {
        changes.pembeli_utama = buyer;
      }

      const tone = draft.gaya_bahasa.trim();
      if (tone === "") {
        errors.gaya_bahasa = "Pilih cara menyapa pembeli.";
      } else if (tone.length > MAX_LONG_TEXT) {
        errors.gaya_bahasa = `Maksimal ${MAX_LONG_TEXT} karakter.`;
      } else if (tone !== normalizeText(base.gaya_bahasa)) {
        changes.gaya_bahasa = tone;
      }
      break;
    }

    case "diskon": {
      const rawDiscount = draft.batas_diskon_persen.trim();
      if (rawDiscount === "") {
        errors.batas_diskon_persen = "Pilih atau isi batas diskon.";
      } else {
        const discountResult = parseStrictInteger(rawDiscount, {
          min: 0,
          max: 100,
        });
        if (!discountResult.ok) {
          errors.batas_diskon_persen = discountResult.error;
        } else if (discountResult.value === null) {
          errors.batas_diskon_persen = "Pilih atau isi batas diskon.";
        } else if (discountResult.value !== (base.batas_diskon_persen ?? null)) {
          changes.batas_diskon_persen = discountResult.value;
        }
      }
      break;
    }

    case "whatsapp": {
      const phone = draft.no_wa.trim();
      if (phone === "") {
        errors.no_wa = "Isi nomor WhatsApp.";
      } else if (phone.length > MAX_LONG_TEXT) {
        errors.no_wa = `Maksimal ${MAX_LONG_TEXT} karakter.`;
      } else if (!isValidWhatsApp(phone)) {
        errors.no_wa = "Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.";
      } else if (phone !== normalizeText(base.no_wa)) {
        changes.no_wa = phone;
      }
      break;
    }

    case "janji": {
      if (draft.manfaat_tidak_ada) {
        if (!areStringArraysEqual(base.manfaat_boleh_diklaim, [])) {
          changes.manfaat_boleh_diklaim = [];
        }
      } else {
        const benefits = deduplicateCaseInsensitive(
          parseLineList(draft.manfaat_boleh_diklaim) ?? [],
        );
        if (benefits.length === 0) {
          errors.manfaat_boleh_diklaim = "Isi satu poin, atau pilih Tidak ada.";
        } else if (benefits.length > MAX_LIST_ITEMS) {
          errors.manfaat_boleh_diklaim = `Maksimal ${MAX_LIST_ITEMS} isian.`;
        } else if (benefits.some((item) => item.length > MAX_SHORT_TEXT)) {
          errors.manfaat_boleh_diklaim = `Maksimal ${MAX_SHORT_TEXT} karakter.`;
        } else if (
          !areStringArraysEqual(base.manfaat_boleh_diklaim, benefits)
        ) {
          changes.manfaat_boleh_diklaim = benefits;
        }
      }

      if (draft.kata_tidak_ada) {
        if (!areBannedArraysEqual(base.kata_terlarang, [])) {
          changes.kata_terlarang = [];
        }
      } else {
        const otherLines = parseLineList(draft.kata_lain) ?? [];
        const banned = deduplicateCaseInsensitive([
          ...draft.kata_saran,
          ...otherLines,
        ]);
        if (banned.length === 0) {
          errors.kata_terlarang = "Isi satu poin, atau pilih Tidak ada.";
        } else if (banned.length > MAX_LIST_ITEMS) {
          errors.kata_terlarang = `Maksimal ${MAX_LIST_ITEMS} isian.`;
        } else if (banned.some((item) => item.length > MAX_SHORT_TEXT)) {
          errors.kata_terlarang = `Maksimal ${MAX_SHORT_TEXT} karakter.`;
        } else if (!areBannedArraysEqual(base.kata_terlarang, banned)) {
          changes.kata_terlarang = banned;
        }
      }
      break;
    }
  }

  return { changes, errors };
}

/** Setup opens by itself only once. After that the home page offers it, so leaving it is always possible. */
export function wasSetupOpened(workspaceId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem(`${OPENED_KEY_PREFIX}${workspaceId}`) ===
      "1"
    );
  } catch {
    return false;
  }
}

export function markSetupOpened(workspaceId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${OPENED_KEY_PREFIX}${workspaceId}`, "1");
  } catch {
    // Ignore storage failures in restricted browser contexts.
  }
}
