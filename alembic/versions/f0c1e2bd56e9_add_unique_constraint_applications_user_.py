"""add_unique_constraint_applications_user_program

Revision ID: f0c1e2bd56e9
Revises: be1c05e21e2f
Create Date: 2026-03-22 17:37:02.326874

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "f0c1e2bd56e9"
down_revision: Union[str, Sequence[str], None] = "be1c05e21e2f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add unique constraint: one application per user per program (SQLite: use unique index)."""
    conn = op.get_bind()
    # Remove duplicates: keep the one with the lowest id per (user_id, program_id)
    conn.execute(
        sa.text(
            """
            DELETE FROM applications WHERE id NOT IN (
                SELECT keep.id FROM (SELECT MIN(id) AS id FROM applications GROUP BY user_id, program_id) AS keep
            )
        """
        )
    )
    op.create_index(
        "uq_application_user_program",
        "applications",
        ["user_id", "program_id"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("uq_application_user_program", table_name="applications")
