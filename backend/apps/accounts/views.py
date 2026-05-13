from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from .auth import SESSION_USER_KEY, get_session_account
from .models import AccountProfile, RecruiterProfile, StudentProfile, UserRole

User = get_user_model()

ALLOWED_CURRENT_EDUCATION = {
    "Primary School",
    "Middle School",
    "High School",
    "Bachelor",
    "Master",
    "PhD",
    "Postdoctoral",
    "Other",
}
ALLOWED_TARGET_DEGREES = {
    "Bachelor's",
    "Master's",
    "Doctorate (PhD)",
    "Postdoctoral",
    "Other",
}
PHOTO_MAX_BYTES = 5 * 1024 * 1024
MIN_PASSWORD_LEN = 8


def _json_body(request) -> dict:
    if not request.body:
        return {}
    return json.loads(request.body.decode("utf-8"))


def _extract_password(body: dict):
    """Pull & validate ``password`` from a JSON body.

    Returns ``(password, None)`` on success, or ``("", JsonResponse(...))``
    describing the first validation failure so callers can ``return err``.
    """
    raw = body.get("password")
    if raw is None or raw == "":
        return "", JsonResponse({"detail": "Password is required"}, status=400)
    if not isinstance(raw, str):
        return "", JsonResponse({"detail": "Password must be a string"}, status=400)
    if len(raw) < MIN_PASSWORD_LEN:
        return "", JsonResponse(
            {"detail": f"Password must be at least {MIN_PASSWORD_LEN} characters"},
            status=400,
        )
    return raw, None


def _normalize_email(raw: str | None) -> str:
    return (raw or "").strip().lower()


def _split_name(full_name: str) -> tuple[str, str]:
    parts = (full_name or "").strip().split(maxsplit=1)
    if not parts:
        return "", ""
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], parts[1]


def _serialize_user(user: User, account: AccountProfile) -> dict:
    photo_url = f"{settings.MEDIA_URL}{account.photo_path}" if account.photo_path else ""
    payload = {
        "id": user.id,
        "email": user.email,
        "full_name": account.full_name,
        "role": account.role,
        "photo_url": photo_url,
        "is_active": user.is_active,
        "created_at": account.created_at.isoformat(),
        "updated_at": account.updated_at.isoformat(),
    }
    if account.role == UserRole.STUDENT and hasattr(account, "student_profile"):
        payload["profile"] = {
            "citizenship": account.student_profile.citizenship,
            "current_education": account.student_profile.current_education,
            "target_degrees": account.student_profile.target_degrees,
            "target_country": account.student_profile.target_country,
        }
    elif account.role == UserRole.RECRUITER and hasattr(account, "recruiter_profile"):
        payload["profile"] = {
            "university_name": account.recruiter_profile.university_name,
            "job_title": account.recruiter_profile.job_title,
            "department": account.recruiter_profile.department,
            "work_email": account.recruiter_profile.work_email,
            "public_tagline": account.recruiter_profile.public_tagline,
            "primary_accent": account.recruiter_profile.primary_accent,
            "logo_path": account.recruiter_profile.logo_path,
        }
    else:
        payload["profile"] = {}
    return payload


def _validate_role(expected_role: str, role: str | None):
    if role != expected_role:
        return JsonResponse({"detail": f"Invalid role. Expected '{expected_role}'"}, status=400)
    return None


def _validate_student_payload(body: dict):
    missing = [key for key in ("email", "full_name", "role", "citizenship", "current_education", "target_country") if not body.get(key)]
    if missing:
        return JsonResponse({"detail": f"Missing required fields: {', '.join(missing)}"}, status=400)

    if body["current_education"] not in ALLOWED_CURRENT_EDUCATION:
        return JsonResponse({"detail": "Invalid current_education"}, status=400)

    target_degrees = body.get("target_degrees")
    if not isinstance(target_degrees, list) or len(target_degrees) == 0:
        return JsonResponse({"detail": "target_degrees must be a non-empty list"}, status=400)
    invalid = [value for value in target_degrees if value not in ALLOWED_TARGET_DEGREES]
    if invalid:
        return JsonResponse({"detail": f"Invalid target_degrees: {', '.join(invalid)}"}, status=400)

    return None


def _validate_recruiter_payload(body: dict):
    missing = [key for key in ("email", "full_name", "role", "university_name") if not body.get(key)]
    if missing:
        return JsonResponse({"detail": f"Missing required fields: {', '.join(missing)}"}, status=400)
    return None


def _validate_admin_payload(body: dict):
    missing = [key for key in ("email", "full_name", "role") if not body.get(key)]
    if missing:
        return JsonResponse({"detail": f"Missing required fields: {', '.join(missing)}"}, status=400)
    return None


def _normalize_target_degrees(values) -> tuple[list[str], str | None]:
    if values is None:
        return [], None
    if not isinstance(values, list):
        return [], "target_degrees must be a list"
    cleaned = []
    for value in values:
        if not isinstance(value, str):
            return [], "target_degrees entries must be strings"
        normalized = value.strip()
        if not normalized:
            continue
        if normalized not in ALLOWED_TARGET_DEGREES:
            return [], f"Invalid target_degree: {normalized}"
        if normalized not in cleaned:
            cleaned.append(normalized)
    return cleaned, None


def _ensure_bootstrap_admin():
    """Ensure an initial admin account/profile pair exists."""
    email = "admin@atlas.local"
    full_name = "Bootstrap Admin"
    first_name, last_name = _split_name(full_name)

    with transaction.atomic():
        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                "username": email,
                "first_name": first_name,
                "last_name": last_name,
                "is_staff": True,
                "is_superuser": True,
                "is_active": True,
            },
        )

        if created:
            user.set_unusable_password()
            user.save(update_fields=["password"])

        AccountProfile.objects.get_or_create(
            user=user,
            defaults={
                "role": UserRole.ADMIN,
                "full_name": full_name,
            },
        )


@csrf_exempt
def api_student_onboarding(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    body = _json_body(request)
    role_error = _validate_role(UserRole.STUDENT, body.get("role"))
    if role_error:
        return role_error

    payload_error = _validate_student_payload(body)
    if payload_error:
        return payload_error

    password, password_error = _extract_password(body)
    if password_error:
        return password_error

    email = _normalize_email(body.get("email"))
    if User.objects.filter(email=email).exists():
        return JsonResponse({"detail": "Email already exists"}, status=409)

    first_name, last_name = _split_name(body["full_name"])
    username = email

    try:
        with transaction.atomic():
            user = User.objects.create(
                username=username,
                email=email,
                first_name=first_name,
                last_name=last_name,
            )
            user.set_password(password)
            user.save(update_fields=["password"])
            account = AccountProfile.objects.create(
                user=user,
                role=UserRole.STUDENT,
                full_name=body["full_name"].strip(),
            )
            StudentProfile.objects.create(
                account=account,
                citizenship=body["citizenship"],
                current_education=body["current_education"],
                target_degrees=body["target_degrees"],
                target_country=body["target_country"],
            )
    except IntegrityError:
        return JsonResponse({"detail": "Unable to create user"}, status=400)

    _set_session_user(request, user.id)
    account = AccountProfile.objects.select_related("student_profile", "user").get(user=user)
    return JsonResponse(_attach_session_token(_serialize_user(user, account), request), status=201)


@csrf_exempt
def api_recruiter_onboarding(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    body = _json_body(request)
    role_error = _validate_role(UserRole.RECRUITER, body.get("role"))
    if role_error:
        return role_error

    payload_error = _validate_recruiter_payload(body)
    if payload_error:
        return payload_error

    password, password_error = _extract_password(body)
    if password_error:
        return password_error

    email = _normalize_email(body.get("email"))
    if User.objects.filter(email=email).exists():
        return JsonResponse({"detail": "Email already exists"}, status=409)

    first_name, last_name = _split_name(body["full_name"])

    try:
        with transaction.atomic():
            user = User.objects.create(
                username=email,
                email=email,
                first_name=first_name,
                last_name=last_name,
            )
            user.set_password(password)
            user.save(update_fields=["password"])
            account = AccountProfile.objects.create(
                user=user,
                role=UserRole.RECRUITER,
                full_name=body["full_name"].strip(),
            )
            RecruiterProfile.objects.create(
                account=account,
                university_name=body["university_name"],
                job_title=(body.get("job_title") or "").strip(),
                department=(body.get("department") or "").strip(),
                work_email=_normalize_email(body.get("work_email")) if body.get("work_email") else "",
            )
    except IntegrityError:
        return JsonResponse({"detail": "Unable to create user"}, status=400)

    _set_session_user(request, user.id)
    account = AccountProfile.objects.select_related("recruiter_profile", "user").get(user=user)
    return JsonResponse(_attach_session_token(_serialize_user(user, account), request), status=201)


@csrf_exempt
def api_admin_onboarding(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    # Admin accounts are privileged; only an existing admin (or Django
    # superuser) can mint another one. The bootstrap admin is created
    # automatically by `_ensure_bootstrap_admin`, so this path never needs to
    # be reachable anonymously.
    _admin, gate_error = _require_admin_access(request)
    if gate_error:
        return gate_error

    body = _json_body(request)
    role_error = _validate_role(UserRole.ADMIN, body.get("role"))
    if role_error:
        return role_error

    payload_error = _validate_admin_payload(body)
    if payload_error:
        return payload_error

    password, password_error = _extract_password(body)
    if password_error:
        return password_error

    email = _normalize_email(body.get("email"))
    if User.objects.filter(email=email).exists():
        return JsonResponse({"detail": "Email already exists"}, status=409)

    first_name, last_name = _split_name(body["full_name"])

    try:
        with transaction.atomic():
            user = User.objects.create(
                username=email,
                email=email,
                first_name=first_name,
                last_name=last_name,
            )
            user.set_password(password)
            user.save(update_fields=["password"])
            account = AccountProfile.objects.create(
                user=user,
                role=UserRole.ADMIN,
                full_name=body["full_name"].strip(),
            )
    except IntegrityError:
        return JsonResponse({"detail": "Unable to create user"}, status=400)

    # Do NOT swap the requesting admin's session over to the freshly created
    # admin — the inviting admin should stay signed in.
    account = AccountProfile.objects.select_related("user").get(user=user)
    return JsonResponse(_attach_session_token(_serialize_user(user, account), request), status=201)


def _get_account_by_user_id(user_id: int) -> AccountProfile | None:
    return (
        AccountProfile.objects.select_related(
            "user",
            "student_profile",
            "recruiter_profile",
        )
        .filter(user_id=user_id)
        .first()
    )


def _get_account_by_email(email: str) -> AccountProfile | None:
    normalized = _normalize_email(email)
    return (
        AccountProfile.objects.select_related(
            "user",
            "student_profile",
            "recruiter_profile",
        )
        .filter(user__email=normalized)
        .first()
    )


def _set_session_user(request, user_id: int):
    request.session[SESSION_USER_KEY] = user_id
    request.session.modified = True


def _clear_session_user(request):
    if SESSION_USER_KEY in request.session:
        del request.session[SESSION_USER_KEY]
        request.session.modified = True


def _attach_session_token(payload: dict, request) -> dict:
    if request.session.session_key is None:
        request.session.save()
    payload["session_token"] = request.session.session_key
    return payload


def _account_from_session(request) -> AccountProfile | None:
    account = get_session_account(request)
    if account:
        return account
    request_user = getattr(request, "user", None)
    if request_user and request_user.is_authenticated and request_user.is_superuser:
        return SimpleNamespace(user=request_user, user_id=request_user.id, role=UserRole.ADMIN)
    return None


def _require_admin_access(request):
    session_account = _account_from_session(request)
    if not session_account:
        return None, JsonResponse({"detail": "Not authenticated"}, status=401)
    if session_account.role != UserRole.ADMIN and not getattr(session_account.user, "is_superuser", False):
        return None, JsonResponse({"detail": "Access denied"}, status=403)
    return session_account, None


def _ensure_profile_access(request, user_id: int):
    session_account = _account_from_session(request)
    if not session_account:
        return None, JsonResponse({"detail": "Not authenticated"}, status=401)

    if session_account.role != UserRole.ADMIN and session_account.user_id != user_id:
        return None, JsonResponse({"detail": "Access denied"}, status=403)

    return session_account, None


def _update_profile(account: AccountProfile, body: dict):
    mutable_user_fields = []
    if "full_name" in body and body["full_name"].strip():
        account.full_name = body["full_name"].strip()
        first_name, last_name = _split_name(account.full_name)
        account.user.first_name = first_name
        account.user.last_name = last_name
        mutable_user_fields.extend(["first_name", "last_name"])

    if "email" in body and body["email"].strip():
        new_email = _normalize_email(body["email"])
        if User.objects.exclude(id=account.user_id).filter(email=new_email).exists():
            return JsonResponse({"detail": "Email already exists"}, status=409)
        account.user.email = new_email
        account.user.username = new_email
        mutable_user_fields.extend(["email", "username"])

    if mutable_user_fields:
        account.user.save(update_fields=sorted(set(mutable_user_fields)))

    if account.role == UserRole.STUDENT:
        profile = account.student_profile
        for field in ("citizenship", "target_country"):
            if field in body:
                setattr(profile, field, (body.get(field) or "").strip())
        if "current_education" in body:
            current_education = (body.get("current_education") or "").strip()
            if current_education and current_education not in ALLOWED_CURRENT_EDUCATION:
                return JsonResponse({"detail": "Invalid current_education"}, status=400)
            profile.current_education = current_education
        if "target_degrees" in body:
            target_degrees, degree_error = _normalize_target_degrees(body.get("target_degrees"))
            if degree_error:
                return JsonResponse({"detail": degree_error}, status=400)
            profile.target_degrees = target_degrees
        profile.save()
    elif account.role == UserRole.RECRUITER:
        profile = account.recruiter_profile
        for field in ("university_name", "job_title", "department"):
            if field in body:
                setattr(profile, field, (body.get(field) or "").strip())
        if "work_email" in body:
            profile.work_email = _normalize_email(body.get("work_email")) if body.get("work_email") else ""
        profile.save()

    account.save(update_fields=["full_name", "updated_at"])
    return None


@csrf_exempt
def api_profile_by_user(request, user_id: int):
    _, access_error = _ensure_profile_access(request, user_id)
    if access_error:
        return access_error

    account = _get_account_by_user_id(user_id)
    if not account:
        return JsonResponse({"detail": "Profile not found"}, status=404)

    if request.method == "GET":
        return JsonResponse(_serialize_user(account.user, account))

    if request.method == "PATCH":
        body = _json_body(request)
        err = _update_profile(account, body)
        if err:
            return err
        refreshed = _get_account_by_user_id(user_id)
        return JsonResponse(_serialize_user(refreshed.user, refreshed))

    return JsonResponse({"detail": "Method not allowed"}, status=405)


def api_profile_by_email(request, email: str):
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    session_account = _account_from_session(request)
    if not session_account:
        return JsonResponse({"detail": "Not authenticated"}, status=401)

    account = _get_account_by_email(email)
    if not account:
        return JsonResponse({"detail": "Profile not found"}, status=404)
    if session_account.role != UserRole.ADMIN and session_account.user_id != account.user_id:
        return JsonResponse({"detail": "Access denied"}, status=403)
    return JsonResponse(_serialize_user(account.user, account))


@csrf_exempt
def api_profile_photo(request, user_id: int):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    _, access_error = _ensure_profile_access(request, user_id)
    if access_error:
        return access_error

    account = _get_account_by_user_id(user_id)
    if not account:
        user = User.objects.filter(id=user_id).first()
        if not user:
            return JsonResponse({"detail": "Profile not found"}, status=404)
        default_role = UserRole.ADMIN if user.is_superuser else UserRole.STUDENT
        default_name = user.get_full_name().strip() or user.username
        account = _ensure_role_profile(user, default_role, default_name)

    upload = request.FILES.get("file")
    if not upload:
        return JsonResponse({"detail": "File is required"}, status=400)
    if upload.size and upload.size > PHOTO_MAX_BYTES:
        return JsonResponse({"detail": "File too large (max 5MB)"}, status=400)
    if upload.content_type and not upload.content_type.startswith("image/"):
        return JsonResponse({"detail": "Only image files are allowed"}, status=400)

    extension = Path(upload.name or "avatar.jpg").suffix or ".jpg"
    photos_dir = Path(settings.UPLOAD_ROOT) / "profile_photos"
    photos_dir.mkdir(parents=True, exist_ok=True)
    filename = f"user_{user_id}_{uuid4().hex}{extension.lower()}"
    absolute_path = photos_dir / filename
    with absolute_path.open("wb") as handle:
        for chunk in upload.chunks():
            handle.write(chunk)

    account.photo_path = f"profile_photos/{filename}"
    account.save(update_fields=["photo_path", "updated_at"])
    return JsonResponse({"photo_url": f"{settings.MEDIA_URL}{account.photo_path}"})


@csrf_exempt
def api_login(request):
    """Authenticate an existing account.

    Required body fields:
        - ``password`` (always)
        - ``email`` OR ``user_id`` (one of the two)

    Passwords are checked with Django's hashed-password machinery. Legacy
    accounts that pre-date the password rollout (including the bootstrap
    admin and any rows seeded directly in Supabase) have no usable password
    on record; for those rows the first successful login *claims* the
    supplied password and persists it. Subsequent logins must match.
    """
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    _ensure_bootstrap_admin()

    body = _json_body(request)
    password, password_error = _extract_password(body)
    if password_error:
        return password_error

    email = _normalize_email(body.get("email"))
    raw_user_id = body.get("user_id")

    account = None
    if email:
        account = _get_account_by_email(email)
    elif raw_user_id not in (None, ""):
        try:
            account = _get_account_by_user_id(int(raw_user_id))
        except (TypeError, ValueError):
            return JsonResponse({"detail": "Invalid user_id"}, status=400)
    else:
        return JsonResponse({"detail": "Provide email or user_id"}, status=400)

    if not account:
        return JsonResponse({"detail": "User not found"}, status=404)
    if not account.user.is_active:
        return JsonResponse({"detail": "Account is deactivated"}, status=403)

    user = account.user
    password_claimed = False
    if not user.has_usable_password():
        if not getattr(settings, "ALLOW_FIRST_LOGIN_CLAIM", False):
            return JsonResponse(
                {"detail": "This account cannot be signed into. Contact an administrator."},
                status=401,
            )
        # First-time claim: legacy row (no password was ever set). Persist the
        # supplied password now so every future login has to match it.
        user.set_password(password)
        user.save(update_fields=["password"])
        password_claimed = True
    elif not user.check_password(password):
        return JsonResponse({"detail": "Incorrect password"}, status=401)

    _set_session_user(request, user.id)
    return JsonResponse(
        _attach_session_token(
            {
                "logged_in": True,
                "user_id": user.id,
                "password_set": password_claimed,
                "user": _serialize_user(user, account),
            },
            request,
        )
    )


@csrf_exempt
def api_logout(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    _clear_session_user(request)
    return JsonResponse({"logged_out": True})


def api_me(request):
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    _ensure_bootstrap_admin()
    account = _account_from_session(request)
    if not account:
        return JsonResponse({"detail": "Not authenticated"}, status=401)
    if not account.user.is_active:
        _clear_session_user(request)
        return JsonResponse({"detail": "Account is deactivated"}, status=401)
    return JsonResponse(_serialize_user(account.user, account))


def _serialize_user_for_admin(user: User) -> dict:
    account = _get_account_by_user_id(user.id)
    payload = {
        "id": user.id,
        "email": user.email,
        "is_active": user.is_active,
        "role": UserRole.ADMIN if user.is_superuser else (account.role if account else ""),
        "full_name": account.full_name if account else user.get_full_name(),
        "date_joined": user.date_joined.isoformat() if user.date_joined else None,
    }
    return payload


def _serialize_user_detail_for_admin(user: User) -> dict:
    payload = _serialize_user_for_admin(user)
    account = _get_account_by_user_id(user.id)
    payload.update(
        {
            "username": user.username,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "is_staff": user.is_staff,
            "is_superuser": user.is_superuser,
            "profile": _serialize_user(user, account).get("profile", {}) if account else {},
            "student_activity": {"shortlisted": [], "applications": []},
            "recruiter_activity": {"programs": []},
        }
    )

    if account and account.role == UserRole.STUDENT:
        from apps.tracking.models import Application, Program

        shortlisted = (
            Program.objects.filter(shortlist_items__user_id=user.id, is_active=True)
            .order_by("name")
            .values("id", "name", "university", "country")
        )
        applications = (
            Application.objects.filter(user_id=user.id)
            .select_related("program")
            .order_by("-updated_at")
        )
        payload["student_activity"] = {
            "shortlisted": list(shortlisted),
            "applications": [
                {
                    "id": app.id,
                    "status": app.status,
                    "program": {
                        "id": app.program_id,
                        "name": app.program.name,
                        "university": app.program.university,
                    },
                }
                for app in applications
            ],
        }
    elif account and account.role == UserRole.RECRUITER:
        from apps.tracking.models import Program

        recruiter_programs = (
            Program.objects.filter(created_by_id=user.id)
            .order_by("name")
            .values("id", "name", "university", "is_active")
        )
        payload["recruiter_activity"] = {"programs": list(recruiter_programs)}

    return payload


def _ensure_role_profile(user: User, role: str, full_name: str):
    account, _ = AccountProfile.objects.get_or_create(
        user=user,
        defaults={"role": role, "full_name": full_name},
    )
    if account.role != role:
        account.role = role
        account.save(update_fields=["role", "updated_at"])

    if role == UserRole.STUDENT:
        StudentProfile.objects.get_or_create(account=account)
    elif role == UserRole.RECRUITER:
        RecruiterProfile.objects.get_or_create(account=account, defaults={"university_name": "Unknown University"})
    return account


def api_admin_users(request):
    _, error = _require_admin_access(request)
    if error:
        return error

    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    users = User.objects.order_by("id")
    return JsonResponse({"users": [_serialize_user_for_admin(user) for user in users]})


@csrf_exempt
def api_admin_user_detail(request, user_id: int):
    session_account, error = _require_admin_access(request)
    if error:
        return error

    user = User.objects.filter(id=user_id).first()
    if not user:
        return JsonResponse({"detail": "User not found"}, status=404)

    if request.method == "GET":
        return JsonResponse(_serialize_user_detail_for_admin(user))

    if request.method == "DELETE":
        if session_account.user_id == user.id:
            return JsonResponse({"detail": "Admin cannot deactivate or delete own account"}, status=400)
        hard = str(request.GET.get("hard", "")).lower() in {"1", "true", "yes"}
        if not hard:
            user.is_active = False
            user.save(update_fields=["is_active"])
            return JsonResponse({"id": user.id, "is_active": user.is_active}, status=200)
        deleted_id = user.id
        user.delete()
        return JsonResponse({"deleted": True, "id": deleted_id}, status=200)

    if request.method != "PATCH":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    body = _json_body(request)

    if "email" in body and body["email"]:
        email = _normalize_email(body["email"])
        if User.objects.exclude(id=user.id).filter(email=email).exists():
            return JsonResponse({"detail": "Email already exists"}, status=409)
        user.email = email
        user.username = email
    if "is_active" in body:
        if session_account.user_id == user.id and bool(body["is_active"]) is False:
            return JsonResponse({"detail": "Admin cannot deactivate own account"}, status=400)
        user.is_active = bool(body["is_active"])
    if "is_staff" in body:
        user.is_staff = bool(body["is_staff"])
    if "is_superuser" in body:
        user.is_superuser = bool(body["is_superuser"])
        if user.is_superuser:
            user.is_staff = True
    user.save()

    role = body.get("role")
    full_name = (body.get("full_name") or "").strip()
    if not full_name:
        full_name = user.get_full_name().strip() or user.username

    if user.is_superuser:
        role = UserRole.ADMIN
    elif role not in (UserRole.STUDENT, UserRole.RECRUITER, UserRole.ADMIN):
        account = _get_account_by_user_id(user.id)
        role = account.role if account else UserRole.STUDENT

    account = _ensure_role_profile(user, role, full_name)
    if account.full_name != full_name:
        account.full_name = full_name
        account.save(update_fields=["full_name", "updated_at"])

    if role == UserRole.RECRUITER and isinstance(body.get("profile"), dict):
        recruiter = getattr(account, "recruiter_profile", None)
        if recruiter:
            recruiter.university_name = (body["profile"].get("university_name") or recruiter.university_name or "Unknown University").strip()
            recruiter.job_title = (body["profile"].get("job_title") or recruiter.job_title or "").strip()
            recruiter.department = (body["profile"].get("department") or recruiter.department or "").strip()
            recruiter.work_email = _normalize_email(body["profile"].get("work_email")) if body["profile"].get("work_email") else recruiter.work_email
            recruiter.save()

    if role == UserRole.STUDENT and isinstance(body.get("profile"), dict):
        student = getattr(account, "student_profile", None)
        if student:
            if "citizenship" in body["profile"]:
                student.citizenship = (body["profile"].get("citizenship") or "").strip()
            if "current_education" in body["profile"]:
                student.current_education = (body["profile"].get("current_education") or "").strip()
            if "target_country" in body["profile"]:
                student.target_country = (body["profile"].get("target_country") or "").strip()
            if "target_degrees" in body["profile"] and isinstance(body["profile"]["target_degrees"], list):
                student.target_degrees = body["profile"]["target_degrees"]
            student.save()

    return JsonResponse(_serialize_user_detail_for_admin(user))
