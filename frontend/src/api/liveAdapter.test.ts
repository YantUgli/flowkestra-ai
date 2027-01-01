import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FlowkestraApiError } from "./client.ts";
import {
  countProfileEstimates,
  createEmptyLiveProfile,
  formatLiveApiError,
  formatProfileSourceLabel,
  isProfileEstimateSource,
  mapApiMessagesToUi,
  mapApiProfileToUi,
  mapApiQueueToDecisionItems,
  mapApiStageCardsToUi,
  mapProfileFieldPatchToApi,
} from "./liveAdapter.ts";

describe("liveAdapter", () => {
  it("detects and counts profile fields sourced from AI perkiraan", () => {
    assert.equal(isProfileEstimateSource("perkiraan"), true);
    assert.equal(isProfileEstimateSource("Perkiraan "), true);
    assert.equal(isProfileEstimateSource("https://contoh.id"), false);
    assert.equal(
      formatProfileSourceLabel("perkiraan"),
      "Perkiraan AI (cek Owner)",
    );

    const mapped = mapApiProfileToUi({
      id: "prf_1",
      versi: 1,
      status: "draf",
      dikonfirmasi_oleh: null,
      dikonfirmasi_pada: null,
      isi: {
        nama: "Kopi Senja",
        produk: [{ nama: "Es Kopi", harga_normal: 25000 }],
        pembeli_utama: "Pekerja kantoran",
        gaya_bahasa: "Santai",
        batas_diskon_persen: 15,
        manfaat_boleh_diklaim: ["Biji lokal"],
        kata_terlarang: ["termurah"],
        no_wa: "628123456789",
        url_halaman: "https://kopisenja.example",
      },
      sumber: {
        nama: "https://kopisenja.example",
        produk: "https://kopisenja.example",
        pembeli_utama: "perkiraan",
        gaya_bahasa: "perkiraan",
        batas_diskon_persen: "manual",
      },
    });

    assert.equal(countProfileEstimates(mapped.profile), 2);
    assert.equal(mapped.products.length, 1);
    assert.equal(mapped.products[0].batasDiskonPersen, 15);
    const buyersField = mapped.profile.bagian.find(
      (item) => item.kunci === "pembeli_utama",
    );
    assert.equal(buyersField?.sumberKode, "perkiraan");
    assert.equal(buyersField?.sumber, "Perkiraan AI (cek Owner)");
  });

  it("creates safe empty draft profile for PROFIL_TIDAK_DITEMUKAN", () => {
    const empty = createEmptyLiveProfile();
    assert.equal(empty.status, "draf");
    assert.equal(empty.versi, 0);
    assert.ok(empty.bagian.every((item) => item.nilai === "Belum diisi"));
    assert.equal(countProfileEstimates(empty), 0);
    assert.equal(
      empty.bagian.find((item) => item.kunci === "manfaat_boleh_diklaim")?.wajib,
      true,
    );
    assert.equal(
      empty.bagian.find((item) => item.kunci === "kata_terlarang")?.wajib,
      true,
    );
  });

  it("formats HALAMAN_TIDAK_TERBACA with clear recovery guidance", () => {
    const formatted = formatLiveApiError(
      new FlowkestraApiError(422, {
        kode: "HALAMAN_TIDAK_TERBACA",
        pesan: "Halaman belum bisa dibaca.",
        rincian: [],
      }),
    );
    assert.equal(formatted.kode, "HALAMAN_TIDAK_TERBACA");
    assert.ok(formatted.pesan.includes("HALAMAN_TIDAK_TERBACA"));
    assert.ok(formatted.pesan.includes("HTTPS"));
    assert.ok(formatted.pesan.includes("manual"));
  });

  it("maps profile field patches, chat choices, queue, and map stages cleanly", () => {
    assert.deepEqual(mapProfileFieldPatchToApi("batas_diskon_persen", "20%"), {
      batas_diskon_persen: 20,
    });
    assert.deepEqual(mapProfileFieldPatchToApi("kata_terlarang", "ajaib, gratis"), {
      kata_terlarang: ["ajaib", "gratis"],
    });

    const msgs = mapApiMessagesToUi([
      {
        id: "m1",
        dari: "ai",
        isi: "Apa tujuannya?",
        dibuat_pada: "2027-01-01T05:00:00Z",
        pilihan: ["Repeat order", "Pembeli baru"],
      },
    ]);
    assert.deepEqual(msgs[0].pilihan, ["Repeat order", "Pembeli baru"]);

    const queue = mapApiQueueToDecisionItems(
      [
        {
          id: "q1",
          jenis: "brief",
          judul: "Putuskan brief v1",
          status: "diajukan",
          alasan: "Menunggu Owner",
          campaign_id: "cmp_1",
        },
      ],
      "owner",
    );
    assert.equal(queue[0].href, "/persetujuan");
    assert.equal(queue[0].prioritas, "tinggi");

    const map = mapApiStageCardsToUi([
      {
        tahap: "TOFU",
        status: "ditahan",
        alasan: "Diskon melebihi brief",
        hasil: { ukuran: "reach", target: 20000, hasil: 5000, status: "tidak_tercapai" },
        aset: [{ id: "a1", jenis: "caption", status: "ditahan" }],
        tugas: [{ id: "t1", judul: "Tulis caption", peran: "marketing", status: "belum" }],
        tautan: [],
      },
    ]);
    assert.equal(map[0].tahap, "TOFU");
    assert.equal(map[0].target, 20000);
    assert.equal(map[0].kartu[0].alasanDitahan, "Diskon melebihi brief");
  });
});
