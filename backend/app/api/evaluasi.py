import json
import uuid
from typing import Literal

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import text

from app.agen.jelaskan_evaluasi import StageInput, build_answer_schema, build_messages
from app.agen.process import ProcessRun, start_process, stream_process
from app.api.campaign import find_campaign
from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, get_current_user, require_role
from app.aturan.brief import BriefContent
from app.aturan.evaluasi import StageStatus, is_finished, judge_stage
from app.aturan.waktu import today_wib
from app.db.koneksi import mesin

router = APIRouter()

StageName = Literal["TOFU", "MOFU", "BOFU"]
StageMetric = Literal["reach", "klik_wa", "order"]

_STAGE_LABELS: dict[StageMetric, str] = {
    "reach": "reach",
    "klik_wa": "klik WhatsApp",
    "order": "order",
}


class EvaluationStage(BaseModel):
    tahap: StageName
    ukuran: StageMetric
    target: int
    hasil: int | None
    status: StageStatus


class EvaluationResponse(BaseModel):
    campaign_id: uuid.UUID
    selesai: bool
    tahap: list[EvaluationStage]
    omzet: int
    penjelasan: str | None = None
    saran: str | None = None


_EVALUATION_QUERY = text(
    # Reach dari dua sumber pada tanggal yang sama tidak boleh dijumlahkan, jadi diambil nilai terbesar.
    "with reach_per_day as ("
    " select max(m.reach) as reach"
    " from metrik m"
    " where m.campaign_id = :campaign_id"
    " and m.tanggal between :start_date and :end_date"
    " group by m.tanggal"
    "),"
    " wa_links as ("
    " select t.id"
    " from tautan t"
    " where t.campaign_id = :campaign_id"
    " and t.tujuan = 'whatsapp'"
    "),"
    " wa_visits as ("
    " select count(k.id) as total"
    " from kunjungan k"
    " join wa_links wl on wl.id = k.tautan_id"
    " where cast(k.pada at time zone 'Asia/Jakarta' as date) between :start_date and :end_date"
    "),"
    " period_orders as ("
    " select p.nomor, p.total, p.kode_promo"
    " from pesanan p"
    " where p.perusahaan_id = :company_id"
    " and p.tanggal between :start_date and :end_date"
    "),"
    " promo_orders as ("
    " select nomor, total"
    " from period_orders"
    " where lower(btrim(kode_promo)) = lower(btrim(cast(:promo_code as text)))"
    ")"
    " select"
    " cast((select sum(reach) from reach_per_day) as bigint) as reach,"
    " case"
    " when exists (select 1 from wa_links) then (select total from wa_visits)"
    " else null"
    " end as klik_wa,"
    " case"
    " when exists (select 1 from period_orders) then (select count(distinct nomor) from promo_orders)"
    " else null"
    " end as jumlah_order,"
    " cast(coalesce((select sum(total) from promo_orders), 0) as bigint) as omzet"
)


def read_evaluation(conn, campaign_id: uuid.UUID, company_id: uuid.UUID) -> EvaluationResponse:
    """Menghitung evaluasi campaign berdasarkan brief yang sudah disetujui Owner."""
    find_campaign(conn, campaign_id, company_id)

    brief_row = conn.execute(
        text("select isi from brief where campaign_id = :campaign_id and status = 'disetujui'"),
        {"campaign_id": campaign_id},
    ).fetchone()
    if brief_row is None:
        raise ApiError(
            409,
            "BRIEF_BELUM_DISETUJUI",
            "Evaluasi membutuhkan brief yang sudah disetujui Owner.",
        )

    brief = BriefContent.model_validate(brief_row.isi)
    assert brief.tanggal_mulai is not None
    assert brief.tanggal_selesai is not None
    assert brief.kode_promo is not None
    assert brief.target_reach is not None
    assert brief.target_klik_wa is not None
    assert brief.target_order is not None

    row = conn.execute(
        _EVALUATION_QUERY,
        {
            "campaign_id": campaign_id,
            "company_id": company_id,
            "start_date": brief.tanggal_mulai,
            "end_date": brief.tanggal_selesai,
            "promo_code": brief.kode_promo,
        },
    ).fetchone()

    finished = is_finished(brief.tanggal_selesai, today_wib())
    stages = [
        EvaluationStage(
            tahap="TOFU",
            ukuran="reach",
            target=brief.target_reach,
            hasil=row.reach,
            status=judge_stage(brief.target_reach, row.reach, finished),
        ),
        EvaluationStage(
            tahap="MOFU",
            ukuran="klik_wa",
            target=brief.target_klik_wa,
            hasil=row.klik_wa,
            status=judge_stage(brief.target_klik_wa, row.klik_wa, finished),
        ),
        EvaluationStage(
            tahap="BOFU",
            ukuran="order",
            target=brief.target_order,
            hasil=row.jumlah_order,
            status=judge_stage(brief.target_order, row.jumlah_order, finished),
        ),
    ]
    return EvaluationResponse(
        campaign_id=campaign_id,
        selesai=finished,
        tahap=stages,
        omzet=row.omzet,
        penjelasan=None,
        saran=None,
    )


def _snapshot(evaluation: EvaluationResponse) -> dict:
    return {
        "selesai": evaluation.selesai,
        "tahap": [stage.model_dump(mode="json") for stage in evaluation.tahap],
        "omzet": evaluation.omzet,
    }


@router.get(
    "/campaign/{campaign_id}/evaluasi",
    response_model=EvaluationResponse,
    responses={
        401: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
def get_evaluation(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
) -> EvaluationResponse:
    """Membaca hasil evaluasi campaign milik perusahaan pengguna."""
    with mesin().connect() as conn:
        evaluation = read_evaluation(conn, campaign_id, user.company_id)
        # Penjelasan dari angka lama bisa bertentangan dengan tabel di layar.
        explanation_row = conn.execute(
            text(
                "select penjelasan, saran"
                " from evaluasi"
                " where campaign_id = :campaign_id"
                " and angka = cast(:angka as jsonb)"
                " order by dibuat_pada desc"
                " limit 1"
            ),
            {
                "campaign_id": campaign_id,
                "angka": json.dumps(_snapshot(evaluation), ensure_ascii=False),
            },
        ).fetchone()
    if explanation_row is None:
        return evaluation
    return evaluation.model_copy(
        update={"penjelasan": explanation_row.penjelasan, "saran": explanation_row.saran}
    )


@router.post(
    "/campaign/{campaign_id}/evaluasi/penjelasan",
    response_model=None,
    response_class=StreamingResponse,
    responses={
        200: {
            "content": {"text/event-stream": {"schema": {"type": "string"}}},
            "description": "Aliran progres SSE penjelasan evaluasi.",
        },
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
)
def explain_evaluation(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("owner")),
) -> StreamingResponse:
    """Meminta AI menulis penjelasan dan saran evaluasi dari angka yang dihitung sistem."""
    with mesin().connect() as conn:
        evaluation = read_evaluation(conn, campaign_id, user.company_id)

    if all(stage.hasil is None for stage in evaluation.tahap):
        raise ApiError(
            409,
            "DATA_EVALUASI_KOSONG",
            "Belum ada data reach, klik WhatsApp, atau order untuk dijelaskan.",
        )

    snapshot = _snapshot(evaluation)
    stage_inputs = [
        StageInput(
            label=_STAGE_LABELS[stage.ukuran],
            target=stage.target,
            result=stage.hasil,
            status=stage.status,
        )
        for stage in evaluation.tahap
    ]
    # Tanpa data order, omzet 0 berarti belum ada data, bukan tidak ada penjualan.
    has_orders = any(stage.ukuran == "order" and stage.hasil is not None for stage in evaluation.tahap)
    revenue = evaluation.omzet if has_orders else None
    messages = build_messages(stage_inputs, evaluation.selesai, revenue)
    schema = build_answer_schema(stage_inputs, revenue)

    def work(current_run: ProcessRun):
        yield current_run.step(
            "hitung_evaluasi",
            "Menghitung hasil campaign",
            details_out=snapshot,
        )
        answer = yield from current_run.ask(
            "jelaskan_evaluasi",
            "Menulis penjelasan evaluasi",
            messages,
            schema,
        )
        with mesin().begin() as conn:
            conn.execute(
                text(
                    "insert into evaluasi (campaign_id, proses_id, angka, penjelasan, saran)"
                    " values (:campaign_id, :proses_id, cast(:angka as jsonb), :penjelasan, :saran)"
                ),
                {
                    "campaign_id": campaign_id,
                    "proses_id": current_run.id,
                    "angka": json.dumps(snapshot, ensure_ascii=False),
                    "penjelasan": answer.penjelasan,
                    "saran": answer.saran,
                },
            )
        return evaluation.model_copy(
            update={"penjelasan": answer.penjelasan, "saran": answer.saran}
        ).model_dump(mode="json")

    run = start_process(user, "jelaskan_evaluasi", campaign_id)
    return stream_process(run, work)
