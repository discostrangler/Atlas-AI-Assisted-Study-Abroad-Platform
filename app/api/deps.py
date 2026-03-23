"""FastAPI dependencies."""

from __future__ import annotations

from fastapi import Request

from app.core.config import settings


async def get_current_user_id(request: Request) -> int:
    """Return current user ID. Replace with real auth (JWT/session) later."""
    # TODO: Extract from Authorization header or session when auth is implemented
    return settings.demo_user_id
