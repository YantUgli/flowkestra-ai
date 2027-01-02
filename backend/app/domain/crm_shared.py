"""1:1 port of convex/lib/crm/shared.ts and convex/lib/crm/companies.ts."""
from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

from fastapi import HTTPException

from app.domain.validation import clean_text, is_blocked_network_host

DEFAULT_ESCALATION_KEYWORDS = [
    "refund",
    "complaint",
    "angry",
    "human",
    "manager",
    "speak to someone",
    "cancel",
    "urgent",
]

DEFAULT_CURRENCY = "IDR"
DEFAULT_DEVICE_ALERT_WAIT_SECONDS = 120
DEFAULT_DEVICE_ALERT_COOLDOWN_MINUTES = 30
DEFAULT_BROADCAST_INTERVAL_SECONDS = 8
DEFAULT_BROADCAST_JITTER_ENABLED = True
DEFAULT_BROADCAST_DAILY_LIMIT_ENABLED = True
DEFAULT_BROADCAST_DAILY_LIMIT = 50
DEFAULT_BROADCAST_TIMEZONE_OFFSET_MINUTES = 420

TAG_COLOR_OPTIONS = ("emerald", "sky", "amber", "violet", "rose", "blue", "indigo", "slate")

DEFAULT_TAG_DEFINITIONS: list[dict[str, str]] = [
    {"name": "New Customer", "color": "emerald"},
    {"name": "New Order", "color": "sky"},
    {"name": "Follow Up", "color": "amber"},
    {"name": "Paid", "color": "violet"},
    {"name": "VIP", "color": "rose"},
    {"name": "Leads", "color": "blue"},
    {"name": "Enterprise", "color": "indigo"},
]

LEGACY_LABEL_NORMALIZATION = {
    "new customer": "New Customer",
    "new order": "New Order",
    "follow up": "Follow Up",
    "paid": "Paid",
    "vip": "VIP",
}

OPT_OUT_KEYWORDS = ("stop", "unsubscribe", "berhenti", "opt out", "optout", "batal", "quit")
OPT_IN_KEYWORDS = ("start", "subscribe", "lanjut", "resubscribe", "opt in", "optin")

DEFAULT_STAGES: list[dict[str, Any]] = [
    {"id": "new_lead", "name": "New Lead", "color": "#6366f1", "order": 0},
    {"id": "contacted", "name": "Contacted", "color": "#0ea5e9", "order": 1},
    {"id": "qualified", "name": "Qualified", "color": "#f59e0b", "order": 2},
    {"id": "proposal", "name": "Proposal", "color": "#8b5cf6", "order": 3},
    {"id": "won", "name": "Won", "color": "#10b981", "order": 4},
    {"id": "lost", "name": "Lost", "color": "#64748b", "order": 5},
]

MAX_CONTACT_FIELD_DEFINITIONS = 20
MAX_CONTACT_CUSTOM_FIELD_VALUE_LENGTH = 500
MAX_CONTACT_CUSTOM_FIELD_OPTIONS = 25
MAX_CONTACT_CUSTOM_FIELDS_KEYS = 25
MAX_CONTACT_CUSTOM_FIELD_KEY_LENGTH = 60
RESERVED_RECORD_KEYS = {"__proto__", "constructor", "prototype"}
VALID_CONTACT_FIELD_TYPES = {"text", "number", "date", "select", "url"}

FREE_EMAIL_DOMAINS = {
    "gmail.com",
    "googlemail.com",
    "yahoo.com",
    "yahoo.co.id",
    "yahoo.co.uk",
    "yahoo.com.sg",
    "yahoo.com.au",
    "yahoo.co.jp",
    "ymail.com",
    "rocketmail.com",
    "hotmail.com",
    "outlook.com",
    "live.com",
    "msn.com",
    "icloud.com",
    "me.com",
    "mac.com",
    "aol.com",
    "proton.me",
    "protonmail.com",
    "pm.me",
    "tutanota.com",
    "tuta.io",
    "zoho.com",
    "mail.com",
    "gmx.com",
    "gmx.net",
    "yandex.com",
    "yandex.ru",
    "qq.com",
    "163.com",
    "126.com",
    "naver.com",
    "daum.net",
    "fastmail.com",
    "hey.com",
    "duck.com",
    "inbox.com",
    "rediffmail.com",
    "mailinator.com",
    "guerrillamail.com",
    "tempmail.com",
}

LEGAL_ENTITY_PREFIXES = {"pt", "cv", "ud", "fa", "pd", "perum", "yayasan", "koperasi"}
LEGAL_ENTITY_SUFFIXES = {
    "pt",
    "cv",
    "tbk",
    "persero",
    "inc",
    "incorporated",
    "corp",
    "corporation",
    "llc",
    "llp",
    "ltd",
    "limited",
    "plc",
    "co",
    "pte",
    "sdn",
    "bhd",
    "gmbh",
    "ag",
    "sa",
    "sarl",
    "bv",
    "nv",
    "pty",
}

_DOMAIN_HOSTNAME_RE = re.compile(
    r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$"
)
_DOMAIN_TLD_RE = re.compile(r"\.[a-z]{2,}$")
_CONTACT_FIELD_KEY_RE = re.compile(r"^[a-z][a-z0-9_]{0,39}$")


def normalize_legacy_label(raw: str) -> str:
    cleaned = (raw or "").strip()[:40]
    if not cleaned:
        return ""
    return LEGACY_LABEL_NORMALIZATION.get(cleaned.lower(), cleaned)


def merge_unified_tags(contact_tags: list[str], legacy_labels: list[str] | None = None) -> list[str]:
    seen: set[str] = set()
    merged: list[str] = []
    for raw in [*contact_tags, *(legacy_labels or [])]:
        normalized = normalize_legacy_label(raw)
        if not normalized:
            continue
        key = normalized.lower()
        if key in seen:
            continue
        seen.add(key)
        merged.append(normalized)
        if len(merged) >= 20:
            break
    return merged


def clean_tag_color(color: str | None) -> str:
    lowered = (color or "").strip().lower()
    return lowered if lowered in TAG_COLOR_OPTIONS else "slate"


def clean_tags(tags: list[str] | None) -> list[str]:
    if not tags:
        return []
    return merge_unified_tags(tags)


def clean_keywords(keywords: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for raw in keywords:
        cleaned = (raw or "").strip().lower()[:60]
        if not cleaned or cleaned in seen:
            continue
        seen.add(cleaned)
        result.append(cleaned)
        if len(result) >= 50:
            break
    return result


def detect_opt_out_keyword(text: str) -> str | None:
    normalized = re.sub(r"\s+", " ", re.sub(r"[!.,?]+$", "", (text or "").strip().lower()))
    if not normalized:
        return None
    for kw in OPT_OUT_KEYWORDS:
        if normalized == kw:
            return kw
    return None


def detect_opt_in_keyword(text: str) -> str | None:
    normalized = re.sub(r"\s+", " ", re.sub(r"[!.,?]+$", "", (text or "").strip().lower()))
    if not normalized:
        return None
    for kw in OPT_IN_KEYWORDS:
        if normalized == kw:
            return kw
    return None


def extract_template_variables(body: str) -> list[str]:
    found: list[str] = []
    seen: set[str] = set()
    for match in re.finditer(r"\{\{\s*([a-zA-Z0-9_]+)\s*\}\}|\[\s*([a-zA-Z0-9_]+)\s*\]", body or ""):
        token = (match.group(1) or match.group(2) or "").lower()
        if token and token not in seen:
            seen.add(token)
            found.append(token)
    return found


def normalize_phone(raw: str | None, *, indonesia_0_to_62: bool = False) -> str | None:
    if not raw:
        return None
    digits = re.sub(r"\D", "", raw)
    if not digits:
        return None
    if indonesia_0_to_62 and digits.startswith("0") and len(digits) >= 8:
        digits = f"62{digits[1:]}"
    return digits[:24]


def jid_to_phone(jid: str, explicit_phone: str | None = None) -> str | None:
    from_explicit = normalize_phone(explicit_phone)
    if from_explicit:
        return from_explicit
    lower = (jid or "").lower()
    if lower.endswith("@lid") or lower.endswith("@g.us") or lower.endswith("@broadcast"):
        return None
    raw = (jid.split("@")[0] if jid else "").split(":")[0]
    return normalize_phone(raw)


def clean_contact_field_key(raw: str) -> str:
    normalized = (raw or "").strip().lower()
    if normalized in RESERVED_RECORD_KEYS:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": f'Field key "{normalized}" is reserved'},
        )
    if not _CONTACT_FIELD_KEY_RE.match(normalized):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "BAD_REQUEST",
                "message": "Field key must start with a lowercase letter and use only letters, numbers, or underscores (max 40 characters)",
            },
        )
    return normalized


def clean_contact_field_definitions(defs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if len(defs) > MAX_CONTACT_FIELD_DEFINITIONS:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": f"At most {MAX_CONTACT_FIELD_DEFINITIONS} custom fields are allowed"},
        )
    seen_keys: set[str] = set()
    cleaned: list[dict[str, Any]] = []
    for idx, d in enumerate(defs):
        key = clean_contact_field_key(str(d.get("key", "")))
        if key in seen_keys:
            raise HTTPException(
                status_code=400,
                detail={"code": "BAD_REQUEST", "message": f'Duplicate custom field key "{key}"'},
            )
        seen_keys.add(key)
        label = clean_text(str(d.get("label", "")), "Field label", min_len=1, max_len=48)
        ftype = str(d.get("type", "text"))
        if ftype not in VALID_CONTACT_FIELD_TYPES:
            raise HTTPException(
                status_code=400,
                detail={"code": "BAD_REQUEST", "message": f'Unsupported field type "{ftype}"'},
            )
        item: dict[str, Any] = {"key": key, "label": label, "type": ftype, "order": idx}
        if ftype == "select":
            seen_opts: set[str] = set()
            deduped: list[str] = []
            for raw_opt in d.get("options") or []:
                trimmed = str(raw_opt).strip()
                if not trimmed:
                    continue
                opt = clean_text(trimmed, "Select option", min_len=1, max_len=60)
                if opt not in seen_opts:
                    seen_opts.add(opt)
                    deduped.append(opt)
            if not deduped:
                raise HTTPException(
                    status_code=400,
                    detail={"code": "BAD_REQUEST", "message": f'Select field "{label}" requires at least 1 option'},
                )
            if len(deduped) > MAX_CONTACT_CUSTOM_FIELD_OPTIONS:
                raise HTTPException(
                    status_code=400,
                    detail={"code": "BAD_REQUEST", "message": f'Select field "{label}" can have at most {MAX_CONTACT_CUSTOM_FIELD_OPTIONS} options'},
                )
            item["options"] = deduped
        if d.get("required") is not None:
            item["required"] = bool(d.get("required"))
        cleaned.append(item)
    return cleaned


def sanitize_contact_custom_fields(
    input_map: dict[str, Any],
    definitions: list[dict[str, Any]],
    existing_custom_fields: dict[str, str] | None = None,
) -> dict[str, str]:
    def_by_key = {str(d.get("key")): d for d in definitions if d.get("key")}
    result: dict[str, str] = {}
    for raw_key, raw_val in input_map.items():
        key = str(raw_key).strip()
        if not key:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Custom field key is required"})
        if key in RESERVED_RECORD_KEYS:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": f'Custom field key "{key}" is reserved'})
        if len(key) > MAX_CONTACT_CUSTOM_FIELD_KEY_LENGTH:
            raise HTTPException(
                status_code=400,
                detail={"code": "BAD_REQUEST", "message": f"Custom field key must be {MAX_CONTACT_CUSTOM_FIELD_KEY_LENGTH} characters or fewer"},
            )
        trimmed_val = str(raw_val if raw_val is not None else "").strip()
        if not trimmed_val:
            continue
        val = clean_text(trimmed_val, f'Custom field "{key}"', min_len=1, max_len=MAX_CONTACT_CUSTOM_FIELD_VALUE_LENGTH)
        defn = def_by_key.get(key)
        if defn:
            ftype = defn.get("type")
            label = defn.get("label", key)
            if ftype == "number":
                try:
                    float(val)
                except ValueError as exc:
                    raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": f"{label} must be a valid number"}) from exc
            elif ftype == "date" and not re.match(r"^\d{4}-\d{2}-\d{2}$", val):
                raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": f"{label} must be a valid date (YYYY-MM-DD)"})
            elif ftype == "url" and not re.match(r"^https?://.+", val, flags=re.IGNORECASE):
                raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": f"{label} must start with https:// or http://"})
            elif ftype == "select":
                prev_val = (existing_custom_fields or {}).get(key)
                if val != prev_val and val not in (defn.get("options") or []):
                    raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": f"{label} must be one of the configured options"})
        if key not in result and len(result) >= MAX_CONTACT_CUSTOM_FIELDS_KEYS:
            raise HTTPException(
                status_code=400,
                detail={"code": "BAD_REQUEST", "message": f"Contacts can have at most {MAX_CONTACT_CUSTOM_FIELDS_KEYS} custom fields"},
            )
        result[key] = val
    return result


# ---------------------------------------------------------------------------
# Company normalization & domain validation (convex/lib/crm/companies.ts)
# ---------------------------------------------------------------------------

def normalize_company_name(raw: str) -> str:
    collapsed = (raw or "").strip().lower()
    if not collapsed:
        return ""
    stripped = re.sub(r"\s+", " ", re.sub(r"[.,'\"`()\[\]{}]+", " ", collapsed)).strip()
    return stripped or re.sub(r"\s+", " ", collapsed)


def extract_core_company_key(raw: str) -> str:
    normalized = normalize_company_name(raw)
    if not normalized:
        return ""
    tokens = [t for t in re.sub(r"[-_/]+", " ", normalized).split() if t]
    start = 0
    end = len(tokens)
    while start < end and tokens[start] in LEGAL_ENTITY_PREFIXES:
        start += 1
    while end > start and tokens[end - 1] in LEGAL_ENTITY_SUFFIXES:
        end -= 1
    core = " ".join(tokens[start:end])
    return core or normalized


def _sanitize_hostname_candidate(raw: str) -> str:
    s = (raw or "").strip().lower()
    s = re.sub(r"^https?://", "", s, flags=re.IGNORECASE)
    s = re.sub(r"/.*$", "", s)
    s = re.sub(r"[?#].*$", "", s)
    s = re.sub(r":\d+$", "", s)
    s = re.sub(r"^www\.", "", s)
    s = s.rstrip(".")
    return s


def _is_valid_public_domain(domain: str) -> bool:
    if not domain or len(domain) > 160:
        return False
    if not _DOMAIN_HOSTNAME_RE.match(domain) or not _DOMAIN_TLD_RE.search(domain):
        return False
    return not is_blocked_network_host(domain)


def normalize_company_domain(raw: str | None) -> str | None:
    if raw is None:
        return None
    trimmed = raw.strip()
    if not trimmed:
        return None
    if "@" in trimmed or re.search(r"\s", trimmed):
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Company domain must be a valid domain name (e.g. acme.com)"},
        )
    candidate = _sanitize_hostname_candidate(trimmed)
    if is_blocked_network_host(candidate):
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Company domain cannot be a local or private network address"},
        )
    if not _is_valid_public_domain(candidate):
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Company domain must be a valid domain name (e.g. acme.com)"},
        )
    if candidate in FREE_EMAIL_DOMAINS:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Personal email domains cannot be used as a company domain"},
        )
    return candidate


def extract_work_email_domain(email: str | None) -> str | None:
    if not email:
        return None
    trimmed = email.strip().lower()
    if not trimmed or re.search(r"\s", trimmed):
        return None
    parts = trimmed.split("@")
    if len(parts) != 2 or not parts[0] or not parts[1]:
        return None
    domain = re.sub(r"^www\.", "", parts[1]).rstrip(".")
    if not _is_valid_public_domain(domain) or domain in FREE_EMAIL_DOMAINS:
        return None
    return domain


def validate_company_website(raw: str | None) -> str | None:
    if raw is None:
        return None
    trimmed = raw.strip()
    if not trimmed:
        return None
    bounded = clean_text(trimmed, "Website", min_len=1, max_len=300)
    if not re.match(r"^https?://", bounded, flags=re.IGNORECASE):
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Website URL must start with https:// or http://"},
        )
    parsed = urlparse(bounded)
    if (
        parsed.scheme not in {"http", "https"}
        or parsed.username
        or parsed.password
        or not parsed.hostname
    ):
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Website URL must be a valid https:// or http:// URL"},
        )
    if is_blocked_network_host(parsed.hostname) or "." not in parsed.hostname:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Website URL cannot point to a local or private network address"},
        )
    return bounded


def build_won_stage_ids(pipelines: list[Any]) -> set[str]:
    won_ids = {"won"}
    for p in pipelines:
        for stage in (p.stages or []):
            sid = str(stage.get("id", "")).strip()
            sname = str(stage.get("name", "")).strip().lower()
            if sid.lower() == "won" or sname == "won" or ("won" in sname and "lost" not in sname):
                won_ids.add(sid)
    return won_ids


def build_lost_stage_ids(pipelines: list[Any]) -> set[str]:
    lost_ids = {"lost"}
    for p in pipelines:
        for stage in (p.stages or []):
            sid = str(stage.get("id", "")).strip()
            sname = str(stage.get("name", "")).strip().lower()
            if sid.lower() == "lost" or sname == "lost" or "lost" in sname:
                lost_ids.add(sid)
    return lost_ids
