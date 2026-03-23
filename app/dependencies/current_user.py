from __future__ import annotations

from fastapi import Depends, Header, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models.user import User


async def get_current_user(
    session: AsyncSession = Depends(get_db),
    x_demo_user_id: int | None = Header(default=None),
) -> User:
    """
    Temporary mock current user dependency.

    Reads user ID from request header:
    X-Demo-User-Id: <int>
    """

    if x_demo_user_id is None:
        raise HTTPException(status_code=401, detail="Missing X-Demo-User-Id header")

    user = await session.get(User, x_demo_user_id)

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    return user
