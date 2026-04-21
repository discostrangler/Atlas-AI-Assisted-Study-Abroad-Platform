"""Persistent planning models for generated plans, plan items, and assistant messages."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class PlanningPlan(Base):
    __tablename__ = "planning_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    application_ref: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    application_label: Mapped[str | None] = mapped_column(String(255), nullable=True)
    pace_key: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    source: Mapped[str] = mapped_column(String(32), nullable=False, default="generated")
    is_current: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    reasoning_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    risk_assessment_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    logic_summary_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    planner_backend_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    generated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    parent_plan_id: Mapped[int | None] = mapped_column(
        ForeignKey("planning_plans.id"), nullable=True
    )

    items: Mapped[list["PlanningPlanItem"]] = relationship(
        "PlanningPlanItem", back_populates="plan", cascade="all, delete-orphan", order_by="PlanningPlanItem.position"
    )
    assistant_messages: Mapped[list["PlanningAssistantMessage"]] = relationship(
        "PlanningAssistantMessage",
        back_populates="plan",
        cascade="all, delete-orphan",
        order_by="PlanningAssistantMessage.created_at",
    )


class PlanningPlanItem(Base):
    __tablename__ = "planning_plan_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plan_id: Mapped[int] = mapped_column(ForeignKey("planning_plans.id"), nullable=False, index=True)
    item_key: Mapped[str | None] = mapped_column(String(120), nullable=True)
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    planned_date: Mapped[str] = mapped_column(String(10), nullable=False)
    deadline_reference: Mapped[str | None] = mapped_column(Text, nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    rationale: Mapped[str | None] = mapped_column(Text, nullable=True)
    related_requirement_ids_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    dependency_ids_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")

    plan: Mapped["PlanningPlan"] = relationship("PlanningPlan", back_populates="items")


class PlanningAssistantMessage(Base):
    __tablename__ = "planning_assistant_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plan_id: Mapped[int] = mapped_column(ForeignKey("planning_plans.id"), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    applied_changes_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)

    plan: Mapped["PlanningPlan"] = relationship("PlanningPlan", back_populates="assistant_messages")
