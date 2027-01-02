"""SQLAlchemy 2.0 models for Fase 2 (24 explicit tables).

Matches source Convex schemas verbatim:
- convex/schema/marketing.ts (18 tables)
- convex/schema/blueprints.ts (1 table)
- convex/schema/documents.ts (4 tables)
- convex/schema/discovery.ts (1 table)
"""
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

from app.db.base import Base, JSONField, new_id
from app.db.models import utc_now_iso


# ---------------------------------------------------------------------------
# 1. Marketing (convex/schema/marketing.ts) - 18 tables
# ---------------------------------------------------------------------------

class MarketingCampaign(Base):
    __tablename__ = "marketing_campaigns"
    __table_args__ = (
        CheckConstraint("status IN ('draft','active','completed')", name="ck_mkt_campaigns_status"),
        Index("ix_mkt_campaigns_workspace", "workspace_id"),
        Index("ix_mkt_campaigns_ws_slug", "workspace_id", "slug"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False)
    report_subtitle: Mapped[str | None] = mapped_column(String(240), nullable=True)
    goal: Mapped[str | None] = mapped_column(Text, nullable=True)
    offer_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")
    room_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    proposed_deliverables: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    plan_updated_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    funnel_blueprint: Mapped[str | None] = mapped_column(String(60), nullable=True)
    master_brief: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    funnel_steps: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class MarketingDoc(Base):
    __tablename__ = "marketing_docs"
    __table_args__ = (
        CheckConstraint("status IN ('draft','active','archived')", name="ck_mkt_docs_status"),
        CheckConstraint(
            "folder IN ('positioning','icp','offer','messaging','campaign','content','funnel','other')",
            name="ck_mkt_docs_folder",
        ),
        Index("ix_mkt_docs_workspace", "workspace_id"),
        Index("ix_mkt_docs_campaign", "campaign_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    campaign_id: Mapped[str | None] = mapped_column(
        ForeignKey("marketing_campaigns.id", ondelete="SET NULL"), nullable=True
    )
    folder: Mapped[str] = mapped_column(String(24), nullable=False, default="other")
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    summary: Mapped[str | None] = mapped_column(String(400), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")
    foundation_stage_id: Mapped[str | None] = mapped_column(String(60), nullable=True)
    foundation_canvas_item_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class GrowthChecklistItem(Base):
    __tablename__ = "growth_checklist_items"
    __table_args__ = (
        CheckConstraint("status IN ('todo','in_progress','done','na')", name="ck_growth_checklist_status"),
        UniqueConstraint("workspace_id", "scope_key", "item_id", name="uq_growth_checklist_ws_scope_item"),
        Index("ix_growth_checklist_ws_scope", "workspace_id", "scope_key"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    scope_key: Mapped[str] = mapped_column(String(80), nullable=False, default="business")
    item_id: Mapped[str] = mapped_column(String(80), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="todo")
    progress_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    doc_title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    link_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    updated_by: Mapped[str | None] = mapped_column(String(80), nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class FoundationCard(Base):
    __tablename__ = "foundation_cards"
    __table_args__ = (
        CheckConstraint("status IN ('draft','synced')", name="ck_foundation_cards_status"),
        UniqueConstraint("workspace_id", "card_key", name="uq_foundation_cards_ws_card"),
        Index("ix_foundation_cards_ws_stage", "workspace_id", "stage_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    stage_id: Mapped[str] = mapped_column(String(60), nullable=False)
    card_key: Mapped[str] = mapped_column(String(80), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")
    source_kind: Mapped[str | None] = mapped_column(String(32), nullable=True, default="manual")
    updated_by: Mapped[str | None] = mapped_column(String(80), nullable=True)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class SocialCustomTemplate(Base):
    __tablename__ = "social_custom_templates"
    __table_args__ = (
        CheckConstraint("aspect_ratio IN ('1:1','4:5','9:16','16:9')", name="ck_social_custom_tpl_ratio"),
        Index("ix_social_custom_tpl_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(60), nullable=False, default="general")
    replaces_built_in_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    image_storage_id: Mapped[str | None] = mapped_column(String(240), nullable=True)
    default_background_color: Mapped[str] = mapped_column(String(32), nullable=False, default="#ffffff")
    default_text_color: Mapped[str] = mapped_column(String(32), nullable=False, default="#0b1020")
    default_accent_color: Mapped[str] = mapped_column(String(32), nullable=False, default="#2563eb")
    elements: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    aspect_ratio: Mapped[str] = mapped_column(String(8), nullable=False, default="4:5")
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class SocialStyleReference(Base):
    __tablename__ = "social_style_references"
    __table_args__ = (
        CheckConstraint("source_type IN ('pinterest_url','upload')", name="ck_social_style_ref_src"),
        Index("ix_social_style_ref_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    source_type: Mapped[str] = mapped_column(String(24), nullable=False, default="upload")
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    image_storage_id: Mapped[str | None] = mapped_column(String(240), nullable=True)
    palette: Mapped[dict] = mapped_column(JSONField, nullable=False, default=dict)
    vibe: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    typography_style: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    layout_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class SocialPost(Base):
    __tablename__ = "social_posts"
    __table_args__ = (
        CheckConstraint(
            "platform IN ('instagram','tiktok','facebook','linkedin')",
            name="ck_social_posts_platform",
        ),
        CheckConstraint(
            "format IN ('single','carousel','reel_cover','story')",
            name="ck_social_posts_format",
        ),
        CheckConstraint(
            "status IN ('idea','draft','needs_review','approved','scheduled','published','failed')",
            name="ck_social_posts_status",
        ),
        CheckConstraint("aspect_ratio IN ('1:1','4:5','9:16','16:9')", name="ck_social_posts_ratio"),
        Index("ix_social_posts_workspace", "workspace_id"),
        Index("ix_social_posts_ws_schedule", "workspace_id", "scheduled_at"),
        Index("ix_social_posts_status", "status"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    platform: Mapped[str] = mapped_column(String(20), nullable=False, default="instagram")
    format: Mapped[str] = mapped_column(String(20), nullable=False, default="single")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")
    scheduled_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    published_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    reviewed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    campaign_id: Mapped[str | None] = mapped_column(
        ForeignKey("marketing_campaigns.id", ondelete="SET NULL"), nullable=True
    )
    template_id: Mapped[str] = mapped_column(String(80), nullable=False, default="clean_card")
    custom_template_id: Mapped[str | None] = mapped_column(
        ForeignKey("social_custom_templates.id", ondelete="SET NULL"), nullable=True
    )
    style_ref_id: Mapped[str | None] = mapped_column(
        ForeignKey("social_style_references.id", ondelete="SET NULL"), nullable=True
    )
    caption: Mapped[str] = mapped_column(Text, nullable=False, default="")
    hashtags: Mapped[list[str]] = mapped_column(JSONField, nullable=False, default=list)
    video_script: Mapped[str | None] = mapped_column(Text, nullable=True)
    slides: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    brand_handle: Mapped[str | None] = mapped_column(String(80), nullable=True)
    aspect_ratio: Mapped[str] = mapped_column(String(8), nullable=False, default="4:5")
    content_pillar: Mapped[str | None] = mapped_column(String(24), nullable=True)
    first_comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    evergreen_enabled: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    evergreen_interval_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    evergreen_source_post_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    evergreen_cycle: Mapped[int | None] = mapped_column(Integer, nullable=True)
    evergreen_next_queued_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    publish_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    publish_attempts: Mapped[int | None] = mapped_column(Integer, nullable=True, default=0)
    last_publish_attempt_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    external_post_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    reminder_sent_for: Mapped[str | None] = mapped_column(String(40), nullable=True)
    overdue_alert_sent_for: Mapped[str | None] = mapped_column(String(40), nullable=True)
    metrics: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class SocialPostingPlan(Base):
    __tablename__ = "social_posting_plans"
    __table_args__ = (UniqueConstraint("workspace_id", name="uq_social_posting_plans_ws"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    timezone: Mapped[str | None] = mapped_column(String(64), nullable=True, default="Asia/Jakarta")
    weekly_targets: Mapped[dict] = mapped_column(JSONField, nullable=False, default=dict)
    pillar_mix: Mapped[dict] = mapped_column(JSONField, nullable=False, default=dict)
    preferred_hours: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    reminders: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class SocialReviewLink(Base):
    __tablename__ = "social_review_links"
    __table_args__ = (
        Index("ix_social_review_links_workspace", "workspace_id"),
        Index("ix_social_review_links_token_hash", "token_hash", unique=True),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    token_prefix: Mapped[str] = mapped_column(String(16), nullable=False)
    campaign_id: Mapped[str | None] = mapped_column(
        ForeignKey("marketing_campaigns.id", ondelete="SET NULL"), nullable=True
    )
    start_date: Mapped[str | None] = mapped_column(String(16), nullable=True)
    end_date: Mapped[str | None] = mapped_column(String(16), nullable=True)
    include_ideas: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    expires_at: Mapped[str] = mapped_column(String(40), nullable=False)
    revoked_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_by: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class LandingPage(Base):
    __tablename__ = "landing_pages"
    __table_args__ = (
        CheckConstraint("status IN ('draft','published')", name="ck_landing_pages_status"),
        CheckConstraint(
            "render_mode IS NULL OR render_mode IN ('canva','html')",
            name="ck_landing_pages_render_mode",
        ),
        Index("ix_landing_pages_workspace", "workspace_id"),
        Index("ix_landing_pages_slug", "slug", unique=True),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")
    render_mode: Mapped[str | None] = mapped_column(String(16), nullable=True, default="html")
    html_content: Mapped[str | None] = mapped_column(Text, nullable=True)
    css_content: Mapped[str | None] = mapped_column(Text, nullable=True)
    google_fonts: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    reference_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    reference_mode: Mapped[str | None] = mapped_column(String(16), nullable=True)
    floating_overlays: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    campaign_id: Mapped[str | None] = mapped_column(
        ForeignKey("marketing_campaigns.id", ondelete="SET NULL"), nullable=True
    )
    template_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    reference_image_storage_id: Mapped[str | None] = mapped_column(String(240), nullable=True)
    seo_title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    seo_description: Mapped[str | None] = mapped_column(String(320), nullable=True)
    og_image_storage_id: Mapped[str | None] = mapped_column(String(240), nullable=True)
    og_image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    favicon_storage_id: Mapped[str | None] = mapped_column(String(240), nullable=True)
    favicon_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    show_navigation: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    resize_in_mobile: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=True)
    accent_color: Mapped[str] = mapped_column(String(32), nullable=False, default="#2563eb")
    floating_chatbot_slug: Mapped[str | None] = mapped_column(String(80), nullable=True)
    floating_whatsapp_slug: Mapped[str | None] = mapped_column(String(80), nullable=True)
    sections: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    published_snapshot: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    version_snapshots: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    views_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    published_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class MarketingStrategyReport(Base):
    __tablename__ = "marketing_strategy_reports"
    __table_args__ = (
        CheckConstraint(
            "status IN ('empty','scanning','draft','approved')",
            name="ck_mkt_strategy_reports_status",
        ),
        Index("ix_mkt_strategy_reports_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    room_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="empty")
    source_website_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    source_social_handle: Mapped[str | None] = mapped_column(String(120), nullable=True)
    source_vault_doc_ids: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    source_uploaded_docs: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    quick_answers: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    last_scanned_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    last_scan_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    scan_progress_label: Mapped[str | None] = mapped_column(String(160), nullable=True)
    report_updated_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    business_summary: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    market_competitors: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    icp_offer: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    canvas: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    channels_quick_wins: Mapped[dict | None] = mapped_column(JSONField, nullable=True)
    synced_foundation_stages: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    locked_sections: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    status_before_scan: Mapped[str | None] = mapped_column(String(20), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class StrategyTemplate(Base):
    __tablename__ = "strategy_templates"
    __table_args__ = (
        CheckConstraint(
            "cycle_stage IN ('research','strategy','creation','execution','reporting')",
            name="ck_strategy_templates_stage",
        ),
        CheckConstraint("scope IN ('company','campaign')", name="ck_strategy_templates_scope"),
        CheckConstraint(
            "schedule IN ('manual','weekly','monthly','quarterly')",
            name="ck_strategy_templates_sched",
        ),
        Index("ix_strategy_templates_workspace", "workspace_id"),
        Index("ix_strategy_templates_ws_slug", "workspace_id", "slug"),
        Index("ix_strategy_templates_sched_next", "schedule", "next_run_at"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    cycle_stage: Mapped[str] = mapped_column(String(24), nullable=False, default="strategy")
    scope: Mapped[str] = mapped_column(String(16), nullable=False, default="company")
    schedule: Mapped[str] = mapped_column(String(16), nullable=False, default="manual")
    next_run_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    last_run_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_built_in: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    groups: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    created_by: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class StrategySession(Base):
    __tablename__ = "strategy_sessions"
    __table_args__ = (
        CheckConstraint(
            "cycle_stage IN ('research','strategy','creation','execution','reporting')",
            name="ck_strategy_sessions_stage",
        ),
        CheckConstraint("scope IN ('company','campaign')", name="ck_strategy_sessions_scope"),
        CheckConstraint(
            "source_kind IN ('template','ai_custom','scheduled')",
            name="ck_strategy_sessions_src",
        ),
        CheckConstraint("status IN ('draft','synced','archived')", name="ck_strategy_sessions_status"),
        Index("ix_strategy_sessions_ws_updated", "workspace_id", "updated_at"),
        Index("ix_strategy_sessions_ws_tpl", "workspace_id", "template_slug"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    template_slug: Mapped[str | None] = mapped_column(String(80), nullable=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    report_subtitle: Mapped[str | None] = mapped_column(String(240), nullable=True)
    rationale: Mapped[str | None] = mapped_column(Text, nullable=True)
    cycle_stage: Mapped[str] = mapped_column(String(24), nullable=False, default="strategy")
    scope: Mapped[str] = mapped_column(String(16), nullable=False, default="company")
    campaign_room_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    source_kind: Mapped[str] = mapped_column(String(20), nullable=False, default="template")
    schedule: Mapped[str | None] = mapped_column(String(16), nullable=True, default="manual")
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="draft")
    groups: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    created_by: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class StrategyReference(Base):
    __tablename__ = "strategy_references"
    __table_args__ = (
        CheckConstraint("kind IN ('website','file')", name="ck_strategy_refs_kind"),
        CheckConstraint("status IN ('scanning','ready','error')", name="ck_strategy_refs_status"),
        Index("ix_strategy_references_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False, default="website")
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    file_name: Mapped[str | None] = mapped_column(String(240), nullable=True)
    file_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="ready")
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class MarketingBrief(Base):
    __tablename__ = "marketing_briefs"
    __table_args__ = (
        CheckConstraint(
            "brief_type IN ('landing_page','pitch_deck','social_posts','blog_article','youtube_script','campaign_broadcast','custom')",
            name="ck_mkt_briefs_type",
        ),
        CheckConstraint(
            "status IN ('draft','ready_for_creative','sent')",
            name="ck_mkt_briefs_status",
        ),
        Index("ix_mkt_briefs_workspace", "workspace_id"),
        Index("ix_mkt_briefs_ws_type", "workspace_id", "brief_type"),
        Index("ix_mkt_briefs_ws_updated", "workspace_id", "updated_at"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    brief_type: Mapped[str] = mapped_column(String(32), nullable=False, default="landing_page")
    template_slug: Mapped[str | None] = mapped_column(String(80), nullable=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    report_subtitle: Mapped[str | None] = mapped_column(String(240), nullable=True)
    rationale: Mapped[str | None] = mapped_column(Text, nullable=True)
    goal_prompt: Mapped[str] = mapped_column(Text, nullable=False, default="")
    target_audience: Mapped[str | None] = mapped_column(Text, nullable=True)
    tone_override: Mapped[str | None] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="draft")
    source_kind: Mapped[str | None] = mapped_column(String(24), nullable=True, default="template")
    source_session_id: Mapped[str | None] = mapped_column(
        ForeignKey("strategy_sessions.id", ondelete="SET NULL"), nullable=True
    )
    used_strategy_report: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    context_sources: Mapped[list[str]] = mapped_column(JSONField, nullable=False, default=list)
    groups: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    content: Mapped[dict] = mapped_column(JSONField, nullable=False, default=dict)
    created_by: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class BriefTemplate(Base):
    __tablename__ = "brief_templates"
    __table_args__ = (
        CheckConstraint(
            "brief_type IN ('landing_page','pitch_deck','social_posts','blog_article','youtube_script','campaign_broadcast','custom')",
            name="ck_brief_templates_type",
        ),
        Index("ix_brief_templates_workspace", "workspace_id"),
        Index("ix_brief_templates_ws_slug", "workspace_id", "slug"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    brief_type: Mapped[str] = mapped_column(String(32), nullable=False, default="custom")
    pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_built_in: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    groups: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    created_by: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CampaignTemplate(Base):
    __tablename__ = "campaign_templates"
    __table_args__ = (
        Index("ix_campaign_templates_workspace", "workspace_id"),
        Index("ix_campaign_templates_ws_slug", "workspace_id", "slug"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    default_goal: Mapped[str | None] = mapped_column(Text, nullable=True)
    pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_built_in: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    deliverables: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    created_by: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class MarketingRecommendation(Base):
    __tablename__ = "marketing_recommendations"
    __table_args__ = (
        CheckConstraint("severity IN ('high','medium','low')", name="ck_mkt_recs_severity"),
        CheckConstraint("status IN ('open','accepted','dismissed')", name="ck_mkt_recs_status"),
        UniqueConstraint("workspace_id", "dedup_key", name="uq_mkt_recs_ws_dedup"),
        Index("ix_mkt_recs_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    dedup_key: Mapped[str] = mapped_column(String(160), nullable=False)
    kind: Mapped[str] = mapped_column(String(40), nullable=False)
    severity: Mapped[str] = mapped_column(String(12), nullable=False, default="medium")
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    evidence: Mapped[str] = mapped_column(Text, nullable=False, default="")
    target_tab: Mapped[str | None] = mapped_column(String(32), nullable=True)
    target_room_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    action_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Open")
    suggested_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="open")
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    resolved_at: Mapped[str | None] = mapped_column(String(40), nullable=True)


# ---------------------------------------------------------------------------
# 2. Blueprints (convex/schema/blueprints.ts) - 1 table
# ---------------------------------------------------------------------------

class WorkspaceBlueprint(Base):
    __tablename__ = "workspace_blueprints"
    __table_args__ = (
        CheckConstraint("status IN ('pending','applied','dismissed')", name="ck_ws_blueprints_status"),
        Index("ix_ws_blueprints_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    created_by: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    source_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    blueprint_json: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
    applied_sections: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


# ---------------------------------------------------------------------------
# 3. Documents (convex/schema/documents.ts) - 4 tables
# ---------------------------------------------------------------------------

class CompanyBrandKit(Base):
    __tablename__ = "company_brand_kit"
    __table_args__ = (
        CheckConstraint(
            "brand_voice_tone IS NULL OR brand_voice_tone IN ('friendly','professional','casual','executive')",
            name="ck_brand_kit_voice",
        ),
        UniqueConstraint("workspace_id", name="uq_brand_kit_workspace"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    company_name: Mapped[str] = mapped_column(String(160), nullable=False)
    tagline: Mapped[str | None] = mapped_column(String(240), nullable=True)
    logo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    logo_light_storage_id: Mapped[str | None] = mapped_column(String(240), nullable=True)
    logo_light_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    logo_dark_storage_id: Mapped[str | None] = mapped_column(String(240), nullable=True)
    logo_dark_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(60), nullable=True)
    email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    website: Mapped[str | None] = mapped_column(String(300), nullable=True)
    tax_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    bank_details: Mapped[str | None] = mapped_column(Text, nullable=True)
    signature_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    signature_title: Mapped[str | None] = mapped_column(String(120), nullable=True)
    accent_color: Mapped[str | None] = mapped_column(String(32), nullable=True, default="#2563eb")
    brand_voice_tone: Mapped[str | None] = mapped_column(String(20), nullable=True, default="professional")
    brand_voice_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class CompanyDocTemplate(Base):
    __tablename__ = "company_doc_templates"
    __table_args__ = (
        CheckConstraint("kind IN ('quotation','invoice','letter','proposal')", name="ck_doc_tpl_kind"),
        CheckConstraint(
            "design_status IS NULL OR design_status IN ('classic','draft','published')",
            name="ck_doc_tpl_design_status",
        ),
        Index("ix_doc_templates_workspace", "workspace_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    kind: Mapped[str] = mapped_column(String(20), nullable=False, default="quotation")
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    prefix: Mapped[str] = mapped_column(String(12), nullable=False, default="QT")
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="IDR")
    tax_rate: Mapped[float] = mapped_column(Float, nullable=False, default=11.0)
    validity_days: Mapped[int] = mapped_column(Integer, nullable=False, default=14)
    header_title: Mapped[str] = mapped_column(String(120), nullable=False, default="OFFICIAL QUOTATION")
    intro_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    terms_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    footer_note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    cover_message_template: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)

    # Visual Document Studio fields (draft isolated from published output)
    design_html: Mapped[str | None] = mapped_column(Text, nullable=True)
    design_css: Mapped[str | None] = mapped_column(Text, nullable=True)
    design_google_fonts: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    layout_preset: Mapped[str | None] = mapped_column(String(40), nullable=True)
    design_status: Mapped[str | None] = mapped_column(String(16), nullable=True, default="classic")
    published_html: Mapped[str | None] = mapped_column(Text, nullable=True)
    published_css: Mapped[str | None] = mapped_column(Text, nullable=True)
    published_google_fonts: Mapped[list[str] | None] = mapped_column(JSONField, nullable=True)
    sample_merge_values: Mapped[list[dict] | None] = mapped_column(JSONField, nullable=True)
    draft_updated_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    published_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    published_by: Mapped[str | None] = mapped_column(String(120), nullable=True)


class BusinessDocument(Base):
    __tablename__ = "business_documents"
    __table_args__ = (
        CheckConstraint("kind IN ('quotation','invoice','letter','proposal')", name="ck_bus_docs_kind"),
        CheckConstraint(
            "status IN ('draft','waiting_approval','sent','accepted','paid','rejected','expired')",
            name="ck_bus_docs_status",
        ),
        Index("ix_bus_docs_workspace", "workspace_id"),
        Index("ix_bus_docs_ws_contact", "workspace_id", "contact_id"),
        Index("ix_bus_docs_ws_conv", "workspace_id", "conversation_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    doc_number: Mapped[str] = mapped_column(String(40), nullable=False)
    kind: Mapped[str] = mapped_column(String(20), nullable=False, default="quotation")
    template_id: Mapped[str | None] = mapped_column(
        ForeignKey("company_doc_templates.id", ondelete="SET NULL"), nullable=True
    )
    contact_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    conversation_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    customer_name: Mapped[str] = mapped_column(String(160), nullable=False)
    customer_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    customer_email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    customer_company: Mapped[str | None] = mapped_column(String(160), nullable=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    items: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    body_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="IDR")
    subtotal: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    discount: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    tax_rate: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    tax_amount: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    total: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    valid_until: Mapped[str | None] = mapped_column(String(40), nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="draft")
    drafted_by: Mapped[str] = mapped_column(String(120), nullable=False, default="Team Member")
    approved_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    approved_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    sent_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    source_kind: Mapped[str | None] = mapped_column(String(24), nullable=True, default="back_office")
    is_demo: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


class ApprovalQueueItem(Base):
    __tablename__ = "approval_queue_items"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('quotation_send','invoice_send','letter_send','discount_override')",
            name="ck_approval_queue_kind",
        ),
        CheckConstraint("status IN ('pending','approved','rejected')", name="ck_approval_queue_status"),
        Index("ix_approval_queue_ws_status", "workspace_id", "status"),
        Index("ix_approval_queue_ws_conv", "workspace_id", "conversation_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    kind: Mapped[str] = mapped_column(String(24), nullable=False, default="quotation_send")
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    document_id: Mapped[str | None] = mapped_column(
        ForeignKey("business_documents.id", ondelete="SET NULL"), nullable=True
    )
    conversation_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    contact_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    customer_name: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    customer_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    draft_message: Mapped[str] = mapped_column(Text, nullable=False, default="")
    requested_by: Mapped[str] = mapped_column(String(120), nullable=False, default="Team Member")
    source_route: Mapped[str | None] = mapped_column(String(200), nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    reviewed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)


# ---------------------------------------------------------------------------
# 4. Discovery (convex/schema/discovery.ts) - 1 table
# ---------------------------------------------------------------------------

class DiscoverySession(Base):
    __tablename__ = "discovery_sessions"
    __table_args__ = (
        CheckConstraint("mode IN ('company','client')", name="ck_discovery_sessions_mode"),
        CheckConstraint(
            "status IN ('interviewing','streaming','synthesizing','ready','saved','error')",
            name="ck_discovery_sessions_status",
        ),
        Index("ix_discovery_sessions_ws_mode", "workspace_id", "mode"),
        Index("ix_discovery_sessions_room", "room_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    room_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    mode: Mapped[str] = mapped_column(String(16), nullable=False, default="company")
    subject_name: Mapped[str] = mapped_column(String(160), nullable=False)
    seed_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    seed_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    extracted_context: Mapped[str | None] = mapped_column(Text, nullable=True)
    messages: Mapped[list[dict]] = mapped_column(JSONField, nullable=False, default=list)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="interviewing")
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    draft_title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    draft_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    draft_markdown: Mapped[str | None] = mapped_column(Text, nullable=True)
    saved_doc_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    saved_canvas_item_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso)
