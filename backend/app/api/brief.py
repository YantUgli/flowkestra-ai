import json
import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator
from sqlalchemy import text

from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, get_current_user, require_role
from app.aturan.brief import BriefContent, empty_fields, find_problem
from app.aturan.harga import promo_price
from app.db.koneksi import mesin
from app.db.log import record_action

router = APIRouter()

BriefStatus = Literal["draf", "menunggu", "perlu_revisi", "disetujui", "ditolak", "digantikan"]

_ERROR_RESPONSES = {
    401: {"model": ErrorResponse},
    403: {"model": ErrorResponse},
    404: {"model": ErrorResponse},
    409: {"model": ErrorResponse},
    422: {"model": ErrorResponse},
}


class BriefCalculation(BaseModel):
    harga_promo: int | None
    batas_diskon_persen: int | None
    bagian_kosong: list[str]
    bisa_diajukan: bool


class BriefResponse(BaseModel):
    id: uuid.UUID
    campaign_id: uuid.UUID
    versi: int
    status: BriefStatus
    isi: BriefContent
    hitungan: BriefCalculation
    catatan: str | None
    diputuskan_oleh: uuid.UUID | None
    diputuskan_pada: datetime | None


class DecisionRequest(BaseModel):
    keputusan: Literal["setujui", "revisi", "tolak"]
    catatan: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] | None = None

    @field_validator("catatan", mode="after")
    @classmethod
    def _empty_to_none(cls, v: str | None) -> str | None:
        return v or None


class BriefChanges(BriefContent):
    model_config = ConfigDict(extra="forbid")


def get_company_limit(conn, profil_id: uuid.UUID) -> int | None:
    return conn.scalar(
        text("select isi -> 'batas_diskon_persen' from profil where id = :id"),
        {"id": profil_id},
    )


def build_brief_response(brief_row, company_limit: int | None) -> BriefResponse:
    content = BriefContent.model_validate(brief_row.isi)
    promo = promo_price(content.harga_normal, content.diskon_persen) if (
        content.harga_normal is not None and content.diskon_persen is not None
    ) else None
    problem = find_problem(content, company_limit)
    return BriefResponse(
        id=brief_row.id,
        campaign_id=brief_row.campaign_id,
        versi=brief_row.versi,
        status=brief_row.status,
        isi=content,
        hitungan=BriefCalculation(
            harga_promo=promo,
            batas_diskon_persen=company_limit,
            bagian_kosong=empty_fields(content),
            bisa_diajukan=brief_row.status in ("draf", "perlu_revisi") and problem is None,
        ),
        catatan=brief_row.catatan,
        diputuskan_oleh=brief_row.diputuskan_oleh,
        diputuskan_pada=brief_row.diputuskan_pada,
    )


def _lock_and_read_brief(conn, brief_id: uuid.UUID, company_id: uuid.UUID):
    """Mengunci campaign via brief, lalu membaca brief di pernyataan terpisah.
    Pemisahan wajib di READ COMMITTED: status yang dibaca bersama kunci bisa basi
    setelah koneksi menunggu kunci yang dipegang transaksi lain selesai."""
    hit = conn.execute(
        text(
            "select c.id from campaign c"
            " join brief b on b.campaign_id = c.id"
            " where b.id = :brief_id and c.perusahaan_id = :company_id"
            " for update of c"
        ),
        {"brief_id": brief_id, "company_id": company_id},
    ).fetchone()
    if hit is None:
        raise ApiError(404, "BRIEF_TIDAK_DITEMUKAN", "Brief tidak ditemukan.")
    return conn.execute(
        text("select * from brief where id = :id"),
        {"id": brief_id},
    ).fetchone()


@router.get(
    "/brief/{brief_id}",
    response_model=BriefResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}, 422: {"model": ErrorResponse}},
)
def get_brief(
    brief_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
) -> BriefResponse:
    """Membaca brief milik perusahaan pengguna."""
    with mesin().connect() as conn:
        row = conn.execute(
            text(
                "select b.* from brief b"
                " join campaign c on c.id = b.campaign_id"
                " where b.id = :brief_id and c.perusahaan_id = :company_id"
            ),
            {"brief_id": brief_id, "company_id": user.company_id},
        ).fetchone()
        if row is None:
            raise ApiError(404, "BRIEF_TIDAK_DITEMUKAN", "Brief tidak ditemukan.")
        company_limit = get_company_limit(conn, row.profil_id)
    return build_brief_response(row, company_limit)


@router.patch(
    "/brief/{brief_id}",
    response_model=BriefResponse,
    responses=_ERROR_RESPONSES,
)
def update_brief(
    brief_id: uuid.UUID,
    body: BriefChanges,
    user: CurrentUser = Depends(require_role("kreatif")),
) -> BriefResponse:
    """Memperbarui isian brief (hanya saat statusnya draf atau perlu_revisi)."""
    with mesin().begin() as conn:
        brief_row = _lock_and_read_brief(conn, brief_id, user.company_id)

        if brief_row.status not in ("draf", "perlu_revisi"):
            raise ApiError(409, "STATUS_TIDAK_SESUAI", "Brief ini tidak bisa diubah karena statusnya sudah berubah.")

        old = BriefContent.model_validate(brief_row.isi).model_dump(mode="json")
        new = {**old, **body.model_dump(mode="json", exclude_unset=True)}
        changed = [f for f in new if new[f] != old[f]]

        company_limit = get_company_limit(conn, brief_row.profil_id)
        result_row = brief_row

        if changed:
            result_row = conn.execute(
                text("update brief set isi = cast(:isi as jsonb) where id = :brief_id returning *"),
                {"isi": json.dumps(new, ensure_ascii=False), "brief_id": brief_id},
            ).fetchone()
            record_action(
                conn, user.id, user.company_id,
                "ubah_brief", "brief", brief_id,
                before={f: old[f] for f in changed},
                after={f: new[f] for f in changed},
            )

    return build_brief_response(result_row, company_limit)


@router.post(
    "/brief/{brief_id}/ajukan",
    response_model=BriefResponse,
    status_code=200,
    responses=_ERROR_RESPONSES,
)
def submit_brief(
    brief_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("kreatif")),
) -> BriefResponse:
    """Mengajukan brief untuk diminta persetujuan Owner."""
    with mesin().begin() as conn:
        brief_row = _lock_and_read_brief(conn, brief_id, user.company_id)

        if brief_row.status not in ("draf", "perlu_revisi"):
            raise ApiError(409, "STATUS_TIDAK_SESUAI", "Brief ini tidak bisa diajukan karena statusnya sudah berubah.")

        company_limit = get_company_limit(conn, brief_row.profil_id)
        content = BriefContent.model_validate(brief_row.isi)
        problem = find_problem(content, company_limit)
        if problem is not None:
            raise ApiError(422, problem.code, problem.message, problem.fields)

        old_status = brief_row.status
        updated = conn.execute(
            text(
                "update brief set status = 'menunggu', catatan = null,"
                " diputuskan_oleh = null, diputuskan_pada = null"
                " where id = :id returning *"
            ),
            {"id": brief_id},
        ).fetchone()
        record_action(
            conn, user.id, user.company_id,
            "ajukan_brief", "brief", brief_id,
            before={"status": old_status},
            after={"status": "menunggu"},
        )

    return build_brief_response(updated, company_limit)


@router.post(
    "/brief/{brief_id}/keputusan",
    response_model=BriefResponse,
    status_code=200,
    responses=_ERROR_RESPONSES,
)
def decide_brief(
    brief_id: uuid.UUID,
    body: DecisionRequest,
    user: CurrentUser = Depends(require_role("owner")),
) -> BriefResponse:
    """Owner menyetujui, merevisi, atau menolak brief."""
    with mesin().begin() as conn:
        brief_row = _lock_and_read_brief(conn, brief_id, user.company_id)

        if brief_row.status != "menunggu":
            raise ApiError(409, "STATUS_TIDAK_SESUAI", "Brief ini tidak sedang menunggu keputusan.")

        note = body.catatan
        if body.keputusan in ("revisi", "tolak") and note is None:
            raise ApiError(422, "CATATAN_WAJIB", "Tulis catatan untuk revisi atau penolakan.", ["catatan"])

        new_status = {"setujui": "disetujui", "revisi": "perlu_revisi", "tolak": "ditolak"}[body.keputusan]

        if body.keputusan == "setujui":
            # Ganti brief lain yang disetujui menjadi "digantikan" SEBELUM brief baru disetujui
            # (ada unique index brief_satu_aktif pada status=disetujui).
            replaced_id = conn.scalar(
                text(
                    "update brief set status = 'digantikan'"
                    " where campaign_id = :campaign_id and status = 'disetujui'"
                    " returning id"
                ),
                {"campaign_id": brief_row.campaign_id},
            )
            if replaced_id is not None:
                record_action(
                    conn, user.id, user.company_id,
                    "gantikan_brief", "brief", replaced_id,
                    before={"status": "disetujui"},
                    after={"status": "digantikan"},
                )
                conn.execute(
                    text(
                        "update aset set status = 'kedaluwarsa'"
                        " where brief_id = :brief_id"
                        " and status not in ('dipakai', 'kedaluwarsa')"
                    ),
                    {"brief_id": replaced_id},
                )

        updated = conn.execute(
            text(
                "update brief set status = :status, catatan = :catatan,"
                " diputuskan_oleh = :diputuskan_oleh, diputuskan_pada = now()"
                " where id = :id returning *"
            ),
            {"status": new_status, "catatan": note, "diputuskan_oleh": user.id, "id": brief_id},
        ).fetchone()

        log_action = {"setujui": "setujui_brief", "revisi": "revisi_brief", "tolak": "tolak_brief"}[body.keputusan]
        record_action(
            conn, user.id, user.company_id,
            log_action, "brief", brief_id,
            before={"status": "menunggu"},
            after={"status": new_status, "catatan": note},
        )

        company_limit = get_company_limit(conn, updated.profil_id)

    return build_brief_response(updated, company_limit)


@router.post(
    "/campaign/{campaign_id}/brief",
    response_model=BriefResponse,
    status_code=201,
    responses=_ERROR_RESPONSES,
)
def create_brief_version(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("kreatif")),
) -> BriefResponse:
    """Membuat versi baru brief dari versi terakhir campaign."""
    with mesin().begin() as conn:
        campaign_row = conn.execute(
            text(
                "select id from campaign"
                " where id = :campaign_id and perusahaan_id = :company_id"
                " for update"
            ),
            {"campaign_id": campaign_id, "company_id": user.company_id},
        ).fetchone()
        if campaign_row is None:
            raise ApiError(404, "CAMPAIGN_TIDAK_DITEMUKAN", "Campaign tidak ditemukan.")

        last_brief = conn.execute(
            text(
                "select * from brief where campaign_id = :campaign_id"
                " order by versi desc limit 1"
            ),
            {"campaign_id": campaign_id},
        ).fetchone()
        if last_brief is None:
            raise ApiError(404, "BRIEF_TIDAK_DITEMUKAN", "Brief tidak ditemukan.")

        if last_brief.status in ("draf", "menunggu", "perlu_revisi"):
            raise ApiError(409, "BRIEF_MASIH_DIKERJAKAN", "Masih ada brief yang sedang dikerjakan.")

        confirmed_profile = conn.execute(
            text(
                "select id from profil"
                " where perusahaan_id = :company_id and status = 'dikonfirmasi'"
                " order by versi desc limit 1"
            ),
            {"company_id": user.company_id},
        ).fetchone()
        new_profile_id = confirmed_profile.id if confirmed_profile else last_brief.profil_id

        new_version = last_brief.versi + 1
        new_brief = conn.execute(
            text(
                "insert into brief (campaign_id, versi, profil_id, status, isi)"
                " select campaign_id, :version, :profile_id, 'draf', isi"
                " from brief where id = :id"
                " returning *"
            ),
            {"version": new_version, "profile_id": new_profile_id, "id": last_brief.id},
        ).fetchone()

        record_action(
            conn, user.id, user.company_id,
            "buat_versi_brief", "brief", new_brief.id,
            before={"versi": last_brief.versi},
            after={"versi": new_version, "status": "draf"},
        )

        company_limit = get_company_limit(conn, new_profile_id)

    return build_brief_response(new_brief, company_limit)
