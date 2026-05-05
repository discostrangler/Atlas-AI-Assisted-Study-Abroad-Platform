"""Smoke test: pytest-django wires up, the test DB stands up, and the ORM works."""
from __future__ import annotations

import pytest
from django.contrib.auth import get_user_model


@pytest.mark.django_db
def test_can_create_user():
    User = get_user_model()
    user = User.objects.create_user(
        username="smoke@example.com",
        email="smoke@example.com",
        password="changeme123",
    )
    assert user.id is not None
    assert User.objects.filter(email="smoke@example.com").exists()
