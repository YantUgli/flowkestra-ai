"""Bahasa jawaban GIA mengikuti pesan pengguna, bukan bahasa instruksi atau tombol aplikasi."""
import pytest

from app.domain.reply_language import is_english, keep_plan_language, language_rule, reply_language
from test_kontrol_layar import CLIENT, _plan_args, _setup_room, _snap, fake_ai  # noqa: F401


@pytest.mark.parametrize("text, language", [
    ("Tolong jadwalkan konten ini", "Indonesian"),
    ("schedule dong", "Indonesian"),
    ("tambah slide", "Indonesian"),
    ("halo", "Indonesian"),
    ("ok", "Indonesian"),
    ('Ganti headline jadi "Get the new look for you"', "Indonesian"),
    ("Please add a slide", "English"),
    ("What does the Schedule button do?", "English"),
])
def test_language_follows_the_user_message(text, language):
    assert reply_language(text) == language
    assert f"reads in {language}" in language_rule(language)


def test_ready_made_prompt_from_a_button_does_not_decide_the_language():
    assert reply_language("Help me improve this saved post", preset=True) == "Indonesian"


def test_button_names_in_quotes_do_not_make_a_sentence_english():
    assert not is_english('Klik "Add to the new slide"')
    assert not is_english("Tekan tombol **Open in the new tab**")
    assert is_english("I'll add a new slide to the post.")


def test_english_plan_texts_are_replaced():
    plan = {"summary": "Click Add Slide to add a new slide.", "steps": [{"thought": "I'll open this"}, {"thought": "Menambah slide baru"}]}
    keep_plan_language(plan, "Indonesian")
    assert plan == {"summary": "Menambah slide baru", "steps": [{}, {"thought": "Menambah slide baru"}]}
    english = {"summary": "Add a new slide", "steps": []}
    keep_plan_language(english, "English")
    assert english["summary"] == "Add a new slide"


@pytest.mark.parametrize("content, preset, rule, reply", [
    ("Tolong tambah slide", False, "Indonesian", "Menambah slide"),
    ("Please add a slide", False, "English", "I'll add a new slide to the post."),
    ("Please add a slide", True, "Indonesian", "Menambah slide"),
])
def test_reply_and_its_continuation_keep_the_language(room, fake_ai, content, preset, rule, reply):  # noqa: F811
    _ws, room_id, thread_id = _setup_room(room)
    owner = room.headers["owner"]
    calls = fake_ai({"content": "I'll add a new slide to the post.", "model_used": "fake", "tokens_used": 1, "tool_call": {
        "name": "propose_ui_actions",
        "arguments": _plan_args([{"action": "click", "targetId": "btn-open", "targetLabel": "x"}], summary="Menambah slide", mode="inspect")}})
    res = CLIENT.post(f"/api/v1/rooms/{room_id}/messages", headers=owner, json={
        "content": content, "presetPrompt": preset, "threadId": thread_id, "uiSnapshot": _snap(), "canAct": True,
        "screenId": "s", "chainId": "c"})
    message = res.json()["agent_message"]
    assert message["content"] == reply
    assert f"reads in {rule}" in calls[-1]["extra_context"]

    after = CLIENT.post(f"/api/v1/room-messages/{message['id']}/ui-plan/inspection", headers=owner,
                        json={"planId": message["uiActionPlan"]["id"], "uiSnapshot": _snap()})
    assert after.status_code == 200, after.text
    assert f"reads in {rule}" in calls[-1]["extra_context"]
