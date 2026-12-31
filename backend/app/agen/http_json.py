"""Satu permintaan HTTP POST JSON dengan batas waktu total."""
import http.client
import json
import time
import urllib.error
import urllib.request
from typing import Any

from pydantic import SecretStr


class HttpJsonError(Exception):
    pass


def post_json(url: str, api_key: SecretStr, payload: dict[str, Any], timeout: float) -> Any:
    """Mengirim POST JSON dengan kunci Bearer dan mengembalikan JSON hasil, atau melempar HttpJsonError."""
    req = urllib.request.Request(
        url,
        data=json.dumps(payload, ensure_ascii=False).encode(),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key.get_secret_value()}",
        },
        method="POST",
    )

    deadline = time.monotonic() + timeout
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            chunks: list[bytes] = []
            while True:
                if time.monotonic() > deadline:
                    raise HttpJsonError("waktu habis")
                chunk = resp.read1(8192)
                if not chunk:
                    break
                chunks.append(chunk)
            body = b"".join(chunks)
    except HttpJsonError:
        raise
    except urllib.error.HTTPError as exc:
        raise HttpJsonError(f"HTTP {exc.code}") from None
    except urllib.error.URLError as exc:
        if isinstance(exc.reason, TimeoutError):
            raise HttpJsonError("waktu habis") from None
        raise HttpJsonError("koneksi gagal") from None
    except TimeoutError:
        raise HttpJsonError("waktu habis") from None
    except (http.client.HTTPException, OSError):
        raise HttpJsonError("koneksi gagal") from None

    try:
        return json.loads(body)
    except (ValueError, UnicodeDecodeError):
        raise HttpJsonError("respons bukan JSON") from None
