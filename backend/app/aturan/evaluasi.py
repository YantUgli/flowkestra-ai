from datetime import date
from typing import Literal

StageStatus = Literal["tercapai", "tidak_tercapai", "belum_bisa_dinilai"]


def is_finished(end: date, today: date) -> bool:
    """Mengembalikan True hanya setelah tanggal selesai terlewati."""
    return today > end


def judge_stage(target: int, result: int | None, finished: bool) -> StageStatus:
    """Menilai satu tahap funnel berdasarkan target, hasil, dan status selesai campaign."""
    if result is None:
        return "belum_bisa_dinilai"
    if result >= target:
        return "tercapai"
    return "tidak_tercapai" if finished else "belum_bisa_dinilai"
