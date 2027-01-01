"""Tes peta campaign (GET /campaign/{id}/peta) dan aturan status kartunya."""
import json
import uuid
from datetime import datetime, time, timedelta, timezone

import pytest
from conftest import sql
from fastapi.testclient import TestClient

from app.api.peta import summarize_asset_status
from app.aturan.waktu import today_wib
from app.main import app

CLIENT = TestClient(app)

TWO_VIOLATIONS = [
    {"aturan": "P-01", "pesan": "Diskon 20% tidak sama dengan diskon campaign 10%"},
    {"aturan": "P-04", "pesan": "Kode GLOW99 tidak sama dengan kode promo GLOW10"},
]


def _brief_payload(start, end, promo="GLOW10", reach=20000, klik_wa=2, order=1):
    return {
        "nama_campaign": "Serum Januari",
        "tujuan": "Pelanggan lama membeli lagi",
        "audiens": "Perempuan 20-30 tahun",
        "produk": "Serum Contoh 30 ml",
        "harga_normal": 129_000,
        "diskon_persen": 10,
        "diskon_sales_maks_persen": 15,
        "kode_promo": promo,
        "channel": ["Instagram"],
        "anggaran_rupiah": 5_000_000,
        "tanggal_mulai": start.isoformat(),
        "tanggal_selesai": end.isoformat(),
        "target_reach": reach,
        "target_klik_wa": klik_wa,
        "target_order": order,
    }


def _approve_brief(room, start=None, end=None, reach=20000, klik_wa=2, order=1):
    end = end or (today_wib() - timedelta(days=1))
    start = start or (end - timedelta(days=4))
    sql(
        "update brief set status = 'disetujui', isi = cast(:isi as jsonb),"
        " diputuskan_oleh = :u, diputuskan_pada = now() where id = :id",
        isi=json.dumps(_brief_payload(start, end, reach=reach, klik_wa=klik_wa, order=order)),
        u=room.users["owner"],
        id=room.brief,
    )
    return start, end


def _replace_with_v2(room, start, end):
    sql(
        "update brief set status = 'digantikan', diputuskan_oleh = :u, diputuskan_pada = now() where id = :id",
        u=room.users["owner"],
        id=room.brief,
    )
    return sql(
        "insert into brief (campaign_id, versi, profil_id, status, isi, diputuskan_oleh, diputuskan_pada)"
        " values (:c, 2, :p, 'disetujui', cast(:isi as jsonb), :u, now()) returning id",
        c=room.campaign,
        p=room.profile,
        isi=json.dumps(_brief_payload(start, end)),
        u=room.users["owner"],
    )[0].id


def _add_customer(company_id, name="Dewi Rahayu", phone="6289876543210"):
    return sql(
        "insert into pelanggan (perusahaan_id, nama, no_hp, boleh_dihubungi)"
        " values (:c, :n, :p, true) returning id",
        c=company_id,
        n=name,
        p=phone,
    )[0].id


def _add_task(brief_id, role, stage, title, status="belum", detail="Rincian tugas."):
    return sql(
        "insert into tugas (brief_id, peran, tahap, judul, rincian, status)"
        " values (:b, :r, :t, :j, :d, :s) returning id",
        b=brief_id,
        r=role,
        t=stage,
        j=title,
        d=detail,
        s=status,
    )[0].id


def _add_asset(
    room,
    brief_id,
    kind="caption",
    status="lolos",
    content="Isi rahasia aset",
    customer_id=None,
    violations=None,
    created_at=None,
):
    if violations is None:
        violations = [{"aturan": "P-01", "pesan": "contoh"}] if status == "ditahan" else []
    approver = (
        room.users["marketing" if kind == "caption" else "sales"]
        if status in ("disetujui", "dipakai")
        else None
    )
    created = created_at or datetime.now(timezone.utc)
    return sql(
        "insert into aset (brief_id, jenis, pelanggan_id, isi, diskon_persen, status, pelanggaran,"
        " disetujui_oleh, disetujui_pada, dibuat_pada)"
        " values (:b, :j, :p, :i, 10, :s, cast(:v as jsonb), :u, case when :ok then now() end, :at)"
        " returning id",
        b=brief_id,
        j=kind,
        p=customer_id if kind == "pesan" else None,
        i=content,
        s=status,
        v=json.dumps(violations),
        u=approver,
        ok=status in ("disetujui", "dipakai"),
        at=created,
    )[0].id


def _add_link(campaign_id, code="abc12345", channel="instagram", purpose="whatsapp", url="https://wa.me/6281234567890"):
    return sql(
        "insert into tautan (campaign_id, kode, kanal, tujuan, url)"
        " values (:c, :k, :ch, :t, :u) returning id",
        c=campaign_id,
        k=code,
        ch=channel,
        t=purpose,
        u=url,
    )[0].id


def _fetch(room, role="owner", campaign_id=None):
    target = campaign_id or room.campaign
    return CLIENT.get(f"/api/v1/campaign/{target}/peta", headers=room.headers[role])


@pytest.mark.parametrize("statuses,expected", [
    ([], "belum_ada"),
    (["ditahan"], "ditahan"),
    (["lolos"], "lolos"),
    (["disetujui"], "disetujui"),
    (["dipakai"], "dipakai"),
    (["kedaluwarsa"], "kedaluwarsa"),
    (["kedaluwarsa", "dipakai"], "dipakai"),
    (["kedaluwarsa", "dipakai", "disetujui"], "disetujui"),
    (["kedaluwarsa", "dipakai", "disetujui", "lolos"], "lolos"),
    (["kedaluwarsa", "dipakai", "disetujui", "lolos", "ditahan"], "ditahan"),
    (["disetujui", "lolos", "kedaluwarsa"], "lolos"),
    (["dipakai", "ditahan", "disetujui"], "ditahan"),
])
def test_summarize_asset_status(statuses, expected):
    assert summarize_asset_status(statuses) == expected


def test_full_campaign_exact_json_roles_and_privacy(room):
    start, _ = _approve_brief(room, reach=20000, klik_wa=2, order=1)
    customer_name = "Dewi Rahayu"
    customer_phone = "6289876543210"
    message_text = "Halo Dewi Rahayu, teks pesan rahasia 987654"
    customer_id = _add_customer(room.company, name=customer_name, phone=customer_phone)

    tofu_task = _add_task(room.brief, "marketing", "tofu", "Tulis caption promo")
    mofu_sales_task = _add_task(room.brief, "sales", "mofu", "Jawab chat pelanggan")
    mofu_mkt_task = _add_task(room.brief, "marketing", "mofu", "Buat tautan campaign", status="selesai")
    bofu_task = _add_task(room.brief, "sales", "bofu", "Kirim pesan WhatsApp")

    t0 = datetime(2027, 1, 10, 1, 0, tzinfo=timezone.utc)
    t1 = datetime(2027, 1, 10, 2, 0, tzinfo=timezone.utc)
    t2 = datetime(2027, 1, 10, 3, 0, tzinfo=timezone.utc)
    t3 = datetime(2027, 1, 10, 4, 0, tzinfo=timezone.utc)

    old_held_caption = _add_asset(
        room,
        room.brief,
        kind="caption",
        status="ditahan",
        content="Caption lama rahasia 111",
        violations=[{"aturan": "P-01", "pesan": "Alasan lama"}],
        created_at=t0,
    )
    new_held_caption = _add_asset(
        room,
        room.brief,
        kind="caption",
        status="ditahan",
        content="Caption baru rahasia 222",
        violations=TWO_VIOLATIONS,
        created_at=t1,
    )
    approved_caption = _add_asset(
        room,
        room.brief,
        kind="caption",
        status="disetujui",
        content="Caption disetujui rahasia 333",
        created_at=t2,
    )
    used_message = _add_asset(
        room,
        room.brief,
        kind="pesan",
        status="dipakai",
        content=message_text,
        customer_id=customer_id,
        created_at=t3,
    )

    link_id = _add_link(room.campaign, code="abc12345", channel="instagram", purpose="whatsapp")
    sql(
        "insert into kunjungan (tautan_id, pada) values (:l, :at)",
        l=link_id,
        at=datetime.combine(start, time(5, 0), tzinfo=timezone.utc),
    )
    sql(
        "insert into metrik (campaign_id, tanggal, sumber, reach) values (:c, :d, 'csv', 14200)",
        c=room.campaign,
        d=start,
    )
    sql(
        "insert into pesanan (perusahaan_id, pelanggan_id, nomor, tanggal, produk, jumlah, total, kode_promo)"
        " values (:c, :cu, 'ORD-1', :d, 'Serum', 1, 116100, 'GLOW10')",
        c=room.company,
        cu=customer_id,
        d=start,
    )

    expected = [
        {
            "tahap": "TOFU",
            "status": "ditahan",
            "alasan": "; ".join(v["pesan"] for v in TWO_VIOLATIONS),
            "tugas": [{"id": str(tofu_task), "peran": "marketing", "judul": "Tulis caption promo", "status": "belum"}],
            "aset": [
                {"id": str(approved_caption), "jenis": "caption", "status": "disetujui"},
                {"id": str(new_held_caption), "jenis": "caption", "status": "ditahan"},
                {"id": str(old_held_caption), "jenis": "caption", "status": "ditahan"},
            ],
            "tautan": [],
            "hasil": {"ukuran": "reach", "target": 20000, "hasil": 14200, "status": "tidak_tercapai"},
        },
        {
            "tahap": "MOFU",
            "status": "dipakai",
            "alasan": None,
            "tugas": [
                {"id": str(mofu_mkt_task), "peran": "marketing", "judul": "Buat tautan campaign", "status": "selesai"},
                {"id": str(mofu_sales_task), "peran": "sales", "judul": "Jawab chat pelanggan", "status": "belum"},
            ],
            "aset": [],
            "tautan": [
                {
                    "id": str(link_id),
                    "kode": "abc12345",
                    "kanal": "instagram",
                    "tujuan": "whatsapp",
                    "url": "https://wa.me/6281234567890",
                    "kunjungan": 1,
                }
            ],
            "hasil": {"ukuran": "klik_wa", "target": 2, "hasil": 1, "status": "tidak_tercapai"},
        },
        {
            "tahap": "BOFU",
            "status": "dipakai",
            "alasan": None,
            "tugas": [{"id": str(bofu_task), "peran": "sales", "judul": "Kirim pesan WhatsApp", "status": "belum"}],
            "aset": [{"id": str(used_message), "jenis": "pesan", "status": "dipakai"}],
            "tautan": [],
            "hasil": {"ukuran": "order", "target": 1, "hasil": 1, "status": "tercapai"},
        },
    ]

    for role in ("owner", "kreatif", "marketing", "sales"):
        response = _fetch(room, role=role)
        assert response.status_code == 200
        assert response.json() == expected
        raw = response.text
        for secret in (
            customer_name,
            customer_phone,
            message_text,
            "Caption lama rahasia 111",
            "Caption baru rahasia 222",
            "Caption disetujui rahasia 333",
        ):
            assert secret not in raw


def test_empty_campaign_with_approved_brief(room):
    _approve_brief(room, reach=100, klik_wa=20, order=5)
    response = _fetch(room)
    assert response.status_code == 200
    assert response.json() == [
        {
            "tahap": "TOFU",
            "status": "belum_ada",
            "alasan": None,
            "tugas": [],
            "aset": [],
            "tautan": [],
            "hasil": {"ukuran": "reach", "target": 100, "hasil": None, "status": "belum_bisa_dinilai"},
        },
        {
            "tahap": "MOFU",
            "status": "belum_ada",
            "alasan": None,
            "tugas": [],
            "aset": [],
            "tautan": [],
            "hasil": {"ukuran": "klik_wa", "target": 20, "hasil": None, "status": "belum_bisa_dinilai"},
        },
        {
            "tahap": "BOFU",
            "status": "belum_ada",
            "alasan": None,
            "tugas": [],
            "aset": [],
            "tautan": [],
            "hasil": {"ukuran": "order", "target": 5, "hasil": None, "status": "belum_bisa_dinilai"},
        },
    ]


@pytest.mark.parametrize("status", ["ditahan", "lolos", "disetujui", "dipakai", "kedaluwarsa"])
@pytest.mark.parametrize("kind,index", [("caption", 0), ("pesan", 2)])
def test_each_status_alone(room, status, kind, index):
    _approve_brief(room)
    customer_id = _add_customer(room.company) if kind == "pesan" else None
    asset_id = _add_asset(room, room.brief, kind=kind, status=status, customer_id=customer_id)

    card = _fetch(room).json()[index]
    assert card["status"] == status
    assert card["aset"] == [{"id": str(asset_id), "jenis": kind, "status": status}]
    assert card["alasan"] == ("contoh" if status == "ditahan" else None)


def test_older_brief_assets_count_and_old_tasks_are_hidden(room):
    start, end = _approve_brief(room)
    old_caption = _add_asset(
        room,
        room.brief,
        kind="caption",
        status="dipakai",
        created_at=datetime(2027, 1, 10, 1, 0, tzinfo=timezone.utc),
    )
    _add_task(room.brief, "marketing", "tofu", "Tugas brief lama")

    v2_brief = _replace_with_v2(room, start, end)
    new_caption = _add_asset(
        room,
        v2_brief,
        kind="caption",
        status="kedaluwarsa",
        created_at=datetime(2027, 1, 10, 2, 0, tzinfo=timezone.utc),
    )
    v2_task = _add_task(v2_brief, "marketing", "tofu", "Tugas brief aktif")

    tofu = _fetch(room).json()[0]
    assert tofu["status"] == "dipakai"
    assert tofu["aset"] == [
        {"id": str(new_caption), "jenis": "caption", "status": "kedaluwarsa"},
        {"id": str(old_caption), "jenis": "caption", "status": "dipakai"},
    ]
    assert tofu["tugas"] == [{"id": str(v2_task), "peran": "marketing", "judul": "Tugas brief aktif", "status": "belum"}]

    sql("update aset set status = 'kedaluwarsa' where id = :id", id=old_caption)
    assert _fetch(room).json()[0]["status"] == "kedaluwarsa"


@pytest.mark.parametrize("status", ["draf", "menunggu"])
def test_unapproved_brief_returns_409(room, status):
    sql("update brief set status = :s where id = :id", s=status, id=room.brief)
    response = _fetch(room)
    assert response.status_code == 409
    assert response.json()["error"]["kode"] == "BRIEF_BELUM_DISETUJUI"
    assert response.json()["error"]["pesan"] == "Peta campaign terbentuk setelah brief disetujui Owner."


def test_other_company_and_unknown_id_return_404(room, make_room):
    other = make_room()
    _approve_brief(other)
    for target in (other.campaign, uuid.uuid4()):
        response = _fetch(room, campaign_id=target)
        assert (response.status_code, response.json()["error"]["kode"]) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")


def test_token_is_required(room):
    assert CLIENT.get(f"/api/v1/campaign/{room.campaign}/peta").status_code == 401
