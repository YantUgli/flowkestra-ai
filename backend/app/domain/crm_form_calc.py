"""1:1 port of convex/lib/crm_form_calc.ts."""
from __future__ import annotations

import json
import math
import re
from typing import Any

_HEX_COLOR_RE = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")
_DANGEROUS_TAG_RE = re.compile(
    r"<\s*(script|iframe|object|embed|link|meta|base|style)\b[^>]*>[\s\S]*?<\s*/\s*\1\s*>"
    r"|<\s*(script|iframe|object|embed|link|meta|base|style)\b[^>]*\/?>",
    flags=re.IGNORECASE,
)
_INLINE_HANDLER_RE = re.compile(
    r"""\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)""",
    flags=re.IGNORECASE,
)
_JS_URI_ATTR_RE = re.compile(
    r"""(href|src|xlink:href|action|formaction)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text/html)[^"]*"|'\s*(?:javascript|vbscript|data:text/html)[^']*')""",
    flags=re.IGNORECASE,
)
_CSS_STYLE_TAG_RE = re.compile(r"<\s*/?\s*style\b[^>]*>", flags=re.IGNORECASE)
_CSS_IMPORT_RE = re.compile(r"@import\b[^;]*;?", flags=re.IGNORECASE)
_CSS_EXPR_RE = re.compile(r"expression\s*\([^)]*\)", flags=re.IGNORECASE)
_CSS_JS_URL_RE = re.compile(r"""url\s*\(\s*['"]?\s*(?:javascript|vbscript):[^)]*\)""", flags=re.IGNORECASE)


def normalize_hex_color(raw: str | None, fallback: str = "#10b981") -> str:
    trimmed = (raw or "").strip()
    return trimmed if _HEX_COLOR_RE.match(trimmed) else fallback


def format_currency_amount(amount: float, currency: str = "IDR") -> str:
    safe_currency = (currency or "IDR").strip().upper() or "IDR"
    rounded = int(round(amount))
    if safe_currency == "IDR":
        return f"Rp {rounded:,}".replace(",", ".")
    return f"{safe_currency} {rounded:,}"


def parse_checkbox_selections(raw: Any) -> list[str]:
    if isinstance(raw, list):
        return [str(v).strip() for v in raw if isinstance(v, str) and v.strip()]
    if not isinstance(raw, str):
        return []
    trimmed = raw.strip()
    if not trimmed:
        return []
    if trimmed.startswith("[") and trimmed.endswith("]"):
        try:
            parsed = json.loads(trimmed)
            if isinstance(parsed, list):
                return [str(v).strip() for v in parsed if isinstance(v, str) and v.strip()]
        except json.JSONDecodeError:
            pass
    return [s.strip() for s in re.split(r"\s*(?:\|\||,)\s*", trimmed) if s.strip()]


def calculate_form_quote(
    fields: list[dict[str, Any]],
    design: dict[str, Any] | None,
    values: dict[str, Any],
) -> dict[str, Any]:
    design = design or {}
    currency = str(design.get("currency") or "IDR").strip().upper() or "IDR"
    has_pricing_fields = any(
        (f.get("pricingMode") or f.get("pricing_mode") or "none") != "none"
        for f in fields
    )
    raw_base = design.get("basePrice", design.get("base_price"))
    base_price = float(raw_base) if isinstance(raw_base, (int, float)) and math.isfinite(raw_base) and raw_base > 0 else 0.0
    enabled = design.get("mode") == "quote_calculator" or has_pricing_fields or base_price > 0

    if not enabled:
        return {
            "enabled": False,
            "currency": currency,
            "total": 0,
            "minTotal": 0,
            "maxTotal": 0,
            "breakdown": [],
        }

    breakdown: list[dict[str, Any]] = []
    subtotal = base_price
    if subtotal > 0:
        breakdown.append({"label": "Base package", "amount": subtotal})

    multipliers: list[dict[str, Any]] = []

    for field in fields:
        mode = field.get("pricingMode") or field.get("pricing_mode") or "none"
        if mode == "none":
            continue
        fid = str(field.get("id", ""))
        raw_val = values.get(fid)
        if raw_val is None or raw_val == "":
            raw_val = field.get("defaultValue", field.get("default_value"))
        if raw_val is None or raw_val == "":
            continue

        label = str(field.get("label", fid))
        if mode == "per_unit":
            try:
                qty = float(raw_val)
            except (TypeError, ValueError):
                continue
            raw_unit_price = field.get("unitPrice", field.get("unit_price", 0))
            unit_price = float(raw_unit_price) if isinstance(raw_unit_price, (int, float)) and math.isfinite(raw_unit_price) else 0.0
            if math.isfinite(qty) and qty > 0 and unit_price > 0:
                line_amount = qty * unit_price
                subtotal += line_amount
                unit_label = str(field.get("unitLabel") or field.get("unit_label") or "").strip()
                unit_suffix = f" {unit_label}" if unit_label else ""
                qty_str = str(int(qty)) if qty.is_integer() else str(qty)
                breakdown.append(
                    {
                        "label": label,
                        "amount": line_amount,
                        "detail": f"{qty_str}{unit_suffix} x {format_currency_amount(unit_price, currency)}",
                    }
                )
            continue

        option_prices = field.get("optionPrices") or field.get("option_prices") or {}
        if not isinstance(option_prices, dict) or not option_prices:
            continue

        if field.get("type") == "checkbox":
            selected_list = parse_checkbox_selections(raw_val)
            for opt in selected_list:
                opt_price = option_prices.get(opt)
                if not isinstance(opt_price, (int, float)) or not math.isfinite(opt_price):
                    continue
                if mode == "fixed_option":
                    subtotal += float(opt_price)
                    breakdown.append({"label": label, "amount": float(opt_price), "detail": opt})
                elif mode == "multiplier" and opt_price > 0:
                    multipliers.append({"label": label, "factor": float(opt_price), "option": opt})
            continue

        str_val = str(raw_val).strip()
        if not str_val:
            continue
        price_val = option_prices.get(str_val)
        if not isinstance(price_val, (int, float)) or not math.isfinite(price_val):
            continue
        if mode == "fixed_option":
            subtotal += float(price_val)
            breakdown.append({"label": label, "amount": float(price_val), "detail": str_val})
        elif mode == "multiplier" and price_val > 0:
            multipliers.append({"label": label, "factor": float(price_val), "option": str_val})

    total_float = subtotal
    for m in multipliers:
        before = total_float
        total_float = before * m["factor"]
        breakdown.append(
            {
                "label": f"{m['label']} ({m['option']})",
                "amount": total_float - before,
                "detail": f"x{m['factor']}",
            }
        )

    total = max(0, int(round(total_float)))
    raw_pct = design.get("estimateRangePercent", design.get("estimate_range_percent", 0))
    range_pct = min(50.0, max(0.0, float(raw_pct))) if isinstance(raw_pct, (int, float)) and math.isfinite(raw_pct) else 0.0
    min_total = max(0, int(round(total * (1 - range_pct / 100.0)))) if range_pct > 0 else total
    max_total = max(0, int(round(total * (1 + range_pct / 100.0)))) if range_pct > 0 else total

    return {
        "enabled": True,
        "currency": currency,
        "total": total,
        "minTotal": min_total,
        "maxTotal": max_total,
        "breakdown": breakdown,
    }


def format_quote_estimate_text(quote: dict[str, Any]) -> str:
    if not quote.get("enabled") or (quote.get("total") or 0) <= 0:
        return ""
    currency = str(quote.get("currency") or "IDR")
    if quote.get("minTotal", 0) < quote.get("maxTotal", 0):
        return f"{format_currency_amount(quote['minTotal'], currency)} - {format_currency_amount(quote['maxTotal'], currency)}"
    return format_currency_amount(quote["total"], currency)


def sanitize_raw_custom_html(val: Any) -> str | None:
    if not isinstance(val, str):
        return None
    cleaned = _DANGEROUS_TAG_RE.sub("", val)
    cleaned = _INLINE_HANDLER_RE.sub("", cleaned)
    cleaned = _JS_URI_ATTR_RE.sub(r'\1="#"', cleaned)
    return cleaned.strip()[:24_000]


def sanitize_raw_custom_css(val: Any) -> str | None:
    if not isinstance(val, str):
        return None
    cleaned = _CSS_STYLE_TAG_RE.sub("", val)
    cleaned = _CSS_IMPORT_RE.sub("", cleaned)
    cleaned = _CSS_EXPR_RE.sub("", cleaned)
    cleaned = _CSS_JS_URL_RE.sub("none", cleaned)
    return cleaned.strip()[:12_000]
