"""Tes integrasi POST /campaign/{campaign_id}/metrik."""
import uuid
from datetime import timedelta

import pytest
from conftest import sql
from fastapi.testclient import TestClient

from app.aturan.waktu import today_wib
from app.main import app

CLIENT = TestClient(app)
HEADER = "tanggal,reach"


def send(room, *lines, header=HEADER, role="marketing", campaign_id=None):
    content = "\n".join([header, *lines])
    return send_raw(room, content.encode(), role=role, campaign_id=campaign_id)


def send_raw(room, content: bytes, role="marketing", campaign_id=None):
    target = campaign_id or room.campaign
    return CLIENT.post(
        f"/api/v1/campaign/{target}/metrik",
        content=content,
        headers={**room.headers[role], "Content-Type": "text/csv"},
    )


def metrics(campaign_id):
    return sql(
        "select tanggal, sumber, reach from metrik where campaign_id = :c order by tanggal, sumber",
        c=campaign_id,
    )


def logs(company_id, action="impor_metrik"):
    return sql(
        "select objek, objek_id, sesudah from log_aksi where perusahaan_id = :c and aksi = :a order by id",
        c=company_id, a=action,
    )


def test_import_stores_metrics_and_logs(room):
    day1 = today_wib() - timedelta(days=2)
    day2 = today_wib() - timedelta(days=1)
    response = send(room, f"{day2},5000", f"{day1},0")
    assert (response.status_code, response.json()) == (200, {"baru": 2, "diperbarui": 0, "bermasalah": []})
    assert [(r.tanggal, r.sumber, r.reach) for r in metrics(room.campaign)] == [
        (day1, "csv", 0),
        (day2, "csv", 5000),
    ]
    assert [(r.objek, r.objek_id, r.sesudah) for r in logs(room.company)] == [
        ("campaign", room.campaign, {"baru": 2, "diperbarui": 0, "bermasalah": 0}),
    ]


def test_reimport_updates_without_duplicating_and_keeps_instagram(room):
    day1 = today_wib() - timedelta(days=2)
    day2 = today_wib() - timedelta(days=1)
    sql(
        "insert into metrik (campaign_id, tanggal, sumber, reach) values (:c, :d, 'instagram', 9999)",
        c=room.campaign, d=day1,
    )
    assert send(room, f"{day1},1000").json() == {"baru": 1, "diperbarui": 0, "bermasalah": []}
    response = send(room, f"{day1},1500", f"{day2},2000")
    assert response.json() == {"baru": 1, "diperbarui": 1, "bermasalah": []}
    assert [(r.tanggal, r.sumber, r.reach) for r in metrics(room.campaign)] == [
        (day1, "csv", 1500),
        (day1, "instagram", 9999),
        (day2, "csv", 2000),
    ]


def test_bad_rows_reported_with_exact_messages(room):
    today = today_wib()
    day1 = today - timedelta(days=3)
    day2 = today - timedelta(days=2)
    tomorrow = today + timedelta(days=1)
    result = send(
        room,
        f"{day1},1000",          # baris 2 valid
        "2026-13-01,1.000",      # baris 3 format tanggal & reach titik
        f"{day2},1,000",         # baris 4 kolom jadi 3
        f"{tomorrow},-5",        # baris 5 belum terjadi & negatif
        f"{day2},2147483648",    # baris 6 melebihi int
        f"{day1},2000",          # baris 7 duplikat baris 2
        f"{day2},300",           # baris 8 valid
        f"{day2},400",           # baris 9 duplikat baris 8
    ).json()
    assert (result["baru"], result["diperbarui"]) == (2, 0)
    assert result["bermasalah"] == [
        {"baris": 3, "masalah": [
            "tanggal harus berformat YYYY-MM-DD",
            "reach harus bilangan bulat tanpa titik atau koma",
        ]},
        {"baris": 4, "masalah": ["Jumlah kolom tidak sama dengan judulnya"]},
        {"baris": 5, "masalah": [
            "tanggal belum terjadi",
            "reach harus bilangan bulat tanpa titik atau koma",
        ]},
        {"baris": 6, "masalah": ["reach harus bilangan bulat tanpa titik atau koma"]},
        {"baris": 7, "masalah": ["tanggal sama dengan baris 2"]},
        {"baris": 9, "masalah": ["tanggal sama dengan baris 8"]},
    ]
    assert [(r.tanggal, r.reach) for r in metrics(room.campaign)] == [(day1, 1000), (day2, 300)]
    assert logs(room.company)[-1].sesudah == {"baru": 2, "diperbarui": 0, "bermasalah": 6}


def test_all_bad_rows_still_logs_and_stores_nothing(room):
    result = send(room, "bukan-tanggal,abc").json()
    assert result["baru"] == 0
    assert result["diperbarui"] == 0
    assert len(result["bermasalah"]) == 1
    assert metrics(room.campaign) == []
    assert logs(room.company)[0].sesudah == {"baru": 0, "diperbarui": 0, "bermasalah": 1}


def test_semicolon_delimiter_is_supported(room):
    day = today_wib() - timedelta(days=1)
    content = f"\ufeffTANGGAL;REACH\r\n{day};1200\r\n".encode()
    response = send_raw(room, content)
    assert (response.status_code, response.json()) == (200, {"baru": 1, "diperbarui": 0, "bermasalah": []})
    assert [(r.tanggal, r.reach) for r in metrics(room.campaign)] == [(day, 1200)]


def test_token_is_required(room):
    response = CLIENT.post(f"/api/v1/campaign/{room.campaign}/metrik", content=b"tanggal,reach\n2026-01-01,10")
    assert response.status_code == 401
    assert metrics(room.campaign) == []
    assert logs(room.company) == []


@pytest.mark.parametrize("role", ["owner", "kreatif", "sales"])
def test_only_marketing_may_import_metrics(room, role):
    day = today_wib() - timedelta(days=1)
    response = send(room, f"{day},500", role=role)
    assert (response.status_code, response.json()["error"]["kode"]) == (403, "PERAN_TIDAK_BERHAK")
    assert metrics(room.campaign) == []
    assert logs(room.company) == []


def test_invalid_file_stores_nothing(room):
    response = send_raw(room, b"tanggal,tayangan\n2026-01-01,100")
    assert (response.status_code, response.json()["error"]["kode"]) == (422, "BERKAS_TIDAK_SAH")
    assert metrics(room.campaign) == []
    assert logs(room.company) == []


def test_unknown_and_other_company_campaign_return_404(room, make_room):
    other = make_room()
    day = today_wib() - timedelta(days=1)
    for target in (uuid.uuid4(), other.campaign):
        response = send(room, f"{day},100", campaign_id=target)
        assert (response.status_code, response.json()["error"]["kode"]) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")
    assert metrics(other.campaign) == []
    assert logs(room.company) == []
    assert logs(other.company) == []
