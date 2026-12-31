import uuid
from collections.abc import Iterable
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text

from app.api.errors import ApiError, ErrorResponse
from app.api.evaluasi import StageMetric, StageName, read_evaluation
from app.api.session import CurrentUser, get_current_user
from app.api.tautan import LinkResponse, read_links
from app.api.tugas import TaskRole, TaskStatus
from app.aturan.aset import Violation
from app.aturan.evaluasi import StageStatus
from app.db.koneksi import mesin

router = APIRouter()

AssetKind = Literal["caption", "pesan"]
AssetStatus = Literal["lolos", "ditahan", "disetujui", "dipakai", "kedaluwarsa"]
CardStatus = Literal["belum_ada", "ditahan", "lolos", "disetujui", "dipakai", "kedaluwarsa"]

# Urutan prioritas status aset supaya hal yang masih perlu tindakan muncul lebih dulu.
_ASSET_STATUS_ORDER: tuple[AssetStatus, ...] = (
    "ditahan",
    "lolos",
    "disetujui",
    "dipakai",
    "kedaluwarsa",
)


class MapTask(BaseModel):
    id: uuid.UUID
    peran: TaskRole
    judul: str
    status: TaskStatus


class MapAsset(BaseModel):
    id: uuid.UUID
    jenis: AssetKind
    status: AssetStatus


class StageResult(BaseModel):
    ukuran: StageMetric
    target: int
    hasil: int | None
    status: StageStatus


class StageCard(BaseModel):
    tahap: StageName
    status: CardStatus
    alasan: str | None
    tugas: list[MapTask]
    aset: list[MapAsset]
    tautan: list[LinkResponse]
    hasil: StageResult


def summarize_asset_status(statuses: Iterable[AssetStatus]) -> CardStatus:
    """Menentukan satu status kartu dari kumpulan status aset menurut urutan prioritas."""
    present = set(statuses)
    for status in _ASSET_STATUS_ORDER:
        if status in present:
            return status
    return "belum_ada"


def _held_reason(asset_rows) -> str | None:
    held = next((row for row in asset_rows if row.status == "ditahan"), None)
    if held is None:
        return None
    violations = [Violation.model_validate(item) for item in held.pelanggaran]
    return "; ".join(v.pesan for v in violations)


def _asset_card(
    stage_name: StageName,
    tasks: list[MapTask],
    asset_rows: list,
    result: StageResult,
) -> StageCard:
    status = summarize_asset_status(row.status for row in asset_rows)
    return StageCard(
        tahap=stage_name,
        status=status,
        alasan=_held_reason(asset_rows) if status == "ditahan" else None,
        tugas=tasks,
        aset=[MapAsset(id=row.id, jenis=row.jenis, status=row.status) for row in asset_rows],
        tautan=[],
        hasil=result,
    )


@router.get(
    "/campaign/{campaign_id}/peta",
    response_model=list[StageCard],
    responses={
        401: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
def get_campaign_map(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
) -> list[StageCard]:
    """Membaca peta campaign dalam tiga kartu berurutan: TOFU, MOFU, dan BOFU."""
    with mesin().connect() as conn:
        try:
            evaluation = read_evaluation(conn, campaign_id, user.company_id)
        except ApiError as error:
            if error.code == "BRIEF_BELUM_DISETUJUI":
                raise ApiError(
                    409,
                    "BRIEF_BELUM_DISETUJUI",
                    "Peta campaign terbentuk setelah brief disetujui Owner.",
                ) from error
            raise

        task_rows = conn.execute(
            text(
                "select t.id, t.peran, t.tahap, t.judul, t.status"
                " from tugas t"
                " join brief b on b.id = t.brief_id"
                " where b.campaign_id = :campaign_id and b.status = 'disetujui'"
                " order by t.peran, case t.tahap when 'tofu' then 1 when 'mofu' then 2 else 3 end, t.judul, t.id"
            ),
            {"campaign_id": campaign_id},
        ).fetchall()
        asset_rows = conn.execute(
            text(
                "select a.id, a.jenis, a.status, a.pelanggaran"
                " from aset a"
                " join brief b on b.id = a.brief_id"
                " where b.campaign_id = :campaign_id"
                " order by a.dibuat_pada desc, a.id"
            ),
            {"campaign_id": campaign_id},
        ).fetchall()
        links = read_links(conn, campaign_id)

    tasks_by_stage: dict[StageName, list[MapTask]] = {"TOFU": [], "MOFU": [], "BOFU": []}
    for row in task_rows:
        tasks_by_stage[row.tahap.upper()].append(
            MapTask(id=row.id, peran=row.peran, judul=row.judul, status=row.status)
        )

    captions = [row for row in asset_rows if row.jenis == "caption"]
    messages = [row for row in asset_rows if row.jenis == "pesan"]
    results_by_stage: dict[StageName, StageResult] = {
        stage.tahap: StageResult(
            ukuran=stage.ukuran,
            target=stage.target,
            hasil=stage.hasil,
            status=stage.status,
        )
        for stage in evaluation.tahap
    }

    return [
        _asset_card("TOFU", tasks_by_stage["TOFU"], captions, results_by_stage["TOFU"]),
        StageCard(
            tahap="MOFU",
            status="dipakai" if links else "belum_ada",
            alasan=None,
            tugas=tasks_by_stage["MOFU"],
            aset=[],
            tautan=links,
            hasil=results_by_stage["MOFU"],
        ),
        _asset_card("BOFU", tasks_by_stage["BOFU"], messages, results_by_stage["BOFU"]),
    ]
