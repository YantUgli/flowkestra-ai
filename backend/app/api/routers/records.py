"""Catatan layar per workspace: kanvas, dokumen, dan memori proyek, template pesan, dan preset."""
import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import require_editor_ctx, require_member_ctx, require_user
from app.db.models import User, utc_now_iso
from app.db.models_catatan import WorkspaceRecord
from app.db.models_fase4_5 import Room
from app.db.session import get_db

router = APIRouter(tags=["records"])

# The parent is a room for these, and a canvas item for board blocks.
ROOM_COLLECTIONS = {"canvas_item", "project_doc", "project_memory", "room_brain"}
WORKSPACE_COLLECTIONS = {"crm_template", "crm_preset"}
# Ditutup dari endpoint generik agar rekan kerja tidak bisa mengubah rencana kontrol layar milik orang lain.
PRIVATE_COLLECTIONS = {"ui_action_plan"}
MAX_BYTES = 400_000
MAX_ROWS = 500


class RecordCreate(BaseModel):
    parent_id: str | None = Field(default=None, max_length=120)
    data: dict[str, Any]


class RecordPatch(BaseModel):
    data: dict[str, Any]


def _error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


def serialize_record(row: WorkspaceRecord) -> dict[str, Any]:
    return {**row.data, "id": row.id, "workspace_id": row.workspace_id, "parent_id": row.parent_id, "created_by": row.created_by,
            "created_at": row.created_at, "updated_at": row.updated_at}


def _check_size(data: dict[str, Any]) -> None:
    if len(json.dumps(data, ensure_ascii=False).encode()) > MAX_BYTES:
        raise _error(422, "TERLALU_BESAR", "Isi catatan terlalu besar.")


def _check_parent(db: Session, workspace_id: str, collection: str, parent_id: str | None) -> None:
    if collection in WORKSPACE_COLLECTIONS:
        if parent_id is not None:
            raise _error(422, "INDUK_TIDAK_SESUAI", "Catatan ini tidak punya induk.")
        return
    if collection in ROOM_COLLECTIONS:
        parent = db.get(Room, parent_id) if parent_id else None
    elif collection == "board_block":
        parent = db.get(WorkspaceRecord, parent_id) if parent_id else None
        if parent is not None and parent.collection != "canvas_item":
            parent = None
    else:
        raise _error(404, "NOT_FOUND", "Jenis catatan tidak dikenal.")
    if parent is None or parent.workspace_id != workspace_id:
        raise _error(404, "NOT_FOUND", "Induk catatan tidak ditemukan.")


@router.get("/workspaces/{workspace_id}/records/{collection}")
def list_records(
    workspace_id: str,
    collection: str,
    parent_id: str | None = None,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_member_ctx(db, user, workspace_id)
    _check_parent(db, workspace_id, collection, parent_id)
    rows = db.scalars(
        select(WorkspaceRecord)
        .where(WorkspaceRecord.workspace_id == workspace_id, WorkspaceRecord.collection == collection,
               WorkspaceRecord.parent_id == parent_id)
        .order_by(WorkspaceRecord.created_at, WorkspaceRecord.id)
    ).all()
    return [serialize_record(row) for row in rows]


@router.post("/workspaces/{workspace_id}/records/{collection}", status_code=201)
def create_record(
    workspace_id: str,
    collection: str,
    body: RecordCreate,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_editor_ctx(db, user, workspace_id)
    _check_parent(db, workspace_id, collection, body.parent_id)
    _check_size(body.data)
    used = db.scalar(select(func.count()).select_from(WorkspaceRecord).where(
        WorkspaceRecord.workspace_id == workspace_id, WorkspaceRecord.collection == collection,
        WorkspaceRecord.parent_id == body.parent_id))
    if used >= MAX_ROWS:
        raise _error(409, "CATATAN_PENUH", f"Paling banyak {MAX_ROWS} catatan di sini. Hapus yang tidak dipakai dulu.")
    row = WorkspaceRecord(workspace_id=workspace_id, collection=collection, parent_id=body.parent_id,
                          data=body.data, created_by=user.id)
    db.add(row)
    db.commit()
    return serialize_record(row)


def _editable(db: Session, user: User, record_id: str) -> WorkspaceRecord:
    row = db.get(WorkspaceRecord, record_id, with_for_update=True)
    if row is None or row.collection in PRIVATE_COLLECTIONS:
        raise _error(404, "NOT_FOUND", "Catatan tidak ditemukan.")
    require_editor_ctx(db, user, row.workspace_id)
    return row


@router.get("/records/{record_id}")
def get_record(record_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.get(WorkspaceRecord, record_id)
    if row is None or row.collection in PRIVATE_COLLECTIONS:
        raise _error(404, "NOT_FOUND", "Catatan tidak ditemukan.")
    require_member_ctx(db, user, row.workspace_id)
    return serialize_record(row)


@router.patch("/records/{record_id}")
def update_record(
    record_id: str, body: RecordPatch, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    """Hanya bagian yang dikirim yang berubah. Nilai null menghapus bagian itu."""
    row = _editable(db, user, record_id)
    merged = {key: value for key, value in {**row.data, **body.data}.items() if value is not None}
    _check_size(merged)
    row.data = merged
    row.updated_at = utc_now_iso()
    db.commit()
    return serialize_record(row)


@router.delete("/records/{record_id}")
def delete_record(
    record_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict[str, bool]:
    row = _editable(db, user, record_id)
    for child in db.scalars(select(WorkspaceRecord).where(
            WorkspaceRecord.workspace_id == row.workspace_id, WorkspaceRecord.parent_id == row.id)):
        db.delete(child)
    db.delete(row)
    db.commit()
    return {"ok": True}
