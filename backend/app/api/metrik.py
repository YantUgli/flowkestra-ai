import json
import uuid
from datetime import date

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text

from app.api.campaign import find_campaign
from app.api.errors import ErrorResponse
from app.api.impor import (
    ImportResponse,
    RowProblem,
    _parse_date,
    _parse_integer,
    read_csv_body,
    read_csv_rows,
)
from app.api.session import CurrentUser, require_role
from app.aturan.waktu import today_wib
from app.db.koneksi import mesin
from app.db.log import record_action

router = APIRouter()

METRIC_COLUMNS = ["tanggal", "reach"]


class MetricRow(BaseModel):
    tanggal: date
    reach: int


def _parse_metrics(rows: list[tuple[int, dict[str, str] | None]], today: date) -> tuple[list[MetricRow], list[RowProblem]]:
    metrics: list[MetricRow] = []
    problems: list[RowProblem] = []
    seen: dict[date, int] = {}
    for line, cells in rows:
        if cells is None:
            problems.append(RowProblem(baris=line, masalah=["Jumlah kolom tidak sama dengan judulnya"]))
            continue

        found: list[str] = []
        day = _parse_date(cells["tanggal"])
        if day is None:
            found.append("tanggal harus berformat YYYY-MM-DD")
        elif day > today:
            found.append("tanggal belum terjadi")

        reach = _parse_integer(cells["reach"], 0)
        if reach is None:
            found.append("reach harus bilangan bulat tanpa titik atau koma")

        if not found and day in seen:
            found.append(f"tanggal sama dengan baris {seen[day]}")
        if found:
            problems.append(RowProblem(baris=line, masalah=found))
            continue

        assert day is not None and reach is not None
        seen[day] = line
        metrics.append(MetricRow(tanggal=day, reach=reach))
    return metrics, problems


def _save_metrics(conn, campaign_id: uuid.UUID, metrics: list[MetricRow]) -> int:
    """Menyimpan reach dari CSV dan mengembalikan jumlah baris baru. Tanggal yang sudah ada diperbarui."""
    rows = conn.execute(
        text(
            "insert into metrik (campaign_id, tanggal, sumber, reach)"
            " select :campaign_id, r.tanggal, 'csv', r.reach"
            " from jsonb_to_recordset(cast(:rows as jsonb)) as r(tanggal date, reach int)"
            # Urut tanggal supaya dua impor bersamaan tidak saling mengunci (deadlock).
            " order by r.tanggal"
            " on conflict (campaign_id, tanggal, sumber) do update set reach = excluded.reach"
            " returning old.id is null as baru"
        ),
        {"campaign_id": campaign_id, "rows": json.dumps([m.model_dump(mode="json") for m in metrics])},
    ).fetchall()
    return sum(row.baru for row in rows)


@router.post(
    "/campaign/{campaign_id}/metrik",
    response_model=ImportResponse,
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
    openapi_extra={"requestBody": {"required": True, "content": {"text/csv": {"schema": {"type": "string"}}}}},
)
def import_metrics(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("marketing")),
    content: bytes = Depends(read_csv_body),
) -> ImportResponse:
    """Mengimpor reach harian campaign dari isi berkas CSV."""
    with mesin().begin() as conn:
        find_campaign(conn, campaign_id, user.company_id)
        metrics, problems = _parse_metrics(read_csv_rows(content, METRIC_COLUMNS), today_wib())
        created = _save_metrics(conn, campaign_id, metrics) if metrics else 0
        result = ImportResponse(baru=created, diperbarui=len(metrics) - created, bermasalah=problems)
        record_action(
            conn, user.id, user.company_id,
            "impor_metrik", "campaign", campaign_id,
            after={"baru": result.baru, "diperbarui": result.diperbarui, "bermasalah": len(problems)},
        )
    return result
