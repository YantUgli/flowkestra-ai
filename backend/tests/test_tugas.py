"""Tes integrasi endpoint tugas: buat dari brief, baca, dan ubah status."""
import json
import uuid

import pytest
from conftest import sql
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.agen import process
from app.agen.model import Provider
from app.main import app

CLIENT = TestClient(app)

BRIEF = {
    "nama_campaign": "Serum Januari",
    "tujuan": "Pelanggan lama membeli lagi",
    "audiens": "Perempuan 20-30 tahun",
    "produk": "Serum Contoh 30 ml",
    "harga_normal": 129_000,
    "diskon_persen": 10,
    "diskon_sales_maks_persen": 15,
    "kode_promo": "GLOW10",
    "channel": ["Instagram"],
    "anggaran_rupiah": 5_000_000,
    "tanggal_mulai": "2027-01-18",
    "tanggal_selesai": "2027-01-25",
    "target_reach": 20_000,
    "target_klik_wa": 300,
    "target_order": 60,
}

GOOD_ANSWER = {
    "marketing": [
        {"tahap": "tofu", "judul": "Unggah data reach", "rincian": "Unggah laporan reach untuk target 20.000."},
        {"tahap": "tofu", "judul": "Buat caption promo", "rincian": "Gunakan diskon 10%, harga Rp116.100, dan kode GLOW10."},
    ],
    "sales": [
        {"tahap": "bofu", "judul": "Kirim pesan WhatsApp", "rincian": "Diskon maksimal 15% dengan harga terendah Rp109.650."},
        {"tahap": "bofu", "judul": "Impor data order", "rincian": "Masukkan order terbaru untuk target 60 order."},
    ],
}


@pytest.fixture
def models(monkeypatch, model_server):
    providers = [Provider(model_server.url, SecretStr("k"), name, {}) for name in ("utama", "cadangan")]
    monkeypatch.setattr(process, "configured_providers", lambda: providers)
    return model_server


def _approve_brief(room, brief_id=None, status="disetujui"):
    target = brief_id or room.brief
    sql(
        "update brief set status = :status, isi = cast(:isi as jsonb),"
        " diputuskan_oleh = :u, diputuskan_pada = now()"
        " where id = :id",
        status=status,
        isi=json.dumps(BRIEF),
        u=room.users["owner"],
        id=target,
    )


def _read_sse(response):
    blocks = [block.split("\n") for block in response.text.strip().split("\n\n")]
    return [(e.removeprefix("event: "), json.loads(d.removeprefix("data: "))) for e, d in blocks]


def _post_tasks(room, role="owner", brief_id=None):
    target = brief_id or room.brief
    return CLIENT.post(f"/api/v1/brief/{target}/tugas", headers=room.headers[role])


def _get_tasks(room, role="owner", campaign_id=None):
    target = campaign_id or room.campaign
    return CLIENT.get(f"/api/v1/campaign/{target}/tugas", headers=room.headers[role])


def _patch_task(room, task_id, body, role="marketing"):
    return CLIENT.patch(f"/api/v1/tugas/{task_id}", json=body, headers=room.headers[role])


def _count_processes(company_id):
    return sql("select count(*) as total from proses where perusahaan_id = :c", c=company_id)[0].total


def _code(response):
    return response.json()["error"]["kode"]


def test_full_story_stream_rows_log_and_get_as_every_role(room, models):
    _approve_brief(room)
    models.replies = [models.answer(json.dumps(GOOD_ANSWER))]

    response = _post_tasks(room)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    assert response.headers["cache-control"] == "no-cache"
    assert response.headers["x-accel-buffering"] == "no"

    events = _read_sse(response)
    pid = events[0][1]["proses_id"]
    result = events[-1][1]["hasil"]

    assert [event for event, _ in events] == ["mulai", "langkah", "langkah", "selesai"]
    assert events[0] == ("mulai", {"proses_id": pid, "jenis": "susun_tugas"})
    assert events[1] == (
        "langkah",
        {"urutan": 1, "nama": "susun_tugas", "ringkasan": "Membagi brief menjadi tugas", "status": "selesai"},
    )
    assert events[2] == (
        "langkah",
        {"urutan": 2, "nama": "simpan_tugas", "ringkasan": "2 tugas Marketing dan 2 tugas Sales", "status": "selesai"},
    )
    assert events[3][1]["proses_id"] == pid

    rows = sql(
        "select id, peran, tahap, judul, rincian, status from tugas where brief_id = :b"
        " order by peran, case tahap when 'tofu' then 1 when 'mofu' then 2 else 3 end, judul, id",
        b=room.brief,
    )
    expected = [
        {"id": str(r.id), "peran": r.peran, "tahap": r.tahap, "judul": r.judul, "rincian": r.rincian, "status": r.status}
        for r in rows
    ]
    assert result == expected
    assert [(r["peran"], r["tahap"], r["judul"], r["status"]) for r in result] == [
        ("marketing", "tofu", "Buat caption promo", "belum"),
        ("marketing", "tofu", "Unggah data reach", "belum"),
        ("sales", "bofu", "Impor data order", "belum"),
        ("sales", "bofu", "Kirim pesan WhatsApp", "belum"),
    ]

    logs = sql("select aksi, objek, objek_id, sebelum, sesudah from log_aksi where objek_id = :b", b=room.brief)
    assert len(logs) == 1
    assert (logs[0].aksi, logs[0].objek, logs[0].sebelum, logs[0].sesudah) == (
        "susun_tugas",
        "brief",
        None,
        {"marketing": 2, "sales": 2},
    )

    for role in ("owner", "kreatif", "marketing", "sales"):
        listed = _get_tasks(room, role=role)
        assert listed.status_code == 200
        assert listed.json() == expected


def test_second_post_returns_existing_tasks_without_model_or_process_even_while_running(room, models):
    _approve_brief(room)
    models.replies = [models.answer(json.dumps(GOOD_ANSWER))]

    first_events = _read_sse(_post_tasks(room))
    first_result = first_events[-1][1]["hasil"]
    assert _count_processes(room.company) == 1
    assert len(models.requests) == 1

    sql(
        "insert into proses (perusahaan_id, campaign_id, pengguna_id, jenis)"
        " values (:c, :camp, :u, 'jelaskan_evaluasi')",
        c=room.company, camp=room.campaign, u=room.users["owner"],
    )

    second = _post_tasks(room)
    assert second.status_code == 200
    assert second.headers["content-type"].startswith("text/event-stream")
    assert second.headers["cache-control"] == "no-cache"
    assert second.headers["x-accel-buffering"] == "no"
    assert _read_sse(second) == [("selesai", {"proses_id": None, "hasil": first_result})]
    assert len(models.requests) == 1
    assert _count_processes(room.company) == 2


def test_missing_sales_tasks_is_retried_and_second_answer_is_stored(room, models):
    _approve_brief(room)
    missing_sales = {"marketing": GOOD_ANSWER["marketing"], "sales": []}
    models.replies = [models.answer(json.dumps(missing_sales)), models.answer(json.dumps(GOOD_ANSWER))]

    events = _read_sse(_post_tasks(room))
    assert len(models.requests) == 2
    assert [(d["nama"], d["status"]) for e, d in events if e == "langkah"] == [
        ("susun_tugas", "diulang"),
        ("susun_tugas", "selesai"),
        ("simpan_tugas", "selesai"),
    ]
    assert events[-1][0] == "selesai"
    assert len(events[-1][1]["hasil"]) == 4
    assert sql("select count(*) as total from tugas where brief_id = :b", b=room.brief)[0].total == 4


def test_three_bad_answers_give_model_gagal_and_no_tasks(room, models):
    _approve_brief(room)
    bad = {"marketing": GOOD_ANSWER["marketing"], "sales": []}
    models.replies = [models.answer(json.dumps(bad))] * 3

    events = _read_sse(_post_tasks(room))
    assert len(models.requests) == 3
    assert events[-1][0] == "gagal"
    assert events[-1][1]["kode"] == "MODEL_GAGAL"
    assert sql("select count(*) as total from tugas where brief_id = :b", b=room.brief)[0].total == 0

    proc = sql("select status, galat from proses where id = :pid", pid=events[0][1]["proses_id"])[0]
    assert (proc.status, proc.galat) == ("gagal", "MODEL_GAGAL")


def test_out_of_time_stores_nothing(room, models, monkeypatch):
    _approve_brief(room)
    body = json.dumps({
        "choices": [{"message": {"content": json.dumps(GOOD_ANSWER)}, "finish_reason": "stop"}],
        "usage": {"prompt_tokens": 10, "completion_tokens": 5},
    }).encode()

    def expire_then_answer(handler):
        monkeypatch.setattr(process, "PROCESS_SECONDS", 0)
        models.raw(body)(handler)

    models.replies = [expire_then_answer]
    events = _read_sse(_post_tasks(room))
    assert events[-1][0] == "gagal"
    assert events[-1][1]["kode"] == "PROSES_TERLALU_LAMA"
    assert sql("select count(*) as total from tugas where brief_id = :b", b=room.brief)[0].total == 0
    assert sql("select count(*) as total from log_aksi where objek_id = :b", b=room.brief)[0].total == 0

    proc = sql("select status, galat from proses where id = :pid", pid=events[0][1]["proses_id"])[0]
    assert (proc.status, proc.galat) == ("gagal", "PROSES_TERLALU_LAMA")


def test_tick_off_and_back_logs_only_real_changes(room, models):
    _approve_brief(room)
    models.replies = [models.answer(json.dumps(GOOD_ANSWER))]
    tasks = _read_sse(_post_tasks(room))[-1][1]["hasil"]
    task_id = next(t["id"] for t in tasks if t["peran"] == "marketing")

    done = _patch_task(room, task_id, {"status": "selesai"}, role="marketing")
    assert done.status_code == 200
    assert done.json()["status"] == "selesai"

    same = _patch_task(room, task_id, {"status": "selesai"}, role="marketing")
    assert same.status_code == 200
    assert same.json()["status"] == "selesai"

    back = _patch_task(room, task_id, {"status": "belum"}, role="marketing")
    assert back.status_code == 200
    assert back.json()["status"] == "belum"

    logs = sql(
        "select aksi, objek, sebelum, sesudah from log_aksi where objek_id = :id order by id",
        id=task_id,
    )
    assert len(logs) == 2
    assert [(r.aksi, r.objek, r.sebelum, r.sesudah) for r in logs] == [
        ("ubah_tugas", "tugas", {"status": "belum"}, {"status": "selesai"}),
        ("ubah_tugas", "tugas", {"status": "selesai"}, {"status": "belum"}),
    ]


def test_wrong_role_on_patch(room, models):
    _approve_brief(room)
    models.replies = [models.answer(json.dumps(GOOD_ANSWER))]
    tasks = _read_sse(_post_tasks(room))[-1][1]["hasil"]
    marketing_id = next(t["id"] for t in tasks if t["peran"] == "marketing")
    sales_id = next(t["id"] for t in tasks if t["peran"] == "sales")

    wrong_sales = _patch_task(room, marketing_id, {"status": "selesai"}, role="sales")
    assert wrong_sales.status_code == 403
    assert _code(wrong_sales) == "PERAN_TIDAK_BERHAK"
    assert wrong_sales.json()["error"]["pesan"] == "Tugas ini milik peran Marketing."

    wrong_marketing = _patch_task(room, sales_id, {"status": "selesai"}, role="marketing")
    assert wrong_marketing.status_code == 403
    assert _code(wrong_marketing) == "PERAN_TIDAK_BERHAK"
    assert wrong_marketing.json()["error"]["pesan"] == "Tugas ini milik peran Sales."

    for role in ("owner", "kreatif"):
        refused = _patch_task(room, marketing_id, {"status": "selesai"}, role=role)
        assert (refused.status_code, _code(refused)) == (403, "PERAN_TIDAK_BERHAK")


def test_other_company_and_missing_ids(room, make_room, models):
    other = make_room()
    _approve_brief(other)
    models.replies = [models.answer(json.dumps(GOOD_ANSWER))]
    other_tasks = _read_sse(_post_tasks(other))[-1][1]["hasil"]
    other_task_id = other_tasks[0]["id"]

    assert _count_processes(room.company) == 0

    post_other = _post_tasks(room, brief_id=other.brief)
    assert (post_other.status_code, _code(post_other)) == (404, "BRIEF_TIDAK_DITEMUKAN")
    assert post_other.json()["error"]["pesan"] == "Brief tidak ditemukan."
    assert _count_processes(room.company) == 0

    get_other = _get_tasks(room, campaign_id=other.campaign)
    assert (get_other.status_code, _code(get_other)) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")

    for target in (other_task_id, uuid.uuid4()):
        patch_other = _patch_task(room, target, {"status": "selesai"}, role="marketing")
        assert (patch_other.status_code, _code(patch_other)) == (404, "TUGAS_TIDAK_DITEMUKAN")
        assert patch_other.json()["error"]["pesan"] == "Tugas tidak ditemukan."


def test_replaced_brief_rejects_patch_and_new_approved_brief_starts_empty(room, models):
    _approve_brief(room)
    models.replies = [models.answer(json.dumps(GOOD_ANSWER))]
    tasks = _read_sse(_post_tasks(room))[-1][1]["hasil"]
    marketing_id = next(t["id"] for t in tasks if t["peran"] == "marketing")

    sql("update brief set status = 'digantikan' where id = :id", id=room.brief)
    refused = _patch_task(room, marketing_id, {"status": "selesai"}, role="marketing")
    assert (refused.status_code, _code(refused)) == (409, "STATUS_TIDAK_SESUAI")
    assert refused.json()["error"]["pesan"] == "Tugas ini berasal dari brief yang sudah diganti."

    new_brief = sql(
        "insert into brief (campaign_id, versi, profil_id, status, isi, diputuskan_oleh, diputuskan_pada)"
        " values (:c, 2, :p, 'disetujui', cast(:isi as jsonb), :u, now()) returning id",
        c=room.campaign,
        p=room.profile,
        isi=json.dumps(BRIEF),
        u=room.users["owner"],
    )[0].id
    assert new_brief != room.brief
    assert _get_tasks(room).json() == []


def test_get_without_approved_brief_returns_empty_list(room):
    response = _get_tasks(room)
    assert response.status_code == 200
    assert response.json() == []


def test_auth_and_role_checks_for_post(room):
    _approve_brief(room)
    assert CLIENT.post(f"/api/v1/brief/{room.brief}/tugas").status_code == 401
    for role in ("kreatif", "marketing", "sales"):
        response = _post_tasks(room, role=role)
        assert (response.status_code, _code(response)) == (403, "PERAN_TIDAK_BERHAK")
    assert _count_processes(room.company) == 0


@pytest.mark.parametrize("status", ["draf", "menunggu", "digantikan"])
def test_post_refused_for_non_approved_brief_without_process(room, status):
    if status == "digantikan":
        _approve_brief(room, status="digantikan")
    else:
        sql("update brief set status = :s where id = :id", s=status, id=room.brief)

    response = _post_tasks(room)
    assert (response.status_code, _code(response)) == (409, "BRIEF_BELUM_DISETUJUI")
    assert response.json()["error"]["pesan"] == "Tugas hanya dibuat dari brief yang sudah disetujui Owner."
    assert _count_processes(room.company) == 0


@pytest.mark.parametrize("body,field", [
    ({"status": "proses"}, "status"),
    ({"status": "selesai", "judul": "Lain"}, "judul"),
])
def test_invalid_patch_body_returns_422(room, models, body, field):
    _approve_brief(room)
    models.replies = [models.answer(json.dumps(GOOD_ANSWER))]
    tasks = _read_sse(_post_tasks(room))[-1][1]["hasil"]
    task_id = next(t["id"] for t in tasks if t["peran"] == "marketing")

    response = _patch_task(room, task_id, body, role="marketing")
    assert (response.status_code, _code(response)) == (422, "ISI_TIDAK_SAH")
    assert response.json()["error"]["rincian"] == [field]


def test_funnel_order_and_tahap_on_all_endpoints(room, models):
    _approve_brief(room)
    funnel_answer = {
        "marketing": [
            {"tahap": "bofu", "judul": "Ajak beli ulang", "rincian": "Siapkan materi pengingat order."},
            {"tahap": "mofu", "judul": "Pasang tautan chat", "rincian": "Pasang tautan untuk target 300 klik WhatsApp."},
            {"tahap": "tofu", "judul": "Ziarah konten promo", "rincian": "Siapkan caption diskon 10%."},
        ],
        "sales": [
            {"tahap": "bofu", "judul": "Arahkan order", "rincian": "Hubungi pelanggan untuk target 60 order."},
            {"tahap": "mofu", "judul": "Bantu jawab chat", "rincian": "Jawab pertanyaan pelanggan dari tautan."},
            {"tahap": "tofu", "judul": "Cek materi tayang", "rincian": "Lihat konten promo yang sudah tayang."},
        ],
    }
    models.replies = [models.answer(json.dumps(funnel_answer))]

    created = _read_sse(_post_tasks(room))[-1][1]["hasil"]
    expected_order = [
        ("marketing", "tofu", "Ziarah konten promo"),
        ("marketing", "mofu", "Pasang tautan chat"),
        ("marketing", "bofu", "Ajak beli ulang"),
        ("sales", "tofu", "Cek materi tayang"),
        ("sales", "mofu", "Bantu jawab chat"),
        ("sales", "bofu", "Arahkan order"),
    ]
    assert [(t["peran"], t["tahap"], t["judul"]) for t in created] == expected_order

    stored = sql(
        "select peran, tahap, judul from tugas where brief_id = :b"
        " order by peran, case tahap when 'tofu' then 1 when 'mofu' then 2 else 3 end, judul, id",
        b=room.brief,
    )
    assert [(r.peran, r.tahap, r.judul) for r in stored] == expected_order

    listed = _get_tasks(room).json()
    assert listed == created

    mofu_task = next(t for t in listed if t["peran"] == "marketing" and t["tahap"] == "mofu")
    patched = _patch_task(room, mofu_task["id"], {"status": "selesai"}, role="marketing")
    assert patched.status_code == 200
    assert patched.json() == {**mofu_task, "status": "selesai"}
