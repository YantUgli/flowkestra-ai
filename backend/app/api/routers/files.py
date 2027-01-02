"""Unggah berkas: minta tiket, kirim isinya, lalu pakai id-nya di data lain."""
import hashlib
import hmac
import time

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_editor_ctx, require_member_ctx, require_user
from app.config import get_settings, pengaturan
from app.db.models import User
from app.db.models_catatan import WorkspaceFile
from app.db.session import get_db

router = APIRouter(tags=["files"])

# Vercel menolak permintaan di atas 4,5 MB
MAX_BYTES = 4 * 1024 * 1024
TICKET_SECONDS = 600
IMAGE_SIGNATURES = {
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/gif": (b"GIF87a", b"GIF89a"),
    "image/webp": (b"RIFF",),
}
# Gambar dan media tampil di halaman publik, jadi dibuka lewat id acak. Dokumen hanya untuk anggota workspace.
SHOWN_TYPES = {*IMAGE_SIGNATURES, "image/svg+xml", "image/x-icon", "image/vnd.microsoft.icon", "image/avif",
               "audio/mpeg", "audio/mp4", "audio/ogg", "audio/webm", "audio/wav", "video/mp4", "video/webm"}
DOCUMENT_TYPES = {
    "application/pdf", "application/json", "application/octet-stream", "application/msword", "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain", "text/csv", "text/markdown"}


def _error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


def _sign(payload: str) -> str:
    return hmac.new(get_settings().auth_secret.encode(), f"unggah:{payload}".encode(), hashlib.sha256).hexdigest()


@router.post("/workspaces/{workspace_id}/files/ticket", status_code=201)
def create_ticket(workspace_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Layar mengirim berkas tanpa token, jadi izinnya ada di dalam tiket yang berlaku sepuluh menit."""
    require_editor_ctx(db, user, workspace_id)
    payload = f"{workspace_id}~{user.id}~{int(time.time()) + TICKET_SECONDS}"
    return {"ticket": f"{payload}~{_sign(payload)}", "max_bytes": MAX_BYTES}


def _read_ticket(ticket: str) -> tuple[str, str]:
    payload, _, signature = ticket.rpartition("~")
    parts = payload.split("~")
    if len(parts) != 3 or not hmac.compare_digest(signature, _sign(payload)) or int(parts[2]) < time.time():
        raise _error(403, "TIKET_TIDAK_BERLAKU", "Izin unggah sudah tidak berlaku. Coba unggah lagi.")
    return parts[0], parts[1]


def _claim_space(db: Session, workspace_id: str, size: int) -> None:
    db.execute(text("select pg_advisory_xact_lock(hashtextextended(:key, 0))"), {"key": f"berkas:{workspace_id}"})
    used = db.scalar(select(func.coalesce(func.sum(WorkspaceFile.size_bytes), 0)).where(
        WorkspaceFile.workspace_id == workspace_id))
    if used + size > pengaturan().workspace_files_limit_mb * 1024 * 1024:
        raise _error(413, "RUANG_BERKAS_PENUH", "Ruang penyimpanan berkas workspace ini sudah penuh.")


@router.post("/files/upload/{ticket}", status_code=201)
async def upload_file(ticket: str, request: Request, db: Session = Depends(get_db)) -> dict:
    workspace_id, user_id = _read_ticket(ticket)
    content = bytearray()
    async for chunk in request.stream():
        content += chunk
        if len(content) > MAX_BYTES:
            raise _error(413, "BERKAS_TERLALU_BESAR", "Ukuran berkas paling besar 4 MB.")
    if not content:
        raise _error(422, "BERKAS_KOSONG", "Berkasnya kosong.")
    content_type = (request.headers.get("content-type") or "").split(";")[0].strip().lower()
    if content_type not in SHOWN_TYPES | DOCUMENT_TYPES:
        raise _error(415, "JENIS_BERKAS", "Jenis berkas ini belum didukung.")
    signatures = IMAGE_SIGNATURES.get(content_type)
    if signatures and not bytes(content).startswith(signatures):
        raise _error(415, "JENIS_BERKAS", "Isi berkas tidak sesuai dengan jenisnya.")
    _claim_space(db, workspace_id, len(content))
    row = WorkspaceFile(workspace_id=workspace_id, content_type=content_type, size_bytes=len(content),
                        content=bytes(content), created_by=user_id)
    db.add(row)
    db.commit()
    return {"storageId": row.id, "contentType": content_type, "sizeBytes": row.size_bytes}


@router.get("/files/{file_id}", response_class=Response)
def read_file(file_id: str, user: User | None = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    row = db.get(WorkspaceFile, file_id)
    if row is None:
        raise _error(404, "NOT_FOUND", "Berkas tidak ditemukan.")
    shown = row.content_type in SHOWN_TYPES
    if not shown:
        if user is None:
            raise _error(401, "UNAUTHENTICATED", "Masuk dulu untuk membuka dokumen ini.")
        require_member_ctx(db, user, row.workspace_id)
    return Response(row.content, media_type=row.content_type, headers={
        "Cache-Control": "public, max-age=31536000, immutable" if shown else "private, no-store",
        "Content-Disposition": "inline" if shown else "attachment",
        # Berkas dari pengguna tidak boleh menjalankan skrip, termasuk SVG
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "X-Content-Type-Options": "nosniff"})


@router.delete("/files/{file_id}")
def delete_file(file_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    row = db.get(WorkspaceFile, file_id)
    if row is None:
        raise _error(404, "NOT_FOUND", "Berkas tidak ditemukan.")
    require_editor_ctx(db, user, row.workspace_id)
    db.delete(row)
    db.commit()
    return {"ok": True}
