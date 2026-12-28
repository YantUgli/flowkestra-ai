import type {
  ChannelIntegrationItem,
  RagDocumentCategory,
  RagDocumentItem,
  RagSettings,
} from "./types.ts";

export interface OnboardingSuggestion {
  produkUtama: string;
  pembeliUtama: string;
  batasDiskonPersen: string;
  gayaBahasa: string;
  manfaatBolehDiklaim: string;
  kataTerlarang: string;
  alasanAi: string;
}

export interface FeatureTourStep {
  id: string;
  tahapNomor: number;
  judul: string;
  subjudul: string;
  route: string;
  targetId: string;
  ringkasan: string;
  aksiDicoba: string;
}

export const FEATURE_TOUR_STEPS: FeatureTourStep[] = [
  {
    id: "tour-dashboard",
    tahapNomor: 1,
    judul: "Dashboard Performa & Data",
    subjudul: "Pantau ringkasan harian hingga tahunan",
    route: "/",
    targetId: "nav-/",
    ringkasan:
      "Ganti rentang 1 Hari, 7 Hari, 30 Hari, atau 1 Tahun untuk membaca funnel TOFU, MOFU, BOFU, dan omzet bisnis yang sedang aktif.",
    aksiDicoba: "Coba ubah filter periode data atau klik Bangun pakai AI di kanan atas.",
  },
  {
    id: "tour-strategi",
    tahapNomor: 2,
    judul: "Strategi 4 Tahap & Kanvas Notion",
    subjudul: "Audit, Focus, Execute, dan Measure",
    route: "/strategi",
    targetId: "nav-/strategi",
    ringkasan:
      "Susun SWOT, STP, dan checklist campaign dalam blok Markdown ala Notion. Setiap blok bisa disunting manual di Edit .md atau langsung diperbarui oleh Asisten AI.",
    aksiDicoba: "Klik salah satu checklist di kanvas atau ketik arahan strategi ke AI.",
  },
  {
    id: "tour-profil",
    tahapNomor: 3,
    judul: "Profil & Memori Bisnis",
    subjudul: "Sumber kebenaran agar AI tidak mengarang",
    route: "/profil",
    targetId: "nav-/profil",
    ringkasan:
      "Seluruh klaim manfaat, batas diskon perusahaan, dan kata terlarang disimpan di sini. AI wajib membaca profil yang sudah dikonfirmasi Owner.",
    aksiDicoba: "Periksa status konfirmasi profil dan lengkapi bagian yang masih kosong.",
  },
  {
    id: "tour-brief",
    tahapNomor: 4,
    judul: "Brief Kreatif & Persetujuan Manual",
    subjudul: "Kontrol penuh ada di tangan tim & Owner",
    route: "/brief",
    targetId: "nav-/brief",
    ringkasan:
      "Buat draf brief campaign, cek kelayakan anggaran, lalu ajukan ke Owner. AI bisa menyusun draf, namun tidak pernah menyetujui atau mengirim promo otomatis.",
    aksiDicoba: "Klik Lengkapi anggaran atau kunjungi menu Persetujuan di sidebar.",
  },
  {
    id: "tour-subagent",
    tahapNomor: 5,
    judul: "Sub-Agent Kustom & Meeting Tim",
    subjudul: "Latih asisten spesialis tiap divisi",
    route: "/subagent",
    targetId: "nav-/subagent",
    ringkasan:
      "Buat Sub-Agent khusus (misal Desainer atau Copywriter) dengan aturan main sendiri, lalu aktifkan langsung di panel chat AI.",
    aksiDicoba: "Pilih atau buat Sub-Agent baru dan hubungkan ke alur kerja tim.",
  },
  {
    id: "tour-copilot",
    tahapNomor: 6,
    judul: "Asisten AI Multimodal Berdampingan",
    subjudul: "Selalu sadar konteks halaman tanpa menutup tengah",
    route: "/strategi",
    targetId: "topbar-ai-toggle",
    ringkasan:
      "Panel Asisten AI terbuka berdampingan dengan kanvas kerja. Kirim perintah teks, tempel gambar referensi, atau rekam instruksi suara.",
    aksiDicoba: "Tekan Ctrl+I untuk buka-tutup cepat atau tulis instruksi langsung di panel kanan.",
  },
  {
    id: "tour-pengaturan",
    tahapNomor: 7,
    judul: "Pengaturan RAG & Koneksi Iklan",
    subjudul: "Basis pengetahuan AI serta Google Ads & Meta Ads",
    route: "/pengaturan",
    targetId: "nav-/pengaturan",
    ringkasan:
      "Atur sumber dokumen RAG untuk memori mendalam AI, lalu sambungkan akun Google Ads, Meta Ads, GA4, atau webhook kustom sesuai kebutuhan bisnis.",
    aksiDicoba: "Tambahkan dokumen RAG atau uji koneksi akun iklan pertama Anda di sini.",
  },
];

export function createDefaultRagSettings(): RagSettings {
  return {
    aktif: true,
    modeRetrieval: "hibrida",
    ukuranChunkToken: 500,
    overlapToken: 80,
    topK: 4,
    ambangKemiripan: 0.72,
    sertakanSitasi: true,
    prioritaskanStrategiTerbaru: true,
  };
}

export function estimateChunkCount(
  text: string,
  chunkSizeToken: number,
  overlapToken: number,
): number {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  if (words === 0) return 1;
  const approxTokens = Math.ceil(words * 1.35);
  const stride = Math.max(80, chunkSizeToken - Math.min(overlapToken, chunkSizeToken - 50));
  return Math.max(1, Math.ceil(approxTokens / stride));
}

export function buildDefaultRagDocuments(
  businessName: string,
  productSummary: string,
  capPercent: number,
  extraUrl?: string,
): RagDocumentItem[] {
  const safeName = businessName.trim() || "Perusahaan";
  const productText = productSummary.trim() || "Produk utama perusahaan";
  const doc1Content = `Katalog resmi ${safeName}. Fokus penawaran saat ini adalah ${productText}. Batas maksimum diskon promo adalah ${capPercent}% dan harus menyertakan syarat promo yang jelas.`;
  const doc2Content = `Panduan komunikasi ${safeName}: jawab pertanyaan pelanggan dengan ramah, jelaskan manfaat produk secara jujur tanpa klaim berlebihan, dan arahkan transaksi ke kanal resmi yang disetujui.`;
  const docs: RagDocumentItem[] = [
    {
      id: "rag_doc_1",
      judul: `Katalog & Aturan Promo ${safeName}.md`,
      kategori: "produk",
      ringkasan: `Harga normal, batas diskon ${capPercent}%, dan spesifikasi produk inti.`,
      konten: doc1Content,
      jumlahChunk: estimateChunkCount(doc1Content, 500, 80),
      aktif: true,
      terakhirDiindeks: "Terindeks otomatis",
    },
    {
      id: "rag_doc_2",
      judul: `SOP Brand Voice & Larangan Klaim ${safeName}.txt`,
      kategori: "sop",
      ringkasan: "Nada bicara brand serta daftar kata yang dilarang tayang pada iklan.",
      konten: doc2Content,
      jumlahChunk: estimateChunkCount(doc2Content, 500, 80),
      aktif: true,
      terakhirDiindeks: "Terindeks otomatis",
    },
  ];
  if (extraUrl && extraUrl.trim()) {
    const urlText = `Ringkasan halaman web resmi ${extraUrl.trim()} untuk konteks penawaran ${safeName}.`;
    docs.push({
      id: "rag_doc_3",
      judul: `Crawl Web (${extraUrl.trim()})`,
      kategori: "url",
      ringkasan: "Salinan teks penawaran dan FAQ dari landing page resmi.",
      konten: urlText,
      jumlahChunk: estimateChunkCount(urlText, 500, 80),
      aktif: true,
      terakhirDiindeks: "Terindeks otomatis",
    });
  }
  return docs;
}

export interface RagSearchHit {
  docId: string;
  judul: string;
  kategori: RagDocumentCategory;
  skor: number;
  cuplikan: string;
  jumlahChunk: number;
}

export function searchRagSnippets(
  query: string,
  docs: RagDocumentItem[],
  settings: RagSettings,
): RagSearchHit[] {
  if (!settings.aktif) return [];
  const cleanQuery = query.trim().toLowerCase();
  const activeDocs = docs.filter((doc) => doc.aktif);
  if (activeDocs.length === 0) return [];

  const terms = cleanQuery
    .split(/[^a-z0-9]+/i)
    .filter((t) => t.length >= 2);

  const scored: RagSearchHit[] = activeDocs.map((doc) => {
    const haystack = `${doc.judul} ${doc.ringkasan} ${doc.konten}`.toLowerCase();
    const matched = terms.filter((term) => haystack.includes(term));
    const ratio = terms.length > 0 ? matched.length / terms.length : 0.4;
    const modeBoost = settings.modeRetrieval === "hibrida" ? 0.14 : 0.08;
    const score = Number(Math.min(0.98, Math.max(0.45, 0.55 + ratio * 0.32 + modeBoost)).toFixed(2));
    return {
      docId: doc.id,
      judul: doc.judul,
      kategori: doc.kategori,
      skor: score,
      cuplikan: doc.konten.slice(0, 140),
      jumlahChunk: doc.jumlahChunk,
    };
  });

  const minScore = terms.length > 0 ? settings.ambangKemiripan * 0.82 : 0.5;
  return scored
    .filter((hit) => hit.skor >= minScore)
    .sort((a, b) => b.skor - a.skor)
    .slice(0, Math.max(1, settings.topK));
}

export function buildDefaultIntegrations(
  businessName: string,
  prefillAds = false,
): ChannelIntegrationItem[] {
  const safeSlug = businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "brand";
  return [
    {
      id: "int_google_ads",
      kode: "google_ads",
      nama: "Google Ads",
      kategori: "Iklan Berbayar",
      deskripsi:
        "Tarik biaya iklan harian, performa keyword penelusuran, dan konversi YouTube/Shopping ke Dashboard & Evaluasi.",
      status: prefillAds ? "terhubung" : "belum_terhubung",
      accountIdLabel: "Customer ID Google Ads (contoh: 412-890-3310)",
      accountIdValue: prefillAds ? "412-890-3310" : "",
      sinkronJadwal: "1j",
      izinData: ["Biaya & klik harian", "Performa kata kunci", "Status kampanye (baca saja)"],
      terakhirSinkron: prefillAds ? "Hari ini, 09:30 WIB" : null,
      dilarangKirimOtomatis: true,
    },
    {
      id: "int_meta_ads",
      kode: "meta_ads",
      nama: "Meta Ads Manager",
      kategori: "Iklan Berbayar",
      deskripsi:
        "Hubungkan Instagram & Facebook Ads untuk membaca CPA, ROAS kreatif, dan lead form langsung ke CRM Penjualan.",
      status: prefillAds ? "terhubung" : "belum_terhubung",
      accountIdLabel: "Ad Account ID Meta (contoh: act_902184712)",
      accountIdValue: prefillAds ? "act_902184712" : "",
      sinkronJadwal: "15m",
      izinData: ["Spend & ROAS set iklan", "Data Lead Form CRM", "Metrik kreatif (CTR/CPM)"],
      terakhirSinkron: prefillAds ? "Hari ini, 09:45 WIB" : null,
      dilarangKirimOtomatis: true,
    },
    {
      id: "int_tiktok_ads",
      kode: "tiktok_ads",
      nama: "TikTok Ads Manager",
      kategori: "Iklan Berbayar",
      deskripsi:
        "Pantau tayangan video Spark Ads, biaya per klik, dan performa keranjang konversi dalam satu ringkasan.",
      status: "belum_terhubung",
      accountIdLabel: "Advertiser ID TikTok",
      accountIdValue: "",
      sinkronJadwal: "1j",
      izinData: ["Impresi video & CTR", "Biaya per hasil", "Audiens kampanye"],
      terakhirSinkron: null,
      dilarangKirimOtomatis: true,
    },
    {
      id: "int_ga4",
      kode: "ga4",
      nama: "Google Analytics 4",
      kategori: "Analitik",
      deskripsi:
        "Sinkronkan trafik situs web, event checkout, dan atribusi UTM tautan promosi antar kanal.",
      status: "belum_terhubung",
      accountIdLabel: "Property ID GA4 (contoh: 384910221)",
      accountIdValue: "",
      endpointUrl: `https://${safeSlug}.example`,
      sinkronJadwal: "harian",
      izinData: ["Sesi & sumber trafik", "Konversi funnel web"],
      terakhirSinkron: null,
    },
    {
      id: "int_whatsapp",
      kode: "whatsapp",
      nama: "WhatsApp Business Cloud",
      kategori: "Pesan & CRM",
      deskripsi:
        "Sinkronkan balasan pelanggan masuk untuk ringkasan CRM. AI hanya menyiapkan draf dan tetap dilarang mengirim otomatis (NFR-01).",
      status: "belum_terhubung",
      accountIdLabel: "Phone Number ID WhatsApp",
      accountIdValue: "",
      sinkronJadwal: "15m",
      izinData: ["Baca pesan masuk", "Log klik tautan CTA", "Kirim otomatis terkunci"],
      terakhirSinkron: null,
      dilarangKirimOtomatis: true,
    },
  ];
}

export function inferOnboardingSuggestion(
  companyName: string,
  industri = "",
  urlHalaman = "",
): OnboardingSuggestion {
  const probe = `${companyName} ${industri} ${urlHalaman}`.toLowerCase();

  if (/(kopi|coffee|teh|minum|cafe|kafe|kuliner|makan|f&b|roti|bakery)/.test(probe)) {
    return {
      produkUtama: `Paket Unggulan ${companyName.trim() || "Kuliner"} 1 Liter / Box`,
      pembeliUtama: "Pekerja urban usia 22-35 tahun dan penikmat kopi/kuliner harian",
      batasDiskonPersen: "20",
      gayaBahasa: "Hangat, bersahabat, ringkas, menggugah selera",
      manfaatBolehDiklaim:
        "Bahan baku pilihan diseduh atau diproduksi segar setiap hari tanpa pemanis buatan",
      kataTerlarang: "menyembuhkan penyakit, bebas kalori 100%, stok paling murah se-Indonesia",
      alasanAi: `AI mendeteksi profil F&B / kuliner untuk ${companyName.trim() || "bisnis ini"} dan menyusun audiens serta batasan klaim keamanan pangan.`,
    };
  }

  if (/(skin|glow|beauty|kosmetik|serum|salon|klinik|sehat|herbal)/.test(probe)) {
    return {
      produkUtama: `Paket Perawatan Utama ${companyName.trim() || "Skincare"}`,
      pembeliUtama: "Perempuan 20-34 tahun dengan fokus perawatan rutin dan kulit sehat",
      batasDiskonPersen: "15",
      gayaBahasa: "Informatif, empatik, jujur, tidak berlebihan",
      manfaatBolehDiklaim:
        "Membantu merawat kelembapan, tekstur, dan tampilan cerah alami bila dipakai rutin",
      kataTerlarang: "pasti sembuh, putih instan 1 hari, permanen seketika, tanpa efek sama sekali",
      alasanAi: `AI mengenali kategori kecantikan/perawatan untuk ${companyName.trim() || "bisnis ini"} beserta larangan klaim medis berlebih.`,
    };
  }

  if (/(baju|fashion|batik|hijab|sepatu|tas|apparel|tekstil|busana)/.test(probe)) {
    return {
      produkUtama: `Koleksi Signature ${companyName.trim() || "Fashion"}`,
      pembeliUtama: "Dewasa muda 21-38 tahun pencari busana nyaman untuk kerja & acara",
      batasDiskonPersen: "25",
      gayaBahasa: "Rapi, percaya diri, menonjolkan detail bahan dan potongan",
      manfaatBolehDiklaim:
        "Jahitan rapi, bahan adem menyerap keringat, dan garansi tukar ukuran sesuai syarat",
      kataTerlarang: "anti kusut selamanya, merek mewah nomor 1 dunia",
      alasanAi: `AI menyesuaikan memori industri fashion/ritel untuk ${companyName.trim() || "bisnis ini"}.`,
    };
  }

  if (/(saas|software|app|tech|digital|agency|jasa|konsultan|b2b|edukasi|kursus)/.test(probe)) {
    return {
      produkUtama: `Paket Langganan / Layanan ${companyName.trim() || "Digital"}`,
      pembeliUtama: "Pemilik bisnis, manajer operasional, dan tim pengambil keputusan B2B",
      batasDiskonPersen: "15",
      gayaBahasa: "Jelas, berbasis data, profesional, fokus efisiensi waktu & biaya",
      manfaatBolehDiklaim:
        "Alur kerja terstruktur, laporan terukur, dan dukungan onboarding tim yang jelas",
      kataTerlarang: "dijamin omzet naik 10x, 100% bebas error selamanya",
      alasanAi: `AI mengenali fokus jasa/digital B2B untuk ${companyName.trim() || "bisnis ini"}.`,
    };
  }

  return {
    produkUtama: `Produk / Layanan Andalan ${companyName.trim() || "Perusahaan"}`,
    pembeliUtama: "Pelanggan aktif lokal dan pembeli online berulang",
    batasDiskonPersen: "15",
    gayaBahasa: "Lugas, sopan, konsisten, dan mudah dipahami",
    manfaatBolehDiklaim:
      "Kualitas terjaga dengan informasi harga, promo, dan layanan purna jual yang transparan",
    kataTerlarang: "pasti manjur, termurah di dunia, garansi hasil instan",
    alasanAi: `AI menyiapkan templat awal memori bisnis untuk ${companyName.trim() || "perusahaan baru"} agar siap disunting.`,
  };
}
