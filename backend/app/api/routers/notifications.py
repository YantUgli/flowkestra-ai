"""In-app Notifications Bell (convex/notifications.ts)."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_member_ctx, require_user
from app.db.models import Notification, User, utc_now_ms
from app.db.session import get_db
from app.domain.notifications import (
    redact_contact_info,
    sanitize_workspace_route,
    strip_control_and_tags,
)

router = APIRouter(tags=["notifications"])

VALID_KINDS = {
    "human_handoff",
    "trigger_approval",
    "trigger_completed",
    "memory_review",
    "social_post_reminder",
    "social_post_failed",
}


class CreateNotificationRequest(BaseModel):
    kind: str = "memory_review"
    title: str
    summary: str
    route: str = ""


def _serialize(n: Notification) -> dict:
    return {
        "id": n.id,
        "workspace_id": n.workspace_id,
        "kind": n.kind,
        "title": n.title,
        "summary": n.summary,
        "route": n.route,
        "read_at": n.read_at,
        "created_at": n.created_at,
    }


@router.get("/workspaces/{workspace_id}/notifications")
def list_notifications(
    workspace_id: str,
    limit: int = 20,
    unread_only: bool = False,
    kind: str | None = None,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    capped = max(1, min(50, limit))
    stmt = (
        select(Notification)
        .where(Notification.workspace_id == workspace_id, Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(100 if (unread_only or kind) else capped)
    )
    rows = db.scalars(stmt).all()
    filtered = [
        n
        for n in rows
        if (not unread_only or n.read_at is None) and (not kind or n.kind == kind)
    ][:capped]
    return [_serialize(n) for n in filtered]


@router.get("/workspaces/{workspace_id}/notifications/unread-count")
def get_unread_count(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(Notification.read_at)
        .where(Notification.workspace_id == workspace_id, Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(100)
    ).all()
    return {"count": sum(1 for read_at in rows if read_at is None)}


@router.post("/workspaces/{workspace_id}/notifications", status_code=201)
def create_notification(
    workspace_id: str,
    body: CreateNotificationRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_member_ctx(db, user, workspace_id)
    kind = body.kind if body.kind in VALID_KINDS else "memory_review"
    notif = Notification(
        workspace_id=workspace_id,
        user_id=user.id,
        kind=kind,
        title=redact_contact_info(strip_control_and_tags(body.title, 140)) or "Agent notification",
        summary=redact_contact_info(strip_control_and_tags(body.summary, 320)) or "Review update.",
        route=sanitize_workspace_route(workspace_id, body.route),
        created_at=utc_now_ms(),
    )
    db.add(notif)
    db.commit()
    return _serialize(notif)


@router.post("/notifications/{notification_id}/read")
def mark_read(
    notification_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    notif = db.get(Notification, notification_id)
    if not notif:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Notification not found."})
    require_member_ctx(db, user, notif.workspace_id)
    if notif.user_id != user.id:
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "You can only update your own notifications."})
    if notif.read_at is None:
        notif.read_at = utc_now_ms()
        db.commit()
    return {"ok": True}


@router.post("/workspaces/{workspace_id}/notifications/read-all")
def mark_all_read(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(Notification).where(
            Notification.workspace_id == workspace_id,
            Notification.user_id == user.id,
            Notification.read_at.is_(None),
        )
    ).all()
    now_ms = utc_now_ms()
    for n in rows:
        n.read_at = now_ms
    db.commit()
    return {"updated": len(rows)}
