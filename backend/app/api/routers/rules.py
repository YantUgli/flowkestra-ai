"""Company Rules CRUD (convex/rules.ts)."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_editor_ctx, require_member_ctx, require_user
from app.db.models import CompanyRule, DecisionLineage, User
from app.db.session import get_db
from app.domain.company_rules import RULE_LIMITS
from app.domain.validation import clean_text

router = APIRouter(tags=["rules"])


class RulePayload(BaseModel):
    title: str
    text: str
    enabled: bool = True


class RuleTogglePayload(BaseModel):
    enabled: bool


def _serialize(r: CompanyRule) -> dict:
    return {
        "id": r.id,
        "workspace_id": r.workspace_id,
        "title": r.title,
        "text": r.text,
        "enabled": r.enabled,
        "is_demo": bool(r.is_demo),
        "created_at": r.created_at,
    }


@router.get("/workspaces/{workspace_id}/rules")
def list_rules(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(CompanyRule)
        .where(CompanyRule.workspace_id == workspace_id)
        .order_by(CompanyRule.created_at.desc())
        .limit(RULE_LIMITS["max_rules"])
    ).all()
    return [_serialize(r) for r in rows]


@router.post("/workspaces/{workspace_id}/rules", status_code=201)
def create_rule(
    workspace_id: str,
    body: RulePayload,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    existing = db.scalars(
        select(CompanyRule.id).where(CompanyRule.workspace_id == workspace_id)
    ).all()
    if len(existing) >= RULE_LIMITS["max_rules"]:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": f"You can have up to {RULE_LIMITS['max_rules']} rules."},
        )
    rule = CompanyRule(
        workspace_id=workspace_id,
        title=clean_text(body.title, "Title", min_len=1, max_len=RULE_LIMITS["title"]),
        text=clean_text(body.text, "Rule", min_len=1, max_len=RULE_LIMITS["text"]),
        enabled=body.enabled,
    )
    db.add(rule)
    db.add(
        DecisionLineage(
            workspace_id=workspace_id,
            user_id=user.id,
            actor_name=user.name or user.email or "Team Member",
            action="create_company_rule",
            summary=f"Created company rule: {rule.title}"[:240],
            outcome="allowed",
        )
    )
    db.commit()
    return _serialize(rule)


@router.patch("/rules/{rule_id}")
def update_rule(
    rule_id: str,
    body: RulePayload,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    rule = db.get(CompanyRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Rule not found"})
    require_editor_ctx(db, user, rule.workspace_id)
    rule.title = clean_text(body.title, "Title", min_len=1, max_len=RULE_LIMITS["title"])
    rule.text = clean_text(body.text, "Rule", min_len=1, max_len=RULE_LIMITS["text"])
    rule.enabled = body.enabled
    db.commit()
    return _serialize(rule)


@router.patch("/rules/{rule_id}/enabled")
def set_rule_enabled(
    rule_id: str,
    body: RuleTogglePayload,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    rule = db.get(CompanyRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Rule not found"})
    require_editor_ctx(db, user, rule.workspace_id)
    rule.enabled = body.enabled
    db.commit()
    return _serialize(rule)


@router.delete("/rules/{rule_id}")
def delete_rule(
    rule_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    rule = db.get(CompanyRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Rule not found"})
    require_editor_ctx(db, user, rule.workspace_id)
    db.delete(rule)
    db.commit()
    return {"ok": True}
