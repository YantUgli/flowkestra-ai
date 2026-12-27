import random
import re
import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config import pengaturan
from app.db.koneksi import mesin
from app.main import app

CLIENT = TestClient(app)

EXPECTED_429_VISITOR = {
    "error": {
        "kode": "BATAS_RUANG_DEMO",
        "pesan": "Terlalu banyak ruang demo dibuat dari jaringan ini. Coba lagi dalam satu jam.",
        "rincian": [],
    }
}

EXPECTED_429_DAILY = {
    "error": {
        "kode": "BATAS_RUANG_DEMO",
        "pesan": "Batas ruang demo hari ini sudah tercapai. Coba lagi besok.",
        "rincian": [],
    }
}


def _delete_company(company_id: str) -> None:
    with mesin().connect() as conn:
        conn.execute(text("delete from perusahaan where id = :id"), {"id": company_id})
        conn.commit()


def _rand_ipv4() -> str:
    """Menghasilkan IPv4 acak dalam rentang 10.0.0.0/8 untuk menghindari tabrakan antar tes."""
    return f"10.{random.randint(1,254)}.{random.randint(0,255)}.{random.randint(1,254)}"


def _rand_ipv6_prefix48() -> str:
    """Menghasilkan awalan /48 acak dalam fd00::/8 (rentang ULA lokal untuk tes)."""
    a = random.randint(0, 0xFF)
    b = random.randint(0, 0xFFFF)
    c = random.randint(0, 0xFFFF)
    return f"fd{a:02x}:{b:04x}:{c:04x}"


@pytest.fixture
def tracked_post():
    """Mencatat setiap 201 dan menghapus ruang yang dibuat saat teardown.

    Aman dipanggil dari banyak thread; gunakan parameter `client` untuk
    menyuplai TestClient tersendiri per thread.
    """
    created_ids: list[str] = []
    lock = threading.Lock()

    def post(ip: str | None = None, *, client: TestClient | None = None):
        _client = client or CLIENT
        headers = {"x-real-ip": ip} if ip is not None else {}
        r = _client.post("/api/v1/demo", headers=headers)
        if r.status_code == 201:
            with lock:
                created_ids.append(r.json()["perusahaan"]["id"])
        return r

    yield post

    for cid in created_ids:
        _delete_company(cid)


# --- Tes 1: batas per pengunjung ---

def test_visitor_limit(monkeypatch, tracked_post):
    """Dua ruang berhasil; ketiga ditolak; DB tepat 2 baris; pengunjung lain tetap 201."""
    monkeypatch.setattr(pengaturan(), "demo_limit_per_visitor", 2)
    monkeypatch.setattr(pengaturan(), "demo_limit_daily", 99999)

    ip = _rand_ipv4()
    r1 = tracked_post(ip)
    r2 = tracked_post(ip)
    assert r1.status_code == 201
    assert r2.status_code == 201

    r3 = tracked_post(ip)
    assert r3.status_code == 429
    assert r3.json() == EXPECTED_429_VISITOR

    # Periksa via pembuat_hash: tepat 2 baris milik pengunjung ini dalam 1 jam terakhir
    company_id = r1.json()["perusahaan"]["id"]
    with mesin().connect() as conn:
        pembuat_hash = conn.scalar(
            text("select pembuat_hash from perusahaan where id = :id"), {"id": company_id}
        )
        count = conn.scalar(
            text(
                "select count(*) from perusahaan"
                " where pembuat_hash = :h"
                " and dibuat_pada > now() - interval '1 hour'"
            ),
            {"h": pembuat_hash},
        )
    assert count == 2

    # Pengunjung berbeda masih bisa membuat ruang
    assert tracked_post(_rand_ipv4()).status_code == 201


# --- Tes 2: ruang lebih dari satu jam tidak dihitung ---

def test_old_rooms_not_counted(monkeypatch, tracked_post):
    """Ruang yang dibuat lebih dari 60 menit lalu tidak masuk hitungan batas per jam."""
    monkeypatch.setattr(pengaturan(), "demo_limit_per_visitor", 2)
    monkeypatch.setattr(pengaturan(), "demo_limit_daily", 99999)

    ip = _rand_ipv4()
    r1 = tracked_post(ip)
    r2 = tracked_post(ip)
    assert r1.status_code == 201
    assert r2.status_code == 201

    # Mundurkan waktu pembuatan ke 61 menit yang lalu
    with mesin().connect() as conn:
        for r in (r1, r2):
            conn.execute(
                text(
                    "update perusahaan"
                    " set dibuat_pada = now() - interval '61 minutes'"
                    " where id = :id"
                ),
                {"id": r.json()["perusahaan"]["id"]},
            )
        conn.commit()

    # Kuota per jam seharusnya sudah kosong kembali
    assert tracked_post(ip).status_code == 201


# --- Tes 3: IPv6 berbagi batas per /64, IPv4-mapped setara IPv4 ---

def test_ipv6_per64_and_mapped(monkeypatch, tracked_post):
    """Dua alamat /64 sama berbagi batas; /64 berbeda tidak; ::ffff:a.b.c.d = a.b.c.d."""
    monkeypatch.setattr(pengaturan(), "demo_limit_per_visitor", 1)
    monkeypatch.setattr(pengaturan(), "demo_limit_daily", 99999)

    prefix = _rand_ipv6_prefix48()
    # ip_a dan ip_b berada di /64 yang sama ({prefix}:0::/64)
    ip_a = f"{prefix}:0::1"
    ip_b = f"{prefix}:0::2"
    # ip_c berada di /64 berbeda ({prefix}:1::/64)
    ip_c = f"{prefix}:1::1"

    assert tracked_post(ip_a).status_code == 201

    r = tracked_post(ip_b)
    assert r.status_code == 429
    assert r.json() == EXPECTED_429_VISITOR

    assert tracked_post(ip_c).status_code == 201

    # IPv4-mapped IPv6 (::ffff:a.b.c.d) dihitung sama dengan IPv4 (a.b.c.d)
    ipv4 = _rand_ipv4()
    a, b, c, d = ipv4.split(".")
    ipv4_mapped = f"::ffff:{a}.{b}.{c}.{d}"

    assert tracked_post(ipv4).status_code == 201

    r = tracked_post(ipv4_mapped)
    assert r.status_code == 429
    assert r.json() == EXPECTED_429_VISITOR


# --- Tes 4: batas harian 0 ---

def test_daily_limit_zero(monkeypatch, tracked_post):
    """Batas harian 0: pengunjung baru pun langsung ditolak dengan pesan harian."""
    monkeypatch.setattr(pengaturan(), "demo_limit_daily", 0)
    monkeypatch.setattr(pengaturan(), "demo_limit_per_visitor", 99999)

    r = tracked_post(_rand_ipv4())
    assert r.status_code == 429
    assert r.json() == EXPECTED_429_DAILY


# --- Tes 5: pembuat_hash berbentuk hex 64 karakter, bukan alamat IP ---

def test_pembuat_hash_format(monkeypatch, tracked_post):
    """pembuat_hash berformat hex 64 karakter dan tidak mengandung alamat IP."""
    monkeypatch.setattr(pengaturan(), "demo_limit_per_visitor", 99999)
    monkeypatch.setattr(pengaturan(), "demo_limit_daily", 99999)

    ip = _rand_ipv4()
    r = tracked_post(ip)
    assert r.status_code == 201

    company_id = r.json()["perusahaan"]["id"]
    with mesin().connect() as conn:
        pembuat_hash = conn.scalar(
            text("select pembuat_hash from perusahaan where id = :id"), {"id": company_id}
        )

    assert re.fullmatch(r"[0-9a-f]{64}", pembuat_hash) is not None
    assert ip not in pembuat_hash


# --- Tes 6: balapan (race condition) ---

def test_race_condition(monkeypatch, tracked_post):
    """6 permintaan serentak dari IP yang sama: tepat 2 berhasil, 4 ditolak 429."""
    monkeypatch.setattr(pengaturan(), "demo_limit_per_visitor", 2)
    monkeypatch.setattr(pengaturan(), "demo_limit_daily", 99999)

    ip = _rand_ipv4()

    def call(_):
        """Satu TestClient per thread sesuai kontrak."""
        return tracked_post(ip, client=TestClient(app))

    with ThreadPoolExecutor(max_workers=6) as pool:
        responses = list(pool.map(call, range(6)))

    statuses = [r.status_code for r in responses]
    assert statuses.count(201) == 2
    assert statuses.count(429) == 4


# --- Tes 7: x-real-ip tidak valid atau tidak ada tetap menghasilkan 201 ---

def test_invalid_or_missing_ip_header(monkeypatch, tracked_post):
    """x-real-ip tidak valid atau tidak ada tidak menyebabkan error server."""
    monkeypatch.setattr(pengaturan(), "demo_limit_per_visitor", 99999)
    monkeypatch.setattr(pengaturan(), "demo_limit_daily", 99999)

    # Nilai bukan IP harus tetap diterima (misal: fallback ke kunci tak dikenal)
    assert tracked_post("bukan-ip").status_code == 201
    # Tanpa header sama sekali juga harus 201
    assert tracked_post(None).status_code == 201
