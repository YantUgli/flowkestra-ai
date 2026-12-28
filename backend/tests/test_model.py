"""Tes satu panggilan ke penyedia model, memakai server HTTP lokal."""
import time

import pytest
from pydantic import BaseModel, SecretStr

from app.agen.model import ModelError, ModelReply, Provider, call_model, configured_providers, parse_reply
from app.config import pengaturan

MESSAGES = [{"role": "user", "content": "Diskon 10% untuk serum"}]
KEY = "kunci-rahasia-123"


class Answer(BaseModel):
    jumlah: int


def _call(server, timeout: float = 5, extra: dict | None = None) -> ModelReply:
    return call_model(Provider(server.url, SecretStr(KEY), "model-uji", extra or {}), MESSAGES, Answer, timeout)


@pytest.mark.parametrize("fireworks, gemini, expected", [
    ("a", "b", [("fireworks", {"reasoning_effort": "none"}), ("googleapis", {})]),
    ("a", "", [("fireworks", {"reasoning_effort": "none"})]),
    ("", "b", [("googleapis", {})]),
    ("", "", []),
])
def test_configured_providers(monkeypatch, fireworks, gemini, expected):
    """Fireworks lebih dulu, Gemini cadangan, dan penyedia tanpa kunci dilewati."""
    monkeypatch.setattr(pengaturan(), "fireworks_api_key", SecretStr(fireworks))
    monkeypatch.setattr(pengaturan(), "gemini_api_key", SecretStr(gemini))
    result = configured_providers()
    assert [p.extra for p in result] == [extra for _, extra in expected]
    assert all(host in p.url for p, (host, _) in zip(result, expected))


def test_request_and_reply(model_server):
    """Permintaan memuat kunci, model, skema, dan parameter tambahan. Balasan memuat isi dan token."""
    model_server.replies = [model_server.answer('{"jumlah": 3}', usage=(12, 4))]
    reply = _call(model_server, extra={"reasoning_effort": "none"})
    assert reply == ModelReply('{"jumlah": 3}', "stop", 12, 4)
    headers, body = model_server.requests[0]
    assert headers["Authorization"] == f"Bearer {KEY}"
    assert body == {
        "model": "model-uji", "messages": MESSAGES, "max_tokens": 4000, "reasoning_effort": "none",
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": "Answer", "schema": Answer.model_json_schema()},
        },
    }


def test_missing_usage_is_zero(model_server):
    model_server.replies = [model_server.raw(b'{"choices": [{"message": {"content": "x"}}]}')]
    assert _call(model_server) == ModelReply("x", None, 0, 0)


@pytest.mark.parametrize("body, status, length, reason", [
    (b"rahasia penyedia", 500, None, "HTTP 500"),
    (b"rahasia penyedia", 401, None, "HTTP 401"),
    (b"rahasia penyedia", 200, None, "respons bukan JSON"),
    (b"\xff\xfe\x00", 200, None, "respons bukan JSON"),
    (b"[]", 200, None, "bentuk respons tidak sesuai"),
    (b'{"choices": []}', 200, None, "bentuk respons tidak sesuai"),
    (b'{"choices": [{"message": null}]}', 200, None, "bentuk respons tidak sesuai"),
    (b'{"choices": [{"message": {"content": 5}}]}', 200, None, "bentuk respons tidak sesuai"),
    (b'{"choices": [{"message": {}}], "usage": [1]}', 200, None, "bentuk respons tidak sesuai"),
    (b'{"choices": [{"message": {}}], "usage": {"prompt_tokens": "x"}}', 200, None, "bentuk respons tidak sesuai"),
    (b'{"choices": ', 200, 500, None),  # koneksi putus sebelum isi lengkap
])
def test_bad_reply(model_server, body, status, length, reason):
    """Balasan yang rusak menjadi ModelError tanpa membocorkan kunci atau isi balasan."""
    model_server.replies = [model_server.raw(body, status, length)]
    with pytest.raises(ModelError) as error:
        _call(model_server)
    assert reason is None or str(error.value) == reason
    assert KEY not in str(error.value) and "rahasia" not in str(error.value)


def test_connection_refused(model_server):
    model_server.close()
    with pytest.raises(ModelError, match="koneksi gagal"):
        _call(model_server)


def test_reply_is_not_http(model_server):
    model_server.replies = [lambda handler: handler.wfile.write(b"bukan http\r\n\r\n")]
    with pytest.raises(ModelError, match="koneksi gagal"):
        _call(model_server)


def _silent(handler):
    time.sleep(1.5)


def _dripping(handler):
    """Mengirim satu byte setiap 50 ms, sehingga batas waktu per pembacaan tidak pernah tercapai."""
    handler.send_response(200)
    handler.end_headers()
    for _ in range(30):
        handler.wfile.write(b" ")
        time.sleep(0.05)


@pytest.mark.parametrize("behaviour", [_silent, _dripping])
def test_total_time_limit(model_server, behaviour):
    model_server.replies = [behaviour]
    start = time.monotonic()
    with pytest.raises(ModelError, match="waktu habis"):
        _call(model_server, timeout=0.4)
    assert time.monotonic() - start < 1


@pytest.mark.parametrize("content, finish", [
    ('{"jumlah": 3}', "length"), (None, "stop"), ("  ", "stop"), ("bukan json", "stop"), ('{"jumlah": "x"}', "stop"),
])
def test_parse_reply_rejects(content, finish):
    with pytest.raises(ModelError):
        parse_reply(ModelReply(content, finish, 0, 0), Answer)


def test_parse_reply_ok():
    assert parse_reply(ModelReply('{"jumlah": 3}', "stop", 0, 0), Answer) == Answer(jumlah=3)
