"""Workspace CRUD, defaults, module/tab toggles, and presets (convex/workspaces.ts)."""
from copy import deepcopy

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import (
    require_admin_ctx,
    require_member_ctx,
    require_owner_ctx,
    require_user,
)
from app.db.models import (
    CompanyMemory,
    CompanyRule,
    KnowledgeDoc,
    KnowledgeSetting,
    Sop,
    User,
    Workspace,
    WorkspaceMember,
    WorkspaceSetting,
    utc_now_iso,
)
from app.db.models_fase2 import (
    ApprovalQueueItem,
    BusinessDocument,
    LandingPage,
    MarketingBrief,
    MarketingCampaign,
    SocialPost,
)
from app.db.models_fase3 import (
    CrmBooking,
    CrmChatbotWidget,
    CrmCompany,
    CrmContact,
    CrmLeadForm,
    CrmRotatorLink,
    CrmTicket,
)
from app.db.session import get_db
from app.domain.knowledge import DEFAULT_KNOWLEDGE_SETTINGS
from app.domain.validation import clean_text
from app.domain.workspace_settings import (
    DEFAULT_ENABLED_MODULES,
    DEFAULT_ENABLED_TABS,
    WORKSPACE_MODULE_CATALOG,
    WORKSPACE_MODULE_PRESETS,
    apply_tab_toggle,
    is_preset_active,
    is_valid_module_tab_key,
    normalize_enabled_modules,
    normalize_enabled_tabs,
)

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


class CreateWorkspaceRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    industry: str | None = Field(default=None, max_length=120)
    customer_type: str | None = Field(default="b2c")


class UpdateWorkspaceRequest(BaseModel):
    name: str | None = None
    industry: str | None = None
    customer_type: str | None = None
    tab_labels: dict[str, str] | None = None
    enabled_modules: list[str] | None = None


class WorkspaceDefaultsPatch(BaseModel):
    default_model: str | None = None
    default_max_runs_per_day: int | None = None
    default_max_steps_per_run: int | None = None
    billing_company_name: str | None = None
    billing_email: str | None = None
    billing_tax_id: str | None = None
    billing_address: str | None = None
    business_whatsapp: str | None = None


class ModulesPutRequest(BaseModel):
    enabled_modules: dict[str, bool]


class ModuleToggleRequest(BaseModel):
    module_key: str
    enabled: bool


class TabToggleRequest(BaseModel):
    module_key: str
    tab_key: str
    enabled: bool


class PresetApplyRequest(BaseModel):
    preset_key: str


class DismissGuideRequest(BaseModel):
    area_key: str


def _get_or_create_settings(db: Session, workspace_id: str) -> WorkspaceSetting:
    row = db.scalar(select(WorkspaceSetting).where(WorkspaceSetting.workspace_id == workspace_id))
    if not row:
        row = WorkspaceSetting(
            workspace_id=workspace_id,
            default_model="lite",
            default_max_runs_per_day=100,
            default_max_steps_per_run=8,
            enabled_modules=deepcopy(DEFAULT_ENABLED_MODULES),
            enabled_tabs=deepcopy(DEFAULT_ENABLED_TABS),
            dismissed_area_guides=[],
        )
        db.add(row)
        db.flush()
    return row


def _serialize_workspace(ws: Workspace, role: str) -> dict:
    return {
        "id": ws.id,
        "name": ws.name,
        "owner_id": ws.owner_id,
        "industry": ws.industry,
        "customer_type": ws.customer_type,
        "role": role,
        "tab_labels": ws.tab_labels or {},
        "enabled_modules": ws.enabled_modules,
        "suspended_at": ws.suspended_at,
        "suspended_reason": ws.suspended_reason,
        "created_at": ws.created_at,
    }


def _serialize_settings(row: WorkspaceSetting) -> dict:
    mods = normalize_enabled_modules(row.enabled_modules)
    tabs = normalize_enabled_tabs(row.enabled_tabs)
    return {
        "default_model": row.default_model,
        "default_max_runs_per_day": row.default_max_runs_per_day,
        "default_max_steps_per_run": row.default_max_steps_per_run,
        "billing_company_name": row.billing_company_name,
        "billing_email": row.billing_email,
        "billing_tax_id": row.billing_tax_id,
        "billing_address": row.billing_address,
        "business_whatsapp": row.business_whatsapp,
        "enabled_modules": mods,
        "enabled_tabs": tabs,
        "dismissed_area_guides": list(row.dismissed_area_guides or []),
        "module_catalog": WORKSPACE_MODULE_CATALOG,
        "active_presets": {
            key: is_preset_active(mods, tabs, key) for key in WORKSPACE_MODULE_PRESETS
        },
    }


@router.get("")
def list_mine(user: User = Depends(require_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.execute(
        select(Workspace, WorkspaceMember.role)
        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
        .where(WorkspaceMember.user_id == user.id, Workspace.deleted_at.is_(None))
        .order_by(Workspace.created_at.desc())
    ).all()
    return [_serialize_workspace(ws, role) for ws, role in rows]


@router.post("", status_code=201)
def create_workspace(
    body: CreateWorkspaceRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    name = clean_text(body.name, "Workspace name", min_len=1, max_len=120)
    ctype = body.customer_type if body.customer_type in {"b2c", "b2b", "both"} else "b2c"
    ws = Workspace(
        name=name,
        owner_id=user.id,
        industry=(body.industry or "").strip()[:120] or None,
        customer_type=ctype,
    )
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))
    db.add(
        WorkspaceSetting(
            workspace_id=ws.id,
            default_model="lite",
            default_max_runs_per_day=100,
            default_max_steps_per_run=8,
            enabled_modules=deepcopy(DEFAULT_ENABLED_MODULES),
            enabled_tabs=deepcopy(DEFAULT_ENABLED_TABS),
            dismissed_area_guides=[],
        )
    )
    db.add(KnowledgeSetting(workspace_id=ws.id, **DEFAULT_KNOWLEDGE_SETTINGS))
    db.commit()
    return _serialize_workspace(ws, "owner")


@router.get("/{workspace_id}")
def get_workspace(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_member_ctx(db, user, workspace_id)
    docs_count = db.scalar(select(func.count(KnowledgeDoc.id)).where(KnowledgeDoc.workspace_id == workspace_id)) or 0
    memories_count = db.scalar(select(func.count(CompanyMemory.id)).where(CompanyMemory.workspace_id == workspace_id)) or 0
    rules_count = db.scalar(select(func.count(CompanyRule.id)).where(CompanyRule.workspace_id == workspace_id)) or 0
    sops_count = db.scalar(select(func.count(Sop.id)).where(Sop.workspace_id == workspace_id)) or 0
    members_count = db.scalar(select(func.count(WorkspaceMember.id)).where(WorkspaceMember.workspace_id == workspace_id)) or 0
    campaigns_count = db.scalar(select(func.count(MarketingCampaign.id)).where(MarketingCampaign.workspace_id == workspace_id)) or 0
    briefs_count = db.scalar(select(func.count(MarketingBrief.id)).where(MarketingBrief.workspace_id == workspace_id)) or 0
    social_posts_count = db.scalar(select(func.count(SocialPost.id)).where(SocialPost.workspace_id == workspace_id)) or 0
    landing_pages_count = db.scalar(select(func.count(LandingPage.id)).where(LandingPage.workspace_id == workspace_id)) or 0
    documents_count = db.scalar(select(func.count(BusinessDocument.id)).where(BusinessDocument.workspace_id == workspace_id)) or 0
    pending_approvals_count = db.scalar(
        select(func.count(ApprovalQueueItem.id)).where(
            ApprovalQueueItem.workspace_id == workspace_id,
            ApprovalQueueItem.status == "pending",
        )
    ) or 0
    contacts_count = db.scalar(select(func.count(CrmContact.id)).where(CrmContact.workspace_id == workspace_id)) or 0
    companies_count = db.scalar(select(func.count(CrmCompany.id)).where(CrmCompany.workspace_id == workspace_id)) or 0
    tickets_count = db.scalar(select(func.count(CrmTicket.id)).where(CrmTicket.workspace_id == workspace_id)) or 0
    escalated_tickets_count = db.scalar(
        select(func.count(CrmTicket.id)).where(
            CrmTicket.workspace_id == workspace_id,
            CrmTicket.stage == "escalated_human",
        )
    ) or 0
    bookings_count = db.scalar(select(func.count(CrmBooking.id)).where(CrmBooking.workspace_id == workspace_id)) or 0
    lead_forms_count = db.scalar(select(func.count(CrmLeadForm.id)).where(CrmLeadForm.workspace_id == workspace_id)) or 0
    rotators_count = db.scalar(select(func.count(CrmRotatorLink.id)).where(CrmRotatorLink.workspace_id == workspace_id)) or 0
    chatbots_count = db.scalar(select(func.count(CrmChatbotWidget.id)).where(CrmChatbotWidget.workspace_id == workspace_id)) or 0
    payload = _serialize_workspace(ctx.workspace, ctx.membership.role)
    payload["stats"] = {
        "knowledge_docs": docs_count,
        "company_memories": memories_count,
        "company_rules": rules_count,
        "sops": sops_count,
        "members": members_count,
        "campaigns": campaigns_count,
        "briefs": briefs_count,
        "social_posts": social_posts_count,
        "landing_pages": landing_pages_count,
        "business_documents": documents_count,
        "pending_approvals": pending_approvals_count,
        "contacts": contacts_count,
        "companies": companies_count,
        "tickets": tickets_count,
        "escalated_tickets": escalated_tickets_count,
        "bookings": bookings_count,
        "lead_forms": lead_forms_count,
        "rotator_links": rotators_count,
        "chatbots": chatbots_count,
    }
    return payload


@router.patch("/{workspace_id}")
def update_workspace(
    workspace_id: str,
    body: UpdateWorkspaceRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_admin_ctx(db, user, workspace_id)
    if body.name is not None:
        if ctx.membership.role != "owner":
            raise HTTPException(
                status_code=403,
                detail={"code": "FORBIDDEN", "message": "Only the workspace owner can rename the workspace"},
            )
        ctx.workspace.name = clean_text(body.name, "Workspace name", min_len=1, max_len=120)
    if body.industry is not None:
        ctx.workspace.industry = body.industry.strip()[:120] or None
    if body.customer_type is not None:
        if body.customer_type not in {"b2c", "b2b", "both"}:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid customer type"})
        ctx.workspace.customer_type = body.customer_type
    if body.tab_labels is not None:
        ctx.workspace.tab_labels = {str(k)[:40]: str(v)[:60] for k, v in body.tab_labels.items()}
    if body.enabled_modules is not None:
        ctx.workspace.enabled_modules = [str(key)[:40] for key in body.enabled_modules][:60]
    db.commit()
    return _serialize_workspace(ctx.workspace, ctx.membership.role)


@router.delete("/{workspace_id}")
def delete_workspace(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    ctx = require_owner_ctx(db, user, workspace_id)
    ctx.workspace.deleted_at = utc_now_iso()
    ctx.workspace.deleted_by = user.id
    db.commit()
    return {"ok": True}


@router.get("/{workspace_id}/settings")
def get_defaults(
    workspace_id: str,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_member_ctx(db, user, workspace_id)
    row = _get_or_create_settings(db, workspace_id)
    db.commit()
    return _serialize_settings(row)


@router.patch("/{workspace_id}/settings")
def save_defaults(
    workspace_id: str,
    body: WorkspaceDefaultsPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_admin_ctx(db, user, workspace_id)
    row = _get_or_create_settings(db, workspace_id)
    if body.default_model is not None:
        if body.default_model not in {"lite", "pro"}:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid default model"})
        row.default_model = body.default_model
    if body.default_max_runs_per_day is not None:
        row.default_max_runs_per_day = max(1, min(10_000, int(body.default_max_runs_per_day)))
    if body.default_max_steps_per_run is not None:
        row.default_max_steps_per_run = max(1, min(50, int(body.default_max_steps_per_run)))
    for field in ("billing_company_name", "billing_email", "billing_tax_id", "billing_address", "business_whatsapp"):
        val = getattr(body, field)
        if val is not None:
            setattr(row, field, val.strip()[:400] or None)
    db.commit()
    return _serialize_settings(row)


@router.put("/{workspace_id}/modules")
def set_modules(
    workspace_id: str, body: ModulesPutRequest, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> dict:
    require_admin_ctx(db, user, workspace_id)
    row = _get_or_create_settings(db, workspace_id)
    row.enabled_modules = normalize_enabled_modules({**(row.enabled_modules or {}), **body.enabled_modules})
    db.commit()
    return _serialize_settings(row)


@router.post("/{workspace_id}/modules/toggle")
def set_module_enabled(
    workspace_id: str,
    body: ModuleToggleRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_admin_ctx(db, user, workspace_id)
    if body.module_key not in DEFAULT_ENABLED_MODULES:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Unknown module"})
    row = _get_or_create_settings(db, workspace_id)
    mods = normalize_enabled_modules(row.enabled_modules)
    mods[body.module_key] = bool(body.enabled)
    row.enabled_modules = mods
    db.commit()
    return _serialize_settings(row)


@router.post("/{workspace_id}/tabs/toggle")
def set_tab_enabled(
    workspace_id: str,
    body: TabToggleRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_admin_ctx(db, user, workspace_id)
    if not is_valid_module_tab_key(body.module_key, body.tab_key):
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid module tab key"})
    row = _get_or_create_settings(db, workspace_id)
    mods, tabs = apply_tab_toggle(
        normalize_enabled_modules(row.enabled_modules),
        normalize_enabled_tabs(row.enabled_tabs),
        body.module_key,
        body.tab_key,
        body.enabled,
    )
    row.enabled_modules = mods
    row.enabled_tabs = tabs
    db.commit()
    return _serialize_settings(row)


@router.post("/{workspace_id}/modules/preset")
def apply_module_preset(
    workspace_id: str,
    body: PresetApplyRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_admin_ctx(db, user, workspace_id)
    preset = WORKSPACE_MODULE_PRESETS.get(body.preset_key)
    if not preset:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Unknown preset"})
    row = _get_or_create_settings(db, workspace_id)
    row.enabled_modules = deepcopy(preset["enabledModules"])
    row.enabled_tabs = deepcopy(preset["enabledTabs"])
    db.commit()
    return _serialize_settings(row)


@router.post("/{workspace_id}/guides/dismiss")
def dismiss_area_guide(
    workspace_id: str,
    body: DismissGuideRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    require_member_ctx(db, user, workspace_id)
    row = _get_or_create_settings(db, workspace_id)
    key = clean_text(body.area_key, "Area key", min_len=1, max_len=60)
    guides = list(row.dismissed_area_guides or [])
    if key not in guides:
        guides.append(key)
    row.dismissed_area_guides = guides
    db.commit()
    return {"dismissed_area_guides": guides}
