"""Kolom pembuat_hash di perusahaan, untuk membatasi ruang demo per pengunjung."""
from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade() -> None:
    op.execute("alter table perusahaan add column pembuat_hash text")
    op.execute(
        "create index perusahaan_pembuat_idx on perusahaan (pembuat_hash, dibuat_pada)"
    )


def downgrade() -> None:
    op.execute("drop index perusahaan_pembuat_idx")
    op.execute("alter table perusahaan drop column pembuat_hash")
