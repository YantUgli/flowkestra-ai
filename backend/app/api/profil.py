import json
import uuid
from datetime import datetime
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import text

from app.agen.ekstrak_profil import PageError, ProfileAnswer, build_messages, check_answer, fetch_page
from app.agen.process import ProcessError, ProcessRun, start_process, stream_process
from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, get_current_user, require_role
from app.api.tautan import _build_page_url, _build_whatsapp_url
from app.aturan.brief import _join_labels
from app.aturan.profil import ProfileContent
from app.db.koneksi import mesin
from app.db.log import record_action

router = APIRouter()

_REQUIRED_LABELS: tuple[tuple[str, str], ...] = (
    ("nama", "nama perusahaan"),
    ("produk", "produk"),
    ("pembeli_utama", "pembeli utama"),
    ("gaya_bahasa", "gaya bahasa"),
    ("batas_diskon_persen", "batas diskon"),
    ("manfaat_boleh_diklaim", "manfaat yang boleh diklaim"),
    ("kata_terlarang", "kata terlarang"),
    ("no_wa", "nomor WhatsApp"),
)


def _reject_null_character(value: str) -> str:
    # PostgreSQL tidak dapat menyimpan karakter ini.
    if "\0" in value:
        raise ValueError("karakter tidak didukung")
    return value


ShortText = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=100),
    AfterValidator(_reject_null_character),
]
LongText = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=500),
    AfterValidator(_reject_null_character),
]
ContactText = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=500),
    AfterValidator(_reject_null_character),
]


def _validate_page_url(value: str | None) -> str | None:
    if value is None:
        return None
    try:
        _build_page_url(value)
    except ApiError as exc:
        raise ValueError(exc.message) from exc
    return value


_AI_FIELDS = ("nama", "produk", "pembeli_utama", "gaya_bahasa")
_INFERRED_FIELDS = {"pembeli_utama", "gaya_bahasa"}


class ProfileExtract(BaseModel):
    model_config = ConfigDict(extra="forbid")

    url: ContactText

    @field_validator("url", mode="after")
    @classmethod
    def _check_url(cls, value: str) -> str:
        validated = _validate_page_url(value)
        assert validated is not None
        return validated


class ProductChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    nama: ShortText
    harga_normal: int | None = Field(default=None, ge=1, le=1_000_000_000_000)


class ProfileChanges(BaseModel):
    model_config = ConfigDict(extra="forbid")

    nama: ShortText | None = None
    produk: list[ProductChange] | None = Field(default=None, max_length=20)
    pembeli_utama: LongText | None = None
    gaya_bahasa: LongText | None = None
    batas_diskon_persen: int | None = Field(default=None, ge=0, le=100)
    manfaat_boleh_diklaim: list[ShortText] | None = Field(default=None, max_length=30)
    kata_terlarang: list[ShortText] | None = Field(default=None, max_length=30)
    no_wa: ContactText | None = None
    url_halaman: ContactText | None = None

    @field_validator("manfaat_boleh_diklaim", "kata_terlarang", mode="after")
    @classmethod
    def _deduplicate_items(cls, values: list[str] | None) -> list[str] | None:
        if values is None:
            return None
        seen: set[str] = set()
        result: list[str] = []
        for item in values:
            key = item.casefold()
            if key not in seen:
                seen.add(key)
                result.append(item)
        return result

    @field_validator("no_wa", mode="after")
    @classmethod
    def _validate_whatsapp(cls, value: str | None) -> str | None:
        if value is None:
            return None
        try:
            _build_whatsapp_url(value)
        except ApiError as exc:
            raise ValueError(exc.message) from exc
        return value

    @field_validator("url_halaman", mode="after")
    @classmethod
    def _validate_page_url(cls, value: str | None) -> str | None:
        return _validate_page_url(value)


class ProfileResponse(BaseModel):
    id: uuid.UUID
    versi: int
    status: Literal["draf", "dikonfirmasi"]
    isi: ProfileContent
    sumber: dict[str, str]
    dikonfirmasi_oleh: uuid.UUID | None
    dikonfirmasi_pada: datetime | None


def _build_profile_response(row) -> ProfileResponse:
    return ProfileResponse(
        id=row.id,
        versi=row.versi,
        status=row.status,
        isi=ProfileContent.model_validate(row.isi),
        sumber=row.sumber,
        dikonfirmasi_oleh=row.dikonfirmasi_oleh,
        dikonfirmasi_pada=row.dikonfirmasi_pada,
    )


def _lock_and_read_profile(conn, company_id: uuid.UUID):
    """Mengunci perusahaan lalu membaca profil terbaru di pernyataan terpisah.
    Pemisahan wajib di READ COMMITTED agar versi terbaru tidak basi setelah menunggu kunci."""
    conn.execute(
        text("select id from perusahaan where id = :company_id for update"),
        {"company_id": company_id},
    )
    return conn.execute(
        text(
            "select * from profil where perusahaan_id = :company_id"
            " order by versi desc limit 1"
        ),
        {"company_id": company_id},
    ).fetchone()


def _missing_fields(content: ProfileContent) -> list[str]:
    missing: list[str] = []
    for field, _ in _REQUIRED_LABELS:
        value = getattr(content, field)
        if value is None:
            missing.append(field)
        elif isinstance(value, str) and not value.strip():
            missing.append(field)
        elif field == "produk" and len(value) == 0:
            missing.append(field)
    return missing


@router.get(
    "/profil",
    response_model=ProfileResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def get_profile(user: CurrentUser = Depends(get_current_user)) -> ProfileResponse:
    """Membaca profil perusahaan versi terbaru, apa pun statusnya."""
    with mesin().connect() as conn:
        row = conn.execute(
            text(
                "select * from profil where perusahaan_id = :company_id"
                " order by versi desc limit 1"
            ),
            {"company_id": user.company_id},
        ).fetchone()
    if row is None:
        raise ApiError(404, "PROFIL_TIDAK_DITEMUKAN", "Profil perusahaan belum diisi.")
    return _build_profile_response(row)


def _save_profile_draft(
    conn,
    user: CurrentUser,
    current,
    old: dict,
    new: dict,
    new_source: dict[str, str],
    action: str,
) -> ProfileResponse:
    """Menyimpan perubahan ke draf yang ada atau membuat draf versi baru, lalu mencatatnya ke log aksi."""
    changed = [field for field in new if new[field] != old[field]]
    if current is not None and not changed:
        return _build_profile_response(current)

    params = {
        "isi": json.dumps(new, ensure_ascii=False),
        "sumber": json.dumps(new_source, ensure_ascii=False),
    }
    if current is not None and current.status == "draf":
        result_row = conn.execute(
            text(
                "update profil set isi = cast(:isi as jsonb), sumber = cast(:sumber as jsonb)"
                " where id = :id returning *"
            ),
            {**params, "id": current.id},
        ).fetchone()
    else:
        # Brief yang sedang berjalan merujuk ke versi profil yang sudah dikonfirmasi, jadi perubahan selalu menjadi draf baru.
        next_version = 1 if current is None else current.versi + 1
        result_row = conn.execute(
            text(
                "insert into profil (perusahaan_id, versi, status, isi, sumber)"
                " values (:company_id, :versi, 'draf', cast(:isi as jsonb), cast(:sumber as jsonb))"
                " returning *"
            ),
            {**params, "company_id": user.company_id, "versi": next_version},
        ).fetchone()

    record_action(
        conn,
        user.id,
        user.company_id,
        action,
        "profil",
        result_row.id,
        before={field: old[field] for field in changed},
        after={field: new[field] for field in changed},
    )
    return _build_profile_response(result_row)


def _extract_summary(filled: list[str], kept: list[str]) -> str:
    label_map = dict(_REQUIRED_LABELS)
    parts = [
        f"{prefix}: {_join_labels([label_map[field] for field in fields])}"
        for prefix, fields in (("Draf diisi", filled), ("Isian manual dipertahankan", kept))
        if fields
    ]
    return ". ".join(parts) or "Tidak ada isian yang ditemukan di halaman"


@router.patch(
    "/profil",
    response_model=ProfileResponse,
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
def update_profile(
    body: ProfileChanges,
    user: CurrentUser = Depends(require_role("owner")),
) -> ProfileResponse:
    """Memperbarui draf profil perusahaan atau membuat draf versi baru dari profil terkonfirmasi."""
    # Ambil bentuk penuh agar perbandingan objek bersarang (mis. produk) tidak menganggap default null sebagai perubahan.
    full_updates = body.model_dump(mode="json")
    updates = {field: full_updates[field] for field in body.model_fields_set}

    with mesin().begin() as conn:
        current = _lock_and_read_profile(conn, user.company_id)
        old = (
            ProfileContent.model_validate(current.isi).model_dump(mode="json")
            if current is not None
            else ProfileContent().model_dump(mode="json")
        )
        new = {**old, **updates}
        changed = [field for field in new if new[field] != old[field]]

        new_source = dict(current.sumber) if current is not None else {}
        for field in changed:
            if new[field] is None:
                new_source.pop(field, None)
            else:
                new_source[field] = "manual"

        return _save_profile_draft(conn, user, current, old, new, new_source, "ubah_profil")


@router.post(
    "/profil/ekstrak",
    response_model=None,
    response_class=StreamingResponse,
    responses={
        200: {
            "content": {"text/event-stream": {"schema": {"type": "string"}}},
            "description": "Aliran progres SSE ekstraksi draf profil dari halaman web.",
        },
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
)
def extract_profile(
    body: ProfileExtract,
    user: CurrentUser = Depends(require_role("owner")),
) -> StreamingResponse:
    """Merangkum halaman web perusahaan menjadi draf profil dengan sumber setiap isian."""
    url = body.url
    host = urlsplit(url).hostname or url

    def work(current_run: ProcessRun):
        try:
            page = fetch_page(url, current_run.remaining())
        except PageError as exc:
            yield current_run.step(
                "baca_halaman",
                "Halaman belum bisa dibaca",
                status="gagal",
                details_in={"url": url},
                details_out={"galat": str(exc)},
            )
            raise ProcessError("HALAMAN_TIDAK_TERBACA")

        yield current_run.step(
            "baca_halaman",
            f"Membaca halaman {host}",
            details_in={"url": url},
            details_out={"panjang": len(page)},
        )

        answer = yield from current_run.ask(
            "ekstrak_profil",
            "Merangkum isi halaman",
            build_messages(page),
            ProfileAnswer,
        )
        checked = check_answer(answer, page)
        # Jangan menyimpan draf jika batas waktu proses sudah habis saat model menjawab.
        current_run.remaining()

        with mesin().begin() as conn:
            current = _lock_and_read_profile(conn, user.company_id)
            old = (
                ProfileContent.model_validate(current.isi).model_dump(mode="json")
                if current is not None
                else ProfileContent().model_dump(mode="json")
            )
            old_source = dict(current.sumber) if current is not None else {}
            new = dict(old)
            new_source = dict(old_source)
            filled: list[str] = []
            kept: list[str] = []
            proposed = {**checked, "url_halaman": url}

            for field, value in proposed.items():
                if old_source.get(field) == "manual" and old[field] is not None:
                    if field != "url_halaman":
                        kept.append(field)
                    continue
                new[field] = value
                new_source[field] = "perkiraan" if field in _INFERRED_FIELDS else url
                if field != "url_halaman":
                    filled.append(field)

            empty = [field for field in _AI_FIELDS if field not in checked]
            profile = _save_profile_draft(conn, user, current, old, new, new_source, "ekstrak_profil")

        yield current_run.step(
            "periksa_profil",
            _extract_summary(filled, kept),
            details_out={"diisi": filled, "kosong": empty, "dipertahankan": kept},
        )
        return profile.model_dump(mode="json")

    run = start_process(user, "ekstrak_profil")
    return stream_process(run, work)


@router.post(
    "/profil/konfirmasi",
    response_model=ProfileResponse,
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
)
def confirm_profile(
    user: CurrentUser = Depends(require_role("owner")),
) -> ProfileResponse:
    """Mengonfirmasi draf profil terbaru agar menjadi acuan campaign baru."""
    with mesin().begin() as conn:
        current = _lock_and_read_profile(conn, user.company_id)
        if current is None:
            raise ApiError(404, "PROFIL_TIDAK_DITEMUKAN", "Profil perusahaan belum diisi.")
        if current.status == "dikonfirmasi":
            raise ApiError(409, "STATUS_TIDAK_SESUAI", "Profil ini sudah dikonfirmasi.")

        content = ProfileContent.model_validate(current.isi)
        missing = _missing_fields(content)
        if missing:
            label_map = dict(_REQUIRED_LABELS)
            labels = [label_map[field] for field in missing]
            raise ApiError(
                422,
                "PROFIL_BELUM_LENGKAP",
                f"Lengkapi {_join_labels(labels)} sebelum mengonfirmasi profil",
                missing,
            )

        updated = conn.execute(
            text(
                "update profil"
                " set status = 'dikonfirmasi', dikonfirmasi_oleh = :user_id, dikonfirmasi_pada = now()"
                " where id = :id returning *"
            ),
            {"user_id": user.id, "id": current.id},
        ).fetchone()
        record_action(
            conn,
            user.id,
            user.company_id,
            "konfirmasi_profil",
            "profil",
            updated.id,
            before={"status": "draf"},
            after={"status": "dikonfirmasi"},
        )

    return _build_profile_response(updated)
