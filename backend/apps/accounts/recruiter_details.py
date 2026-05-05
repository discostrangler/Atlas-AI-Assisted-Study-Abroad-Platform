"""HTTP handlers for recruiter application detail API — auth + dispatch; rules live in services."""
from __future__ import annotations

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from .auth import require_role
from .models import UserRole
from .services.recruiter_application_detail import (
    create_application_detail,
    delete_application_detail,
    get_owned_detail,
    list_application_details_for_user,
    patch_application_detail_json,
    patch_application_detail_multipart,
    serialize_application_detail,
)


@csrf_exempt
def api_recruiter_application_details(request):
    account, err = require_role(request, UserRole.RECRUITER, UserRole.ADMIN)
    if err:
        return err

    user = account.user

    if request.method == "GET":
        data = list_application_details_for_user(request, user)
        return JsonResponse(data, safe=False)

    if request.method == "POST":
        try:
            payload, status = create_application_detail(request, user)
        except ValueError as e:
            return JsonResponse({"detail": str(e)}, status=400)
        return JsonResponse(payload, status=status)

    return JsonResponse({"detail": "Method not allowed"}, status=405)


@csrf_exempt
def api_recruiter_application_detail_item(request, posting_id: int):
    account, err = require_role(request, UserRole.RECRUITER, UserRole.ADMIN)
    if err:
        return err

    user = account.user
    row = get_owned_detail(user, posting_id)
    if not row:
        return JsonResponse({"detail": "Not found"}, status=404)

    if request.method == "GET":
        return JsonResponse(serialize_application_detail(request, row))

    if request.method == "PATCH":
        if request.content_type and "multipart/form-data" in request.content_type:
            try:
                payload = patch_application_detail_multipart(request, row)
            except ValueError as e:
                return JsonResponse({"detail": str(e)}, status=400)
            return JsonResponse(payload)

        try:
            payload = patch_application_detail_json(request, row)
        except ValueError as e:
            return JsonResponse({"detail": str(e)}, status=400)
        return JsonResponse(payload)

    if request.method == "DELETE":
        delete_application_detail(row)
        return JsonResponse({"ok": True})

    return JsonResponse({"detail": "Method not allowed"}, status=405)
