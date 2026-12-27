import hashlib
import hmac

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config import pengaturan
from app.db.koneksi import mesin
from app.main import app

CLIENT = TestClient(app)

ROLE_ORDER = ["owner", "kreatif", "marketing", "sales"]
NAME_ORDER = ["Owner", "Tim Kreatif", "Tim Marketing", "Tim Sales"]

EXPECTED_401 = {
    "error": {
        "kode": "TOKEN_TIDAK_SAH",
        "pesan": "Sesi tidak berlaku. Buat ruang demo baru.",
        "rincian": [],
    }
}


def _make_token(user_id: str, secret: str) -> str:
    """Merakit token dari uuid hex dan tanda tangan HMAC-SHA256."""
    sig = hmac.new(secret.encode(), user_id.encode(), hashlib.sha256).hexdigest()
    return f"{user_id}.{sig}"


def _delete_company(company_id: str) -> None:
    with mesin().connect() as conn:
        conn.execute(text("delete from perusahaan where id = :id"), {"id": company_id})
        conn.commit()


@pytest.fixture
def demo_room():
    """Buat satu ruang demo lewat API; hapus perusahaannya saat selesai."""
    r = CLIENT.post("/api/v1/demo")
    assert r.status_code == 201
    data = r.json()
    yield data
    _delete_company(data["perusahaan"]["id"])


@pytest.fixture
def two_rooms():
    """Buat dua ruang demo terpisah; hapus keduanya setelah tes."""
    rooms = []
    try:
        for _ in range(2):
            r = CLIENT.post("/api/v1/demo")
            assert r.status_code == 201
            rooms.append(r.json())
        yield rooms
    finally:
        for data in rooms:
            _delete_company(data["perusahaan"]["id"])


# --- Tes 1: bentuk balasan POST /demo ---

def test_demo_response_shape(demo_room):
    """POST /demo mengembalikan struktur yang sesuai kontrak."""
    d = demo_room
    assert d["perusahaan"]["nama"] == "Brand Contoh"
    assert "id" in d["perusahaan"]
    assert isinstance(d["sisa_proses_ai"], int)
    assert d["sisa_proses_ai"] == pengaturan().room_process_limit

    accounts = d["akun"]
    assert len(accounts) == 4
    for item in accounts:
        assert set(item.keys()) == {"peran", "nama", "token"}

    for i, (role, name) in enumerate(zip(ROLE_ORDER, NAME_ORDER)):
        assert accounts[i]["peran"] == role
        assert accounts[i]["nama"] == name


# --- Tes 2: database hanya empat pengguna, contoh = false ---

def test_demo_database_rows(demo_room):
    """Perusahaan berstatus contoh=false dan tepat empat pengguna tersimpan."""
    company_id = demo_room["perusahaan"]["id"]
    with mesin().connect() as conn:
        row = conn.execute(
            text("select contoh from perusahaan where id = :id"), {"id": company_id}
        ).fetchone()
        assert row is not None
        assert row[0] is False

        count = conn.scalar(
            text("select count(*) from pengguna where perusahaan_id = :id"), {"id": company_id}
        )
        assert count == 4

        stored_roles = set(
            conn.scalars(
                text("select peran from pengguna where perusahaan_id = :id"), {"id": company_id}
            ).all()
        )
        assert stored_roles == set(ROLE_ORDER)


# --- Tes 3: dua pengunjung mendapat ruang dan token terpisah ---

def test_two_visitors_separate(two_rooms):
    """Dua ruang berbeda id perusahaan, delapan token unik, GET /saya sesuai."""
    r1, r2 = two_rooms
    assert r1["perusahaan"]["id"] != r2["perusahaan"]["id"]

    all_tokens = [a["token"] for a in r1["akun"]] + [a["token"] for a in r2["akun"]]
    assert len(set(all_tokens)) == 8

    for room in (r1, r2):
        for account in room["akun"]:
            response = CLIENT.get(
                "/api/v1/saya",
                headers={"Authorization": f"Bearer {account['token']}"},
            )
            assert response.status_code == 200
            data = response.json()
            assert data["nama"] == account["nama"]
            assert data["peran"] == account["peran"]
            assert data["perusahaan"]["id"] == room["perusahaan"]["id"]
            assert data["perusahaan"]["nama"] == room["perusahaan"]["nama"]


# --- Tes 4: kredensial yang ditolak mengembalikan 401 tepat ---

REJECTED_CREDENTIALS = [
    pytest.param(None, id="tanpa-header"),
    pytest.param("Basic dXNlcjpwYXNz", id="skema-basic"),
    pytest.param("Bearer ", id="bearer-kosong"),
    pytest.param("Bearer abc", id="token-pendek"),
    pytest.param("Bearer a.b", id="token-dua-bagian-pendek"),
    pytest.param("Bearer banyak.titik.di.sini.terus", id="banyak-titik"),
]


@pytest.mark.parametrize("authorization", REJECTED_CREDENTIALS)
def test_me_rejects_bad_credentials(authorization):
    """GET /saya dengan otorisasi tidak valid membalas 401 persis sesuai kontrak."""
    headers = {} if authorization is None else {"Authorization": authorization}
    response = CLIENT.get("/api/v1/saya", headers=headers)
    assert response.status_code == 401
    assert response.headers.get("WWW-Authenticate") == "Bearer"
    assert response.json() == EXPECTED_401


def test_me_rejects_non_ascii_token():
    """GET /saya dengan token berisi byte non-ASCII ditolak (header sebagai bytes)."""
    response = CLIENT.get(
        "/api/v1/saya",
        headers=[(b"authorization", b"Bearer tok\xff\xfen")],
    )
    assert response.status_code == 401
    assert response.json() == EXPECTED_401


# --- Tes 5: token palsu membalas 401 ---

def test_me_rejects_forged_token(two_rooms):
    """Token yang dimanipulasi atau ditandatangani rahasia lain ditolak."""
    r1, r2 = two_rooms
    original_token = r1["akun"][0]["token"]
    id_a, original_sig = original_token.rsplit(".", 1)
    id_b = r2["akun"][0]["token"].rsplit(".", 1)[0]

    # Karakter terakhir tanda tangan diubah satu digit (dipastikan berbeda)
    old_char = original_sig[-1]
    new_char = "0" if old_char != "0" else "1"
    tampered_token = f"{id_a}.{original_sig[:-1]}{new_char}"
    assert tampered_token != original_token
    r = CLIENT.get("/api/v1/saya", headers={"Authorization": f"Bearer {tampered_token}"})
    assert r.status_code == 401
    assert r.json() == EXPECTED_401

    # Tanda tangan dibuat dengan rahasia lain
    fake_secret = "rahasia-palsu-yang-pasti-berbeda-dari-yang-asli-00"
    r = CLIENT.get(
        "/api/v1/saya",
        headers={"Authorization": f"Bearer {_make_token(id_a, fake_secret)}"},
    )
    assert r.status_code == 401
    assert r.json() == EXPECTED_401

    # Id pengguna dari ruang B dipasangkan dengan tanda tangan dari ruang A
    # (tanda ditandatangani untuk id_a, bukan id_b, sehingga tidak cocok)
    cross_token = f"{id_b}.{original_sig}"
    r = CLIENT.get("/api/v1/saya", headers={"Authorization": f"Bearer {cross_token}"})
    assert r.status_code == 401
    assert r.json() == EXPECTED_401


# --- Tes 6: perusahaan dihapus, token lama ditolak ---

def test_deleted_company_token_invalid(two_rooms):
    """Setelah perusahaan dihapus, tokennya ditolak; token ruang lain tetap berlaku."""
    r1, r2 = two_rooms
    company_id1 = r1["perusahaan"]["id"]
    token1 = r1["akun"][0]["token"]
    token2 = r2["akun"][0]["token"]

    assert CLIENT.get("/api/v1/saya", headers={"Authorization": f"Bearer {token1}"}).status_code == 200
    assert CLIENT.get("/api/v1/saya", headers={"Authorization": f"Bearer {token2}"}).status_code == 200

    # Hapus perusahaan ruang pertama (cascade ke pengguna)
    _delete_company(company_id1)

    response = CLIENT.get("/api/v1/saya", headers={"Authorization": f"Bearer {token1}"})
    assert response.status_code == 401
    assert response.json() == EXPECTED_401

    # Token ruang kedua masih berlaku
    assert CLIENT.get("/api/v1/saya", headers={"Authorization": f"Bearer {token2}"}).status_code == 200
