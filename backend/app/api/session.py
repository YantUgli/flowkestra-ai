import hashlib
import hmac
import uuid
from dataclasses import dataclass

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import text

from app.api.errors import ApiError
from app.config import pengaturan
from app.db.koneksi import mesin

_bearer = HTTPBearer(auto_error=False)


def _invalid_token_error() -> ApiError:
    return ApiError(
        status=401,
        code="TOKEN_TIDAK_SAH",
        message="Sesi tidak berlaku. Buat ruang demo baru.",
        details=[],
        headers={"WWW-Authenticate": "Bearer"},
    )


def create_token(user_id: uuid.UUID) -> str:
    hex_id = user_id.hex
    key = pengaturan().token_secret.get_secret_value().encode()
    signature = hmac.new(key, hex_id.encode(), hashlib.sha256).hexdigest()
    return f"{hex_id}.{signature}"


def read_token(token: str) -> uuid.UUID | None:
    hex_id, sep, received_sig = token.partition(".")
    if not sep:
        return None
    key = pengaturan().token_secret.get_secret_value().encode()
    expected_sig = hmac.new(key, hex_id.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected_sig.encode(), received_sig.encode()):
        return None
    return uuid.UUID(hex_id)


@dataclass(frozen=True)
class CurrentUser:
    id: uuid.UUID
    name: str
    role: str
    company_id: uuid.UUID
    company_name: str


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> CurrentUser:
    if credentials is None:
        raise _invalid_token_error()

    user_id = read_token(credentials.credentials)
    if user_id is None:
        raise _invalid_token_error()

    with mesin().connect() as conn:
        row = conn.execute(
            text(
                "select p.id, p.nama, p.peran, p.perusahaan_id, pr.nama as company_name"
                " from pengguna p"
                " join perusahaan pr on pr.id = p.perusahaan_id"
                " where p.id = :id"
            ),
            {"id": user_id},
        ).fetchone()

    if row is None:
        raise _invalid_token_error()

    return CurrentUser(
        id=row.id,
        name=row.nama,
        role=row.peran,
        company_id=row.perusahaan_id,
        company_name=row.company_name,
    )


_ROLE_LABEL: dict[str, str] = {
    "owner": "Owner",
    "kreatif": "Kreatif",
    "marketing": "Marketing",
    "sales": "Sales",
}


def require_role(*roles: str):
    """Pembuat dependency yang memastikan pengguna memiliki salah satu peran tertentu."""

    def _dependency(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in roles:
            if len(roles) == 1:
                msg = f"Tindakan ini hanya untuk peran {_ROLE_LABEL[roles[0]]}."
            else:
                labels = [_ROLE_LABEL[r] for r in roles]
                msg = "Tindakan ini hanya untuk peran " + ", ".join(labels[:-1]) + f", atau {labels[-1]}."
            raise ApiError(status=403, code="PERAN_TIDAK_BERHAK", message=msg)
        return user

    return _dependency
