"""Tes proses AI: aliran progres, catatan langkah, model cadangan, dan batas pemakaian."""
import asyncio
import json
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel, SecretStr
from sqlalchemy import text

from app.agen import process
from app.agen.model import Provider
from app.agen.process import ProcessError, start_process, stream_process
from app.api.errors import ApiError
from app.api.session import CurrentUser
from app.config import pengaturan
from app.db.koneksi import mesin
from app.main import app

CLIENT = TestClient(app)
MESSAGES = [{"role": "user", "content": "Promo mulai kapan?"}]
RETRY = "Jawaban AI belum bisa dipakai, mencoba lagi"


class Answer(BaseModel):
    mulai: date


GOOD = '{"mulai": "2026-12-01"}'


def _sql(query: str, **params):
    with mesin().begin() as conn:
        result = conn.execute(text(query), params)
        return result.fetchall() if result.returns_rows else None


def _row(run):
    return _sql("select * from proses where id = :id", id=run.id)[0]


@pytest.fixture
def make_room():
    """Pembuat ruang demo: pengguna dan header token per peran."""
    ids = []

    def make():
        data = CLIENT.post("/api/v1/demo").json()
        company = data["perusahaan"]
        ids.append(company["id"])
        users = {
            a["peran"]: CurrentUser(uuid.UUID(a["token"].split(".")[0]), a["nama"], a["peran"],
                                    uuid.UUID(company["id"]), company["nama"])
            for a in data["akun"]
        }
        return users, {a["peran"]: {"Authorization": f"Bearer {a['token']}"} for a in data["akun"]}

    yield make
    for company_id in ids:
        _sql("delete from perusahaan where id = :id", id=company_id)


@pytest.fixture
def user(make_room):
    return make_room()[0]["kreatif"]


@pytest.fixture
def models(monkeypatch, model_server):
    """Model utama dan cadangan yang sama-sama dilayani server lokal."""
    providers = [Provider(model_server.url, SecretStr("k"), name, {}) for name in ("utama", "cadangan")]
    monkeypatch.setattr(process, "configured_providers", lambda: providers)
    return model_server


def _ask(run):
    answer = yield from run.ask("isi_brief", "Mengisi brief", MESSAGES, Answer)
    return {"mulai": answer.mulai}


def _stream(run, work):
    """Menjalankan aliran sampai habis. Mengembalikan balasan HTTP dan daftar (event, data)."""
    response = TestClient(stream_process(run, work)).get("/")
    blocks = [block.split("\n") for block in response.text.strip().split("\n\n")]
    return response, [(e.removeprefix("event: "), json.loads(d.removeprefix("data: "))) for e, d in blocks]


# ─── aliran dan langkah ───────────────────────────────────────────────────────

def test_stream_and_steps(user, models):
    """Event berurutan, langkah tersimpan lengkap, dan tanggal di jawaban AI tidak merusak penyimpanan."""
    models.replies = [models.answer(GOOD, usage=(10, 5))]

    def work(run):
        yield run.step("baca_chat", "Membaca “chat”", details_in={"jumlah": 2})
        time.sleep(0.05)
        result = yield from _ask(run)
        return result

    run = start_process(user, "susun_brief")
    response, events = _stream(run, work)
    assert response.headers["content-type"].startswith("text/event-stream")
    assert response.headers["cache-control"] == "no-cache"
    assert response.headers["x-accel-buffering"] == "no"
    pid = str(run.id)
    assert events == [
        ("mulai", {"proses_id": pid, "jenis": "susun_brief"}),
        ("langkah", {"urutan": 1, "nama": "baca_chat", "ringkasan": "Membaca “chat”", "status": "selesai"}),
        ("langkah", {"urutan": 2, "nama": "isi_brief", "ringkasan": "Mengisi brief", "status": "selesai"}),
        ("selesai", {"proses_id": pid, "hasil": {"mulai": "2026-12-01"}}),
    ]
    first, second = _sql("select * from langkah where proses_id = :id order by urutan", id=run.id)
    assert (first.masukan, first.keluaran) == ({"jumlah": 2}, {"ringkasan": "Membaca “chat”"})
    assert second.masukan == {"model": "utama", "pesan": MESSAGES}
    assert second.keluaran == {"ringkasan": "Mengisi brief", "jawaban": {"mulai": "2026-12-01"}}
    assert first.durasi_ms < 50 <= second.durasi_ms
    row = _row(run)
    assert (row.status, row.galat, row.model, row.token_masuk, row.token_keluar) == ("selesai", None, "utama", 10, 5)
    assert row.selesai >= row.mulai


def test_retry_then_fallback(user, models):
    """Model utama dicoba dua kali, lalu cadangan. Token dari jawaban yang ditolak tetap dihitung."""
    models.replies = [models.raw(b"", 500), models.answer(GOOD, "length", (7, 3)), models.answer(GOOD, usage=(10, 5))]
    run = start_process(user, "susun_brief")
    _, events = _stream(run, _ask)
    assert [body["model"] for _, body in models.requests] == ["utama", "utama", "cadangan"]
    assert [(d["ringkasan"], d["status"]) for e, d in events if e == "langkah"] == [
        (RETRY, "diulang"), (RETRY, "diulang"), ("Mengisi brief", "selesai")]
    assert events[-1][0] == "selesai"
    reasons = _sql("select keluaran ->> 'galat' as g from langkah where proses_id = :id order by urutan", id=run.id)
    assert [r.g for r in reasons] == ["HTTP 500", "jawaban terpotong (length)", None]
    row = _row(run)
    assert (row.model, row.token_masuk, row.token_keluar) == ("cadangan", 17, 8)


def test_all_models_fail_then_try_again(user, models):
    """Proses yang gagal tercatat, dan pengguna langsung bisa mencoba lagi."""
    models.replies = [models.raw(b"", 500)] * 3 + [models.answer(GOOD)]
    run = start_process(user, "susun_brief")
    _, events = _stream(run, _ask)
    assert [d["status"] for e, d in events if e == "langkah"] == ["diulang", "diulang", "gagal"]
    assert events[-1] == ("gagal", {"kode": "MODEL_GAGAL", "pesan": "AI belum bisa menjawab. Coba lagi."})
    row = _row(run)
    assert (row.status, row.galat, row.selesai is not None) == ("gagal", "MODEL_GAGAL", True)
    assert _stream(start_process(user, "susun_brief"), _ask)[1][-1][0] == "selesai"


def test_no_provider(user, monkeypatch):
    monkeypatch.setattr(process, "configured_providers", lambda: [])
    assert _stream(start_process(user, "susun_brief"), _ask)[1][-1][1]["kode"] == "MODEL_GAGAL"


def _crash(run):
    yield run.step("a", "A")
    raise RuntimeError("alamat database rahasia")


def _not_json(run):
    yield run.step("a", "A")
    return {"x": object()}


def test_unexpected_error_not_leaked(user):
    run = start_process(user, "susun_brief")
    response, events = _stream(run, _crash)
    assert events[-1] == ("gagal", {"kode": "PROSES_GAGAL", "pesan": "Proses AI gagal. Coba lagi."})
    assert "rahasia" not in response.text
    assert _row(run).galat == "PROSES_GAGAL"


def test_result_not_serializable(user):
    """Hasil yang tidak bisa dikirim membuat proses gagal, bukan tercatat selesai."""
    run = start_process(user, "susun_brief")
    assert _stream(run, _not_json)[1][-1][0] == "gagal"
    assert _row(run).status == "gagal"


@pytest.mark.parametrize("call_seconds, process_seconds, last_event, steps", [
    (0.3, 60, "selesai", ["diulang", "selesai"]),   # batas per panggilan: lanjut ke percobaan berikutnya
    (60, 0.3, "gagal", ["diulang"]),                # batas per proses: berhenti
])
def test_time_limits(user, models, monkeypatch, call_seconds, process_seconds, last_event, steps):
    monkeypatch.setattr(process, "CALL_SECONDS", call_seconds)
    monkeypatch.setattr(process, "PROCESS_SECONDS", process_seconds)
    models.replies = [lambda handler: time.sleep(1), models.answer(GOOD)]
    run = start_process(user, "susun_brief")
    _, events = _stream(run, _ask)
    assert events[-1][0] == last_event
    assert [d["status"] for e, d in events if e == "langkah"] == steps
    first = _sql("select keluaran ->> 'galat' as g from langkah where proses_id = :id and urutan = 1", id=run.id)
    assert first[0].g == "waktu habis"
    assert _row(run).galat == (None if last_event == "selesai" else "PROSES_TERLALU_LAMA")


@pytest.mark.parametrize("spec_version", ["2.3", "2.4"])
@pytest.mark.parametrize("events_before", [0, 2])
def test_disconnect_releases_user(user, spec_version, events_before):
    """Koneksi putus, di awal maupun di tengah, langsung menandai proses gagal dan membebaskan pengguna."""
    run = start_process(user, "susun_brief")

    def work(run):
        for i in range(50):
            time.sleep(0.02)
            yield run.step(f"l{i}", "Langkah")
        return {}

    async def disconnect():
        gone = asyncio.Event()
        sent = 0

        async def receive():
            await gone.wait()
            return {"type": "http.disconnect"}

        async def send(message):
            nonlocal sent
            if sent > events_before and spec_version == "2.4":
                raise OSError("klien sudah pergi")
            sent += 1
            if sent > events_before:
                gone.set()

        scope = {"type": "http", "asgi": {"spec_version": spec_version}}
        try:
            await stream_process(run, work)(scope, receive, send)
        except Exception as error:  # Starlette melempar ClientDisconnect pada spec 2.4
            assert type(error).__name__ == "ClientDisconnect"

    asyncio.run(disconnect())
    row = _row(run)
    assert (row.status, row.galat) == ("gagal", "KONEKSI_TERPUTUS")
    assert _sql("select count(*) as n from langkah where proses_id = :id", id=run.id)[0].n < 50
    start_process(user, "susun_brief")


def test_finish_after_released(user):
    """Proses yang sudah dilepas karena terlalu lama tidak bisa berubah menjadi selesai."""
    run = start_process(user, "susun_brief")
    _sql("update proses set status = 'gagal', galat = 'PROSES_TERLALU_LAMA' where id = :id", id=run.id)
    with pytest.raises(ProcessError):
        run.finish()
    assert _row(run).status == "gagal"


# ─── memulai proses dan batas pemakaian ───────────────────────────────────────

def _refused(user, *args) -> tuple[int, str]:
    with pytest.raises(ApiError) as error:
        start_process(user, *args)
    return error.value.status, error.value.code


def test_campaign_of_other_company(make_room):
    (mine, _), (other, _) = make_room(), make_room()
    campaign = _sql("insert into campaign (perusahaan_id, nama, dibuat_oleh) values (:c, 'A', :u) returning id",
                    c=other["kreatif"].company_id, u=other["kreatif"].id)[0].id
    assert _refused(mine["kreatif"], "susun_brief", campaign) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")
    run = start_process(other["kreatif"], "susun_brief", campaign)
    assert _row(run).campaign_id == campaign


def test_one_process_per_user(make_room):
    """Satu pengguna satu proses. Rekan satu ruang tidak ikut tertahan."""
    users, _ = make_room()
    old = start_process(users["kreatif"], "susun_brief")
    assert _refused(users["kreatif"], "susun_brief") == (409, "PROSES_MASIH_BERJALAN")
    start_process(users["sales"], "jawab_chat")
    _sql("update proses set mulai = now() - interval '140 seconds' where id = :id", id=old.id)
    assert _refused(users["kreatif"], "susun_brief")[0] == 409
    _sql("update proses set mulai = now() - interval '151 seconds' where id = :id", id=old.id)
    start_process(users["kreatif"], "susun_brief")
    assert (_row(old).status, _row(old).galat) == ("gagal", "PROSES_TERLALU_LAMA")


def test_room_limit(make_room, monkeypatch):
    """Proses gagal ikut dihitung, dan ruang lain tidak terpengaruh."""
    (users, _), (other, _) = make_room(), make_room()
    monkeypatch.setattr(pengaturan(), "room_process_limit", 2)
    for _ in range(2):
        start_process(users["kreatif"], "susun_brief").fail("MODEL_GAGAL")
    assert _refused(users["owner"], "susun_tugas") == (429, "BATAS_PROSES_AI")
    start_process(other["owner"], "susun_tugas")


def test_daily_limit(make_room, monkeypatch):
    """Batas harian menghitung semua ruang, hanya untuk 24 jam terakhir."""
    (users, _), (other, _) = make_room(), make_room()
    before = _sql("select count(*) as n from proses where mulai > now() - interval '24 hours'")[0].n
    monkeypatch.setattr(pengaturan(), "daily_process_limit", before + 1)
    run = start_process(users["kreatif"], "susun_brief")
    assert _refused(other["kreatif"], "susun_brief") == (429, "BATAS_PROSES_AI")
    _sql("update proses set mulai = now() - interval '25 hours' where id = :id", id=run.id)
    start_process(other["kreatif"], "susun_brief")


@pytest.mark.parametrize("roles, limit, codes", [
    (["kreatif"] * 4, 40, {409}),
    (["owner", "kreatif", "marketing", "sales"], 1, {429}),
])
def test_simultaneous_start(make_room, monkeypatch, roles, limit, codes):
    """Permintaan serentak tidak bisa lolos bersama: tepat satu yang berhasil."""
    users, _ = make_room()
    monkeypatch.setattr(pengaturan(), "room_process_limit", limit)
    barrier = threading.Barrier(len(roles), timeout=10)

    def start(role):
        barrier.wait()
        try:
            start_process(users[role], "susun_brief")
        except ApiError as error:
            return error.status
        return 200

    with ThreadPoolExecutor(len(roles)) as pool:
        results = list(pool.map(start, roles))
    assert results.count(200) == 1 and set(results) - {200} == codes


# ─── GET /proses/{id} ─────────────────────────────────────────────────────────

def test_read_process(make_room, models):
    """Semua peran di ruang yang sama bisa membaca. Isi prompt, model, dan token tidak ikut keluar."""
    users, headers = make_room()
    models.replies = [models.raw(b"", 500), models.answer(GOOD)]
    run = start_process(users["kreatif"], "susun_brief")
    _stream(run, _ask)
    bodies = [CLIENT.get(f"/api/v1/proses/{run.id}", headers=h).json() for h in headers.values()]
    assert len(bodies) == 4 and all(body == bodies[0] for body in bodies)
    body = bodies[0]
    assert all(isinstance(step.pop("durasi_ms"), int) for step in body["langkah"])
    assert date.fromisoformat(body.pop("mulai")[:10]) and date.fromisoformat(body.pop("selesai")[:10])
    assert body == {
        "id": str(run.id), "jenis": "susun_brief", "status": "selesai", "galat": None,
        "langkah": [
            {"urutan": 1, "nama": "isi_brief", "ringkasan": RETRY, "status": "diulang"},
            {"urutan": 2, "nama": "isi_brief", "ringkasan": "Mengisi brief", "status": "selesai"},
        ],
    }


@pytest.mark.parametrize("change, status, code", [
    ("galat = null", "berjalan", None),
    ("mulai = now() - interval '151 seconds'", "gagal", "PROSES_TERLALU_LAMA"),
    ("status = 'gagal', galat = 'KONEKSI_TERPUTUS'", "gagal", "KONEKSI_TERPUTUS"),
    ("status = 'gagal', galat = 'psycopg: rahasia'", "gagal", "PROSES_GAGAL"),
])
def test_read_failure(make_room, change, status, code):
    """Proses yang terlalu lama tampil gagal tanpa mengubah database. Galat asing tidak ditampilkan."""
    users, headers = make_room()
    run = start_process(users["kreatif"], "susun_brief")
    _sql(f"update proses set {change} where id = :id", id=run.id)
    before = _row(run)
    body = CLIENT.get(f"/api/v1/proses/{run.id}", headers=headers["owner"]).json()
    expected = code and {"kode": code, "pesan": process.FAILURE_MESSAGES[code]}
    assert (body["status"], body["galat"]) == (status, expected)
    assert _row(run) == before


def test_read_refused(make_room):
    (users, headers), (_, other) = make_room(), make_room()
    run = start_process(users["kreatif"], "susun_brief")
    assert CLIENT.get(f"/api/v1/proses/{run.id}").status_code == 401
    not_found = {"error": {"kode": "PROSES_TIDAK_DITEMUKAN", "pesan": "Proses tidak ditemukan.", "rincian": []}}
    for process_id, header in [(run.id, other["owner"]), (uuid.uuid4(), headers["owner"])]:
        response = CLIENT.get(f"/api/v1/proses/{process_id}", headers=header)
        assert (response.status_code, response.json()) == (404, not_found)
    response = CLIENT.get("/api/v1/proses/bukan-uuid", headers=headers["owner"])
    assert (response.status_code, response.json()["error"]["kode"]) == (422, "ISI_TIDAK_SAH")
