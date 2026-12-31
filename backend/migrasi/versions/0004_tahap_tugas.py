"""Kolom tahap di tugas untuk memetakan setiap tugas ke tahap funnel TOFU, MOFU, atau BOFU."""
from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade() -> None:
    op.execute("alter table tugas add column tahap text")
    op.execute(
        "update tugas set tahap = case peran when 'marketing' then 'tofu' when 'sales' then 'bofu' end"
    )
    op.execute("alter table tugas alter column tahap set not null")
    op.execute(
        "alter table tugas add constraint tugas_tahap_check check (tahap in ('tofu', 'mofu', 'bofu'))"
    )


def downgrade() -> None:
    op.execute("alter table tugas drop column tahap")
