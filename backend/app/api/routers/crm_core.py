"""Core CRM router: overview, pipelines, companies, contacts, 360 views, conversations, tasks, quick replies, settings, stage suggestions."""
from __future__ import annotations

from copy import deepcopy
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import (
    assert_same_workspace,
    require_admin_ctx,
    require_editor_ctx,
    require_member_ctx,
    require_user,
)
from app.db.models import User, utc_now_iso
from app.db.models_fase3 import (
    CrmBooking,
    CrmChatbotWidget,
    CrmCompany,
    CrmContact,
    CrmConversation,
    CrmLeadForm,
    CrmMessage,
    CrmPipeline,
    CrmQuickReply,
    CrmRotatorLink,
    CrmSetting,
    CrmStageSuggestion,
    CrmTask,
    CrmTicket,
)
from app.db.session import get_db
from app.domain.brief_guard import assert_customer_message
from app.domain.columns import columns, fill, shown
from app.domain.crm_shared import (
    DEFAULT_CURRENCY,
    DEFAULT_ESCALATION_KEYWORDS,
    DEFAULT_STAGES,
    DEFAULT_TAG_DEFINITIONS,
    build_lost_stage_ids,
    build_won_stage_ids,
    clean_contact_field_definitions,
    clean_keywords,
    clean_tag_color,
    clean_tags,
    extract_work_email_domain,
    normalize_company_domain,
    normalize_company_name,
    normalize_phone,
    sanitize_contact_custom_fields,
    validate_company_website,
)
from app.domain.validation import clean_text

router = APIRouter(tags=["crm-core"])


# ---------------------------------------------------------------------------
# Helpers shared by other Fase 3 routers
# ---------------------------------------------------------------------------

def ensure_default_pipeline(db: Session, workspace_id: str) -> CrmPipeline:
    pipelines = list(
        db.scalars(select(CrmPipeline).where(CrmPipeline.workspace_id == workspace_id)).all()
    )
    if pipelines:
        default = next((p for p in pipelines if p.is_default), None)
        return default or pipelines[0]
    now = utc_now_iso()
    pipeline = CrmPipeline(
        workspace_id=workspace_id,
        name="Sales Pipeline",
        stages=deepcopy(DEFAULT_STAGES),
        is_default=True,
        created_at=now,
        updated_at=now,
    )
    db.add(pipeline)
    db.flush()
    return pipeline


def ensure_crm_settings(db: Session, workspace_id: str) -> CrmSetting:
    row = db.scalar(select(CrmSetting).where(CrmSetting.workspace_id == workspace_id))
    if row:
        return row
    row = CrmSetting(
        workspace_id=workspace_id,
        escalation_keywords=list(DEFAULT_ESCALATION_KEYWORDS),
        auto_create_contacts=True,
        default_currency=DEFAULT_CURRENCY,
        tag_definitions=deepcopy(DEFAULT_TAG_DEFINITIONS),
        contact_field_definitions=[],
        updated_at=utc_now_iso(),
    )
    db.add(row)
    db.flush()
    return row


def resolve_or_create_company_for_contact(
    db: Session,
    *,
    workspace_id: str,
    company_id: str | None = None,
    company_name: str | None = None,
    clear_company: bool = False,
    contact_email: str | None = None,
    assigned_to: str | None = None,
) -> tuple[str | None, str | None]:
    """4-case precedence matching convex/lib/crm/companies.ts resolveOrCreateCompanyForContact."""
    if clear_company or (company_name is not None and company_name.strip() == ""):
        return None, None

    if company_id:
        comp = db.get(CrmCompany, company_id)
        if not comp:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Company not found"})
        assert_same_workspace(workspace_id, comp.workspace_id, "Company")
        return comp.id, comp.name

    now = utc_now_iso()
    work_domain = extract_work_email_domain(contact_email)
    trimmed = (company_name or "").strip()
    if trimmed:
        clean_name = clean_text(trimmed, "Company", min_len=1, max_len=120)
        normalized = normalize_company_name(clean_name)
        existing = db.scalar(
            select(CrmCompany).where(
                CrmCompany.workspace_id == workspace_id,
                CrmCompany.normalized_name == normalized,
            )
        )
        unclaimed_domain: str | None = None
        if work_domain and (not existing or not existing.domain):
            owner = db.scalar(
                select(CrmCompany).where(
                    CrmCompany.workspace_id == workspace_id,
                    CrmCompany.domain == work_domain,
                )
            )
            if not owner:
                unclaimed_domain = work_domain
        if existing:
            if not existing.domain and unclaimed_domain:
                existing.domain = unclaimed_domain
                existing.updated_at = now
            return existing.id, existing.name
        comp = CrmCompany(
            workspace_id=workspace_id,
            name=clean_name,
            normalized_name=normalized,
            domain=unclaimed_domain,
            tags=[],
            assigned_to=assigned_to,
            created_at=now,
            updated_at=now,
        )
        db.add(comp)
        db.flush()
        return comp.id, comp.name

    if work_domain:
        matched = db.scalar(
            select(CrmCompany).where(
                CrmCompany.workspace_id == workspace_id,
                CrmCompany.domain == work_domain,
            )
        )
        if matched:
            return matched.id, matched.name

    return None, None


def serialize_pipeline(p: CrmPipeline) -> dict[str, Any]:
    return {
        "id": p.id,
        "workspace_id": p.workspace_id,
        "name": p.name,
        "stages": list(p.stages or []),
        "is_default": p.is_default,
        "created_at": p.created_at,
        "updated_at": p.updated_at,
    }


def serialize_company(c: CrmCompany, rollup: dict[str, Any] | None = None) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": c.id,
        "workspace_id": c.workspace_id,
        "name": c.name,
        "normalized_name": c.normalized_name,
        "domain": c.domain,
        "industry": c.industry,
        "size": c.size,
        "website": c.website,
        "phone": c.phone,
        "address": c.address,
        "notes": c.notes,
        "tags": list(c.tags or []),
        "assigned_to": c.assigned_to,
        "created_at": c.created_at,
        "updated_at": c.updated_at,
    }
    if rollup:
        data.update(rollup)
    return data


def serialize_contact(c: CrmContact) -> dict[str, Any]:
    return {
        "id": c.id,
        "workspace_id": c.workspace_id,
        "name": c.name,
        "phone": c.phone,
        "email": c.email,
        "company": c.company,
        "company_id": c.company_id,
        "pipeline_id": c.pipeline_id,
        "stage_id": c.stage_id,
        "deal_value": c.deal_value,
        "currency": c.currency or DEFAULT_CURRENCY,
        "tags": list(c.tags or []),
        "custom_fields": dict(c.custom_fields or {}),
        "notes": c.notes,
        "assigned_to": c.assigned_to,
        "assigned_operator_name": c.assigned_operator_name,
        "assigned_operator_phone": c.assigned_operator_phone,
        "source": c.source,
        "source_form_id": c.source_form_id,
        "source_form_name": c.source_form_name,
        "source_rotator_id": c.source_rotator_id,
        "source_rotator_name": c.source_rotator_name,
        "utm_source": c.utm_source,
        "utm_medium": c.utm_medium,
        "utm_campaign": c.utm_campaign,
        "won_at": c.won_at,
        "opted_out": bool(c.opted_out),
        "opted_out_at": c.opted_out_at,
        "opt_out_reason": c.opt_out_reason,
        "consent_audit": c.consent_audit,
        "last_contacted_at": c.last_contacted_at,
        "created_at": c.created_at,
        "updated_at": c.updated_at,
    }


def _compute_company_rollup(
    contacts: list[CrmContact],
    won_ids: set[str],
    lost_ids: set[str],
) -> dict[str, Any]:
    open_val = 0.0
    won_rev = 0.0
    open_cnt = 0
    won_cnt = 0
    lost_cnt = 0
    last_contacted: str | None = None
    for c in contacts:
        val = float(c.deal_value) if c.deal_value and c.deal_value > 0 else 0.0
        is_won = c.stage_id in won_ids or bool(c.won_at)
        is_lost = (not is_won) and c.stage_id in lost_ids
        if is_won:
            won_cnt += 1
            won_rev += val
        elif not is_lost:
            open_cnt += 1
            open_val += val
        else:
            lost_cnt += 1
        if c.last_contacted_at and (not last_contacted or c.last_contacted_at > last_contacted):
            last_contacted = c.last_contacted_at
    return {
        "contact_count": len(contacts),
        "open_pipeline_value": open_val,
        "won_revenue": won_rev,
        "open_deals_count": open_cnt,
        "won_deals_count": won_cnt,
        "lost_deals_count": lost_cnt,
        "last_contacted_at": last_contacted,
    }


def _serialize_settings(row: CrmSetting) -> dict[str, Any]:
    return {
        "id": row.id,
        "workspace_id": row.workspace_id,
        "escalation_keywords": list(row.escalation_keywords or []),
        "auto_create_contacts": row.auto_create_contacts,
        "default_currency": row.default_currency,
        "restrict_sales_to_assigned": bool(row.restrict_sales_to_assigned),
        "sla_reassign_minutes": row.sla_reassign_minutes,
        "meta_pixel_id": row.meta_pixel_id,
        "ga4_measurement_id": row.ga4_measurement_id,
        "tiktok_pixel_id": row.tiktok_pixel_id,
        "webhook_url": row.webhook_url,
        "tag_definitions": list(row.tag_definitions or []),
        "contact_field_definitions": list(row.contact_field_definitions or []),
        **shown(row, SETTING_COLUMNS),
        "updated_at": row.updated_at,
    }


def _serialize_task(t: CrmTask) -> dict[str, Any]:
    return {
        "id": t.id,
        "workspace_id": t.workspace_id,
        "contact_id": t.contact_id,
        "title": t.title,
        "description": t.description,
        "due_at": t.due_at,
        "completed": t.completed,
        "completed_at": t.completed_at,
        "assigned_to": t.assigned_to,
        "created_by": t.created_by,
        "created_at": t.created_at,
        "updated_at": t.updated_at,
    }


def _serialize_suggestion(s: CrmStageSuggestion) -> dict[str, Any]:
    return {
        "id": s.id,
        "workspace_id": s.workspace_id,
        "contact_id": s.contact_id,
        "conversation_id": s.conversation_id,
        "from_stage_id": s.from_stage_id,
        "to_stage_id": s.to_stage_id,
        "confidence": s.confidence,
        "reason": s.reason,
        "status": s.status,
        "resolved_by": s.resolved_by,
        "resolved_at": s.resolved_at,
        "created_at": s.created_at,
        "updated_at": s.updated_at,
    }


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------

class PipelineCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    stages: list[dict[str, Any]] | None = None
    is_default: bool = False


class PipelinePatch(BaseModel):
    name: str | None = None
    stages: list[dict[str, Any]] | None = None
    is_default: bool | None = None


MESSAGE_COLUMNS = ("external_message_id", "delivery_status", "delivery_error", "reply_to_message_id", "reply_to_preview",
                   "media_storage_id", "media_mime_type", "media_file_name", "media_size_bytes", "media_kind",
                   "interactive_payload")
SETTING_COLUMNS = ("campaign_capture_enabled", "campaign_trigger_keywords", "whatsapp_receiving_enabled")


class CompanyCreate(columns(CrmCompany, "assigned_to")):
    name: str = Field(min_length=1, max_length=120)
    domain: str | None = None
    industry: str | None = None
    size: str | None = None
    website: str | None = None
    phone: str | None = None
    address: str | None = None
    notes: str | None = None
    tags: list[str] | None = None


class CompanyPatch(columns(CrmCompany, "assigned_to")):
    name: str | None = None
    domain: str | None = None
    industry: str | None = None
    size: str | None = None
    website: str | None = None
    phone: str | None = None
    address: str | None = None
    notes: str | None = None
    tags: list[str] | None = None


class ContactCreate(columns(CrmContact, "assigned_to")):
    name: str = Field(min_length=1, max_length=160)
    phone: str | None = None
    email: str | None = None
    company: str | None = None
    company_id: str | None = None
    pipeline_id: str | None = None
    stage_id: str | None = None
    deal_value: float | None = None
    currency: str | None = None
    tags: list[str] | None = None
    custom_fields: dict[str, Any] | None = None
    notes: str | None = None
    source: str = "manual"


class ContactPatch(columns(CrmContact, "assigned_to")):
    name: str | None = None
    phone: str | None = None
    email: str | None = None
    company: str | None = None
    company_id: str | None = None
    clear_company: bool = False
    pipeline_id: str | None = None
    stage_id: str | None = None
    deal_value: float | None = None
    currency: str | None = None
    tags: list[str] | None = None
    custom_fields: dict[str, Any] | None = None
    notes: str | None = None
    opted_out: bool | None = None
    opt_out_reason: str | None = None


class ConversationCreate(BaseModel):
    contact_id: str
    external_jid: str = ""
    mode: str = "manual"


class MessageCreate(columns(CrmMessage, *MESSAGE_COLUMNS)):
    direction: str = "outbound_human"
    content: str = Field(default="", max_length=4000)
    sender_name: str | None = None


class QuickReplyCreate(BaseModel):
    shortcut: str = Field(min_length=1, max_length=60)
    title: str = Field(min_length=1, max_length=120)
    body: str = Field(min_length=1, max_length=2000)


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    contact_id: str | None = None
    description: str | None = None
    due_at: str | None = None


class TaskPatch(BaseModel):
    title: str | None = None
    description: str | None = None
    due_at: str | None = None
    completed: bool | None = None


class CrmSettingsPatch(columns(CrmSetting, *SETTING_COLUMNS)):
    escalation_keywords: list[str] | None = None
    auto_create_contacts: bool | None = None
    default_currency: str | None = None
    restrict_sales_to_assigned: bool | None = None
    sla_reassign_minutes: int | None = None
    meta_pixel_id: str | None = None
    ga4_measurement_id: str | None = None
    tiktok_pixel_id: str | None = None
    webhook_url: str | None = None
    tag_definitions: list[dict[str, str]] | None = None
    contact_field_definitions: list[dict[str, Any]] | None = None


class StageSuggestionCreate(BaseModel):
    contact_id: str
    to_stage_id: str
    reason: str = Field(min_length=1, max_length=500)
    confidence: float | None = None
    conversation_id: str | None = None


class StageSuggestionResolve(BaseModel):
    action: str  # 'approve' | 'dismiss'


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("/workspaces/{workspace_id}/crm/overview")
def get_crm_overview(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_member_ctx(db, user, workspace_id)
    pipelines = list(
        db.scalars(select(CrmPipeline).where(CrmPipeline.workspace_id == workspace_id)).all()
    )
    contacts = list(
        db.scalars(select(CrmContact).where(CrmContact.workspace_id == workspace_id)).all()
    )
    won_ids = build_won_stage_ids(pipelines)
    lost_ids = build_lost_stage_ids(pipelines)
    rollup = _compute_company_rollup(contacts, won_ids, lost_ids)

    companies_count = db.scalar(select(func.count(CrmCompany.id)).where(CrmCompany.workspace_id == workspace_id)) or 0
    open_tickets = db.scalar(
        select(func.count(CrmTicket.id)).where(
            CrmTicket.workspace_id == workspace_id,
            CrmTicket.stage != "resolved",
        )
    ) or 0
    escalated_tickets = db.scalar(
        select(func.count(CrmTicket.id)).where(
            CrmTicket.workspace_id == workspace_id,
            CrmTicket.stage == "escalated_human",
        )
    ) or 0
    upcoming_bookings = db.scalar(
        select(func.count(CrmBooking.id)).where(
            CrmBooking.workspace_id == workspace_id,
            CrmBooking.status == "confirmed",
        )
    ) or 0
    active_forms = db.scalar(
        select(func.count(CrmLeadForm.id)).where(
            CrmLeadForm.workspace_id == workspace_id,
            CrmLeadForm.status == "active",
        )
    ) or 0
    active_rotators = db.scalar(
        select(func.count(CrmRotatorLink.id)).where(
            CrmRotatorLink.workspace_id == workspace_id,
            CrmRotatorLink.status == "active",
        )
    ) or 0
    active_chatbots = db.scalar(
        select(func.count(CrmChatbotWidget.id)).where(
            CrmChatbotWidget.workspace_id == workspace_id,
            CrmChatbotWidget.status == "active",
        )
    ) or 0
    return {
        "contacts": len(contacts),
        "companies": companies_count,
        "open_pipeline_value": rollup["open_pipeline_value"],
        "won_revenue": rollup["won_revenue"],
        "open_tickets": open_tickets,
        "escalated_tickets": escalated_tickets,
        "upcoming_bookings": upcoming_bookings,
        "active_forms": active_forms,
        "active_rotators": active_rotators,
        "active_chatbots": active_chatbots,
    }


@router.get("/workspaces/{workspace_id}/crm/pipelines")
def list_pipelines(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    rows = list(
        db.scalars(select(CrmPipeline).where(CrmPipeline.workspace_id == workspace_id)).all()
    )
    if not rows:
        rows = [ensure_default_pipeline(db, workspace_id)]
        db.commit()
    return [serialize_pipeline(p) for p in rows]


@router.post("/workspaces/{workspace_id}/crm/pipelines", status_code=201)
def create_pipeline(
    workspace_id: str,
    body: PipelineCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    name = clean_text(body.name, "Pipeline name", min_len=1, max_len=120)
    stages = body.stages if body.stages else deepcopy(DEFAULT_STAGES)
    if body.is_default:
        for p in db.scalars(select(CrmPipeline).where(CrmPipeline.workspace_id == workspace_id)).all():
            p.is_default = False
    now = utc_now_iso()
    row = CrmPipeline(
        workspace_id=workspace_id,
        name=name,
        stages=stages,
        is_default=body.is_default,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    return serialize_pipeline(row)


@router.patch("/crm/pipelines/{pipeline_id}")
def update_pipeline(
    pipeline_id: str,
    body: PipelinePatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmPipeline, pipeline_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Pipeline not found"})
    require_editor_ctx(db, user, row.workspace_id)
    if body.name is not None:
        row.name = clean_text(body.name, "Pipeline name", min_len=1, max_len=120)
    if body.stages is not None:
        if not body.stages:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "At least one stage is required"})
        row.stages = body.stages
    if body.is_default is True:
        for p in db.scalars(select(CrmPipeline).where(CrmPipeline.workspace_id == row.workspace_id)).all():
            p.is_default = p.id == row.id
    row.updated_at = utc_now_iso()
    db.commit()
    return serialize_pipeline(row)


# Companies
@router.get("/workspaces/{workspace_id}/crm/companies")
def list_companies(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    companies = list(
        db.scalars(
            select(CrmCompany)
            .where(CrmCompany.workspace_id == workspace_id)
            .order_by(CrmCompany.updated_at.desc())
        ).all()
    )
    pipelines = list(
        db.scalars(select(CrmPipeline).where(CrmPipeline.workspace_id == workspace_id)).all()
    )
    contacts = list(
        db.scalars(select(CrmContact).where(CrmContact.workspace_id == workspace_id)).all()
    )
    won_ids = build_won_stage_ids(pipelines)
    lost_ids = build_lost_stage_ids(pipelines)
    by_company: dict[str, list[CrmContact]] = {}
    for c in contacts:
        if c.company_id:
            by_company.setdefault(c.company_id, []).append(c)
    return [
        serialize_company(comp, _compute_company_rollup(by_company.get(comp.id, []), won_ids, lost_ids))
        for comp in companies
    ]


@router.post("/workspaces/{workspace_id}/crm/companies", status_code=201)
def create_company(
    workspace_id: str,
    body: CompanyCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    name = clean_text(body.name, "Company name", min_len=1, max_len=120)
    normalized_name = normalize_company_name(name)
    domain = normalize_company_domain(body.domain)
    website = validate_company_website(body.website)
    phone = normalize_phone(body.phone, indonesia_0_to_62=True)

    dup_name = db.scalar(
        select(CrmCompany).where(
            CrmCompany.workspace_id == workspace_id,
            CrmCompany.normalized_name == normalized_name,
        )
    )
    if dup_name:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": f'A company named "{dup_name.name}" already exists'},
        )
    if domain:
        dup_dom = db.scalar(
            select(CrmCompany).where(
                CrmCompany.workspace_id == workspace_id,
                CrmCompany.domain == domain,
            )
        )
        if dup_dom:
            raise HTTPException(
                status_code=400,
                detail={"code": "BAD_REQUEST", "message": f'Domain "{domain}" is already used by "{dup_dom.name}"'},
            )
    now = utc_now_iso()
    row = CrmCompany(
        workspace_id=workspace_id,
        name=name,
        normalized_name=normalized_name,
        domain=domain,
        industry=(body.industry or "").strip()[:120] or None,
        size=(body.size or "").strip()[:60] or None,
        website=website,
        phone=phone,
        address=(body.address or "").strip()[:400] or None,
        notes=(body.notes or "").strip()[:4000] or None,
        tags=clean_tags(body.tags),
        created_at=now,
        updated_at=now,
    )
    fill(db, row, body)
    db.add(row)
    db.commit()
    return serialize_company(row, _compute_company_rollup([], {"won"}, {"lost"}))


@router.patch("/crm/companies/{company_id}")
def update_company(
    company_id: str,
    body: CompanyPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmCompany, company_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Company not found"})
    require_editor_ctx(db, user, row.workspace_id)
    if body.name is not None:
        name = clean_text(body.name, "Company name", min_len=1, max_len=120)
        norm = normalize_company_name(name)
        dup = db.scalar(
            select(CrmCompany).where(
                CrmCompany.workspace_id == row.workspace_id,
                CrmCompany.normalized_name == norm,
                CrmCompany.id != row.id,
            )
        )
        if dup:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": f'A company named "{dup.name}" already exists'})
        row.name = name
        row.normalized_name = norm
    if body.domain is not None:
        domain = normalize_company_domain(body.domain)
        if domain:
            dup_d = db.scalar(
                select(CrmCompany).where(
                    CrmCompany.workspace_id == row.workspace_id,
                    CrmCompany.domain == domain,
                    CrmCompany.id != row.id,
                )
            )
            if dup_d:
                raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": f'Domain "{domain}" is already used by "{dup_d.name}"'})
        row.domain = domain
    if body.website is not None:
        row.website = validate_company_website(body.website)
    if body.phone is not None:
        row.phone = normalize_phone(body.phone, indonesia_0_to_62=True)
    for field in ("industry", "size", "address", "notes"):
        val = getattr(body, field)
        if val is not None:
            setattr(row, field, val.strip() or None)
    if body.tags is not None:
        row.tags = clean_tags(body.tags)
    fill(db, row, body)
    row.updated_at = utc_now_iso()
    db.commit()
    return serialize_company(row)


@router.delete("/crm/companies/{company_id}")
def delete_company(
    company_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmCompany, company_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Company not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


@router.get("/crm/companies/{company_id}/360")
def get_company_360(
    company_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmCompany, company_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Company not found"})
    require_member_ctx(db, user, row.workspace_id)
    contacts = list(
        db.scalars(select(CrmContact).where(CrmContact.company_id == company_id)).all()
    )
    pipelines = list(
        db.scalars(select(CrmPipeline).where(CrmPipeline.workspace_id == row.workspace_id)).all()
    )
    rollup = _compute_company_rollup(contacts, build_won_stage_ids(pipelines), build_lost_stage_ids(pipelines))
    return {
        "company": serialize_company(row, rollup),
        "contacts": [serialize_contact(c) for c in contacts],
    }


# Contacts
@router.get("/workspaces/{workspace_id}/crm/contacts")
def list_contacts(
    workspace_id: str,
    pipeline_id: str | None = Query(default=None),
    stage_id: str | None = Query(default=None),
    company_id: str | None = Query(default=None),
    tag: str | None = Query(default=None),
    search: str | None = Query(default=None),
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    stmt = select(CrmContact).where(CrmContact.workspace_id == workspace_id)
    if pipeline_id:
        stmt = stmt.where(CrmContact.pipeline_id == pipeline_id)
    if stage_id:
        stmt = stmt.where(CrmContact.stage_id == stage_id)
    if company_id:
        stmt = stmt.where(CrmContact.company_id == company_id)
    rows = list(db.scalars(stmt.order_by(CrmContact.updated_at.desc())).all())
    if tag:
        tag_lower = tag.strip().lower()
        rows = [c for c in rows if any(t.lower() == tag_lower for t in (c.tags or []))]
    if search:
        q = search.strip().lower()
        rows = [
            c
            for c in rows
            if q in (c.name or "").lower()
            or q in (c.email or "").lower()
            or q in (c.phone or "").lower()
            or q in (c.company or "").lower()
        ]
    return [serialize_contact(c) for c in rows]


@router.post("/workspaces/{workspace_id}/crm/contacts", status_code=201)
def create_contact(
    workspace_id: str,
    body: ContactCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    name = clean_text(body.name, "Contact name", min_len=1, max_len=160)
    if body.source not in {"whatsapp", "manual", "import", "form", "chatbot"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid contact source"})

    pipeline = db.get(CrmPipeline, body.pipeline_id) if body.pipeline_id else ensure_default_pipeline(db, workspace_id)
    if not pipeline:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Pipeline not found"})
    assert_same_workspace(workspace_id, pipeline.workspace_id, "Pipeline")
    stages = list(pipeline.stages or [])
    stage_id = body.stage_id or (str(stages[0]["id"]) if stages else "new_lead")
    if stages and not any(str(s.get("id")) == stage_id for s in stages):
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Stage not found in pipeline"})

    settings = ensure_crm_settings(db, workspace_id)
    custom_fields = (
        sanitize_contact_custom_fields(body.custom_fields, list(settings.contact_field_definitions or []))
        if body.custom_fields
        else {}
    )
    email = (body.email or "").strip()[:160] or None
    comp_id, comp_name = resolve_or_create_company_for_contact(
        db,
        workspace_id=workspace_id,
        company_id=body.company_id,
        company_name=body.company,
        contact_email=email,
        assigned_to=user.id,
    )
    won_ids = build_won_stage_ids([pipeline])
    now = utc_now_iso()
    row = CrmContact(
        workspace_id=workspace_id,
        name=name,
        phone=normalize_phone(body.phone, indonesia_0_to_62=True),
        email=email,
        company=comp_name,
        company_id=comp_id,
        pipeline_id=pipeline.id,
        stage_id=stage_id,
        deal_value=max(0.0, float(body.deal_value)) if body.deal_value is not None else None,
        currency=(body.currency or settings.default_currency or DEFAULT_CURRENCY).upper()[:12],
        tags=clean_tags(body.tags),
        custom_fields=custom_fields,
        notes=(body.notes or "").strip()[:4000] or None,
        assigned_to=user.id,
        source=body.source,
        won_at=now if stage_id in won_ids else None,
        created_at=now,
        updated_at=now,
    )
    fill(db, row, body)
    db.add(row)
    db.commit()
    return serialize_contact(row)


@router.patch("/crm/contacts/{contact_id}")
def update_contact(
    contact_id: str,
    body: ContactPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmContact, contact_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Contact not found"})
    require_editor_ctx(db, user, row.workspace_id)
    if body.name is not None:
        row.name = clean_text(body.name, "Contact name", min_len=1, max_len=160)
    if body.phone is not None:
        row.phone = normalize_phone(body.phone, indonesia_0_to_62=True)
    if body.email is not None:
        row.email = body.email.strip()[:160] or None
    if body.clear_company or body.company_id is not None or body.company is not None:
        comp_id, comp_name = resolve_or_create_company_for_contact(
            db,
            workspace_id=row.workspace_id,
            company_id=body.company_id,
            company_name=body.company,
            clear_company=body.clear_company,
            contact_email=row.email,
        )
        row.company_id = comp_id
        row.company = comp_name
    target_pipeline = db.get(CrmPipeline, body.pipeline_id or row.pipeline_id)
    if not target_pipeline:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Pipeline not found"})
    assert_same_workspace(row.workspace_id, target_pipeline.workspace_id, "Pipeline")
    row.pipeline_id = target_pipeline.id
    now = utc_now_iso()
    if body.stage_id is not None:
        stages = list(target_pipeline.stages or [])
        if stages and not any(str(s.get("id")) == body.stage_id for s in stages):
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Stage not found in pipeline"})
        row.stage_id = body.stage_id
        if body.stage_id in build_won_stage_ids([target_pipeline]) and not row.won_at:
            row.won_at = now
    if body.deal_value is not None:
        row.deal_value = max(0.0, float(body.deal_value))
    if body.currency is not None:
        row.currency = body.currency.strip().upper()[:12] or DEFAULT_CURRENCY
    if body.tags is not None:
        row.tags = clean_tags(body.tags)
    if body.custom_fields is not None:
        settings = ensure_crm_settings(db, row.workspace_id)
        row.custom_fields = sanitize_contact_custom_fields(
            body.custom_fields,
            list(settings.contact_field_definitions or []),
            dict(row.custom_fields or {}),
        )
    if body.notes is not None:
        row.notes = body.notes.strip()[:4000] or None
    if body.opted_out is not None:
        row.opted_out = bool(body.opted_out)
        row.opted_out_at = now if body.opted_out else None
        row.opt_out_reason = (body.opt_out_reason or "").strip()[:200] or None
    fill(db, row, body)
    row.updated_at = now
    db.commit()
    return serialize_contact(row)


@router.delete("/crm/contacts/{contact_id}")
def delete_contact(
    contact_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmContact, contact_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Contact not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


@router.get("/crm/contacts/{contact_id}/360")
def get_contact_360(
    contact_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    contact = db.get(CrmContact, contact_id)
    if not contact:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Contact not found"})
    require_member_ctx(db, user, contact.workspace_id)
    company = db.get(CrmCompany, contact.company_id) if contact.company_id else None
    tasks = list(db.scalars(select(CrmTask).where(CrmTask.contact_id == contact_id).order_by(CrmTask.created_at.desc())).all())
    bookings = list(db.scalars(select(CrmBooking).where(CrmBooking.contact_id == contact_id).order_by(CrmBooking.start_at.desc())).all())
    tickets = list(db.scalars(select(CrmTicket).where(CrmTicket.contact_id == contact_id).order_by(CrmTicket.created_at.desc())).all())
    conversations = list(db.scalars(select(CrmConversation).where(CrmConversation.contact_id == contact_id).order_by(CrmConversation.last_message_at.desc())).all())
    suggestions = list(db.scalars(select(CrmStageSuggestion).where(CrmStageSuggestion.contact_id == contact_id).order_by(CrmStageSuggestion.created_at.desc())).all())
    return {
        "contact": serialize_contact(contact),
        "company": serialize_company(company) if company else None,
        "tasks": [_serialize_task(t) for t in tasks],
        "bookings": [
            {
                "id": b.id,
                "booking_page_name": b.booking_page_name,
                "start_at": b.start_at,
                "end_at": b.end_at,
                "status": b.status,
                "deal_amount": b.deal_amount,
            }
            for b in bookings
        ],
        "tickets": [
            {
                "id": tk.id,
                "ticket_number": tk.ticket_number,
                "title": tk.title,
                "stage": tk.stage,
                "priority": tk.priority,
                "category": tk.category,
                "requires_human_review": tk.requires_human_review,
            }
            for tk in tickets
        ],
        "conversations": [
            {
                "id": cv.id,
                "mode": cv.mode,
                "status": cv.status,
                "last_message_at": cv.last_message_at,
                "last_message_preview": cv.last_message_preview,
            }
            for cv in conversations
        ],
        "stage_suggestions": [_serialize_suggestion(s) for s in suggestions],
    }


# Conversations & Messages (basic CRM view)
@router.get("/workspaces/{workspace_id}/crm/conversations")
def list_conversations(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    rows = list(
        db.scalars(
            select(CrmConversation)
            .where(CrmConversation.workspace_id == workspace_id)
            .order_by(CrmConversation.last_message_at.desc())
        ).all()
    )
    return [
        {
            "id": r.id,
            "contact_id": r.contact_id,
            "external_jid": r.external_jid,
            "mode": r.mode,
            "status": r.status,
            "unread_count": r.unread_count,
            "last_message_at": r.last_message_at,
            "last_message_preview": r.last_message_preview,
            "assigned_to": r.assigned_to,
            "archived": bool(r.archived),
            "muted": bool(r.muted),
            "inbox_visibility": r.inbox_visibility,
        }
        for r in rows
    ]


@router.post("/workspaces/{workspace_id}/crm/conversations", status_code=201)
def create_conversation(
    workspace_id: str,
    body: ConversationCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    contact = db.get(CrmContact, body.contact_id)
    if not contact:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Contact not found"})
    assert_same_workspace(workspace_id, contact.workspace_id, "Contact")
    now = utc_now_iso()
    row = CrmConversation(
        workspace_id=workspace_id,
        contact_id=contact.id,
        external_jid=body.external_jid.strip()[:160],
        mode=body.mode if body.mode in {"ai", "manual"} else "manual",
        status="open",
        unread_count=0,
        last_message_at=now,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    return {"id": row.id, "contact_id": row.contact_id, "mode": row.mode, "status": row.status}


@router.get("/crm/conversations/{conversation_id}/messages")
def list_messages(
    conversation_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    conv = db.get(CrmConversation, conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Conversation not found"})
    require_member_ctx(db, user, conv.workspace_id)
    rows = list(
        db.scalars(
            select(CrmMessage)
            .where(CrmMessage.conversation_id == conversation_id)
            .order_by(CrmMessage.created_at.asc())
        ).all()
    )
    return [
        {
            "id": m.id,
            "direction": m.direction,
            "sender_name": m.sender_name,
            "content": m.content,
            "created_at": m.created_at,
            "starred": bool(m.starred),
            "reactions": m.reactions or [],
            "forwarded_from": m.forwarded_from,
            **shown(m, MESSAGE_COLUMNS),
        }
        for m in rows
    ]


@router.post("/crm/conversations/{conversation_id}/messages", status_code=201)
def create_message(
    conversation_id: str,
    body: MessageCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    conv = db.get(CrmConversation, conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Conversation not found"})
    require_editor_ctx(db, user, conv.workspace_id)
    if body.direction not in {"inbound", "outbound_ai", "outbound_human", "whisper"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid message direction"})
    content = body.content.strip()
    if not content and not body.media_storage_id:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Pesannya masih kosong."})
    if body.direction in {"outbound_ai", "outbound_human"}:
        contact = db.get(CrmContact, conv.contact_id)
        assert_customer_message(db, conv.workspace_id, content, opted_out=bool(contact and contact.opted_out))
    now = utc_now_iso()
    msg = CrmMessage(
        workspace_id=conv.workspace_id,
        conversation_id=conv.id,
        direction=body.direction,
        sender_user_id=user.id if body.direction in {"outbound_human", "whisper"} else None,
        sender_name=body.sender_name or user.name,
        content=content,
        created_at=now,
    )
    fill(db, msg, body)
    conv.last_message_at = now
    conv.last_message_preview = (content or body.media_file_name or "Lampiran")[:200]
    conv.updated_at = now
    db.add(msg)
    db.commit()
    return {"id": msg.id, "direction": msg.direction, "content": msg.content, "created_at": msg.created_at}


# Quick Replies
@router.get("/workspaces/{workspace_id}/crm/quick-replies")
def list_quick_replies(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    rows = list(db.scalars(select(CrmQuickReply).where(CrmQuickReply.workspace_id == workspace_id)).all())
    return [
        {"id": r.id, "shortcut": r.shortcut, "title": r.title, "body": r.body, "updated_at": r.updated_at}
        for r in rows
    ]


@router.post("/workspaces/{workspace_id}/crm/quick-replies", status_code=201)
def create_quick_reply(
    workspace_id: str,
    body: QuickReplyCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    now = utc_now_iso()
    row = CrmQuickReply(
        workspace_id=workspace_id,
        shortcut=clean_text(body.shortcut, "Shortcut", min_len=1, max_len=60).lstrip("/"),
        title=clean_text(body.title, "Title", min_len=1, max_len=120),
        body=clean_text(body.body, "Body", min_len=1, max_len=2000),
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    return {"id": row.id, "shortcut": row.shortcut, "title": row.title, "body": row.body, "updated_at": row.updated_at}


@router.delete("/crm/quick-replies/{qr_id}")
def delete_quick_reply(
    qr_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmQuickReply, qr_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Quick reply not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


# Tasks
@router.get("/workspaces/{workspace_id}/crm/tasks")
def list_tasks(
    workspace_id: str,
    contact_id: str | None = Query(default=None),
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    stmt = select(CrmTask).where(CrmTask.workspace_id == workspace_id)
    if contact_id:
        stmt = stmt.where(CrmTask.contact_id == contact_id)
    rows = list(db.scalars(stmt.order_by(CrmTask.completed.asc(), CrmTask.created_at.desc())).all())
    return [_serialize_task(t) for t in rows]


@router.post("/workspaces/{workspace_id}/crm/tasks", status_code=201)
def create_task(
    workspace_id: str,
    body: TaskCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    if body.contact_id:
        c = db.get(CrmContact, body.contact_id)
        if not c:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Contact not found"})
        assert_same_workspace(workspace_id, c.workspace_id, "Contact")
    now = utc_now_iso()
    row = CrmTask(
        workspace_id=workspace_id,
        contact_id=body.contact_id,
        title=clean_text(body.title, "Task title", min_len=1, max_len=200),
        description=(body.description or "").strip()[:2000] or None,
        due_at=body.due_at,
        completed=False,
        assigned_to=user.id,
        created_by=user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    return _serialize_task(row)


@router.patch("/crm/tasks/{task_id}")
def update_task(
    task_id: str,
    body: TaskPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmTask, task_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Task not found"})
    require_editor_ctx(db, user, row.workspace_id)
    if body.title is not None:
        row.title = clean_text(body.title, "Task title", min_len=1, max_len=200)
    if body.description is not None:
        row.description = body.description.strip()[:2000] or None
    if body.due_at is not None:
        row.due_at = body.due_at or None
    now = utc_now_iso()
    if body.completed is not None:
        row.completed = bool(body.completed)
        row.completed_at = now if body.completed else None
    row.updated_at = now
    db.commit()
    return _serialize_task(row)


@router.delete("/crm/tasks/{task_id}")
def delete_task(
    task_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmTask, task_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Task not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


# CRM Settings
@router.get("/workspaces/{workspace_id}/crm/settings")
def get_crm_settings(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_member_ctx(db, user, workspace_id)
    row = ensure_crm_settings(db, workspace_id)
    db.commit()
    return _serialize_settings(row)


@router.patch("/workspaces/{workspace_id}/crm/settings")
def update_crm_settings(
    workspace_id: str,
    body: CrmSettingsPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_admin_ctx(db, user, workspace_id)
    row = ensure_crm_settings(db, workspace_id)
    if body.escalation_keywords is not None:
        row.escalation_keywords = clean_keywords(body.escalation_keywords)
    if body.auto_create_contacts is not None:
        row.auto_create_contacts = bool(body.auto_create_contacts)
    if body.default_currency is not None:
        row.default_currency = body.default_currency.strip().upper()[:12] or DEFAULT_CURRENCY
    if body.restrict_sales_to_assigned is not None:
        row.restrict_sales_to_assigned = bool(body.restrict_sales_to_assigned)
    if body.sla_reassign_minutes is not None:
        # 0 berarti pemindahan otomatis dimatikan
        row.sla_reassign_minutes = max(0, min(1440, int(body.sla_reassign_minutes)))
    for field in ("meta_pixel_id", "ga4_measurement_id", "tiktok_pixel_id", "webhook_url"):
        val = getattr(body, field)
        if val is not None:
            setattr(row, field, val.strip() or None)
    if body.tag_definitions is not None:
        cleaned_tags: list[dict[str, str]] = []
        seen: set[str] = set()
        for td in body.tag_definitions:
            tname = str(td.get("name", "")).strip()[:40]
            if not tname or tname.lower() in seen:
                continue
            seen.add(tname.lower())
            cleaned_tags.append({"name": tname, "color": clean_tag_color(td.get("color"))})
        row.tag_definitions = cleaned_tags
    if body.contact_field_definitions is not None:
        row.contact_field_definitions = clean_contact_field_definitions(body.contact_field_definitions)
    fill(db, row, body)
    row.updated_at = utc_now_iso()
    db.commit()
    return _serialize_settings(row)


# Stage Suggestions
@router.get("/workspaces/{workspace_id}/crm/stage-suggestions")
def list_stage_suggestions(
    workspace_id: str,
    status: str | None = Query(default=None),
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    stmt = select(CrmStageSuggestion).where(CrmStageSuggestion.workspace_id == workspace_id)
    if status in {"pending", "approved", "dismissed"}:
        stmt = stmt.where(CrmStageSuggestion.status == status)
    rows = list(db.scalars(stmt.order_by(CrmStageSuggestion.created_at.desc())).all())
    return [_serialize_suggestion(s) for s in rows]


@router.post("/workspaces/{workspace_id}/crm/stage-suggestions", status_code=201)
def create_stage_suggestion(
    workspace_id: str,
    body: StageSuggestionCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    contact = db.get(CrmContact, body.contact_id)
    if not contact:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Contact not found"})
    assert_same_workspace(workspace_id, contact.workspace_id, "Contact")
    now = utc_now_iso()
    row = CrmStageSuggestion(
        workspace_id=workspace_id,
        contact_id=contact.id,
        conversation_id=body.conversation_id,
        from_stage_id=contact.stage_id,
        to_stage_id=clean_text(body.to_stage_id, "Target stage", min_len=1, max_len=80),
        confidence=body.confidence,
        reason=clean_text(body.reason, "Reason", min_len=1, max_len=500),
        status="pending",
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    return _serialize_suggestion(row)


@router.post("/crm/stage-suggestions/{suggestion_id}/resolve")
def resolve_stage_suggestion(
    suggestion_id: str,
    body: StageSuggestionResolve,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmStageSuggestion, suggestion_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Stage suggestion not found"})
    require_editor_ctx(db, user, row.workspace_id)
    if body.action not in {"approve", "dismiss"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Action must be 'approve' or 'dismiss'"})
    now = utc_now_iso()
    if body.action == "approve":
        contact = db.get(CrmContact, row.contact_id)
        if contact:
            pipeline = db.get(CrmPipeline, contact.pipeline_id)
            contact.stage_id = row.to_stage_id
            if pipeline and row.to_stage_id in build_won_stage_ids([pipeline]) and not contact.won_at:
                contact.won_at = now
            contact.updated_at = now
        row.status = "approved"
    else:
        row.status = "dismissed"
    row.resolved_by = user.id
    row.resolved_at = now
    row.updated_at = now
    db.commit()
    return _serialize_suggestion(row)
