"""SQLAlchemy 2.0 models for Fase 1 (19 explicit tables + 3 auth tables = 22 models).

Matches source Convex schemas verbatim:
- convex/schema.ts (users + authTables)
- convex/schema/workspaces.ts (workspaces, workspaceMembers, workspaceInvites)
- convex/schema/settings.ts (userSettings, workspaceSettings)
- convex/schema/rules.ts (companyRules)
- convex/schema/knowledge.ts (knowledgeDocs, knowledgeChunks, agentDocs, agentChunks,
  agentMemories, userMemories, knowledgeSettings, companyMemories)
- convex/schema/sops.ts (sops)
- convex/schema/governance.ts (decisionLineage, competencyChecks)
- convex/schema/notifications.ts (notifications)
"""
from datetime import datetime, timezone

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, JSONField, Vector1536, new_id


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def utc_now_ms() -> int:
    return int(datetime.now(timezone.utc).timestamp() * 1000)


# ---------------------------------------------------------------------------
# 1. Users + Auth Tables (convex/schema.ts + @convex-dev/auth)
# ---------------------------------------------------------------------------

class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    image: Mapped[str | None] = mapped_column(String(500), nullable=True)
    email: Mapped[str | None] = mapped_column(String(160), nullable=True, index=True)
    email_verification_time: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    phone_verification_time: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    is_anonymous: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    token_identifier: Mapped[str | None] = mapped_column(String(200), nullable=True, unique=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class AuthAccount(Base):
    __tablename__ = "auth_accounts"
    __table_args__ = (
        UniqueConstraint("provider", "provider_account_id", name="uq_auth_provider_account"),
        Index("ix_auth_accounts_user_provider", "user_id", "provider"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    provider: Mapped[str] = mapped_column(String(40), nullable=False, default="password")
    provider_account_id: Mapped[str] = mapped_column(String(200), nullable=False)
    secret_hash: Mapped[str | None] = mapped_column(String(300), nullable=True)
    email_verified: Mapped[str | None] = mapped_column(String(40), nullable=True)


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    expires_at: Mapped[int] = mapped_column(BigInteger, nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class AuthVerificationCode(Base):
    __tablename__ = "auth_verification_codes"
    __table_args__ = (Index("ix_auth_verification_email", "email"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    email: Mapped[str] = mapped_column(String(160), nullable=False)
    code_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    expires_at: Mapped[int] = mapped_column(BigInteger, nullable=False)
    used_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)


# ---------------------------------------------------------------------------
# 2. Workspaces, Members & Invites (convex/schema/workspaces.ts)
# ---------------------------------------------------------------------------

class Workspace(Base):
    __tablename__ = "workspaces"
    __table_args__ = (
        CheckConstraint(
            "customer_type IS NULL OR customer_type IN ('b2c','b2b','both')",
            name="ck_workspaces_customer_type",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    industry: Mapped[str | None] = mapped_column(String(120), nullable=True)
    customer_type: Mapped[str | None] = mapped_column(String(16), nullable=True)
    enabled_modules: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    tab_labels: Mapped[dict[str, str] | None] = mapped_column(JSONField, nullable=True)
    suspended_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    suspended_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    data_retained_until: Mapped[str | None] = mapped_column(String(40), nullable=True)
    retention_extended_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    deleted_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    deleted_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class WorkspaceMember(Base):
    __tablename__ = "workspace_members"
    __table_args__ = (
        UniqueConstraint("workspace_id", "user_id", name="uq_workspace_member"),
        CheckConstraint(
            "role IN ('owner','admin','member','viewer')",
            name="ck_workspace_members_role",
        ),
        Index("ix_workspace_members_user", "user_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    phone_number: Mapped[str | None] = mapped_column(String(32), nullable=True)
    last_seen_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)


class WorkspaceInvite(Base):
    __tablename__ = "workspace_invites"
    __table_args__ = (
        CheckConstraint("role IN ('admin','member','viewer')", name="ck_workspace_invites_role"),
        Index("ix_workspace_invites_workspace", "workspace_id"),
        Index("ix_workspace_invites_email", "email"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    token: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    created_by: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    expires_at: Mapped[str] = mapped_column(String(40), nullable=False)


# ---------------------------------------------------------------------------
# 3. Settings (convex/schema/settings.ts)
# ---------------------------------------------------------------------------

class UserSetting(Base):
    __tablename__ = "user_settings"
    __table_args__ = (
        CheckConstraint("density IN ('comfortable','compact')", name="ck_user_settings_density"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    display_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    timezone: Mapped[str | None] = mapped_column(String(64), nullable=True, default="Asia/Jakarta")
    language: Mapped[str] = mapped_column(String(16), nullable=False, default="id")
    density: Mapped[str] = mapped_column(String(16), nullable=False, default="comfortable")
    avatar_color: Mapped[str] = mapped_column(String(32), nullable=False, default="indigo")
    notifications: Mapped[dict] = mapped_column(
        JSONField,
        nullable=False,
        default=lambda: {
            "productUpdates": True,
            "usageAlerts": True,
            "memberActivity": True,
            "weeklyDigest": False,
        },
    )
    adapt_to_personal_style: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=True)
    pending_email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    pending_email_code_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    pending_email_expires_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)


class WorkspaceSetting(Base):
    __tablename__ = "workspace_settings"
    __table_args__ = (
        CheckConstraint("default_model IN ('lite','pro')", name="ck_workspace_settings_model"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, unique=True)
    default_model: Mapped[str] = mapped_column(String(16), nullable=False, default="lite")
    default_max_runs_per_day: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    default_max_steps_per_run: Mapped[int] = mapped_column(Integer, nullable=False, default=8)
    billing_company_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    billing_email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    billing_tax_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    billing_address: Mapped[str | None] = mapped_column(String(400), nullable=True)
    business_whatsapp: Mapped[str | None] = mapped_column(String(32), nullable=True)
    enabled_modules: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    enabled_tabs: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    dismissed_area_guides: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)


# ---------------------------------------------------------------------------
# 4. Company Rules (convex/schema/rules.ts)
# ---------------------------------------------------------------------------

class CompanyRule(Base):
    __tablename__ = "company_rules"
    __table_args__ = (Index("ix_company_rules_workspace", "workspace_id"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(100), nullable=False)
    text: Mapped[str] = mapped_column(String(1000), nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


# ---------------------------------------------------------------------------
# 5. Knowledge Vault, RAG & Memory Lifecycle (convex/schema/knowledge.ts)
# ---------------------------------------------------------------------------

class KnowledgeDoc(Base):
    __tablename__ = "knowledge_docs"
    __table_args__ = (
        CheckConstraint(
            "visibility IS NULL OR visibility IN ('internal','external')",
            name="ck_knowledge_docs_visibility",
        ),
        CheckConstraint(
            "access_scope IS NULL OR access_scope IN ('private','restricted','team','org')",
            name="ck_knowledge_docs_scope",
        ),
        CheckConstraint(
            "source_kind IS NULL OR source_kind IN ('manual','foundation','strategy_report','strategy_session')",
            name="ck_knowledge_docs_source_kind",
        ),
        Index("ix_knowledge_docs_workspace", "workspace_id"),
        Index("ix_knowledge_docs_ws_foundation", "workspace_id", "foundation_stage_id"),
        Index("ix_knowledge_docs_ws_strategy", "workspace_id", "strategy_section_key"),
        Index("ix_knowledge_docs_ws_session", "workspace_id", "strategy_session_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    storage_key: Mapped[str | None] = mapped_column(String(240), nullable=True)
    file_name: Mapped[str | None] = mapped_column(String(240), nullable=True)
    mime_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    file_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    summary: Mapped[str | None] = mapped_column(String(400), nullable=True)
    visibility: Mapped[str | None] = mapped_column(String(16), nullable=True, default="internal")
    access_scope: Mapped[str | None] = mapped_column(String(16), nullable=True, default="org")
    department: Mapped[str | None] = mapped_column(String(100), nullable=True)
    source_room_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    char_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    chunk_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    content: Mapped[str | None] = mapped_column(Text, nullable=True)
    icon: Mapped[str | None] = mapped_column(String(40), nullable=True)
    is_favorite: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    updated_at: Mapped[str | None] = mapped_column(String(40), nullable=True, default=utc_now_iso)
    source_kind: Mapped[str | None] = mapped_column(String(32), nullable=True, default="manual")
    foundation_stage_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    foundation_room_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    foundation_canvas_item_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    strategy_section_key: Mapped[str | None] = mapped_column(String(80), nullable=True)
    strategy_session_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    promoted_module: Mapped[str | None] = mapped_column(String(64), nullable=True)


class KnowledgeChunk(Base):
    __tablename__ = "knowledge_chunks"
    __table_args__ = (
        Index("ix_knowledge_chunks_doc", "doc_id"),
        Index("ix_knowledge_chunks_workspace", "workspace_id"),
        Index("ix_knowledge_chunks_vector_key", "workspace_id", "vector_key"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    doc_id: Mapped[str] = mapped_column(ForeignKey("knowledge_docs.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    visibility: Mapped[str | None] = mapped_column(String(16), nullable=True, default="internal")
    access_scope: Mapped[str | None] = mapped_column(String(16), nullable=True, default="org")
    vector_key: Mapped[str | None] = mapped_column(String(120), nullable=True)
    embedding: Mapped[list[float] | None] = mapped_column(Vector1536, nullable=True)


class AgentDoc(Base):
    __tablename__ = "agent_docs"
    __table_args__ = (
        Index("ix_agent_docs_agent", "agent_id"),
        Index("ix_agent_docs_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    agent_id: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    storage_key: Mapped[str | None] = mapped_column(String(240), nullable=True)
    file_name: Mapped[str | None] = mapped_column(String(240), nullable=True)
    mime_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    file_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    summary: Mapped[str | None] = mapped_column(String(400), nullable=True)
    visibility: Mapped[str | None] = mapped_column(String(16), nullable=True, default="internal")
    access_scope: Mapped[str | None] = mapped_column(String(16), nullable=True, default="team")
    department: Mapped[str | None] = mapped_column(String(100), nullable=True)
    source_room_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    char_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    chunk_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class AgentChunk(Base):
    __tablename__ = "agent_chunks"
    __table_args__ = (
        Index("ix_agent_chunks_doc", "doc_id"),
        Index("ix_agent_chunks_agent", "agent_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    agent_id: Mapped[str] = mapped_column(String(64), nullable=False)
    doc_id: Mapped[str] = mapped_column(ForeignKey("agent_docs.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    visibility: Mapped[str | None] = mapped_column(String(16), nullable=True, default="internal")


class AgentMemory(Base):
    __tablename__ = "agent_memories"
    __table_args__ = (
        Index("ix_agent_memories_agent", "agent_id"),
        Index("ix_agent_memories_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    agent_id: Mapped[str] = mapped_column(String(64), nullable=False)
    text: Mapped[str] = mapped_column(String(500), nullable=False)
    kind: Mapped[str | None] = mapped_column(String(32), nullable=True, default="client_fact")
    status: Mapped[str | None] = mapped_column(String(20), nullable=True, default="active")
    rationale: Mapped[str | None] = mapped_column(String(600), nullable=True)
    alternatives: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    valid_from: Mapped[str | None] = mapped_column(String(40), nullable=True)
    valid_until: Mapped[str | None] = mapped_column(String(40), nullable=True)
    review_after: Mapped[str | None] = mapped_column(String(40), nullable=True)
    superseded_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    superseded_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    source_room_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    source_quote: Mapped[str | None] = mapped_column(String(400), nullable=True)
    retracted_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    retracted_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    access_scope: Mapped[str | None] = mapped_column(String(16), nullable=True, default="team")
    updated_at: Mapped[str | None] = mapped_column(String(40), nullable=True, default=utc_now_iso)


class UserMemory(Base):
    __tablename__ = "user_memories"
    __table_args__ = (Index("ix_user_memories_ws_user", "workspace_id", "user_id"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    text: Mapped[str] = mapped_column(String(500), nullable=False)
    kind: Mapped[str | None] = mapped_column(String(32), nullable=True, default="preference")
    status: Mapped[str | None] = mapped_column(String(20), nullable=True, default="active")
    valid_from: Mapped[str | None] = mapped_column(String(40), nullable=True)
    valid_until: Mapped[str | None] = mapped_column(String(40), nullable=True)
    review_after: Mapped[str | None] = mapped_column(String(40), nullable=True)
    superseded_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    superseded_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    updated_at: Mapped[str | None] = mapped_column(String(40), nullable=True, default=utc_now_iso)


class KnowledgeSetting(Base):
    __tablename__ = "knowledge_settings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, unique=True)
    rag_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    top_k: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    memory_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    max_memories: Mapped[int] = mapped_column(Integer, nullable=False, default=50)
    review_days_decision: Mapped[int | None] = mapped_column(Integer, nullable=True, default=180)
    review_days_fact: Mapped[int | None] = mapped_column(Integer, nullable=True, default=90)
    review_days_preference: Mapped[int | None] = mapped_column(Integer, nullable=True, default=60)
    auto_activate_confidence: Mapped[float | None] = mapped_column(Float, nullable=True, default=0.85)


class CompanyMemory(Base):
    __tablename__ = "company_memories"
    __table_args__ = (
        CheckConstraint(
            "status IS NULL OR status IN ('proposed','active','superseded','retracted','expired')",
            name="ck_company_memories_status",
        ),
        CheckConstraint(
            "access_scope IS NULL OR access_scope IN ('private','restricted','team','org')",
            name="ck_company_memories_scope",
        ),
        Index("ix_company_memories_workspace", "workspace_id"),
        Index("ix_company_memories_ws_status", "workspace_id", "status"),
        Index("ix_company_memories_ws_session", "workspace_id", "source_session_key"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    text: Mapped[str] = mapped_column(String(500), nullable=False)
    kind: Mapped[str | None] = mapped_column(String(32), nullable=True, default="client_fact")
    status: Mapped[str | None] = mapped_column(String(20), nullable=True, default="active")
    rationale: Mapped[str | None] = mapped_column(String(600), nullable=True)
    alternatives: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    valid_from: Mapped[str | None] = mapped_column(String(40), nullable=True)
    valid_until: Mapped[str | None] = mapped_column(String(40), nullable=True)
    review_after: Mapped[str | None] = mapped_column(String(40), nullable=True)
    source_room_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    source_room_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    source_session_key: Mapped[str | None] = mapped_column(String(120), nullable=True)
    source_quote: Mapped[str | None] = mapped_column(String(400), nullable=True)
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    access_scope: Mapped[str | None] = mapped_column(String(16), nullable=True, default="org")
    department: Mapped[str | None] = mapped_column(String(100), nullable=True)
    decided_by_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    superseded_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    superseded_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    retracted_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    retracted_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    approved_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str | None] = mapped_column(String(40), nullable=True, default=utc_now_iso)
    embedding: Mapped[list[float] | None] = mapped_column(Vector1536, nullable=True)


# ---------------------------------------------------------------------------
# 6. SOPs (convex/schema/sops.ts)
# ---------------------------------------------------------------------------

class Sop(Base):
    __tablename__ = "sops"
    __table_args__ = (
        CheckConstraint("status IN ('draft','active')", name="ck_sops_status"),
        CheckConstraint(
            "visibility IS NULL OR visibility IN ('internal','external')",
            name="ck_sops_visibility",
        ),
        Index("ix_sops_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    department: Mapped[str | None] = mapped_column(String(100), nullable=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="draft")
    visibility: Mapped[str | None] = mapped_column(String(16), nullable=True, default="internal")
    body: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


# ---------------------------------------------------------------------------
# 7. Governance (convex/schema/governance.ts)
# ---------------------------------------------------------------------------

class DecisionLineage(Base):
    __tablename__ = "decision_lineage"
    __table_args__ = (
        CheckConstraint(
            "outcome IN ('allowed','blocked','needs_approval','error')",
            name="ck_decision_lineage_outcome",
        ),
        Index("ix_decision_lineage_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    actor_name: Mapped[str] = mapped_column(String(120), nullable=False)
    agent_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    agent_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    room_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    action: Mapped[str] = mapped_column(String(60), nullable=False)
    summary: Mapped[str] = mapped_column(String(240), nullable=False)
    outcome: Mapped[str] = mapped_column(String(24), nullable=False)
    result_note: Mapped[str | None] = mapped_column(String(240), nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CompetencyCheck(Base):
    __tablename__ = "competency_checks"
    __table_args__ = (
        CheckConstraint(
            "last_status IS NULL OR last_status IN ('pass','fail','running')",
            name="ck_competency_checks_status",
        ),
        Index("ix_competency_checks_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    agent_id: Mapped[str] = mapped_column(String(64), nullable=False, default="default")
    question: Mapped[str] = mapped_column(String(400), nullable=False)
    expected_keywords: Mapped[list[str]] = mapped_column(JSONField, nullable=False, default=list)
    should_abstain: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_status: Mapped[str | None] = mapped_column(String(16), nullable=True)
    last_answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    last_checked_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)


# ---------------------------------------------------------------------------
# 8. Notifications (convex/schema/notifications.ts)
# ---------------------------------------------------------------------------

class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('human_handoff','trigger_approval','trigger_completed','memory_review','social_post_reminder','social_post_failed')",
            name="ck_notifications_kind",
        ),
        Index("ix_notifications_ws_user_created", "workspace_id", "user_id", "created_at"),
        Index("ix_notifications_ws_conversation", "workspace_id", "conversation_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    summary: Mapped[str] = mapped_column(String(320), nullable=False)
    route: Mapped[str] = mapped_column(String(260), nullable=False)
    agent_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    conversation_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    trigger_run_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    read_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    created_at: Mapped[int] = mapped_column(BigInteger, default=utc_now_ms, nullable=False)
