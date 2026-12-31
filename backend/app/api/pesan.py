import json
import uuid
from collections.abc import Sequence
from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator
from sqlalchemy import text

from app.agen import cari_web, jawab_chat
from app.agen.process import ProcessError, ProcessRun, Work, start_process, stream_process
from app.agen.susun_brief import (
    BriefContext,
    ChatLine,
    Finding,
    accept_changes,
    build_answer_schema,
    build_messages,
    build_reply,
    build_research_messages,
    check_findings,
)
from app.api.campaign import find_campaign
from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, require_role
from app.aturan.brief import BriefContent, empty_fields
from app.aturan.profil import ProfileContent
from app.aturan.waktu import today_wib
from app.db.koneksi import mesin
from app.db.log import record_action

router = APIRouter()

_EDITABLE = ("draf", "perlu_revisi")
# Waktu yang disisakan dari riset untuk menulis jawaban
_ANSWER_SECONDS = 60


class MessageResponse(BaseModel):
    id: uuid.UUID
    dari: Literal["pengguna", "ai"]
    isi: str
    pilihan: list[str] | None
    dibuat_pada: datetime


class MessageCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    isi: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]

    @field_validator("isi")
    @classmethod
    def _reject_nul(cls, value: str) -> str:
        if "\x00" in value:
            raise ValueError("Pesan memuat karakter tidak sah.")
        return value


@router.get(
    "/campaign/{campaign_id}/pesan",
    response_model=list[MessageResponse],
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
def list_messages(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("kreatif", "marketing", "sales")),
) -> list[MessageResponse]:
    """Membaca daftar pesan campaign sesuai ruang peran pengguna."""
    with mesin().connect() as conn:
        find_campaign(conn, campaign_id, user.company_id)
        rows = conn.execute(
            text(
                "select id, pengguna_id, isi, pilihan, dibuat_pada"
                " from pesan"
                " where campaign_id = :campaign_id and ruang = :ruang"
                " order by dibuat_pada, (pengguna_id is null)"
            ),
            {"campaign_id": campaign_id, "ruang": user.role},
        ).fetchall()
    return [
        MessageResponse(
            id=row.id,
            dari="ai" if row.pengguna_id is None else "pengguna",
            isi=row.isi,
            pilihan=row.pilihan,
            dibuat_pada=row.dibuat_pada,
        )
        for row in rows
    ]


def _latest_brief(conn, campaign_id: uuid.UUID):
    return conn.execute(
        text("select * from brief where campaign_id = :campaign_id order by versi desc limit 1"),
        {"campaign_id": campaign_id},
    ).fetchone()


def _read_context(
    conn, campaign_id: uuid.UUID, company_id: uuid.UUID, message: str,
) -> tuple[uuid.UUID, BriefContext]:
    """Membaca semua bahan untuk AI, atau melempar ApiError kalau brief tidak bisa diubah."""
    find_campaign(conn, campaign_id, company_id)
    brief = _latest_brief(conn, campaign_id)
    if brief is None or brief.status not in _EDITABLE:
        raise ApiError(
            409, "STATUS_TIDAK_SESUAI",
            "Brief sedang menunggu keputusan Owner." if brief is not None and brief.status == "menunggu"
            else "Buat versi brief baru dulu untuk mengubahnya.",
        )
    profile = conn.scalar(text("select isi from profil where id = :id"), {"id": brief.profil_id})
    chat = conn.execute(
        text(
            "select pengguna_id, isi, pilihan from pesan"
            " where campaign_id = :campaign_id and ruang = 'kreatif'"
            " order by dibuat_pada desc, (pengguna_id is null) desc limit 20"
        ),
        {"campaign_id": campaign_id},
    ).fetchall()
    findings = conn.execute(
        text(
            "select t.pernyataan, t.kutipan, t.url from temuan t"
            " join proses p on p.id = t.proses_id"
            " where t.campaign_id = :campaign_id"
            " order by p.mulai desc, t.id desc limit 10"
        ),
        {"campaign_id": campaign_id},
    ).fetchall()
    return brief.id, BriefContext(
        today=today_wib(),
        profile=ProfileContent.model_validate(profile),
        brief=BriefContent.model_validate(brief.isi),
        owner_note=brief.catatan,
        chat=[ChatLine("ai" if m.pengguna_id is None else "pengguna", m.isi, m.pilihan) for m in reversed(chat)],
        new_message=message,
        findings=[Finding(f.pernyataan, f.kutipan, f.url) for f in reversed(findings)],
    )


def _read_role_context(
    conn,
    campaign_id: uuid.UUID,
    company_id: uuid.UUID,
    role: Literal["marketing", "sales"],
    message: str,
) -> tuple[uuid.UUID, jawab_chat.ChatContext]:
    """Membaca brief yang disetujui, profil versinya, dan riwayat chat sejak persetujuan brief."""
    find_campaign(conn, campaign_id, company_id)
    row = conn.execute(
        text(
            "select b.id, b.isi, b.diputuskan_pada, p.isi as profil_isi"
            " from brief b"
            " join profil p on p.id = b.profil_id"
            " where b.campaign_id = :campaign_id"
            " and b.status = 'disetujui'"
            " and p.perusahaan_id = :company_id"
        ),
        {"campaign_id": campaign_id, "company_id": company_id},
    ).fetchone()
    if row is None:
        raise ApiError(
            409,
            "BRIEF_BELUM_DISETUJUI",
            "Chat ini membutuhkan brief yang sudah disetujui Owner.",
        )
    # Pesan sebelum persetujuan menjawab brief sebelumnya, sehingga angkanya bisa tidak sesuai lagi sekarang
    chat = conn.execute(
        text(
            "select pengguna_id, isi, pilihan from pesan"
            " where campaign_id = :campaign_id and ruang = :ruang and dibuat_pada >= :decided_at"
            " order by dibuat_pada desc, (pengguna_id is null) desc limit 20"
        ),
        {"campaign_id": campaign_id, "ruang": role, "decided_at": row.diputuskan_pada},
    ).fetchall()
    return row.id, jawab_chat.ChatContext(
        role=role,
        today=today_wib(),
        profile=ProfileContent.model_validate(row.profil_isi),
        brief=BriefContent.model_validate(row.isi),
        chat=[ChatLine("ai" if m.pengguna_id is None else "pengguna", m.isi, m.pilihan) for m in reversed(chat)],
        new_message=message,
    )


def _insert_exchange(
    conn,
    campaign_id: uuid.UUID,
    room: str,
    user_id: uuid.UUID,
    process_id: uuid.UUID,
    question: str,
    reply: str,
    options: list[str] | None,
) -> None:
    for sender, content, choices in ((user_id, question, None), (None, reply, options)):
        conn.execute(
            text(
                "insert into pesan (campaign_id, ruang, pengguna_id, proses_id, isi, pilihan)"
                " values (:campaign_id, :ruang, :pengguna_id, :proses_id, :isi, cast(:pilihan as jsonb))"
            ),
            {
                "campaign_id": campaign_id, "ruang": room, "pengguna_id": sender,
                "proses_id": process_id, "isi": content,
                "pilihan": json.dumps(choices, ensure_ascii=False) if choices else None,
            },
        )


def _save_answer(
    run: ProcessRun,
    user: CurrentUser,
    campaign_id: uuid.UUID,
    brief_id: uuid.UUID,
    context: BriefContext,
    changes: dict[str, Any],
    findings: Sequence[Finding],
    reply: str,
    options: list[str] | None,
) -> BriefContent:
    """Menyimpan isian, temuan, dan kedua pesan dalam satu transaksi. Mengembalikan isi brief terbaru."""
    with mesin().begin() as conn:
        # Brief dibaca di pernyataan terpisah setelah kunci didapat, karena status yang dibaca bersama kunci bisa basi
        conn.execute(
            text("select id from campaign where id = :id and perusahaan_id = :company_id for update"),
            {"id": campaign_id, "company_id": user.company_id},
        )
        brief = _latest_brief(conn, campaign_id)
        if brief is None or brief.id != brief_id or brief.status not in _EDITABLE:
            raise ProcessError("BRIEF_BERUBAH")

        started_with = context.brief.model_dump(mode="json")
        before = BriefContent.model_validate(brief.isi).model_dump(mode="json")
        # Bagian yang diubah orang selama AI bekerja tidak ditimpa
        applied = {f: value for f, value in changes.items() if before[f] == started_with[f]}
        after = {**before, **applied}
        if applied:
            conn.execute(
                text("update brief set isi = cast(:isi as jsonb) where id = :id"),
                {"isi": json.dumps(after, ensure_ascii=False), "id": brief_id},
            )
            record_action(
                conn, user.id, user.company_id,
                "susun_brief", "brief", brief_id,
                before={f: before[f] for f in applied},
                after=applied,
            )

        for finding in findings:
            conn.execute(
                text(
                    "insert into temuan (campaign_id, proses_id, pernyataan, kutipan, url)"
                    " values (:campaign_id, :proses_id, :pernyataan, :kutipan, :url)"
                ),
                {
                    "campaign_id": campaign_id, "proses_id": run.id,
                    "pernyataan": finding.statement, "kutipan": finding.quote, "url": finding.url,
                },
            )
        _insert_exchange(conn, campaign_id, "kreatif", user.id, run.id, context.new_message, reply, options)
    return BriefContent.model_validate(after)


def _save_role_answer(
    run: ProcessRun,
    user: CurrentUser,
    campaign_id: uuid.UUID,
    brief_id: uuid.UUID,
    question: str,
    reply: str,
) -> None:
    """Menyimpan pertanyaan dan jawaban di ruang peran dalam satu transaksi bila brief aktif belum berubah."""
    with mesin().begin() as conn:
        # Brief dibaca di pernyataan terpisah setelah kunci didapat, karena status yang dibaca bersama kunci bisa basi
        conn.execute(
            text("select id from campaign where id = :id and perusahaan_id = :company_id for update"),
            {"id": campaign_id, "company_id": user.company_id},
        )
        approved_id = conn.scalar(
            text("select id from brief where campaign_id = :campaign_id and status = 'disetujui'"),
            {"campaign_id": campaign_id},
        )
        if approved_id != brief_id:
            raise ProcessError("BRIEF_BERUBAH")
        _insert_exchange(conn, campaign_id, user.role, user.id, run.id, question, reply, None)


def _prepare_brief_chat(
    campaign_id: uuid.UUID, message: str, user: CurrentUser,
) -> tuple[Literal["susun_brief"], Work]:
    with mesin().connect() as conn:
        brief_id, context = _read_context(conn, campaign_id, user.company_id, message)

    def work(run: ProcessRun):
        research = cari_web.WebResearch()
        if cari_web.configured():
            yield from run.use_tools(
                "rencana_riset", build_research_messages(context), [research.tool()],
                max_rounds=3, max_calls=3, reserve_seconds=_ANSWER_SECONDS,
            )
        else:
            yield run.step("cari_web", "Riset web belum tersedia", status="gagal")

        answer = yield from run.ask(
            "isi_brief", "Menyusun isi brief",
            build_messages(context, research.sources), build_answer_schema(context),
        )

        findings = check_findings(answer.temuan, research.sources, context.findings)
        if research.sources:
            total = len(answer.temuan)
            yield run.step(
                "periksa_kutipan",
                f"{len(findings)} dari {total} temuan cocok dengan sumber" if total else "Tidak ada temuan yang dipakai",
                details_out={"dibuang": total - len(findings)},
            )

        changes, rejected = accept_changes(context, answer.brief)
        reply = build_reply(answer.pesan, rejected)
        # Proses yang kehabisan waktu akan ditandai gagal, jadi jangan sampai hasilnya telanjur tersimpan
        run.remaining()
        content = _save_answer(
            run, user, campaign_id, brief_id, context, changes, findings, reply, answer.pilihan,
        )
        total_fields = len(BriefContent.model_fields)
        yield run.step(
            "simpan_brief",
            f"Brief terisi {total_fields - len(empty_fields(content))} dari {total_fields} bagian",
            details_out={"diubah": list(changes), "ditolak": rejected},
        )
        return {"brief_id": brief_id, "pesan": reply, "pilihan": answer.pilihan}

    return "susun_brief", work


def _prepare_role_chat(
    campaign_id: uuid.UUID,
    message: str,
    user: CurrentUser,
    role: Literal["marketing", "sales"],
) -> tuple[Literal["jawab_chat"], Work]:
    with mesin().connect() as conn:
        brief_id, context = _read_role_context(conn, campaign_id, user.company_id, role, message)
    messages = jawab_chat.build_messages(context)
    schema = jawab_chat.build_answer_schema(context)

    def work(run: ProcessRun):
        answer = yield from run.ask(
            "jawab_chat", "Menjawab dari brief dan profil", messages, schema,
        )
        # Proses yang kehabisan waktu akan ditandai gagal, jadi jangan sampai hasilnya telanjur tersimpan
        run.remaining()
        _save_role_answer(run, user, campaign_id, brief_id, context.new_message, answer.pesan)
        return {"brief_id": brief_id, "pesan": answer.pesan, "pilihan": None}

    return "jawab_chat", work


@router.post(
    "/campaign/{campaign_id}/pesan",
    response_model=None,
    response_class=StreamingResponse,
    responses={
        200: {
            "content": {"text/event-stream": {"schema": {"type": "string"}}},
            "description": "Aliran progres SSE chat campaign.",
        },
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
)
def send_message(
    campaign_id: uuid.UUID,
    body: MessageCreate,
    user: CurrentUser = Depends(require_role("kreatif", "marketing", "sales")),
) -> StreamingResponse:
    """Mengirim pesan ke AI: menyusun brief untuk Kreatif, atau menjawab dari brief dan profil untuk Marketing dan Sales."""
    if user.role == "kreatif":
        kind, work = _prepare_brief_chat(campaign_id, body.isi, user)
    else:
        kind, work = _prepare_role_chat(campaign_id, body.isi, user, user.role)
    run = start_process(user, kind, campaign_id)
    return stream_process(run, work)
