"""Endpoint live browser dan ekspor PDF lewat layanan browser terpisah."""
import logging
from typing import Annotated, Any, Literal, TypeVar

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, ValidationError, model_validator
from sqlalchemy.orm import Session

from app.api.deps import assert_not_suspended, require_editor_ctx, require_member_ctx, require_user
from app.db.models import User
from app.db.models_fase4_5 import Room
from app.db.session import get_db
from app.domain.browser_service import call_browser, configured, record_browser_use, unavailable

router = APIRouter(tags=["browser"])
log = logging.getLogger("flowkestra")

T = TypeVar("T", bound=BaseModel)

# Catatan terenkripsi dari layanan browser supaya sesi bisa dilanjutkan di container lain.
Resume = Annotated[str | None, Field(min_length=1, max_length=60_000)]


class NavigateBody(BaseModel):
    item_id: str | None = Field(default=None, min_length=1, max_length=120)
    url: str = Field(min_length=1, max_length=2000)
    resume: Resume = None


class ActBody(BaseModel):
    item_id: str | None = Field(default=None, min_length=1, max_length=120)
    action: Literal["click", "type", "scroll", "back", "forward", "reload"]
    x: float | None = Field(default=None, ge=0, le=1280, allow_inf_nan=False)
    y: float | None = Field(default=None, ge=0, le=4000, allow_inf_nan=False)
    text: str | None = Field(default=None, min_length=1, max_length=2000)
    submit: bool = False
    delta_y: float | None = Field(default=None, ge=-4000, le=4000, allow_inf_nan=False)
    resume: Resume = None

    @model_validator(mode="after")
    def _check_required_fields(self) -> "ActBody":
        if self.action == "click" and (self.x is None or self.y is None):
            raise ValueError("Aksi click memerlukan koordinat x dan y.")
        if self.action == "type" and self.text is None:
            raise ValueError("Aksi type memerlukan teks.")
        if self.action == "scroll" and self.delta_y is None:
            raise ValueError("Aksi scroll memerlukan delta_y.")
        return self


class PdfBody(BaseModel):
    html: str = Field(min_length=1, max_length=480_000)


class BrowserViewport(BaseModel):
    width: int
    height: int


class BrowserSnapshot(BaseModel):
    url: str
    title: str
    text: str
    screenshot_data_url: str
    viewport: BrowserViewport
    resume: str | None = None


class BrowserPdf(BaseModel):
    pdf_base64: str


def _item_key(item_id: str | None) -> str:
    return (item_id or "").strip() or "default"


def _room_session(db: Session, user: User, room_id: str, item_id: str | None) -> tuple[str, str]:
    room = db.get(Room, room_id)
    if room is None:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Ruang tidak ditemukan."})
    require_editor_ctx(db, user, room.workspace_id)
    workspace_id = room.workspace_id
    # user.id masuk session_id agar sesi situs yang sudah login tidak terbagi antarteman kerja
    return workspace_id, f"{workspace_id}:{user.id}:room:{room.id}:{_item_key(item_id)}"


def _run(db: Session, workspace_id: str, path: str, payload: dict[str, Any], model: type[T]) -> T:
    if not configured():
        raise unavailable()
    record_browser_use(db, workspace_id)
    data = call_browser(path, payload)
    try:
        return model.model_validate(data)
    except ValidationError:
        log.warning("browser service response shape mismatch: path=%s", path)
        raise unavailable() from None


def _navigate_payload(session_id: str, body: NavigateBody) -> dict[str, Any]:
    return {"session_id": session_id, "url": body.url, "resume": body.resume}


def _act_payload(session_id: str, body: ActBody) -> dict[str, Any]:
    return {
        "session_id": session_id,
        "action": body.action,
        "x": body.x,
        "y": body.y,
        "text": body.text,
        "submit": body.submit if "submit" in body.model_fields_set else None,
        "delta_y": body.delta_y,
        "resume": body.resume,
    }


@router.post("/workspaces/{workspace_id}/browser/navigate", response_model=BrowserSnapshot)
def navigate_workspace(
    workspace_id: str, body: NavigateBody, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> BrowserSnapshot:
    require_editor_ctx(db, user, workspace_id)
    session_id = f"{workspace_id}:{user.id}:page:{_item_key(body.item_id)}"
    return _run(db, workspace_id, "/sessions/navigate", _navigate_payload(session_id, body), BrowserSnapshot)


@router.post("/workspaces/{workspace_id}/browser/act", response_model=BrowserSnapshot)
def act_workspace(
    workspace_id: str, body: ActBody, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> BrowserSnapshot:
    require_editor_ctx(db, user, workspace_id)
    session_id = f"{workspace_id}:{user.id}:page:{_item_key(body.item_id)}"
    return _run(db, workspace_id, "/sessions/act", _act_payload(session_id, body), BrowserSnapshot)


@router.post("/rooms/{room_id}/browser/navigate", response_model=BrowserSnapshot)
def navigate_room(
    room_id: str, body: NavigateBody, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> BrowserSnapshot:
    workspace_id, session_id = _room_session(db, user, room_id, body.item_id)
    return _run(db, workspace_id, "/sessions/navigate", _navigate_payload(session_id, body), BrowserSnapshot)


@router.post("/rooms/{room_id}/browser/act", response_model=BrowserSnapshot)
def act_room(
    room_id: str, body: ActBody, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> BrowserSnapshot:
    workspace_id, session_id = _room_session(db, user, room_id, body.item_id)
    return _run(db, workspace_id, "/sessions/act", _act_payload(session_id, body), BrowserSnapshot)


@router.post("/workspaces/{workspace_id}/browser/pdf", response_model=BrowserPdf)
def export_pdf(
    workspace_id: str, body: PdfBody, user: User = Depends(require_user), db: Session = Depends(get_db)
) -> BrowserPdf:
    ctx = require_member_ctx(db, user, workspace_id)
    assert_not_suspended(ctx.workspace)
    return _run(db, workspace_id, "/pdf", {"html": body.html}, BrowserPdf)
