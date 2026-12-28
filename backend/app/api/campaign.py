import json
import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, StringConstraints
from sqlalchemy import text

from app.api.brief import BriefResponse, BriefStatus, build_brief_response, get_company_limit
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


class BriefSummary(BaseModel):
    id: uuid.UUID
    versi: int
    status: BriefStatus


class CampaignSummary(BaseModel):
    id: uuid.UUID
    nama: str
    dibuat_pada: datetime
    brief_terakhir: BriefSummary | None


class CampaignResponse(CampaignSummary):
    brief_aktif: BriefResponse | None
    brief_dikerjakan: BriefResponse | None


class CampaignCreate(BaseModel):
    nama: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None = None


class FindingResponse(BaseModel):
    id: uuid.UUID
    pernyataan: str
    kutipan: str
    url: str


# Dipakai bersama oleh daftar dan detail. Nama yang sudah disetujui Owner didahulukan dari nama di brief terbaru.
_CAMPAIGN_QUERY = (
    "select c.id, c.dibuat_pada,"
    " coalesce(nullif(trim(active.isi ->> 'nama_campaign'), ''),"
    " nullif(trim(latest.isi ->> 'nama_campaign'), ''), c.nama) as nama,"
    " latest.id as brief_id, latest.versi as brief_versi, latest.status as brief_status"
    " from campaign c"
    " left join brief active on active.campaign_id = c.id and active.status = 'disetujui'"
    " left join lateral (select * from brief where campaign_id = c.id order by versi desc limit 1) latest on true"
    " where c.perusahaan_id = :company_id"
)


def _build_summary(row) -> CampaignSummary:
    latest = BriefSummary(id=row.brief_id, versi=row.brief_versi, status=row.brief_status) if row.brief_id else None
    return CampaignSummary(id=row.id, nama=row.nama, dibuat_pada=row.dibuat_pada, brief_terakhir=latest)


def read_campaign(conn, campaign_id: uuid.UUID, company_id: uuid.UUID) -> CampaignResponse:
    """Membaca satu campaign beserta brief aktif dan brief yang sedang dikerjakan."""
    row = conn.execute(
        text(_CAMPAIGN_QUERY + " and c.id = :campaign_id"),
        {"campaign_id": campaign_id, "company_id": company_id},
    ).fetchone()
    if row is None:
        raise ApiError(404, "CAMPAIGN_TIDAK_DITEMUKAN", "Campaign tidak ditemukan.")

    # Database menjamin paling banyak satu brief disetujui dan satu yang sedang dikerjakan.
    briefs = conn.execute(
        text(
            "select * from brief where campaign_id = :campaign_id"
            " and status in ('disetujui', 'draf', 'menunggu', 'perlu_revisi')"
        ),
        {"campaign_id": campaign_id},
    ).fetchall()
    active = working = None
    for brief in briefs:
        response = build_brief_response(brief, get_company_limit(conn, brief.profil_id))
        if brief.status == "disetujui":
            active = response
        else:
            working = response
    return CampaignResponse(**_build_summary(row).model_dump(), brief_aktif=active, brief_dikerjakan=working)


@router.get(
    "/campaign",
    response_model=list[CampaignSummary],
    responses={401: {"model": ErrorResponse}},
)
def list_campaigns(user: CurrentUser = Depends(get_current_user)) -> list[CampaignSummary]:
    """Membaca daftar campaign milik perusahaan pengguna, terbaru lebih dulu."""
    with mesin().connect() as conn:
        rows = conn.execute(
            text(_CAMPAIGN_QUERY + " order by c.dibuat_pada desc, c.id"),
            {"company_id": user.company_id},
        ).fetchall()
    return [_build_summary(row) for row in rows]


@router.get(
    "/campaign/{campaign_id}",
    response_model=CampaignResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}, 422: {"model": ErrorResponse}},
)
def get_campaign(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
) -> CampaignResponse:
    """Membaca satu campaign milik perusahaan pengguna."""
    with mesin().connect() as conn:
        return read_campaign(conn, campaign_id, user.company_id)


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

        conn.execute(
            text(
                "insert into brief (campaign_id, versi, profil_id, status, isi)"
                " values (:campaign_id, 1, :profil_id, 'draf', cast(:isi as jsonb))"
            ),
            {
                "campaign_id": campaign_row.id,
                "profil_id": profile_row.id,
                "isi": json.dumps(BriefContent(nama_campaign=nama).model_dump(mode="json"), ensure_ascii=False),
            },
        )

        record_action(
            conn, user.id, user.company_id,
            "buat_campaign", "campaign", campaign_row.id,
            after={"nama": campaign_row.nama},
        )

        return read_campaign(conn, campaign_row.id, user.company_id)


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
