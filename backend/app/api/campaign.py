import json
import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, StringConstraints
from sqlalchemy import text

from app.api.brief import BriefResponse, build_brief_response, get_company_limit
from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, get_current_user, require_role
from app.aturan.brief import BriefContent
from app.db.koneksi import mesin
from app.db.log import record_action

router = APIRouter()


def find_campaign(conn, campaign_id: uuid.UUID, company_id: uuid.UUID):
    """Mengembalikan baris campaign milik perusahaan atau melempar 404 CAMPAIGN_TIDAK_DITEMUKAN."""
    row = conn.execute(
        text("select * from campaign where id = :campaign_id and perusahaan_id = :company_id"),
        {"campaign_id": campaign_id, "company_id": company_id},
    ).fetchone()
    if row is None:
        raise ApiError(404, "CAMPAIGN_TIDAK_DITEMUKAN", "Campaign tidak ditemukan.")
    return row


class CampaignResponse(BaseModel):
    id: uuid.UUID
    nama: str
    dibuat_pada: datetime
    brief_aktif: BriefResponse | None
    brief_dikerjakan: BriefResponse | None


class CampaignCreate(BaseModel):
    nama: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None = None


class FindingResponse(BaseModel):
    id: uuid.UUID
    pernyataan: str
    kutipan: str
    url: str


@router.post(
    "/campaign",
    response_model=CampaignResponse,
    status_code=201,
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
def create_campaign(
    body: CampaignCreate,
    user: CurrentUser = Depends(require_role("kreatif")),
) -> CampaignResponse:
    """Membuat campaign baru beserta brief versi pertama."""
    nama = body.nama or None

    with mesin().begin() as conn:
        profile_row = conn.execute(
            text(
                "select id from profil"
                " where perusahaan_id = :company_id and status = 'dikonfirmasi'"
                " order by versi desc limit 1"
            ),
            {"company_id": user.company_id},
        ).fetchone()
        if profile_row is None:
            raise ApiError(409, "PROFIL_BELUM_DIKONFIRMASI", "Owner perlu mengonfirmasi profil perusahaan dulu.")

        campaign_row = conn.execute(
            text(
                "insert into campaign (perusahaan_id, nama, dibuat_oleh)"
                " values (:company_id, :nama, :user_id) returning *"
            ),
            {"company_id": user.company_id, "nama": nama or "Campaign baru", "user_id": user.id},
        ).fetchone()

        brief_row = conn.execute(
            text(
                "insert into brief (campaign_id, versi, profil_id, status, isi)"
                " values (:campaign_id, 1, :profil_id, 'draf', cast(:isi as jsonb))"
                " returning *"
            ),
            {
                "campaign_id": campaign_row.id,
                "profil_id": profile_row.id,
                "isi": json.dumps(BriefContent(nama_campaign=nama).model_dump(mode="json"), ensure_ascii=False),
            },
        ).fetchone()

        record_action(
            conn, user.id, user.company_id,
            "buat_campaign", "campaign", campaign_row.id,
            after={"nama": campaign_row.nama},
        )

        company_limit = get_company_limit(conn, profile_row.id)

    return CampaignResponse(
        id=campaign_row.id,
        nama=campaign_row.nama,
        dibuat_pada=campaign_row.dibuat_pada,
        brief_aktif=None,
        brief_dikerjakan=build_brief_response(brief_row, company_limit),
    )


@router.get(
    "/campaign/{campaign_id}/temuan",
    response_model=list[FindingResponse],
    responses={
        401: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
def list_findings(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
) -> list[FindingResponse]:
    """Membaca daftar temuan campaign."""
    with mesin().connect() as conn:
        find_campaign(conn, campaign_id, user.company_id)
        rows = conn.execute(
            text(
                "select t.id, t.pernyataan, t.kutipan, t.url"
                " from temuan t"
                " join proses p on p.id = t.proses_id"
                " where t.campaign_id = :campaign_id"
                " order by p.mulai, t.id"
            ),
            {"campaign_id": campaign_id},
        ).fetchall()
    return [FindingResponse(id=r.id, pernyataan=r.pernyataan, kutipan=r.kutipan, url=r.url) for r in rows]
