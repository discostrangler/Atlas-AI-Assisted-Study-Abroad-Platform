"""Smoke tests for /api/applications/*, /api/timeline/overview, /api/programs."""
from __future__ import annotations

import json

import pytest


@pytest.mark.django_db
def test_applications_overview_returns_200_for_student(student_client, application):
    response = student_client.get("/api/applications/overview")
    assert response.status_code == 200
    payload = response.json()
    assert "applications" in payload
    assert any(a["id"] == application.id for a in payload["applications"])


@pytest.mark.django_db
def test_applications_overview_rejects_anonymous(anon_client):
    response = anon_client.get("/api/applications/overview")
    assert response.status_code == 401


@pytest.mark.django_db
def test_application_detail_returns_200_for_owner(student_client, application):
    response = student_client.get(f"/api/applications/{application.id}")
    assert response.status_code == 200
    payload = response.json()
    assert payload["id"] == application.id
    assert payload["program"]["id"] == application.program_id


@pytest.mark.django_db
def test_application_detail_returns_404_for_other_student(other_student_user, application):
    """A different student requesting the same id should not see it (returns 404 — owner-scoped fetch)."""
    from django.test import Client

    from apps.accounts.auth import SESSION_USER_KEY

    client = Client()
    session = client.session
    session[SESSION_USER_KEY] = other_student_user.id
    session.save()
    response = client.get(f"/api/applications/{application.id}")
    assert response.status_code == 404


@pytest.mark.django_db
def test_timeline_overview_returns_200_for_student(student_client, application):
    response = student_client.get("/api/timeline/overview")
    assert response.status_code == 200
    payload = response.json()
    assert "applications" in payload


@pytest.mark.django_db
def test_programs_list_returns_200_for_student(student_client, program):
    response = student_client.get("/api/programs")
    assert response.status_code == 200
    payload = response.json()
    assert "programs" in payload
    assert any(p["id"] == program.id for p in payload["programs"])


@pytest.mark.django_db
def test_shortlist_add_then_remove_via_api(student_client, program):
    add_response = student_client.post(
        "/api/shortlist",
        data=json.dumps({"program_id": program.id}),
        content_type="application/json",
    )
    assert add_response.status_code == 200
    assert add_response.json()["added"] is True

    remove_response = student_client.delete(f"/api/shortlist/{program.id}")
    assert remove_response.status_code == 200
    assert remove_response.json()["removed"] is True
