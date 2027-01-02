"""Isian permintaan yang tipenya, panjangnya, dan pilihannya diambil langsung dari kolom tabel."""
import json
import re
from typing import Any, ClassVar, Literal

from fastapi import HTTPException
from pydantic import BaseModel, Field, create_model
from sqlalchemy import JSON, Boolean, CheckConstraint, Float, Integer, String, select
from sqlalchemy.orm import Session

from app.db.base import Base, JSONField
from app.db.models import WorkspaceMember

MAX_JSON_BYTES = 400_000


class ColumnFields(BaseModel):
    column_names: ClassVar[tuple[str, ...]] = ()


def _choices(table: Any) -> dict[str, tuple[str, ...]]:
    found = {}
    for check in table.constraints:
        if isinstance(check, CheckConstraint):
            match = re.search(r"(\w+) IN \(([^)]*)\)", str(check.sqltext))
            if match:
                found[match[1]] = tuple(re.findall(r"'([^']*)'", match[2]))
    return found


def _field(column: Any, choices: tuple[str, ...] | None) -> tuple[Any, Any]:
    if choices:
        return Literal[choices] | None, None
    if isinstance(column.type, Boolean):
        return bool | None, None
    if isinstance(column.type, Integer):
        return int | None, Field(default=None, ge=0, le=2_000_000_000)
    if isinstance(column.type, Float):
        return float | None, Field(default=None, ge=0, allow_inf_nan=False)
    if isinstance(column.type, (JSON, JSONField)):
        return list[Any] | dict[str, Any] | None, None
    length = column.type.length if isinstance(column.type, String) else None
    return str | None, Field(default=None, max_length=length or 50_000)


def columns(model: Any, *names: str) -> type[ColumnFields]:
    """Kelas dasar permintaan. Isian yang tidak dikirim tidak mengubah apa pun."""
    table = model.__table__
    choices = _choices(table)
    fields: dict[str, Any] = {name: _field(table.c[name], choices.get(name)) for name in names}
    base = create_model(f"Kolom{model.__name__}", __base__=ColumnFields, **fields)
    base.column_names = names
    return base


def _refuse(message: str) -> None:
    raise HTTPException(status_code=422, detail={"code": "ISIAN_TIDAK_SESUAI", "message": message})


def _check(db: Session, workspace_id: str, column: Any, value: Any) -> None:
    """Rujukan harus milik workspace yang sama, dan alamat web tidak boleh memuat skrip."""
    name = column.name
    if isinstance(column.type, (JSON, JSONField)):
        if len(json.dumps(value, ensure_ascii=False).encode()) > MAX_JSON_BYTES:
            _refuse("Isinya terlalu besar untuk disimpan.")
    elif name.endswith("_url"):
        if not re.match(r"https?://", value, re.IGNORECASE):
            _refuse("Alamat web harus diawali http:// atau https://.")
    else:
        target = next((key.column.table for key in column.foreign_keys), None)
        if name.endswith("_storage_id"):
            target = Base.metadata.tables["workspace_files"]
        elif name == "agent_id":
            target = Base.metadata.tables["agents"]
        if name == "assigned_to" or (target is not None and target.name == "users"):
            found = db.scalar(select(WorkspaceMember.id).where(
                WorkspaceMember.workspace_id == workspace_id, WorkspaceMember.user_id == value))
        elif target is not None:
            found = db.scalar(select(target.c.id).where(target.c.id == value, target.c.workspace_id == workspace_id))
        else:
            return
        if not found:
            _refuse("Data yang dipilih tidak ada di workspace ini.")


def fill(db: Session, row: Any, body: ColumnFields) -> None:
    """Menyalin isian yang dikirim ke barisnya. Teks kosong atau null menghapus isi lama."""
    table = row.__table__
    for name in body.column_names:
        if name not in body.model_fields_set:
            continue
        value = getattr(body, name)
        if isinstance(value, str):
            value = value.strip() or None
        if value is None and not table.c[name].nullable:
            # Kolom wajib hanya bisa dikosongkan kalau memang boleh berisi teks kosong
            default = table.c[name].default
            if default is not None and default.is_scalar and default.arg == "" and isinstance(getattr(body, name), str):
                setattr(row, name, "")
            continue
        if value is not None:
            _check(db, row.workspace_id, table.c[name], value)
        setattr(row, name, value)


def clear(row: Any, body: BaseModel) -> None:
    """Isian yang dikirim sebagai null dikosongkan, kalau kolomnya memang boleh kosong."""
    table = row.__table__
    for name in body.model_fields_set:
        if name in table.c and getattr(body, name) is None and table.c[name].nullable:
            setattr(row, name, None)


def shown(row: Any, names: tuple[str, ...]) -> dict[str, Any]:
    return {name: getattr(row, name) for name in names}
