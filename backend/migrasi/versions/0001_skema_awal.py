"""Skema awal, 18 tabel dari Rancangan Teknis 0.1."""
from pathlib import Path

from alembic import op

revision = "0001"
down_revision = None

TABEL = (
    "perusahaan, pengguna, profil, campaign, brief, proses, langkah, pesan, temuan, "
    "tugas, pelanggan, pesanan, aset, tautan, kunjungan, metrik, evaluasi, log_aksi"
)


def upgrade() -> None:
    sql = Path(__file__).with_suffix(".sql").read_text(encoding="utf-8")
    # Dikirim langsung ke psycopg, karena SQLAlchemy membaca tanda % di SQL sebagai parameter.
    op.get_bind().connection.driver_connection.execute(sql)


def downgrade() -> None:
    op.execute(f"drop table {TABEL} cascade")
