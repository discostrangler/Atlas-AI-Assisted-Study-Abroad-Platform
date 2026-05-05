"""GET/PUT /api/recruiter/applications/<id>/rubric behavior."""
from __future__ import annotations

import json

import pytest

from apps.tracking.models import ApplicationRubricScore


def _rubric_url(app_id: int) -> str:
    return f"/api/recruiter/applications/{app_id}/rubric"


def _put(client, app_id, body):
    return client.put(_rubric_url(app_id), data=json.dumps(body), content_type="application/json")


def _valid_rows():
    return {
        "rows": [
            {"key": "research", "label": "Research potential", "weight_pct": 30, "score": 8.0},
            {"key": "sop", "label": "Statement of purpose", "weight_pct": 20, "score": 7.5},
        ]
    }


@pytest.mark.django_db
def test_anonymous_get_returns_401(anon_client, application):
    response = anon_client.get(_rubric_url(application.id))
    assert response.status_code == 401


@pytest.mark.django_db
def test_student_get_returns_403(student_client, application):
    response = student_client.get(_rubric_url(application.id))
    assert response.status_code == 403


@pytest.mark.django_db
def test_owner_get_returns_empty_rows(recruiter_client, application):
    response = recruiter_client.get(_rubric_url(application.id))
    assert response.status_code == 200
    payload = response.json()
    assert payload["application_id"] == application.id
    assert payload["rows"] == []


@pytest.mark.django_db
def test_owner_can_put_rubric_rows(recruiter_client, recruiter_user, application):
    response = _put(recruiter_client, application.id, _valid_rows())
    assert response.status_code == 200
    payload = response.json()
    assert len(payload["rows"]) == 2
    keys = {row["key"] for row in payload["rows"]}
    assert keys == {"research", "sop"}
    assert ApplicationRubricScore.objects.filter(
        application=application, reviewer=recruiter_user
    ).count() == 2


@pytest.mark.django_db
def test_put_replaces_previous_rows_no_duplicates(recruiter_client, recruiter_user, application):
    _put(recruiter_client, application.id, _valid_rows())
    new_payload = {
        "rows": [
            {"key": "academics", "label": "Academic record", "weight_pct": 30, "score": 9.1},
        ]
    }
    response = _put(recruiter_client, application.id, new_payload)
    assert response.status_code == 200
    rows = ApplicationRubricScore.objects.filter(
        application=application, reviewer=recruiter_user
    )
    assert rows.count() == 1
    assert rows.first().key == "academics"


@pytest.mark.django_db
def test_cross_recruiter_get_returns_403(other_recruiter_client, application):
    response = other_recruiter_client.get(_rubric_url(application.id))
    assert response.status_code == 403


@pytest.mark.django_db
def test_cross_recruiter_put_returns_403(other_recruiter_client, application):
    response = _put(other_recruiter_client, application.id, _valid_rows())
    assert response.status_code == 403


@pytest.mark.django_db
def test_invalid_payload_returns_400_when_rows_missing(recruiter_client, application):
    response = _put(recruiter_client, application.id, {"not_rows": []})
    assert response.status_code == 400


@pytest.mark.django_db
def test_invalid_payload_returns_400_when_score_out_of_range(recruiter_client, application):
    body = {
        "rows": [
            {"key": "research", "label": "Research", "weight_pct": 30, "score": 999},
        ]
    }
    response = _put(recruiter_client, application.id, body)
    assert response.status_code == 400


@pytest.mark.django_db
def test_invalid_payload_returns_400_for_duplicate_keys(recruiter_client, application):
    body = {
        "rows": [
            {"key": "research", "label": "A", "weight_pct": 30, "score": 8.0},
            {"key": "research", "label": "B", "weight_pct": 30, "score": 7.0},
        ]
    }
    response = _put(recruiter_client, application.id, body)
    assert response.status_code == 400


@pytest.mark.django_db
def test_missing_application_returns_404(recruiter_client):
    response = recruiter_client.get(_rubric_url(999_999))
    assert response.status_code == 404
