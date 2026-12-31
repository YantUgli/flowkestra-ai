"""Kolom pilihan di pesan, untuk pilihan jawaban yang ditawarkan AI."""
from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade() -> None:
    op.execute(
        "alter table pesan add column pilihan jsonb constraint pesan_pilihan_check"
        " check (case when jsonb_typeof(pilihan) = 'array'"
        " then jsonb_array_length(pilihan) between 2 and 4 else pilihan is null end)"
    )


def downgrade() -> None:
    op.execute("alter table pesan drop column pilihan")
