"""Wizard perekrutan agen AI dua langkah di dalam chat GIA."""
import textwrap

import pytest

from app.api.routers import agent_wizard
from tests.test_bantuan_ai import prompt_of  # noqa: F401
from tests.test_simpan_utuh import CLIENT, call  # noqa: F401

DRAFT = {
    "name": "Lead Desk",
    "role_title": "Sales Intake Specialist",
    "description": "Greets inbound leads and qualifies serious buyers.",
    "instructions": "Work during business hours. Greet, ask key questions, and escalate serious buyers.",
    "outcome": "Qualified leads handed to sales",
    "can_do_alone": ["Greet new leads", "Answer FAQ from docs"],
    "escalate_when": ["Buyer asks for a discount"],
    "skills": [
        {"name": "Lead triage", "description": "Sort buyer intent", "instructions": "Ask budget and timeline."},
        {"name": "Missing desc", "description": ""},
    ],
    "guardrails": [
        {"name": "No promises", "rule": "Never promise delivery dates."},
    ],
    "starter_prompts": ["Qualify this new lead"],
    "tags": ["sales", "inbound"],
}


def _messages(call, thread_id: str) -> list[dict]:
    return call("GET", f"/rooms/app_{{ws}}_agents/messages?thread_id={thread_id}")


@pytest.fixture
def ai_draft(monkeypatch):
    calls = []

    def set_reply(reply):
        def fake(db, system, task, **kw):
            calls.append({"system": system, "task": task, **kw})
            return reply(calls) if callable(reply) else reply

        monkeypatch.setattr(agent_wizard, "call_ai_json", fake)
        return calls

    return set_reply


def test_start_creates_gia_message_with_card(call):
    started = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    msgs = _messages(call, started["thread_id"])
    assert len(msgs) == 1
    msg = msgs[0]
    assert msg["senderType"] == "agent"
    assert msg["senderName"] == "GIA"
    assert msg["content"] == "Let's hire a new AI teammate. Tell me what they should do and when."
    assert msg["agentCreationCard"] == {
        "wizardId": started["wizard_id"],
        "step": "what_when",
        "stepIndex": 0,
        "totalSteps": 2,
        "exampleValue": (
            "Reply to new leads during business hours, answer common questions from our company documents, "
            "and pass serious buyers to the sales team."
        ),
    }


def test_clean_hire_prompt_variants():
    quick = (
        'I\'d like to hire a new AI teammate to handle: "answer "VIP" buyers fast". '
        "Please draft the role, pick the best Company Vault docs and channels, "
        "and save them as Paused so I can review and test first."
    )
    assert agent_wizard.clean_hire_prompt(quick) == 'answer "VIP" buyers fast'

    custom = (
        'I\'d like to hire a new AI specialist to handle: "follow up quotes. Please tag hot leads". '
        "Please tailor the role to my business, check which Company Vault docs and channels fit, "
        "and save them as Paused so I can review and test first."
    )
    assert agent_wizard.clean_hire_prompt(custom) == "follow up quotes. Please tag hot leads"

    template = (
        "I'd like to hire a Lead Qualifier (Sales Specialist). "
        "Job summary: Respond to leads fast. "
        "Target outcome: Qualified pipeline. "
        "Suggested skills: Discovery, Triage. "
        "Please tailor this role to my business, check which Company Vault docs and channels fit, "
        "and save them as Paused so I can review and test first."
    )
    assert agent_wizard.clean_hire_prompt(template) == (
        "I'd like to hire a Lead Qualifier (Sales Specialist). "
        "Job summary: Respond to leads fast. "
        "Target outcome: Qualified pipeline. "
        "Suggested skills: Discovery, Triage."
    )

    assert agent_wizard.clean_hire_prompt("  Reply   to leads\nquickly  ") == "Reply to leads quickly"
    assert agent_wizard.clean_hire_prompt("   ") == ""


def test_start_reuse_and_new_thread_rules(call, ai_draft):
    ai_draft(DRAFT)
    first = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    second = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    assert second == first

    call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{first['wizard_id']}/step",
        {"action": "next", "what_when": "Handle inbound leads"},
    )
    reset = call(
        "POST",
        "/workspaces/{ws}/agent-wizard/start",
        {"initial_prompt": 'I\'d like to hire a new AI teammate to handle: "Answer FAQs". Please draft the role.'},
    )
    assert reset == first
    card = _messages(call, first["thread_id"])[0]["agentCreationCard"]
    assert card["step"] == "what_when"
    assert card["draftWhatWhen"] == "Answer FAQs"
    assert "draftExtraRules" not in card

    # Tambahan pesan di thread membuat start berikutnya membuka thread baru.
    call("POST", f"/rooms/app_{{ws}}_agents/messages", {"threadId": first["thread_id"], "content": "Hi"})
    third = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    assert third["thread_id"] != first["thread_id"]

    # Wizard yang sudah selesai tidak dipakai ulang.
    call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{third['wizard_id']}/complete",
        {"what_when": "Handle support tickets"},
    )
    fourth = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    assert fourth["thread_id"] != third["thread_id"]


def test_step_navigation_preserves_drafts_and_empty_extra_rule(call):
    started = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    wid = started["wizard_id"]

    call("POST", f"/workspaces/{{ws}}/agent-wizard/{wid}/step", {"action": "next", "what_when": "x"}, status=(422,))

    step1 = call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{wid}/step",
        {"action": "next", "what_when": "Reply to leads", "extra_rules": "Ask before discounts"},
    )["card"]
    assert step1["step"] == "extra_rules"
    assert step1["stepIndex"] == 1
    assert step1["draftWhatWhen"] == "Reply to leads"
    assert step1["draftExtraRules"] == "Ask before discounts"

    back_cleared = call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{wid}/step",
        {"action": "back"},
    )["card"]
    assert back_cleared["step"] == "what_when"
    assert back_cleared["stepIndex"] == 0
    assert back_cleared["draftWhatWhen"] == "Reply to leads"
    assert back_cleared["draftExtraRules"] == ""

    step2 = call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{wid}/step",
        {"action": "next", "what_when": "Reply to leads"},
    )["card"]
    assert step2["step"] == "extra_rules"
    assert step2["draftExtraRules"] == ""


def test_complete_saves_paused_agent_and_is_idempotent(call, ai_draft):
    calls = ai_draft(DRAFT)
    started = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    wid = started["wizard_id"]
    long_line = "ruleword " * 70
    extra = f"Never offer discounts without approval.\n\n{long_line.strip()}"

    done = call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{wid}/complete",
        {"what_when": "Handle inbound leads", "extra_rules": extra},
    )
    assert len(calls) == 1
    assert "Handle inbound leads" in calls[0]["task"]

    agent = call("GET", f"/agents/{done['agent_id']}")
    assert agent["enabled"] is False
    assert agent["isGia"] is False
    assert agent["color"] == "blue"
    assert agent["model"] == "lite"
    assert agent["name"] == DRAFT["name"]
    assert agent["role"] == DRAFT["role_title"]
    assert agent["roleTitle"] == DRAFT["role_title"]
    assert agent["description"] == DRAFT["description"]
    assert agent["instructions"] == DRAFT["instructions"]
    assert agent["config"]["outcome"] == DRAFT["outcome"]
    assert agent["canDoAlone"] == DRAFT["can_do_alone"]
    assert agent["escalateWhen"] == DRAFT["escalate_when"]
    assert len(agent["skills"]) == 1
    assert agent["skills"][0]["enabled"] is True
    assert agent["skills"][0]["id"]
    assert agent["starterPrompts"] == DRAFT["starter_prompts"]
    assert agent["tags"] == DRAFT["tags"]

    expected_chunks = textwrap.wrap(long_line.strip(), 500)
    guardrails = agent["guardrails"]
    assert guardrails[0]["name"] == "Your rule"
    assert guardrails[0]["rule"] == "Never offer discounts without approval."
    assert [g["rule"] for g in guardrails[1 : 1 + len(expected_chunks)]] == expected_chunks
    assert guardrails[-1]["name"] == "No promises"
    assert guardrails[-1]["rule"] == "Never promise delivery dates."

    msg = _messages(call, started["thread_id"])[0]
    assert msg["content"] == (
        "**Lead Desk** (Sales Intake Specialist) is ready and saved as Paused. "
        "Review the role and test it, then switch it on. "
        "It can read company documents that are open to everyone. "
        "No channel or schedule is connected yet."
    )
    card = msg["agentCreationCard"]
    assert card["step"] == "completed"
    assert card["stepIndex"] == 1
    assert card["exampleValue"] == ""
    assert card["createdAgentId"] == done["agent_id"]
    assert card["createdAgentName"] == done["agent_name"]
    assert isinstance(card["completedAt"], int)

    again = call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{wid}/complete",
        {"what_when": "Handle inbound leads"},
    )
    assert again == done
    assert len(calls) == 1
    call("POST", f"/workspaces/{{ws}}/agent-wizard/{wid}/step", {"action": "back"}, status=(409,))


def test_overlapping_completions_create_one_agent(call, ai_draft):
    started = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    wid = started["wizard_id"]
    nested = []

    def overlapping(seen):
        if len(seen) == 1:
            nested.append(
                call(
                    "POST",
                    f"/workspaces/{{ws}}/agent-wizard/{wid}/complete",
                    {"what_when": "Qualify inbound buyers"},
                )
            )
        return DRAFT

    ai_draft(overlapping)
    first = call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{wid}/complete",
        {"what_when": "Qualify inbound buyers"},
    )
    assert len(nested) == 1
    assert first == nested[0]
    hired = [a for a in call("GET", "/workspaces/{ws}/agents") if not a["isGia"]]
    assert len(hired) == 1


def test_ai_unavailable_or_incomplete_leaves_wizard_open(call, ai_draft):
    started = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    wid = started["wizard_id"]
    call("POST", f"/workspaces/{{ws}}/agent-wizard/{wid}/step", {"action": "next", "what_when": "Handle leads"})

    ai_draft(None)
    call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{wid}/complete",
        {"what_when": "Handle leads"},
        status=(503,),
    )
    assert _messages(call, started["thread_id"])[0]["agentCreationCard"]["step"] == "extra_rules"
    assert [a for a in call("GET", "/workspaces/{ws}/agents") if not a["isGia"]] == []

    ai_draft({**DRAFT, "instructions": ""})
    call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{wid}/complete",
        {"what_when": "Handle leads"},
        status=(502,),
    )
    assert _messages(call, started["thread_id"])[0]["agentCreationCard"]["step"] == "extra_rules"
    assert [a for a in call("GET", "/workspaces/{ws}/agents") if not a["isGia"]] == []


def test_wrong_types_in_draft_are_dropped(call, ai_draft):
    ai_draft({
        "name": "Support Desk",
        "role_title": "Support Specialist",
        "description": "Answers common questions.",
        "instructions": "Answer using company docs and escalate refunds.",
        "outcome": 123,
        "can_do_alone": "not-a-list",
        "escalate_when": [123, None, "Refund request"],
        "skills": [
            "bad-item",
            {"name": "Only name"},
            {"name": "FAQ", "description": "Answers FAQs", "instructions": 999},
        ],
        "guardrails": ["bad", {"name": "Safety", "rule": 42}, {"name": "Tone", "rule": "Stay polite"}],
        "starter_prompts": [12, "Help a buyer"],
        "tags": {"bad": True},
    })
    started = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    done = call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{started['wizard_id']}/complete",
        {"what_when": "Handle customer support"},
    )
    agent = call("GET", f"/agents/{done['agent_id']}")
    assert agent["config"] == {"outcome": ""}
    assert agent["canDoAlone"] == []
    assert agent["escalateWhen"] == ["Refund request"]
    assert len(agent["skills"]) == 1
    assert agent["skills"][0]["instructions"] == ""
    assert [g["rule"] for g in agent["guardrails"]] == ["Stay polite"]
    assert agent["starterPrompts"] == ["Help a buyer"]
    assert agent["tags"] == []


def test_viewer_forbidden_and_other_workspace_not_found(call, make_room):
    started = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    ws = str(call.room.company)
    wid = started["wizard_id"]

    viewer_id = str(call.room.users["kreatif"])
    call("PATCH", f"/workspaces/{{ws}}/members/{viewer_id}/role", {"role": "viewer"})
    viewer_hdr = call.room.headers["kreatif"]
    assert CLIENT.post(f"/api/v1/workspaces/{ws}/agent-wizard/start", headers=viewer_hdr, json={}).status_code == 403
    assert CLIENT.post(
        f"/api/v1/workspaces/{ws}/agent-wizard/{wid}/step",
        headers=viewer_hdr,
        json={"action": "next", "what_when": "Handle leads"},
    ).status_code == 403
    assert CLIENT.post(
        f"/api/v1/workspaces/{ws}/agent-wizard/{wid}/complete",
        headers=viewer_hdr,
        json={"what_when": "Handle leads"},
    ).status_code == 403

    other = make_room()
    CLIENT.get(f"/api/v1/workspaces/{other.company}", headers=other.headers["owner"])
    other_hdr = other.headers["owner"]
    assert CLIENT.post(
        f"/api/v1/workspaces/{other.company}/agent-wizard/{wid}/step",
        headers=other_hdr,
        json={"action": "next", "what_when": "Handle leads"},
    ).status_code == 404
    assert CLIENT.post(
        f"/api/v1/workspaces/{other.company}/agent-wizard/{wid}/complete",
        headers=other_hdr,
        json={"what_when": "Handle leads"},
    ).status_code == 404


def test_agent_prompt_prints_enabled_guardrails_only(call, ai_draft, prompt_of):  # noqa: F811
    ai_draft(DRAFT)
    started = call("POST", "/workspaces/{ws}/agent-wizard/start", {})
    done = call(
        "POST",
        f"/workspaces/{{ws}}/agent-wizard/{started['wizard_id']}/complete",
        {"what_when": "Handle inbound leads", "extra_rules": "Ask before offering a discount."},
    )
    agent_id = done["agent_id"]
    call(
        "PATCH",
        f"/agents/{agent_id}",
        {
            "guardrails": [
                {"id": "1", "name": "Your rule", "rule": "Ask before offering a discount.", "enabled": True},
                {"id": "2", "name": "Disabled rule", "rule": "Secret switched off rule.", "enabled": False},
                {"id": "3", "name": "Fallback title", "rule": "", "enabled": True},
                "Plain string rule.",
            ]
        },
    )
    prompt = prompt_of(agent_id, "Can I get a discount?")
    assert "Ask before offering a discount." in prompt
    assert "Fallback title" in prompt
    assert "Plain string rule." in prompt
    assert "Secret switched off rule." not in prompt
    assert "'enabled':" not in prompt


@pytest.mark.parametrize("count", [15, 40])
def test_every_rule_the_user_typed_reaches_the_agent(call, ai_draft, prompt_of, count):  # noqa: F811
    ai_draft(DRAFT)
    wid = call("POST", "/workspaces/{ws}/agent-wizard/start", {})["wizard_id"]
    rules = [f"Rule number {n}." for n in range(1, count + 1)]
    done = call("POST", f"/workspaces/{{ws}}/agent-wizard/{wid}/complete",
                {"what_when": "Handle inbound leads", "extra_rules": "\n".join(rules)})
    assert len(call("GET", f"/agents/{done['agent_id']}")["guardrails"]) <= 20
    prompt = prompt_of(done["agent_id"], "Halo")
    assert [rule for rule in rules if rule not in prompt] == []


def test_many_long_rules_never_leave_an_empty_one():
    rules = agent_wizard._user_guardrails("\n".join(["x" * 500, *["Short rule."] * 30]))
    assert [rule["rule"] for rule in rules if not rule["rule"] or len(rule["rule"]) > 500] == []
    assert sum(rule["rule"].count("Short rule.") for rule in rules) == 30
