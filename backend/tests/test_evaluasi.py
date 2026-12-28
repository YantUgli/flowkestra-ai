"""Tes integrasi GET /campaign/{campaign_id}/evaluasi."""
import json
import uuid
from datetime import datetime, time, timedelta, timezone

import pytest
from conftest import sql
from fastapi.testclient import TestClient

from app.aturan.waktu import today_wib
from app.main import app

CLIENT = TestClient(app)


def _brief_payload(start, end, promo="GLOW10", reach=20000, klik_wa=400, order=40):
    return {
        "nama_campaign": "Promo Glowing",
        "tujuan": "Meningkatkan penjualan",
        "audiens": "Perempuan 20-35",
        "produk": "Serum",
        "harga_normal": 129000,
        "diskon_persen": 10,
        "diskon_sales_maks_persen": 15,
        "kode_promo": promo,
        "channel": ["instagram", "whatsapp"],
        "anggaran_rupiah": 1000000,
        "tanggal_mulai": start.isoformat(),
        "tanggal_selesai": end.isoformat(),
        "target_reach": reach,
        "target_klik_wa": klik_wa,
        "target_order": order,
    }


def approve_brief(room, start, end, promo="GLOW10", reach=20000, klik_wa=400, order=40):
    sql(
        "update brief set status = 'disetujui', isi = cast(:isi as jsonb),"
        " diputuskan_oleh = :u, diputuskan_pada = now() where id = :id",
        isi=json.dumps(_brief_payload(start, end, promo, reach, klik_wa, order)),
        u=room.users["owner"],
        id=room.brief,
    )


def add_draft_brief(room, start, end, promo="DRAF99", reach=1, klik_wa=1, order=1, version=2):
    sql(
        "insert into brief (campaign_id, versi, profil_id, status, isi)"
        " values (:c, :v, :p, 'draf', cast(:isi as jsonb))",
        c=room.campaign,
        v=version,
        p=room.profile,
        isi=json.dumps(_brief_payload(start, end, promo, reach, klik_wa, order)),
    )


def add_metric(campaign_id, day, reach, source="csv"):
    sql(
        "insert into metrik (campaign_id, tanggal, sumber, reach) values (:c, :d, :s, :r)",
        c=campaign_id, d=day, s=source, r=reach,
    )


def add_link(campaign_id, purpose="whatsapp", channel="instagram"):
    code = f"{purpose[:2]}-{uuid.uuid4().hex[:8]}"
    url = "https://wa.me/6281234567890" if purpose == "whatsapp" else "https://example.com/produk"
    return sql(
        "insert into tautan (campaign_id, kode, kanal, tujuan, url)"
        " values (:c, :k, :ch, :t, :u) returning id",
        c=campaign_id, k=code, ch=channel, t=purpose, u=url,
    )[0].id


def add_visit(link_id, at_utc: datetime):
    sql("insert into kunjungan (tautan_id, pada) values (:l, :at)", l=link_id, at=at_utc)


def add_customer(company_id, phone="6281234567890", name="Dewi"):
    return sql(
        "insert into pelanggan (perusahaan_id, nama, no_hp) values (:c, :n, :p) returning id",
        c=company_id, n=name, p=phone,
    )[0].id


def add_order(company_id, customer_id, number, day, product, total, promo_code=None):
    sql(
        "insert into pesanan (perusahaan_id, pelanggan_id, nomor, tanggal, produk, jumlah, total, kode_promo)"
        " values (:c, :cu, :n, :d, :pr, 1, :t, :kp)",
        c=company_id, cu=customer_id, n=number, d=day, pr=product, t=total, kp=promo_code,
    )


def fetch(room, role="owner", campaign_id=None):
    target = campaign_id or room.campaign
    return CLIENT.get(f"/api/v1/campaign/{target}/evaluasi", headers=room.headers[role])


def test_token_is_required(room):
    assert CLIENT.get(f"/api/v1/campaign/{room.campaign}/evaluasi").status_code == 401


@pytest.mark.parametrize("role", ["owner", "kreatif", "marketing", "sales"])
def test_all_roles_may_read_evaluation(room, role):
    end = today_wib() - timedelta(days=1)
    start = end - timedelta(days=6)
    approve_brief(room, start, end)
    response = fetch(room, role=role)
    assert response.status_code == 200
    assert response.json()["campaign_id"] == str(room.campaign)


def test_unknown_and_other_company_campaign_return_404(room, make_room):
    other = make_room()
    end = today_wib() - timedelta(days=1)
    approve_brief(other, end - timedelta(days=3), end)
    for target in (uuid.uuid4(), other.campaign):
        response = fetch(room, campaign_id=target)
        assert (response.status_code, response.json()["error"]["kode"]) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")


def test_requires_approved_brief(room):
    response = fetch(room)
    assert response.status_code == 409
    assert response.json()["error"]["kode"] == "BRIEF_BELUM_DISETUJUI"
    assert response.json()["error"]["pesan"] == "Evaluasi membutuhkan brief yang sudah disetujui Owner."


def test_full_evaluation_numbers_and_shape(room):
    end = today_wib() - timedelta(days=1)
    start = end - timedelta(days=4)
    approve_brief(room, start, end, promo="GLOW10", reach=20000, klik_wa=2, order=1)
    add_metric(room.campaign, start, 10000, "csv")
    add_metric(room.campaign, end, 4200, "csv")
    wa_link = add_link(room.campaign, "whatsapp")
    add_visit(wa_link, datetime.combine(start, time(5, 0), tzinfo=timezone.utc))
    customer = add_customer(room.company)
    add_order(room.company, customer, "ORD-1", start, "Serum", 3430400, "GLOW10")
    add_order(room.company, customer, "ORD-1", start, "Toner", 4000000, "GLOW10")

    response = fetch(room)
    assert response.status_code == 200
    assert response.json() == {
        "campaign_id": str(room.campaign),
        "selesai": True,
        "tahap": [
            {"tahap": "TOFU", "ukuran": "reach", "target": 20000, "hasil": 14200, "status": "tidak_tercapai"},
            {"tahap": "MOFU", "ukuran": "klik_wa", "target": 2, "hasil": 1, "status": "tidak_tercapai"},
            {"tahap": "BOFU", "ukuran": "order", "target": 1, "hasil": 1, "status": "tercapai"},
        ],
        "omzet": 7430400,
        "penjelasan": None,
        "saran": None,
    }


def test_companies_are_isolated_with_same_promo_code(room, make_room):
    other = make_room()
    end = today_wib() - timedelta(days=1)
    start = end - timedelta(days=4)
    approve_brief(room, start, end, promo="GLOW10", reach=100, klik_wa=1, order=1)
    approve_brief(other, start, end, promo="GLOW10", reach=100, klik_wa=1, order=1)

    add_metric(other.campaign, start, 9000)
    other_wa = add_link(other.campaign, "whatsapp")
    add_visit(other_wa, datetime.combine(start, time(5, 0), tzinfo=timezone.utc))
    other_customer = add_customer(other.company)
    add_order(other.company, other_customer, "B-1", start, "Serum", 500000, "GLOW10")

    data = fetch(room).json()
    assert [s["hasil"] for s in data["tahap"]] == [None, None, None]
    assert data["omzet"] == 0


def test_period_borders_including_wib_utc_timestamps(room):
    end = today_wib() - timedelta(days=1)
    start = end - timedelta(days=3)
    approve_brief(room, start, end, promo="GLOW10", reach=1000, klik_wa=2, order=2)

    add_metric(room.campaign, start - timedelta(days=1), 999)
    add_metric(room.campaign, start, 100)
    add_metric(room.campaign, end, 200)
    add_metric(room.campaign, end + timedelta(days=1), 999)

    wa_link = add_link(room.campaign, "whatsapp")
    # 23:59:59 WIB sehari sebelum start = 16:59:59 UTC sehari sebelum start
    add_visit(wa_link, datetime.combine(start - timedelta(days=1), time(16, 59, 59), tzinfo=timezone.utc))
    # 00:00:00 WIB pada start = 17:00:00 UTC sehari sebelum start
    add_visit(wa_link, datetime.combine(start - timedelta(days=1), time(17, 0, 0), tzinfo=timezone.utc))
    # 23:59:59 WIB pada end = 16:59:59 UTC pada end
    add_visit(wa_link, datetime.combine(end, time(16, 59, 59), tzinfo=timezone.utc))
    # 00:00:00 WIB sehari sesudah end = 17:00:00 UTC pada end
    add_visit(wa_link, datetime.combine(end, time(17, 0, 0), tzinfo=timezone.utc))

    customer = add_customer(room.company)
    add_order(room.company, customer, "OUT-1", start - timedelta(days=1), "Serum", 999000, "GLOW10")
    add_order(room.company, customer, "IN-1", start, "Serum", 100000, "GLOW10")
    add_order(room.company, customer, "IN-2", end, "Serum", 200000, "GLOW10")
    add_order(room.company, customer, "OUT-2", end + timedelta(days=1), "Serum", 999000, "GLOW10")

    data = fetch(room).json()
    assert [s["hasil"] for s in data["tahap"]] == [300, 2, 2]
    assert data["omzet"] == 300000


def test_halaman_links_are_not_counted(room):
    end = today_wib() - timedelta(days=1)
    start = end - timedelta(days=2)
    approve_brief(room, start, end)
    page_link = add_link(room.campaign, "halaman")
    add_visit(page_link, datetime.combine(start, time(5, 0), tzinfo=timezone.utc))

    data = fetch(room).json()
    assert data["tahap"][1]["hasil"] is None
    assert data["tahap"][1]["status"] == "belum_bisa_dinilai"


def test_promo_code_ignores_case_and_spaces(room):
    end = today_wib() - timedelta(days=1)
    start = end - timedelta(days=2)
    approve_brief(room, start, end, promo="  Glow10  ", order=3)
    customer = add_customer(room.company)
    add_order(room.company, customer, "P-1", start, "Serum", 100000, "glow10")
    add_order(room.company, customer, "P-2", start, "Serum", 200000, " GLOW10 ")
    add_order(room.company, customer, "P-3", start, "Serum", 300000, "gLoW10")
    add_order(room.company, customer, "P-4", start, "Serum", 400000, "OTHER")
    add_order(room.company, customer, "P-5", start, "Serum", 500000, None)

    data = fetch(room).json()
    assert data["tahap"][2]["hasil"] == 3
    assert data["omzet"] == 600000


def test_null_versus_zero_for_each_stage(room):
    end = today_wib() - timedelta(days=1)
    start = end - timedelta(days=2)
    approve_brief(room, start, end, promo="GLOW10", reach=10, klik_wa=10, order=10)

    empty = fetch(room).json()
    assert [s["hasil"] for s in empty["tahap"]] == [None, None, None]
    assert [s["status"] for s in empty["tahap"]] == ["belum_bisa_dinilai"] * 3
    assert empty["omzet"] == 0

    add_metric(room.campaign, start, 0)
    wa_link = add_link(room.campaign, "whatsapp")
    add_visit(wa_link, datetime.combine(start - timedelta(days=2), time(5, 0), tzinfo=timezone.utc))
    customer = add_customer(room.company)
    add_order(room.company, customer, "Z-1", start, "Serum", 100000, "LAIN")

    zero = fetch(room).json()
    assert [s["hasil"] for s in zero["tahap"]] == [0, 0, 0]
    assert [s["status"] for s in zero["tahap"]] == ["tidak_tercapai"] * 3
    assert zero["omzet"] == 0


def test_running_campaign_judges_target_met_and_pending(room):
    end = today_wib()
    start = end - timedelta(days=2)
    approve_brief(room, start, end, promo="GLOW10", reach=100, klik_wa=5, order=2)
    add_metric(room.campaign, start, 100)
    wa_link = add_link(room.campaign, "whatsapp")
    add_visit(wa_link, datetime.combine(start, time(5, 0), tzinfo=timezone.utc))
    customer = add_customer(room.company)
    add_order(room.company, customer, "R-1", start, "Serum", 50000, "GLOW10")

    data = fetch(room).json()
    assert data["selesai"] is False
    assert [s["status"] for s in data["tahap"]] == ["tercapai", "belum_bisa_dinilai", "belum_bisa_dinilai"]


def test_draft_brief_is_ignored_when_approved_exists(room):
    end = today_wib() - timedelta(days=1)
    start = end - timedelta(days=2)
    approve_brief(room, start, end, promo="AKTIF10", reach=500, klik_wa=10, order=1)
    add_draft_brief(room, start - timedelta(days=10), end - timedelta(days=10), promo="DRAF99", reach=1, klik_wa=1, order=99)

    customer = add_customer(room.company)
    add_order(room.company, customer, "A-1", start, "Serum", 150000, "AKTIF10")
    add_order(room.company, customer, "D-1", start - timedelta(days=10), "Serum", 999000, "DRAF99")

    data = fetch(room).json()
    assert [s["target"] for s in data["tahap"]] == [500, 10, 1]
    assert data["tahap"][2]["hasil"] == 1
    assert data["omzet"] == 150000


def test_csv_and_instagram_on_same_date_uses_larger_value(room):
    end = today_wib() - timedelta(days=1)
    start = end - timedelta(days=3)
    approve_brief(room, start, end, reach=3200)
    add_metric(room.campaign, start, 1000, "csv")
    add_metric(room.campaign, start, 1500, "instagram")
    add_metric(room.campaign, start + timedelta(days=1), 800, "csv")
    add_metric(room.campaign, start + timedelta(days=1), 300, "instagram")
    add_metric(room.campaign, start + timedelta(days=2), 500, "csv")
    add_metric(room.campaign, end, 400, "instagram")

    data = fetch(room).json()
    assert data["tahap"][0]["hasil"] == 3200
    assert data["tahap"][0]["status"] == "tercapai"
