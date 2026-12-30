import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text

from app.api.errors import ErrorResponse
from app.api.session import CurrentUser, require_role
from app.aturan.segmen import Segment, find_segment
from app.aturan.waktu import today_wib
from app.db.koneksi import mesin

router = APIRouter()


class CustomerResponse(BaseModel):
    id: uuid.UUID
    nama: str
    boleh_dihubungi: bool
    segmen: Segment
    alasan: str


def read_contactable_customers(conn, company_id: uuid.UUID) -> list[CustomerResponse]:
    """Membaca pelanggan yang mengizinkan dihubungi beserta segmennya, urut nama."""
    rows = conn.execute(
        text(
            "select g.id, g.nama, g.boleh_dihubungi,"
            " array_agg(o.tanggal order by o.tanggal, o.id) as tanggal,"
            " array_agg(o.dikomplain order by o.tanggal, o.id) as dikomplain"
            " from pelanggan g"
            " join pesanan o on o.pelanggan_id = g.id"
            " where g.perusahaan_id = :company_id and g.boleh_dihubungi"
            " group by g.id"
            " order by g.nama, g.id"
        ),
        {"company_id": company_id},
    ).fetchall()
    today = today_wib()
    customers = []
    for row in rows:
        segment, reason = find_segment(list(zip(row.tanggal, row.dikomplain)), today)
        customers.append(CustomerResponse(
            id=row.id, nama=row.nama, boleh_dihubungi=row.boleh_dihubungi, segmen=segment, alasan=reason,
        ))
    return customers


@router.get(
    "/pelanggan",
    response_model=list[CustomerResponse],
    responses={401: {"model": ErrorResponse}, 403: {"model": ErrorResponse}, 422: {"model": ErrorResponse}},
)
def list_customers(
    segmen: Segment | None = None,
    user: CurrentUser = Depends(require_role("sales")),
) -> list[CustomerResponse]:
    """Membaca pelanggan beserta segmennya. Pelanggan tanpa izin dihubungi tidak pernah ditampilkan."""
    with mesin().connect() as conn:
        customers = read_contactable_customers(conn, user.company_id)
    return [c for c in customers if segmen is None or c.segmen == segmen]
