"""Tombol di layar modul bisnis benar-benar mengubah data, dan tidak bisa menembus ruang lain."""
import json

import pytest
from conftest import sql
from fastapi.testclient import TestClient

from app.api.routers import room_actions, social_actions
from app.main import app

CLIENT = TestClient(app)


def call(room, method, path, role="owner", **body):
    return CLIENT.request(method, f"/api/v1{path}", headers=room.headers[role], json=body if method != "GET" else None)


def ok(response):
    assert response.status_code in (200, 201), response.text
    return response.json()


def contact(room, name, **extra):
    return ok(call(room, "POST", f"/workspaces/{room.company}/crm/contacts", name=name, **extra))["id"]


def conversation(room, contact_id, jid):
    return ok(call(room, "POST", f"/workspaces/{room.company}/crm/conversations", contact_id=contact_id, external_jid=jid))["id"]


def send(room, conv, content, direction="inbound"):
    return call(room, "POST", f"/crm/conversations/{conv}/messages", content=content, direction=direction)


def project(room):
    return ok(call(room, "POST", f"/workspaces/{room.company}/rooms", name="Proyek"))["id"]


def test_records_live_in_their_room_and_are_removed_with_it(make_room):
    mine, other = make_room(), make_room()
    room_id = project(mine)
    path = f"/workspaces/{mine.company}/records"
    item = ok(call(mine, "POST", f"{path}/canvas_item", parent_id=room_id, data={"title": "Papan", "kind": "board"}))
    block = ok(call(mine, "POST", f"{path}/board_block", parent_id=item["id"], data={"content": "Ide"}))
    changed = ok(call(mine, "PATCH", f"/records/{item['id']}", data={"title": "Baru", "kind": None}))
    assert changed["title"] == "Baru" and "kind" not in changed
    assert [r["id"] for r in ok(call(mine, "GET", f"{path}/canvas_item?parent_id={room_id}"))] == [item["id"]]

    call(other, "GET", "/workspaces")
    assert call(other, "PATCH", f"/records/{item['id']}", data={"title": "x"}).status_code == 403
    assert call(other, "DELETE", f"/records/{block['id']}").status_code == 403
    assert call(other, "POST", f"/workspaces/{other.company}/records/canvas_item", parent_id=room_id, data={}).status_code == 404
    assert call(mine, "POST", f"{path}/rahasia", data={}).status_code == 404
    assert call(mine, "POST", f"{path}/crm_template", data={"body": "x" * 400_001}).status_code == 422

    ok(call(mine, "DELETE", f"/rooms/{room_id}"))
    assert sql("select 1 from workspace_records where workspace_id = :w", w=mine.company) == []


def test_inbox_actions(room):
    conv = conversation(room, contact(room, "Sari", phone="081200000001"), "1@c")
    actions = f"/workspaces/{room.company}/crm/conversations/actions"
    for action, extra in [("mark_unread", {}), ("archive", {}), ("mute", {}), ("set_status", {"status": "closed"}),
                          ("assign", {"assigned_to": str(room.users["sales"])})]:
        ok(call(room, "POST", actions, ids=[conv], action=action, **extra))
    row = ok(call(room, "GET", f"/workspaces/{room.company}/crm/conversations"))[0]
    assert (row["unread_count"], row["archived"], row["muted"], row["status"]) == (1, True, True, "closed")
    assert row["assigned_to"] == str(room.users["sales"])
    assert call(room, "POST", actions, ids=[conv, "tidak-ada"], action="delete").status_code == 404
    assert call(room, "POST", actions, ids=[conv], action="assign", assigned_to="orang-lain").status_code == 404

    message = ok(send(room, conv, "Halo"))["id"]
    marked = ok(call(room, "PATCH", f"/crm/messages/{message}", toggle_star=True, toggle_reaction="👍"))
    assert marked["starred"] and len(marked["reactions"]) == 1
    assert ok(call(room, "GET", f"/workspaces/{room.company}/crm/starred-messages"))[0]["id"] == message
    assert ok(call(room, "PATCH", f"/crm/messages/{message}", toggle_reaction="👍"))["reactions"] == []
    ok(call(room, "POST", actions, ids=[conv], action="delete"))
    assert ok(call(room, "GET", f"/workspaces/{room.company}/crm/conversations")) == []


def test_forwarding_never_reaches_someone_who_refused(room):
    source = conversation(room, contact(room, "Sari"), "1@c")
    refused_id = contact(room, "Budi")
    refused = conversation(room, refused_id, "2@c")
    message = ok(send(room, source, "Halo"))["id"]
    sql("update crm_contacts set opted_out = true where id = :i", i=refused_id)
    assert call(room, "POST", f"/crm/messages/{message}/forward", conversation_id=refused).status_code == 409
    assert sql("select count(*) as n from crm_messages where conversation_id = :c", c=refused)[0].n == 0


def test_import_and_bulk_contact_changes(room):
    base = f"/workspaces/{room.company}/crm"
    rows = [{"name": "Sari", "phone": "0812-0000-0001", "tags": ["langganan"]}, {"name": "Sama", "phone": "+62 812 0000 0001"},
            {"name": "", "phone": "081200000002"}, {"name": "Tanpa kontak"}]
    assert ok(call(room, "POST", f"{base}/contacts/import", rows=rows)) == {"created": 1, "skipped": 3}
    saved = ok(call(room, "GET", f"{base}/contacts"))[0]
    for action, expected in [("add_tag", ["langganan", "baru"]), ("toggle_tag", ["langganan"]), ("toggle_tag", ["langganan", "baru"])]:
        ok(call(room, "POST", f"{base}/contacts/actions", ids=[saved["id"]], action=action, tag="baru"))
        assert ok(call(room, "GET", f"{base}/contacts"))[0]["tags"] == expected
    ok(call(room, "POST", f"{base}/tags", name="Lama", previous_name="baru", color="red"))
    assert ok(call(room, "GET", f"{base}/contacts"))[0]["tags"] == ["langganan", "Lama"]
    assert call(room, "POST", f"{base}/contacts/actions", ids=[saved["id"]], action="move_stage", stage_id="x").status_code == 404


def test_merging_contacts_keeps_chats_and_refusal(room):
    first, second = contact(room, "Sari", tags=["a"]), contact(room, "Sari B", email="sari@contoh.id", tags=["b"])
    conv = conversation(room, second, "2@c")
    sql("update crm_contacts set opted_out = true where id = :i", i=second)
    path = f"/workspaces/{room.company}/crm/contacts/merge"
    ok(call(room, "POST", path, primary_id=first, secondary_ids=[second]))
    row = sql("select * from crm_contacts where workspace_id = :w", w=room.company)
    assert [(r.id, r.email, r.opted_out) for r in row] == [(first, "sari@contoh.id", True)]
    assert sql("select contact_id from crm_conversations where id = :c", c=conv)[0].contact_id == first
    assert call(room, "POST", path, primary_id=first, secondary_ids=[first]).status_code == 422


def test_company_merge_and_linking(room):
    base = f"/workspaces/{room.company}/crm/companies"
    one, two = (ok(call(room, "POST", base, name=n))["id"] for n in ("Toko Satu", "Toko Dua"))
    person = contact(room, "Sari", company_name="Toko Dua")
    sql("update crm_contacts set company_id = :c, company = 'Toko Dua' where id = :i", c=two, i=person)
    ok(call(room, "POST", f"{base}/merge", primary_id=one, secondary_ids=[two]))
    assert sql("select company_id from crm_contacts where id = :i", i=person)[0].company_id == one
    sql("update crm_contacts set company_id = null where id = :i", i=person)
    assert ok(call(room, "POST", f"{base}/link-contacts"))["linked_count"] == 1


def post(room, **body):
    return ok(call(room, "POST", f"/workspaces/{room.company}/social/posts", title="Promo", **body))["id"]


def test_bulk_schedule_is_all_or_nothing_and_checks_the_brief(room):
    sql("update profil set isi = isi || cast(:i as jsonb) where id = :p", p=room.profile, i=json.dumps({"kata_terlarang": ["termurah"]}))
    good, bad = post(room, caption="Halo"), post(room, caption="Paling termurah")
    updates = [{"post_id": p, "scheduled_at": "2027-01-20T10:00:00+07:00", "status": "scheduled"} for p in (good, bad)]
    path = f"/workspaces/{room.company}/social/schedule"
    assert call(room, "POST", path, updates=updates).status_code == 409
    assert {r.status for r in sql("select status from social_posts where workspace_id = :w", w=room.company)} == {"draft"}
    done = ok(call(room, "POST", path, updates=updates[:1]))
    assert done["updated_count"] == 1 and done["previous_state"][0]["status"] == "draft"


def test_copies_start_as_drafts(room):
    source = post(room, caption="Halo", status="approved")
    assert ok(call(room, "POST", f"/social/posts/{source}/duplicate"))["status"] == "draft"
    assert ok(call(room, "POST", f"/social/posts/{source}/repeat", interval_days=30))["status"] == "draft"
    assert call(room, "POST", f"/social/posts/{source}/reopen").status_code == 409


def test_document_cannot_skip_approval(room):
    doc = ok(call(room, "POST", f"/workspaces/{room.company}/documents", kind="quotation", title="Penawaran",
                  customer_name="Sari", items=[{"description": "Serum", "quantity": 1, "unit_price": 1000}]))["id"]
    for status in ("sent", "accepted", "paid"):
        assert call(room, "PATCH", f"/documents/{doc}/status", status=status).status_code == 409
    assert ok(call(room, "PATCH", f"/documents/{doc}/status", status="rejected"))["status"] == "rejected"


def test_room_participants_and_threads(room):
    room_id = project(room)
    path = f"/rooms/{room_id}"
    sales = str(room.users["sales"])
    assert sales in ok(call(room, "POST", f"{path}/participants", kind="user", id=sales, present=True))["participantUserIds"]
    assert call(room, "POST", f"{path}/participants", kind="user", id="orang-lain", present=True).status_code == 404
    first = ok(call(room, "POST", f"{path}/threads/fresh"))["id"]
    assert ok(call(room, "POST", f"{path}/threads/fresh", force=True))["id"] == first
    assert ok(call(room, "PATCH", f"/threads/{first}", pinned=True))["pinned"] is True
    ok(call(room, "POST", f"/workspaces/{room.company}/threads/delete", ids=[first]))
    assert ok(call(room, "GET", f"{path}/threads")) == []
    assert call(room, "POST", f"{path}/reset").status_code == 409


def test_personal_memory_belongs_to_one_person(room):
    path = f"/workspaces/{room.company}/memories/personal"
    saved = ok(call(room, "POST", path, text="Suka ringkas", kind="preference"))
    memory = saved.get("id") or saved["memory"]["id"]
    assert call(room, "PATCH", f"/memories/personal/{memory}", role="sales", text="x").status_code == 404
    assert ok(call(room, "PATCH", f"/memories/personal/{memory}", text="Suka rinci"))["text"] == "Suka rinci"
    assert ok(call(room, "DELETE", path, role="sales"))["count"] == 0
    assert ok(call(room, "DELETE", path))["count"] == 1


def test_ai_help_hides_numbers_and_saves_nothing_as_sent(room, monkeypatch):
    seen = []
    monkeypatch.setattr(room_actions, "call_ai_json", lambda db, system, prompt, **kw: seen.append(prompt) or {"text": "Baik, Kak."})
    conv = conversation(room, contact(room, "Sari"), "1@c")
    assert call(room, "POST", f"/crm/conversations/{conv}/ai", kind="reply").status_code == 409
    ok(send(room, conv, "Hubungi 0812 3456 7890 ya"))
    assert ok(call(room, "POST", f"/crm/conversations/{conv}/ai", kind="reply")) == {"text": "Baik, Kak."}
    assert "3456" not in seen[0] and "Sari" not in seen[0]
    assert sql("select count(*) as n from crm_messages where conversation_id = :c", c=conv)[0].n == 1


@pytest.mark.parametrize("answer,status", [
    ({"title": "A", "caption": "B", "hashtags": ["c"], "slides": [{"headline": "D"}]}, 200), ({"caption": ""}, 502), (None, 503)])
def test_ai_draft_is_validated(room, monkeypatch, answer, status):
    monkeypatch.setattr(social_actions, "call_ai_json", lambda *a, **kw: answer)
    path = f"/workspaces/{room.company}/social/ai/draft"
    assert call(room, "POST", path, topic="Serum").status_code == status
    assert sql("select count(*) as n from social_posts where workspace_id = :w", w=room.company)[0].n == 0
