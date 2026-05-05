"""Shared backend test fixtures.

Lives under backend/ so it auto-applies to every test in backend/apps/.
The repo-root conftest.py handles the Supabase safety guard.
"""
from __future__ import annotations

import pytest
from django.contrib.auth import get_user_model
from django.test import Client

from apps.accounts.auth import SESSION_USER_KEY
from apps.accounts.models import (
    AccountProfile,
    RecruiterProfile,
    StudentProfile,
    UserRole,
)
from apps.tracking.models import Application, ApplicationStatus, Program


User = get_user_model()


def _make_user(*, email, role, full_name, is_superuser=False, password="changeme123"):
    user = User.objects.create_user(
        username=email,
        email=email,
        password=password,
    )
    if is_superuser:
        user.is_superuser = True
        user.is_staff = True
        user.save(update_fields=["is_superuser", "is_staff"])
    AccountProfile.objects.create(user=user, role=role, full_name=full_name)
    return user


def _login_client(user) -> Client:
    client = Client()
    session = client.session
    session[SESSION_USER_KEY] = user.id
    session.save()
    return client


@pytest.fixture
def anon_client():
    return Client()


@pytest.fixture
def student_user(db):
    user = _make_user(email="student@test.local", role=UserRole.STUDENT, full_name="Sam Student")
    StudentProfile.objects.create(
        account=user.account_profile,
        citizenship="USA",
        current_education="Bachelor",
        target_country="United Kingdom",
        target_degrees=["Master's"],
    )
    return user


@pytest.fixture
def other_student_user(db):
    user = _make_user(email="other-student@test.local", role=UserRole.STUDENT, full_name="Other Student")
    StudentProfile.objects.create(
        account=user.account_profile,
        citizenship="Canada",
        current_education="Bachelor",
        target_country="USA",
        target_degrees=["Master's"],
    )
    return user


@pytest.fixture
def recruiter_user(db):
    user = _make_user(email="recruiter@test.local", role=UserRole.RECRUITER, full_name="Rita Recruiter")
    RecruiterProfile.objects.create(
        account=user.account_profile,
        university_name="Test University",
        job_title="Director of Admissions",
        department="Graduate School",
        work_email=user.email,
    )
    return user


@pytest.fixture
def other_recruiter_user(db):
    user = _make_user(email="other-recruiter@test.local", role=UserRole.RECRUITER, full_name="Other Recruiter")
    RecruiterProfile.objects.create(
        account=user.account_profile,
        university_name="Other University",
        work_email=user.email,
    )
    return user


@pytest.fixture
def admin_user(db):
    return _make_user(
        email="admin@test.local",
        role=UserRole.ADMIN,
        full_name="Avery Admin",
        is_superuser=True,
    )


@pytest.fixture
def student_client(student_user):
    return _login_client(student_user)


@pytest.fixture
def recruiter_client(recruiter_user):
    return _login_client(recruiter_user)


@pytest.fixture
def other_recruiter_client(other_recruiter_user):
    return _login_client(other_recruiter_user)


@pytest.fixture
def admin_client(admin_user):
    return _login_client(admin_user)


@pytest.fixture
def program(recruiter_user):
    return Program.objects.create(
        created_by=recruiter_user,
        name="MS in Computer Science",
        university="Test University",
        country="United States",
        major="Computer Science",
        degree_level="Masters",
        intake_term="Fall 2026",
    )


@pytest.fixture
def other_program(other_recruiter_user):
    return Program.objects.create(
        created_by=other_recruiter_user,
        name="MS in Data Science",
        university="Other University",
        country="United States",
        major="Data Science",
        degree_level="Masters",
        intake_term="Fall 2026",
    )


@pytest.fixture
def application(student_user, program):
    return Application.objects.create(
        user=student_user,
        program=program,
        status=ApplicationStatus.SUBMITTED,
    )
