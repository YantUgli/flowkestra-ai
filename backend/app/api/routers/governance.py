"""Decision Lineage, Competency Checks, and UU PDP privacy export (convex/governance.ts)."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_editor_ctx, require_member_ctx, require_user
from app.db.models import CompetencyCheck, DecisionLineage, User, utc_now_iso
from app.db.session import get_db
from app.domain.competency import evaluate_competency_answer
from app.domain.pdp_compliance import (
    build_ai_dpia_markdown,
    build_ropa_transfer_records,
    format_ropa_csv,
)
from app.domain.validation import clean_text

router = APIRouter(tags=["governance"])

MAX_LINEAGE_ITEMS = 100
MAX_CHECKS = 50


class CheckCreateRequest(BaseModel):
    agent_id: str = "default"
    question: str
    expected_keywords: list[str] = []
    should_abstain: bool = False


class CheckEvaluateRequest(BaseModel):
    candidate_answer: str


def _serialize_lineage(entry: DecisionLineage) -> dict:
    return {
        "id": entry.id,
        "workspace_id": entry.workspace_id,
        "actor_name": entry.actor_name,
        "agent_id": entry.agent_id,
        "agent_name": entry.agent_name,
        "action": entry.action,
        "summary": entry.summary,
        "outcome": entry.outcome,
        "result_note": entry.result_note,
        "created_at": entry.created_at,
    }


def _serialize_check(check: CompetencyCheck) -> dict:
    return {
        "id": check.id,
        "workspace_id": check.workspace_id,
        "agent_id": check.agent_id,
        "question": check.question,
        "expected_keywords": check.expected_keywords or [],
        "should_abstain": check.should_abstain,
        "last_status": check.last_status,
        "last_answer": check.last_answer,
        "last_reason": check.last_reason,
        "last_checked_at": check.last_checked_at,
    }


@router.get("/workspaces/{workspace_id}/governance/lineage")
def list_lineage(
    workspace_id: str,
    agent_id: str | None = None,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    stmt = (
        select(DecisionLineage)
        .where(DecisionLineage.workspace_id == workspace_id)
        .order_by(DecisionLineage.created_at.desc())
        .limit(MAX_LINEAGE_ITEMS)
    )
    if agent_id:
        stmt = stmt.where(DecisionLineage.agent_id == agent_id)
    return [_serialize_lineage(row) for row in db.scalars(stmt).all()]


@router.get("/workspaces/{workspace_id}/governance/checks")
def list_checks(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(CompetencyCheck)
        .where(CompetencyCheck.workspace_id == workspace_id)
        .limit(MAX_CHECKS)
    ).all()
    return [_serialize_check(row) for row in rows]


@router.post("/workspaces/{workspace_id}/governance/checks", status_code=201)
def create_check(
    workspace_id: str,
    body: CheckCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    existing = db.scalars(select(CompetencyCheck.id).where(CompetencyCheck.workspace_id == workspace_id)).all()
    if len(existing) >= MAX_CHECKS:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": f"Limit of {MAX_CHECKS} accuracy checks reached"},
        )
    question = clean_text(body.question, "Question", min_len=3, max_len=400)
    keywords = [] if body.should_abstain else [k.strip()[:80] for k in body.expected_keywords if k.strip()][:10]
    check = CompetencyCheck(
        workspace_id=workspace_id,
        agent_id=body.agent_id or "default",
        question=question,
        expected_keywords=keywords,
        should_abstain=body.should_abstain,
    )
    db.add(check)
    db.commit()
    return _serialize_check(check)


@router.post("/governance/checks/{check_id}/evaluate")
def evaluate_check(
    check_id: str,
    body: CheckEvaluateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    check = db.get(CompetencyCheck, check_id)
    if not check:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Check not found"})
    require_editor_ctx(db, user, check.workspace_id)
    result = evaluate_competency_answer(
        answer=body.candidate_answer,
        expected_keywords=check.expected_keywords or [],
        should_abstain=check.should_abstain,
    )
    check.last_status = result["status"]
    check.last_answer = (body.candidate_answer or "")[:4000]
    check.last_reason = result["reason"][:300]
    check.last_checked_at = utc_now_iso()
    db.add(
        DecisionLineage(
            workspace_id=check.workspace_id,
            user_id=user.id,
            actor_name=user.name or user.email or "Team Member",
            agent_id=check.agent_id,
            action="run_competency_check",
            summary=check.question[:240],
            outcome="allowed" if result["status"] == "pass" else "error",
            result_note=result["reason"][:240],
        )
    )
    db.commit()
    return _serialize_check(check)


@router.delete("/governance/checks/{check_id}")
def delete_check(
    check_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    check = db.get(CompetencyCheck, check_id)
    if not check:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Check not found"})
    require_editor_ctx(db, user, check.workspace_id)
    db.delete(check)
    db.commit()
    return {"ok": True}


@router.get("/workspaces/{workspace_id}/governance/privacy-export")
def get_privacy_export_pack(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_member_ctx(db, user, workspace_id)
    now_iso = utc_now_iso()
    records = build_ropa_transfer_records(workspace_name=ctx.workspace.name)
    return {
        "regulation": "Indonesia UU PDP No. 27/2022 & PP No. 33/2026",
        "effective_date": "2027-01-16",
        "generated_at_iso": now_iso,
        "ropa_records": records,
        "ropa_csv": format_ropa_csv(records),
        "dpia_markdown": build_ai_dpia_markdown(
            workspace_name=ctx.workspace.name,
            generated_at_iso=now_iso,
        ),
    }
