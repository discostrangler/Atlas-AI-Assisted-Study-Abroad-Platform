"""POST /api/recruiter/import-url — fetch HTML server-side and return plain text for listing import."""
from __future__ import annotations

import json

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from .auth import require_role
from .models import UserRole
from .services.fetch_url_text import fetch_url_plain_text


@csrf_exempt
def api_recruiter_import_url(request):
    account, err = require_role(request, UserRole.RECRUITER)
    if err:
        return err

    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    try:
        body = json.loads(request.body.decode("utf-8") or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"detail": "Invalid JSON"}, status=400)

    url = (body.get("url") or "").strip()
    if not url:
        return JsonResponse({"detail": "url is required"}, status=400)

    try:
        payload = fetch_url_plain_text(url)
    except ValueError as e:
        return JsonResponse({"detail": str(e)}, status=400)

    return JsonResponse(payload)
