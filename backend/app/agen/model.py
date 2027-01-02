"""Satu panggilan ke satu penyedia model bahasa."""
import json
from dataclasses import dataclass, field
from typing import Any, Literal, TypeVar

from pydantic import BaseModel, SecretStr, ValidationError

from app.agen.http_json import HttpJsonError, post_json
from app.config import pengaturan

T = TypeVar("T", bound=BaseModel)


@dataclass(frozen=True)
class Provider:
    url: str
    api_key: SecretStr
    model: str
    extra: dict[str, Any]


@dataclass(frozen=True)
class ToolCall:
    id: str
    name: str
    arguments: str


@dataclass(frozen=True)
class ModelReply:
    content: str | None
    finish_reason: str | None
    tokens_in: int
    tokens_out: int
    tool_calls: tuple[ToolCall, ...] = ()
    # Disimpan utuh karena Gemini menolak panggilan fungsi yang dikembalikan tanpa tanda tangan aslinya
    message: dict[str, Any] | None = field(default=None, compare=False, repr=False)


class ModelError(Exception):
    pass


def configured_providers() -> list[Provider]:
    """Mengembalikan daftar penyedia yang dikonfigurasi (kunci dan model tidak kosong)."""
    cfg = pengaturan()
    specs = [
        (cfg.fireworks_api_key, cfg.fireworks_model,
         "https://api.fireworks.ai/inference/v1/chat/completions",
         {"reasoning_effort": "none"}),
        (cfg.gemini_api_key, cfg.gemini_model,
         "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
         {}),
    ]
    return [
        Provider(url=url, api_key=key, model=model, extra=extra)
        for key, model, url, extra in specs
        if key.get_secret_value() and model
    ]


def _parse_tool_calls(raw: Any) -> tuple[ToolCall, ...]:
    if raw is None:
        return ()
    if not isinstance(raw, list):
        raise ModelError("bentuk respons tidak sesuai")
    calls: list[ToolCall] = []
    for item in raw:
        if not isinstance(item, dict):
            raise ModelError("bentuk respons tidak sesuai")
        call_id = item.get("id")
        fn = item.get("function")
        if not isinstance(call_id, str) or not call_id.strip() or not isinstance(fn, dict):
            raise ModelError("bentuk respons tidak sesuai")
        fn_name = fn.get("name")
        fn_args = fn.get("arguments")
        if not isinstance(fn_name, str) or not fn_name or not isinstance(fn_args, str):
            raise ModelError("bentuk respons tidak sesuai")
        calls.append(ToolCall(id=call_id, name=fn_name, arguments=fn_args))
    return tuple(calls)


def _check_storable(message: dict[str, Any]) -> None:
    """Permintaan tool dicatat dan dikirim ulang utuh, jadi harus bisa disimpan PostgreSQL."""
    raw = json.dumps(message, ensure_ascii=False)
    try:
        raw.encode()
    except UnicodeEncodeError:
        raise ModelError("isi memuat karakter tidak sah") from None
    if r"\u0000" in raw:
        raise ModelError("isi memuat karakter tidak sah")


def call_model(
    provider: Provider,
    messages: list[dict[str, Any]],
    schema: type[BaseModel] | None,
    timeout: float,
    tools: list[dict[str, Any]] | None = None,
    free_form: Literal["text", "json"] | None = None,
) -> ModelReply:
    """Memanggil satu penyedia dan mengembalikan ModelReply, atau melempar ModelError."""
    if schema is not None and tools is not None:
        raise ValueError("schema dan tools tidak boleh dipakai bersamaan")
    if schema is None and not tools and free_form is None:
        raise ValueError("schema atau tools harus diisi")

    payload: dict[str, Any] = {
        "model": provider.model,
        "messages": messages,
        "max_tokens": 4000,
        **provider.extra,
    }
    if schema is not None:
        payload["response_format"] = {
            "type": "json_schema",
            "json_schema": {"name": schema.__name__, "schema": schema.model_json_schema()},
        }
    elif tools:
        payload["tools"] = tools
        payload["tool_choice"] = "auto"
    elif free_form == "json":
        payload["response_format"] = {"type": "json_object"}

    try:
        data = post_json(provider.url, provider.api_key, payload, timeout)
    except HttpJsonError as exc:
        raise ModelError(str(exc)) from None

    try:
        choice = data["choices"][0]
        msg = choice["message"]
        if not isinstance(msg, dict):
            raise ModelError("bentuk respons tidak sesuai")
        content = msg.get("content")
        if content is not None and not isinstance(content, str):
            raise ModelError("bentuk respons tidak sesuai")
        tool_calls = _parse_tool_calls(msg.get("tool_calls"))
        if tool_calls:
            _check_storable(msg)
        finish_reason = choice.get("finish_reason")
        usage = data.get("usage")
        if usage is not None and not isinstance(usage, dict):
            raise ModelError("bentuk respons tidak sesuai")
        tokens_in = int((usage or {}).get("prompt_tokens") or 0)
        tokens_out = int((usage or {}).get("completion_tokens") or 0)
    except ModelError:
        raise
    except (KeyError, IndexError, TypeError, ValueError):
        raise ModelError("bentuk respons tidak sesuai") from None

    return ModelReply(
        content=content,
        finish_reason=finish_reason,
        tokens_in=tokens_in,
        tokens_out=tokens_out,
        tool_calls=tool_calls,
        message=msg,
    )


def parse_reply(reply: ModelReply, schema: type[T]) -> T:
    """Mem-parse isi ModelReply ke skema Pydantic, atau melempar ModelError."""
    if reply.finish_reason == "length":
        raise ModelError("jawaban terpotong (length)")
    if not reply.content or not reply.content.strip():
        raise ModelError("isi kosong")
    if "\x00" in reply.content or r"\u0000" in reply.content:
        raise ModelError("isi memuat karakter tidak sah")
    try:
        return schema.model_validate_json(reply.content)
    except ValidationError:
        raise ModelError("isi bukan JSON yang valid") from None
