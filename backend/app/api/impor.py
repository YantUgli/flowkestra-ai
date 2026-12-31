import csv
import io
import json
import re
import uuid
from datetime import date

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import text

from app.api.errors import ApiError, ErrorResponse
from app.api.session import CurrentUser, require_role
from app.aturan.waktu import today_wib
from app.db.koneksi import mesin
from app.db.log import record_action

router = APIRouter()

MAX_FILE_BYTES = 2 * 1024 * 1024
MAX_ROWS = 5000
MAX_TEXT_LENGTH = 200
MAX_INTEGER = 2_147_483_647  # batas kolom int di PostgreSQL

ORDER_COLUMNS = [
    "nomor", "tanggal", "nama", "no_hp", "boleh_dihubungi", "produk", "jumlah", "total", "kode_promo", "dikomplain",
]
_YES = {"ya", "y", "yes", "true", "1"}
_NO = {"", "tidak", "no", "n", "false", "0"}


class RowProblem(BaseModel):
    baris: int
    masalah: list[str]


class ImportResponse(BaseModel):
    baru: int
    diperbarui: int
    bermasalah: list[RowProblem]


class OrderRow(BaseModel):
    nomor: str
    tanggal: date
    nama: str
    no_hp: str
    produk: str
    jumlah: int
    total: int
    kode_promo: str | None
    dikomplain: bool


def _file_error(message: str, details: list[str] | None = None) -> ApiError:
    return ApiError(422, "BERKAS_TIDAK_SAH", message, details)


async def read_csv_body(request: Request) -> bytes:
    """Membaca isi permintaan sambil menghitung ukurannya, supaya berkas besar tidak dimuat seluruhnya."""
    content = bytearray()
    async for chunk in request.stream():
        content += chunk
        if len(content) > MAX_FILE_BYTES:
            raise _file_error("Berkas terlalu besar. Batasnya 2 MB.")
    return bytes(content)


def read_csv_rows(content: bytes, columns: list[str]) -> list[tuple[int, dict[str, str] | None]]:
    """Mengubah CSV menjadi pasangan (nomor baris, isian). Isian None berarti jumlah kolomnya tidak sesuai judul."""
    try:
        decoded = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise _file_error("Berkas tidak terbaca. Simpan sebagai CSV UTF-8.") from None
    if "\0" in decoded:
        raise _file_error("Berkas tidak terbaca. Simpan sebagai CSV UTF-8.")

    # Excel berbahasa Indonesia memisahkan kolom dengan titik koma
    first_line = decoded.partition("\n")[0]
    delimiter = ";" if first_line.count(";") > first_line.count(",") else ","
    reader = csv.reader(io.StringIO(decoded, newline=""), delimiter=delimiter, strict=True)
    rows: list[tuple[int, dict[str, str] | None]] = []
    try:
        header = [name.strip().lower() for name in next(reader, [])]
        wrong = [name for name in columns if header.count(name) != 1]
        if wrong:
            raise _file_error("Judul kolom kurang atau tertulis dua kali.", wrong)
        line = reader.line_num + 1
        for cells in reader:
            if any(cell.strip() for cell in cells):
                same_length = len(cells) == len(header)
                rows.append((line, {k: v.strip() for k, v in zip(header, cells)} if same_length else None))
                if len(rows) > MAX_ROWS:
                    raise _file_error(f"Baris terlalu banyak. Batasnya {MAX_ROWS} baris per berkas.")
            line = reader.line_num + 1
    except csv.Error:
        raise _file_error(f"Berkas rusak di sekitar baris {reader.line_num}. Periksa tanda kutipnya.") from None
    if not rows:
        raise _file_error("Berkas tidak berisi data.")
    return rows


def _normalize_phone(value: str) -> str | None:
    digits = re.sub(r"[\s().+-]", "", value)
    if digits.startswith("0"):
        digits = "62" + digits[1:]
    elif digits.startswith("8"):  # Excel membuang angka 0 di depan
        digits = "62" + digits
    return digits if re.fullmatch(r"62[1-9][0-9]{7,12}", digits) else None


def _parse_date(value: str) -> date | None:
    try:
        return date.fromisoformat(value) if re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value) else None
    except ValueError:
        return None


def _parse_integer(value: str, minimum: int) -> int | None:
    number = int(value) if re.fullmatch(r"[0-9]{1,10}", value) else -1
    return number if minimum <= number <= MAX_INTEGER else None


def _parse_flag(value: str) -> bool | None:
    word = value.lower()
    return True if word in _YES else False if word in _NO else None


class _Consents:
    """Izin dihubungi per nomor HP, diambil dari tanggal order terbaru. Izin yang bertentangan dianggap ditolak."""

    def __init__(self) -> None:
        self.latest: dict[str, tuple[date, bool]] = {}

    def add(self, phone: str, day: date, allowed: bool) -> None:
        known = self.latest.get(phone)
        if known is None or day > known[0]:
            self.latest[phone] = (day, allowed)
        elif day == known[0]:
            self.latest[phone] = (day, allowed and known[1])


def _parse_orders(rows, today: date) -> tuple[list[OrderRow], _Consents, list[RowProblem]]:
    orders: list[OrderRow] = []
    consents = _Consents()
    problems: list[RowProblem] = []
    seen: dict[tuple[str, str], int] = {}
    for line, cells in rows:
        if cells is None:
            problems.append(RowProblem(baris=line, masalah=["Jumlah kolom tidak sama dengan judulnya"]))
            continue

        found = []
        for name in ("nomor", "nama", "produk"):
            if not cells[name]:
                found.append(f"{name} kosong")
        for name in ("nomor", "nama", "produk", "kode_promo"):
            if len(cells[name]) > MAX_TEXT_LENGTH:
                found.append(f"{name} lebih dari {MAX_TEXT_LENGTH} karakter")
        day = _parse_date(cells["tanggal"])
        if day is None:
            found.append("tanggal harus berformat YYYY-MM-DD")
        elif day > today:
            found.append("tanggal belum terjadi")
        phone = _normalize_phone(cells["no_hp"])
        if phone is None:
            found.append("no_hp bukan nomor HP Indonesia")
        allowed = _parse_flag(cells["boleh_dihubungi"])
        complained = _parse_flag(cells["dikomplain"])
        for name, flag in (("boleh_dihubungi", allowed), ("dikomplain", complained)):
            if flag is None:
                found.append(f"{name} harus ya atau tidak")
        quantity = _parse_integer(cells["jumlah"], 1)
        if quantity is None:
            found.append("jumlah harus bilangan bulat minimal 1")
        total = _parse_integer(cells["total"], 0)
        if total is None:
            found.append("total harus rupiah tanpa titik atau koma")

        # Izin tetap dicatat dari baris yang bermasalah, supaya penolakan pelanggan tidak ikut terlewat
        if phone and day and day <= today:
            consents.add(phone, day, allowed is True)

        key = (cells["nomor"], cells["produk"])
        if not found and key in seen:
            found.append(f"nomor dan produk sama dengan baris {seen[key]}")
        if found:
            problems.append(RowProblem(baris=line, masalah=found))
            continue
        seen[key] = line
        orders.append(OrderRow(
            nomor=cells["nomor"], tanggal=day, nama=cells["nama"], no_hp=phone, produk=cells["produk"],
            jumlah=quantity, total=total, kode_promo=cells["kode_promo"] or None, dikomplain=complained,
        ))
    return orders, consents, problems


def _save_customers(conn, company_id: uuid.UUID, orders: list[OrderRow], consents: _Consents) -> None:
    names = {o.no_hp: o.nama for o in sorted(orders, key=lambda o: o.tanggal)}
    existing = {
        row.no_hp: row
        for row in conn.execute(
            text(
                "select g.no_hp, g.nama, g.boleh_dihubungi, max(o.tanggal) as terakhir"
                " from pelanggan g left join pesanan o on o.pelanggan_id = g.id"
                " where g.perusahaan_id = :company_id and g.no_hp = any(:phones)"
                " group by g.id"
            ),
            {"company_id": company_id, "phones": list(consents.latest)},
        )
    }
    customers = []
    for phone, (day, allowed) in consents.latest.items():
        known = existing.get(phone)
        if known is None:
            if phone not in names:
                continue  # semua barisnya bermasalah
            name = names[phone]
        elif known.terakhir and day < known.terakhir:
            continue  # berkas lama tidak mengubah data pelanggan yang lebih baru
        else:
            name = names.get(phone, known.nama)
            if known.terakhir is None or day == known.terakhir:
                allowed = allowed and known.boleh_dihubungi
        customers.append({"nama": name, "no_hp": phone, "boleh": allowed})
    conn.execute(
        text(
            "insert into pelanggan (perusahaan_id, nama, no_hp, boleh_dihubungi)"
            " select :company_id, nama, no_hp, boleh"
            " from jsonb_to_recordset(cast(:rows as jsonb)) as r(nama text, no_hp text, boleh boolean)"
            " on conflict (perusahaan_id, no_hp)"
            " do update set nama = excluded.nama, boleh_dihubungi = excluded.boleh_dihubungi"
        ),
        {"company_id": company_id, "rows": json.dumps(customers)},
    )


def _save_orders(conn, company_id: uuid.UUID, orders: list[OrderRow]) -> int:
    """Menyimpan order dan mengembalikan jumlah yang baru. Order yang sudah ada diperbarui."""
    rows = conn.execute(
        text(
            "insert into pesanan"
            " (perusahaan_id, pelanggan_id, nomor, tanggal, produk, jumlah, total, kode_promo, dikomplain)"
            " select :company_id, g.id, r.nomor, r.tanggal, r.produk, r.jumlah, r.total, r.kode_promo, r.dikomplain"
            " from jsonb_to_recordset(cast(:rows as jsonb)) as r(nomor text, tanggal date, no_hp text, produk text,"
            " jumlah int, total int, kode_promo text, dikomplain boolean)"
            " join pelanggan g on g.perusahaan_id = :company_id and g.no_hp = r.no_hp"
            " on conflict (perusahaan_id, nomor, produk) do update set"
            " pelanggan_id = excluded.pelanggan_id, tanggal = excluded.tanggal, jumlah = excluded.jumlah,"
            " total = excluded.total, kode_promo = excluded.kode_promo, dikomplain = excluded.dikomplain"
            " returning old.id is null as baru"
        ),
        {"company_id": company_id, "rows": json.dumps([o.model_dump(mode="json") for o in orders])},
    ).fetchall()
    return sum(row.baru for row in rows)


@router.post(
    "/impor/pesanan",
    response_model=ImportResponse,
    responses={401: {"model": ErrorResponse}, 403: {"model": ErrorResponse}, 422: {"model": ErrorResponse}},
    openapi_extra={"requestBody": {"required": True, "content": {"text/csv": {"schema": {"type": "string"}}}}},
)
def import_orders(
    user: CurrentUser = Depends(require_role("sales")),
    content: bytes = Depends(read_csv_body),
) -> ImportResponse:
    """Mengimpor order dari isi berkas CSV. Baris yang benar disimpan, baris bermasalah dilaporkan."""
    orders, consents, problems = _parse_orders(read_csv_rows(content, ORDER_COLUMNS), today_wib())
    with mesin().begin() as conn:
        # Impor di satu perusahaan berjalan bergantian, supaya izin pelanggan dibandingkan dengan data terbaru
        conn.execute(
            text("select id from perusahaan where id = :id for no key update"), {"id": user.company_id}
        )
        _save_customers(conn, user.company_id, orders, consents)
        created = _save_orders(conn, user.company_id, orders)
        result = ImportResponse(baru=created, diperbarui=len(orders) - created, bermasalah=problems)
        record_action(
            conn, user.id, user.company_id,
            "impor_pesanan", "perusahaan", user.company_id,
            after={"baru": result.baru, "diperbarui": result.diperbarui, "bermasalah": len(problems)},
        )
    return result
