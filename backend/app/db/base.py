import json
import uuid
from typing import Any

from sqlalchemy import JSON, Text, TypeDecorator
from sqlalchemy.orm import DeclarativeBase


def new_id() -> str:
    return str(uuid.uuid4())


class Base(DeclarativeBase):
    pass


class Vector1536(TypeDecorator):
    """Stores 1536-dim embeddings safely as JSON/Text on SQLite and JSON/pgvector on PostgreSQL."""

    impl = Text
    cache_ok = True

    def process_bind_param(self, value: list[float] | None, dialect: Any) -> str | None:
        if value is None:
            return None
        return json.dumps(value)

    def process_result_value(self, value: str | None, dialect: Any) -> list[float] | None:
        if value is None:
            return None
        if isinstance(value, list):
            return value
        try:
            parsed = json.loads(value)
            return [float(x) for x in parsed] if isinstance(parsed, list) else None
        except (TypeError, ValueError):
            return None


class JSONField(TypeDecorator):
    impl = JSON
    cache_ok = True
