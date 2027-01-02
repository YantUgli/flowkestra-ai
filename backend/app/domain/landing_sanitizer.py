"""1:1 port of convex/lib/landing_slug.ts and convex/lib/landing_html_sanitize.ts."""
import ipaddress
import re
from urllib.parse import urlparse

MAX_LANDING_SLUG_LENGTH = 80
MAX_BUSINESS_PREFIX_LENGTH = 32

_STYLE_BLOCK_RE = re.compile(r"<\s*style\b[^>]*>([\s\S]*?)<\s*/\s*style\s*>", re.IGNORECASE)
_DOCUMENT_BODY_RE = re.compile(r"<\s*body\b[^>]*>([\s\S]*?)<\s*/\s*body\s*>", re.IGNORECASE)
_DOCUMENT_SHELL_TAGS_RE = re.compile(
    r"<!doctype\b[^>]*>|<\s*head\b[^>]*>[\s\S]*?<\s*/\s*head\s*>|<\s*/?\s*(?:html|body|head)\b[^>]*>",
    re.IGNORECASE,
)
_BLOCKED_PAIRED_TAGS_RE = re.compile(
    r"<\s*(script|iframe|object|embed|applet|link|meta|base|style|noscript)\b[^>]*>[\s\S]*?<\s*/\s*\1\s*>",
    re.IGNORECASE,
)
_BLOCKED_SINGLE_TAGS_RE = re.compile(
    r"<\s*/?\s*(script|iframe|object|embed|applet|link|meta|base|style|noscript)\b[^>]*\/?>",
    re.IGNORECASE,
)
_EVENT_HANDLER_ATTR_RE = re.compile(
    r"\s+on[a-z0-9_-]+\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", re.IGNORECASE
)
_SRCDOC_ATTR_RE = re.compile(
    r"\s+srcdoc\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", re.IGNORECASE
)
_DANGEROUS_URI_ATTR_RE = re.compile(
    r"(href|src|xlink:href|action|formaction|poster|data)\s*=\s*(?:"
    r"\"\s*(?:javascript|vbscript|data:text/html)[^\"]*\"|"
    r"'\s*(?:javascript|vbscript|data:text/html)[^']*'|"
    r"[^\s>]*(?:javascript|vbscript):[^\s>]*)",
    re.IGNORECASE,
)
_STYLE_ATTR_RE = re.compile(r"\s+style\s*=\s*(?:\"([^\"]*)\"|'([^']*)')", re.IGNORECASE)
_CSS_DANGEROUS_EXPRS_RE = re.compile(
    r"(?:expression\s*\([^;\"}]*|(?<![a-z0-9-])behavior\s*:[^;\"}]*|"
    r"url\s*\(\s*['\"]?\s*(?:javascript|vbscript|data:text/html)[^;\"}]*|"
    r"(?:javascript|vbscript)\s*:[^;\"}]*|data:text/html[^;\"}]*|@import\b[^;]*;?)",
    re.IGNORECASE,
)
_GOOGLE_FONT_RE = re.compile(r"^[a-zA-Z0-9\s-]{2,40}$")
_PRIVATE_HOST_RE = re.compile(r"^(localhost|.*\.(local|internal|localdomain))$", re.IGNORECASE)


def slugify_landing_segment(raw: str, max_len: int = 48) -> str:
    cleaned = re.sub(r"[^a-z0-9-]+", "-", (raw or "").strip().lower())
    cleaned = re.sub(r"-{2,}", "-", cleaned).strip("-")
    return cleaned[:max_len].rstrip("-")


def build_business_slug_prefix(business_name: str | None) -> str:
    if not business_name:
        return ""
    cleaned = slugify_landing_segment(business_name, MAX_BUSINESS_PREFIX_LENGTH)
    return cleaned if len(cleaned) >= 2 else ""


def build_business_prefixed_landing_slug(raw_page_part: str, business_name: str | None = None) -> str:
    prefix = build_business_slug_prefix(business_name)
    cleaned_page = slugify_landing_segment(raw_page_part, MAX_LANDING_SLUG_LENGTH)
    if not prefix:
        return cleaned_page or "landing-page"
    page_part = cleaned_page
    if page_part == prefix:
        page_part = ""
    elif page_part.startswith(f"{prefix}-"):
        page_part = page_part[len(prefix) + 1 :].lstrip("-")
    max_page_len = max(8, MAX_LANDING_SLUG_LENGTH - len(prefix) - 1)
    trimmed_page = page_part[:max_page_len].rstrip("-")
    return f"{prefix}-{trimmed_page}" if trimmed_page else f"{prefix}-page"


def extract_landing_slug_parts(full_slug: str, business_name: str | None = None) -> dict:
    prefix = build_business_slug_prefix(business_name)
    cleaned = slugify_landing_segment(full_slug, MAX_LANDING_SLUG_LENGTH)
    if not prefix:
        return {"prefix": "", "page_part": cleaned, "has_business_prefix": False}
    if cleaned == prefix:
        return {"prefix": prefix, "page_part": "", "has_business_prefix": True}
    if cleaned.startswith(f"{prefix}-"):
        return {
            "prefix": prefix,
            "page_part": cleaned[len(prefix) + 1 :],
            "has_business_prefix": True,
        }
    return {"prefix": prefix, "page_part": cleaned, "has_business_prefix": False}


def append_numeric_slug_suffix(base_slug: str, attempt: int) -> str:
    suffix = f"-{attempt}"
    max_base = max(2, MAX_LANDING_SLUG_LENGTH - len(suffix))
    return f"{base_slug[:max_base].rstrip('-')}{suffix}"


def _is_private_ip(host: str) -> bool:
    try:
        ip = ipaddress.ip_address(host.strip("[]"))
        return ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved
    except ValueError:
        return False


def sanitize_safe_public_url(raw: str | None) -> str | None:
    if not raw or not isinstance(raw, str):
        return None
    try:
        parsed = urlparse(raw.strip())
    except ValueError:
        return None
    if parsed.scheme.lower() != "https" or parsed.username or parsed.password:
        return None
    host = (parsed.hostname or "").lower()
    if not host or "." not in host or _PRIVATE_HOST_RE.match(host):
        return None
    if host.startswith("[") or _is_private_ip(host):
        return None
    return parsed.geturl()[:500]


def sanitize_landing_css(raw: str | None) -> str:
    if not raw or not isinstance(raw, str):
        return ""
    out = raw[:80_000]
    out = re.sub(r"<\s*script\b[^>]*>[\s\S]*?<\s*/\s*script\s*>", "", out, flags=re.IGNORECASE)
    out = re.sub(r"<\s*/?\s*(?:style|script)\b[^>]*>?", "", out, flags=re.IGNORECASE)
    prev = None
    while out != prev:
        prev = out
        out = _CSS_DANGEROUS_EXPRS_RE.sub("", out)
    return out.strip()


def sanitize_landing_html(raw: str | None) -> str:
    if not raw or not isinstance(raw, str):
        return ""
    out = raw[:180_000]
    prev = None
    while out != prev:
        prev = out
        out = _BLOCKED_PAIRED_TAGS_RE.sub("", out)
        out = _BLOCKED_SINGLE_TAGS_RE.sub("", out)
    out = _SRCDOC_ATTR_RE.sub("", out)
    out = _EVENT_HANDLER_ATTR_RE.sub("", out)
    out = _DANGEROUS_URI_ATTR_RE.sub(r'\1="#"', out)

    def _clean_style(match: re.Match[str]) -> str:
        val = (match.group(1) if match.group(1) is not None else (match.group(2) or ""))
        cleaned = _CSS_DANGEROUS_EXPRS_RE.sub("", val).strip()
        return f' style="{cleaned.replace(chr(34), chr(39))}"' if cleaned else ""

    out = _STYLE_ATTR_RE.sub(_clean_style, out)
    return out.strip()


def extract_inline_style_blocks(raw: str | None) -> tuple[str, str]:
    if not raw or not isinstance(raw, str):
        return "", ""
    bounded = raw[:180_000]
    chunks: list[str] = []

    def _collect(match: re.Match[str]) -> str:
        cleaned = sanitize_landing_css(match.group(1))
        if cleaned:
            chunks.append(cleaned)
        return ""

    without_styles = _STYLE_BLOCK_RE.sub(_collect, bounded)
    return without_styles, sanitize_landing_css("\n\n".join(chunks))


def extract_and_sanitize_landing_html_and_css(
    raw_html: str | None,
    raw_css: str | None = None,
) -> dict[str, str]:
    without_styles, extracted_css = extract_inline_style_blocks(raw_html)
    body_match = _DOCUMENT_BODY_RE.search(without_styles)
    unwrapped = body_match.group(1) if body_match else _DOCUMENT_SHELL_TAGS_RE.sub("", without_styles)
    html = sanitize_landing_html(unwrapped)
    explicit_css = sanitize_landing_css(raw_css)
    css = "\n\n".join(part for part in (extracted_css, explicit_css) if part)
    return {"html": html, "css": css}


def sanitize_google_fonts(raw: object) -> list[str]:
    if not isinstance(raw, list):
        return []
    clean: list[str] = []
    seen: set[str] = set()
    for item in raw:
        if not isinstance(item, str):
            continue
        trimmed = re.sub(r"\s+", " ", item.strip())
        if not _GOOGLE_FONT_RE.match(trimmed):
            continue
        key = trimmed.lower()
        if key in seen:
            continue
        seen.add(key)
        clean.append(trimmed)
        if len(clean) >= 4:
            break
    return clean
