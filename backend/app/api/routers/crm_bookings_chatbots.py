"""Catalog, Booking Calendar, Bookings, and Website AI Chatbot router (auth + public endpoints)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import (
    assert_same_workspace,
    require_editor_ctx,
    require_member_ctx,
    require_user,
)
from app.api.routers.crm_core import (
    ensure_crm_settings,
    ensure_default_pipeline,
    resolve_or_create_company_for_contact,
)
from app.db.models import KnowledgeChunk, KnowledgeDoc, User, Workspace, utc_now_iso
from app.db.models_fase3 import (
    CrmBooking,
    CrmBookingPage,
    CrmCalendarSlot,
    CrmCatalogItem,
    CrmChatbotSession,
    CrmChatbotWidget,
    CrmContact,
    CrmPipeline,
    CrmTask,
    CrmTicket,
)
from app.db.models_fase4_5 import Agent
from app.db.session import get_db
from app.domain.brief_guard import assert_customer_message
from app.domain.columns import clear, columns, fill, shown
from app.domain.crm_rotator_booking import (
    build_wa_url,
    clean_slug,
    format_hm,
    generate_booking_slots_for_date,
    parse_hm,
)
from app.domain.crm_shared import DEFAULT_CURRENCY, clean_tags, normalize_phone
from app.domain.crm_tickets import (
    classify_inbound_support_message,
    compute_sla_due_at,
    format_ticket_number,
    parse_ticket_number_seq,
)
from app.domain.public_limit import limit_visitor
from app.domain.validation import clean_text

router = APIRouter(tags=["crm-bookings-chatbots"])

MAX_CHATBOT_VISITOR_MESSAGES_PER_SESSION = 25
SLOT_COLUMNS = ("move_to_stage_id", "host_name", "location_label", "notes", "color")


def _next_ticket_number(db: Session, workspace_id: str) -> str:
    existing = db.scalars(select(CrmTicket.ticket_number).where(CrmTicket.workspace_id == workspace_id)).all()
    max_seq = max((parse_ticket_number_seq(tn) for tn in existing), default=0)
    return format_ticket_number(max_seq + 1)


def _search_external_knowledge(db: Session, workspace_id: str, query_text: str) -> list[str]:
    terms = [t for t in query_text.lower().split() if len(t) >= 3]
    if not terms:
        return []
    docs = list(
        db.scalars(
            select(KnowledgeDoc).where(
                KnowledgeDoc.workspace_id == workspace_id,
                KnowledgeDoc.visibility == "external",
            )
        ).all()
    )
    if not docs:
        return []
    doc_ids = [d.id for d in docs]
    chunks = list(
        db.scalars(select(KnowledgeChunk).where(KnowledgeChunk.doc_id.in_(doc_ids))).all()
    )
    scored: list[tuple[int, str]] = []
    for ch in chunks:
        low = (ch.text or "").lower()
        score = sum(1 for t in terms if t in low)
        if score > 0:
            scored.append((score, ch.text[:260]))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [text for _, text in scored[:2]]


# ---------------------------------------------------------------------------
# Serializers & Schemas
# ---------------------------------------------------------------------------

def _serialize_catalog(item: CrmCatalogItem) -> dict[str, Any]:
    return {
        "id": item.id,
        "workspace_id": item.workspace_id,
        "name": item.name,
        "category": item.category,
        "price": item.price,
        "currency": item.currency,
        "deposit_percent": item.deposit_percent,
        "description": item.description,
        "brochure_url": item.brochure_url,
        "active": item.active,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
    }


def _serialize_booking_page(p: CrmBookingPage) -> dict[str, Any]:
    return {
        "id": p.id,
        "workspace_id": p.workspace_id,
        "page_type": p.page_type or "appointment",
        "name": p.name,
        "slug": p.slug,
        "title": p.title or p.name,
        "description": p.description,
        "duration_minutes": p.duration_minutes,
        "buffer_minutes": p.buffer_minutes,
        "working_days": list(p.working_days or []),
        "start_time": p.start_time,
        "end_time": p.end_time,
        "blocked_dates": list(p.blocked_dates or []),
        "timezone_offset_minutes": p.timezone_offset_minutes,
        "location_type": p.location_type,
        "location_label": p.location_label,
        "accent_color": p.accent_color,
        "pipeline_id": p.pipeline_id,
        "stage_id": p.stage_id,
        "whatsapp_number": p.whatsapp_number,
        "status": p.status,
        "sync_google_calendar": p.sync_google_calendar,
        "bookings_count": p.bookings_count,
        "created_at": p.created_at,
        "updated_at": p.updated_at,
    }


def _serialize_slot(s: CrmCalendarSlot) -> dict[str, Any]:
    return {
        "id": s.id,
        "workspace_id": s.workspace_id,
        "kind": s.kind,
        "title": s.title,
        "recurrence": s.recurrence,
        "date": s.date,
        "end_date": s.end_date,
        "all_day": bool(s.all_day),
        "days_of_week": list(s.days_of_week or []),
        "until_date": s.until_date,
        "start_time": s.start_time,
        "end_time": s.end_time,
        "capacity": s.capacity,
        "booking_page_id": s.booking_page_id,
        "catalog_item_id": s.catalog_item_id,
        "price": s.price,
        "currency": s.currency or DEFAULT_CURRENCY,
        "auto_tag": s.auto_tag,
        **shown(s, SLOT_COLUMNS),
        "status": s.status,
    }


def _serialize_booking(b: CrmBooking) -> dict[str, Any]:
    return {
        "id": b.id,
        "workspace_id": b.workspace_id,
        "booking_page_id": b.booking_page_id,
        "booking_page_name": b.booking_page_name,
        "calendar_slot_id": b.calendar_slot_id,
        "contact_id": b.contact_id,
        "customer_name": b.customer_name,
        "customer_phone": b.customer_phone,
        "customer_email": b.customer_email,
        "notes": b.notes,
        "start_at": b.start_at,
        "end_at": b.end_at,
        "location_label": b.location_label,
        "all_day": bool(b.all_day),
        "checked_in": bool(b.checked_in),
        "checked_in_at": b.checked_in_at,
        "deal_amount": b.deal_amount,
        "currency": b.currency or DEFAULT_CURRENCY,
        "status": b.status,
        "created_at": b.created_at,
        "updated_at": b.updated_at,
    }


def _serialize_chatbot(bot: CrmChatbotWidget) -> dict[str, Any]:
    return {
        "id": bot.id,
        "workspace_id": bot.workspace_id,
        "name": bot.name,
        "slug": bot.slug,
        "agent_id": bot.agent_id,
        "status": bot.status,
        "welcome_message": bot.welcome_message,
        "proactive_greeting": bot.proactive_greeting,
        "proactive_delay_seconds": bot.proactive_delay_seconds,
        "starter_prompts": list(bot.starter_prompts or []),
        "lead_capture_enabled": bot.lead_capture_enabled,
        "whatsapp_handoff_phone": bot.whatsapp_handoff_phone,
        "design": dict(bot.design or {}),
        "session_count": bot.session_count,
        "message_count": bot.message_count,
        "lead_count": bot.lead_count,
        "created_at": bot.created_at,
        "updated_at": bot.updated_at,
    }


class CatalogItemCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: str | None = None
    price: float = Field(ge=0)
    currency: str = DEFAULT_CURRENCY
    deposit_percent: float | None = None
    description: str | None = None
    brochure_url: str | None = None
    active: bool = True


class CatalogItemPatch(BaseModel):
    name: str | None = None
    category: str | None = None
    price: float | None = None
    currency: str | None = None
    deposit_percent: float | None = None
    description: str | None = None
    brochure_url: str | None = None
    active: bool | None = None


class BookingPageCreate(columns(CrmBookingPage, "sync_google_calendar")):
    linked_slot_ids: list[str] | None = None
    name: str = Field(min_length=1, max_length=120)
    slug: str = Field(min_length=2, max_length=80)
    page_type: str = "appointment"
    title: str | None = None
    description: str | None = None
    duration_minutes: int = 60
    buffer_minutes: int = 0
    working_days: list[int] = Field(default_factory=lambda: [1, 2, 3, 4, 5])
    start_time: str = "09:00"
    end_time: str = "17:00"
    timezone_offset_minutes: int = 420
    location_type: str = "whatsapp_call"
    location_label: str | None = None
    accent_color: str = "#10b981"
    whatsapp_number: str | None = None
    status: str = "active"


class BookingPagePatch(columns(CrmBookingPage, "page_type", "accent_color", "sync_google_calendar")):
    slug: str | None = None
    whatsapp_number: str | None = None
    linked_slot_ids: list[str] | None = None
    name: str | None = None
    title: str | None = None
    description: str | None = None
    duration_minutes: int | None = None
    buffer_minutes: int | None = None
    working_days: list[int] | None = None
    start_time: str | None = None
    end_time: str | None = None
    blocked_dates: list[str] | None = None
    location_type: str | None = None
    location_label: str | None = None
    status: str | None = None


class CalendarSlotCreate(columns(CrmCalendarSlot, *SLOT_COLUMNS)):
    kind: str = "open_slot"
    title: str = Field(min_length=1, max_length=160)
    recurrence: str = "single"
    date: str | None = None
    end_date: str | None = None
    all_day: bool = False
    days_of_week: list[int] | None = None
    until_date: str | None = None
    start_time: str = "09:00"
    end_time: str = "10:00"
    capacity: int | None = None
    booking_page_id: str | None = None
    catalog_item_id: str | None = None
    price: float | None = None
    currency: str = DEFAULT_CURRENCY
    auto_tag: str | None = None
    status: str = "active"


class BookingCreate(columns(CrmBooking, "all_day", "location_label")):
    contact_id: str | None = None
    create_contact: bool = True
    booking_page_id: str | None = None
    calendar_slot_id: str | None = None
    customer_name: str = Field(min_length=1, max_length=160)
    customer_phone: str | None = None
    customer_email: str | None = None
    start_at: str
    end_at: str | None = None
    duration_minutes: int = 60
    notes: str | None = None
    deal_amount: float | None = None
    currency: str = DEFAULT_CURRENCY


class BookingPatch(BaseModel):
    status: str | None = None
    checked_in: bool | None = None
    start_at: str | None = None
    end_at: str | None = None
    notes: str | None = None


class VisitSource(BaseModel):
    utm_source: str | None = Field(default=None, max_length=120)
    utm_medium: str | None = Field(default=None, max_length=120)
    utm_campaign: str | None = Field(default=None, max_length=120)

    def apply(self, row: CrmContact | CrmChatbotSession) -> None:
        """Kunjungan pertama yang dicatat, supaya asal pelanggan tidak tertimpa kunjungan berikutnya."""
        if not (row.utm_source or row.utm_medium or row.utm_campaign):
            row.utm_source, row.utm_medium, row.utm_campaign = self.utm_source, self.utm_medium, self.utm_campaign


class PublicBookingRequest(VisitSource):
    customer_name: str = Field(min_length=1, max_length=160)
    customer_phone: str | None = None
    customer_email: str | None = None
    start_at: str
    end_at: str | None = None
    calendar_slot_id: str | None = None
    notes: str | None = None


class ChatbotCreate(columns(CrmChatbotWidget, "agent_id", "proactive_delay_seconds")):
    name: str = Field(min_length=1, max_length=120)
    slug: str = Field(min_length=2, max_length=80)
    status: str = "active"
    welcome_message: str = Field(min_length=1, max_length=400)
    proactive_greeting: str | None = None
    starter_prompts: list[str] = Field(default_factory=list)
    lead_capture_enabled: bool = True
    whatsapp_handoff_phone: str | None = None
    design: dict[str, Any] = Field(
        default_factory=lambda: {
            "avatarCharacter": "nova",
            "animateAvatar": False,
            "accentColor": "#0f766e",
            "surfaceTone": "light",
            "position": "bottom_right",
            "showOnlineDot": True,
        }
    )


class ChatbotPatch(columns(CrmChatbotWidget, "agent_id", "proactive_delay_seconds")):
    slug: str | None = None
    name: str | None = None
    status: str | None = None
    welcome_message: str | None = None
    proactive_greeting: str | None = None
    starter_prompts: list[str] | None = None
    lead_capture_enabled: bool | None = None
    whatsapp_handoff_phone: str | None = None
    design: dict[str, Any] | None = None


class PublicChatbotMessageRequest(VisitSource):
    session_token: str = Field(min_length=8, max_length=120)
    message: str = Field(min_length=1, max_length=1000)
    visitor_name: str | None = None
    visitor_phone: str | None = None
    visitor_email: str | None = None


class PublicChatbotLeadRequest(VisitSource):
    session_token: str = Field(min_length=8, max_length=120)
    name: str = Field(min_length=1, max_length=120)
    email: str | None = None
    phone: str | None = None
    notes: str | None = None


# ---------------------------------------------------------------------------
# Internal helper: sync booking -> CRM Contact & follow-up task
# ---------------------------------------------------------------------------

def _sync_booking_contact(
    db: Session,
    *,
    workspace_id: str,
    name: str,
    phone: str | None,
    email: str | None,
    summary: str,
    session_title: str,
    due_at: str,
    source: str,
    deal_amount: float | None,
    currency: str,
    auto_tag: str | None = None,
    actor_user_id: str | None = None,
    preferred_pipeline_id: str | None = None,
    contact_id: str | None = None,
) -> str:
    now = utc_now_iso()
    contact: CrmContact | None = db.get(CrmContact, contact_id) if contact_id else None
    if not contact and phone:
        contact = db.scalar(
            select(CrmContact).where(
                CrmContact.workspace_id == workspace_id,
                CrmContact.phone == phone,
            )
        )
    if not contact and email:
        email_low = email.strip().lower()
        for candidate in db.scalars(select(CrmContact).where(CrmContact.workspace_id == workspace_id)).all():
            if candidate.email and candidate.email.strip().lower() == email_low:
                contact = candidate
                break

    tags = clean_tags([auto_tag] if auto_tag else ["booking"])
    if contact:
        contact.tags = clean_tags([*(contact.tags or []), *tags])
        contact.notes = f"{contact.notes}\n\n{summary}" if contact.notes else summary
        if email and not contact.email:
            contact.email = email
        if phone and not contact.phone:
            contact.phone = phone
        if deal_amount and deal_amount > 0 and not contact.deal_value:
            contact.deal_value = deal_amount
            contact.currency = currency
        contact.updated_at = now
    else:
        pipeline = (
            db.get(CrmPipeline, preferred_pipeline_id)
            if preferred_pipeline_id
            else ensure_default_pipeline(db, workspace_id)
        )
        if not pipeline:
            pipeline = ensure_default_pipeline(db, workspace_id)
        stages = list(pipeline.stages or [])
        stage_id = str(stages[0]["id"]) if stages else "new_lead"
        comp_id, comp_name = resolve_or_create_company_for_contact(
            db, workspace_id=workspace_id, contact_email=email
        )
        contact = CrmContact(
            workspace_id=workspace_id,
            name=name,
            phone=phone,
            email=email,
            company=comp_name,
            company_id=comp_id,
            pipeline_id=pipeline.id,
            stage_id=stage_id,
            deal_value=deal_amount if deal_amount and deal_amount > 0 else None,
            currency=currency,
            tags=tags,
            notes=summary,
            source=source if source in {"manual", "form"} else "form",
            created_at=now,
            updated_at=now,
        )
        db.add(contact)
        db.flush()

    owner_id = actor_user_id
    if not owner_id:
        ws = db.get(Workspace, workspace_id)
        owner_id = ws.owner_id if ws else None
    if owner_id:
        db.add(
            CrmTask(
                workspace_id=workspace_id,
                contact_id=contact.id,
                title=f"Appointment: {session_title} ({name})",
                due_at=due_at,
                completed=False,
                created_by=owner_id,
                created_at=now,
                updated_at=now,
            )
        )
    return contact.id


# ---------------------------------------------------------------------------
# Catalog Endpoints
# ---------------------------------------------------------------------------

@router.get("/workspaces/{workspace_id}/crm/catalog")
def list_catalog(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    rows = list(
        db.scalars(
            select(CrmCatalogItem)
            .where(CrmCatalogItem.workspace_id == workspace_id)
            .order_by(CrmCatalogItem.updated_at.desc())
        ).all()
    )
    return [_serialize_catalog(r) for r in rows]


@router.post("/workspaces/{workspace_id}/crm/catalog", status_code=201)
def create_catalog_item(
    workspace_id: str,
    body: CatalogItemCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    now = utc_now_iso()
    row = CrmCatalogItem(
        workspace_id=workspace_id,
        name=clean_text(body.name, "Product/service name", min_len=1, max_len=160),
        category=(body.category or "").strip()[:80] or None,
        price=max(0.0, float(body.price)),
        currency=(body.currency or DEFAULT_CURRENCY).strip().upper()[:12],
        deposit_percent=body.deposit_percent,
        description=(body.description or "").strip()[:2000] or None,
        brochure_url=(body.brochure_url or "").strip()[:500] or None,
        active=body.active,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    return _serialize_catalog(row)


@router.patch("/crm/catalog/{item_id}")
def update_catalog_item(
    item_id: str,
    body: CatalogItemPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmCatalogItem, item_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Catalog item not found"})
    require_editor_ctx(db, user, row.workspace_id)
    clear(row, body)
    if body.name is not None:
        row.name = clean_text(body.name, "Product/service name", min_len=1, max_len=160)
    if body.price is not None:
        row.price = max(0.0, float(body.price))
    if body.active is not None:
        row.active = bool(body.active)
    for field in ("category", "currency", "description", "brochure_url"):
        val = getattr(body, field)
        if val is not None:
            setattr(row, field, val.strip() or None)
    if body.deposit_percent is not None:
        row.deposit_percent = body.deposit_percent
    row.updated_at = utc_now_iso()
    db.commit()
    return _serialize_catalog(row)


@router.delete("/crm/catalog/{item_id}")
def delete_catalog_item(
    item_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmCatalogItem, item_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Catalog item not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Booking Pages, Slots, Bookings (Auth)
# ---------------------------------------------------------------------------

@router.get("/workspaces/{workspace_id}/crm/booking-pages")
def list_booking_pages(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    rows = list(
        db.scalars(
            select(CrmBookingPage)
            .where(CrmBookingPage.workspace_id == workspace_id)
            .order_by(CrmBookingPage.updated_at.desc())
        ).all()
    )
    return [_serialize_booking_page(p) for p in rows]


@router.post("/workspaces/{workspace_id}/crm/booking-pages", status_code=201)
def create_booking_page(
    workspace_id: str,
    body: BookingPageCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    name = clean_text(body.name, "Booking page name", min_len=1, max_len=120)
    slug = clean_slug(body.slug, max_len=64)
    if db.scalar(select(CrmBookingPage).where(CrmBookingPage.slug == slug)):
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": f'Booking URL "/book/{slug}" is already taken'})
    if body.location_type not in {"in_person", "google_meet", "whatsapp_call"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid location type"})
    s_mins = parse_hm(body.start_time)
    e_mins = parse_hm(body.end_time)
    if body.page_type == "appointment" and e_mins <= s_mins:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "End time must be after start time"})
    pipeline = ensure_default_pipeline(db, workspace_id)
    now = utc_now_iso()
    row = CrmBookingPage(
        workspace_id=workspace_id,
        page_type=body.page_type if body.page_type in {"appointment", "program"} else "appointment",
        name=name,
        slug=slug,
        title=(body.title or name).strip()[:160],
        description=(body.description or "").strip()[:600] or None,
        duration_minutes=max(10, min(240, int(body.duration_minutes))),
        buffer_minutes=max(0, min(120, int(body.buffer_minutes))),
        working_days=sorted({int(d) for d in body.working_days if 0 <= int(d) <= 6}) or [1, 2, 3, 4, 5],
        start_time=format_hm(s_mins),
        end_time=format_hm(e_mins if e_mins > s_mins else 17 * 60),
        blocked_dates=[],
        timezone_offset_minutes=int(body.timezone_offset_minutes),
        location_type=body.location_type,
        location_label=(body.location_label or "").strip()[:200] or None,
        accent_color=(body.accent_color or "#10b981").strip()[:16],
        pipeline_id=pipeline.id,
        stage_id=str((pipeline.stages or [{"id": "new_lead"}])[0]["id"]),
        whatsapp_number=normalize_phone(body.whatsapp_number, indonesia_0_to_62=True),
        status=body.status if body.status in {"active", "paused"} else "active",
        bookings_count=0,
        created_at=now,
        updated_at=now,
    )
    fill(db, row, body)
    db.add(row)
    db.flush()
    _link_slots(db, row, body.linked_slot_ids)
    db.commit()
    return _serialize_booking_page(row)


def _link_slots(db: Session, page: CrmBookingPage, slot_ids: list[str] | None) -> None:
    """Program yang dipilih tampil di halaman ini, dan yang tidak dipilih dilepas."""
    if slot_ids is None:
        return
    for slot in db.scalars(select(CrmCalendarSlot).where(CrmCalendarSlot.workspace_id == page.workspace_id)).all():
        if slot.id in slot_ids:
            slot.booking_page_id = page.id
        elif slot.booking_page_id == page.id:
            slot.booking_page_id = None


@router.patch("/crm/booking-pages/{page_id}")
def update_booking_page(
    page_id: str,
    body: BookingPagePatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmBookingPage, page_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Booking page not found"})
    require_editor_ctx(db, user, row.workspace_id)
    clear(row, body)
    if body.name is not None:
        row.name = clean_text(body.name, "Booking page name", min_len=1, max_len=120)
    if body.title is not None:
        row.title = body.title.strip()[:160] or row.name
    if body.description is not None:
        row.description = body.description.strip()[:600] or None
    if body.duration_minutes is not None:
        row.duration_minutes = max(10, min(240, int(body.duration_minutes)))
    if body.buffer_minutes is not None:
        row.buffer_minutes = max(0, min(120, int(body.buffer_minutes)))
    if body.working_days is not None:
        row.working_days = sorted({int(d) for d in body.working_days if 0 <= int(d) <= 6})
    if body.start_time is not None:
        row.start_time = format_hm(parse_hm(body.start_time))
    if body.end_time is not None:
        row.end_time = format_hm(parse_hm(body.end_time))
    if body.blocked_dates is not None:
        row.blocked_dates = body.blocked_dates
    if body.location_type is not None and body.location_type in {"in_person", "google_meet", "whatsapp_call"}:
        row.location_type = body.location_type
    if body.location_label is not None:
        row.location_label = body.location_label.strip()[:200] or None
    if body.status is not None and body.status in {"active", "paused"}:
        row.status = body.status
    if body.slug is not None and body.slug != row.slug:
        slug = clean_slug(body.slug, max_len=64)
        if db.scalar(select(CrmBookingPage.id).where(CrmBookingPage.slug == slug, CrmBookingPage.id != row.id)):
            raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": f'Booking URL "/book/{slug}" is already taken'})
        row.slug = slug
    if body.whatsapp_number is not None:
        row.whatsapp_number = normalize_phone(body.whatsapp_number, indonesia_0_to_62=True)
    fill(db, row, body)
    _link_slots(db, row, body.linked_slot_ids)
    row.updated_at = utc_now_iso()
    db.commit()
    return _serialize_booking_page(row)


@router.delete("/crm/booking-pages/{page_id}")
def delete_booking_page(
    page_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmBookingPage, page_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Booking page not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


class BlockedDate(BaseModel):
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")


@router.post("/workspaces/{workspace_id}/crm/blocked-dates/toggle")
def toggle_blocked_date(
    workspace_id: str, body: BlockedDate, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, bool]:
    """Menutup atau membuka satu tanggal di semua halaman booking. Booking yang sudah ada tidak dibatalkan."""
    require_editor_ctx(db, user, workspace_id)
    pages = db.scalars(select(CrmBookingPage).where(CrmBookingPage.workspace_id == workspace_id).with_for_update()).all()
    if not pages:
        raise HTTPException(status_code=409, detail={"code": "BELUM_ADA_HALAMAN", "message": "Buat halaman booking dulu."})
    blocked = not any(body.date in (page.blocked_dates or []) for page in pages)
    for page in pages:
        others = [day for day in page.blocked_dates or [] if day != body.date]
        page.blocked_dates = sorted([*others, body.date]) if blocked else others
        page.updated_at = utc_now_iso()
    db.commit()
    return {"blocked": blocked}


@router.get("/workspaces/{workspace_id}/crm/calendar-slots")
def list_calendar_slots(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    rows = list(db.scalars(select(CrmCalendarSlot).where(CrmCalendarSlot.workspace_id == workspace_id)).all())
    return [_serialize_slot(s) for s in rows]


@router.post("/workspaces/{workspace_id}/crm/calendar-slots", status_code=201)
def create_calendar_slot(
    workspace_id: str,
    body: CalendarSlotCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    row = CrmCalendarSlot(workspace_id=workspace_id, **_slot_values(body))
    fill(db, row, body)
    db.add(row)
    db.commit()
    return _serialize_slot(row)


@router.put("/crm/calendar-slots/{slot_id}")
def replace_calendar_slot(
    slot_id: str,
    body: CalendarSlotCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmCalendarSlot, slot_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Calendar slot not found"})
    require_editor_ctx(db, user, row.workspace_id)
    for name, value in _slot_values(body).items():
        setattr(row, name, value)
    fill(db, row, body)
    db.commit()
    return _serialize_slot(row)


def _slot_values(body: CalendarSlotCreate) -> dict[str, Any]:
    if body.kind not in {"open_slot", "class_program", "blocked"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid slot kind"})
    return dict(
        kind=body.kind,
        title=clean_text(body.title, "Slot title", min_len=1, max_len=160),
        recurrence=body.recurrence if body.recurrence in {"single", "weekly"} else "single",
        date=body.date,
        end_date=body.end_date,
        all_day=body.all_day,
        days_of_week=body.days_of_week,
        until_date=body.until_date,
        start_time=format_hm(parse_hm(body.start_time)),
        end_time=format_hm(parse_hm(body.end_time)),
        capacity=max(1, int(body.capacity)) if body.capacity is not None else None,
        booking_page_id=body.booking_page_id,
        catalog_item_id=body.catalog_item_id,
        price=body.price,
        currency=(body.currency or DEFAULT_CURRENCY).strip().upper()[:12],
        auto_tag=(body.auto_tag or "").strip()[:60] or None,
        status=body.status if body.status in {"active", "paused"} else "active",
        updated_at=utc_now_iso(),
    )


@router.delete("/crm/calendar-slots/{slot_id}")
def delete_calendar_slot(
    slot_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmCalendarSlot, slot_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Calendar slot not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


@router.get("/workspaces/{workspace_id}/crm/bookings")
def list_bookings(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    rows = list(
        db.scalars(
            select(CrmBooking)
            .where(CrmBooking.workspace_id == workspace_id)
            .order_by(CrmBooking.start_at.asc())
        ).all()
    )
    return [_serialize_booking(b) for b in rows]


@router.post("/workspaces/{workspace_id}/crm/bookings", status_code=201)
def create_booking(
    workspace_id: str,
    body: BookingCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    return _create_booking_impl(
        db,
        workspace_id=workspace_id,
        booking_page_id=body.booking_page_id,
        calendar_slot_id=body.calendar_slot_id,
        customer_name=body.customer_name,
        customer_phone=body.customer_phone,
        customer_email=body.customer_email,
        start_at=body.start_at,
        end_at=body.end_at,
        duration_minutes=body.duration_minutes,
        notes=body.notes,
        deal_amount=body.deal_amount,
        currency=body.currency,
        source="manual",
        actor_user_id=user.id,
        contact_id=body.contact_id,
        create_contact=body.create_contact,
        details=body,
    )


def _create_booking_impl(
    db: Session,
    *,
    workspace_id: str,
    booking_page_id: str | None,
    calendar_slot_id: str | None,
    customer_name: str,
    customer_phone: str | None,
    customer_email: str | None,
    start_at: str,
    end_at: str | None,
    duration_minutes: int,
    notes: str | None,
    deal_amount: float | None,
    currency: str,
    source: str,
    actor_user_id: str | None,
    contact_id: str | None = None,
    create_contact: bool = True,
    details: BookingCreate | None = None,
    visit: VisitSource | None = None,
) -> dict[str, Any]:
    try:
        s_dt = datetime.fromisoformat(start_at.replace("Z", "+00:00"))
        if s_dt.tzinfo is None:
            s_dt = s_dt.replace(tzinfo=timezone.utc)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid start_at timestamp"}) from exc

    if end_at:
        try:
            e_dt = datetime.fromisoformat(end_at.replace("Z", "+00:00"))
            if e_dt.tzinfo is None:
                e_dt = e_dt.replace(tzinfo=timezone.utc)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid end_at timestamp"}) from exc
    else:
        e_dt = s_dt + timedelta(minutes=max(10, int(duration_minutes)))

    if e_dt <= s_dt:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "End time must be after start time"})

    page: CrmBookingPage | None = None
    if booking_page_id:
        page = db.get(CrmBookingPage, booking_page_id)
        if not page:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Booking page not found"})
        assert_same_workspace(workspace_id, page.workspace_id, "Booking page")

    slot: CrmCalendarSlot | None = None
    if calendar_slot_id:
        slot = db.get(CrmCalendarSlot, calendar_slot_id)
        if not slot:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Calendar slot not found"})
        assert_same_workspace(workspace_id, slot.workspace_id, "Calendar slot")
        if slot.kind == "class_program":
            cap = int(slot.capacity or 10)
            existing = list(
                db.scalars(
                    select(CrmBooking).where(
                        CrmBooking.calendar_slot_id == slot.id,
                        CrmBooking.status == "confirmed",
                    )
                ).all()
            )
            taken = 0
            for b in existing:
                try:
                    bs = datetime.fromisoformat(b.start_at.replace("Z", "+00:00"))
                    be = datetime.fromisoformat(b.end_at.replace("Z", "+00:00"))
                    if s_dt < be and e_dt > bs:
                        taken += 1
                except ValueError:
                    continue
            if taken >= cap:
                raise HTTPException(
                    status_code=400,
                    detail={"code": "BAD_REQUEST", "message": f'Class "{slot.title}" is already at full capacity ({cap}/{cap}).'},
                )

    clean_name = clean_text(customer_name, "Customer name", min_len=1, max_len=160)
    phone = normalize_phone(customer_phone, indonesia_0_to_62=True)
    email = (customer_email or "").strip()[:160] or None
    session_title = (page.name if page else None) or (slot.title if slot else "Appointment")
    resolved_amount = deal_amount if deal_amount is not None else (slot.price if slot else None)
    resolved_currency = (currency or (slot.currency if slot else None) or DEFAULT_CURRENCY).upper()[:12]
    start_iso = s_dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    end_iso = e_dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    now = utc_now_iso()
    summary = f'Scheduled "{session_title}" ({start_iso[:10]}){f" - {notes}" if notes else ""}'

    if contact_id:
        chosen = db.get(CrmContact, contact_id)
        if not chosen or chosen.workspace_id != workspace_id:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Contact not found"})
    synced_id = _sync_booking_contact(
        db,
        contact_id=contact_id,
        workspace_id=workspace_id,
        name=clean_name,
        phone=phone,
        email=email,
        summary=summary,
        session_title=session_title,
        due_at=start_iso,
        source=source,
        deal_amount=resolved_amount,
        currency=resolved_currency,
        auto_tag=slot.auto_tag if slot else None,
        actor_user_id=actor_user_id,
        preferred_pipeline_id=page.pipeline_id if page else None,
    ) if contact_id or create_contact else None
    if visit and synced_id:
        visit.apply(db.get(CrmContact, synced_id))
    booking = CrmBooking(
        workspace_id=workspace_id,
        booking_page_id=page.id if page else (slot.booking_page_id if slot else None),
        booking_page_name=session_title,
        calendar_slot_id=slot.id if slot else None,
        contact_id=synced_id,
        customer_name=clean_name,
        customer_phone=phone,
        customer_email=email,
        notes=(notes or "").strip()[:1000] or None,
        start_at=start_iso,
        end_at=end_iso,
        location_label=(page.location_label if page else None) or (slot.location_label if slot else None),
        deal_amount=resolved_amount,
        currency=resolved_currency,
        status="confirmed",
        created_at=now,
        updated_at=now,
    )
    if details:
        fill(db, booking, details)
    if page:
        page.bookings_count = int(page.bookings_count or 0) + 1
        page.updated_at = now
    db.add(booking)
    db.commit()
    return _serialize_booking(booking)


@router.patch("/crm/bookings/{booking_id}")
def update_booking(
    booking_id: str,
    body: BookingPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmBooking, booking_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Booking not found"})
    require_editor_ctx(db, user, row.workspace_id)
    now = utc_now_iso()
    if body.status is not None and body.status in {"confirmed", "completed", "cancelled"}:
        row.status = body.status
    if body.checked_in is not None:
        row.checked_in = bool(body.checked_in)
        row.checked_in_at = now if body.checked_in else None
    if body.start_at is not None:
        row.rescheduled_from = row.start_at
        row.start_at = body.start_at
    if body.end_at is not None:
        row.end_at = body.end_at
    if body.notes is not None:
        row.notes = body.notes.strip()[:1000] or None
    row.updated_at = now
    db.commit()
    return _serialize_booking(row)


@router.delete("/crm/bookings/{booking_id}")
def delete_booking(
    booking_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmBooking, booking_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Booking not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Public: Booking Page
# ---------------------------------------------------------------------------

PROGRAM_DAYS = 28


def _slots_on(db: Session, page: CrmBookingPage, dates: list[str]) -> list[list[dict[str, Any]]]:
    """Jam di halaman ini per tanggal. Yang sudah lewat atau penuh ditandai tidak tersedia."""
    bookings = [
        {"start_at": b.start_at, "end_at": b.end_at, "status": b.status, "calendar_slot_id": b.calendar_slot_id}
        for b in db.scalars(select(CrmBooking).where(CrmBooking.workspace_id == page.workspace_id))
    ]
    slots = {
        s.id: _serialize_slot(s)
        for s in db.scalars(select(CrmCalendarSlot).where(
            CrmCalendarSlot.workspace_id == page.workspace_id, CrmCalendarSlot.status == "active"))
        if not s.booking_page_id or s.booking_page_id == page.id
    }
    now = datetime.now(timezone.utc)
    days = []
    for date in dates:
        rows = generate_booking_slots_for_date(
            date_str=date,
            duration_minutes=page.duration_minutes,
            buffer_minutes=page.buffer_minutes,
            working_days=list(page.working_days or []),
            start_time=page.start_time,
            end_time=page.end_time,
            blocked_dates=list(page.blocked_dates or []),
            tz_offset_minutes=page.timezone_offset_minutes,
            existing_bookings=bookings,
            calendar_slots=list(slots.values()),
        )
        for row in rows:
            row["available"] = row["available"] and datetime.fromisoformat(row["start_at"]) > now
            program = slots.get(row["calendar_slot_id"])
            if program:
                row |= {"slot_title": program["title"], "host_name": program.get("host_name"), "capacity": program["capacity"]}
        days.append(rows)
    return days


def _upcoming_programs(db: Session, page: CrmBookingPage) -> list[dict[str, Any]]:
    today = datetime.now(timezone(timedelta(minutes=page.timezone_offset_minutes)))
    dates = [(today + timedelta(days=n)).strftime("%Y-%m-%d") for n in range(PROGRAM_DAYS)]
    sessions: dict[str, list[dict[str, Any]]] = {}
    for date, rows in zip(dates, _slots_on(db, page, dates), strict=True):
        for row in rows:
            if row["kind"] == "class_program" and datetime.fromisoformat(row["start_at"]) > today:
                sessions.setdefault(row["calendar_slot_id"], []).append({
                    "date": date, "start_at": row["start_at"], "end_at": row["end_at"],
                    "time_label": row["label"].split(" (")[0], "spots_left": row["remaining_seats"]})
    programs = db.scalars(select(CrmCalendarSlot).where(
        CrmCalendarSlot.booking_page_id == page.id, CrmCalendarSlot.kind == "class_program",
        CrmCalendarSlot.status == "active").order_by(CrmCalendarSlot.created_at))
    return [{"slot_id": p.id, "title": p.title, "location_label": p.location_label, "host_name": p.host_name,
             "price": p.price, "currency": p.currency or DEFAULT_CURRENCY, "capacity": p.capacity or 10,
             "sessions": sessions.get(p.id, [])} for p in programs]


def _require_open_slot(db: Session, page: CrmBookingPage, body: PublicBookingRequest) -> dict[str, Any]:
    """Pengunjung hanya boleh memilih jam yang ditawarkan halaman ini dan masih kosong."""
    try:
        start = datetime.fromisoformat(body.start_at)
    except ValueError:
        start = None
    if start is not None and start.tzinfo is not None:
        local = start.astimezone(timezone(timedelta(minutes=page.timezone_offset_minutes)))
        for row in _slots_on(db, page, [local.strftime("%Y-%m-%d")])[0]:
            if (row["available"] and row["calendar_slot_id"] == (body.calendar_slot_id or None)
                    and datetime.fromisoformat(row["start_at"]) == start):
                return row
    raise HTTPException(status_code=409, detail={
        "code": "JAM_TIDAK_TERSEDIA", "message": "Jam ini sudah tidak tersedia. Pilih jam lain."})


@router.get("/public/booking/{slug}")
def get_public_booking_page(
    slug: str,
    date: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    page = db.scalar(select(CrmBookingPage).where(CrmBookingPage.slug == slug.strip().lower()))
    if not page or page.status != "active":
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Halaman booking tidak tersedia."})

    workspace_name = db.scalar(select(Workspace.name).where(Workspace.id == page.workspace_id))
    target_date = date or datetime.now(timezone(timedelta(minutes=page.timezone_offset_minutes))).strftime("%Y-%m-%d")
    day = _slots_on(db, page, [target_date])[0]
    return {
        "page": {
            "name": page.name,
            "slug": page.slug,
            "title": page.title or page.name,
            "description": page.description,
            "duration_minutes": page.duration_minutes,
            "location_type": page.location_type,
            "location_label": page.location_label,
            "working_days": list(page.working_days or []),
            "start_time": page.start_time,
            "end_time": page.end_time,
            "whatsapp_number": page.whatsapp_number,
            "status": page.status,
            "page_type": page.page_type or "appointment",
            "accent_color": page.accent_color,
            "timezone_offset_minutes": page.timezone_offset_minutes,
            "workspace_name": workspace_name,
            "linked_programs": _upcoming_programs(db, page) if page.page_type == "program" else [],
        },
        "date": target_date,
        "slots": day,
    }


@router.post("/public/booking/{slug}/book", status_code=201, dependencies=[Depends(limit_visitor("booking", 20, 10))])
def submit_public_booking(
    slug: str,
    body: PublicBookingRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    page = db.scalar(select(CrmBookingPage).where(CrmBookingPage.slug == slug.strip().lower()).with_for_update())
    if not page or page.status != "active":
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Halaman booking tidak tersedia."})
    chosen = _require_open_slot(db, page, body)
    saved = _create_booking_impl(
        db,
        workspace_id=page.workspace_id,
        booking_page_id=page.id,
        calendar_slot_id=body.calendar_slot_id,
        customer_name=body.customer_name,
        customer_phone=body.customer_phone,
        customer_email=body.customer_email,
        start_at=chosen["start_at"],
        end_at=chosen["end_at"],
        duration_minutes=page.duration_minutes,
        notes=body.notes,
        deal_amount=None,
        currency=DEFAULT_CURRENCY,
        source="form",
        actor_user_id=None,
        visit=body,
    )
    return {"contact_id": saved["contact_id"], "start_at": saved["start_at"], "end_at": saved["end_at"], "location_label": saved["location_label"],
            "wa_url": build_wa_url(page.whatsapp_number, f"Halo, saya {body.customer_name} sudah booking {page.name}.")
            if page.whatsapp_number else None}


# ---------------------------------------------------------------------------
# Website AI Chatbot Widgets (Auth + Public)
# ---------------------------------------------------------------------------

@router.get("/workspaces/{workspace_id}/crm/chatbots")
def list_chatbots(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    rows = list(
        db.scalars(
            select(CrmChatbotWidget)
            .where(CrmChatbotWidget.workspace_id == workspace_id)
            .order_by(CrmChatbotWidget.updated_at.desc())
        ).all()
    )
    return [_serialize_chatbot(r) for r in rows]


@router.post("/workspaces/{workspace_id}/crm/chatbots", status_code=201)
def create_chatbot(
    workspace_id: str,
    body: ChatbotCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    name = clean_text(body.name, "Chatbot name", min_len=1, max_len=120)
    slug = clean_slug(body.slug)
    if db.scalar(select(CrmChatbotWidget).where(CrmChatbotWidget.slug == slug)):
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": f'Short link "/chat/{slug}" is already taken'})
    now = utc_now_iso()
    row = CrmChatbotWidget(
        workspace_id=workspace_id,
        name=name,
        slug=slug,
        status=body.status if body.status in {"active", "paused"} else "active",
        welcome_message=clean_text(body.welcome_message, "Welcome message", min_len=1, max_len=400),
        proactive_greeting=(body.proactive_greeting or "").strip()[:200] or None,
        starter_prompts=[s.strip()[:80] for s in body.starter_prompts if s.strip()][:4],
        lead_capture_enabled=body.lead_capture_enabled,
        whatsapp_handoff_phone=normalize_phone(body.whatsapp_handoff_phone, indonesia_0_to_62=True),
        design=body.design,
        session_count=0,
        message_count=0,
        lead_count=0,
        created_at=now,
        updated_at=now,
    )
    fill(db, row, body)
    db.add(row)
    db.commit()
    return _serialize_chatbot(row)


@router.patch("/crm/chatbots/{chatbot_id}")
def update_chatbot(
    chatbot_id: str,
    body: ChatbotPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmChatbotWidget, chatbot_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Chatbot widget not found"})
    require_editor_ctx(db, user, row.workspace_id)
    clear(row, body)
    if body.name is not None:
        row.name = clean_text(body.name, "Chatbot name", min_len=1, max_len=120)
    if body.status is not None and body.status in {"active", "paused"}:
        row.status = body.status
    if body.welcome_message is not None:
        row.welcome_message = clean_text(body.welcome_message, "Welcome message", min_len=1, max_len=400)
    if body.proactive_greeting is not None:
        row.proactive_greeting = body.proactive_greeting.strip()[:200] or None
    if body.starter_prompts is not None:
        row.starter_prompts = [s.strip()[:80] for s in body.starter_prompts if s.strip()][:4]
    if body.lead_capture_enabled is not None:
        row.lead_capture_enabled = bool(body.lead_capture_enabled)
    if body.whatsapp_handoff_phone is not None:
        row.whatsapp_handoff_phone = normalize_phone(body.whatsapp_handoff_phone, indonesia_0_to_62=True)
    if body.design is not None:
        row.design = body.design
    if body.slug is not None and body.slug != row.slug:
        slug = clean_slug(body.slug)
        if db.scalar(select(CrmChatbotWidget.id).where(CrmChatbotWidget.slug == slug, CrmChatbotWidget.id != row.id)):
            raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": f'Short link "/chat/{slug}" is already taken'})
        row.slug = slug
    fill(db, row, body)
    row.updated_at = utc_now_iso()
    db.commit()
    return _serialize_chatbot(row)


@router.delete("/crm/chatbots/{chatbot_id}")
def delete_chatbot(
    chatbot_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmChatbotWidget, chatbot_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Chatbot widget not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


@router.get("/crm/chatbots/{chatbot_id}/sessions")
def list_chatbot_sessions(
    chatbot_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    row = db.get(CrmChatbotWidget, chatbot_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Chatbot widget not found"})
    require_member_ctx(db, user, row.workspace_id)
    sessions = list(
        db.scalars(
            select(CrmChatbotSession)
            .where(CrmChatbotSession.chatbot_id == chatbot_id)
            .order_by(CrmChatbotSession.last_message_at.desc())
        ).all()
    )
    return [
        {
            "id": s.id,
            "session_token": s.session_token,
            "visitor_name": s.visitor_name,
            "visitor_email": s.visitor_email,
            "visitor_phone": s.visitor_phone,
            "contact_id": s.contact_id,
            "visitor_message_count": s.visitor_message_count,
            "last_message_at": s.last_message_at,
            "messages": list(s.messages or []),
        }
        for s in sessions[:100]
    ]


@router.get("/public/chatbot/{slug}")
def get_public_chatbot(slug: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    bot = db.scalar(select(CrmChatbotWidget).where(CrmChatbotWidget.slug == slug.strip().lower()))
    if not bot or bot.status != "active":
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Chatbot sedang tidak aktif."})
    agent = db.get(Agent, bot.agent_id) if bot.agent_id else None
    return {
        "name": bot.name,
        "slug": bot.slug,
        "welcome_message": bot.welcome_message,
        "proactive_greeting": bot.proactive_greeting,
        "starter_prompts": list(bot.starter_prompts or []),
        "lead_capture_enabled": bot.lead_capture_enabled,
        "whatsapp_handoff_phone": bot.whatsapp_handoff_phone,
        "design": dict(bot.design or {}),
        "status": bot.status,
        "proactive_delay_seconds": bot.proactive_delay_seconds,
        "agent_name": (agent.name if agent is not None and agent.workspace_id == bot.workspace_id else None) or bot.name,
    }


@router.post("/public/chatbot/{slug}/lead", status_code=201, dependencies=[Depends(limit_visitor("chatbot-kontak", 20, 10))])
def capture_public_chatbot_lead(
    slug: str,
    body: PublicChatbotLeadRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    bot = db.scalar(select(CrmChatbotWidget).where(CrmChatbotWidget.slug == slug.strip().lower()))
    if not bot or bot.status != "active":
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Chatbot sedang tidak aktif."})
    email = (body.email or "").strip()[:160] or None
    phone = normalize_phone(body.phone, indonesia_0_to_62=True)
    if not email and not phone:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Mohon isi email atau nomor WhatsApp."},
        )
    now = utc_now_iso()
    pipeline = ensure_default_pipeline(db, bot.workspace_id)
    first_stage = str((pipeline.stages or [{"id": "new_lead"}])[0]["id"])
    sess = db.scalar(
        select(CrmChatbotSession).where(
            CrmChatbotSession.chatbot_id == bot.id,
            CrmChatbotSession.session_token == body.session_token,
        )
    )
    comp_id, comp_name = resolve_or_create_company_for_contact(
        db, workspace_id=bot.workspace_id, contact_email=email
    )
    contact = CrmContact(
        workspace_id=bot.workspace_id,
        name=clean_text(body.name, "Name", min_len=1, max_len=120),
        phone=phone,
        email=email,
        company=comp_name,
        company_id=comp_id,
        pipeline_id=pipeline.id,
        stage_id=first_stage,
        tags=["website-chatbot", bot.slug],
        source="chatbot",
        notes=f'Captured via Website Chatbot "{bot.name}" (/chat/{bot.slug})' + (f"\n{body.notes}" if body.notes else ""),
        created_at=now,
        updated_at=now,
    )
    body.apply(contact)
    db.add(contact)
    db.flush()
    if sess:
        sess.visitor_name = contact.name
        sess.visitor_email = email
        sess.visitor_phone = phone
        sess.contact_id = contact.id
        sess.last_message_at = now
    else:
        db.add(
            CrmChatbotSession(
                workspace_id=bot.workspace_id,
                chatbot_id=bot.id,
                session_token=body.session_token,
                visitor_name=contact.name,
                visitor_email=email,
                visitor_phone=phone,
                contact_id=contact.id,
                messages=[],
                visitor_message_count=0,
                last_message_at=now,
                created_at=now,
            )
        )
        bot.session_count = int(bot.session_count or 0) + 1
    bot.lead_count = int(bot.lead_count or 0) + 1
    bot.updated_at = now
    db.commit()
    return {"captured": True, "contact_id": contact.id}


def _may_be_told(db: Session, workspace_id: str, passage: str) -> bool:
    """Dokumen lama bisa memuat harga atau diskon yang tidak sesuai brief, jadi tidak dikutip ke pengunjung."""
    try:
        assert_customer_message(db, workspace_id, passage, opted_out=False)
    except HTTPException:
        return False
    return True


@router.post("/public/chatbot/{slug}/message", dependencies=[Depends(limit_visitor("chatbot-pesan", 40, 10))])
def send_public_chatbot_message(
    slug: str,
    body: PublicChatbotMessageRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    bot = db.scalar(select(CrmChatbotWidget).where(CrmChatbotWidget.slug == slug.strip().lower()))
    if not bot or bot.status != "active":
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Chatbot sedang tidak aktif."})
    now = utc_now_iso()
    sess = db.scalar(
        select(CrmChatbotSession).where(
            CrmChatbotSession.chatbot_id == bot.id,
            CrmChatbotSession.session_token == body.session_token,
        )
    )
    if sess and sess.visitor_message_count >= MAX_CHATBOT_VISITOR_MESSAGES_PER_SESSION:
        raise HTTPException(
            status_code=429,
            detail={"code": "RATE_LIMITED", "message": "Batas pesan sesi tercapai. Silakan lanjutkan lewat WhatsApp atau tinggalkan kontak Anda."},
        )

    if not sess:
        sess = CrmChatbotSession(
            workspace_id=bot.workspace_id,
            chatbot_id=bot.id,
            session_token=body.session_token,
            visitor_name=(body.visitor_name or "").strip()[:160] or None,
            visitor_phone=normalize_phone(body.visitor_phone, indonesia_0_to_62=True),
            visitor_email=(body.visitor_email or "").strip()[:160] or None,
            messages=[],
            visitor_message_count=0,
            last_message_at=now,
            created_at=now,
        )
        body.apply(sess)
        db.add(sess)
        db.flush()
        bot.session_count = int(bot.session_count or 0) + 1

    settings = ensure_crm_settings(db, bot.workspace_id)
    user_text = clean_text(body.message, "Message", min_len=1, max_len=1000)
    classification = classify_inbound_support_message(
        user_text, list(settings.escalation_keywords or [])
    )

    ticket_created = False
    ticket_number: str | None = None
    escalated = False

    if classification["is_support_issue"]:
        contact_id = sess.contact_id
        if not contact_id:
            pipeline = ensure_default_pipeline(db, bot.workspace_id)
            first_stage = str((pipeline.stages or [{"id": "new_lead"}])[0]["id"])
            contact = CrmContact(
                workspace_id=bot.workspace_id,
                name=sess.visitor_name or body.visitor_name or "Website Visitor",
                phone=sess.visitor_phone or normalize_phone(body.visitor_phone, indonesia_0_to_62=True),
                email=sess.visitor_email or (body.visitor_email or "").strip() or None,
                pipeline_id=pipeline.id,
                stage_id=first_stage,
                tags=["website-chatbot", "support"],
                source="chatbot",
                notes=f"Auto-created from chatbot support triage (/chat/{bot.slug}).",
                created_at=now,
                updated_at=now,
            )
            db.add(contact)
            db.flush()
            contact_id = contact.id
            sess.contact_id = contact_id

        ticket_number = _next_ticket_number(db, bot.workspace_id)
        escalated = bool(classification["requires_human_review"])
        ticket = CrmTicket(
            workspace_id=bot.workspace_id,
            ticket_number=ticket_number,
            contact_id=contact_id,
            title=classification["suggested_title"][:200],
            description=user_text,
            stage=classification["suggested_stage"],
            priority=classification["priority"],
            category=classification["category"],
            source="chatbot",
            created_by_ai=True,
            requires_human_review=escalated,
            review_reason=classification["review_reason"],
            sla_due_at=compute_sla_due_at(classification["priority"]),
            created_at=now,
            updated_at=now,
        )
        db.add(ticket)
        ticket_created = True

        if escalated:
            reply = (
                f"Permintaan Anda sudah kami catat sebagai tiket {ticket_number} "
                f"dengan status eskalasi tim manusia ({classification['priority']}). "
                "Tim kami akan meninjau dan membalas segera."
            )
        else:
            reply = (
                f"Terima kasih sudah melapor. Kami membuat tiket {ticket_number} "
                f"untuk kendala {classification['category'].replace('_', ' ')}. "
                "Tim kami sedang menindaklanjuti."
            )
    else:
        passage = next((p for p in _search_external_knowledge(db, bot.workspace_id, user_text)
                        if _may_be_told(db, bot.workspace_id, p)), None)
        if passage:
            reply = f"Berdasarkan informasi publik kami: {passage}"
        else:
            reply = (
                f"Halo, terima kasih sudah menghubungi {bot.name}. "
                "Pesan Anda sudah kami terima. Jika membutuhkan bantuan pesanan, refund, atau jadwal demo, tuliskan detailnya atau tinggalkan kontak Anda."
            )

    msgs = list(sess.messages or [])
    msgs.append({"id": f"u_{len(msgs) + 1}", "role": "user", "content": user_text, "createdAt": now})
    msgs.append({"id": f"a_{len(msgs) + 1}", "role": "assistant", "content": reply, "createdAt": now})
    sess.messages = msgs[-40:]
    sess.visitor_message_count = int(sess.visitor_message_count or 0) + 1
    sess.last_message_at = now
    bot.message_count = int(bot.message_count or 0) + 2
    bot.updated_at = now
    db.commit()

    return {
        "reply": reply,
        "session_token": sess.session_token,
        "visitor_message_count": sess.visitor_message_count,
        "ticket_created": ticket_created,
        "ticket_number": ticket_number,
        "escalated_to_human": escalated,
        "messages": sess.messages,
    }
