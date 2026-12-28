"""Satu panggilan ke satu penyedia model bahasa."""
import http.client
import json
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Any, TypeVar

from pydantic import BaseModel, SecretStr, ValidationError

from app.config import pengaturan

T = TypeVar("T", bound=BaseModel)


@dataclass(frozen=True)
class Provider:
    url: str
    api_key: SecretStr
    model: str
    extra: dict[str, Any]


@dataclass(frozen=True)
class ModelReply:
    content: str | None
    finish_reason: str | None
    tokens_in: int
    tokens_out: int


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


def call_model(
    provider: Provider,
    messages: list[dict[str, str]],
    schema: type[BaseModel],
    timeout: float,
) -> ModelReply:
    """Memanggil satu penyedia dan mengembalikan ModelReply, atau melempar ModelError."""
    payload = json.dumps({
        "model": provider.model,
        "messages": messages,
        "max_tokens": 4000,
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": schema.__name__, "schema": schema.model_json_schema()},
        },
        **provider.extra,
    }, ensure_ascii=False).encode()

    req = urllib.request.Request(
        provider.url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {provider.api_key.get_secret_value()}",
        },
        method="POST",
    )

    deadline = time.monotonic() + timeout
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            chunks: list[bytes] = []
            while True:
                if time.monotonic() > deadline:
                    raise ModelError("waktu habis")
                chunk = resp.read1(8192)
                if not chunk:
                    break
                chunks.append(chunk)
            body = b"".join(chunks)
    except ModelError:
        raise
    except urllib.error.HTTPError as exc:
        raise ModelError(f"HTTP {exc.code}") from None
    except urllib.error.URLError as exc:
        if isinstance(exc.reason, TimeoutError):
            raise ModelError("waktu habis") from None
        raise ModelError("koneksi gagal") from None
    except TimeoutError:
        raise ModelError("waktu habis") from None
    except (http.client.HTTPException, OSError):
        raise ModelError("koneksi gagal") from None

    try:
        data = json.loads(body)
    except (ValueError, UnicodeDecodeError):
        raise ModelError("respons bukan JSON") from None

    try:
        choice = data["choices"][0]
        msg = choice["message"]
        if not isinstance(msg, dict):
            raise ModelError("bentuk respons tidak sesuai")
        content = msg.get("content")
        if content is not None and not isinstance(content, str):
            raise ModelError("bentuk respons tidak sesuai")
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
    )


def parse_reply(reply: ModelReply, schema: type[T]) -> T:
    """Mem-parse isi ModelReply ke skema Pydantic, atau melempar ModelError."""
    if reply.finish_reason == "length":
        raise ModelError("jawaban terpotong (length)")
    if not reply.content or not reply.content.strip():
        raise ModelError("isi kosong")
    try:
        return schema.model_validate_json(reply.content)
    except ValidationError:
        raise ModelError("isi bukan JSON yang valid") from None
