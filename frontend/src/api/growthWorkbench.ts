import type {
  AutomationRulesState,
  BusinessModel,
  LandingPageDraft,
  LandingTemplateType,
  LeadWidgetConfig,
  WaGatewayConfig,
  WaGatewayEngine,
  WaInboxThread,
} from "./types.ts";

export interface WaGatewayEngineMeta {
  kode: WaGatewayEngine;
  nama: string;
  repo: string;
  endpointKirim: string;
  perintahDocker: string;
  ringkasan: string;
}

export const WA_GATEWAY_ENGINES: Record<WaGatewayEngine, WaGatewayEngineMeta> = {
  waha: {
    kode: "waha",
    nama: "WAHA (WhatsApp HTTP API)",
    repo: "devlikeapro/waha",
    endpointKirim: "POST /api/sendText",
    perintahDocker:
      "docker run -d -p 3008:3000 --name waha -v ./sessions:/app/sessions devlikeapro/waha",
    ringkasan: "REST wrapper ringan di atas Baileys dengan dokumentasi Swagger dan sesi QR.",
  },
  evolution_api: {
    kode: "evolution_api",
    nama: "Evolution API",
    repo: "EvolutionAPI/evolution-api",
    endpointKirim: "POST /message/sendText/{instance}",
    perintahDocker:
      "docker run -d -p 8080:8080 --name evolution-api atendai/evolution-api:latest",
    ringkasan: "Multi-session lengkap dengan integrasi webhook, Chatwoot, dan antrean pesan.",
  },
  baileys: {
    kode: "baileys",
    nama: "Baileys (WebSocket Node)",
    repo: "WhiskeySockets/Baileys",
    endpointKirim: "sock.sendMessage(jid, { text })",
    perintahDocker: "npm install @whiskeysockets/baileys",
    ringkasan: "Library TypeScript langsung ke protokol WhatsApp Web multi-perangkat.",
  },
};

function escapeHtml(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "promo"
  );
}

function scrubForbiddenTerms(text: string, forbiddenCsv: string): string {
  const terms = forbiddenCsv
    .split(/[,;\n]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !/belum diisi/i.test(t));
  let result = text;
  for (const term of terms) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(escaped, "gi"), "").replace(/\s{2,}/g, " ").trim();
  }
  return result;
}

export function generateAiLandingDraft(input: {
  modelBisnis: BusinessModel;
  companyName: string;
  mainProduct: string;
  unitPrice: number;
  discountPct: number;
  promoCode: string;
  audience: string;
  benefits: string;
  forbiddenTerms: string;
  template?: LandingTemplateType;
}): LandingPageDraft {
  const template: LandingTemplateType =
    input.template ??
    (input.modelBisnis === "b2b"
      ? "b2b_solusi"
      : input.modelBisnis === "umkm"
        ? "umkm_katalog"
        : "b2c_promo");

  const promoPrice = Math.round(
    Math.max(0, input.unitPrice) * (1 - Math.max(0, Math.min(100, input.discountPct)) / 100),
  );
  const rp = (val: number) => `Rp${new Intl.NumberFormat("id-ID").format(val)}`;

  const cleanBenefit = scrubForbiddenTerms(
    input.benefits && !/belum diisi/i.test(input.benefits)
      ? input.benefits
      : "Kualitas terjaga, pemesanan mudah lewat WhatsApp, dan transparansi harga",
    input.forbiddenTerms,
  );
  const splitBenefits = cleanBenefit
    .split(/[,;.\n]+/)
    .map((item) => item.replace(/^\s*dan\s+/i, "").trim())
    .filter((item) => item.length >= 4)
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1))
    .slice(0, 3);

  while (splitBenefits.length < 3) {
    if (template === "b2b_solusi") {
      splitBenefits.push(
        splitBenefits.length === 1
          ? "Dukungan termin Net-30 dan faktur pajak PPN 11%"
          : "Jadwal pengiriman terjadwal dengan PIC khusus",
      );
    } else if (template === "umkm_katalog") {
      splitBenefits.push(
        splitBenefits.length === 1
          ? "Balasan cepat lewat WhatsApp tanpa antre"
          : "Tersedia paket bundling hemat untuk pelanggan rutin",
      );
    } else {
      splitBenefits.push(
        splitBenefits.length === 1
          ? `Harga promo ${rp(promoPrice)} (diskon ${input.discountPct}% pakai ${input.promoCode})`
          : "Pengemasan rapi dan siap kirim setiap hari kerja",
      );
    }
  }

  const headlineA =
    template === "b2b_solusi"
      ? `Pasokan ${input.mainProduct} Stabil untuk Operasional Bisnis Anda`
      : template === "umkm_katalog"
        ? `Pesan ${input.mainProduct} Praktis Langsung dari ${input.companyName}`
        : `${input.mainProduct} Pilihan ${input.audience || "Harian"}: Hemat ${input.discountPct}%`;

  const headlineB =
    template === "b2b_solusi"
      ? `Kontrak Supply ${input.companyName} dengan Termin Net-30 & Diskon ${input.discountPct}%`
      : template === "umkm_katalog"
        ? `Stok ${input.mainProduct} Lebih Hemat Pakai Kode ${input.promoCode}`
        : `Dapatkan ${input.mainProduct} di Harga ${rp(promoPrice)} Hari Ini`;

  const subheadline = scrubForbiddenTerms(
    template === "b2b_solusi"
      ? `Dirancang untuk ${input.audience || "tim pengadaan perusahaan"}. Dapatkan penawaran resmi lengkap dengan kode ${input.promoCode} (${input.discountPct}%).`
      : `Solusi ringkas dari ${input.companyName} untuk ${input.audience || "pelanggan setia"}. Harga promo ${rp(promoPrice)} dengan kode ${input.promoCode}.`,
    input.forbiddenTerms,
  );

  return {
    judulHalaman: `Promo ${input.mainProduct} - ${input.companyName}`,
    slug: sanitizeSlug(`${input.companyName}-${input.promoCode}`),
    template,
    status: "draf",
    variasiAktif: "A",
    headlineA,
    headlineB,
    subheadline,
    badgePromo: `Diskon ${input.discountPct}% · Kode ${input.promoCode}`,
    manfaat: splitBenefits,
    ctaLabel:
      template === "b2b_solusi"
        ? "Minta Penawaran Net-30"
        : template === "umkm_katalog"
          ? "Pesan via WhatsApp"
          : `Ambil Promo ${input.promoCode}`,
    testimoni:
      template === "b2b_solusi"
        ? "Pengiriman tepat waktu dan dokumen invoice sangat rapi untuk tim keuangan kami. - Contoh Klien"
        : "Respon admin cepat, produk sesuai deskripsi, dan pemesanan ulang sangat praktis. - Contoh Pelanggan",
    warnaAksen: "#2563EB",
    pasangWidgetAktif: true,
    terakhirDiubahOleh: "ai",
  };
}

export function buildStandaloneLandingHtml(
  draft: LandingPageDraft,
  companyName: string,
  widget: LeadWidgetConfig,
): string {
  const activeHeadline = draft.variasiAktif === "B" ? draft.headlineB : draft.headlineA;
  const accent = /^#[0-9a-fA-F]{6}$/.test(draft.warnaAksen) ? draft.warnaAksen : "#2563EB";
  const benefitItems = draft.manfaat
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join("\n        ");

  const widgetSection =
    draft.pasangWidgetAktif && widget.aktif
      ? `
    <section class="widget-box" aria-label="Formulir kontak">
      <h2>${escapeHtml(widget.judul)}</h2>
      <p>${escapeHtml(widget.deskripsi)}</p>
      <form id="fk-lead-form">
        <label>Nama<input name="nama" type="text" required placeholder="Nama lengkap" /></label>
        <label>Nomor WhatsApp<input name="wa" type="tel" required placeholder="0812xxxxxxxx" /></label>
        ${widget.mintaEmail ? '<label>Email<input name="email" type="email" placeholder="nama@perusahaan.com" /></label>' : ""}
        ${widget.mintaPerusahaan ? '<label>Nama Perusahaan<input name="perusahaan" type="text" placeholder="PT / CV / Usaha" /></label>' : ""}
        <button type="submit">${escapeHtml(widget.teksTombol)}</button>
      </form>
      <p id="fk-lead-status" class="status" hidden>${escapeHtml(widget.pesanSukses)}</p>
    </section>`
      : "";

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(draft.judulHalaman)}</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; color: #111827; background: #f8fafc; line-height: 1.5; }
    main { max-width: 760px; margin: 0 auto; padding: 48px 20px; }
    .badge { display: inline-block; font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 6px; border: 1px solid #cbd5e1; background: #fff; }
    h1 { font-size: clamp(1.8rem, 4vw, 2.5rem); line-height: 1.15; margin: 16px 0 12px; letter-spacing: -0.02em; }
    .sub { color: #475569; font-size: 1.05rem; margin: 0 0 24px; }
    .cta { display: inline-block; background: ${accent}; color: #fff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600; }
    ul { margin: 28px 0; padding-left: 20px; }
    li { margin-bottom: 8px; }
    blockquote { margin: 24px 0; padding: 16px; background: #fff; border-left: 3px solid ${accent}; color: #334155; }
    .widget-box { margin-top: 32px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; }
    .widget-box h2 { margin: 0 0 6px; font-size: 1.15rem; }
    .widget-box p { margin: 0 0 14px; color: #475569; font-size: 0.92rem; }
    .widget-box form { display: grid; gap: 10px; }
    .widget-box label { display: grid; gap: 4px; font-size: 0.85rem; font-weight: 600; }
    .widget-box input { padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font: inherit; }
    .widget-box button { background: ${accent}; color: #fff; border: 0; border-radius: 8px; padding: 11px 16px; font-weight: 600; cursor: pointer; }
    .status { color: #15803d; font-weight: 600; margin-top: 10px; }
    footer { margin-top: 36px; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <main>
    <span class="badge">${escapeHtml(draft.badgePromo)}</span>
    <h1>${escapeHtml(activeHeadline)}</h1>
    <p class="sub">${escapeHtml(draft.subheadline)}</p>
    <a class="cta" href="#fk-lead-form">${escapeHtml(draft.ctaLabel)}</a>
    <ul>
        ${benefitItems}
    </ul>
    <blockquote>"${escapeHtml(draft.testimoni)}"</blockquote>${widgetSection}
    <footer>&copy; ${escapeHtml(companyName)} · Dibuat dengan Flowkestra Landing Page AI</footer>
  </main>
  <script>
    const form = document.getElementById('fk-lead-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        const status = document.getElementById('fk-lead-status');
        if (status) status.hidden = false;
      });
    }
  </script>
</body>
</html>`;
}

export function buildWidgetEmbedSnippet(
  businessSlug: string,
  widget: LeadWidgetConfig,
): string {
  const safeSlug = sanitizeSlug(businessSlug);
  return `<!-- Tempel sebelum </body> di landing page Anda -->
<div id="flowkestra-widget-${safeSlug}" data-type="${widget.tipe}" data-stage="${widget.targetTahapKanban}"></div>
<script src="https://app.flowkestra.example/embed/lead-widget.js" data-business="${safeSlug}" data-label="${escapeHtml(widget.teksTombol)}" defer></script>`;
}

export function buildUtmUrl(input: {
  baseUrl: string;
  source: string;
  medium: string;
  campaign: string;
  content?: string;
}): string {
  const trimmed = input.baseUrl.trim() || "https://flowkestra.example/promo";
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(normalized);
    if (input.source.trim()) url.searchParams.set("utm_source", sanitizeSlug(input.source));
    if (input.medium.trim()) url.searchParams.set("utm_medium", sanitizeSlug(input.medium));
    if (input.campaign.trim()) url.searchParams.set("utm_campaign", sanitizeSlug(input.campaign));
    if (input.content?.trim()) url.searchParams.set("utm_content", sanitizeSlug(input.content));
    return url.toString();
  } catch {
    return normalized;
  }
}

export function generateDeterministicQrMatrix(seed: string, size = 21): boolean[][] {
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );

  const drawFinder = (startRow: number, startCol: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[startRow + r][startCol + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  const text = seed || "flowkestra";
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;

      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0;
        continue;
      }

      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash >>> 0) % 2 === 0;
    }
  }

  return grid;
}

export function calculateTaxEstimate(
  omzetRupiah: number,
  modelBisnis: BusinessModel,
): {
  omzetRupiah: number;
  pphFinalUmkm: number;
  ppnPkp: number;
  rekomendasi: string;
} {
  const omzet = Math.max(0, Math.round(omzetRupiah || 0));
  const pphFinalUmkm = Math.round(omzet * 0.005);
  const ppnPkp = Math.round(omzet * 0.11);
  const rekomendasi =
    modelBisnis === "b2b"
      ? "Model B2B umumnya menggunakan faktur PPN 11% (PKP) untuk klien perusahaan."
      : "Estimasi PPh Final UMKM 0,5% berlaku jika omzet tahunan di bawah batas aturan pajak.";
  return {
    omzetRupiah: omzet,
    pphFinalUmkm,
    ppnPkp,
    rekomendasi,
  };
}

export function buildDefaultGrowthWorkbench(input: {
  idPrefix: string;
  modelBisnis: BusinessModel;
  companyName: string;
  mainProduct: string;
  unitPrice: number;
  discountPct: number;
  promoCode: string;
}): {
  waGateway: WaGatewayConfig;
  waThreads: WaInboxThread[];
  landingPage: LandingPageDraft;
  leadWidget: LeadWidgetConfig;
  automationRules: AutomationRulesState;
} {
  const { idPrefix, modelBisnis, companyName, mainProduct, unitPrice, discountPct, promoCode } =
    input;
  const slug = sanitizeSlug(companyName);

  const waGateway: WaGatewayConfig = {
    engine: modelBisnis === "b2b" ? "evolution_api" : "waha",
    baseUrl: modelBisnis === "b2b" ? "http://localhost:8080" : "http://localhost:3008",
    sessionName: `crm-${slug}`,
    apiKey: "",
    webhookUrl: `https://api.flowkestra.example/webhooks/wa/${slug}`,
    status: "terputus",
    nomorTerhubung: "+62 812-0000-0199 (contoh)",
    lastEventAt: null,
  };

  const waThreads: WaInboxThread[] =
    modelBisnis === "b2b"
      ? [
          {
            id: `${idPrefix}_wa_1`,
            nama: "Hendra (PT Sinar Pangan)",
            nomorMask: "+62 812-••••-4102",
            label: "Prospek B2B",
            belumDibaca: 1,
            pesan: [
              {
                id: `${idPrefix}_wm_1`,
                arah: "masuk",
                teks: `Halo tim ${companyName}, boleh kirim spesifikasi ${mainProduct} dan apakah bisa termin Net-30?`,
                waktu: "10:12",
                statusKirim: "diterima",
              },
            ],
          },
          {
            id: `${idPrefix}_wa_2`,
            nama: "Nadia (CV Maju Bersama)",
            nomorMask: "+62 813-••••-7821",
            label: "Penawaran",
            belumDibaca: 0,
            pesan: [
              {
                id: `${idPrefix}_wm_2`,
                arah: "masuk",
                teks: "Proposal sudah kami terima, sedang diajukan ke manajer keuangan.",
                waktu: "09:40",
                statusKirim: "diterima",
              },
              {
                id: `${idPrefix}_wm_3`,
                arah: "keluar",
                teks: "Baik Bu Nadia, jika ada pertanyaan terkait PPN 11% atau jadwal kirim, silakan kabari kami.",
                waktu: "09:45",
                statusKirim: "terkirim_manual",
              },
            ],
          },
        ]
      : [
          {
            id: `${idPrefix}_wa_1`,
            nama: modelBisnis === "umkm" ? "Pak Arman" : "Dewi",
            nomorMask: "+62 812-••••-3310",
            label: "Waktunya beli lagi",
            belumDibaca: 1,
            pesan: [
              {
                id: `${idPrefix}_wm_1`,
                arah: "masuk",
                teks: `Halo kak, promo kode ${promoCode} untuk ${mainProduct} masih berlaku sampai kapan ya?`,
                waktu: "11:05",
                statusKirim: "diterima",
              },
            ],
          },
          {
            id: `${idPrefix}_wa_2`,
            nama: modelBisnis === "umkm" ? "Mila (Studio Karya)" : "Laras",
            nomorMask: "+62 857-••••-9941",
            label: "Tanya ongkir",
            belumDibaca: 0,
            pesan: [
              {
                id: `${idPrefix}_wm_2`,
                arah: "masuk",
                teks: "Kalau ambil 3 paket sekaligus ada potongan tambahan?",
                waktu: "Kemarin",
                statusKirim: "diterima",
              },
            ],
          },
        ];

  const landingPage = generateAiLandingDraft({
    modelBisnis,
    companyName,
    mainProduct,
    unitPrice,
    discountPct,
    promoCode,
    audience:
      modelBisnis === "b2b"
        ? "tim pengadaan F&B dan hotel"
        : modelBisnis === "umkm"
          ? "pelanggan kantor & komunitas lokal"
          : "perempuan aktif usia 20-30 tahun",
    benefits: "",
    forbiddenTerms: "",
  });

  const leadWidget: LeadWidgetConfig = {
    aktif: true,
    pasangDiLandingPage: true,
    tipe: "form_inline",
    judul:
      modelBisnis === "b2b"
        ? "Minta Penawaran & Katalog Resmi"
        : `Klaim Promo ${promoCode}`,
    deskripsi:
      modelBisnis === "b2b"
        ? "Isi data singkat agar tim Sales menyiapkan quotation Net-30."
        : "Tinggalkan nama & WhatsApp, tim kami kirim detail promo dan stok.",
    teksTombol: modelBisnis === "b2b" ? "Minta Quotation" : "Kirim ke WhatsApp",
    targetTahapKanban: "prospek",
    mintaEmail: modelBisnis === "b2b",
    mintaPerusahaan: modelBisnis === "b2b",
    pesanSukses: "Terima kasih! Data Anda langsung masuk ke CRM & Kanban tim Sales kami.",
    jumlahLeadMasuk: 0,
  };

  const automationRules: AutomationRulesState = {
    widgetKeKanbanOtomatis: true,
    waWebhookSinkronKontak: true,
    invoiceLunasKeArusKas: true,
  };

  return {
    waGateway,
    waThreads,
    landingPage,
    leadWidget,
    automationRules,
  };
}
