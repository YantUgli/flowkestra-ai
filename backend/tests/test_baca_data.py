"""Tes membaca profil dan campaign, termasuk pemisahan antar ruang demo."""
import json
import uuid

import pytest
from conftest import add_profile, sql
from fastapi.testclient import TestClient

from app.main import app

CLIENT = TestClient(app)


def _get(path, headers=None):
    return CLIENT.get(f"/api/v1{path}", headers=headers)


def _error(response) -> tuple[int, str]:
    return response.status_code, response.json()["error"]["kode"]


def _set_brief(room, brief_id, status, name=None):
    decided = status not in ("draf", "menunggu")
    sql("update brief set status = :s, isi = cast(:i as jsonb), diputuskan_oleh = :u,"
        " diputuskan_pada = case when :d then now() end where id = :id",
        s=status, i=json.dumps({"nama_campaign": name}), u=room.users["owner"] if decided else None, d=decided, id=brief_id)


def _add_brief(room, version, status, name=None, profile=None):
    brief_id = sql(
        "insert into brief (campaign_id, versi, profil_id, status, diputuskan_oleh, diputuskan_pada)"
        " values (:c, :v, :p, 'ditolak', :u, now()) returning id",
        c=room.campaign, v=version, p=profile or room.profile, u=room.users["owner"])[0].id
    _set_brief(room, brief_id, status, name)
    return brief_id


# ─── GET /profil ──────────────────────────────────────────────────────────────

def test_read_profile(room):
    """Semua peran membaca isi profil beserta sumber setiap informasinya."""
    content = {
        "nama": "Glow Contoh", "produk": [{"nama": "Serum 30 ml", "harga_normal": 129_000}],
        "pembeli_utama": "Perempuan 20-30 tahun", "gaya_bahasa": "Ramah", "batas_diskon_persen": 15,
        "manfaat_boleh_diklaim": ["Melembapkan"], "kata_terlarang": ["menyembuhkan"], "no_wa": "6281200000000",
        "url_halaman": "https://contoh.id",
    }
    source = {"nama": "https://contoh.id", "batas_diskon_persen": "manual"}
    sql("update profil set isi = cast(:i as jsonb), sumber = cast(:s as jsonb) where id = :id",
        i=json.dumps(content), s=json.dumps(source), id=room.profile)
    for headers in room.headers.values():
        response = _get("/profil", headers)
        body = response.json()
        assert response.status_code == 200 and body.pop("dikonfirmasi_pada")
        assert body == {
            "id": str(room.profile), "versi": 1, "status": "dikonfirmasi", "isi": content, "sumber": source,
            "dikonfirmasi_oleh": str(room.users["owner"]),
        }


def test_newest_profile_even_if_draft(room):
    """Draf yang lebih baru ikut tampil, dan isian yang belum ada bernilai null."""
    add_profile(room, 2, 20, confirmed=False)
    body = _get("/profil", room.headers["owner"]).json()
    assert (body["versi"], body["status"], body["dikonfirmasi_oleh"], body["dikonfirmasi_pada"]) == (2, "draf", None, None)
    assert body["isi"]["batas_diskon_persen"] == 20
    assert {k: v for k, v in body["isi"].items() if k != "batas_diskon_persen"} == dict.fromkeys([
        "nama", "produk", "pembeli_utama", "gaya_bahasa", "manfaat_boleh_diklaim", "kata_terlarang", "no_wa",
        "url_halaman"])


def test_profile_of_own_company_only(make_room):
    """Profil ruang lain tidak pernah tampil, termasuk saat ruang sendiri belum punya profil."""
    room, other = make_room(), make_room()
    add_profile(other, 9, 99)
    assert _get("/profil", room.headers["owner"]).json()["id"] == str(room.profile)
    sql("delete from profil where perusahaan_id = :c", c=room.company)
    assert _error(_get("/profil", room.headers["owner"])) == (404, "PROFIL_TIDAK_DITEMUKAN")
    assert _error(_get("/profil")) == (401, "TOKEN_TIDAK_SAH")


# ─── campaign ─────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("versions, active, working", [
    (["draf"], None, 1),
    (["menunggu"], None, 1),
    (["perlu_revisi"], None, 1),
    (["disetujui"], 1, None),
    (["ditolak"], None, None),
    (["disetujui", "draf"], 1, 2),
    (["disetujui", "ditolak"], 1, None),
    (["digantikan", "disetujui"], 2, None),
    (["digantikan", "disetujui", "menunggu"], 2, 3),
])
def test_campaign_briefs(room, versions, active, working):
    """Brief aktif, brief yang dikerjakan, dan brief terakhir dipilih dari statusnya."""
    ids = {1: room.brief}
    for version, status in enumerate(versions, 1):
        if version == 1:
            _set_brief(room, room.brief, status)
        else:
            ids[version] = _add_brief(room, version, status)
    summary = {"id": str(ids[len(versions)]), "versi": len(versions), "status": versions[-1]}
    for headers in room.headers.values():
        body = _get(f"/campaign/{room.campaign}", headers).json()
        assert body["brief_terakhir"] == summary
        for key, version in (("brief_aktif", active), ("brief_dikerjakan", working)):
            expected = version and _get(f"/brief/{ids[version]}", headers).json()
            assert body[key] == expected
        listed = _get("/campaign", headers).json()
        assert listed == [{key: body[key] for key in ("id", "nama", "dibuat_pada", "brief_terakhir")}]


def test_each_brief_keeps_its_own_limit(room):
    """Brief lama tetap memakai batas diskon dari versi profil yang menjadi acuannya."""
    _set_brief(room, room.brief, "disetujui")
    _add_brief(room, 2, "draf", profile=add_profile(room, 2, 10))
    body = _get(f"/campaign/{room.campaign}", room.headers["sales"]).json()
    assert body["brief_aktif"]["hitungan"]["batas_diskon_persen"] == 25
    assert body["brief_dikerjakan"]["hitungan"]["batas_diskon_persen"] == 10


@pytest.mark.parametrize("first, second, expected", [
    (("draf", None), None, "Tes"),
    (("draf", "  "), None, "Tes"),
    (("draf", "Serum Januari"), None, "Serum Januari"),
    (("disetujui", "Resmi"), ("draf", "Usulan baru"), "Resmi"),   # nama yang disetujui Owner didahulukan
    (("ditolak", "Lama"), ("draf", "Baru"), "Baru"),
    (("ditolak", "Lama"), ("draf", None), "Tes"),
])
def test_campaign_name(room, first, second, expected):
    _set_brief(room, room.brief, *first)
    if second:
        _add_brief(room, 2, *second)
    headers = room.headers["marketing"]
    assert _get(f"/campaign/{room.campaign}", headers).json()["nama"] == expected
    assert [c["nama"] for c in _get("/campaign", headers).json()] == [expected]


def test_campaign_list(make_room):
    """Campaign terbaru tampil lebih dulu, tanpa campaign ruang lain. Campaign tanpa brief tetap tampil."""
    room, other = make_room(), make_room()
    older = sql("insert into campaign (perusahaan_id, nama, dibuat_oleh, dibuat_pada)"
                " values (:c, 'Lama', :u, now() - interval '1 day') returning id",
                c=room.company, u=room.users["kreatif"])[0].id
    listed = _get("/campaign", room.headers["owner"]).json()
    assert [c["id"] for c in listed] == [str(room.campaign), str(older)]
    assert listed[1]["brief_terakhir"] is None
    assert [c["id"] for c in _get("/campaign", other.headers["owner"]).json()] == [str(other.campaign)]
    sql("delete from campaign where perusahaan_id = :c", c=room.company)
    assert _get("/campaign", room.headers["owner"]).json() == []


def test_campaign_refused(make_room):
    room, other = make_room(), make_room()
    for path in ("/campaign", f"/campaign/{room.campaign}"):
        assert _error(_get(path)) == (401, "TOKEN_TIDAK_SAH")
    for campaign_id in (other.campaign, uuid.uuid4()):
        response = _get(f"/campaign/{campaign_id}", room.headers["owner"])
        assert _error(response) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")
    assert _error(_get("/campaign/bukan-uuid", room.headers["owner"])) == (422, "ISI_TIDAK_SAH")
