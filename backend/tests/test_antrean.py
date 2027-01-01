"""Tes integrasi endpoint antrean keputusan untuk setiap peran."""
import json
import uuid

from conftest import add_profile, sql
from fastapi.testclient import TestClient

from app.main import app

CLIENT = TestClient(app)

ALL_ROLES = ("owner", "kreatif", "marketing", "sales")
PHONE = "6281234567890"
SECRET_CAPTION = "Isi caption rahasia yang tidak boleh muncul"
SECRET_MESSAGE = "Isi pesan rahasia untuk pelanggan"
VIOLATION_ONE = {"aturan": "P-01", "pesan": "Diskon 20% salah"}
VIOLATION_TWO = {"aturan": "P-06", "pesan": "Kata terlarang dipakai"}

BRIEF = {
    "nama_campaign": "Serum Januari", "tujuan": "Pelanggan lama membeli lagi", "audiens": "Perempuan 20-30 tahun",
    "produk": "Serum Contoh 30 ml", "harga_normal": 129_000, "diskon_persen": 10, "diskon_sales_maks_persen": 15,
    "kode_promo": "GLOW10", "channel": ["Instagram"], "anggaran_rupiah": 5_000_000,
    "tanggal_mulai": "2027-01-18", "tanggal_selesai": "2027-01-25",
    "target_reach": 20_000, "target_klik_wa": 300, "target_order": 60,
}


def get_queue(room, role):
    return CLIENT.get("/api/v1/antrean", headers=room.headers[role])


def add_draft_profile(room, version=2, content=None):
    return sql(
        "insert into profil (perusahaan_id, versi, status, isi)"
        " values (:c, :v, 'draf', cast(:i as jsonb)) returning id",
        c=room.company,
        v=version,
        i=json.dumps(content or {}, ensure_ascii=False),
    )[0].id


def add_campaign_brief(
    room,
    campaign_name="Campaign Tes",
    status="menunggu",
    version=1,
    content=None,
    note=None,
    created_at=None,
):
    campaign_id = sql(
        "insert into campaign (perusahaan_id, nama, dibuat_oleh) values (:c, :n, :u) returning id",
        c=room.company,
        n=campaign_name,
        u=room.users["kreatif"],
    )[0].id
    decided = status not in ("draf", "menunggu")
    params = {
        "c": campaign_id,
        "v": version,
        "p": room.profile,
        "s": status,
        "i": json.dumps(content or {}, ensure_ascii=False),
        "n": note,
        "u": room.users["owner"] if decided else None,
        "decided": decided,
    }
    if created_at is None:
        brief_id = sql(
            "insert into brief (campaign_id, versi, profil_id, status, isi, catatan, diputuskan_oleh,"
            " diputuskan_pada) values (:c, :v, :p, :s, cast(:i as jsonb), :n, :u,"
            " case when :decided then now() end) returning id",
            **params,
        )[0].id
    else:
        brief_id = sql(
            "insert into brief (campaign_id, versi, profil_id, status, isi, catatan, diputuskan_oleh,"
            " diputuskan_pada, dibuat_pada) values (:c, :v, :p, :s, cast(:i as jsonb), :n, :u,"
            " case when :decided then now() end, :t) returning id",
            t=created_at,
            **params,
        )[0].id
    return campaign_id, brief_id


def add_customer(room, name="Dewi", phone=None):
    if phone is None:
        phone = f"6281{uuid.uuid4().int % 10**10:010d}"
    return sql(
        "insert into pelanggan (perusahaan_id, nama, no_hp, boleh_dihubungi)"
        " values (:c, :n, :p, true) returning id",
        c=room.company,
        n=name,
        p=phone,
    )[0].id


def add_asset(
    room,
    brief_id,
    kind="caption",
    status="lolos",
    customer_id=None,
    violations=None,
    content=None,
    created_at=None,
):
    if kind == "pesan" and customer_id is None:
        customer_id = add_customer(room)
    if content is None:
        content = SECRET_CAPTION if kind == "caption" else SECRET_MESSAGE
    if status == "ditahan" and violations is None:
        violations = [VIOLATION_ONE]
    if violations is None:
        violations = []
    approved = status in ("disetujui", "dipakai")
    params = {
        "b": brief_id,
        "j": kind,
        "p": customer_id,
        "i": content,
        "s": status,
        "v": json.dumps(violations, ensure_ascii=False),
        "u": room.users["marketing" if kind == "caption" else "sales"] if approved else None,
        "ok": approved,
    }
    if created_at is None:
        return sql(
            "insert into aset (brief_id, jenis, pelanggan_id, isi, diskon_persen, status, pelanggaran,"
            " disetujui_oleh, disetujui_pada) values (:b, :j, :p, :i, 10, :s, cast(:v as jsonb), :u,"
            " case when :ok then now() end) returning id",
            **params,
        )[0].id
    return sql(
        "insert into aset (brief_id, jenis, pelanggan_id, isi, diskon_persen, status, pelanggaran,"
        " disetujui_oleh, disetujui_pada, dibuat_pada) values (:b, :j, :p, :i, 10, :s, cast(:v as jsonb), :u,"
        " case when :ok then now() end, :t) returning id",
        t=created_at,
        **params,
    )[0].id


def test_exact_json_for_every_role(room):
    profile_id = add_draft_profile(room, version=2, content={"nama": "  Glow Studio  "})
    owner_campaign, owner_brief = add_campaign_brief(
        room, status="menunggu", version=2, content={"nama_campaign": "  Serum Januari  "}
    )
    kreatif_campaign, kreatif_brief = add_campaign_brief(
        room, status="perlu_revisi", content={"nama_campaign": "Serum Februari"}, note="Perbaiki target order"
    )
    customer_id = add_customer(room, name="Dewi", phone=PHONE)
    caption_held = add_asset(room, owner_brief, "caption", status="ditahan", violations=[VIOLATION_ONE])
    caption_passed = add_asset(room, owner_brief, "caption", status="lolos")
    message_held = add_asset(
        room, owner_brief, "pesan", status="ditahan", customer_id=customer_id, violations=[VIOLATION_ONE]
    )
    message_passed = add_asset(room, owner_brief, "pesan", status="lolos", customer_id=customer_id)

    owner_res = get_queue(room, "owner")
    assert owner_res.status_code == 200
    assert owner_res.json() == [
        {
            "jenis": "profil",
            "id": str(profile_id),
            "campaign_id": None,
            "judul": "Profil Glow Studio",
            "status": "draf",
            "alasan": "Profil belum dikonfirmasi",
        },
        {
            "jenis": "brief",
            "id": str(owner_brief),
            "campaign_id": str(owner_campaign),
            "judul": "Brief Serum Januari",
            "status": "menunggu",
            "alasan": "Versi 2 menunggu persetujuan",
        },
    ]

    kreatif_res = get_queue(room, "kreatif")
    assert kreatif_res.status_code == 200
    assert kreatif_res.json() == [
        {
            "jenis": "brief",
            "id": str(kreatif_brief),
            "campaign_id": str(kreatif_campaign),
            "judul": "Brief Serum Februari",
            "status": "perlu_revisi",
            "alasan": "Perbaiki target order",
        }
    ]

    marketing_res = get_queue(room, "marketing")
    assert marketing_res.status_code == 200
    assert marketing_res.json() == [
        {
            "jenis": "caption",
            "id": str(caption_held),
            "campaign_id": str(owner_campaign),
            "judul": "Caption Serum Januari",
            "status": "ditahan",
            "alasan": VIOLATION_ONE["pesan"],
        },
        {
            "jenis": "caption",
            "id": str(caption_passed),
            "campaign_id": str(owner_campaign),
            "judul": "Caption Serum Januari",
            "status": "lolos",
            "alasan": "Sesuai brief, menunggu persetujuan",
        },
    ]

    sales_res = get_queue(room, "sales")
    assert sales_res.status_code == 200
    assert sales_res.json() == [
        {
            "jenis": "pesan",
            "id": str(message_held),
            "campaign_id": str(owner_campaign),
            "judul": "Pesan untuk Dewi",
            "status": "ditahan",
            "alasan": VIOLATION_ONE["pesan"],
        },
        {
            "jenis": "pesan",
            "id": str(message_passed),
            "campaign_id": str(owner_campaign),
            "judul": "Pesan untuk Dewi",
            "status": "lolos",
            "alasan": "Sesuai brief, menunggu persetujuan",
        },
    ]

    for response in (owner_res, kreatif_res, marketing_res, sales_res):
        assert PHONE not in response.text
        assert SECRET_CAPTION not in response.text
        assert SECRET_MESSAGE not in response.text


def test_name_and_note_fallbacks(make_room):
    room = make_room()
    profile_id = add_draft_profile(room, version=2, content={})
    _, waiting_brief = add_campaign_brief(
        room, campaign_name="Promo Kilat", status="menunggu", content={"nama_campaign": "   "}
    )
    _, revision_null = add_campaign_brief(
        room,
        campaign_name="Promo Akhir",
        status="perlu_revisi",
        content={},
        note=None,
        created_at="2026-12-01T08:00:00+00:00",
    )
    _, revision_blank = add_campaign_brief(
        room,
        campaign_name="Promo Kosong",
        status="perlu_revisi",
        content={"nama_campaign": ""},
        note="   ",
        created_at="2026-12-01T09:00:00+00:00",
    )
    caption_id = add_asset(room, waiting_brief, "caption", status="lolos")

    owner_items = get_queue(room, "owner").json()
    assert [(i["id"], i["judul"]) for i in owner_items] == [
        (str(profile_id), "Profil perusahaan"),
        (str(waiting_brief), "Brief Promo Kilat"),
    ]

    kreatif_items = get_queue(room, "kreatif").json()
    assert [(i["id"], i["judul"], i["alasan"]) for i in kreatif_items] == [
        (str(revision_null), "Brief Promo Akhir", "Owner meminta revisi"),
        (str(revision_blank), "Brief Promo Kosong", "Owner meminta revisi"),
    ]

    marketing_items = get_queue(room, "marketing").json()
    assert [(i["id"], i["judul"]) for i in marketing_items] == [(str(caption_id), "Caption Promo Kilat")]

    other_room = make_room()
    blank_profile = add_draft_profile(other_room, version=2, content={"nama": "   "})
    assert get_queue(other_room, "owner").json()[0]["id"] == str(blank_profile)
    assert get_queue(other_room, "owner").json()[0]["judul"] == "Profil perusahaan"


def test_confirmed_newest_profile_hides_older_draft(room):
    add_draft_profile(room, version=2, content={"nama": "Draf Lama"})
    add_profile(room, version=3, limit=25, confirmed=True)
    res = get_queue(room, "owner")
    assert res.status_code == 200
    assert res.json() == []


def test_other_statuses_never_appear(room):
    _, approved_brief = add_campaign_brief(room, status="disetujui")
    add_campaign_brief(room, status="ditolak")
    add_campaign_brief(room, status="digantikan")
    customer_id = add_customer(room)
    for kind in ("caption", "pesan"):
        for status in ("disetujui", "dipakai", "kedaluwarsa"):
            add_asset(
                room,
                approved_brief,
                kind=kind,
                status=status,
                customer_id=customer_id if kind == "pesan" else None,
            )
    for role in ALL_ROLES:
        res = get_queue(room, role)
        assert res.status_code == 200
        assert res.json() == []


def test_multiple_violations_are_joined(room):
    _, brief_id = add_campaign_brief(room, status="disetujui")
    add_asset(room, brief_id, "caption", status="ditahan", violations=[VIOLATION_ONE, VIOLATION_TWO])
    add_asset(room, brief_id, "pesan", status="ditahan", violations=[VIOLATION_ONE, VIOLATION_TWO])
    expected = "Diskon 20% salah; Kata terlarang dipakai"
    assert get_queue(room, "marketing").json()[0]["alasan"] == expected
    assert get_queue(room, "sales").json()[0]["alasan"] == expected


def test_ordering_with_explicit_timestamps(room):
    t1 = "2026-12-01T08:00:00+00:00"
    t2 = "2026-12-01T09:00:00+00:00"
    t3 = "2026-12-01T10:00:00+00:00"

    profile_id = add_draft_profile(room, version=2, content={"nama": "Glow"})
    _, waiting_late = add_campaign_brief(room, "Late", status="menunggu", created_at=t3)
    _, waiting_tie_a = add_campaign_brief(room, "Tie A", status="menunggu", created_at=t1)
    _, waiting_tie_b = add_campaign_brief(room, "Tie B", status="menunggu", created_at=t1)

    _, revision_late = add_campaign_brief(room, "Rev Late", status="perlu_revisi", created_at=t3)
    _, revision_tie_a = add_campaign_brief(room, "Rev A", status="perlu_revisi", created_at=t2)
    _, revision_tie_b = add_campaign_brief(room, "Rev B", status="perlu_revisi", created_at=t2)

    customer_id = add_customer(room)
    caption_passed_old = add_asset(room, waiting_late, "caption", status="lolos", created_at=t1)
    caption_passed_new = add_asset(room, waiting_late, "caption", status="lolos", created_at=t2)
    caption_held_late = add_asset(room, waiting_late, "caption", status="ditahan", created_at=t3)
    caption_held_tie_a = add_asset(room, waiting_late, "caption", status="ditahan", created_at=t2)
    caption_held_tie_b = add_asset(room, waiting_late, "caption", status="ditahan", created_at=t2)

    message_passed_old = add_asset(
        room, waiting_late, "pesan", status="lolos", customer_id=customer_id, created_at=t1
    )
    message_passed_new = add_asset(
        room, waiting_late, "pesan", status="lolos", customer_id=customer_id, created_at=t2
    )
    message_held_late = add_asset(
        room, waiting_late, "pesan", status="ditahan", customer_id=customer_id, created_at=t3
    )
    message_held_tie_a = add_asset(
        room, waiting_late, "pesan", status="ditahan", customer_id=customer_id, created_at=t2
    )
    message_held_tie_b = add_asset(
        room, waiting_late, "pesan", status="ditahan", customer_id=customer_id, created_at=t2
    )

    assert [i["id"] for i in get_queue(room, "owner").json()] == [
        str(i) for i in [profile_id, *sorted([waiting_tie_a, waiting_tie_b]), waiting_late]
    ]
    assert [i["id"] for i in get_queue(room, "kreatif").json()] == [
        str(i) for i in [*sorted([revision_tie_a, revision_tie_b]), revision_late]
    ]
    assert [i["id"] for i in get_queue(room, "marketing").json()] == [
        str(i)
        for i in [*sorted([caption_held_tie_a, caption_held_tie_b]), caption_held_late, caption_passed_old, caption_passed_new]
    ]
    assert [i["id"] for i in get_queue(room, "sales").json()] == [
        str(i)
        for i in [*sorted([message_held_tie_a, message_held_tie_b]), message_held_late, message_passed_old, message_passed_new]
    ]


def test_other_company_data_never_appears(make_room):
    room = make_room()
    other = make_room()

    add_draft_profile(other, version=2, content={"nama": "Perusahaan Lain"})
    _, waiting_brief = add_campaign_brief(other, status="menunggu")
    add_campaign_brief(other, status="perlu_revisi")
    add_asset(other, waiting_brief, "caption", status="ditahan")
    add_asset(other, waiting_brief, "pesan", status="ditahan")

    for role in ALL_ROLES:
        res = get_queue(room, role)
        assert res.status_code == 200
        assert res.json() == []


def test_token_is_required():
    res = CLIENT.get("/api/v1/antrean")
    assert res.status_code == 401
    assert res.json()["error"]["kode"] == "TOKEN_TIDAK_SAH"


def test_api_flow_submit_and_request_revision(room):
    for role in ALL_ROLES:
        assert get_queue(room, role).json() == []

    assert CLIENT.patch(f"/api/v1/brief/{room.brief}", json=BRIEF, headers=room.headers["kreatif"]).status_code == 200
    assert CLIENT.post(f"/api/v1/brief/{room.brief}/ajukan", headers=room.headers["kreatif"]).status_code == 200

    assert get_queue(room, "owner").json() == [
        {
            "jenis": "brief",
            "id": str(room.brief),
            "campaign_id": str(room.campaign),
            "judul": "Brief Serum Januari",
            "status": "menunggu",
            "alasan": "Versi 1 menunggu persetujuan",
        }
    ]
    assert get_queue(room, "kreatif").json() == []

    revised = CLIENT.post(
        f"/api/v1/brief/{room.brief}/keputusan",
        json={"keputusan": "revisi", "catatan": "Perjelas target reach"},
        headers=room.headers["owner"],
    )
    assert revised.status_code == 200

    assert get_queue(room, "owner").json() == []
    assert get_queue(room, "kreatif").json() == [
        {
            "jenis": "brief",
            "id": str(room.brief),
            "campaign_id": str(room.campaign),
            "judul": "Brief Serum Januari",
            "status": "perlu_revisi",
            "alasan": "Perjelas target reach",
        }
    ]
