"""Marketing Studio API router (campaigns, docs, checklist, foundations, strategy, briefs, advisor)."""
from copy import deepcopy
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_editor_ctx, require_member_ctx, require_user
from app.db.base import new_id
from app.db.models import DecisionLineage, User, utc_now_iso
from app.db.models_fase2 import (
    BriefTemplate,
    CampaignTemplate,
    FoundationCard,
    GrowthChecklistItem,
    LandingPage,
    MarketingBrief,
    MarketingCampaign,
    MarketingDoc,
    MarketingRecommendation,
    MarketingStrategyReport,
    SocialPost,
    StrategyReference,
    StrategySession,
    StrategyTemplate,
)
from app.db.session import get_db
from app.domain.columns import columns, fill
from app.domain.marketing_advisor import compute_marketing_recommendations, is_dismiss_in_cooldown
from app.domain.marketing_catalog import (
    BUILT_IN_BRIEF_TEMPLATES,
    BUILT_IN_CAMPAIGN_TEMPLATES,
    BUILT_IN_STRATEGY_TEMPLATES,
    CAMPAIGN_FUNNEL_BLUEPRINTS,
    FOUNDATION_CARD_DEFS,
    FOUNDATION_CARD_MAP,
    GROWTH_CHECKLIST_SECTIONS,
    GROWTH_PILLARS,
    build_initial_funnel_state,
    build_synced_foundation_markdown,
    prefill_brief_groups,
    slugify_campaign_name,
    strip_markdown_snippet,
)
from app.domain.validation import clean_text

router = APIRouter(tags=["marketing"])


class CampaignCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    goal: str | None = None
    offer_summary: str | None = None
    funnel_blueprint: str = "ig_wa_bridge"
    template_slug: str | None = None


class CampaignPatchRequest(BaseModel):
    name: str | None = None
    goal: str | None = None
    offer_summary: str | None = None
    status: str | None = None
    master_brief: dict | None = None


CARD_TEXTS = {"title": "title", "goal": "goal", "draft_brief": "draftBrief", "due_date": "dueDate",
              "linked_asset_mode": "linkedAssetMode"}
AssetKind = Literal["social_post", "landing_page", "lead_form", "rotator_link", "broadcast", "chatbot",
                    "quiet_capture", "pipeline", "external_ad"]


class FunnelCardAddRequest(BaseModel):
    stage_id: Literal["attract", "capture", "nurture", "convert"]
    title: str = Field(min_length=1, max_length=160)
    asset_kind: AssetKind
    code: str = Field(default="", max_length=8)
    tool_label: str = Field(default="", max_length=60)


class FunnelCardPatchRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    goal: str | None = Field(default=None, max_length=2000)
    draft_brief: str | None = Field(default=None, max_length=8000)
    due_date: str | None = Field(default=None, max_length=40)
    linked_asset_mode: Literal["live_shared", "campaign_owned", "external"] | None = None
    stage_id: str | None = None
    card_id: str
    status: str | None = None
    owner: str | None = None
    hook: str | None = None
    cta: str | None = None
    linked_asset_id: str | None = None
    linked_asset_title: str | None = None
    linked_asset_slug: str | None = None
    unlink_asset: bool = False
    external_url: str | None = None


class DeliverableCreateRequest(BaseModel):
    id: str | None = None
    title: str | None = None
    folder: str = "campaign"
    description: str = ""
    content: str | None = Field(default=None, max_length=50_000)
    status: str = "pending"


class MarketingDocCreateRequest(BaseModel):
    title: str
    folder: str = "other"
    content: str = ""
    status: str = "draft"
    campaign_id: str | None = None


class ChecklistUpsertRequest(columns(GrowthChecklistItem, "doc_title")):
    scope_key: str = "business"
    item_id: str
    status: str = "todo"
    progress_pct: float | None = None
    note: str | None = None
    link_url: str | None = None


class FoundationUpsertRequest(BaseModel):
    stage_id: str | None = None
    card_key: str
    # Kosong berarti hanya statusnya yang berubah
    content: str | None = Field(default=None, max_length=50_000)
    status: str | None = None


class StrategyReportPutRequest(BaseModel):
    source_website_url: str | None = None
    source_social_handle: str | None = None
    quick_answers: dict | None = None
    business_summary: dict | None = None
    market_competitors: dict | None = None
    icp_offer: dict | None = None
    canvas: dict | None = None
    channels_quick_wins: dict | None = None
    status: str | None = None


class StrategyTemplateCreateRequest(BaseModel):
    title: str
    summary: str = ""
    cycle_stage: str = "strategy"
    scope: str = "company"
    schedule: str = "manual"
    groups: list[dict] = []


class StrategySessionCreateRequest(columns(StrategySession, "campaign_room_id")):
    template_slug: str | None = None
    title: str | None = None
    summary: str | None = None
    cycle_stage: str = "strategy"
    scope: str = "company"


class CardPatch(BaseModel):
    card_id: str = Field(min_length=1, max_length=120)
    content: str = Field(max_length=20_000)


class StrategySessionPatchRequest(columns(StrategySession, "schedule", "summary", "report_subtitle", "rationale")):
    card: CardPatch | None = None
    title: str | None = None
    status: str | None = None
    groups: list[dict] | None = None


class StrategyReferenceCreateRequest(columns(StrategyReference, "file_size")):
    kind: str = "website"
    title: str
    source_url: str | None = None
    file_name: str | None = None
    content: str = ""


class BriefCreateRequest(BaseModel):
    brief_type: str = "landing_page"
    template_slug: str | None = None
    title: str
    goal_prompt: str = ""
    target_audience: str | None = None
    tone_override: str | None = None
    source_session_id: str | None = None


class BriefPatchRequest(columns(MarketingBrief, "summary", "tone_override", "report_subtitle", "rationale")):
    card: CardPatch | None = None
    title: str | None = None
    status: str | None = None
    goal_prompt: str | None = None
    target_audience: str | None = None
    groups: list[dict] | None = None
    content: dict | None = None


class BriefTemplateCreateRequest(BaseModel):
    title: str
    summary: str = ""
    brief_type: str = "custom"
    groups: list[dict] = []


class CampaignTemplateCreateRequest(BaseModel):
    title: str
    summary: str = ""
    default_goal: str | None = None
    deliverables: list[dict] = []


class RecommendationPatchRequest(BaseModel):
    status: str  # open | accepted | dismissed


def _ser_campaign(c: MarketingCampaign) -> dict:
    return {
        "id": c.id,
        "workspace_id": c.workspace_id,
        "name": c.name,
        "slug": c.slug,
        "report_subtitle": c.report_subtitle,
        "goal": c.goal,
        "offer_summary": c.offer_summary,
        "status": c.status,
        "funnel_blueprint": c.funnel_blueprint,
        "master_brief": c.master_brief,
        "funnel_steps": c.funnel_steps or [],
        "proposed_deliverables": c.proposed_deliverables or [],
        "created_at": c.created_at,
        "updated_at": c.updated_at,
    }


def _ser_doc(d: MarketingDoc) -> dict:
    return {
        "id": d.id,
        "workspace_id": d.workspace_id,
        "campaign_id": d.campaign_id,
        "folder": d.folder,
        "title": d.title,
        "content": d.content,
        "summary": d.summary,
        "status": d.status,
        "foundation_stage_id": d.foundation_stage_id,
        "created_at": d.created_at,
        "updated_at": d.updated_at,
    }


def _ser_brief(b: MarketingBrief) -> dict:
    return {
        "id": b.id,
        "workspace_id": b.workspace_id,
        "brief_type": b.brief_type,
        "template_slug": b.template_slug,
        "title": b.title,
        "summary": b.summary,
        "report_subtitle": b.report_subtitle,
        "rationale": b.rationale,
        "goal_prompt": b.goal_prompt,
        "target_audience": b.target_audience,
        "tone_override": b.tone_override,
        "status": b.status,
        "source_kind": b.source_kind,
        "used_strategy_report": b.used_strategy_report,
        "context_sources": b.context_sources or [],
        "groups": b.groups or [],
        "content": b.content or {},
        "created_at": b.created_at,
        "updated_at": b.updated_at,
    }


def _ser_session(s: StrategySession) -> dict:
    return {
        "id": s.id,
        "workspace_id": s.workspace_id,
        "template_slug": s.template_slug,
        "title": s.title,
        "summary": s.summary,
        "cycle_stage": s.cycle_stage,
        "scope": s.scope,
        "source_kind": s.source_kind,
        "schedule": s.schedule,
        "campaign_room_id": s.campaign_room_id,
        "report_subtitle": s.report_subtitle,
        "rationale": s.rationale,
        "status": s.status,
        "groups": s.groups or [],
        "created_at": s.created_at,
        "updated_at": s.updated_at,
    }


def _ser_rec(r: MarketingRecommendation) -> dict:
    return {
        "id": r.id,
        "dedup_key": r.dedup_key,
        "kind": r.kind,
        "severity": r.severity,
        "title": r.title,
        "summary": r.summary,
        "evidence": r.evidence,
        "target_tab": r.target_tab,
        "action_label": r.action_label,
        "suggested_prompt": r.suggested_prompt,
        "status": r.status,
        "resolved_at": r.resolved_at,
        "updated_at": r.updated_at,
    }


@router.get("/workspaces/{workspace_id}/marketing/catalog")
def get_marketing_catalog(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_member_ctx(db, user, workspace_id)
    return {
        "pillars": GROWTH_PILLARS,
        "checklist_sections": GROWTH_CHECKLIST_SECTIONS,
        "foundation_card_defs": FOUNDATION_CARD_DEFS,
        "funnel_blueprints": CAMPAIGN_FUNNEL_BLUEPRINTS,
        "campaign_templates": BUILT_IN_CAMPAIGN_TEMPLATES,
        "brief_templates": BUILT_IN_BRIEF_TEMPLATES,
        "strategy_templates": BUILT_IN_STRATEGY_TEMPLATES,
    }


# --- Campaigns ---

@router.get("/workspaces/{workspace_id}/campaigns")
def list_campaigns(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(MarketingCampaign)
        .where(MarketingCampaign.workspace_id == workspace_id)
        .order_by(MarketingCampaign.updated_at.desc())
    ).all()
    return [_ser_campaign(c) for c in rows]


@router.post("/workspaces/{workspace_id}/campaigns", status_code=201)
def create_campaign(
    workspace_id: str,
    body: CampaignCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    name = clean_text(body.name, "Campaign name", min_len=1, max_len=160)
    base_slug = slugify_campaign_name(name)
    existing_slugs = set(
        db.scalars(select(MarketingCampaign.slug).where(MarketingCampaign.workspace_id == workspace_id)).all()
    )
    slug = base_slug
    idx = 2
    while slug in existing_slugs:
        slug = f"{base_slug[:42]}_{idx}"
        idx += 1

    funnel_state = build_initial_funnel_state(
        blueprint_key=body.funnel_blueprint,
        campaign_name=name,
        utm_slug=slug,
        goal=body.goal,
        offer=body.offer_summary,
    )
    deliverables: list[dict] = []
    if body.template_slug:
        tpl = next((t for t in BUILT_IN_CAMPAIGN_TEMPLATES if t["slug"] == body.template_slug), None)
        if tpl:
            deliverables = [
                {
                    "id": f"del_{i + 1}",
                    "title": d["title"],
                    "folder": d["folder"],
                    "description": d["description"],
                    "status": "pending",
                }
                for i, d in enumerate(tpl["deliverables"])
            ]

    now = utc_now_iso()
    camp = MarketingCampaign(
        workspace_id=workspace_id,
        name=name,
        slug=slug,
        report_subtitle=strip_markdown_snippet(body.goal or funnel_state["master_brief"]["goal"])[:200],
        goal=funnel_state["master_brief"]["goal"],
        offer_summary=funnel_state["master_brief"]["offer"],
        status="draft",
        funnel_blueprint=funnel_state["funnel_blueprint"],
        master_brief=funnel_state["master_brief"],
        funnel_steps=funnel_state["funnel_steps"],
        proposed_deliverables=deliverables,
        created_at=now,
        updated_at=now,
    )
    db.add(camp)
    db.add(
        DecisionLineage(
            workspace_id=workspace_id,
            user_id=user.id,
            actor_name=user.name or user.email or "Team Member",
            action="create_campaign",
            summary=f"Created campaign: {name} ({camp.funnel_blueprint})"[:240],
            outcome="allowed",
        )
    )
    db.commit()
    return _ser_campaign(camp)


@router.patch("/campaigns/{campaign_id}")
def update_campaign(
    campaign_id: str,
    body: CampaignPatchRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    camp = db.get(MarketingCampaign, campaign_id)
    if not camp:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Campaign not found"})
    require_editor_ctx(db, user, camp.workspace_id)
    if body.name is not None:
        camp.name = clean_text(body.name, "Campaign name", min_len=1, max_len=160)
    if body.goal is not None:
        camp.goal = body.goal.strip()[:2000]
    if body.offer_summary is not None:
        camp.offer_summary = body.offer_summary.strip()[:2000]
    if body.status is not None:
        if body.status not in {"draft", "active", "completed"}:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid campaign status"})
        camp.status = body.status
    if body.master_brief is not None:
        camp.master_brief = {**(camp.master_brief or {}), **body.master_brief}
    camp.updated_at = utc_now_iso()
    db.commit()
    return _ser_campaign(camp)


@router.patch("/campaigns/{campaign_id}/funnel-card")
def update_funnel_card(
    campaign_id: str,
    body: FunnelCardPatchRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    camp = db.get(MarketingCampaign, campaign_id)
    if not camp:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Campaign not found"})
    require_editor_ctx(db, user, camp.workspace_id)
    steps = deepcopy(camp.funnel_steps or [])
    found = False
    for stage in steps:
        # Id kartu unik dalam satu campaign, jadi tahapnya boleh tidak dikirim
        if body.stage_id in {None, stage.get("id")}:
            for card in stage.get("cards", []):
                if card.get("id") == body.card_id:
                    if body.status in {"not_started", "draft", "brief_sent", "live"}:
                        card["status"] = body.status
                        if body.status == "brief_sent":
                            card["briefSentAt"] = utc_now_iso()
                    for name, key in CARD_TEXTS.items():
                        if getattr(body, name) is not None:
                            card[key] = getattr(body, name)
                    if body.owner is not None:
                        card["owner"] = body.owner.strip()[:80]
                    if body.hook is not None:
                        card["hook"] = body.hook.strip()[:400]
                    if body.cta is not None:
                        card["cta"] = body.cta.strip()[:200]
                    if body.unlink_asset:
                        for key in ("linkedAssetId", "linkedAssetTitle", "linkedAssetSlug", "linkedAssetMode"):
                            card.pop(key, None)
                    if body.linked_asset_id is not None:
                        card["linkedAssetId"] = body.linked_asset_id
                    if body.linked_asset_title is not None:
                        card["linkedAssetTitle"] = body.linked_asset_title
                    if body.linked_asset_slug is not None:
                        card["linkedAssetSlug"] = body.linked_asset_slug
                    if body.external_url is not None:
                        card["externalUrl"] = body.external_url
                    found = True
                    break
    if not found:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Funnel card not found"})
    camp.funnel_steps = steps
    camp.updated_at = utc_now_iso()
    db.commit()
    return _ser_campaign(camp)


def _funnel(db: Session, user: User, campaign_id: str) -> MarketingCampaign:
    camp = db.get(MarketingCampaign, campaign_id, with_for_update=True)
    if not camp:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Campaign not found"})
    require_editor_ctx(db, user, camp.workspace_id)
    return camp


@router.post("/campaigns/{campaign_id}/funnel-cards", status_code=201)
def add_funnel_card(
    campaign_id: str, body: FunnelCardAddRequest, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict:
    camp = _funnel(db, user, campaign_id)
    steps = deepcopy(camp.funnel_steps or [])
    stage = next((item for item in steps if item.get("id") == body.stage_id), None)
    if stage is None or len(stage.get("cards", [])) >= 20:
        raise HTTPException(status_code=422, detail={"code": "ISIAN_TIDAK_SESUAI", "message": "Tahap ini tidak bisa ditambah kartu."})
    card = {"id": new_id(), "code": body.code, "title": body.title.strip(), "assetKind": body.asset_kind,
            "toolLabel": body.tool_label, "status": "not_started",
            **dict.fromkeys(("goal", "hook", "draftBrief", "cta", "owner", "dueDate"), "")}
    stage.setdefault("cards", []).append(card)
    camp.funnel_steps, camp.updated_at = steps, utc_now_iso()
    db.commit()
    return {"card_id": card["id"]}


@router.delete("/campaigns/{campaign_id}/funnel-cards/{card_id}")
def remove_funnel_card(
    campaign_id: str, card_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict:
    camp = _funnel(db, user, campaign_id)
    camp.funnel_steps = [{**stage, "cards": [card for card in stage.get("cards", []) if card.get("id") != card_id]}
                         for stage in camp.funnel_steps or []]
    camp.updated_at = utc_now_iso()
    db.commit()
    return {"ok": True}


@router.post("/campaigns/{campaign_id}/deliverables")
def add_deliverable(
    campaign_id: str,
    body: DeliverableCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    camp = db.get(MarketingCampaign, campaign_id)
    if not camp:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Campaign not found"})
    require_editor_ctx(db, user, camp.workspace_id)
    items = deepcopy(camp.proposed_deliverables or [])
    if body.id:
        found = next((item for item in items if item.get("id") == body.id), None)
        if found is None:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Hasil kerja tidak ditemukan."})
        if body.content is not None:
            found["content"] = body.content
            found["status"] = "drafted" if body.content.strip() and found.get("status") != "done" else found.get("status")
        if body.title is not None:
            found["title"] = clean_text(body.title, "Title", min_len=1, max_len=120)
        if body.status in {"pending", "drafted", "done"}:
            found["status"] = body.status
        camp.proposed_deliverables = items
        camp.updated_at = utc_now_iso()
        db.commit()
        return _ser_campaign(camp)
    items.append(
        {
            "id": f"del_{new_id()}",
            "title": clean_text(body.title or "", "Title", min_len=1, max_len=120),
            "folder": body.folder if body.folder in {"positioning", "icp", "offer", "messaging", "campaign", "content", "funnel", "other"} else "campaign",
            "description": (body.description or "").strip()[:400],
            "status": body.status if body.status in {"pending", "drafted", "done"} else "pending",
        }
    )
    camp.proposed_deliverables = items
    camp.updated_at = utc_now_iso()
    db.commit()
    return _ser_campaign(camp)


@router.delete("/campaigns/{campaign_id}/deliverables/{deliverable_id}")
def remove_deliverable(
    campaign_id: str, deliverable_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict:
    camp = db.get(MarketingCampaign, campaign_id)
    if not camp:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Campaign not found"})
    require_editor_ctx(db, user, camp.workspace_id)
    items = camp.proposed_deliverables or []
    kept = [item for item in items if item.get("id") != deliverable_id]
    if len(kept) == len(items):
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Hasil kerja tidak ditemukan."})
    camp.proposed_deliverables = kept
    camp.updated_at = utc_now_iso()
    db.commit()
    return _ser_campaign(camp)


@router.delete("/campaigns/{campaign_id}")
def delete_campaign(
    campaign_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    camp = db.get(MarketingCampaign, campaign_id)
    if not camp:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Campaign not found"})
    require_editor_ctx(db, user, camp.workspace_id)
    db.delete(camp)
    db.commit()
    return {"ok": True}


# --- Marketing Docs ---

@router.get("/workspaces/{workspace_id}/marketing/docs")
def list_marketing_docs(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(MarketingDoc)
        .where(MarketingDoc.workspace_id == workspace_id)
        .order_by(MarketingDoc.updated_at.desc())
    ).all()
    return [_ser_doc(d) for d in rows]


@router.post("/workspaces/{workspace_id}/marketing/docs", status_code=201)
def create_marketing_doc(
    workspace_id: str,
    body: MarketingDocCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    folder = body.folder if body.folder in {"positioning", "icp", "offer", "messaging", "campaign", "content", "funnel", "other"} else "other"
    status = body.status if body.status in {"draft", "active", "archived"} else "draft"
    now = utc_now_iso()
    doc = MarketingDoc(
        workspace_id=workspace_id,
        campaign_id=body.campaign_id,
        folder=folder,
        title=clean_text(body.title, "Title", min_len=1, max_len=160),
        content=body.content or "",
        summary=strip_markdown_snippet(body.content)[:240],
        status=status,
        created_at=now,
        updated_at=now,
    )
    db.add(doc)
    db.commit()
    return _ser_doc(doc)


@router.delete("/marketing/docs/{doc_id}")
def delete_marketing_doc(
    doc_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    doc = db.get(MarketingDoc, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Document not found"})
    require_editor_ctx(db, user, doc.workspace_id)
    db.delete(doc)
    db.commit()
    return {"ok": True}


# --- Growth Checklist ---

@router.get("/workspaces/{workspace_id}/checklist")
def list_checklist(
    workspace_id: str,
    scope_key: str = "business",
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(GrowthChecklistItem).where(
            GrowthChecklistItem.workspace_id == workspace_id,
            GrowthChecklistItem.scope_key == scope_key,
        )
    ).all()
    return [
        {
            "id": r.id,
            "scope_key": r.scope_key,
            "item_id": r.item_id,
            "status": r.status,
            "progress_pct": r.progress_pct,
            "note": r.note,
            "doc_title": r.doc_title,
            "link_url": r.link_url,
            "updated_at": r.updated_at,
        }
        for r in rows
    ]


@router.put("/workspaces/{workspace_id}/checklist")
def upsert_checklist(
    workspace_id: str,
    body: ChecklistUpsertRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    if body.status not in {"todo", "in_progress", "done", "na"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid status"})
    row = db.scalar(
        select(GrowthChecklistItem).where(
            GrowthChecklistItem.workspace_id == workspace_id,
            GrowthChecklistItem.scope_key == body.scope_key,
            GrowthChecklistItem.item_id == body.item_id,
        )
    )
    now = utc_now_iso()
    if not row:
        row = GrowthChecklistItem(
            workspace_id=workspace_id,
            scope_key=body.scope_key,
            item_id=body.item_id,
            status=body.status,
            progress_pct=body.progress_pct,
            note=body.note,
            link_url=body.link_url,
            updated_by=user.id,
            updated_at=now,
        )
        db.add(row)
    else:
        row.status = body.status
        row.progress_pct = body.progress_pct
        row.note = body.note
        row.link_url = body.link_url
        row.updated_by = user.id
        row.updated_at = now
    fill(db, row, body)
    db.commit()
    return {
        "id": row.id,
        "scope_key": row.scope_key,
        "item_id": row.item_id,
        "status": row.status,
        "progress_pct": row.progress_pct,
        "note": row.note,
        "updated_at": row.updated_at,
    }


# --- Foundations ---

@router.get("/workspaces/{workspace_id}/foundations")
def list_foundations(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(FoundationCard).where(FoundationCard.workspace_id == workspace_id)
    ).all()
    return [
        {
            "id": r.id,
            "stage_id": r.stage_id,
            "card_key": r.card_key,
            "content": r.content,
            "status": r.status,
            "source_kind": r.source_kind,
            "updated_at": r.updated_at,
        }
        for r in rows
    ]


@router.put("/workspaces/{workspace_id}/foundations")
def upsert_foundation_card(
    workspace_id: str,
    body: FoundationUpsertRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    if body.status not in {None, "draft", "synced"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid status"})
    known = FOUNDATION_CARD_MAP.get(body.card_key)
    stage_id = known["stageId"] if known else body.stage_id
    if not stage_id:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Kartu fondasi tidak ditemukan."})
    row = db.scalar(
        select(FoundationCard).where(
            FoundationCard.workspace_id == workspace_id,
            FoundationCard.card_key == body.card_key,
        )
    )
    now = utc_now_iso()
    if not row:
        row = FoundationCard(
            workspace_id=workspace_id,
            stage_id=stage_id,
            card_key=body.card_key,
            content=body.content or "",
            status=body.status or "draft",
            source_kind="manual",
            updated_by=user.id,
            updated_at=now,
        )
        db.add(row)
    else:
        row.stage_id = stage_id
        if body.content is not None:
            row.content = body.content
        row.status = body.status or ("draft" if body.content is not None else row.status)
        row.updated_by = user.id
        row.updated_at = now
    db.commit()
    return {
        "id": row.id,
        "stage_id": row.stage_id,
        "card_key": row.card_key,
        "content": row.content,
        "status": row.status,
        "updated_at": row.updated_at,
    }


@router.post("/workspaces/{workspace_id}/foundations/{stage_id}/sync-playbook")
def sync_foundation_playbook(
    workspace_id: str,
    stage_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(FoundationCard).where(
            FoundationCard.workspace_id == workspace_id,
            FoundationCard.stage_id == stage_id,
        )
    ).all()
    if not rows:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "No cards saved for this stage yet"})
    now = utc_now_iso()
    cards_payload: list[dict[str, str]] = []
    for r in rows:
        r.status = "synced"
        r.updated_at = now
        meta = FOUNDATION_CARD_MAP.get(r.card_key)
        cards_payload.append({"title": meta["title"] if meta else r.card_key, "content": r.content})
    stage_meta = next((s for s in GROWTH_CHECKLIST_SECTIONS if s["id"] == stage_id), None)
    stage_title = stage_meta["title"] if stage_meta else stage_id
    md = build_synced_foundation_markdown(stage_title, cards_payload)

    doc = db.scalar(
        select(MarketingDoc).where(
            MarketingDoc.workspace_id == workspace_id,
            MarketingDoc.foundation_stage_id == stage_id,
        )
    )
    if not doc:
        doc = MarketingDoc(
            workspace_id=workspace_id,
            folder="positioning",
            title=f"Playbook: {stage_title}",
            content=md,
            summary=strip_markdown_snippet(md)[:240],
            status="active",
            foundation_stage_id=stage_id,
            created_at=now,
            updated_at=now,
        )
        db.add(doc)
    else:
        doc.content = md
        doc.summary = strip_markdown_snippet(md)[:240]
        doc.status = "active"
        doc.updated_at = now
    db.add(
        DecisionLineage(
            workspace_id=workspace_id,
            user_id=user.id,
            actor_name=user.name or user.email or "Team Member",
            action="sync_foundation_playbook",
            summary=f"Synced foundation stage: {stage_title}"[:240],
            outcome="allowed",
        )
    )
    db.commit()
    return {"stage_id": stage_id, "playbook_doc": _ser_doc(doc), "synced_cards": len(rows)}


# --- Strategy Report, Templates, Sessions & References ---

@router.get("/workspaces/{workspace_id}/strategy-report")
def get_strategy_report(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict | None:
    require_member_ctx(db, user, workspace_id)
    row = db.scalar(
        select(MarketingStrategyReport).where(MarketingStrategyReport.workspace_id == workspace_id)
    )
    if not row:
        return None
    return {
        "id": row.id,
        "status": row.status,
        "source_website_url": row.source_website_url,
        "source_social_handle": row.source_social_handle,
        "quick_answers": row.quick_answers,
        "business_summary": row.business_summary,
        "market_competitors": row.market_competitors,
        "icp_offer": row.icp_offer,
        "canvas": row.canvas,
        "channels_quick_wins": row.channels_quick_wins,
        "updated_at": row.updated_at,
    }


@router.put("/workspaces/{workspace_id}/strategy-report")
def upsert_strategy_report(
    workspace_id: str,
    body: StrategyReportPutRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    row = db.scalar(
        select(MarketingStrategyReport).where(MarketingStrategyReport.workspace_id == workspace_id)
    )
    now = utc_now_iso()
    if not row:
        row = MarketingStrategyReport(
            workspace_id=workspace_id,
            status="draft",
            created_at=now,
            updated_at=now,
        )
        db.add(row)
    for field in (
        "source_website_url",
        "source_social_handle",
        "quick_answers",
        "business_summary",
        "market_competitors",
        "icp_offer",
        "canvas",
        "channels_quick_wins",
    ):
        val = getattr(body, field)
        if val is not None:
            setattr(row, field, val)
    if body.status in {"empty", "scanning", "draft", "approved"}:
        row.status = body.status
    row.report_updated_at = now
    row.updated_at = now
    db.commit()
    return {"id": row.id, "status": row.status, "updated_at": row.updated_at}


@router.get("/workspaces/{workspace_id}/strategy-templates")
def list_strategy_templates(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    custom = db.scalars(
        select(StrategyTemplate).where(StrategyTemplate.workspace_id == workspace_id)
    ).all()
    items = [
        {**deepcopy(t), "is_built_in": True}
        for t in BUILT_IN_STRATEGY_TEMPLATES
    ]
    for c in custom:
        items.append(
            {
                "id": c.id,
                "slug": c.slug,
                "title": c.title,
                "summary": c.summary,
                "cycleStage": c.cycle_stage,
                "scope": c.scope,
                "defaultSchedule": c.schedule,
                "groups": c.groups,
                "is_built_in": c.is_built_in,
            }
        )
    return items


@router.post("/workspaces/{workspace_id}/strategy-templates", status_code=201)
def create_strategy_template(
    workspace_id: str,
    body: StrategyTemplateCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    now = utc_now_iso()
    title = clean_text(body.title, "Template title", min_len=1, max_len=160)
    tpl = StrategyTemplate(
        workspace_id=workspace_id,
        slug=slugify_campaign_name(title),
        title=title,
        summary=body.summary or "",
        cycle_stage=body.cycle_stage if body.cycle_stage in {"research", "strategy", "creation", "execution", "reporting"} else "strategy",
        scope=body.scope if body.scope in {"company", "campaign"} else "company",
        schedule=body.schedule if body.schedule in {"manual", "weekly", "monthly", "quarterly"} else "manual",
        groups=body.groups or [],
        is_built_in=False,
        created_by=user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(tpl)
    db.commit()
    return {"id": tpl.id, "slug": tpl.slug, "title": tpl.title}


@router.delete("/strategy-templates/{template_id}")
def delete_strategy_template(
    template_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict:
    row = db.get(StrategyTemplate, template_id)
    if not row or row.is_built_in:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Template tidak ditemukan."})
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}


@router.get("/workspaces/{workspace_id}/strategy-sessions")
def list_strategy_sessions(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(StrategySession)
        .where(StrategySession.workspace_id == workspace_id)
        .order_by(StrategySession.updated_at.desc())
    ).all()
    return [_ser_session(s) for s in rows]


@router.post("/workspaces/{workspace_id}/strategy-sessions", status_code=201)
def create_strategy_session(
    workspace_id: str,
    body: StrategySessionCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    foundation_rows = db.scalars(
        select(FoundationCard).where(FoundationCard.workspace_id == workspace_id)
    ).all()
    fmap = {r.card_key: r.content for r in foundation_rows}

    tpl = next((t for t in BUILT_IN_STRATEGY_TEMPLATES if t["slug"] == body.template_slug), None)
    if tpl:
        groups, _ = prefill_brief_groups(tpl["groups"], fmap)
        for grp in groups:
            for c in grp["cards"]:
                c["status"] = "draft"
        title = body.title or tpl["title"]
        summary = body.summary or tpl["summary"]
        cycle_stage = tpl["cycleStage"]
        schedule = tpl["defaultSchedule"]
    else:
        title = clean_text(body.title or "Sesi Strategi Baru", "Title", min_len=1, max_len=160)
        summary = body.summary or ""
        cycle_stage = body.cycle_stage if body.cycle_stage in {"research", "strategy", "creation", "execution", "reporting"} else "strategy"
        schedule = "manual"
        groups = [
            {
                "heading": "Catatan Strategi",
                "hint": "Tuliskan temuan dan keputusan utama",
                "cards": [
                    {"cardId": "note_1", "title": "Prioritas Utama", "hint": "", "content": "", "status": "draft"}
                ],
            }
        ]
    now = utc_now_iso()
    sess = StrategySession(
        workspace_id=workspace_id,
        template_slug=body.template_slug,
        title=title,
        summary=summary,
        cycle_stage=cycle_stage,
        scope=body.scope if body.scope in {"company", "campaign"} else "company",
        source_kind="template" if tpl else "ai_custom",
        schedule=schedule,
        status="draft",
        groups=groups,
        created_by=user.id,
        created_at=now,
        updated_at=now,
    )
    fill(db, sess, body)
    db.add(sess)
    db.commit()
    return _ser_session(sess)


def _with_card(groups: list[dict] | None, change: CardPatch) -> list[dict]:
    """Salinan kelompok kartu dengan isi satu kartu diganti."""
    result = deepcopy(groups or [])
    card = next((c for g in result for c in g.get("cards", []) if c.get("cardId") == change.card_id), None)
    if card is None:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Kartu tidak ditemukan."})
    card["content"] = change.content
    return result


@router.patch("/strategy-sessions/{session_id}")
def update_strategy_session(
    session_id: str,
    body: StrategySessionPatchRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    sess = db.get(StrategySession, session_id)
    if not sess:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Session not found"})
    require_editor_ctx(db, user, sess.workspace_id)
    if body.title is not None:
        sess.title = clean_text(body.title, "Title", min_len=1, max_len=160)
    if body.status in {"draft", "synced", "archived"}:
        sess.status = body.status
    if body.groups is not None:
        sess.groups = body.groups
    if body.card is not None:
        sess.groups = _with_card(sess.groups, body.card)
    fill(db, sess, body)
    sess.updated_at = utc_now_iso()
    db.commit()
    return _ser_session(sess)


@router.delete("/strategy-sessions/{session_id}")
def delete_strategy_session(
    session_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    sess = db.get(StrategySession, session_id)
    if not sess:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Session not found"})
    require_editor_ctx(db, user, sess.workspace_id)
    db.delete(sess)
    db.commit()
    return {"ok": True}


@router.get("/workspaces/{workspace_id}/strategy-references")
def list_strategy_references(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(StrategyReference).where(StrategyReference.workspace_id == workspace_id)
    ).all()
    return [
        {
            "id": r.id,
            "kind": r.kind,
            "title": r.title,
            "source_url": r.source_url,
            "file_name": r.file_name,
            "summary": r.summary,
            "status": r.status,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.post("/workspaces/{workspace_id}/strategy-references", status_code=201)
def create_strategy_reference(
    workspace_id: str,
    body: StrategyReferenceCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    now = utc_now_iso()
    ref = StrategyReference(
        workspace_id=workspace_id,
        kind="file" if body.kind == "file" else "website",
        title=clean_text(body.title, "Title", min_len=1, max_len=160),
        source_url=(body.source_url or "").strip()[:500] or None,
        file_name=(body.file_name or "").strip()[:240] or None,
        summary=strip_markdown_snippet(body.content)[:240],
        content=body.content or "",
        status="ready",
        created_by=user.id,
        created_at=now,
        updated_at=now,
    )
    fill(db, ref, body)
    db.add(ref)
    db.commit()
    return {"id": ref.id, "kind": ref.kind, "title": ref.title, "summary": ref.summary, "status": ref.status}


@router.delete("/strategy-references/{ref_id}")
def delete_strategy_reference(
    ref_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ref = db.get(StrategyReference, ref_id)
    if not ref:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Reference not found"})
    require_editor_ctx(db, user, ref.workspace_id)
    db.delete(ref)
    db.commit()
    return {"ok": True}


# --- Briefs & Brief Templates ---

@router.get("/workspaces/{workspace_id}/briefs")
def list_briefs(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(MarketingBrief)
        .where(MarketingBrief.workspace_id == workspace_id)
        .order_by(MarketingBrief.updated_at.desc())
    ).all()
    return [_ser_brief(b) for b in rows]


@router.post("/workspaces/{workspace_id}/briefs", status_code=201)
def create_brief(
    workspace_id: str,
    body: BriefCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    foundation_rows = db.scalars(
        select(FoundationCard).where(FoundationCard.workspace_id == workspace_id)
    ).all()
    fmap = {r.card_key: r.content for r in foundation_rows}

    slug = body.template_slug or body.brief_type
    tpl = next((t for t in BUILT_IN_BRIEF_TEMPLATES if t["slug"] == slug), None)
    groups: list[dict] = []
    sources: list[str] = []
    if tpl:
        groups, sources = prefill_brief_groups(tpl["groups"], fmap)

    valid_types = {"landing_page", "pitch_deck", "social_posts", "blog_article", "youtube_script", "campaign_broadcast", "custom"}
    brief_type = body.brief_type if body.brief_type in valid_types else "custom"
    now = utc_now_iso()
    brief = MarketingBrief(
        workspace_id=workspace_id,
        brief_type=brief_type,
        template_slug=slug,
        title=clean_text(body.title, "Brief title", min_len=1, max_len=160),
        summary=tpl["summary"] if tpl else None,
        goal_prompt=(body.goal_prompt or "").strip(),
        target_audience=(body.target_audience or "").strip() or None,
        tone_override=(body.tone_override or "").strip() or None,
        status="draft",
        source_kind="template" if tpl else "ai_custom",
        source_session_id=body.source_session_id,
        used_strategy_report=bool(sources),
        context_sources=sources,
        groups=groups,
        content={
            "headline": fmap.get("gw_value_proposition", ""),
            "hook": "",
            "targetReader": body.target_audience or fmap.get("gw_icp_firmographic", ""),
            "keyPoints": [],
            "sections": [],
            "cta": "",
            "creativeNotes": fmap.get("gw_brand_voice", ""),
        },
        created_by=user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(brief)
    db.commit()
    return _ser_brief(brief)


@router.patch("/briefs/{brief_id}")
def update_brief(
    brief_id: str,
    body: BriefPatchRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    brief = db.get(MarketingBrief, brief_id)
    if not brief:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Brief not found"})
    require_editor_ctx(db, user, brief.workspace_id)
    if body.title is not None:
        brief.title = clean_text(body.title, "Brief title", min_len=1, max_len=160)
    if body.status in {"draft", "ready_for_creative", "sent"}:
        brief.status = body.status
    if body.goal_prompt is not None:
        brief.goal_prompt = body.goal_prompt
    if body.target_audience is not None:
        brief.target_audience = body.target_audience
    if body.groups is not None:
        brief.groups = body.groups
    if body.card is not None:
        brief.groups = _with_card(brief.groups, body.card)
    fill(db, brief, body)
    if body.content is not None:
        brief.content = {**(brief.content or {}), **body.content}
    brief.updated_at = utc_now_iso()
    db.commit()
    return _ser_brief(brief)


@router.delete("/briefs/{brief_id}")
def delete_brief(
    brief_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    brief = db.get(MarketingBrief, brief_id)
    if not brief:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Brief not found"})
    require_editor_ctx(db, user, brief.workspace_id)
    db.delete(brief)
    db.commit()
    return {"ok": True}


@router.get("/workspaces/{workspace_id}/brief-templates")
def list_brief_templates(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    custom = db.scalars(select(BriefTemplate).where(BriefTemplate.workspace_id == workspace_id)).all()
    items = [{**deepcopy(t), "is_built_in": True} for t in BUILT_IN_BRIEF_TEMPLATES]
    for c in custom:
        items.append({"id": c.id, "slug": c.slug, "title": c.title, "summary": c.summary, "briefType": c.brief_type, "groups": c.groups, "is_built_in": False})
    return items


@router.post("/workspaces/{workspace_id}/brief-templates", status_code=201)
def create_brief_template(
    workspace_id: str,
    body: BriefTemplateCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    title = clean_text(body.title, "Title", min_len=1, max_len=160)
    now = utc_now_iso()
    tpl = BriefTemplate(
        workspace_id=workspace_id,
        slug=slugify_campaign_name(title),
        title=title,
        summary=body.summary or "",
        brief_type=body.brief_type if body.brief_type in {"landing_page", "pitch_deck", "social_posts", "blog_article", "youtube_script", "campaign_broadcast", "custom"} else "custom",
        groups=body.groups or [],
        created_by=user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(tpl)
    db.commit()
    return {"id": tpl.id, "slug": tpl.slug, "title": tpl.title}


@router.delete("/brief-templates/{tpl_id}")
def delete_brief_template(
    tpl_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    tpl = db.get(BriefTemplate, tpl_id)
    if not tpl:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Template not found"})
    require_editor_ctx(db, user, tpl.workspace_id)
    db.delete(tpl)
    db.commit()
    return {"ok": True}


@router.get("/workspaces/{workspace_id}/campaign-templates")
def list_campaign_templates(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    custom = db.scalars(select(CampaignTemplate).where(CampaignTemplate.workspace_id == workspace_id)).all()
    items = [{**deepcopy(t), "is_built_in": True} for t in BUILT_IN_CAMPAIGN_TEMPLATES]
    for c in custom:
        items.append({"id": c.id, "slug": c.slug, "title": c.title, "summary": c.summary, "defaultGoal": c.default_goal, "deliverables": c.deliverables, "is_built_in": False})
    return items


@router.post("/workspaces/{workspace_id}/campaign-templates", status_code=201)
def create_campaign_template(
    workspace_id: str,
    body: CampaignTemplateCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    title = clean_text(body.title, "Title", min_len=1, max_len=160)
    now = utc_now_iso()
    tpl = CampaignTemplate(
        workspace_id=workspace_id,
        slug=slugify_campaign_name(title),
        title=title,
        summary=body.summary or "",
        default_goal=body.default_goal,
        deliverables=body.deliverables or [],
        created_by=user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(tpl)
    db.commit()
    return {"id": tpl.id, "slug": tpl.slug, "title": tpl.title}


@router.delete("/campaign-templates/{tpl_id}")
def delete_campaign_template(
    tpl_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    tpl = db.get(CampaignTemplate, tpl_id)
    if not tpl:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Template not found"})
    require_editor_ctx(db, user, tpl.workspace_id)
    db.delete(tpl)
    db.commit()
    return {"ok": True}


# --- Marketing Advisor Recommendations ---

@router.get("/workspaces/{workspace_id}/recommendations")
def list_recommendations(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(MarketingRecommendation)
        .where(MarketingRecommendation.workspace_id == workspace_id)
        .order_by(MarketingRecommendation.updated_at.desc())
    ).all()
    return [_ser_rec(r) for r in rows]


@router.post("/workspaces/{workspace_id}/recommendations/scan")
def scan_recommendations(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_editor_ctx(db, user, workspace_id)
    report = db.scalar(
        select(MarketingStrategyReport).where(MarketingStrategyReport.workspace_id == workspace_id)
    )
    sessions = db.scalars(select(StrategySession).where(StrategySession.workspace_id == workspace_id)).all()
    foundations = db.scalars(
        select(FoundationCard).where(
            FoundationCard.workspace_id == workspace_id, FoundationCard.status == "synced"
        )
    ).all()
    briefs = db.scalars(select(MarketingBrief).where(MarketingBrief.workspace_id == workspace_id)).all()
    campaigns = db.scalars(select(MarketingCampaign).where(MarketingCampaign.workspace_id == workspace_id)).all()
    pages = db.scalars(select(LandingPage).where(LandingPage.workspace_id == workspace_id)).all()
    posts = db.scalars(select(SocialPost).where(SocialPost.workspace_id == workspace_id)).all()

    candidates = compute_marketing_recommendations(
        has_strategy_report=report is not None,
        strategy_session_count=len(sessions),
        synced_foundation_stages={f.stage_id for f in foundations},
        briefs=[{"status": b.status} for b in briefs],
        campaigns=[{"funnel_steps": c.funnel_steps or []} for c in campaigns],
        landing_pages=[{"status": p.status} for p in pages],
        social_posts=[{"status": p.status} for p in posts],
    )
    existing_map = {
        r.dedup_key: r
        for r in db.scalars(
            select(MarketingRecommendation).where(MarketingRecommendation.workspace_id == workspace_id)
        ).all()
    }
    now = utc_now_iso()
    out: list[MarketingRecommendation] = []
    for cand in candidates:
        row = existing_map.get(cand["dedup_key"])
        if row:
            if row.status == "dismissed" and is_dismiss_in_cooldown(row.resolved_at):
                out.append(row)
                continue
            row.severity = cand["severity"]
            row.title = cand["title"]
            row.summary = cand["summary"]
            row.evidence = cand["evidence"]
            row.target_tab = cand.get("target_tab")
            row.action_label = cand["action_label"]
            row.updated_at = now
            out.append(row)
        else:
            row = MarketingRecommendation(
                workspace_id=workspace_id,
                dedup_key=cand["dedup_key"],
                kind=cand["kind"],
                severity=cand["severity"],
                title=cand["title"],
                summary=cand["summary"],
                evidence=cand["evidence"],
                target_tab=cand.get("target_tab"),
                action_label=cand["action_label"],
                suggested_prompt=cand.get("suggested_prompt"),
                status="open",
                created_at=now,
                updated_at=now,
            )
            db.add(row)
            out.append(row)
    db.commit()
    return [_ser_rec(r) for r in out]


@router.patch("/recommendations/{rec_id}")
def patch_recommendation(
    rec_id: str,
    body: RecommendationPatchRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    rec = db.get(MarketingRecommendation, rec_id)
    if not rec:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Recommendation not found"})
    require_editor_ctx(db, user, rec.workspace_id)
    if body.status not in {"open", "accepted", "dismissed"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid status"})
    rec.status = body.status
    rec.resolved_at = utc_now_iso() if body.status in {"accepted", "dismissed"} else None
    rec.updated_at = utc_now_iso()
    db.commit()
    return _ser_rec(rec)
