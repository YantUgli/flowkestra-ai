from functools import lru_cache

from sqlalchemy import Engine, NullPool, create_engine

from app.config import pengaturan


def alamat_psycopg(url: str) -> str:
    """Neon memberi alamat postgresql://, sedangkan SQLAlchemy perlu nama drivernya."""
    return url.replace("postgresql://", "postgresql+psycopg://", 1)


@lru_cache
def mesin() -> Engine:
    # Pengumpulan koneksi sudah dilakukan Neon, jadi aplikasi tidak menyimpan koneksi sendiri.
    return create_engine(
        alamat_psycopg(pengaturan().database_url),
        poolclass=NullPool,
        connect_args={"connect_timeout": 10, "prepare_threshold": None},
    )
