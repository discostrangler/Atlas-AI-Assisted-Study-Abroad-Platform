"""Recruiter sets final admit / waitlist / reject on a student application (tracking)."""
from __future__ import annotations

import json

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from apps.accounts.auth import require_role
from apps.accounts.models import UserRole
from apps.tracking.models import DecisionOutcome
from apps.tracking.services import set_application_recruiter_decision


def _json_body(request) -> dict:
    if not request.body:
        return {}
    return json.loads(request.body.decode("utf-8"))


@csrf_exempt
def api_recruiter_application_decision(request, app_id: int):
    """PATCH { "decision": "admit" | "waitlist" | "reject" } — updates status + decision_outcome."""
    if request.method != "PATCH":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    account, err = require_role(request, UserRole.RECRUITER)
    if err:
        return err

    body = _json_body(request)
    decision = (body.get("decision") or "").strip().lower()
    if decision not in DecisionOutcome.values:
        return JsonResponse(
            {"detail": f"decision must be one of: {', '.join(DecisionOutcome.values)}"},
            status=400,
        )
    try:
        application = set_application_recruiter_decision(app_id, decision)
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
