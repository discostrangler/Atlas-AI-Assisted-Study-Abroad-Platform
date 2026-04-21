"""Recruiter-only list of applications for programs the recruiter owns.

Endpoint:
    GET /api/recruiter/applications
        Returns `{ "applications": [ InboxApplication ] }` shaped to match the
        frontend mock (see `frontend/src/data/recruiterMockInbox.js`). Staff /
        admin see *all* applications; recruiters see only those whose program
        has `created_by_id = request.user.id`.
"""
from __future__ import annotations

from typing import Iterable

from django.http import JsonResponse

from apps.accounts.auth import require_role
from apps.accounts.models import UserRole, AccountProfile
from apps.tracking.models import Application


_STATUS_MAP = {
    # tracking Application.status → mock inbox status
    "not_started": "submitted",
    "in_progress": "submitted",
    "submitted": "submitted",
}


def _inbox_status(app: Application) -> str:
    if app.status == "decision":
        outcome = (app.decision_outcome or "").lower()
        if outcome == "admit":
            return "offer"
        if outcome == "waitlist":
            return "waitlist"
        if outcome == "reject":
            return "reject"
        return "under_review"
    return _STATUS_MAP.get(app.status, "submitted")


def _degree_bucket(degree_level: str) -> str:
    """Map backend degree_level → mock degree badge ('ug'|'msc'|'phd'|'mba')."""
    s = (degree_level or "").lower()
    if "phd" in s or "doctor" in s:
        return "phd"
    if "mba" in s:
        return "mba"
    if "bach" in s:
        return "ug"
    return "msc"


def _serialize_application_row(app: Application) -> dict:
    """Shape aligned with `frontend/src/data/recruiterMockInbox.js::InboxApplication`."""
    user = app.user
    full_name = ""
    prior_school = ""
    target_country = ""
    # account_profile is OneToOne → guarded access
    account = AccountProfile.objects.select_related("student_profile").filter(user=user).first()
    if account:
        full_name = account.full_name or ""
        student = getattr(account, "student_profile", None)
        if student is not None:
            prior_school = student.current_education or ""
            target_country = student.target_country or ""

    submitted_at = app.created_at.date().isoformat() if app.created_at else ""
    return {
        "id": f"app-{app.id}",
        "backendApplicationId": app.id,
        "name": full_name or (user.get_full_name() or user.username),
        "program": app.program.name if app.program else "",
        "programId": app.program_id,
        "programUniversity": app.program.university if app.program else "",
        "programDegreeLevel": app.program.degree_level if app.program else "",
        "degree": _degree_bucket(app.program.degree_level if app.program else ""),
        "roundKey": None,
        "roundLabel": None,
        "roundBadgeVariant": None,
        "roundGroupForAll": None,
        "status": _inbox_status(app),
        "rawStatus": app.status,
        "rawDecisionOutcome": app.decision_outcome,
        "completenessPct": 100,
        "country": target_country,
        "priorSchool": prior_school,
        "gpa": "",
        "residency": "intl",
        "rubricScore": None,
        "submittedAt": submitted_at,
        "lorReceived": 0,
        "lorRequired": 0,
        "reviewerLine": None,
        "offerLine": None,
        "waitlistRank": None,
        "email": user.email or "",
    }


def _filter_applications_for_account(account) -> Iterable[Application]:
    qs = Application.objects.select_related("program", "user").order_by("-updated_at")
    if account.role == UserRole.ADMIN or getattr(account.user, "is_superuser", False):
        return qs
    # Recruiter: only applications to programs this recruiter created.
    return qs.filter(program__created_by_id=account.user_id)


def api_recruiter_applications(request):
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, err = require_role(request, UserRole.RECRUITER, UserRole.ADMIN)
    if err:
        return err

    rows = [_serialize_application_row(a) for a in _filter_applications_for_account(account)]
    return JsonResponse({"applications": rows})
