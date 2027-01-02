import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import text

from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, create_token, get_current_user
from app.api.visitor import visitor_hash
from app.aturan.waktu import today_wib
from app.config import pengaturan
from app.db.demo_data import fill_demo_room
from app.db.koneksi import mesin

router = APIRouter()

Role = Literal["owner", "kreatif", "marketing", "sales"]

# Kunci transaksi agar permintaan serentak tidak lolos penghitungan secara bersamaan.
_DEMO_LOCK = 7_355_608


class CompanyInfo(BaseModel):
    id: uuid.UUID
    nama: str


class AccountInfo(BaseModel):
    peran: Role
    nama: str
    token: str


class DemoResponse(BaseModel):
    perusahaan: CompanyInfo
    akun: list[AccountInfo]
    sisa_proses_ai: int


class MeResponse(BaseModel):
    nama: str
    peran: Role
    perusahaan: CompanyInfo


_ACCOUNTS = [
    ("owner", "Owner"),
    ("kreatif", "Tim Kreatif"),
    ("marketing", "Tim Marketing"),
    ("sales", "Tim Sales"),
]


@router.post(
    "/demo",
    response_model=DemoResponse,
    status_code=201,
    responses={429: {"model": ErrorResponse}},
)
def create_demo_room(request: Request) -> DemoResponse:
    """Membuat satu perusahaan berisi data contoh dan empat akun, lalu membalas empat token."""
    v_hash = visitor_hash(request)
    cfg = pengaturan()

    with mesin().begin() as conn:
        conn.execute(text("select pg_advisory_xact_lock(:lock)"), {"lock": _DEMO_LOCK})

        counts = conn.execute(
            text(
                "select count(*) as harian,"
                " count(*) filter (where pembuat_hash = :hash"
                " and dibuat_pada > now() - interval '1 hour') as pengunjung"
                " from perusahaan"
                " where not contoh and dibuat_pada > now() - interval '24 hours'"
            ),
            {"hash": v_hash},
        ).fetchone()

        if counts.pengunjung >= cfg.demo_limit_per_visitor:
            raise ApiError(
                status=429,
                code="BATAS_RUANG_DEMO",
                message="Terlalu banyak ruang demo dibuat dari jaringan ini. Coba lagi dalam satu jam.",
            )
        if counts.harian >= cfg.demo_limit_daily:
            raise ApiError(
                status=429,
                code="BATAS_RUANG_DEMO",
                message="Batas ruang demo hari ini sudah tercapai. Coba lagi besok.",
            )

        company_row = conn.execute(
            text(
                "insert into perusahaan (nama, pembuat_hash)"
                " values (:nama, :hash) returning id, nama"
            ),
            {"nama": "Brand Contoh", "hash": v_hash},
        ).fetchone()

        company_id = company_row.id
        accounts: list[AccountInfo] = []
        users: dict[str, uuid.UUID] = {}

        for role, name in _ACCOUNTS:
            user_row = conn.execute(
                text(
                    "insert into pengguna (perusahaan_id, nama, peran)"
                    " values (:perusahaan_id, :nama, :peran)"
                    " returning id"
                ),
                {"perusahaan_id": company_id, "nama": name, "peran": role},
            ).fetchone()
            users[role] = user_row.id
            token = create_token(user_row.id)
            accounts.append(AccountInfo(peran=role, nama=name, token=token))

        if cfg.demo_sample_data:
            fill_demo_room(conn, company_id, users, today_wib())

    return DemoResponse(
        perusahaan=CompanyInfo(id=company_id, nama=company_row.nama),
        akun=accounts,
        sisa_proses_ai=cfg.room_process_limit,
    )


@router.get(
    "/saya",
    response_model=MeResponse,
    responses={401: {"model": ErrorResponse}},
)
def read_me(user: CurrentUser = Depends(get_current_user)) -> MeResponse:
    """Membaca nama, peran, dan perusahaan dari token."""
    return MeResponse(
        nama=user.name,
        peran=user.role,
        perusahaan=CompanyInfo(id=user.company_id, nama=user.company_name),
    )
