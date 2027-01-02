import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildTurns,
  describeHolder,
  describeResults,
  greeting,
  setupProgress,
  type CampaignMaps,
} from "./home.ts";
import type {
  BriefStatus,
  CampaignSummary,
  EvaluationResponse,
  ProfileResponse,
  QueueItem,
  StageCard,
} from "./types.ts";

function makeCampaign(
  id: string,
  nama: string,
  status: BriefStatus | null,
): CampaignSummary {
  return {
    id,
    nama,
    dibuat_pada: "2026-01-10T00:00:00Z",
    brief_terakhir: status ? { id: `brf_${id}`, versi: 1, status } : null,
  };
}

function makeStage(
  tahap: StageCard["tahap"],
  tugas: StageCard["tugas"],
): StageCard {
  return {
    tahap,
    status: "belum_ada",
    alasan: null,
    hasil: {
      ukuran: tahap === "TOFU" ? "reach" : tahap === "MOFU" ? "klik_wa" : "order",
      target: 100,
      hasil: null,
      status: "belum_bisa_dinilai",
    },
    tugas,
    aset: [],
    tautan: [],
  };
}

function makeProfile(
  overrides: Partial<ProfileResponse> = {},
): ProfileResponse {
  return {
    id: "prf_1",
    versi: 1,
    status: "draf",
    isi: {},
    sumber: {},
    dikonfirmasi_oleh: null,
    dikonfirmasi_pada: null,
    ...overrides,
  };
}

describe("buildTurns", () => {
  it("puts briefs before profile for owner and hides profile while setup is pending", () => {
    const queue: QueueItem[] = [
      {
        jenis: "profil",
        id: "prf_1",
        campaign_id: null,
        judul: "Profil usaha",
        status: "draf",
        alasan: "Belum dikonfirmasi.",
      },
      {
        jenis: "brief",
        id: "brf_1",
        campaign_id: "cmp_1",
        judul: "Promo Lebaran",
        status: "menunggu",
        alasan: "Menunggu keputusan.",
      },
      {
        jenis: "brief",
        id: "brf_2",
        campaign_id: "cmp_2",
        judul: "Promo Akhir Pekan",
        status: "menunggu",
        alasan: "Perlu ditinjau.",
      },
    ];

    const withSetupDone = buildTurns({
      workspaceId: "ws_1",
      role: "owner",
      queue,
      campaigns: [],
      maps: {},
      setupPending: false,
    });
    assert.deepEqual(
      withSetupDone.map((t) => [t.title, t.detail, t.action, t.path]),
      [
        ["Promo Lebaran", "Menunggu keputusan.", "Periksa dan putuskan", "/w/ws_1/live/persetujuan"],
        ["Promo Akhir Pekan", "Perlu ditinjau.", "Periksa dan putuskan", "/w/ws_1/live/persetujuan"],
        ["Profil usaha", "Belum dikonfirmasi.", "Periksa profil", "/w/ws_1/live/profil"],
      ],
    );

    const withSetupPending = buildTurns({
      workspaceId: "ws_1",
      role: "owner",
      queue,
      campaigns: [],
      maps: {},
      setupPending: true,
    });
    assert.deepEqual(
      withSetupPending.map((t) => t.title),
      ["Promo Lebaran", "Promo Akhir Pekan"],
    );
  });

  it("asks the owner to share tasks only when an approved campaign has none", () => {
    const task = {
      id: "t1",
      judul: "Tulis caption",
      rincian: "",
      tahap: "tofu" as const,
      peran: "marketing" as const,
      status: "belum" as const,
    };
    const input = {
      workspaceId: "ws_1",
      role: "owner" as const,
      queue: [],
      campaigns: [
        makeCampaign("empty", "Belum dibagi", "disetujui"),
        makeCampaign("shared", "Sudah dibagi", "disetujui"),
        makeCampaign("unknown", "Peta gagal dimuat", "disetujui"),
        makeCampaign("waiting", "Masih menunggu", "menunggu"),
      ],
      maps: {
        empty: [makeStage("TOFU", []), makeStage("BOFU", [])],
        shared: [makeStage("TOFU", [task]), makeStage("BOFU", [])],
        waiting: [makeStage("TOFU", [])],
      },
    };
    assert.deepEqual(
      buildTurns(input).map((t) => [t.title, t.action, t.path]),
      [["Belum dibagi", "Bagi tugas", "/w/ws_1/live/campaign/empty?tab=peta"]],
    );
    assert.deepEqual(buildTurns({ ...input, role: "marketing" }).map((t) => t.title), ["Tulis caption"]);
  });

  it("shows revisions before null and draft campaigns for kreatif", () => {
    const queue: QueueItem[] = [
      {
        jenis: "brief",
        id: "brf_rev",
        campaign_id: "cmp_rev",
        judul: "Diskon Kopi",
        status: "perlu_revisi",
        alasan: "Kurangi diskon menjadi 10%.",
      },
      {
        jenis: "brief",
        id: "brf_nocmp",
        campaign_id: null,
        judul: "Tanpa campaign",
        status: "perlu_revisi",
        alasan: "Harus dilewati.",
      },
    ];
    const campaigns: CampaignSummary[] = [
      makeCampaign("cmp_rev", "Diskon Kopi", "perlu_revisi"),
      makeCampaign("cmp_null", "Campaign Baru", null),
      makeCampaign("cmp_draf", "Campaign Draf", "draf"),
      makeCampaign("cmp_ok", "Campaign Jalan", "disetujui"),
    ];

    const turns = buildTurns({
      workspaceId: "ws_2",
      role: "kreatif",
      queue,
      campaigns,
      maps: {},
    });
    assert.deepEqual(
      turns.map((t) => [t.title, t.detail, t.action, t.path]),
      [
        ["Diskon Kopi", "Kurangi diskon menjadi 10%.", "Perbaiki brief", "/w/ws_2/live/campaign/cmp_rev"],
        ["Campaign Baru", "Brief belum diajukan ke Owner.", "Lanjutkan", "/w/ws_2/live/campaign/cmp_null"],
        ["Campaign Draf", "Brief belum diajukan ke Owner.", "Lanjutkan", "/w/ws_2/live/campaign/cmp_draf"],
      ],
    );
  });

  it("shows queue items and only open role-matching tasks for marketing and sales", () => {
    const queueMarketing: QueueItem[] = [
      {
        jenis: "caption",
        id: "cap_1",
        campaign_id: "cmp_1",
        judul: "Caption IG",
        status: "ditahan",
        alasan: "Ada kata terlarang.",
      },
      {
        jenis: "caption",
        id: "cap_2",
        campaign_id: "cmp_1",
        judul: "Caption TikTok",
        status: "lolos",
        alasan: "Siap diperiksa.",
      },
    ];
    const queueSales: QueueItem[] = [
      {
        jenis: "pesan",
        id: "msg_1",
        campaign_id: "cmp_1",
        judul: "Pesan WA Budi",
        status: "ditahan",
        alasan: "Diskon melebihi batas.",
      },
      {
        jenis: "pesan",
        id: "msg_2",
        campaign_id: "cmp_1",
        judul: "Pesan WA Sari",
        status: "lolos",
        alasan: "Siap dikirim.",
      },
    ];
    const campaigns = [makeCampaign("cmp_1", "Promo Mei", "disetujui")];
    const maps: CampaignMaps = {
      cmp_1: [
        makeStage("TOFU", [
          { id: "t1", judul: "Buat konten Reels", peran: "marketing", status: "belum" },
          { id: "t2", judul: "Pasang iklan", peran: "marketing", status: "selesai" },
          { id: "t3", judul: "Hubungi pelanggan lama", peran: "sales", status: "belum" },
          { id: "t4", judul: "Catat order", peran: "sales", status: "selesai" },
        ]),
      ],
    };

    const marketingTurns = buildTurns({
      workspaceId: "ws_3",
      role: "marketing",
      queue: queueMarketing,
      campaigns,
      maps,
    });
    assert.deepEqual(
      marketingTurns.map((t) => [t.title, t.detail, t.action, t.path]),
      [
        ["Caption IG", "Ada kata terlarang.", "Perbaiki", "/w/ws_3/live/campaign/cmp_1?tab=konten"],
        ["Caption TikTok", "Siap diperiksa.", "Periksa", "/w/ws_3/live/campaign/cmp_1?tab=konten"],
        ["Buat konten Reels", "Campaign Promo Mei", "Kerjakan", "/w/ws_3/live/campaign/cmp_1?tab=konten"],
      ],
    );

    const salesTurns = buildTurns({
      workspaceId: "ws_3",
      role: "sales",
      queue: queueSales,
      campaigns,
      maps,
    });
    assert.deepEqual(
      salesTurns.map((t) => [t.title, t.detail, t.action, t.path]),
      [
        ["Pesan WA Budi", "Diskon melebihi batas.", "Perbaiki", "/w/ws_3/live/campaign/cmp_1?tab=pelanggan"],
        ["Pesan WA Sari", "Siap dikirim.", "Periksa", "/w/ws_3/live/campaign/cmp_1?tab=pelanggan"],
        ["Hubungi pelanggan lama", "Campaign Promo Mei", "Kerjakan", "/w/ws_3/live/campaign/cmp_1?tab=pelanggan"],
      ],
    );
  });
});

describe("describeHolder", () => {
  it("describes every brief status before approval", () => {
    assert.equal(describeHolder(makeCampaign("1", "A", null), undefined), "Kreatif sedang menyusun brief.");
    assert.equal(describeHolder(makeCampaign("1", "A", "draf"), undefined), "Kreatif sedang menyusun brief.");
    assert.equal(describeHolder(makeCampaign("1", "A", "menunggu"), undefined), "Menunggu keputusan Owner.");
    assert.equal(describeHolder(makeCampaign("1", "A", "perlu_revisi"), undefined), "Kreatif sedang memperbaiki brief.");
    assert.equal(describeHolder(makeCampaign("1", "A", "ditolak"), undefined), "Brief ditolak Owner.");
  });

  it("describes approved and replaced briefs across all task mixes", () => {
    const approved = makeCampaign("1", "A", "disetujui");
    const replaced = makeCampaign("2", "B", "digantikan");

    assert.equal(describeHolder(approved, undefined), "Brief sudah disetujui.");
    assert.equal(describeHolder(replaced, undefined), "Brief sudah disetujui.");
    assert.equal(describeHolder(approved, [makeStage("TOFU", [])]), "Brief disetujui, tugasnya belum dibagi.");
    assert.equal(
      describeHolder(approved, [
        makeStage("TOFU", [
          { id: "1", judul: "A", peran: "marketing", status: "belum" },
          { id: "2", judul: "B", peran: "marketing", status: "selesai" },
        ]),
      ]),
      "Dikerjakan Marketing, sisa 1 tugas.",
    );
    assert.equal(
      describeHolder(approved, [
        makeStage("BOFU", [
          { id: "1", judul: "A", peran: "sales", status: "belum" },
          { id: "2", judul: "B", peran: "sales", status: "belum" },
        ]),
      ]),
      "Dikerjakan Sales, sisa 2 tugas.",
    );
    assert.equal(
      describeHolder(replaced, [
        makeStage("TOFU", [{ id: "1", judul: "A", peran: "marketing", status: "belum" }]),
        makeStage("BOFU", [{ id: "2", judul: "B", peran: "sales", status: "belum" }]),
      ]),
      "Dikerjakan Marketing dan Sales, sisa 2 tugas.",
    );
    assert.equal(
      describeHolder(approved, [
        makeStage("TOFU", [{ id: "1", judul: "A", peran: "marketing", status: "selesai" }]),
        makeStage("BOFU", [{ id: "2", judul: "B", peran: "sales", status: "selesai" }]),
      ]),
      "Semua tugas selesai.",
    );
  });
});

describe("describeResults", () => {
  it("returns empty copy when every stage result is null", () => {
    const evaluation: EvaluationResponse = {
      campaign_id: "cmp_1",
      selesai: false,
      omzet: 0,
      tahap: [
        { tahap: "TOFU", ukuran: "reach", target: 10000, hasil: null, status: "belum_bisa_dinilai" },
        { tahap: "MOFU", ukuran: "klik_wa", target: 300, hasil: null, status: "belum_bisa_dinilai" },
        { tahap: "BOFU", ukuran: "order", target: 60, hasil: null, status: "belum_bisa_dinilai" },
      ],
    };
    assert.deepEqual(describeResults(evaluation), {
      headline: "Belum ada angka.",
      lines: ["Hasil muncul setelah order dan jumlah orang yang melihat diimpor."],
    });
  });

  it("formats order, clicks, and reach with id-ID thousands separators and status suffixes", () => {
    const evaluation: EvaluationResponse = {
      campaign_id: "cmp_1",
      selesai: false,
      omzet: 5108400,
      tahap: [
        { tahap: "TOFU", ukuran: "reach", target: 10000, hasil: 5200, status: "tidak_tercapai" },
        { tahap: "MOFU", ukuran: "klik_wa", target: 300, hasil: 128, status: "belum_bisa_dinilai" },
        { tahap: "BOFU", ukuran: "order", target: 60, hasil: 62, status: "tercapai" },
      ],
    };
    assert.deepEqual(describeResults(evaluation), {
      headline: "Penjualan dari kode promo: Rp 5.108.400.",
      lines: [
        "62 dari target 60 order. Target tercapai.",
        "128 dari target 300 klik WhatsApp.",
        "5.200 dari target 10.000 orang melihat. Target tidak tercapai.",
        "Campaign belum selesai, jadi angkanya masih bisa berubah.",
      ],
    });
  });

  it("treats zero as a real result and omits ongoing note when finished", () => {
    const evaluation: EvaluationResponse = {
      campaign_id: "cmp_1",
      selesai: true,
      omzet: 0,
      tahap: [
        { tahap: "TOFU", ukuran: "reach", target: 10000, hasil: null, status: "belum_bisa_dinilai" },
        { tahap: "BOFU", ukuran: "order", target: 60, hasil: 0, status: "tidak_tercapai" },
      ],
    };
    assert.deepEqual(describeResults(evaluation), {
      headline: "Penjualan dari kode promo: Rp 0.",
      lines: ["0 dari target 60 order. Target tidak tercapai."],
    });
  });
});

describe("setupProgress", () => {
  it("handles no profile", () => {
    assert.deepEqual(setupProgress(null, 0), {
      visible: true,
      done: 0,
      total: 2,
      answered: 0,
      next: "mulai",
    });
  });

  it("handles version 1 draft with partial answers", () => {
    const draft = makeProfile({
      versi: 1,
      status: "draf",
      isi: {
        nama: "Toko Roti",
        produk: [{ nama: "Roti Sobek", harga_normal: 25000 }],
        batas_diskon_persen: 10,
      },
    });
    assert.deepEqual(setupProgress(draft, 0), {
      visible: true,
      done: 0,
      total: 2,
      answered: 2,
      next: "lanjut",
    });
  });

  it("handles confirmed profile without and with a campaign", () => {
    const confirmed = makeProfile({
      versi: 1,
      status: "dikonfirmasi",
      isi: {
        nama: "Toko Roti",
        produk: [{ nama: "Roti Sobek", harga_normal: 25000 }],
        pembeli_utama: "Keluarga",
        gaya_bahasa: "Ramah",
        batas_diskon_persen: 10,
        no_wa: "6281234567890",
        manfaat_boleh_diklaim: ["Baru dipanggang"],
        kata_terlarang: ["Termurah"],
      },
    });
    assert.deepEqual(setupProgress(confirmed, 0), {
      visible: true,
      done: 1,
      total: 2,
      answered: 5,
      next: "campaign",
    });
    assert.deepEqual(setupProgress(confirmed, 1), {
      visible: false,
      done: 2,
      total: 2,
      answered: 5,
      next: "campaign",
    });
  });

  it("treats version 2 draft as completed profile step", () => {
    const v2Draft = makeProfile({
      versi: 2,
      status: "draf",
      isi: {
        nama: "Toko Roti",
      },
    });
    assert.deepEqual(setupProgress(v2Draft, 0), {
      visible: true,
      done: 1,
      total: 2,
      answered: 0,
      next: "campaign",
    });
    assert.deepEqual(setupProgress(v2Draft, 2), {
      visible: false,
      done: 2,
      total: 2,
      answered: 0,
      next: "campaign",
    });
  });
});

describe("greeting", () => {
  it("switches greetings at hour boundaries and appends first name when present", () => {
    assert.equal(greeting(10, "Budi"), "Selamat pagi, Budi");
    assert.equal(greeting(11, "Budi"), "Selamat siang, Budi");
    assert.equal(greeting(14, "Budi"), "Selamat siang, Budi");
    assert.equal(greeting(15, "Budi"), "Selamat sore, Budi");
    assert.equal(greeting(17, "Budi"), "Selamat sore, Budi");
    assert.equal(greeting(18, "Budi"), "Selamat malam, Budi");
    assert.equal(greeting(10, "  "), "Selamat pagi");
    assert.equal(greeting(20, ""), "Selamat malam");
  });
});
