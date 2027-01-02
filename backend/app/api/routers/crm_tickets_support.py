"""Support Tickets & user Support Feedback markdown router (convex/crm_tickets.ts + convex/support_feedback.ts)."""
from __future__ import annotations

import time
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
from app.api.routers.crm_core import ensure_crm_settings
from app.db.models import User, utc_now_iso
from app.db.models_catatan import WorkspaceFile
from app.db.models_fase3 import CrmContact, CrmTicket, SupportFeedbackArchive, SupportFeedbackDoc
from app.db.session import get_db
from app.domain.columns import columns, fill
from app.domain.crm_tickets import (
    CRM_TICKET_STAGES,
    DEFAULT_SUPPORT_DOC_HEADER,
    append_entry_to_support_doc,
    classify_inbound_support_message,
    compute_sla_due_at,
    count_support_entries,
    format_support_report_entry,
    format_ticket_number,
    parse_ticket_number_seq,
)
from app.domain.validation import clean_text

router = APIRouter(tags=["crm-tickets-support"])


def _serialize_ticket(t: CrmTicket, contact_name: str | None = None) -> dict[str, Any]:
    return {
        "id": t.id,
        "workspace_id": t.workspace_id,
        "ticket_number": t.ticket_number,
        "contact_id": t.contact_id,
        "contact_name": contact_name,
        "conversation_id": t.conversation_id,
        "title": t.title,
        "description": t.description,
        "stage": t.stage,
        "priority": t.priority,
        "category": t.category,
        "assigned_to": t.assigned_to,
        "source": t.source,
        "created_by_ai": t.created_by_ai,
        "requires_human_review": t.requires_human_review,
        "review_reason": t.review_reason,
        "reviewed_by": t.reviewed_by,
        "reviewed_at": t.reviewed_at,
        "resolution_summary": t.resolution_summary,
        "sla_due_at": t.sla_due_at,
        "resolved_at": t.resolved_at,
        "created_at": t.created_at,
        "updated_at": t.updated_at,
    }


def _next_ticket_number(db: Session, workspace_id: str) -> str:
    existing = db.scalars(select(CrmTicket.ticket_number).where(CrmTicket.workspace_id == workspace_id)).all()
    max_seq = max((parse_ticket_number_seq(tn) for tn in existing), default=0)
    return format_ticket_number(max_seq + 1)


class TicketCreate(columns(CrmTicket, "assigned_to", "conversation_id")):
    contact_id: str
    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    priority: str = "medium"
    category: str = "general"
    stage: str = "new"
    source: str = "manual"
    requires_human_review: bool = False
    review_reason: str | None = None


class TicketPatch(columns(CrmTicket, "assigned_to")):
    stage: str | None = None
    priority: str | None = None
    category: str | None = None
    title: str | None = None
    description: str | None = None
    resolution_summary: str | None = None
    mark_reviewed: bool = False


class TicketClassifyRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


class SupportAppendRequest(BaseModel):
    kind: str = "bug"
    title: str = Field(min_length=2, max_length=140)
    summary: str = Field(min_length=3, max_length=1500)
    steps_or_context: str | None = None
    page_path: str | None = None
    page_title: str | None = None
    workspace_name: str | None = None
    severity: str | None = None


class SupportSaveRequest(BaseModel):
    content: str


class SupportArchiveRequest(BaseModel):
    title: str | None = None
    content: str | None = None


@router.get("/workspaces/{workspace_id}/crm/tickets")
def list_tickets(
    workspace_id: str,
    stage: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    category: str | None = Query(default=None),
    requires_human_review: bool | None = Query(default=None),
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_member_ctx(db, user, workspace_id)
    stmt = select(CrmTicket).where(CrmTicket.workspace_id == workspace_id)
    if stage:
        stmt = stmt.where(CrmTicket.stage == stage)
    if priority:
        stmt = stmt.where(CrmTicket.priority == priority)
    if category:
        stmt = stmt.where(CrmTicket.category == category)
    if requires_human_review is not None:
        stmt = stmt.where(CrmTicket.requires_human_review == requires_human_review)
    rows = list(db.scalars(stmt.order_by(CrmTicket.created_at.desc())).all())
    contact_ids = {r.contact_id for r in rows}
    contacts = (
        {c.id: c.name for c in db.scalars(select(CrmContact).where(CrmContact.id.in_(contact_ids))).all()}
        if contact_ids
        else {}
    )
    return {
        "stages": CRM_TICKET_STAGES,
        "tickets": [_serialize_ticket(r, contacts.get(r.contact_id)) for r in rows],
    }


@router.post("/workspaces/{workspace_id}/crm/tickets", status_code=201)
def create_ticket(
    workspace_id: str,
    body: TicketCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    contact = db.get(CrmContact, body.contact_id)
    if not contact:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Contact not found"})
    assert_same_workspace(workspace_id, contact.workspace_id, "Contact")
    priority = body.priority if body.priority in {"urgent", "high", "medium", "low"} else "medium"
    category = body.category if body.category in {"billing_refund", "delivery", "technical", "complaint", "general"} else "general"
    stage = body.stage if body.stage in {"new", "ai_investigating", "waiting_customer", "escalated_human", "resolved"} else "new"
    source = body.source if body.source in {"whatsapp", "chatbot", "manual", "ai_copilot"} else "manual"
    now = utc_now_iso()
    row = CrmTicket(
        workspace_id=workspace_id,
        ticket_number=_next_ticket_number(db, workspace_id),
        contact_id=contact.id,
        title=clean_text(body.title, "Ticket title", min_len=1, max_len=200),
        description=(body.description or "").strip()[:3000] or None,
        stage=stage,
        priority=priority,
        category=category,
        assigned_to=user.id,
        source=source,
        created_by_ai=source == "ai_copilot",
        requires_human_review=body.requires_human_review or stage == "escalated_human",
        review_reason=(body.review_reason or "").strip()[:400] or None,
        sla_due_at=compute_sla_due_at(priority),
        resolved_at=now if stage == "resolved" else None,
        created_at=now,
        updated_at=now,
    )
    fill(db, row, body)
    db.add(row)
    db.commit()
    return _serialize_ticket(row, contact.name)


@router.post("/workspaces/{workspace_id}/crm/tickets/classify")
def classify_ticket_message(
    workspace_id: str,
    body: TicketClassifyRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_member_ctx(db, user, workspace_id)
    settings = ensure_crm_settings(db, workspace_id)
    return classify_inbound_support_message(body.text, list(settings.escalation_keywords or []))


@router.patch("/crm/tickets/{ticket_id}")
def update_ticket(
    ticket_id: str,
    body: TicketPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmTicket, ticket_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Ticket not found"})
    require_editor_ctx(db, user, row.workspace_id)
    now = utc_now_iso()
    if body.title is not None:
        row.title = clean_text(body.title, "Ticket title", min_len=1, max_len=200)
    if body.description is not None:
        row.description = body.description.strip()[:3000] or None
    if body.category is not None and body.category in {"billing_refund", "delivery", "technical", "complaint", "general"}:
        row.category = body.category
    if body.priority is not None and body.priority in {"urgent", "high", "medium", "low"}:
        row.priority = body.priority
        row.sla_due_at = compute_sla_due_at(body.priority)
    if body.mark_reviewed:
        row.requires_human_review = False
        row.reviewed_by = user.id
        row.reviewed_at = now
    if body.resolution_summary is not None:
        row.resolution_summary = body.resolution_summary.strip()[:3000] or None
    if body.stage is not None and body.stage in {"new", "ai_investigating", "waiting_customer", "escalated_human", "resolved"}:
        row.stage = body.stage
        if body.stage == "resolved":
            row.resolved_at = now
            if row.requires_human_review:
                row.requires_human_review = False
                row.reviewed_by = user.id
                row.reviewed_at = now
        elif row.resolved_at:
            row.resolved_at = None
    fill(db, row, body)
    row.updated_at = now
    db.commit()
    contact = db.get(CrmContact, row.contact_id)
    return _serialize_ticket(row, contact.name if contact else None)


@router.delete("/crm/tickets/{ticket_id}")
def delete_ticket(
    ticket_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(CrmTicket, ticket_id)
    if not row:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Ticket not found"})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# User-scoped Support Feedback Doc & Archives
# ---------------------------------------------------------------------------

def _get_or_create_support_doc(db: Session, user_id: str) -> SupportFeedbackDoc:
    doc = db.scalar(select(SupportFeedbackDoc).where(SupportFeedbackDoc.user_id == user_id))
    if doc:
        return doc
    now_ms = time.time() * 1000.0
    doc = SupportFeedbackDoc(
        user_id=user_id,
        content=DEFAULT_SUPPORT_DOC_HEADER,
        entry_count=0,
        attachments=[],
        updated_at=now_ms,
    )
    db.add(doc)
    db.flush()
    return doc


@router.get("/support/feedback")
def get_support_feedback(
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    doc = _get_or_create_support_doc(db, user.id)
    archives = list(
        db.scalars(
            select(SupportFeedbackArchive)
            .where(SupportFeedbackArchive.user_id == user.id)
            .order_by(SupportFeedbackArchive.archived_at.desc())
        ).all()
    )
    db.commit()
    return {
        "doc": {
            "id": doc.id,
            "content": doc.content,
            "entry_count": doc.entry_count,
            "updated_at": doc.updated_at,
            "last_appended_at": doc.last_appended_at,
            "attachments": doc.attachments or [],
        },
        "archives": [
            {
                "id": a.id,
                "title": a.title,
                "content": a.content,
                "entry_count": a.entry_count,
                "archived_at": a.archived_at,
                "attachments": a.attachments or [],
            }
            for a in archives
        ],
    }


@router.post("/support/feedback/append")
def append_support_feedback(
    body: SupportAppendRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    doc = _get_or_create_support_doc(db, user.id)
    block = format_support_report_entry(
        kind="request" if body.kind == "request" else "bug",
        title=body.title,
        summary=body.summary,
        steps_or_context=body.steps_or_context,
        page_path=body.page_path,
        page_title=body.page_title,
        workspace_name=body.workspace_name,
        severity=body.severity,
        via=user.name or "Manual",
    )
    doc.content = append_entry_to_support_doc(doc.content, block)
    doc.entry_count = count_support_entries(doc.content)
    now_ms = time.time() * 1000.0
    doc.updated_at = now_ms
    doc.last_appended_at = now_ms
    db.commit()
    return {
        "id": doc.id,
        "content": doc.content,
        "entry_count": doc.entry_count,
        "updated_at": doc.updated_at,
    }


@router.put("/support/feedback")
def save_support_feedback(
    body: SupportSaveRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    doc = _get_or_create_support_doc(db, user.id)
    doc.content = body.content[:200_000]
    doc.entry_count = count_support_entries(doc.content)
    doc.updated_at = time.time() * 1000.0
    db.commit()
    return {"id": doc.id, "content": doc.content, "entry_count": doc.entry_count}


@router.post("/support/feedback/archive", status_code=201)
def archive_support_feedback(
    body: SupportArchiveRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    doc = _get_or_create_support_doc(db, user.id)
    if body.content is not None:
        doc.content = body.content[:200_000]
        doc.entry_count = count_support_entries(doc.content)
    if doc.entry_count == 0 and doc.content.strip() == DEFAULT_SUPPORT_DOC_HEADER.strip():
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Nothing to archive yet"})
    now_ms = time.time() * 1000.0
    title = (body.title or f"Support Report {utc_now_iso()[:10]}").strip()[:160]
    arch = SupportFeedbackArchive(
        user_id=user.id,
        title=title,
        content=doc.content,
        entry_count=doc.entry_count,
        attachments=doc.attachments or [],
        archived_at=now_ms,
    )
    doc.content = DEFAULT_SUPPORT_DOC_HEADER
    doc.entry_count = 0
    doc.attachments = []
    doc.updated_at = now_ms
    db.add(arch)
    db.commit()
    return {
        "id": arch.id,
        "title": arch.title,
        "entry_count": arch.entry_count,
        "archived_at": arch.archived_at,
    }


class SupportAttachment(BaseModel):
    storage_id: str = Field(max_length=64)
    name: str = Field(min_length=1, max_length=200)


@router.post("/support/feedback/attachments", status_code=201)
def attach_to_support_feedback(
    body: SupportAttachment, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    stored = db.get(WorkspaceFile, body.storage_id)
    if stored is None or stored.created_by != user.id:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Berkas tidak ditemukan."})
    doc = _get_or_create_support_doc(db, user.id)
    if len(doc.attachments or []) >= 20:
        raise HTTPException(status_code=422, detail={"code": "LAMPIRAN_PENUH", "message": "Paling banyak 20 lampiran."})
    added = {"id": stored.id, "storage_id": stored.id, "name": body.name, "content_type": stored.content_type,
             "added_at": int(time.time() * 1000)}
    doc.attachments = [*(doc.attachments or []), added]
    doc.updated_at = time.time() * 1000.0
    db.commit()
    return added


@router.delete("/support/feedback/attachments/{attachment_id}")
def remove_support_attachment(
    attachment_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    doc = _get_or_create_support_doc(db, user.id)
    doc.attachments = [item for item in doc.attachments or [] if item["id"] != attachment_id]
    db.commit()
    return {"ok": True}


@router.delete("/support/feedback")
def clear_support_feedback(user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict[str, Any]:
    doc = _get_or_create_support_doc(db, user.id)
    doc.content, doc.entry_count, doc.attachments = DEFAULT_SUPPORT_DOC_HEADER, 0, []
    doc.updated_at = time.time() * 1000.0
    db.commit()
    return {"ok": True}


@router.delete("/support/feedback/archives/{archive_id}")
def delete_support_archive(
    archive_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    arch = db.get(SupportFeedbackArchive, archive_id)
    if not arch or arch.user_id != user.id:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Archive not found"})
    db.delete(arch)
    db.commit()
    return {"ok": True}
