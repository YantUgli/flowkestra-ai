"""Knowledge Vault, RAG search, Company/Personal/Agent Memory lifecycle (convex/knowledge.ts)."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.deps import (
    require_admin_ctx,
    require_editor_ctx,
    require_member_ctx,
    require_user,
)
from app.db.models import (
    AgentChunk,
    AgentDoc,
    AgentMemory,
    CompanyMemory,
    DecisionLineage,
    KnowledgeChunk,
    KnowledgeDoc,
    KnowledgeSetting,
    User,
    UserMemory,
    utc_now_iso,
)
from app.db.models_catatan import WorkspaceFile
from app.db.session import get_db
from app.domain.knowledge import (
    DEFAULT_KNOWLEDGE_SETTINGS,
    KNOWLEDGE_LIMITS,
    chunk_text,
    cosine_similarity,
    format_passages,
    keyword_score,
    summarize_text,
)
from app.domain.memory_governance import (
    DEFAULT_AUTO_ACTIVATE_CONFIDENCE,
    MEMORY_GOVERNANCE_KINDS,
    MEMORY_RATIONALE_MAX,
    MEMORY_SOURCE_QUOTE_MAX,
    MEMORY_TEXT_MAX,
    can_member_read_scoped_record,
    clamp_access_scope,
    compute_default_review_after,
    detect_sensitive_memory_content,
    find_strong_memory_conflicts,
    is_memory_due_for_recheck,
    normalize_iso_date_input,
    resolve_effective_status,
    sanitize_alternatives,
)
from app.domain.validation import clean_text

router = APIRouter(tags=["knowledge"])


class KnowledgeSettingsPatch(BaseModel):
    rag_enabled: bool | None = None
    top_k: int | None = None
    memory_enabled: bool | None = None
    max_memories: int | None = None
    review_days_decision: int | None = None
    review_days_fact: int | None = None
    review_days_preference: int | None = None
    auto_activate_confidence: float | None = None


class DocCreateRequest(BaseModel):
    title: str
    content: str
    visibility: str = "internal"
    access_scope: str = "org"
    department: str | None = None
    file_name: str | None = None
    mime_type: str | None = None
    storage_id: str | None = None
    file_size: int | None = Field(default=None, ge=0)


class DocScopePatch(BaseModel):
    department: str | None = Field(default=None, max_length=100)
    visibility: str | None = None
    access_scope: str | None = None


class SearchRequest(BaseModel):
    query: str
    top_k: int | None = None
    visibility: str | None = None
    query_embedding: list[float] | None = None


class CompanyMemoryCreateRequest(BaseModel):
    text: str
    kind: str = "client_fact"
    rationale: str | None = None
    alternatives: list[dict] | None = None
    valid_from: str | None = None
    valid_until: str | None = None
    confidence: float | None = Field(default=1.0, ge=0.0, le=1.0)
    access_scope: str = "org"
    department: str | None = None
    replaces: str | None = None
    source_quote: str | None = None
    review_days: int | None = Field(default=None, ge=7, le=730)


class MemoryRecheck(BaseModel):
    extend_days: int | None = Field(default=None, ge=7, le=730)


class MemoryScopePatch(BaseModel):
    department: str | None = Field(default=None, max_length=100)
    access_scope: str


class MemoryRetractRequest(BaseModel):
    reason: str = ""


class SimpleMemoryRequest(BaseModel):
    text: str
    kind: str = "preference"
    valid_until: str | None = None


class AgentMemoryReviewRequest(BaseModel):
    action: str  # approve | retract | recheck
    reason: str | None = None


def _get_or_create_settings(db: Session, workspace_id: str) -> KnowledgeSetting:
    row = db.scalar(select(KnowledgeSetting).where(KnowledgeSetting.workspace_id == workspace_id))
    if not row:
        row = KnowledgeSetting(workspace_id=workspace_id, **DEFAULT_KNOWLEDGE_SETTINGS)
        db.add(row)
        db.flush()
    return row


def _own_file(db: Session, workspace_id: str, file_id: str | None) -> str | None:
    if not file_id:
        return None
    if not db.scalar(select(WorkspaceFile.id).where(WorkspaceFile.id == file_id, WorkspaceFile.workspace_id == workspace_id)):
        raise HTTPException(status_code=422, detail={"code": "ISIAN_TIDAK_SESUAI", "message": "Berkasnya tidak ada di workspace ini."})
    return file_id


def _serialize_doc(doc: KnowledgeDoc) -> dict:
    return {
        "id": doc.id,
        "workspace_id": doc.workspace_id,
        "title": doc.title,
        "summary": doc.summary,
        "file_name": doc.file_name,
        "mime_type": doc.mime_type,
        "file_size": doc.file_size,
        "storage_id": doc.storage_key,
        "visibility": doc.visibility or "internal",
        "access_scope": doc.access_scope or "org",
        "department": doc.department,
        "char_count": doc.char_count,
        "chunk_count": doc.chunk_count,
        "source_kind": doc.source_kind or "manual",
        "is_favorite": bool(doc.is_favorite),
        "updated_at": doc.updated_at,
    }


def _serialize_company_memory(mem: CompanyMemory) -> dict:
    as_dict = {
        "status": mem.status,
        "superseded_at": mem.superseded_at,
        "valid_from": mem.valid_from,
        "valid_until": mem.valid_until,
        "review_after": mem.review_after,
    }
    return {
        "id": mem.id,
        "workspace_id": mem.workspace_id,
        "text": mem.text,
        "kind": mem.kind or "client_fact",
        "status": mem.status or "active",
        "effective_status": resolve_effective_status(as_dict),
        "due_for_recheck": is_memory_due_for_recheck(as_dict),
        "rationale": mem.rationale,
        "alternatives": mem.alternatives or [],
        "valid_from": mem.valid_from,
        "valid_until": mem.valid_until,
        "review_after": mem.review_after,
        "confidence": mem.confidence,
        "access_scope": mem.access_scope or "org",
        "department": mem.department,
        "decided_by_name": mem.decided_by_name,
        "superseded_by": mem.superseded_by,
        "superseded_at": mem.superseded_at,
        "retracted_reason": mem.retracted_reason,
        "reviewed_at": mem.reviewed_at,
        "created_at": mem.created_at,
        "updated_at": mem.updated_at,
    }


@router.get("/workspaces/{workspace_id}/knowledge/settings")
def get_knowledge_settings(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_member_ctx(db, user, workspace_id)
    row = _get_or_create_settings(db, workspace_id)
    db.commit()
    return {
        "rag_enabled": row.rag_enabled,
        "top_k": row.top_k,
        "memory_enabled": row.memory_enabled,
        "max_memories": row.max_memories,
        "review_days_decision": row.review_days_decision,
        "review_days_fact": row.review_days_fact,
        "review_days_preference": row.review_days_preference,
        "auto_activate_confidence": row.auto_activate_confidence,
    }


@router.patch("/workspaces/{workspace_id}/knowledge/settings")
def save_knowledge_settings(
    workspace_id: str,
    body: KnowledgeSettingsPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_admin_ctx(db, user, workspace_id)
    row = _get_or_create_settings(db, workspace_id)
    if body.rag_enabled is not None:
        row.rag_enabled = body.rag_enabled
    if body.top_k is not None:
        row.top_k = max(KNOWLEDGE_LIMITS["top_k_min"], min(KNOWLEDGE_LIMITS["top_k_max"], body.top_k))
    if body.memory_enabled is not None:
        row.memory_enabled = body.memory_enabled
    if body.max_memories is not None and body.max_memories in KNOWLEDGE_LIMITS["max_memories_options"]:
        row.max_memories = body.max_memories
    if body.review_days_decision is not None:
        row.review_days_decision = max(7, min(730, body.review_days_decision))
    if body.review_days_fact is not None:
        row.review_days_fact = max(7, min(730, body.review_days_fact))
    if body.review_days_preference is not None:
        row.review_days_preference = max(7, min(730, body.review_days_preference))
    if body.auto_activate_confidence is not None:
        row.auto_activate_confidence = max(0.5, min(1.0, body.auto_activate_confidence))
    db.commit()
    return {
        "rag_enabled": row.rag_enabled,
        "top_k": row.top_k,
        "memory_enabled": row.memory_enabled,
        "max_memories": row.max_memories,
        "review_days_decision": row.review_days_decision,
        "review_days_fact": row.review_days_fact,
        "review_days_preference": row.review_days_preference,
        "auto_activate_confidence": row.auto_activate_confidence,
    }


@router.get("/workspaces/{workspace_id}/knowledge/docs")
def list_docs(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    ctx = require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(KnowledgeDoc)
        .where(KnowledgeDoc.workspace_id == workspace_id)
        .order_by(KnowledgeDoc.updated_at.desc())
        .limit(KNOWLEDGE_LIMITS["max_docs"])
    ).all()
    visible = [
        d
        for d in rows
        if can_member_read_scoped_record({"access_scope": d.access_scope}, ctx.membership.role, user.id)
    ]
    return [_serialize_doc(d) for d in visible]


@router.post("/workspaces/{workspace_id}/knowledge/docs", status_code=201)
def add_doc(
    workspace_id: str,
    body: DocCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    existing = db.scalars(select(KnowledgeDoc.id).where(KnowledgeDoc.workspace_id == workspace_id)).all()
    if len(existing) >= KNOWLEDGE_LIMITS["max_docs"]:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": f"You can store up to {KNOWLEDGE_LIMITS['max_docs']} documents."},
        )
    title = clean_text(body.title, "Title", min_len=1, max_len=KNOWLEDGE_LIMITS["title"])
    content = clean_text(body.content, "Content", min_len=1, max_len=KNOWLEDGE_LIMITS["body"])
    visibility = body.visibility if body.visibility in {"internal", "external"} else "internal"
    scope = clamp_access_scope(body.access_scope, "org")
    chunks = chunk_text(content)

    doc = KnowledgeDoc(
        workspace_id=workspace_id,
        title=title,
        content=content,
        summary=summarize_text(content),
        file_name=(body.file_name or "").strip()[:240] or None,
        mime_type=(body.mime_type or "text/plain").strip()[:120],
        visibility=visibility,
        access_scope=scope,
        department=(body.department or "").strip()[:100] or None,
        char_count=len(content),
        chunk_count=len(chunks),
        storage_key=_own_file(db, workspace_id, body.storage_id),
        file_size=body.file_size,
        updated_at=utc_now_iso(),
    )
    db.add(doc)
    db.flush()
    vector_key = f"{workspace_id}:{visibility}"
    for text_chunk in chunks:
        db.add(
            KnowledgeChunk(
                workspace_id=workspace_id,
                doc_id=doc.id,
                title=title,
                text=text_chunk,
                visibility=visibility,
                access_scope=scope,
                vector_key=vector_key,
            )
        )
    db.add(
        DecisionLineage(
            workspace_id=workspace_id,
            user_id=user.id,
            actor_name=user.name or user.email or "Team Member",
            action="add_knowledge_doc",
            summary=f"Indexed '{title}' ({len(chunks)} chunks, {visibility})"[:240],
            outcome="allowed",
        )
    )
    db.commit()
    return _serialize_doc(doc)


@router.get("/knowledge/docs/{doc_id}")
def get_doc(
    doc_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    doc = db.get(KnowledgeDoc, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Document not found"})
    ctx = require_member_ctx(db, user, doc.workspace_id)
    if not can_member_read_scoped_record({"access_scope": doc.access_scope}, ctx.membership.role, user.id):
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Restricted document"})
    data = _serialize_doc(doc)
    data["content"] = doc.content
    chunks = db.scalars(select(KnowledgeChunk).where(KnowledgeChunk.doc_id == doc.id)).all()
    data["chunks"] = [{"id": c.id, "text": c.text} for c in chunks]
    return data


@router.patch("/knowledge/docs/{doc_id}/scope")
def update_doc_scope(
    doc_id: str,
    body: DocScopePatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    doc = db.get(KnowledgeDoc, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Document not found"})
    require_editor_ctx(db, user, doc.workspace_id)
    if body.visibility in {"internal", "external"}:
        doc.visibility = body.visibility
    if body.access_scope is not None:
        doc.access_scope = clamp_access_scope(body.access_scope, "org")
        doc.department = (body.department or "").strip() or None if doc.access_scope == "team" else None
    chunks = db.scalars(select(KnowledgeChunk).where(KnowledgeChunk.doc_id == doc.id)).all()
    for ch in chunks:
        ch.visibility = doc.visibility
        ch.access_scope = doc.access_scope
        ch.vector_key = f"{doc.workspace_id}:{doc.visibility}"
    doc.updated_at = utc_now_iso()
    db.commit()
    return _serialize_doc(doc)


@router.delete("/knowledge/docs/{doc_id}")
def remove_doc(
    doc_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    doc = db.get(KnowledgeDoc, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Document not found"})
    require_editor_ctx(db, user, doc.workspace_id)
    db.execute(delete(KnowledgeChunk).where(KnowledgeChunk.doc_id == doc.id))
    db.delete(doc)
    db.commit()
    return {"ok": True}


@router.post("/workspaces/{workspace_id}/knowledge/search")
def hybrid_search(
    workspace_id: str,
    body: SearchRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_member_ctx(db, user, workspace_id)
    settings_row = _get_or_create_settings(db, workspace_id)
    top_k = max(1, min(8, body.top_k or settings_row.top_k))
    query = clean_text(body.query, "Query", min_len=1, max_len=400)

    chunks = db.scalars(select(KnowledgeChunk).where(KnowledgeChunk.workspace_id == workspace_id)).all()
    scored: list[tuple[float, KnowledgeChunk]] = []
    for ch in chunks:
        if body.visibility and ch.visibility != body.visibility:
            continue
        if not can_member_read_scoped_record({"access_scope": ch.access_scope}, ctx.membership.role, user.id):
            continue
        kw = keyword_score(query, ch.title, ch.text)
        vec = (
            cosine_similarity(body.query_embedding, ch.embedding)
            if body.query_embedding and ch.embedding
            else 0.0
        )
        total = kw + (vec * 6.0)
        if total > 0:
            scored.append((total, ch))
    scored.sort(key=lambda item: item[0], reverse=True)
    top_chunks = scored[:top_k]
    passages = [
        {"title": ch.title, "text": ch.text, "doc_id": ch.doc_id, "score": round(score, 3)}
        for score, ch in top_chunks
    ]
    return {
        "query": query,
        "passages": passages,
        "formatted": format_passages([{"title": p["title"], "text": p["text"]} for p in passages]),
    }


@router.get("/workspaces/{workspace_id}/memories/company")
def list_company_memories(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(CompanyMemory)
        .where(CompanyMemory.workspace_id == workspace_id)
        .order_by(CompanyMemory.created_at.desc())
    ).all()
    visible = [
        m
        for m in rows
        if can_member_read_scoped_record(
            {"access_scope": m.access_scope, "approved_by": m.approved_by},
            ctx.membership.role,
            user.id,
        )
    ]
    serialized = [_serialize_company_memory(m) for m in visible]
    return {
        "items": serialized,
        "counts": {
            "active": sum(1 for m in serialized if m["effective_status"] == "active"),
            "proposed": sum(1 for m in serialized if m["effective_status"] == "proposed"),
            "due_recheck": sum(1 for m in serialized if m["due_for_recheck"]),
            "superseded": sum(1 for m in serialized if m["effective_status"] == "superseded"),
            "retracted": sum(1 for m in serialized if m["effective_status"] == "retracted"),
        },
    }


@router.post("/workspaces/{workspace_id}/memories/company", status_code=201)
def add_company_memory(
    workspace_id: str,
    body: CompanyMemoryCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    text_val = clean_text(body.text, "Memory", min_len=2, max_len=MEMORY_TEXT_MAX)
    blocked, reason = detect_sensitive_memory_content(text_val)
    if blocked:
        db.add(
            DecisionLineage(
                workspace_id=workspace_id,
                user_id=user.id,
                actor_name=user.name or user.email or "Team Member",
                action="add_company_memory",
                summary="Blocked sensitive memory entry",
                outcome="blocked",
                result_note=reason,
            )
        )
        db.commit()
        raise HTTPException(
            status_code=400,
            detail={"code": "SENSITIVE_CONTENT_BLOCKED", "message": f"Blocked: {reason}. Never store secrets or payment cards in memory."},
        )

    settings_row = _get_or_create_settings(db, workspace_id)
    kind = body.kind if body.kind in MEMORY_GOVERNANCE_KINDS else "client_fact"
    now_iso = utc_now_iso()
    valid_from = normalize_iso_date_input(body.valid_from) or now_iso
    valid_until = normalize_iso_date_input(body.valid_until)
    confidence = body.confidence if body.confidence is not None else 1.0
    threshold = settings_row.auto_activate_confidence or DEFAULT_AUTO_ACTIVATE_CONFIDENCE
    status = "active" if confidence >= threshold else "proposed"

    # Conflict check against existing effective company memories.
    existing_rows = db.scalars(select(CompanyMemory).where(CompanyMemory.workspace_id == workspace_id)).all()
    conflicts = find_strong_memory_conflicts(
        [
            {
                "_id": m.id,
                "text": m.text,
                "kind": m.kind,
                "status": m.status,
                "superseded_at": m.superseded_at,
                "valid_until": m.valid_until,
            }
            for m in existing_rows
        ],
        text_val,
        new_kind=kind,
        replaces=body.replaces,
        now_iso=now_iso,
    )

    custom_days = (
        settings_row.review_days_decision
        if kind == "decision"
        else settings_row.review_days_preference
        if kind == "preference"
        else settings_row.review_days_fact
    )
    mem = CompanyMemory(
        workspace_id=workspace_id,
        text=text_val,
        kind=kind,
        status=status,
        rationale=(body.rationale or "").strip()[:MEMORY_RATIONALE_MAX] or None,
        alternatives=sanitize_alternatives(body.alternatives),
        valid_from=valid_from,
        valid_until=valid_until,
        review_after=compute_default_review_after(kind, valid_from, body.review_days or custom_days),
        source_quote=(body.source_quote or "").strip()[:MEMORY_SOURCE_QUOTE_MAX] or None,
        confidence=confidence,
        access_scope=clamp_access_scope(body.access_scope, "org"),
        department=(body.department or "").strip()[:100] or None,
        decided_by_name=user.name or user.email or "Team Member",
        approved_by=user.id if status == "active" else None,
        created_at=now_iso,
        updated_at=now_iso,
    )
    db.add(mem)
    db.flush()

    superseded_ids: list[str] = []
    if status == "active" and conflicts:
        conflict_ids = {c["_id"] for c in conflicts}
        for existing_mem in existing_rows:
            if existing_mem.id in conflict_ids:
                existing_mem.status = "superseded"
                existing_mem.superseded_at = now_iso
                existing_mem.superseded_by = mem.id
                superseded_ids.append(existing_mem.id)

    db.add(
        DecisionLineage(
            workspace_id=workspace_id,
            user_id=user.id,
            actor_name=user.name or user.email or "Team Member",
            action="add_company_memory",
            summary=f"Saved company memory ({status}): {text_val[:120]}",
            outcome="needs_approval" if status == "proposed" else "allowed",
            result_note=f"Superseded {len(superseded_ids)} memory item(s)" if superseded_ids else None,
        )
    )
    db.commit()
    payload = _serialize_company_memory(mem)
    payload["superseded_ids"] = superseded_ids
    return payload


@router.post("/memories/company/{memory_id}/recheck")
def recheck_company_memory(
    memory_id: str,
    body: MemoryRecheck | None = None,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    mem = db.get(CompanyMemory, memory_id)
    if not mem:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Memory not found"})
    require_editor_ctx(db, user, mem.workspace_id)
    now_iso = utc_now_iso()
    mem.status = "active"
    mem.reviewed_at = now_iso
    mem.approved_by = user.id
    mem.review_after = compute_default_review_after(mem.kind, now_iso, body.extend_days if body else None)
    mem.updated_at = now_iso
    db.commit()
    return _serialize_company_memory(mem)


@router.patch("/memories/company/{memory_id}/scope")
def update_company_memory_scope(
    memory_id: str,
    body: MemoryScopePatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    mem = db.get(CompanyMemory, memory_id)
    if not mem:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Memory not found"})
    require_admin_ctx(db, user, mem.workspace_id)
    mem.access_scope = clamp_access_scope(body.access_scope, "org")
    mem.department = (body.department or "").strip() or None if mem.access_scope == "team" else None
    mem.updated_at = utc_now_iso()
    db.commit()
    return _serialize_company_memory(mem)


@router.post("/memories/company/{memory_id}/retract")
def retract_company_memory(
    memory_id: str,
    body: MemoryRetractRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    mem = db.get(CompanyMemory, memory_id)
    if not mem:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Memory not found"})
    require_admin_ctx(db, user, mem.workspace_id)
    now_iso = utc_now_iso()
    mem.status = "retracted"
    mem.retracted_reason = (body.reason or "Retracted by admin").strip()[:300]
    mem.retracted_by = user.id
    mem.updated_at = now_iso
    db.add(
        DecisionLineage(
            workspace_id=mem.workspace_id,
            user_id=user.id,
            actor_name=user.name or user.email or "Admin",
            action="retract_company_memory",
            summary=f"Retracted memory: {mem.text[:120]}",
            outcome="allowed",
            result_note=mem.retracted_reason,
        )
    )
    db.commit()
    return _serialize_company_memory(mem)


@router.delete("/memories/company/{memory_id}")
def delete_company_memory(
    memory_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    mem = db.get(CompanyMemory, memory_id)
    if not mem:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Memory not found"})
    require_admin_ctx(db, user, mem.workspace_id)
    db.delete(mem)
    db.commit()
    return {"ok": True}


# --- Personal User Memories ---

@router.get("/workspaces/{workspace_id}/memories/personal")
def list_user_memories(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(UserMemory).where(UserMemory.workspace_id == workspace_id, UserMemory.user_id == user.id)
    ).all()
    return [
        {
            "id": m.id,
            "text": m.text,
            "kind": m.kind or "preference",
            "status": m.status or "active",
            "valid_until": m.valid_until,
            "updated_at": m.updated_at,
        }
        for m in rows
    ]


@router.post("/workspaces/{workspace_id}/memories/personal", status_code=201)
def add_user_memory(
    workspace_id: str,
    body: SimpleMemoryRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_member_ctx(db, user, workspace_id)
    text_val = clean_text(body.text, "Personal memory", min_len=2, max_len=MEMORY_TEXT_MAX)
    blocked, reason = detect_sensitive_memory_content(text_val)
    if blocked:
        raise HTTPException(
            status_code=400,
            detail={"code": "SENSITIVE_CONTENT_BLOCKED", "message": f"Blocked: {reason}."},
        )
    now_iso = utc_now_iso()
    mem = UserMemory(
        workspace_id=workspace_id,
        user_id=user.id,
        text=text_val,
        kind=body.kind if body.kind in MEMORY_GOVERNANCE_KINDS else "preference",
        status="active",
        valid_from=now_iso,
        valid_until=normalize_iso_date_input(body.valid_until),
        review_after=compute_default_review_after(body.kind, now_iso),
        updated_at=now_iso,
    )
    db.add(mem)
    db.commit()
    return {"id": mem.id, "text": mem.text, "kind": mem.kind, "status": mem.status, "updated_at": mem.updated_at}


@router.delete("/memories/personal/{memory_id}")
def remove_user_memory(
    memory_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    mem = db.get(UserMemory, memory_id)
    if not mem or mem.user_id != user.id:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Memory not found"})
    db.delete(mem)
    db.commit()
    return {"ok": True}


# --- Agent Docs & Memories (table parity for Fase 5 agent studio) ---

@router.get("/workspaces/{workspace_id}/agents/{agent_id}/docs")
def list_agent_docs(
    workspace_id: str,
    agent_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(AgentDoc).where(AgentDoc.workspace_id == workspace_id, AgentDoc.agent_id == agent_id)
    ).all()
    return [
        {
            "id": d.id,
            "agent_id": d.agent_id,
            "title": d.title,
            "summary": d.summary,
            "visibility": d.visibility,
            "chunk_count": d.chunk_count,
        }
        for d in rows
    ]


@router.post("/workspaces/{workspace_id}/agents/{agent_id}/docs", status_code=201)
def add_agent_doc(
    workspace_id: str,
    agent_id: str,
    body: DocCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    title = clean_text(body.title, "Title", min_len=1, max_len=KNOWLEDGE_LIMITS["title"])
    content = clean_text(body.content, "Content", min_len=1, max_len=KNOWLEDGE_LIMITS["body"])
    chunks = chunk_text(content)
    doc = AgentDoc(
        workspace_id=workspace_id,
        agent_id=agent_id,
        title=title,
        summary=summarize_text(content),
        visibility=body.visibility if body.visibility in {"internal", "external"} else "internal",
        access_scope=clamp_access_scope(body.access_scope, "team"),
        char_count=len(content),
        chunk_count=len(chunks),
    )
    db.add(doc)
    db.flush()
    for ch in chunks:
        db.add(
            AgentChunk(
                workspace_id=workspace_id,
                agent_id=agent_id,
                doc_id=doc.id,
                title=title,
                text=ch,
                visibility=doc.visibility,
            )
        )
    db.commit()
    return {"id": doc.id, "agent_id": agent_id, "title": title, "chunk_count": len(chunks)}


@router.get("/workspaces/{workspace_id}/agents/{agent_id}/memories")
def list_agent_memories(
    workspace_id: str,
    agent_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(AgentMemory).where(AgentMemory.workspace_id == workspace_id, AgentMemory.agent_id == agent_id)
    ).all()
    return [
        {
            "id": m.id,
            "agent_id": m.agent_id,
            "text": m.text,
            "kind": m.kind,
            "status": m.status,
            "confidence": m.confidence,
            "updated_at": m.updated_at,
        }
        for m in rows
    ]


@router.post("/workspaces/{workspace_id}/agents/{agent_id}/memories/{memory_id}/review")
def review_agent_memory(
    workspace_id: str,
    agent_id: str,
    memory_id: str,
    body: AgentMemoryReviewRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    mem = db.get(AgentMemory, memory_id)
    if not mem or mem.workspace_id != workspace_id or mem.agent_id != agent_id:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Agent memory not found"})
    now_iso = utc_now_iso()
    if body.action in {"approve", "recheck"}:
        mem.status = "active"
        mem.reviewed_at = now_iso
        mem.review_after = compute_default_review_after(mem.kind, now_iso)
    elif body.action == "retract":
        mem.status = "retracted"
        mem.retracted_reason = (body.reason or "Retracted").strip()[:300]
        mem.retracted_by = user.id
    else:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid review action"})
    mem.updated_at = now_iso
    db.commit()
    return {"id": mem.id, "status": mem.status, "reviewed_at": mem.reviewed_at}
