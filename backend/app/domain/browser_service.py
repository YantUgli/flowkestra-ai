"""Pemanggilan layanan browser terpisah beserta pembatas pemakaian per jam."""
import logging
from typing import Any

import httpx
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import pengaturan
from app.domain.public_limit import record_attempt

log = logging.getLogger("flowkestra")

_BROWSER_LOCK = 7_355_612
_BROWSER_ACTION = "browser"
_FORWARDED_STATUSES = frozenset({409, 413, 422, 502, 503, 504})


def _error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


def unavailable() -> HTTPException:
    return _error(503, "BROWSER_TIDAK_TERSEDIA", "Browser di server sedang tidak tersedia. Coba lagi nanti.")


def configured() -> bool:
    cfg = pengaturan()
    return bool(cfg.browser_service_url.strip() and cfg.browser_service_secret.get_secret_value().strip())


def record_browser_use(db: Session, workspace_id: str) -> None:
    """Mencatat satu pemakaian browser, atau menolak kalau batas per jam tercapai."""
    cfg = pengaturan()
    db.execute(text("select pg_advisory_xact_lock(:lock)"), {"lock": _BROWSER_LOCK})
    own, total = db.execute(
        text(
            "select count(*) filter (where pengunjung = :workspace_id), count(*)"
            " from percobaan_publik"
            " where aksi = :action and pada > now() - interval '60 minutes'"
        ),
        {"action": _BROWSER_ACTION, "workspace_id": workspace_id},
    ).one()
    if own >= cfg.workspace_browser_hourly_limit or total >= cfg.browser_hourly_limit:
        db.commit()
        raise _error(
            429,
            "BATAS_BROWSER",
            "Batas pemakaian browser jam ini sudah tercapai. Coba lagi nanti.",
        )
    # Langsung commit agar koneksi database tidak tertahan selama Chrome bekerja
    record_attempt(db, _BROWSER_ACTION, workspace_id)


def call_browser(path: str, payload: dict[str, Any]) -> dict[str, Any]:
    cfg = pengaturan()
    base = cfg.browser_service_url.strip().rstrip("/")
    secret = cfg.browser_service_secret.get_secret_value().strip()
    if not base or not secret:
        raise unavailable()
    clean_payload = {key: value for key, value in payload.items() if value is not None}
    try:
        response = httpx.post(
            f"{base}{path}",
            json=clean_payload,
            headers={"Authorization": f"Bearer {secret}"},
            timeout=httpx.Timeout(55.0, connect=5.0),
        )
    except (httpx.HTTPError, httpx.InvalidURL) as exc:
        log.warning("browser service unreachable: path=%s err=%s", path, type(exc).__name__)
        raise unavailable() from None

    try:
        data = response.json()
    except ValueError:
        log.warning("browser service non-json response: path=%s status=%s", path, response.status_code)
        raise unavailable() from None

    if response.status_code in _FORWARDED_STATUSES and isinstance(data, dict):
        error = data.get("error")
        if isinstance(error, dict):
            code = error.get("kode")
            message = error.get("pesan")
            if isinstance(code, str) and code.strip() and isinstance(message, str) and message.strip():
                raise _error(response.status_code, code.strip(), message.strip())

    if not response.is_success or not isinstance(data, dict):
        log.warning("browser service unexpected response: path=%s status=%s", path, response.status_code)
        raise unavailable()

    return data
