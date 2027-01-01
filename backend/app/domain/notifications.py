"""Notification sanitization helpers ported from convex/notifications.ts."""
import re

EMAIL_INLINE_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_INLINE_RE = re.compile(r"(?<!\w)(?:\+?\d[\d\s\-()]{7,18}\d)(?!\w)")
CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
TAG_RE = re.compile(r"<[^>]{0,120}>")


def strip_control_and_tags(text: str, max_len: int = 320) -> str:
    cleaned = CTRL_RE.sub("", text or "")
    cleaned = TAG_RE.sub("", cleaned)
    return cleaned.strip()[:max_len]


def redact_contact_info(text: str) -> str:
    out = EMAIL_INLINE_RE.sub("[redacted-email]", text or "")
    out = PHONE_INLINE_RE.sub("[redacted-phone]", out)
    return out


def sanitize_workspace_route(workspace_id: str, raw_route: str) -> str:
    prefix = f"/w/{workspace_id}"
    cleaned = (raw_route or "").strip()[:260]
    if cleaned == prefix or cleaned.startswith(f"{prefix}/"):
        return cleaned
    return prefix
