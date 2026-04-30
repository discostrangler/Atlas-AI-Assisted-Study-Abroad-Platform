"""Application configuration using Pydantic Settings."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Type-safe configuration loaded from environment."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # App
    app_name: str = "Atlas Abroad"
    app_env: Literal["development", "staging", "production"] = "development"
    debug: bool = False
    auto_create_schema: bool = True

    # Database (env: DATABASE_URL)
    database_url: str = "sqlite+aiosqlite:///./atlas_abroad.db"

    # Auth (env: DEMO_USER_ID) - placeholder until Kanthimathi's implementation
    demo_user_id: int = 1

    # JWT settings
    secret_key: str = "change-me-in-production"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30

    @field_validator("secret_key")
    @classmethod
    def validate_secret_key(cls, v: str, info):
        env = info.data.get("app_env", "development")
        if env == "production" and (len(v) < 32 or v == "change-me-in-production"):
            raise ValueError("SECRET_KEY must be at least 32 chars in production")
        return v

    # Storage
    storage_backend: Literal["local", "supabase"] = "local"
    upload_dir: Path = Path("uploads").resolve()
    supabase_url: str | None = None
    supabase_publishable_key: str | None = None
    supabase_secret_key: str | None = None
    supabase_storage_bucket: str = "documents"

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, v: str) -> str:
        value = (v or "").strip()
        if not value:
            return "sqlite+aiosqlite:///./atlas_abroad.db"
        if value.startswith("postgres://"):
            value = value.replace("postgres://", "postgresql://", 1)
        if value.startswith("postgresql://"):
            value = value.replace("postgresql://", "postgresql+asyncpg://", 1)
        return value

    @field_validator("upload_dir", mode="before")
    @classmethod
    def ensure_upload_dir(cls, v: str | Path) -> Path:
        p = Path(v) if isinstance(v, str) else v
        p.mkdir(parents=True, exist_ok=True)
        return p


@lru_cache
def get_settings() -> Settings:
    """Cached settings singleton."""
    return Settings()


settings = get_settings()
