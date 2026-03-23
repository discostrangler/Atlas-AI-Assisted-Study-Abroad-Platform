from __future__ import annotations

from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class StudentProfile(Base):
    __tablename__ = "student_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    user_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )

    citizenship: Mapped[str | None] = mapped_column(String(100), nullable=True)
    current_education: Mapped[str | None] = mapped_column(String(255), nullable=True)
    target_degree: Mapped[str | None] = mapped_column(String(100), nullable=True)
    target_country: Mapped[str | None] = mapped_column(String(100), nullable=True)

    user = relationship("User", back_populates="student_profile")
