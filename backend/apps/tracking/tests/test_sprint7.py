"""Smoke tests for the Sprint 7 endpoints: alerts, offers, cost comparison,
missing-doc checklist, calendar feed, and admin requirement templates."""
from __future__ import annotations

import json
from datetime import date, timedelta

import pytest
from django.utils import timezone

from apps.tracking.models import (
    Application,
    ApplicationDocument,
    ApplicationStatus,
    DecisionOutcome,
    Document,
    Milestone,
    MilestoneStatus,
    Program,
    RequirementTemplate,
    Shortlist,
)


# ---------------------------------------------------------------------------
# Missing-document flags
# ---------------------------------------------------------------------------


def test_missing_documents_uses_default_when_template_unset(db, student_client, application):
    response = student_client.get(f"/api/applications/{application.id}/missing-documents")
    assert response.status_code == 200
    body = response.json()
    assert body["missing_count"] == 4
    assert body["complete"] is False
    keys = {item["key"] for item in body["items"]}
    assert {"transcript", "sop", "cv", "recommendation"} <= keys


def test_missing_documents_marks_uploaded_items_complete(db, student_client, student_user, application):
    document = Document.objects.create(user=student_user, doc_type="transcript", label="Transcript")
    ApplicationDocument.objects.create(
        application=application,
        document=document,
        requirement_type="transcript",
    )

    response = student_client.get(f"/api/applications/{application.id}/missing-documents")
    body = response.json()
    by_key = {item["key"]: item for item in body["items"]}
    assert by_key["transcript"]["uploaded"] is True
    assert body["missing_count"] == 3


def test_missing_documents_403_for_other_student(db, other_student_user, student_client, application):
    from django.test import Client
    from apps.accounts.auth import SESSION_USER_KEY

    other = Client()
    session = other.session
    session[SESSION_USER_KEY] = other_student_user.id
    session.save()

    response = other.get(f"/api/applications/{application.id}/missing-documents")
    assert response.status_code == 403


def test_missing_documents_404_for_unknown_application(db, student_client):
    response = student_client.get("/api/applications/9999/missing-documents")
    assert response.status_code == 404


def test_missing_documents_403_for_cross_recruiter(db, other_recruiter_client, application):
    # other_recruiter does not own application.program — should be locked out.
    response = other_recruiter_client.get(f"/api/applications/{application.id}/missing-documents")
    assert response.status_code == 403


def test_missing_documents_200_for_owning_recruiter(db, recruiter_client, application):
    # recruiter_user owns application.program — recruiter should be able to read the checklist
    # so they can flag incomplete submissions during review.
    response = recruiter_client.get(f"/api/applications/{application.id}/missing-documents")
    assert response.status_code == 200


# ---------------------------------------------------------------------------
# Alerts dashboard
# ---------------------------------------------------------------------------


def test_alerts_blocks_anonymous(db, anon_client):
    response = anon_client.get("/api/student/alerts")
    assert response.status_code == 401


def test_alerts_blocks_recruiter(db, recruiter_client):
    response = recruiter_client.get("/api/student/alerts")
    assert response.status_code == 403


def test_alerts_includes_overdue_milestones(db, student_client, application):
    Milestone.objects.create(
        application=application,
        name="Submit transcripts",
        due_date=timezone.now() - timedelta(days=3),
        status=MilestoneStatus.PENDING,
    )
    Milestone.objects.create(
        application=application,
        name="Pay deposit",
        due_date=timezone.now() + timedelta(days=2),
        status=MilestoneStatus.PENDING,
    )

    response = student_client.get("/api/student/alerts")
    assert response.status_code == 200
    body = response.json()
    assert body["counts"]["overdue"] == 1
    assert body["counts"]["urgent"] == 1
    severities = [a["severity"] for a in body["alerts"]]
    assert severities[0] == "overdue"


# ---------------------------------------------------------------------------
# Multi-offer comparison
# ---------------------------------------------------------------------------


def test_offers_returns_admits_only_with_best_net_cost(db, student_client, student_user):
    p1 = Program.objects.create(name="MSc Cheap", university="A Uni", tuition=20000, living_cost=5000, travel_cost=1000)
    p2 = Program.objects.create(name="MSc Pricey", university="B Uni", tuition=50000, living_cost=10000, travel_cost=2000)

    a1 = Application.objects.create(
        user=student_user, program=p1, decision_outcome=DecisionOutcome.ADMIT,
        scholarship_amount=5000, decision_date=date(2026, 4, 1),
    )
    Application.objects.create(
        user=student_user, program=p2, decision_outcome=DecisionOutcome.ADMIT,
        scholarship_amount=15000,
    )

    response = student_client.get("/api/student/offers")
    assert response.status_code == 200
    body = response.json()
    assert len(body["offers"]) == 2
    # p1 net = 20000 + 5000 + 1000 - 5000 = 21000
    # p2 net = 50000 + 10000 + 2000 - 15000 = 47000
    assert body["best_net_cost_application_id"] == a1.id


def test_offers_excludes_pending_decisions(db, student_client, application):
    response = student_client.get("/api/student/offers")
    assert response.status_code == 200
    assert response.json()["offers"] == []


# ---------------------------------------------------------------------------
# Cost comparison across shortlist
# ---------------------------------------------------------------------------


def test_cost_comparison_sorts_by_net_cost(db, student_client, student_user):
    p1 = Program.objects.create(name="A", university="A", tuition=10000, living_cost=5000, travel_cost=500)
    p2 = Program.objects.create(name="B", university="B", tuition=30000, living_cost=8000, travel_cost=1500)
    Shortlist.objects.create(user=student_user, program=p1)
    Shortlist.objects.create(user=student_user, program=p2)

    response = student_client.get("/api/student/cost-comparison")
    body = response.json()
    assert response.status_code == 200
    assert [r["program_name"] for r in body["rows"]] == ["A", "B"]
    assert body["best_program_id"] == p1.id


def test_cost_comparison_empty_for_empty_shortlist(db, student_client):
    response = student_client.get("/api/student/cost-comparison")
    body = response.json()
    assert body["rows"] == []
    assert body["best_program_id"] is None


# ---------------------------------------------------------------------------
# Calendar feed
# ---------------------------------------------------------------------------


def test_calendar_feed_url_lazily_generates_token(db, student_client, student_user):
    student_user.account_profile.refresh_from_db()
    assert student_user.account_profile.calendar_feed_token == ""

    response = student_client.get("/api/calendar/feed-url")
    assert response.status_code == 200
    body = response.json()
    assert body["token"]
    assert body["feed_url"].endswith(f"{body['token']}.ics")
    assert body["webcal_url"].startswith("webcal://")


def test_calendar_feed_serves_ics_for_valid_token(db, student_client, application):
    Milestone.objects.create(
        application=application,
        name="Final deadline",
        due_date=timezone.now() + timedelta(days=10),
    )
    feed_url = student_client.get("/api/calendar/feed-url").json()["feed_url"]
    path = feed_url[feed_url.find("/api/"):]

    from django.test import Client
    response = Client().get(path)
    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/calendar")
    body = response.content.decode()
    assert "BEGIN:VCALENDAR" in body
    assert "Final deadline" in body


def test_calendar_feed_404s_unknown_token(db, anon_client):
    response = anon_client.get("/api/calendar/feed/" + ("a" * 32) + ".ics")
    assert response.status_code == 404


def test_calendar_feed_rotate_invalidates_old_token(db, student_client):
    first = student_client.get("/api/calendar/feed-url").json()["token"]
    student_client.post("/api/calendar/feed-rotate")
    second = student_client.get("/api/calendar/feed-url").json()["token"]
    assert first != second


# ---------------------------------------------------------------------------
# Requirement templates (admin)
# ---------------------------------------------------------------------------


def test_templates_create_requires_admin(db, recruiter_client):
    response = recruiter_client.post(
        "/api/admin/templates",
        data=json.dumps({"name": "Bad"}),
        content_type="application/json",
    )
    assert response.status_code == 403


def test_templates_list_visible_to_recruiter(db, recruiter_client, admin_user):
    RequirementTemplate.objects.create(name="Standard MS", created_by=admin_user)
    response = recruiter_client.get("/api/admin/templates")
    assert response.status_code == 200
    assert len(response.json()["templates"]) == 1


def test_templates_admin_can_create_clone_and_version(db, admin_client):
    create = admin_client.post(
        "/api/admin/templates",
        data=json.dumps({
            "name": "STEM Standard",
            "description": "Default for STEM masters",
            "documents": [{"key": "transcript", "label": "Transcript", "required": True}],
        }),
        content_type="application/json",
    )
    assert create.status_code == 201
    template_id = create.json()["id"]

    clone = admin_client.post(
        f"/api/admin/templates/{template_id}/clone",
        data=json.dumps({"bump_version": True}),
        content_type="application/json",
    )
    assert clone.status_code == 201
    assert clone.json()["version"] == 2
    assert clone.json()["parent_template_id"] == template_id


def test_apply_template_to_listing_pins_documents(db, recruiter_client, recruiter_user, admin_user, program):
    template = RequirementTemplate.objects.create(
        name="Template A",
        documents=[{"key": "sop", "label": "Statement of purpose", "required": True}],
        rubric=[{"key": "fit", "label": "Fit", "weight_pct": 50}],
        created_by=admin_user,
    )

    response = recruiter_client.post(
        f"/api/recruiter/listings/{program.id}/apply-template",
        data=json.dumps({"template_id": template.id}),
        content_type="application/json",
    )
    assert response.status_code == 200
    program.refresh_from_db()
    assert program.applied_template_id == template.id
    assert program.listing_details.get("required_documents")
    assert program.listing_details.get("rubric_criteria")


def test_apply_template_403_for_non_owner(db, other_recruiter_client, admin_user, program):
    template = RequirementTemplate.objects.create(name="X", created_by=admin_user)
    response = other_recruiter_client.post(
        f"/api/recruiter/listings/{program.id}/apply-template",
        data=json.dumps({"template_id": template.id}),
        content_type="application/json",
    )
    assert response.status_code == 403
