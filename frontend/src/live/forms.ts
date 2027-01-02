import type {
  BriefChanges,
  BriefContent,
  BriefResponse,
  BriefStatus,
  CampaignResponse,
  LiveRole,
  ProductChange,
  ProductInfo,
  ProfileChanges,
  ProfileContent,
  ProfileResponse,
  QueueItem,
} from "./types.ts";

export interface ProductFormRow {
  nama: string;
  harga_normal: string;
}

export interface ProfileFormState {
  nama: string;
  produk: ProductFormRow[];
  pembeli_utama: string;
  gaya_bahasa: string;
  batas_diskon_persen: string;
  manfaat_boleh_diklaim: string;
  kata_terlarang: string;
  no_wa: string;
  url_halaman: string;
}

export interface BriefFormState {
  nama_campaign: string;
  tujuan: string;
  audiens: string;
  produk: string;
  harga_normal: string;
  diskon_persen: string;
  diskon_sales_maks_persen: string;
  kode_promo: string;
  channel: string;
  anggaran_rupiah: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  target_reach: string;
  target_klik_wa: string;
  target_order: string;
}

export type IntegerParseResult =
  | { ok: true; value: number | null }
  | { ok: false; error: string };

export type FieldErrors = Record<string, string>;

export interface DiffResult<T> {
  changes: T;
  errors: FieldErrors;
}

export const EMPTY_VALUE_LABEL = "Belum diisi";

export const BRIEF_STATUS_LABELS: Record<BriefStatus, string> = {
  draf: "Draf",
  menunggu: "Menunggu persetujuan",
  perlu_revisi: "Perlu revisi",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  digantikan: "Digantikan",
};

export const PROFILE_STATUS_LABELS: Record<ProfileResponse["status"], string> = {
  draf: "Draf",
  dikonfirmasi: "Dikonfirmasi",
};

export const QUEUE_STATUS_LABELS: Record<QueueItem["status"], string> = {
  draf: "Draf",
  menunggu: "Menunggu persetujuan",
  perlu_revisi: "Perlu revisi",
  ditahan: "Ditahan",
  lolos: "Lolos",
};

export const QUEUE_KIND_LABELS: Record<QueueItem["jenis"], string> = {
  profil: "Profil",
  brief: "Brief",
  caption: "Caption",
  pesan: "Pesan",
};

export const PROFILE_FIELD_LABELS: Record<string, string> = {
  nama: "Nama perusahaan",
  produk: "Produk",
  pembeli_utama: "Pembeli utama",
  gaya_bahasa: "Gaya bahasa",
  batas_diskon_persen: "Batas diskon",
  manfaat_boleh_diklaim: "Manfaat yang boleh diklaim",
  kata_terlarang: "Kata terlarang",
  no_wa: "Nomor WhatsApp",
  url_halaman: "Alamat halaman",
};

export const BRIEF_FIELD_LABELS: Record<string, string> = {
  nama_campaign: "Nama campaign",
  tujuan: "Tujuan",
  audiens: "Audiens",
  produk: "Produk",
  harga_normal: "Harga normal",
  diskon_persen: "Diskon campaign",
  diskon_sales_maks_persen: "Diskon maksimal Sales",
  kode_promo: "Kode promo",
  channel: "Channel",
  anggaran_rupiah: "Anggaran",
  tanggal_mulai: "Tanggal mulai",
  tanggal_selesai: "Tanggal selesai",
  target_reach: "Target reach",
  target_klik_wa: "Target klik WhatsApp",
  target_order: "Target order",
  batas_diskon_persen: "Batas diskon perusahaan",
};

const RUPIAH_FORMATTER = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const DATE_ID_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const DATE_ID_UTC_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const PLAIN_INT_PATTERN = /^\d+$/;
const GROUPED_INT_PATTERN = /^\d{1,3}(\.\d{3})+$/;
const ISO_DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseStrictInteger(
  raw: string,
  options: { min?: number; max?: number } = {},
): IntegerParseResult {
  const { min = 0, max = Number.MAX_SAFE_INTEGER } = options;
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { ok: true, value: null };
  }
  if (!PLAIN_INT_PATTERN.test(trimmed) && !GROUPED_INT_PATTERN.test(trimmed)) {
    return { ok: false, error: "Masukkan angka bulat tanpa desimal." };
  }
  const normalized = trimmed.replaceAll(".", "");
  const parsed = Number(normalized);
  if (!Number.isSafeInteger(parsed)) {
    return { ok: false, error: "Angka terlalu besar." };
  }
  if (parsed < min) {
    return {
      ok: false,
      error: min === 0 ? "Angka tidak boleh negatif." : `Minimal ${min}.`,
    };
  }
  if (parsed > max) {
    return { ok: false, error: `Maksimal ${max}.` };
  }
  return { ok: true, value: parsed };
}

export function parseLineList(raw: string): string[] | null {
  const items = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  return items.length > 0 ? items : null;
}

export function parseCommaList(raw: string): string[] | null {
  const items = raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return items.length > 0 ? items : null;
}

export function formatIntegerInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return String(Math.trunc(value));
}

export function formatRupiah(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return EMPTY_VALUE_LABEL;
  }
  return RUPIAH_FORMATTER.format(Math.trunc(value)).replaceAll("\u00a0", " ");
}

export function formatDateId(iso: string | null | undefined): string {
  if (!iso || iso.trim() === "") {
    return EMPTY_VALUE_LABEL;
  }
  const trimmed = iso.trim();
  const dateOnlyMatch = ISO_DATE_ONLY_PATTERN.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return EMPTY_VALUE_LABEL;
    }
    return DATE_ID_UTC_FORMATTER.format(date);
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    return EMPTY_VALUE_LABEL;
  }
  return DATE_ID_FORMATTER.format(new Date(parsed));
}

export function getBriefStatusLabel(status: BriefStatus): string {
  return BRIEF_STATUS_LABELS[status];
}

export function getProfileStatusLabel(status: ProfileResponse["status"]): string {
  return PROFILE_STATUS_LABELS[status];
}

export function getQueueStatusLabel(status: QueueItem["status"]): string {
  return QUEUE_STATUS_LABELS[status];
}

export function getQueueKindLabel(kind: QueueItem["jenis"]): string {
  return QUEUE_KIND_LABELS[kind];
}

export function getQueueItemPath(
  workspaceId: string,
  item: Pick<QueueItem, "jenis" | "campaign_id">,
): string | null {
  if (item.jenis === "profil") {
    return `/w/${workspaceId}/live/profil`;
  }
  if (!item.campaign_id) {
    return null;
  }
  const base = `/w/${workspaceId}/live/campaign/${item.campaign_id}`;
  if (item.jenis === "caption") return `${base}?tab=konten`;
  if (item.jenis === "pesan") return `${base}?tab=pelanggan`;
  return base;
}

export function getFieldLabel(
  field: string,
  scope: "profile" | "brief",
): string {
  const map = scope === "profile" ? PROFILE_FIELD_LABELS : BRIEF_FIELD_LABELS;
  return map[field] ?? field;
}

export function getBriefStatusBadgeVariant(
  status: BriefStatus,
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "disetujui") return "default";
  if (status === "ditolak") return "destructive";
  if (status === "menunggu" || status === "perlu_revisi") return "secondary";
  return "outline";
}

export function canEditProfile(role: LiveRole): boolean {
  return role === "owner";
}

export function canCreateCampaign(role: LiveRole): boolean {
  return role === "kreatif";
}

export function canEditBrief(
  role: LiveRole,
  status: BriefStatus | null | undefined,
): boolean {
  return role === "kreatif" && (status === "draf" || status === "perlu_revisi");
}

export function canCreateVersion(
  role: LiveRole,
  latestStatus: BriefStatus | null | undefined,
): boolean {
  return (
    role === "kreatif" &&
    (latestStatus === "disetujui" ||
      latestStatus === "ditolak" ||
      latestStatus === "digantikan")
  );
}

export function canDecide(
  role: LiveRole,
  status: BriefStatus | null | undefined,
): boolean {
  return role === "owner" && status === "menunggu";
}

export function canUseChat(role: LiveRole): boolean {
  return role !== "owner";
}

export function hasChanges(changes: object): boolean {
  return Object.keys(changes).length > 0;
}

function normalizeText(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}

function normalizeStringList(list: string[] | null | undefined): string[] | null {
  if (!list || list.length === 0) return null;
  const trimmed = list
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return trimmed.length > 0 ? trimmed : null;
}

function areStringListsEqual(
  a: string[] | null | undefined,
  b: string[] | null | undefined,
): boolean {
  const left = normalizeStringList(a);
  const right = normalizeStringList(b);
  if (left === null && right === null) return true;
  if (left === null || right === null) return false;
  if (left.length !== right.length) return false;
  return left.every((item, index) => item === right[index]);
}

function normalizeProducts(
  list: ProductInfo[] | ProductChange[] | null | undefined,
): ProductChange[] | null {
  if (!list || list.length === 0) return null;
  return list.map((item) => ({
    nama: item.nama.trim(),
    harga_normal: item.harga_normal ?? null,
  }));
}

function areProductsEqual(
  a: ProductInfo[] | null | undefined,
  b: ProductChange[] | null | undefined,
): boolean {
  const left = normalizeProducts(a);
  const right = normalizeProducts(b);
  if (left === null && right === null) return true;
  if (left === null || right === null) return false;
  if (left.length !== right.length) return false;
  return left.every(
    (item, index) =>
      item.nama === right[index]!.nama &&
      (item.harga_normal ?? null) === (right[index]!.harga_normal ?? null),
  );
}

function isValidIsoDate(raw: string): boolean {
  const match = ISO_DATE_ONLY_PATTERN.exec(raw);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function profileToFormState(
  profile: ProfileContent | null | undefined,
): ProfileFormState {
  const isi = profile ?? {};
  return {
    nama: isi.nama ?? "",
    produk: (isi.produk ?? []).map((item) => ({
      nama: item.nama,
      harga_normal: formatIntegerInput(item.harga_normal),
    })),
    pembeli_utama: isi.pembeli_utama ?? "",
    gaya_bahasa: isi.gaya_bahasa ?? "",
    batas_diskon_persen: formatIntegerInput(isi.batas_diskon_persen),
    manfaat_boleh_diklaim: (isi.manfaat_boleh_diklaim ?? []).join("\n"),
    kata_terlarang: (isi.kata_terlarang ?? []).join("\n"),
    no_wa: isi.no_wa ?? "",
    url_halaman: isi.url_halaman ?? "",
  };
}

export function diffProfileForm(
  original: ProfileContent | null | undefined,
  draft: ProfileFormState,
): DiffResult<ProfileChanges> {
  const base = original ?? {};
  const changes: ProfileChanges = {};
  const errors: FieldErrors = {};

  const assignText = (
    key: "nama" | "pembeli_utama" | "gaya_bahasa" | "no_wa" | "url_halaman",
  ) => {
    const next = normalizeText(draft[key]);
    const prev = base[key] === undefined ? null : base[key];
    const normalizedPrev = prev === null ? null : normalizeText(prev);
    if (next !== normalizedPrev) {
      changes[key] = next;
    }
  };

  assignText("nama");
  assignText("pembeli_utama");
  assignText("gaya_bahasa");
  assignText("no_wa");
  assignText("url_halaman");

  const discountResult = parseStrictInteger(draft.batas_diskon_persen, {
    min: 0,
    max: 100,
  });
  if (!discountResult.ok) {
    errors.batas_diskon_persen = discountResult.error;
  } else {
    const prevDiscount = base.batas_diskon_persen ?? null;
    if (discountResult.value !== prevDiscount) {
      changes.batas_diskon_persen = discountResult.value;
    }
  }

  const nextBenefits = parseLineList(draft.manfaat_boleh_diklaim);
  if (!areStringListsEqual(base.manfaat_boleh_diklaim, nextBenefits)) {
    changes.manfaat_boleh_diklaim = nextBenefits;
  }

  const nextBanned = parseLineList(draft.kata_terlarang);
  if (!areStringListsEqual(base.kata_terlarang, nextBanned)) {
    changes.kata_terlarang = nextBanned;
  }

  const parsedProducts: ProductChange[] = [];
  let productError: string | null = null;
  for (let i = 0; i < draft.produk.length; i += 1) {
    const row = draft.produk[i]!;
    const name = row.nama.trim();
    const rawPrice = row.harga_normal.trim();
    if (name === "" && rawPrice === "") {
      continue;
    }
    if (name === "") {
      productError = `Nama produk pada baris ${i + 1} wajib diisi.`;
      break;
    }
    const priceResult = parseStrictInteger(rawPrice, {
      min: 1,
      max: 1_000_000_000_000,
    });
    if (!priceResult.ok) {
      productError = `Harga produk "${name}" tidak sah: ${priceResult.error}`;
      break;
    }
    parsedProducts.push({
      nama: name,
      harga_normal: priceResult.value,
    });
  }

  if (productError) {
    errors.produk = productError;
  } else {
    const nextProducts = parsedProducts.length > 0 ? parsedProducts : null;
    if (!areProductsEqual(base.produk, nextProducts)) {
      changes.produk = nextProducts;
    }
  }

  return { changes, errors };
}

export function briefToFormState(
  brief: BriefContent | null | undefined,
): BriefFormState {
  const isi = brief ?? {};
  return {
    nama_campaign: isi.nama_campaign ?? "",
    tujuan: isi.tujuan ?? "",
    audiens: isi.audiens ?? "",
    produk: isi.produk ?? "",
    harga_normal: formatIntegerInput(isi.harga_normal),
    diskon_persen: formatIntegerInput(isi.diskon_persen),
    diskon_sales_maks_persen: formatIntegerInput(isi.diskon_sales_maks_persen),
    kode_promo: isi.kode_promo ?? "",
    channel: (isi.channel ?? []).join(", "),
    anggaran_rupiah: formatIntegerInput(isi.anggaran_rupiah),
    tanggal_mulai: isi.tanggal_mulai ?? "",
    tanggal_selesai: isi.tanggal_selesai ?? "",
    target_reach: formatIntegerInput(isi.target_reach),
    target_klik_wa: formatIntegerInput(isi.target_klik_wa),
    target_order: formatIntegerInput(isi.target_order),
  };
}

export function diffBriefForm(
  original: BriefContent | null | undefined,
  draft: BriefFormState,
): DiffResult<BriefChanges> {
  const base = original ?? {};
  const changes: BriefChanges = {};
  const errors: FieldErrors = {};

  const assignText = (
    key: "nama_campaign" | "tujuan" | "audiens" | "produk" | "kode_promo",
  ) => {
    const next = normalizeText(draft[key]);
    const prevRaw = base[key];
    const prev = prevRaw === undefined || prevRaw === null ? null : normalizeText(prevRaw);
    if (next !== prev) {
      changes[key] = next;
    }
  };

  assignText("nama_campaign");
  assignText("tujuan");
  assignText("audiens");
  assignText("produk");
  assignText("kode_promo");

  const assignInt = (
    key:
      | "harga_normal"
      | "diskon_persen"
      | "diskon_sales_maks_persen"
      | "anggaran_rupiah"
      | "target_reach"
      | "target_klik_wa"
      | "target_order",
    options: { min?: number; max?: number },
  ) => {
    const result = parseStrictInteger(draft[key], options);
    if (!result.ok) {
      errors[key] = result.error;
      return;
    }
    const prev = base[key] ?? null;
    if (result.value !== prev) {
      changes[key] = result.value;
    }
  };

  assignInt("harga_normal", { min: 1 });
  assignInt("diskon_persen", { min: 0, max: 100 });
  assignInt("diskon_sales_maks_persen", { min: 0, max: 100 });
  assignInt("anggaran_rupiah", { min: 0 });
  assignInt("target_reach", { min: 0 });
  assignInt("target_klik_wa", { min: 0 });
  assignInt("target_order", { min: 0 });

  const nextChannels = parseCommaList(draft.channel);
  if (!areStringListsEqual(base.channel, nextChannels)) {
    changes.channel = nextChannels;
  }

  const assignDate = (key: "tanggal_mulai" | "tanggal_selesai") => {
    const next = normalizeText(draft[key]);
    if (next !== null && !isValidIsoDate(next)) {
      errors[key] = "Format tanggal tidak sah.";
      return;
    }
    const prevRaw = base[key];
    const prev = prevRaw === undefined || prevRaw === null ? null : normalizeText(prevRaw);
    if (next !== prev) {
      changes[key] = next;
    }
  };

  assignDate("tanggal_mulai");
  assignDate("tanggal_selesai");

  return { changes, errors };
}

export function getSafeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw || raw.trim() === "") return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function pickCampaignBriefSource(
  campaign: CampaignResponse,
):
  | { kind: "inline"; brief: BriefResponse }
  | { kind: "fetch"; id: string }
  | { kind: "none" } {
  if (campaign.brief_dikerjakan) {
    return { kind: "inline", brief: campaign.brief_dikerjakan };
  }
  if (campaign.brief_aktif) {
    return { kind: "inline", brief: campaign.brief_aktif };
  }
  if (campaign.brief_terakhir) {
    return { kind: "fetch", id: campaign.brief_terakhir.id };
  }
  return { kind: "none" };
}

export function getErrorMessage(err: unknown): string {
  if (
    typeof err === "object" &&
    err !== null &&
    "pesan" in err &&
    typeof (err as { pesan: unknown }).pesan === "string"
  ) {
    return (err as { pesan: string }).pesan;
  }
  if (err instanceof Error && err.message.trim() !== "") {
    return err.message;
  }
  return "Terjadi kesalahan. Silakan coba lagi.";
}
