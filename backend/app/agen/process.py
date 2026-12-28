"""Proses AI: manajemen proses, langkah, dan streaming SSE."""
import json
import logging
import time
import uuid
from typing import Any, Callable, Generator, Literal, TypeVar

from fastapi.concurrency import run_in_threadpool
from fastapi.encoders import jsonable_encoder
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import text

from app.agen.model import ModelError, Provider, call_model, configured_providers, parse_reply
from app.api.errors import ApiError
from app.api.session import CurrentUser
from app.config import pengaturan
from app.db.koneksi import mesin

log = logging.getLogger("flowkestra")

T = TypeVar("T", bound=BaseModel)

PROCESS_SECONDS = 120
CALL_SECONDS = 30
STALE_SECONDS = 150

# Nomor advisory lock berbeda dari demo.py (7_355_608)
_PROCESS_LOCK = 7_355_609

FAILURE_MESSAGES: dict[str, str] = {
    "MODEL_GAGAL": "AI belum bisa menjawab. Coba lagi.",
    "PROSES_TERLALU_LAMA": "Proses AI terlalu lama. Coba lagi.",
    "KONEKSI_TERPUTUS": "Koneksi terputus sebelum proses selesai. Coba lagi.",
    "PROSES_GAGAL": "Proses AI gagal. Coba lagi.",
}

ProcessKind = Literal[
    "ekstrak_profil", "susun_brief", "susun_tugas", "jawab_chat",
    "buat_caption", "buat_pesan", "jelaskan_evaluasi",
]


class ProcessError(Exception):
    def __init__(self, code: str) -> None:
        self.code = code
        super().__init__(code)


def start_process(
    user: CurrentUser,
    kind: ProcessKind,
    campaign_id: uuid.UUID | None = None,
) -> "ProcessRun":
    """Memulai proses baru untuk pengguna, atau melempar ApiError."""
    cfg = pengaturan()

    with mesin().begin() as conn:
        conn.execute(text("select pg_advisory_xact_lock(:lock)"), {"lock": _PROCESS_LOCK})

        if campaign_id is not None:
            hit = conn.scalar(
                text("select id from campaign where id = :cid and perusahaan_id = :pid"),
                {"cid": campaign_id, "pid": user.company_id},
            )
            if hit is None:
                raise ApiError(404, "CAMPAIGN_TIDAK_DITEMUKAN", "Campaign tidak ditemukan.")

        # Proses yang terputus tanpa sempat ditutup tidak boleh menahan pengguna
        conn.execute(
            text(
                "update proses set status = 'gagal', galat = 'PROSES_TERLALU_LAMA', selesai = now()"
                " where pengguna_id = :uid and status = 'berjalan'"
                " and mulai < now() - make_interval(secs => :stale)"
            ),
            {"uid": user.id, "stale": STALE_SECONDS},
        )

        running = conn.scalar(
            text("select id from proses where pengguna_id = :uid and status = 'berjalan'"),
            {"uid": user.id},
        )
        if running is not None:
            raise ApiError(409, "PROSES_MASIH_BERJALAN",
                           "Proses AI sebelumnya masih berjalan. Tunggu sampai selesai.")

        company_count = conn.scalar(
            text("select count(*) from proses where perusahaan_id = :cid"),
            {"cid": user.company_id},
        )
        if company_count >= cfg.room_process_limit:
            raise ApiError(429, "BATAS_PROSES_AI",
                           "Batas proses AI untuk ruang demo ini sudah tercapai.")

        daily_count = conn.scalar(
            text("select count(*) from proses where mulai > now() - interval '24 hours'"),
        )
        if daily_count >= cfg.daily_process_limit:
            raise ApiError(429, "BATAS_PROSES_AI",
                           "Batas proses AI hari ini sudah tercapai. Coba lagi besok.")

        row = conn.execute(
            text(
                "insert into proses (perusahaan_id, campaign_id, pengguna_id, jenis)"
                " values (:cid, :camp, :uid, :jenis) returning id"
            ),
            {"cid": user.company_id, "camp": campaign_id, "uid": user.id, "jenis": kind},
        ).fetchone()

    return ProcessRun(row.id, kind)


class ProcessRun:
    """Representasi proses yang sedang berjalan."""

    def __init__(self, id: uuid.UUID, kind: ProcessKind) -> None:
        self.id = id
        self.kind = kind
        self._start = time.monotonic()
        self._step_count = 0
        self._last_step_at = time.monotonic()
        self._model: str | None = None
        self._tokens_in = 0
        self._tokens_out = 0

    def remaining(self) -> float:
        """Detik tersisa dari PROCESS_SECONDS. Melempar ProcessError jika habis."""
        left = PROCESS_SECONDS - (time.monotonic() - self._start)
        if left <= 0:
            raise ProcessError("PROSES_TERLALU_LAMA")
        return left

    def step(
        self,
        name: str,
        summary: str,
        *,
        status: Literal["selesai", "diulang", "gagal"] = "selesai",
        details_in: dict | None = None,
        details_out: dict | None = None,
    ) -> str:
        """Menyimpan satu langkah ke database dan mengembalikan teks SSE event langkah."""
        now = time.monotonic()
        durasi_ms = int((now - self._last_step_at) * 1000)
        self._last_step_at = now
        self._step_count += 1
        urutan = self._step_count

        keluaran = {"ringkasan": summary, **(details_out or {})}

        with mesin().begin() as conn:
            conn.execute(
                text(
                    "insert into langkah (proses_id, urutan, nama, masukan, keluaran, status, durasi_ms)"
                    " values (:pid, :urutan, :nama,"
                    " cast(:masukan as jsonb), cast(:keluaran as jsonb), :status, :durasi)"
                ),
                {
                    "pid": self.id, "urutan": urutan, "nama": name,
                    "masukan": json.dumps(details_in, ensure_ascii=False) if details_in is not None else None,
                    "keluaran": json.dumps(keluaran, ensure_ascii=False),
                    "status": status, "durasi": durasi_ms,
                },
            )
            conn.execute(
                text(
                    "update proses set model = :model,"
                    " token_masuk = :tin, token_keluar = :tout where id = :pid"
                ),
                {"model": self._model, "tin": self._tokens_in, "tout": self._tokens_out, "pid": self.id},
            )

        return _sse("langkah", {"urutan": urutan, "nama": name, "ringkasan": summary, "status": status})

    def ask(
        self,
        name: str,
        summary: str,
        messages: list[dict[str, str]],
        schema: type[T],
    ) -> Generator[str, None, T]:
        """Memanggil model dengan fallback dan mengembalikan hasil yang sudah divalidasi."""
        providers = configured_providers()
        if not providers:
            log.error("Tidak ada penyedia model yang dikonfigurasi")
            raise ProcessError("MODEL_GAGAL")

        # Urutan: provider utama, provider utama lagi, lalu fallback
        attempts: list[Provider] = providers[:1] + providers

        for i, provider in enumerate(attempts):
            is_last = i == len(attempts) - 1
            timeout = min(CALL_SECONDS, self.remaining())
            self._model = provider.model

            try:
                reply = call_model(provider, messages, schema, timeout)
                self._tokens_in += reply.tokens_in
                self._tokens_out += reply.tokens_out
                result = parse_reply(reply, schema)
            except ModelError as exc:
                step_summary = (
                    "AI belum bisa menjawab" if is_last
                    else "Jawaban AI belum bisa dipakai, mencoba lagi"
                )
                yield self.step(
                    name, step_summary,
                    status="gagal" if is_last else "diulang",
                    details_in={"model": provider.model, "pesan": messages},
                    details_out={"galat": str(exc)},
                )
                if is_last:
                    raise ProcessError("MODEL_GAGAL")
                continue

            yield self.step(
                name, summary,
                details_in={"model": provider.model, "pesan": messages},
                details_out={"jawaban": result.model_dump(mode="json")},
            )
            return result

        raise ProcessError("MODEL_GAGAL")

    def finish(self) -> None:
        """Menandai proses selesai."""
        with mesin().begin() as conn:
            changed = conn.scalar(
                text(
                    "update proses set status = 'selesai', selesai = now()"
                    " where id = :pid and status = 'berjalan' returning id"
                ),
                {"pid": self.id},
            )
        if changed is None:
            raise ProcessError("PROSES_TERLALU_LAMA")

    def fail(self, code: str) -> None:
        """Menandai proses gagal. Tidak melempar exception meski database gagal."""
        try:
            with mesin().begin() as conn:
                conn.execute(
                    text(
                        "update proses set status = 'gagal', galat = :galat, selesai = now()"
                        " where id = :pid and status = 'berjalan'"
                    ),
                    {"galat": code, "pid": self.id},
                )
        except Exception:
            log.exception("Gagal mencatat kegagalan proses %s", self.id)


Work = Callable[[ProcessRun], Generator[str, None, dict[str, Any]]]


def _sse(name: str, data: dict) -> str:
    return f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _gagal_event(code: str) -> str:
    return _sse("gagal", {"kode": code, "pesan": FAILURE_MESSAGES.get(code, FAILURE_MESSAGES["PROSES_GAGAL"])})


class _ProcessStream(StreamingResponse):
    def __init__(self, run: ProcessRun, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self._run = run

    async def __call__(self, scope, receive, send) -> None:
        """Saat klien memutus koneksi, generator berhenti di tengah tanpa pemberitahuan.
        Karena itu proses yang belum ditutup ditandai gagal di sini, supaya bisa langsung dicoba lagi."""
        try:
            await super().__call__(scope, receive, send)
        finally:
            await run_in_threadpool(self._run.fail, "KONEKSI_TERPUTUS")


def stream_process(run: ProcessRun, work: Work) -> StreamingResponse:
    """Mengembalikan StreamingResponse SSE untuk satu proses AI."""

    def _generate():
        try:
            yield _sse("mulai", {"proses_id": str(run.id), "jenis": run.kind})
            result = yield from work(run)
            result_json = jsonable_encoder(result)
            run.finish()
            yield _sse("selesai", {"proses_id": str(run.id), "hasil": result_json})
        except ProcessError as exc:
            run.fail(exc.code)
            yield _gagal_event(exc.code)
        except Exception:
            log.exception("Proses %s gagal tak terduga", run.id)
            run.fail("PROSES_GAGAL")
            yield _gagal_event("PROSES_GAGAL")

    return _ProcessStream(
        run,
        _generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
