"""1:1 port of convex/lib/memory_governance.ts."""
from datetime import datetime, timedelta, timezone
import re
from typing import Any

MEMORY_ACCESS_SCOPES = ("private", "restricted", "team", "org")
ACCESS_SCOPE_RANK = {"private": 0, "restricted": 1, "team": 2, "org": 3}

MEMORY_LIFECYCLE_STATUSES = ("proposed", "active", "superseded", "retracted", "expired")
MEMORY_GOVERNANCE_KINDS = (
    "decision",
    "client_fact",
    "preference",
    "constraint",
    "procedure",
    "open_question",
)

DEFAULT_AUTO_ACTIVATE_CONFIDENCE = 0.85
MEMORY_TEXT_MAX = 500
MEMORY_RATIONALE_MAX = 600
MEMORY_SOURCE_QUOTE_MAX = 400
MEMORY_MAX_ALTERNATIVES = 5

DEFAULT_REVIEW_DAYS = {
    "open_question": 30,
    "preference": 60,
    "client_fact": 90,
    "constraint": 120,
    "decision": 180,
    "procedure": 180,
}

EXPIRING_SOON_DAYS = 14

SECRET_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b"), "Looks like an API secret key"),
    (re.compile(r"\bsk_live_[A-Za-z0-9]{16,}\b"), "Looks like a live payment key"),
    (re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b"), "Looks like a GitHub token"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "Looks like an AWS access key"),
    (re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{16,}\b"), "Looks like a Slack token"),
    (re.compile(r"\bAIza[0-9A-Za-z_-]{30,}\b"), "Looks like a Google API key"),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}"), "Looks like a bearer/JWT auth token"),
    (re.compile(r"-----BEGIN\s+[A-Z0-9\s]*PRIVATE KEY-----"), "Contains a private cryptographic key"),
    (re.compile(r"\b(?:password|passwd|api[_-]?key|client[_-]?secret|access[_-]?token)\s*[:=]\s*[\"']?[^\s\"',;]{6,}", re.IGNORECASE), "Contains an inline password or credential"),
)

STOP_WORDS = {
    "the", "and", "for", "with", "that", "this", "from", "our", "your", "their",
    "are", "was", "were", "will", "have", "has", "had", "been", "being", "can",
    "could", "should", "would", "into", "over", "under", "about", "after", "before",
    "also", "only", "more", "most", "some", "such", "than", "then", "them", "they",
    "all", "any", "per", "not", "now", "new", "use", "using", "used", "takes", "take",
    "make", "made", "get", "set", "keep", "always", "never", "when", "what", "who",
    "which", "where", "how", "why", "dan", "yang", "untuk", "dengan", "dari", "ini",
    "itu", "akan", "bisa", "harus", "tidak", "kami", "kita", "mereka", "adalah",
    "pada", "atau", "juga", "sudah", "belum", "karena", "agar", "saat",
}


def parse_iso_utc(raw: str | None) -> datetime | None:
    if not raw or not raw.strip():
        return None
    s = raw.strip()
    if s.endswith("Z"):
        s = f"{s[:-1]}+00:00"
    try:
        dt = datetime.fromisoformat(s)
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def normalize_iso_date_input(raw: str | None) -> str | None:
    dt = parse_iso_utc(raw)
    return dt.astimezone(timezone.utc).isoformat() if dt else None


def clamp_access_scope(candidate: str | None, max_allowed: str = "org") -> str:
    safe_cap = max_allowed if max_allowed in ACCESS_SCOPE_RANK else "restricted"
    safe_cand = candidate if candidate in ACCESS_SCOPE_RANK else "restricted"
    return safe_cand if ACCESS_SCOPE_RANK[safe_cand] <= ACCESS_SCOPE_RANK[safe_cap] else safe_cap


def compute_default_review_after(
    kind: str | None,
    valid_from_iso: str,
    custom_days: int | None = None,
) -> str:
    start = parse_iso_utc(valid_from_iso) or datetime.now(timezone.utc)
    norm_kind = kind if kind in DEFAULT_REVIEW_DAYS else "client_fact"
    if isinstance(custom_days, int) and 7 <= custom_days <= 730:
        days = custom_days
    else:
        days = DEFAULT_REVIEW_DAYS[norm_kind]
    return (start + timedelta(days=days)).astimezone(timezone.utc).isoformat()


def resolve_effective_status(mem: dict[str, Any], now_iso: str | None = None) -> str:
    now = now_iso or datetime.now(timezone.utc).isoformat()
    status = mem.get("status")
    if status == "retracted":
        return "retracted"
    if status == "superseded" or mem.get("superseded_at"):
        return "superseded"
    if status == "proposed":
        return "proposed"
    if status == "expired":
        return "expired"
    valid_until = mem.get("valid_until")
    if valid_until and valid_until <= now:
        return "expired"
    return "active"


def is_memory_currently_effective(mem: dict[str, Any], now_iso: str | None = None) -> bool:
    now = now_iso or datetime.now(timezone.utc).isoformat()
    if resolve_effective_status(mem, now) != "active":
        return False
    valid_from = mem.get("valid_from")
    valid_until = mem.get("valid_until")
    if valid_from and valid_from > now:
        return False
    if valid_until and valid_until <= now:
        return False
    return True


def is_memory_due_for_recheck(mem: dict[str, Any], now_iso: str | None = None) -> bool:
    now_str = now_iso or datetime.now(timezone.utc).isoformat()
    if not is_memory_currently_effective(mem, now_str):
        return False
    review_after = mem.get("review_after")
    if review_after and review_after <= now_str:
        return True
    now_dt = parse_iso_utc(now_str)
    exp_dt = parse_iso_utc(mem.get("valid_until"))
    if now_dt and exp_dt and exp_dt > now_dt:
        if (exp_dt - now_dt) <= timedelta(days=EXPIRING_SOON_DAYS):
            return True
    return False


def can_member_read_scoped_record(record: dict[str, Any], role: str, user_id: str) -> bool:
    is_admin = role in {"owner", "admin"}
    scope = record.get("access_scope") or "org"
    if scope in {"org", "team"}:
        return True
    if scope == "restricted":
        return is_admin
    if scope == "private":
        return is_admin or record.get("created_by_user_id") == user_id or record.get("approved_by") == user_id
    return is_admin


def _luhn_check(digits: str) -> bool:
    total = 0
    alt = False
    for ch in reversed(digits):
        n = int(ch)
        if alt:
            n *= 2
            if n > 9:
                n -= 9
        total += n
        alt = not alt
    return total % 10 == 0


def detect_sensitive_memory_content(text: str) -> tuple[bool, str | None]:
    safe = text or ""
    for pattern, reason in SECRET_PATTERNS:
        if pattern.search(safe):
            return True, reason
    for match in re.finditer(r"\b(?:\d[ -]*?){13,19}\b", safe):
        digits = re.sub(r"\D", "", match.group(0))
        if 13 <= len(digits) <= 19 and _luhn_check(digits):
            return True, "Looks like a payment card number"
    return False, None


def tokenize_significant_terms(text: str) -> set[str]:
    tokens = re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).split()
    return {t for t in tokens if len(t) >= 3 and t not in STOP_WORDS}


def compute_term_overlap(a: str, b: str) -> dict[str, float | int]:
    set_a = tokenize_significant_terms(a)
    set_b = tokenize_significant_terms(b)
    if not set_a or not set_b:
        return {"jaccard": 0.0, "shared_count": 0, "coverage_of_smaller": 0.0}
    shared = len(set_a & set_b)
    union = len(set_a | set_b)
    smaller = min(len(set_a), len(set_b))
    return {
        "jaccard": shared / union if union > 0 else 0.0,
        "shared_count": shared,
        "coverage_of_smaller": shared / smaller if smaller > 0 else 0.0,
    }


def find_strong_memory_conflicts(
    existing: list[dict[str, Any]],
    new_statement: str,
    *,
    new_kind: str | None = None,
    replaces: str | None = None,
    now_iso: str | None = None,
) -> list[dict[str, Any]]:
    now = now_iso or datetime.now(timezone.utc).isoformat()
    replaces_clean = (replaces or "").strip().lower()
    matches: list[dict[str, Any]] = []
    for mem in existing:
        if not is_memory_currently_effective(mem, now):
            continue
        lower = (mem.get("text") or "").strip().lower()
        if not lower:
            continue
        if len(replaces_clean) >= 4:
            if replaces_clean in lower or lower in replaces_clean:
                matches.append(mem)
                continue
            rep = compute_term_overlap(replaces_clean, lower)
            if (rep["shared_count"] >= 2 and rep["coverage_of_smaller"] >= 0.6) or rep["jaccard"] >= 0.55:
                matches.append(mem)
                continue
        if new_kind and mem.get("kind") and new_kind != mem.get("kind"):
            continue
        ov = compute_term_overlap(new_statement, lower)
        if ov["jaccard"] >= 0.55 or (ov["shared_count"] >= 3 and ov["coverage_of_smaller"] >= 0.65):
            matches.append(mem)
    return matches


def sanitize_alternatives(raw: Any) -> list[dict[str, str]] | None:
    if not isinstance(raw, list):
        return None
    out: list[dict[str, str]] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        option = str(item.get("option") or "").strip()[:140]
        rejected = str(item.get("reasonRejected") or item.get("reason_rejected") or "").strip()[:220]
        if option:
            out.append({"option": option, "reasonRejected": rejected or "Not chosen"})
        if len(out) >= MEMORY_MAX_ALTERNATIVES:
            break
    return out or None
