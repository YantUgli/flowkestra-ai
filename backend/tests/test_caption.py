"""Tes integrasi POST /campaign/{campaign_id}/aset/caption."""
import json
import uuid
from datetime import date

import pytest
from conftest import sql
from fastapi.testclient import TestClient
from pydantic import SecretStr
from test_aset import BAD, GOOD, activate

from app.agen import process
from app.agen.model import Provider
from app.main import app

CLIENT = TestClient(app)


@pytest.fixture
def models(monkeypatch, model_server):
    """Model utama dan cadangan yang sama-sama dilayani server lokal."""
    providers = [Provider(model_server.url, SecretStr("k"), name, {}) for name in ("utama", "cadangan")]
    monkeypatch.setattr(process, "configured_providers", lambda: providers)
    return model_server


@pytest.fixture
def active(room, monkeypatch):
    """Ruang demo dengan brief yang sudah disetujui, dilihat pada hari pertama campaign."""
    monkeypatch.setattr("app.api.aset.today_wib", lambda: date(2027, 1, 18))
    activate(room)
    return room


def _read_sse(response):
    blocks = [block.split("\n") for block in response.text.strip().split("\n\n")]
    return [(e.removeprefix("event: "), json.loads(d.removeprefix("data: "))) for e, d in blocks]


def _post_caption(room, role="marketing", campaign_id=None):
    target = campaign_id or room.campaign
    return CLIENT.post(f"/api/v1/campaign/{target}/aset/caption", headers=room.headers[role])


def _count_processes(company_id):
    return sql("select count(*) as total from proses where perusahaan_id = :c", c=company_id)[0].total


def _caption_reply(content=GOOD):
    return json.dumps({"isi": content})


def test_good_caption_stream_stores_asset_log_and_respects_role_visibility(active, models):
    # Profil versi lebih baru tidak boleh menggantikan profil yang ditunjuk brief
    sql("update profil set isi = isi || cast(:i as jsonb) where id = :id",
        i=json.dumps({"gaya_bahasa": "Hangat dari profil brief"}), id=active.profile)
    sql(
        "insert into profil (perusahaan_id, versi, status, isi, dikonfirmasi_oleh, dikonfirmasi_pada)"
        " values (:c, 2, 'dikonfirmasi', cast(:i as jsonb), :u, now())",
        c=active.company, i=json.dumps({"gaya_bahasa": "Profil baru", "batas_diskon_persen": 30}),
        u=active.users["owner"],
    )
    models.replies = [models.answer(_caption_reply(GOOD))]

    response = _post_caption(active)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")

    sent_payload = json.loads(models.requests[0][1]["messages"][1]["content"])
    assert sent_payload["gaya bahasa"] == "Hangat dari profil brief"

    events = _read_sse(response)
    pid = events[0][1]["proses_id"]
    result = events[-1][1]["hasil"]
    asset_id = uuid.UUID(result["id"])
    expected_result = {
        "id": str(asset_id),
        "jenis": "caption",
        "brief_id": str(active.brief),
        "brief_versi": 1,
        "pelanggan": None,
        "isi": GOOD,
        "diskon_persen": 10,
        "status": "lolos",
        "pelanggaran": [],
    }
    assert events == [
        ("mulai", {"proses_id": pid, "jenis": "buat_caption"}),
        ("langkah", {"urutan": 1, "nama": "buat_caption", "ringkasan": "Menulis caption", "status": "selesai"}),
        ("langkah", {"urutan": 2, "nama": "periksa_aset", "ringkasan": "Caption sesuai brief", "status": "selesai"}),
        ("selesai", {"proses_id": pid, "hasil": expected_result}),
    ]

    step_row = sql("select keluaran from langkah where proses_id = :pid and urutan = 2", pid=pid)[0]
    assert step_row.keluaran == {"ringkasan": "Caption sesuai brief", "pelanggaran": []}

    asset_row = sql("select * from aset where id = :id", id=asset_id)[0]
    assert (asset_row.jenis, asset_row.pelanggan_id, asset_row.isi) == ("caption", None, GOOD)
    assert (asset_row.diskon_persen, asset_row.status, asset_row.pelanggaran) == (10, "lolos", [])
    assert (asset_row.disetujui_oleh, asset_row.disetujui_pada) == (None, None)

    logs = sql("select * from log_aksi where objek_id = :id", id=asset_id)
    assert len(logs) == 1
    assert (logs[0].aksi, logs[0].objek, logs[0].pengguna_id, logs[0].perusahaan_id) == (
        "buat_caption", "aset", active.users["marketing"], uuid.UUID(active.company),
    )
    assert logs[0].sebelum is None
    assert logs[0].sesudah == {"isi": GOOD, "diskon_persen": 10, "status": "lolos"}

    url = f"/api/v1/campaign/{active.campaign}/aset"
    assert CLIENT.get(url, headers=active.headers["marketing"]).json() == [expected_result]
    assert CLIENT.get(url, headers=active.headers["sales"]).json() == []


def test_demo_story_wrong_percent_held_then_fixed_and_approved(active, models):
    models.replies = [models.answer(_caption_reply(BAD))]
    events = _read_sse(_post_caption(active))
    result = events[-1][1]["hasil"]
    asset_id = result["id"]

    assert [(d["nama"], d["ringkasan"], d["status"]) for e, d in events if e == "langkah"] == [
        ("buat_caption", "Menulis caption", "selesai"),
        ("periksa_aset", "Caption ditahan: 1 pelanggaran", "selesai"),
    ]
    assert result["status"] == "ditahan"
    assert [v["aturan"] for v in result["pelanggaran"]] == ["P-02"]

    refused = CLIENT.post(f"/api/v1/aset/{asset_id}/setujui", headers=active.headers["marketing"])
    assert refused.status_code == 409
    assert refused.json()["error"]["kode"] == "ASET_DITAHAN"

    fixed = CLIENT.patch(f"/api/v1/aset/{asset_id}", json={"isi": GOOD}, headers=active.headers["marketing"])
    assert fixed.status_code == 200
    assert (fixed.json()["status"], fixed.json()["pelanggaran"]) == ("lolos", [])

    approved = CLIENT.post(f"/api/v1/aset/{asset_id}/setujui", headers=active.headers["marketing"])
    assert approved.status_code == 200
    assert approved.json()["status"] == "disetujui"


def test_forbidden_word_is_held(active, models):
    models.replies = [models.answer(_caption_reply("Serum memutihkan kulit! " + GOOD))]
    events = _read_sse(_post_caption(active))
    result = events[-1][1]["hasil"]
    assert result["status"] == "ditahan"
    assert [v["aturan"] for v in result["pelanggaran"]] == ["P-06"]
    assert events[2][1]["status"] == "selesai"
    assert events[2][1]["ringkasan"] == "Caption ditahan: 1 pelanggaran"


def test_brief_replaced_while_model_answers_triggers_p08(active, models):
    def replace_and_answer(handler):
        sql("update brief set status = 'digantikan' where id = :id", id=active.brief)
        models.answer(_caption_reply(GOOD))(handler)

    models.replies = [replace_and_answer]
    events = _read_sse(_post_caption(active))
    result = events[-1][1]["hasil"]
    assert events[-1][0] == "selesai"
    assert result["status"] == "ditahan"
    assert [v["aturan"] for v in result["pelanggaran"]] == ["P-08"]
    assert events[2][1] == {
        "urutan": 2,
        "nama": "periksa_aset",
        "ringkasan": "Caption ditahan: 1 pelanggaran",
        "status": "selesai",
    }


def test_three_bad_answers_fail_without_storing_asset(active, models):
    bad = _caption_reply("Pakai kode diskon_persen sekarang!")
    models.replies = [models.answer(bad)] * 3

    events = _read_sse(_post_caption(active))
    assert [body["model"] for _, body in models.requests] == ["utama", "utama", "cadangan"]
    assert [(d["nama"], d["status"]) for e, d in events if e == "langkah"] == [
        ("buat_caption", "diulang"),
        ("buat_caption", "diulang"),
        ("buat_caption", "gagal"),
    ]
    assert events[-1][0] == "gagal"
    assert events[-1][1]["kode"] == "MODEL_GAGAL"

    assert sql("select count(*) as total from aset where brief_id = :b", b=active.brief)[0].total == 0
    proc = sql("select status, galat from proses where id = :pid", pid=events[0][1]["proses_id"])[0]
    assert (proc.status, proc.galat) == ("gagal", "MODEL_GAGAL")


def test_out_of_time_while_model_answers_stores_nothing(active, models, monkeypatch):
    def expire_and_answer(handler):
        monkeypatch.setattr(process, "PROCESS_SECONDS", 0)
        models.answer(_caption_reply(GOOD))(handler)

    models.replies = [expire_and_answer]
    events = _read_sse(_post_caption(active))
    assert events[-1][0] == "gagal"
    assert events[-1][1]["kode"] == "PROSES_TERLALU_LAMA"
    assert sql("select count(*) as total from aset where brief_id = :b", b=active.brief)[0].total == 0
    assert sql(
        "select count(*) as total from log_aksi where perusahaan_id = :c and aksi = 'buat_caption'",
        c=active.company,
    )[0].total == 0
    proc = sql("select status, galat from proses where id = :pid", pid=events[0][1]["proses_id"])[0]
    assert (proc.status, proc.galat) == ("gagal", "PROSES_TERLALU_LAMA")


def test_second_request_creates_second_caption(active, models):
    models.replies = [
        models.answer(_caption_reply(GOOD)),
        models.answer(_caption_reply("Halo Kak! " + GOOD)),
    ]
    first = _read_sse(_post_caption(active))[-1][1]["hasil"]
    second = _read_sse(_post_caption(active))[-1][1]["hasil"]
    assert first["id"] != second["id"]
    rows = sql("select id from aset where brief_id = :b", b=active.brief)
    assert len(rows) == 2


def test_auth_and_role_checks_create_no_process(active):
    assert CLIENT.post(f"/api/v1/campaign/{active.campaign}/aset/caption").status_code == 401
    for role in ("owner", "kreatif", "sales"):
        response = _post_caption(active, role=role)
        assert (response.status_code, response.json()["error"]["kode"]) == (403, "PERAN_TIDAK_BERHAK")
    assert _count_processes(active.company) == 0


def test_other_company_returns_404_without_process(active, make_room):
    other = make_room()
    activate(other)
    response = _post_caption(active, campaign_id=other.campaign)
    assert (response.status_code, response.json()["error"]["kode"]) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")
    assert _count_processes(active.company) == 0
    assert _count_processes(other.company) == 0


def test_refused_without_approved_brief_creates_no_process(room):
    response = _post_caption(room)
    assert response.status_code == 409
    assert response.json()["error"]["kode"] == "BRIEF_BELUM_DISETUJUI"
    assert response.json()["error"]["pesan"] == "Caption membutuhkan brief yang sudah disetujui Owner."
    assert _count_processes(room.company) == 0


def test_refused_while_another_process_runs_creates_no_process(active):
    sql(
        "insert into proses (perusahaan_id, campaign_id, pengguna_id, jenis)"
        " values (:c, :camp, :u, 'buat_caption')",
        c=active.company, camp=active.campaign, u=active.users["marketing"],
    )
    response = _post_caption(active)
    assert (response.status_code, response.json()["error"]["kode"]) == (409, "PROSES_MASIH_BERJALAN")
    assert _count_processes(active.company) == 1


def test_caption_before_start_must_name_the_start_date(active, models, monkeypatch):
    monkeypatch.setattr("app.api.aset.today_wib", lambda: date(2027, 1, 17))
    too_early = "Diskon 10% sekarang juga! Pakai kode GLOW10 sampai 25 Januari 2027"
    good = "Mulai 18 Januari 2027 ada diskon 10%! Pakai kode GLOW10"
    models.replies = [models.answer(_caption_reply(too_early)), models.answer(_caption_reply(good))]

    events = _read_sse(_post_caption(active))

    assert json.loads(models.requests[0][1]["messages"][1]["content"])["status promo"] == "belum mulai"
    assert [data["status"] for event, data in events if event == "langkah"] == ["diulang", "selesai", "selesai"]
    assert events[-1][1]["hasil"]["isi"] == good
    assert sql("select count(*) as total from aset where brief_id = :b", b=active.brief)[0].total == 1


def test_person_may_still_write_what_ai_may_not(active, models):
    """Hanya orang yang tahu apakah stoknya memang terbatas."""
    models.replies = [models.answer(_caption_reply(GOOD))]
    asset_id = _read_sse(_post_caption(active))[-1][1]["hasil"]["id"]
    edited = CLIENT.patch(f"/api/v1/aset/{asset_id}", json={"isi": GOOD + ". Stok terbatas!"}, headers=active.headers["marketing"])
    assert (edited.status_code, edited.json()["status"]) == (200, "lolos")
