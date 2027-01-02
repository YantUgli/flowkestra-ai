"""Batas percobaan dari pengunjung yang belum masuk, per jaringan dan per aksi.

Disimpan di database karena di Vercel setiap proses punya memorinya sendiri.
"""
from collections.abc import Callable

from fastapi import Depends, HTTPException, Request
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.visitor import visitor_hash
from app.db.session import get_db

LOGIN_FAILURES = 10
LOGIN_WINDOW_MINUTES = 15


def attempts(db: Session, action: str, visitor: str, minutes: int) -> int:
    return db.execute(
        text("select count(*) from percobaan_publik where aksi = :action and pengunjung = :visitor"
             " and pada > now() - make_interval(mins => :minutes)"),
        {"action": action, "visitor": visitor, "minutes": minutes},
    ).scalar_one()


def record_attempt(db: Session, action: str, visitor: str) -> None:
    db.execute(text("insert into percobaan_publik (aksi, pengunjung) values (:action, :visitor)"),
               {"action": action, "visitor": visitor})
    # Catatan lama tidak dipakai lagi. Dihapus sedikit demi sedikit supaya tabelnya tetap kecil
    db.execute(text("delete from percobaan_publik where id in (select id from percobaan_publik"
                    " where pada < now() - interval '1 day' order by id limit 100 for update skip locked)"))
    db.commit()


def refuse() -> None:
    raise HTTPException(status_code=429, detail={
        "code": "TERLALU_BANYAK_PERCOBAAN",
        "message": "Terlalu banyak percobaan dari jaringan ini. Coba lagi beberapa menit lagi."})


def limit_visitor(action: str, limit: int, minutes: int) -> Callable[..., None]:
    """Dependensi yang menghitung setiap permintaan ke satu aksi publik."""

    def check(request: Request, db: Session = Depends(get_db)) -> None:
        visitor = visitor_hash(request)
        # Permintaan serentak dari jaringan yang sama dihitung bergantian
        db.execute(text("select pg_advisory_xact_lock(hashtextextended(:key, 0))"), {"key": f"{action}:{visitor}"})
        if attempts(db, action, visitor, minutes) >= limit:
            db.rollback()
            refuse()
        record_attempt(db, action, visitor)

    return check
