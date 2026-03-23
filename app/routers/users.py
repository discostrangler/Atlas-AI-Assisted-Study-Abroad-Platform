# app/routers/users.py

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.schemas.user import UserWithProfileResponse
from app.services.user_service import get_user_with_profile_by_id

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/{user_id}", response_model=UserWithProfileResponse)
async def get_user(
    user_id: int,
    session: AsyncSession = Depends(get_db),
):
    result = await get_user_with_profile_by_id(session, user_id)

    if not result:
        raise HTTPException(status_code=404, detail="User not found")

    return result
