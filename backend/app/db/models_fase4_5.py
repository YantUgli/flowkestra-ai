"""Fase 4 (Agents, Rooms, Threads, Messages, Test Chat, Channels) & Fase 5 (SaaS Super Admin, Vault, Billing, Builder Gaps) models."""
from datetime import datetime, timezone

from sqlalchemy import Boolean, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, JSONField, new_id


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------------------------------------------------------------------------
# Fase 4: AI Agents, Rooms, Threads, Messages, Test Chat, Channels
# ---------------------------------------------------------------------------

class Agent(Base):
    __tablename__ = "agents"
    __table_args__ = (Index("ix_agents_workspace", "workspace_id"),)

    id: Mapped[str] = mapped_column(String(96), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(120), nullable=False, default="AI Specialist")
    role_title: Mapped[str] = mapped_column(String(120), nullable=False, default="AI Specialist")
    system_role: Mapped[str | None] = mapped_column(String(40), nullable=True)
    scope: Mapped[str] = mapped_column(String(32), nullable=False, default="workspace")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    instructions: Mapped[str] = mapped_column(Text, nullable=False, default="")
    personality: Mapped[str] = mapped_column(String(240), nullable=False, default="calm, concise, structured")
    color: Mapped[str] = mapped_column(String(32), nullable=False, default="teal")
    is_gia: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    model: Mapped[str] = mapped_column(String(64), nullable=False, default="lite")
    max_runs_per_day: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    max_steps_per_run: Mapped[int] = mapped_column(Integer, nullable=False, default=8)
    tags_json: Mapped[list] = mapped_column(JSONField, nullable=False, default=list)
    starter_prompts_json: Mapped[list] = mapped_column(JSONField, nullable=False, default=list)
    duties_json: Mapped[list] = mapped_column(JSONField, nullable=False, default=list)
    can_do_alone_json: Mapped[list] = mapped_column(JSONField, nullable=False, default=list)
    escalate_when_json: Mapped[list] = mapped_column(JSONField, nullable=False, default=list)
    skills_json: Mapped[list] = mapped_column(JSONField, nullable=False, default=list)
    integrations_json: Mapped[list] = mapped_column(JSONField, nullable=False, default=list)
    guardrails_json: Mapped[list] = mapped_column(JSONField, nullable=False, default=list)
    traits_json: Mapped[dict] = mapped_column(JSONField, nullable=False, default=dict)
    config_json: Mapped[dict] = mapped_column(JSONField, nullable=False, default=dict)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class Room(Base):
    __tablename__ = "rooms"
    __table_args__ = (Index("ix_rooms_workspace", "workspace_id"),)

    id: Mapped[str] = mapped_column(String(120), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="active")
    owner_type: Mapped[str] = mapped_column(String(32), nullable=False, default="internal")
    room_kind: Mapped[str] = mapped_column(String(32), nullable=False, default="project")
    area_key: Mapped[str | None] = mapped_column(String(64), nullable=True)
    department: Mapped[str | None] = mapped_column(String(64), nullable=True)
    client_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    details_json: Mapped[dict] = mapped_column(JSONField, nullable=False, default=dict)
    participant_agent_ids_json: Mapped[list] = mapped_column(JSONField, nullable=False, default=list)
    participant_user_ids_json: Mapped[list] = mapped_column(JSONField, nullable=False, default=list)
    last_message_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class RoomThread(Base):
    __tablename__ = "room_threads"
    __table_args__ = (Index("ix_room_threads_room", "room_id"),)

    id: Mapped[str] = mapped_column(String(120), primary_key=True, default=new_id)
    room_id: Mapped[str] = mapped_column(String(120), nullable=False)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False, default="Main Thread")
    area_key: Mapped[str] = mapped_column(String(64), nullable=False, default="general")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="active")
    pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    follow_across_pages: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class RoomMessage(Base):
    __tablename__ = "room_messages"
    __table_args__ = (Index("ix_room_messages_room_thread", "room_id", "thread_id"),)

    id: Mapped[str] = mapped_column(String(120), primary_key=True, default=new_id)
    room_id: Mapped[str] = mapped_column(String(120), nullable=False)
    thread_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    sender_type: Mapped[str] = mapped_column(String(16), nullable=False, default="user")
    sender_name: Mapped[str] = mapped_column(String(120), nullable=False, default="You")
    sender_color: Mapped[str | None] = mapped_column(String(32), nullable=True)
    sender_user_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    agent_id: Mapped[str | None] = mapped_column(String(96), nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="done")
    model_used: Mapped[str | None] = mapped_column(String(80), nullable=True)
    tokens_used: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class TestChatSession(Base):
    __tablename__ = "test_chat_sessions"
    __table_args__ = (Index("ix_test_chat_sessions_agent", "agent_id"),)

    id: Mapped[str] = mapped_column(String(120), primary_key=True, default=new_id)
    agent_id: Mapped[str] = mapped_column(String(96), nullable=False)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False, default="Test chat")
    message_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_message_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class TestChatMessage(Base):
    __tablename__ = "test_chat_messages"
    __table_args__ = (Index("ix_test_chat_messages_session", "session_id"),)

    id: Mapped[str] = mapped_column(String(120), primary_key=True, default=new_id)
    session_id: Mapped[str] = mapped_column(ForeignKey("test_chat_sessions.id", ondelete="CASCADE"), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False, default="user")
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="done")
    model_used: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class WorkspaceChannel(Base):
    __tablename__ = "workspace_channels"
    __table_args__ = (Index("ix_workspace_channels_workspace", "workspace_id"),)

    id: Mapped[str] = mapped_column(String(120), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    scope: Mapped[str] = mapped_column(String(32), nullable=False, default="workspace")
    label: Mapped[str] = mapped_column(String(120), nullable=False, default="WhatsApp Line")
    phone_number: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="disconnected")
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    channel_role: Mapped[str] = mapped_column(String(32), nullable=False, default="sales")
    routing_mode: Mapped[str] = mapped_column(String(32), nullable=False, default="team")
    assigned_agent_id: Mapped[str | None] = mapped_column(String(96), nullable=True)
    department: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


# ---------------------------------------------------------------------------
# Fase 5: Platform Super Admin, Encrypted Secret Vault, Billing, Builder Gaps
# ---------------------------------------------------------------------------

class SaasAdminUser(Base):
    __tablename__ = "saas_admin_users"
    __table_args__ = (UniqueConstraint("email", name="uq_saas_admin_email"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), nullable=False)
    email: Mapped[str] = mapped_column(String(200), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False, default="super_admin")
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class SaasPlatformSettings(Base):
    __tablename__ = "saas_platform_settings"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default="default")
    settings_json: Mapped[dict] = mapped_column(JSONField, nullable=False, default=dict)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class SaasPlatformSecret(Base):
    __tablename__ = "saas_platform_secrets"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    encrypted_value: Mapped[str] = mapped_column(Text, nullable=False)
    masked_hint: Mapped[str] = mapped_column(String(32), nullable=False)
    updated_by_email: Mapped[str | None] = mapped_column(String(200), nullable=True)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class SaasPlan(Base):
    __tablename__ = "saas_plans"
    __table_args__ = (UniqueConstraint("slug", name="uq_saas_plan_slug"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    slug: Mapped[str] = mapped_column(String(64), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    tagline: Mapped[str] = mapped_column(String(240), nullable=False, default="")
    monthly_cents: Mapped[int | None] = mapped_column(Integer, nullable=True, default=0)
    yearly_monthly_cents: Mapped[int | None] = mapped_column(Integer, nullable=True, default=0)
    trial_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    included_credits: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    limits_json: Mapped[dict] = mapped_column(JSONField, nullable=False, default=dict)
    features_json: Mapped[list] = mapped_column(JSONField, nullable=False, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_public: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    highlight: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class SaasCreditPack(Base):
    __tablename__ = "saas_credit_packs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    credits: Mapped[int] = mapped_column(Integer, nullable=False, default=2500)
    price_cents: Mapped[int] = mapped_column(Integer, nullable=False, default=1900)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_public: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class SaasOrder(Base):
    __tablename__ = "saas_orders"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(String(64), nullable=False)
    workspace_name: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    owner_name: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    owner_email: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    kind: Mapped[str] = mapped_column(String(32), nullable=False, default="plan")
    plan_slug: Mapped[str | None] = mapped_column(String(64), nullable=True)
    interval: Mapped[str | None] = mapped_column(String(16), nullable=True)
    credits_amount: Mapped[int | None] = mapped_column(Integer, nullable=True)
    amount_cents: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending_review")
    invoice_number: Mapped[str | None] = mapped_column(String(64), nullable=True)
    reference_code: Mapped[str | None] = mapped_column(String(80), nullable=True)
    proof_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    proof_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    reviewed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)


class SaasAuditLog(Base):
    __tablename__ = "saas_audit_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    admin_email: Mapped[str] = mapped_column(String(200), nullable=False, default="system")
    summary: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    target_id: Mapped[str] = mapped_column(String(120), nullable=False, default="platform")
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class SaasBusinessMeta(Base):
    __tablename__ = "saas_business_meta"

    workspace_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    plan_slug: Mapped[str] = mapped_column(String(64), nullable=False, default="pro")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="active")
    credit_balance: Mapped[int] = mapped_column(Integer, nullable=False, default=10000)
    lifetime_spent: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    monthly_allowance: Mapped[int] = mapped_column(Integer, nullable=False, default=10000)
    days_remaining: Mapped[int | None] = mapped_column(Integer, nullable=True, default=30)
    ends_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    retention_until: Mapped[str | None] = mapped_column(String(40), nullable=True)
    owner_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    owner_email: Mapped[str | None] = mapped_column(String(200), nullable=True)
    owner_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class BuilderGapTicket(Base):
    __tablename__ = "builder_gap_tickets"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    module: Mapped[str] = mapped_column(String(64), nullable=False, default="general")
    severity: Mapped[str] = mapped_column(String(24), nullable=False, default="medium")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="open")
    screen_path: Mapped[str | None] = mapped_column(String(240), nullable=True)
    user_goal: Mapped[str] = mapped_column(Text, nullable=False, default="")
    what_agent_tried: Mapped[str] = mapped_column(Text, nullable=False, default="")
    missing_capability: Mapped[str] = mapped_column(Text, nullable=False, default="")
    suggested_fix: Mapped[str | None] = mapped_column(Text, nullable=True)
    dev_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    reported_by_agent_name: Mapped[str] = mapped_column(String(120), nullable=False, default="Super Admin")
    is_standing: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
