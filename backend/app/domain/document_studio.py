"""1:1 port of convex/lib/document_studio_sanitize.ts and convex/documents.ts math helpers."""
from datetime import datetime, timezone
import html as html_lib
import re
from typing import Any

from app.domain.landing_sanitizer import sanitize_google_fonts, sanitize_safe_public_url

DOC_HTML_MAX_CHARS = 120_000
DOC_CSS_MAX_CHARS = 60_000
DOC_MAX_CUSTOM_MERGE_VALUES = 40
DOC_MAX_MERGE_KEY_LEN = 40
DOC_MAX_MERGE_VALUE_LEN = 400
DOC_MAX_ITEM_LOOP_ROWS = 500

VALID_LAYOUT_PRESETS = {
    "modern_quotation",
    "clean_invoice",
    "executive_proposal",
    "official_letterhead",
    "custom",
}

_MERGE_KEY_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9_]{0,39}$")
_SLOT_TOKEN_RE = re.compile(r"\{\{\s*([a-zA-Z][a-zA-Z0-9_]{0,39})\s*\}\}")
_ITEMS_LOOP_BLOCK_RE = re.compile(r"\{\{\s*#items\s*\}\}([\s\S]*?)\{\{\s*/items\s*\}\}")
_ITEMS_LOOP_MARKER_RE = re.compile(r"\{\{\s*[#/]items\s*\}\}")
_ITEM_ROW_TOKEN_RE = re.compile(
    r"\{\{\s*(itemIndex|itemNumber|itemName|itemUnit|itemQty|itemUnitPrice|itemTotal)\s*\}\}"
)
_ACCENT_HEX_RE = re.compile(r"^#[0-9a-fA-F]{3,8}$")
_RELATIVE_STORAGE_URL_RE = re.compile(r"^/api/storage/[A-Za-z0-9._-]+$")
_SAFE_LOCAL_FRAGMENT_RE = re.compile(r"^#[A-Za-z][A-Za-z0-9_-]{0,63}$")
_SAFE_RASTER_DATA_URI_RE = re.compile(
    r"^data:image/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$", re.IGNORECASE
)
_STYLE_BLOCK_RE = re.compile(r"<\s*style\b[^>]*>([\s\S]*?)<\s*/\s*style\s*>", re.IGNORECASE)
_DOCUMENT_BODY_RE = re.compile(r"<\s*body\b[^>]*>([\s\S]*?)<\s*/\s*body\s*>", re.IGNORECASE)
_DOCUMENT_SHELL_TAGS_RE = re.compile(
    r"<!doctype\b[^>]*>|<\s*head\b[^>]*>[\s\S]*?<\s*/\s*head\s*>|<\s*/?\s*(?:html|body|head)\b[^>]*>",
    re.IGNORECASE,
)
_BLOCKED_PAIRED_TAGS_RE = re.compile(
    r"<\s*(script|iframe|object|embed|applet|link|meta|base|style|noscript|foreignObject|"
    r"animate|animateTransform|animateMotion|set)\b[^>]*>[\s\S]*?<\s*/\s*\1\s*>",
    re.IGNORECASE,
)
_BLOCKED_SINGLE_TAGS_RE = re.compile(
    r"<\s*/?\s*(script|iframe|object|embed|applet|link|meta|base|style|noscript|foreignObject|"
    r"animate|animateTransform|animateMotion|set)\b[^>]*\/?>",
    re.IGNORECASE,
)
_EVENT_HANDLER_ATTR_RE = re.compile(
    r"[\s/]+on[a-z0-9_-]+\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", re.IGNORECASE
)
_SRCDOC_ATTR_RE = re.compile(
    r"[\s/]+srcdoc\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", re.IGNORECASE
)
_URI_ATTR_RE = re.compile(
    r"([\s/]+(?:href|src|xlink:href|action|formaction|poster|data)\s*=\s*)"
    r"(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))",
    re.IGNORECASE,
)
_IMG_TAG_RE = re.compile(r"<\s*img\b[^>]*>", re.IGNORECASE)
_USE_TAG_RE = re.compile(r"<\s*use\b[^>]*>", re.IGNORECASE)
_STYLE_ATTR_RE = re.compile(
    r"([\s/]+style\s*=\s*)(?:\"([^\"]*)\"|'([^']*)')", re.IGNORECASE
)
_CSS_URL_FN_RE = re.compile(r"url\s*\(\s*(?:\"([^\"]*)\"|'([^']*)'|([^)]*))\s*\)", re.IGNORECASE)
_CSS_DANGEROUS_EXPRS_RE = re.compile(
    r"(?:expression\s*\([^;\"}]*|(?<![a-z0-9-])behavior\s*:[^;\"}]*|@import\b[^;]*;?|"
    r"(?<![a-z0-9-])(?:javascript|vbscript)\s*:[^;\"}]*|"
    r"data\s*:\s*text/html[^;\"}]*|data\s*:\s*image/svg\+xml[^;\"}]*)",
    re.IGNORECASE,
)

BUILTIN_SLOT_KEYS = {
    "companyName", "companyTagline", "companyLogo", "companyLogoUrl", "companyAddress",
    "companyPhone", "companyEmail", "companyWebsite", "companyTaxId", "companyBankDetails",
    "signatureName", "signatureTitle", "accentColor", "docNumber", "docTitle", "docHeading",
    "issueDate", "validUntil", "status", "currency", "customerName", "customerCompany",
    "customerPhone", "customerEmail", "introText", "bodyText", "termsText", "footerNote",
    "subtotal", "discount", "taxRate", "taxAmount", "total", "itemsTable", "bankBlock",
    "signatureBlock",
}
ITEM_ROW_SLOT_KEYS = {
    "itemIndex", "itemNumber", "itemName", "itemUnit", "itemQty", "itemUnitPrice", "itemTotal"
}


def default_template_header_title(kind: str) -> str:
    return {
        "invoice": "INVOICE",
        "letter": "OFFICIAL LETTER",
        "proposal": "PROPOSAL",
    }.get(kind, "OFFICIAL QUOTATION")


def default_template_prefix(kind: str) -> str:
    return {"invoice": "INV", "letter": "LTR", "proposal": "PRP"}.get(kind, "QT")


def generate_doc_number_prefix(prefix: str) -> str:
    clean = re.sub(r"[^A-Z0-9]", "", (prefix or "DOC").upper())[:6] or "DOC"
    year = datetime.now(timezone.utc).year
    return f"{clean}-{year}-"


def format_doc_money(amount: float, currency: str = "IDR") -> str:
    safe_curr = (currency or "IDR").upper()
    val = float(amount) if amount is not None else 0.0
    if safe_curr == "IDR":
        return f"Rp {round(val):,}".replace(",", ".")
    return f"{safe_curr} {val:,.2f}"


def compute_document_totals(
    items: list[dict[str, Any]],
    discount: float = 0.0,
    tax_rate: float = 0.0,
) -> dict[str, Any]:
    normalized: list[dict[str, Any]] = []
    for item in items:
        qty = max(0.0, float(item.get("qty") or 0.0))
        unit_price = max(0.0, float(item.get("unit_price", item.get("unitPrice", 0.0)) or 0.0))
        total = round(qty * unit_price, 2)
        normalized.append(
            {
                "name": str(item.get("name") or "").strip()[:160],
                "qty": qty,
                "unit_price": unit_price,
                "total": total,
                **({"unit": str(item["unit"]).strip()[:32]} if item.get("unit") else {}),
            }
        )
    subtotal = round(sum(i["total"] for i in normalized), 2)
    safe_discount = max(0.0, min(subtotal, float(discount or 0.0)))
    taxable = max(0.0, subtotal - safe_discount)
    safe_tax_rate = max(0.0, min(100.0, float(tax_rate or 0.0)))
    tax_amount = round(taxable * (safe_tax_rate / 100.0), 2)
    grand_total = round(taxable + tax_amount, 2)
    return {
        "items": normalized,
        "subtotal": subtotal,
        "discount": safe_discount,
        "tax_rate": safe_tax_rate,
        "tax_amount": tax_amount,
        "total": grand_total,
    }


def render_cover_message(
    template_text: str,
    customer_name: str,
    doc_number: str,
    total_formatted: str,
    valid_until: str | None = None,
) -> str:
    return (
        (template_text or "")
        .replace("{{customerName}}", customer_name)
        .replace("{{docNumber}}", doc_number)
        .replace("{{total}}", total_formatted)
        .replace("{{validUntil}}", valid_until or "14 days")
    )


def escape_html(raw: object) -> str:
    return html_lib.escape(str("" if raw is None else raw), quote=True)


def escape_html_with_breaks(raw: object) -> str:
    return escape_html(raw).replace("\r\n", "\n").replace("\n", "<br />")


def _is_dangerous_uri(raw: str) -> bool:
    decoded = html_lib.unescape(raw or "")
    normalized = re.sub(r"[\x00-\x20]+", "", decoded).lower()
    return normalized.startswith(
        ("javascript:", "vbscript:", "data:text/html", "data:image/svg+xml", "data:application/xhtml")
    )


def sanitize_document_accent_color(raw: str | None) -> str:
    if not raw or not isinstance(raw, str):
        return "#2563eb"
    trimmed = raw.strip()
    return trimmed if _ACCENT_HEX_RE.match(trimmed) else "#2563eb"


def sanitize_document_image_url(raw: str | None) -> str | None:
    if not raw or not isinstance(raw, str):
        return None
    trimmed = raw.strip()
    if not trimmed or re.search(r"[\x00-\x1f\"'<>\\]", trimmed):
        return None
    lower = trimmed.lower()
    if lower.startswith(("javascript:", "vbscript:", "blob:", "data:image/svg", "data:text/")):
        return None
    if trimmed.startswith("/api/storage/"):
        if ".." in trimmed or not _RELATIVE_STORAGE_URL_RE.match(trimmed):
            return None
        return trimmed[:500]
    if lower.startswith("data:image/"):
        if len(trimmed) > 200_000:
            return None
        compact = re.sub(r"\s+", "", trimmed)
        return compact if _SAFE_RASTER_DATA_URI_RE.match(compact) else None
    return sanitize_safe_public_url(trimmed)


def sanitize_document_css(raw: str | None) -> str:
    if not raw or not isinstance(raw, str):
        return ""
    out = raw[:DOC_CSS_MAX_CHARS]
    prev = None
    while out != prev:
        prev = out
        out = re.sub(r"<\s*script\b[^>]*>[\s\S]*?<\s*/\s*script\s*>", "", out, flags=re.IGNORECASE)
        out = re.sub(r"<\s*/?\s*(?:style|script)\b[^>]*>?", "", out, flags=re.IGNORECASE)

    def _clean_url(m: re.Match[str]) -> str:
        target = (m.group(1) if m.group(1) is not None else (m.group(2) if m.group(2) is not None else (m.group(3) or ""))).strip()
        if _SAFE_LOCAL_FRAGMENT_RE.match(target):
            return f'url("{target}")'
        safe = sanitize_document_image_url(target)
        return f'url("{safe}")' if safe else "none"

    out = _CSS_URL_FN_RE.sub(_clean_url, out)
    prev = None
    while out != prev:
        prev = out
        out = _CSS_DANGEROUS_EXPRS_RE.sub("", out)
    return out.strip()


def sanitize_document_html(raw: str | None) -> str:
    if not raw or not isinstance(raw, str):
        return ""
    out = raw[:DOC_HTML_MAX_CHARS]
    prev = None
    while out != prev:
        prev = out
        out = _BLOCKED_PAIRED_TAGS_RE.sub("", out)
        out = _BLOCKED_SINGLE_TAGS_RE.sub("", out)
    out = _SRCDOC_ATTR_RE.sub("", out)
    out = _EVENT_HANDLER_ATTR_RE.sub("", out)

    def _clean_uri(m: re.Match[str]) -> str:
        prefix = m.group(1)
        val = m.group(2) if m.group(2) is not None else (m.group(3) if m.group(3) is not None else (m.group(4) or ""))
        if _is_dangerous_uri(val):
            return f'{prefix}"#"'
        return m.group(0)

    out = _URI_ATTR_RE.sub(_clean_uri, out)

    def _clean_use(m: re.Match[str]) -> str:
        def _sub(am: re.Match[str]) -> str:
            val = (am.group(2) or am.group(3) or am.group(4) or "").strip()
            if val.startswith("#") and not _is_dangerous_uri(val):
                return f'{am.group(1)}"{escape_html(val)}"'
            return ""
        return re.sub(
            r"([\s/]+(?:href|xlink:href)\s*=\s*)(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))",
            _sub,
            m.group(0),
            flags=re.IGNORECASE,
        )

    out = _USE_TAG_RE.sub(_clean_use, out)

    def _clean_img(m: re.Match[str]) -> str:
        def _sub(am: re.Match[str]) -> str:
            val = (am.group(2) or am.group(3) or am.group(4) or "").strip()
            if re.match(r"^\{\{\s*companyLogoUrl\s*\}\}$", val):
                return f'{am.group(1)}"{{{{companyLogoUrl}}}}"'
            safe = sanitize_document_image_url(val)
            return f'{am.group(1)}"{escape_html(safe)}"' if safe else ""
        return re.sub(
            r"([\s/]+src\s*=\s*)(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))",
            _sub,
            m.group(0),
            flags=re.IGNORECASE,
        )

    out = _IMG_TAG_RE.sub(_clean_img, out)

    def _clean_style(m: re.Match[str]) -> str:
        raw_style = m.group(2) if m.group(2) is not None else (m.group(3) or "")
        cleaned = sanitize_document_css(raw_style).replace('"', "'").strip()
        return f'{m.group(1)}"{cleaned}"' if cleaned else ""

    out = _STYLE_ATTR_RE.sub(_clean_style, out)
    return out.strip()


def extract_and_sanitize_document_html_and_css(
    raw_html: str | None,
    raw_css: str | None = None,
) -> dict[str, str]:
    style_chunks: list[str] = []
    without_styles = ""
    if raw_html and isinstance(raw_html, str):
        def _collect(m: re.Match[str]) -> str:
            chunk = sanitize_document_css(m.group(1))
            if chunk:
                style_chunks.append(chunk)
            return ""
        without_styles = _STYLE_BLOCK_RE.sub(_collect, raw_html[:DOC_HTML_MAX_CHARS])
    body_match = _DOCUMENT_BODY_RE.search(without_styles)
    unwrapped = body_match.group(1) if body_match else _DOCUMENT_SHELL_TAGS_RE.sub("", without_styles)
    html = sanitize_document_html(unwrapped)
    explicit_css = sanitize_document_css(raw_css)
    css = "\n\n".join(c for c in ("\n\n".join(style_chunks), explicit_css) if c)[:DOC_CSS_MAX_CHARS]
    return {"html": html, "css": css}


def sanitize_document_google_fonts(raw: object) -> list[str]:
    return sanitize_google_fonts(raw)


def sanitize_layout_preset(raw: str | None) -> str:
    if not raw or not isinstance(raw, str):
        return "custom"
    t = raw.strip()
    return t if t in VALID_LAYOUT_PRESETS else "custom"


def sanitize_sample_merge_values(raw: object) -> list[dict[str, str]]:
    if not isinstance(raw, list):
        return []
    ordered: list[str] = []
    values: dict[str, str] = {}
    for item in raw:
        if not isinstance(item, dict):
            continue
        k_raw = item.get("key")
        if not isinstance(k_raw, str):
            continue
        key = k_raw.strip()[:DOC_MAX_MERGE_KEY_LEN]
        if not _MERGE_KEY_RE.match(key):
            continue
        val = item.get("value") if isinstance(item.get("value"), str) else ""
        if key not in values:
            if len(ordered) >= DOC_MAX_CUSTOM_MERGE_VALUES:
                continue
            ordered.append(key)
        values[key] = val[:DOC_MAX_MERGE_VALUE_LEN]
    return [{"key": k, "value": values[k]} for k in ordered]


def extract_custom_merge_keys(html: str) -> list[str]:
    if not html:
        return []
    stripped = _ITEMS_LOOP_MARKER_RE.sub("", html)
    out: list[str] = []
    seen: set[str] = set()
    for m in _SLOT_TOKEN_RE.finditer(stripped):
        key = m.group(1)
        if key in BUILTIN_SLOT_KEYS or key in ITEM_ROW_SLOT_KEYS or key in seen:
            continue
        seen.add(key)
        out.append(key)
        if len(out) >= DOC_MAX_CUSTOM_MERGE_VALUES:
            break
    return out


def build_safe_items_table_html(doc: dict[str, Any]) -> str:
    items = doc.get("items") or []
    if doc.get("kind") == "letter" or not items:
        return ""
    currency = doc.get("currency") or "IDR"
    rows: list[str] = []
    for item in items:
        unit_price = item.get("unit_price", item.get("unitPrice", 0))
        unit_html = f' <span class="doc-item-unit">({escape_html(item["unit"])})</span>' if item.get("unit") else ""
        rows.append(
            f"<tr>"
            f'<td class="doc-col-item">{escape_html(item.get("name"))}{unit_html}</td>'
            f'<td class="doc-col-qty">{escape_html(item.get("qty", 0))}</td>'
            f'<td class="doc-col-num">{escape_html(format_doc_money(unit_price, currency))}</td>'
            f'<td class="doc-col-num doc-col-total">{escape_html(format_doc_money(item.get("total", 0), currency))}</td>'
            f"</tr>"
        )
    discount_val = float(doc.get("discount") or 0.0)
    discount_row = (
        f'<div class="doc-total-row"><span>Discount</span><span>-{escape_html(format_doc_money(discount_val, currency))}</span></div>'
        if discount_val > 0
        else ""
    )
    tax_rate = doc.get("tax_rate", doc.get("taxRate", 0))
    return (
        '<div class="doc-items-wrap">'
        '<table class="doc-items-table"><thead><tr>'
        '<th class="doc-col-item">Description</th><th class="doc-col-qty">Qty</th>'
        '<th class="doc-col-num">Unit Price</th><th class="doc-col-num">Amount</th>'
        f"</tr></thead><tbody>{''.join(rows)}</tbody></table>"
        '<div class="doc-totals-wrap">'
        f'<div class="doc-total-row"><span>Subtotal</span><span>{escape_html(format_doc_money(doc.get("subtotal", 0), currency))}</span></div>'
        f"{discount_row}"
        f'<div class="doc-total-row"><span>Tax ({escape_html(tax_rate)}%)</span><span>{escape_html(format_doc_money(doc.get("tax_amount", doc.get("taxAmount", 0)), currency))}</span></div>'
        f'<div class="doc-total-row doc-total-grand"><span>Total</span><span>{escape_html(format_doc_money(doc.get("total", 0), currency))}</span></div>'
        "</div></div>"
    )


def render_document_html(
    html: str,
    css: str,
    doc: dict[str, Any],
    brand_kit: dict[str, Any],
    custom_values: list[dict[str, str]] | dict[str, str] | None = None,
) -> dict[str, Any]:
    cleaned = extract_and_sanitize_document_html_and_css(html, css)
    accent = sanitize_document_accent_color(brand_kit.get("accent_color"))
    company_name = (brand_kit.get("company_name") or "Your Company").strip()
    logo_url = sanitize_document_image_url(
        brand_kit.get("logo_light_url") or brand_kit.get("logo_url") or brand_kit.get("logo_dark_url")
    )
    currency = (doc.get("currency") or "IDR").upper()
    kind = doc.get("kind") or "quotation"
    bank_raw = (brand_kit.get("bank_details") or "").strip()
    signer = (brand_kit.get("signature_name") or company_name).strip()
    signer_title = (brand_kit.get("signature_title") or "").strip()

    slots: dict[str, str] = {
        "companyName": escape_html(company_name),
        "companyTagline": escape_html(brand_kit.get("tagline") or ""),
        "companyLogo": (
            f'<img class="doc-logo" src="{escape_html(logo_url)}" alt="{escape_html(company_name)}" />'
            if logo_url
            else f'<div class="doc-logo-fallback">{escape_html(company_name[:1].upper() or "C")}</div>'
        ),
        "companyLogoUrl": escape_html(logo_url) if logo_url else "",
        "companyAddress": escape_html_with_breaks(brand_kit.get("address") or ""),
        "companyPhone": escape_html(brand_kit.get("phone") or ""),
        "companyEmail": escape_html(brand_kit.get("email") or ""),
        "companyWebsite": escape_html(brand_kit.get("website") or ""),
        "companyTaxId": escape_html(brand_kit.get("tax_id") or ""),
        "companyBankDetails": escape_html_with_breaks(bank_raw),
        "signatureName": escape_html(signer),
        "signatureTitle": escape_html(signer_title),
        "accentColor": escape_html(accent),
        "docNumber": escape_html(doc.get("doc_number") or ""),
        "docTitle": escape_html(doc.get("title") or ""),
        "docHeading": escape_html(doc.get("header_title") or default_template_header_title(kind)),
        "issueDate": escape_html(str(doc.get("created_at") or "")[:10]),
        "validUntil": escape_html(doc.get("valid_until") or ""),
        "status": escape_html(str(doc.get("status") or "draft").replace("_", " ").title()),
        "currency": escape_html(currency),
        "customerName": escape_html(doc.get("customer_name") or ""),
        "customerCompany": escape_html(doc.get("customer_company") or ""),
        "customerPhone": escape_html(doc.get("customer_phone") or ""),
        "customerEmail": escape_html(doc.get("customer_email") or ""),
        "introText": escape_html_with_breaks(doc.get("intro_text") or ""),
        "bodyText": escape_html_with_breaks(doc.get("body_text") or ""),
        "termsText": escape_html_with_breaks(doc.get("terms_text") or ""),
        "footerNote": escape_html_with_breaks(doc.get("footer_note") or ""),
        "subtotal": escape_html(format_doc_money(doc.get("subtotal", 0), currency)),
        "discount": escape_html(format_doc_money(doc.get("discount", 0), currency)),
        "taxRate": escape_html(f"{doc.get('tax_rate', 0)}%"),
        "taxAmount": escape_html(format_doc_money(doc.get("tax_amount", 0), currency)),
        "total": escape_html(format_doc_money(doc.get("total", 0), currency)),
        "itemsTable": build_safe_items_table_html(doc),
        "bankBlock": (
            f'<div class="doc-bank-block"><div class="doc-bank-label">Payment Details</div>'
            f'<div class="doc-bank-value">{escape_html_with_breaks(bank_raw)}</div></div>'
            if bank_raw
            else ""
        ),
        "signatureBlock": (
            '<div class="doc-signature-block"><div class="doc-signature-line"></div>'
            f'<div class="doc-signature-name">{escape_html(signer)}</div>'
            + (f'<div class="doc-signature-title">{escape_html(signer_title)}</div>' if signer_title else "")
            + "</div>"
        ),
    }

    custom_map: dict[str, str] = {}
    if isinstance(custom_values, list):
        for entry in sanitize_sample_merge_values(custom_values):
            custom_map[entry["key"]] = entry["value"]
    elif isinstance(custom_values, dict):
        for k, v in custom_values.items():
            if _MERGE_KEY_RE.match(k.strip()):
                custom_map[k.strip()] = str(v)[:DOC_MAX_MERGE_VALUE_LEN]

    items = doc.get("items") or []

    def _expand_loop(m: re.Match[str]) -> str:
        row_tpl = m.group(1)
        if kind == "letter" or not items:
            return ""
        chunks: list[str] = []
        for idx, item in enumerate(items[:DOC_MAX_ITEM_LOOP_ROWS]):
            up = item.get("unit_price", item.get("unitPrice", 0))
            row_vals = {
                "itemIndex": escape_html(str(idx + 1)),
                "itemNumber": escape_html(str(idx + 1).zfill(2)),
                "itemName": escape_html(item.get("name") or ""),
                "itemUnit": escape_html(item.get("unit") or ""),
                "itemQty": escape_html(str(item.get("qty", 0))),
                "itemUnitPrice": escape_html(format_doc_money(up, currency)),
                "itemTotal": escape_html(format_doc_money(item.get("total", 0), currency)),
            }
            chunks.append(_ITEM_ROW_TOKEN_RE.sub(lambda rm: row_vals.get(rm.group(1), ""), row_tpl))
        return "\n".join(chunks)

    missing_keys: list[str] = []
    seen_missing: set[str] = set()

    def _replace_slot(m: re.Match[str]) -> str:
        key = m.group(1)
        if key in slots:
            return slots[key]
        if key in custom_map and custom_map[key]:
            return escape_html(custom_map[key])
        if key not in seen_missing:
            seen_missing.add(key)
            missing_keys.append(key)
        return ""

    rendered = _ITEMS_LOOP_BLOCK_RE.sub(_expand_loop, cleaned["html"])
    rendered = _SLOT_TOKEN_RE.sub(_replace_slot, rendered)
    return {
        "html": rendered,
        "css": cleaned["css"],
        "accent_color": accent,
        "missing_custom_keys": missing_keys,
    }
