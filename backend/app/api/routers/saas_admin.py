"""Fase 5 API router: Platform Super Admin, Encrypted Secret Vault, Catalog, Orders, Audit Logs & Builder Gaps."""
import os
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_member_ctx, require_user
from app.db.base import new_id
from app.db.models import User, Workspace, WorkspaceMember
from app.db.models_fase4_5 import (
    Agent,
    BuilderGapTicket,
    RoomMessage,
    SaasAdminUser,
    SaasAuditLog,
    SaasBusinessMeta,
    SaasCreditPack,
    SaasOrder,
    SaasPlan,
    SaasPlatformSecret,
    SaasPlatformSettings,
    WorkspaceChannel,
    utc_now_iso,
)
from app.db.session import get_db
from app.config import get_settings
from app.domain.ai_runtime import DEFAULT_FAST_MODEL, DEFAULT_REASONING_MODEL, list_available_models
from app.domain.secret_vault import (
    ALLOWED_SECRET_KEYS,
    SAAS_SECRET_CATALOG,
    encrypt_secret,
    mask_secret,
)

router = APIRouter(tags=["fase5-saas-admin"])

DEFAULT_SETTINGS: dict[str, Any] = {
    "brandName": "Flowkestra",
    "currency": "USD",
    "currencySymbol": "$",
    "currencyPosition": "prefix",
    "taxPct": 0,
    "publicSignupsEnabled": True,
    "defaultTrialDays": 14,
    "gracePeriodDays": 3,
    "bankAccounts": [],
    "supportEmail": "support@flowkestra.app",
    "supportWhatsapp": "",
    "defaultFastModel": DEFAULT_FAST_MODEL,
    "defaultReasoningModel": DEFAULT_REASONING_MODEL,
    "smtpHost": "",
    "smtpPort": 587,
    "smtpEncryption": "tls",
    "smtpUsername": "",
    "smtpFrom": "",
    "smtpFromName": "Flowkestra",
    "notifyOnNewSignup": True,
    "notifyOnOrderPending": True,
}

DEFAULT_PLANS = [
    {
        "slug": "free",
        "name": "Free",
        "tagline": "Starter sandbox for solo builders.",
        "monthly_cents": 0,
        "yearly_monthly_cents": 0,
        "trial_days": 0,
        "included_credits": 100,
        "limits_json": {"agents": 2, "members": 2, "knowledgeDocs": 10, "messagesPerMonth": 250},
        "features_json": ["2 AI agents", "Basic CRM & forms", "Community support"],
        "highlight": False,
        "sort_order": 1,
    },
    {
        "slug": "pro",
        "name": "Pro",
        "tagline": "Full-funnel automation for growing SMEs.",
        "monthly_cents": 4900,
        "yearly_monthly_cents": 3900,
        "trial_days": 14,
        "included_credits": 2000,
        "limits_json": {"agents": 10, "members": 10, "knowledgeDocs": 200, "messagesPerMonth": 5000},
        "features_json": ["10 AI agents", "Marketing & Creative Suite", "WhatsApp Channels"],
        "highlight": True,
        "sort_order": 2,
    },
    {
        "slug": "team",
        "name": "Team",
        "tagline": "Multi-department orchestration for scaling brands.",
        "monthly_cents": 14900,
        "yearly_monthly_cents": 11900,
        "trial_days": 14,
        "included_credits": 15000,
        "limits_json": {"agents": 50, "members": 30, "knowledgeDocs": 1000, "messagesPerMonth": 30000},
        "features_json": ["50 AI agents", "Governance & Audits", "Priority support"],
        "highlight": False,
        "sort_order": 3,
    },
    {
        "slug": "enterprise",
        "name": "Enterprise",
        "tagline": "Custom SLAs, isolation, and dedicated support.",
        "monthly_cents": None,
        "yearly_monthly_cents": None,
        "trial_days": 14,
        "included_credits": 50000,
        "limits_json": {"agents": None, "members": None, "knowledgeDocs": None, "messagesPerMonth": None},
        "features_json": ["Unlimited agents", "Custom integrations", "Dedicated SLA"],
        "highlight": False,
        "sort_order": 4,
    },
]

DEFAULT_PACKS = [
    {"name": "Starter Pack", "credits": 2500, "price_cents": 1900, "sort_order": 1},
    {"name": "Growth Pack", "credits": 10000, "price_cents": 5900, "sort_order": 2},
    {"name": "Scale Pack", "credits": 50000, "price_cents": 22900, "sort_order": 3},
]


def _get_settings(db: Session) -> dict[str, Any]:
    row = db.get(SaasPlatformSettings, "default")
    saved = row.settings_json if row and isinstance(row.settings_json, dict) else {}
    return {
        **DEFAULT_SETTINGS,
        **saved,
        "bankAccounts": saved.get("bankAccounts") if isinstance(saved.get("bankAccounts"), list) else [],
    }


def _log_audit(db: Session, action: str, summary: str, target_id: str = "platform", admin_email: str = "system") -> None:
    db.add(
        SaasAuditLog(
            id=new_id(),
            action=action,
            admin_email=admin_email,
            summary=summary,
            target_id=target_id,
            created_at=utc_now_iso(),
        )
    )
    db.commit()


def _may_claim(user: User) -> bool:
    """Only the address in ADMIN_EMAIL may become the first admin, never simply the first visitor."""
    allowed = get_settings().admin_email
    return bool(allowed) and (user.email or "").lower() == allowed


def _require_platform_admin(user: User = Depends(require_user), db: Session = Depends(get_db)) -> SaasAdminUser:
    admin = db.scalar(select(SaasAdminUser).where(func.lower(SaasAdminUser.email) == (user.email or "").lower()))
    if not admin:
        raise HTTPException(
            status_code=403,
            detail={"code": "ADMIN_REQUIRED", "message": "Platform Super Admin access required"},
        )
    return admin


def _ensure_catalog(db: Session) -> tuple[list[SaasPlan], list[SaasCreditPack]]:
    plans = db.scalars(select(SaasPlan).order_by(SaasPlan.sort_order.asc())).all()
    if not plans:
        now = utc_now_iso()
        for p in DEFAULT_PLANS:
            db.add(SaasPlan(id=f"plan_{p['slug']}", updated_at=now, is_active=True, is_public=True, **p))
        db.commit()
        plans = db.scalars(select(SaasPlan).order_by(SaasPlan.sort_order.asc())).all()
    packs = db.scalars(select(SaasCreditPack).order_by(SaasCreditPack.sort_order.asc())).all()
    if not packs:
        now = utc_now_iso()
        for pk in DEFAULT_PACKS:
            db.add(SaasCreditPack(id=new_id(), updated_at=now, is_active=True, is_public=True, **pk))
        db.commit()
        packs = db.scalars(select(SaasCreditPack).order_by(SaasCreditPack.sort_order.asc())).all()
    return list(plans), list(packs)


def _ser_plan(p: SaasPlan) -> dict[str, Any]:
    return {
        "_id": p.id,
        "slug": p.slug,
        "name": p.name,
        "tagline": p.tagline,
        "monthlyCents": p.monthly_cents,
        "yearlyMonthlyCents": p.yearly_monthly_cents,
        "trialDays": p.trial_days,
        "includedCredits": p.included_credits,
        "limits": p.limits_json if isinstance(p.limits_json, dict) else {},
        "features": p.features_json if isinstance(p.features_json, list) else [],
        "isActive": p.is_active,
        "isPublic": p.is_public,
        "highlight": p.highlight,
        "sortOrder": p.sort_order,
        "updatedAt": p.updated_at,
    }


def _ser_pack(pk: SaasCreditPack) -> dict[str, Any]:
    return {
        "_id": pk.id,
        "name": pk.name,
        "credits": pk.credits,
        "priceCents": pk.price_cents,
        "isActive": pk.is_active,
        "isPublic": pk.is_public,
        "sortOrder": pk.sort_order,
        "updatedAt": pk.updated_at,
    }


def _ser_order(o: SaasOrder) -> dict[str, Any]:
    return {
        "_id": o.id,
        "workspaceId": o.workspace_id,
        "workspaceName": o.workspace_name,
        "ownerName": o.owner_name,
        "ownerEmail": o.owner_email,
        "kind": o.kind,
        "planSlug": o.plan_slug,
        "interval": o.interval,
        "creditsAmount": o.credits_amount,
        "amountCents": o.amount_cents,
        "status": o.status,
        "invoiceNumber": o.invoice_number,
        "referenceCode": o.reference_code,
        "proofNote": o.proof_note,
        "proofUrl": o.proof_url,
        "rejectionReason": o.rejection_reason,
        "createdAt": o.created_at,
        "reviewedAt": o.reviewed_at,
    }


def _build_businesses(db: Session) -> list[dict[str, Any]]:
    workspaces = db.scalars(select(Workspace).order_by(Workspace.created_at.desc())).all()
    out: list[dict[str, Any]] = []
    for ws in workspaces:
        meta = db.get(SaasBusinessMeta, ws.id)
        owner = db.get(User, ws.owner_id) if ws.owner_id else None
        agent_count = db.scalar(select(func.count(Agent.id)).where(Agent.workspace_id == ws.id)) or 0
        member_count = db.scalar(select(func.count(WorkspaceMember.id)).where(WorkspaceMember.workspace_id == ws.id)) or 0
        channel_count = db.scalar(select(func.count(WorkspaceChannel.id)).where(WorkspaceChannel.workspace_id == ws.id)) or 0
        msg_count = db.scalar(select(func.count(RoomMessage.id)).where(RoomMessage.workspace_id == ws.id, RoomMessage.sender_type == "agent")) or 0
        out.append({
            "_id": ws.id,
            "workspaceId": ws.id,
            "name": ws.name,
            "planSlug": meta.plan_slug if meta else "pro",
            "status": "suspended" if ws.suspended_at else (meta.status if meta else "active"),
            "ownerName": (meta.owner_name if meta and meta.owner_name else (owner.name if owner else "Owner")) or "Owner",
            "ownerEmail": (meta.owner_email if meta and meta.owner_email else (owner.email if owner else "")) or "",
            "ownerPhone": (meta.owner_phone if meta and meta.owner_phone else "") or "",
            "creditBalance": int(meta.credit_balance) if meta else 10000,
            "lifetimeSpent": int(meta.lifetime_spent) if meta else 0,
            "monthlyAllowance": int(meta.monthly_allowance) if meta else 10000,
            "agentCount": int(agent_count),
            "memberCount": int(member_count),
            "channelCount": int(channel_count),
            "broadcastCount": 0,
            "monthlyMessages": int(msg_count),
            "daysRemaining": meta.days_remaining if meta else 30,
            "endsAt": meta.ends_at if meta else None,
            "createdAt": ws.created_at,
            "deletedAt": ws.deleted_at,
            "suspendedAt": ws.suspended_at,
            "retentionUntil": meta.retention_until if meta else None,
        })
    return out


# ---------------------------------------------------------------------------
# Public Auth Config & Admin Access
# ---------------------------------------------------------------------------

@router.get("/saas/public-auth-config")
def get_public_auth_config(db: Session = Depends(get_db)):
    s = _get_settings(db)
    return {
        "brandName": s.get("brandName") or "Flowkestra",
        "defaultTrialDays": int(s.get("defaultTrialDays") or 14),
        "googleAuthEnabled": False,
        "passwordAuthEnabled": True,
        "allowSignups": bool(s.get("publicSignupsEnabled", True)),
        "waitlistMode": False,
        "requireTerms": True,
    }


@router.get("/saas/admin/access")
def get_admin_access(user: User | None = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user:
        return {"signedIn": False, "isAdmin": False, "canClaimInitialAdmin": False, "email": None}
    total_admins = db.scalar(select(func.count(SaasAdminUser.id))) or 0
    if total_admins == 0:
        return {"signedIn": True, "isAdmin": False, "canClaimInitialAdmin": _may_claim(user), "email": user.email}
    match = db.scalar(select(SaasAdminUser).where(func.lower(SaasAdminUser.email) == (user.email or "").lower()))
    return {"signedIn": True, "isAdmin": bool(match), "canClaimInitialAdmin": False, "email": user.email}


@router.post("/saas/admin/claim")
def claim_initial_admin(user: User = Depends(require_user), db: Session = Depends(get_db)):
    total_admins = db.scalar(select(func.count(SaasAdminUser.id))) or 0
    existing = db.scalar(select(SaasAdminUser).where(func.lower(SaasAdminUser.email) == (user.email or "").lower()))
    if existing:
        return {"ok": True, "email": user.email}
    if total_admins > 0:
        raise HTTPException(
            status_code=403,
            detail={"code": "ADMIN_ALREADY_CLAIMED", "message": "Platform Super Admin has already been claimed"},
        )
    if not _may_claim(user):
        raise HTTPException(
            status_code=403,
            detail={"code": "ADMIN_CLAIM_DENIED", "message": "Akun ini tidak terdaftar sebagai admin platform."},
        )
    db.add(SaasAdminUser(id=new_id(), user_id=user.id, email=(user.email or "").lower(), role="super_admin", created_at=utc_now_iso()))
    db.commit()
    _log_audit(db, "claim_initial_admin", f"Claimed Platform Super Admin for {user.email}", user.email, user.email)
    return {"ok": True, "email": user.email}


# ---------------------------------------------------------------------------
# Settings & Encrypted Secret Vault
# ---------------------------------------------------------------------------

@router.get("/ai/models")
def public_user_list_ai_models(_user: User = Depends(require_user), db: Session = Depends(get_db)):
    return list_available_models(db)


@router.get("/saas/admin/ai-models")
def admin_list_ai_models(_admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    return list_available_models(db)


@router.get("/saas/admin/settings")
def admin_get_settings(_admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    return _get_settings(db)


@router.patch("/saas/admin/settings")
def admin_update_settings(
    body: dict[str, Any],
    admin: SaasAdminUser = Depends(_require_platform_admin),
    db: Session = Depends(get_db),
):
    merged = {**_get_settings(db), **body}
    row = db.get(SaasPlatformSettings, "default")
    if not row:
        row = SaasPlatformSettings(id="default", settings_json=merged, updated_at=utc_now_iso())
        db.add(row)
    else:
        row.settings_json = merged
        row.updated_at = utc_now_iso()
    db.commit()
    _log_audit(db, "update_platform_settings", "Updated platform configuration", "settings", admin.email)
    return {"ok": True, "settings": merged}


class SecretPutBody(BaseModel):
    value: str


@router.get("/saas/admin/secrets")
def admin_list_secrets(_admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    rows = {r.key: r for r in db.scalars(select(SaasPlatformSecret)).all()}
    out = []
    for item in SAAS_SECRET_CATALOG:
        key = item["key"]
        row = rows.get(key)
        env_val = os.environ.get(key, "").strip()
        if row:
            out.append({
                **item,
                "configured": True,
                "source": "vault",
                "maskedHint": row.masked_hint,
                "updatedAt": row.updated_at,
            })
        elif env_val:
            out.append({
                **item,
                "configured": True,
                "source": "env",
                "maskedHint": mask_secret(env_val),
                "updatedAt": None,
            })
        else:
            out.append({
                **item,
                "configured": False,
                "source": "none",
                "maskedHint": None,
                "updatedAt": None,
            })
    return out


@router.put("/saas/admin/secrets/{key}")
def admin_set_secret(
    key: str,
    body: SecretPutBody,
    admin: SaasAdminUser = Depends(_require_platform_admin),
    db: Session = Depends(get_db),
):
    if key not in ALLOWED_SECRET_KEYS:
        raise HTTPException(status_code=400, detail={"code": "INVALID_KEY", "message": "Unsupported secret key"})
    raw = body.value.strip()
    if not raw:
        raise HTTPException(status_code=400, detail={"code": "EMPTY_SECRET", "message": "Secret value cannot be empty"})
    enc = encrypt_secret(raw)
    hint = mask_secret(raw)
    now = utc_now_iso()
    row = db.get(SaasPlatformSecret, key)
    if not row:
        row = SaasPlatformSecret(key=key, encrypted_value=enc, masked_hint=hint, updated_by_email=admin.email, updated_at=now)
        db.add(row)
    else:
        row.encrypted_value = enc
        row.masked_hint = hint
        row.updated_by_email = admin.email
        row.updated_at = now
    db.commit()
    _log_audit(db, "set_platform_secret", f"Configured encrypted secret {key} ({hint})", key, admin.email)
    return {"ok": True, "maskedHint": hint}


@router.delete("/saas/admin/secrets/{key}")
def admin_delete_secret(
    key: str,
    admin: SaasAdminUser = Depends(_require_platform_admin),
    db: Session = Depends(get_db),
):
    row = db.get(SaasPlatformSecret, key)
    if row:
        db.delete(row)
        db.commit()
        _log_audit(db, "remove_platform_secret", f"Removed secret {key}", key, admin.email)
    return {"ok": True}


@router.post("/saas/admin/mail/test")
def admin_send_test_email(
    body: dict[str, Any],
    admin: SaasAdminUser = Depends(_require_platform_admin),
    db: Session = Depends(get_db),
):
    settings = _get_settings(db)
    to = str(body.get("to") or settings.get("supportEmail") or admin.email)
    _log_audit(db, "send_test_email", f"Queued test email to {to}", to, admin.email)
    return {"ok": True, "to": to}


# ---------------------------------------------------------------------------
# Catalog, Dashboard, Telemetry, Businesses, Orders, Audit Logs
# ---------------------------------------------------------------------------

@router.get("/saas/admin/catalog")
def admin_list_catalog(_admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    plans, packs = _ensure_catalog(db)
    return {"plans": [_ser_plan(p) for p in plans], "creditPacks": [_ser_pack(pk) for pk in packs]}


@router.post("/saas/admin/catalog/seed")
def admin_seed_catalog(_admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    _ensure_catalog(db)
    return {"ok": True}


@router.put("/saas/admin/plans")
def admin_upsert_plan(body: dict[str, Any], admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    _ensure_catalog(db)
    plan_id = body.get("planId") or body.get("_id")
    slug = str(body.get("slug") or "custom").strip().lower()
    row = db.get(SaasPlan, plan_id) if plan_id else db.scalar(select(SaasPlan).where(SaasPlan.slug == slug))
    if not row:
        row = SaasPlan(id=plan_id or f"plan_{slug}_{new_id()[:6]}", slug=slug, name=body.get("name") or slug.title())
        db.add(row)
    for src, attr in (
        ("name", "name"),
        ("tagline", "tagline"),
        ("monthlyCents", "monthly_cents"),
        ("yearlyMonthlyCents", "yearly_monthly_cents"),
        ("trialDays", "trial_days"),
        ("includedCredits", "included_credits"),
        ("limits", "limits_json"),
        ("features", "features_json"),
        ("isActive", "is_active"),
        ("isPublic", "is_public"),
        ("highlight", "highlight"),
        ("sortOrder", "sort_order"),
    ):
        if src in body:
            setattr(row, attr, body[src])
    row.updated_at = utc_now_iso()
    db.commit()
    db.refresh(row)
    _log_audit(db, "upsert_plan", f"Saved plan {row.name}", row.id, admin.email)
    return row.id


@router.delete("/saas/admin/plans/{plan_id}")
def admin_delete_plan(plan_id: str, admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    row = db.get(SaasPlan, plan_id)
    if row:
        db.delete(row)
        db.commit()
        _log_audit(db, "delete_plan", f"Deleted plan {plan_id}", plan_id, admin.email)
    return {"ok": True}


@router.put("/saas/admin/credit-packs")
def admin_upsert_pack(body: dict[str, Any], admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    pack_id = body.get("packId") or body.get("_id")
    row = db.get(SaasCreditPack, pack_id) if pack_id else None
    if not row:
        row = SaasCreditPack(id=pack_id or new_id(), name=str(body.get("name") or "Credit Pack"))
        db.add(row)
    for src, attr in (
        ("name", "name"),
        ("credits", "credits"),
        ("priceCents", "price_cents"),
        ("isActive", "is_active"),
        ("isPublic", "is_public"),
        ("sortOrder", "sort_order"),
    ):
        if src in body:
            setattr(row, attr, body[src])
    row.updated_at = utc_now_iso()
    db.commit()
    db.refresh(row)
    _log_audit(db, "upsert_credit_pack", f"Saved credit pack {row.name}", row.id, admin.email)
    return row.id


@router.delete("/saas/admin/credit-packs/{pack_id}")
def admin_delete_pack(pack_id: str, admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    row = db.get(SaasCreditPack, pack_id)
    if row:
        db.delete(row)
        db.commit()
        _log_audit(db, "delete_credit_pack", f"Deleted credit pack {pack_id}", pack_id, admin.email)
    return {"ok": True}


@router.get("/saas/admin/dashboard")
def admin_dashboard(_admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    settings = _get_settings(db)
    plans, _ = _ensure_catalog(db)
    price_map = {p.slug: int(p.monthly_cents or 0) for p in plans}
    businesses = _build_businesses(db)
    active_biz = [b for b in businesses if not b.get("deletedAt")]
    orders = db.scalars(select(SaasOrder).order_by(SaasOrder.created_at.desc())).all()
    pending_orders = [_ser_order(o) for o in orders if o.status == "pending_review"]
    approved_orders = [o for o in orders if o.status == "approved"]
    mrr = sum(price_map.get(b["planSlug"], 0) for b in active_biz if b["status"] == "active" and b["planSlug"] != "free")
    paid_count = sum(1 for b in active_biz if b["status"] == "active" and b["planSlug"] != "free")
    trial_count = sum(1 for b in active_biz if b["status"] == "trialing")
    total_users = db.scalar(select(func.count(User.id))) or 1
    logs = db.scalars(select(SaasAuditLog).order_by(SaasAuditLog.created_at.desc()).limit(10)).all()
    return {
        "settings": settings,
        "kpis": {
            "mrrCents": mrr,
            "arrCents": mrr * 12,
            "totalBusinesses": len(active_biz),
            "activePaidBusinesses": paid_count,
            "trialingBusinesses": trial_count,
            "pendingApprovals": len(pending_orders),
            "totalCreditsBalance": sum(b["creditBalance"] for b in active_biz),
            "totalCreditsSpent": sum(b["lifetimeSpent"] for b in active_biz),
        },
        "revenueBreakdown": {
            "planMrrCents": mrr,
            "planApprovedCents": sum(o.amount_cents for o in approved_orders if o.kind == "plan"),
            "topupApprovedCents": sum(o.amount_cents for o in approved_orders if o.kind == "credit_pack"),
        },
        "funnel": {
            "registeredUsers": int(total_users),
            "withBusiness": len(active_biz),
            "trialing": trial_count,
            "paid": paid_count,
        },
        "pendingOrders": pending_orders,
        "expiringSoon": [],
        "noPlanBusinesses": [
            {"workspaceId": b["workspaceId"], "workspaceName": b["name"], "planSlug": b["planSlug"], "status": b["status"]}
            for b in active_biz
            if b["planSlug"] == "free" or b["status"] == "expired"
        ],
        "newSignups": [
            {"workspaceId": b["workspaceId"], "workspaceName": b["name"], "planSlug": b["planSlug"], "createdAt": b["createdAt"]}
            for b in active_biz[:5]
        ],
        "topBusinesses": [
            {"workspaceId": b["workspaceId"], "workspaceName": b["name"], "planSlug": b["planSlug"], "creditsSpent": b["lifetimeSpent"], "creditBalance": b["creditBalance"]}
            for b in active_biz[:5]
        ],
        "recentAuditLogs": [
            {"_id": l.id, "action": l.action, "adminEmail": l.admin_email, "summary": l.summary, "targetId": l.target_id, "createdAt": l.created_at}
            for l in logs
        ],
    }


@router.get("/saas/admin/growth-charts")
def admin_growth_charts(_admin: SaasAdminUser = Depends(_require_platform_admin)):
    return {
        "dailyRevenue": [],
        "customerGrowth": [],
        "dailyCreditBurn": [],
        "monthMetrics": {
            "revenueThisMonthCents": 0,
            "revenueLastMonthCents": 0,
            "revenueDeltaPct": 0,
            "avgRevenuePerBusinessCents": 0,
            "churnRatePct": 0,
            "churnedThisMonth": 0,
        },
    }


@router.get("/saas/admin/telemetry")
def admin_telemetry(_admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    active_ws = db.scalar(select(func.count(Workspace.id)).where(Workspace.deleted_at.is_(None))) or 0
    total_runs = db.scalar(select(func.count(RoomMessage.id)).where(RoomMessage.sender_type == "agent")) or 0
    return {
        "month": datetime.now(timezone.utc).strftime("%Y-%m"),
        "activeWorkspaces": int(active_ws),
        "totalRuns": int(total_runs),
        "p50Credits": 0,
        "p90Credits": 0,
        "p50Tokens": 0,
        "p90Tokens": 0,
        "proSpendCents": 0,
        "liteSpendCents": 0,
        "proRuns": 0,
        "liteRuns": int(total_runs),
        "imageRuns": 0,
        "totalRetries": 0,
        "retryRatePct": 0,
        "softCapFallbacks": 0,
        "metaPassThroughCents": 0,
        "metaPassThroughMessages": 0,
        "metaPassThroughMarkupCents": 0,
    }


@router.get("/saas/admin/businesses")
def admin_list_businesses(_admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    return _build_businesses(db)


@router.post("/saas/admin/businesses", status_code=201)
def admin_create_business(
    body: dict[str, Any],
    admin: SaasAdminUser = Depends(_require_platform_admin),
    db: Session = Depends(get_db),
):
    now = utc_now_iso()
    ws_id = new_id()
    ws = Workspace(
        id=ws_id,
        name=str(body.get("businessName") or "New Business"),
        owner_id=admin.user_id,
        customer_type="b2c",
        created_at=now,
    )
    db.add(ws)
    db.add(WorkspaceMember(id=new_id(), workspace_id=ws_id, user_id=admin.user_id, role="owner"))
    db.add(
        SaasBusinessMeta(
            workspace_id=ws_id,
            plan_slug=str(body.get("planSlug") or "free"),
            status="active",
            credit_balance=int(body.get("startingCredits") or 500),
            owner_name=body.get("ownerName"),
            owner_email=body.get("ownerEmail"),
            owner_phone=body.get("ownerPhone"),
            updated_at=now,
        )
    )
    db.commit()
    _log_audit(db, "create_business", f"Created business {ws.name}", ws_id, admin.email)
    return {"workspaceId": ws_id}


@router.get("/saas/admin/businesses/{workspace_id}/health")
def admin_business_health(workspace_id: str, _admin: SaasAdminUser = Depends(_require_platform_admin)):
    return {
        "tickets": {"open": 0, "pending": 0, "resolved": 0},
        "conversationsThisMonth": 0,
        "dailyCreditBurn": [],
        "totalCredits30d": 0,
        "totalRuns30d": 0,
    }


@router.patch("/saas/admin/businesses/{workspace_id}")
def admin_update_business(
    workspace_id: str,
    body: dict[str, Any],
    admin: SaasAdminUser = Depends(_require_platform_admin),
    db: Session = Depends(get_db),
):
    ws = db.get(Workspace, workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Workspace not found"})
    meta = db.get(SaasBusinessMeta, workspace_id)
    if not meta:
        meta = SaasBusinessMeta(workspace_id=workspace_id)
        db.add(meta)
    action = str(body.get("action") or "update")
    if action == "override_subscription":
        meta.plan_slug = str(body.get("planSlug") or meta.plan_slug)
        meta.status = str(body.get("status") or "active")
        _log_audit(db, "update_subscription", f"Updated plan to {meta.plan_slug}", workspace_id, admin.email)
    elif action == "adjust_credits":
        delta = int(body.get("delta") or body.get("amount") or 0)
        meta.credit_balance = max(0, int(meta.credit_balance) + delta)
        _log_audit(db, "adjust_credits", f"Adjusted credits by {delta:+d}", workspace_id, admin.email)
    elif action == "toggle_suspended":
        suspended = bool(body.get("suspended"))
        ws.suspended_at = utc_now_iso() if suspended else None
        meta.status = "suspended" if suspended else "active"
        _log_audit(db, "toggle_suspended", f"{'Suspended' if suspended else 'Reactivated'} workspace", workspace_id, admin.email)
    elif action == "soft_delete":
        ws.deleted_at = utc_now_iso()
        _log_audit(db, "soft_delete_workspace", "Soft deleted workspace", workspace_id, admin.email)
    elif action == "restore":
        ws.deleted_at = None
        _log_audit(db, "restore_workspace", "Restored workspace", workspace_id, admin.email)
    elif action == "update_owner":
        if "ownerName" in body:
            meta.owner_name = body["ownerName"]
        if "ownerEmail" in body:
            meta.owner_email = body["ownerEmail"]
        if "ownerPhone" in body:
            meta.owner_phone = body["ownerPhone"]
        _log_audit(db, "update_owner", "Updated business owner info", workspace_id, admin.email)
    elif action == "override_expiry":
        meta.ends_at = body.get("endsAt")
        _log_audit(db, "override_expiry", "Updated expiry", workspace_id, admin.email)
    elif action == "extend_retention":
        until = str(body.get("dataRetainedUntil") or "")
        try:
            datetime.fromisoformat(until.replace("Z", "+00:00"))
        except ValueError:
            raise HTTPException(status_code=422, detail={"code": "ISIAN_TIDAK_SESUAI", "message": "Tanggalnya tidak dikenal."})
        meta.retention_until = until
        ws.data_retained_until = until
        _log_audit(db, "extend_retention", f"Data retained until {until[:10]}", workspace_id, admin.email)
    meta.updated_at = utc_now_iso()
    db.commit()
    return {"ok": True}


@router.get("/saas/admin/orders")
def admin_list_orders(_admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(SaasOrder).order_by(SaasOrder.created_at.desc())).all()
    return [_ser_order(o) for o in rows]


@router.post("/saas/admin/orders/{order_id}/review")
def admin_review_order(
    order_id: str,
    body: dict[str, Any],
    admin: SaasAdminUser = Depends(_require_platform_admin),
    db: Session = Depends(get_db),
):
    order = db.get(SaasOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Order not found"})
    decision = str(body.get("decision") or "rejected")
    order.status = "approved" if decision == "approved" else "rejected"
    order.rejection_reason = body.get("reason")
    order.reviewed_at = utc_now_iso()
    db.commit()
    _log_audit(db, "approve_order" if decision == "approved" else "reject_order", f"Order {order_id} {order.status}", order_id, admin.email)
    return {"ok": True}


@router.get("/saas/admin/audit-logs")
def admin_audit_logs(
    action: str | None = Query(default=None),
    search: str | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
    _admin: SaasAdminUser = Depends(_require_platform_admin),
    db: Session = Depends(get_db),
):
    all_actions = [r for r in db.scalars(select(SaasAuditLog.action).distinct()).all() if r]
    stmt = select(SaasAuditLog)
    if action and action != "all":
        stmt = stmt.where(SaasAuditLog.action == action)
    if search and search.strip():
        like = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                SaasAuditLog.admin_email.ilike(like),
                SaasAuditLog.summary.ilike(like),
                SaasAuditLog.target_id.ilike(like),
            )
        )
    rows = db.scalars(stmt.order_by(SaasAuditLog.created_at.desc()).limit(limit)).all()
    logs = [
        {"_id": l.id, "action": l.action, "adminEmail": l.admin_email, "summary": l.summary, "targetId": l.target_id, "createdAt": l.created_at}
        for l in rows
    ]
    return {"logs": logs, "actions": all_actions, "total": len(logs)}


# ---------------------------------------------------------------------------
# Builder Gaps & Customer Billing Overview
# ---------------------------------------------------------------------------

def _ser_gap(t: BuilderGapTicket) -> dict[str, Any]:
    return {
        "_id": t.id,
        "workspaceId": t.workspace_id,
        "title": t.title,
        "module": t.module,
        "severity": t.severity,
        "status": t.status,
        "screenPath": t.screen_path,
        "userGoal": t.user_goal,
        "whatAgentTried": t.what_agent_tried,
        "missingCapability": t.missing_capability,
        "suggestedFix": t.suggested_fix,
        "devNotes": t.dev_notes,
        "reportedByAgentName": t.reported_by_agent_name,
        "isStanding": t.is_standing,
        "createdAt": t.created_at,
        "updatedAt": t.updated_at,
    }


@router.get("/saas/admin/builder-gaps/open-count")
def builder_gaps_open_count(_user: User = Depends(require_user), db: Session = Depends(get_db)):
    cnt = db.scalar(select(func.count(BuilderGapTicket.id)).where(BuilderGapTicket.status == "open")) or 0
    return {"openCount": int(cnt)}


@router.get("/saas/admin/builder-gaps")
def builder_gaps_list(
    status: str | None = Query(default=None),
    module: str | None = Query(default=None),
    severity: str | None = Query(default=None),
    _admin: SaasAdminUser = Depends(_require_platform_admin),
    db: Session = Depends(get_db),
):
    all_rows = db.scalars(select(BuilderGapTicket).order_by(BuilderGapTicket.created_at.desc())).all()
    counts = {"open": 0, "planned": 0, "built": 0, "verified": 0, "dismissed": 0, "standing": 0}
    for t in all_rows:
        if t.status in counts:
            counts[t.status] += 1
        if t.is_standing:
            counts["standing"] += 1
    filtered = [
        _ser_gap(t)
        for t in all_rows
        if (not status or status == "all" or t.status == status)
        and (not module or module == "all" or t.module == module)
        and (not severity or severity == "all" or t.severity == severity)
    ]
    standing = [_ser_gap(t) for t in all_rows if t.is_standing]
    return {"items": filtered, "counts": counts, "standingItems": standing, "standingCount": len(standing)}


@router.post("/saas/admin/builder-gaps", status_code=201)
def builder_gaps_create(body: dict[str, Any], admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    now = utc_now_iso()
    t = BuilderGapTicket(
        id=new_id(),
        workspace_id=body.get("workspaceId"),
        title=str(body.get("title") or "Untitled gap"),
        module=str(body.get("module") or "general"),
        severity=str(body.get("severity") or "medium"),
        status="open",
        screen_path=body.get("screenPath"),
        user_goal=str(body.get("userGoal") or ""),
        what_agent_tried=str(body.get("whatAgentTried") or ""),
        missing_capability=str(body.get("missingCapability") or ""),
        suggested_fix=body.get("suggestedFix"),
        reported_by_agent_name=admin.email,
        created_at=now,
        updated_at=now,
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return t.id


@router.patch("/saas/admin/builder-gaps/{ticket_id}")
def builder_gaps_update(ticket_id: str, body: dict[str, Any], _admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    t = db.get(BuilderGapTicket, ticket_id)
    if not t:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Ticket not found"})
    for src, attr in (("status", "status"), ("devNotes", "dev_notes"), ("severity", "severity"), ("isStanding", "is_standing")):
        if src in body:
            setattr(t, attr, body[src])
    t.updated_at = utc_now_iso()
    db.commit()
    return {"ok": True}


@router.post("/saas/admin/builder-gaps/bulk-status")
def builder_gaps_bulk_status(body: dict[str, Any], _admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    ids = body.get("ticketIds") or []
    status_val = str(body.get("status") or "open")
    now = utc_now_iso()
    for tid in ids:
        t = db.get(BuilderGapTicket, str(tid))
        if t:
            t.status = status_val
            t.updated_at = now
    db.commit()
    return {"ok": True}


@router.delete("/saas/admin/builder-gaps/{ticket_id}")
def builder_gaps_delete(ticket_id: str, _admin: SaasAdminUser = Depends(_require_platform_admin), db: Session = Depends(get_db)):
    t = db.get(BuilderGapTicket, ticket_id)
    if t:
        db.delete(t)
        db.commit()
    return {"ok": True}


@router.get("/workspaces/{workspace_id}/billing/overview")
def customer_billing_overview(workspace_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)):
    require_member_ctx(db, user, workspace_id)
    plans, packs = _ensure_catalog(db)
    settings = _get_settings(db)
    meta = db.get(SaasBusinessMeta, workspace_id)
    orders = db.scalars(select(SaasOrder).where(SaasOrder.workspace_id == workspace_id).order_by(SaasOrder.created_at.desc())).all()
    return {
        "planSlug": meta.plan_slug if meta else "pro",
        "subscription": None,
        "wallet": {
            "balance": int(meta.credit_balance) if meta else 10000,
            "monthlyAllowance": int(meta.monthly_allowance) if meta else 10000,
            "lifetimePurchased": 0,
            "lifetimeSpent": int(meta.lifetime_spent) if meta else 0,
        },
        "ledger": [],
        "plans": [_ser_plan(p) for p in plans if p.is_active and p.is_public],
        "creditPacks": [_ser_pack(pk) for pk in packs if pk.is_active and pk.is_public],
        "orders": [_ser_order(o) for o in orders],
        "gatewayMode": "manual",
        "settings": {
            "brandName": settings.get("brandName"),
            "currency": settings.get("currency"),
            "currencySymbol": settings.get("currencySymbol"),
            "bankAccounts": settings.get("bankAccounts"),
            "supportEmail": settings.get("supportEmail"),
            "supportWhatsapp": settings.get("supportWhatsapp"),
        },
    }
