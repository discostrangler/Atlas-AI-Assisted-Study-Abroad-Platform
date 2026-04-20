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
    """Legacy revision retained for history. Initial schema now creates the constraint."""
    pass


def downgrade() -> None:
    pass
