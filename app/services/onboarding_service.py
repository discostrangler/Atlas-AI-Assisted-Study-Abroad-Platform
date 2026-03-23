from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.recruiter_profile import RecruiterProfile
from app.models.student_profile import StudentProfile
from app.models.user import User
from app.schemas.onboarding import (
    RecruiterOnboardingRequest,
    StudentOnboardingRequest,
)
from app.services.user_service import get_user_by_email


async def create_student_onboarding(
    session: AsyncSession,
    data: StudentOnboardingRequest,
) -> dict:
    existing = await get_user_by_email(session, data.email)
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    if data.role != "student":
        raise HTTPException(status_code=400, detail="Invalid role")

    user = User(
        email=data.email,
        full_name=data.full_name,
        role="student",
    )

    session.add(user)
    await session.flush()

    profile = StudentProfile(
        user_id=user.id,
        citizenship=data.citizenship.value,
        current_education=data.current_education,
        target_degree=data.target_degree.value,
        target_country=data.target_country.value,
    )

    session.add(profile)

    await session.commit()
    await session.refresh(user)
    await session.refresh(profile)

    return {
        "user": user,
        "profile": profile,
    }


async def create_recruiter_onboarding(
    session: AsyncSession,
    data: RecruiterOnboardingRequest,
) -> dict:
    existing = await get_user_by_email(session, data.email)
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    if data.role != "recruiter":
        raise HTTPException(status_code=400, detail="Invalid role")

    user = User(
        email=data.email,
        full_name=data.full_name,
        role="recruiter",
    )

    session.add(user)
    await session.flush()

    profile = RecruiterProfile(
        user_id=user.id,
        university_name=data.university_name,
        job_title=data.job_title,
        department=data.department,
        work_email=data.work_email,
    )

    session.add(profile)

    await session.commit()
    await session.refresh(user)
    await session.refresh(profile)

    return {
        "user": user,
        "profile": profile,
    }
