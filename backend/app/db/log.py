import json
import uuid
from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import Connection


def record_action(
    conn: Connection,
    user_id: uuid.UUID,
    company_id: uuid.UUID,
    action: str,
    object_type: str,
    object_id: uuid.UUID,
    before: dict[str, Any] | None = None,
    after: dict[str, Any] | None = None,
) -> None:
    """Menyimpan satu baris ke log_aksi. before/after yang None disimpan sebagai SQL NULL."""
    conn.execute(
        text(
            "insert into log_aksi (pengguna_id, perusahaan_id, aksi, objek, objek_id, sebelum, sesudah)"
            " values (:pengguna_id, :perusahaan_id, :aksi, :objek, :objek_id,"
            " cast(:sebelum as jsonb), cast(:sesudah as jsonb))"
        ),
        {
            "pengguna_id": user_id,
            "perusahaan_id": company_id,
            "aksi": action,
            "objek": object_type,
            "objek_id": object_id,
            "sebelum": json.dumps(before, ensure_ascii=False) if before is not None else None,
            "sesudah": json.dumps(after, ensure_ascii=False) if after is not None else None,
        },
    )
