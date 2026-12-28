import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text

from app.api.campaign import find_campaign
from app.api.errors import ErrorResponse
from app.api.session import CurrentUser, require_role
from app.db.koneksi import mesin

router = APIRouter()


class MessageResponse(BaseModel):
    id: uuid.UUID
    dari: Literal["pengguna", "ai"]
    isi: str
    dibuat_pada: datetime


@router.get(
    "/campaign/{campaign_id}/pesan",
    response_model=list[MessageResponse],
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
def list_messages(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("kreatif", "marketing", "sales")),
) -> list[MessageResponse]:
    """Membaca daftar pesan campaign sesuai ruang peran pengguna."""
    with mesin().connect() as conn:
        find_campaign(conn, campaign_id, user.company_id)
        rows = conn.execute(
            text(
                "select id, pengguna_id, isi, dibuat_pada"
                " from pesan"
                " where campaign_id = :campaign_id and ruang = :ruang"
                " order by dibuat_pada, (pengguna_id is null)"
            ),
            {"campaign_id": campaign_id, "ruang": user.role},
        ).fetchall()
    return [
        MessageResponse(
            id=row.id,
            dari="ai" if row.pengguna_id is None else "pengguna",
            isi=row.isi,
            dibuat_pada=row.dibuat_pada,
        )
        for row in rows
    ]
