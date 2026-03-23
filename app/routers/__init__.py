"""Route modules."""

from app.routers.onboarding import router as onboarding_router
from app.routers.users import router as users_router

__all__ = [
    "onboarding_router",
    "users_router",
]
