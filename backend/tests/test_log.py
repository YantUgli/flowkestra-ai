"""Tes integrasi endpoint riwayat persetujuan dan perubahan campaign."""
import json
import uuid

from conftest import sql
from fastapi.testclient import TestClient

from app.main import app

CLIENT = TestClient(app)

ALL_ROLES = ("owner", "kreatif", "marketing", "sales")

BRIEF = {
    "nama_campaign": "Serum Januari", "tujuan": "Pelanggan lama membeli lagi", "audiens": "Perempuan 20-30 tahun",
    "produk": "Serum Contoh 30 ml", "harga_normal": 129_000, "diskon_persen": 10, "diskon_sales_maks_persen": 15,
    "kode_promo": "GLOW10", "channel": ["Instagram"], "anggaran_rupiah": 5_000_000,
    "tanggal_mulai": "2027-01-18", "tanggal_selesai": "2027-01-25",
    "target_reach": 20_000, "target_klik_wa": 300, "target_order": 60,
}
CAPTION = "Diskon 10% khusus minggu ini! Pakai kode GLOW10"
EDITED_CAPTION = "Promo diskon 10% minggu ini! Pakai kode GLOW10"
MESSAGE = "Halo Dewi, ada diskon 10% khusus minggu ini dengan kode GLOW10"


def get_log(room, campaign_id=None, role="owner"):
    target = room.campaign if campaign_id is None else campaign_id
    return CLIENT.get(f"/api/v1/campaign/{target}/log", headers=room.headers[role])


def insert_log(company_id, user_id, action, object_type, object_id, before=None, after=None, at=None):
    params = {
        "c": company_id,
        "u": user_id,
        "a": action,
        "o": object_type,
        "oid": object_id,
        "b": json.dumps(before, ensure_ascii=False) if before is not None else None,
        "s": json.dumps(after, ensure_ascii=False) if after is not None else None,
    }
    if at is None:
        return sql(
            "insert into log_aksi (perusahaan_id, pengguna_id, aksi, objek, objek_id, sebelum, sesudah)"
            " values (:c, :u, :a, :o, :oid, cast(:b as jsonb), cast(:s as jsonb)) returning id",
            **params,
        )[0].id
    return sql(
        "insert into log_aksi (perusahaan_id, pengguna_id, aksi, objek, objek_id, sebelum, sesudah, pada)"
        " values (:c, :u, :a, :o, :oid, cast(:b as jsonb), cast(:s as jsonb), :t) returning id",
        t=at,
        **params,
    )[0].id


def add_customer(room, name="Dewi", phone="6281234567890"):
    return sql(
        "insert into pelanggan (perusahaan_id, nama, no_hp, boleh_dihubungi)"
        " values (:c, :n, :p, true) returning id",
        c=room.company,
        n=name,
        p=phone,
    )[0].id


def add_asset(room, brief_id, kind, content, customer_id=None, discount=10, status="lolos"):
    return sql(
        "insert into aset (brief_id, jenis, pelanggan_id, isi, diskon_persen, status, pelanggaran)"
        " values (:b, :j, :p, :i, :d, :s, cast('[]' as jsonb)) returning id",
        b=brief_id,
        j=kind,
        p=customer_id,
        i=content,
        d=discount,
        s=status,
    )[0].id


def add_link(room, campaign_id):
    return sql(
        "insert into tautan (campaign_id, kode, kanal, tujuan, url)"
        " values (:c, :k, 'instagram', 'whatsapp', 'https://contoh.id/wa') returning id",
        c=campaign_id,
        k=f"lk-{uuid.uuid4().hex[:8]}",
    )[0].id


def test_empty_log_readable_by_all_roles(room):
    for role in ALL_ROLES:
        res = get_log(room, role=role)
        assert res.status_code == 200
        assert res.json() == []


def test_brief_revision_and_approval_flow(room):
    assert CLIENT.patch(f"/api/v1/brief/{room.brief}", json=BRIEF, headers=room.headers["kreatif"]).status_code == 200
    assert CLIENT.post(f"/api/v1/brief/{room.brief}/ajukan", headers=room.headers["kreatif"]).status_code == 200
    revised = CLIENT.post(
        f"/api/v1/brief/{room.brief}/keputusan",
        json={"keputusan": "revisi", "catatan": "Perjelas target audiens"},
        headers=room.headers["owner"],
    )
    assert revised.status_code == 200
    assert CLIENT.post(f"/api/v1/brief/{room.brief}/ajukan", headers=room.headers["kreatif"]).status_code == 200
    approved = CLIENT.post(
        f"/api/v1/brief/{room.brief}/keputusan",
        json={"keputusan": "setujui"},
        headers=room.headers["owner"],
    )
    assert approved.status_code == 200

    res = get_log(room, role="owner")
    assert res.status_code == 200
    entries = res.json()
    assert [e["aksi"] for e in entries] == [
        "setujui_brief",
        "ajukan_brief",
        "revisi_brief",
        "ajukan_brief",
        "ubah_brief",
    ]

    approval = entries[0]
    assert approval["objek"] == "brief"
    assert approval["objek_id"] == str(room.brief)
    assert approval["pelaku"] == {
        "id": str(room.users["owner"]),
        "nama": "Owner",
        "peran": "owner",
    }
    assert approval["pada"] is not None
    assert approval["isi_diubah"] is False

    revision = entries[2]
    assert revision["pelaku"]["peran"] == "owner"
    assert revision["sesudah"] == {"status": "perlu_revisi", "catatan": "Perjelas target audiens"}

    assert entries[4]["pelaku"]["peran"] == "kreatif"
    assert entries[4]["sesudah"]["nama_campaign"] == "Serum Januari"

    # Semua peran dapat membaca riwayat campaign yang sama
    for role in ALL_ROLES:
        other_res = get_log(room, role=role)
        assert other_res.status_code == 200
        assert other_res.json() == entries


def test_asset_approval_and_redaction_for_all_roles(room):
    assert CLIENT.patch(f"/api/v1/brief/{room.brief}", json=BRIEF, headers=room.headers["kreatif"]).status_code == 200
    assert CLIENT.post(f"/api/v1/brief/{room.brief}/ajukan", headers=room.headers["kreatif"]).status_code == 200
    assert CLIENT.post(
        f"/api/v1/brief/{room.brief}/keputusan",
        json={"keputusan": "setujui"},
        headers=room.headers["owner"],
    ).status_code == 200

    customer = add_customer(room)
    caption = add_asset(room, room.brief, "caption", CAPTION)
    message = add_asset(room, room.brief, "pesan", MESSAGE, customer_id=customer)

    assert CLIENT.patch(
        f"/api/v1/aset/{caption}",
        json={"isi": EDITED_CAPTION},
        headers=room.headers["marketing"],
    ).status_code == 200
    assert CLIENT.post(f"/api/v1/aset/{caption}/setujui", headers=room.headers["marketing"]).status_code == 200
    assert CLIENT.patch(
        f"/api/v1/aset/{caption}",
        json={"diskon_persen": 12},
        headers=room.headers["marketing"],
    ).status_code == 200
    assert CLIENT.post(f"/api/v1/aset/{message}/setujui", headers=room.headers["sales"]).status_code == 200

    for role in ALL_ROLES:
        res = get_log(room, role=role)
        assert res.status_code == 200
        entries = res.json()
        asset_entries = [e for e in entries if e["objek"] == "aset"]
        assert [e["aksi"] for e in asset_entries] == [
            "setujui_aset",
            "ubah_aset",
            "setujui_aset",
            "ubah_aset",
        ]

        sales_approval, discount_edit, marketing_approval, text_edit = asset_entries
        assert sales_approval["pelaku"] == {
            "id": str(room.users["sales"]),
            "nama": "Tim Sales",
            "peran": "sales",
        }
        assert sales_approval["isi_diubah"] is False
        assert marketing_approval["pelaku"] == {
            "id": str(room.users["marketing"]),
            "nama": "Tim Marketing",
            "peran": "marketing",
        }
        assert marketing_approval["isi_diubah"] is False

        assert text_edit["isi_diubah"] is True
        assert "isi" not in text_edit["sebelum"]
        assert "isi" not in text_edit["sesudah"]
        assert text_edit["sebelum"]["diskon_persen"] == 10
        assert text_edit["sesudah"]["diskon_persen"] == 10
        assert CAPTION not in res.text
        assert EDITED_CAPTION not in res.text

        assert discount_edit["isi_diubah"] is False
        assert "isi" not in discount_edit["sebelum"]
        assert "isi" not in discount_edit["sesudah"]
        assert discount_edit["sebelum"]["diskon_persen"] == 10
        assert discount_edit["sesudah"]["diskon_persen"] == 12


def test_brief_isi_key_is_not_removed(room):
    insert_log(
        room.company,
        room.users["kreatif"],
        "ubah_brief",
        "brief",
        room.brief,
        before={"isi": "lama"},
        after={"isi": "baru"},
    )
    entries = get_log(room).json()
    assert len(entries) == 1
    assert entries[0]["sebelum"] == {"isi": "lama"}
    assert entries[0]["sesudah"] == {"isi": "baru"}
    assert entries[0]["isi_diubah"] is False


def test_link_row_and_system_actor_and_ordering(room):
    link_id = add_link(room, room.campaign)
    older = insert_log(
        room.company,
        room.users["marketing"],
        "buat_tautan",
        "tautan",
        link_id,
        after={"kode": "promo"},
        at="2026-12-01T10:00:00+00:00",
    )
    tie_first = insert_log(
        room.company,
        room.users["owner"],
        "ubah_campaign",
        "campaign",
        room.campaign,
        before={"nama": "Tes"},
        after={"nama": "Tes Baru"},
        at="2026-12-01T10:05:00+00:00",
    )
    tie_second = insert_log(
        room.company,
        None,
        "proses_otomatis",
        "campaign",
        room.campaign,
        after={"status": "selesai"},
        at="2026-12-01T10:05:00+00:00",
    )

    entries = get_log(room).json()
    assert [e["id"] for e in entries] == [tie_second, tie_first, older]
    assert entries[0]["pelaku"] is None
    assert entries[0]["aksi"] == "proses_otomatis"
    assert entries[2]["objek"] == "tautan"
    assert entries[2]["objek_id"] == str(link_id)
    assert entries[2]["pelaku"]["peran"] == "marketing"


def test_isolation_from_other_objects_campaigns_and_companies(make_room):
    room = make_room()
    other_room = make_room()

    other_campaign = sql(
        "insert into campaign (perusahaan_id, nama, dibuat_oleh) values (:c, 'Lain', :u) returning id",
        c=room.company,
        u=room.users["kreatif"],
    )[0].id
    other_brief = sql(
        "insert into brief (campaign_id, versi, profil_id) values (:c, 1, :p) returning id",
        c=other_campaign,
        p=room.profile,
    )[0].id
    other_asset = add_asset(room, other_brief, "caption", CAPTION)
    other_link = add_link(room, other_campaign)

    kept = insert_log(room.company, room.users["kreatif"], "buat_campaign", "campaign", room.campaign)
    insert_log(room.company, room.users["owner"], "konfirmasi_profil", "profil", room.profile)
    insert_log(room.company, room.users["kreatif"], "buat_campaign", "campaign", other_campaign)
    insert_log(room.company, room.users["kreatif"], "ubah_brief", "brief", other_brief)
    insert_log(room.company, room.users["marketing"], "ubah_aset", "aset", other_asset)
    insert_log(room.company, room.users["marketing"], "buat_tautan", "tautan", other_link)
    # Baris dengan perusahaan_id berbeda tidak boleh muncul walau objek_id sama
    insert_log(other_room.company, other_room.users["owner"], "asing", "campaign", room.campaign)

    entries = get_log(room).json()
    assert [e["id"] for e in entries] == [kept]

    cross_room = get_log(other_room, campaign_id=room.campaign, role="owner")
    assert cross_room.status_code == 404
    assert cross_room.json()["error"]["kode"] == "CAMPAIGN_TIDAK_DITEMUKAN"


def test_errors_401_404_422(room):
    unauth = CLIENT.get(f"/api/v1/campaign/{room.campaign}/log")
    assert unauth.status_code == 401
    assert unauth.json()["error"]["kode"] == "TOKEN_TIDAK_SAH"

    missing = get_log(room, campaign_id=uuid.uuid4())
    assert missing.status_code == 404
    assert missing.json()["error"]["kode"] == "CAMPAIGN_TIDAK_DITEMUKAN"

    invalid = get_log(room, campaign_id="bukan-uuid")
    assert invalid.status_code == 422
    assert invalid.json()["error"]["kode"] == "ISI_TIDAK_SAH"
