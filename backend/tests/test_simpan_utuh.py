"""Isian yang dikirim layar harus kembali utuh, dan isian yang tidak dikirim tidak boleh berubah."""
import pytest
from fastapi.testclient import TestClient

from app.main import app

CLIENT = TestClient(app, raise_server_exceptions=False)


@pytest.fixture
def call(make_room):
    room = make_room()

    def send(method, path, body=None, status=(200, 201)):
        path = path.replace("{ws}", str(room.company))
        answer = CLIENT.request(method, f"/api/v1{path}", headers=room.headers["owner"], json=body)
        assert answer.status_code in status, f"{method} {path}: {answer.text}"
        return answer.json()

    send("GET", "/workspaces/{ws}")
    send.room = room
    return send


def same(row, sent):
    assert {name: row[name] for name in sent} == sent


def test_social_post(call):
    sent = {"caption": "Halo", "slides": [{"id": "s1", "elements": [{"text": "Isi", "x": 4}]}], "first_comment": "Komentar",
            "aspect_ratio": "9:16"}
    post = call("POST", "/workspaces/{ws}/social/posts", {"title": "Satu", "status": "draft", **sent})
    same(post, sent)
    call("PATCH", f"/social/posts/{post['id']}", {"caption": ""})
    row = call("GET", "/workspaces/{ws}/social/posts")[0]
    same(row, {**sent, "caption": ""})


def test_wrong_type_is_refused(call):
    call("POST", "/workspaces/{ws}/social/posts", {"title": "Satu", "slides": "bukan daftar"}, status=(422,))
    assert call("GET", "/workspaces/{ws}/social/posts") == []


def test_brand_kit_logo_change_keeps_the_rest(call):
    full = {"company_name": "Toko", "address": "Jalan Contoh 1", "tax_id": "00.000", "bank_details": "Bank Contoh 123"}
    call("PUT", "/workspaces/{ws}/brand-kit", full)
    ticket = call("POST", "/workspaces/{ws}/files/ticket")["ticket"]
    logo = CLIENT.post(f"/api/v1/files/upload/{ticket}", content=b"\x89PNG\r\n\x1a\n0",
                       headers={"Content-Type": "image/png"}).json()["storageId"]
    call("PATCH", "/workspaces/{ws}/brand-kit", {"logo_light_storage_id": logo})
    same(call("GET", "/workspaces/{ws}/brand-kit"), {**full, "logo_light_storage_id": logo})
    call("PATCH", "/workspaces/{ws}/brand-kit", {"logo_light_storage_id": "tidak-ada"}, status=(422,))


def test_document_template_edit_updates_the_same_row(call):
    body = {"name": "Penawaran", "kind": "quotation", "design_html": "<p>Satu</p>", "design_css": "p{color:red}"}
    first = call("POST", "/workspaces/{ws}/doc-templates", body)
    call("PUT", f"/doc-templates/{first['id']}", {**body, "name": "Penawaran baru"})
    rows = [r for r in call("GET", "/workspaces/{ws}/doc-templates") if r["id"] == first["id"]]
    assert [r["name"] for r in rows] == ["Penawaran baru"]


def test_strategy_card_and_schedule(call):
    groups = [{"id": "g", "title": "G", "cards": [{"cardId": "a", "title": "A", "content": ""},
                                                     {"cardId": "b", "title": "B", "content": "tetap"}]}]
    made = call("POST", "/workspaces/{ws}/strategy-sessions", {"title": "Rencana"})
    call("PATCH", f"/strategy-sessions/{made['id']}", {"groups": groups})
    row = call("PATCH", f"/strategy-sessions/{made['id']}", {"card": {"card_id": "a", "content": "isi"}, "schedule": "weekly"})
    assert [c["content"] for c in row["groups"][0]["cards"]] == ["isi", "tetap"]
    assert row["schedule"] == "weekly"
    call("PATCH", f"/strategy-sessions/{made['id']}", {"card": {"card_id": "z", "content": "isi"}}, status=(404,))


def test_checklist_document_title(call):
    sent = {"item_id": "brand", "status": "in_progress", "doc_title": "Panduan merek"}
    call("PUT", "/workspaces/{ws}/checklist", sent)
    same(call("GET", "/workspaces/{ws}/checklist")[0], sent)


def test_room_details(call):
    made = call("POST", "/workspaces/{ws}/rooms", {"name": "Proyek", "agenda": "Bahas harga", "clientName": "Klien"})
    call("PATCH", f"/rooms/{made['id']}", {"department": "sales", "stage": "aktif", "groundingPrompt": "Singkat saja"})
    row = next(r for r in call("GET", "/workspaces/{ws}/rooms") if r["id"] == made["id"])
    same(row, {"agenda": "Bahas harga", "clientName": "Klien", "department": "sales", "stage": "aktif",
               "groundingPrompt": "Singkat saja"})


def test_modules_are_saved_together(call):
    before = call("GET", "/workspaces/{ws}/settings")["enabled_modules"]
    name = next(key for key, on in before.items() if on)
    after = call("PUT", "/workspaces/{ws}/modules", {"enabled_modules": {name: False}})["enabled_modules"]
    assert after[name] is False
    assert {k: v for k, v in after.items() if k != name} == {k: v for k, v in before.items() if k != name}


def test_funnel_cards(call):
    camp = call("POST", "/workspaces/{ws}/campaigns", {"name": "Promo", "funnel_blueprint": "ig_wa_bridge"})["id"]
    card = call("POST", f"/campaigns/{camp}/funnel-cards", {"stage_id": "capture", "title": "Halaman", "asset_kind": "landing_page"})["card_id"]
    call("PATCH", f"/campaigns/{camp}/funnel-card", {"card_id": card, "goal": "Daftar", "draft_brief": "Isi", "linked_asset_id": "a"})
    after = call("PATCH", f"/campaigns/{camp}/funnel-card", {"card_id": card, "unlink_asset": True, "status": "brief_sent"})
    row = next(c for s in after["funnel_steps"] for c in s["cards"] if c["id"] == card)
    same(row, {"goal": "Daftar", "draftBrief": "Isi", "status": "brief_sent"})
    assert row["briefSentAt"] and "linkedAssetId" not in row
    call("DELETE", f"/campaigns/{camp}/funnel-cards/{card}")
    camps = call("GET", "/workspaces/{ws}/campaigns")
    assert card not in {c["id"] for s in camps[0]["funnel_steps"] for c in s["cards"]}


def test_lead_form_keeps_routing_and_clears_on_null(call):
    sent = {"assignee_mode": "rotator", "rotation_mode": "random", "embed_mode": "form_only", "embed_auto_resize": False,
            "tracking": {"ga": "G-1"}}
    made = call("POST", "/workspaces/{ws}/crm/forms", {
        "name": "Daftar", "slug": f"daftar-{call.room.company}", "description": "Isi", "fields": [{"id": "n", "label": "Nama"}],
        "operators": [{"name": "Ani", "phone": "081211112222", "weight": 3}], **sent})
    same(made, sent)
    assert made["operators"][0]["weight"] == 3
    same(call("PATCH", f"/crm/forms/{made['id']}", {"description": None}), {**sent, "description": None})


def test_support_note_attachments_move_to_the_archive(call, make_room):
    ticket = call("POST", "/workspaces/{ws}/files/ticket")["ticket"]
    shot = CLIENT.post(f"/api/v1/files/upload/{ticket}", content=b"\x89PNG\r\n\x1a\n0",
                       headers={"Content-Type": "image/png"}).json()["storageId"]
    call("POST", "/support/feedback/attachments", {"storage_id": shot, "name": "layar.png"})
    stranger = make_room()
    CLIENT.get(f"/api/v1/workspaces/{stranger.company}", headers=stranger.headers["owner"])
    refused = CLIENT.post("/api/v1/support/feedback/attachments", headers=stranger.headers["owner"],
                          json={"storage_id": shot, "name": "x"})
    assert refused.status_code == 404
    call("POST", "/support/feedback/archive", {"content": "## Masalah\nisi"})
    notes = call("GET", "/support/feedback")
    assert notes["doc"]["attachments"] == []
    assert notes["archives"][0]["attachments"][0]["storage_id"] == shot


def test_foundation_status_change_keeps_the_text(call):
    call("PUT", "/workspaces/{ws}/foundations", {"card_key": "gw_company_profile", "content": "Toko serum"})
    row = call("PUT", "/workspaces/{ws}/foundations", {"card_key": "gw_company_profile", "status": "synced"})
    same(row, {"content": "Toko serum", "status": "synced", "stage_id": "gw_discovery"})
