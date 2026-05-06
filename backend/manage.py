#!/usr/bin/env python
"""Django's command-line utility for administrative tasks."""
import os
import sys


def _should_auto_apply_migrations(argv: list[str]) -> bool:
    return (
        len(argv) > 1
        and argv[1] == "runserver"
        and os.environ.get("ATLAS_AUTO_MIGRATE", "1") != "0"
        and os.environ.get("RUN_MAIN") != "true"
    )


def _apply_pending_migrations() -> None:
    import django

    django.setup()

    from django.core.management import call_command
    from django.db import DEFAULT_DB_ALIAS, connections
    from django.db.migrations.executor import MigrationExecutor

    connection = connections[DEFAULT_DB_ALIAS]
    executor = MigrationExecutor(connection)
    targets = executor.loader.graph.leaf_nodes()
    plan = executor.migration_plan(targets)

    if not plan:
        return

    print("Applying pending Django migrations before starting runserver...")
    call_command("migrate", interactive=False)


def main():
    """Run administrative tasks."""
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Are you sure it's installed and "
            "available on your PYTHONPATH environment variable? Did you "
            "forget to activate a virtual environment?"
        ) from exc

    if _should_auto_apply_migrations(sys.argv):
        _apply_pending_migrations()

    execute_from_command_line(sys.argv)


if __name__ == '__main__':
    main()
