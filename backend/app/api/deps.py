"""Tenant isolation and RBAC dependencies ported from convex/lib/auth.ts."""
from dataclasses import dataclass

from fastapi import Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.session import read_token
from app.api.workspace_bridge import user_for_campaign_account
from app.config import get_settings
from app.db.models import AuthSession, User, Workspace, WorkspaceMember, utc_now_ms
from app.db.session import get_db
from app.domain.security import hash_token


@dataclass
class MemberContext:
    user: User
    workspace: Workspace
    membership: WorkspaceMember


def _extract_bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    return parts[1].strip() or None


def get_current_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User | None:
    token = _extract_bearer(authorization)
    if not token:
        return None
    account_id = read_token(token)
    if account_id is not None:
        return user_for_campaign_account(db, account_id)
    settings = get_settings()
    token_hash = hash_token(token, settings.auth_secret)
    sess = db.scalar(select(AuthSession).where(AuthSession.token_hash == token_hash))
    if not sess or sess.expires_at < utc_now_ms():
        return None
    return db.get(User, sess.user_id)


def require_user(user: User | None = Depends(get_current_user)) -> User:
    if not user:
        raise HTTPException(
            status_code=401,
            detail={"code": "UNAUTHENTICATED", "message": "You need to sign in first"},
        )
    return user


def assert_not_suspended(workspace: Workspace) -> None:
    if workspace.deleted_at:
        raise HTTPException(
            status_code=404,
            detail={"code": "NOT_FOUND", "message": "Workspace not found"},
        )
    if workspace.suspended_at:
        raise HTTPException(
            status_code=403,
            detail={"code": "WORKSPACE_SUSPENDED", "message": workspace.suspended_reason or "Workspace is suspended"},
        )


def require_member_ctx(db: Session, user: User, workspace_id: str) -> MemberContext:
    workspace = db.get(Workspace, workspace_id)
    if not workspace or workspace.deleted_at:
        raise HTTPException(
            status_code=404,
            detail={"code": "NOT_FOUND", "message": "Workspace not found"},
        )
    membership = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user.id,
        )
    )
    if not membership:
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "You don't have access to this workspace"},
        )
    return MemberContext(user=user, workspace=workspace, membership=membership)


def require_editor_ctx(db: Session, user: User, workspace_id: str) -> MemberContext:
    ctx = require_member_ctx(db, user, workspace_id)
    if ctx.membership.role == "viewer":
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Viewers have read-only access and cannot make changes"},
        )
    assert_not_suspended(ctx.workspace)
    return ctx


def require_admin_ctx(db: Session, user: User, workspace_id: str) -> MemberContext:
    ctx = require_member_ctx(db, user, workspace_id)
    if ctx.membership.role not in {"owner", "admin"}:
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Only workspace owners and admins can do this"},
        )
    assert_not_suspended(ctx.workspace)
    return ctx


def require_owner_ctx(db: Session, user: User, workspace_id: str) -> MemberContext:
    ctx = require_member_ctx(db, user, workspace_id)
    if ctx.membership.role != "owner":
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Only the workspace owner can do this"},
        )
    assert_not_suspended(ctx.workspace)
    return ctx


def assert_same_workspace(expected_workspace_id: str, actual_workspace_id: str | None, resource_name: str = "Resource") -> None:
    if not actual_workspace_id or actual_workspace_id != expected_workspace_id:
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": f"{resource_name} does not belong to this workspace"},
        )
