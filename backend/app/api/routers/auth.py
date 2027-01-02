"""Auth, user profile, settings, and email change flow (convex/users.ts + @convex-dev/auth)."""
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.deps import _extract_bearer, require_user
from app.api.visitor import visitor_hash
from app.config import get_settings
from app.db.models import (
    AuthAccount,
    AuthSession,
    AuthVerificationCode,
    KnowledgeSetting,
    User,
    UserSetting,
    Workspace,
    WorkspaceMember,
    WorkspaceSetting,
    utc_now_iso,
    utc_now_ms,
)
from app.db.session import get_db
from app.domain.knowledge import DEFAULT_KNOWLEDGE_SETTINGS
from app.domain.public_limit import (
    LOGIN_FAILURES,
    LOGIN_WINDOW_MINUTES,
    attempts,
    limit_visitor,
    record_attempt,
    refuse,
)
from app.domain.security import (
    generate_session_token,
    hash_password,
    hash_token,
    sha256_hex,
    verify_password,
)
from app.domain.validation import EMAIL_RE, clean_text
from app.domain.workspace_settings import DEFAULT_ENABLED_MODULES, DEFAULT_ENABLED_TABS

router = APIRouter(tags=["auth"])


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=8, max_length=200)
    workspace_name: str | None = Field(default=None, max_length=120)


class LoginRequest(BaseModel):
    email: str
    password: str


class DisplayNameRequest(BaseModel):
    name: str


class UserSettingsPatch(BaseModel):
    display_name: str | None = None
    timezone: str | None = None
    language: str | None = None
    density: str | None = None
    avatar_color: str | None = None
    notifications: dict | None = None
    adapt_to_personal_style: bool | None = None


class EmailChangeRequest(BaseModel):
    new_email: str


class EmailChangeConfirm(BaseModel):
    code: str


def _serialize_user(user: User, settings_row: UserSetting | None = None) -> dict:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "image": user.image,
        "email_verification_time": user.email_verification_time,
        "display_name": settings_row.display_name if settings_row else user.name,
        "created_at": user.created_at,
    }


def _get_or_create_user_settings(db: Session, user_id: str) -> UserSetting:
    row = db.scalar(select(UserSetting).where(UserSetting.user_id == user_id))
    if not row:
        row = UserSetting(user_id=user_id, language="id", density="comfortable", avatar_color="indigo")
        db.add(row)
        db.flush()
    return row


def _create_session(db: Session, user_id: str) -> str:
    cfg = get_settings()
    raw_token = generate_session_token()
    expires_at = utc_now_ms() + cfg.session_ttl_days * 86_400_000
    sess = AuthSession(
        user_id=user_id,
        token_hash=hash_token(raw_token, cfg.auth_secret),
        expires_at=expires_at,
    )
    db.add(sess)
    return raw_token


@router.post("/auth/register", status_code=201, dependencies=[Depends(limit_visitor("daftar", 20, 60))])
def register(body: RegisterRequest, db: Session = Depends(get_db)) -> dict:
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Enter a valid email address"})
    name = clean_text(body.name, "Name", min_len=1, max_len=120)

    existing = db.scalar(
        select(AuthAccount).where(AuthAccount.provider == "password", AuthAccount.provider_account_id == email)
    )
    if existing:
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "An account with this email already exists"})

    user = User(name=name, email=email, token_identifier=f"local:{email}")
    db.add(user)
    db.flush()

    db.add(
        AuthAccount(
            user_id=user.id,
            provider="password",
            provider_account_id=email,
            secret_hash=hash_password(body.password),
        )
    )
    user_settings = UserSetting(
        user_id=user.id,
        display_name=name,
        language="id",
        density="comfortable",
        avatar_color="indigo",
    )
    db.add(user_settings)

    default_ws = None
    if body.workspace_name is None or body.workspace_name.strip():
        ws_name = clean_text(body.workspace_name or f"{name} Workspace", "Workspace name", min_len=1, max_len=120)
        ws = Workspace(name=ws_name, owner_id=user.id, customer_type="b2c")
        db.add(ws)
        db.flush()
        db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))
        db.add(
            WorkspaceSetting(
                workspace_id=ws.id,
                default_model="lite",
                default_max_runs_per_day=100,
                default_max_steps_per_run=8,
                enabled_modules=dict(DEFAULT_ENABLED_MODULES),
                enabled_tabs={k: dict(v) for k, v in DEFAULT_ENABLED_TABS.items()},
                dismissed_area_guides=[],
            )
        )
        db.add(KnowledgeSetting(workspace_id=ws.id, **DEFAULT_KNOWLEDGE_SETTINGS))
        default_ws = {"id": ws.id, "name": ws.name, "role": "owner"}

    token = _create_session(db, user.id)
    db.commit()
    return {
        "token": token,
        "user": _serialize_user(user, user_settings),
        "default_workspace": default_ws,
    }


@router.post("/auth/login")
def login(body: LoginRequest, request: Request, db: Session = Depends(get_db)) -> dict:
    email = body.email.strip().lower()
    visitor = visitor_hash(request)
    # Hanya kegagalan yang dihitung, supaya satu kantor dengan satu alamat internet tidak saling mengunci
    if attempts(db, "masuk", visitor, LOGIN_WINDOW_MINUTES) >= LOGIN_FAILURES:
        refuse()
    acct = db.scalar(
        select(AuthAccount).where(AuthAccount.provider == "password", AuthAccount.provider_account_id == email)
    )
    if not acct or not verify_password(body.password, acct.secret_hash):
        record_attempt(db, "masuk", visitor)
        raise HTTPException(
            status_code=401,
            detail={"code": "INVALID_CREDENTIALS", "message": "Invalid email or password"},
        )
    user = db.get(User, acct.user_id)
    if not user:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHENTICATED", "message": "User not found"})
    user_settings = _get_or_create_user_settings(db, user.id)
    token = _create_session(db, user.id)
    db.commit()
    return {"token": token, "user": _serialize_user(user, user_settings)}


@router.post("/auth/logout")
def logout(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict:
    token = _extract_bearer(authorization)
    if token:
        cfg = get_settings()
        db.execute(delete(AuthSession).where(AuthSession.token_hash == hash_token(token, cfg.auth_secret)))
        db.commit()
    return {"ok": True}


@router.get("/users/me")
def get_me(user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    row = _get_or_create_user_settings(db, user.id)
    db.commit()
    return _serialize_user(user, row)


@router.patch("/users/me/display-name")
def set_display_name(
    body: DisplayNameRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    name = clean_text(body.name, "Display name", min_len=1, max_len=80)
    user.name = name
    row = _get_or_create_user_settings(db, user.id)
    row.display_name = name
    db.commit()
    return {"name": name}


@router.get("/users/me/settings")
def get_user_settings(user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    row = _get_or_create_user_settings(db, user.id)
    db.commit()
    return {
        "display_name": row.display_name or user.name,
        "timezone": row.timezone or "Asia/Jakarta",
        "language": row.language,
        "density": row.density,
        "avatar_color": row.avatar_color,
        "notifications": row.notifications,
        "adapt_to_personal_style": bool(row.adapt_to_personal_style),
        "pending_email": row.pending_email,
    }


@router.patch("/users/me/settings")
def update_user_settings(
    body: UserSettingsPatch,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    row = _get_or_create_user_settings(db, user.id)
    if body.display_name is not None:
        cleaned = clean_text(body.display_name, "Display name", min_len=1, max_len=80)
        row.display_name = cleaned
        user.name = cleaned
    if body.timezone is not None:
        row.timezone = clean_text(body.timezone, "Timezone", min_len=1, max_len=64)
    if body.language is not None:
        row.language = clean_text(body.language, "Language", min_len=2, max_len=16)
    if body.density is not None:
        if body.density not in {"comfortable", "compact"}:
            raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid density"})
        row.density = body.density
    if body.avatar_color is not None:
        row.avatar_color = clean_text(body.avatar_color, "Avatar color", min_len=2, max_len=32)
    if body.notifications is not None:
        curr = dict(row.notifications or {})
        for k in ("productUpdates", "usageAlerts", "memberActivity", "weeklyDigest"):
            if k in body.notifications:
                curr[k] = bool(body.notifications[k])
        row.notifications = curr
    if body.adapt_to_personal_style is not None:
        row.adapt_to_personal_style = body.adapt_to_personal_style
    db.commit()
    return {
        "display_name": row.display_name or user.name,
        "timezone": row.timezone or "Asia/Jakarta",
        "language": row.language,
        "density": row.density,
        "avatar_color": row.avatar_color,
        "notifications": row.notifications,
        "adapt_to_personal_style": bool(row.adapt_to_personal_style),
        "pending_email": row.pending_email,
    }


@router.post("/users/me/email-change/request")
def request_email_change(
    body: EmailChangeRequest,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    normalized = body.new_email.strip().lower()
    if not EMAIL_RE.match(normalized) or len(normalized) > 160:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Enter a valid email address"})
    if (user.email or "").strip().lower() == normalized:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "That is already your current login email"},
        )
    conflict = db.scalar(
        select(AuthAccount).where(AuthAccount.provider == "password", AuthAccount.provider_account_id == normalized)
    )
    if conflict and conflict.user_id != user.id:
        raise HTTPException(
            status_code=409,
            detail={"code": "CONFLICT", "message": "Another account already uses that email address"},
        )
    # The code must only ever reach the new inbox, and no mail service is connected yet.
    raise HTTPException(
        status_code=503,
        detail={"code": "MAIL_NOT_CONFIGURED", "message": "Ganti email belum tersedia karena pengiriman email belum diatur."},
    )


@router.post("/users/me/email-change/confirm")
def confirm_email_change(
    body: EmailChangeConfirm,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    row = _get_or_create_user_settings(db, user.id)
    if not row.pending_email or not row.pending_email_code_hash or not row.pending_email_expires_at:
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "No pending email change found. Request a new code first."},
        )
    if row.pending_email_expires_at < utc_now_ms():
        raise HTTPException(
            status_code=400,
            detail={"code": "BAD_REQUEST", "message": "Verification code expired. Please request a new code."},
        )
    if sha256_hex(body.code.strip()) != row.pending_email_code_hash:
        raise HTTPException(status_code=400, detail={"code": "BAD_REQUEST", "message": "Invalid verification code."})

    next_email = row.pending_email
    conflict = db.scalar(
        select(AuthAccount).where(AuthAccount.provider == "password", AuthAccount.provider_account_id == next_email)
    )
    if conflict and conflict.user_id != user.id:
        raise HTTPException(
            status_code=409,
            detail={"code": "CONFLICT", "message": "Another account already uses that email address"},
        )
    user.email = next_email
    user.email_verification_time = utc_now_ms()
    acct = db.scalar(
        select(AuthAccount).where(AuthAccount.user_id == user.id, AuthAccount.provider == "password")
    )
    if acct:
        acct.provider_account_id = next_email
        acct.email_verified = utc_now_iso()
    row.pending_email = None
    row.pending_email_code_hash = None
    row.pending_email_expires_at = None
    db.commit()
    return {"email": next_email}
