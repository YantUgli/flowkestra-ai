import pytest
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

from app.config import Pengaturan

LOCAL = "http://localhost:3000"
WEB = "https://flowkestra-web.vercel.app"


def settings(monkeypatch, value: str) -> Pengaturan:
    monkeypatch.setenv("FRONTEND_ORIGIN", value)
    return Pengaturan()


@pytest.mark.parametrize("value, expected", [
    (LOCAL, [LOCAL]),
    (f"{LOCAL},{WEB}", [LOCAL, WEB]),
    (f" {LOCAL}/ , {WEB}/ ,", [LOCAL, WEB]),
    ("", []),
])
def test_frontend_origin_dipisah_koma(monkeypatch, value, expected):
    assert settings(monkeypatch, value).frontend_origins == expected


@pytest.mark.parametrize("origin, allowed", [
    (LOCAL, True),
    (WEB, True),
    ("https://situs-lain.example", False),
])
def test_cors_hanya_untuk_alamat_terdaftar(monkeypatch, origin, allowed):
    app = FastAPI()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings(monkeypatch, f"{LOCAL},{WEB}").frontend_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    reply = TestClient(app).options(
        "/api/v1/demo", headers={"Origin": origin, "Access-Control-Request-Method": "POST"})
    assert reply.status_code == (200 if allowed else 400)
    assert reply.headers.get("access-control-allow-origin") == (origin if allowed else None)
