import type {
  AssetItem,
  AssetStatus,
  BriefContent,
  BriefResponse,
  BusinessWorkspace,
  ProductCatalogItem,
  ProfileMock,
  Role,
} from "./types.ts";

export interface DecisionQueueItem {
  id: string;
  peran: Role;
  prioritas: "tinggi" | "sedang";
  kategori: "profil" | "brief" | "aset" | "tautan" | "pelanggan" | "evaluasi";
  judul: string;
  alasan: string;
  statusLabel: string;
  statusTone: "plan" | "ai" | "alert" | "growth" | "warning" | "neutral";
  href: string;
  ctaLabel: string;
}

export type CampaignMapCardStatus =
  | "belum_dikerjakan"
  | "ditahan"
  | "menunggu_persetujuan"
  | "disetujui"
  | "dipakai"
  | "kedaluwarsa";

export interface CampaignMapCard {
  id: string;
  judul: string;
  pemilik: Role;
  pemilikLabel: string;
  status: CampaignMapCardStatus;
  statusLabel: string;
  statusTone: "plan" | "ai" | "alert" | "growth" | "warning" | "neutral";
  ringkasan: string;
  alasanDitahan?: string;
  hasilTeks?: string;
  href: string;
  ctaLabel: string;
}

export interface CampaignMapStage {
  tahap: "TOFU" | "MOFU" | "BOFU";
  judul: string;
  ukuranTarget: string;
  target: number | null;
  hasil: number | null;
  kartu: CampaignMapCard[];
}

export interface BriefChoicePrompt {
  field: keyof BriefContent;
  pertanyaan: string;
  pilihan: { label: string; pesan: string }[];
}

const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  kreatif: "Tim Kreatif",
  marketing: "Tim Marketing",
  sales: "Tim Sales",
  finance: "Tim Finance",
};

const ASSET_CARD_STATUS_MAP: Record<
  CampaignMapCardStatus,
  {
    label: string;
    tone: "plan" | "ai" | "alert" | "growth" | "warning" | "neutral";
  }
> = {
  belum_dikerjakan: { label: "Belum dikerjakan", tone: "neutral" },
  ditahan: { label: "Ditahan", tone: "alert" },
  menunggu_persetujuan: { label: "Menunggu persetujuan", tone: "warning" },
  disetujui: { label: "Disetujui", tone: "plan" },
  dipakai: { label: "Tayang atau terkirim", tone: "growth" },
  kedaluwarsa: { label: "Perlu dibuat ulang", tone: "warning" },
};

/**
 * Menentukan status satu kartu di Peta Campaign berdasarkan usulan 2026-12-30 Bagian 5:
 * Urutan prioritas: ditahan > lolos > disetujui > dipakai.
 * Status kedaluwarsa hanya tampil jika tidak ada aset lain.
 */
export function resolveMapCardStatus(assets: AssetItem[]): {
  status: CampaignMapCardStatus;
  label: string;
  tone: "plan" | "ai" | "alert" | "growth" | "warning" | "neutral";
  sourceAsset: AssetItem | null;
} {
  if (assets.length === 0) {
    return {
      status: "belum_dikerjakan",
      ...ASSET_CARD_STATUS_MAP.belum_dikerjakan,
      sourceAsset: null,
    };
  }

  const pickByStatus = (target: AssetStatus) =>
    assets.find((item) => item.status === target) ?? null;

  const ditahan = pickByStatus("ditahan");
  if (ditahan) {
    return {
      status: "ditahan",
      ...ASSET_CARD_STATUS_MAP.ditahan,
      sourceAsset: ditahan,
    };
  }

  const lolos = pickByStatus("lolos");
  if (lolos) {
    return {
      status: "menunggu_persetujuan",
      ...ASSET_CARD_STATUS_MAP.menunggu_persetujuan,
      sourceAsset: lolos,
    };
  }

  const disetujui = pickByStatus("disetujui");
  if (disetujui) {
    return {
      status: "disetujui",
      ...ASSET_CARD_STATUS_MAP.disetujui,
      sourceAsset: disetujui,
    };
  }

  const dipakai = pickByStatus("dipakai");
  if (dipakai) {
    return {
      status: "dipakai",
      ...ASSET_CARD_STATUS_MAP.dipakai,
      sourceAsset: dipakai,
    };
  }

  return {
    status: "kedaluwarsa",
    ...ASSET_CARD_STATUS_MAP.kedaluwarsa,
    sourceAsset: pickByStatus("kedaluwarsa"),
  };
}

/**
 * Antrean keputusan per peran (FR-22).
 * Tidak ada pengiriman otomatis atau persetujuan otomatis (NFR-01).
 */
export function buildDecisionQueue(
  business: BusinessWorkspace,
  activeRole: Role,
): DecisionQueueItem[] {
  const items: DecisionQueueItem[] = [];
  const activeBrief =
    business.briefs[business.activeBriefIndex] ?? business.briefs[0] ?? null;
  const approvedBrief =
    business.briefs.find((item) => item.status === "disetujui") ?? null;
  const submittedBrief =
    business.briefs.find((item) => item.status === "diajukan") ?? null;
  const activeCampaign =
    business.campaigns.find((c) => c.id === business.activeCampaignId) ??
    business.campaigns[0] ??
    null;

  if (activeRole === "owner") {
    if (business.profile.status !== "dikonfirmasi") {
      items.push({
        id: "dec_profil_confirm",
        peran: "owner",
        prioritas: "tinggi",
        kategori: "profil",
        judul: "Konfirmasi profil perusahaan",
        alasan:
          "Profil masih berstatus draf. AI tidak memakai konteks bisnis sampai Owner mengonfirmasi.",
        statusLabel: "Draf",
        statusTone: "warning",
        href: "/profil",
        ctaLabel: "Tinjau profil",
      });
    }

    if (submittedBrief) {
      items.push({
        id: `dec_brief_${submittedBrief.id}`,
        peran: "owner",
        prioritas: "tinggi",
        kategori: "brief",
        judul: `Putuskan brief ${submittedBrief.isi.nama_campaign ?? "campaign"} (v${submittedBrief.versi})`,
        alasan:
          "Tim Kreatif sudah mengajukan brief. Tim Marketing dan Sales menunggu persetujuan Owner.",
        statusLabel: "Menunggu keputusan",
        statusTone: "plan",
        href: "/persetujuan",
        ctaLabel: "Buka persetujuan",
      });
    } else if (
      activeBrief &&
      (activeBrief.status === "draf" || activeBrief.status === "perlu_revisi")
    ) {
      items.push({
        id: `dec_brief_status_${activeBrief.id}`,
        peran: "owner",
        prioritas: "sedang",
        kategori: "brief",
        judul: `Pantau draf brief ${activeBrief.isi.nama_campaign ?? "campaign"} (v${activeBrief.versi})`,
        alasan:
          activeBrief.hitungan.bagian_kosong.length > 0
            ? `Masih ada ${activeBrief.hitungan.bagian_kosong.length} kolom wajib kosong di Tim Kreatif.`
            : "Seluruh kolom wajib lengkap dan siap diajukan Tim Kreatif.",
        statusLabel: activeBrief.status === "perlu_revisi" ? "Perlu revisi" : "Draf",
        statusTone: activeBrief.status === "perlu_revisi" ? "warning" : "neutral",
        href: "/persetujuan",
        ctaLabel: "Lihat brief",
      });
    }

    if (business.evaluation.tahap.some((stage) => stage.status === "tidak_tercapai")) {
      items.push({
        id: "dec_eval_review",
        peran: "owner",
        prioritas: "sedang",
        kategori: "evaluasi",
        judul: "Tinjau tahap funnel yang belum mencapai target",
        alasan:
          "Evaluasi menemukan minimal satu tahap di bawah target. Gunakan hasilnya untuk brief berikutnya.",
        statusLabel: "Perlu ditinjau",
        statusTone: "alert",
        href: "/evaluasi",
        ctaLabel: "Buka evaluasi",
      });
    }
  }

  if (activeRole === "kreatif" && activeBrief) {
    if (activeBrief.status === "perlu_revisi") {
      items.push({
        id: `dec_rev_${activeBrief.id}`,
        peran: "kreatif",
        prioritas: "tinggi",
        kategori: "brief",
        judul: `Revisi brief ${activeBrief.isi.nama_campaign ?? "campaign"} (v${activeBrief.versi})`,
        alasan:
          activeBrief.catatan?.trim() ||
          "Owner meminta revisi sebelum brief dapat dipakai lintas tim.",
        statusLabel: "Perlu revisi",
        statusTone: "warning",
        href: "/brief",
        ctaLabel: "Perbaiki brief",
      });
    } else if (activeBrief.status === "draf") {
      const missingCount = activeBrief.hitungan.bagian_kosong.length;
      items.push({
        id: `dec_draft_${activeBrief.id}`,
        peran: "kreatif",
        prioritas: missingCount > 0 ? "tinggi" : "sedang",
        kategori: "brief",
        judul:
          missingCount > 0
            ? `Lengkapi ${missingCount} kolom brief v${activeBrief.versi}`
            : `Ajukan brief ${activeBrief.isi.nama_campaign ?? "campaign"} (v${activeBrief.versi})`,
        alasan:
          missingCount > 0
            ? "Brief belum bisa diajukan karena masih ada bagian wajib yang kosong."
            : "Semua kolom wajib lengkap dan diskon masih di bawah batas perusahaan.",
        statusLabel: missingCount > 0 ? "Belum lengkap" : "Siap diajukan",
        statusTone: missingCount > 0 ? "warning" : "growth",
        href: "/brief",
        ctaLabel: missingCount > 0 ? "Lengkapi brief" : "Ajukan brief",
      });
    }
  }

  if (activeRole === "marketing") {
    for (const asset of business.captionAssets) {
      if (asset.status === "ditahan") {
        const firstViolation = asset.pelanggaran[0];
        items.push({
          id: `dec_cap_hold_${asset.id}`,
          peran: "marketing",
          prioritas: "tinggi",
          kategori: "aset",
          judul: "Perbaiki caption yang ditahan",
          alasan: firstViolation
            ? `${firstViolation.aturan}: ${firstViolation.pesan}`
            : "Caption melanggar aturan brief aktif dan belum boleh disetujui.",
          statusLabel: "Ditahan",
          statusTone: "alert",
          href: "/caption",
          ctaLabel: "Perbaiki caption",
        });
      } else if (asset.status === "lolos") {
        items.push({
          id: `dec_cap_wait_${asset.id}`,
          peran: "marketing",
          prioritas: "sedang",
          kategori: "aset",
          judul: "Setujui caption yang lolos pemeriksaan",
          alasan:
            "Caption sudah sesuai aturan brief. Persetujuan manusia diperlukan sebelum diunggah.",
          statusLabel: "Menunggu persetujuan",
          statusTone: "warning",
          href: "/caption",
          ctaLabel: "Tinjau caption",
        });
      }
    }

    const campaignLinks = activeCampaign ? activeCampaign.links : business.links;
    if (approvedBrief && campaignLinks.length === 0) {
      items.push({
        id: "dec_mofu_link",
        peran: "marketing",
        prioritas: "sedang",
        kategori: "tautan",
        judul: "Buat tautan campaign MOFU",
        alasan:
          "Brief sudah disetujui, tetapi belum ada tautan pelacak klik WhatsApp pada campaign ini.",
        statusLabel: "Belum dibuat",
        statusTone: "neutral",
        href: "/evaluasi",
        ctaLabel: "Buat tautan",
      });
    }
  }

  if (activeRole === "sales") {
    for (const msg of business.salesMessages) {
      if (msg.status === "ditahan") {
        const firstViolation = msg.pelanggaran[0];
        items.push({
          id: `dec_msg_hold_${msg.id}`,
          peran: "sales",
          prioritas: "tinggi",
          kategori: "aset",
          judul: `Perbaiki pesan WhatsApp untuk ${msg.pelanggan ?? "pelanggan"}`,
          alasan: firstViolation
            ? `${firstViolation.aturan}: ${firstViolation.pesan}`
            : "Pesan melanggar batas diskon, kode promo, atau izin dihubungi.",
          statusLabel: "Ditahan",
          statusTone: "alert",
          href: "/penjualan",
          ctaLabel: "Perbaiki pesan",
        });
      } else if (msg.status === "lolos") {
        items.push({
          id: `dec_msg_wait_${msg.id}`,
          peran: "sales",
          prioritas: "sedang",
          kategori: "aset",
          judul: `Setujui & kirim manual pesan ke ${msg.pelanggan ?? "pelanggan"}`,
          alasan:
            "AI tidak membalas pelanggan otomatis. Periksa lalu kirim sendiri lewat WhatsApp.",
          statusLabel: "Menunggu persetujuan",
          statusTone: "warning",
          href: "/penjualan",
          ctaLabel: "Tinjau pesan",
        });
      }
    }

    const needHuman = business.customers.filter(
      (customer) => customer.segmen === "perlu_manusia",
    );
    if (needHuman.length > 0) {
      items.push({
        id: "dec_sales_manual",
        peran: "sales",
        prioritas: "tinggi",
        kategori: "pelanggan",
        judul: `Tangani manual ${needHuman.length} pelanggan berisiko komplain`,
        alasan:
          "Pelanggan ini tidak dibuatkan draf pesan promo otomatis agar ditangani langsung oleh Tim Sales.",
        statusLabel: "Perlu manual",
        statusTone: "alert",
        href: "/penjualan",
        ctaLabel: "Lihat pelanggan",
      });
    }
  }

  return items;
}

/**
 * Peta Campaign TOFU / MOFU / BOFU (FR-21).
 * Menggabungkan tugas, aset, tautan, dan capaian evaluasi tanpa status manual.
 */
export function buildCampaignMapStages(
  business: BusinessWorkspace,
): CampaignMapStage[] {
  const activeBrief =
    business.briefs.find((b) => b.status === "disetujui") ??
    business.briefs[business.activeBriefIndex] ??
    business.briefs[0] ??
    null;
  const activeCampaign =
    business.campaigns.find((c) => c.id === business.activeCampaignId) ??
    business.campaigns[0] ??
    null;

  const evalByStage = new Map(
    business.evaluation.tahap.map((item) => [item.tahap, item]),
  );
  const tofuEval = evalByStage.get("TOFU");
  const mofuEval = evalByStage.get("MOFU");
  const bofuEval = evalByStage.get("BOFU");

  const captionState = resolveMapCardStatus(business.captionAssets);
  const messageState = resolveMapCardStatus(business.salesMessages);

  const campaignLinks = activeCampaign ? activeCampaign.links : business.links;
  const totalClicks = campaignLinks.reduce(
    (sum, link) => sum + (link.kunjungan ?? 0),
    0,
  );

  const eligibleCustomers = business.customers.filter(
    (c) =>
      c.boleh_dihubungi &&
      (c.segmen === "waktunya_beli" || c.segmen === "lama_hilang"),
  );

  const tofuTasks = business.tasks.filter((t) => t.peran === "marketing");
  const bofuTasks = business.tasks.filter((t) => t.peran === "sales");

  const tofuCards: CampaignMapCard[] = [
    {
      id: "map_tofu_caption",
      judul: "Caption media sosial",
      pemilik: "marketing",
      pemilikLabel: ROLE_LABELS.marketing,
      status: captionState.status,
      statusLabel: captionState.label,
      statusTone: captionState.tone,
      ringkasan: `${business.captionAssets.length} draf caption mengacu ke brief v${activeBrief?.versi ?? 1}.`,
      alasanDitahan:
        captionState.status === "ditahan"
          ? captionState.sourceAsset?.pelanggaran[0]?.pesan
          : undefined,
      hasilTeks:
        tofuEval && tofuEval.hasil !== null
          ? `Reach tercatat: ${new Intl.NumberFormat("id-ID").format(tofuEval.hasil)}`
          : "Reach belum diimpor",
      href: "/caption",
      ctaLabel:
        captionState.status === "ditahan" ? "Perbaiki caption" : "Buka Studio",
    },
  ];

  for (const task of tofuTasks) {
    tofuCards.push({
      id: `map_task_${task.id}`,
      judul: task.judul,
      pemilik: task.peran,
      pemilikLabel: ROLE_LABELS[task.peran],
      status: task.selesai ? "dipakai" : "belum_dikerjakan",
      statusLabel: task.selesai ? "Tayang atau terkirim" : "Belum dikerjakan",
      statusTone: task.selesai ? "growth" : "neutral",
      ringkasan: task.selesai
        ? "Tugas Marketing sudah ditandai selesai."
        : "Tugas otomatis dari brief aktif.",
      href: "/tugas",
      ctaLabel: "Buka tugas",
    });
  }

  const mofuCards: CampaignMapCard[] = [
    {
      id: "map_mofu_links",
      judul: "Tautan campaign ke WhatsApp",
      pemilik: "marketing",
      pemilikLabel: ROLE_LABELS.marketing,
      status: campaignLinks.length > 0 ? "dipakai" : "belum_dikerjakan",
      statusLabel: campaignLinks.length > 0 ? "Tayang atau terkirim" : "Belum dikerjakan",
      statusTone: campaignLinks.length > 0 ? "growth" : "neutral",
      ringkasan:
        campaignLinks.length > 0
          ? `${campaignLinks.length} tautan aktif mencatat kunjungan sebelum membuka WhatsApp.`
          : "Belum ada tautan pelacak untuk campaign ini.",
      hasilTeks: `${new Intl.NumberFormat("id-ID").format(totalClicks)} kunjungan tercatat`,
      href: "/evaluasi",
      ctaLabel: campaignLinks.length > 0 ? "Kelola tautan" : "Buat tautan",
    },
  ];

  const bofuCards: CampaignMapCard[] = [
    {
      id: "map_bofu_wa",
      judul: "Pesan penawaran WhatsApp",
      pemilik: "sales",
      pemilikLabel: ROLE_LABELS.sales,
      status: messageState.status,
      statusLabel: messageState.label,
      statusTone: messageState.tone,
      ringkasan: `${eligibleCustomers.length} pelanggan layak dihubungi (izin opt-in aktif). Pengiriman tetap manual oleh Sales.`,
      alasanDitahan:
        messageState.status === "ditahan"
          ? messageState.sourceAsset?.pelanggaran[0]?.pesan
          : undefined,
      hasilTeks:
        bofuEval && bofuEval.hasil !== null
          ? `Pesanan tercatat: ${new Intl.NumberFormat("id-ID").format(bofuEval.hasil)}`
          : "CSV order belum diimpor",
      href: "/penjualan",
      ctaLabel:
        messageState.status === "ditahan" ? "Perbaiki pesan" : "Buka Pelanggan",
    },
  ];

  for (const task of bofuTasks) {
    bofuCards.push({
      id: `map_task_${task.id}`,
      judul: task.judul,
      pemilik: task.peran,
      pemilikLabel: ROLE_LABELS[task.peran],
      status: task.selesai ? "dipakai" : "belum_dikerjakan",
      statusLabel: task.selesai ? "Tayang atau terkirim" : "Belum dikerjakan",
      statusTone: task.selesai ? "growth" : "neutral",
      ringkasan: task.selesai
        ? "Tugas Sales sudah ditandai selesai."
        : "Tugas otomatis dari brief aktif.",
      href: "/tugas",
      ctaLabel: "Buka tugas",
    });
  }

  return [
    {
      tahap: "TOFU",
      judul: "Jangkauan konten",
      ukuranTarget: "Reach",
      target: activeBrief?.isi.target_reach ?? tofuEval?.target ?? null,
      hasil: tofuEval?.hasil ?? null,
      kartu: tofuCards,
    },
    {
      tahap: "MOFU",
      judul: "Minat & klik WhatsApp",
      ukuranTarget: "Klik WA",
      target: activeBrief?.isi.target_klik_wa ?? mofuEval?.target ?? null,
      hasil: mofuEval?.hasil ?? totalClicks,
      kartu: mofuCards,
    },
    {
      tahap: "BOFU",
      judul: "Penjualan & beli ulang",
      ukuranTarget: "Pesanan",
      target: activeBrief?.isi.target_order ?? bofuEval?.target ?? null,
      hasil: bofuEval?.hasil ?? null,
      kartu: bofuCards,
    },
  ];
}

/**
 * Pertanyaan berpilihan (FR-23) untuk melengkapi bagian kosong brief satu per satu.
 * Menghormati batas diskon perusahaan (T-03). Pengguna tetap dapat mengetik jawaban bebas.
 */
export function buildBriefChoicePrompt(
  brief: BriefResponse,
  profile: ProfileMock,
  products: ProductCatalogItem[],
): BriefChoicePrompt | null {
  const missing = brief.hitungan.bagian_kosong;
  if (missing.length === 0) return null;

  const first = missing[0] as keyof BriefContent;
  const companyCap = brief.hitungan.batas_diskon_persen;
  const pembeliProfil =
    profile.bagian.find((item) => item.kunci === "pembeli_utama")?.nilai ?? "";

  switch (first) {
    case "produk": {
      const choices = products.slice(0, 4).map((prod) => ({
        label: prod.nama,
        pesan: `Produknya ${prod.nama}`,
      }));
      if (choices.length >= 2) {
        return {
          field: "produk",
          pertanyaan: "Produk mana yang ingin dipromosikan di campaign ini?",
          pilihan: choices,
        };
      }
      return {
        field: "produk",
        pertanyaan: "Produk mana yang menjadi fokus campaign ini?",
        pilihan: [
          {
            label: products[0]?.nama ?? "Produk utama",
            pesan: `Produknya ${products[0]?.nama ?? "produk utama"}`,
          },
          { label: "Produk bundling", pesan: "Produknya paket bundling" },
        ],
      };
    }

    case "tujuan":
      return {
        field: "tujuan",
        pertanyaan: "Apa tujuan utama campaign ini?",
        pilihan: [
          { label: "Repeat order", pesan: "Tujuannya meningkatkan repeat order pelanggan lama" },
          { label: "Akuisisi pembeli baru", pesan: "Tujuannya menambah pembeli baru dari media sosial" },
          { label: "Promo musiman", pesan: "Tujuannya mendorong penjualan promo musiman" },
        ],
      };

    case "audiens":
      return {
        field: "audiens",
        pertanyaan: "Siapa audiens utama yang ingin dijangkau?",
        pilihan: [
          ...(pembeliProfil && !pembeliProfil.startsWith("Belum diisi")
            ? [
                {
                  label: "Sesuai pembeli utama profil",
                  pesan: `Audiensnya ${pembeliProfil}`,
                },
              ]
            : []),
          {
            label: "Pelanggan lama",
            pesan: "Audiensnya pelanggan lama yang waktunya beli ulang",
          },
          {
            label: "Perempuan 20-30 tahun",
            pesan: "Audiensnya perempuan 20-30 tahun pengguna media sosial aktif",
          },
        ].slice(0, 3),
      };

    case "diskon_persen": {
      const opts = [0, Math.max(0, Math.min(companyCap, 5)), Math.max(0, Math.min(companyCap, 10)), companyCap];
      const unique = [...new Set(opts)].sort((a, b) => a - b).slice(0, 4);
      return {
        field: "diskon_persen",
        pertanyaan: `Berapa diskon campaign yang dipakai? (Batas perusahaan ${companyCap}%)`,
        pilihan: unique.map((pct) => ({
          label: pct === 0 ? "Tanpa diskon (0%)" : `Diskon ${pct}%`,
          pesan: `Diskon campaign ${pct}%`,
        })),
      };
    }

    case "diskon_sales_maks_persen": {
      const campDisc = brief.isi.diskon_persen ?? 0;
      const mid = Math.min(companyCap, Math.max(campDisc, Math.round((campDisc + companyCap) / 2)));
      const unique = [...new Set([campDisc, mid, companyCap])].sort((a, b) => a - b);
      return {
        field: "diskon_sales_maks_persen",
        pertanyaan: `Berapa total diskon maksimal yang boleh diberikan Sales? (Maks perusahaan ${companyCap}%)`,
        pilihan: unique.map((pct) => ({
          label: `Maks Sales ${pct}%`,
          pesan: `Maksimal diskon Sales ${pct}%`,
        })),
      };
    }

    case "anggaran_rupiah":
      return {
        field: "anggaran_rupiah",
        pertanyaan: "Berapa anggaran yang dialokasikan untuk campaign ini?",
        pilihan: [
          { label: "Rp1.000.000", pesan: "Anggaran 1 juta" },
          { label: "Rp2.500.000", pesan: "Anggaran 2.5 juta" },
          { label: "Rp5.000.000", pesan: "Anggaran 5 juta" },
        ],
      };

    case "channel":
      return {
        field: "channel",
        pertanyaan: "Kanal mana yang dipakai untuk menjalankan campaign?",
        pilihan: [
          { label: "Instagram & WhatsApp", pesan: "Kanal Instagram dan WhatsApp" },
          { label: "TikTok & WhatsApp", pesan: "Kanal TikTok dan WhatsApp" },
          { label: "Instagram, TikTok & WA", pesan: "Kanal Instagram, TikTok, dan WhatsApp" },
        ],
      };

    case "kode_promo":
      return {
        field: "kode_promo",
        pertanyaan: "Kode promo apa yang ingin dipakai untuk melacak order?",
        pilihan: [
          { label: "GLOW10", pesan: "Kode promo GLOW10" },
          { label: "HEMAT15", pesan: "Kode promo HEMAT15" },
          { label: "REPEAT10", pesan: "Kode promo REPEAT10" },
        ],
      };

    case "tanggal_mulai":
    case "tanggal_selesai":
      return {
        field: first,
        pertanyaan: "Periode campaign berjalan kapan?",
        pilihan: [
          { label: "18 - 25 Jan 2027", pesan: "Periode 2027-01-18 sampai 2027-01-25" },
          { label: "1 - 14 Feb 2027", pesan: "Periode 2027-02-01 sampai 2027-02-14" },
          { label: "15 - 28 Feb 2027", pesan: "Periode 2027-02-15 sampai 2027-02-28" },
        ],
      };

    case "target_reach":
      return {
        field: "target_reach",
        pertanyaan: "Berapa target jangkauan (TOFU) campaign ini?",
        pilihan: [
          { label: "10.000 reach", pesan: "Target reach 10000" },
          { label: "20.000 reach", pesan: "Target reach 20000" },
          { label: "50.000 reach", pesan: "Target reach 50000" },
        ],
      };

    case "target_klik_wa":
      return {
        field: "target_klik_wa",
        pertanyaan: "Berapa target klik tautan WhatsApp (MOFU)?",
        pilihan: [
          { label: "150 klik WA", pesan: "Target klik WA 150" },
          { label: "300 klik WA", pesan: "Target klik WA 300" },
          { label: "500 klik WA", pesan: "Target klik WA 500" },
        ],
      };

    case "target_order":
      return {
        field: "target_order",
        pertanyaan: "Berapa target jumlah pesanan (BOFU)?",
        pilihan: [
          { label: "30 pesanan", pesan: "Target order 30" },
          { label: "60 pesanan", pesan: "Target order 60" },
          { label: "100 pesanan", pesan: "Target order 100" },
        ],
      };

    case "nama_campaign":
    default:
      return {
        field: "nama_campaign",
        pertanyaan: "Apa nama campaign yang ingin dipakai?",
        pilihan: [
          {
            label: "Promo Gajian Januari",
            pesan: "Nama campaign Promo Gajian Januari",
          },
          {
            label: "Repeat Order Q1",
            pesan: "Nama campaign Repeat Order Q1",
          },
        ],
      };
  }
}
