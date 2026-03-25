from __future__ import annotations

from django.http import JsonResponse

from .models import AccountProfile

SESSION_USER_KEY = "profile_user_id"


def get_session_account(request) -> AccountProfile | None:
    user_id = request.session.get(SESSION_USER_KEY)
    if not user_id:
        return None

    try:
        user_id = int(user_id)
    except (TypeError, ValueError):
        return None

    return (
        AccountProfile.objects.select_related(
            "user",
            "student_profile",
            "recruiter_profile",
        )
        .filter(user_id=user_id)
        .first()
    )


def require_authenticated_account(request):
    account = get_session_account(request)
    if not account:
        return None, JsonResponse({"detail": "Not authenticated"}, status=401)
    return account, None


def require_role(request, *roles: str):
    account, error = require_authenticated_account(request)
    if error:
        return None, error

    if account.role not in roles:
        return None, JsonResponse(
            {
                "detail": f"Access denied for role '{account.role}'",
                "allowed_roles": list(roles),
            },
            status=403,
        )

    return account, None
