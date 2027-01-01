import json
import uuid
from typing import Literal

from fastapi import APIRouter, Depends
from fastapi.encoders import jsonable_encoder
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict
from sqlalchemy import text

from app.agen.process import ProcessRun, start_process, stream_process
from app.agen.susun_tugas import TaskStage, build_answer_schema, build_messages
from app.api.brief import _lock_and_read_brief
from app.api.campaign import find_campaign
from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, get_current_user, require_role
from app.aturan.brief import BriefContent
from app.db.koneksi import mesin
from app.db.log import record_action

router = APIRouter()

TaskRole = Literal["marketing", "sales"]
TaskStatus = Literal["belum", "selesai"]

_SSE_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}


class TaskResponse(BaseModel):
    id: uuid.UUID
    peran: TaskRole
    tahap: TaskStage
    judul: str
    rincian: str
    status: TaskStatus


class TaskStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: TaskStatus


def _task_response(row) -> TaskResponse:
    return TaskResponse(
        id=row.id,
        peran=row.peran,
        tahap=row.tahap,
        judul=row.judul,
        rincian=row.rincian,
        status=row.status,
    )


def _read_tasks(conn, brief_id: uuid.UUID) -> list[TaskResponse]:
    rows = conn.execute(
        text(
            "select id, peran, tahap, judul, rincian, status"
            " from tugas"
            " where brief_id = :brief_id"
            " order by peran, case tahap when 'tofu' then 1 when 'mofu' then 2 else 3 end, judul, id"
        ),
        {"brief_id": brief_id},
    ).fetchall()
    return [_task_response(row) for row in rows]


@router.post(
    "/brief/{brief_id}/tugas",
    response_model=None,
    response_class=StreamingResponse,
    responses={
        200: {
            "content": {"text/event-stream": {"schema": {"type": "string"}}},
            "description": "Aliran progres SSE penyusunan tugas.",
        },
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
)
def create_tasks(
    brief_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("owner")),
) -> StreamingResponse:
    """Membagi brief yang sudah disetujui menjadi tugas Marketing dan Sales."""
    with mesin().connect() as conn:
        brief_row = conn.execute(
            text(
                "select b.id, b.campaign_id, b.status, b.isi"
                " from brief b"
                " join campaign c on c.id = b.campaign_id"
                " where b.id = :brief_id and c.perusahaan_id = :company_id"
            ),
            {"brief_id": brief_id, "company_id": user.company_id},
        ).fetchone()
        if brief_row is None:
            raise ApiError(404, "BRIEF_TIDAK_DITEMUKAN", "Brief tidak ditemukan.")
        if brief_row.status != "disetujui":
            raise ApiError(
                409,
                "BRIEF_BELUM_DISETUJUI",
                "Tugas hanya dibuat dari brief yang sudah disetujui Owner.",
            )
        existing_tasks = _read_tasks(conn, brief_id)

    if existing_tasks:
        payload = json.dumps(
            {"proses_id": None, "hasil": jsonable_encoder(existing_tasks)},
            ensure_ascii=False,
        )
        return StreamingResponse(
            iter([f"event: selesai\ndata: {payload}\n\n"]),
            media_type="text/event-stream",
            headers=_SSE_HEADERS,
        )

    brief = BriefContent.model_validate(brief_row.isi)
    messages = build_messages(brief)
    schema = build_answer_schema(brief)
    campaign_id = brief_row.campaign_id

    def work(current_run: ProcessRun):
        answer = yield from current_run.ask(
            "susun_tugas",
            "Membagi brief menjadi tugas",
            messages,
            schema,
        )
        # Cek sisa waktu tepat sebelum menyimpan agar proses yang sudah habis waktu tidak meninggalkan tugas.
        current_run.remaining()

        with mesin().begin() as conn:
            _lock_and_read_brief(conn, brief_id, user.company_id)
            tasks = _read_tasks(conn, brief_id)
            if tasks:
                marketing_count = sum(1 for task in tasks if task.peran == "marketing")
                sales_count = sum(1 for task in tasks if task.peran == "sales")
            else:
                for role, drafts in (("marketing", answer.marketing), ("sales", answer.sales)):
                    for draft in drafts:
                        conn.execute(
                            text(
                                "insert into tugas (brief_id, peran, tahap, judul, rincian)"
                                " values (:brief_id, :peran, :tahap, :judul, :rincian)"
                            ),
                            {
                                "brief_id": brief_id,
                                "peran": role,
                                "tahap": draft.tahap,
                                "judul": draft.judul,
                                "rincian": draft.rincian,
                            },
                        )
                marketing_count = len(answer.marketing)
                sales_count = len(answer.sales)
                record_action(
                    conn,
                    user.id,
                    user.company_id,
                    "susun_tugas",
                    "brief",
                    brief_id,
                    after={"marketing": marketing_count, "sales": sales_count},
                )
                tasks = _read_tasks(conn, brief_id)

        yield current_run.step(
            "simpan_tugas",
            f"{marketing_count} tugas Marketing dan {sales_count} tugas Sales",
        )
        return [task.model_dump(mode="json") for task in tasks]

    run = start_process(user, "susun_tugas", campaign_id)
    return stream_process(run, work)


@router.get(
    "/campaign/{campaign_id}/tugas",
    response_model=list[TaskResponse],
    responses={
        401: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
def list_tasks(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
) -> list[TaskResponse]:
    """Membaca daftar tugas dari brief aktif milik campaign perusahaan pengguna."""
    with mesin().connect() as conn:
        find_campaign(conn, campaign_id, user.company_id)
        approved_id = conn.scalar(
            text("select id from brief where campaign_id = :campaign_id and status = 'disetujui'"),
            {"campaign_id": campaign_id},
        )
        if approved_id is None:
            return []
        return _read_tasks(conn, approved_id)


@router.patch(
    "/tugas/{task_id}",
    response_model=TaskResponse,
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
def update_task_status(
    task_id: uuid.UUID,
    body: TaskStatusUpdate,
    user: CurrentUser = Depends(require_role("marketing", "sales")),
) -> TaskResponse:
    """Mengubah status tugas milik peran Marketing atau Sales."""
    with mesin().begin() as conn:
        hit = conn.execute(
            text(
                "select c.id"
                " from campaign c"
                " join brief b on b.campaign_id = c.id"
                " join tugas t on t.brief_id = b.id"
                " where t.id = :task_id and c.perusahaan_id = :company_id"
                " for update of c"
            ),
            {"task_id": task_id, "company_id": user.company_id},
        ).fetchone()
        if hit is None:
            raise ApiError(404, "TUGAS_TIDAK_DITEMUKAN", "Tugas tidak ditemukan.")

        # Baca ulang di pernyataan terpisah setelah mengunci campaign agar status tidak basi di READ COMMITTED.
        row = conn.execute(
            text(
                "select t.id, t.peran, t.tahap, t.judul, t.rincian, t.status, b.status as brief_status"
                " from tugas t"
                " join brief b on b.id = t.brief_id"
                " where t.id = :task_id"
            ),
            {"task_id": task_id},
        ).fetchone()

        if row.peran != user.role:
            owner_label = "Marketing" if row.peran == "marketing" else "Sales"
            raise ApiError(403, "PERAN_TIDAK_BERHAK", f"Tugas ini milik peran {owner_label}.")

        if row.brief_status != "disetujui":
            raise ApiError(409, "STATUS_TIDAK_SESUAI", "Tugas ini berasal dari brief yang sudah diganti.")

        if row.status != body.status:
            updated = conn.execute(
                text(
                    "update tugas set status = :status"
                    " where id = :task_id"
                    " returning id, peran, tahap, judul, rincian, status"
                ),
                {"status": body.status, "task_id": task_id},
            ).fetchone()
            record_action(
                conn,
                user.id,
                user.company_id,
                "ubah_tugas",
                "tugas",
                task_id,
                before={"status": row.status},
                after={"status": body.status},
            )
            return _task_response(updated)

        return _task_response(row)
