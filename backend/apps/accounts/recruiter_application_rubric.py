"""Rubric score management for an application, per reviewer.

    GET /api/recruiter/applications/<app_id>/rubric
        Returns all scoring rows for this application, grouped by reviewer.
        Each row includes { key, label, weight_pct, score, reviewer }.

    PUT /api/recruiter/applications/<app_id>/rubric
        Replace the current reviewer's rubric rows for this application.
        Body: { "rows": [{ key, label, weight_pct, score }, …] }
        Only the rows keyed by the request user are touched — other reviewers'
        scoring is preserved.

Access rules match recruiter_application_update: recruiter must own the
program (or be the currently assigned reviewer); admin is always allowed.
"""
from __future__ import annotations

import json

from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from apps.accounts.auth import require_role
from apps.accounts.models import AccountProfile, UserRole
from apps.tracking.models import Application, ApplicationRubricScore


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


def _reviewer_preview(user) -> dict | None:
    if user is None:
        return None
    full_name = ""
    account = AccountProfile.objects.filter(user=user).first()
    if account:
        full_name = account.full_name or ""
    return {
        "id": user.id,
        "full_name": full_name or user.get_full_name() or user.username,
        "email": user.email,
    }


def _serialize_row(r: ApplicationRubricScore) -> dict:
    return {
        "id": r.id,
        "key": r.key,
        "label": r.label,
        "weight_pct": r.weight_pct,
        "score": float(r.score) if r.score is not None else None,
        "reviewer": _reviewer_preview(r.reviewer),
        "updated_at": r.updated_at.isoformat() if r.updated_at else None,
    }


def _coerce_row(item: dict) -> tuple[dict | None, str | None]:
    if not isinstance(item, dict):
        return None, "Each rubric row must be an object"
    key = str(item.get("key") or "").strip()
    if not key:
        return None, "Every rubric row needs a non-empty `key`"
    label = str(item.get("label") or "").strip()
    try:
        weight_pct = int(item.get("weight_pct") or 0)
    except (TypeError, ValueError):
        return None, f"weight_pct for key={key!r} must be an integer 0–100"
    if weight_pct < 0 or weight_pct > 100:
        return None, f"weight_pct for key={key!r} must be 0–100"
    raw_score = item.get("score")
    if raw_score in (None, ""):
        score = None
    else:
        try:
            score = float(raw_score)
        except (TypeError, ValueError):
            return None, f"score for key={key!r} must be a number or null"
        if score < 0 or score > 10:
            return None, f"score for key={key!r} must be 0–10"
    return {"key": key, "label": label, "weight_pct": weight_pct, "score": score}, None


@csrf_exempt
def api_recruiter_application_rubric(request, app_id: int):
    if request.method not in ("GET", "PUT"):
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, err = require_role(request, UserRole.RECRUITER, UserRole.ADMIN)
    if err:
        return err

    app = (
        Application.objects.select_related("program", "reviewer")
        .filter(id=app_id)
        .first()
    )
    if app is None:
        return JsonResponse({"detail": "Application not found"}, status=404)

    if not _can_touch_application(account, app):
        return JsonResponse({"detail": "Access denied"}, status=403)

    if request.method == "GET":
        qs = (
            ApplicationRubricScore.objects.select_related("reviewer")
            .filter(application_id=app.id)
            .order_by("reviewer_id", "key")
        )
        return JsonResponse(
            {
                "application_id": app.id,
                "current_reviewer_user_id": account.user_id,
                "rows": [_serialize_row(r) for r in qs],
            }
        )

    # PUT — replace this reviewer's rows.
    body = _json_body(request)
    raw_rows = body.get("rows")
    if raw_rows is None or not isinstance(raw_rows, list):
        return JsonResponse({"detail": "`rows` must be a list of rubric entries"}, status=400)

    normalized = []
    seen_keys: set[str] = set()
    for item in raw_rows:
        row, err_msg = _coerce_row(item)
        if err_msg:
            return JsonResponse({"detail": err_msg}, status=400)
        if row["key"] in seen_keys:
            return JsonResponse(
                {"detail": f"Duplicate rubric key {row['key']!r} in rows"},
                status=400,
            )
        seen_keys.add(row["key"])
        normalized.append(row)

    with transaction.atomic():
        ApplicationRubricScore.objects.filter(
            application_id=app.id, reviewer_id=account.user_id
        ).delete()
        created = [
            ApplicationRubricScore.objects.create(
                application_id=app.id,
                reviewer_id=account.user_id,
                key=row["key"],
                label=row["label"],
                weight_pct=row["weight_pct"],
                score=row["score"],
            )
            for row in normalized
        ]

    return JsonResponse(
        {
            "application_id": app.id,
            "current_reviewer_user_id": account.user_id,
            "rows": [_serialize_row(r) for r in created],
        }
    )
