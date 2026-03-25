from __future__ import annotations

import json

from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt

from apps.accounts.auth import require_role
from apps.accounts.models import UserRole
from .services import (
    PlanningConfigError,
    PlanningGenerationError,
    build_planning_overview,
    export_plan_ical,
    generate_personalized_plan,
)


def _require_student(request):
    _, error = require_role(request, UserRole.STUDENT)
    return error


def planning_overview(_request):
    error = _require_student(_request)
    if error:
        return error
    return JsonResponse(build_planning_overview())


@csrf_exempt
def generate_plan(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    error = _require_student(request)
    if error:
        return error
    payload = json.loads(request.body.decode("utf-8") or "{}")
    try:
        return JsonResponse(generate_personalized_plan(payload["application_id"], payload.get("pace", "balanced")))
    except PlanningConfigError as error:
        return JsonResponse({"detail": str(error)}, status=503)
    except PlanningGenerationError as error:
        return JsonResponse({"detail": str(error)}, status=502)
    except KeyError as error:
        return JsonResponse({"detail": f"Planning resource not found: {error.args[0]}"}, status=404)


def export_plan(request):
    error = _require_student(request)
    if error:
        return error
    application_id = request.GET.get("application_id", "")
    pace = request.GET.get("pace", "balanced")
    try:
        ical_payload = export_plan_ical(application_id, pace)
    except PlanningConfigError as error:
        return JsonResponse({"detail": str(error)}, status=503)
    except PlanningGenerationError as error:
        return JsonResponse({"detail": str(error)}, status=502)
    except KeyError as error:
        return JsonResponse({"detail": f"Planning resource not found: {error.args[0]}"}, status=404)
    response = HttpResponse(ical_payload, content_type="text/calendar; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{application_id}-{pace}-plan.ics"'
    return response
