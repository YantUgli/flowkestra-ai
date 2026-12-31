"""Tes integrasi GET /pelanggan."""
from datetime import timedelta

import pytest
from conftest import sql
from fastapi.testclient import TestClient

from app.aturan.waktu import today_wib
from app.main import app

CLIENT = TestClient(app)


def add_customer(room, name, days_ago, allowed=True, complained=False):
    """Menambah pelanggan dengan order pada hari-hari itu. Komplain hanya berlaku untuk order terakhir."""
    count = sql("select count(*) as n from pelanggan where perusahaan_id = :c", c=room.company)[0].n
    customer = sql(
        "insert into pelanggan (perusahaan_id, nama, no_hp, boleh_dihubungi) values (:c, :n, :h, :a) returning id",
        c=room.company, n=name, h=f"62812000000{count:02}", a=allowed)[0].id
    for day in days_ago:
        sql("insert into pesanan (perusahaan_id, pelanggan_id, nomor, tanggal, produk, jumlah, total, dikomplain)"
            " values (:c, :p, :n, :t, 'Serum', 1, 129000, :k)",
            c=room.company, p=customer, n=f"{name}-{day}", t=today_wib() - timedelta(days=day),
            k=complained and day == min(days_ago))
    return customer


def read(room, role="sales", **params):
    return CLIENT.get("/api/v1/pelanggan", params=params, headers=room.headers[role])


@pytest.fixture
def full(room):
    """Satu pelanggan di setiap segmen, ditambah satu yang tidak mengizinkan dihubungi."""
    add_customer(room, "Eka", [100, 130, 160])
    room.due = add_customer(room, "Dewi", [35, 67, 99])
    add_customer(room, "Citra", [5, 35, 65])
    add_customer(room, "Budi", [30, 60])
    add_customer(room, "Ani", [30, 60, 90], complained=True)
    add_customer(room, "Fitri", [35, 67, 99], allowed=False)
    return room


def test_all_segments_without_refused_customer(full):
    result = read(full)
    assert result.status_code == 200
    assert [(c["nama"], c["segmen"]) for c in result.json()] == [
        ("Ani", "perlu_manusia"), ("Budi", "data_kurang"), ("Citra", "belum_waktunya"),
        ("Dewi", "waktunya_beli"), ("Eka", "lama_hilang"),
    ]


def test_filter_and_shape(full):
    assert read(full, segmen="waktunya_beli").json() == [{
        "id": str(full.due), "nama": "Dewi", "boleh_dihubungi": True, "segmen": "waktunya_beli",
        "alasan": "Biasanya beli tiap 32 hari, order terakhir 35 hari lalu",
    }]


def test_unknown_segment_is_refused(full):
    response = read(full, segmen="semua")
    assert response.status_code == 422
    assert response.json()["error"]["rincian"] == ["segmen"]


def test_empty_room(room):
    assert read(room).json() == []


def test_other_company_is_not_visible(full, make_room):
    assert read(make_room()).json() == []


@pytest.mark.parametrize("role", ["owner", "kreatif", "marketing"])
def test_only_sales_may_read(full, role):
    response = read(full, role)
    assert (response.status_code, response.json()["error"]["kode"]) == (403, "PERAN_TIDAK_BERHAK")


def test_token_is_required():
    assert CLIENT.get("/api/v1/pelanggan").status_code == 401
