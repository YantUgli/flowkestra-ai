import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildBlankBusinessWorkspace,
  extendIsoDate,
  makeInitials,
  summarizeSubscriptions,
} from "./subscriptions.ts";
import type { TenantSubscription } from "./types.ts";

describe("multi-business and subscription helpers", () => {
  it("extends ISO expiry dates reliably across month and year boundaries", () => {
    assert.equal(extendIsoDate("2027-01-15", 30), "2027-02-14");
    assert.equal(extendIsoDate("2026-12-28", 30), "2027-01-27");
  });

  it("summarizes active, pending verification, expiring/expired, and recurring totals", () => {
    const sample: TenantSubscription[] = [
      {
        id: "sub_1",
        businessId: "prs_1",
        namaPerusahaan: "Brand Contoh",
        emailPemilik: "owner@brand-contoh.example",
        paket: "multi_bisnis",
        jumlahBisnisMaks: 5,
        hargaBulananRupiah: 349000,
        status: "aktif",
        kedaluwarsaPada: "2027-02-01",
        pembayaranTerakhirPada: "2026-12-28",
      },
      {
        id: "sub_2",
        businessId: "prs_3",
        namaPerusahaan: "Studio Rona",
        emailPemilik: "tim@studio-rona.example",
        paket: "tunggal",
        jumlahBisnisMaks: 1,
        hargaBulananRupiah: 149000,
        status: "menunggu_verifikasi",
        kedaluwarsaPada: "2027-01-05",
        pembayaranTerakhirPada: null,
      },
      {
        id: "sub_3",
        businessId: "prs_4",
        namaPerusahaan: "Batik Senja",
        emailPemilik: "halo@batik-senja.example",
        paket: "tunggal",
        jumlahBisnisMaks: 1,
        hargaBulananRupiah: 149000,
        status: "kedaluwarsa",
        kedaluwarsaPada: "2026-12-20",
        pembayaranTerakhirPada: "2026-11-20",
      },
    ];
    const summary = summarizeSubscriptions(sample);
    assert.equal(summary.aktif, 1);
    assert.equal(summary.menungguBayar, 1);
    assert.equal(summary.perluTindakanExpired, 1);
    assert.equal(summary.totalTagihanAktifRupiah, 349000);
  });

  it("builds isolated blank multi-business workspaces with accurate initials and promo cap", () => {
    assert.equal(makeInitials("Brand Contoh"), "BC");
    assert.equal(makeInitials("Kopi Nusantara"), "KN");
    const ws = buildBlankBusinessWorkspace({
      id: "prs_new",
      nama: "Teh Melati",
      industri: "Minuman",
      produkUtama: "Teh Melati 500 ml",
      hargaNormalRupiah: 50000,
      batasDiskonPersen: 10,
    });
    assert.equal(ws.inisial, "TM");
    assert.equal(ws.briefs[0]?.hitungan.batas_diskon_persen, 10);
    assert.equal(ws.briefs[0]?.hitungan.harga_promo, 45000);
  });
});
