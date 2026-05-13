"""Sprint 7 student-facing endpoints: missing-docs, alerts dashboard, offer comparison,
cost estimation, and the per-user calendar subscription feed.

The calendar endpoint is the only one that does NOT require a session — it authenticates
by per-user feed token (same threat model as Google Calendar's private ICS URLs). All
other endpoints require an authenticated student session.
"""
from __future__ import annotations

import secrets
from datetime import date, datetime, timedelta, timezone as dt_timezone
from typing import Any

from django.http import HttpResponse, JsonResponse
from django.utils import timezone

from apps.accounts.auth import require_authenticated_account
from apps.accounts.models import AccountProfile, UserRole

from .models import (
    Application,
    ApplicationDocument,
    ApplicationStatus,
    DecisionOutcome,
    Milestone,
    MilestoneStatus,
    Program,
    Shortlist,
    Task,
)


# ---------------------------------------------------------------------------
# Missing-document checklist
# ---------------------------------------------------------------------------


def _required_docs_for_program(program: Program) -> list[dict]:
    """Return the [{key, label, required}] list for a program.

    Priority order: explicit listing_details.required_documents -> applied_template.documents
    -> a hard-coded fallback. The fallback keeps demo data working before any template is
    applied, so the checklist is never empty for a fresh student."""
    details = program.listing_details or {}
    if isinstance(details.get("required_documents"), list) and details["required_documents"]:
        return [d for d in details["required_documents"] if isinstance(d, dict)]

    if program.applied_template_id:
        items = list(program.applied_template.documents or [])
        if items:
            return items

    return [
        {"key": "transcript", "label": "Official transcript", "required": True},
        {"key": "sop", "label": "Statement of purpose", "required": True},
        {"key": "cv", "label": "Resume / CV", "required": True},
        {"key": "recommendation", "label": "Letter of recommendation", "required": True},
    ]


def application_document_status(application: Application) -> dict[str, Any]:
    """Compute the missing-vs-uploaded checklist for a single application."""
    required = _required_docs_for_program(application.program)
    uploaded_keys = set(
        ApplicationDocument.objects.filter(application=application)
        .exclude(requirement_type="")
        .values_list("requirement_type", flat=True)
    )

    items: list[dict] = []
    missing: list[dict] = []
    for entry in required:
        key = (entry.get("key") or "").strip()
        if not key:
            continue
        is_required = bool(entry.get("required", True))
        is_uploaded = key in uploaded_keys
        item = {
            "key": key,
            "label": entry.get("label") or key,
            "required": is_required,
            "uploaded": is_uploaded,
        }
        items.append(item)
        if is_required and not is_uploaded:
            missing.append(item)

    return {
        "items": items,
        "missing_count": len(missing),
        "missing": missing,
        "complete": len(missing) == 0,
    }


def api_application_missing_documents(request, app_id: int):
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, error = require_authenticated_account(request)
    if error:
        return error

    application = (
        Application.objects.select_related("program")
        .filter(id=app_id)
        .first()
    )
    if application is None:
        return JsonResponse({"detail": "Application not found"}, status=404)

    # Access rules:
    #   - Student: must own the application.
    #   - Recruiter: must own the listing (program.created_by) or be the assigned reviewer.
    #   - Admin: always allowed.
    is_admin = account.role == UserRole.ADMIN or getattr(account.user, "is_superuser", False)
    if not is_admin:
        if account.role == UserRole.STUDENT and application.user_id != account.user_id:
            return JsonResponse({"detail": "Forbidden"}, status=403)
        if account.role == UserRole.RECRUITER:
            owns_program = application.program.created_by_id == account.user_id
            is_reviewer = application.reviewer_id == account.user_id
            if not (owns_program or is_reviewer):
                return JsonResponse({"detail": "Forbidden"}, status=403)

    return JsonResponse({
        "application_id": application.id,
        **application_document_status(application),
    })


# ---------------------------------------------------------------------------
# Deadline + risk alerts dashboard
# ---------------------------------------------------------------------------


def _alert_severity(due_date, status: str) -> tuple[str, int]:
    """Return (severity_label, days_relative). Negative days = overdue."""
    if not due_date:
        return ("stalled", 0)
    today = timezone.now().date() if isinstance(due_date, date) and not isinstance(due_date, datetime) else timezone.now()
    if isinstance(due_date, datetime):
        delta = (due_date - timezone.now()).total_seconds() / 86400
    else:
        delta = (due_date - timezone.now().date()).days
    delta_int = int(delta)

    if status == MilestoneStatus.COMPLETED:
        return ("done", delta_int)
    if delta_int < 0:
        return ("overdue", delta_int)
    if delta_int <= 7:
        return ("urgent", delta_int)
    if delta_int <= 21:
        return ("upcoming", delta_int)
    return ("scheduled", delta_int)


def api_student_alerts(request):
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, error = require_authenticated_account(request)
    if error:
        return error
    if account.role != UserRole.STUDENT:
        return JsonResponse({"detail": "Forbidden"}, status=403)

    applications = (
        Application.objects.filter(user_id=account.user_id)
        .select_related("program")
        .prefetch_related("milestones__tasks")
    )

    now = timezone.now()
    alerts: list[dict] = []
    counts = {"overdue": 0, "urgent": 0, "upcoming": 0, "stalled": 0, "scheduled": 0, "done": 0}

    for app in applications:
        # Submission/decision deadlines from the program's deadline string are best-effort —
        # the canonical timeline lives in milestones. Iterate milestones and tasks here.
        for milestone in app.milestones.all():
            severity, days = _alert_severity(milestone.due_date, milestone.status)
            if severity == "done":
                counts[severity] += 1
                continue
            counts[severity] = counts.get(severity, 0) + 1
            alerts.append({
                "id": f"milestone-{milestone.id}",
                "kind": "milestone",
                "application_id": app.id,
                "program_name": app.program.name,
                "university": app.program.university,
                "title": milestone.name,
                "due_date": milestone.due_date.isoformat() if milestone.due_date else None,
                "severity": severity,
                "days_relative": days,
                "status": milestone.status,
                "task_count": milestone.tasks.count(),
                "completed_task_count": sum(1 for t in milestone.tasks.all() if t.completed),
            })

        # An application that has no milestones at all is "stalled" — flag it once.
        if not app.milestones.exists() and app.status != ApplicationStatus.SUBMITTED:
            counts["stalled"] += 1
            alerts.append({
                "id": f"app-{app.id}",
                "kind": "application",
                "application_id": app.id,
                "program_name": app.program.name,
                "university": app.program.university,
                "title": "No plan generated yet",
                "due_date": None,
                "severity": "stalled",
                "days_relative": 0,
                "status": app.status,
                "task_count": 0,
                "completed_task_count": 0,
            })

    severity_order = {"overdue": 0, "urgent": 1, "upcoming": 2, "stalled": 3, "scheduled": 4, "done": 5}
    alerts.sort(key=lambda a: (severity_order.get(a["severity"], 9), a["days_relative"]))

    return JsonResponse({
        "generated_at": now.isoformat(),
        "counts": counts,
        "alerts": alerts,
    })


# ---------------------------------------------------------------------------
# Multi-offer comparison
# ---------------------------------------------------------------------------


def _net_cost(program: Program, scholarship: int, deposit: int = 0) -> int:
    gross = (program.tuition or 0) + (program.living_cost or 0) + (program.travel_cost or 0)
    net = gross - (scholarship or 0)
    return max(net, 0)


def api_student_offers(request):
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, error = require_authenticated_account(request)
    if error:
        return error
    if account.role != UserRole.STUDENT:
        return JsonResponse({"detail": "Forbidden"}, status=403)

    apps = (
        Application.objects.filter(
            user_id=account.user_id,
            decision_outcome__in=[DecisionOutcome.ADMIT, DecisionOutcome.WAITLIST],
        )
        .select_related("program")
    )

    offers: list[dict] = []
    for app in apps:
        program = app.program
        net = _net_cost(program, app.scholarship_amount, app.deposit_amount)
        offers.append({
            "application_id": app.id,
            "program_id": program.id,
            "program_name": program.name,
            "university": program.university,
            "country": program.country,
            "decision_outcome": app.decision_outcome,
            "decision_date": app.decision_date.isoformat() if app.decision_date else None,
            "tuition": program.tuition,
            "living_cost": program.living_cost,
            "travel_cost": program.travel_cost,
            "scholarship_amount": app.scholarship_amount,
            "deposit_amount": app.deposit_amount,
            "deposit_deadline": app.deposit_deadline.isoformat() if app.deposit_deadline else None,
            "net_cost": net,
        })

    best_id = None
    if offers:
        admitted = [o for o in offers if o["decision_outcome"] == DecisionOutcome.ADMIT]
        candidate_pool = admitted or offers
        best = min(candidate_pool, key=lambda o: o["net_cost"])
        best_id = best["application_id"]

    return JsonResponse({"offers": offers, "best_net_cost_application_id": best_id})


# ---------------------------------------------------------------------------
# Cost estimation across shortlist
# ---------------------------------------------------------------------------


def api_student_cost_comparison(request):
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, error = require_authenticated_account(request)
    if error:
        return error
    if account.role != UserRole.STUDENT:
        return JsonResponse({"detail": "Forbidden"}, status=403)

    shortlist = (
        Shortlist.objects.filter(user_id=account.user_id)
        .select_related("program")
    )

    application_by_program = {
        app.program_id: app
        for app in Application.objects.filter(user_id=account.user_id)
    }

    rows: list[dict] = []
    for entry in shortlist:
        program = entry.program
        app = application_by_program.get(program.id)
        scholarship = app.scholarship_amount if app else 0
        deposit = app.deposit_amount if app else 0
        gross = (program.tuition or 0) + (program.living_cost or 0) + (program.travel_cost or 0)
        net = max(gross - scholarship, 0)
        rows.append({
            "program_id": program.id,
            "program_name": program.name,
            "university": program.university,
            "country": program.country,
            "tuition": program.tuition,
            "living_cost": program.living_cost,
            "travel_cost": program.travel_cost,
            "scholarship_amount": scholarship,
            "deposit_amount": deposit,
            "total_cost": gross,
            "net_cost": net,
        })

    rows.sort(key=lambda r: r["net_cost"])
    best_id = rows[0]["program_id"] if rows else None

    return JsonResponse({"rows": rows, "best_program_id": best_id})


# ---------------------------------------------------------------------------
# Calendar subscription feed
# ---------------------------------------------------------------------------


def _ensure_feed_token(account: AccountProfile) -> str:
    if not account.calendar_feed_token:
        account.calendar_feed_token = secrets.token_urlsafe(32)
        account.save(update_fields=["calendar_feed_token", "updated_at"])
    return account.calendar_feed_token


def _ics_escape(text: str) -> str:
    return (
        (text or "")
        .replace("\\", "\\\\")
        .replace(",", "\\,")
        .replace(";", "\\;")
        .replace("\n", "\\n")
    )


def _ics_dt(value) -> str:
    if isinstance(value, datetime):
        return value.astimezone(dt_timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    if isinstance(value, date):
        return value.strftime("%Y%m%d")
    return ""


def _build_ics_for_user(user_id: int) -> str:
    apps = (
        Application.objects.filter(user_id=user_id)
        .select_related("program")
        .prefetch_related("milestones__tasks")
    )

    now = datetime.now(dt_timezone.utc)
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Atlas Abroad//Calendar Feed//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{_ics_escape('Atlas Application Deadlines')}",
        "X-PUBLISHED-TTL:PT1H",
    ]

    for app in apps:
        for milestone in app.milestones.all():
            if not milestone.due_date:
                continue
            uid = f"atlas-milestone-{milestone.id}@atlas.app"
            summary = f"{app.program.name}: {milestone.name}"
            description = (
                f"University: {app.program.university}\\n"
                f"Status: {milestone.status}\\n"
                f"Open in Atlas: /applications/{app.id}"
            )
            is_all_day = isinstance(milestone.due_date, date) and not isinstance(milestone.due_date, datetime)

            lines.append("BEGIN:VEVENT")
            lines.append(f"UID:{uid}")
            lines.append(f"DTSTAMP:{now.strftime('%Y%m%dT%H%M%SZ')}")
            if is_all_day:
                lines.append(f"DTSTART;VALUE=DATE:{_ics_dt(milestone.due_date)}")
            else:
                lines.append(f"DTSTART:{_ics_dt(milestone.due_date)}")
            lines.append(f"SUMMARY:{_ics_escape(summary)}")
            lines.append(f"DESCRIPTION:{_ics_escape(description)}")
            lines.append("END:VEVENT")

        if app.deposit_deadline:
            lines.append("BEGIN:VEVENT")
            lines.append(f"UID:atlas-deposit-{app.id}@atlas.app")
            lines.append(f"DTSTAMP:{now.strftime('%Y%m%dT%H%M%SZ')}")
            lines.append(f"DTSTART;VALUE=DATE:{_ics_dt(app.deposit_deadline)}")
            lines.append(f"SUMMARY:{_ics_escape(f'Deposit due: {app.program.name}')}")
            lines.append("END:VEVENT")

    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"


def api_calendar_feed_url(request):
    """Return the subscription URL the student copies into their calendar app.

    Calendar apps poll the URL on their own cadence (Google ~1h, Apple ~15min, Outlook ~3h),
    so any deadline edit inside Atlas propagates without the student doing anything."""
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, error = require_authenticated_account(request)
    if error:
        return error

    token = _ensure_feed_token(account)
    feed_path = f"/api/calendar/feed/{token}.ics"
    absolute_url = request.build_absolute_uri(feed_path)
    # Calendar apps prefer the webcal:// scheme to auto-prompt for subscription.
    webcal_url = absolute_url.replace("https://", "webcal://").replace("http://", "webcal://")

    return JsonResponse({
        "feed_url": absolute_url,
        "webcal_url": webcal_url,
        "token": token,
    })


def api_calendar_feed_rotate(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, error = require_authenticated_account(request)
    if error:
        return error

    account.calendar_feed_token = secrets.token_urlsafe(32)
    account.save(update_fields=["calendar_feed_token", "updated_at"])
    feed_path = f"/api/calendar/feed/{account.calendar_feed_token}.ics"
    absolute_url = request.build_absolute_uri(feed_path)
    webcal_url = absolute_url.replace("https://", "webcal://").replace("http://", "webcal://")
    return JsonResponse({
        "feed_url": absolute_url,
        "webcal_url": webcal_url,
        "token": account.calendar_feed_token,
    })


def api_calendar_feed_serve(request, token: str):
    """Public endpoint: ICS bytes keyed by opaque per-user token. No session required.

    Returns 404 for unknown / cleared tokens — same response as a missing user, so we don't
    leak which tokens have ever existed."""
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    if not token or len(token) < 16:
        return JsonResponse({"detail": "Not found"}, status=404)

    profile = AccountProfile.objects.filter(calendar_feed_token=token).select_related("user").first()
    if profile is None:
        return JsonResponse({"detail": "Not found"}, status=404)

    body = _build_ics_for_user(profile.user_id)
    response = HttpResponse(body, content_type="text/calendar; charset=utf-8")
    response["Content-Disposition"] = 'inline; filename="atlas.ics"'
    return response
