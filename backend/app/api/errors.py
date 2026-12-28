from typing import Any

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel


class ErrorBody(BaseModel):
    kode: str
    pesan: str
    rincian: list[str]


class ErrorResponse(BaseModel):
    error: ErrorBody


class ApiError(Exception):
    def __init__(
        self,
        status: int,
        code: str,
        message: str,
        details: list[str] | None = None,
        headers: dict[str, Any] | None = None,
    ) -> None:
        self.status = status
        self.code = code
        self.message = message
        self.details = details or []
        self.headers = headers


async def handle_api_error(request: Request, error: ApiError) -> JSONResponse:
    return JSONResponse(
        status_code=error.status,
        content={"error": {"kode": error.code, "pesan": error.message, "rincian": error.details}},
        headers=error.headers,
    )


async def handle_validation_error(request: Request, error: RequestValidationError) -> JSONResponse:
    """Memformat 422 dari Pydantic ke format error bersama. Nilai masukan tidak dipantulkan."""
    seen: set[str] = set()
    details: list[str] = []
    for err in error.errors():
        loc = err.get("loc", ())
        # Hilangkan awalan body/path/query, gabung dengan titik
        parts = [str(p) for p in loc if p not in ("body", "path", "query")]
        field = ".".join(parts) if parts else (str(loc[0]) if loc else "body")
        if field not in seen:
            seen.add(field)
            details.append(field)
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "kode": "ISI_TIDAK_SAH",
                "pesan": "Isi permintaan tidak sah. Periksa lagi datanya.",
                "rincian": details,
            }
        },
    )
