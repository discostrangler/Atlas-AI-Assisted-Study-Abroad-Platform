"""App configuration. Uses env vars with sensible defaults for local dev."""
from __future__ import annotations

import os

# Use SQLite by default; set DATABASE_URL for PostgreSQL in production
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite+aiosqlite:///./atlas_abroad.db",
)

# Demo user ID when auth is not yet implemented (Kanthimathi's work)
DEMO_USER_ID = int(os.getenv("DEMO_USER_ID", "1"))
