import uuid
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text

from app.api.errors import ErrorResponse
from app.api.session import CurrentUser, get_current_user
from app.aturan.aset import Violation
from app.db.koneksi import mesin

router = APIRouter()

_ASSET_KIND_BY_ROLE: dict[str, Literal["caption", "pesan"]] = {
    "marketing": "caption",
    "sales": "pesan",
}


class QueueItem(BaseModel):
    jenis: Literal["profil", "brief", "caption", "pesan"]
    id: uuid.UUID
    campaign_id: uuid.UUID | None
    judul: str
    status: Literal["draf", "menunggu", "perlu_revisi", "ditahan", "lolos"]
    alasan: str


def _campaign_name(brief_campaign_name: str | None, campaign_name: str) -> str:
    return (brief_campaign_name or "").strip() or campaign_name


def _profile_items(conn, company_id: uuid.UUID) -> list[QueueItem]:
    row = conn.execute(
        text(
            "select id, status, isi ->> 'nama' as nama"
            " from profil"
            " where perusahaan_id = :company_id"
            " order by versi desc limit 1"
        ),
        {"company_id": company_id},
    ).fetchone()
    if row is None or row.status != "draf":
        return []
    name = (row.nama or "").strip()
    return [
        QueueItem(
            jenis="profil",
            id=row.id,
            campaign_id=None,
            judul=f"Profil {name}" if name else "Profil perusahaan",
            status="draf",
            alasan="Profil belum dikonfirmasi",
        )
    ]


def _brief_items(conn, company_id: uuid.UUID, status: Literal["menunggu", "perlu_revisi"]) -> list[QueueItem]:
    rows = conn.execute(
        text(
            "select b.id, b.campaign_id, b.versi, b.status, b.catatan,"
            " b.isi ->> 'nama_campaign' as nama_campaign, c.nama as campaign_nama"
            " from brief b"
            " join campaign c on c.id = b.campaign_id"
            " where c.perusahaan_id = :company_id and b.status = :status"
            " order by b.dibuat_pada, b.id"
        ),
        {"company_id": company_id, "status": status},
    ).fetchall()
    items = []
    for row in rows:
        if status == "menunggu":
            reason = f"Versi {row.versi} menunggu persetujuan"
        else:
            reason = (row.catatan or "").strip() or "Owner meminta revisi"
        items.append(
            QueueItem(
                jenis="brief",
                id=row.id,
                campaign_id=row.campaign_id,
                judul=f"Brief {_campaign_name(row.nama_campaign, row.campaign_nama)}",
                status=row.status,
                alasan=reason,
            )
        )
    return items


def _asset_items(conn, company_id: uuid.UUID, kind: Literal["caption", "pesan"]) -> list[QueueItem]:
    # Isi aset dan nomor telepon pelanggan sengaja tidak diambil agar tidak bocor ke respons.
    rows = conn.execute(
        text(
            "select a.id, a.jenis, b.campaign_id, a.status, a.pelanggaran,"
            " b.isi ->> 'nama_campaign' as nama_campaign, c.nama as campaign_nama,"
            " g.nama as pelanggan_nama"
            " from aset a"
            " join brief b on b.id = a.brief_id"
            " join campaign c on c.id = b.campaign_id"
            " left join pelanggan g on g.id = a.pelanggan_id and g.perusahaan_id = c.perusahaan_id"
            " where c.perusahaan_id = :company_id and a.jenis = :kind and a.status in ('ditahan', 'lolos')"
            " order by case when a.status = 'ditahan' then 0 else 1 end, a.dibuat_pada, a.id"
        ),
        {"company_id": company_id, "kind": kind},
    ).fetchall()
    items = []
    for row in rows:
        if row.jenis == "caption":
            title = f"Caption {_campaign_name(row.nama_campaign, row.campaign_nama)}"
        else:
            title = f"Pesan untuk {row.pelanggan_nama}"
        if row.status == "ditahan":
            violations = [Violation.model_validate(v) for v in row.pelanggaran]
            reason = "; ".join(v.pesan for v in violations)
        else:
            reason = "Sesuai brief, menunggu persetujuan"
        items.append(
            QueueItem(
                jenis=row.jenis,
                id=row.id,
                campaign_id=row.campaign_id,
                judul=title,
                status=row.status,
                alasan=reason,
            )
        )
    return items


@router.get(
    "/antrean",
    response_model=list[QueueItem],
    responses={401: {"model": ErrorResponse}},
)
def get_queue(user: CurrentUser = Depends(get_current_user)) -> list[QueueItem]:
    """Menampilkan daftar item yang menunggu keputusan peran pengguna beserta alasannya."""
    with mesin().connect() as conn:
        if user.role == "owner":
            return _profile_items(conn, user.company_id) + _brief_items(conn, user.company_id, "menunggu")
        if user.role == "kreatif":
            return _brief_items(conn, user.company_id, "perlu_revisi")
        return _asset_items(conn, user.company_id, _ASSET_KIND_BY_ROLE[user.role])
