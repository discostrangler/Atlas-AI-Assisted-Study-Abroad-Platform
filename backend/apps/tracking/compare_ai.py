from __future__ import annotations

import json
import os

from pydantic import BaseModel, Field


class CompareAssistantConfigError(RuntimeError):
    pass


class CompareAssistantGenerationError(RuntimeError):
    pass


class ProgramCalloutModel(BaseModel):
    program_id: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=4, max_length=160)
    takeaway: str = Field(min_length=20, max_length=280)


class CompareAssistantResponseModel(BaseModel):
    reply: str = Field(min_length=20, max_length=1200)
    follow_up_suggestions: list[str] = Field(min_length=2, max_length=4)
    program_callouts: list[ProgramCalloutModel] = Field(default_factory=list, max_length=4)


def _compare_model() -> str:
    return os.getenv("GEMINI_MODEL", "gemini-2.5-flash")


def _compare_ready() -> bool:
    return bool(os.getenv("GEMINI_API_KEY"))


def _trim_text(value: object, max_length: int, fallback: str) -> str:
    text = str(value).strip() if value is not None else fallback
    if not text:
        text = fallback
    return text[:max_length]


def generate_compare_chat_reply(
    *,
    user_profile: dict | None,
    programs: list[dict] | None,
    question: str | None = None,
    history: list[dict] | None = None,
) -> dict:
    candidate_programs = [program for program in (programs or []) if isinstance(program, dict)]
    if len(candidate_programs) < 2:
      raise ValueError("At least two compared programs are required")

    normalized_question = str(question or "").strip()
    if not normalized_question:
        normalized_question = "Compare these shortlisted programs and explain the tradeoffs."

    if not _compare_ready():
        raise CompareAssistantConfigError("GEMINI_API_KEY is not set. Configure it before requesting compare assistant replies.")

    try:
        from google import genai
    except ImportError as error:
        raise CompareAssistantConfigError("The google-genai package is not installed. Run pip install -r requirements.txt.") from error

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
        "goal": "Act like a comparison assistant for shortlisted graduate programs and answer questions conversationally.",
        "user_profile": user_profile or {},
        "compared_programs": candidate_programs[:4],
        "conversation_history": validated_history,
        "user_question": normalized_question,
        "instructions": [
            "Use only the supplied user profile, compared programs, and chat history.",
            "Answer like a chat assistant helping a student choose between shortlisted programs.",
            "Discuss tradeoffs such as tuition, living cost, deadlines, duration, internships, scholarships, eligibility, and subject fit when relevant.",
            "Do not invent admissions facts, scholarships, rankings, or user preferences that are not present.",
            "Call out meaningful differences across the compared programs instead of restating each row mechanically.",
            "Return JSON only.",
        ],
    }

    try:
        response = client.models.generate_content(
            model=_compare_model(),
            contents=json.dumps(request_payload, indent=2),
            config={
                "temperature": 0.35,
                "response_mime_type": "application/json",
                "response_json_schema": CompareAssistantResponseModel.model_json_schema(),
            },
        )
    except Exception as error:
        raise CompareAssistantGenerationError(f"Gemini compare assistant request failed: {error}") from error

    response_text = getattr(response, "text", None)
    if not response_text:
        raise CompareAssistantGenerationError("Gemini did not return structured compare assistant content.")

    try:
        raw_payload = json.loads(response_text)
    except Exception as error:
        raise CompareAssistantGenerationError(f"Gemini returned invalid JSON output: {error}") from error

    normalized_callouts = []
    for item in raw_payload.get("program_callouts", []):
        program_id = str(item.get("program_id") or "").strip()
        if program_id not in program_index:
            continue
        normalized_callouts.append(
            {
                "program_id": program_id,
                "title": _trim_text(item.get("title"), 160, program_index[program_id]["title"]),
                "takeaway": _trim_text(item.get("takeaway"), 280, "This option has a distinct tradeoff within the current compare set."),
            }
        )

    normalized_payload = {
        "reply": _trim_text(
            raw_payload.get("reply"),
            1200,
            "These shortlisted programs differ across cost, timing, and opportunity tradeoffs.",
        ),
        "follow_up_suggestions": [
            _trim_text(item, 120, "Which program has the strongest tradeoff profile?")
            for item in raw_payload.get("follow_up_suggestions", [])[:4]
        ],
        "program_callouts": normalized_callouts[:4],
    }

    if len(normalized_payload["follow_up_suggestions"]) < 2:
        normalized_payload["follow_up_suggestions"].extend(
            [
                "Which option looks safest financially?",
                "Which option gives me the strongest internship upside?",
            ][: 2 - len(normalized_payload["follow_up_suggestions"])]
        )

    try:
        parsed = CompareAssistantResponseModel.model_validate(normalized_payload)
    except Exception as error:
        raise CompareAssistantGenerationError(f"Gemini returned compare assistant data in an invalid shape: {error}") from error

    return parsed.model_dump()
