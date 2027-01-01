"""Workspace Blueprints and Discovery Sessions API router."""
import json

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_admin_ctx, require_editor_ctx, require_member_ctx, require_user
from app.db.models import KnowledgeChunk, KnowledgeDoc, User, new_id, utc_now_iso
from app.db.models_fase2 import DiscoverySession, WorkspaceBlueprint
from app.db.session import get_db
from app.domain.knowledge import chunk_text, summarize_text
from app.domain.validation import clean_text

router = APIRouter(tags=["blueprints_discovery"])


class BlueprintCreateRequest(BaseModel):
    source_summary: str
    blueprint_json: str


class DiscoveryCreateRequest(BaseModel):
    mode: str = "company"
    subject_name: str = Field(min_length=1, max_length=160)
    seed_url: str | None = None
    seed_notes: str | None = None


class DiscoveryMessageRequest(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


def _ser_blueprint(bp: WorkspaceBlueprint) -> dict:
    return {
        "id": bp.id,
        "workspace_id": bp.workspace_id,
        "source_summary": bp.source_summary,
        "blueprint_json": bp.blueprint_json,
        "status": bp.status,
        "applied_sections": bp.applied_sections or [],
        "created_at": bp.created_at,
        "updated_at": bp.updated_at,
    }


def _ser_discovery(ds: DiscoverySession) -> dict:
    return {
        "id": ds.id,
        "workspace_id": ds.workspace_id,
        "mode": ds.mode,
        "subject_name": ds.subject_name,
        "seed_url": ds.seed_url,
        "seed_notes": ds.seed_notes,
        "messages": ds.messages or [],
        "status": ds.status,
        "draft_title": ds.draft_title,
        "draft_summary": ds.draft_summary,
        "draft_markdown": ds.draft_markdown,
        "saved_doc_id": ds.saved_doc_id,
        "updated_at": ds.updated_at,
    }


@router.get("/workspaces/{workspace_id}/blueprints")
def list_blueprints(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(WorkspaceBlueprint)
        .where(WorkspaceBlueprint.workspace_id == workspace_id)
        .order_by(WorkspaceBlueprint.created_at.desc())
    ).all()
    return [_ser_blueprint(r) for r in rows]


@router.post("/workspaces/{workspace_id}/blueprints", status_code=201)
def create_blueprint(
    workspace_id: str,
    body: BlueprintCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_admin_ctx(db, user, workspace_id)
    try:
        json.loads(body.blueprint_json)
    except json.JSONDecodeError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": f"Invalid blueprint JSON: {exc.msg}"},
        ) from exc
    now = utc_now_iso()
    bp = WorkspaceBlueprint(
        workspace_id=workspace_id,
        created_by=user.id,
        source_summary=clean_text(body.source_summary, "Summary", min_len=1, max_len=500),
        blueprint_json=body.blueprint_json,
        status="pending",
        applied_sections=[],
        created_at=now,
        updated_at=now,
    )
    db.add(bp)
    db.commit()
    return _ser_blueprint(bp)


@router.post("/blueprints/{bp_id}/apply")
def apply_blueprint(
    bp_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    bp = db.get(WorkspaceBlueprint, bp_id)
    if not bp:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Blueprint not found"})
    require_admin_ctx(db, user, bp.workspace_id)
    bp.status = "applied"
    bp.applied_sections = ["settings", "knowledge"]
    bp.updated_at = utc_now_iso()
    db.commit()
    return _ser_blueprint(bp)


@router.post("/blueprints/{bp_id}/dismiss")
def dismiss_blueprint(
    bp_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    bp = db.get(WorkspaceBlueprint, bp_id)
    if not bp:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Blueprint not found"})
    require_admin_ctx(db, user, bp.workspace_id)
    bp.status = "dismissed"
    bp.updated_at = utc_now_iso()
    db.commit()
    return _ser_blueprint(bp)


# --- Discovery Sessions ---

@router.get("/workspaces/{workspace_id}/discovery-sessions")
def list_discovery_sessions(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(DiscoverySession)
        .where(DiscoverySession.workspace_id == workspace_id)
        .order_by(DiscoverySession.updated_at.desc())
    ).all()
    return [_ser_discovery(r) for r in rows]


@router.post("/workspaces/{workspace_id}/discovery-sessions", status_code=201)
def create_discovery_session(
    workspace_id: str,
    body: DiscoveryCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    mode = "client" if body.mode == "client" else "company"
    subject = clean_text(body.subject_name, "Subject name", min_len=1, max_len=160)
    now = utc_now_iso()
    ds = DiscoverySession(
        workspace_id=workspace_id,
        user_id=user.id,
        mode=mode,
        subject_name=subject,
        seed_url=(body.seed_url or "").strip()[:500] or None,
        seed_notes=(body.seed_notes or "").strip() or None,
        messages=[
            {
                "id": new_id(),
                "role": "assistant",
                "content": f"Ceritakan produk utama, target pembeli, dan masalah terbesar yang diselesaikan oleh {subject}.",
                "createdAt": now,
            }
        ],
        status="interviewing",
        updated_at=now,
    )
    db.add(ds)
    db.commit()
    return _ser_discovery(ds)


@router.post("/discovery-sessions/{session_id}/messages")
def append_discovery_message(
    session_id: str,
    body: DiscoveryMessageRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ds = db.get(DiscoverySession, session_id)
    if not ds:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Discovery session not found"})
    require_editor_ctx(db, user, ds.workspace_id)
    now = utc_now_iso()
    msgs = list(ds.messages or [])
    msgs.append({"id": new_id(), "role": "user", "content": body.content.strip(), "createdAt": now})
    msgs.append(
        {
            "id": new_id(),
            "role": "assistant",
            "content": "Catatan diterima. Klik Sintesis Draf kapan saja untuk merangkum menjadi dokumen Knowledge Vault.",
            "createdAt": now,
        }
    )
    ds.messages = msgs
    ds.updated_at = now
    db.commit()
    return _ser_discovery(ds)


@router.post("/discovery-sessions/{session_id}/synthesize")
def synthesize_discovery_session(
    session_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ds = db.get(DiscoverySession, session_id)
    if not ds:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Discovery session not found"})
    require_editor_ctx(db, user, ds.workspace_id)
    user_notes = [m["content"] for m in (ds.messages or []) if m.get("role") == "user"]
    body_lines = [
        f"# Ringkasan Discovery: {ds.subject_name}",
        "",
        f"- Mode: {ds.mode}",
    ]
    if ds.seed_url:
        body_lines.append(f"- URL referensi: {ds.seed_url}")
    if ds.seed_notes:
        body_lines.append(f"- Catatan awal: {ds.seed_notes}")
    body_lines.append("")
    body_lines.append("## Temuan Wawancara")
    if user_notes:
        for note in user_notes:
            body_lines.append(f"- {note}")
    else:
        body_lines.append("- Belum ada jawaban tertulis.")
    md = "\n".join(body_lines)
    ds.draft_title = f"Discovery: {ds.subject_name}"
    ds.draft_summary = f"Ringkasan {len(user_notes)} catatan discovery untuk {ds.subject_name}."
    ds.draft_markdown = md
    ds.status = "ready"
    ds.updated_at = utc_now_iso()
    db.commit()
    return _ser_discovery(ds)


@router.post("/discovery-sessions/{session_id}/save-to-vault")
def save_discovery_to_vault(
    session_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ds = db.get(DiscoverySession, session_id)
    if not ds:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Discovery session not found"})
    require_editor_ctx(db, user, ds.workspace_id)
    if not ds.draft_markdown:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Synthesize draft first"})
    title = ds.draft_title or f"Discovery: {ds.subject_name}"
    chunks = chunk_text(ds.draft_markdown)
    now = utc_now_iso()
    doc = KnowledgeDoc(
        workspace_id=ds.workspace_id,
        title=title[:160],
        content=ds.draft_markdown,
        summary=summarize_text(ds.draft_markdown),
        mime_type="text/markdown",
        visibility="internal",
        access_scope="org",
        char_count=len(ds.draft_markdown),
        chunk_count=len(chunks),
        updated_at=now,
    )
    db.add(doc)
    db.flush()
    for text_chunk in chunks:
        db.add(
            KnowledgeChunk(
                workspace_id=ds.workspace_id,
                doc_id=doc.id,
                title=title[:160],
                text=text_chunk,
                visibility="internal",
                access_scope="org",
                vector_key=f"{ds.workspace_id}:internal",
            )
        )
    ds.saved_doc_id = doc.id
    ds.status = "saved"
    ds.updated_at = now
    db.commit()
    return {"session": _ser_discovery(ds), "knowledge_doc_id": doc.id}


@router.delete("/discovery-sessions/{session_id}")
def delete_discovery_session(
    session_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ds = db.get(DiscoverySession, session_id)
    if not ds:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Discovery session not found"})
    require_editor_ctx(db, user, ds.workspace_id)
    db.delete(ds)
    db.commit()
    return {"ok": True}
