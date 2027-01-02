"""Documents Studio & Approval Queue router (convex/documents.ts)."""
from datetime import datetime, timedelta, timezone

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_admin_ctx, require_editor_ctx, require_member_ctx, require_user
from app.db.models import DecisionLineage, User, utc_now_iso
from app.db.models_fase2 import (
    ApprovalQueueItem,
    BusinessDocument,
    CompanyBrandKit,
    CompanyDocTemplate,
)
from app.db.session import get_db
from app.domain.brief_guard import assert_document_discount, assert_public_text
from app.domain.columns import columns, fill, shown
from app.domain.document_studio import (
    compute_document_totals,
    default_template_header_title,
    default_template_prefix,
    extract_and_sanitize_document_html_and_css,
    format_doc_money,
    generate_doc_number_prefix,
    render_cover_message,
    render_document_html,
    sanitize_document_accent_color,
    sanitize_document_google_fonts,
    sanitize_layout_preset,
    sanitize_sample_merge_values,
)
from app.domain.validation import clean_text

router = APIRouter(tags=["documents"])


KIT_LOGOS = ("logo_light_storage_id", "logo_light_url", "logo_dark_storage_id", "logo_dark_url")


class BrandKitPutRequest(columns(CompanyBrandKit, *KIT_LOGOS)):
    company_name: str = Field(min_length=1, max_length=160)
    tagline: str | None = None
    logo_url: str | None = None
    address: str | None = None
    phone: str | None = None
    email: str | None = None
    website: str | None = None
    tax_id: str | None = None
    bank_details: str | None = None
    signature_name: str | None = None
    signature_title: str | None = None
    accent_color: str = "#2563eb"
    brand_voice_tone: str = "professional"
    brand_voice_notes: str | None = None


class BrandKitPatchRequest(columns(
    CompanyBrandKit, *KIT_LOGOS, "company_name", "tagline", "address", "phone", "email", "website", "tax_id", "bank_details",
    "signature_name", "signature_title", "accent_color", "brand_voice_tone", "brand_voice_notes")):
    pass


class DocTemplateCreateRequest(BaseModel):
    kind: str = "quotation"
    name: str
    prefix: str | None = None
    currency: str = "IDR"
    tax_rate: float = 11.0
    validity_days: int = 14
    header_title: str | None = None
    intro_text: str = ""
    terms_text: str = ""
    footer_note: str = ""
    cover_message_template: str = "Halo {{customerName}}, terlampir dokumen {{docNumber}} senilai {{total}}."
    is_default: bool = False
    design_html: str | None = None
    design_css: str | None = None
    design_google_fonts: list[str] = []
    layout_preset: str = "modern_quotation"
    sample_merge_values: list[dict] = []


class DocCreateRequest(columns(BusinessDocument, "source_kind", "contact_id", "conversation_id")):
    kind: str = "quotation"
    template_id: str | None = None
    customer_name: str
    customer_phone: str | None = None
    customer_email: str | None = None
    customer_company: str | None = None
    title: str
    items: list[dict] = []
    body_text: str | None = None
    currency: str = "IDR"
    discount: float = 0.0
    tax_rate: float = 11.0
    validity_days: int = 14


class ApprovalDecideRequest(BaseModel):
    decision: str  # approve | reject
    rejection_reason: str | None = None
    message: str | None = Field(default=None, max_length=4000)
    items: list[dict] | None = None
    discount: float | None = Field(default=None, ge=0)


def _ser_brand_kit(row: CompanyBrandKit | None, workspace_id: str) -> dict:
    if not row:
        return {
            "workspace_id": workspace_id,
            "company_name": "",
            "tagline": None,
            "address": None,
            "phone": None,
            "email": None,
            "website": None,
            "tax_id": None,
            "bank_details": None,
            "signature_name": None,
            "signature_title": None,
            "accent_color": "#2563eb",
            "brand_voice_tone": "professional",
            "brand_voice_notes": None,
        }
    return {
        "id": row.id,
        "workspace_id": row.workspace_id,
        "company_name": row.company_name,
        "tagline": row.tagline,
        "logo_url": row.logo_url,
        **shown(row, KIT_LOGOS),
        "address": row.address,
        "phone": row.phone,
        "email": row.email,
        "website": row.website,
        "tax_id": row.tax_id,
        "bank_details": row.bank_details,
        "signature_name": row.signature_name,
        "signature_title": row.signature_title,
        "accent_color": row.accent_color,
        "brand_voice_tone": row.brand_voice_tone,
        "brand_voice_notes": row.brand_voice_notes,
        "updated_at": row.updated_at,
    }


def _ser_doc_template(t: CompanyDocTemplate, include_draft: bool = True) -> dict:
    data = {
        "id": t.id,
        "workspace_id": t.workspace_id,
        "kind": t.kind,
        "name": t.name,
        "prefix": t.prefix,
        "currency": t.currency,
        "tax_rate": t.tax_rate,
        "validity_days": t.validity_days,
        "header_title": t.header_title,
        "intro_text": t.intro_text,
        "terms_text": t.terms_text,
        "footer_note": t.footer_note,
        "cover_message_template": t.cover_message_template,
        "is_default": t.is_default,
        "layout_preset": t.layout_preset,
        "design_status": t.design_status,
        "published_html": t.published_html,
        "published_css": t.published_css,
        "published_at": t.published_at,
        "updated_at": t.updated_at,
    }
    if include_draft:
        data["design_html"] = t.design_html
        data["design_css"] = t.design_css
        data["design_google_fonts"] = t.design_google_fonts or []
        data["sample_merge_values"] = t.sample_merge_values or []
    return data


def _ser_document(d: BusinessDocument, tpl: CompanyDocTemplate | None = None) -> dict:
    payload = {
        "id": d.id,
        "workspace_id": d.workspace_id,
        "doc_number": d.doc_number,
        "kind": d.kind,
        "template_id": d.template_id,
        "customer_name": d.customer_name,
        "customer_phone": d.customer_phone,
        "customer_email": d.customer_email,
        "customer_company": d.customer_company,
        "title": d.title,
        "items": d.items or [],
        "body_text": d.body_text,
        "currency": d.currency,
        "subtotal": d.subtotal,
        "discount": d.discount,
        "tax_rate": d.tax_rate,
        "tax_amount": d.tax_amount,
        "total": d.total,
        "total_formatted": format_doc_money(d.total, d.currency),
        "valid_until": d.valid_until,
        "status": d.status,
        "drafted_by": d.drafted_by,
        "approved_by": d.approved_by,
        "approved_at": d.approved_at,
        "sent_at": d.sent_at,
        "source_kind": d.source_kind,
        "contact_id": d.contact_id,
        "created_at": d.created_at,
        "updated_at": d.updated_at,
    }
    # Only published template fields leak into customer-facing documents (never design_html/css).
    if tpl and tpl.published_html:
        payload["published_html"] = tpl.published_html
        payload["published_css"] = tpl.published_css or ""
    return payload


def _ser_approval(a: ApprovalQueueItem) -> dict:
    return {
        "id": a.id,
        "workspace_id": a.workspace_id,
        "kind": a.kind,
        "status": a.status,
        "title": a.title,
        "summary": a.summary,
        "document_id": a.document_id,
        "customer_name": a.customer_name,
        "draft_message": a.draft_message,
        "requested_by": a.requested_by,
        "reviewed_by": a.reviewed_by,
        "reviewed_at": a.reviewed_at,
        "rejection_reason": a.rejection_reason,
        "created_at": a.created_at,
    }


@router.get("/workspaces/{workspace_id}/brand-kit")
def get_brand_kit(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_member_ctx(db, user, workspace_id)
    row = db.scalar(select(CompanyBrandKit).where(CompanyBrandKit.workspace_id == workspace_id))
    return _ser_brand_kit(row, workspace_id)


@router.put("/workspaces/{workspace_id}/brand-kit")
def put_brand_kit(
    workspace_id: str,
    body: BrandKitPutRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    row = db.scalar(select(CompanyBrandKit).where(CompanyBrandKit.workspace_id == workspace_id))
    now = utc_now_iso()
    tone = body.brand_voice_tone if body.brand_voice_tone in {"friendly", "professional", "casual", "executive"} else "professional"
    if not row:
        row = CompanyBrandKit(
            workspace_id=workspace_id,
            company_name=clean_text(body.company_name, "Company name", min_len=1, max_len=160),
            updated_at=now,
        )
        db.add(row)
    else:
        row.company_name = clean_text(body.company_name, "Company name", min_len=1, max_len=160)
    fill(db, row, body)
    row.tagline = (body.tagline or "").strip()[:240] or None
    row.logo_url = (body.logo_url or "").strip()[:500] or None
    row.address = (body.address or "").strip()[:500] or None
    row.phone = (body.phone or "").strip()[:60] or None
    row.email = (body.email or "").strip()[:160] or None
    row.website = (body.website or "").strip()[:300] or None
    row.tax_id = (body.tax_id or "").strip()[:80] or None
    row.bank_details = (body.bank_details or "").strip()[:500] or None
    row.signature_name = (body.signature_name or "").strip()[:120] or None
    row.signature_title = (body.signature_title or "").strip()[:120] or None
    row.accent_color = sanitize_document_accent_color(body.accent_color)
    row.brand_voice_tone = tone
    row.brand_voice_notes = (body.brand_voice_notes or "").strip()[:600] or None
    row.updated_at = now
    db.commit()
    return _ser_brand_kit(row, workspace_id)


@router.patch("/workspaces/{workspace_id}/brand-kit")
def patch_brand_kit(
    workspace_id: str,
    body: BrandKitPatchRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    """Mengubah isian yang dikirim saja, jadi mengganti logo tidak menghapus alamat atau rekening."""
    ctx = require_editor_ctx(db, user, workspace_id)
    row = db.scalar(select(CompanyBrandKit).where(CompanyBrandKit.workspace_id == workspace_id))
    if not row:
        row = CompanyBrandKit(workspace_id=workspace_id, company_name=ctx.workspace.name)
        db.add(row)
    fill(db, row, body)
    row.accent_color = sanitize_document_accent_color(row.accent_color)
    row.updated_at = utc_now_iso()
    db.commit()
    return _ser_brand_kit(row, workspace_id)


@router.get("/workspaces/{workspace_id}/doc-templates")
def list_doc_templates(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(CompanyDocTemplate).where(CompanyDocTemplate.workspace_id == workspace_id)
    ).all()
    return [_ser_doc_template(t) for t in rows]


@router.post("/workspaces/{workspace_id}/doc-templates", status_code=201)
def create_doc_template(
    workspace_id: str,
    body: DocTemplateCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    tpl = CompanyDocTemplate(workspace_id=workspace_id, **_template_values(body))
    db.add(tpl)
    _keep_one_default(db, tpl)
    db.commit()
    return _ser_doc_template(tpl)


@router.put("/doc-templates/{tpl_id}")
def replace_doc_template(
    tpl_id: str,
    body: DocTemplateCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    """Isian yang tidak dikirim tetap seperti semula, termasuk desain yang sudah terbit."""
    tpl = _template(db, user, tpl_id)
    sent = body.model_fields_set | ({"design_status", "draft_updated_at"} if "design_html" in body.model_fields_set else set())
    for name, value in _template_values(body).items():
        if name in sent and not (name == "design_status" and tpl.published_html):
            setattr(tpl, name, value)
    tpl.updated_at = utc_now_iso()
    _keep_one_default(db, tpl)
    db.commit()
    return _ser_doc_template(tpl)


def _keep_one_default(db: Session, tpl: CompanyDocTemplate) -> None:
    db.flush()
    if tpl.is_default:
        for other in db.scalars(select(CompanyDocTemplate).where(
                CompanyDocTemplate.workspace_id == tpl.workspace_id, CompanyDocTemplate.kind == tpl.kind,
                CompanyDocTemplate.id != tpl.id, CompanyDocTemplate.is_default.is_(True))).all():
            other.is_default = False


def _template_values(body: DocTemplateCreateRequest) -> dict:
    kind = body.kind if body.kind in {"quotation", "invoice", "letter", "proposal"} else "quotation"
    sanitized = extract_and_sanitize_document_html_and_css(body.design_html, body.design_css)
    now = utc_now_iso()
    return dict(
        kind=kind,
        name=clean_text(body.name, "Template name", min_len=1, max_len=120),
        prefix=(body.prefix or default_template_prefix(kind)).upper()[:10],
        currency=(body.currency or "IDR").upper()[:8],
        tax_rate=max(0.0, min(100.0, float(body.tax_rate or 0.0))),
        validity_days=max(1, min(365, int(body.validity_days or 14))),
        header_title=body.header_title or default_template_header_title(kind),
        intro_text=body.intro_text or "",
        terms_text=body.terms_text or "",
        footer_note=body.footer_note or "",
        cover_message_template=body.cover_message_template or "",
        is_default=body.is_default,
        design_html=sanitized["html"] or None,
        design_css=sanitized["css"] or None,
        design_google_fonts=sanitize_document_google_fonts(body.design_google_fonts),
        layout_preset=sanitize_layout_preset(body.layout_preset),
        design_status="draft" if sanitized["html"] else "classic",
        sample_merge_values=sanitize_sample_merge_values(body.sample_merge_values),
        draft_updated_at=now if sanitized["html"] else None,
        updated_at=now,
    )


@router.post("/doc-templates/{tpl_id}/publish")
def publish_doc_template(
    tpl_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    tpl = db.get(CompanyDocTemplate, tpl_id)
    if not tpl:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Template not found"})
    require_editor_ctx(db, user, tpl.workspace_id)
    sanitized = extract_and_sanitize_document_html_and_css(tpl.design_html, tpl.design_css)
    now = utc_now_iso()
    tpl.published_html = sanitized["html"]
    tpl.published_css = sanitized["css"]
    tpl.published_google_fonts = tpl.design_google_fonts or []
    tpl.design_status = "published"
    tpl.published_at = now
    tpl.published_by = user.name or user.email or "Team Member"
    tpl.updated_at = now
    db.commit()
    return _ser_doc_template(tpl)


@router.post("/doc-templates/{tpl_id}/preview")
def preview_doc_template(
    tpl_id: str,
    body: dict,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    tpl = db.get(CompanyDocTemplate, tpl_id)
    if not tpl:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Template not found"})
    require_member_ctx(db, user, tpl.workspace_id)
    kit = db.scalar(select(CompanyBrandKit).where(CompanyBrandKit.workspace_id == tpl.workspace_id))
    sample_doc = {
        "doc_number": f"{tpl.prefix}-2027-0001",
        "kind": tpl.kind,
        "title": "Sample Preview Document",
        "status": "draft",
        "created_at": utc_now_iso(),
        "customer_name": "Sample Customer",
        "currency": tpl.currency,
        "items": [{"name": "Jasa Konsultasi", "qty": 2, "unit_price": 500_000, "total": 1_000_000}],
        "subtotal": 1_000_000,
        "discount": 0,
        "tax_rate": tpl.tax_rate,
        "tax_amount": 1_000_000 * (tpl.tax_rate / 100.0),
        "total": 1_000_000 * (1.0 + tpl.tax_rate / 100.0),
    }
    return render_document_html(
        html=tpl.design_html or "<div>{{docHeading}} {{docNumber}} {{itemsTable}}</div>",
        css=tpl.design_css or "",
        doc=sample_doc,
        brand_kit=_ser_brand_kit(kit, tpl.workspace_id),
        custom_values=body.get("custom_values") if isinstance(body, dict) else None,
    )


@router.get("/workspaces/{workspace_id}/documents")
def list_documents(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(BusinessDocument)
        .where(BusinessDocument.workspace_id == workspace_id)
        .order_by(BusinessDocument.created_at.desc())
    ).all()
    tpl_map = {
        t.id: t
        for t in db.scalars(select(CompanyDocTemplate).where(CompanyDocTemplate.workspace_id == workspace_id)).all()
    }
    return [_ser_document(d, tpl_map.get(d.template_id or "")) for d in rows]


@router.post("/workspaces/{workspace_id}/documents", status_code=201)
def create_document(
    workspace_id: str,
    body: DocCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    kind = body.kind if body.kind in {"quotation", "invoice", "letter", "proposal"} else "quotation"
    tpl = db.get(CompanyDocTemplate, body.template_id) if body.template_id else None
    prefix = tpl.prefix if tpl else default_template_prefix(kind)
    num_prefix = generate_doc_number_prefix(prefix)
    existing = db.scalars(
        select(BusinessDocument.doc_number).where(BusinessDocument.workspace_id == workspace_id)
    ).all()
    seq = sum(1 for num in existing if num.startswith(num_prefix)) + 1
    doc_number = f"{num_prefix}{str(seq).zfill(4)}"

    totals = compute_document_totals(
        items=body.items,
        discount=body.discount,
        tax_rate=body.tax_rate,
    )
    now = utc_now_iso()
    valid_until = (datetime.now(timezone.utc) + timedelta(days=max(1, body.validity_days))).date().isoformat()
    doc = BusinessDocument(
        workspace_id=workspace_id,
        doc_number=doc_number,
        kind=kind,
        template_id=tpl.id if (tpl and tpl.workspace_id == workspace_id) else None,
        customer_name=clean_text(body.customer_name, "Customer name", min_len=1, max_len=160),
        customer_phone=(body.customer_phone or "").strip()[:40] or None,
        customer_email=(body.customer_email or "").strip()[:160] or None,
        customer_company=(body.customer_company or "").strip()[:160] or None,
        title=clean_text(body.title, "Document title", min_len=1, max_len=200),
        items=totals["items"],
        body_text=(body.body_text or "").strip() or None,
        currency=(body.currency or "IDR").upper()[:8],
        subtotal=totals["subtotal"],
        discount=totals["discount"],
        tax_rate=totals["tax_rate"],
        tax_amount=totals["tax_amount"],
        total=totals["total"],
        valid_until=valid_until,
        status="draft",
        drafted_by=user.name or user.email or "Team Member",
        created_at=now,
        updated_at=now,
    )
    fill(db, doc, body)
    db.add(doc)
    db.commit()
    return _ser_document(doc, tpl if (tpl and tpl.workspace_id == workspace_id) else None)


@router.post("/documents/{doc_id}/submit-approval", status_code=201)
def submit_document_approval(
    doc_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    doc = db.get(BusinessDocument, doc_id, with_for_update=True)
    if not doc:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Document not found"})
    require_editor_ctx(db, user, doc.workspace_id)
    if doc.status == "waiting_approval":
        raise HTTPException(status_code=409, detail={"code": "SUDAH_DIAJUKAN", "message": "Dokumen ini sudah menunggu persetujuan."})
    kind_map = {"invoice": "invoice_send", "letter": "letter_send"}
    approval_kind = kind_map.get(doc.kind, "quotation_send")
    total_fmt = format_doc_money(doc.total, doc.currency)
    draft_msg = render_cover_message(
        "Halo {{customerName}}, terlampir {{docNumber}} dengan total {{total}} (berlaku hingga {{validUntil}}).",
        customer_name=doc.customer_name,
        doc_number=doc.doc_number,
        total_formatted=total_fmt,
        valid_until=doc.valid_until,
    )
    assert_document_discount(db, doc.workspace_id, doc.subtotal, doc.discount)
    now = utc_now_iso()
    doc.status = "waiting_approval"
    doc.updated_at = now
    item = ApprovalQueueItem(
        workspace_id=doc.workspace_id,
        kind=approval_kind,
        status="pending",
        title=f"Kirim {doc.doc_number}: {doc.title}"[:200],
        summary=f"{doc.customer_name} | {total_fmt}",
        document_id=doc.id,
        customer_name=doc.customer_name,
        customer_phone=doc.customer_phone,
        draft_message=draft_msg,
        requested_by=user.name or user.email or "Team Member",
        source_route=f"/w/{doc.workspace_id}/creative?tab=documents",
        created_at=now,
        updated_at=now,
    )
    db.add(item)
    db.commit()
    return _ser_approval(item)


@router.delete("/documents/{doc_id}")
def delete_document(
    doc_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    doc = db.get(BusinessDocument, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Document not found"})
    require_editor_ctx(db, user, doc.workspace_id)
    db.delete(doc)
    db.commit()
    return {"ok": True}


@router.get("/workspaces/{workspace_id}/approvals")
def list_approvals(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(ApprovalQueueItem)
        .where(ApprovalQueueItem.workspace_id == workspace_id)
        .order_by(ApprovalQueueItem.created_at.desc())
    ).all()
    return [_ser_approval(a) for a in rows]


@router.post("/approvals/{approval_id}/decide")
def decide_approval(
    approval_id: str,
    body: ApprovalDecideRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    item = db.get(ApprovalQueueItem, approval_id)
    if not item:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Approval item not found"})
    require_admin_ctx(db, user, item.workspace_id)
    if body.decision not in {"approve", "reject"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid decision"})
    if item.status != "pending":
        raise HTTPException(status_code=409, detail={"code": "SUDAH_DIPUTUSKAN", "message": "Permintaan ini sudah diputuskan."})
    now = utc_now_iso()
    actor = user.name or user.email or "Admin"
    item.status = "approved" if body.decision == "approve" else "rejected"
    item.reviewed_by = actor
    item.reviewed_at = now
    item.rejection_reason = (body.rejection_reason or "").strip()[:300] if body.decision == "reject" else None
    item.updated_at = now
    if body.decision == "approve" and body.message is not None:
        item.draft_message = body.message.strip()
    if body.decision == "approve":
        assert_public_text(db, item.workspace_id, item.draft_message or "")
    if item.document_id:
        doc = db.get(BusinessDocument, item.document_id)
        if doc:
            if body.decision == "approve":
                if body.items is not None or body.discount is not None:
                    totals = compute_document_totals(
                        items=body.items if body.items is not None else doc.items,
                        discount=body.discount if body.discount is not None else doc.discount, tax_rate=doc.tax_rate)
                    doc.items, doc.subtotal, doc.discount = totals["items"], totals["subtotal"], totals["discount"]
                    doc.tax_amount, doc.total = totals["tax_amount"], totals["total"]
                    item.summary = f"{doc.customer_name} | {format_doc_money(doc.total, doc.currency)}"
                assert_document_discount(db, doc.workspace_id, doc.subtotal, doc.discount)
                doc.status = "sent"
                doc.approved_by = actor
                doc.approved_at = now
                doc.sent_at = now
            else:
                doc.status = "rejected"
            doc.updated_at = now
    db.add(
        DecisionLineage(
            workspace_id=item.workspace_id,
            user_id=user.id,
            actor_name=actor,
            action=f"approval_{body.decision}",
            summary=f"{item.title} -> {item.status}"[:240],
            outcome="allowed" if body.decision == "approve" else "blocked",
            result_note=item.rejection_reason,
        )
    )
    db.commit()
    return _ser_approval(item)


def _template(db: Session, user: User, tpl_id: str) -> CompanyDocTemplate:
    row = db.get(CompanyDocTemplate, tpl_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Template tidak ditemukan."})
    require_editor_ctx(db, user, row.workspace_id)
    return row


@router.post("/doc-templates/{tpl_id}/duplicate", status_code=201)
def duplicate_template(tpl_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    source = _template(db, user, tpl_id)
    skip = {"id", "name", "is_default", "created_at", "updated_at"}
    values = {c.name: getattr(source, c.name) for c in CompanyDocTemplate.__table__.columns if c.name not in skip}
    row = CompanyDocTemplate(**values, name=f"{source.name[:100]} (salinan)", is_default=False)
    db.add(row)
    db.commit()
    return {"id": row.id, "name": row.name}


@router.post("/doc-templates/{tpl_id}/classic")
def use_classic_template(tpl_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    row = _template(db, user, tpl_id)
    row.design_status = "classic"
    db.commit()
    return {"id": row.id, "design_status": row.design_status}


@router.delete("/doc-templates/{tpl_id}")
def delete_template(tpl_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    db.delete(_template(db, user, tpl_id))
    db.commit()
    return {"ok": True}


class DocumentStatus(BaseModel):
    status: Literal["draft", "waiting_approval", "sent", "accepted", "paid", "rejected", "expired"]


@router.patch("/documents/{doc_id}/status")
def set_document_status(
    doc_id: str, body: DocumentStatus, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict:
    """Persetujuan tidak bisa dilewati: dokumen baru boleh diterima atau dibayar setelah disetujui dan terkirim."""
    doc = db.get(BusinessDocument, doc_id, with_for_update=True)
    if not doc:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Dokumen tidak ditemukan."})
    require_editor_ctx(db, user, doc.workspace_id)
    if body.status != doc.status:
        if body.status in {"waiting_approval", "sent"}:
            raise HTTPException(status_code=409, detail={
                "code": "PERLU_PERSETUJUAN", "message": "Ajukan dokumen ini untuk disetujui lebih dulu."})
        if body.status in {"accepted", "paid", "expired"} and not doc.approved_at:
            raise HTTPException(status_code=409, detail={
                "code": "PERLU_PERSETUJUAN", "message": "Dokumen ini belum pernah disetujui."})
        if body.status == "draft":
            doc.approved_at = doc.approved_by = doc.sent_at = None
        doc.status = body.status
        db.commit()
    return {"id": doc.id, "status": doc.status}
