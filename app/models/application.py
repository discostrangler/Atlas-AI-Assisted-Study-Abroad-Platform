"""Application model - core domain object for Track Application."""

from __future__ import annotations

from datetime import datetime
from enum import Enum as PyEnum

from sqlalchemy import DateTime, Enum, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class ApplicationStatus(str, PyEnum):
    """Application workflow status."""

    NOT_STARTED = "not_started"
    IN_PROGRESS = "in_progress"
    SUBMITTED = "submitted"
    DECISION = "decision"


class Application(Base):
    """Student application to a program. Links to milestones, tasks, and documents."""

    __tablename__ = "applications"
    __table_args__ = (
        UniqueConstraint("user_id", "program_id", name="uq_application_user_program"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"), nullable=False, index=True
    )
    program_id: Mapped[int] = mapped_column(
        ForeignKey("programs.id"), nullable=False, index=True
    )
    status: Mapped[ApplicationStatus] = mapped_column(
        Enum(ApplicationStatus), default=ApplicationStatus.NOT_STARTED
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    user: Mapped["User"] = relationship("User", back_populates="applications")
    program: Mapped["Program"] = relationship("Program", back_populates="applications")
    milestones: Mapped[list["Milestone"]] = relationship(
        "Milestone", back_populates="application", cascade="all, delete-orphan"
    )
    document_mappings: Mapped[list["ApplicationDocument"]] = relationship(
        "ApplicationDocument",
        back_populates="application",
        cascade="all, delete-orphan",
    )


class ApplicationDocument(Base):
    """Maps a document (and optionally a specific version) to an application requirement."""

    __tablename__ = "application_documents"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    application_id: Mapped[int] = mapped_column(
        ForeignKey("applications.id"), nullable=False
    )
    document_id: Mapped[int] = mapped_column(ForeignKey("documents.id"), nullable=False)
    document_version_id: Mapped[int | None] = mapped_column(
        ForeignKey("document_versions.id"), nullable=True
    )  # If null, use latest version
    requirement_type: Mapped[str | None] = mapped_column(
        String(100), nullable=True
    )  # e.g. "personal_statement", "cv", "transcript"

    application: Mapped["Application"] = relationship(
        "Application", back_populates="document_mappings"
    )
    document: Mapped["Document"] = relationship(
        "Document", back_populates="application_mappings"
    )
    document_version: Mapped["DocumentVersion | None"] = relationship(
        "DocumentVersion", back_populates="application_mappings"
    )
