# app/routers/onboarding.py

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.dependencies.current_user import require_role
from app.schemas.onboarding import (
    RecruiterOnboardingRequest,
    StudentOnboardingRequest,
)
from app.schemas.user import UserWithProfileResponse
from app.services.onboarding_service import (
    create_recruiter_onboarding,
    create_student_onboarding,
)

router = APIRouter(prefix="/api/onboarding", tags=["onboarding"])


@router.post("/student", response_model=UserWithProfileResponse)
async def student_onboarding(
    data: StudentOnboardingRequest,
    session: AsyncSession = Depends(get_db),
):
    return await create_student_onboarding(session, data)


@router.post("/recruiter", response_model=UserWithProfileResponse, dependencies=[Depends(require_role("recruiter"))])
async def recruiter_onboarding(
    data: RecruiterOnboardingRequest,
    session: AsyncSession = Depends(get_db),
):
    return await create_recruiter_onboarding(session, data)
