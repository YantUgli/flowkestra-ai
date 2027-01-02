"""Aksi massal dan aksi kotak masuk CRM yang dipakai tombol di layar."""
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.api.deps import require_admin_ctx, require_editor_ctx, require_user
from app.api.routers.crm_core import ensure_crm_settings, ensure_default_pipeline, resolve_or_create_company_for_contact
from app.db.models import User, WorkspaceMember, utc_now_iso
from app.db.models_fase2 import ApprovalQueueItem, BusinessDocument
from app.db.models_fase3 import (
    CrmBooking,
    CrmCompany,
    CrmContact,
    CrmConversation,
    CrmMessage,
    CrmPipeline,
    CrmStageSuggestion,
    CrmTask,
    CrmTicket,
)
from app.db.session import get_db
from app.domain.brief_guard import assert_customer_message
from app.domain.crm_shared import clean_tag_color, clean_tags, normalize_phone

router = APIRouter(tags=["crm-actions"])

Ids = list[str]


def _error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


def _rows(db: Session, model: Any, workspace_id: str, ids: Ids) -> list[Any]:
    """Every id must exist in this workspace, otherwise nothing changes."""
    wanted = list(dict.fromkeys(ids))
    found = {row.id: row for row in db.scalars(
        select(model).where(model.workspace_id == workspace_id, model.id.in_(wanted)).with_for_update())}
    if len(found) != len(wanted):
        raise _error(404, "NOT_FOUND", "Sebagian data tidak ditemukan di workspace ini.")
    return [found[key] for key in wanted]


def _check_assignee(db: Session, workspace_id: str, user_id: str | None) -> None:
    if user_id and db.scalar(select(WorkspaceMember.id).where(
            WorkspaceMember.workspace_id == workspace_id, WorkspaceMember.user_id == user_id)) is None:
        raise _error(404, "NOT_FOUND", "Anggota tidak ditemukan di workspace ini.")


class ConversationAction(BaseModel):
    ids: Ids = Field(min_length=1, max_length=200)
    action: Literal["mark_read", "mark_unread", "archive", "unarchive", "mute", "unmute", "assign", "set_mode",
                    "set_status", "promote", "delete"]
    assigned_to: str | None = None
    mode: Literal["ai", "manual"] | None = None
    status: Literal["open", "needs_human", "closed"] | None = None


@router.post("/workspaces/{workspace_id}/crm/conversations/actions")
def change_conversations(
    workspace_id: str, body: ConversationAction, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, int]:
    require_editor_ctx(db, user, workspace_id)
    if body.action == "assign":
        _check_assignee(db, workspace_id, body.assigned_to)
    if (body.action == "set_mode" and body.mode is None) or (body.action == "set_status" and body.status is None):
        raise _error(422, "NILAI_KURANG", "Nilai baru belum diisi.")
    rows = _rows(db, CrmConversation, workspace_id, body.ids)
    for row in rows:
        match body.action:
            case "mark_read":
                row.unread_count = 0
            case "mark_unread":
                row.unread_count = max(1, row.unread_count or 0)
            case "archive" | "unarchive":
                row.archived = body.action == "archive"
            case "mute" | "unmute":
                row.muted = body.action == "mute"
            case "assign":
                row.assigned_to = body.assigned_to or None
            case "set_mode":
                row.mode = body.mode
            case "set_status":
                row.status = body.status
            case "promote":
                row.inbox_visibility = "inbox"
            case "delete":
                db.delete(row)
                continue
        row.updated_at = utc_now_iso()
    db.commit()
    return {"count": len(rows)}


class MessageMark(BaseModel):
    toggle_star: bool = False
    toggle_reaction: str | None = Field(default=None, min_length=1, max_length=16)


def _message(db: Session, user: User, message_id: str) -> CrmMessage:
    row = db.get(CrmMessage, message_id, with_for_update=True)
    if row is None:
        raise _error(404, "NOT_FOUND", "Pesan tidak ditemukan.")
    require_editor_ctx(db, user, row.workspace_id)
    return row


@router.patch("/crm/messages/{message_id}")
def mark_message(
    message_id: str, body: MessageMark, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    row = _message(db, user, message_id)
    if body.toggle_star:
        row.starred = not row.starred
    if body.toggle_reaction:
        mine = {"emoji": body.toggle_reaction, "userId": user.id}
        current = [r for r in (row.reactions or []) if isinstance(r, dict)]
        kept = [r for r in current if (r.get("emoji"), r.get("userId")) != (mine["emoji"], mine["userId"])]
        row.reactions = kept if len(kept) != len(current) else [*current, mine]
    db.commit()
    return {"id": row.id, "starred": bool(row.starred), "reactions": row.reactions or []}


@router.get("/workspaces/{workspace_id}/crm/starred-messages")
def list_starred(
    workspace_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    require_editor_ctx(db, user, workspace_id)
    rows = db.execute(
        select(CrmMessage, CrmContact.name)
        .join(CrmConversation, CrmConversation.id == CrmMessage.conversation_id)
        .join(CrmContact, CrmContact.id == CrmConversation.contact_id)
        .where(CrmMessage.workspace_id == workspace_id, CrmMessage.starred.is_(True))
        .order_by(CrmMessage.created_at.desc()).limit(200)
    ).all()
    return [{"id": m.id, "conversation_id": m.conversation_id, "contact_name": name, "content": m.content,
             "direction": m.direction, "sender_name": m.sender_name, "created_at": m.created_at} for m, name in rows]


class ForwardRequest(BaseModel):
    conversation_id: str


@router.post("/crm/messages/{message_id}/forward", status_code=201)
def forward_message(
    message_id: str, body: ForwardRequest, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    source = _message(db, user, message_id)
    target = _rows(db, CrmConversation, source.workspace_id, [body.conversation_id])[0]
    contact = db.get(CrmContact, target.contact_id)
    assert_customer_message(db, source.workspace_id, source.content, opted_out=bool(contact and contact.opted_out))
    now = utc_now_iso()
    row = CrmMessage(
        workspace_id=source.workspace_id, conversation_id=target.id, direction="outbound_human",
        sender_user_id=user.id, sender_name=user.name, content=source.content, forwarded_from=source.id, created_at=now)
    target.last_message_at = target.updated_at = now
    target.last_message_preview = source.content[:200]
    db.add(row)
    db.commit()
    return {"id": row.id, "conversation_id": target.id}


class ContactAction(BaseModel):
    ids: Ids = Field(min_length=1, max_length=500)
    action: Literal["add_tag", "remove_tag", "toggle_tag", "move_stage", "assign", "delete"]
    tag: str | None = Field(default=None, max_length=40)
    stage_id: str | None = None
    assigned_to: str | None = None


@router.post("/workspaces/{workspace_id}/crm/contacts/actions")
def change_contacts(
    workspace_id: str, body: ContactAction, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, int]:
    require_editor_ctx(db, user, workspace_id)
    tag = (body.tag or "").strip()
    if body.action.endswith("_tag") and not tag:
        raise _error(422, "NILAI_KURANG", "Label belum diisi.")
    pipeline_id = None
    if body.action == "move_stage":
        pipeline_id = next((p.id for p in db.scalars(
            select(CrmPipeline).where(CrmPipeline.workspace_id == workspace_id))
            if any(s.get("id") == body.stage_id for s in p.stages or [])), None)
        if pipeline_id is None:
            raise _error(404, "NOT_FOUND", "Tahap tidak ditemukan.")
    if body.action == "assign":
        _check_assignee(db, workspace_id, body.assigned_to)
    rows = _rows(db, CrmContact, workspace_id, body.ids)
    for row in rows:
        if body.action == "delete":
            db.delete(row)
            continue
        if body.action == "move_stage":
            row.pipeline_id, row.stage_id = pipeline_id, body.stage_id
        elif body.action == "assign":
            row.assigned_to = body.assigned_to or None
        else:
            others = [t for t in row.tags or [] if t.lower() != tag.lower()]
            had = len(others) != len(row.tags or [])
            add = body.action == "add_tag" or (body.action == "toggle_tag" and not had)
            row.tags = clean_tags([*others, tag]) if add else others
        row.updated_at = utc_now_iso()
    db.commit()
    return {"count": len(rows)}


class ImportContacts(BaseModel):
    rows: list[dict[str, Any]] = Field(min_length=1, max_length=1000)


@router.post("/workspaces/{workspace_id}/crm/contacts/import")
def import_contacts(
    workspace_id: str, body: ImportContacts, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, int]:
    """Nomor atau email yang sudah ada dilewati, supaya data lama tidak tertimpa."""
    require_editor_ctx(db, user, workspace_id)
    pipeline = ensure_default_pipeline(db, workspace_id)
    stage = (pipeline.stages or [{}])[0].get("id")
    known = {value for pair in db.execute(
        select(CrmContact.phone, CrmContact.email).where(CrmContact.workspace_id == workspace_id)) for value in pair if value}
    created = 0
    for raw in body.rows:
        name = str(raw.get("name") or "").strip()[:160]
        phone = normalize_phone(str(raw.get("phone") or ""), indonesia_0_to_62=True)
        email = str(raw.get("email") or "").strip().lower()[:160] or None
        if not name or not (phone or email) or phone in known or email in known:
            continue
        known |= {value for value in (phone, email) if value}
        tags = raw.get("tags") or []
        now = utc_now_iso()
        db.add(CrmContact(
            workspace_id=workspace_id, name=name, phone=phone, email=email,
            company=str(raw.get("company") or "").strip()[:160] or None,
            notes=str(raw.get("notes") or "").strip()[:2000] or None,
            tags=clean_tags(tags if isinstance(tags, list) else str(tags).split(",")),
            pipeline_id=pipeline.id, stage_id=stage, source="import", created_at=now, updated_at=now))
        created += 1
    db.commit()
    return {"created": created, "skipped": len(body.rows) - created}


class MergeRequest(BaseModel):
    primary_id: str
    secondary_ids: Ids = Field(min_length=1, max_length=50)


@router.post("/workspaces/{workspace_id}/crm/contacts/merge")
def merge_contacts(
    workspace_id: str, body: MergeRequest, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, str]:
    require_editor_ctx(db, user, workspace_id)
    if body.primary_id in body.secondary_ids:
        raise _error(422, "DATA_SAMA", "Kontak utama tidak boleh ikut digabung.")
    primary, *others = _rows(db, CrmContact, workspace_id, [body.primary_id, *body.secondary_ids])
    for field in ("phone", "email", "company", "company_id", "assigned_to", "notes"):
        if not getattr(primary, field):
            setattr(primary, field, next((getattr(o, field) for o in others if getattr(o, field)), None))
    primary.tags = clean_tags([t for row in (primary, *others) for t in row.tags or []])
    # Refusing contact on any of the records has to survive the merge.
    refused = next((row for row in (primary, *others) if row.opted_out), None)
    if refused:
        primary.opted_out, primary.opted_out_at = True, refused.opted_out_at
        primary.opt_out_reason = refused.opt_out_reason
    ids = [row.id for row in others]
    for model in (CrmConversation, CrmTask, CrmBooking, CrmTicket, CrmStageSuggestion, BusinessDocument, ApprovalQueueItem):
        db.execute(update(model).where(model.workspace_id == workspace_id, model.contact_id.in_(ids))
                   .values(contact_id=primary.id).execution_options(synchronize_session=False))
    primary.updated_at = utc_now_iso()
    db.flush()
    for row in others:
        db.expire(row)
        db.delete(row)
    db.commit()
    return {"id": primary.id}


@router.post("/workspaces/{workspace_id}/crm/companies/merge")
def merge_companies(
    workspace_id: str, body: MergeRequest, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, str]:
    require_editor_ctx(db, user, workspace_id)
    if body.primary_id in body.secondary_ids:
        raise _error(422, "DATA_SAMA", "Perusahaan utama tidak boleh ikut digabung.")
    primary, *others = _rows(db, CrmCompany, workspace_id, [body.primary_id, *body.secondary_ids])
    for field in ("domain", "industry", "size", "website", "phone", "address", "notes", "assigned_to"):
        if not getattr(primary, field):
            setattr(primary, field, next((getattr(o, field) for o in others if getattr(o, field)), None))
    primary.tags = clean_tags([t for row in (primary, *others) for t in row.tags or []])
    db.execute(update(CrmContact).where(
        CrmContact.workspace_id == workspace_id, CrmContact.company_id.in_([row.id for row in others]))
        .values(company_id=primary.id, company=primary.name).execution_options(synchronize_session=False))
    primary.updated_at = utc_now_iso()
    for row in others:
        db.delete(row)
    db.commit()
    return {"id": primary.id}


@router.post("/workspaces/{workspace_id}/crm/companies/link-contacts")
def link_contacts(
    workspace_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, int]:
    require_editor_ctx(db, user, workspace_id)
    linked = 0
    for row in db.scalars(select(CrmContact).where(
            CrmContact.workspace_id == workspace_id, CrmContact.company_id.is_(None))).all():
        company_id, name = resolve_or_create_company_for_contact(
            db, workspace_id=workspace_id, company_name=row.company or None, contact_email=row.email)
        if company_id:
            row.company_id, row.company, row.updated_at = company_id, name, utc_now_iso()
            linked += 1
    db.commit()
    return {"linked_count": linked}


class TagChange(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    color: str | None = None
    previous_name: str | None = Field(default=None, max_length=40)
    delete: bool = False
    update_contacts: bool = True


@router.post("/workspaces/{workspace_id}/crm/tags")
def change_tag(
    workspace_id: str, body: TagChange, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    require_admin_ctx(db, user, workspace_id)
    name = body.name.strip()
    if not name:
        raise _error(422, "NILAI_KURANG", "Label belum diisi.")
    old = (body.previous_name or name).strip().lower()
    settings = ensure_crm_settings(db, workspace_id)
    kept = [t for t in settings.tag_definitions or [] if t.get("name", "").lower() not in {old, name.lower()}]
    settings.tag_definitions = kept if body.delete else [*kept, {"name": name, "color": clean_tag_color(body.color)}]
    if body.update_contacts and (body.delete or old != name.lower()):
        for row in db.scalars(select(CrmContact).where(CrmContact.workspace_id == workspace_id)):
            if any(t.lower() == old for t in row.tags or []):
                others = [t for t in row.tags if t.lower() != old]
                row.tags = others if body.delete else clean_tags([*others, name])
    db.commit()
    return {"tags": settings.tag_definitions}
