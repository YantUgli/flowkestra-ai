import {
  FlowkestraApiError,
  type AssetApiResponse,
  type FindingApiResponse,
  type LinkApiResponse,
  type LogApiEntry,
  type MessageApiResponse,
  type ProfileApiResponse,
  type ProfileChangesApi,
  type QueueItemApi,
  type StageCardApi,
  type TaskApiResponse,
} from "./client.ts";
import type {
  CampaignMapCard,
  CampaignMapCardStatus,
  CampaignMapStage,
  DecisionQueueItem,
} from "./fase0Helpers.ts";
import type {
  AssetItem,
  CampaignLinkItem,
  ChatMessage,
  LogItem,
  ProductCatalogItem,
  ProfileFieldView,
  ProfileMock,
  ResearchFindingItem,
  Role,
  TaskItem,
} from "./types.ts";

export const LIVE_DEMO_SESSION_STORAGE_KEY = "fk_live_demo_session_v1";

export function isLiveApiConfigured(rawBaseUrl?: string): boolean {
  const raw = rawBaseUrl ?? process.env.NEXT_PUBLIC_API_URL ?? "";
  return raw.trim().length > 0;
}

export function isProfileEstimateSource(sumber?: string | null): boolean {
  return (sumber ?? "").trim().toLowerCase() === "perkiraan";
}

export function formatProfileSourceLabel(sumber?: string | null): string {
  const clean = (sumber ?? "").trim();
  if (!clean) return "Belum diisi";
  const lower = clean.toLowerCase();
  if (lower === "perkiraan") return "Perkiraan AI (cek Owner)";
  if (lower === "manual" || lower === "pengguna" || lower === "owner") {
    return "Diisi manual";
  }
  if (lower === "halaman") return "Halaman web";
  return clean;
}

export function countProfileEstimates(profile: ProfileMock): number {
  return profile.bagian.filter((field) => {
    if (isProfileEstimateSource(field.sumberKode)) return true;
    return isProfileEstimateSource(field.sumber);
  }).length;
}

export function createEmptyLiveProfile(): ProfileMock {
  return {
    status: "draf",
    versi: 0,
    diperbarui_oleh: null,
    url_halaman: "",
    bagian: [
      {
        kunci: "nama",
        label: "Nama perusahaan",
        nilai: "Belum diisi",
        sumber: "Belum diisi",
        wajib: true,
      },
      {
        kunci: "produk",
        label: "Produk dan harga",
        nilai: "Belum diisi",
        sumber: "Belum diisi",
        wajib: true,
      },
      {
        kunci: "pembeli_utama",
        label: "Pembeli utama",
        nilai: "Belum diisi",
        sumber: "Belum diisi",
        wajib: true,
      },
      {
        kunci: "gaya_bahasa",
        label: "Gaya bahasa",
        nilai: "Belum diisi",
        sumber: "Belum diisi",
        wajib: true,
      },
      {
        kunci: "batas_diskon_persen",
        label: "Batas diskon maksimal",
        nilai: "Belum diisi",
        sumber: "Belum diisi",
        wajib: true,
      },
      {
        kunci: "manfaat_boleh_diklaim",
        label: "Manfaat yang boleh diklaim",
        nilai: "Belum diisi",
        sumber: "Belum diisi",
        wajib: true,
      },
      {
        kunci: "kata_terlarang",
        label: "Kata terlarang",
        nilai: "Belum diisi",
        sumber: "Belum diisi",
        wajib: true,
      },
      {
        kunci: "no_wa",
        label: "Nomor WhatsApp bisnis",
        nilai: "Belum diisi",
        sumber: "Belum diisi",
        wajib: true,
      },
      {
        kunci: "url_halaman",
        label: "URL halaman web",
        nilai: "Belum diisi",
        sumber: "Belum diisi",
        wajib: false,
      },
    ],
  };
}

function formatNumberSimple(value: number): string {
  return new Intl.NumberFormat("id-ID").format(value);
}

function formatProductsLine(
  products: { nama: string; harga_normal: number | null }[] | null,
): string {
  if (!products || products.length === 0) return "Belum diisi";
  return products
    .map((prod) =>
      prod.harga_normal !== null
        ? `${prod.nama} (Rp${formatNumberSimple(prod.harga_normal)})`
        : prod.nama,
    )
    .join(", ");
}

function readSourceMeta(sumberMap: Record<string, string>, key: string): {
  sumber: string;
  sumberKode?: string;
} {
  const raw = sumberMap[key];
  if (!raw) return { sumber: "Belum diisi" };
  return {
    sumber: formatProfileSourceLabel(raw),
    sumberKode: raw,
  };
}

export function mapApiProfileToUi(apiProfile: ProfileApiResponse): {
  profile: ProfileMock;
  products: ProductCatalogItem[];
} {
  const isi = apiProfile.isi;
  const companyCap = isi.batas_diskon_persen ?? 0;
  const products: ProductCatalogItem[] = (isi.produk ?? []).map((prod, idx) => ({
    id: `prd_live_${idx + 1}`,
    nama: prod.nama,
    hargaNormal: prod.harga_normal ?? 0,
    batasDiskonPersen: companyCap,
  }));

  const field = (
    kunci: string,
    label: string,
    nilai: string,
    wajib: boolean,
  ): ProfileFieldView => {
    const src = readSourceMeta(apiProfile.sumber ?? {}, kunci);
    return {
      kunci,
      label,
      nilai: nilai.trim() ? nilai : "Belum diisi",
      sumber: nilai.trim() && nilai !== "Belum diisi" ? src.sumber : "Belum diisi",
      sumberKode: nilai.trim() && nilai !== "Belum diisi" ? src.sumberKode : undefined,
      wajib,
    };
  };

  const bagian: ProfileFieldView[] = [
    field("nama", "Nama perusahaan", isi.nama ?? "Belum diisi", true),
    field("produk", "Produk dan harga", formatProductsLine(isi.produk), true),
    field("pembeli_utama", "Pembeli utama", isi.pembeli_utama ?? "Belum diisi", true),
    field("gaya_bahasa", "Gaya bahasa", isi.gaya_bahasa ?? "Belum diisi", true),
    field(
      "batas_diskon_persen",
      "Batas diskon maksimal",
      isi.batas_diskon_persen !== null ? `${isi.batas_diskon_persen}%` : "Belum diisi",
      true,
    ),
    field(
      "manfaat_boleh_diklaim",
      "Manfaat yang boleh diklaim",
      isi.manfaat_boleh_diklaim && isi.manfaat_boleh_diklaim.length > 0
        ? isi.manfaat_boleh_diklaim.join(", ")
        : "Belum diisi",
      true,
    ),
    field(
      "kata_terlarang",
      "Kata terlarang",
      isi.kata_terlarang && isi.kata_terlarang.length > 0
        ? isi.kata_terlarang.join(", ")
        : "Belum diisi",
      true,
    ),
    field("no_wa", "Nomor WhatsApp bisnis", isi.no_wa ?? "Belum diisi", true),
    field("url_halaman", "URL halaman web", isi.url_halaman ?? "Belum diisi", false),
  ];

  const isUuidLike = (val: string | null) =>
    Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));

  return {
    profile: {
      status: apiProfile.status,
      versi: apiProfile.versi,
      diperbarui_oleh: apiProfile.dikonfirmasi_oleh
        ? isUuidLike(apiProfile.dikonfirmasi_oleh)
          ? "Owner"
          : apiProfile.dikonfirmasi_oleh
        : null,
      url_halaman: isi.url_halaman ?? "",
      bagian,
    },
    products,
  };
}

function splitCommaList(value: string): string[] {
  return value
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function mapProfileFieldPatchToApi(
  kunci: string,
  nilai: string,
): ProfileChangesApi | null {
  const clean = nilai.trim();
  if (kunci === "nama") return { nama: clean || null };
  if (kunci === "pembeli_utama") return { pembeli_utama: clean || null };
  if (kunci === "gaya_bahasa") return { gaya_bahasa: clean || null };
  if (kunci === "no_wa") return { no_wa: clean || null };
  if (kunci === "url_halaman") return { url_halaman: clean || null };
  if (kunci === "batas_diskon_persen") {
    const num = Number(clean.replace(/[^\d]/g, ""));
    if (!Number.isFinite(num) || num < 0 || num > 100) return null;
    return { batas_diskon_persen: Math.round(num) };
  }
  if (kunci === "manfaat_boleh_diklaim") {
    return { manfaat_boleh_diklaim: splitCommaList(clean) };
  }
  if (kunci === "kata_terlarang") {
    return { kata_terlarang: splitCommaList(clean) };
  }
  if (kunci === "produk") {
    const items = splitCommaList(clean).map((entry) => {
      const priceMatch = entry.match(/Rp\s*([\d.]+)/i);
      const parsedPrice = priceMatch
        ? Number(priceMatch[1].replace(/\./g, ""))
        : null;
      const nama = entry.replace(/\([^)]*\)/g, "").trim() || entry;
      return {
        nama,
        harga_normal:
          parsedPrice !== null && Number.isFinite(parsedPrice) ? parsedPrice : null,
      };
    });
    return { produk: items };
  }
  return null;
}

export function mapProductsToProfilePatch(
  products: ProductCatalogItem[],
): ProfileChangesApi {
  return {
    produk: products.map((prod) => ({
      nama: prod.nama,
      harga_normal: prod.hargaNormal > 0 ? Math.round(prod.hargaNormal) : null,
    })),
  };
}

function formatWibTimeLabel(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return `${new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(dt)} WIB`;
}

export function mapApiMessagesToUi(messages: MessageApiResponse[]): ChatMessage[] {
  return messages.map((msg) => ({
    id: msg.id,
    pengirim: msg.dari,
    nama: msg.dari === "ai" ? "Asisten AI" : "Anda",
    teks: msg.isi,
    waktu: formatWibTimeLabel(msg.dibuat_pada),
    pilihan: msg.pilihan ?? null,
  }));
}

export function mapApiFindingsToUi(
  findings: FindingApiResponse[],
): ResearchFindingItem[] {
  return findings.map((item) => {
    let host = item.url;
    try {
      host = new URL(item.url).hostname.replace(/^www\./, "");
    } catch {
      /* keep raw url */
    }
    return {
      id: item.id,
      judul: item.pernyataan,
      ringkasan: item.kutipan,
      sumber: host,
      url: item.url,
      terverifikasi: true,
    };
  });
}

export function mapApiAssetToUi(asset: AssetApiResponse): AssetItem {
  return {
    id: asset.id,
    jenis: asset.jenis,
    brief_id: asset.brief_id,
    brief_versi: asset.brief_versi,
    pelanggan: asset.pelanggan?.nama ?? null,
    isi: asset.isi,
    diskon_persen: asset.diskon_persen,
    status: asset.status,
    pelanggaran: asset.pelanggaran ?? [],
  };
}

export function mapApiTasksToUi(tasks: TaskApiResponse[]): TaskItem[] {
  return tasks.map((task) => {
    const peran: "marketing" | "sales" =
      task.peran === "sales" ? "sales" : "marketing";
    const tahapNorm = task.tahap.toUpperCase();
    const tahap =
      tahapNorm === "TOFU" || tahapNorm === "MOFU" || tahapNorm === "BOFU"
        ? tahapNorm
        : undefined;
    return {
      id: task.id,
      peran,
      judul: task.judul,
      rincian: task.rincian,
      tahap,
      statusKode: task.status,
      selesai: task.status === "selesai",
    };
  });
}

export function mapApiLinksToUi(links: LinkApiResponse[]): CampaignLinkItem[] {
  return links.map((link) => ({
    id: link.id,
    kode: link.kode,
    kanal: link.kanal,
    tujuan: link.tujuan,
    kunjungan: link.kunjungan,
    url: link.url,
  }));
}

export function mapApiLogsToUi(
  logs: LogApiEntry[],
  campaignId?: string,
): LogItem[] {
  return logs.map((entry) => {
    const objekLower = entry.objek.toLowerCase();
    const kategori: LogItem["kategori"] = objekLower.includes("profil")
      ? "profil"
      : objekLower.includes("brief")
        ? "brief"
        : objekLower.includes("aset") ||
            objekLower.includes("caption") ||
            objekLower.includes("pesan")
          ? "aset"
          : "sistem";
    return {
      id: String(entry.id),
      campaignId,
      kategori,
      pelaku: entry.pelaku?.nama ?? "Sistem",
      peran: entry.pelaku?.peran ?? "sistem",
      aksi: entry.aksi,
      waktu: formatWibTimeLabel(entry.pada),
    };
  });
}

export function mapApiQueueToDecisionItems(
  queue: QueueItemApi[],
  activeRole: Role,
): DecisionQueueItem[] {
  return queue.map((item) => {
    const jenis = item.jenis.toLowerCase();
    const status = item.status.toLowerCase();
    const kategori: DecisionQueueItem["kategori"] = jenis.includes("profil")
      ? "profil"
      : jenis.includes("brief")
        ? "brief"
        : jenis.includes("tautan")
          ? "tautan"
          : jenis.includes("evaluasi")
            ? "evaluasi"
            : jenis.includes("pelanggan")
              ? "pelanggan"
              : "aset";
    const href =
      kategori === "profil"
        ? "/profil"
        : kategori === "brief"
          ? activeRole === "owner"
            ? "/persetujuan"
            : "/brief"
          : kategori === "tautan" || kategori === "evaluasi"
            ? "/evaluasi"
            : jenis.includes("caption")
              ? "/caption"
              : jenis.includes("pesan") || kategori === "pelanggan"
                ? "/penjualan"
                : "/tugas";
    const statusTone: DecisionQueueItem["statusTone"] =
      status === "ditahan"
        ? "alert"
        : status === "diajukan"
          ? "plan"
          : status === "draf" ||
              status === "perlu_revisi" ||
              status === "lolos" ||
              status === "menunggu"
            ? "warning"
            : status === "disetujui" || status === "selesai" || status === "dipakai"
              ? "growth"
              : "neutral";
    const statusLabel =
      status === "ditahan"
        ? "Ditahan"
        : status === "diajukan"
          ? "Menunggu keputusan"
          : status === "perlu_revisi"
            ? "Perlu revisi"
            : status === "lolos"
              ? "Menunggu persetujuan"
              : status === "draf"
                ? "Draf"
                : status === "belum"
                  ? "Belum dikerjakan"
                  : status.replace(/_/g, " ");
    const ctaLabel =
      href === "/profil"
        ? "Tinjau profil"
        : href === "/persetujuan"
          ? "Buka persetujuan"
          : href === "/brief"
            ? "Buka brief"
            : href === "/caption"
              ? "Buka caption"
              : href === "/penjualan"
                ? "Buka pelanggan"
                : href === "/evaluasi"
                  ? "Buka evaluasi"
                  : "Buka tugas";
    return {
      id: item.id,
      peran: activeRole,
      prioritas: status === "ditahan" || status === "diajukan" ? "tinggi" : "sedang",
      kategori,
      judul: item.judul,
      alasan: item.alasan,
      statusLabel,
      statusTone,
      href,
      ctaLabel,
    };
  });
}

function normalizeMapStatus(raw: string): {
  status: CampaignMapCardStatus;
  label: string;
  tone: CampaignMapCard["statusTone"];
} {
  const s = raw.toLowerCase();
  if (s === "ditahan") return { status: "ditahan", label: "Ditahan", tone: "alert" };
  if (s === "lolos" || s === "menunggu_persetujuan") {
    return {
      status: "menunggu_persetujuan",
      label: "Menunggu persetujuan",
      tone: "warning",
    };
  }
  if (s === "disetujui") return { status: "disetujui", label: "Disetujui", tone: "plan" };
  if (s === "dipakai" || s === "selesai") {
    return { status: "dipakai", label: "Tayang atau terkirim", tone: "growth" };
  }
  if (s === "kedaluwarsa") {
    return { status: "kedaluwarsa", label: "Perlu dibuat ulang", tone: "warning" };
  }
  return {
    status: "belum_dikerjakan",
    label: "Belum dikerjakan",
    tone: "neutral",
  };
}

export function mapApiStageCardsToUi(cards: StageCardApi[]): CampaignMapStage[] {
  const stageMeta: Record<"TOFU" | "MOFU" | "BOFU", { judul: string; ukuran: string }> = {
    TOFU: { judul: "Jangkauan konten", ukuran: "Reach" },
    MOFU: { judul: "Minat & klik WhatsApp", ukuran: "Klik WA" },
    BOFU: { judul: "Penjualan & beli ulang", ukuran: "Pesanan" },
  };

  return cards.map((card) => {
    const tUpper = card.tahap.toUpperCase();
    const tahap: "TOFU" | "MOFU" | "BOFU" =
      tUpper === "MOFU" || tUpper === "BOFU" ? tUpper : "TOFU";
    const meta = stageMeta[tahap];
    const stageState = normalizeMapStatus(card.status);
    const kartu: CampaignMapCard[] = [];

    for (const aset of card.aset) {
      const astState = normalizeMapStatus(aset.status);
      const isCaption = aset.jenis === "caption";
      kartu.push({
        id: `live_ast_${aset.id}`,
        judul: isCaption ? "Caption media sosial" : "Pesan penawaran WhatsApp",
        pemilik: isCaption ? "marketing" : "sales",
        pemilikLabel: isCaption ? "Tim Marketing" : "Tim Sales",
        status: astState.status,
        statusLabel: astState.label,
        statusTone: astState.tone,
        ringkasan: isCaption
          ? "Aset caption diperiksa terhadap brief aktif."
          : "Pesan WhatsApp dikirim manual oleh Tim Sales.",
        alasanDitahan: astState.status === "ditahan" ? card.alasan ?? undefined : undefined,
        href: isCaption ? "/caption" : "/penjualan",
        ctaLabel: isCaption ? "Buka Studio" : "Buka Pelanggan",
      });
    }

    for (const task of card.tugas) {
      const tskState = normalizeMapStatus(task.status);
      const isSales = task.peran === "sales";
      kartu.push({
        id: `live_tsk_${task.id}`,
        judul: task.judul,
        pemilik: isSales ? "sales" : "marketing",
        pemilikLabel: isSales ? "Tim Sales" : "Tim Marketing",
        status: tskState.status,
        statusLabel: tskState.label,
        statusTone: tskState.tone,
        ringkasan: task.status === "selesai" ? "Tugas selesai." : "Tugas dari brief aktif.",
        href: "/tugas",
        ctaLabel: "Buka tugas",
      });
    }

    if (tahap === "MOFU" || card.tautan.length > 0) {
      const totalClicks = card.tautan.reduce((acc, item) => acc + (item.kunjungan ?? 0), 0);
      kartu.push({
        id: `live_link_${tahap}`,
        judul: "Tautan campaign ke WhatsApp",
        pemilik: "marketing",
        pemilikLabel: "Tim Marketing",
        status: card.tautan.length > 0 ? "dipakai" : "belum_dikerjakan",
        statusLabel: card.tautan.length > 0 ? "Tayang atau terkirim" : "Belum dikerjakan",
        statusTone: card.tautan.length > 0 ? "growth" : "neutral",
        ringkasan:
          card.tautan.length > 0
            ? `${card.tautan.length} tautan aktif mencatat kunjungan.`
            : "Belum ada tautan pelacak untuk campaign ini.",
        hasilTeks: `${formatNumberSimple(totalClicks)} kunjungan tercatat`,
        href: "/evaluasi",
        ctaLabel: card.tautan.length > 0 ? "Kelola tautan" : "Buat tautan",
      });
    }

    if (kartu.length === 0) {
      kartu.push({
        id: `live_empty_${tahap}`,
        judul: meta.judul,
        pemilik: tahap === "BOFU" ? "sales" : "marketing",
        pemilikLabel: tahap === "BOFU" ? "Tim Sales" : "Tim Marketing",
        status: stageState.status,
        statusLabel: stageState.label,
        statusTone: stageState.tone,
        ringkasan: card.alasan ?? "Belum ada aset atau tugas pada tahap ini.",
        alasanDitahan: stageState.status === "ditahan" ? card.alasan ?? undefined : undefined,
        href: tahap === "BOFU" ? "/penjualan" : tahap === "MOFU" ? "/evaluasi" : "/caption",
        ctaLabel: tahap === "BOFU" ? "Buka Pelanggan" : tahap === "MOFU" ? "Kelola tautan" : "Buka Studio",
      });
    }

    return {
      tahap,
      judul: meta.judul,
      ukuranTarget: meta.ukuran,
      target: card.hasil?.target ?? null,
      hasil: card.hasil?.hasil ?? null,
      kartu,
    };
  });
}

export function formatLiveApiError(error: unknown): { kode: string; pesan: string } {
  if (error instanceof FlowkestraApiError) {
    if (error.kode === "HALAMAN_TIDAK_TERBACA") {
      return {
        kode: "HALAMAN_TIDAK_TERBACA",
        pesan:
          "Halaman web tidak dapat dibaca (HALAMAN_TIDAK_TERBACA). Pastikan alamat memakai HTTPS yang dapat diakses publik, atau isi profil perusahaan secara manual di tabel bawah.",
      };
    }
    if (error.kode === "PROFIL_TIDAK_DITEMUKAN") {
      return {
        kode: "PROFIL_TIDAK_DITEMUKAN",
        pesan:
          "Profil perusahaan belum diisi pada ruang demo ini. Isi manual atau ambil draf dari URL HTTPS.",
      };
    }
    if (error.kode === "MODEL_GAGAL") {
      return {
        kode: "MODEL_GAGAL",
        pesan: "AI belum bisa menjawab saat ini. Coba lagi beberapa saat lagi.",
      };
    }
    if (error.kode === "KUOTA_HABIS") {
      return {
        kode: "KUOTA_HABIS",
        pesan: "Kuota proses AI untuk ruang demo ini sudah habis.",
      };
    }
    if (error.kode === "BRIEF_BELUM_DISETUJUI") {
      return {
        kode: "BRIEF_BELUM_DISETUJUI",
        pesan: "Brief campaign belum disetujui Owner.",
      };
    }
    if (error.status === 403) {
      return {
        kode: error.kode,
        pesan: error.message || "Peran aktif tidak memiliki izin untuk aksi ini.",
      };
    }
    return {
      kode: error.kode,
      pesan: error.message || "Permintaan ke server gagal.",
    };
  }

  if (error instanceof Error) {
    if (error.message.includes("Failed to fetch")) {
      return {
        kode: "KONEKSI_GAGAL",
        pesan:
          "Tidak dapat terhubung ke server backend. Pastikan aplikasi berjalan di http://localhost:3000 dan koneksi internet aktif.",
      };
    }
    return { kode: "GALAT", pesan: error.message };
  }

  return { kode: "GALAT", pesan: "Terjadi kesalahan yang tidak diketahui." };
}
