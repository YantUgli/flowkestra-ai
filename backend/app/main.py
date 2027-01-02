import logging

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.api.antrean import router as antrean_router
from app.api.aset import router as aset_router
from app.api.brief import router as brief_router
from app.api.campaign import router as campaign_router
from app.api.demo import router as demo_router
from app.api.errors import ApiError, handle_api_error, handle_validation_error
from app.api.evaluasi import router as evaluasi_router
from app.api.impor import router as impor_router
from app.api.log import router as log_router
from app.api.metrik import router as metrik_router
from app.api.pelanggan import router as pelanggan_router
from app.api.pesan import router as pesan_router
from app.api.peta import router as peta_router
from app.api.profil import router as profil_router
from app.api.proses import router as proses_router
from app.api.tautan import public_router as tautan_public_router
from app.api.tautan import router as tautan_router
from app.api.tugas import router as tugas_router
from app.api.routers import MODULE_ROUTERS
from app.api.workspace_room import router as workspace_room_router
from app.config import pengaturan
from app.db.koneksi import mesin

log = logging.getLogger("flowkestra")

app = FastAPI(title="Flowkestra API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=pengaturan().frontend_origins,
    allow_methods=["*"],
    allow_headers=["*"],
    max_age=7200,
)

app.include_router(demo_router, prefix="/api/v1")
app.include_router(antrean_router, prefix="/api/v1")
app.include_router(aset_router, prefix="/api/v1")
app.include_router(brief_router, prefix="/api/v1")
app.include_router(campaign_router, prefix="/api/v1")
app.include_router(evaluasi_router, prefix="/api/v1")
app.include_router(impor_router, prefix="/api/v1")
app.include_router(log_router, prefix="/api/v1")
app.include_router(metrik_router, prefix="/api/v1")
app.include_router(pelanggan_router, prefix="/api/v1")
app.include_router(pesan_router, prefix="/api/v1")
app.include_router(peta_router, prefix="/api/v1")
app.include_router(profil_router, prefix="/api/v1")
app.include_router(proses_router, prefix="/api/v1")
app.include_router(tautan_router, prefix="/api/v1")
app.include_router(tugas_router, prefix="/api/v1")
app.include_router(tautan_public_router)
app.include_router(workspace_room_router, prefix="/api/v1")
for module_router in MODULE_ROUTERS:
    app.include_router(module_router, prefix="/api/v1")
app.add_exception_handler(ApiError, handle_api_error)
app.add_exception_handler(RequestValidationError, handle_validation_error)


@app.get("/api/v1/sehat")
def sehat():
    """Cek backend dan database."""
    try:
        with mesin().connect() as koneksi:
            koneksi.execute(text("select 1"))
    except SQLAlchemyError:
        log.exception("Database tidak dapat dihubungi")
        return JSONResponse(
            status_code=503,
            content={
                "error": {
                    "kode": "DATABASE_TIDAK_TERHUBUNG",
                    "pesan": "Database belum dapat dihubungi. Coba lagi sebentar.",
                    "rincian": [],
                }
            },
        )
    return {"status": "ok", "database": "ok"}
