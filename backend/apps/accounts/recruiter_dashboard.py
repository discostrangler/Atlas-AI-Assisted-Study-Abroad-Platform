"""Recruiter dashboard summary endpoint.

GET /api/recruiter/dashboard/summary
    Returns a single JSON payload that powers the recruiter home page:

        {
            "stats":         [{id, label, value, hint}],
            "tasks":         [{id, title, meta, due, urgent}],
            "activity":      [{id, text, time, type}],
            "deadlines":     [{id, dateLabel, daysUntil, title, programId}],
            "notifications": [{id, title, body, time, unread}],
        }

Everything is derived from real rows the recruiter owns:
    - `Program.objects.filter(created_by=user)`          (their listings)
    - `Application.objects.filter(program__created_by=user)` (their pipeline)
Admins see everything. Students / unauthenticated callers are rejected.

There is no mock data in this file; when the user has no programs yet the
payload returns empty lists so the dashboard can render its empty states.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Iterable

from django.db.models import Count, Q
from django.http import JsonResponse
from django.utils import timezone

from apps.accounts.auth import require_role
from apps.accounts.models import AccountProfile, UserRole
from apps.tracking.models import (
    Application,
    ApplicationStatus,
    DecisionOutcome,
    Program,
)


def _is_admin(account) -> bool:
    return (
        account.role == UserRole.ADMIN
        or getattr(account.user, "is_superuser", False)
    )


def _recruiter_university(account) -> str:
    from apps.accounts.models import RecruiterProfile  # local import to avoid cycle
    profile = (
        RecruiterProfile.objects.filter(account_id=account.id).only("university_name").first()
    )
    return (profile.university_name or "").strip() if profile else ""


def _program_qs(account):
    qs = Program.objects.all()
    if _is_admin(account):
        return qs
    university = _recruiter_university(account)
    if university:
        return qs.filter(university__iexact=university)
    return qs.filter(created_by_id=account.user_id)


def _application_qs(account):
    qs = Application.objects.select_related("program", "user", "reviewer")
    if _is_admin(account):
        return qs
    university = _recruiter_university(account)
    if university:
        return qs.filter(program__university__iexact=university)
    return qs.filter(program__created_by_id=account.user_id)


def _parse_program_deadline(program: Program) -> date | None:
    """Try hard to extract a date.

    Column order:
        1. `Program.deadline` (ISO yyyy-mm-dd, written by recruiter)
        2. `listing_details['deadlinesText']` first line that contains a date-like token
    Returns None if nothing parseable.
    """
    raw = (program.deadline or "").strip()
    if raw:
        try:
            return date.fromisoformat(raw)
        except ValueError:
            pass
    # Cheap probe into the free-form deadlinesText, no heavy parsing:
    text = (program.listing_details or {}).get("deadlinesText") or ""
    for line in str(text).splitlines():
        # Look for YYYY-MM-DD substrings; recruiter often writes full dates.
        for token in line.split():
            if len(token) >= 10:
                try:
                    return date.fromisoformat(token[:10])
                except ValueError:
                    continue
    return None


def _fmt_date(d: date) -> str:
    return d.strftime("%b %d, %Y")


def _humanize_delta(now, ts) -> str:
    if ts is None:
        return ""
    delta = now - ts
    if delta.total_seconds() < 0:
        return "just now"
    mins = int(delta.total_seconds() // 60)
    if mins < 1:
        return "just now"
    if mins < 60:
        return f"{mins}m ago"
    hrs = mins // 60
    if hrs < 24:
        return f"{hrs}h ago"
    days = hrs // 24
    if days < 7:
        return f"{days}d ago"
    return ts.date().isoformat()


def _build_stats(programs: Iterable[Program], apps_qs) -> list[dict]:
    programs_list = list(programs)
    live = sum(1 for p in programs_list if p.is_active)

    # Counts by status/outcome
    totals = apps_qs.aggregate(
        total=Count("id"),
        in_review=Count("id", filter=Q(status=ApplicationStatus.UNDER_REVIEW)),
        decided=Count("id", filter=Q(status=ApplicationStatus.DECISION)),
        offers=Count(
            "id",
            filter=Q(
                status=ApplicationStatus.DECISION,
                decision_outcome=DecisionOutcome.ADMIT,
            ),
        ),
    )

    # Deadlines ≤14 days away
    today = date.today()
    soon_count = 0
    for p in programs_list:
        d = _parse_program_deadline(p)
        if d and 0 <= (d - today).days <= 14:
            soon_count += 1

    return [
        {
            "id": "live",
            "label": "Open listings",
            "value": str(live),
            "hint": "Programs accepting applications",
        },
        {
            "id": "apps",
            "label": "Applications (cycle)",
            "value": str(totals["total"] or 0),
            "hint": "Across all your programs"
            if programs_list
            else "No programs yet — create a listing to start receiving applications.",
        },
        {
            "id": "review",
            "label": "In review",
            "value": str(totals["in_review"] or 0),
            "hint": f"{totals['decided'] or 0} already decided",
        },
        {
            "id": "soon",
            "label": "Deadlines ≤14 days",
            "value": str(soon_count),
            "hint": "Rounds closing soon",
        },
    ]


def _build_tasks(apps_qs) -> list[dict]:
    """Concrete, real-data driven task queue.

    The mock had hand-written items; we replace them with live buckets:
        - Unreviewed submitted applications (no reviewer)
        - Applications sitting in `under_review` for >7 days
        - Applications that still show no decision after 30 days since submission
    """
    now = timezone.now()
    tasks = []

    unassigned = apps_qs.filter(
        status=ApplicationStatus.SUBMITTED,
        reviewer__isnull=True,
    ).count()
    if unassigned:
        tasks.append(
            {
                "id": "unassigned",
                "title": "Assign a reviewer to new submissions",
                "meta": f"{unassigned} submitted, no reviewer",
                "due": "Today",
                "urgent": True,
            }
        )

    stale_review_cutoff = now - timedelta(days=7)
    stale_review = apps_qs.filter(
        status=ApplicationStatus.UNDER_REVIEW,
        updated_at__lt=stale_review_cutoff,
    ).count()
    if stale_review:
        tasks.append(
            {
                "id": "stale_review",
                "title": "Wrap up stale in-review applications",
                "meta": f"{stale_review} in review >7 days",
                "due": "This week",
                "urgent": False,
            }
        )

    long_pending_cutoff = now - timedelta(days=30)
    long_pending = apps_qs.filter(
        status__in=[
            ApplicationStatus.SUBMITTED,
            ApplicationStatus.UNDER_REVIEW,
        ],
        created_at__lt=long_pending_cutoff,
    ).count()
    if long_pending:
        tasks.append(
            {
                "id": "long_pending",
                "title": "Follow up on applications waiting >30 days",
                "meta": f"{long_pending} pending",
                "due": "Soon",
                "urgent": False,
            }
        )

    return tasks


def _build_activity(apps_qs) -> list[dict]:
    now = timezone.now()
    recent = list(apps_qs.order_by("-updated_at")[:8])
    activity = []
    for app in recent:
        applicant_name = ""
        if app.user is not None:
            account = getattr(app.user, "accountprofile", None)
            if account is not None:
                applicant_name = account.full_name or ""
            applicant_name = applicant_name or (
                app.user.get_full_name() or app.user.username
            )
        program_name = app.program.name if app.program is not None else "(unknown program)"

        if app.status == ApplicationStatus.DECISION:
            outcome = (app.decision_outcome or "decision").lower()
            text = f"Decision ({outcome}): {applicant_name} — {program_name}"
            kind = "review"
        elif app.status == ApplicationStatus.UNDER_REVIEW:
            text = f"{applicant_name} moved to under review — {program_name}"
            kind = "review"
        elif app.status == ApplicationStatus.SUBMITTED:
            text = f"{applicant_name} submitted an application to {program_name}"
            kind = "applications"
        else:
            text = f"{applicant_name} updated their application — {program_name}"
            kind = "applications"

        activity.append(
            {
                "id": f"app-{app.id}-{int(app.updated_at.timestamp()) if app.updated_at else 0}",
                "text": text,
                "time": _humanize_delta(now, app.updated_at),
                "type": kind,
            }
        )
    return activity


def _build_deadlines(programs: Iterable[Program]) -> list[dict]:
    today = date.today()
    rows = []
    for p in programs:
        d = _parse_program_deadline(p)
        if d is None:
            continue
        days = (d - today).days
        if days < -7:
            continue  # Skip far-past deadlines
        rows.append(
            {
                "id": f"program-{p.id}",
                "dateLabel": _fmt_date(d),
                "daysUntil": days,
                "title": f"{p.name} — deadline",
                "programId": p.id,
            }
        )
    rows.sort(key=lambda r: r["daysUntil"])
    return rows[:6]


def _build_notifications(apps_qs) -> list[dict]:
    """Simple rule-based notifications.

    Mirrors the mock's three slots (LOR / system / committee) but uses real
    counts. When nothing matches, returns [] so the sidebar can show an empty
    state.
    """
    now = timezone.now()
    notes = []

    unread_unassigned = apps_qs.filter(
        status=ApplicationStatus.SUBMITTED,
        reviewer__isnull=True,
        created_at__gte=now - timedelta(days=3),
    ).count()
    if unread_unassigned:
        notes.append(
            {
                "id": "unassigned-recent",
                "title": "New submissions need a reviewer",
                "body": f"{unread_unassigned} submitted in the last 3 days still have no reviewer.",
                "time": "recent",
                "unread": True,
            }
        )

    waitlist = apps_qs.filter(
        status=ApplicationStatus.DECISION,
        decision_outcome=DecisionOutcome.WAITLIST,
    ).count()
    if waitlist:
        notes.append(
            {
                "id": "waitlist-followup",
                "title": "Waitlist follow-ups",
                "body": f"{waitlist} applicant(s) currently on waitlist — consider updating their status before the cycle ends.",
                "time": "status",
                "unread": False,
            }
        )

    decided = apps_qs.filter(status=ApplicationStatus.DECISION).count()
    notes.append(
        {
            "id": "system-total",
            "title": "Cycle total",
            "body": f"{decided} final decisions recorded so far. Decisions surface to applicants on their Atlas dashboard.",
            "time": "today",
            "unread": False,
        }
    )
    return notes


def api_recruiter_dashboard_summary(request):
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, err = require_role(request, UserRole.RECRUITER, UserRole.ADMIN)
    if err:
        return err

    programs_qs = _program_qs(account)
    apps_qs = _application_qs(account)
    programs = list(programs_qs)

    return JsonResponse(
        {
            "stats": _build_stats(programs, apps_qs),
            "tasks": _build_tasks(apps_qs),
            "activity": _build_activity(apps_qs),
            "deadlines": _build_deadlines(programs),
            "notifications": _build_notifications(apps_qs),
        }
    )
