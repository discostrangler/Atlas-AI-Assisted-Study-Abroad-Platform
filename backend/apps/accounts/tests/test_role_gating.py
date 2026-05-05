"""Role-gating matrix for representative recruiter + admin endpoints."""
from __future__ import annotations

import pytest


# (path, role -> expected_status)
RECRUITER_ENDPOINTS = [
    ("/api/recruiter/postings", {
        "anon": 401, "student": 403, "recruiter": 200, "admin": 200,
    }),
    ("/api/recruiter/applications", {
        "anon": 401, "student": 403, "recruiter": 200, "admin": 200,
    }),
    ("/api/recruiter/dashboard/summary", {
        "anon": 401, "student": 403, "recruiter": 200, "admin": 200,
    }),
    ("/api/recruiter/settings/branding", {
        "anon": 401, "student": 403, "recruiter": 200, "admin": 200,
    }),
    ("/api/recruiter/settings/notifications", {
        "anon": 401, "student": 403, "recruiter": 200, "admin": 200,
    }),
]

ADMIN_ENDPOINTS = [
    ("/api/admin/users", {
        "anon": 401, "student": 403, "recruiter": 403, "admin": 200,
    }),
]


@pytest.fixture
def clients_by_role(anon_client, student_client, recruiter_client, admin_client):
    return {
        "anon": anon_client,
        "student": student_client,
        "recruiter": recruiter_client,
        "admin": admin_client,
    }


def _flatten(endpoints):
    cases = []
    for path, expected in endpoints:
        for role, status in expected.items():
            cases.append((path, role, status))
    return cases


@pytest.mark.django_db
@pytest.mark.parametrize("path,role,expected_status", _flatten(RECRUITER_ENDPOINTS))
def test_recruiter_endpoint_role_gating(path, role, expected_status, clients_by_role):
    client = clients_by_role[role]
    response = client.get(path)
    assert response.status_code == expected_status, (
        f"GET {path} as {role}: expected {expected_status}, got {response.status_code} ({response.content!r})"
    )


@pytest.mark.django_db
@pytest.mark.parametrize("path,role,expected_status", _flatten(ADMIN_ENDPOINTS))
def test_admin_endpoint_role_gating(path, role, expected_status, clients_by_role):
    client = clients_by_role[role]
    response = client.get(path)
    assert response.status_code == expected_status, (
        f"GET {path} as {role}: expected {expected_status}, got {response.status_code} ({response.content!r})"
    )
