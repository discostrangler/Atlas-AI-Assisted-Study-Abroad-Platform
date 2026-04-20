"""Bootstrap the configured database with migrations and demo seed data."""

from __future__ import annotations

import asyncio
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text

from app.core.config import settings
from app.seed import seed_async


def _sync_database_url() -> str:
    url = settings.database_url
    if url.startswith("sqlite+aiosqlite"):
        return url.replace("sqlite+aiosqlite", "sqlite", 1)
    if url.startswith("postgresql+asyncpg"):
        return url.replace("postgresql+asyncpg", "postgresql+psycopg", 1)
    return url


def _has_existing_domain_tables() -> bool:
    engine = create_engine(_sync_database_url())
    try:
        inspector = inspect(engine)
        table_names = set(inspector.get_table_names())
        domain_tables = {
            "users",
            "programs",
            "applications",
            "documents",
            "document_versions",
            "milestones",
            "tasks",
            "shortlist",
        }
        return bool(table_names & domain_tables)
    finally:
        engine.dispose()


def _has_alembic_version() -> bool:
    engine = create_engine(_sync_database_url())
    try:
        inspector = inspect(engine)
        if "alembic_version" not in inspector.get_table_names():
            return False
        with engine.connect() as conn:
            row = conn.execute(text("select version_num from alembic_version limit 1")).first()
        return row is not None
    finally:
        engine.dispose()


def upgrade_db() -> None:
    cfg = Config(str(Path(__file__).resolve().parent.parent / "alembic.ini"))
    if _has_alembic_version():
        command.upgrade(cfg, "head")
        return
    if _has_existing_domain_tables():
        command.stamp(cfg, "head")
        return
    command.upgrade(cfg, "head")


def main() -> None:
    upgrade_db()
    asyncio.run(seed_async())


if __name__ == "__main__":
    main()
