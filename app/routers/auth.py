from __future__ import annotations

from datetime import datetime, timedelta, timezone

from email_validator import EmailNotValidError, validate_email
from fastapi import APIRouter, Depends, HTTPException, Request
from jose import jwt
from sqlalchemy.ext.asyncio import AsyncSession
from app.main import limiter

from app.core.config import settings
from app.core.security import hash_password, verify_password
from app.db import get_db
from app.models.user import User
from app.schemas.user import (
    TokenResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserRegisterResponse,
)
from app.services.user_service import get_user_by_email

router = APIRouter()


@limiter.limit("5/minute")
@router.post("/register", response_model=UserRegisterResponse)
async def register(
    request: UserRegisterRequest,
    request_obj: Request,
    session: AsyncSession = Depends(get_db),
) -> UserRegisterResponse:
    # Validate email
    try:
        validate_email(request.email)
    except EmailNotValidError:
        raise HTTPException(status_code=422, detail="Invalid email format")

    # Validate password length
    if len(request.password) < 8:
        raise HTTPException(status_code=422, detail="Password must be at least 8 characters")

    # Check if user already exists
    existing_user = await get_user_by_email(session, request.email)
    if existing_user:
        raise HTTPException(status_code=409, detail="Email already registered")

    # Hash password and create user
    password_hash = hash_password(request.password)
    new_user = User(
        email=request.email.lower().strip(),
        password_hash=password_hash,
        full_name=request.full_name,
        role=request.role,
    )
    session.add(new_user)
    await session.commit()
    await session.refresh(new_user)

    return UserRegisterResponse(id=new_user.id, email=new_user.email, role=new_user.role)


@limiter.limit("10/minute")
@router.post("/login", response_model=TokenResponse)
async def login(
    request: UserLoginRequest,
    request_obj: Request,
    session: AsyncSession = Depends(get_db),
) -> TokenResponse:
    # Get user by email
    user = await get_user_by_email(session, request.email)
    if not user or not verify_password(request.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    # Create JWT token
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {"sub": str(user.id), "exp": expire}
    access_token = jwt.encode(payload, settings.secret_key, algorithm=settings.algorithm)

    return TokenResponse(access_token=access_token)