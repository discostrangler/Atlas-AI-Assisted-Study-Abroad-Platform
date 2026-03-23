"""Shortlist model - links User to Programs they want to apply to."""

from __future__ import annotations

from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Shortlist(Base):
    """User's shortlisted programs. Track Application uses these for 'Start application'."""

    __tablename__ = "shortlist"
    __table_args__ = (
        UniqueConstraint("user_id", "program_id", name="uq_user_program"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"), nullable=False, index=True
    )
    program_id: Mapped[int] = mapped_column(
        ForeignKey("programs.id"), nullable=False, index=True
    )

    user: Mapped["User"] = relationship("User", back_populates="shortlist")
    program: Mapped["Program"] = relationship(
        "Program", back_populates="shortlist_items"
    )
