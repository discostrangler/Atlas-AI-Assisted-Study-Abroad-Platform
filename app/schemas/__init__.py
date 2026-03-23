"""Pydantic schemas for request/response validation."""

from app.schemas.application import (
    ApplicationCreate,
    ApplicationResponse,
    ApplicationStatusUpdate,
    MilestoneStatusUpdate,
)
from app.schemas.common import ErrorResponse
from app.schemas.document import DocumentCreate, DocumentMap, DocumentVersionCreate
from app.schemas.onboarding import (
    RecruiterOnboardingRequest,
    StudentOnboardingRequest,
)
from app.schemas.profile import (
    RecruiterProfileResponse,
    StudentProfileResponse,
)
from app.schemas.user import UserResponse, UserWithProfileResponse

__all__ = [
    "ApplicationCreate",
    "ApplicationResponse",
    "ApplicationStatusUpdate",
    "MilestoneStatusUpdate",
    "DocumentCreate",
    "DocumentMap",
    "DocumentVersionCreate",
    "ErrorResponse",
    "StudentOnboardingRequest",
    "RecruiterOnboardingRequest",
    "StudentProfileResponse",
    "RecruiterProfileResponse",
    "UserResponse",
    "UserWithProfileResponse",
]
