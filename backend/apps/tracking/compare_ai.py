from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from .ai_common import build_student_profile_snapshot, call_gemini_json_response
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

    response = call_gemini_json_response(
        payload=payload,
        response_model=CompareAssistantResponseModel,
        error_context="Gemini compare assistant",
    )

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
