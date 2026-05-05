from __future__ import annotations

import json

from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt

from apps.accounts.auth import require_role
from apps.accounts.models import UserRole
from apps.tracking.ai_common import friendly_ai_generation_error
from .services import (
    PlanningConfigError,
    PlanningGenerationError,
    ask_plan_assistant,
    build_planning_overview,
    export_plan_ical,
    get_saved_plan,
    generate_personalized_plan,
    save_customized_plan,
)


def _require_student(request):
    return require_role(request, UserRole.STUDENT)


def planning_overview(request):
    account, error = _require_student(request)
    if error:
        return error
    return JsonResponse(build_planning_overview(account.user))


@csrf_exempt
def generate_plan(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    account, error = _require_student(request)
    if error:
        return error
    payload = json.loads(request.body.decode("utf-8") or "{}")
    try:
        return JsonResponse(
            generate_personalized_plan(
                account.user,
                str(payload["application_id"]),
                payload.get("pace", "balanced"),
                force_refresh=bool(payload.get("regenerate")),
            )
        )
    except PlanningConfigError as error:
        return JsonResponse({"detail": str(error)}, status=503)
    except PlanningGenerationError as error:
        detail, status = friendly_ai_generation_error(error)
        return JsonResponse({"detail": detail}, status=status)
    except KeyError as error:
        return JsonResponse({"detail": f"Planning resource not found: {error.args[0]}"}, status=404)


def current_plan(request):
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    account, error = _require_student(request)
    if error:
        return error
    application_id = request.GET.get("application_id", "")
    pace = request.GET.get("pace", "balanced")
    plan = get_saved_plan(account.user, application_id, pace)
    if not plan:
        return JsonResponse({"detail": "Plan not found"}, status=404)
    return JsonResponse(plan)


@csrf_exempt
def save_plan(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    account, error = _require_student(request)
    if error:
        return error
    payload = json.loads(request.body.decode("utf-8") or "{}")
    try:
        return JsonResponse(
            save_customized_plan(
                account.user,
                str(payload["application_id"]),
                payload.get("pace", "balanced"),
                payload.get("plan_items", []),
            )
        )
    except KeyError as error:
        return JsonResponse({"detail": f"Planning resource not found: {error.args[0]}"}, status=404)


def export_plan(request):
    account, error = _require_student(request)
    if error:
        return error
    application_id = request.GET.get("application_id", "")
    pace = request.GET.get("pace", "balanced")
    try:
        ical_payload = export_plan_ical(account.user, application_id, pace)
    except PlanningConfigError as error:
        return JsonResponse({"detail": str(error)}, status=503)
    except PlanningGenerationError as error:
        detail, status = friendly_ai_generation_error(error)
        return JsonResponse({"detail": detail}, status=status)
    except KeyError as error:
        return JsonResponse({"detail": f"Planning resource not found: {error.args[0]}"}, status=404)
    response = HttpResponse(ical_payload, content_type="text/calendar; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{application_id}-{pace}-plan.ics"'
    return response


@csrf_exempt
def planning_assistant(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    account, error = _require_student(request)
    if error:
        return error
    payload = json.loads(request.body.decode("utf-8") or "{}")
    try:
        return JsonResponse(
            ask_plan_assistant(
                account.user,
                str(payload["application_id"]),
                payload.get("pace", "balanced"),
                payload.get("question", ""),
                payload.get("plan_items", []),
            )
        )
    except ValueError as error:
        return JsonResponse({"detail": str(error)}, status=400)
    except PlanningConfigError as error:
        return JsonResponse({"detail": str(error)}, status=503)
    except PlanningGenerationError as error:
        detail, status = friendly_ai_generation_error(error)
        return JsonResponse({"detail": detail}, status=status)
    except KeyError as error:
        return JsonResponse({"detail": f"Planning resource not found: {error.args[0]}"}, status=404)
