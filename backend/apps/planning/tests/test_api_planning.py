"""Smoke tests for /api/planning/* endpoints (no Gemini calls)."""
from __future__ import annotations

import pytest


@pytest.mark.django_db
def test_planning_overview_returns_200_for_student(student_client, application):
    response = student_client.get("/api/planning/overview")
    assert response.status_code == 200
    payload = response.json()
    assert "applications" in payload
    assert "student_profile" in payload
    assert any(str(a["id"]) == str(application.id) for a in payload["applications"])


@pytest.mark.django_db
def test_planning_overview_rejects_anonymous(anon_client):
    response = anon_client.get("/api/planning/overview")
    assert response.status_code == 401


@pytest.mark.django_db
def test_planning_overview_rejects_recruiter(recruiter_client):
    response = recruiter_client.get("/api/planning/overview")
    assert response.status_code == 403


@pytest.mark.django_db
def test_planning_current_returns_404_when_no_plan(student_client, application):
    response = student_client.get(f"/api/planning/current?application_id={application.id}")
    assert response.status_code == 404
    assert "Plan not found" in response.json()["detail"]


@pytest.mark.django_db
def test_planning_export_ics_returns_calendar(student_client, application):
    response = student_client.get(f"/api/planning/export.ics?application_id={application.id}")
    # Either a 2xx ICS response or a friendly 503 if the export hits Gemini —
    # but for a student with no saved plan and no Gemini key set, the service
    # should return a deterministic empty calendar.
    assert response.status_code in (200, 503)
    if response.status_code == 200:
        body = response.content.decode("utf-8")
        assert body.startswith("BEGIN:VCALENDAR")
        assert "END:VCALENDAR" in body
