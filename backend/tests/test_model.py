"""Tes satu panggilan ke penyedia model, memakai server HTTP lokal."""
import json
import time

import pytest
from pydantic import BaseModel, SecretStr

from app.agen.model import ModelError, ModelReply, Provider, ToolCall, call_model, configured_providers, parse_reply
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


# ─── tool ─────────────────────────────────────────────────────────────────────

TOOLS = [{"type": "function", "function": {"name": "cari_web", "description": "Cari", "parameters": {}}}]


def _call_tools(server) -> ModelReply:
    return call_model(Provider(server.url, SecretStr(KEY), "model-uji", {"x": 1}), MESSAGES, None, 5, TOOLS)


def test_tool_request_and_reply(model_server):
    """Permintaan dengan tool tidak memuat response_format. Pesan asli disimpan utuh."""
    model_server.replies = [model_server.tool_calls(
        ("a", "cari_web", {"kata_kunci": "serum"}), ("b", "lain", "bukan json"), usage=(7, 2), extra_content={"t": "x"})]
    reply = _call_tools(model_server)
    assert model_server.requests[0][1] == {
        "model": "model-uji", "messages": MESSAGES, "max_tokens": 4000, "x": 1,
        "tools": TOOLS, "tool_choice": "auto",
    }
    assert reply.tool_calls == (ToolCall("a", "cari_web", '{"kata_kunci": "serum"}'), ToolCall("b", "lain", "bukan json"))
    assert (reply.content, reply.tokens_in, reply.tokens_out) == (None, 7, 2)
    assert reply.message["extra_content"] == {"t": "x"} and len(reply.message["tool_calls"]) == 2


@pytest.mark.parametrize("message", [{"content": "selesai"}, {"content": "selesai", "tool_calls": None}])
def test_no_tool_calls(model_server, message):
    model_server.replies = [model_server.raw(json.dumps({"choices": [{"message": message}]}).encode())]
    assert _call_tools(model_server).tool_calls == ()


@pytest.mark.parametrize("schema, tools", [(Answer, TOOLS), (None, None), (None, [])])
def test_schema_or_tools(model_server, schema, tools):
    with pytest.raises(ValueError):
        call_model(Provider(model_server.url, SecretStr(KEY), "m", {}), MESSAGES, schema, 5, tools)
    assert model_server.requests == []


def _tool_call(**changes) -> dict:
    return {"id": "a", "function": {"name": "cari_web", "arguments": "{}"}, **changes}


@pytest.mark.parametrize("calls, reason", [
    ({"id": "a"}, "bentuk respons tidak sesuai"),
    (["cari_web"], "bentuk respons tidak sesuai"),
    ([_tool_call(id=None)], "bentuk respons tidak sesuai"),
    ([_tool_call(id=" ")], "bentuk respons tidak sesuai"),
    ([_tool_call(function=None)], "bentuk respons tidak sesuai"),
    ([_tool_call(function={"arguments": "{}"})], "bentuk respons tidak sesuai"),
    ([_tool_call(function={"name": 5, "arguments": "{}"})], "bentuk respons tidak sesuai"),
    ([_tool_call(function={"name": "cari_web", "arguments": {}})], "bentuk respons tidak sesuai"),
    ([_tool_call(function={"name": "cari_web", "arguments": "a\x00"})], "isi memuat karakter tidak sah"),
    ([_tool_call(function={"name": "cari_web", "arguments": r'"\u0000"'})], "isi memuat karakter tidak sah"),
    ([_tool_call(function={"name": "cari_web", "arguments": "\ud800"})], "isi memuat karakter tidak sah"),
])
def test_bad_tool_calls(model_server, calls, reason):
    body = {"choices": [{"message": {"content": None, "tool_calls": calls}}]}
    model_server.replies = [model_server.raw(json.dumps(body).encode())]
    with pytest.raises(ModelError) as error:
        _call_tools(model_server)
    assert str(error.value) == reason


def test_parse_reply_rejects_nul():
    """PostgreSQL tidak bisa menyimpan karakter NUL."""
    class Text(BaseModel):
        isi: str

    with pytest.raises(ModelError, match="isi memuat karakter tidak sah"):
        parse_reply(ModelReply(r'{"isi": "a\u0000"}', "stop", 0, 0), Text)
