from dataclasses import dataclass
from datetime import date
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

BriefText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
ChannelName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]


class BriefContent(BaseModel):
    nama_campaign: BriefText | None = None
    tujuan: BriefText | None = None
    audiens: BriefText | None = None
    produk: BriefText | None = None
    harga_normal: int | None = Field(default=None, gt=0)
    diskon_persen: int | None = Field(default=None, ge=0, le=100)
    diskon_sales_maks_persen: int | None = Field(default=None, ge=0, le=100)
    kode_promo: BriefText | None = None
    channel: list[ChannelName] | None = Field(default=None, max_length=10)
    anggaran_rupiah: int | None = Field(default=None, ge=0)
    tanggal_mulai: date | None = None
    tanggal_selesai: date | None = None
    target_reach: int | None = Field(default=None, ge=0)
    target_klik_wa: int | None = Field(default=None, ge=0)
    target_order: int | None = Field(default=None, ge=0)


_LABEL: dict[str, str] = {
    "nama_campaign": "nama campaign",
    "tujuan": "tujuan",
    "audiens": "audiens",
    "produk": "produk",
    "harga_normal": "harga normal",
    "diskon_persen": "diskon campaign",
    "diskon_sales_maks_persen": "total diskon maksimal Sales",
    "kode_promo": "kode promo",
    "channel": "channel",
    "anggaran_rupiah": "anggaran",
    "tanggal_mulai": "tanggal mulai",
    "tanggal_selesai": "tanggal selesai",
    "target_reach": "target reach",
    "target_klik_wa": "target klik WhatsApp",
    "target_order": "target order",
}


def _is_empty(value: object) -> bool:
    if value is None:
        return True
    if isinstance(value, str) and not value.strip():
        return True
    if isinstance(value, list) and len(value) == 0:
        return True
    return False


def empty_fields(content: BriefContent) -> list[str]:
    """Mengembalikan nama field yang kosong (null, string kosong/spasi, atau list kosong). Angka 0 bukan kosong."""
    return [f for f in BriefContent.model_fields if _is_empty(getattr(content, f))]


def _join_labels(labels: list[str]) -> str:
    if len(labels) == 1:
        return labels[0]
    if len(labels) == 2:
        return f"{labels[0]} dan {labels[1]}"
    return ", ".join(labels[:-1]) + f", dan {labels[-1]}"


@dataclass(frozen=True)
class BriefProblem:
    code: str
    message: str
    fields: list[str]


def find_problem(content: BriefContent, company_limit: int | None) -> BriefProblem | None:
    """Memeriksa isian brief dan mengembalikan masalah pertama yang ditemukan, atau None."""
    empty = empty_fields(content)
    if empty:
        labels = [_LABEL[f] for f in empty]
        return BriefProblem(
            code="BRIEF_BELUM_LENGKAP",
            message=f"Lengkapi {_join_labels(labels)} sebelum meminta persetujuan",
            fields=empty,
        )

    if content.tanggal_selesai < content.tanggal_mulai:  # type: ignore[operator]
        return BriefProblem(
            code="BRIEF_TIDAK_SAH",
            message="Tanggal selesai tidak boleh mendahului tanggal mulai",
            fields=["tanggal_mulai", "tanggal_selesai"],
        )

    if content.diskon_persen > content.diskon_sales_maks_persen:  # type: ignore[operator]
        return BriefProblem(
            code="BRIEF_TIDAK_SAH",
            message="Diskon campaign tidak boleh melebihi total diskon maksimal Sales",
            fields=["diskon_persen", "diskon_sales_maks_persen"],
        )

    if company_limit is None:
        return BriefProblem(
            code="BRIEF_TIDAK_SAH",
            message="Batas diskon perusahaan belum diisi. Minta Owner melengkapi profil",
            fields=["batas_diskon_persen"],
        )

    if content.diskon_sales_maks_persen > company_limit:  # type: ignore[operator]
        return BriefProblem(
            code="BRIEF_TIDAK_SAH",
            message=f"Total diskon maksimal Sales tidak boleh melebihi batas perusahaan {company_limit}%",
            fields=["diskon_sales_maks_persen"],
        )

    return None
