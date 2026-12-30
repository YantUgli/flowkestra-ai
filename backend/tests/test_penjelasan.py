"""Tes integrasi POST /campaign/{campaign_id}/evaluasi/penjelasan."""
import json
import time
import uuid
from datetime import datetime, time as dt_time, timedelta, timezone

import pytest
from conftest import sql
from fastapi.testclient import TestClient
from pydantic import SecretStr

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


def _approve_brief(room, start, end, promo="GLOW10", reach=20000, klik_wa=2, order=1):
    sql(
        "update brief set status = 'disetujui', isi = cast(:isi as jsonb),"
        " diputuskan_oleh = :u, diputuskan_pada = now() where id = :id",
        isi=json.dumps(_brief_payload(start, end, promo, reach, klik_wa, order)),
        u=room.users["owner"],
        id=room.brief,
    )


def _add_metric(campaign_id, day, reach, source="csv"):
    sql(
        "insert into metrik (campaign_id, tanggal, sumber, reach) values (:c, :d, :s, :r)",
        c=campaign_id, d=day, s=source, r=reach,
    )


def _add_link(campaign_id, purpose="whatsapp", channel="instagram"):
    return sql(
        "insert into tautan (campaign_id, kode, kanal, tujuan, url)"
        " values (:c, :k, :ch, :t, 'https://wa.me/6281234567890') returning id",
        c=campaign_id, k=f"wa-{uuid.uuid4().hex[:8]}", ch=channel, t=purpose,
    )[0].id


def _add_visit(link_id, at_utc: datetime):
    sql("insert into kunjungan (tautan_id, pada) values (:l, :at)", l=link_id, at=at_utc)


def _add_customer(company_id, phone="6281234567890", name="Dewi"):
    return sql(
        "insert into pelanggan (perusahaan_id, nama, no_hp) values (:c, :n, :p) returning id",
        c=company_id, n=name, p=phone,
    )[0].id


def _add_order(company_id, customer_id, number, day, total, promo_code="GLOW10"):
    sql(
        "insert into pesanan (perusahaan_id, pelanggan_id, nomor, tanggal, produk, jumlah, total, kode_promo)"
        " values (:c, :cu, :n, :d, 'Serum', 1, :t, :kp)",
        c=company_id, cu=customer_id, n=number, d=day, t=total, kp=promo_code,
    )


def _seed_evaluation(room):
    end = today_wib() - timedelta(days=1)
    start = end - timedelta(days=4)
    _approve_brief(room, start, end, reach=20000, klik_wa=2, order=1)
    _add_metric(room.campaign, start, 10000, "csv")
    _add_metric(room.campaign, end, 4200, "csv")
    wa_link = _add_link(room.campaign)
    _add_visit(wa_link, datetime.combine(start, dt_time(5, 0), tzinfo=timezone.utc))
    customer = _add_customer(room.company)
    _add_order(room.company, customer, "ORD-1", start, 7430400, "GLOW10")
    return start, end


def _read_sse(response):
    blocks = [block.split("\n") for block in response.text.strip().split("\n\n")]
    return [(e.removeprefix("event: "), json.loads(d.removeprefix("data: "))) for e, d in blocks]


def _post_explain(room, role="owner", campaign_id=None):
    target = campaign_id or room.campaign
    return CLIENT.post(f"/api/v1/campaign/{target}/evaluasi/penjelasan", headers=room.headers[role])


def _get_eval(room, role="owner", campaign_id=None):
    target = campaign_id or room.campaign
    return CLIENT.get(f"/api/v1/campaign/{target}/evaluasi", headers=room.headers[role])


def _count_processes(company_id):
    return sql("select count(*) as total from proses where perusahaan_id = :c", c=company_id)[0].total


def _good_reply(penjelasan="Reach mencapai 14.200 atau 71% dari target 20.000. Order tercapai 1 dengan omzet 7.430.400.",
                saran="Perkuat distribusi konten agar reach mengejar selisih 5.800."):
    return json.dumps({"penjelasan": penjelasan, "saran": saran})


def test_stream_stores_explanation_and_get_shows_it_for_all_roles(room, models):
    _seed_evaluation(room)
    models.replies = [models.answer(_good_reply())]

    response = _post_explain(room)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")

    events = _read_sse(response)
    pid = events[0][1]["proses_id"]
    expected_snapshot = {
        "selesai": True,
        "tahap": [
            {"tahap": "TOFU", "ukuran": "reach", "target": 20000, "hasil": 14200, "status": "tidak_tercapai"},
            {"tahap": "MOFU", "ukuran": "klik_wa", "target": 2, "hasil": 1, "status": "tidak_tercapai"},
            {"tahap": "BOFU", "ukuran": "order", "target": 1, "hasil": 1, "status": "tercapai"},
        ],
        "omzet": 7430400,
    }
    expected_result = {
        "campaign_id": str(room.campaign),
        **expected_snapshot,
        "penjelasan": "Reach mencapai 14.200 atau 71% dari target 20.000. Order tercapai 1 dengan omzet 7.430.400.",
        "saran": "Perkuat distribusi konten agar reach mengejar selisih 5.800.",
    }
    assert events == [
        ("mulai", {"proses_id": pid, "jenis": "jelaskan_evaluasi"}),
        ("langkah", {"urutan": 1, "nama": "hitung_evaluasi", "ringkasan": "Menghitung hasil campaign", "status": "selesai"}),
        ("langkah", {"urutan": 2, "nama": "jelaskan_evaluasi", "ringkasan": "Menulis penjelasan evaluasi", "status": "selesai"}),
        ("selesai", {"proses_id": pid, "hasil": expected_result}),
    ]

    step_row = sql(
        "select keluaran from langkah where proses_id = :pid and urutan = 1",
        pid=pid,
    )[0]
    assert step_row.keluaran == {"ringkasan": "Menghitung hasil campaign", **expected_snapshot}

    eval_rows = sql("select * from evaluasi where campaign_id = :c", c=room.campaign)
    assert len(eval_rows) == 1
    assert str(eval_rows[0].proses_id) == pid
    assert eval_rows[0].angka == expected_snapshot
    assert eval_rows[0].penjelasan == expected_result["penjelasan"]
    assert eval_rows[0].saran == expected_result["saran"]

    for role in ("owner", "kreatif", "marketing", "sales"):
        data = _get_eval(room, role=role).json()
        assert data == expected_result


def test_invented_number_is_retried_and_good_answer_is_stored(room, models):
    _seed_evaluation(room)
    bad = json.dumps({"penjelasan": "Reach mencapai 99.999.", "saran": "Lanjutkan."})
    models.replies = [models.answer(bad), models.answer(_good_reply())]

    events = _read_sse(_post_explain(room))
    assert [body["model"] for _, body in models.requests] == ["utama", "utama"]
    assert [(d["nama"], d["status"]) for e, d in events if e == "langkah"] == [
        ("hitung_evaluasi", "selesai"),
        ("jelaskan_evaluasi", "diulang"),
        ("jelaskan_evaluasi", "selesai"),
    ]
    assert events[-1][0] == "selesai"

    rows = sql("select penjelasan, saran from evaluasi where campaign_id = :c", c=room.campaign)
    assert len(rows) == 1
    assert "14.200" in rows[0].penjelasan


def test_three_invented_answers_fail_without_storing(room, models):
    _seed_evaluation(room)
    bad = json.dumps({"penjelasan": "Reach mencapai 99.999.", "saran": "Lanjutkan."})
    models.replies = [models.answer(bad)] * 3

    events = _read_sse(_post_explain(room))
    assert len(models.requests) == 3
    assert [(d["nama"], d["status"]) for e, d in events if e == "langkah"] == [
        ("hitung_evaluasi", "selesai"),
        ("jelaskan_evaluasi", "diulang"),
        ("jelaskan_evaluasi", "diulang"),
        ("jelaskan_evaluasi", "gagal"),
    ]
    assert events[-1][0] == "gagal"
    assert events[-1][1]["kode"] == "MODEL_GAGAL"

    assert sql("select count(*) as total from evaluasi where campaign_id = :c", c=room.campaign)[0].total == 0
    proc = sql("select status, galat from proses where id = :pid", pid=events[0][1]["proses_id"])[0]
    assert (proc.status, proc.galat) == ("gagal", "MODEL_GAGAL")


def test_stale_explanation_hidden_on_change_and_restored_with_old_numbers(room, models):
    start, _ = _seed_evaluation(room)
    models.replies = [models.answer(_good_reply())]
    assert _read_sse(_post_explain(room))[-1][0] == "selesai"
    assert _get_eval(room).json()["penjelasan"] is not None

    _add_metric(room.campaign, start + timedelta(days=1), 500, "csv")
    changed = _get_eval(room).json()
    assert changed["tahap"][0]["hasil"] == 14700
    assert changed["penjelasan"] is None
    assert changed["saran"] is None

    sql(
        "delete from metrik where campaign_id = :c and tanggal = :d",
        c=room.campaign, d=start + timedelta(days=1),
    )
    restored = _get_eval(room).json()
    assert restored["tahap"][0]["hasil"] == 14200
    assert restored["penjelasan"] is not None
    assert restored["saran"] is not None


def test_newest_explanation_wins(room, models):
    _seed_evaluation(room)
    first = _good_reply("Penjelasan pertama dengan reach 14.200.", "Saran pertama.")
    second = _good_reply("Penjelasan kedua dengan reach 14.200.", "Saran kedua.")
    models.replies = [models.answer(first), models.answer(second)]

    assert _read_sse(_post_explain(room))[-1][0] == "selesai"
    time.sleep(0.01)
    assert _read_sse(_post_explain(room))[-1][0] == "selesai"

    assert sql("select count(*) as total from evaluasi where campaign_id = :c", c=room.campaign)[0].total == 2
    data = _get_eval(room).json()
    assert data["penjelasan"] == "Penjelasan kedua dengan reach 14.200."
    assert data["saran"] == "Saran kedua."


def test_missing_orders_are_not_reported_as_zero_revenue(room, models):
    """Order yang belum diimpor bukan berarti omzetnya nol."""
    end = today_wib() - timedelta(days=1)
    _approve_brief(room, end - timedelta(days=4), end)
    _add_metric(room.campaign, end, 14200)
    invented = _good_reply("Reach 14.200 dan omzet 0.", "Impor data order.")
    honest = _good_reply("Reach 14.200. Data omzet belum ada.", "Impor data order.")
    models.replies = [models.answer(invented), models.answer(honest)]

    assert _read_sse(_post_explain(room))[-1][1]["hasil"]["penjelasan"] == "Reach 14.200. Data omzet belum ada."
    sent = json.loads(models.requests[0][1]["messages"][1]["content"])
    assert (sent["omzet"], sent["penulisan"]["omzet"]) == (None, None)


def test_auth_and_role_checks(room):
    _seed_evaluation(room)
    assert CLIENT.post(f"/api/v1/campaign/{room.campaign}/evaluasi/penjelasan").status_code == 401
    for role in ("kreatif", "marketing", "sales"):
        response = _post_explain(room, role=role)
        assert (response.status_code, response.json()["error"]["kode"]) == (403, "PERAN_TIDAK_BERHAK")
    assert _count_processes(room.company) == 0


def test_isolation_between_two_rooms(room, make_room, models):
    other = make_room()
    _seed_evaluation(room)
    _seed_evaluation(other)

    models.replies = [models.answer(_good_reply())]
    assert _read_sse(_post_explain(room))[-1][0] == "selesai"

    other_eval = _get_eval(other).json()
    assert other_eval["penjelasan"] is None
    assert other_eval["saran"] is None

    before = _count_processes(room.company)
    response = _post_explain(room, campaign_id=other.campaign)
    assert (response.status_code, response.json()["error"]["kode"]) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")
    assert _count_processes(room.company) == before
    assert _count_processes(other.company) == 0


def test_refused_without_approved_brief_creates_no_process(room):
    response = _post_explain(room)
    assert (response.status_code, response.json()["error"]["kode"]) == (409, "BRIEF_BELUM_DISETUJUI")
    assert _count_processes(room.company) == 0


def test_refused_without_evaluation_data_creates_no_process(room):
    end = today_wib() - timedelta(days=1)
    _approve_brief(room, end - timedelta(days=4), end)
    response = _post_explain(room)
    assert response.status_code == 409
    assert response.json()["error"]["kode"] == "DATA_EVALUASI_KOSONG"
    assert response.json()["error"]["pesan"] == "Belum ada data reach, klik WhatsApp, atau order untuk dijelaskan."
    assert _count_processes(room.company) == 0


def test_refused_while_another_process_runs_creates_no_process(room):
    _seed_evaluation(room)
    sql(
        "insert into proses (perusahaan_id, campaign_id, pengguna_id, jenis)"
        " values (:c, :camp, :u, 'jelaskan_evaluasi')",
        c=room.company, camp=room.campaign, u=room.users["owner"],
    )
    response = _post_explain(room)
    assert (response.status_code, response.json()["error"]["kode"]) == (409, "PROSES_MASIH_BERJALAN")
    assert _count_processes(room.company) == 1
