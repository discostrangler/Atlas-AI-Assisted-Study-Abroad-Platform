"""seed_demo_interactions: counts, idempotency, and field-refresh behavior."""
from __future__ import annotations

import pytest
from django.core.management import call_command

from apps.tracking.models import (
    Application,
    ApplicationRubricScore,
    ApplicationStatus,
    Program,
)


SEED_CMD = "seed_demo_interactions"


def _run(recruiter_user):
    call_command(SEED_CMD, "--recruiter-email", recruiter_user.email, verbosity=0)


@pytest.mark.django_db
def test_first_run_creates_expected_counts(recruiter_user):
    pre_apps = Application.objects.count()
    pre_progs = Program.objects.count()

    _run(recruiter_user)

    assert Program.objects.count() == pre_progs + 2
    # Seeder defines 7 demo students × 2 programs with overlap → exactly 11 applications.
    assert Application.objects.count() == pre_apps + 11
    # Recruiter owns the two new programs.
    owned = Program.objects.filter(created_by=recruiter_user)
    assert owned.count() == 2
    names = sorted(owned.values_list("name", flat=True))
    assert names == sorted(
        ["MS in Computer Science — Demo Track A", "MS in Data Science — Demo Track B"]
    )


@pytest.mark.django_db
def test_second_run_is_idempotent_on_counts(recruiter_user):
    _run(recruiter_user)
    apps_after_first = Application.objects.count()
    progs_after_first = Program.objects.count()

    _run(recruiter_user)

    assert Application.objects.count() == apps_after_first
    assert Program.objects.count() == progs_after_first


@pytest.mark.django_db
def test_second_run_refreshes_seeded_application_fields(recruiter_user):
    _run(recruiter_user)
    # Pick any seeded application and mutate its status, then re-seed and confirm it was reset.
    seeded_app = (
        Application.objects.filter(program__created_by=recruiter_user)
        .order_by("id")
        .first()
    )
    assert seeded_app is not None
    seeded_app.status = ApplicationStatus.NOT_STARTED
    seeded_app.decision_outcome = None
    seeded_app.internal_notes = "test mutation"
    seeded_app.save(update_fields=["status", "decision_outcome", "internal_notes"])

    _run(recruiter_user)
    seeded_app.refresh_from_db()
    assert seeded_app.internal_notes != "test mutation"  # field was refreshed back to seed value


@pytest.mark.django_db
def test_second_run_replaces_recruiters_rubric_rows(recruiter_user):
    _run(recruiter_user)
    seeded_app = (
        Application.objects.filter(program__created_by=recruiter_user)
        .order_by("id")
        .first()
    )
    # Add a stray rubric row not in the seed for this recruiter.
    ApplicationRubricScore.objects.create(
        application=seeded_app,
        reviewer=recruiter_user,
        key="custom-extra",
        label="Manual override",
        weight_pct=10,
        score=5.0,
    )
    assert ApplicationRubricScore.objects.filter(
        application=seeded_app, reviewer=recruiter_user, key="custom-extra"
    ).exists()

    _run(recruiter_user)

    # The custom row should be gone — seeder deletes all of (app, reviewer)'s rows.
    assert not ApplicationRubricScore.objects.filter(
        application=seeded_app, reviewer=recruiter_user, key="custom-extra"
    ).exists()
