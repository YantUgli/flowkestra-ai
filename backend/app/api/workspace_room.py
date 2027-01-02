"""Membuka ruang campaign untuk workspace yang dibuat lewat pendaftaran email."""
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.demo import AccountInfo, CompanyInfo, DemoResponse
from app.api.deps import require_owner_ctx, require_user
from app.api.session import create_token
from app.api.workspace_bridge import lock_company, mirror_company
from app.config import pengaturan
from app.db.models import User
from app.db.session import get_db

router = APIRouter(tags=["workspaces"])

_TEAM = [("owner", "Owner"), ("kreatif", "Tim Kreatif"), ("marketing", "Tim Marketing"), ("sales", "Tim Sales")]


@router.post("/workspaces/{workspace_id}/ruang-campaign", response_model=DemoResponse)
def open_campaign_room(
    workspace_id: uuid.UUID,
    user: User = Depends(require_user),
    db: Session = Depends(get_db),
) -> DemoResponse:
    """Menyiapkan empat peran campaign. Hanya pemilik workspace yang menerima tokennya."""
    workspace = require_owner_ctx(db, user, str(workspace_id)).workspace
    lock_company(db, workspace_id)
    db.execute(text("insert into perusahaan (id, nama) values (:id, :name) on conflict (id) do nothing"),
               {"id": workspace_id, "name": workspace.name})
    for role, name in _TEAM:
        account_id = uuid.UUID(user.id) if role == "owner" else uuid.uuid4()
        db.execute(
            text("insert into pengguna (id, perusahaan_id, nama, peran) values (:id, :company, :name, :role)"
                 " on conflict (perusahaan_id, peran) do nothing"),
            {"id": account_id, "company": workspace_id, "name": (user.name or name) if role == "owner" else name,
             "role": role},
        )
    accounts = {row.peran: row for row in db.execute(
        text("select id, nama, peran from pengguna where perusahaan_id = :id"), {"id": workspace_id})}
    if str(accounts["owner"].id) != user.id:
        # Kepemilikan sudah dipindahkan. Token pemilik lama tidak boleh diberikan ke orang lain.
        db.rollback()
        raise HTTPException(status_code=409, detail={
            "code": "PEMILIK_BERBEDA", "message": "Ruang campaign ini masih terdaftar atas nama pemilik sebelumnya."})
    mirror_company(db, workspace_id)
    used = db.scalar(text("select count(*) from proses where perusahaan_id = :id"), {"id": workspace_id})
    return DemoResponse(
        perusahaan=CompanyInfo(id=workspace_id, nama=workspace.name),
        akun=[AccountInfo(peran=role, nama=accounts[role].nama, token=create_token(accounts[role].id))
              for role, _ in _TEAM],
        sisa_proses_ai=max(0, pengaturan().room_process_limit - used),
    )
