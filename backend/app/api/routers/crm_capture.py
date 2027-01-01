"""CRM Capture router: WA Rotator Links + Lead Forms / Quote Calculator (auth + public endpoints)."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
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
from app.db.models import User, utc_now_iso
from app.db.models_fase3 import (
    CrmContact,
    CrmFormSession,
    CrmLeadForm,
    CrmPipeline,
    CrmRotatorClick,
    CrmRotatorLink,
)
from app.db.session import get_db
from app.domain.crm_form_calc import (
    calculate_form_quote,
    format_quote_estimate_text,
    sanitize_raw_custom_css,
    sanitize_raw_custom_html,
)
from app.domain.crm_rotator_booking import (
    apply_rotator_template,
    build_wa_url,
    clean_slug,
    pick_rotator_operator,
)
from app.domain.crm_shared import DEFAULT_CURRENCY, clean_tags, normalize_phone
from app.domain.validation import clean_text

router = APIRouter(tags=["crm-capture"])


# ---------------------------------------------------------------------------
# Serializers & Schemas
# ---------------------------------------------------------------------------

def _serialize_rotator(r: CrmRotatorLink) -> dict[str, Any]:
    return {
        "id": r.id,
        "workspace_id": r.workspace_id,
        "name": r.name,
        "slug": r.slug,
        "mode": r.mode,
        "status": r.status,
        "company_phone": r.company_phone,
        "operators": list(r.operators or []),
        "message_template": r.message_template,
        "widget_design": r.widget_design,
        "next_operator_index": r.next_operator_index,
        "clicks": r.clicks,
        "created_at": r.created_at,
        "updated_at": r.updated_at,
    }


def _serialize_form(f: CrmLeadForm) -> dict[str, Any]:
    return {
        "id": f.id,
        "workspace_id": f.workspace_id,
        "name": f.name,
        "slug": f.slug,
        "title": f.title,
        "description": f.description,
        "status": f.status,
        "pipeline_id": f.pipeline_id,
        "stage_id": f.stage_id,
        "fields": list(f.fields or []),
        "design": f.design or {},
        "submit_button_text": f.submit_button_text,
        "after_submit_action": f.after_submit_action,
        "success_message": f.success_message,
        "redirect_url": f.redirect_url,
        "whatsapp_number": f.whatsapp_number,
        "whatsapp_message_template": f.whatsapp_message_template,
        "assignee_mode": f.assignee_mode or "none",
        "rotation_mode": f.rotation_mode or "round_robin",
        "operators": list(f.operators or []),
        "tags": list(f.tags or []),
        "unbundled_consent": f.unbundled_consent,
        "submissions_count": f.submissions_count,
        "created_at": f.created_at,
        "updated_at": f.updated_at,
    }


class RotatorCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    slug: str = Field(min_length=2, max_length=80)
    mode: str = "round_robin"
    status: str = "active"
    company_phone: str | None = None
    operators: list[dict[str, Any]]
    message_template: str | None = None
    widget_design: dict[str, Any] | None = None


class RotatorPatch(BaseModel):
    name: str | None = None
    slug: str | None = None
    mode: str | None = None
    status: str | None = None
    company_phone: str | None = None
    operators: list[dict[str, Any]] | None = None
    message_template: str | None = None
    widget_design: dict[str, Any] | None = None


class RotatorClickRequest(BaseModel):
    utm_source: str | None = None
    utm_medium: str | None = None
    utm_campaign: str | None = None
    visitor_name: str | None = None
    visitor_phone: str | None = None


class LeadFormCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    slug: str = Field(min_length=2, max_length=80)
    title: str | None = None
    description: str | None = None
    status: str = "active"
    pipeline_id: str | None = None
    stage_id: str | None = None
    fields: list[dict[str, Any]]
    design: dict[str, Any] | None = None
    submit_button_text: str | None = None
    after_submit_action: str = "message"
    success_message: str | None = None
    redirect_url: str | None = None
    whatsapp_number: str | None = None
    whatsapp_message_template: str | None = None
    assignee_mode: str = "none"
    rotation_mode: str = "round_robin"
    operators: list[dict[str, Any]] | None = None
    tags: list[str] | None = None
    unbundled_consent: dict[str, Any] | None = None


class LeadFormPatch(BaseModel):
    name: str | None = None
    slug: str | None = None
    title: str | None = None
    description: str | None = None
    status: str | None = None
    pipeline_id: str | None = None
    stage_id: str | None = None
    fields: list[dict[str, Any]] | None = None
    design: dict[str, Any] | None = None
    submit_button_text: str | None = None
    after_submit_action: str | None = None
    success_message: str | None = None
    redirect_url: str | None = None
    whatsapp_number: str | None = None
    whatsapp_message_template: str | None = None
    tags: list[str] | None = None
    unbundled_consent: dict[str, Any] | None = None


class PublicQuoteRequest(BaseModel):
    values: dict[str, Any] = Field(default_factory=dict)


class PublicFormSubmitRequest(BaseModel):
    values: dict[str, Any] = Field(default_factory=dict)
    session_token: str | None = None
    utm_source: str | None = None
    utm_medium: str | None = None
    utm_campaign: str | None = None
    service_accepted: bool = False
    marketing_accepted: bool = False
    cross_border_accepted: bool = False


def _sanitize_operators(operators: list[dict[str, Any]], *, min_count: int = 1) -> list[dict[str, Any]]:
    cleaned: list[dict[str, Any]] = []
    for idx, op in enumerate(operators):
        op_name = clean_text(str(op.get("name", "")), f"Operator {idx + 1} name", min_len=1, max_len=120)
        op_phone = normalize_phone(str(op.get("phone", "")), indonesia_0_to_62=True)
        if not op_phone or len(op_phone) < 6:
            raise HTTPException(
                status_code=400,
                detail={"code": "BAD_REQUEST", "message": f"Operator {op_name} phone must have at least 6 digits"},
            )
        cleaned.append(
            {
                "id": str(op.get("id") or f"op_{idx + 1}"),
                "name": op_name,
                "phone": op_phone,
                "active": bool(op.get("active", True)),
                "roleLabel": str(op.get("roleLabel") or "").strip()[:60] or None,
            }
        )
    if len(cleaned) < min_count:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": f"At least {min_count} operator(s) required"},
        )
    return cleaned


def _sanitize_design(design: dict[str, Any] | None) -> dict[str, Any]:
    if not design:
        return {}
    out = dict(design)
    if "customHtml" in out:
        out["customHtml"] = sanitize_raw_custom_html(out.get("customHtml"))
    if "customCss" in out:
        out["customCss"] = sanitize_raw_custom_css(out.get("customCss"))
    return out


# ---------------------------------------------------------------------------
# Authenticated: WA Rotators
# ---------------------------------------------------------------------------

@router.get("/workspaces/{workspace_id}/crm/rotators")
def list_rotators(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    rows = list(
        db.scalars(
            select(CrmRotatorLink)
            .where(CrmRotatorLink.workspace_id == workspace_id)
            .order_by(CrmRotatorLink.updated_at.desc())
        ).all()
    )
    return [_serialize_rotator(r) for r in rows]


@router.post("/workspaces/{workspace_id}/crm/rotators", status_code=201)
def create_rotator(
    workspace_id: str,
    body: RotatorCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    name = clean_text(body.name, "Rotator name", min_len=1, max_len=120)
    slug = clean_slug(body.slug)
    if body.mode not in {"round_robin", "random", "sequential"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid rotator mode"})
    if body.status not in {"active", "paused"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid status"})
    if db.scalar(select(CrmRotatorLink).where(CrmRotatorLink.slug == slug)):
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "This rotator slug is already in use"})
    ops = _sanitize_operators(body.operators, min_count=1)
    now = utc_now_iso()
    row = CrmRotatorLink(
        workspace_id=workspace_id,
        name=name,
        slug=slug,
        mode=body.mode,
        status=body.status,
        company_phone=normalize_phone(body.company_phone, indonesia_0_to_62=True),
        operators=ops,
        message_template=(body.message_template or "").strip()[:1000] or None,
        widget_design=body.widget_design,
        next_operator_index=0,
        clicks=0,
        created_by=user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    return _serialize_rotator(row)


@router.patch("/crm/rotators/{rotator_id}")
def update_rotator(
    rotator_id: str,
    body: RotatorPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmRotatorLink, rotator_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Rotator link not found"})
    require_editor_ctx(db, user, row.workspace_id)
    if body.name is not None:
        row.name = clean_text(body.name, "Rotator name", min_len=1, max_len=120)
    if body.slug is not None:
        slug = clean_slug(body.slug)
        dup = db.scalar(select(CrmRotatorLink).where(CrmRotatorLink.slug == slug, CrmRotatorLink.id != row.id))
        if dup:
            raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "This rotator slug is already in use"})
        row.slug = slug
    if body.mode is not None and body.mode in {"round_robin", "random", "sequential"}:
        row.mode = body.mode
    if body.status is not None and body.status in {"active", "paused"}:
        row.status = body.status
    if body.company_phone is not None:
        row.company_phone = normalize_phone(body.company_phone, indonesia_0_to_62=True)
    if body.operators is not None:
        row.operators = _sanitize_operators(body.operators, min_count=1)
    if body.message_template is not None:
        row.message_template = body.message_template.strip()[:1000] or None
    if body.widget_design is not None:
        row.widget_design = body.widget_design
    row.updated_at = utc_now_iso()
    db.commit()
    return _serialize_rotator(row)


@router.delete("/crm/rotators/{rotator_id}")
def delete_rotator(
    rotator_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmRotatorLink, rotator_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Rotator link not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


@router.get("/crm/rotators/{rotator_id}/clicks")
def list_rotator_clicks(
    rotator_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    row = db.get(CrmRotatorLink, rotator_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Rotator link not found"})
    require_member_ctx(db, user, row.workspace_id)
    clicks = list(
        db.scalars(
            select(CrmRotatorClick)
            .where(CrmRotatorClick.rotator_id == rotator_id)
            .order_by(CrmRotatorClick.created_at.desc())
        ).all()
    )
    return [
        {
            "id": c.id,
            "operator_name": c.operator_name,
            "operator_phone": c.operator_phone,
            "utm_source": c.utm_source,
            "utm_medium": c.utm_medium,
            "utm_campaign": c.utm_campaign,
            "created_at": c.created_at,
        }
        for c in clicks[:100]
    ]


# ---------------------------------------------------------------------------
# Public: WA Rotator
# ---------------------------------------------------------------------------

@router.get("/public/rotator/{slug}")
def get_public_rotator(slug: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.scalar(select(CrmRotatorLink).where(CrmRotatorLink.slug == slug.strip().lower()))
    if not row or row.status != "active":
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Tautan WhatsApp tidak tersedia."})
    active_ops = [op for op in (row.operators or []) if op.get("active", True) is not False]
    return {
        "name": row.name,
        "slug": row.slug,
        "mode": row.mode,
        "active_operator_count": len(active_ops),
        "clicks": row.clicks,
        "widget_design": row.widget_design or {},
    }


@router.post("/public/rotator/{slug}/click")
def click_public_rotator(
    slug: str,
    body: RotatorClickRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.scalar(select(CrmRotatorLink).where(CrmRotatorLink.slug == slug.strip().lower()))
    if not row or row.status != "active":
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Tautan WhatsApp tidak tersedia."})
    chosen, next_idx = pick_rotator_operator(list(row.operators or []), row.mode, row.next_operator_index)
    target_phone = str(chosen.get("phone") or row.company_phone or "")
    message = apply_rotator_template(
        row.message_template,
        oname=str(chosen.get("name") or ""),
        company_number=str(row.company_phone or target_phone),
        utm_source=body.utm_source or "",
        utm_medium=body.utm_medium or "",
        utm_campaign=body.utm_campaign or "",
    )
    wa_url = build_wa_url(target_phone, message)
    now = utc_now_iso()
    click = CrmRotatorClick(
        workspace_id=row.workspace_id,
        rotator_id=row.id,
        operator_id=chosen.get("id"),
        operator_name=str(chosen.get("name") or ""),
        operator_phone=target_phone,
        utm_source=(body.utm_source or "").strip()[:120] or None,
        utm_medium=(body.utm_medium or "").strip()[:120] or None,
        utm_campaign=(body.utm_campaign or "").strip()[:120] or None,
        created_at=now,
    )
    row.next_operator_index = next_idx
    row.clicks = int(row.clicks or 0) + 1
    row.updated_at = now
    db.add(click)
    db.commit()
    return {
        "click_id": click.id,
        "operator_name": click.operator_name,
        "operator_phone": click.operator_phone,
        "message": message or "",
        "wa_url": wa_url,
    }


# ---------------------------------------------------------------------------
# Authenticated: Lead Forms
# ---------------------------------------------------------------------------

@router.get("/workspaces/{workspace_id}/crm/forms")
def list_lead_forms(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    rows = list(
        db.scalars(
            select(CrmLeadForm)
            .where(CrmLeadForm.workspace_id == workspace_id)
            .order_by(CrmLeadForm.updated_at.desc())
        ).all()
    )
    return [_serialize_form(f) for f in rows]


@router.post("/workspaces/{workspace_id}/crm/forms", status_code=201)
def create_lead_form(
    workspace_id: str,
    body: LeadFormCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    name = clean_text(body.name, "Form name", min_len=1, max_len=120)
    slug = clean_slug(body.slug)
    if db.scalar(select(CrmLeadForm).where(CrmLeadForm.slug == slug)):
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "This form slug is already in use"})
    if not body.fields:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "At least one form field is required"})
    if body.after_submit_action not in {"message", "redirect", "whatsapp"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid after-submit action"})
    pipeline = db.get(CrmPipeline, body.pipeline_id) if body.pipeline_id else ensure_default_pipeline(db, workspace_id)
    if not pipeline:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Pipeline not found"})
    assert_same_workspace(workspace_id, pipeline.workspace_id, "Pipeline")
    stages = list(pipeline.stages or [])
    stage_id = body.stage_id or (str(stages[0]["id"]) if stages else "new_lead")
    ops = _sanitize_operators(body.operators, min_count=0) if body.operators else []
    now = utc_now_iso()
    row = CrmLeadForm(
        workspace_id=workspace_id,
        name=name,
        slug=slug,
        title=(body.title or name).strip()[:160],
        description=(body.description or "").strip()[:500] or None,
        status=body.status if body.status in {"active", "paused"} else "active",
        pipeline_id=pipeline.id,
        stage_id=stage_id,
        fields=body.fields[:30],
        design=_sanitize_design(body.design),
        submit_button_text=(body.submit_button_text or "Kirim Permintaan").strip()[:60],
        after_submit_action=body.after_submit_action,
        success_message=(body.success_message or "Terima kasih! Data Anda sudah kami terima.").strip()[:500],
        redirect_url=(body.redirect_url or "").strip()[:2048] or None,
        whatsapp_number=normalize_phone(body.whatsapp_number, indonesia_0_to_62=True),
        whatsapp_message_template=(body.whatsapp_message_template or "").strip()[:1000] or None,
        assignee_mode=body.assignee_mode if body.assignee_mode in {"none", "rotator"} else "none",
        rotation_mode=body.rotation_mode if body.rotation_mode in {"round_robin", "random"} else "round_robin",
        operators=ops,
        next_operator_index=0,
        tags=clean_tags(body.tags),
        unbundled_consent=body.unbundled_consent,
        submissions_count=0,
        created_by=user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    return _serialize_form(row)


@router.patch("/crm/forms/{form_id}")
def update_lead_form(
    form_id: str,
    body: LeadFormPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmLeadForm, form_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Lead form not found"})
    require_editor_ctx(db, user, row.workspace_id)
    if body.name is not None:
        row.name = clean_text(body.name, "Form name", min_len=1, max_len=120)
    if body.slug is not None:
        slug = clean_slug(body.slug)
        dup = db.scalar(select(CrmLeadForm).where(CrmLeadForm.slug == slug, CrmLeadForm.id != row.id))
        if dup:
            raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "This form slug is already in use"})
        row.slug = slug
    if body.title is not None:
        row.title = body.title.strip()[:160] or row.name
    if body.description is not None:
        row.description = body.description.strip()[:500] or None
    if body.status is not None and body.status in {"active", "paused"}:
        row.status = body.status
    if body.fields is not None:
        if not body.fields:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "At least one form field is required"})
        row.fields = body.fields[:30]
    if body.design is not None:
        row.design = _sanitize_design(body.design)
    if body.submit_button_text is not None:
        row.submit_button_text = body.submit_button_text.strip()[:60] or "Kirim"
    if body.after_submit_action is not None and body.after_submit_action in {"message", "redirect", "whatsapp"}:
        row.after_submit_action = body.after_submit_action
    if body.success_message is not None:
        row.success_message = body.success_message.strip()[:500] or None
    if body.redirect_url is not None:
        row.redirect_url = body.redirect_url.strip()[:2048] or None
    if body.whatsapp_number is not None:
        row.whatsapp_number = normalize_phone(body.whatsapp_number, indonesia_0_to_62=True)
    if body.whatsapp_message_template is not None:
        row.whatsapp_message_template = body.whatsapp_message_template.strip()[:1000] or None
    if body.tags is not None:
        row.tags = clean_tags(body.tags)
    if body.unbundled_consent is not None:
        row.unbundled_consent = body.unbundled_consent
    row.updated_at = utc_now_iso()
    db.commit()
    return _serialize_form(row)


@router.delete("/crm/forms/{form_id}")
def delete_lead_form(
    form_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmLeadForm, form_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Lead form not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


@router.get("/crm/forms/{form_id}/sessions")
def list_form_sessions(
    form_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    row = db.get(CrmLeadForm, form_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Lead form not found"})
    require_member_ctx(db, user, row.workspace_id)
    sessions = list(
        db.scalars(
            select(CrmFormSession)
            .where(CrmFormSession.form_id == form_id)
            .order_by(CrmFormSession.last_active_at.desc())
        ).all()
    )
    return [
        {
            "id": s.id,
            "status": s.status,
            "lead_name": s.lead_name,
            "lead_phone": s.lead_phone,
            "lead_email": s.lead_email,
            "contact_id": s.contact_id,
            "submitted_at": s.submitted_at,
            "utm_source": s.utm_source,
            "consent_audit": s.consent_audit,
        }
        for s in sessions[:100]
    ]


# ---------------------------------------------------------------------------
# Public: Lead Forms & Quote Calculator
# ---------------------------------------------------------------------------

@router.get("/public/forms/{slug}")
def get_public_form(slug: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    form = db.scalar(select(CrmLeadForm).where(CrmLeadForm.slug == slug.strip().lower()))
    if not form or form.status != "active":
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Formulir tidak tersedia."})
    return {
        "name": form.name,
        "slug": form.slug,
        "title": form.title or form.name,
        "description": form.description,
        "fields": list(form.fields or []),
        "design": form.design or {},
        "submit_button_text": form.submit_button_text or "Kirim",
        "after_submit_action": form.after_submit_action,
        "unbundled_consent": form.unbundled_consent,
    }


@router.post("/public/forms/{slug}/quote")
def preview_public_form_quote(
    slug: str,
    body: PublicQuoteRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    form = db.scalar(select(CrmLeadForm).where(CrmLeadForm.slug == slug.strip().lower()))
    if not form or form.status != "active":
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Formulir tidak tersedia."})
    quote = calculate_form_quote(list(form.fields or []), form.design or {}, body.values)
    quote["formatted"] = format_quote_estimate_text(quote)
    return quote


@router.post("/public/forms/{slug}/submit", status_code=201)
def submit_public_form(
    slug: str,
    body: PublicFormSubmitRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    form = db.scalar(select(CrmLeadForm).where(CrmLeadForm.slug == slug.strip().lower()))
    if not form or form.status != "active":
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Formulir tidak tersedia."})

    consent_cfg = form.unbundled_consent or {}
    if consent_cfg.get("enabled") and consent_cfg.get("requireServiceConsent") and not body.service_accepted:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Persetujuan pemrosesan layanan wajib dicentang (UU PDP)."},
        )

    fields = list(form.fields or [])
    values = dict(body.values or {})
    mapped: dict[str, str] = {}
    notes_parts: list[str] = []

    for f in fields:
        fid = str(f.get("id", ""))
        label = str(f.get("label", fid))
        raw = values.get(fid)
        val_str = ", ".join(str(x) for x in raw) if isinstance(raw, list) else str(raw if raw is not None else "").strip()
        if f.get("required") and not val_str:
            raise HTTPException(
                status_code=400,
                detail={"code": "BAD_REQUEST", "message": f'Field "{label}" wajib diisi.'},
            )
        map_to = f.get("mapTo") or f.get("map_to")
        if map_to in {"name", "phone", "email", "company", "notes"} and val_str:
            mapped[map_to] = val_str
        elif val_str:
            notes_parts.append(f"{label}: {val_str}")

    quote = calculate_form_quote(fields, form.design or {}, values)
    estimate_text = format_quote_estimate_text(quote)
    if estimate_text:
        notes_parts.append(f"Estimasi Quote: {estimate_text}")
    if mapped.get("notes"):
        notes_parts.insert(0, mapped["notes"])

    now = utc_now_iso()
    lead_name = mapped.get("name") or "Lead Form Visitor"
    lead_phone = normalize_phone(mapped.get("phone"), indonesia_0_to_62=True)
    lead_email = (mapped.get("email") or "").strip()[:160] or None

    assigned_op_name: str | None = None
    assigned_op_phone: str | None = None
    if form.assignee_mode == "rotator" and form.operators:
        chosen, next_idx = pick_rotator_operator(
            list(form.operators),
            form.rotation_mode or "round_robin",
            int(form.next_operator_index or 0),
        )
        form.next_operator_index = next_idx
        assigned_op_name = str(chosen.get("name") or "")
        assigned_op_phone = str(chosen.get("phone") or "")

    comp_id, comp_name = resolve_or_create_company_for_contact(
        db,
        workspace_id=form.workspace_id,
        company_name=mapped.get("company"),
        contact_email=lead_email,
    )
    settings = ensure_crm_settings(db, form.workspace_id)
    consent_audit = {
        "serviceAccepted": bool(body.service_accepted),
        "marketingAccepted": bool(body.marketing_accepted),
        "crossBorderAccepted": bool(body.cross_border_accepted),
        "capturedAt": now,
        "regulation": "UU PDP No. 27/2022",
    }

    existing_contact = (
        db.scalar(
            select(CrmContact).where(
                CrmContact.workspace_id == form.workspace_id,
                CrmContact.phone == lead_phone,
            )
        )
        if lead_phone
        else None
    )
    note_blob = f'Form "{form.name}" (/f/{form.slug})\n' + "\n".join(notes_parts)
    merged_tags = clean_tags([*(form.tags or []), "lead-form", form.slug])

    if existing_contact:
        contact = existing_contact
        contact.tags = clean_tags([*(contact.tags or []), *merged_tags])
        contact.notes = f"{contact.notes}\n\n{note_blob}" if contact.notes else note_blob
        if lead_email and not contact.email:
            contact.email = lead_email
        if comp_id and not contact.company_id:
            contact.company_id = comp_id
            contact.company = comp_name
        if quote["enabled"] and quote["total"] > 0:
            contact.deal_value = float(quote["total"])
            contact.currency = quote["currency"]
        contact.consent_audit = consent_audit
        contact.updated_at = now
    else:
        contact = CrmContact(
            workspace_id=form.workspace_id,
            name=lead_name,
            phone=lead_phone,
            email=lead_email,
            company=comp_name,
            company_id=comp_id,
            pipeline_id=form.pipeline_id,
            stage_id=form.stage_id,
            deal_value=float(quote["total"]) if quote["enabled"] and quote["total"] > 0 else None,
            currency=quote["currency"] if quote["enabled"] else (settings.default_currency or DEFAULT_CURRENCY),
            tags=merged_tags,
            notes=note_blob,
            assigned_operator_name=assigned_op_name,
            assigned_operator_phone=assigned_op_phone,
            source="form",
            source_form_id=form.id,
            source_form_name=form.name,
            utm_source=(body.utm_source or "").strip()[:120] or None,
            utm_medium=(body.utm_medium or "").strip()[:120] or None,
            utm_campaign=(body.utm_campaign or "").strip()[:120] or None,
            consent_audit=consent_audit,
            created_at=now,
            updated_at=now,
        )
        db.add(contact)
        db.flush()

    session = CrmFormSession(
        workspace_id=form.workspace_id,
        form_id=form.id,
        form_name=form.name,
        form_slug=form.slug,
        session_token=(body.session_token or f"fs_{contact.id[:12]}")[:120],
        status="submitted",
        step_reached=1,
        total_steps=1,
        lead_name=lead_name,
        lead_phone=lead_phone,
        lead_email=lead_email,
        partial_values={str(k): str(v) for k, v in values.items()},
        contact_id=contact.id,
        assigned_operator_name=assigned_op_name,
        assigned_operator_phone=assigned_op_phone,
        utm_source=(body.utm_source or "").strip()[:120] or None,
        utm_medium=(body.utm_medium or "").strip()[:120] or None,
        utm_campaign=(body.utm_campaign or "").strip()[:120] or None,
        consent_audit=consent_audit,
        started_at=now,
        last_active_at=now,
        submitted_at=now,
    )
    form.submissions_count = int(form.submissions_count or 0) + 1
    form.updated_at = now
    db.add(session)
    db.commit()

    wa_url: str | None = None
    if form.after_submit_action == "whatsapp" and (assigned_op_phone or form.whatsapp_number):
        wa_text = (form.whatsapp_message_template or f"Halo, saya {lead_name} baru mengisi form {form.name}.").strip()
        if estimate_text:
            wa_text = f"{wa_text} Estimasi: {estimate_text}"
        wa_url = build_wa_url(assigned_op_phone or form.whatsapp_number or "", wa_text)

    return {
        "contact_id": contact.id,
        "session_id": session.id,
        "quote": {**quote, "formatted": estimate_text},
        "after_submit_action": form.after_submit_action,
        "success_message": form.success_message or "Terima kasih! Data Anda sudah kami terima.",
        "redirect_url": form.redirect_url if form.after_submit_action == "redirect" else None,
        "wa_url": wa_url,
    }
