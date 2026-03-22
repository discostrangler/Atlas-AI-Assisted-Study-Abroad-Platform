# app/services/user_service.py

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.user import User


async def get_user_by_id(
    session: AsyncSession,
    user_id: int,
) -> User | None:
    result = await session.execute(
        select(User)
        .options(
            selectinload(User.student_profile),
            selectinload(User.recruiter_profile),
        )
        .where(User.id == user_id)
    )
    return result.scalar_one_or_none()


async def get_user_by_email(
    session: AsyncSession,
    email: str,
) -> User | None:
    email = email.strip().lower()

    result = await session.execute(
        select(User).where(User.email == email)
    )
    return result.scalar_one_or_none()


async def get_user_with_profile_by_id(
    session: AsyncSession,
    user_id: int,
) -> dict | None:
    user = await get_user_by_id(session, user_id)
    if not user:
        return None

    profile = user.student_profile if user.role == "student" else user.recruiter_profile

    return {
        "user": user,
        "profile": profile,
    }