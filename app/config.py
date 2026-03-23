from __future__ import annotations

import os

APP_NAME = os.getenv("APP_NAME", "Atlas Abroad")
APP_ENV = os.getenv("APP_ENV", "development")
DEBUG = os.getenv("DEBUG", "true").lower() == "true"

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite+aiosqlite:///./atlas_abroad.db",
)

DEMO_USER_ID = int(os.getenv("DEMO_USER_ID", "1"))
