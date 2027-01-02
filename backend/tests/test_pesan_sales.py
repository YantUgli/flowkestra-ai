"""Tes integrasi POST /campaign/{campaign_id}/aset/pesan dan POST /aset/{asset_id}/tautan-wa."""
import json
import uuid
from datetime import date, timedelta
from urllib.parse import parse_qs, unquote, urlparse

import pytest
from conftest import sql
from fastapi.testclient import TestClient
from pydantic import SecretStr
from test_aset import GOOD, activate, add_asset

from app.agen import process
from app.agen.model import Provider
from app.aturan.waktu import today_wib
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


def _add_customer(room, name, phone, days_ago, *, allowed=True, complained=False, products=None):
    customer_id = sql(
        "insert into pelanggan (perusahaan_id, nama, no_hp, boleh_dihubungi)"
        " values (:c, :n, :h, :a) returning id",
        c=room.company, n=name, h=phone, a=allowed,
    )[0].id
    for idx, day in enumerate(days_ago):
        product = products[idx] if products else "Serum Lama"
        sql(
            "insert into pesanan (perusahaan_id, pelanggan_id, nomor, tanggal, produk, jumlah, total, dikomplain)"
            " values (:c, :p, :n, :t, :prod, 1, 129000, :k)",
            c=room.company,
            p=customer_id,
            n=f"{phone}-{day}-{idx}",
            t=today_wib() - timedelta(days=day),
            prod=product,
            k=complained and day == min(days_ago),
        )
    return customer_id


def _read_sse(response):
    blocks = [block.split("\n") for block in response.text.strip().split("\n\n")]
    return [(e.removeprefix("event: "), json.loads(d.removeprefix("data: "))) for e, d in blocks]


def _post_messages(room, customer_ids, role="sales", campaign_id=None, body=None):
    target = campaign_id or room.campaign
    payload = {"pelanggan_id": [str(cid) for cid in customer_ids]} if body is None else body
    return CLIENT.post(f"/api/v1/campaign/{target}/aset/pesan", json=payload, headers=room.headers[role])


def _post_link(room, asset_id, role="sales"):
    return CLIENT.post(f"/api/v1/aset/{asset_id}/tautan-wa", headers=room.headers[role])


def _count_processes(company_id):
    return sql("select count(*) as total from proses where perusahaan_id = :c", c=company_id)[0].total


def _messages_reply(items):
    return json.dumps({"pesan": [{"nomor": n, "isi": text} for n, text in items]}, ensure_ascii=False)


def test_full_story_two_segments_privacy_and_whatsapp_link(active, models):
    lost_name, lost_phone = "Rina Kartika", "6281200001001"
    due_name, due_phone = "Sari Melati", "6281200001002"
    lost_id = _add_customer(
        active, lost_name, lost_phone, [100, 130, 160],
        products=["Krim Malam", "Serum Lama", "Sabun"],
    )
    due_id = _add_customer(
        active, due_name, due_phone, [35, 67, 99],
        products=["Serum Botol Baru", "Toner Lama", "Cleanser Awal"],
    )

    msg_lost_template = (
        "Halo [nama]!\nAda diskon 15% & promo #GLOW10 + bonus, jadi Rp109.650 😀 Mau pesan sekarang?"
    )
    msg_due_template = "Halo [nama], ada diskon 10% hanya Rp116.100 pakai kode GLOW10. Mau coba lagi?"
    # Sengaja dibalik urutannya untuk memastikan pencocokan memakai nomor
    models.replies = [models.answer(_messages_reply([(2, msg_due_template), (1, msg_lost_template)]))]

    response = _post_messages(active, [lost_id, due_id])
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")

    sent_payload = json.loads(models.requests[0][1]["messages"][1]["content"])
    assert sent_payload["penerima"] == [
        {
            "nomor": 1,
            "situasi": "sudah lama tidak membeli",
            "diskon": "15%",
            "harga setelah diskon": "Rp109.650",
            "produk terakhir": "Krim Malam",
        },
        {
            "nomor": 2,
            "situasi": "waktunya beli lagi",
            "diskon": "10%",
            "harga setelah diskon": "Rp116.100",
            "produk terakhir": "Serum Botol Baru",
        },
    ]

    events = _read_sse(response)
    pid = events[0][1]["proses_id"]
    results = events[-1][1]["hasil"]
    assert len(results) == 2
    first_id, second_id = uuid.UUID(results[0]["id"]), uuid.UUID(results[1]["id"])

    expected_first_text = msg_lost_template.replace("[nama]", lost_name)
    expected_second_text = msg_due_template.replace("[nama]", due_name)
    expected_results = [
        {
            "id": str(first_id),
            "jenis": "pesan",
            "brief_id": str(active.brief),
            "brief_versi": 1,
            "pelanggan": {"id": str(lost_id), "nama": lost_name},
            "isi": expected_first_text,
            "diskon_persen": 15,
            "status": "lolos",
            "pelanggaran": [],
        },
        {
            "id": str(second_id),
            "jenis": "pesan",
            "brief_id": str(active.brief),
            "brief_versi": 1,
            "pelanggan": {"id": str(due_id), "nama": due_name},
            "isi": expected_second_text,
            "diskon_persen": 10,
            "status": "lolos",
            "pelanggaran": [],
        },
    ]
    assert events == [
        ("mulai", {"proses_id": pid, "jenis": "buat_pesan"}),
        ("langkah", {"urutan": 1, "nama": "buat_pesan", "ringkasan": "Menulis 2 pesan", "status": "selesai"}),
        ("langkah", {"urutan": 2, "nama": "periksa_aset", "ringkasan": "2 pesan sesuai brief", "status": "selesai"}),
        ("selesai", {"proses_id": pid, "hasil": expected_results}),
    ]

    # Nama dan nomor HP tidak pernah dikirim ke model atau disimpan di langkah
    for _, req_body in models.requests:
        serialized = json.dumps(req_body, ensure_ascii=False)
        for secret in (lost_name, lost_phone, due_name, due_phone):
            assert secret not in serialized

    steps = sql("select urutan, masukan, keluaran from langkah where proses_id = :pid order by urutan", pid=pid)
    for step in steps:
        serialized = json.dumps({"masukan": step.masukan, "keluaran": step.keluaran}, ensure_ascii=False)
        for secret in (lost_name, lost_phone, due_name, due_phone):
            assert secret not in serialized
    assert steps[1].keluaran == {
        "ringkasan": "2 pesan sesuai brief",
        "pesan": [
            {"aset_id": str(first_id), "pelanggaran": []},
            {"aset_id": str(second_id), "pelanggaran": []},
        ],
    }

    rows = {r.id: r for r in sql("select * from aset where id in (:a, :b)", a=first_id, b=second_id)}
    assert (rows[first_id].pelanggan_id, rows[first_id].diskon_persen, rows[first_id].isi) == (
        lost_id, 15, expected_first_text,
    )
    assert (rows[second_id].pelanggan_id, rows[second_id].diskon_persen, rows[second_id].isi) == (
        due_id, 10, expected_second_text,
    )

    logs = sql("select * from log_aksi where objek_id in (:a, :b) order by id", a=first_id, b=second_id)
    assert [(l.aksi, l.objek_id, l.pengguna_id) for l in logs] == [
        ("buat_pesan", first_id, active.users["sales"]),
        ("buat_pesan", second_id, active.users["sales"]),
    ]

    approved = CLIENT.post(f"/api/v1/aset/{first_id}/setujui", headers=active.headers["sales"])
    assert approved.status_code == 200

    link_resp = _post_link(active, first_id)
    assert link_resp.status_code == 200
    url = link_resp.json()["url"]
    parsed = urlparse(url)
    assert (parsed.scheme, parsed.netloc, parsed.path) == ("https", "wa.me", f"/{lost_phone}")
    assert parsed.query.startswith("text=")
    raw_text = parsed.query.removeprefix("text=")
    for encoded in ("%0A", "%26", "%23", "%2B"):
        assert encoded in raw_text
    assert unquote(raw_text) == expected_first_text
    assert parse_qs(parsed.query, keep_blank_values=True)["text"] == [expected_first_text]

    # Membuka tautan tidak mengubah status aset dan tidak mencatat isi atau nomor HP
    assert sql("select status from aset where id = :id", id=first_id)[0].status == "disetujui"
    wa_logs = sql("select * from log_aksi where objek_id = :id and aksi = 'buka_whatsapp'", id=first_id)
    assert len(wa_logs) == 1
    assert (wa_logs[0].sebelum, wa_logs[0].sesudah) == (None, None)
    all_logs = sql("select sebelum, sesudah from log_aksi where perusahaan_id = :c", c=active.company)
    for row in all_logs:
        serialized = json.dumps({"sebelum": row.sebelum, "sesudah": row.sesudah}, ensure_ascii=False)
        assert lost_phone not in serialized
        assert due_phone not in serialized


def test_wrong_percent_held_and_link_checks_status(active, models):
    due_id = _add_customer(active, "Sari Melati", "6281200001002", [35, 67, 99])
    models.replies = [models.answer(_messages_reply([(1, "Halo [nama], diskon 20% pakai kode GLOW10!")]))]

    events = _read_sse(_post_messages(active, [due_id]))
    result = events[-1][1]["hasil"][0]
    assert events[2][1]["ringkasan"] == "1 dari 1 pesan ditahan"
    assert result["status"] == "ditahan"
    assert [v["aturan"] for v in result["pelanggaran"]] == ["P-02"]

    held_link = _post_link(active, result["id"])
    assert (held_link.status_code, held_link.json()["error"]["kode"]) == (409, "ASET_DITAHAN")

    for status in ("lolos", "dipakai"):
        asset_id = add_asset(active, kind="pesan", status=status)
        refused = _post_link(active, asset_id)
        assert (refused.status_code, refused.json()["error"]["kode"]) == (409, "ASET_BELUM_DISETUJUI")
        assert refused.json()["error"]["pesan"] == "Setujui pesan ini dulu sebelum membuka WhatsApp."


def test_permission_withdrawn_while_model_answers_triggers_p07(active, models):
    due_id = _add_customer(active, "Sari Melati", "6281200001002", [35, 67, 99])

    def withdraw_and_answer(handler):
        sql("update pelanggan set boleh_dihubungi = false where id = :id", id=due_id)
        models.answer(_messages_reply([(1, "Halo [nama], ada diskon 10% kode GLOW10!")]))(handler)

    models.replies = [withdraw_and_answer]
    events = _read_sse(_post_messages(active, [due_id]))
    result = events[-1][1]["hasil"][0]
    assert events[-1][0] == "selesai"
    assert events[2][1]["ringkasan"] == "1 dari 1 pesan ditahan"
    assert result["status"] == "ditahan"
    assert [v["aturan"] for v in result["pelanggaran"]] == ["P-07"]


def test_permission_withdrawn_after_approval_holds_on_link(active):
    due_id = _add_customer(active, "Sari Melati", "6281200001002", [35, 67, 99])
    asset_id = sql(
        "insert into aset (brief_id, jenis, pelanggan_id, isi, diskon_persen, status, pelanggaran,"
        " disetujui_oleh, disetujui_pada)"
        " values (:b, 'pesan', :p, :i, 10, 'disetujui', '[]'::jsonb, :u, now()) returning id",
        b=active.brief, p=due_id, i=GOOD, u=active.users["sales"],
    )[0].id

    sql("update pelanggan set boleh_dihubungi = false where id = :id", id=due_id)
    refused = _post_link(active, asset_id)
    assert (refused.status_code, refused.json()["error"]["kode"]) == (409, "ASET_DITAHAN")

    stored = sql("select * from aset where id = :id", id=asset_id)[0]
    assert stored.status == "ditahan"
    assert (stored.disetujui_oleh, stored.disetujui_pada) == (None, None)
    assert [v["aturan"] for v in stored.pelanggaran] == ["P-07"]
    logs = sql("select aksi from log_aksi where objek_id = :id order by id", id=asset_id)
    assert [l.aksi for l in logs] == ["tahan_aset"]


def test_missing_recipient_is_retried_then_succeeds(active, models):
    lost_id = _add_customer(active, "Rina Kartika", "6281200001001", [100, 130, 160])
    due_id = _add_customer(active, "Sari Melati", "6281200001002", [35, 67, 99])
    models.replies = [
        models.answer(_messages_reply([(1, "Halo [nama], diskon 15% kode GLOW10!")])),
        models.answer(_messages_reply([
            (1, "Halo [nama], diskon 15% kode GLOW10!"),
            (2, "Halo [nama], diskon 10% kode GLOW10!"),
        ])),
    ]

    events = _read_sse(_post_messages(active, [lost_id, due_id]))
    assert [(d["nama"], d["status"]) for e, d in events if e == "langkah"] == [
        ("buat_pesan", "diulang"),
        ("buat_pesan", "selesai"),
        ("periksa_aset", "selesai"),
    ]
    assert events[-1][0] == "selesai"
    assert len(events[-1][1]["hasil"]) == 2


def test_three_bad_answers_fail_without_storing(active, models):
    due_id = _add_customer(active, "Sari Melati", "6281200001002", [35, 67, 99])
    bad = _messages_reply([(1, "Halo tanpa placeholder nama!")])
    models.replies = [models.answer(bad)] * 3

    events = _read_sse(_post_messages(active, [due_id]))
    assert [body["model"] for _, body in models.requests] == ["utama", "utama", "cadangan"]
    assert events[-1][0] == "gagal"
    assert events[-1][1]["kode"] == "MODEL_GAGAL"
    assert sql("select count(*) as total from aset where brief_id = :b", b=active.brief)[0].total == 0


def test_out_of_time_stores_nothing(active, models, monkeypatch):
    due_id = _add_customer(active, "Sari Melati", "6281200001002", [35, 67, 99])

    def expire_and_answer(handler):
        monkeypatch.setattr(process, "PROCESS_SECONDS", 0)
        models.answer(_messages_reply([(1, "Halo [nama], diskon 10% kode GLOW10!")]))(handler)

    models.replies = [expire_and_answer]
    events = _read_sse(_post_messages(active, [due_id]))
    assert events[-1][0] == "gagal"
    assert events[-1][1]["kode"] == "PROSES_TERLALU_LAMA"
    assert sql("select count(*) as total from aset where brief_id = :b", b=active.brief)[0].total == 0
    assert sql(
        "select count(*) as total from log_aksi where perusahaan_id = :c and aksi = 'buat_pesan'",
        c=active.company,
    )[0].total == 0


def test_brief_replaced_while_model_answers_triggers_p08(active, models):
    due_id = _add_customer(active, "Sari Melati", "6281200001002", [35, 67, 99])

    def replace_and_answer(handler):
        sql("update brief set status = 'digantikan' where id = :id", id=active.brief)
        models.answer(_messages_reply([(1, "Halo [nama], diskon 10% kode GLOW10!")]))(handler)

    models.replies = [replace_and_answer]
    events = _read_sse(_post_messages(active, [due_id]))
    result = events[-1][1]["hasil"][0]
    assert events[-1][0] == "selesai"
    assert result["status"] == "ditahan"
    assert [v["aturan"] for v in result["pelanggaran"]] == ["P-08"]


def test_refused_requests_create_no_process(active, make_room):
    due_id = _add_customer(active, "Sari Melati", "6281200001002", [35, 67, 99])
    not_yet_id = _add_customer(active, "Citra", "6281200001003", [5, 35, 65])
    short_id = _add_customer(active, "Budi", "6281200001004", [30, 60])
    human_id = _add_customer(active, "Ani", "6281200001005", [30, 60, 90], complained=True)
    refused_perm_id = _add_customer(active, "Fitri", "6281200001006", [35, 67, 99], allowed=False)

    other = make_room()
    activate(other)
    other_customer_id = _add_customer(other, "Tamu Lain", "6281200002001", [35, 67, 99])

    # 401 tanpa token
    assert CLIENT.post(
        f"/api/v1/campaign/{active.campaign}/aset/pesan",
        json={"pelanggan_id": [str(due_id)]},
    ).status_code == 401

    # Peran lain 403
    for role in ("owner", "kreatif", "marketing"):
        resp = _post_messages(active, [due_id], role=role)
        assert (resp.status_code, resp.json()["error"]["kode"]) == (403, "PERAN_TIDAK_BERHAK")

    # Campaign perusahaan lain 404
    resp = _post_messages(active, [due_id], campaign_id=other.campaign)
    assert (resp.status_code, resp.json()["error"]["kode"]) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")

    # Pelanggan tidak dikenal, perusahaan lain, dan tanpa izin: jawaban sama persis
    expected_missing = (
        404,
        "PELANGGAN_TIDAK_DITEMUKAN",
        "Pelanggan tidak ditemukan atau tidak mengizinkan dihubungi.",
    )
    for missing_id in (uuid.uuid4(), other_customer_id, refused_perm_id):
        resp = _post_messages(active, [missing_id])
        err = resp.json()["error"]
        assert (resp.status_code, err["kode"], err["pesan"]) == expected_missing

    # Segmen belum sesuai 409 dengan rincian
    resp = _post_messages(active, [due_id, not_yet_id, short_id, human_id])
    assert resp.status_code == 409
    err = resp.json()["error"]
    assert err["kode"] == "PELANGGAN_BELUM_SESUAI"
    assert err["pesan"] == "Sebagian pelanggan belum waktunya dihubungi."
    assert len(err["rincian"]) == 3
    assert err["rincian"][0].startswith("Citra: ")
    assert err["rincian"][1].startswith("Budi: ")
    assert err["rincian"][2].startswith("Ani: ")

    # Body tidak sah 422
    six_ids = [str(uuid.uuid4()) for _ in range(6)]
    for bad_body in (
        {"pelanggan_id": []},
        {"pelanggan_id": six_ids},
        {"pelanggan_id": [str(due_id), str(due_id)]},
        {"pelanggan_id": [str(due_id)], "diskon_persen": 50},
    ):
        resp = _post_messages(active, [], body=bad_body)
        assert (resp.status_code, resp.json()["error"]["kode"]) == (422, "ISI_TIDAK_SAH")

    assert _count_processes(active.company) == 0
    assert _count_processes(other.company) == 0


def test_refused_without_approved_brief_creates_no_process(room):
    due_id = _add_customer(room, "Sari Melati", "6281200001002", [35, 67, 99])
    resp = _post_messages(room, [due_id])
    assert resp.status_code == 409
    assert resp.json()["error"]["kode"] == "BRIEF_BELUM_DISETUJUI"
    assert resp.json()["error"]["pesan"] == "Pesan membutuhkan brief yang sudah disetujui Owner."
    assert _count_processes(room.company) == 0


def test_link_auth_role_and_ownership_checks(active, make_room):
    message_id = add_asset(active, kind="pesan", status="disetujui")
    caption_id = add_asset(active, kind="caption", status="disetujui")

    other = make_room()
    activate(other)
    foreign_id = add_asset(other, kind="pesan", status="disetujui")

    assert CLIENT.post(f"/api/v1/aset/{message_id}/tautan-wa").status_code == 401
    marketing_resp = _post_link(active, message_id, role="marketing")
    assert (marketing_resp.status_code, marketing_resp.json()["error"]["kode"]) == (403, "PERAN_TIDAK_BERHAK")
    foreign_resp = _post_link(active, foreign_id)
    assert (foreign_resp.status_code, foreign_resp.json()["error"]["kode"]) == (404, "ASET_TIDAK_DITEMUKAN")
    caption_resp = _post_link(active, caption_id)
    assert (caption_resp.status_code, caption_resp.json()["error"]["kode"]) == (403, "PERAN_TIDAK_BERHAK")


def test_messages_before_start_must_name_the_start_date(active, models, monkeypatch):
    monkeypatch.setattr("app.api.aset.today_wib", lambda: date(2027, 1, 2))
    customer = _add_customer(active, "Dewi", "6281200001003", [35, 67, 99])
    without_start = "Halo [nama], ada diskon 10% sampai 25 Januari 2027. Mau saya bantu pesankan?"
    good = "Halo [nama], mulai 18 Januari 2027 ada diskon 10%. Mau saya ingatkan?"
    models.replies = [models.answer(_messages_reply([(1, text)])) for text in (without_start, good)]

    events = _read_sse(_post_messages(active, [customer]))

    assert [data["status"] for event, data in events if event == "langkah"] == ["diulang", "selesai", "selesai"]
    assert [asset["isi"] for asset in events[-1][1]["hasil"]] == [good.replace("[nama]", "Dewi")]
