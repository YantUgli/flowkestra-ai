import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  briefToFormState,
  canCreateCampaign,
  canCreateVersion,
  canDecide,
  canEditBrief,
  canEditProfile,
  canUseChat,
  diffBriefForm,
  diffProfileForm,
  formatDateId,
  formatRupiah,
  getBriefStatusLabel,
  getQueueItemPath,
  getSafeHttpUrl,
  hasChanges,
  parseCommaList,
  parseLineList,
  parseStrictInteger,
  pickCampaignBriefSource,
  profileToFormState,
} from "./forms.ts";
import type { BriefResponse, BriefStatus, CampaignResponse } from "./types.ts";

describe("parseStrictInteger", () => {
  it("parses Indonesian thousand-separated and plain integers", () => {
    assert.deepEqual(parseStrictInteger("25.000"), { ok: true, value: 25000 });
    assert.deepEqual(parseStrictInteger("1.500.000"), { ok: true, value: 1500000 });
    assert.deepEqual(parseStrictInteger("0"), { ok: true, value: 0 });
    assert.deepEqual(parseStrictInteger("42"), { ok: true, value: 42 });
  });

  it("returns null for empty input", () => {
    assert.deepEqual(parseStrictInteger(""), { ok: true, value: null });
    assert.deepEqual(parseStrictInteger("   "), { ok: true, value: null });
  });

  it("rejects non-integers, negatives, and malformed separators", () => {
    assert.equal(parseStrictInteger("abc").ok, false);
    assert.equal(parseStrictInteger("-1").ok, false);
    assert.equal(parseStrictInteger("1,5").ok, false);
    assert.equal(parseStrictInteger("1.5").ok, false);
    assert.equal(parseStrictInteger("25.00").ok, false);
  });

  it("enforces min and max bounds", () => {
    assert.equal(parseStrictInteger("0", { min: 1 }).ok, false);
    assert.equal(parseStrictInteger("101", { min: 0, max: 100 }).ok, false);
    assert.deepEqual(parseStrictInteger("100", { min: 0, max: 100 }), {
      ok: true,
      value: 100,
    });
  });
});

describe("list parsing", () => {
  it("parses line-separated lists and returns null when empty", () => {
    assert.deepEqual(parseLineList("  Satu \n\nDua\r\n Tiga  "), [
      "Satu",
      "Dua",
      "Tiga",
    ]);
    assert.equal(parseLineList("   \n  "), null);
  });

  it("parses comma-separated lists and returns null when empty", () => {
    assert.deepEqual(parseCommaList(" Instagram, TikTok , , WhatsApp "), [
      "Instagram",
      "TikTok",
      "WhatsApp",
    ]);
    assert.equal(parseCommaList(" , , "), null);
  });
});

describe("formatting", () => {
  it("formats rupiah values and falls back to Belum diisi", () => {
    assert.equal(formatRupiah(null), "Belum diisi");
    assert.equal(formatRupiah(undefined), "Belum diisi");
    assert.equal(formatRupiah(25000), "Rp 25.000");
    assert.equal(formatRupiah(0), "Rp 0");
  });

  it("formats dates in Indonesian locale without shifting YYYY-MM-DD", () => {
    assert.equal(formatDateId(null), "Belum diisi");
    assert.equal(formatDateId(""), "Belum diisi");
    assert.equal(formatDateId("bukan-tanggal"), "Belum diisi");
    assert.equal(formatDateId("2026-01-15"), "15 Januari 2026");
    assert.equal(formatDateId("2026-02-29"), "Belum diisi");
    assert.match(formatDateId("2026-05-03T10:30:00Z"), /2026/);
  });
});

describe("status labels", () => {
  it("maps every brief status to its Indonesian label", () => {
    const expected: Record<BriefStatus, string> = {
      draf: "Draf",
      menunggu: "Menunggu persetujuan",
      perlu_revisi: "Perlu revisi",
      disetujui: "Disetujui",
      ditolak: "Ditolak",
      digantikan: "Digantikan",
    };
    for (const [status, label] of Object.entries(expected)) {
      assert.equal(getBriefStatusLabel(status as BriefStatus), label);
    }
  });
});

describe("permission helpers", () => {
  it("checks profile and campaign permissions by role", () => {
    assert.equal(canEditProfile("owner"), true);
    assert.equal(canEditProfile("kreatif"), false);
    assert.equal(canCreateCampaign("kreatif"), true);
    assert.equal(canCreateCampaign("owner"), false);
    assert.equal(canUseChat("owner"), false);
    assert.equal(canUseChat("kreatif"), true);
    assert.equal(canUseChat("marketing"), true);
    assert.equal(canUseChat("sales"), true);
  });

  it("checks canEditBrief", () => {
    assert.equal(canEditBrief("kreatif", "draf"), true);
    assert.equal(canEditBrief("kreatif", "perlu_revisi"), true);
    assert.equal(canEditBrief("kreatif", "menunggu"), false);
    assert.equal(canEditBrief("kreatif", "disetujui"), false);
    assert.equal(canEditBrief("owner", "draf"), false);
  });

  it("checks canCreateVersion", () => {
    assert.equal(canCreateVersion("kreatif", "disetujui"), true);
    assert.equal(canCreateVersion("kreatif", "ditolak"), true);
    assert.equal(canCreateVersion("kreatif", "digantikan"), true);
    assert.equal(canCreateVersion("kreatif", "draf"), false);
    assert.equal(canCreateVersion("kreatif", "menunggu"), false);
    assert.equal(canCreateVersion("kreatif", "perlu_revisi"), false);
    assert.equal(canCreateVersion("owner", "disetujui"), false);
  });

  it("checks canDecide", () => {
    assert.equal(canDecide("owner", "menunggu"), true);
    assert.equal(canDecide("owner", "draf"), false);
    assert.equal(canDecide("owner", "disetujui"), false);
    assert.equal(canDecide("kreatif", "menunggu"), false);
  });
});

describe("diffProfileForm", () => {
  it("returns empty changes when nothing changed", () => {
    const original = {
      nama: "Kopi Nusantara",
      produk: [{ nama: "Espresso", harga_normal: 25000 }],
      pembeli_utama: "Pekerja kantor",
      gaya_bahasa: "Santai",
      batas_diskon_persen: 20,
      manfaat_boleh_diklaim: ["Biji segar"],
      kata_terlarang: ["Murahan"],
      no_wa: "628123456789",
      url_halaman: "https://kopi.example.com",
    };
    const draft = profileToFormState(original);
    const result = diffProfileForm(original, draft);
    assert.deepEqual(result.errors, {});
    assert.deepEqual(result.changes, {});
    assert.equal(hasChanges(result.changes), false);
  });

  it("sends only changed fields, clears empty values and empty lists to null", () => {
    const original = {
      nama: "Kopi Nusantara",
      produk: [{ nama: "Espresso", harga_normal: 25000 }],
      pembeli_utama: "Pekerja kantor",
      gaya_bahasa: "Santai",
      batas_diskon_persen: 20,
      manfaat_boleh_diklaim: ["Biji segar"],
      kata_terlarang: ["Murahan"],
      no_wa: "628123456789",
      url_halaman: null,
    };
    const draft = {
      ...profileToFormState(original),
      nama: "  ",
      batas_diskon_persen: "15",
      manfaat_boleh_diklaim: "\n  \n",
      produk: [
        { nama: "Espresso", harga_normal: "30.000" },
        { nama: "   ", harga_normal: "" },
      ],
    };
    const result = diffProfileForm(original, draft);
    assert.deepEqual(result.errors, {});
    assert.deepEqual(result.changes, {
      nama: null,
      batas_diskon_persen: 15,
      manfaat_boleh_diklaim: null,
      produk: [{ nama: "Espresso", harga_normal: 30000 }],
    });
  });

  it("reports validation errors for invalid discount or product rows", () => {
    const result = diffProfileForm(null, {
      ...profileToFormState(null),
      batas_diskon_persen: "1,5",
      produk: [{ nama: "", harga_normal: "25000" }],
    });
    assert.ok(result.errors.batas_diskon_persen);
    assert.ok(result.errors.produk);
  });
});

describe("diffBriefForm", () => {
  it("returns only changed fields and converts cleared fields and channel to null", () => {
    const original = {
      nama_campaign: "Promo Awal Tahun",
      tujuan: "Naikkan order",
      audiens: "Pemuda",
      produk: "Latte",
      harga_normal: 30000,
      diskon_persen: 10,
      diskon_sales_maks_persen: 15,
      kode_promo: "AWAL10",
      channel: ["Instagram", "WhatsApp"],
      anggaran_rupiah: 500000,
      tanggal_mulai: "2026-01-01",
      tanggal_selesai: "2026-01-31",
      target_reach: 10000,
      target_klik_wa: 200,
      target_order: 50,
    };
    const draft = {
      ...briefToFormState(original),
      harga_normal: "35.000",
      diskon_persen: "0",
      kode_promo: "",
      channel: " , ",
      target_order: "75",
    };
    const result = diffBriefForm(original, draft);
    assert.deepEqual(result.errors, {});
    assert.deepEqual(result.changes, {
      harga_normal: 35000,
      diskon_persen: 0,
      kode_promo: null,
      channel: null,
      target_order: 75,
    });
  });

  it("rejects invalid integers and dates", () => {
    const result = diffBriefForm(null, {
      ...briefToFormState(null),
      harga_normal: "0",
      diskon_persen: "-1",
      anggaran_rupiah: "abc",
      tanggal_mulai: "2026-13-01",
    });
    assert.ok(result.errors.harga_normal);
    assert.ok(result.errors.diskon_persen);
    assert.ok(result.errors.anggaran_rupiah);
    assert.ok(result.errors.tanggal_mulai);
  });
});

describe("getQueueItemPath", () => {
  it("builds the target path for each queue item kind", () => {
    assert.equal(
      getQueueItemPath("ws_1", { jenis: "profil", campaign_id: null }),
      "/w/ws_1/live/profil",
    );
    assert.equal(
      getQueueItemPath("ws_1", { jenis: "brief", campaign_id: "cmp_1" }),
      "/w/ws_1/live/campaign/cmp_1",
    );
    assert.equal(
      getQueueItemPath("ws_1", { jenis: "caption", campaign_id: "cmp_1" }),
      "/w/ws_1/live/campaign/cmp_1?tab=konten",
    );
    assert.equal(
      getQueueItemPath("ws_1", { jenis: "pesan", campaign_id: "cmp_1" }),
      "/w/ws_1/live/campaign/cmp_1?tab=pelanggan",
    );
  });

  it("returns null when a non-profile item has no campaign_id", () => {
    assert.equal(
      getQueueItemPath("ws_1", { jenis: "brief", campaign_id: null }),
      null,
    );
    assert.equal(
      getQueueItemPath("ws_1", { jenis: "caption", campaign_id: null }),
      null,
    );
    assert.equal(
      getQueueItemPath("ws_1", { jenis: "pesan", campaign_id: null }),
      null,
    );
    assert.equal(
      getQueueItemPath("ws_1", { jenis: "brief", campaign_id: "" }),
      null,
    );
  });
});

describe("getSafeHttpUrl", () => {
  it("allows only http and https URLs", () => {
    assert.equal(getSafeHttpUrl("https://example.com/a"), "https://example.com/a");
    assert.equal(getSafeHttpUrl("http://example.com"), "http://example.com/");
    assert.equal(getSafeHttpUrl("javascript:alert(1)"), null);
    assert.equal(getSafeHttpUrl("data:text/html,hi"), null);
    assert.equal(getSafeHttpUrl("/relative"), null);
    assert.equal(getSafeHttpUrl(null), null);
  });
});

describe("pickCampaignBriefSource", () => {
  const sampleBrief: BriefResponse = {
    id: "brf_1",
    campaign_id: "cmp_1",
    versi: 2,
    status: "draf",
    isi: {},
    hitungan: {
      harga_promo: null,
      batas_diskon_persen: 20,
      bagian_kosong: [],
      bisa_diajukan: false,
    },
    catatan: null,
    diputuskan_oleh: null,
    diputuskan_pada: null,
  };

  it("prefers brief_dikerjakan, then brief_aktif, then brief_terakhir id", () => {
    const activeBrief: BriefResponse = { ...sampleBrief, id: "brf_active", status: "disetujui" };
    const withBoth: CampaignResponse = {
      id: "cmp_1",
      nama: "Test",
      dibuat_pada: "2026-01-01T00:00:00Z",
      brief_terakhir: { id: "brf_1", versi: 2, status: "draf" },
      brief_aktif: activeBrief,
      brief_dikerjakan: sampleBrief,
    };
    assert.deepEqual(pickCampaignBriefSource(withBoth), {
      kind: "inline",
      brief: sampleBrief,
    });
    assert.deepEqual(
      pickCampaignBriefSource({ ...withBoth, brief_dikerjakan: null }),
      { kind: "inline", brief: activeBrief },
    );
    assert.deepEqual(
      pickCampaignBriefSource({
        ...withBoth,
        brief_dikerjakan: null,
        brief_aktif: null,
      }),
      { kind: "fetch", id: "brf_1" },
    );
    assert.deepEqual(
      pickCampaignBriefSource({
        ...withBoth,
        brief_dikerjakan: null,
        brief_aktif: null,
        brief_terakhir: null,
      }),
      { kind: "none" },
    );
  });
});
