"""Tes loop tool di proses AI: urutan langkah, batas pencarian, dan pergantian penyedia."""
import json
import logging

import pytest
from conftest import sql
from pydantic import BaseModel, SecretStr

from app.agen import cari_web, process
from app.agen.cari_web import WebResearch
from app.agen.model import Provider
from app.agen.process import ProcessError, Tool, start_process
from app.api.session import CurrentUser
from app.config import pengaturan

MESSAGES = [{"role": "system", "content": "Riset"}, {"role": "user", "content": "Promo serum"}]
RETRY = "Jawaban AI belum bisa dipakai, mencoba lagi"
ASKED = ("rencana_riset", "AI meminta pencarian web", "selesai")
DONE = ("rencana_riset", "AI selesai mencari", "selesai")
INVALID = ("rencana_riset", "Permintaan tool dari AI tidak sah", "diulang")


class Answer(BaseModel):
    jumlah: int


@pytest.fixture
def server(monkeypatch, model_server):
    """Server lokal berperan sebagai dua penyedia model sekaligus Tavily."""
    providers = [Provider(model_server.url, SecretStr("k"), name, {}) for name in ("utama", "cadangan")]
    monkeypatch.setattr(process, "configured_providers", lambda: providers)
    monkeypatch.setattr(cari_web, "SEARCH_URL", model_server.url)
    monkeypatch.setattr(pengaturan(), "tavily_api_key", SecretStr("kunci-tavily"))
    return model_server


@pytest.fixture
def run(room):
    user = CurrentUser(room.users["kreatif"], "K", "kreatif", room.company, "Toko")
    return start_process(user, "susun_brief", room.campaign)


def _use(run, tools=None, max_rounds=3, max_calls=3, reserve_seconds=60):
    list(run.use_tools("rencana_riset", MESSAGES, tools or [WebResearch().tool()],
                       max_rounds=max_rounds, max_calls=max_calls, reserve_seconds=reserve_seconds))


def _steps(run):
    rows = sql("select nama, keluaran ->> 'ringkasan' as r, status from langkah where proses_id = :p order by urutan",
               p=run.id)
    return [tuple(row) for row in rows]


def _ask_for(server, *keywords, prefix="c", **kwargs):
    return server.tool_calls(*[(f"{prefix}{i}", "cari_web", {"kata_kunci": k}) for i, k in enumerate(keywords)], **kwargs)


def _model_requests(server):
    return [body for _, body in server.requests if "messages" in body]


def test_full_loop(server, run):
    """Dua pencarian lalu selesai. Pesan asli model dikirim balik utuh, dan pesan pemanggil tidak berubah."""
    original = json.loads(json.dumps(MESSAGES))
    server.replies = [
        _ask_for(server, "tren serum", prefix="a", usage=(10, 1), extra_content={"google": {"thought_signature": "ttd"}}),
        server.search(("A", "https://a.id", "Isi A")),
        _ask_for(server, "pesaing serum", prefix="b", usage=(20, 2)),
        server.search(),
        server.answer("Cukup.", usage=(30, 3)),
    ]
    _use(run)
    assert _steps(run) == [
        ASKED, ("cari_web", 'Mencari "tren serum": 1 sumber', "selesai"),
        ASKED, ("cari_web", 'Mencari "pesaing serum": tidak ada hasil', "selesai"), DONE,
    ]
    first, second, third = [body["messages"] for body in _model_requests(server)]
    assert first == MESSAGES == original
    assert second[:2] == MESSAGES
    assert second[2] == {
        "role": "assistant", "content": None, "extra_content": {"google": {"thought_signature": "ttd"}},
        "tool_calls": [{"id": "a0", "type": "function", "function": {
            "name": "cari_web", "arguments": '{"kata_kunci": "tren serum"}'}}],
    }
    assert (second[3]["role"], second[3]["tool_call_id"]) == ("tool", "a0") and "Isi A" in second[3]["content"]
    assert third[:4] == second and third[5]["tool_call_id"] == "b0"
    spec = _model_requests(server)[0]["tools"][0]["function"]
    assert spec["name"] == "cari_web" and "kata_kunci" in spec["parameters"]["properties"]
    row = sql("select model, token_masuk, token_keluar, status from proses where id = :p", p=run.id)[0]
    assert tuple(row) == ("utama", 60, 6, "berjalan")
    asked = sql("select masukan, keluaran from langkah where proses_id = :p and urutan = 1", p=run.id)[0]
    assert asked.masukan == {"model": "utama", "pesan": MESSAGES}
    assert asked.keluaran["tool"] == [{"nama": "cari_web", "argumen": '{"kata_kunci": "tren serum"}'}]


@pytest.mark.parametrize("max_rounds, max_calls, model_calls, searches", [(9, 2, 2, 2), (2, 9, 2, 2)])
def test_model_that_never_stops(server, run, max_rounds, max_calls, model_calls, searches):
    server.replies = [r for i in range(9) for r in (_ask_for(server, f"kata {i}"), server.search())]
    _use(run, max_rounds=max_rounds, max_calls=max_calls)
    assert len(_model_requests(server)) == model_calls
    assert len(server.requests) - model_calls == searches


def test_parallel_calls_over_limit(server, run):
    server.replies = [_ask_for(server, "satu", "dua", "tiga"), server.search(), server.search()]
    _use(run, max_calls=2)
    assert [name for name, _, _ in _steps(run)] == ["rencana_riset", "cari_web", "cari_web"]
    assert len(server.requests) == 3


@pytest.mark.parametrize("name, arguments, reason", [
    ("hapus_data", {}, "tool tidak dikenal"),
    ("cari_web", "bukan json", "argumen tidak sesuai"),
    ("cari_web", {"kata_kunci": "a"}, "argumen tidak sesuai"),
])
def test_invalid_request(server, run, name, arguments, reason):
    """Model diberi tahu dan boleh memperbaiki. Permintaan tidak sah tidak mengurangi jatah pencarian."""
    server.replies = [server.tool_calls(("x", name, arguments)), _ask_for(server, "serum"), server.search()]
    _use(run, max_calls=1)
    assert _steps(run) == [ASKED, INVALID, ASKED, ("cari_web", 'Mencari "serum": tidak ada hasil', "selesai")]
    answer = _model_requests(server)[1]["messages"][-1]
    assert (answer["role"], answer["tool_call_id"]) == ("tool", "x") and reason in answer["content"]


def test_invalid_requests_end_at_max_rounds(server, run):
    server.replies = [server.tool_calls(("x", "hapus_data", {}))] * 5
    _use(run, max_rounds=2)
    assert _steps(run) == [ASKED, INVALID] * 2


def test_search_failure_is_seen_by_model(server, run):
    server.replies = [_ask_for(server, "serum"), server.search(status=432), server.answer("Cukup.")]
    _use(run)
    assert _steps(run) == [ASKED, ("cari_web", "Pencarian web gagal", "gagal"), DONE]
    assert "gagal" in _model_requests(server)[1]["messages"][-1]["content"]


def _broken_tool(error):
    def crash(arguments, timeout):
        raise error
    return Tool("cari_web", "Cari", cari_web.SearchArguments, crash)


def test_tool_crash(server, run, caplog):
    """Galat tak terduga di tool tidak menghentikan proses, dan teksnya tidak masuk catatan mana pun."""
    server.replies = [_ask_for(server, "serum"), server.answer("Cukup.")]
    with caplog.at_level(logging.ERROR, "flowkestra"):
        _use(run, [_broken_tool(RuntimeError("kunci rahasia"))])
    assert _steps(run)[1] == ("cari_web", "Pencarian web gagal", "gagal")
    assert "RuntimeError" in caplog.text and "rahasia" not in caplog.text


def test_process_error_from_tool(server, run):
    server.replies = [_ask_for(server, "serum")]
    with pytest.raises(ProcessError, match="PROSES_TERLALU_LAMA"):
        _use(run, [_broken_tool(ProcessError("PROSES_TERLALU_LAMA"))])


def test_provider_change_in_the_middle(server, run):
    """Penyedia cadangan memulai percakapan baru: hasil pencarian dibawa, panggilan fungsi penyedia lama tidak."""
    server.replies = [
        _ask_for(server, "tren serum"), server.search(("A", "https://a.id", "Isi A")),
        server.raw(b"", 500), server.raw(b"", 500), server.answer("Cukup."),
    ]
    _use(run)
    assert [body["model"] for body in _model_requests(server)] == ["utama"] * 3 + ["cadangan"]
    assert _steps(run)[2:] == [("rencana_riset", RETRY, "diulang")] * 2 + [DONE]
    first, retry, _, moved = [body["messages"] for body in _model_requests(server)]
    assert retry[-1]["role"] == "tool"  # penyedia yang sama melanjutkan percakapan
    assert moved[:2] == first and [m["role"] for m in moved[2:]] == ["user"]
    assert "Isi A" in moved[2]["content"] and not any("tool_calls" in m for m in moved)


def test_provider_change_without_results(server, run):
    server.replies = [server.raw(b"", 500), server.raw(b"", 500), server.answer("Cukup.")]
    _use(run, max_rounds=1)  # percobaan yang gagal tidak menghabiskan putaran
    assert _model_requests(server)[2]["messages"] == MESSAGES
    assert _steps(run)[-1] == DONE


def test_all_attempts_fail(server, run):
    """Riset yang gagal total tidak menghentikan proses."""
    server.replies = [server.raw(b"", 500)] * 3 + [server.answer('{"jumlah": 3}')]
    _use(run)
    assert [status for _, _, status in _steps(run)] == ["diulang", "diulang", "gagal"]
    list(run.ask("isi_brief", "Mengisi brief", MESSAGES, Answer))
    assert _steps(run)[-1] == ("isi_brief", "Mengisi brief", "selesai")


def test_no_provider(run, monkeypatch):
    monkeypatch.setattr(process, "configured_providers", lambda: [])
    with pytest.raises(ProcessError, match="MODEL_GAGAL"):
        _use(run)


def test_time_reserve(server, run):
    """Loop berhenti tanpa galat saat sisa waktu tinggal untuk langkah berikutnya."""
    _use(run, reserve_seconds=process.PROCESS_SECONDS)
    assert (server.requests, _steps(run)) == ([], [])
