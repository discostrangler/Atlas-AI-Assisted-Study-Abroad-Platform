"""PATCH /api/recruiter/applications/<id>/decision behavior."""
from __future__ import annotations

import json

import pytest

from apps.tracking.models import Application, ApplicationStatus, DecisionOutcome


def _decision_url(app_id: int) -> str:
    return f"/api/recruiter/applications/{app_id}/decision"


def _patch(client, app_id, body):
    return client.patch(_decision_url(app_id), data=json.dumps(body), content_type="application/json")


@pytest.mark.django_db
def test_anonymous_returns_401(anon_client, application):
    response = _patch(anon_client, application.id, {"decision": "admit"})
    assert response.status_code == 401


@pytest.mark.django_db
def test_student_returns_403(student_client, application):
    response = _patch(student_client, application.id, {"decision": "admit"})
    assert response.status_code == 403


@pytest.mark.django_db
def test_recruiter_owner_can_decision(recruiter_client, recruiter_user, application):
    response = _patch(recruiter_client, application.id, {"decision": "admit"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == ApplicationStatus.DECISION
    assert payload["decision_outcome"] == DecisionOutcome.ADMIT


@pytest.mark.django_db
def test_recruiter_decision_assigns_reviewer_to_acting_user(recruiter_client, recruiter_user, application):
    assert application.reviewer_id is None
    _patch(recruiter_client, application.id, {"decision": "admit"})
    application.refresh_from_db()
    assert application.reviewer_id == recruiter_user.id


@pytest.mark.django_db
def test_cross_recruiter_returns_403(other_recruiter_client, application):
    response = _patch(other_recruiter_client, application.id, {"decision": "reject"})
    assert response.status_code == 403
    application.refresh_from_db()
    assert application.status == ApplicationStatus.SUBMITTED  # unchanged
    assert application.decision_outcome is None


@pytest.mark.django_db
def test_admin_can_decision(admin_client, application):
    response = _patch(admin_client, application.id, {"decision": "waitlist"})
    assert response.status_code == 200
    application.refresh_from_db()
    assert application.decision_outcome == DecisionOutcome.WAITLIST


@pytest.mark.django_db
def test_admin_preserves_existing_reviewer(admin_client, recruiter_user, application):
    application.reviewer = recruiter_user
    application.save(update_fields=["reviewer"])
    response = _patch(admin_client, application.id, {"decision": "waitlist"})
    assert response.status_code == 200
    application.refresh_from_db()
    assert application.reviewer_id == recruiter_user.id  # untouched


@pytest.mark.django_db
def test_admin_does_not_fabricate_reviewer_when_none(admin_client, application):
    assert application.reviewer_id is None
    response = _patch(admin_client, application.id, {"decision": "reject"})
    assert response.status_code == 200
    application.refresh_from_db()
    assert application.reviewer_id is None


@pytest.mark.django_db
def test_invalid_decision_returns_400(recruiter_client, application):
    response = _patch(recruiter_client, application.id, {"decision": "totally-bogus"})
    assert response.status_code == 400
    assert "decision must be one of" in response.json()["detail"]


@pytest.mark.django_db
def test_missing_application_returns_404(recruiter_client):
    response = _patch(recruiter_client, 999_999, {"decision": "admit"})
    assert response.status_code == 404


@pytest.mark.django_db
def test_non_patch_method_returns_405(recruiter_client, application):
    response = recruiter_client.get(_decision_url(application.id))
    assert response.status_code == 405
