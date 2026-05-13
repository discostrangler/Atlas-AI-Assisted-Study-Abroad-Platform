from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from .ai_common import (
    TrackingAssistantConfigError,
    TrackingAssistantGenerationError,
    build_student_profile_snapshot,
    call_gemini_json_response,
)
from .discovery_ai import DiscoveryProgramModel


class CompareHistoryMessageModel(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=1200)


class CompareProgramCalloutModel(BaseModel):
    program_id: int
    label: str = Field(min_length=3, max_length=48)
    callout: str = Field(min_length=12, max_length=220)


class CompareAssistantResponseModel(BaseModel):
    reply: str = Field(min_length=20, max_length=1400)
    follow_up_suggestions: list[str] = Field(default_factory=list, max_length=4)
    program_callouts: list[CompareProgramCalloutModel] = Field(default_factory=list, max_length=6)


def _normalize_history(history: list[dict] | None) -> list[dict]:
    sanitized: list[dict] = []
    for item in history or []:
        try:
            message = CompareHistoryMessageModel.model_validate(item)
        except Exception:
            continue
        sanitized.append(message.model_dump())
    return sanitized[-8:]


def _normalize_programs(programs: list[dict] | None) -> list[dict]:
    sanitized: list[dict] = []
    for item in programs or []:
        try:
            program = DiscoveryProgramModel.model_validate(item)
        except Exception:
            continue
        sanitized.append(program.model_dump())
    return sanitized[:4]


def _default_follow_ups(programs: list[dict]) -> list[str]:
    if len(programs) > 1:
        return [
            "Which option is safest for my budget?",
            "Which program has the best internship upside?",
            "What is the biggest tradeoff between these choices?",
        ]
    return [
        "What is this program's biggest strength?",
        "What is the main risk for this option?",
        "Would you shortlist this based on my profile?",
    ]


def ask_compare_assistant(*, user, user_profile: dict | None, programs: list[dict] | None, question: str, history: list[dict] | None) -> dict:
    question_text = (question or "").strip()
    if not question_text:
        raise ValueError("Question is required")

    normalized_programs = _normalize_programs(programs)
    if not normalized_programs:
        raise ValueError("At least one compared program is required")

    normalized_history = _normalize_history(history)
    server_profile = build_student_profile_snapshot(user)

    payload = {
        "goal": "Answer conversational questions about the currently compared programs and explain tradeoffs clearly.",
        "system_instructions": [
            "You are Atlas Compare Assistant.",
            "Use only the supplied student profile, selected programs, and recent compare chat history.",
            "Focus on tradeoffs such as tuition, living cost, deadlines, duration, internship availability, scholarships, eligibility, and overall fit.",
            "Do not mechanically restate every row of the table.",
            "Do not invent facts, rankings, job outcomes, or financial aid details that are not provided.",
            "If the user asks for the strongest overall option, make the recommendation conditional on the supplied data.",
        ],
        "response_contract": {
            "reply": "Conversational answer comparing the supplied programs.",
            "follow_up_suggestions": "2 to 4 short next questions the user could ask.",
            "program_callouts": "Optional list of program_id + short label + specific callout for notable tradeoffs.",
        },
        "assistant_context": {
            "student_profile": server_profile,
            "frontend_user_profile": user_profile or {},
            "compared_programs": normalized_programs,
            "recent_history": normalized_history,
            "question": question_text,
        },
    }

    try:
        response = call_gemini_json_response(
            payload=payload,
            response_model=CompareAssistantResponseModel,
            error_context="Gemini compare assistant",
        )
    except (TrackingAssistantConfigError, TrackingAssistantGenerationError):
        return _compare_assistant_fallback(question_text, normalized_programs)

    valid_program_ids = {program["id"] for program in normalized_programs}
    program_callouts = []
    for item in response.program_callouts:
        if item.program_id not in valid_program_ids:
            continue
        program_callouts.append(
            {
                "program_id": item.program_id,
                "label": item.label.strip()[:48],
                "callout": item.callout.strip(),
            }
        )

    follow_ups = []
    seen_follow_ups = set()
    for suggestion in response.follow_up_suggestions:
        cleaned = suggestion.strip()
        if not cleaned:
            continue
        normalized = cleaned.lower()
        if normalized in seen_follow_ups:
            continue
        seen_follow_ups.add(normalized)
        follow_ups.append(cleaned[:120])

    if not follow_ups:
        follow_ups = _default_follow_ups(normalized_programs)

    return {
        "reply": response.reply.strip(),
        "follow_up_suggestions": follow_ups[:4],
        "program_callouts": program_callouts[: len(normalized_programs) + 1],
    }


def _compare_assistant_fallback(question: str, programs: list[dict]) -> dict:
    """Fallback comparison when Gemini is unavailable. Builds a tradeoff
    summary directly from program fields so the UI never goes empty."""
    if len(programs) < 2:
        return {
            "reply": "Add at least two programs to compare to get a tradeoff summary.",
            "follow_up_suggestions": _default_follow_ups(programs),
            "program_callouts": [],
        }
    cheapest = min(programs, key=lambda p: float(p.get("tuition", 0) or 0))
    most_expensive = max(programs, key=lambda p: float(p.get("tuition", 0) or 0))
    with_scholarship = [p for p in programs if p.get("scholarship")]
    with_internship = [p for p in programs if p.get("internship")]

    lines = []
    if cheapest is not most_expensive:
        lines.append(
            f"• Lowest tuition: {cheapest.get('program')} at {cheapest.get('university')} "
            f"(${int(cheapest.get('tuition', 0) or 0):,})."
        )
        lines.append(
            f"• Highest tuition: {most_expensive.get('program')} at {most_expensive.get('university')} "
            f"(${int(most_expensive.get('tuition', 0) or 0):,})."
        )
    if with_scholarship:
        names = ", ".join(p.get("program") for p in with_scholarship)
        lines.append(f"• Scholarship eligible: {names}.")
    if with_internship:
        names = ", ".join(p.get("program") for p in with_internship)
        lines.append(f"• Includes internship: {names}.")
    if not lines:
        lines.append("No standout tradeoffs on the provided fields — they look similar on cost and benefits.")

    body = "Quick comparison based on program data:\n\n" + "\n".join(lines)
    if question:
        body += f"\n\n(Question: '{question}'. The AI assistant is temporarily busy, so this is a deterministic comparison.)"
    return {
        "reply": body,
        "follow_up_suggestions": _default_follow_ups(programs),
        "program_callouts": [],
    }
