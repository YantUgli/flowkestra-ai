"""Tes integrasi POST /campaign/{campaign_id}/pesan untuk peran Marketing dan Sales."""
import json
import uuid

import pytest
from conftest import add_profile, sql
from fastapi.testclient import TestClient
from pydantic import SecretStr
from test_aset import BRIEF, activate

from app.agen import process
from app.agen.model import Provider
from app.main import app

CLIENT = TestClient(app)


@pytest.fixture
def server(monkeypatch, model_server):
    providers = [Provider(model_server.url, SecretStr("k"), name, {}) for name in ("utama", "cadangan")]
    monkeypatch.setattr(process, "configured_providers", lambda: providers)
    return model_server


@pytest.fixture
def active(room):
    activate(room)
    return room


def _send(room, message="Berapa total diskon maksimal Sales?", campaign=None, role="sales", body=None):
    return CLIENT.post(
        f"/api/v1/campaign/{campaign or room.campaign}/pesan",
        json=body if body is not None else {"isi": message},
        headers=room.headers[role],
    )


def _events(response):
    assert response.status_code == 200, response.text
    blocks = [block.split("\n") for block in response.text.strip().split("\n\n")]
    return [(e.removeprefix("event: "), json.loads(d.removeprefix("data: "))) for e, d in blocks]


def _reply(message):
    return json.dumps({"pesan": message})


def _sent_context(server, index=-1):
    return json.loads(server.requests[index][1]["messages"][1]["content"])


def _messages(room, role):
    return CLIENT.get(f"/api/v1/campaign/{room.campaign}/pesan", headers=room.headers[role]).json()


def _count_rows(table, room, room_name=None):
    if room_name is None:
        return sql(f"select count(*) as n from {table} where campaign_id = :c", c=room.campaign)[0].n
    return sql(
        f"select count(*) as n from {table} where campaign_id = :c and ruang = :r",
        c=room.campaign, r=room_name,
    )[0].n


def _while_answering(server, action, answer):
    def send(handler):
        action()
        server.answer(answer)(handler)
    return send


def test_full_story_for_sales_and_second_question(active, server):
    first_answer = "Total diskon maksimal Sales adalah 15%, harga terendah Rp109.650."
    server.replies = [server.answer(_reply(first_answer))]

    events = _events(_send(active, role="sales"))
    assert [e for e, _ in events] == ["mulai", "langkah", "selesai"]
    assert events[0][1]["jenis"] == "jawab_chat"
    assert events[1][1] == {
        "urutan": 1,
        "nama": "jawab_chat",
        "ringkasan": "Menjawab dari brief dan profil",
        "status": "selesai",
    }
    assert events[2][1]["hasil"] == {
        "brief_id": str(active.brief),
        "pesan": first_answer,
        "pilihan": None,
    }

    pid = uuid.UUID(events[0][1]["proses_id"])
    rows = sql(
        "select ruang, pengguna_id, proses_id, isi, pilihan from pesan"
        " where campaign_id = :c order by dibuat_pada, (pengguna_id is null)",
        c=active.campaign,
    )
    assert [(r.ruang, r.pengguna_id, r.proses_id, r.isi, r.pilihan) for r in rows] == [
        ("sales", active.users["sales"], pid, "Berapa total diskon maksimal Sales?", None),
        ("sales", None, pid, first_answer, None),
    ]
    assert [(m["dari"], m["isi"], m["pilihan"]) for m in _messages(active, "sales")] == [
        ("pengguna", "Berapa total diskon maksimal Sales?", None),
        ("ai", first_answer, None),
    ]
    assert _messages(active, "marketing") == []
    assert _messages(active, "kreatif") == []
    assert sql(
        "select count(*) as n from log_aksi where perusahaan_id = :p",
        p=active.company,
    )[0].n == 0

    second_answer = "Kode promo yang dipakai adalah GLOW10."
    server.replies = [server.answer(_reply(second_answer))]
    events = _events(_send(active, "Apa kode promonya?", role="sales"))
    assert events[-1][0] == "selesai"
    assert _sent_context(server)["percakapan"] == [
        {"dari": "pengguna", "isi": "Berapa total diskon maksimal Sales?"},
        {"dari": "ai", "isi": first_answer},
    ]


def test_history_before_approval_is_excluded(active, server):
    sql(
        "insert into pesan (campaign_id, ruang, pengguna_id, isi, dibuat_pada)"
        " values (:c, 'sales', :u, 'Pesan lama', (select diputuskan_pada - interval '1 minute' from brief where id = :b))",
        c=active.campaign, u=active.users["sales"], b=active.brief,
    )
    sql(
        "insert into pesan (campaign_id, ruang, isi, dibuat_pada)"
        " values (:c, 'sales', 'Jawaban lama', (select diputuskan_pada - interval '30 seconds' from brief where id = :b))",
        c=active.campaign, b=active.brief,
    )
    sql(
        "insert into pesan (campaign_id, ruang, pengguna_id, isi, dibuat_pada)"
        " values (:c, 'sales', :u, 'Pesan baru', (select diputuskan_pada + interval '1 second' from brief where id = :b))",
        c=active.campaign, u=active.users["sales"], b=active.brief,
    )

    server.replies = [server.answer(_reply("Diskon campaign 10%."))]
    assert _events(_send(active, "Cek diskon", role="sales"))[-1][0] == "selesai"
    assert _sent_context(server)["percakapan"] == [
        {"dari": "pengguna", "isi": "Pesan baru"},
    ]


def test_uses_approved_brief_and_its_profile_version(active, server):
    newer_profile = add_profile(active, 2, 40)
    newer_brief = {**BRIEF, "diskon_persen": 35, "kode_promo": "BARU35"}
    sql(
        "insert into brief (campaign_id, versi, profil_id, status, isi)"
        " values (:c, 2, :p, 'draf', cast(:i as jsonb))",
        c=active.campaign, p=newer_profile, i=json.dumps(newer_brief),
    )

    server.replies = [server.answer(_reply("Diskon campaign 10% dengan kode GLOW10."))]
    assert _events(_send(active, "Apa diskonnya?", role="marketing"))[-1][0] == "selesai"

    sent = _sent_context(server)
    assert sent["peran penanya"] == "Marketing"
    assert sent["brief yang disetujui"]["diskon campaign"] == "10%"
    assert sent["brief yang disetujui"]["kode promo"] == "GLOW10"
    assert sent["profil perusahaan"]["batas diskon perusahaan"] == "25%"
    assert sent["profil perusahaan"]["kata terlarang"] == ["memutihkan"]


def test_invented_discount_is_retried(active, server):
    server.replies = [
        server.answer(_reply("Diskon maksimal 40%.")),
        server.answer(_reply("Diskon maksimal Sales 15%.")),
    ]
    events = _events(_send(active, role="sales"))
    assert events[-1][0] == "selesai"
    steps = [(d["nama"], d["status"]) for e, d in events if e == "langkah"]
    assert steps == [("jawab_chat", "diulang"), ("jawab_chat", "selesai")]
    assert events[-1][1]["hasil"]["pesan"] == "Diskon maksimal Sales 15%."
    assert _count_rows("pesan", active, "sales") == 2


def test_three_bad_answers_fail_without_saving(active, server):
    server.replies = [
        server.answer("bukan json"),
        server.answer(_reply("Diskon maksimal 40%.")),
        server.answer(_reply("Lihat diskon_persen.")),
    ]
    events = _events(_send(active, role="sales"))
    assert events[-1] == ("gagal", {"kode": "MODEL_GAGAL", "pesan": process.FAILURE_MESSAGES["MODEL_GAGAL"]})
    assert _count_rows("pesan", active, "sales") == 0
    assert sql("select count(*) as n from log_aksi where perusahaan_id = :p", p=active.company)[0].n == 0


def test_honest_missing_info_answer_passes(active, server):
    answer = "Nomor WhatsApp belum ada di profil perusahaan. Owner bisa menambahkannya."
    server.replies = [server.answer(_reply(answer))]
    events = _events(_send(active, "Berapa nomor WhatsApp toko?", role="sales"))
    assert events[-1][0] == "selesai"
    assert events[-1][1]["hasil"]["pesan"] == answer


def test_out_of_time_saves_nothing(active, server, monkeypatch):
    def expire():
        monkeypatch.setattr(process, "PROCESS_SECONDS", 0)

    server.replies = [_while_answering(server, expire, _reply("Diskon maksimal 15%."))]
    events = _events(_send(active, role="sales"))
    assert events[-1][1]["kode"] == "PROSES_TERLALU_LAMA"
    assert _count_rows("pesan", active, "sales") == 0


def test_brief_replaced_meanwhile_saves_nothing(active, server):
    def replace():
        sql("update brief set status = 'digantikan' where id = :id", id=active.brief)
        sql(
            "insert into brief (campaign_id, versi, profil_id, status, isi, diputuskan_oleh, diputuskan_pada)"
            " values (:c, 2, :p, 'disetujui', cast(:i as jsonb), :u, now())",
            c=active.campaign, p=active.profile, i=json.dumps(BRIEF), u=active.users["owner"],
        )

    server.replies = [_while_answering(server, replace, _reply("Diskon maksimal 15%."))]
    events = _events(_send(active, role="sales"))
    assert events[-1] == ("gagal", {"kode": "BRIEF_BERUBAH", "pesan": process.FAILURE_MESSAGES["BRIEF_BERUBAH"]})
    assert _count_rows("pesan", active, "sales") == 0


def _refused(room, response):
    assert (_count_rows("proses", room), _count_rows("pesan", room)) == (0, 0)
    return response.status_code, response.json()["error"]["kode"]


@pytest.mark.parametrize("status", ["draf", "menunggu"])
@pytest.mark.parametrize("role", ["marketing", "sales"])
def test_without_approved_brief(room, server, status, role):
    sql("update brief set status = :s where id = :id", s=status, id=room.brief)
    response = _send(room, role=role)
    assert _refused(room, response) == (409, "BRIEF_BELUM_DISETUJUI")
    assert response.json()["error"]["pesan"] == "Chat ini membutuhkan brief yang sudah disetujui Owner."


def test_roles_auth_and_other_company(active, make_room, server):
    assert _refused(active, CLIENT.post(f"/api/v1/campaign/{active.campaign}/pesan", json={"isi": "a"})) == (
        401, "TOKEN_TIDAK_SAH")
    assert _refused(active, _send(active, role="owner")) == (403, "PERAN_TIDAK_BERHAK")

    other = make_room()
    activate(other)
    for role in ("marketing", "sales"):
        for campaign in (other.campaign, uuid.uuid4()):
            assert _refused(active, _send(active, campaign=campaign, role=role)) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")
    assert _count_rows("proses", other) == 0


@pytest.mark.parametrize("body", [{"isi": ""}, {"isi": "   "}, {"isi": "a" * 2001}])
@pytest.mark.parametrize("role", ["marketing", "sales"])
def test_bad_body(active, server, body, role):
    assert _refused(active, _send(active, role=role, body=body)) == (422, "ISI_TIDAK_SAH")
