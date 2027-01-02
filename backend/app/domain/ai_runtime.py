"""Live server-side AI runtime supporting Google Gemini & OpenAI with dynamic model selection."""
import json
import re
import time
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agen.model import ModelError, call_model, configured_providers
from app.db.models import CompanyRule, Workspace
from app.db.models_fase2 import CompanyBrandKit
from app.db.models_fase4_5 import Agent, SaasPlatformSettings
from app.domain.agent_knowledge import knowledge_context
from app.domain.ai_quota import record_ai_call
from app.domain.brief_guard import describe_rules
from app.domain.secret_vault import get_decrypted_secret

DEFAULT_FAST_MODEL = "gemini-3.1-flash-lite"
DEFAULT_REASONING_MODEL = "gemini-3.5-flash-lite"

CURATED_AI_MODELS: list[dict[str, Any]] = [
    {"id": "gemini-3.1-flash-lite", "provider": "Gemini", "label": "Gemini 3.1 Flash-Lite", "tier": "fast", "speedHint": "Fastest response (~0.4s)", "bestFor": "Everyday chat, support replies & workflows", "estCostLabel": "Lowest cost"},
    {"id": "gemini-3.5-flash-lite", "provider": "Gemini", "label": "Gemini 3.5 Flash-Lite", "tier": "fast", "speedHint": "Very fast (~0.7s)", "bestFor": "Balanced chat, copywriting & planning", "estCostLabel": "Lowest cost"},
    {"id": "gemini-flash-lite-latest", "provider": "Gemini", "label": "Gemini Flash-Lite Latest", "tier": "fast", "speedHint": "Always latest lite", "bestFor": "Auto-updated fastest Gemini", "estCostLabel": "Lowest cost"},
    {"id": "gemini-3-flash-preview", "provider": "Gemini", "label": "Gemini 3 Flash Preview", "tier": "fast", "speedHint": "Fast preview (~1.7s)", "bestFor": "Campaign ideation & CRM follow-ups", "estCostLabel": "Low cost"},
    {"id": "gemini-3.5-flash", "provider": "Gemini", "label": "Gemini 3.5 Flash", "tier": "fast", "speedHint": "Fast balanced", "bestFor": "Balanced chat, copywriting & planning", "estCostLabel": "Low cost"},
    {"id": "gemini-3.8-flash", "provider": "Gemini", "label": "Gemini 3.8 Flash", "tier": "reasoning", "speedHint": "Balanced / smart", "bestFor": "Strategy, analysis & deep content drafts", "estCostLabel": "Moderate cost"},
    {"id": "gemini-4-hydrogen", "provider": "Gemini", "label": "Gemini 4 Hydrogen", "tier": "reasoning", "speedHint": "Deep reasoning", "bestFor": "Complex business strategy & audits", "estCostLabel": "Moderate-high cost"},
    {"id": "gemma-4-26b-a4b-it", "provider": "Gemini", "label": "Gemma 4 26B IT", "tier": "fast", "speedHint": "Fast open model", "bestFor": "General drafting & quick chat", "estCostLabel": "Low cost"},
    {"id": "gpt-4o-mini", "provider": "OpenAI", "label": "GPT-4o Mini", "tier": "fast", "speedHint": "Fastest OpenAI", "bestFor": "Everyday chat & quick drafting", "estCostLabel": "Low cost"},
    {"id": "gpt-4o", "provider": "OpenAI", "label": "GPT-4o", "tier": "reasoning", "speedHint": "Smart & versatile", "bestFor": "Strategy, copy & analysis", "estCostLabel": "Moderate-high cost"},
    {"id": "gpt-4.1-mini", "provider": "OpenAI", "label": "GPT-4.1 Mini", "tier": "fast", "speedHint": "Fast OpenAI", "bestFor": "Structured tasks & instructions", "estCostLabel": "Low cost"},
    {"id": "gpt-4.1", "provider": "OpenAI", "label": "GPT-4.1", "tier": "reasoning", "speedHint": "Strong instruction following", "bestFor": "Complex workflows & long context", "estCostLabel": "Moderate-high cost"},
    {"id": "o4-mini", "provider": "OpenAI", "label": "o4-mini", "tier": "reasoning", "speedHint": "Deliberate reasoning", "bestFor": "Deep logical planning", "estCostLabel": "Moderate cost"},
]

_GEMINI_FALLBACK_CHAIN: tuple[str, ...] = (
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3-flash-preview",
    "gemma-4-26b-a4b-it",
)

_GEMINI_MODELS_CACHE: dict[str, Any] = {"ts": 0.0, "models": []}
_EXCLUDED_SUBSTRS = (
    "-tts",
    "-image",
    "lyria",
    "transcribe",
    "robotics",
    "nano-banana",
    "computer-use",
    "antigravity-",
    "deep-research",
    "omni-",
    "helium",
    "gemini-2.5-",
    "gemini-4-argon",
    "-customtools",
    "gemini-pro-latest",
    "gemini-3.1-pro",
    "gemini-4-neon",
    "gemini-4-carbon",
    "gemma-4-31b",
    "gemini-flash-latest",
)


def _is_excluded_model(mid: str) -> bool:
    low = (mid or "").lower()
    return any(bad in low for bad in _EXCLUDED_SUBSTRS)


def _get_platform_ai_defaults(db: Session) -> tuple[str, str]:
    row = db.get(SaasPlatformSettings, "default")
    data = row.settings_json if row and isinstance(row.settings_json, dict) else {}
    fast = str(data.get("defaultFastModel") or DEFAULT_FAST_MODEL).strip() or DEFAULT_FAST_MODEL
    reasoning = str(data.get("defaultReasoningModel") or DEFAULT_REASONING_MODEL).strip() or DEFAULT_REASONING_MODEL
    if _is_excluded_model(fast):
        fast = DEFAULT_FAST_MODEL
    if _is_excluded_model(reasoning):
        reasoning = DEFAULT_REASONING_MODEL
    return fast, reasoning


def _discover_live_gemini_models(api_key: str) -> list[str]:
    now = time.time()
    if _GEMINI_MODELS_CACHE["models"] and (now - float(_GEMINI_MODELS_CACHE["ts"]) < 300.0):
        return list(_GEMINI_MODELS_CACHE["models"])
    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(
                "https://generativelanguage.googleapis.com/v1beta/models",
                params={"pageSize": 100},
                headers={"x-goog-api-key": api_key},
            )
        if resp.status_code != 200:
            return []
        found: list[str] = []
        for m in resp.json().get("models", []):
            methods = m.get("supportedGenerationMethods") or []
            if "generateContent" not in methods:
                continue
            mid = str(m.get("name") or "").replace("models/", "").strip()
            low = mid.lower()
            if not mid or any(bad in low for bad in _EXCLUDED_SUBSTRS):
                continue
            if not (low.startswith("gemini-") or low.startswith("gemma-")):
                continue
            found.append(mid)
        _GEMINI_MODELS_CACHE["ts"] = now
        _GEMINI_MODELS_CACHE["models"] = found
        return found
    except Exception:
        return []


def list_available_models(db: Session) -> dict[str, Any]:
    gemini_key = get_decrypted_secret(db, "GEMINI_API_KEY")
    openai_key = get_decrypted_secret(db, "OPENAI_API_KEY")
    fast_model, reasoning_model = _get_platform_ai_defaults(db)

    providers = configured_providers()
    # Model yang kuncinya tidak ada tidak ditawarkan
    usable = {"Gemini": bool(gemini_key), "OpenAI": bool(openai_key)}
    merged: list[dict[str, Any]] = [dict(m) for m in CURATED_AI_MODELS if usable[m["provider"]]]
    seen = {m["id"] for m in merged}

    if gemini_key:
        for mid in _discover_live_gemini_models(gemini_key):
            if mid not in seen:
                seen.add(mid)
                tier = "fast" if ("flash" in mid.lower() or "lite" in mid.lower() or "gemma" in mid.lower()) else "reasoning"
                merged.append({
                    "id": mid,
                    "provider": "Gemini",
                    "label": mid,
                    "tier": tier,
                    "speedHint": "Live discovered",
                    "bestFor": "General chat & reasoning",
                    "estCostLabel": "Gemini API",
                })

    return {
        "models": merged,
        "defaultFastModel": providers[0].model.rsplit("/", 1)[-1] if providers else fast_model,
        "defaultReasoningModel": reasoning_model,
        "appConfigured": bool(providers),
        "geminiConfigured": bool(gemini_key),
        "openaiConfigured": bool(openai_key),
    }


# Sama dengan batas di layar agen.
MAX_GUARDRAILS = 20


def _guardrail_text(item: Any) -> str:
    if isinstance(item, dict):
        if item.get("enabled") is False:
            return ""
        rule = item.get("rule")
        name = item.get("name")
        if isinstance(rule, str) and rule.strip():
            return rule.strip()
        if isinstance(name, str) and name.strip():
            return name.strip()
        return ""
    if isinstance(item, str):
        return item.strip()
    return ""


def build_workspace_system_prompt(
    db: Session,
    workspace: Workspace | None,
    agent: Agent | None,
    extra_context: str = "",
) -> str:
    agent_name = agent.name if agent else "GIA"
    agent_role = (agent.role_title or agent.role) if agent else "Growth Operations Lead"
    instructions = (agent.instructions or "").strip() if agent else ""
    personality = (agent.personality or "calm, concise, structured").strip() if agent else "calm, concise, structured"
    guardrails = agent.guardrails_json if agent and isinstance(agent.guardrails_json, list) else []

    parts: list[str] = [
        f"You are {agent_name}, {agent_role} inside Flowkestra.",
        f"Style & personality: {personality}.",
        "Respond in the same language as the user (Indonesian if the user writes in Indonesian).",
        "Be practical, concrete, and concise.",
    ]
    if instructions:
        parts.append(f"Agent instructions:\n{instructions}")
    if guardrails:
        clean_guards = [text for g in guardrails if (text := _guardrail_text(g))]
        if clean_guards:
            parts.append("Guardrails:\n- " + "\n- ".join(clean_guards[:MAX_GUARDRAILS]))

    if workspace:
        ws_lines = [f"Workspace name: {workspace.name}"]
        if workspace.industry:
            ws_lines.append(f"Industry: {workspace.industry}")
        if workspace.customer_type:
            ws_lines.append(f"Customer type: {workspace.customer_type.upper()}")
        parts.append("Business context:\n" + "\n".join(ws_lines))

        kit = db.scalar(select(CompanyBrandKit).where(CompanyBrandKit.workspace_id == workspace.id))
        if kit:
            kit_lines = []
            if kit.company_name:
                kit_lines.append(f"Brand: {kit.company_name}")
            if kit.tagline:
                kit_lines.append(f"Tagline: {kit.tagline}")
            if kit.website:
                kit_lines.append(f"Website: {kit.website}")
            if kit.brand_voice_tone:
                kit_lines.append(f"Brand voice: {kit.brand_voice_tone}")
            if kit_lines:
                parts.append("Brand kit:\n" + "\n".join(kit_lines))

        rules = db.scalars(
            select(CompanyRule)
            .where(CompanyRule.workspace_id == workspace.id, CompanyRule.enabled.is_(True))
            .limit(10)
        ).all()
        if rules:
            parts.append("Company rules:\n" + "\n".join(f"- {r.title}: {r.text}" for r in rules))

        campaign_facts = describe_rules(db, workspace.id)
        if campaign_facts:
            parts.append(campaign_facts)

    if extra_context.strip():
        parts.append(extra_context.strip())

    return "\n\n".join(parts)


def _gemini_function_declarations(tools: list[dict[str, Any]]) -> list[dict[str, Any]]:
    decls: list[dict[str, Any]] = []
    for tool in tools:
        fn = tool.get("function") if isinstance(tool, dict) else None
        if not isinstance(fn, dict):
            continue
        name = fn.get("name")
        if not isinstance(name, str) or not name.strip():
            continue
        decl: dict[str, Any] = {
            "name": name.strip(),
            "description": str(fn.get("description") or ""),
        }
        if isinstance(fn.get("parameters"), dict):
            decl["parameters"] = fn["parameters"]
        decls.append(decl)
    return decls


def _first_openai_tool_call(raw_calls: Any) -> dict[str, Any] | None:
    if not isinstance(raw_calls, list):
        return None
    for item in raw_calls:
        if not isinstance(item, dict):
            continue
        fn = item.get("function")
        if not isinstance(fn, dict):
            continue
        name = fn.get("name")
        if not isinstance(name, str) or not name.strip():
            continue
        args = fn.get("arguments")
        return {"name": name.strip(), "arguments": args if isinstance(args, (str, dict)) else {}}
    return None


def _call_gemini(
    api_key: str,
    system_prompt: str,
    history: list[dict[str, str]],
    user_message: str,
    preferred_model: str,
    tools: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    candidates: list[str] = []
    pref = (preferred_model or "").strip()
    if pref and ("gemini" in pref.lower() or "gemma" in pref.lower()):
        candidates.append(pref)
    for fallback in _GEMINI_FALLBACK_CHAIN:
        if fallback not in candidates:
            candidates.append(fallback)

    contents: list[dict[str, Any]] = []
    for msg in history[-16:]:
        role = "model" if msg.get("role") in {"assistant", "agent", "model"} else "user"
        text = str(msg.get("content") or "").strip()
        if text:
            contents.append({"role": role, "parts": [{"text": text}]})
    contents.append({"role": "user", "parts": [{"text": user_message}]})

    payload: dict[str, Any] = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.6, "maxOutputTokens": 4000 if tools else 1200},
    }
    decls = _gemini_function_declarations(tools) if tools else []
    if decls:
        payload["tools"] = [{"function_declarations": decls}]

    last_error = "Gemini API error"
    for idx, model in enumerate(candidates):
        if tools:
            timeout_s = 30.0 if idx == 0 else 15.0
        else:
            timeout_s = 18.0 if idx == len(candidates) - 1 else 12.0
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            with httpx.Client(timeout=timeout_s) as client:
                resp = client.post(url, headers={"x-goog-api-key": api_key}, json=payload)
        except httpx.TimeoutException:
            last_error = f"Model {model} timeout"
            continue
        except httpx.RequestError as exc:
            last_error = f"Model {model} network error ({type(exc).__name__})"
            continue
        if resp.status_code >= 400:
            try:
                err_body = resp.json()
                err_msg = err_body.get("error", {}).get("message") or f"HTTP {resp.status_code}"
            except Exception:
                err_msg = f"HTTP {resp.status_code}"
            last_error = f"Model {model} unavailable ({resp.status_code}: {err_msg})"
            if resp.status_code in (400, 403, 404, 429, 500, 502, 503, 504):
                continue
            continue
        data = resp.json()
        cands = data.get("candidates") or []
        text_parts: list[str] = []
        tool_call: dict[str, Any] | None = None
        if cands:
            for p in (cands[0].get("content", {}) or {}).get("parts") or []:
                if not isinstance(p, dict) or p.get("thought"):
                    continue
                if p.get("text"):
                    text_parts.append(str(p["text"]))
                if tools and tool_call is None and isinstance(p.get("functionCall"), dict):
                    fc = p["functionCall"]
                    fc_name = fc.get("name")
                    if isinstance(fc_name, str) and fc_name.strip():
                        fc_args = fc.get("args")
                        tool_call = {
                            "name": fc_name.strip(),
                            "arguments": fc_args if isinstance(fc_args, (str, dict)) else {},
                        }
        reply = "\n".join(text_parts).strip()
        if not reply and tool_call is None:
            last_error = f"Model {model} returned empty text"
            continue
        usage = data.get("usageMetadata") or {}
        tokens = int(usage.get("totalTokenCount") or 0)
        result: dict[str, Any] = {"content": reply, "model_used": model, "tokens_used": tokens}
        if tool_call is not None:
            result["tool_call"] = tool_call
        return result

    return {
        "content": f"Gagal memanggil Gemini API ({last_error}). Cek kembali GEMINI_API_KEY di /admin?section=settings&tab=secrets.",
        "model_used": candidates[0],
        "tokens_used": 0,
    }


def _map_openai_model(raw: str) -> str:
    low = (raw or "").lower()
    if any(k in low for k in ("sol", "pro", "reasoning", "gpt-4o", "o1", "o3")) and "mini" not in low:
        return "gpt-4o"
    if raw and (raw.startswith("gpt-4") or raw.startswith("gpt-3.5") or raw.startswith("o1") or raw.startswith("o3") or raw.startswith("o4")):
        return raw
    return "gpt-4o-mini"


def _call_openai(
    api_key: str,
    system_prompt: str,
    history: list[dict[str, str]],
    user_message: str,
    preferred_model: str,
    tools: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    model = _map_openai_model(preferred_model)
    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for msg in history[-16:]:
        role = "assistant" if msg.get("role") in {"assistant", "agent", "model"} else "user"
        text = str(msg.get("content") or "").strip()
        if text:
            messages.append({"role": role, "content": text})
    messages.append({"role": "user", "content": user_message})

    body: dict[str, Any] = {"model": model, "messages": messages, "temperature": 0.6}
    if tools:
        body["tools"] = tools
        body["tool_choice"] = "auto"

    with httpx.Client(timeout=35.0) as client:
        resp = client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json=body,
        )
    if resp.status_code >= 400:
        try:
            err_msg = resp.json().get("error", {}).get("message") or f"HTTP {resp.status_code}"
        except Exception:
            err_msg = f"HTTP {resp.status_code}"
        return {
            "content": f"Gagal memanggil OpenAI API ({err_msg}). Cek kembali OPENAI_API_KEY di /admin?section=settings&tab=secrets.",
            "model_used": model,
            "tokens_used": 0,
        }
    data = resp.json()
    choices = data.get("choices") or []
    msg = choices[0].get("message", {}) if choices and isinstance(choices[0], dict) else {}
    reply = (msg.get("content") or "").strip() if isinstance(msg, dict) else ""
    tool_call = _first_openai_tool_call(msg.get("tool_calls")) if tools and isinstance(msg, dict) else None
    usage = data.get("usage") or {}
    if tool_call is not None:
        return {
            "content": reply,
            "model_used": model,
            "tokens_used": int(usage.get("total_tokens") or 0),
            "tool_call": tool_call,
        }
    return {
        "content": reply or "Maaf, tidak ada respons teks dari OpenAI.",
        "model_used": model,
        "tokens_used": int(usage.get("total_tokens") or 0),
    }


def _resolve_model(agent: Agent | None, fast_model: str, reasoning_model: str, model_override: str | None) -> str:
    if model_override and model_override.strip():
        return model_override.strip()
    if agent and agent.model:
        am = agent.model.strip()
        if am.lower() == "pro":
            return reasoning_model
        if am.lower() not in {"lite", "default", "fast", ""}:
            return am
    return fast_model


def _ask_app_providers(
    messages: list[dict[str, Any]],
    free_form: str,
    tools: list[dict[str, Any]] | None = None,
) -> dict[str, Any] | None:
    """Uses the same providers as the campaign module. None means nothing is configured or every provider failed."""
    for provider in configured_providers():
        try:
            if tools:
                reply = call_model(provider, messages, None, 30.0, tools=tools)
            else:
                reply = call_model(provider, messages, None, 30.0, free_form=free_form)
        except ModelError:
            continue
        if tools and reply.tool_calls and reply.finish_reason != "length":
            first = reply.tool_calls[0]
            return {
                "content": (reply.content or "").strip(),
                "model_used": provider.model,
                "tokens_used": reply.tokens_in + reply.tokens_out,
                "tool_call": {"name": first.name, "arguments": first.arguments},
            }
        if reply.content and reply.content.strip() and reply.finish_reason != "length":
            return {"content": reply.content.strip(), "model_used": provider.model,
                    "tokens_used": reply.tokens_in + reply.tokens_out}
    return None


def _picked_specific_model(agent: Agent | None, model_override: str | None) -> bool:
    picked = (model_override or (agent.model if agent else "") or "").strip().lower()
    return picked not in {"", "lite", "default", "fast", "pro"}


def generate_ai_reply(
    db: Session,
    workspace: Workspace | None,
    agent: Agent | None,
    history: list[dict[str, str]],
    user_message: str,
    extra_context: str = "",
    model_override: str | None = None,
    tools: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    record_ai_call(db, workspace.id if workspace else "platform")
    if workspace is not None:
        known = knowledge_context(db, workspace.id, agent, user_message)
        extra_context = "\n\n".join(part for part in (known, extra_context) if part)
    gemini_key = get_decrypted_secret(db, "GEMINI_API_KEY")
    openai_key = get_decrypted_secret(db, "OPENAI_API_KEY")
    # Model pilihan sendiri butuh kunci Gemini atau OpenAI. Tanpa itu, penyedia aplikasi yang menjawab
    if not _picked_specific_model(agent, model_override) or not (gemini_key or openai_key):
        messages = [{"role": "system", "content": build_workspace_system_prompt(db, workspace, agent, extra_context)}]
        messages += [
            {"role": "assistant" if m.get("role") in {"assistant", "agent", "model"} else "user", "content": m["content"]}
            for m in history[-16:] if str(m.get("content") or "").strip()
        ]
        # Argumen tanpa keyword saat tools kosong menjaga kompatibilitas monkeypatch tes lama.
        if tools:
            answer = _ask_app_providers([*messages, {"role": "user", "content": user_message}], "text", tools=tools)
        else:
            answer = _ask_app_providers([*messages, {"role": "user", "content": user_message}], "text")
        if answer is not None:
            return answer
    fast_model, reasoning_model = _get_platform_ai_defaults(db)
    selected_model = _resolve_model(agent, fast_model, reasoning_model, model_override)

    if not gemini_key and not openai_key:
        connected = bool(configured_providers())
        return {
            "content": "Layanan AI sedang tidak menjawab. Coba kirim lagi sebentar lagi." if connected
            else "AI belum tersambung di server. Minta admin mengisi kunci Fireworks atau Gemini di pengaturan server.",
            "model_used": "unavailable" if connected else "unconfigured",
            "tokens_used": 0,
        }

    system_prompt = build_workspace_system_prompt(db, workspace, agent, extra_context=extra_context)
    low = selected_model.lower()
    is_gemini_req = "gemini" in low or "gemma" in low
    is_openai_req = low.startswith("gpt-") or low.startswith("o1") or low.startswith("o3") or low.startswith("o4")
    tool_kwargs: dict[str, Any] = {"tools": tools} if tools else {}

    try:
        if is_openai_req and openai_key:
            return _call_openai(openai_key, system_prompt, history, user_message, selected_model, **tool_kwargs)
        if is_gemini_req and gemini_key:
            return _call_gemini(gemini_key, system_prompt, history, user_message, selected_model, **tool_kwargs)
        if gemini_key:
            return _call_gemini(gemini_key, system_prompt, history, user_message, selected_model, **tool_kwargs)
        return _call_openai(openai_key or "", system_prompt, history, user_message, selected_model, **tool_kwargs)
    except httpx.TimeoutException:
        return {
            "content": "Permintaan ke provider AI timeout. Coba kirim ulang atau pilih model lain seperti gemini-3.1-flash-lite.",
            "model_used": selected_model,
            "tokens_used": 0,
        }
    except Exception as exc:
        return {
            "content": f"Terjadi gangguan saat menghubungi provider AI ({type(exc).__name__}).",
            "model_used": selected_model,
            "tokens_used": 0,
        }


def _parse_json_loose(raw: str) -> dict[str, Any] | None:
    text = (raw or "").strip()
    if not text:
        return None
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", text, flags=re.IGNORECASE)
    if fenced:
        text = fenced.group(1).strip()
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        pass
    start = text.find("{")
    end = text.rfind("}")
    if start >= 0 and end > start:
        try:
            parsed = json.loads(text[start : end + 1])
            return parsed if isinstance(parsed, dict) else None
        except Exception:
            return None
    return None


def call_ai_json(
    db: Session,
    system_prompt: str,
    user_prompt: str,
    max_tokens: int = 2400,
    model_override: str | None = None,
    quota_owner: str = "platform",
) -> dict[str, Any] | None:
    """Invoke the app providers, then Gemini or OpenAI, requesting JSON output."""
    record_ai_call(db, quota_owner)
    if not model_override:
        answer = _ask_app_providers(
            [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}], "json")
        parsed = _parse_json_loose(answer["content"]) if answer else None
        if parsed is not None:
            return parsed
    gemini_key = get_decrypted_secret(db, "GEMINI_API_KEY")
    openai_key = get_decrypted_secret(db, "OPENAI_API_KEY")
    if not gemini_key and not openai_key:
        return None

    if gemini_key:
        candidates: list[str] = []
        if model_override and ("gemini" in model_override.lower() or "gemma" in model_override.lower()):
            candidates.append(model_override.strip())
        for m in ("gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-flash-lite-latest"):
            if m not in candidates:
                candidates.append(m)
        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.4,
                "maxOutputTokens": max_tokens,
                "responseMimeType": "application/json",
            },
        }
        for idx, model in enumerate(candidates):
            timeout_s = 20.0 if idx == len(candidates) - 1 else 14.0
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            try:
                with httpx.Client(timeout=timeout_s) as client:
                    resp = client.post(url, headers={"x-goog-api-key": gemini_key}, json=payload)
            except Exception:
                continue
            if resp.status_code >= 400:
                continue
            try:
                data = resp.json()
                cands = data.get("candidates") or []
                parts = (cands[0].get("content", {}) or {}).get("parts") or [] if cands else []
                raw = "\n".join(str(p["text"]) for p in parts if isinstance(p, dict) and p.get("text") and not p.get("thought"))
                parsed = _parse_json_loose(raw)
                if parsed is not None:
                    return parsed
            except Exception:
                continue

    if openai_key:
        try:
            with httpx.Client(timeout=25.0) as client:
                resp = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {openai_key}", "Content-Type": "application/json"},
                    json={
                        "model": _map_openai_model(model_override or "gpt-4o-mini"),
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "temperature": 0.4,
                        "response_format": {"type": "json_object"},
                    },
                )
            if resp.status_code < 400:
                choices = resp.json().get("choices") or []
                raw = (choices[0].get("message", {}).get("content") or "") if choices else ""
                return _parse_json_loose(raw)
        except Exception:
            return None

    return None
