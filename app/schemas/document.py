"""Document-related schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class DocumentCreate(BaseModel):
    """Create document (used with file upload form)."""

    doc_type: str = Field(..., min_length=1, max_length=50)
    label: str | None = Field(None, max_length=255)


class DocumentVersionCreate(BaseModel):
    """Add document version (used with file upload form)."""

    notes: str | None = Field(None, max_length=500)


class DocumentMap(BaseModel):
    """Map document to application."""

    document_id: int = Field(..., gt=0)
    requirement_type: str | None = Field(None, max_length=100)
