"""Pydantic schemas for request/response validation."""
from app.schemas.application import (
    ApplicationCreate,
    ApplicationResponse,
    ApplicationStatusUpdate,
    MilestoneStatusUpdate,
)
from app.schemas.document import DocumentCreate, DocumentMap, DocumentVersionCreate
from app.schemas.common import ErrorResponse

__all__ = [
    "ApplicationCreate",
    "ApplicationResponse",
    "ApplicationStatusUpdate",
    "MilestoneStatusUpdate",
    "DocumentCreate",
    "DocumentMap",
    "DocumentVersionCreate",
    "ErrorResponse",
]
