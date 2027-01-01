"""Live server-side AI runtime supporting Google Gemini & OpenAI with workspace context."""
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import CompanyRule, Workspace
from app.db.models_fase2 import CompanyBrandKit
from app.db.models_fase4_5 import Agent, SaasPlatformSettings
from app.domain.secret_vault import get_decrypted_secret


def _get_platform_ai_defaults(db: Session) -> tuple[str, str]:
    row = db.get(SaasPlatformSettings, "default")
    data = row.settings_json if row and isinstance(row.settings_json, dict) else {}
    fast = str(data.get("defaultFastModel") or "gemini-2.5-flash")
    reasoning = str(data.get("defaultReasoningModel") or "gemini-2.5-flash")
    return fast, reasoning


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
        clean_guards = [str(g).strip() for g in guardrails if str(g).strip()]
        if clean_guards:
            parts.append("Guardrails:\n- " + "\n- ".join(clean_guards[:10]))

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

    if extra_context.strip():
        parts.append(extra_context.strip())

    return "\n\n".join(parts)


def _call_gemini(
    api_key: str,
    system_prompt: str,
    history: list[dict[str, str]],
    user_message: str,
    preferred_model: str,
) -> dict[str, Any]:
    candidates: list[str] = []
    if preferred_model and "gemini" in preferred_model.lower():
        candidates.append(preferred_model.strip())
    for fallback in ("gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"):
        if fallback not in candidates:
            candidates.append(fallback)

    contents: list[dict[str, Any]] = []
    for msg in history[-16:]:
        role = "model" if msg.get("role") in {"assistant", "agent", "model"} else "user"
        text = str(msg.get("content") or "").strip()
        if text:
            contents.append({"role": role, "parts": [{"text": text}]})
    contents.append({"role": "user", "parts": [{"text": user_message}]})

    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.6, "maxOutputTokens": 1200},
    }

    last_error = "Gemini API error"
    with httpx.Client(timeout=45.0) as client:
        for model in candidates:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            resp = client.post(url, params={"key": api_key}, json=payload)
            if resp.status_code == 404:
                last_error = f"Model {model} not found (404)"
                continue
            if resp.status_code >= 400:
                try:
                    err_body = resp.json()
                    last_error = err_body.get("error", {}).get("message") or f"HTTP {resp.status_code}"
                except Exception:
                    last_error = f"HTTP {resp.status_code}"
                return {
                    "content": f"Gagal memanggil Gemini API ({last_error}). Cek kembali GEMINI_API_KEY di /admin?section=settings&tab=secrets.",
                    "model_used": model,
                    "tokens_used": 0,
                }
            data = resp.json()
            cands = data.get("candidates") or []
            text_parts: list[str] = []
            if cands:
                for p in (cands[0].get("content", {}) or {}).get("parts") or []:
                    if isinstance(p, dict) and p.get("text"):
                        text_parts.append(str(p["text"]))
            reply = "\n".join(text_parts).strip() or "Maaf, tidak ada respons teks dari Gemini."
            usage = data.get("usageMetadata") or {}
            tokens = int(usage.get("totalTokenCount") or 0)
            return {"content": reply, "model_used": model, "tokens_used": tokens}

    return {
        "content": f"Gagal memanggil Gemini API ({last_error}).",
        "model_used": candidates[0],
        "tokens_used": 0,
    }


def _map_openai_model(raw: str) -> str:
    low = (raw or "").lower()
    if any(k in low for k in ("sol", "pro", "reasoning", "gpt-4o", "o1", "o3")) and "mini" not in low:
        return "gpt-4o"
    if raw and (raw.startswith("gpt-4") or raw.startswith("gpt-3.5") or raw.startswith("o1") or raw.startswith("o3")):
        return raw
    return "gpt-4o-mini"


def _call_openai(
    api_key: str,
    system_prompt: str,
    history: list[dict[str, str]],
    user_message: str,
    preferred_model: str,
) -> dict[str, Any]:
    model = _map_openai_model(preferred_model)
    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for msg in history[-16:]:
        role = "assistant" if msg.get("role") in {"assistant", "agent", "model"} else "user"
        text = str(msg.get("content") or "").strip()
        if text:
            messages.append({"role": role, "content": text})
    messages.append({"role": "user", "content": user_message})

    with httpx.Client(timeout=45.0) as client:
        resp = client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json={"model": model, "messages": messages, "temperature": 0.6},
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
    reply = (choices[0].get("message", {}).get("content") or "").strip() if choices else ""
    usage = data.get("usage") or {}
    return {
        "content": reply or "Maaf, tidak ada respons teks dari OpenAI.",
        "model_used": model,
        "tokens_used": int(usage.get("total_tokens") or 0),
    }


def generate_ai_reply(
    db: Session,
    workspace: Workspace | None,
    agent: Agent | None,
    history: list[dict[str, str]],
    user_message: str,
    extra_context: str = "",
) -> dict[str, Any]:
    gemini_key = get_decrypted_secret(db, "GEMINI_API_KEY")
    openai_key = get_decrypted_secret(db, "OPENAI_API_KEY")
    fast_model, reasoning_model = _get_platform_ai_defaults(db)
    use_pro = bool(agent and agent.model and "pro" in agent.model.lower())
    selected_model = reasoning_model if use_pro else fast_model

    if not gemini_key and not openai_key:
        return {
            "content": "API Key AI belum diatur di server. Silakan buka /admin -> Platform Config -> API Keys lalu simpan GEMINI_API_KEY atau OPENAI_API_KEY.",
            "model_used": "unconfigured",
            "tokens_used": 0,
        }

    system_prompt = build_workspace_system_prompt(db, workspace, agent, extra_context=extra_context)
    try:
        if gemini_key and (not openai_key or "gemini" in selected_model.lower()):
            return _call_gemini(gemini_key, system_prompt, history, user_message, selected_model)
        if openai_key:
            return _call_openai(openai_key, system_prompt, history, user_message, selected_model)
        return _call_gemini(gemini_key or "", system_prompt, history, user_message, selected_model)
    except httpx.TimeoutException:
        return {
            "content": "Permintaan ke provider AI timeout. Coba kirim ulang pesan kamu.",
            "model_used": selected_model,
            "tokens_used": 0,
        }
    except Exception as exc:
        return {
            "content": f"Terjadi gangguan saat menghubungi provider AI ({type(exc).__name__}).",
            "model_used": selected_model,
            "tokens_used": 0,
        }
