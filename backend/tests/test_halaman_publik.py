"""Halaman yang dibuka pengunjung: isinya cukup untuk ditampilkan, dan tidak membocorkan yang internal."""
from datetime import datetime, timedelta, timezone

from tests.test_simpan_utuh import CLIENT, call, same  # noqa: F401

FULL_WEEK = {"working_days": [0, 1, 2, 3, 4, 5, 6], "start_time": "09:00", "end_time": "12:00", "duration_minutes": 30}


def day(offset):
    return (datetime.now(timezone(timedelta(hours=7))) + timedelta(days=offset)).strftime("%Y-%m-%d")


def booking_page(call, **more):
    return call("POST", "/workspaces/{ws}/crm/booking-pages",
                {"name": "Konsultasi", "slug": f"konsul-{call.room.company}", **FULL_WEEK, **more})


def book(slug, start, **more):
    return CLIENT.post(f"/api/v1/public/booking/{slug}/book", json={"customer_name": "Sari", "start_at": start, **more})


def test_booking_page_is_open_and_takes_one_visitor_per_time(call):
    page = booking_page(call, whatsapp_number="081211112222", accent_color="#112233")
    shown = call("GET", f"/public/booking/{page['slug']}?date={day(3)}")
    same(shown["page"], {"status": "active", "accent_color": "#112233", "page_type": "appointment", "linked_programs": []})
    assert shown["page"]["workspace_name"]
    start = shown["slots"][0]["start_at"]
    saved = book(page["slug"], start)
    assert saved.status_code == 201 and set(saved.json()) == {"contact_id", "start_at", "end_at", "location_label", "wa_url"}
    assert book(page["slug"], start).status_code == 409
    again = call("GET", f"/public/booking/{page['slug']}?date={day(3)}")["slots"]
    assert [slot["available"] for slot in again[:2]] == [False, True]


def test_booking_outside_the_offered_times_is_refused(call):
    page = booking_page(call)
    slots = {n: call("GET", f"/public/booking/{page['slug']}?date={day(n)}")["slots"] for n in (-3, 4)}
    assert not any(slot["available"] for slot in slots[-3])
    odd = (datetime.fromisoformat(slots[4][0]["start_at"]) + timedelta(minutes=7)).isoformat()
    for start in (slots[-3][0]["start_at"], odd, "bukan waktu", "2030-01-07T09:00:00"):
        assert book(page["slug"], start).status_code == 409, start
    call("POST", "/workspaces/{ws}/crm/blocked-dates/toggle", {"date": day(4)})
    assert book(page["slug"], slots[4][0]["start_at"]).status_code == 409
    assert call("GET", "/workspaces/{ws}/crm/bookings") == []


def test_program_page_lists_sessions_until_full(call):
    slot = call("POST", "/workspaces/{ws}/crm/calendar-slots", {
        "kind": "class_program", "title": "Kelas", "recurrence": "single", "date": day(5), "start_time": "09:00",
        "end_time": "10:00", "capacity": 1, "host_name": "Ani"})["id"]
    page = booking_page(call, page_type="program", linked_slot_ids=[slot], working_days=[])
    program, = call("GET", f"/public/booking/{page['slug']}")["page"]["linked_programs"]
    same(program, {"slot_id": slot, "title": "Kelas", "host_name": "Ani", "capacity": 1})
    session, = program["sessions"]
    same(session, {"date": day(5), "time_label": "09:00 - 10:00", "spots_left": 1})
    assert book(page["slug"], session["start_at"], calendar_slot_id=slot).status_code == 201
    assert book(page["slug"], session["start_at"], calendar_slot_id=slot).status_code == 409
    assert call("GET", f"/public/booking/{page['slug']}")["page"]["linked_programs"][0]["sessions"][0]["spots_left"] == 0


def test_form_is_open_and_hides_server_keys(call):
    slug = call("POST", "/workspaces/{ws}/crm/forms", {
        "name": "Daftar", "slug": f"daftar-{call.room.company}", "fields": [{"id": "n", "label": "Nama", "mapTo": "name"}],
        "embed_mode": "form_only", "tracking": {"enabled": True, "metaPixelId": "1", "capiAccessToken": "rahasia"}})["slug"]
    shown = call("GET", f"/public/forms/{slug}")
    same(shown, {"status": "active", "embed_mode": "form_only", "tracking": {"enabled": True, "metaPixelId": "1"}})
    call("POST", f"/public/forms/{slug}/submit", {"values": {"n": "Sari"}})
    session, = call("GET", f"/crm/forms/{call('GET', '/workspaces/{ws}/crm/forms')[0]['id']}/sessions")
    same(session["consent_audit"], {"serviceAccepted": False, "marketingAccepted": False, "crossBorderAccepted": False})


def test_rotator_shows_the_team_without_numbers_and_honours_the_choice(call):
    people = [{"id": "a", "name": "Ani", "phone": "081211112222"}, {"id": "b", "name": "Budi", "phone": "081233334444"},
              {"id": "c", "name": "Cici", "phone": "081255556666", "active": False}]
    slug = call("POST", "/workspaces/{ws}/crm/rotators", {
        "name": "WA", "slug": f"wa-{call.room.company}", "mode": "round_robin", "operators": people})["slug"]
    shown = CLIENT.get(f"/api/v1/public/rotator/{slug}")
    assert shown.json()["status"] == "active" and [op["id"] for op in shown.json()["operators"]] == ["a", "b"]
    assert "8121111" not in shown.text
    path = f"/public/rotator/{slug}/click"
    assert call("POST", path, {"operator_id": "b"})["operator_name"] == "Budi"
    assert call("POST", path, {"operator_id": "c"})["operator_name"] == "Ani"
    assert call("POST", path, {})["operator_name"] == "Budi"


def test_chatbot_page_is_open(call):
    slug = call("POST", "/workspaces/{ws}/crm/chatbots", {
        "name": "Bot", "slug": f"bot-{call.room.company}", "welcome_message": "Halo", "proactive_delay_seconds": 9})["slug"]
    same(call("GET", f"/public/chatbot/{slug}"), {"status": "active", "proactive_delay_seconds": 9, "agent_name": "Bot"})
