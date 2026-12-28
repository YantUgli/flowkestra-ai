"""Endpoint untuk membaca detail proses AI."""
import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text

from app.agen.process import FAILURE_MESSAGES, STALE_SECONDS, ProcessKind
from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, get_current_user
from app.db.koneksi import mesin

router = APIRouter()

ProcessStatus = Literal["berjalan", "selesai", "gagal"]

_ERROR_RESPONSES = {
    401: {"model": ErrorResponse},
    404: {"model": ErrorResponse},
    422: {"model": ErrorResponse},
}


class ProcessFailure(BaseModel):
    kode: str
    pesan: str


class StepResponse(BaseModel):
    urutan: int
    nama: str
    ringkasan: str
    status: Literal["selesai", "diulang", "gagal"]
    durasi_ms: int


class ProcessResponse(BaseModel):
    id: uuid.UUID
    jenis: ProcessKind
    status: ProcessStatus
    galat: ProcessFailure | None
    mulai: datetime
    selesai: datetime | None
    langkah: list[StepResponse]


@router.get(
    "/proses/{process_id}",
    response_model=ProcessResponse,
    responses=_ERROR_RESPONSES,
)
def get_process(
    process_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
) -> ProcessResponse:
    """Membaca detail proses AI milik perusahaan pengguna."""
    with mesin().connect() as conn:
        row = conn.execute(
            text(
                "select id, jenis, status, galat, mulai, selesai,"
                " (status = 'berjalan' and mulai < now() - make_interval(secs => :stale)) as basi"
                " from proses where id = :pid and perusahaan_id = :cid"
            ),
            {"pid": process_id, "cid": user.company_id, "stale": STALE_SECONDS},
        ).fetchone()

        if row is None:
            raise ApiError(404, "PROSES_TIDAK_DITEMUKAN", "Proses tidak ditemukan.")

        steps = conn.execute(
            text(
                "select urutan, nama, keluaran ->> 'ringkasan' as ringkasan, status, durasi_ms"
                " from langkah where proses_id = :pid order by urutan"
            ),
            {"pid": process_id},
        ).fetchall()

    status = row.status
    galat_kode: str | None = row.galat
    if row.basi:
        status = "gagal"
        galat_kode = "PROSES_TERLALU_LAMA"
    # Kode yang tidak dikenal ditampilkan sebagai PROSES_GAGAL
    if galat_kode and galat_kode not in FAILURE_MESSAGES:
        galat_kode = "PROSES_GAGAL"

    galat: ProcessFailure | None = None
    if galat_kode:
        galat = ProcessFailure(kode=galat_kode, pesan=FAILURE_MESSAGES[galat_kode])

    return ProcessResponse(
        id=row.id,
        jenis=row.jenis,
        status=status,
        galat=galat,
        mulai=row.mulai,
        selesai=row.selesai,
        langkah=[
            StepResponse(
                urutan=s.urutan,
                nama=s.nama,
                ringkasan=s.ringkasan or "",
                status=s.status,
                durasi_ms=s.durasi_ms,
            )
            for s in steps
        ],
    )
