"""Percobaan dari pengunjung yang belum masuk dibatasi per jaringan, dan pesan AI sesuai keadaan servernya."""
from types import SimpleNamespace

from app.agen.model import ModelError
from app.domain import ai_runtime

REGISTER = "/api/v1/auth/register"
LOGIN = "/api/v1/auth/login"
ACCOUNT = {"name": "Orang Uji", "email": "batas@example.com", "password": "rahasia-uji-123"}


def from_ip(address):
    return {"x-real-ip": address}


def login(client, address, password):
    return client.post(LOGIN, headers=from_ip(address), json={"email": ACCOUNT["email"], "password": password})


def test_wrong_passwords_lock_only_that_network(client):
    assert client.post(REGISTER, json=ACCOUNT).status_code == 201
    assert [login(client, "203.0.113.7", "salah-sekali").status_code for _ in range(10)] == [401] * 10
    held = login(client, "203.0.113.7", ACCOUNT["password"])
    assert held.status_code == 429
    assert held.json()["detail"]["code"] == "TERLALU_BANYAK_PERCOBAAN"
    assert login(client, "203.0.113.8", ACCOUNT["password"]).status_code == 200


def test_successful_logins_are_not_counted(client):
    client.post(REGISTER, json=ACCOUNT)
    assert {login(client, "203.0.113.9", ACCOUNT["password"]).status_code for _ in range(12)} == {200}


def test_sign_up_is_limited_per_network(client):
    def register(number, address):
        body = {**ACCOUNT, "email": f"batas{number}@example.com"}
        return client.post(REGISTER, headers=from_ip(address), json=body).status_code

    assert {register(i, "203.0.113.10") for i in range(20)} == {201}
    assert register(20, "203.0.113.10") == 429
    assert register(20, "203.0.113.11") == 201


def test_public_chat_is_limited_even_when_the_page_does_not_exist(client):
    def message(address):
        return client.post("/api/v1/public/chatbot/tidak-ada/message", headers=from_ip(address),
                           json={"session_token": "sesi-uji-panjang", "message": "halo"}).status_code

    assert {message("203.0.113.12") for _ in range(40)} == {404}
    assert message("203.0.113.12") == 429
    assert message("203.0.113.13") == 404


def reply(monkeypatch, client, providers, model=None):
    monkeypatch.setattr(ai_runtime, "configured_providers", lambda: providers)
    monkeypatch.setattr(ai_runtime, "get_decrypted_secret", lambda _db, _key: None)
    monkeypatch.setattr(ai_runtime, "record_ai_call", lambda _db, _owner: None)
    db = SimpleNamespace(get=lambda *_: None)
    return ai_runtime.generate_ai_reply(db, None, None, [], "halo", model_override=model)


def test_ai_message_tells_missing_key_from_failing_service(monkeypatch, client):
    def fail(*_args, **_kwargs):
        raise ModelError("gagal")

    monkeypatch.setattr(ai_runtime, "call_model", fail)
    assert reply(monkeypatch, client, [])["model_used"] == "unconfigured"
    assert reply(monkeypatch, client, [SimpleNamespace(model="m")])["model_used"] == "unavailable"


def test_picked_model_without_its_key_uses_the_app_provider(monkeypatch, client):
    answer = SimpleNamespace(content="Halo", finish_reason="stop", tokens_in=1, tokens_out=2)
    monkeypatch.setattr(ai_runtime, "call_model", lambda *_args, **_kwargs: answer)
    got = reply(monkeypatch, client, [SimpleNamespace(model="penyedia-kita")], "gpt-4o")
    assert (got["content"], got["model_used"]) == ("Halo", "penyedia-kita")


def test_only_models_with_a_key_are_offered(monkeypatch):
    monkeypatch.setattr(ai_runtime, "configured_providers", lambda: [SimpleNamespace(model="akun/models/penyedia-kita")])
    monkeypatch.setattr(ai_runtime, "get_decrypted_secret", lambda _db, _key: None)
    listed = ai_runtime.list_available_models(SimpleNamespace(get=lambda *_: None))
    assert listed["models"] == []
    assert listed["defaultFastModel"] == "penyedia-kita"
