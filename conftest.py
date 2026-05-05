"""Test bootstrap.

Local default: Django falls back to its built-in SQLite for fast smoke tests.
CI override: set DJANGO_DATABASE_URL=postgres://... to run against Postgres.
Either way, this file refuses to run if the resolved database looks like Supabase.
"""
from __future__ import annotations


def pytest_configure(config):
    import django

    django.setup()
    from django.conf import settings

    db = settings.DATABASES.get("default", {})
    host = (db.get("HOST") or "").lower()
    name = str(db.get("NAME") or "").lower()
    suspicious = ("supabase", "pooler.supabase.com")
    if any(token in host for token in suspicious) or any(token in name for token in suspicious):
        raise RuntimeError(
            f"Refusing to run tests against a Supabase-looking database "
            f"(HOST={host!r}, NAME={name!r}). Override DJANGO_DATABASE_URL "
            f"to a dedicated test database."
        )
