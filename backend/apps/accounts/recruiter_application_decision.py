"""Recruiter sets final admit / waitlist / reject on a student application (tracking)."""
from __future__ import annotations

import json

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from apps.accounts.auth import require_role
from apps.accounts.models import UserRole
from apps.tracking.models import Application, DecisionOutcome
from apps.tracking.services import set_application_recruiter_decision


def _json_body(request) -> dict:
    if not request.body:
        return {}
    return json.loads(request.body.decode("utf-8"))


def _can_touch_application(account, app: Application) -> bool:
    if account.role == UserRole.ADMIN or getattr(account.user, "is_superuser", False):
        return True
    if account.role != UserRole.RECRUITER:
        return False
    program = app.program
    if program is None:
        return False
    if program.created_by_id == account.user_id:
        return True
    return app.reviewer_id == account.user_id


@csrf_exempt
def api_recruiter_application_decision(request, app_id: int):
    """PATCH { "decision": "admit" | "waitlist" | "reject" } — updates status + decision_outcome."""
    if request.method != "PATCH":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    account, err = require_role(request, UserRole.RECRUITER, UserRole.ADMIN)
    if err:
        return err

    app = (
        Application.objects.select_related("program")
        .filter(pk=app_id)
        .first()
    )
    if app is None:
        return JsonResponse({"detail": "Application not found"}, status=404)
    if not _can_touch_application(account, app):
        return JsonResponse({"detail": "Access denied"}, status=403)

    body = _json_body(request)
    decision = (body.get("decision") or "").strip().lower()
    if decision not in DecisionOutcome.values:
        return JsonResponse(
            {"detail": f"decision must be one of: {', '.join(DecisionOutcome.values)}"},
            status=400,
        )

    reviewer = account.user if account.role == UserRole.RECRUITER else None
    try:
        application = set_application_recruiter_decision(app_id, decision, reviewer=reviewer)
    except ValueError as e:
        return JsonResponse({"detail": str(e)}, status=400)
    if not application:
        return JsonResponse({"detail": "Application not found"}, status=404)

    return JsonResponse(
        {
            "id": application.id,
            "status": application.status,
            "decision_outcome": application.decision_outcome,
        }
    )
