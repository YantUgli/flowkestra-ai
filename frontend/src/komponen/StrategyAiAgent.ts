import type {
  BriefResponse,
  EvaluationResponse,
  StrategyBlock,
  StrategyStageKey,
} from "../api/types.ts";

export interface StrategyAiExecutionPlan {
  targetStage: StrategyStageKey;
  operation: "add" | "update";
  targetBlockId?: string;
  newBlock?: {
    kerangka: string;
    judul: string;
    isi: string;
  };
  updatedContent?: string;
  steps: string[];
  replyText: string;
}

function detectRequestedStage(
  lower: string,
  fallback: StrategyStageKey,
): StrategyStageKey {
  if (/\b(measure|evaluasi|metrik|omzet|iterate)\b/.test(lower)) return "measure";
  if (/\b(execute|eksekusi|konten|kanal|4p|7p|aida|race|promo)\b/.test(lower)) {
    return "execute";
  }
  if (/\b(focus|fokus|stp|target|audiens|segmen|positioning)\b/.test(lower)) {
    return "focus";
  }
  if (/\b(audit|swot|3c|five forces|kompetitor|pesaing|kekuatan|risiko)\b/.test(lower)) {
    return "audit";
  }
  return fallback;
}

function buildChecklistMarkdown(
  businessName: string,
  promoCode: string,
  discount: number,
  cap: number,
  topicHint: string,
): string {
  return [
    `## Checklist Eksekusi (${businessName})`,
    topicHint ? `> Arahan: ${topicHint}` : "> Disusun otomatis ke format checklist Notion.",
    "",
    `- [ ] Pastikan batas diskon perusahaan terkunci di **${cap}%**`,
    `- [ ] Gunakan diskon promo **${discount}%** dengan kode \`${promoCode}\``,
    "- [ ] Lengkapi angka anggaran di dokumen Brief sebelum diajukan ke Owner",
    "- [ ] Periksa ulang caption agar lolos aturan P-01 sebelum diunggah manual",
  ].join("\n");
}

function buildStageMarkdown(input: {
  stage: StrategyStageKey;
  promptClean: string;
  businessName: string;
  productName: string;
  normalPrice: number;
  promoPrice: number;
  discount: number;
  cap: number;
  promoCode: string;
  channels: string;
  audience: string;
  omzet: number;
  agentName: string;
  ruleSnippet: string;
}): string {
  const {
    stage,
    promptClean,
    businessName,
    productName,
    normalPrice,
    promoPrice,
    discount,
    cap,
    promoCode,
    channels,
    audience,
    omzet,
    agentName,
    ruleSnippet,
  } = input;

  const fmtRp = (v: number) => `Rp${new Intl.NumberFormat("id-ID").format(v)}`;
  const lower = promptClean.toLowerCase();

  if (/\b(checklist|ceklist|daftar periksa|to-do|todo)\b/.test(lower)) {
    return buildChecklistMarkdown(businessName, promoCode, discount, cap, promptClean);
  }

  if (stage === "audit") {
    return [
      `## Ringkasan Audit ${businessName}`,
      `> Instruksi Anda: ${promptClean}`,
      "",
      `- **Produk utama:** ${productName} (${fmtRp(normalPrice)})`,
      `- **Batas diskon terkunci:** ${cap}% (aturan \`${agentName}\`)`,
      `- **Prinsip agen:** ${ruleSnippet}`,
      "",
      "| Aspek (SWOT / 3C) | Kondisi Tercatat | Tindak Lanjut |",
      "| --- | --- | --- |",
      `| Penawaran | Promo ${discount}% (\`${promoCode}\`) | Jaga konsistensi harga di ${fmtRp(promoPrice)} |`,
      "| Kompetitor & Pasar | Data pesaing belum diisi | Lengkapi perbandingan harga & klaim aman |",
      "| Biaya Unit | Belum diisi di Finance | Masukkan COGS asli sebelum hitung margin |",
    ].join("\n");
  }

  if (stage === "focus") {
    return [
      `## Fokus STP ${businessName}`,
      `> Instruksi Anda: ${promptClean}`,
      "",
      `- **Segmenting:** ${audience}`,
      `- **Targeting:** Pelanggan baru yang responsif promo & pelanggan lama menjelang siklus beli ulang`,
      `- **Positioning:** Solusi terarah dengan penawaran jelas \`${promoCode}\` (hemat **${discount}%** menjadi **${fmtRp(promoPrice)}**)`,
      "",
      "### Poin Pesan Utama",
      `1. Fokus pada manfaat produk **${productName}** yang tercantum di profil perusahaan.`,
      `2. Hindari klaim terlarang dan tetap patuhi batas diskon maksimal ${cap}%.`,
    ].join("\n");
  }

  if (stage === "execute") {
    return [
      `## Rencana Eksekusi (${channels})`,
      `> Instruksi Anda: ${promptClean}`,
      "",
      "| Tahap | Kanal | Penawaran / Aturan | Status |",
      "| --- | --- | --- | --- |",
      `| TOFU (Jangkauan) | ${channels} | Diskon ${discount}% · kode \`${promoCode}\` | Siapkan materi |`,
      `| MOFU (Tautan) | Link tracking \`/t/\` | Arahkan pengunjung ke WhatsApp resmi | Buat & pantau klik |`,
      `| BOFU (Penjualan) | WhatsApp Sales | Promo ${fmtRp(promoPrice)} (maks. ${cap}%) | Kirim manual setelah ACC |`,
      "",
      "- [ ] Uji caption terhadap aturan P-01 sebelum diunggah",
      "- [ ] Pastikan brief berstatus disetujui Owner",
    ].join("\n");
  }

  return [
    `## Evaluasi & Iterasi (${businessName})`,
    `> Instruksi Anda: ${promptClean}`,
    "",
    `- **Omzet tercatat:** ${fmtRp(omzet)}`,
    `- **Batas promo aktif:** ${discount}% (${promoCode}) / batas perusahaan ${cap}%`,
    "- **Evaluasi tindakan:** Bandingkan capaian TOFU, MOFU, dan BOFU dengan target brief untuk menentukan perbaikan hook atau konversi berikutnya.",
    "",
    "### Langkah Iterasi Berikutnya",
    "- [ ] Tinjau tahap yang belum mencapai target pada Dashboard 30 Hari",
    "- [ ] Perbarui draf brief versi baru bila target atau diskon perlu diubah",
  ].join("\n");
}

export function buildAgenticStrategyAction(input: {
  prompt: string;
  activeStage: StrategyStageKey;
  blocks: StrategyBlock[];
  businessName: string;
  brief: BriefResponse | undefined;
  evaluation: EvaluationResponse;
  agentName: string;
  agentRules: string;
}): StrategyAiExecutionPlan {
  const cleanPrompt = input.prompt.trim();
  const lower = cleanPrompt.toLowerCase();

  const blockMatch = cleanPrompt.match(/\[blok:([^\]]+)\]/);
  const cleanPromptDisplay = cleanPrompt.replace(/\[blok:[^\]]+\]/g, "").trim();
  const targetedBlock = blockMatch
    ? input.blocks.find((b) => b.id === blockMatch[1])
    : undefined;

  const targetStage = targetedBlock
    ? targetedBlock.tahap
    : detectRequestedStage(lower, input.activeStage);

  const stageBlocks = input.blocks.filter((b) => b.tahap === targetStage);
  const wantsAdd =
    !targetedBlock &&
    /\b(tambah|buat baru|blok baru|dokumen baru|catatan baru|bikin blok)\b/.test(lower);

  const normalPrice = input.brief?.isi.harga_normal ?? 129000;
  const discount = input.brief?.isi.diskon_persen ?? 10;
  const promoPrice = input.brief?.hitungan.harga_promo ?? 116100;
  const cap = input.brief?.hitungan.batas_diskon_persen ?? 15;
  const productName = input.brief?.isi.produk ?? "Produk Utama";
  const promoCode = input.brief?.isi.kode_promo ?? "PROMO";
  const channels = input.brief?.isi.channel.join(", ") || "Instagram, TikTok, WhatsApp";
  const audience = input.brief?.isi.audiens ?? "Pembeli utama sesuai profil";
  const ruleSnippet = input.agentRules.split(".")[0] || "Patuhi batas memori perusahaan";

  const markdown = buildStageMarkdown({
    stage: targetStage,
    promptClean: cleanPromptDisplay || `Susun tahap ${targetStage}`,
    businessName: input.businessName,
    productName,
    normalPrice,
    promoPrice,
    discount,
    cap,
    promoCode,
    channels,
    audience,
    omzet: input.evaluation.omzet,
    agentName: input.agentName,
    ruleSnippet,
  });

  if (wantsAdd || stageBlocks.length === 0) {
    const labelMap: Record<StrategyStageKey, string> = {
      audit: "Audit AI",
      focus: "Focus STP AI",
      execute: "Rencana Execute AI",
      measure: "Evaluasi & Iterasi AI",
    };
    const titleSnippet =
      cleanPromptDisplay.length > 0 && cleanPromptDisplay.length <= 44
        ? cleanPromptDisplay
        : `${labelMap[targetStage]} (${input.businessName})`;

    return {
      targetStage,
      operation: "add",
      newBlock: {
        kerangka: input.agentName,
        judul: titleSnippet,
        isi: markdown,
      },
      steps: [
        `Membaca memori ${input.businessName} & aturan ${input.agentName}`,
        `Membuka tahap ${targetStage} pada kanvas tengah`,
        `Membuat dokumen Markdown baru "${titleSnippet}"`,
      ],
      replyText: `Dokumen Markdown baru "${titleSnippet}" sudah dibuat di kanvas ${targetStage}. Anda bisa klik langsung dokumennya atau tombol Sunting untuk mengedit lebih lanjut.`,
    };
  }

  const chosenBlock =
    targetedBlock ??
    stageBlocks.find((b) =>
      lower
        .split(/\s+/)
        .some((word) => word.length > 3 && b.judul.toLowerCase().includes(word)),
    ) ??
    stageBlocks[0];

  return {
    targetStage,
    operation: "update",
    targetBlockId: chosenBlock.id,
    updatedContent: markdown,
    steps: [
      `Membaca memori ${input.businessName} & aturan ${input.agentName}`,
      `Memilih dokumen "${chosenBlock.judul}" di tahap ${targetStage}`,
      "Menulis ulang dokumen dalam format Markdown siap edit",
    ],
    replyText: `Dokumen "${chosenBlock.judul}" di kanvas tengah sudah diperbarui ke format Markdown sesuai instruksi Anda. Klik langsung pada dokumen jika ingin mengedit isinya.`,
  };
}
