"""Creative Studio router: Social Posts, Posting Plan, Review Links, Landing Pages & public views."""
from datetime import datetime, timedelta, timezone
import secrets


from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_editor_ctx, require_member_ctx, require_user
from app.db.models import DecisionLineage, User, Workspace, utc_now_iso
from app.db.models_fase2 import (
    LandingPage,
    MarketingCampaign,
    SocialCustomTemplate,
    SocialPost,
    SocialPostingPlan,
    SocialReviewLink,
    SocialStyleReference,
)
from app.db.session import get_db
from app.domain.brief_guard import assert_public_text, html_text
from app.domain.columns import columns, fill, shown
from app.domain.landing_sanitizer import (
    append_numeric_slug_suffix,
    build_business_prefixed_landing_slug,
    extract_and_sanitize_landing_html_and_css,
    sanitize_google_fonts,
    sanitize_safe_public_url,
)
from app.domain.marketing_catalog import (
    classify_post_review_bucket,
    compute_review_counts,
    is_post_in_review_link_scope,
    validate_day_key,
)
from app.domain.public_limit import limit_visitor
from app.domain.security import sha256_hex
from app.domain.validation import clean_text

router = APIRouter(tags=["creative"])

POST_COLUMNS = ("format", "campaign_id", "template_id", "custom_template_id", "style_ref_id", "video_script", "brand_handle",
               "aspect_ratio", "slides", "first_comment", "evergreen_enabled", "evergreen_interval_days",
               "external_post_url", "metrics")
PAGE_COLUMNS = ("render_mode", "reference_url", "reference_mode", "floating_overlays", "campaign_id", "template_id",
                "reference_image_storage_id", "og_image_storage_id", "og_image_url", "favicon_storage_id", "favicon_url",
                "show_navigation", "resize_in_mobile", "floating_chatbot_slug", "floating_whatsapp_slug", "sections",
                "version_snapshots")
PUBLIC_PAGE_COLUMNS = ("render_mode", "floating_overlays", "og_image_storage_id", "og_image_url", "favicon_storage_id",
                       "favicon_url", "show_navigation", "resize_in_mobile", "floating_chatbot_slug",
                       "floating_whatsapp_slug", "sections")

_TEMPLATE_SHOWN = ("id", "name", "category", "aspect_ratio", "image_storage_id", "elements", "default_background_color",
                   "default_text_color", "default_accent_color", "created_at")
_STYLE_SHOWN = ("id", "name", "source_type", "source_url", "image_storage_id", "palette", "vibe", "typography_style",
                "layout_notes", "created_at")


class SocialPostCreateRequest(columns(SocialPost, *POST_COLUMNS)):
    title: str = Field(min_length=1, max_length=160)
    platform: str = "instagram"
    status: str = "draft"
    scheduled_at: str | None = None
    caption: str = ""
    hashtags: list[str] = []
    content_pillar: str | None = None


class SocialPostPatchRequest(columns(SocialPost, *POST_COLUMNS)):
    title: str | None = None
    platform: str | None = None
    status: str | None = None
    scheduled_at: str | None = None
    caption: str | None = None
    hashtags: list[str] | None = None
    review_note: str | None = None
    content_pillar: str | None = None


class PostingPlanPutRequest(columns(SocialPostingPlan, "reminders")):
    timezone: str = "Asia/Jakarta"
    weekly_targets: dict
    pillar_mix: dict
    preferred_hours: dict | None = None


class CustomTemplateCreateRequest(columns(SocialCustomTemplate, "image_storage_id", "elements")):
    name: str
    category: str = "general"
    aspect_ratio: str = "4:5"
    default_background_color: str = "#ffffff"
    default_text_color: str = "#0b1020"
    default_accent_color: str = "#2563eb"


class StyleRefCreateRequest(columns(SocialStyleReference, "image_storage_id")):
    name: str
    source_type: str = "upload"
    source_url: str | None = None
    palette: dict = {}
    vibe: str = ""
    typography_style: str = ""
    layout_notes: str = ""


class ReviewLinkCreateRequest(BaseModel):
    title: str
    campaign_id: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    include_ideas: bool = False
    expiry_days: int = Field(default=14, ge=1, le=90)


class PublicReviewActionRequest(BaseModel):
    reviewer_name: str = Field(min_length=1, max_length=120)
    decision: str  # approve | request_changes
    note: str | None = None


class LandingPageCreateRequest(columns(LandingPage, *PAGE_COLUMNS)):
    title: str = Field(min_length=1, max_length=160)
    slug: str | None = None
    html_content: str = ""
    css_content: str = ""
    google_fonts: list[str] = []
    accent_color: str = "#2563eb"
    seo_title: str | None = None
    seo_description: str | None = None


class LandingPagePatchRequest(columns(LandingPage, *PAGE_COLUMNS)):
    title: str | None = None
    slug: str | None = None
    html_content: str | None = None
    css_content: str | None = None
    google_fonts: list[str] | None = None
    accent_color: str | None = None
    seo_title: str | None = None
    seo_description: str | None = None


def _ser_post(p: SocialPost) -> dict:
    return {
        "id": p.id,
        "workspace_id": p.workspace_id,
        "title": p.title,
        "platform": p.platform,
        "status": p.status,
        "scheduled_at": p.scheduled_at,
        "published_at": p.published_at,
        "review_note": p.review_note,
        "reviewed_by_name": p.reviewed_by_name,
        "reviewed_at": p.reviewed_at,
        "caption": p.caption,
        "hashtags": p.hashtags or [],
        "content_pillar": p.content_pillar,
        **shown(p, POST_COLUMNS),
        "slides": p.slides or [],
        "publish_error": p.publish_error,
        "review_bucket": classify_post_review_bucket(p.status, p.review_note, p.reviewed_at),
        "created_at": p.created_at,
        "updated_at": p.updated_at,
    }


def _ser_page(pg: LandingPage) -> dict:
    return {
        "id": pg.id,
        "workspace_id": pg.workspace_id,
        "title": pg.title,
        "slug": pg.slug,
        "status": pg.status,
        **shown(pg, PAGE_COLUMNS),
        "html_content": pg.html_content or "",
        "css_content": pg.css_content or "",
        "google_fonts": pg.google_fonts or [],
        "accent_color": pg.accent_color,
        "seo_title": pg.seo_title,
        "seo_description": pg.seo_description,
        "views_count": pg.views_count,
        "published_at": pg.published_at,
        "version_count": len(pg.version_snapshots or []),
        "created_at": pg.created_at,
        "updated_at": pg.updated_at,
    }


# --- Social Posts & Plan ---

_OUTGOING_STATUSES = {"approved", "scheduled", "published"}


_SLIDE_TEXT_KEYS = {"text", "headline", "title", "body", "subtitle", "subheadline", "cta", "caption", "content"}


def _slide_texts(node: object, key: str = "") -> list[str]:
    if isinstance(node, dict):
        return [text for name, value in node.items() for text in _slide_texts(value, name)]
    if isinstance(node, list):
        return [text for value in node for text in _slide_texts(value, key)]
    return [node] if isinstance(node, str) and key in _SLIDE_TEXT_KEYS else []


def _guard_post(db: Session, post: SocialPost) -> None:
    """A post that may reach customers has to match the approved brief."""
    if post.status in _OUTGOING_STATUSES:
        assert_public_text(
            db, post.workspace_id, " \n".join([post.title or "", post.caption or "", post.video_script or "",
                                               post.first_comment or "", *_slide_texts(post.slides or [])])
        )


@router.get("/workspaces/{workspace_id}/social/posts")
def list_social_posts(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(SocialPost)
        .where(SocialPost.workspace_id == workspace_id)
        .order_by(SocialPost.updated_at.desc())
    ).all()
    return [_ser_post(p) for p in rows]


@router.post("/workspaces/{workspace_id}/social/posts", status_code=201)
def create_social_post(
    workspace_id: str,
    body: SocialPostCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    platform = body.platform if body.platform in {"instagram", "tiktok", "facebook", "linkedin"} else "instagram"
    status = body.status if body.status in {"idea", "draft", "needs_review", "approved", "scheduled", "published"} else "draft"
    now = utc_now_iso()
    post = SocialPost(
        workspace_id=workspace_id,
        title=clean_text(body.title, "Post title", min_len=1, max_len=160),
        platform=platform,
        format="single",
        status=status,
        scheduled_at=(body.scheduled_at or "").strip() or None,
        caption=body.caption or "",
        hashtags=[h.strip()[:40] for h in body.hashtags if h.strip()][:20],
        content_pillar=body.content_pillar if body.content_pillar in {"tips", "promo", "proof", "bts", "engagement"} else None,
        aspect_ratio="4:5",
        slides=[],
        created_at=now,
        updated_at=now,
    )
    fill(db, post, body)
    _guard_post(db, post)
    db.add(post)
    db.commit()
    return _ser_post(post)


@router.patch("/social/posts/{post_id}")
def update_social_post(
    post_id: str,
    body: SocialPostPatchRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    post = db.get(SocialPost, post_id)
    if not post:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Post not found"})
    require_editor_ctx(db, user, post.workspace_id)
    if body.title is not None:
        post.title = clean_text(body.title, "Post title", min_len=1, max_len=160)
    if body.platform in {"instagram", "tiktok", "facebook", "linkedin"}:
        post.platform = body.platform
    if body.status in {"idea", "draft", "needs_review", "approved", "scheduled", "published", "failed"}:
        post.status = body.status
    if body.scheduled_at is not None:
        post.scheduled_at = body.scheduled_at.strip() or None
    if body.caption is not None:
        post.caption = body.caption
    if body.hashtags is not None:
        post.hashtags = [h.strip()[:40] for h in body.hashtags if h.strip()][:20]
    if body.review_note is not None:
        post.review_note = body.review_note.strip() or None
    if body.content_pillar is not None:
        post.content_pillar = body.content_pillar if body.content_pillar in {"tips", "promo", "proof", "bts", "engagement"} else None
    fill(db, post, body)
    post.updated_at = utc_now_iso()
    _guard_post(db, post)
    db.commit()
    return _ser_post(post)


@router.delete("/social/posts/{post_id}")
def delete_social_post(
    post_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    post = db.get(SocialPost, post_id)
    if not post:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Post not found"})
    require_editor_ctx(db, user, post.workspace_id)
    db.delete(post)
    db.commit()
    return {"ok": True}


@router.get("/workspaces/{workspace_id}/social/plan")
def get_posting_plan(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_member_ctx(db, user, workspace_id)
    row = db.scalar(select(SocialPostingPlan).where(SocialPostingPlan.workspace_id == workspace_id))
    if not row:
        return {
            "timezone": "Asia/Jakarta",
            "weekly_targets": {"instagram": 3, "tiktok": 2, "facebook": 1, "linkedin": 1},
            "pillar_mix": {"tips": 35, "promo": 20, "proof": 20, "bts": 15, "engagement": 10},
            "preferred_hours": None,
        }
    return {
        "timezone": row.timezone,
        "weekly_targets": row.weekly_targets,
        "pillar_mix": row.pillar_mix,
        "preferred_hours": row.preferred_hours,
        "reminders": row.reminders,
        "updated_at": row.updated_at,
    }


@router.put("/workspaces/{workspace_id}/social/plan")
def put_posting_plan(
    workspace_id: str,
    body: PostingPlanPutRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    row = db.scalar(select(SocialPostingPlan).where(SocialPostingPlan.workspace_id == workspace_id))
    now = utc_now_iso()
    if not row:
        row = SocialPostingPlan(
            workspace_id=workspace_id,
            timezone=body.timezone,
            weekly_targets=body.weekly_targets,
            pillar_mix=body.pillar_mix,
            preferred_hours=body.preferred_hours,
            updated_at=now,
        )
        db.add(row)
    else:
        row.timezone = body.timezone
        row.weekly_targets = body.weekly_targets
        row.pillar_mix = body.pillar_mix
        row.preferred_hours = body.preferred_hours
        row.updated_at = now
    fill(db, row, body)
    db.commit()
    return {"timezone": row.timezone, "weekly_targets": row.weekly_targets, "pillar_mix": row.pillar_mix,
            "preferred_hours": row.preferred_hours, "reminders": row.reminders, "updated_at": row.updated_at}


@router.get("/workspaces/{workspace_id}/social/custom-templates")
def list_custom_templates(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(select(SocialCustomTemplate).where(SocialCustomTemplate.workspace_id == workspace_id)).all()
    return [shown(r, _TEMPLATE_SHOWN) for r in rows]


@router.post("/workspaces/{workspace_id}/social/custom-templates", status_code=201)
def create_custom_template(
    workspace_id: str,
    body: CustomTemplateCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    row = SocialCustomTemplate(
        workspace_id=workspace_id,
        name=clean_text(body.name, "Name", min_len=1, max_len=120),
        category=body.category,
        aspect_ratio=body.aspect_ratio if body.aspect_ratio in {"1:1", "4:5", "9:16", "16:9"} else "4:5",
        default_background_color=body.default_background_color,
        default_text_color=body.default_text_color,
        default_accent_color=body.default_accent_color,
    )
    fill(db, row, body)
    db.add(row)
    db.commit()
    return shown(row, _TEMPLATE_SHOWN)


@router.get("/workspaces/{workspace_id}/social/style-references")
def list_style_refs(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(select(SocialStyleReference).where(SocialStyleReference.workspace_id == workspace_id)).all()
    return [shown(r, _STYLE_SHOWN) for r in rows]


@router.post("/workspaces/{workspace_id}/social/style-references", status_code=201)
def create_style_ref(
    workspace_id: str,
    body: StyleRefCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    row = SocialStyleReference(
        workspace_id=workspace_id,
        name=clean_text(body.name, "Name", min_len=1, max_len=120),
        source_type="pinterest_url" if body.source_type == "pinterest_url" else "upload",
        source_url=sanitize_safe_public_url(body.source_url),
        palette=body.palette or {"backgroundColor": "#f4f6f9", "textColor": "#0b1020", "accentColor": "#2563eb"},
        vibe=body.vibe,
        typography_style=body.typography_style,
        layout_notes=body.layout_notes,
    )
    fill(db, row, body)
    db.add(row)
    db.commit()
    return shown(row, _STYLE_SHOWN)


# --- Social Review Links (Private Manage + Public Client Review) ---

def _posts_in_review_scope(posts: list[SocialPost], link: SocialReviewLink) -> list[SocialPost]:
    link_dict = {
        "campaign_id": link.campaign_id,
        "include_ideas": link.include_ideas,
        "start_date": link.start_date,
        "end_date": link.end_date,
    }
    return [
        p
        for p in posts
        if is_post_in_review_link_scope(
            {
                "status": p.status,
                "campaign_id": p.campaign_id,
                "scheduled_at": p.scheduled_at,
                "published_at": p.published_at,
            },
            link_dict,
        )
    ]


@router.get("/workspaces/{workspace_id}/social/review-links")
def list_review_links(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(SocialReviewLink)
        .where(SocialReviewLink.workspace_id == workspace_id)
        .order_by(SocialReviewLink.created_at.desc())
    ).all()
    if not rows:
        return []
    now = utc_now_iso()
    posts = db.scalars(
        select(SocialPost).where(SocialPost.workspace_id == workspace_id)
    ).all()
    serialized_by_id = {p.id: _ser_post(p) for p in posts}
    campaign_names = {
        cid: name
        for cid, name in db.execute(
            select(MarketingCampaign.id, MarketingCampaign.name).where(
                MarketingCampaign.workspace_id == workspace_id
            )
        ).all()
    }
    result = []
    for r in rows:
        is_revoked = bool(r.revoked_at)
        is_expired = (not is_revoked) and (r.expires_at < now)
        is_active = (not is_revoked) and (not is_expired)
        scoped = [serialized_by_id[p.id] for p in _posts_in_review_scope(posts, r)]
        result.append(
            {
                "id": r.id,
                "title": r.title,
                "token_prefix": r.token_prefix,
                "campaign_id": r.campaign_id,
                "campaign_name": campaign_names.get(r.campaign_id) if r.campaign_id else None,
                "include_ideas": r.include_ideas,
                "start_date": r.start_date,
                "end_date": r.end_date,
                "expires_at": r.expires_at,
                "revoked_at": r.revoked_at,
                "is_revoked": is_revoked,
                "is_expired": is_expired,
                "is_active": is_active,
                "created_at": r.created_at,
                "counts": compute_review_counts(scoped),
            }
        )
    return result


@router.post("/workspaces/{workspace_id}/social/review-links", status_code=201)
def create_review_link(
    workspace_id: str,
    body: ReviewLinkCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_editor_ctx(db, user, workspace_id)
    start_date = validate_day_key(body.start_date) if body.start_date else None
    end_date = validate_day_key(body.end_date) if body.end_date else None
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Start date must be before end date"})
    active_links = db.scalars(
        select(SocialReviewLink).where(
            SocialReviewLink.workspace_id == workspace_id,
            SocialReviewLink.revoked_at.is_(None),
        )
    ).all()
    if len(active_links) >= 25:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Revoke an older review link first"})
    raw_token = secrets.token_urlsafe(24)
    now = utc_now_iso()
    expires_at = (datetime.now(timezone.utc) + timedelta(days=body.expiry_days)).isoformat()
    link = SocialReviewLink(
        workspace_id=workspace_id,
        title=clean_text(body.title, "Share link title", min_len=1, max_len=120),
        token_hash=sha256_hex(raw_token),
        token_prefix=raw_token[:8],
        campaign_id=body.campaign_id,
        start_date=start_date,
        end_date=end_date,
        include_ideas=body.include_ideas,
        expires_at=expires_at,
        created_by=user.id,
        created_at=now,
        updated_at=now,
    )
    posts = db.scalars(
        select(SocialPost).where(SocialPost.workspace_id == workspace_id)
    ).all()
    matched_post_count = len(_posts_in_review_scope(posts, link))
    db.add(link)
    db.commit()
    return {
        "id": link.id,
        "link_id": link.id,
        "title": link.title,
        "token": raw_token,
        "token_prefix": link.token_prefix,
        "expires_at": link.expires_at,
        "public_path": f"/review/{raw_token}",
        "matched_post_count": matched_post_count,
    }


@router.post("/social/review-links/{link_id}/revoke")
def revoke_review_link(
    link_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    link = db.get(SocialReviewLink, link_id)
    if not link:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Review link not found"})
    require_editor_ctx(db, user, link.workspace_id)
    link.revoked_at = utc_now_iso()
    link.updated_at = utc_now_iso()
    db.commit()
    return {"ok": True}


def _resolve_valid_review_link(db: Session, token: str) -> SocialReviewLink:
    if not token or len(token) < 16 or len(token) > 128:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Invalid review link"})
    link = db.scalar(select(SocialReviewLink).where(SocialReviewLink.token_hash == sha256_hex(token)))
    if not link or link.revoked_at or link.expires_at < utc_now_iso():
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "This review link is expired or revoked"})
    return link


@router.get("/public/calendar-review/{token}")
def get_public_calendar_review(token: str, db: Session = Depends(get_db)) -> dict:
    link = _resolve_valid_review_link(db, token)
    ws = db.get(Workspace, link.workspace_id)
    posts = db.scalars(
        select(SocialPost).where(SocialPost.workspace_id == link.workspace_id)
    ).all()
    scoped = _posts_in_review_scope(posts, link)
    serialized = [_ser_post(p) for p in scoped]
    return {
        "title": link.title,
        "workspace_name": ws.name if ws else "Workspace",
        "expires_at": link.expires_at,
        "counts": compute_review_counts(serialized),
        "posts": serialized,
    }


@router.post("/public/calendar-review/{token}/posts/{post_id}/review", dependencies=[Depends(limit_visitor("tinjauan", 60, 10))])
def submit_public_post_review(
    token: str,
    post_id: str,
    body: PublicReviewActionRequest,
    db: Session = Depends(get_db),
) -> dict:
    link = _resolve_valid_review_link(db, token)
    post = db.get(SocialPost, post_id)
    if not post or post.workspace_id != link.workspace_id:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Post not found"})
    if body.decision not in {"approve", "request_changes"}:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid decision"})
    reviewer = clean_text(body.reviewer_name, "Reviewer name", min_len=1, max_len=120)
    now = utc_now_iso()
    post.reviewed_by_name = reviewer
    post.reviewed_at = now
    if body.decision == "approve":
        post.status = "approved"
        _guard_post(db, post)
        post.review_note = (body.note or "").strip() or None
    else:
        post.status = "needs_review"
        post.review_note = clean_text(body.note or "Please revise this post", "Note", min_len=1, max_len=600)
    post.updated_at = now
    db.add(
        DecisionLineage(
            workspace_id=link.workspace_id,
            actor_name=f"{reviewer} (Client Review)",
            action=f"client_review_{body.decision}",
            summary=f"{post.title}: {body.decision}"[:240],
            outcome="allowed",
            result_note=post.review_note,
        )
    )
    db.commit()
    return _ser_post(post)


# --- Landing Pages (Private CRUD + Public Snapshot View) ---

def _free_slug(db: Session, wanted: str, business: str, page_id: str | None = None) -> str:
    base = build_business_prefixed_landing_slug(wanted, business)
    slug, attempt = base, 2
    while db.scalar(select(LandingPage.id).where(LandingPage.slug == slug, LandingPage.id != (page_id or ""))):
        slug = append_numeric_slug_suffix(base, attempt)
        attempt += 1
    return slug


@router.get("/workspaces/{workspace_id}/landing-pages")
def list_landing_pages(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member_ctx(db, user, workspace_id)
    rows = db.scalars(
        select(LandingPage)
        .where(LandingPage.workspace_id == workspace_id)
        .order_by(LandingPage.updated_at.desc())
    ).all()
    return [_ser_page(pg) for pg in rows]


@router.post("/workspaces/{workspace_id}/landing-pages", status_code=201)
def create_landing_page(
    workspace_id: str,
    body: LandingPageCreateRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_editor_ctx(db, user, workspace_id)
    title = clean_text(body.title, "Page title", min_len=1, max_len=160)
    slug = _free_slug(db, body.slug or title, ctx.workspace.name)
    sanitized = extract_and_sanitize_landing_html_and_css(body.html_content, body.css_content)
    now = utc_now_iso()
    page = LandingPage(
        workspace_id=workspace_id,
        title=title,
        slug=slug,
        status="draft",
        render_mode="html",
        html_content=sanitized["html"],
        css_content=sanitized["css"],
        google_fonts=sanitize_google_fonts(body.google_fonts),
        accent_color=(body.accent_color or "#2563eb")[:32],
        seo_title=(body.seo_title or title)[:160],
        seo_description=(body.seo_description or "").strip()[:320] or None,
        sections=[],
        version_snapshots=[],
        views_count=0,
        created_at=now,
        updated_at=now,
    )
    fill(db, page, body)
    db.add(page)
    db.commit()
    return _ser_page(page)


@router.patch("/landing-pages/{page_id}")
def update_landing_page(
    page_id: str,
    body: LandingPagePatchRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    page = db.get(LandingPage, page_id)
    if not page:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Landing page not found"})
    ctx = require_editor_ctx(db, user, page.workspace_id)
    if body.title is not None:
        page.title = clean_text(body.title, "Page title", min_len=1, max_len=160)
    if body.slug and body.slug != page.slug:
        page.slug = _free_slug(db, body.slug, ctx.workspace.name, page.id)
    if body.html_content is not None or body.css_content is not None:
        sanitized = extract_and_sanitize_landing_html_and_css(
            body.html_content if body.html_content is not None else page.html_content,
            body.css_content if body.css_content is not None else page.css_content,
        )
        page.html_content = sanitized["html"]
        page.css_content = sanitized["css"]
    if body.google_fonts is not None:
        page.google_fonts = sanitize_google_fonts(body.google_fonts)
    if body.accent_color is not None:
        page.accent_color = body.accent_color[:32]
    if body.seo_title is not None:
        page.seo_title = body.seo_title[:160]
    if body.seo_description is not None:
        page.seo_description = body.seo_description[:320]
    fill(db, page, body)
    page.updated_at = utc_now_iso()
    db.commit()
    return _ser_page(page)


@router.post("/landing-pages/{page_id}/unpublish")
def unpublish_landing_page(page_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    page = db.get(LandingPage, page_id)
    if not page:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Landing page not found"})
    require_editor_ctx(db, user, page.workspace_id)
    page.status = "draft"
    page.published_snapshot = None
    page.updated_at = utc_now_iso()
    db.commit()
    return _ser_page(page)


@router.post("/landing-pages/{page_id}/publish")
def publish_landing_page(
    page_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    page = db.get(LandingPage, page_id)
    if not page:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Landing page not found"})
    require_editor_ctx(db, user, page.workspace_id)
    sanitized = extract_and_sanitize_landing_html_and_css(page.html_content, page.css_content)
    assert_public_text(db, page.workspace_id, " \n".join([
        page.title or "", page.seo_title or "", page.seo_description or "", html_text(sanitized["html"]),
        *_slide_texts(page.sections or []), *_slide_texts(page.floating_overlays or [])]))
    now = utc_now_iso()
    page.status = "published"
    page.published_at = now
    page.published_snapshot = {
        "title": page.title,
        "slug": page.slug,
        "htmlContent": sanitized["html"],
        "cssContent": sanitized["css"],
        "accentColor": page.accent_color,
        "googleFonts": page.google_fonts or [],
        "seoTitle": page.seo_title,
        "seoDescription": page.seo_description,
        "shown": shown(page, PUBLIC_PAGE_COLUMNS),
        "publishedAt": now,
    }
    snaps = list(page.version_snapshots or [])
    snaps.append(
        {
            "id": f"v{len(snaps) + 1}",
            "name": f"Published v{len(snaps) + 1}",
            "createdAt": now,
            "title": page.title,
            "htmlContent": sanitized["html"],
            "cssContent": sanitized["css"],
            "googleFonts": page.google_fonts or [],
            "accentColor": page.accent_color,
        }
    )
    page.version_snapshots = snaps[-20:]
    page.updated_at = now
    db.add(
        DecisionLineage(
            workspace_id=page.workspace_id,
            user_id=user.id,
            actor_name=user.name or user.email or "Team Member",
            action="publish_landing_page",
            summary=f"Published landing page /p/{page.slug}"[:240],
            outcome="allowed",
        )
    )
    db.commit()
    return _ser_page(page)


@router.delete("/landing-pages/{page_id}")
def delete_landing_page(
    page_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    page = db.get(LandingPage, page_id)
    if not page:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Landing page not found"})
    require_editor_ctx(db, user, page.workspace_id)
    db.delete(page)
    db.commit()
    return {"ok": True}


@router.get("/public/landing/{slug}")
def get_public_landing_page(slug: str, db: Session = Depends(get_db)) -> dict:
    page = db.scalar(select(LandingPage).where(LandingPage.slug == slug, LandingPage.status == "published"))
    if not page or not page.published_snapshot:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Published landing page not found"})
    page.views_count = (page.views_count or 0) + 1
    db.commit()
    snap = page.published_snapshot
    return {
        "title": snap.get("title") or page.title,
        "slug": page.slug,
        "html_content": snap.get("htmlContent") or "",
        "css_content": snap.get("cssContent") or "",
        "accent_color": snap.get("accentColor") or page.accent_color,
        "google_fonts": snap.get("googleFonts") or [],
        # Hanya isi yang sudah diterbitkan. Perubahan yang masih draf tidak ikut tampil
        "seo_title": snap.get("seoTitle") or snap.get("title") or page.title,
        "seo_description": snap.get("seoDescription"),
        **(snap.get("shown") or {"render_mode": "html", "sections": []}),
        "published_at": snap.get("publishedAt") or page.published_at,
        "views_count": page.views_count,
    }
