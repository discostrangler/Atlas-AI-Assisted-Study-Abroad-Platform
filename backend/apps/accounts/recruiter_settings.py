"""Recruiter "Settings & team" endpoints.

All endpoints require role = recruiter (or admin). The authenticated user is
the row owner for notification prefs, team invites, and API keys; branding
updates the recruiter's own `RecruiterProfile`.

Endpoints:
    GET    /api/recruiter/settings/branding
    PATCH  /api/recruiter/settings/branding

    GET    /api/recruiter/settings/notifications
    PATCH  /api/recruiter/settings/notifications

    GET    /api/recruiter/settings/team
    POST   /api/recruiter/settings/team
    PATCH  /api/recruiter/settings/team/<invite_id>
    DELETE /api/recruiter/settings/team/<invite_id>

    GET    /api/recruiter/settings/api-keys
    POST   /api/recruiter/settings/api-keys       # "rotate" — creates a new one, revokes existing
    DELETE /api/recruiter/settings/api-keys/<key_id>
"""
from __future__ import annotations

import hashlib
import json
import secrets
from typing import Iterable

from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt

from apps.accounts.auth import require_role
from apps.accounts.models import (
    RecruiterApiKey,
    RecruiterNotificationPref,
    RecruiterProfile,
    RecruiterTeamInvite,
    RecruiterTeamInviteRole,
    RecruiterTeamInviteStatus,
    UserRole,
)


def _json_body(request) -> dict:
    if not request.body:
        return {}
    return json.loads(request.body.decode("utf-8"))


def _require_recruiter_or_admin(request):
    return require_role(request, UserRole.RECRUITER, UserRole.ADMIN)


# ─────────── Branding ────────────────────────────────────────────────────────


def _serialize_branding(profile: RecruiterProfile) -> dict:
    return {
        "university_name": profile.university_name or "",
        "department": profile.department or "",
        "job_title": profile.job_title or "",
        "work_email": profile.work_email or "",
        "public_tagline": profile.public_tagline or "",
        "primary_accent": profile.primary_accent or "",
        "logo_path": profile.logo_path or "",
    }


@csrf_exempt
def api_recruiter_branding(request):
    if request.method not in ("GET", "PATCH"):
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, err = _require_recruiter_or_admin(request)
    if err:
        return err

    profile = getattr(account, "recruiter_profile", None)
    if profile is None:
        profile = RecruiterProfile.objects.create(account=account, university_name="Unknown University")

    if request.method == "GET":
        return JsonResponse(_serialize_branding(profile))

    body = _json_body(request)
    # Only these fields can be patched here.
    for field in ("university_name", "department", "job_title", "public_tagline", "primary_accent", "logo_path"):
        if field in body:
            value = body.get(field)
            if value is None:
                value = ""
            if not isinstance(value, str):
                return JsonResponse({"detail": f"{field} must be a string"}, status=400)
            setattr(profile, field, value.strip())

    if "work_email" in body:
        value = (body.get("work_email") or "").strip()
        profile.work_email = value

    profile.save()
    return JsonResponse(_serialize_branding(profile))


# ─────────── Notifications ───────────────────────────────────────────────────


NOTIF_FIELDS = ("new_submission", "lor_received", "deadline_soon", "weekly_digest", "committee_message")


def _serialize_notif(pref: RecruiterNotificationPref) -> dict:
    return {
        "new_submission": pref.new_submission,
        "lor_received": pref.lor_received,
        "deadline_soon": pref.deadline_soon,
        "weekly_digest": pref.weekly_digest,
        "committee_message": pref.committee_message,
        "updated_at": pref.updated_at.isoformat() if pref.updated_at else None,
    }


@csrf_exempt
def api_recruiter_notifications(request):
    if request.method not in ("GET", "PATCH"):
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, err = _require_recruiter_or_admin(request)
    if err:
        return err

    pref, _created = RecruiterNotificationPref.objects.get_or_create(account=account)

    if request.method == "GET":
        return JsonResponse(_serialize_notif(pref))

    body = _json_body(request)
    for field in NOTIF_FIELDS:
        if field in body:
            val = body.get(field)
            if not isinstance(val, bool):
                return JsonResponse({"detail": f"{field} must be boolean"}, status=400)
            setattr(pref, field, val)
    pref.save()
    return JsonResponse(_serialize_notif(pref))


# ─────────── Team invites ────────────────────────────────────────────────────


def _serialize_invite(inv: RecruiterTeamInvite) -> dict:
    linked = None
    if inv.linked_user_id:
        linked = {"id": inv.linked_user_id, "email": inv.linked_user.email if inv.linked_user else ""}
    return {
        "id": inv.id,
        "email": inv.email,
        "full_name": inv.full_name,
        "role": inv.role,
        "status": inv.status,
        "linked_user": linked,
        "last_active_at": inv.last_active_at.isoformat() if inv.last_active_at else None,
        "created_at": inv.created_at.isoformat() if inv.created_at else None,
        "updated_at": inv.updated_at.isoformat() if inv.updated_at else None,
    }


@csrf_exempt
def api_recruiter_team(request):
    if request.method not in ("GET", "POST"):
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, err = _require_recruiter_or_admin(request)
    if err:
        return err

    if request.method == "GET":
        qs: Iterable[RecruiterTeamInvite] = RecruiterTeamInvite.objects.filter(invited_by=account.user)
        return JsonResponse({"members": [_serialize_invite(i) for i in qs]})

    body = _json_body(request)
    email = (body.get("email") or "").strip().lower()
    if not email or "@" not in email:
        return JsonResponse({"detail": "email is required and must look like an email"}, status=400)

    full_name = (body.get("full_name") or "").strip()
    role = (body.get("role") or RecruiterTeamInviteRole.REVIEWER).strip()
    if role not in RecruiterTeamInviteRole.values:
        return JsonResponse(
            {"detail": f"role must be one of: {', '.join(RecruiterTeamInviteRole.values)}"},
            status=400,
        )

    existing = RecruiterTeamInvite.objects.filter(invited_by=account.user, email__iexact=email).first()
    if existing:
        return JsonResponse(
            {"detail": "An invite for this email already exists.", "id": existing.id},
            status=409,
        )

    inv = RecruiterTeamInvite.objects.create(
        invited_by=account.user,
        email=email,
        full_name=full_name,
        role=role,
        status=RecruiterTeamInviteStatus.PENDING,
    )
    return JsonResponse(_serialize_invite(inv), status=201)


@csrf_exempt
def api_recruiter_team_detail(request, invite_id: int):
    if request.method not in ("PATCH", "DELETE"):
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, err = _require_recruiter_or_admin(request)
    if err:
        return err

    inv = RecruiterTeamInvite.objects.filter(id=invite_id, invited_by=account.user).first()
    if inv is None:
        return JsonResponse({"detail": "Invite not found"}, status=404)

    if request.method == "DELETE":
        inv.delete()
        return JsonResponse({"deleted": invite_id})

    body = _json_body(request)
    if "role" in body:
        role = (body.get("role") or "").strip()
        if role not in RecruiterTeamInviteRole.values:
            return JsonResponse(
                {"detail": f"role must be one of: {', '.join(RecruiterTeamInviteRole.values)}"},
                status=400,
            )
        inv.role = role
    if "status" in body:
        status = (body.get("status") or "").strip()
        if status not in RecruiterTeamInviteStatus.values:
            return JsonResponse(
                {"detail": f"status must be one of: {', '.join(RecruiterTeamInviteStatus.values)}"},
                status=400,
            )
        inv.status = status
    if "full_name" in body:
        inv.full_name = str(body.get("full_name") or "").strip()

    inv.save()
    return JsonResponse(_serialize_invite(inv))


# ─────────── API keys ────────────────────────────────────────────────────────


def _serialize_key_record(k: RecruiterApiKey) -> dict:
    return {
        "id": k.id,
        "key_last4": k.key_last4,
        "label": k.label,
        "created_at": k.created_at.isoformat() if k.created_at else None,
        "revoked_at": k.revoked_at.isoformat() if k.revoked_at else None,
        "active": k.revoked_at is None,
    }


def _generate_token() -> tuple[str, str, str]:
    """Return (plaintext_token, sha256_hash, last4)."""
    token_body = secrets.token_urlsafe(32)
    plaintext = f"atlas_live_{token_body}"
    digest = hashlib.sha256(plaintext.encode("utf-8")).hexdigest()
    return plaintext, digest, plaintext[-4:]


@csrf_exempt
def api_recruiter_api_keys(request):
    if request.method not in ("GET", "POST"):
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, err = _require_recruiter_or_admin(request)
    if err:
        return err

    if request.method == "GET":
        qs = RecruiterApiKey.objects.filter(owner=account.user)
        return JsonResponse({"keys": [_serialize_key_record(k) for k in qs]})

    # POST → rotate: revoke existing active keys, create a new one.
    body = _json_body(request)
    label = (body.get("label") or "").strip()

    now = timezone.now()
    RecruiterApiKey.objects.filter(owner=account.user, revoked_at__isnull=True).update(revoked_at=now)

    plaintext, digest, last4 = _generate_token()
    key = RecruiterApiKey.objects.create(
        owner=account.user,
        key_hash=digest,
        key_last4=last4,
        label=label,
    )

    # Plaintext is returned once — client must capture it; it's NOT stored.
    return JsonResponse(
        {
            "key": _serialize_key_record(key),
            "token": plaintext,
            "hint": "Store this token now; it will not be shown again.",
        },
        status=201,
    )


@csrf_exempt
def api_recruiter_api_key_detail(request, key_id: int):
    if request.method != "DELETE":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    account, err = _require_recruiter_or_admin(request)
    if err:
        return err

    key = RecruiterApiKey.objects.filter(id=key_id, owner=account.user).first()
    if key is None:
        return JsonResponse({"detail": "API key not found"}, status=404)

    if key.revoked_at is None:
        key.revoked_at = timezone.now()
        key.save(update_fields=["revoked_at"])
    return JsonResponse({"revoked": key.id, "revoked_at": key.revoked_at.isoformat()})
