"""Application-related schemas."""

from __future__ import annotations

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field


class ApplicationStatusEnum(str, Enum):
    NOT_STARTED = "not_started"
    IN_PROGRESS = "in_progress"
    SUBMITTED = "submitted"
    DECISION = "decision"


class MilestoneStatusEnum(str, Enum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"


# --- Request ---
class ApplicationCreate(BaseModel):
    """Create application from program."""

    program_id: int = Field(..., gt=0, description="Program ID")


class ApplicationStatusUpdate(BaseModel):
    """Update application status."""

    status: ApplicationStatusEnum


class MilestoneStatusUpdate(BaseModel):
    """Update milestone status."""

    status: MilestoneStatusEnum


# --- Response ---
class ProgramBrief(BaseModel):
    id: int
    name: str
    university: str
    country: str | None

    class Config:
        from_attributes = True


class TaskBrief(BaseModel):
    id: int
    name: str
    completed: bool
    order: int

    class Config:
        from_attributes = True


class MilestoneBrief(BaseModel):
    id: int
    name: str
    status: str
    order: int
    tasks: list[TaskBrief] = []

    class Config:
        from_attributes = True


class ApplicationResponse(BaseModel):
    """Application with program and milestones."""

    id: int
    status: str
    program: ProgramBrief
    milestones: list[MilestoneBrief] = []
    created_at: datetime | None = None

    class Config:
        from_attributes = True
