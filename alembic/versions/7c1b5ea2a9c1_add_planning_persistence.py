"""add_planning_persistence

Revision ID: 7c1b5ea2a9c1
Revises: f0c1e2bd56e9
Create Date: 2026-04-07 15:55:00

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "7c1b5ea2a9c1"
down_revision: Union[str, Sequence[str], None] = "f0c1e2bd56e9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "planning_plans",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("application_ref", sa.String(length=100), nullable=False),
        sa.Column("application_label", sa.String(length=255), nullable=True),
        sa.Column("pace_key", sa.String(length=32), nullable=False),
        sa.Column("source", sa.String(length=32), nullable=False, server_default="generated"),
        sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("reasoning_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("risk_assessment_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("logic_summary_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("planner_backend_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("generated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("parent_plan_id", sa.Integer(), sa.ForeignKey("planning_plans.id"), nullable=True),
    )
    op.create_index("ix_planning_plans_user_id", "planning_plans", ["user_id"])
    op.create_index("ix_planning_plans_application_ref", "planning_plans", ["application_ref"])
    op.create_index("ix_planning_plans_pace_key", "planning_plans", ["pace_key"])

    op.create_table(
        "planning_plan_items",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("plan_id", sa.Integer(), sa.ForeignKey("planning_plans.id"), nullable=False),
        sa.Column("item_key", sa.String(length=120), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("planned_date", sa.String(length=10), nullable=False),
        sa.Column("deadline_reference", sa.Text(), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("rationale", sa.Text(), nullable=True),
        sa.Column("related_requirement_ids_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("dependency_ids_json", sa.Text(), nullable=False, server_default="[]"),
    )
    op.create_index("ix_planning_plan_items_plan_id", "planning_plan_items", ["plan_id"])

    op.create_table(
        "planning_assistant_messages",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("plan_id", sa.Integer(), sa.ForeignKey("planning_plans.id"), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("applied_changes_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.create_index(
        "ix_planning_assistant_messages_plan_id",
        "planning_assistant_messages",
        ["plan_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_planning_assistant_messages_plan_id", table_name="planning_assistant_messages")
    op.drop_table("planning_assistant_messages")
    op.drop_index("ix_planning_plan_items_plan_id", table_name="planning_plan_items")
    op.drop_table("planning_plan_items")
    op.drop_index("ix_planning_plans_pace_key", table_name="planning_plans")
    op.drop_index("ix_planning_plans_application_ref", table_name="planning_plans")
    op.drop_index("ix_planning_plans_user_id", table_name="planning_plans")
    op.drop_table("planning_plans")
