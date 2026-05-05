from __future__ import annotations

import json
import os

from pydantic import BaseModel

from apps.accounts.models import AccountProfile


class TrackingAssistantConfigError(RuntimeError):
    pass


class TrackingAssistantGenerationError(RuntimeError):
    pass


_UPSTREAM_BUSY_MARKERS = (
    "UNAVAILABLE",
    "RESOURCE_EXHAUSTED",
    "high demand",
    "overloaded",
    "rate limit",
    " 429",
    " 503",
)


def friendly_ai_generation_error(error: Exception) -> tuple[str, int]:
    text = str(error)
    if any(marker in text for marker in _UPSTREAM_BUSY_MARKERS):
        return (
            "The AI assistant is temporarily busy. Please try again in a moment.",
            503,
        )
    return (text, 502)


def gemini_model_name() -> str:
    return os.getenv("GEMINI_MODEL", "gemini-2.5-flash")


def gemini_ready() -> bool:
    return bool(os.getenv("GEMINI_API_KEY"))


def build_student_profile_snapshot(user) -> dict:
    account = (
        AccountProfile.objects.select_related("student_profile")
        .filter(user=user)
        .first()
    )

    if not account:
        return {
            "id": user.id,
            "full_name": user.get_full_name().strip() or user.email or f"User {user.id}",
            "email": user.email,
            "citizenship": "",
            "current_education": "",
            "target_country": "",
            "target_degrees": [],
        }

    student_profile = getattr(account, "student_profile", None)
    return {
        "id": user.id,
        "full_name": account.full_name or user.get_full_name().strip() or user.email or f"User {user.id}",
        "email": user.email,
        "citizenship": getattr(student_profile, "citizenship", ""),
        "current_education": getattr(student_profile, "current_education", ""),
        "target_country": getattr(student_profile, "target_country", ""),
        "target_degrees": list(getattr(student_profile, "target_degrees", []) or []),
    }


def call_gemini_json_response(
    *,
    payload: dict,
    response_model: type[BaseModel],
    error_context: str,
) -> BaseModel:
    if not gemini_ready():
        raise TrackingAssistantConfigError("GEMINI_API_KEY is not set. Configure it before using AI summaries.")

    try:
        from google import genai
    except ImportError as error:
        raise TrackingAssistantConfigError(
            "The google-genai package is not installed. Run pip install -r requirements.txt."
        ) from error

    client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    try:
        response = client.models.generate_content(
            model=gemini_model_name(),
            contents=json.dumps(payload, indent=2),
            config={
                "temperature": 0.25,
                "response_mime_type": "application/json",
                "response_json_schema": response_model.model_json_schema(),
            },
        )
    except Exception as error:
        raise TrackingAssistantGenerationError(f"{error_context} request failed: {error}") from error

    response_text = getattr(response, "text", None)
    if not response_text:
        raise TrackingAssistantGenerationError(f"{error_context} did not return content.")

    try:
        raw_payload = json.loads(response_text)
        return response_model.model_validate(raw_payload)
    except Exception as error:
        raise TrackingAssistantGenerationError(f"{error_context} returned invalid structured output: {error}") from error
