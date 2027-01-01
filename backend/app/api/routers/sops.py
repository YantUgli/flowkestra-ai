"""SOPs CRUD and active-only scored lookup (convex/sops.ts)."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_editor_ctx, require_member_ctx, require_user
from app.db.models import DecisionLineage, Sop, User
from app.db.session import get_db
from app.domain.sops import SOP_LIMITS, lookup_active_sops
from app.domain.validation import clean_text

router = APIRouter(tags=["sops"])


class SopPayload(BaseModel):
    title: str
    department: str | None = None
    status: str = "draft"
    visibility: str = "internal"
    body: str = ""


class SopVisibilityPayload(BaseModel):
    visibility: str


class SopLookupPayload(BaseModel):
    query: str
    audience: str = "internal"


def _serialize(s: Sop) -> dict:
    return {
        "id": s.id,
        "workspace_id": s.workspace_id,
        "title": s.title,
        "department": s.department,
        "status": s.status,
        "visibility": s.visibility or "internal",
        "body": s.body,
        "is_demo": bool(s.is_demo),
        "created_at": s.created_at,
    }


@router.get("/workspaces/{workspace_id}/sops")
def list_sops(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(Sop)
        .where(Sop.workspace_id == workspace_id)
        .order_by(Sop.created_at.desc())
        .limit(SOP_LIMITS["max_sops"])
    ).all()
    return [_serialize(s) for s in rows]


@router.post("/workspaces/{workspace_id}/sops", status_code=201)
def create_sop(
    workspace_id: str,
    body: SopPayload,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    if body.status not in {"draft", "active"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid SOP status"})
    if body.visibility not in {"internal", "external"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid SOP visibility"})
    dept = clean_text(body.department or "", "Department", max_len=SOP_LIMITS["department"]) or None
    sop = Sop(
        workspace_id=workspace_id,
        title=clean_text(body.title, "Title", min_len=1, max_len=SOP_LIMITS["title"]),
        department=dept,
        status=body.status,
        visibility=body.visibility,
        body=clean_text(body.body, "Procedure", max_len=SOP_LIMITS["body"]),
    )
    db.add(sop)
    db.add(
        DecisionLineage(
            workspace_id=workspace_id,
            user_id=user.id,
            actor_name=user.name or user.email or "Team Member",
            action="create_sop",
            summary=f"Created SOP ({sop.status}): {sop.title}"[:240],
            outcome="allowed",
        )
    )
    db.commit()
    return _serialize(sop)


@router.patch("/sops/{sop_id}")
def update_sop(
    sop_id: str,
    body: SopPayload,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    sop = db.get(Sop, sop_id)
    if not sop:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "SOP not found"})
    require_editor_ctx(db, user, sop.workspace_id)
    if body.status not in {"draft", "active"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid SOP status"})
    if body.visibility not in {"internal", "external"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid SOP visibility"})
    sop.title = clean_text(body.title, "Title", min_len=1, max_len=SOP_LIMITS["title"])
    sop.department = clean_text(body.department or "", "Department", max_len=SOP_LIMITS["department"]) or None
    sop.status = body.status
    sop.visibility = body.visibility
    sop.body = clean_text(body.body, "Procedure", max_len=SOP_LIMITS["body"])
    db.commit()
    return _serialize(sop)


@router.patch("/sops/{sop_id}/visibility")
def set_sop_visibility(
    sop_id: str,
    body: SopVisibilityPayload,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    sop = db.get(Sop, sop_id)
    if not sop:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "SOP not found"})
    require_editor_ctx(db, user, sop.workspace_id)
    if body.visibility not in {"internal", "external"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid SOP visibility"})
    sop.visibility = body.visibility
    db.commit()
    return _serialize(sop)


@router.delete("/sops/{sop_id}")
def delete_sop(
    sop_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    sop = db.get(Sop, sop_id)
    if not sop:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "SOP not found"})
    require_editor_ctx(db, user, sop.workspace_id)
    db.delete(sop)
    db.commit()
    return {"ok": True}


@router.post("/workspaces/{workspace_id}/sops/lookup")
def lookup_sops(
    workspace_id: str,
    body: SopLookupPayload,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(Sop).where(Sop.workspace_id == workspace_id).limit(SOP_LIMITS["max_sops"])
    ).all()
    matches = lookup_active_sops(
        [_serialize(s) for s in rows],
        body.query,
        audience="external" if body.audience == "external" else "internal",
    )
    return {"query": body.query, "audience": body.audience, "results": matches}
