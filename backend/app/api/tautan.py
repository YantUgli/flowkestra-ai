import re
import secrets
import string
import uuid
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator
from sqlalchemy import text

from app.api.campaign import find_campaign
from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, get_current_user, require_role
from app.aturan.profil import ProfileContent
from app.db.koneksi import mesin
from app.db.log import record_action

router = APIRouter()
public_router = APIRouter()

_CODE_ALPHABET = string.ascii_lowercase + string.digits
_CODE_LENGTH = 8
_MAX_CODE_ATTEMPTS = 5
_PHONE_PATTERN = re.compile(r"62[0-9]{8,13}")

# Perkiraan sederhana dari User-Agent untuk menyaring pratinjau tautan dan perayap otomatis.
_BOT_MARKERS = (
    "bot",
    "crawler",
    "spider",
    "facebookexternalhit",
    "whatsapp/",
    "slurp",
    "embedly",
    "preview",
)

_ERROR_RESPONSES = {
    401: {"model": ErrorResponse},
    403: {"model": ErrorResponse},
    404: {"model": ErrorResponse},
    409: {"model": ErrorResponse},
    422: {"model": ErrorResponse},
}

LinkTarget = Literal["whatsapp", "halaman"]


class LinkCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kanal: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
    tujuan: LinkTarget

    @field_validator("kanal", mode="after")
    @classmethod
    def _reject_null_character(cls, v: str) -> str:
        # PostgreSQL tidak dapat menyimpan karakter ini
        if "\0" in v:
            raise ValueError("karakter tidak didukung")
        return v


class LinkResponse(BaseModel):
    id: uuid.UUID
    kode: str
    kanal: str
    tujuan: LinkTarget
    url: str
    kunjungan: int


def _not_found_error() -> ApiError:
    return ApiError(404, "TAUTAN_TIDAK_DITEMUKAN", "Tautan tidak ditemukan.")


def _is_bot(user_agent: str) -> bool:
    # Cubot adalah merek ponsel, bukan bot
    lowered = user_agent.lower().replace("cubot", "")
    return any(marker in lowered for marker in _BOT_MARKERS)


def _generate_code() -> str:
    return "".join(secrets.choice(_CODE_ALPHABET) for _ in range(_CODE_LENGTH))


def _build_whatsapp_url(raw: str | None) -> str:
    if raw is None:
        raise ApiError(
            409,
            "TUJUAN_BELUM_DIISI",
            "Nomor WhatsApp di profil belum diisi atau tidak sah.",
            ["no_wa"],
        )
    cleaned = re.sub(r"[ \-.()]", "", raw)
    if cleaned.startswith("+"):
        cleaned = cleaned[1:]
    if cleaned.startswith("0"):
        cleaned = "62" + cleaned[1:]
    if not _PHONE_PATTERN.fullmatch(cleaned):
        raise ApiError(
            409,
            "TUJUAN_BELUM_DIISI",
            "Nomor WhatsApp di profil belum diisi atau tidak sah.",
            ["no_wa"],
        )
    return f"https://wa.me/{cleaned}"


def _build_page_url(raw: str | None) -> str:
    error = ApiError(
        409,
        "TUJUAN_BELUM_DIISI",
        "Alamat halaman di profil belum diisi atau tidak sah.",
        ["url_halaman"],
    )
    if raw is None:
        raise error
    cleaned = raw.strip()
    if not cleaned or any(ch.isspace() or ord(ch) < 32 or 0x7F <= ord(ch) <= 0x9F for ch in cleaned):
        raise error
    try:
        parts = urlsplit(cleaned)
        hostname = parts.hostname
        _ = parts.port
    except ValueError:
        raise error
    # Skema wajib huruf kecil agar cocok dengan batas CHECK url like 'https://%' di database.
    if parts.scheme != "https" or not cleaned.startswith("https://") or not hostname:
        raise error
    return cleaned


def _resolve_destination(profile: ProfileContent, target: LinkTarget) -> str:
    if target == "whatsapp":
        return _build_whatsapp_url(profile.no_wa)
    return _build_page_url(profile.url_halaman)


@router.post(
    "/campaign/{campaign_id}/tautan",
    response_model=LinkResponse,
    status_code=201,
    responses=_ERROR_RESPONSES,
)
def create_link(
    campaign_id: uuid.UUID,
    body: LinkCreate,
    user: CurrentUser = Depends(require_role("marketing")),
) -> LinkResponse:
    """Membuat tautan pendek untuk satu kanal berdasarkan profil pada brief yang disetujui."""
    with mesin().begin() as conn:
        find_campaign(conn, campaign_id, user.company_id)
        brief_row = conn.execute(
            text(
                "select p.isi as profil_isi"
                " from brief b"
                " join profil p on p.id = b.profil_id"
                " where b.campaign_id = :campaign_id"
                " and b.status = 'disetujui'"
                " and p.perusahaan_id = :company_id"
            ),
            {"campaign_id": campaign_id, "company_id": user.company_id},
        ).fetchone()
        if brief_row is None:
            raise ApiError(
                409,
                "BRIEF_BELUM_DISETUJUI",
                "Brief perlu disetujui Owner sebelum tautan dibuat.",
            )

        profile = ProfileContent.model_validate(brief_row.profil_isi)
        destination = _resolve_destination(profile, body.tujuan)

        row = None
        for _ in range(_MAX_CODE_ATTEMPTS):
            code = _generate_code()
            row = conn.execute(
                text(
                    "insert into tautan (campaign_id, kode, kanal, tujuan, url)"
                    " values (:campaign_id, :kode, :kanal, :tujuan, :url)"
                    " on conflict (kode) do nothing"
                    " returning id, kode, kanal, tujuan, url"
                ),
                {
                    "campaign_id": campaign_id,
                    "kode": code,
                    "kanal": body.kanal,
                    "tujuan": body.tujuan,
                    "url": destination,
                },
            ).fetchone()
            if row is not None:
                break

        if row is None:
            raise RuntimeError(f"Gagal membuat kode tautan unik setelah {_MAX_CODE_ATTEMPTS} percobaan.")

        record_action(
            conn,
            user.id,
            user.company_id,
            "buat_tautan",
            "tautan",
            row.id,
            after={"kanal": row.kanal, "tujuan": row.tujuan, "kode": row.kode},
        )

    return LinkResponse(
        id=row.id,
        kode=row.kode,
        kanal=row.kanal,
        tujuan=row.tujuan,
        url=row.url,
        kunjungan=0,
    )


def read_links(conn, campaign_id: uuid.UUID) -> list[LinkResponse]:
    """Membaca daftar tautan campaign beserta jumlah kunjungannya."""
    rows = conn.execute(
        text(
            "select t.id, t.kode, t.kanal, t.tujuan, t.url, count(k.id)::int as kunjungan"
            " from tautan t"
            " left join kunjungan k on k.tautan_id = t.id"
            " where t.campaign_id = :campaign_id"
            " group by t.id, t.kode, t.kanal, t.tujuan, t.url"
            " order by t.kanal, t.kode"
        ),
        {"campaign_id": campaign_id},
    ).fetchall()
    return [
        LinkResponse(
            id=row.id,
            kode=row.kode,
            kanal=row.kanal,
            tujuan=row.tujuan,
            url=row.url,
            kunjungan=row.kunjungan,
        )
        for row in rows
    ]


@router.get(
    "/campaign/{campaign_id}/tautan",
    response_model=list[LinkResponse],
    responses={code: _ERROR_RESPONSES[code] for code in (401, 404, 422)},
)
def list_links(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
) -> list[LinkResponse]:
    """Membaca daftar tautan campaign beserta jumlah kunjungannya."""
    with mesin().connect() as conn:
        find_campaign(conn, campaign_id, user.company_id)
        return read_links(conn, campaign_id)


@public_router.get(
    "/t/{kode}",
    status_code=302,
    response_class=RedirectResponse,
    responses={
        302: {"description": "Mengarahkan ke tujuan tautan setelah kunjungan dicatat."},
        404: {"model": ErrorResponse},
    },
)
def open_link(kode: str, request: Request) -> RedirectResponse:
    """Mencatat kunjungan lalu mengarahkan pengunjung ke tujuan tautan."""
    if "\0" in kode:
        raise _not_found_error()

    user_agent = request.headers.get("user-agent", "")
    with mesin().begin() as conn:
        row = conn.execute(
            text("select id, url from tautan where kode = :kode"),
            {"kode": kode},
        ).fetchone()
        if row is None:
            raise _not_found_error()
        if not _is_bot(user_agent):
            conn.execute(
                text("insert into kunjungan (tautan_id) values (:tautan_id)"),
                {"tautan_id": row.id},
            )

    # Pengalihan baru dikirim setelah transaksi kunjungan di atas selesai di-commit.
    return RedirectResponse(
        url=row.url,
        status_code=302,
        headers={"Cache-Control": "no-store"},
    )
