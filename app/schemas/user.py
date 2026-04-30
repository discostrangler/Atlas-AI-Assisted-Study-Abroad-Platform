from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel

from app.schemas.profile import (
    RecruiterProfileResponse,
    StudentProfileResponse,
)


class UserRegisterRequest(BaseModel):
    email: str
    password: str
    full_name: str
    role: str


class UserLoginRequest(BaseModel):
    email: str
    password: str


class UserRegisterResponse(BaseModel):
    id: int
    email: str
    role: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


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
