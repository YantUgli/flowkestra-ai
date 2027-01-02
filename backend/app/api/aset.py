import json
import uuid
from typing import Annotated, Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import text

from app.agen.buat_caption import build_answer_schema, build_messages
from app.agen.buat_pesan import (
    MessageTarget,
    choose_discount,
    fill_name,
)
from app.agen.buat_pesan import build_answer_schema as build_message_answer_schema
from app.agen.buat_pesan import build_messages as build_message_prompts
from app.agen.process import ProcessRun, start_process, stream_process
from app.api.campaign import find_campaign
from app.api.errors import ApiError, ErrorResponse
from app.api.pelanggan import read_contactable_customers
from app.api.session import CurrentUser, require_role
from app.aturan.aset import Violation, check_asset
from app.aturan.brief import BriefContent
from app.aturan.profil import ProfileContent
from app.aturan.waktu import today_wib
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


class SalesMessageRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pelanggan_id: list[uuid.UUID] = Field(min_length=1, max_length=5)

    @field_validator("pelanggan_id", mode="after")
    @classmethod
    def _reject_duplicates(cls, ids: list[uuid.UUID]) -> list[uuid.UUID]:
        if len(ids) != len(set(ids)):
            raise ValueError("daftar pelanggan tidak boleh duplikat")
        return ids


class WhatsAppLinkResponse(BaseModel):
    url: str


_ASSET_QUERY = (
    "select a.*, b.versi as brief_versi, b.status as brief_status, b.isi as brief_isi,"
    " p.isi as profil_isi, g.nama as pelanggan_nama, g.no_hp as pelanggan_no_hp, g.boleh_dihubungi"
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


def _hold_if_violated(conn, user: CurrentUser, row) -> list[Violation]:
    """Memeriksa ulang aset dan menyimpannya sebagai ditahan jika melanggar aturan."""
    violations = _check(row, row.isi, row.diskon_persen)
    if violations:
        _save_check(conn, row.id, row.isi, row.diskon_persen, violations)
        record_action(
            conn,
            user.id,
            user.company_id,
            "tahan_aset",
            "aset",
            row.id,
            before={"status": row.status},
            after={"status": "ditahan", "pelanggaran": [v.model_dump() for v in violations]},
        )
    return violations


def _read_approved_brief(conn, campaign_id: uuid.UUID, error_message: str):
    row = conn.execute(
        text(
            "select b.id, b.isi, p.isi as profil_isi"
            " from brief b"
            " join profil p on p.id = b.profil_id"
            " where b.campaign_id = :campaign_id and b.status = 'disetujui'"
        ),
        {"campaign_id": campaign_id},
    ).fetchone()
    if row is None:
        raise ApiError(409, "BRIEF_BELUM_DISETUJUI", error_message)
    return row


def _save_new_asset(
    conn,
    user: CurrentUser,
    campaign_id: uuid.UUID,
    brief_id: uuid.UUID,
    kind: Literal["caption", "pesan"],
    content: str,
    discount_percent: int,
    action: str,
    customer_id: uuid.UUID | None = None,
) -> AssetResponse:
    """Memeriksa aset terhadap kondisi brief terbaru, menyimpannya, dan mencatat ke log aksi."""
    # Mengunci campaign lebih dulu supaya status brief yang dibaca tidak basi
    conn.execute(
        text("select id from campaign where id = :campaign_id and perusahaan_id = :company_id for update"),
        {"campaign_id": campaign_id, "company_id": user.company_id},
    )
    brief_row = conn.execute(
        text(
            "select b.status, b.isi, p.isi as profil_isi"
            " from brief b"
            " join profil p on p.id = b.profil_id"
            " where b.id = :brief_id"
        ),
        {"brief_id": brief_id},
    ).fetchone()
    recipient_allows_contact = None
    if customer_id is not None:
        recipient_allows_contact = conn.scalar(
            text("select boleh_dihubungi from pelanggan where id = :id and perusahaan_id = :company_id"),
            {"id": customer_id, "company_id": user.company_id},
        )

    violations = check_asset(
        kind,
        content,
        discount_percent,
        BriefContent.model_validate(brief_row.isi),
        ProfileContent.model_validate(brief_row.profil_isi).kata_terlarang or [],
        # Brief yang diganti saat AI menulis bukan galat: P-08 akan menahan aset ini
        brief_is_active=brief_row.status == "disetujui",
        recipient_allows_contact=recipient_allows_contact,
    )
    status = "ditahan" if violations else "lolos"
    asset_id = conn.scalar(
        text(
            "insert into aset (brief_id, jenis, pelanggan_id, isi, diskon_persen, status, pelanggaran)"
            " values (:brief_id, :jenis, :pelanggan_id, :isi, :diskon, :status, cast(:pelanggaran as jsonb))"
            " returning id"
        ),
        {
            "brief_id": brief_id,
            "jenis": kind,
            "pelanggan_id": customer_id,
            "isi": content,
            "diskon": discount_percent,
            "status": status,
            "pelanggaran": json.dumps([v.model_dump() for v in violations], ensure_ascii=False),
        },
    )
    record_action(
        conn,
        user.id,
        user.company_id,
        action,
        "aset",
        asset_id,
        after={"isi": content, "diskon_persen": discount_percent, "status": status},
    )
    return _build_response(_read_asset(conn, asset_id))


@router.post(
    "/campaign/{campaign_id}/aset/caption",
    response_model=None,
    response_class=StreamingResponse,
    responses={
        200: {
            "content": {"text/event-stream": {"schema": {"type": "string"}}},
            "description": "Aliran progres SSE pembuatan caption.",
        },
        **_ERROR_RESPONSES,
        429: {"model": ErrorResponse},
    },
)
def create_caption(
    campaign_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("marketing")),
) -> StreamingResponse:
    """Meminta AI menulis satu caption dari brief yang disetujui lalu memeriksanya dengan aturan sistem."""
    with mesin().connect() as conn:
        find_campaign(conn, campaign_id, user.company_id)
        brief_row = _read_approved_brief(
            conn,
            campaign_id,
            "Caption membutuhkan brief yang sudah disetujui Owner.",
        )

    brief = BriefContent.model_validate(brief_row.isi)
    assert brief.diskon_persen is not None
    profile = ProfileContent.model_validate(brief_row.profil_isi)
    today = today_wib()
    messages = build_messages(brief, profile, today)
    schema = build_answer_schema(brief, profile, today)

    def work(current_run: ProcessRun):
        answer = yield from current_run.ask(
            "buat_caption",
            "Menulis caption",
            messages,
            schema,
        )
        # Jangan menyimpan caption jika batas waktu proses sudah habis saat model menjawab
        current_run.remaining()
        with mesin().begin() as conn:
            asset = _save_new_asset(
                conn,
                user,
                campaign_id,
                brief_row.id,
                "caption",
                answer.isi,
                brief.diskon_persen,
                "buat_caption",
            )
        summary = (
            f"Caption ditahan: {len(asset.pelanggaran)} pelanggaran"
            if asset.pelanggaran
            else "Caption sesuai brief"
        )
        yield current_run.step(
            "periksa_aset",
            summary,
            status="selesai",
            details_out={"pelanggaran": [v.model_dump() for v in asset.pelanggaran]},
        )
        return asset.model_dump(mode="json")

    run = start_process(user, "buat_caption", campaign_id)
    return stream_process(run, work)


@router.post(
    "/campaign/{campaign_id}/aset/pesan",
    response_model=None,
    response_class=StreamingResponse,
    responses={
        200: {
            "content": {"text/event-stream": {"schema": {"type": "string"}}},
            "description": "Aliran progres SSE pembuatan pesan WhatsApp Sales.",
        },
        **_ERROR_RESPONSES,
        429: {"model": ErrorResponse},
    },
)
def create_sales_messages(
    campaign_id: uuid.UUID,
    body: SalesMessageRequest,
    user: CurrentUser = Depends(require_role("sales")),
) -> StreamingResponse:
    """Meminta AI menulis satu pesan WhatsApp per pelanggan terpilih lalu memeriksanya dengan aturan sistem."""
    with mesin().connect() as conn:
        find_campaign(conn, campaign_id, user.company_id)
        brief_row = _read_approved_brief(
            conn,
            campaign_id,
            "Pesan membutuhkan brief yang sudah disetujui Owner.",
        )
        brief = BriefContent.model_validate(brief_row.isi)
        customers_by_id = {c.id: c for c in read_contactable_customers(conn, user.company_id)}
        if any(cid not in customers_by_id for cid in body.pelanggan_id):
            raise ApiError(
                404,
                "PELANGGAN_TIDAK_DITEMUKAN",
                "Pelanggan tidak ditemukan atau tidak mengizinkan dihubungi.",
            )
        selected = [customers_by_id[cid] for cid in body.pelanggan_id]
        refused = [
            f"{customer.nama}: {customer.alasan}"
            for customer in selected
            if choose_discount(customer.segmen, brief) is None
        ]
        if refused:
            raise ApiError(
                409,
                "PELANGGAN_BELUM_SESUAI",
                "Sebagian pelanggan belum waktunya dihubungi.",
                refused,
            )
        last_products = {
            row.pelanggan_id: row.produk
            for row in conn.execute(
                text(
                    "select distinct on (pelanggan_id) pelanggan_id, produk"
                    " from pesanan"
                    " where perusahaan_id = :company_id and pelanggan_id = any(:customer_ids)"
                    " order by pelanggan_id, tanggal desc, id desc"
                ),
                {"company_id": user.company_id, "customer_ids": list(body.pelanggan_id)},
            )
        }

    profile = ProfileContent.model_validate(brief_row.profil_isi)
    targets: list[MessageTarget] = []
    for number, customer in enumerate(selected, start=1):
        discount = choose_discount(customer.segmen, brief)
        assert discount is not None
        targets.append(
            MessageTarget(
                number=number,
                segment=customer.segmen,
                discount_percent=discount,
                last_product=last_products.get(customer.id),
            )
        )
    today = today_wib()
    messages = build_message_prompts(brief, profile, targets, today)
    schema = build_message_answer_schema(brief, profile, targets, today)

    def work(current_run: ProcessRun):
        answer = yield from current_run.ask(
            "buat_pesan",
            f"Menulis {len(targets)} pesan",
            messages,
            schema,
        )
        by_number = {item.nomor: item.isi for item in answer.pesan}
        # Jangan menyimpan pesan jika batas waktu proses sudah habis saat model menjawab
        current_run.remaining()
        with mesin().begin() as conn:
            assets = [
                _save_new_asset(
                    conn,
                    user,
                    campaign_id,
                    brief_row.id,
                    "pesan",
                    fill_name(by_number[target.number], customer.nama),
                    target.discount_percent,
                    "buat_pesan",
                    customer_id=customer.id,
                )
                for target, customer in zip(targets, selected)
            ]
        held = sum(1 for asset in assets if asset.pelanggaran)
        summary = f"{held} dari {len(assets)} pesan ditahan" if held else f"{len(assets)} pesan sesuai brief"
        yield current_run.step(
            "periksa_aset",
            summary,
            status="selesai",
            details_out={
                "pesan": [
                    {
                        "aset_id": str(asset.id),
                        "pelanggaran": [v.model_dump() for v in asset.pelanggaran],
                    }
                    for asset in assets
                ]
            },
        )
        return [asset.model_dump(mode="json") for asset in assets]

    run = start_process(user, "buat_pesan", campaign_id)
    return stream_process(run, work)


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

        violations = _hold_if_violated(conn, user, row)
        if not violations:
            conn.execute(
                text(
                    "update aset set status = 'disetujui', disetujui_oleh = :user_id, disetujui_pada = now()"
                    " where id = :id"
                ),
                {"user_id": user.id, "id": asset_id},
            )
            record_action(
                conn, user.id, user.company_id, "setujui_aset", "aset", asset_id,
                before={"status": row.status}, after={"status": "disetujui"},
            )
        response = _build_response(_read_asset(conn, asset_id))

    # Dilempar setelah transaksi selesai, supaya status ditahan tetap tersimpan
    if violations:
        raise _held_error(violations)
    return response


@router.post("/aset/{asset_id}/tautan-wa", response_model=WhatsAppLinkResponse, responses=_ERROR_RESPONSES)
def create_whatsapp_link(
    asset_id: uuid.UUID,
    user: CurrentUser = Depends(require_role("sales")),
) -> WhatsAppLinkResponse:
    """Membuat tautan WhatsApp untuk pesan yang sudah disetujui tanpa mengirim atau mengubah status aset."""
    with mesin().begin() as conn:
        row = _lock_and_read_asset(conn, asset_id, user)
        if row.status == "ditahan":
            raise _held_error([Violation.model_validate(v) for v in row.pelanggaran])
        if row.status != "disetujui":
            raise ApiError(409, "ASET_BELUM_DISETUJUI", "Setujui pesan ini dulu sebelum membuka WhatsApp.")

        violations = _hold_if_violated(conn, user, row)
        if not violations:
            record_action(conn, user.id, user.company_id, "buka_whatsapp", "aset", asset_id)
            url = f"https://wa.me/{row.pelanggan_no_hp}?text={quote(row.isi, safe='')}"

    # Dilempar setelah transaksi selesai, supaya status ditahan tetap tersimpan
    if violations:
        raise _held_error(violations)
    return WhatsAppLinkResponse(url=url)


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
