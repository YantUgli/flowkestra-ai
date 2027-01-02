"""1:1 port of convex/lib/validation.ts."""
import ipaddress
import re
from urllib.parse import urlparse

from fastapi import HTTPException

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def clean_text(value: str, field: str, *, min_len: int = 0, max_len: int) -> str:
    trimmed = (value or "").strip()
    if len(trimmed) < min_len:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": f"{field} is required"})
    if len(trimmed) > max_len:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": f"{field} must be {max_len} characters or fewer"},
        )
    return trimmed


def is_blocked_network_host(hostname: str) -> bool:
    h = (hostname or "").lower().strip().strip("[]")
    if (
        h in {"localhost", "::1", "::"}
        or h.endswith(".local")
        or h.endswith(".internal")
        or h.endswith(".localdomain")
    ):
        return True
    if re.match(r"^(fc|fd|fe80|::ffff:)", h, flags=re.IGNORECASE):
        return True
    try:
        ip = ipaddress.ip_address(h)
        return (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        )
    except ValueError:
        return False


def validate_app_redirect_url(raw: str | None, site_url: str = "http://localhost:3020") -> str:
    default_base = (site_url.strip() or "http://localhost:3020").rstrip("/")
    if not raw or not raw.strip():
        return default_base
    try:
        parsed = urlparse(raw.strip())
    except ValueError:
        return default_base
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return default_base
    origin = f"{parsed.scheme}://{parsed.netloc}"
    allowed = {"http://localhost:3020", "http://127.0.0.1:3020", "http://localhost:3000"}
    try:
        base_parsed = urlparse(default_base)
        if base_parsed.scheme and base_parsed.netloc:
            allowed.add(f"{base_parsed.scheme}://{base_parsed.netloc}")
    except ValueError:
        pass
    return raw.strip() if origin in allowed else default_base
