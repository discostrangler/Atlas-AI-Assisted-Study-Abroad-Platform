from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel

from app.schemas.profile import (
    RecruiterProfileResponse,
    StudentProfileResponse,
)


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class UserWithProfileResponse(BaseModel):
    user: UserResponse
    profile: StudentProfileResponse | RecruiterProfileResponse
