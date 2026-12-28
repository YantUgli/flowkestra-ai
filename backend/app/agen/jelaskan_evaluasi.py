"""Pembuatan prompt dan validasi jawaban AI untuk penjelasan evaluasi campaign."""
import json
import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.aturan.evaluasi import StageStatus

_STATUS_LABELS: dict[StageStatus, str] = {
    "tercapai": "tercapai",
    "tidak_tercapai": "tidak tercapai",
    "belum_bisa_dinilai": "belum bisa dinilai",
}

_NUMBER_RE = re.compile(r"\d+(?:[.,]\d+)*")
_PLAIN_DIGITS_RE = re.compile(r"^(?:0|[1-9]\d*)$")
_INDO_THOUSANDS_RE = re.compile(r"^[1-9]\d{0,2}(?:\.\d{3})+$")
_MULTIPLIER_AFTER_RE = re.compile(
    r"\s*(?:ribu|rb|juta|jt|miliar|triliun|k)\b",
    re.IGNORECASE,
)
_PERCENT_AFTER_RE = re.compile(r"\s*(?:%|persen\b)", re.IGNORECASE)

_SYSTEM_PROMPT = (
    "Kamu adalah asisten evaluasi campaign untuk pemilik usaha. "
    "Gunakan bahasa Indonesia yang sederhana, jelas, dan mudah dipahami.\n"
    "Aturan wajib:\n"
    "- Jelaskan per tahap (reach, klik WhatsApp, order) di mana campaign sudah baik atau masih tertinggal.\n"
    "- Jangan menyebut penyebab yang tidak terlihat di data sebagai fakta; sebut sebagai kemungkinan.\n"
    "- Isi saran dengan langkah konkret yang bisa dilakukan berikutnya.\n"
    "- Gunakan hanya angka yang ada di data, ditulis dalam angka persis seperti yang diberikan "
    "(untuk angka besar gunakan format ribuan bertitik sesuai bagian penulisan).\n"
    "- Untuk persentase, tulis nilai persen dari data diikuti tanda % atau kata persen.\n"
    "- Jangan menulis angka lain apa pun, termasuk dalam bentuk kata seperti \"dua kali lipat\" atau \"setengah\".\n"
    "- Jangan menulis tanggal, daftar bernomor, atau singkatan angka seperti \"ribu\", \"rb\", \"juta\", \"jt\", "
    "\"miliar\", \"triliun\", atau \"k\".\n"
    "- Jangan mengubah status tahap apa pun; ikuti status pada data persis apa adanya.\n"
    "- Jika data suatu tahap atau omzet belum tersedia (null), katakan dengan jelas bahwa datanya belum ada.\n"
    "- Jawab hanya dalam bentuk JSON sesuai skema yang diberikan, tanpa karakter garis bawah (_)."
)


@dataclass(frozen=True)
class StageInput:
    label: str
    target: int
    result: int | None
    status: StageStatus


def _format_number(value: int) -> str:
    return f"{value:,}".replace(",", ".")


def _calculate_percent(target: int, result: int | None) -> int | None:
    if result is None or target <= 0:
        return None
    # Pakai pembagian bulat agar 99,6 tidak pernah dibulatkan menjadi 100.
    return (result * 100) // target


def build_messages(
    stages: Sequence[StageInput],
    finished: bool,
    revenue: int | None,
) -> list[dict[str, str]]:
    """Menyusun pesan sistem dan pengguna berisi angka evaluasi yang siap dijelaskan AI."""
    stage_payload: list[dict[str, Any]] = []
    for stage in stages:
        diff = abs(stage.result - stage.target) if stage.result is not None else None
        percent = _calculate_percent(stage.target, stage.result)
        stage_payload.append({
            "tahap": stage.label,
            "status": _STATUS_LABELS[stage.status],
            "target": stage.target,
            "hasil": stage.result,
            "selisih": diff,
            "persen": percent,
            "penulisan": {
                "target": _format_number(stage.target),
                "hasil": _format_number(stage.result) if stage.result is not None else None,
                "selisih": _format_number(diff) if diff is not None else None,
                "persen": f"{percent}%" if percent is not None else None,
            },
        })

    payload = {
        "selesai": finished,
        "tahap": stage_payload,
        "omzet": revenue,
        "penulisan": {
            "omzet": _format_number(revenue) if revenue is not None else None,
        },
    }
    return [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
    ]


def _validate_text(
    value: str,
    allowed_amounts: frozenset[int],
    allowed_percents: frozenset[int],
) -> str:
    if "_" in value:
        raise ValueError("Teks tidak boleh mengandung garis bawah.")
    if "\x00" in value:
        raise ValueError("Teks tidak boleh mengandung karakter tidak sah.")

    for match in _NUMBER_RE.finditer(value):
        if _MULTIPLIER_AFTER_RE.match(value, match.end()):
            raise ValueError("Teks tidak boleh memakai singkatan angka.")

        raw = match.group(0)
        if _PLAIN_DIGITS_RE.match(raw):
            parsed = int(raw)
        elif _INDO_THOUSANDS_RE.match(raw):
            parsed = int(raw.replace(".", ""))
        else:
            raise ValueError("Format angka tidak sesuai aturan.")

        if _PERCENT_AFTER_RE.match(value, match.end()):
            if parsed not in allowed_percents:
                raise ValueError("Ada persentase yang tidak berasal dari data.")
        elif parsed not in allowed_amounts:
            raise ValueError("Ada angka yang tidak berasal dari data.")

    return value


def build_answer_schema(
    stages: Sequence[StageInput],
    revenue: int | None,
) -> type[BaseModel]:
    """Membuat skema Pydantic EvaluationAnswer yang hanya mengizinkan angka dari data."""
    amounts: set[int] = set() if revenue is None else {revenue}
    percents: set[int] = set()

    for stage in stages:
        amounts.add(stage.target)
        if stage.result is not None:
            amounts.add(stage.result)
            amounts.add(abs(stage.result - stage.target))
            percent = _calculate_percent(stage.target, stage.result)
            if percent is not None:
                percents.add(percent)

    allowed_amounts = frozenset(amounts)
    allowed_percents = frozenset(percents)

    class EvaluationAnswer(BaseModel):
        model_config = ConfigDict(str_strip_whitespace=True)

        penjelasan: str = Field(min_length=1, max_length=1500)
        saran: str = Field(min_length=1, max_length=1000)

        @field_validator("penjelasan", "saran")
        @classmethod
        def validate_allowed_numbers(cls, value: str) -> str:
            return _validate_text(value, allowed_amounts, allowed_percents)

    return EvaluationAnswer
