from alembic import context
from sqlalchemy import NullPool, create_engine

from app.config import pengaturan
from app.db.koneksi import alamat_psycopg

# Migrasi memakai alamat langsung, bukan yang lewat pooler.
mesin = create_engine(
    alamat_psycopg(pengaturan().database_url_unpooled), poolclass=NullPool
)

with mesin.connect() as koneksi:
    context.configure(connection=koneksi)
    with context.begin_transaction():
        context.run_migrations()
