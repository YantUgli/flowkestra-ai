"""Bantuan AI, akses pengetahuan agen, dan aksi kecil yang dipakai layar modul."""
import pytest
from conftest import sql

from app.agen.ekstrak_profil import PageError
from app.api.routers import assist
from app.domain import ai_runtime
from tests.test_simpan_utuh import CLIENT, call, same  # noqa: F401


@pytest.fixture
def ask(monkeypatch):
    seen = []

    def answer(value):
        monkeypatch.setattr(assist, "call_ai_json", lambda db, system, task, **kw: seen.append(task) or value)
        return seen

    return answer


@pytest.fixture
def prompt_of(call, monkeypatch):
    """System prompt yang benar-benar dikirim ke model untuk satu pertanyaan."""
    seen = []
    monkeypatch.setattr(ai_runtime, "_ask_app_providers", lambda messages, kind: seen.append(messages[0]["content"])
                        or {"content": "Baik", "model_used": "uji", "tokens_used": 1})

    def send(agent, question):
        call("POST", f"/agents/{agent}/test-chat", {"content": question})
        return seen[-1]

    return send


def agent(call):
    return call("POST", "/workspaces/{ws}/agents", {"name": "Rani", "role": "Sales"})["id"]


def doc(call, title, content, **more):
    return call("POST", "/workspaces/{ws}/knowledge/docs", {"title": title, "content": content, **more})["id"]


def test_agent_answers_from_company_documents(call, prompt_of):
    worker = agent(call)
    doc(call, "Retur barang", "Retur diterima tujuh hari setelah barang sampai.")
    doc(call, "Gaji tim", "Retur gaji rahasia direksi", access_scope="restricted")
    doc(call, "Catatan tim", "Retur khusus gudang", access_scope="team")
    call("POST", "/workspaces/{ws}/sops", {"title": "Retur", "status": "active", "body": "Minta foto barang dulu."})
    call("POST", "/workspaces/{ws}/sops", {"title": "Retur lama", "status": "draft", "body": "Draf yang belum jadi."})
    call("POST", "/workspaces/{ws}/memories/company", {"text": "Toko tutup setiap hari Minggu", "kind": "client_fact"})
    prompt = prompt_of(worker, "Bagaimana cara retur?")
    assert "tujuh hari" in prompt and "foto barang" in prompt and "tutup setiap hari Minggu" in prompt
    assert "rahasia direksi" not in prompt and "khusus gudang" not in prompt and "belum jadi" not in prompt


def test_agent_only_reads_the_documents_chosen_for_it(call, prompt_of):
    worker = agent(call)
    allowed, hidden = doc(call, "Retur satu", "Retur isi pertama"), doc(call, "Retur dua", "Retur isi kedua")
    assert call("PUT", f"/agents/{worker}/vault", {"assigned_doc_ids": [allowed]}) == {"assignedDocIds": [allowed]}
    assert call("GET", f"/agents/{worker}")["assignedDocIds"] == [allowed]
    prompt = prompt_of(worker, "retur")
    assert "isi pertama" in prompt and "isi kedua" not in prompt
    call("PUT", f"/agents/{worker}/vault", {"assigned_doc_ids": []})
    assert "isi pertama" not in prompt_of(worker, "retur")
    call("PUT", f"/agents/{worker}/vault", {"assigned_doc_ids": None})
    assert "assignedDocIds" not in call("GET", f"/agents/{worker}")
    assert "isi kedua" in prompt_of(worker, "retur")
    call("PUT", f"/agents/{worker}/vault", {"assigned_doc_ids": [hidden, "dokumen-lain"]}, status=(404,))


def test_knowledge_can_be_switched_off(call, prompt_of):
    worker = agent(call)
    doc(call, "Retur", "Retur isi pertama")
    call("PATCH", "/workspaces/{ws}/knowledge/settings", {"rag_enabled": False, "memory_enabled": False})
    assert "isi pertama" not in prompt_of(worker, "retur")


def test_agent_document_visibility_and_delete(call):
    worker = agent(call)
    made = call("POST", f"/workspaces/{{ws}}/agents/{worker}/docs", {"title": "Catatan", "content": "Isi catatan"})["id"]
    call("PATCH", f"/agents/docs/{made}", {"visibility": "external"})
    same(call("GET", f"/agents/docs/{made}"), {"content": "Isi catatan", "visibility": "external"})
    call("DELETE", f"/agents/docs/{made}")
    call("GET", f"/agents/docs/{made}", status=(404,))


def test_sop_draft_saves_nothing(call, ask):
    ask({"body": "1. Sapa pelanggan"})
    assert call("POST", "/workspaces/{ws}/assist/sop", {"title": "Sapaan"}) == {"body": "1. Sapa pelanggan"}
    assert call("GET", "/workspaces/{ws}/sops") == []
    ask({"body": ""})
    call("POST", "/workspaces/{ws}/assist/sop", {"title": "Sapaan"}, status=(502,))
    ask(None)
    call("POST", "/workspaces/{ws}/assist/sop", {"title": "Sapaan"}, status=(503,))


def test_starter_prompts_are_cleaned(call, ask):
    ask({"prompts": ["Satu", "", 3, "Dua"]})
    assert call("POST", f"/agents/{agent(call)}/assist/starter-prompts") == {"prompts": ["Satu", "Dua"]}


def test_brief_summary_needs_content(call, ask):
    seen = ask({"overview": "Ringkas", "highlights": [{"label": "A", "value": "B"}, {"label": ""}], "nextActions": "salah"})
    empty = call("POST", "/workspaces/{ws}/briefs", {"title": "Kosong", "goal_prompt": ""})["id"]
    row = call("POST", "/workspaces/{ws}/briefs", {"title": "Isi", "goal_prompt": "Naikkan penjualan"})["id"]
    call("POST", f"/briefs/{empty}/assist/summary", status=(409,))
    assert call("POST", f"/briefs/{row}/assist/summary") == {
        "overview": "Ringkas", "highlights": [{"label": "A", "value": "B"}], "nextActions": []}
    assert "Naikkan penjualan" in seen[-1]


def test_stage_scan_only_suggests(call, ask):
    pipeline = call("GET", "/workspaces/{ws}/crm/pipelines")[0]
    first, second = pipeline["stages"][0]["id"], pipeline["stages"][1]["id"]
    person = call("POST", "/workspaces/{ws}/crm/contacts", {"name": "Sari", "pipeline_id": pipeline["id"], "stage_id": first})["id"]
    chat = call("POST", "/workspaces/{ws}/crm/conversations", {"contact_id": person, "external_chat_id": "1@c", "title": "Sari"})["id"]
    call("POST", f"/crm/conversations/{chat}/messages", {"content": "Saya jadi beli, hubungi 0812 3456 7890", "direction": "inbound"})
    seen = ask({"suggestions": [{"chat": "chat1", "stage": second, "reason": "Ingin membeli", "confidence": 7},
                                {"chat": "chat1", "stage": first, "reason": "Ganda"}, {"chat": "chat9", "stage": second}]})
    path = "/workspaces/{ws}/crm/stage-suggestions"
    assert call("POST", f"{path}/scan") == {"scanned": 1, "created": 1}
    assert "3456" not in seen[0] and "Sari" not in seen[0]
    row = call("GET", path)[0]
    same(row, {"status": "pending", "to_stage_id": second, "confidence": 1.0})
    assert call("GET", "/workspaces/{ws}/crm/contacts")[0]["stage_id"] == first
    assert call("POST", f"{path}/scan") == {"scanned": 0, "created": 0}


def test_meeting_decisions_stay_in_the_room(call, ask):
    room = call("POST", "/workspaces/{ws}/rooms/ensure-meeting")["id"]
    ask({"decisions": ["Rilis hari Senin", "Rilis hari Senin", ""]})
    path = f"/rooms/{room}/assist/decisions"
    assert call("POST", path) == {"memories_added": 0}
    sql("insert into room_messages (id, room_id, workspace_id, sender_type, sender_name, content, status, tokens_used,"
        " created_at) values (:i, :r, :w, 'user', 'Ani', 'Setuju rilis Senin', 'done', 0, '2027-01-01') returning id",
        i=f"m-{room}"[:120], r=room, w=str(call.room.company))
    assert call("POST", path) == {"memories_added": 1}
    assert call("POST", path) == {"memories_added": 0}
    assert call("GET", "/workspaces/{ws}/memories/company")["items"] == []


def test_web_page_reading(call, monkeypatch):
    room = call("POST", "/workspaces/{ws}/rooms/ensure-meeting")["id"]
    path = f"/rooms/{room}/web/read"
    monkeypatch.setattr(assist, "web_configured", lambda: False)
    call("POST", path, {"url": "https://contoh.com/a"}, status=(503,))
    monkeypatch.setattr(assist, "web_configured", lambda: True)
    monkeypatch.setattr(assist, "fetch_page", lambda url, timeout: "# Judul\n\nIsi halaman")
    same(call("POST", path, {"url": "https://contoh.com/a"}), {"ok": True, "title": "Judul", "text": "# Judul\n\nIsi halaman"})
    for private in ("http://127.0.0.1/a", "http://localhost/a", "file:///etc/passwd"):
        call("POST", path, {"url": private}, status=(422,))

    def fail(url, timeout):
        raise PageError("halaman gagal diambil")

    monkeypatch.setattr(assist, "fetch_page", fail)
    assert call("POST", path, {"url": "https://contoh.com/a"})["ok"] is False


def test_form_progress_keeps_answers_out_until_sent(call):
    slug = f"daftar-{call.room.company}"
    form = call("POST", "/workspaces/{ws}/crm/forms", {
        "name": "Daftar", "slug": slug, "fields": [{"id": "n", "label": "Nama", "mapTo": "name"}]})
    slug, token = form["slug"], "token-uji-123"
    for step in (2, 1):
        call("POST", f"/public/forms/{slug}/progress",
             {"session_token": token, "step_reached": step, "total_steps": 3, "values": {"n": "Sari"}})
    path = f"/crm/forms/{form['id']}/sessions"
    row, = call("GET", path)
    same(row, {"status": "started", "step_reached": 2, "total_steps": 3, "partial_values": None, "lead_name": None})
    call("POST", f"/public/forms/{slug}/submit", {"values": {"n": "Sari"}, "session_token": token, "service_accepted": True})
    row, = call("GET", path)
    same(row, {"status": "submitted", "lead_name": "Sari"})
    call("PATCH", f"/crm/form-sessions/{row['id']}", {"assigned_operator_name": "Ani"})
    assert call("GET", path)[0]["assigned_operator_name"] == "Ani"
    call("PATCH", f"/crm/form-sessions/{row['id']}", {"assigned_to": "orang-lain"}, status=(404,))
    call("DELETE", f"/crm/form-sessions/{row['id']}")
    assert call("GET", path) == []
    assert len(call("GET", "/workspaces/{ws}/crm/contacts")) == 1


def test_blocked_date_closes_public_slots(call):
    path = "/workspaces/{ws}/crm/blocked-dates/toggle"
    call("POST", path, {"date": "2030-01-07"}, status=(409,))
    page = call("POST", "/workspaces/{ws}/crm/booking-pages", {
        "name": "Konsultasi", "slug": f"konsul-{call.room.company}", "duration_minutes": 30,
        "working_days": [0, 1, 2, 3, 4, 5, 6], "start_time": "09:00", "end_time": "12:00"})
    public = f"/public/booking/{page['slug']}?date=2030-01-07"
    assert call("GET", public)["slots"]
    assert call("POST", path, {"date": "2030-01-07"}) == {"blocked": True}
    assert call("GET", public)["slots"] == []
    assert call("POST", path, {"date": "2030-01-07"}) == {"blocked": False}
    assert call("GET", public)["slots"]


def test_deliverable_done_and_removed(call):
    camp = call("POST", "/workspaces/{ws}/campaigns", {"name": "Promo"})["id"]
    path = f"/campaigns/{camp}/deliverables"
    before = {item["id"] for item in call("POST", path, {"title": "Satu"})["proposed_deliverables"]}
    rows = call("POST", path, {"title": "Dua"})["proposed_deliverables"]
    new = next(item["id"] for item in rows if item["id"] not in before)
    rows = call("POST", path, {"id": new, "status": "done"})["proposed_deliverables"]
    assert next(item for item in rows if item["id"] == new)["status"] == "done"
    assert new not in {item["id"] for item in call("DELETE", f"{path}/{new}")["proposed_deliverables"]}
    call("DELETE", f"{path}/{new}", status=(404,))


def test_assist_endpoints_are_closed_to_other_companies(call, make_room, ask):
    ask({"prompts": ["Satu"]})
    worker = agent(call)
    stranger = make_room()
    CLIENT.get(f"/api/v1/workspaces/{stranger.company}", headers=stranger.headers["owner"])
    for method, path, body in (("POST", f"/agents/{worker}/assist/starter-prompts", None),
                               ("PUT", f"/agents/{worker}/vault", {"assigned_doc_ids": None}),
                               ("POST", f"/workspaces/{call.room.company}/assist/sop", {"title": "Coba"})):
        answer = CLIENT.request(method, f"/api/v1{path}", headers=stranger.headers["owner"], json=body)
        assert answer.status_code in {403, 404}, path
