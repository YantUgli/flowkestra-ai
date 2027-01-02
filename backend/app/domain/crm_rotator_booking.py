"""Pure helpers for WA rotators, slugs, wa.me links, and booking slot generation.

Ports logic from convex/crm_intake.ts and convex/crm_bookings.ts.
"""
from __future__ import annotations

import random
import re
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote

from fastapi import HTTPException


def clean_slug(raw: str, *, min_len: int = 2, max_len: int = 80) -> str:
    normalized = re.sub(r"[^a-z0-9-]+", "-", (raw or "").strip().lower())
    normalized = re.sub(r"-{2,}", "-", normalized).strip("-")
    if len(normalized) < min_len:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "BAD_REQUEST",
                "message": f"Slug must contain at least {min_len} alphanumeric characters",
            },
        )
    if len(normalized) > max_len:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "BAD_REQUEST",
                "message": f"Slug must be {max_len} characters or fewer",
            },
        )
    return normalized


def build_wa_url(phone: str, text: str | None = None) -> str:
    digits = re.sub(r"\D", "", phone or "")
    base = f"https://wa.me/{digits}"
    if text and text.strip():
        return f"{base}?text={quote(text.strip(), safe='')}"
    return base


def apply_rotator_template(
    template: str | None,
    *,
    oname: str = "",
    company_number: str = "",
    utm_source: str = "",
    utm_medium: str = "",
    utm_campaign: str = "",
) -> str | None:
    if not template or not template.strip():
        return None
    out = re.sub(r"\[oname\]", oname, template, flags=re.IGNORECASE)
    out = re.sub(r"\[company_number\]", company_number, out, flags=re.IGNORECASE)
    out = re.sub(r"\[onumber\]", company_number, out, flags=re.IGNORECASE)
    out = re.sub(r"\[utm_source\]", utm_source, out, flags=re.IGNORECASE)
    out = re.sub(r"\[utm_medium\]", utm_medium, out, flags=re.IGNORECASE)
    out = re.sub(r"\[utm_campaign\]", utm_campaign, out, flags=re.IGNORECASE)
    return out.strip()


def pick_rotator_operator(
    operators: list[dict[str, Any]],
    mode: str,
    next_index: int = 0,
    *,
    rng: random.Random | None = None,
) -> tuple[dict[str, Any], int]:
    active_ops = [op for op in (operators or []) if op.get("active", True) is not False and op.get("phone")]
    if not active_ops:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "No active operators configured for this rotator"},
        )
    count = len(active_ops)
    if mode == "random":
        chosen_idx = (rng or random).randrange(count)
        return active_ops[chosen_idx], next_index
    if mode == "sequential":
        chosen_idx = min(max(0, next_index), count - 1)
        next_after = chosen_idx + 1 if chosen_idx + 1 < count else 0
        return active_ops[chosen_idx], next_after
    # round_robin (default)
    chosen_idx = max(0, next_index) % count
    next_after = (chosen_idx + 1) % count
    return active_ops[chosen_idx], next_after


def parse_hm(hm: str) -> int:
    parts = (hm or "09:00").split(":")
    try:
        h = min(23, max(0, int(parts[0])))
        m = min(59, max(0, int(parts[1]) if len(parts) > 1 else 0))
    except ValueError:
        return 9 * 60
    return h * 60 + m


def format_hm(total_minutes: int) -> str:
    clamped = max(0, min(23 * 60 + 59, int(total_minutes)))
    return f"{clamped // 60:02d}:{clamped % 60:02d}"


def _build_utc_dt_from_local(date_str: str, minutes_from_midnight: int, tz_offset_minutes: int) -> datetime:
    y, mo, d = (int(x) for x in date_str.split("-"))
    utc_midnight = datetime(y, mo, d, tzinfo=timezone.utc)
    return utc_midnight + timedelta(minutes=minutes_from_midnight - tz_offset_minutes)


def _parse_iso_dt(raw: str) -> datetime | None:
    try:
        s = (raw or "").strip()
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def generate_booking_slots_for_date(
    *,
    date_str: str,
    duration_minutes: int,
    buffer_minutes: int,
    working_days: list[int],
    start_time: str,
    end_time: str,
    blocked_dates: list[str] | None,
    tz_offset_minutes: int,
    existing_bookings: list[dict[str, Any]],
    calendar_slots: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", (date_str or "").strip()):
        return []
    try:
        y, mo, d = (int(x) for x in date_str.split("-"))
        target_date = datetime(y, mo, d, tzinfo=timezone.utc)
    except ValueError:
        return []

    if date_str in (blocked_dates or []):
        return []

    # Convex working_days uses JS Date.getDay(): 0=Sun..6=Sat.
    js_dow = (target_date.weekday() + 1) % 7
    active_bookings = [
        b for b in existing_bookings if b.get("status") != "cancelled"
    ]

    def _overlaps_booking(start_dt: datetime, end_dt: datetime) -> bool:
        for b in active_bookings:
            b_start = _parse_iso_dt(str(b.get("start_at", "")))
            b_end = _parse_iso_dt(str(b.get("end_at", "")))
            if b_start and b_end and start_dt < b_end and end_dt > b_start:
                return True
        return False

    results: list[dict[str, Any]] = []

    # Check if any blocked calendar slot covers the whole date.
    for slot in (calendar_slots or []):
        if slot.get("status") != "active" or slot.get("kind") != "blocked":
            continue
        if slot.get("recurrence") == "single" and slot.get("date") == date_str and slot.get("all_day"):
            return []

    # Include class_program slots scheduled on this date.
    for slot in (calendar_slots or []):
        if slot.get("status") != "active" or slot.get("kind") != "class_program":
            continue
        matches = False
        if slot.get("recurrence") == "single" and slot.get("date") == date_str:
            matches = True
        elif slot.get("recurrence") == "weekly" and js_dow in (slot.get("days_of_week") or []):
            until = slot.get("until_date")
            if not until or date_str <= until:
                matches = True
        if not matches:
            continue
        s_mins = parse_hm(str(slot.get("start_time") or "09:00"))
        e_mins = parse_hm(str(slot.get("end_time") or "10:00"))
        if e_mins <= s_mins:
            continue
        s_dt = _build_utc_dt_from_local(date_str, s_mins, tz_offset_minutes)
        e_dt = _build_utc_dt_from_local(date_str, e_mins, tz_offset_minutes)
        cap = int(slot.get("capacity") or 10)
        taken = sum(
            1
            for b in active_bookings
            if b.get("calendar_slot_id") == slot.get("id")
            and (bs := _parse_iso_dt(str(b.get("start_at", "")))) is not None
            and (be := _parse_iso_dt(str(b.get("end_at", "")))) is not None
            and s_dt < be
            and e_dt > bs
        )
        rem = max(0, cap - taken)
        results.append(
            {
                "start_at": s_dt.isoformat().replace("+00:00", "Z"),
                "end_at": e_dt.isoformat().replace("+00:00", "Z"),
                "label": f"{format_hm(s_mins)} - {format_hm(e_mins)} ({slot.get('title', 'Program')})",
                "available": rem > 0,
                "remaining_seats": rem,
                "calendar_slot_id": slot.get("id"),
                "kind": "class_program",
                "price": slot.get("price"),
            }
        )

    if js_dow not in (working_days or []):
        return results

    s_start = parse_hm(start_time)
    s_end = parse_hm(end_time)
    dur = max(10, int(duration_minutes or 60))
    step = dur + max(0, int(buffer_minutes or 0))
    cursor = s_start
    while cursor + dur <= s_end:
        slot_start = _build_utc_dt_from_local(date_str, cursor, tz_offset_minutes)
        slot_end = _build_utc_dt_from_local(date_str, cursor + dur, tz_offset_minutes)
        available = not _overlaps_booking(slot_start, slot_end)
        results.append(
            {
                "start_at": slot_start.isoformat().replace("+00:00", "Z"),
                "end_at": slot_end.isoformat().replace("+00:00", "Z"),
                "label": f"{format_hm(cursor)} - {format_hm(cursor + dur)}",
                "available": available,
                "remaining_seats": 1 if available else 0,
                "calendar_slot_id": None,
                "kind": "appointment",
                "price": None,
            }
        )
        cursor += step

    return results
