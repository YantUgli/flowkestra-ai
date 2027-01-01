"""Members, invites, role updates, and ownership transfer (convex/members.ts)."""
from datetime import datetime, timedelta, timezone
import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import (
    assert_not_suspended,
    require_admin_ctx,
    require_member_ctx,
    require_owner_ctx,
    require_user,
)
from app.config import get_settings
from app.db.models import User, Workspace, WorkspaceInvite, WorkspaceMember, utc_now_iso
from app.db.session import get_db
from app.domain.security import generate_invite_token
from app.domain.validation import EMAIL_RE

router = APIRouter(tags=["members"])

MAX_PENDING_INVITES = 20
INVITE_ROLES = {"admin", "member", "viewer"}


class InviteCreateRequest(BaseModel):
    role: str = "member"
    email: str | None = None


class AddByEmailRequest(BaseModel):
    email: str
    role: str = "member"


class RoleUpdateRequest(BaseModel):
    role: str


class PhoneUpdateRequest(BaseModel):
    phone_number: str
    user_id: str | None = None


class TransferOwnershipRequest(BaseModel):
    target_user_id: str


@router.get("/workspaces/{workspace_id}/members")
def list_members(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_member_ctx(db, user, workspace_id)
    rows = db.execute(
        select(WorkspaceMember, User)
        .join(User, User.id == WorkspaceMember.user_id)
        .where(WorkspaceMember.workspace_id == workspace_id)
    ).all()
    members = [
        {
            "membership_id": m.id,
            "user_id": m.user_id,
            "name": u.name,
            "email": u.email,
            "role": m.role,
            "phone_number": m.phone_number,
        }
        for m, u in rows
    ]
    return {"members": members, "my_role": ctx.membership.role, "my_user_id": user.id}


@router.get("/workspaces/{workspace_id}/invites")
def list_invites(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_admin_ctx(db, user, workspace_id)
    now = utc_now_iso()
    rows = db.scalars(
        select(WorkspaceInvite).where(WorkspaceInvite.workspace_id == workspace_id)
    ).all()
    return [
        {
            "id": i.id,
            "token": i.token,
            "role": i.role,
            "email": i.email,
            "expires_at": i.expires_at,
            "expired": i.expires_at < now,
        }
        for i in rows
    ]


@router.post("/workspaces/{workspace_id}/invites", status_code=201)
def create_invite(
    workspace_id: str,
    body: InviteCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_admin_ctx(db, user, workspace_id)
    if body.role not in INVITE_ROLES:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid invite role"})
    if body.role == "admin" and ctx.membership.role != "owner":
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Only the owner can invite admins"})
    email = (body.email or "").strip().lower() or None
    if email and not EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Enter a valid email address"})
    pending = db.scalars(select(WorkspaceInvite).where(WorkspaceInvite.workspace_id == workspace_id)).all()
    if len(pending) >= MAX_PENDING_INVITES:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Revoke an old invite before creating another"},
        )
    token = generate_invite_token()
    expires_at = (datetime.now(timezone.utc) + timedelta(days=get_settings().invite_ttl_days)).isoformat()
    invite = WorkspaceInvite(
        workspace_id=workspace_id,
        token=token,
        role=body.role,
        email=email,
        created_by=user.id,
        expires_at=expires_at,
    )
    db.add(invite)
    db.commit()
    return {"id": invite.id, "token": token, "role": invite.role, "email": email, "expires_at": expires_at}


@router.post("/workspaces/{workspace_id}/members/add-by-email")
def add_by_email(
    workspace_id: str,
    body: AddByEmailRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_admin_ctx(db, user, workspace_id)
    if body.role not in INVITE_ROLES:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid role"})
    if body.role == "admin" and ctx.membership.role != "owner":
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Only the owner can add admins"})
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Enter a valid email address"})
    target_user = db.scalar(select(User).where(User.email == email))
    if target_user:
        existing = db.scalar(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.user_id == target_user.id,
            )
        )
        if existing:
            return {"status": "already_member", "name": target_user.name, "email": email}
        db.add(WorkspaceMember(workspace_id=workspace_id, user_id=target_user.id, role=body.role))
        db.commit()
        return {"status": "added", "name": target_user.name, "email": email}

    pending = db.scalars(select(WorkspaceInvite).where(WorkspaceInvite.workspace_id == workspace_id)).all()
    if len(pending) >= MAX_PENDING_INVITES:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Revoke an old invite before creating another"},
        )
    token = generate_invite_token()
    expires_at = (datetime.now(timezone.utc) + timedelta(days=get_settings().invite_ttl_days)).isoformat()
    db.add(
        WorkspaceInvite(
            workspace_id=workspace_id,
            token=token,
            role=body.role,
            email=email,
            created_by=user.id,
            expires_at=expires_at,
        )
    )
    db.commit()
    return {"status": "needs_invite", "token": token, "email": email}


@router.delete("/invites/{invite_id}")
def revoke_invite(
    invite_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    invite = db.get(WorkspaceInvite, invite_id)
    if not invite:
        return {"ok": True}
    require_admin_ctx(db, user, invite.workspace_id)
    db.delete(invite)
    db.commit()
    return {"ok": True}


@router.get("/invites/{token}/preview")
def preview_invite(
    token: str,
    db: Session = Depends(get_db),
) -> dict:
    invite = db.scalar(select(WorkspaceInvite).where(WorkspaceInvite.token == token))
    if not invite:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Invite link not found"})
    ws = db.get(Workspace, invite.workspace_id)
    if not ws or ws.deleted_at:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Workspace not found"})
    return {
        "workspace_id": ws.id,
        "workspace_name": ws.name,
        "role": invite.role,
        "expired": invite.expires_at < utc_now_iso(),
        "restricted_to_email": invite.email is not None,
    }


@router.post("/invites/{token}/accept")
def accept_invite(
    token: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    invite = db.scalar(select(WorkspaceInvite).where(WorkspaceInvite.token == token))
    if not invite or invite.expires_at < utc_now_iso():
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "This invite link is no longer valid"})
    if invite.email and invite.email != (user.email or "").lower():
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "This invite was sent to a different email address"},
        )
    ws = db.get(Workspace, invite.workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Workspace not found"})
    assert_not_suspended(ws)
    existing = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == invite.workspace_id,
            WorkspaceMember.user_id == user.id,
        )
    )
    if not existing:
        db.add(WorkspaceMember(workspace_id=invite.workspace_id, user_id=user.id, role=invite.role))
    if invite.email:
        db.delete(invite)
    db.commit()
    return {"workspace_id": invite.workspace_id, "workspace_name": ws.name}


@router.patch("/workspaces/{workspace_id}/members/{member_user_id}/role")
def update_member_role(
    workspace_id: str,
    member_user_id: str,
    body: RoleUpdateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_owner_ctx(db, user, workspace_id)
    if body.role not in INVITE_ROLES:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid role"})
    target = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == member_user_id,
        )
    )
    if not target:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Member not found"})
    if target.role == "owner":
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "The owner's role cannot be changed"})
    target.role = body.role
    db.commit()
    return {"ok": True, "role": target.role}


@router.delete("/workspaces/{workspace_id}/members/{member_user_id}")
def remove_member(
    workspace_id: str,
    member_user_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_admin_ctx(db, user, workspace_id)
    target = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == member_user_id,
        )
    )
    if not target:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Member not found"})
    if target.user_id == user.id:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Use Leave workspace to remove yourself"})
    if target.role == "owner":
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "The owner cannot be removed"})
    if target.role == "admin" and ctx.membership.role != "owner":
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Only the owner can remove admins"})
    db.delete(target)
    db.commit()
    return {"ok": True}


@router.post("/workspaces/{workspace_id}/leave")
def leave_workspace(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_member_ctx(db, user, workspace_id)
    if ctx.membership.role == "owner":
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "The owner cannot leave. Delete the workspace instead."},
        )
    db.delete(ctx.membership)
    db.commit()
    return {"ok": True}


@router.post("/workspaces/{workspace_id}/transfer-ownership")
def transfer_ownership(
    workspace_id: str,
    body: TransferOwnershipRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_owner_ctx(db, user, workspace_id)
    if body.target_user_id == user.id:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "You are already the owner"})
    target = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == body.target_user_id,
        )
    )
    if not target:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Target member not found"})
    ctx.workspace.owner_id = body.target_user_id
    target.role = "owner"
    ctx.membership.role = "admin"
    db.commit()
    return {"ok": True}


@router.patch("/workspaces/{workspace_id}/members/phone")
def update_phone_number(
    workspace_id: str,
    body: PhoneUpdateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_member_ctx(db, user, workspace_id)
    assert_not_suspended(ctx.workspace)
    target_uid = body.user_id or user.id
    if target_uid != user.id and ctx.membership.role not in {"owner", "admin"}:
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Only workspace owners and admins can edit another member's phone number"},
        )
    target = (
        ctx.membership
        if target_uid == user.id
        else db.scalar(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.user_id == target_uid,
            )
        )
    )
    if not target:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Member not found"})
    digits = re.sub(r"\D", "", body.phone_number or "")
    if digits and not (6 <= len(digits) <= 20):
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Enter a valid phone number (6 to 20 digits) or leave blank"},
        )
    target.phone_number = digits or None
    db.commit()
    return {"phone_number": target.phone_number}
