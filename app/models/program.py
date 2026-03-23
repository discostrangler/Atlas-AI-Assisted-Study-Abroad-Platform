"""Program model. Shortlist data will come from Tharun's module."""

from __future__ import annotations

from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Program(Base):
    """University program. Placeholder for discovery/shortlist integration."""

    __tablename__ = "programs"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    university: Mapped[str] = mapped_column(String(255), nullable=False)
    country: Mapped[str | None] = mapped_column(String(100), nullable=True)
    major: Mapped[str | None] = mapped_column(String(255), nullable=True)
    intake_term: Mapped[str | None] = mapped_column(
        String(50), nullable=True
    )  # e.g. Fall 2026

    applications: Mapped[list["Application"]] = relationship(
        "Application", back_populates="program", cascade="all, delete-orphan"
    )
    shortlist_items: Mapped[list["Shortlist"]] = relationship(
        "Shortlist", back_populates="program", cascade="all, delete-orphan"
    )
