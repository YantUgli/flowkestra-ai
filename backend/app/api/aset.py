import json
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import text

from app.api.campaign import find_campaign
from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, require_role
from app.aturan.aset import Violation, check_asset
from app.aturan.brief import BriefContent
from app.aturan.profil import ProfileContent
from app.db.koneksi import mesin
from app.db.log import record_action

router = APIRouter()

# Batas panjang caption di Instagram. Pesan WhatsApp memakai batas yang sama.
MAX_CONTENT_LENGTH = 2200

# Setiap peran hanya memegang satu jenis aset
_KIND_BY_ROLE = {"marketing": "caption", "sales": "pesan"}

_ERROR_RESPONSES = {
    401: {"model": ErrorResponse},
    403: {"model": ErrorResponse},
    404: {"model": ErrorResponse},
    409: {"model": ErrorResponse},
    422: {"model": ErrorResponse},
}


class Recipient(BaseModel):
    id: uuid.UUID
    nama: str


class AssetResponse(BaseModel):
    id: uuid.UUID
    jenis: Literal["caption", "pesan"]
    brief_id: uuid.UUID
    brief_versi: int
    pelanggan: Recipient | None
    isi: str
    diskon_persen: int
    status: Literal["lolos", "ditahan", "disetujui", "dipakai", "kedaluwarsa"]
    pelanggaran: list[Violation]


class AssetChanges(BaseModel):
    """Isian yang tidak dikirim atau bernilai null tidak diubah."""

    model_config = ConfigDict(extra="forbid")

    isi: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_CONTENT_LENGTH)
    ] | None = None
    diskon_persen: int | None = Field(default=None, ge=0, le=100)

    @field_validator("isi", mode="after")
    @classmethod
    def _reject_null_character(cls, v: str | None) -> str | None:
        # PostgreSQL tidak dapat menyimpan karakter ini
        if v is not None and "\0" in v:
            raise ValueError("karakter tidak didukung")
        return v


_ASSET_QUERY = (
    "select a.*, b.versi as brief_versi, b.status as brief_status, b.isi as brief_isi,"
    " p.isi as profil_isi, g.nama as pelanggan_nama, g.boleh_dihubungi"
    " from aset a"
    " join brief b on b.id = a.brief_id"
    " join profil p on p.id = b.profil_id"
    " left join pelanggan g on g.id = a.pelanggan_id"
)


def _build_response(row) -> AssetResponse:
    recipient = Recipient(id=row.pelanggan_id, nama=row.pelanggan_nama) if row.pelanggan_id else None
    return AssetResponse(
        id=row.id,
        jenis=row.jenis,
        brief_id=row.brief_id,
        brief_versi=row.brief_versi,
        pelanggan=recipient,
        isi=row.isi,
        diskon_persen=row.diskon_persen,
        status=row.status,
        pelanggaran=row.pelanggaran,
    )


def _read_asset(conn, asset_id: uuid.UUID):
    return conn.execute(text(_ASSET_QUERY + " where a.id = :id"), {"id": asset_id}).fetchone()


def _lock_and_read_asset(conn, asset_id: uuid.UUID, user: CurrentUser):
    """Mengunci campaign, lalu membaca aset di pernyataan terpisah supaya statusnya tidak basi.
    Kuncinya sama dengan keputusan brief, jadi aset tidak bisa disetujui saat briefnya sedang diganti."""
    hit = conn.execute(
        text(
            "select c.id from campaign c"
            " join brief b on b.campaign_id = c.id"
            " join aset a on a.brief_id = b.id"
            " where a.id = :asset_id and c.perusahaan_id = :company_id"
            " for update of c"
        ),
        {"asset_id": asset_id, "company_id": user.company_id},
    ).fetchone()
    row = _read_asset(conn, asset_id) if hit else None
    if row is None:
        raise ApiError(404, "ASET_TIDAK_DITEMUKAN", "Aset tidak ditemukan.")
    if row.jenis != _KIND_BY_ROLE[user.role]:
        owner = "Caption hanya untuk peran Marketing." if row.jenis == "caption" else "Pesan hanya untuk peran Sales."
        raise ApiError(403, "PERAN_TIDAK_BERHAK", owner)
    return row


def _check(row, content: str, discount_percent: int) -> list[Violation]:
    return check_asset(
        row.jenis,
        content,
        discount_percent,
        BriefContent.model_validate(row.brief_isi),
        ProfileContent.model_validate(row.profil_isi).kata_terlarang or [],
        brief_is_active=row.brief_status == "disetujui",
        recipient_allows_contact=row.boleh_dihubungi,
    )


def _save_check(conn, asset_id: uuid.UUID, content: str, discount_percent: int, violations: list[Violation]) -> str:
    """Menyimpan isi beserta hasil pemeriksaannya. Persetujuan sebelumnya selalu dibatalkan."""
    status = "ditahan" if violations else "lolos"
    conn.execute(
        text(
            "update aset set isi = :isi, diskon_persen = :diskon, status = :status,"
            " pelanggaran = cast(:pelanggaran as jsonb), disetujui_oleh = null, disetujui_pada = null"
            " where id = :id"
        ),
        {
            "isi": content,
            "diskon": discount_percent,
            "status": status,
            "pelanggaran": json.dumps([v.model_dump() for v in violations], ensure_ascii=False),
            "id": asset_id,
        },
    )
    return status


def _held_error(violations: list[Violation]) -> ApiError:
    return ApiError(
        409, "ASET_DITAHAN", "Aset ini ditahan. Perbaiki dulu sebelum disetujui.", [v.pesan for v in violations]
    )


@router.get(
    "/campaign/{campaign_id}/aset",
    response_model=list[AssetResponse],
    responses={code: _ERROR_RESPONSES[code] for code in (401, 403, 404, 422)},
)
def list_assets(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("marketing", "sales")),
) -> list[AssetResponse]:
    """Membaca aset milik peran pengguna dari semua versi brief, terbaru lebih dulu."""
    with mesin().connect() as conn:
        find_campaign(conn, campaign_id, user.company_id)
        rows = conn.execute(
            text(
                _ASSET_QUERY + " where b.campaign_id = :campaign_id and a.jenis = :kind"
                " order by a.dibuat_pada desc, a.id"
            ),
            {"campaign_id": campaign_id, "kind": _KIND_BY_ROLE[user.role]},
        ).fetchall()
    return [_build_response(row) for row in rows]


@router.patch("/aset/{asset_id}", response_model=AssetResponse, responses=_ERROR_RESPONSES)
def update_asset(
    asset_id: uuid.UUID,
    body: AssetChanges,
    user: CurrentUser = Depends(require_role("marketing", "sales")),
) -> AssetResponse:
    """Mengubah isi atau diskon aset, lalu memeriksanya ulang. Aset yang sudah disetujui perlu disetujui lagi."""
    with mesin().begin() as conn:
        row = _lock_and_read_asset(conn, asset_id, user)
        if row.status in ("dipakai", "kedaluwarsa"):
            raise ApiError(409, "STATUS_TIDAK_SESUAI", "Aset yang sudah dipakai atau kedaluwarsa tidak bisa diubah.")

        content = row.isi if body.isi is None else body.isi
        discount = row.diskon_persen if body.diskon_persen is None else body.diskon_persen
        violations = _check(row, content, discount)

        # Hasil periksa bisa berubah walaupun isinya sama, misalnya setelah pelanggan mengizinkan dihubungi
        same_content = content == row.isi and discount == row.diskon_persen
        if same_content and [v.model_dump() for v in violations] == row.pelanggaran:
            return _build_response(row)

        status = _save_check(conn, asset_id, content, discount, violations)
        record_action(
            conn, user.id, user.company_id,
            "ubah_aset", "aset", asset_id,
            before={"isi": row.isi, "diskon_persen": row.diskon_persen, "status": row.status},
            after={"isi": content, "diskon_persen": discount, "status": status},
        )
        return _build_response(_read_asset(conn, asset_id))


@router.post("/aset/{asset_id}/setujui", response_model=AssetResponse, responses=_ERROR_RESPONSES)
def approve_asset(
    asset_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("marketing", "sales")),
) -> AssetResponse:
    """Menyetujui aset yang lolos. Aset diperiksa sekali lagi, karena izin dihubungi bisa sudah dicabut."""
    with mesin().begin() as conn:
        row = _lock_and_read_asset(conn, asset_id, user)
        if row.status == "ditahan":
            raise _held_error([Violation.model_validate(v) for v in row.pelanggaran])
        if row.status != "lolos":
            raise ApiError(409, "STATUS_TIDAK_SESUAI", "Aset ini tidak sedang menunggu persetujuan.")

        violations = _check(row, row.isi, row.diskon_persen)
        if violations:
            _save_check(conn, asset_id, row.isi, row.diskon_persen, violations)
            action, after = "tahan_aset", {"status": "ditahan", "pelanggaran": [v.model_dump() for v in violations]}
        else:
            conn.execute(
                text(
                    "update aset set status = 'disetujui', disetujui_oleh = :user_id, disetujui_pada = now()"
                    " where id = :id"
                ),
                {"user_id": user.id, "id": asset_id},
            )
            action, after = "setujui_aset", {"status": "disetujui"}
        record_action(
            conn, user.id, user.company_id, action, "aset", asset_id, before={"status": row.status}, after=after
        )
        response = _build_response(_read_asset(conn, asset_id))

    # Dilempar setelah transaksi selesai, supaya status ditahan tetap tersimpan
    if violations:
        raise _held_error(violations)
    return response


@router.post("/aset/{asset_id}/tandai-dipakai", response_model=AssetResponse, responses=_ERROR_RESPONSES)
def mark_asset_used(
    asset_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("marketing", "sales")),
) -> AssetResponse:
    """Mencatat bahwa caption sudah diunggah atau pesan sudah dikirim oleh pengguna."""
    with mesin().begin() as conn:
        row = _lock_and_read_asset(conn, asset_id, user)
        if row.status != "disetujui":
            raise ApiError(409, "STATUS_TIDAK_SESUAI", "Aset perlu disetujui dulu sebelum ditandai dipakai.")

        conn.execute(text("update aset set status = 'dipakai' where id = :id"), {"id": asset_id})
        record_action(
            conn, user.id, user.company_id,
            "tandai_aset_dipakai", "aset", asset_id,
            before={"status": "disetujui"},
            after={"status": "dipakai"},
        )
        return _build_response(_read_asset(conn, asset_id))
