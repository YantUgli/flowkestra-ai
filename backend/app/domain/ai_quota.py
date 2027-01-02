"""Batas panggilan AI modul bisnis, per pemilik kuota dan untuk seluruh aplikasi dalam 24 jam."""
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import pengaturan

_QUOTA_LOCK = 7_355_611


def record_ai_call(db: Session, owner: str) -> None:
    """Mencatat satu panggilan, atau menolak kalau batasnya sudah tercapai."""
    cfg = pengaturan()
    db.execute(text("select pg_advisory_xact_lock(:lock)"), {"lock": _QUOTA_LOCK})
    own, total = db.execute(
        text("select count(*) filter (where pemilik = :owner),"
             " count(*) + (select count(*) from proses where mulai > now() - interval '24 hours')"
             " from pemakaian_ai where pada > now() - interval '24 hours'"),
        {"owner": owner},
    ).one()
    if own >= cfg.workspace_ai_daily_limit or total >= cfg.daily_process_limit:
        db.commit()
        raise HTTPException(status_code=429, detail={
            "code": "BATAS_PROSES_AI", "message": "Batas pemakaian AI hari ini sudah tercapai. Coba lagi besok."})
    db.execute(text("insert into pemakaian_ai (pemilik) values (:owner)"), {"owner": owner})
    # Disimpan sekarang supaya kuncinya tidak ditahan selama model menjawab
    db.commit()
