import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  BANNED_SUGGESTIONS,
  createSetupDraft,
  DISCOUNT_OPTIONS,
  isQuestionAnswered,
  isSetupPending,
  wasSetupOpened,
  isValidWhatsApp,
  matchTone,
  normalizeWebUrl,
  parseSetupScreen,
  markSetupOpened,
  resumeScreen,
  SETUP_QUESTIONS,
  setupChanges,
  TONE_OPTIONS,
} from "./setup.ts";
import type { ProfileContent, ProfileResponse } from "./types.ts";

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

const COMPLETE_CONTENT: ProfileContent = {
  nama: "Kopi Nusantara",
  produk: [{ nama: "Espresso", harga_normal: 25000 }],
  pembeli_utama: "Pekerja kantor",
  gaya_bahasa: TONE_OPTIONS[0].text,
  batas_diskon_persen: 10,
  manfaat_boleh_diklaim: ["Biji segar"],
  kata_terlarang: ["termurah"],
  no_wa: "0812 3456 7890",
};

const originalWindow = globalThis.window;

afterEach(() => {
  if (originalWindow === undefined) {
    Reflect.deleteProperty(globalThis, "window");
  } else {
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  }
});

describe("setup constants and helpers", () => {
  it("keeps question order, discount options, and banned suggestions", () => {
    assert.deepEqual(SETUP_QUESTIONS, [
      "usaha",
      "pembeli",
      "diskon",
      "whatsapp",
      "janji",
    ]);
    assert.deepEqual(DISCOUNT_OPTIONS, [0, 5, 10, 15, 20]);
    assert.deepEqual(BANNED_SUGGESTIONS, [
      "termurah",
      "nomor satu",
      "100% aman",
      "dijamin sembuh",
      "tanpa efek samping",
    ]);
  });

  it("matches tone options after trimming and returns null otherwise", () => {
    assert.equal(matchTone(`  ${TONE_OPTIONS[0].text}  `), "santai");
    assert.equal(matchTone(TONE_OPTIONS[1].text), "ramah");
    assert.equal(matchTone(TONE_OPTIONS[2].text), "resmi");
    assert.equal(matchTone("Gaya bahasa bebas"), null);
    assert.equal(matchTone(""), null);
    assert.equal(matchTone(null), null);
  });

  it("parses valid setup screens and ignores invalid values", () => {
    assert.equal(parseSetupScreen("web"), "web");
    assert.equal(parseSetupScreen("diskon"), "diskon");
    assert.equal(parseSetupScreen("ringkasan"), "ringkasan");
    assert.equal(parseSetupScreen("campaign"), "campaign");
    assert.equal(parseSetupScreen("unknown"), null);
    assert.equal(parseSetupScreen(null), null);
  });

  it("adds https:// when web URL has no scheme", () => {
    assert.equal(normalizeWebUrl("toko.id"), "https://toko.id");
    assert.equal(normalizeWebUrl(" http://toko.id "), "http://toko.id");
    assert.equal(normalizeWebUrl("https://toko.id"), "https://toko.id");
    assert.equal(normalizeWebUrl("   "), "");
  });
});

describe("isSetupPending, isQuestionAnswered, and resumeScreen", () => {
  it("treats missing profile and version 1 draft as pending, confirmed and version 2 draft as done", () => {
    assert.equal(isSetupPending(null), true);
    assert.equal(isSetupPending(makeProfile({ versi: 1, status: "draf" })), true);
    assert.equal(
      isSetupPending(makeProfile({ versi: 1, status: "dikonfirmasi" })),
      false,
    );
    assert.equal(isSetupPending(makeProfile({ versi: 2, status: "draf" })), false);
  });

  it("treats 0% discount and empty arrays as answered, null as unanswered", () => {
    assert.equal(isQuestionAnswered("diskon", { batas_diskon_persen: 0 }), true);
    assert.equal(isQuestionAnswered("diskon", { batas_diskon_persen: null }), false);
    assert.equal(isQuestionAnswered("diskon", {}), false);

    assert.equal(
      isQuestionAnswered("janji", {
        manfaat_boleh_diklaim: [],
        kata_terlarang: [],
      }),
      true,
    );
    assert.equal(
      isQuestionAnswered("janji", {
        manfaat_boleh_diklaim: [],
        kata_terlarang: null,
      }),
      false,
    );
    assert.equal(
      isQuestionAnswered("janji", {
        manfaat_boleh_diklaim: null,
        kata_terlarang: [],
      }),
      false,
    );
  });

  it("checks usaha, pembeli, and whatsapp answered rules", () => {
    assert.equal(isQuestionAnswered("usaha", { nama: "Toko" }), false);
    assert.equal(isQuestionAnswered("usaha", { nama: " ", produk: [{ nama: "A" }] }), false);
    assert.equal(
      isQuestionAnswered("usaha", { nama: "Toko", produk: [{ nama: "A" }] }),
      true,
    );
    assert.equal(
      isQuestionAnswered("pembeli", { pembeli_utama: "Ibu", gaya_bahasa: " " }),
      false,
    );
    assert.equal(
      isQuestionAnswered("pembeli", { pembeli_utama: "Ibu", gaya_bahasa: "Ramah" }),
      true,
    );
    assert.equal(isQuestionAnswered("whatsapp", { no_wa: "" }), false);
    assert.equal(isQuestionAnswered("whatsapp", { no_wa: "081234567890" }), true);
  });

  it("computes the resume screen properly", () => {
    assert.equal(resumeScreen(null), "web");
    assert.equal(
      resumeScreen(makeProfile({ versi: 1, status: "dikonfirmasi" })),
      "campaign",
    );
    assert.equal(
      resumeScreen(makeProfile({ versi: 2, status: "draf" })),
      "campaign",
    );
    assert.equal(resumeScreen(makeProfile({ isi: {} })), "usaha");
    assert.equal(
      resumeScreen(
        makeProfile({
          isi: {
            nama: "Kopi",
            produk: [{ nama: "Latte" }],
          },
        }),
      ),
      "pembeli",
    );
    assert.equal(resumeScreen(makeProfile({ isi: COMPLETE_CONTENT })), "ringkasan");
  });
});

describe("createSetupDraft", () => {
  it("uses defaults only when profile has no value yet", () => {
    const emptyDraft = createSetupDraft({}, { nama: "Default Co", no_wa: "081234567890" });
    assert.equal(emptyDraft.nama, "Default Co");
    assert.equal(emptyDraft.no_wa, "081234567890");
    assert.deepEqual(emptyDraft.produk, [{ nama: "", harga_normal: "" }]);
    assert.equal(emptyDraft.manfaat_tidak_ada, false);
    assert.equal(emptyDraft.kata_tidak_ada, false);

    const filledDraft = createSetupDraft(
      {
        nama: "Profil Co",
        no_wa: "085512345678",
        batas_diskon_persen: 0,
        manfaat_boleh_diklaim: [],
        kata_terlarang: ["Termurah", "ajaib"],
      },
      { nama: "Default Co", no_wa: "081234567890" },
    );
    assert.equal(filledDraft.nama, "Profil Co");
    assert.equal(filledDraft.no_wa, "085512345678");
    assert.equal(filledDraft.batas_diskon_persen, "0");
    assert.equal(filledDraft.manfaat_tidak_ada, true);
    assert.deepEqual(filledDraft.kata_saran, ["termurah"]);
    assert.equal(filledDraft.kata_lain, "ajaib");
    assert.equal(filledDraft.kata_tidak_ada, false);
  });
});

describe("setupChanges", () => {
  it("returns empty changes when answers are unchanged", () => {
    const draft = createSetupDraft(COMPLETE_CONTENT);
    for (const question of SETUP_QUESTIONS) {
      const result = setupChanges(question, draft, COMPLETE_CONTENT);
      assert.deepEqual(result.errors, {}, `errors for ${question}`);
      assert.deepEqual(result.changes, {}, `changes for ${question}`);
    }
  });

  it("keeps janji unchanged when kata_terlarang order differs between suggestions and custom lines", () => {
    const isi: ProfileContent = {
      manfaat_boleh_diklaim: [],
      kata_terlarang: ["ajaib", "termurah"],
    };
    const draft = createSetupDraft(isi);
    const result = setupChanges("janji", draft, isi);
    assert.deepEqual(result.errors, {});
    assert.deepEqual(result.changes, {});
  });

  it("validates usaha required messages, empty rows, price without name, and limits", () => {
    const base = createSetupDraft({});

    const emptyResult = setupChanges(
      "usaha",
      { ...base, nama: "  ", produk: [{ nama: " ", harga_normal: "" }] },
      {},
    );
    assert.equal(emptyResult.errors.nama, "Isi nama usaha Anda.");
    assert.equal(emptyResult.errors.produk, "Isi minimal satu produk.");

    const missingProductName = setupChanges(
      "usaha",
      { ...base, nama: "Toko", produk: [{ nama: "", harga_normal: "15000" }] },
      {},
    );
    assert.equal(missingProductName.errors.produk, "Isi nama produknya.");

    const exactly100 = setupChanges(
      "usaha",
      {
        ...base,
        nama: "a".repeat(100),
        produk: [{ nama: "b".repeat(100), harga_normal: "25.000" }],
      },
      {},
    );
    assert.deepEqual(exactly100.errors, {});
    assert.deepEqual(exactly100.changes, {
      nama: "a".repeat(100),
      produk: [{ nama: "b".repeat(100), harga_normal: 25000 }],
    });

    const over100 = setupChanges(
      "usaha",
      {
        ...base,
        nama: "a".repeat(101),
        produk: [{ nama: "b".repeat(101), harga_normal: "" }],
      },
      {},
    );
    assert.equal(over100.errors.nama, "Maksimal 100 karakter.");
    assert.equal(over100.errors.produk, "Maksimal 100 karakter.");

    const twentyProducts = Array.from({ length: 20 }, (_, i) => ({
      nama: `Produk ${i + 1}`,
      harga_normal: "",
    }));
    assert.deepEqual(
      setupChanges("usaha", { ...base, nama: "Toko", produk: twentyProducts }, {}).errors,
      {},
    );

    const twentyOneProducts = [
      ...twentyProducts,
      { nama: "Produk 21", harga_normal: "" },
    ];
    assert.equal(
      setupChanges("usaha", { ...base, nama: "Toko", produk: twentyOneProducts }, {})
        .errors.produk,
      "Maksimal 20 isian.",
    );

    const invalidPrice = setupChanges(
      "usaha",
      { ...base, nama: "Toko", produk: [{ nama: "Kopi", harga_normal: "0" }] },
      {},
    );
    assert.ok(invalidPrice.errors.produk);

    const withBlankIgnored = setupChanges(
      "usaha",
      {
        ...base,
        nama: "Toko",
        produk: [
          { nama: "", harga_normal: "" },
          { nama: "Teh", harga_normal: "" },
        ],
      },
      {},
    );
    assert.deepEqual(withBlankIgnored.errors, {});
    assert.deepEqual(withBlankIgnored.changes.produk, [
      { nama: "Teh", harga_normal: null },
    ]);
  });

  it("validates pembeli required messages and 500-char limits", () => {
    const base = createSetupDraft({});
    const empty = setupChanges(
      "pembeli",
      { ...base, pembeli_utama: "", gaya_bahasa: "  " },
      {},
    );
    assert.equal(empty.errors.pembeli_utama, "Isi siapa yang paling sering membeli.");
    assert.equal(empty.errors.gaya_bahasa, "Pilih cara menyapa pembeli.");

    const tooLong = setupChanges(
      "pembeli",
      { ...base, pembeli_utama: "a".repeat(501), gaya_bahasa: "b".repeat(501) },
      {},
    );
    assert.equal(tooLong.errors.pembeli_utama, "Maksimal 500 karakter.");
    assert.equal(tooLong.errors.gaya_bahasa, "Maksimal 500 karakter.");
  });

  it("validates diskon whole number from 0 to 100", () => {
    const base = createSetupDraft({});
    assert.equal(
      setupChanges("diskon", { ...base, batas_diskon_persen: "" }, {}).errors
        .batas_diskon_persen,
      "Pilih atau isi batas diskon.",
    );
    assert.deepEqual(
      setupChanges("diskon", { ...base, batas_diskon_persen: "0" }, {}),
      { changes: { batas_diskon_persen: 0 }, errors: {} },
    );
    assert.deepEqual(
      setupChanges("diskon", { ...base, batas_diskon_persen: "100" }, {}),
      { changes: { batas_diskon_persen: 100 }, errors: {} },
    );
    assert.ok(
      setupChanges("diskon", { ...base, batas_diskon_persen: "101" }, {}).errors
        .batas_diskon_persen,
    );
    assert.ok(
      setupChanges("diskon", { ...base, batas_diskon_persen: "12,5" }, {}).errors
        .batas_diskon_persen,
    );
  });

  it("validates WhatsApp numbers and saves trimmed input", () => {
    assert.equal(isValidWhatsApp("0812-3456-7890"), true);
    assert.equal(isValidWhatsApp("+62 812 3456 7890"), true);
    assert.equal(isValidWhatsApp("12345"), false);

    const base = createSetupDraft({});
    assert.equal(
      setupChanges("whatsapp", { ...base, no_wa: "" }, {}).errors.no_wa,
      "Isi nomor WhatsApp.",
    );
    assert.equal(
      setupChanges("whatsapp", { ...base, no_wa: "12345" }, {}).errors.no_wa,
      "Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.",
    );
    assert.deepEqual(
      setupChanges("whatsapp", { ...base, no_wa: "  0812-3456-7890  " }, {}),
      { changes: { no_wa: "0812-3456-7890" }, errors: {} },
    );
    assert.deepEqual(
      setupChanges("whatsapp", { ...base, no_wa: " +62 812 3456 7890 " }, {}),
      { changes: { no_wa: "+62 812 3456 7890" }, errors: {} },
    );
  });

  it("validates janji, Tidak ada, deduplication, and limits", () => {
    const base = createSetupDraft({});
    const empty = setupChanges("janji", base, {});
    assert.equal(
      empty.errors.manfaat_boleh_diklaim,
      "Isi satu poin, atau pilih Tidak ada.",
    );
    assert.equal(
      empty.errors.kata_terlarang,
      "Isi satu poin, atau pilih Tidak ada.",
    );

    const noneFromNull = setupChanges(
      "janji",
      { ...base, manfaat_tidak_ada: true, kata_tidak_ada: true },
      {},
    );
    assert.deepEqual(noneFromNull.errors, {});
    assert.deepEqual(noneFromNull.changes, {
      manfaat_boleh_diklaim: [],
      kata_terlarang: [],
    });

    const noneFromEmpty = setupChanges(
      "janji",
      { ...base, manfaat_tidak_ada: true, kata_tidak_ada: true },
      { manfaat_boleh_diklaim: [], kata_terlarang: [] },
    );
    assert.deepEqual(noneFromEmpty.errors, {});
    assert.deepEqual(noneFromEmpty.changes, {});

    const deduped = setupChanges(
      "janji",
      {
        ...base,
        manfaat_boleh_diklaim: "Segar\nsegar\nWangi",
        kata_saran: ["termurah"],
        kata_lain: "TERMURAH\najaib\nAjaib",
      },
      {},
    );
    assert.deepEqual(deduped.errors, {});
    assert.deepEqual(deduped.changes, {
      manfaat_boleh_diklaim: ["Segar", "Wangi"],
      kata_terlarang: ["termurah", "ajaib"],
    });

    const overItemLimit = setupChanges(
      "janji",
      {
        ...base,
        manfaat_boleh_diklaim: Array.from({ length: 31 }, (_, i) => `P${i}`).join("\n"),
        kata_tidak_ada: true,
      },
      {},
    );
    assert.equal(overItemLimit.errors.manfaat_boleh_diklaim, "Maksimal 30 isian.");

    const overCharLimit = setupChanges(
      "janji",
      {
        ...base,
        manfaat_boleh_diklaim: "x".repeat(101),
        kata_tidak_ada: true,
      },
      {},
    );
    assert.equal(overCharLimit.errors.manfaat_boleh_diklaim, "Maksimal 100 karakter.");
  });
});

describe("markSetupOpened and wasSetupOpened", () => {
  it("stores and reads the postponed flag safely", () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => {
            store.set(key, value);
          },
        },
      },
      configurable: true,
      writable: true,
    });

    assert.equal(wasSetupOpened("ws_1"), false);
    markSetupOpened("ws_1");
    assert.equal(store.get("fk_setup_opened:ws_1"), "1");
    assert.equal(wasSetupOpened("ws_1"), true);
    assert.equal(wasSetupOpened("ws_2"), false);
  });

  it("handles missing window and throwing localStorage without throwing", () => {
    Reflect.deleteProperty(globalThis, "window");
    assert.equal(wasSetupOpened("ws_1"), false);
    assert.doesNotThrow(() => markSetupOpened("ws_1"));

    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: {
          getItem: () => {
            throw new Error("blocked");
          },
          setItem: () => {
            throw new Error("blocked");
          },
        },
      },
      configurable: true,
      writable: true,
    });
    assert.equal(wasSetupOpened("ws_1"), false);
    assert.doesNotThrow(() => markSetupOpened("ws_1"));
  });
});
