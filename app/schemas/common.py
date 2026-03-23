"""Common response schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class ErrorResponse(BaseModel):
    """Standard error response."""

    code: str = Field(..., description="Error code")
    message: str = Field(..., description="Human-readable message")
    detail: str | None = Field(None, description="Additional detail")


class MessageResponse(BaseModel):
    """Generic message response."""

    message: str
    id: int | None = None
