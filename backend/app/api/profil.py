import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text

from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, get_current_user
from app.aturan.profil import ProfileContent
from app.db.koneksi import mesin

router = APIRouter()


class ProfileResponse(BaseModel):
    id: uuid.UUID
    versi: int
    status: Literal["draf", "dikonfirmasi"]
    isi: ProfileContent
    sumber: dict[str, str]
    dikonfirmasi_oleh: uuid.UUID | None
    dikonfirmasi_pada: datetime | None


@router.get(
    "/profil",
    response_model=ProfileResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def get_profile(user: CurrentUser = Depends(get_current_user)) -> ProfileResponse:
    """Membaca profil perusahaan versi terbaru, apa pun statusnya."""
    with mesin().connect() as conn:
        row = conn.execute(
            text(
                "select * from profil where perusahaan_id = :company_id"
                " order by versi desc limit 1"
            ),
            {"company_id": user.company_id},
        ).fetchone()
    if row is None:
        raise ApiError(404, "PROFIL_TIDAK_DITEMUKAN", "Profil perusahaan belum diisi.")
    return ProfileResponse(
        id=row.id,
        versi=row.versi,
        status=row.status,
        isi=ProfileContent.model_validate(row.isi),
        sumber=row.sumber,
        dikonfirmasi_oleh=row.dikonfirmasi_oleh,
        dikonfirmasi_pada=row.dikonfirmasi_pada,
    )
