from __future__ import annotations

import json
import os

from pydantic import BaseModel, Field


class DiscoverySummaryConfigError(RuntimeError):
    pass


class DiscoverySummaryGenerationError(RuntimeError):
    pass


class MessageModel(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    text: str = Field(min_length=1, max_length=1200)


class ProgramReasonModel(BaseModel):
    program_id: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=4, max_length=160)
    reason: str = Field(min_length=20, max_length=280)


class DiscoveryChatResponseModel(BaseModel):
    reply: str = Field(min_length=20, max_length=1200)
    follow_up_suggestions: list[str] = Field(min_length=2, max_length=4)
    program_reasons: list[ProgramReasonModel] = Field(default_factory=list, max_length=3)


def _discovery_model() -> str:
    return os.getenv("GEMINI_MODEL", "gemini-2.5-flash")


def _discovery_ready() -> bool:
    return bool(os.getenv("GEMINI_API_KEY"))


def _trim_text(value: object, max_length: int, fallback: str) -> str:
    text = str(value).strip() if value is not None else fallback
    if not text:
        text = fallback
    return text[:max_length]


def generate_discovery_chat_reply(
    *,
    user_profile: dict | None,
    filters: dict | None,
    programs: list[dict] | None,
    question: str | None = None,
    history: list[dict] | None = None,
) -> dict:
    candidate_programs = [program for program in (programs or []) if isinstance(program, dict)]
    if not candidate_programs:
        raise ValueError("At least one recommended program is required")

    normalized_question = str(question or "").strip()
    if not normalized_question:
        normalized_question = "Why were these current AI picks recommended for me?"

    if not _discovery_ready():
        raise DiscoverySummaryConfigError("GEMINI_API_KEY is not set. Configure it before requesting AI discovery summaries.")

    try:
        from google import genai
    except ImportError as error:
        raise DiscoverySummaryConfigError("The google-genai package is not installed. Run pip install -r requirements.txt.") from error

    validated_history = []
    for item in (history or [])[-8:]:
        if not isinstance(item, dict):
            continue
        role = str(item.get("role") or "").strip()
        text = str(item.get("text") or "").strip()
        if role not in {"user", "assistant"} or not text:
            continue
        validated_history.append({"role": role, "text": text[:1200]})

    client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
    program_index = {
        str(program.get("id") or "").strip(): {
            "title": f"{program.get('program', 'Program')} at {program.get('university', 'Unknown university')}".strip(),
        }
        for program in candidate_programs
        if str(program.get("id") or "").strip()
    }

    request_payload = {
        "goal": "Act like a discovery assistant for graduate program recommendations and answer questions conversationally.",
        "user_profile": user_profile or {},
        "filters": filters or {},
        "recommended_programs": candidate_programs[:3],
        "conversation_history": validated_history,
        "user_question": normalized_question,
        "instructions": [
            "Use only the supplied profile, filters, recommended programs, and chat history.",
            "Answer like a helpful chat assistant, not a report.",
            "Be specific about tradeoffs such as tuition, internships, deadlines, eligibility, location, and fit score when relevant.",
            "Do not invent rankings, admissions rules, scholarships, or profile facts that are not present.",
            "If the user asks for a comparison, contrast only the supplied recommended programs.",
            "Return JSON only.",
        ],
    }

    try:
        response = client.models.generate_content(
            model=_discovery_model(),
            contents=json.dumps(request_payload, indent=2),
            config={
                "temperature": 0.35,
                "response_mime_type": "application/json",
                "response_json_schema": DiscoveryChatResponseModel.model_json_schema(),
            },
        )
    except Exception as error:
        raise DiscoverySummaryGenerationError(f"Gemini discovery summary request failed: {error}") from error

    response_text = getattr(response, "text", None)
    if not response_text:
        raise DiscoverySummaryGenerationError("Gemini did not return structured discovery chat content.")

    try:
        raw_payload = json.loads(response_text)
    except Exception as error:
        raise DiscoverySummaryGenerationError(f"Gemini returned invalid JSON output: {error}") from error

    normalized_program_reasons = []
    for item in raw_payload.get("program_reasons", []):
        program_id = str(item.get("program_id") or "").strip()
        if program_id not in program_index:
            continue
        normalized_program_reasons.append(
            {
                "program_id": program_id,
                "title": _trim_text(item.get("title"), 160, program_index[program_id]["title"]),
                "reason": _trim_text(item.get("reason"), 280, "This program aligns with the current filters and visible fit signals."),
            }
        )

    normalized_payload = {
        "reply": _trim_text(
            raw_payload.get("reply"),
            1200,
            "These picks rose because they fit the current constraints better than the rest of the visible results.",
        ),
        "follow_up_suggestions": [
            _trim_text(item, 120, "What tradeoff should I watch here?")
            for item in raw_payload.get("follow_up_suggestions", [])[:4]
        ],
        "program_reasons": normalized_program_reasons[:3],
    }

    if len(normalized_payload["follow_up_suggestions"]) < 2:
        normalized_payload["follow_up_suggestions"].extend(
            [
                "Which of these is safest for my budget?",
                "Which pick has the best internship upside?",
            ][: 2 - len(normalized_payload["follow_up_suggestions"])]
        )

    try:
        parsed = DiscoveryChatResponseModel.model_validate(normalized_payload)
    except Exception as error:
        raise DiscoverySummaryGenerationError(f"Gemini returned discovery chat data in an invalid shape: {error}") from error

    return parsed.model_dump()
