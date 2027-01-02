import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hasReason,
  REVISION_REASONS,
  summarizeBrief,
  toggleReason,
} from "./decision.ts";
import type { BriefResponse } from "./types.ts";

function makeBrief(overrides: {
  isi?: Partial<BriefResponse["isi"]>;
  hitungan?: Partial<BriefResponse["hitungan"]>;
} = {}): BriefResponse {
  return {
    id: "brf_1",
    campaign_id: "cmp_1",
    versi: 1,
    status: "menunggu",
    isi: { ...overrides.isi },
    hitungan: {
      harga_promo: null,
      batas_diskon_persen: null,
      bagian_kosong: [],
      bisa_diajukan: true,
      ...overrides.hitungan,
    },
    catatan: null,
    diputuskan_oleh: null,
    diputuskan_pada: null,
  };
}

describe("summarizeBrief", () => {
  it("builds all five rows in order with projection for a complete brief", () => {
    const brief = makeBrief({
      isi: {
        produk: "Kopi Arabika 250g",
        harga_normal: 129000,
        diskon_persen: 10,
        diskon_sales_maks_persen: 15,
        anggaran_rupiah: 500000,
        tanggal_mulai: "2027-01-18",
        tanggal_selesai: "2027-01-25",
        target_order: 60,
      },
      hitungan: {
        harga_promo: 116100,
        batas_diskon_persen: 15,
      },
    });

    const summary = summarizeBrief(brief);
    assert.deepEqual(summary.rows, [
      { label: "Menjual", value: "Kopi Arabika 250g" },
      { label: "Harga", value: "Rp 129.000 menjadi Rp 116.100" },
      {
        label: "Diskon",
        value: "10%, masih di bawah batas Anda 15%",
        note: "Sales boleh memberi sampai total 15%.",
      },
      { label: "Biaya", value: "Rp 500.000" },
      { label: "Waktu", value: "18 Januari 2027 sampai 25 Januari 2027" },
    ]);
    assert.equal(
      summary.projection,
      "Kalau target 60 order tercapai, penjualannya sekitar Rp 6.966.000.",
    );
  });

  it("uses Belum diisi when all fields are missing", () => {
    const summary = summarizeBrief(makeBrief());
    assert.deepEqual(summary.rows, [
      { label: "Menjual", value: "Belum diisi" },
      { label: "Harga", value: "Belum diisi" },
      { label: "Diskon", value: "Belum diisi" },
      { label: "Biaya", value: "Belum diisi" },
      { label: "Waktu", value: "Belum diisi" },
    ]);
    assert.equal(summary.projection, null);
  });

  it("treats blank product as Belum diisi", () => {
    const summary = summarizeBrief(makeBrief({ isi: { produk: "   " } }));
    assert.equal(summary.rows[0]?.value, "Belum diisi");
  });

  it("shows only normal price when promo price is missing or equal", () => {
    const noPromo = summarizeBrief(
      makeBrief({
        isi: { harga_normal: 129000 },
        hitungan: { harga_promo: null },
      }),
    );
    assert.equal(noPromo.rows[1]?.value, "Rp 129.000");

    const equalPromo = summarizeBrief(
      makeBrief({
        isi: { harga_normal: 129000 },
        hitungan: { harga_promo: 129000 },
      }),
    );
    assert.equal(equalPromo.rows[1]?.value, "Rp 129.000");
  });

  it("handles every discount comparison and sales max note variant", () => {
    const zero = summarizeBrief(
      makeBrief({
        isi: { diskon_persen: 0, diskon_sales_maks_persen: 0 },
        hitungan: { batas_diskon_persen: 15 },
      }),
    );
    assert.deepEqual(zero.rows[2], { label: "Diskon", value: "Tanpa diskon" });

    const zeroWithSales = summarizeBrief(
      makeBrief({
        isi: { diskon_persen: 0, diskon_sales_maks_persen: 10 },
        hitungan: { batas_diskon_persen: 15 },
      }),
    );
    assert.deepEqual(zeroWithSales.rows[2], {
      label: "Diskon",
      value: "Tanpa diskon",
      note: "Sales boleh memberi sampai total 10%.",
    });

    const below = summarizeBrief(
      makeBrief({
        isi: { diskon_persen: 10, diskon_sales_maks_persen: 10 },
        hitungan: { batas_diskon_persen: 15 },
      }),
    );
    assert.deepEqual(below.rows[2], {
      label: "Diskon",
      value: "10%, masih di bawah batas Anda 15%",
    });

    const equal = summarizeBrief(
      makeBrief({
        isi: { diskon_persen: 15, diskon_sales_maks_persen: 12 },
        hitungan: { batas_diskon_persen: 15 },
      }),
    );
    assert.deepEqual(equal.rows[2], {
      label: "Diskon",
      value: "15%, sama dengan batas Anda",
    });

    const above = summarizeBrief(
      makeBrief({
        isi: { diskon_persen: 20, diskon_sales_maks_persen: 25 },
        hitungan: { batas_diskon_persen: 15 },
      }),
    );
    assert.deepEqual(above.rows[2], {
      label: "Diskon",
      value: "20%, di atas batas Anda 15%",
      note: "Sales boleh memberi sampai total 25%.",
    });

    const noLimit = summarizeBrief(
      makeBrief({
        isi: { diskon_persen: 10 },
        hitungan: { batas_diskon_persen: null },
      }),
    );
    assert.deepEqual(noLimit.rows[2], { label: "Diskon", value: "10%" });
  });

  it("formats zero budget as Tanpa biaya", () => {
    const summary = summarizeBrief(makeBrief({ isi: { anggaran_rupiah: 0 } }));
    assert.equal(summary.rows[3]?.value, "Tanpa biaya");
  });

  it("formats same day once and single known date", () => {
    const sameDay = summarizeBrief(
      makeBrief({
        isi: { tanggal_mulai: "2027-01-18", tanggal_selesai: "2027-01-18" },
      }),
    );
    assert.equal(sameDay.rows[4]?.value, "18 Januari 2027");

    const startOnly = summarizeBrief(
      makeBrief({ isi: { tanggal_mulai: "2027-01-18", tanggal_selesai: null } }),
    );
    assert.equal(startOnly.rows[4]?.value, "18 Januari 2027");

    const endOnly = summarizeBrief(
      makeBrief({ isi: { tanggal_mulai: null, tanggal_selesai: "2027-01-25" } }),
    );
    assert.equal(endOnly.rows[4]?.value, "25 Januari 2027");

    const invalidStart = summarizeBrief(
      makeBrief({ isi: { tanggal_mulai: "bukan-tanggal", tanggal_selesai: "2027-01-25" } }),
    );
    assert.equal(invalidStart.rows[4]?.value, "25 Januari 2027");
  });

  it("omits projection when target is 0, null, or promo price is missing", () => {
    assert.equal(
      summarizeBrief(
        makeBrief({
          isi: { target_order: 0 },
          hitungan: { harga_promo: 116100 },
        }),
      ).projection,
      null,
    );
    assert.equal(
      summarizeBrief(
        makeBrief({
          isi: { target_order: null },
          hitungan: { harga_promo: 116100 },
        }),
      ).projection,
      null,
    );
    assert.equal(
      summarizeBrief(
        makeBrief({
          isi: { target_order: 60 },
          hitungan: { harga_promo: null },
        }),
      ).projection,
      null,
    );
  });

  it("formats thousands in target order projection", () => {
    const summary = summarizeBrief(
      makeBrief({
        isi: { target_order: 1000 },
        hitungan: { harga_promo: 50000 },
      }),
    );
    assert.equal(
      summary.projection,
      "Kalau target 1.000 order tercapai, penjualannya sekitar Rp 50.000.000.",
    );
  });
});

describe("REVISION_REASONS and toggleReason", () => {
  const first = REVISION_REASONS[0];
  const second = REVISION_REASONS[1];

  it("defines the four preset revision reasons", () => {
    assert.deepEqual(REVISION_REASONS, [
      "Diskon terlalu besar.",
      "Biaya terlalu tinggi.",
      "Tanggal kurang pas.",
      "Target terlalu tinggi.",
    ]);
  });

  it("adds a reason to an empty or whitespace note", () => {
    assert.equal(toggleReason("", first), first);
    assert.equal(toggleReason("   ", first), first);
    assert.equal(hasReason(first, first), true);
    assert.equal(hasReason("", first), false);
  });

  it("adds a reason after typed text on a new line", () => {
    assert.equal(
      toggleReason("Tolong tinjau lagi.", first),
      `Tolong tinjau lagi.\n${first}`,
    );
    assert.equal(
      toggleReason("Tolong tinjau lagi.\n", first),
      `Tolong tinjau lagi.\n${first}`,
    );
  });

  it("removes a reason from the middle and keeps typed text untouched", () => {
    const note = `  Catatan awal  \n${first}\n${second}`;
    assert.equal(toggleReason(note, first), `  Catatan awal  \n${second}`);
    assert.equal(hasReason(note, first), true);
    assert.equal(hasReason(`  Catatan awal  \n${second}`, first), false);
  });

  it("toggles a reason off when added twice", () => {
    const once = toggleReason("Catatan saya", first);
    assert.equal(once, `Catatan saya\n${first}`);
    const twice = toggleReason(once, first);
    assert.equal(twice, "Catatan saya");
  });
});
