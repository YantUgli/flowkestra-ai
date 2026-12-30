import uuid
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text

from app.api.campaign import find_campaign
from app.api.errors import ErrorResponse
from app.api.session import CurrentUser, get_current_user
from app.db.koneksi import mesin

router = APIRouter()


class Actor(BaseModel):
    id: uuid.UUID
    nama: str
    peran: Literal["owner", "kreatif", "marketing", "sales"]


class LogEntry(BaseModel):
    id: int
    aksi: str
    objek: str
    objek_id: uuid.UUID
    pelaku: Actor | None
    sebelum: dict[str, Any] | None
    sesudah: dict[str, Any] | None
    isi_diubah: bool
    pada: datetime


_LOG_QUERY = (
    "select l.id, l.aksi, l.objek, l.objek_id, l.sebelum, l.sesudah, l.pada,"
    " p.id as pelaku_id, p.nama as pelaku_nama, p.peran as pelaku_peran"
    " from log_aksi l"
    " left join pengguna p on p.id = l.pengguna_id and p.perusahaan_id = l.perusahaan_id"
    " where l.perusahaan_id = :company_id"
    " and ("
    " (l.objek = 'campaign' and l.objek_id = :campaign_id)"
    " or (l.objek = 'brief' and exists ("
    " select 1 from brief b where b.id = l.objek_id and b.campaign_id = :campaign_id"
    " ))"
    " or (l.objek = 'aset' and exists ("
    " select 1 from aset a join brief b on b.id = a.brief_id"
    " where a.id = l.objek_id and b.campaign_id = :campaign_id"
    " ))"
    " or (l.objek = 'tautan' and exists ("
    " select 1 from tautan t where t.id = l.objek_id and t.campaign_id = :campaign_id"
    " ))"
    " )"
    " order by l.pada desc, l.id desc"
)


def _without_content(data: dict[str, Any] | None) -> dict[str, Any] | None:
    if data is None:
        return None
    return {k: v for k, v in data.items() if k != "isi"}


def _build_entry(row) -> LogEntry:
    before = row.sebelum
    after = row.sesudah
    content_changed = False
    # Isi aset disembunyikan untuk semua peran agar Marketing dan Sales tidak saling membaca.
    if row.objek == "aset":
        if (
            isinstance(before, dict)
            and isinstance(after, dict)
            and "isi" in before
            and "isi" in after
            and before["isi"] != after["isi"]
        ):
            content_changed = True
        before = _without_content(before)
        after = _without_content(after)
    actor = (
        Actor(id=row.pelaku_id, nama=row.pelaku_nama, peran=row.pelaku_peran)
        if row.pelaku_id is not None
        else None
    )
    return LogEntry(
        id=row.id,
        aksi=row.aksi,
        objek=row.objek,
        objek_id=row.objek_id,
        pelaku=actor,
        sebelum=before,
        sesudah=after,
        isi_diubah=content_changed,
        pada=row.pada,
    )


@router.get(
    "/campaign/{campaign_id}/log",
    response_model=list[LogEntry],
    responses={
        401: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
def list_campaign_log(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
) -> list[LogEntry]:
    """Membaca riwayat persetujuan dan perubahan satu campaign, terbaru lebih dulu."""
    with mesin().connect() as conn:
        find_campaign(conn, campaign_id, user.company_id)
        rows = conn.execute(
            text(_LOG_QUERY),
            {"campaign_id": campaign_id, "company_id": user.company_id},
        ).fetchall()
    return [_build_entry(row) for row in rows]
