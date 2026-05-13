"""Recruiter-only single-application endpoint.

    GET  /api/recruiter/applications/<app_id>
        Returns the recruiter-visible detail payload (status, reviewer,
        internal_notes plus applicant preview fields used by the detail page).

    PATCH /api/recruiter/applications/<app_id>
    {
      "status":            "under_review" | "submitted" | ...   (optional)
      "reviewer_user_id":  <int | null>                         (optional)
      "reviewer_email":    "<email>"                            (optional alt)
      "internal_notes":    "<string>"                           (optional)
    }

Only recruiter/admin can reach this; recruiters can only touch applications
for programs they created (or if they are already the assigned reviewer).
Student-facing endpoints MUST NOT surface `internal_notes` — see tracking
views/serializers.
"""
from __future__ import annotations

import json

from django.contrib.auth import get_user_model
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt

from apps.accounts.auth import require_role
from apps.accounts.models import UserRole
from apps.tracking.models import Application, ApplicationStatus


User = get_user_model()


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
    if app.reviewer_id == account.user_id:
        return True
    from apps.accounts.models import RecruiterProfile  # local import to avoid cycle
    profile = RecruiterProfile.objects.filter(account_id=account.id).only("university_name").first()
    university = (profile.university_name or "").strip().lower() if profile else ""
    program_university = (program.university or "").strip().lower()
    return bool(university) and university == program_university


def _reviewer_preview(user) -> dict | None:
    if user is None:
        return None
    full_name = ""
    account = getattr(user, "accountprofile", None)
    if account is not None:
        full_name = account.full_name or ""
    return {
        "id": user.id,
        "full_name": full_name or user.get_full_name() or user.username,
        "email": user.email,
    }


def _applicant_preview(app: Application) -> dict:
    user = app.user
    full_name = ""
    email = user.email or ""
    if user is not None:
        account = getattr(user, "accountprofile", None)
        if account is not None:
            full_name = account.full_name or ""
    return {
        "id": user.id if user else None,
        "full_name": full_name or (user.get_full_name() or user.username if user else ""),
        "email": email,
    }


def _program_preview(app: Application) -> dict | None:
    program = app.program
    if program is None:
        return None
    return {
        "id": program.id,
        "name": program.name,
        "university": program.university,
        "degree_level": program.degree_level,
    }


def _serialize_detail(app: Application) -> dict:
    return {
        "id": app.id,
        "status": app.status,
        "decision_outcome": app.decision_outcome,
        "notes": app.notes,
        "internal_notes": app.internal_notes,
        "applicant_snapshot": app.applicant_snapshot or {},
        "reviewer": _reviewer_preview(app.reviewer),
        "applicant": _applicant_preview(app),
        "program": _program_preview(app),
        "created_at": app.created_at.isoformat() if app.created_at else None,
        "updated_at": app.updated_at.isoformat() if app.updated_at else None,
    }


def _handle_get(app: Application) -> JsonResponse:
    return JsonResponse(_serialize_detail(app))


def _handle_patch(app: Application, body: dict) -> JsonResponse:
    touched = False

    if "status" in body:
        status = (body.get("status") or "").strip()
        if status not in ApplicationStatus.values:
            return JsonResponse(
                {"detail": f"status must be one of: {', '.join(ApplicationStatus.values)}"},
                status=400,
            )
        # Decisions still go through the dedicated decision endpoint.
        if status == ApplicationStatus.DECISION:
            return JsonResponse(
                {"detail": "Use /api/recruiter/applications/<id>/decision to set a final decision."},
                status=400,
            )
        app.status = status
        touched = True

    if "reviewer_user_id" in body:
        raw = body.get("reviewer_user_id")
        if raw in (None, "", 0, "0"):
            app.reviewer = None
        else:
            try:
                rid = int(raw)
            except (TypeError, ValueError):
                return JsonResponse({"detail": "reviewer_user_id must be an integer or null"}, status=400)
            user = User.objects.filter(id=rid, is_active=True).first()
            if user is None:
                return JsonResponse({"detail": "reviewer_user_id does not match an active user"}, status=400)
            app.reviewer = user
        touched = True
    elif "reviewer_email" in body:
        raw = (body.get("reviewer_email") or "").strip()
        if not raw:
            app.reviewer = None
        else:
            user = User.objects.filter(email__iexact=raw, is_active=True).first()
            if user is None:
                return JsonResponse(
                    {"detail": f"No active user with email {raw!r} — invite them via Settings → Team first."},
                    status=400,
                )
            app.reviewer = user
        touched = True

    if "internal_notes" in body:
        notes = body.get("internal_notes")
        if notes is None:
            notes = ""
        if not isinstance(notes, str):
            return JsonResponse({"detail": "internal_notes must be a string"}, status=400)
        app.internal_notes = notes
        touched = True

    if not touched:
        return JsonResponse({"detail": "No recognized fields in body"}, status=400)

    app.updated_at = timezone.now()
    app.save()
    return JsonResponse(_serialize_detail(app))


@csrf_exempt
def api_recruiter_application_update(request, app_id: int):
    if request.method not in ("GET", "PATCH"):
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, err = require_role(request, UserRole.RECRUITER, UserRole.ADMIN)
    if err:
        return err

    app = (
        Application.objects.select_related("program", "reviewer", "user")
        .filter(id=app_id)
        .first()
    )
    if app is None:
        return JsonResponse({"detail": "Application not found"}, status=404)

    if not _can_touch_application(account, app):
        return JsonResponse({"detail": "Access denied"}, status=403)

    if request.method == "GET":
        return _handle_get(app)

    return _handle_patch(app, _json_body(request))
