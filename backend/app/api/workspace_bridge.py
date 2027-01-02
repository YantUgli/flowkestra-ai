"""Menghubungkan ruang campaign (perusahaan dan pengguna) dengan workspace di modul bisnis.

Keduanya memakai ID yang sama: workspace.id sama dengan perusahaan.id, dan users.id sama dengan pengguna.id.
Satu token dari ruang demo karena itu berlaku di seluruh aplikasi.
"""
import uuid

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.models import KnowledgeSetting, User, UserSetting, Workspace, WorkspaceMember, WorkspaceSetting
from app.domain.knowledge import DEFAULT_KNOWLEDGE_SETTINGS
from app.domain.workspace_settings import DEFAULT_ENABLED_MODULES, DEFAULT_ENABLED_TABS


def lock_company(db: Session, company_id: uuid.UUID) -> None:
    """Permintaan serentak saat halaman dibuka tidak boleh membuat workspace yang sama dua kali."""
    db.execute(text("select pg_advisory_xact_lock(hashtextextended(:id, 7355610))"), {"id": str(company_id)})


def mirror_company(db: Session, company_id: uuid.UUID) -> None:
    """Membuat workspace dan anggota yang belum ada untuk satu perusahaan."""
    lock_company(db, company_id)
    company = db.execute(text("select id, nama from perusahaan where id = :id"), {"id": company_id}).one()
    accounts = db.execute(
        text("select id, nama, peran from pengguna where perusahaan_id = :id"), {"id": company_id}
    ).all()
    workspace_id = str(company.id)

    for account in accounts:
        if db.get(User, str(account.id)) is None:
            db.add(User(id=str(account.id), name=account.nama, token_identifier=f"ruang:{account.id}"))
            db.flush()
            db.add(UserSetting(user_id=str(account.id), display_name=account.nama, language="id",
                               density="comfortable", avatar_color="indigo"))

    if db.get(Workspace, workspace_id) is None:
        owner_id = next(str(a.id) for a in accounts if a.peran == "owner")
        db.add(Workspace(id=workspace_id, name=company.nama, owner_id=owner_id, customer_type="b2c"))
        db.flush()
        db.add(WorkspaceSetting(
            workspace_id=workspace_id, default_model="lite", default_max_runs_per_day=100,
            default_max_steps_per_run=8, enabled_modules=dict(DEFAULT_ENABLED_MODULES),
            enabled_tabs={key: dict(tabs) for key, tabs in DEFAULT_ENABLED_TABS.items()}, dismissed_area_guides=[],
        ))
        db.add(KnowledgeSetting(workspace_id=workspace_id, **DEFAULT_KNOWLEDGE_SETTINGS))

    members = set(db.scalars(
        text("select user_id from workspace_members where workspace_id = :id"), {"id": workspace_id}
    ))
    for account in accounts:
        if str(account.id) not in members:
            db.add(WorkspaceMember(workspace_id=workspace_id, user_id=str(account.id),
                                   role="owner" if account.peran == "owner" else "member"))
    db.commit()


def user_for_campaign_account(db: Session, account_id: uuid.UUID) -> User | None:
    """Pengguna modul bisnis untuk satu akun ruang campaign, atau None kalau akunnya sudah tidak ada."""
    company_id = db.scalar(text("select perusahaan_id from pengguna where id = :id"), {"id": account_id})
    if company_id is None:
        return None
    user = db.get(User, str(account_id))
    if user is None:
        mirror_company(db, company_id)
        user = db.get(User, str(account_id))
    return user
