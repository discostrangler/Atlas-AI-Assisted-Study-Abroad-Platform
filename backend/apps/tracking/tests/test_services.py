"""apps.tracking.services unit tests."""
from __future__ import annotations

import pytest

from apps.tracking.models import (
    Application,
    ApplicationStatus,
    DecisionOutcome,
    Shortlist,
)
from apps.tracking.services import (
    add_to_shortlist,
    create_application,
    remove_from_shortlist,
    set_application_recruiter_decision,
)


@pytest.mark.django_db
def test_set_decision_updates_status_and_outcome(application):
    result = set_application_recruiter_decision(application.id, "admit")
    assert result is not None
    assert result.status == ApplicationStatus.DECISION
    assert result.decision_outcome == DecisionOutcome.ADMIT


@pytest.mark.django_db
def test_set_decision_with_reviewer_none_preserves_existing_reviewer(application, recruiter_user):
    application.reviewer = recruiter_user
    application.save(update_fields=["reviewer"])
    set_application_recruiter_decision(application.id, "waitlist", reviewer=None)
    application.refresh_from_db()
    assert application.reviewer_id == recruiter_user.id  # untouched


@pytest.mark.django_db
def test_set_decision_with_reviewer_user_assigns_reviewer(application, recruiter_user):
    assert application.reviewer_id is None
    set_application_recruiter_decision(application.id, "admit", reviewer=recruiter_user)
    application.refresh_from_db()
    assert application.reviewer_id == recruiter_user.id


@pytest.mark.django_db
def test_set_decision_invalid_value_raises(application):
    with pytest.raises(ValueError, match="Invalid decision"):
        set_application_recruiter_decision(application.id, "totally-bogus")


@pytest.mark.django_db
def test_set_decision_missing_application_returns_none():
    assert set_application_recruiter_decision(999_999, "admit") is None


@pytest.mark.django_db
def test_create_application_succeeds(student_user, program):
    application = create_application(student_user, program.id)
    assert application.id is not None
    assert application.user_id == student_user.id
    assert application.program_id == program.id


@pytest.mark.django_db
def test_create_application_duplicate_raises(student_user, program):
    create_application(student_user, program.id)
    with pytest.raises(ValueError, match="already exists"):
        create_application(student_user, program.id)


@pytest.mark.django_db
def test_create_application_unknown_program_raises(student_user):
    with pytest.raises(ValueError, match="Program not found"):
        create_application(student_user, 999_999)


@pytest.mark.django_db
def test_shortlist_add_then_remove(student_user, program):
    assert add_to_shortlist(student_user, program.id) is True
    assert Shortlist.objects.filter(user=student_user, program=program).exists()
    # idempotent: adding twice returns False (already shortlisted)
    assert add_to_shortlist(student_user, program.id) is False
    assert remove_from_shortlist(student_user, program.id) is True
    assert not Shortlist.objects.filter(user=student_user, program=program).exists()
    # removing again is a no-op
    assert remove_from_shortlist(student_user, program.id) is False


@pytest.mark.django_db
def test_shortlist_unknown_program_raises(student_user):
    with pytest.raises(ValueError, match="Program not found"):
        add_to_shortlist(student_user, 999_999)
