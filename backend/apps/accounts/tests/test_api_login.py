"""POST /api/auth/login behavior."""
from __future__ import annotations

import json

import pytest
from django.test import Client, override_settings

from apps.accounts.auth import SESSION_USER_KEY


LOGIN_URL = "/api/auth/login"


def _post_login(client: Client, **body):
    return client.post(LOGIN_URL, data=json.dumps(body), content_type="application/json")


@pytest.mark.django_db
def test_valid_student_login_returns_200_and_seats_session(student_user):
    response = _post_login(Client(), email=student_user.email, password="changeme123")
    assert response.status_code == 200
    payload = response.json()
    assert payload["logged_in"] is True
    assert payload["user_id"] == student_user.id
    # Cookie session is now seated.
    assert client_session_user_id(response.client) == student_user.id


def client_session_user_id(client):
    return client.session.get(SESSION_USER_KEY) if hasattr(client, "session") else None


@pytest.mark.django_db
def test_wrong_password_returns_401(student_user):
    response = _post_login(Client(), email=student_user.email, password="not-the-password")
    assert response.status_code == 401
    assert "Incorrect" in response.json()["detail"]


@pytest.mark.django_db
def test_unknown_user_returns_404():
    response = _post_login(Client(), email="nobody@test.local", password="changeme123")
    assert response.status_code == 404
    assert "User not found" in response.json()["detail"]


@pytest.mark.django_db
def test_deactivated_user_returns_403(student_user):
    student_user.is_active = False
    student_user.save(update_fields=["is_active"])
    response = _post_login(Client(), email=student_user.email, password="changeme123")
    assert response.status_code == 403
    assert "deactivated" in response.json()["detail"].lower()


@pytest.mark.django_db
@override_settings(ALLOW_FIRST_LOGIN_CLAIM=False)
def test_unusable_password_user_cannot_claim_when_flag_off(student_user):
    student_user.set_unusable_password()
    student_user.save(update_fields=["password"])
    response = _post_login(Client(), email=student_user.email, password="anything")
    assert response.status_code == 401
    assert "cannot be signed into" in response.json()["detail"].lower()


@pytest.mark.django_db
@override_settings(ALLOW_FIRST_LOGIN_CLAIM=True)
def test_unusable_password_user_can_claim_when_flag_on(student_user):
    student_user.set_unusable_password()
    student_user.save(update_fields=["password"])
    response = _post_login(Client(), email=student_user.email, password="claimed-password-1")
    assert response.status_code == 200
    payload = response.json()
    assert payload["logged_in"] is True
    assert payload["password_set"] is True
    student_user.refresh_from_db()
    assert student_user.has_usable_password()
    assert student_user.check_password("claimed-password-1")


@pytest.mark.django_db
def test_missing_password_returns_400(student_user):
    response = _post_login(Client(), email=student_user.email)
    assert response.status_code == 400
    assert "Password" in response.json()["detail"]


@pytest.mark.django_db
def test_missing_email_and_user_id_returns_400():
    response = _post_login(Client(), password="changeme123")
    assert response.status_code == 400
