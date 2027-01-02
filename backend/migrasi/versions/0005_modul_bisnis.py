"""Tabel modul bisnis: workspace, marketing, studio, CRM, ruang AI, dan admin."""
from pathlib import Path

from alembic import op

revision = "0005"
down_revision = "0004"


def upgrade() -> None:
    sql = Path(__file__).with_suffix(".sql").read_text(encoding="utf-8")
    op.get_bind().connection.driver_connection.execute(sql)


def downgrade() -> None:
    sql = Path(__file__).with_suffix(".sql").read_text(encoding="utf-8")
    tables = [line.split()[2] for line in sql.splitlines() if line.startswith("CREATE TABLE ")]
    op.execute("drop trigger hapus_modul_bisnis on perusahaan")
    op.execute("drop function hapus_modul_bisnis()")
    op.execute(f"drop table {', '.join(tables)} cascade")
