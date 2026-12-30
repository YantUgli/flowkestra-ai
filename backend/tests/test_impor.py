"""Tes integrasi POST /impor/pesanan."""
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from conftest import sql
from fastapi.testclient import TestClient

from app.api import impor
from app.aturan.waktu import today_wib
from app.main import app

CLIENT = TestClient(app)
HEADER = "nomor,tanggal,nama,no_hp,boleh_dihubungi,produk,jumlah,total,kode_promo,dikomplain"
DEWI = "A-1,2026-12-01,Dewi,081234567890,ya,Serum,1,116100,GLOW10,tidak"
BUDI = "A-2,2026-12-02,Budi,+62 813-1111-2222,,Toner,2,200000,,"


def send(room, *lines, header=HEADER, role="sales"):
    content = "\n".join([header, *lines])
    return send_raw(room, content.encode(), role)


def send_raw(room, content, role="sales"):
    return CLIENT.post("/api/v1/impor/pesanan", content=content,
                       headers={**room.headers[role], "Content-Type": "text/csv"})


def orders(room):
    return sql("select o.*, g.no_hp from pesanan o join pelanggan g on g.id = o.pelanggan_id"
               " where o.perusahaan_id = :c order by o.nomor, o.produk", c=room.company)


def customers(room):
    rows = sql("select * from pelanggan where perusahaan_id = :c order by no_hp", c=room.company)
    return {r.no_hp: (r.nama, r.boleh_dihubungi) for r in rows}


def consent(room):
    return customers(room)["6281234567890"][1]


def dewi(number, day, allowed):
    return f"{number},{day},Dewi,081234567890,{allowed},Serum,1,1000,,"


def test_import_stores_orders_and_customers(room):
    response = send(room, DEWI, BUDI)
    assert (response.status_code, response.json()) == (200, {"baru": 2, "diperbarui": 0, "bermasalah": []})
    first, second = orders(room)
    assert (first.nomor, str(first.tanggal), first.no_hp, first.produk, first.jumlah, first.total, first.kode_promo,
            first.dikomplain) == ("A-1", "2026-12-01", "6281234567890", "Serum", 1, 116100, "GLOW10", False)
    assert (second.no_hp, second.kode_promo) == ("6281311112222", None)
    # Izin yang kosong dianggap tidak mengizinkan
    assert customers(room) == {"6281234567890": ("Dewi", True), "6281311112222": ("Budi", False)}
    logged = sql("select aksi, sesudah from log_aksi where perusahaan_id = :c and aksi = 'impor_pesanan'",
                 c=room.company)
    assert [r.sesudah for r in logged] == [{"baru": 2, "diperbarui": 0, "bermasalah": 0}]


def test_importing_again_does_not_duplicate(room):
    """Syarat selesai 5.1."""
    send(room, DEWI, BUDI)
    assert send(room, DEWI, BUDI).json() == {"baru": 0, "diperbarui": 2, "bermasalah": []}
    assert len(orders(room)) == 2
    assert len(customers(room)) == 2


def test_importing_again_applies_corrections(room):
    send(room, DEWI)
    send(room, "A-1,2026-12-03,Dewi,081234567890,ya,Serum,3,300000,,ya")
    (order,) = orders(room)
    assert (str(order.tanggal), order.jumlah, order.total, order.kode_promo, order.dikomplain) == (
        "2026-12-03", 3, 300000, None, True)


def test_two_products_in_one_order(room):
    assert send(room, DEWI, DEWI.replace("Serum", "Toner")).json()["baru"] == 2


def test_bad_rows_are_reported_and_good_rows_saved(room):
    tomorrow = today_wib() + timedelta(days=1)
    result = send(
        room,
        DEWI,                                                      # baris 2
        "",                                                        # baris 3 kosong, dilewati
        "A-3,2026-13-01,Citra,0812,mungkin,Serum,0,129.000,,entah",  # baris 4
        ",2026-12-01,,081234567891,ya,,1,1000,,",                  # baris 5
        "A-4,2026-12-01,Eka",                                      # baris 6
        f"A-5,{tomorrow},Eka,081234567892,ya,Serum,1,1000,,",      # baris 7
        DEWI,                                                      # baris 8
        f"A-6,2026-12-01,{'x' * 201},081234567893,ya,Serum,1,1000,,",  # baris 9
        "A-7,2026-12-01,Eka,081234567894,ya,Serum,1,2147483648,,",     # baris 10
    ).json()
    assert result["baru"] == 1
    assert result["bermasalah"] == [
        {"baris": 4, "masalah": [
            "tanggal harus berformat YYYY-MM-DD", "no_hp bukan nomor HP Indonesia",
            "boleh_dihubungi harus ya atau tidak", "dikomplain harus ya atau tidak",
            "jumlah harus bilangan bulat minimal 1", "total harus rupiah tanpa titik atau koma"]},
        {"baris": 5, "masalah": ["nomor kosong", "nama kosong", "produk kosong"]},
        {"baris": 6, "masalah": ["Jumlah kolom tidak sama dengan judulnya"]},
        {"baris": 7, "masalah": ["tanggal belum terjadi"]},
        {"baris": 8, "masalah": ["nomor dan produk sama dengan baris 2"]},
        {"baris": 9, "masalah": ["nama lebih dari 200 karakter"]},
        {"baris": 10, "masalah": ["total harus rupiah tanpa titik atau koma"]},
    ]
    assert list(customers(room)) == ["6281234567890"]


def test_excel_file_with_semicolon_bom_and_extra_column(room):
    content = "\ufeff" + (HEADER + ",catatan").upper().replace(",", ";") + "\r\n" + DEWI.replace(",", ";") + ";halo\r\n"
    assert send_raw(room, content.encode()).json()["baru"] == 1


def test_quoted_cell_with_line_break_keeps_line_numbers(room):
    result = send(room, DEWI.replace("Serum", '"Serum,\nisi 2"'), "A-9,salah").json()
    assert (result["baru"], [p["baris"] for p in result["bermasalah"]]) == (1, [4])
    assert orders(room)[0].produk == "Serum,\nisi 2"


@pytest.mark.parametrize("written,stored", [
    ("081234567890", "6281234567890"), ("6281234567890", "6281234567890"), ("+62 812-3456-7890", "6281234567890"),
    ("81234567890", "6281234567890"), ("(0812) 3456.7890", "6281234567890"),
    ("6.28123E+12", None), ("0812345", None), ("62081234567890", None), ("+1 202 555 0100", None), ("", None),
])
def test_phone_format(written, stored):
    assert impor._normalize_phone(written) == stored


@pytest.mark.parametrize("written,flag", [
    ("Ya", True), ("TRUE", True), ("1", True), ("", False), ("Tidak", False), ("FALSE", False), ("0", False), ("t", None),
])
def test_yes_or_no(written, flag):
    assert impor._parse_flag(written) is flag


def test_consent_follows_latest_order_in_file(room):
    send(room, dewi("B-2", "2026-12-10", "tidak"), dewi("B-1", "2026-12-01", "ya"))
    assert consent(room) is False
    send(room, dewi("B-3", "2026-12-20", "ya"))
    assert consent(room) is True


def test_conflicting_consent_on_same_day_is_refusal(room):
    send(room, dewi("B-1", "2026-12-01", "tidak"), dewi("B-2", "2026-12-01", "ya"))
    assert consent(room) is False


def test_old_file_cannot_restore_consent(room):
    old = dewi("B-1", "2026-12-01", "ya")
    send(room, old)
    send(room, dewi("B-1", "2026-12-01", "tidak"))
    send(room, old)
    assert consent(room) is False
    send(room, dewi("B-2", "2026-12-10", "tidak"))
    send(room, old.replace("Dewi", "Nama Lama"))
    assert customers(room)["6281234567890"] == ("Dewi", False)


def test_refusal_in_bad_row_still_counts(room):
    """Baris yang ditolak karena alasan lain tidak menyembunyikan penolakan pelanggan."""
    send(room, dewi("B-1", "2026-12-01", "ya"))
    result = send(room, dewi("B-2", "2026-12-10", "tidak").replace(",1,1000", ",0,1000")).json()
    assert (result["baru"], len(result["bermasalah"])) == (0, 1)
    assert consent(room) is False


@pytest.mark.parametrize("content,details", [
    (b"", impor.ORDER_COLUMNS),
    (HEADER.encode(), []),
    ((HEADER + "\n,,,,,,,,,\n").encode(), []),
    (HEADER.replace("total", "harga").encode() + b"\n" + DEWI.encode(), ["total"]),
    ((HEADER + ",nama\n" + DEWI + ",Ani").encode(), ["nama"]),
    ((HEADER + "\n" + DEWI.replace("Dewi", "D\xe9wi")).encode("latin-1"), []),
    ((HEADER + "\n" + DEWI.replace("Dewi", "De\0wi")).encode(), []),
    ((HEADER + "\n" + DEWI.replace("Dewi", '"Dewi')).encode(), []),
    (b"x" * (impor.MAX_FILE_BYTES + 1), []),
    ((HEADER + "\n" + "x\n" * (impor.MAX_ROWS + 1)).encode(), []),
])
def test_unreadable_file_is_refused(room, content, details):
    response = send_raw(room, content)
    assert response.status_code == 422
    assert response.json()["error"]["kode"] == "BERKAS_TIDAK_SAH"
    assert response.json()["error"]["rincian"] == details
    assert orders(room) == []


def test_largest_file_is_accepted(room):
    lines = [f"N-{i},2026-12-01,Pelanggan {i},0812{i:08},ya,Serum,1,1000,," for i in range(impor.MAX_ROWS)]
    assert send(room, *lines).json()["baru"] == impor.MAX_ROWS


@pytest.mark.parametrize("role", ["owner", "kreatif", "marketing"])
def test_only_sales_may_import(room, role):
    response = send(room, DEWI, role=role)
    assert (response.status_code, response.json()["error"]["kode"]) == (403, "PERAN_TIDAK_BERHAK")
    assert orders(room) == []


def test_token_is_required():
    assert CLIENT.post("/api/v1/impor/pesanan", content=b"x").status_code == 401


def test_companies_do_not_share_orders(room, make_room):
    other = make_room()
    send(room, DEWI)
    assert send(other, DEWI.replace("Dewi", "Sari").replace(",ya,", ",tidak,")).json()["baru"] == 1
    assert customers(room) == {"6281234567890": ("Dewi", True)}
    assert customers(other) == {"6281234567890": ("Sari", False)}


def test_concurrent_imports_do_not_duplicate(room):
    lines = [f"N-{i},2026-12-01,Pelanggan {i},0812{i:08},ya,Serum,1,1000,," for i in range(50)]
    barrier = threading.Barrier(2, timeout=10)

    def run(rows):
        barrier.wait()
        return send(room, *rows)

    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(run, [lines, lines[::-1]]))
    assert [r.status_code for r in results] == [200, 200]
    assert sorted(r.json()["baru"] for r in results) == [0, 50]
    assert len(orders(room)) == 50
