from __future__ import annotations

import json
from pathlib import Path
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


def _json_body(request) -> dict:
    if not request.body:
        return {}
    return json.loads(request.body.decode("utf-8"))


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
    return JsonResponse(_serialize_user(user, account), status=201)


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
    return JsonResponse(_serialize_user(user, account), status=201)


@csrf_exempt
def api_admin_onboarding(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    body = _json_body(request)
    role_error = _validate_role(UserRole.ADMIN, body.get("role"))
    if role_error:
        return role_error

    payload_error = _validate_admin_payload(body)
    if payload_error:
        return payload_error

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
            account = AccountProfile.objects.create(
                user=user,
                role=UserRole.ADMIN,
                full_name=body["full_name"].strip(),
            )
    except IntegrityError:
        return JsonResponse({"detail": "Unable to create user"}, status=400)

    _set_session_user(request, user.id)
    account = AccountProfile.objects.select_related("user").get(user=user)
    return JsonResponse(_serialize_user(user, account), status=201)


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


def _account_from_session(request) -> AccountProfile | None:
    return get_session_account(request)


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
        return JsonResponse({"detail": "Profile not found"}, status=404)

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
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    body = _json_body(request)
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

    _set_session_user(request, account.user_id)
    return JsonResponse({"logged_in": True, "user_id": account.user_id})


@csrf_exempt
def api_logout(request):
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    _clear_session_user(request)
    return JsonResponse({"logged_out": True})


def api_me(request):
    if request.method != "GET":
        return JsonResponse({"detail": "Method not allowed"}, status=405)
    account = _account_from_session(request)
    if not account:
        return JsonResponse({"detail": "Not authenticated"}, status=401)
    return JsonResponse(_serialize_user(account.user, account))
