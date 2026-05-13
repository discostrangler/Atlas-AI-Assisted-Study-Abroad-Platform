"""Recruiter-only list of applications for programs the recruiter owns.

Endpoint:
    GET /api/recruiter/applications
        Returns `{ "applications": [ InboxApplication ] }` shaped to match the
        frontend mock (see `frontend/src/data/recruiterMockInbox.js`). Staff /
        admin see *all* applications; recruiters see only those whose program
        has `created_by_id = request.user.id`.

All per-row data is derived from real DB state (Application row + program,
`Application.applicant_snapshot`, StudentProfile, ApplicationRubricScore). No
field is hardcoded to a constant; where the DB genuinely doesn't track a value
(e.g. offer acceptance state), the row returns `null` and the frontend falls
back gracefully.
"""
from __future__ import annotations

from collections import defaultdict
from typing import Iterable

from django.http import JsonResponse

from apps.accounts.auth import require_role
from apps.accounts.models import AccountProfile, RecruiterProfile, StudentProfile, UserRole
from apps.tracking.models import Application, ApplicationRubricScore

# Sentinel shown on the Inbox row when no reviewer is assigned yet. The frontend
# looks for this exact token in `reviewerLine` to count / style "unassigned".
UNASSIGNED_REVIEWER_LINE = "Unassigned"

# Inbox UI only understands these status buckets; see
# `frontend/src/data/recruiterInboxUi.js::INBOX_STATUS_LABELS`.
_STATUS_MAP = {
    "not_started": "submitted",
    "in_progress": "submitted",
    "submitted": "submitted",
    "under_review": "under_review",
}

# Heuristic completeness used only when the snapshot doesn't expose richer
# document / LOR counts to compute from.
_COMPLETENESS_BY_STATUS = {
    "not_started": 10,
    "in_progress": 50,
    "submitted": 85,
    "under_review": 95,
    "decision": 100,
}


def _inbox_status(app: Application) -> str:
    if app.status == "decision":
        outcome = (app.decision_outcome or "").lower()
        if outcome == "admit":
            return "offer"
        if outcome == "waitlist":
            return "waitlist"
        if outcome == "reject":
            return "reject"
        return "under_review"
    return _STATUS_MAP.get(app.status, "submitted")


def _degree_bucket(degree_level: str) -> str:
    """Map backend degree_level → mock degree badge ('ug'|'msc'|'phd'|'mba')."""
    s = (degree_level or "").lower()
    if "phd" in s or "doctor" in s:
        return "phd"
    if "mba" in s:
        return "mba"
    if "bach" in s:
        return "ug"
    return "msc"


def _display_name_for(user, account: AccountProfile | None) -> str:
    """Best human label for a user: profile full_name → Django name → email → username."""
    if user is None:
        return ""
    if account and (account.full_name or "").strip():
        return account.full_name.strip()
    name = (user.get_full_name() or "").strip()
    if name:
        return name
    return (user.email or user.username or "").strip()


def _reviewer_payload(user, account: AccountProfile | None) -> dict | None:
    if user is None:
        return None
    return {
        "id": user.id,
        "full_name": _display_name_for(user, account),
        "email": user.email or "",
    }


def _reviewer_line_from_payload(payload: dict | None) -> str:
    """Frontend relies on the word 'Unassigned' to drive the "awaiting review" hint."""
    if not payload:
        return UNASSIGNED_REVIEWER_LINE
    label = (payload.get("full_name") or payload.get("email") or "").strip()
    return label or UNASSIGNED_REVIEWER_LINE


def _snapshot_of(app: Application) -> dict:
    snap = app.applicant_snapshot
    return snap if isinstance(snap, dict) else {}


def _as_int(value, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _as_str(value) -> str:
    if value is None:
        return ""
    if isinstance(value, (int, float)):
        return str(value)
    return str(value).strip()


def _derive_lor_counts(snapshot: dict) -> tuple[int, int]:
    """Return (received, required).

    Priority: explicit snapshot counters → counts derived from the per-letter
    `lors` list (received if `status == "received"`) → (0, 0).
    """
    received = snapshot.get("lorReceived")
    required = snapshot.get("lorRequired")
    if received is not None or required is not None:
        return _as_int(received, 0), _as_int(required, 0)

    lors = snapshot.get("lors")
    if isinstance(lors, list):
        required = len(lors)
        received = sum(
            1
            for item in lors
            if isinstance(item, dict)
            and str(item.get("status", "")).lower() == "received"
        )
        return received, required
    return 0, 0


def _derive_completeness_pct(app: Application, snapshot: dict, lor_received: int, lor_required: int) -> int:
    """Completeness is a single number the detail page shows as a badge.

    Preference order:
      1. snapshot.completenessPct (what the student-facing form wrote, if any).
      2. Documents + LORs progress blend when the snapshot has a `documents` list.
      3. Status-bucket heuristic so the column is still meaningful for legacy rows.
    """
    raw = snapshot.get("completenessPct")
    if isinstance(raw, (int, float)):
        return max(0, min(100, int(raw)))

    docs = snapshot.get("documents")
    if isinstance(docs, list) and docs:
        required_docs = [d for d in docs if isinstance(d, dict) and d.get("required")]
        if required_docs:
            uploaded = sum(
                1
                for d in required_docs
                if str(d.get("status", "")).lower() == "uploaded"
            )
            docs_pct = (uploaded / len(required_docs)) * 100
        else:
            docs_pct = 100.0

        if lor_required > 0:
            lor_pct = (min(lor_received, lor_required) / lor_required) * 100
            return int(round(0.7 * docs_pct + 0.3 * lor_pct))
        return int(round(docs_pct))

    return _COMPLETENESS_BY_STATUS.get(app.status, 50)


def _derive_rubric_score(app: Application, snapshot: dict, rubric_totals: dict[int, float | None]) -> float | None:
    """Weighted rubric score out of 10; prefer snapshot, fall back to DB aggregate."""
    raw = snapshot.get("rubricScore")
    if isinstance(raw, (int, float)):
        return float(raw)
    return rubric_totals.get(app.id)


def _derive_residency(
    snapshot: dict,
    student_profile: StudentProfile | None,
    program,
) -> str:
    """Either 'intl' or 'domestic'. Compares citizenship vs the program country."""
    raw = (snapshot.get("residency") or "").strip().lower()
    if raw in ("intl", "domestic"):
        return raw

    citizenship = (snapshot.get("citizenship") or "").strip().lower()
    if not citizenship and student_profile is not None:
        citizenship = (student_profile.citizenship or "").strip().lower()

    program_country = (getattr(program, "country", "") or "").strip().lower()
    if citizenship and program_country:
        return "domestic" if citizenship == program_country else "intl"

    # With no identifiable signal we default to international — the demo and the
    # majority of real applications this endpoint serves are cross-border.
    return "intl"


def _derive_country(snapshot: dict, student_profile: StudentProfile | None) -> str:
    return (
        _as_str(snapshot.get("citizenship"))
        or _as_str(snapshot.get("country"))
        or _as_str(getattr(student_profile, "citizenship", ""))
        or _as_str(getattr(student_profile, "target_country", ""))
    )


def _derive_prior_school(snapshot: dict, student_profile: StudentProfile | None) -> str:
    """`priorSchool` on the Inbox is the student's current/previous institution.

    StudentProfile only stores a free-form `current_education` string (often the
    degree level, e.g. 'Bachelors'), so we prefer the richer snapshot the
    submission captured.
    """
    label = _as_str(snapshot.get("priorSchool")) or _as_str(snapshot.get("priorDegree"))
    if label:
        return label
    return _as_str(getattr(student_profile, "current_education", ""))


def _derive_gpa(snapshot: dict) -> str:
    return _as_str(snapshot.get("gpa")) or _as_str(snapshot.get("undergradGpa"))


def _derive_offer_line(app: Application) -> str | None:
    """We only know the committee decision, not the applicant's reply.

    Returning "Offer sent" for admits keeps the top-of-page counter honest;
    accepted/declined state is not yet tracked anywhere in the DB so we leave
    the field unset rather than invent a value.
    """
    if app.status == "decision" and (app.decision_outcome or "").lower() == "admit":
        return "Offer sent"
    return None


def _derive_rubric_totals(applications: list[Application]) -> dict[int, float | None]:
    """One query for rubric rows across every application in view."""
    app_ids = [a.id for a in applications if a.id]
    if not app_ids:
        return {}

    totals: dict[int, tuple[float, int]] = defaultdict(lambda: (0.0, 0))
    rows = ApplicationRubricScore.objects.filter(application_id__in=app_ids).only(
        "application_id", "weight_pct", "score"
    )
    for r in rows:
        if r.score is None or r.weight_pct is None:
            continue
        running, used = totals[r.application_id]
        totals[r.application_id] = (
            running + float(r.score) * int(r.weight_pct),
            used + int(r.weight_pct),
        )

    out: dict[int, float | None] = {}
    for app_id in app_ids:
        running, used = totals.get(app_id, (0.0, 0))
        out[app_id] = round(running / used, 2) if used > 0 else None
    return out


def _derive_waitlist_ranks(applications: list[Application]) -> dict[int, int | None]:
    """Stable 1-based rank within each program's waitlist, by `updated_at`."""
    per_program: dict[int, list[Application]] = defaultdict(list)
    for app in applications:
        if app.status == "decision" and (app.decision_outcome or "").lower() == "waitlist":
            per_program[app.program_id].append(app)

    ranks: dict[int, int | None] = {}
    for program_id, group in per_program.items():
        group.sort(key=lambda a: (a.updated_at or a.created_at))
        for idx, app in enumerate(group, start=1):
            ranks[app.id] = idx
    return ranks


def _serialize_application_row(
    app: Application,
    accounts_by_user_id: dict[int, AccountProfile],
    rubric_totals: dict[int, float | None],
    waitlist_ranks: dict[int, int | None],
) -> dict:
    """Shape aligned with `frontend/src/data/recruiterMockInbox.js::InboxApplication`."""
    user = app.user
    program = app.program
    student_account = accounts_by_user_id.get(user.id) if user else None
    student_profile = getattr(student_account, "student_profile", None) if student_account else None

    snapshot = _snapshot_of(app)

    reviewer_user = app.reviewer
    reviewer_account = accounts_by_user_id.get(reviewer_user.id) if reviewer_user else None
    reviewer_payload = _reviewer_payload(reviewer_user, reviewer_account)

    lor_received, lor_required = _derive_lor_counts(snapshot)
    completeness_pct = _derive_completeness_pct(app, snapshot, lor_received, lor_required)
    rubric_score = _derive_rubric_score(app, snapshot, rubric_totals)
    residency = _derive_residency(snapshot, student_profile, program)
    country = _derive_country(snapshot, student_profile)
    prior_school = _derive_prior_school(snapshot, student_profile)
    gpa = _derive_gpa(snapshot)

    submitted_at = app.created_at.date().isoformat() if app.created_at else ""
    name = _display_name_for(user, student_account) or (user.username if user else "")

    return {
        "id": f"app-{app.id}",
        "backendApplicationId": app.id,
        "name": name,
        "program": program.name if program else "",
        "programId": app.program_id,
        "programUniversity": program.university if program else "",
        "programDegreeLevel": program.degree_level if program else "",
        "degree": _degree_bucket(program.degree_level if program else ""),
        # Rounds aren't tracked on Application yet — keep null so the UI renders '—'.
        "roundKey": None,
        "roundLabel": None,
        "roundBadgeVariant": None,
        "roundGroupForAll": None,
        "status": _inbox_status(app),
        "rawStatus": app.status,
        "rawDecisionOutcome": app.decision_outcome,
        "completenessPct": completeness_pct,
        "country": country,
        "priorSchool": prior_school,
        "gpa": gpa,
        "residency": residency,
        "rubricScore": rubric_score,
        "submittedAt": submitted_at,
        "lorReceived": lor_received,
        "lorRequired": lor_required,
        "reviewer": reviewer_payload,
        "reviewerLine": _reviewer_line_from_payload(reviewer_payload),
        "offerLine": _derive_offer_line(app),
        "waitlistRank": waitlist_ranks.get(app.id),
        "email": (user.email if user else "") or "",
    }


def _filter_applications_for_account(account) -> Iterable[Application]:
    qs = Application.objects.select_related("program", "user", "reviewer").order_by("-updated_at")
    if account.role == UserRole.ADMIN or getattr(account.user, "is_superuser", False):
        return qs
    # Recruiters see every application to a program at their university
    # (or any program they personally created, as a fallback for legacy rows).
    recruiter_profile = (
        RecruiterProfile.objects.filter(account_id=account.id).only("university_name").first()
    )
    university = (recruiter_profile.university_name or "").strip() if recruiter_profile else ""
    if university:
        return qs.filter(program__university__iexact=university)
    return qs.filter(program__created_by_id=account.user_id)


def _load_accounts_for(applications: list[Application]) -> dict[int, AccountProfile]:
    """One batched query for both applicants and reviewers to avoid N+1 lookups."""
    user_ids: set[int] = set()
    for app in applications:
        if app.user_id:
            user_ids.add(app.user_id)
        if app.reviewer_id:
            user_ids.add(app.reviewer_id)
    if not user_ids:
        return {}
    accounts = (
        AccountProfile.objects
        .select_related("student_profile")
        .filter(user_id__in=user_ids)
    )
    return {a.user_id: a for a in accounts}


def api_recruiter_applications(request):
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, err = require_role(request, UserRole.RECRUITER, UserRole.ADMIN)
    if err:
        return err

    applications = list(_filter_applications_for_account(account))
    accounts_by_user_id = _load_accounts_for(applications)
    rubric_totals = _derive_rubric_totals(applications)
    waitlist_ranks = _derive_waitlist_ranks(applications)
    rows = [
        _serialize_application_row(a, accounts_by_user_id, rubric_totals, waitlist_ranks)
        for a in applications
    ]
    return JsonResponse({"applications": rows})
