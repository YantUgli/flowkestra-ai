"""SQLAlchemy 2.0 models for Fase 3 (22 explicit tables).

Matches source Convex schemas verbatim:
- convex/schema/crm.ts (20 tables: core CRM, intake, catalog, bookings, chatbots, tickets)
- convex/schema/support.ts (2 tables: supportFeedbackDocs, supportFeedbackArchives)

Foreign keys to tables introduced in Fase 4/5 (e.g. whatsappChannels, agents, crmBroadcasts)
are stored as nullable String(64) columns to keep SQLite PRAGMA foreign_keys=ON clean.
"""
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, JSONField, new_id
from app.db.models import utc_now_iso


# ---------------------------------------------------------------------------
# 1. CRM Core (9 tables)
# ---------------------------------------------------------------------------

class CrmPipeline(Base):
    __tablename__ = "crm_pipelines"
    __table_args__ = (
        Index("ix_crm_pipelines_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    stages: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmCompany(Base):
    __tablename__ = "crm_companies"
    __table_args__ = (
        Index("ix_crm_companies_workspace", "workspace_id"),
        Index("ix_crm_companies_ws_normalized", "workspace_id", "normalized_name"),
        Index("ix_crm_companies_ws_domain", "workspace_id", "domain"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(160), nullable=False)
    domain: Mapped[str | None] = mapped_column(String(160), nullable=True)
    industry: Mapped[str | None] = mapped_column(String(120), nullable=True)
    size: Mapped[str | None] = mapped_column(String(60), nullable=True)
    website: Mapped[str | None] = mapped_column(String(300), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    address: Mapped[str | None] = mapped_column(String(400), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    tags: Mapped[list[str]] = mapped_column(JSONField, nullable=False, default=list)
    assigned_to: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmContact(Base):
    __tablename__ = "crm_contacts"
    __table_args__ = (
        CheckConstraint(
            "source IN ('whatsapp','manual','import','form','chatbot')",
            name="ck_crm_contacts_source",
        ),
        Index("ix_crm_contacts_workspace", "workspace_id"),
        Index("ix_crm_contacts_ws_phone", "workspace_id", "phone"),
        Index("ix_crm_contacts_ws_company", "workspace_id", "company_id"),
        Index("ix_crm_contacts_pipeline_stage", "pipeline_id", "stage_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    company: Mapped[str | None] = mapped_column(String(120), nullable=True)
    company_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_companies.id", ondelete="SET NULL"), nullable=True
    )
    pipeline_id: Mapped[str] = mapped_column(
        ForeignKey("crm_pipelines.id", ondelete="CASCADE"), nullable=False
    )
    stage_id: Mapped[str] = mapped_column(String(80), nullable=False)
    deal_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    currency: Mapped[str | None] = mapped_column(String(12), nullable=True, default="IDR")
    tags: Mapped[list[str]] = mapped_column(JSONField, nullable=False, default=list)
    custom_fields: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    assigned_to: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    assigned_operator_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    assigned_operator_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    source: Mapped[str] = mapped_column(String(24), nullable=False, default="manual")
    source_form_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    source_form_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    source_rotator_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    source_rotator_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    last_broadcast_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    last_broadcast_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    utm_source: Mapped[str | None] = mapped_column(String(120), nullable=True)
    utm_medium: Mapped[str | None] = mapped_column(String(120), nullable=True)
    utm_campaign: Mapped[str | None] = mapped_column(String(120), nullable=True)
    won_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    attributed_to_brain_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    opted_out: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    opted_out_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    opt_out_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    consent_audit: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    last_contacted_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmConversation(Base):
    __tablename__ = "crm_conversations"
    __table_args__ = (
        CheckConstraint("mode IN ('ai','manual')", name="ck_crm_conv_mode"),
        CheckConstraint("status IN ('open','needs_human','closed')", name="ck_crm_conv_status"),
        CheckConstraint(
            "inbox_visibility IS NULL OR inbox_visibility IN ('inbox','campaign_only')",
            name="ck_crm_conv_visibility",
        ),
        CheckConstraint(
            "handoff_outcome IS NULL OR handoff_outcome IN ('claimed','returned_to_ai')",
            name="ck_crm_conv_handoff_outcome",
        ),
        Index("ix_crm_conv_ws_last_msg", "workspace_id", "last_message_at"),
        Index("ix_crm_conv_ws_status", "workspace_id", "status"),
        Index("ix_crm_conv_channel_jid", "channel_id", "external_jid"),
        Index("ix_crm_conv_contact", "contact_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    contact_id: Mapped[str] = mapped_column(ForeignKey("crm_contacts.id", ondelete="CASCADE"), nullable=False)
    channel_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    external_jid: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    mode: Mapped[str] = mapped_column(String(16), nullable=False, default="manual")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="open")
    assigned_to: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    assigned_operator_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    assigned_operator_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    unread_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_message_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    last_message_preview: Mapped[str | None] = mapped_column(String(400), nullable=True)
    last_inbound_at: Mapped[float | None] = mapped_column(Float, nullable=True)
    ctwa_free_until: Mapped[float | None] = mapped_column(Float, nullable=True)
    inbox_visibility: Mapped[str | None] = mapped_column(String(24), nullable=True, default="inbox")
    campaign_capture_reason: Mapped[str | None] = mapped_column(String(240), nullable=True)
    routed_agent_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    escalation_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    handoff_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    handoff_steps_taken: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    handoff_agent_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    handoff_manager_user_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    handoff_requested_at: Mapped[float | None] = mapped_column(Float, nullable=True)
    handoff_resolved_at: Mapped[float | None] = mapped_column(Float, nullable=True)
    handoff_resolved_by: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    handoff_outcome: Mapped[str | None] = mapped_column(String(24), nullable=True)
    labels: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    ai_review: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_review_updated_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    ai_review_scheduled_for: Mapped[float | None] = mapped_column(Float, nullable=True)
    archived: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    muted: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmMessage(Base):
    __tablename__ = "crm_messages"
    __table_args__ = (
        CheckConstraint(
            "direction IN ('inbound','outbound_ai','outbound_human','whisper')",
            name="ck_crm_msg_direction",
        ),
        CheckConstraint(
            "delivery_status IS NULL OR delivery_status IN ('queued','sent','delivered','read','failed')",
            name="ck_crm_msg_delivery_status",
        ),
        CheckConstraint(
            "media_kind IS NULL OR media_kind IN ('image','pdf','document','audio','video')",
            name="ck_crm_msg_media_kind",
        ),
        CheckConstraint(
            "transcript_status IS NULL OR transcript_status IN ('pending','done','failed')",
            name="ck_crm_msg_transcript_status",
        ),
        Index("ix_crm_msg_conversation", "conversation_id"),
        Index("ix_crm_msg_workspace", "workspace_id"),
        Index("ix_crm_msg_external_id", "external_message_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    conversation_id: Mapped[str] = mapped_column(
        ForeignKey("crm_conversations.id", ondelete="CASCADE"), nullable=False
    )
    direction: Mapped[str] = mapped_column(String(24), nullable=False)
    sender_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    sender_agent_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    sender_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    external_message_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    delivery_status: Mapped[str | None] = mapped_column(String(24), nullable=True)
    delivery_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    delivered_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    read_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    starred: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    reactions: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    reply_to_message_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    reply_to_preview: Mapped[str | None] = mapped_column(String(240), nullable=True)
    forwarded_from: Mapped[str | None] = mapped_column(String(160), nullable=True)
    media_storage_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    media_mime_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    media_file_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    media_size_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    media_kind: Mapped[str | None] = mapped_column(String(24), nullable=True)
    transcript_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    transcript_status: Mapped[str | None] = mapped_column(String(24), nullable=True)
    interactive_payload: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    interactive_reply_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmQuickReply(Base):
    __tablename__ = "crm_quick_replies"
    __table_args__ = (
        Index("ix_crm_quick_replies_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    shortcut: Mapped[str] = mapped_column(String(60), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmTask(Base):
    __tablename__ = "crm_tasks"
    __table_args__ = (
        Index("ix_crm_tasks_workspace", "workspace_id"),
        Index("ix_crm_tasks_contact", "contact_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    contact_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_contacts.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    due_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    completed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    assigned_to: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_by: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmSetting(Base):
    __tablename__ = "crm_settings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    escalation_keywords: Mapped[list[str]] = mapped_column(JSONField, nullable=False, default=list)
    campaign_capture_enabled: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    campaign_trigger_keywords: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    auto_create_contacts: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    default_currency: Mapped[str] = mapped_column(String(12), nullable=False, default="IDR")
    device_alert_enabled: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    device_alert_numbers: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    device_alert_wait_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    device_alert_cooldown_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    last_device_alert_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    broadcast_interval_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    broadcast_jitter_enabled: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    broadcast_daily_limit_enabled: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    broadcast_daily_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    broadcast_daily_sent_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    broadcast_sent_day: Mapped[str | None] = mapped_column(String(20), nullable=True)
    restrict_sales_to_assigned: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    sla_reassign_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    meta_pixel_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    ga4_measurement_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    tiktok_pixel_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    webhook_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    whatsapp_receiving_enabled: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=True)
    tag_definitions: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    contact_field_definitions: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmStageSuggestion(Base):
    __tablename__ = "crm_stage_suggestions"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending','approved','dismissed')",
            name="ck_crm_stage_sugg_status",
        ),
        Index("ix_crm_stage_sugg_ws_status", "workspace_id", "status"),
        Index("ix_crm_stage_sugg_contact", "contact_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    contact_id: Mapped[str] = mapped_column(ForeignKey("crm_contacts.id", ondelete="CASCADE"), nullable=False)
    conversation_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_conversations.id", ondelete="SET NULL"), nullable=True
    )
    from_stage_id: Mapped[str] = mapped_column(String(80), nullable=False)
    to_stage_id: Mapped[str] = mapped_column(String(80), nullable=False)
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    resolved_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    resolved_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


# ---------------------------------------------------------------------------
# 2. Lead Capture: WA Rotator & Lead Forms (4 tables)
# ---------------------------------------------------------------------------

class CrmRotatorLink(Base):
    __tablename__ = "crm_rotator_links"
    __table_args__ = (
        CheckConstraint(
            "mode IN ('round_robin','random','sequential')",
            name="ck_crm_rotator_mode",
        ),
        CheckConstraint("status IN ('active','paused')", name="ck_crm_rotator_status"),
        Index("ix_crm_rotator_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    mode: Mapped[str] = mapped_column(String(24), nullable=False, default="round_robin")
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="active")
    company_channel_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    company_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    operators: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    message_template: Mapped[str | None] = mapped_column(Text, nullable=True)
    widget_design: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    tracking: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    next_operator_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    clicks: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmRotatorClick(Base):
    __tablename__ = "crm_rotator_clicks"
    __table_args__ = (
        Index("ix_crm_rotator_clicks_ws_created", "workspace_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    rotator_id: Mapped[str] = mapped_column(
        ForeignKey("crm_rotator_links.id", ondelete="CASCADE"), nullable=False
    )
    operator_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    operator_name: Mapped[str] = mapped_column(String(120), nullable=False)
    operator_phone: Mapped[str] = mapped_column(String(32), nullable=False)
    operator_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    utm_source: Mapped[str | None] = mapped_column(String(120), nullable=True)
    utm_medium: Mapped[str | None] = mapped_column(String(120), nullable=True)
    utm_campaign: Mapped[str | None] = mapped_column(String(120), nullable=True)
    matched_contact_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_contacts.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmLeadForm(Base):
    __tablename__ = "crm_lead_forms"
    __table_args__ = (
        CheckConstraint("status IN ('active','paused')", name="ck_crm_forms_status"),
        CheckConstraint(
            "after_submit_action IN ('message','redirect','whatsapp')",
            name="ck_crm_forms_after_submit",
        ),
        CheckConstraint(
            "assignee_mode IS NULL OR assignee_mode IN ('none','rotator')",
            name="ck_crm_forms_assignee_mode",
        ),
        CheckConstraint(
            "rotation_mode IS NULL OR rotation_mode IN ('round_robin','random')",
            name="ck_crm_forms_rotation_mode",
        ),
        CheckConstraint(
            "embed_mode IS NULL OR embed_mode IN ('form_only','full_page')",
            name="ck_crm_forms_embed_mode",
        ),
        Index("ix_crm_forms_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="active")
    pipeline_id: Mapped[str] = mapped_column(
        ForeignKey("crm_pipelines.id", ondelete="CASCADE"), nullable=False
    )
    stage_id: Mapped[str] = mapped_column(String(80), nullable=False)
    fields: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    design: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    submit_button_text: Mapped[str | None] = mapped_column(String(60), nullable=True)
    after_submit_action: Mapped[str] = mapped_column(String(20), nullable=False, default="message")
    success_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    redirect_url: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    whatsapp_number: Mapped[str | None] = mapped_column(String(32), nullable=True)
    whatsapp_message_template: Mapped[str | None] = mapped_column(Text, nullable=True)
    whatsapp_channel_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    assignee_mode: Mapped[str | None] = mapped_column(String(16), nullable=True, default="none")
    rotation_mode: Mapped[str | None] = mapped_column(String(20), nullable=True, default="round_robin")
    operators: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    next_operator_index: Mapped[int | None] = mapped_column(Integer, nullable=True, default=0)
    notify_agent_whatsapp: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    tracking: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    embed_mode: Mapped[str | None] = mapped_column(String(20), nullable=True, default="full_page")
    embed_auto_resize: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=True)
    tags: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    unbundled_consent: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    hide_watermark: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    submissions_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmFormSession(Base):
    __tablename__ = "crm_form_sessions"
    __table_args__ = (
        CheckConstraint(
            "status IN ('started','abandoned','submitted')",
            name="ck_crm_form_sessions_status",
        ),
        Index("ix_crm_form_sessions_ws_active", "workspace_id", "last_active_at"),
        Index("ix_crm_form_sessions_form_token", "form_id", "session_token"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    form_id: Mapped[str] = mapped_column(ForeignKey("crm_lead_forms.id", ondelete="CASCADE"), nullable=False)
    form_name: Mapped[str] = mapped_column(String(120), nullable=False)
    form_slug: Mapped[str] = mapped_column(String(80), nullable=False)
    session_token: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="started")
    step_reached: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    total_steps: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    lead_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    lead_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    lead_email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    partial_values: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    contact_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_contacts.id", ondelete="SET NULL"), nullable=True
    )
    assigned_to: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    assigned_operator_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    assigned_operator_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    utm_source: Mapped[str | None] = mapped_column(String(120), nullable=True)
    utm_medium: Mapped[str | None] = mapped_column(String(120), nullable=True)
    utm_campaign: Mapped[str | None] = mapped_column(String(120), nullable=True)
    consent_audit: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    started_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    last_active_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    submitted_at: Mapped[str | None] = mapped_column(String(40), nullable=True)


# ---------------------------------------------------------------------------
# 3. Catalog & Booking Calendar (4 tables)
# ---------------------------------------------------------------------------

class CrmCatalogItem(Base):
    __tablename__ = "crm_catalog_items"
    __table_args__ = (
        Index("ix_crm_catalog_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str | None] = mapped_column(String(80), nullable=True)
    price: Mapped[float] = mapped_column(Float, nullable=False, default=0)
    currency: Mapped[str] = mapped_column(String(12), nullable=False, default="IDR")
    deposit_percent: Mapped[float | None] = mapped_column(Float, nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    brochure_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmBookingPage(Base):
    __tablename__ = "crm_booking_pages"
    __table_args__ = (
        CheckConstraint(
            "page_type IS NULL OR page_type IN ('appointment','program')",
            name="ck_crm_booking_pages_type",
        ),
        CheckConstraint(
            "location_type IN ('in_person','google_meet','whatsapp_call')",
            name="ck_crm_booking_pages_loc",
        ),
        CheckConstraint("status IN ('active','paused')", name="ck_crm_booking_pages_status"),
        Index("ix_crm_booking_pages_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    page_type: Mapped[str | None] = mapped_column(String(20), nullable=True, default="appointment")
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    buffer_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    working_days: Mapped[list[int]] = mapped_column(JSONField, nullable=False, default=lambda: [1, 2, 3, 4, 5])
    start_time: Mapped[str] = mapped_column(String(8), nullable=False, default="09:00")
    end_time: Mapped[str] = mapped_column(String(8), nullable=False, default="17:00")
    blocked_dates: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    timezone_offset_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=420)
    location_type: Mapped[str] = mapped_column(String(24), nullable=False, default="whatsapp_call")
    location_label: Mapped[str | None] = mapped_column(String(200), nullable=True)
    sync_google_calendar: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    accent_color: Mapped[str | None] = mapped_column(String(16), nullable=True)
    pipeline_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_pipelines.id", ondelete="SET NULL"), nullable=True
    )
    stage_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    whatsapp_number: Mapped[str | None] = mapped_column(String(32), nullable=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="active")
    hide_watermark: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    bookings_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmCalendarSlot(Base):
    __tablename__ = "crm_calendar_slots"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('open_slot','class_program','blocked')",
            name="ck_crm_slots_kind",
        ),
        CheckConstraint("recurrence IN ('single','weekly')", name="ck_crm_slots_recurrence"),
        CheckConstraint("status IN ('active','paused')", name="ck_crm_slots_status"),
        Index("ix_crm_slots_workspace", "workspace_id"),
        Index("ix_crm_slots_ws_date", "workspace_id", "date"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    kind: Mapped[str] = mapped_column(String(24), nullable=False, default="open_slot")
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    recurrence: Mapped[str] = mapped_column(String(16), nullable=False, default="single")
    date: Mapped[str | None] = mapped_column(String(16), nullable=True)
    end_date: Mapped[str | None] = mapped_column(String(16), nullable=True)
    all_day: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    days_of_week: Mapped[list[int] | None] = mapped_column(JSONField, nullable=True)
    until_date: Mapped[str | None] = mapped_column(String(16), nullable=True)
    start_time: Mapped[str] = mapped_column(String(8), nullable=False, default="09:00")
    end_time: Mapped[str] = mapped_column(String(8), nullable=False, default="10:00")
    capacity: Mapped[int | None] = mapped_column(Integer, nullable=True)
    booking_page_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_booking_pages.id", ondelete="SET NULL"), nullable=True
    )
    catalog_item_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_catalog_items.id", ondelete="SET NULL"), nullable=True
    )
    price: Mapped[float | None] = mapped_column(Float, nullable=True)
    currency: Mapped[str | None] = mapped_column(String(12), nullable=True, default="IDR")
    auto_tag: Mapped[str | None] = mapped_column(String(60), nullable=True)
    move_to_stage_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    host_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    location_label: Mapped[str | None] = mapped_column(String(200), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    color: Mapped[str | None] = mapped_column(String(24), nullable=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="active")
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmBooking(Base):
    __tablename__ = "crm_bookings"
    __table_args__ = (
        CheckConstraint(
            "status IN ('confirmed','completed','cancelled')",
            name="ck_crm_bookings_status",
        ),
        Index("ix_crm_bookings_workspace", "workspace_id"),
        Index("ix_crm_bookings_ws_start", "workspace_id", "start_at"),
        Index("ix_crm_bookings_page_start", "booking_page_id", "start_at"),
        Index("ix_crm_bookings_slot_start", "calendar_slot_id", "start_at"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    booking_page_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_booking_pages.id", ondelete="SET NULL"), nullable=True
    )
    booking_page_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    calendar_slot_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_calendar_slots.id", ondelete="SET NULL"), nullable=True
    )
    contact_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_contacts.id", ondelete="SET NULL"), nullable=True
    )
    assigned_to: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    customer_name: Mapped[str] = mapped_column(String(160), nullable=False)
    customer_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    customer_email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    start_at: Mapped[str] = mapped_column(String(40), nullable=False)
    end_at: Mapped[str] = mapped_column(String(40), nullable=False)
    all_day: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    rescheduled_from: Mapped[str | None] = mapped_column(String(40), nullable=True)
    location_label: Mapped[str | None] = mapped_column(String(200), nullable=True)
    checked_in: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    checked_in_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    deal_amount: Mapped[float | None] = mapped_column(Float, nullable=True)
    currency: Mapped[str | None] = mapped_column(String(12), nullable=True, default="IDR")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="confirmed")
    google_event_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    google_event_link: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


# ---------------------------------------------------------------------------
# 4. Website Chatbot & Support Tickets (3 tables)
# ---------------------------------------------------------------------------

class CrmChatbotWidget(Base):
    __tablename__ = "crm_chatbot_widgets"
    __table_args__ = (
        CheckConstraint("status IN ('active','paused')", name="ck_crm_chatbot_status"),
        Index("ix_crm_chatbot_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    agent_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="active")
    welcome_message: Mapped[str] = mapped_column(Text, nullable=False)
    proactive_greeting: Mapped[str | None] = mapped_column(String(200), nullable=True)
    proactive_delay_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True, default=3)
    starter_prompts: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    lead_capture_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    whatsapp_handoff_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    design: Mapped[dict] = mapped_column(JSONField, nullable=False, default=dict)
    session_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    message_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    lead_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmChatbotSession(Base):
    __tablename__ = "crm_chatbot_sessions"
    __table_args__ = (
        Index("ix_crm_chatbot_sess_bot_last", "chatbot_id", "last_message_at"),
        Index("ix_crm_chatbot_sess_ws_last", "workspace_id", "last_message_at"),
        Index("ix_crm_chatbot_sess_bot_token", "chatbot_id", "session_token"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    chatbot_id: Mapped[str] = mapped_column(
        ForeignKey("crm_chatbot_widgets.id", ondelete="CASCADE"), nullable=False
    )
    session_token: Mapped[str] = mapped_column(String(120), nullable=False)
    visitor_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    visitor_email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    visitor_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    contact_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_contacts.id", ondelete="SET NULL"), nullable=True
    )
    messages: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    visitor_message_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_message_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    utm_source: Mapped[str | None] = mapped_column(String(120), nullable=True)
    utm_medium: Mapped[str | None] = mapped_column(String(120), nullable=True)
    utm_campaign: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CrmTicket(Base):
    __tablename__ = "crm_tickets"
    __table_args__ = (
        CheckConstraint(
            "stage IN ('new','ai_investigating','waiting_customer','escalated_human','resolved')",
            name="ck_crm_tickets_stage",
        ),
        CheckConstraint(
            "priority IN ('urgent','high','medium','low')",
            name="ck_crm_tickets_priority",
        ),
        CheckConstraint(
            "category IN ('billing_refund','delivery','technical','complaint','general')",
            name="ck_crm_tickets_category",
        ),
        CheckConstraint(
            "source IN ('whatsapp','chatbot','manual','ai_copilot')",
            name="ck_crm_tickets_source",
        ),
        Index("ix_crm_tickets_workspace", "workspace_id"),
        Index("ix_crm_tickets_ws_stage", "workspace_id", "stage"),
        Index("ix_crm_tickets_contact", "contact_id"),
        Index("ix_crm_tickets_conversation", "conversation_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    ticket_number: Mapped[str] = mapped_column(String(32), nullable=False)
    contact_id: Mapped[str] = mapped_column(ForeignKey("crm_contacts.id", ondelete="CASCADE"), nullable=False)
    conversation_id: Mapped[str | None] = mapped_column(
        ForeignKey("crm_conversations.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    stage: Mapped[str] = mapped_column(String(24), nullable=False, default="new")
    priority: Mapped[str] = mapped_column(String(16), nullable=False, default="medium")
    category: Mapped[str] = mapped_column(String(24), nullable=False, default="general")
    assigned_to: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    source: Mapped[str] = mapped_column(String(24), nullable=False, default="manual")
    created_by_ai: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    requires_human_review: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    review_reason: Mapped[str | None] = mapped_column(String(400), nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    resolution_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    sla_due_at: Mapped[str] = mapped_column(String(40), nullable=False)
    resolved_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


# ---------------------------------------------------------------------------
# 5. Support Feedback (convex/schema/support.ts) - 2 tables
# ---------------------------------------------------------------------------

class SupportFeedbackDoc(Base):
    __tablename__ = "support_feedback_docs"
    __table_args__ = (
        Index("ix_support_feedback_docs_user", "user_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    entry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    attachments: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    updated_at: Mapped[float] = mapped_column(Float, nullable=False, default=0)
    last_appended_at: Mapped[float | None] = mapped_column(Float, nullable=True)


class SupportFeedbackArchive(Base):
    __tablename__ = "support_feedback_archives"
    __table_args__ = (
        Index("ix_support_feedback_archives_user_ts", "user_id", "archived_at"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    entry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    attachments: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    archived_at: Mapped[float] = mapped_column(Float, nullable=False, default=0)
