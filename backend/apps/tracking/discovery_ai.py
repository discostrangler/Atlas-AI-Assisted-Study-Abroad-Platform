from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from .ai_common import (
    TrackingAssistantConfigError,
    TrackingAssistantGenerationError,
    build_student_profile_snapshot,
    call_gemini_json_response,
)


class DiscoveryHistoryMessageModel(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=1200)


class DiscoveryFiltersModel(BaseModel):
    query: str = Field(default="", max_length=120)
    country: str = Field(default="All", max_length=80)
    subject: str = Field(default="All", max_length=120)
    intake: str = Field(default="All", max_length=80)
    tuitionMax: int = Field(default=40000, ge=0, le=250000)
    eligibleOnly: bool = False
    scholarshipOnly: bool = False
    internshipOnly: bool = False
    sortBy: str = Field(default="match", max_length=32)


class DiscoveryProgramModel(BaseModel):
    id: int
    university: str = Field(default="", max_length=255)
    program: str = Field(default="", max_length=255)
    country: str = Field(default="", max_length=120)
    city: str = Field(default="", max_length=120)
    degreeLevel: str = Field(default="", max_length=80)
    subject: str = Field(default="", max_length=120)
    tuition: int = Field(default=0, ge=0, le=500000)
    livingCost: int = Field(default=0, ge=0, le=500000)
    duration: str = Field(default="", max_length=80)
    intake: str = Field(default="", max_length=80)
    deadline: str = Field(default="", max_length=80)
    rankingBand: str = Field(default="", max_length=80)
    scholarship: bool = False
    internship: bool = False
    minGpa: float = Field(default=0, ge=0, le=10)
    englishRequirement: str = Field(default="", max_length=120)
    eligible: bool = False
    matchScore: int = Field(default=0, ge=0, le=100)
    fitReasons: list[str] = Field(default_factory=list, max_length=5)
    cautions: list[str] = Field(default_factory=list, max_length=5)


class DiscoveryProgramReasonModel(BaseModel):
    program_id: int
    reason: str = Field(min_length=12, max_length=220)


class DiscoveryRankedProgramModel(BaseModel):
    program_id: int
    match_score: int = Field(ge=1, le=100)
    reason: str = Field(min_length=12, max_length=220)
    cautions: list[str] = Field(default_factory=list, max_length=3)


class DiscoveryRankingResponseModel(BaseModel):
    ranked_programs: list[DiscoveryRankedProgramModel] = Field(min_length=1, max_length=3)
    summary: str = Field(min_length=20, max_length=320)


class DiscoveryAssistantResponseModel(BaseModel):
    reply: str = Field(min_length=20, max_length=1400)
    follow_up_suggestions: list[str] = Field(default_factory=list, max_length=4)
    program_reasons: list[DiscoveryProgramReasonModel] = Field(default_factory=list, max_length=4)


def _normalize_history(history: list[dict] | None) -> list[dict]:
    sanitized: list[dict] = []
    for item in history or []:
        try:
            message = DiscoveryHistoryMessageModel.model_validate(item)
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


def _normalize_filters(filters: dict | None) -> dict:
    model = DiscoveryFiltersModel.model_validate(filters or {})
    return model.model_dump()


def _default_follow_ups(programs: list[dict]) -> list[str]:
    if len(programs) >= 3:
        return [
            "Which of these is the safest budget choice?",
            "Which pick has the best internship upside?",
            "What tradeoff should I watch before shortlisting?",
        ]
    return [
        "What makes this program the strongest fit?",
        "Is this option safe for my budget?",
        "What should I verify before shortlisting it?",
    ]


def rank_discovery_programs(*, user, user_profile: dict | None, filters: dict | None, programs: list[dict] | None) -> dict:
    normalized_programs = _normalize_programs(programs)
    if not normalized_programs:
        raise ValueError("At least one candidate program is required")

    normalized_filters = _normalize_filters(filters)
    server_profile = build_student_profile_snapshot(user)

    payload = {
        "goal": "Rank the strongest Discovery AI picks for the current student and explain why they surfaced.",
        "system_instructions": [
            "You are Atlas Discovery Ranking AI.",
            "Use only the supplied student profile, active filters, and candidate programs.",
            "Select up to 3 strongest programs from the supplied candidate list.",
            "Prefer programs that align with the stated filters, budget ceiling, target country, target degree, eligibility, scholarships, internships, and realistic overall fit.",
            "Do not invent facts or use outside knowledge.",
            "Return concise, product-ready reasons, not essays.",
        ],
        "response_contract": {
            "ranked_programs": "Up to 3 programs ordered best-to-worst, each with program_id, 1-100 match_score, 1 short reason, and optional cautions.",
            "summary": "Short overall summary of what the picks have in common.",
        },
        "ranking_context": {
            "student_profile": server_profile,
            "frontend_user_profile": user_profile or {},
            "active_filters": normalized_filters,
            "candidate_programs": normalized_programs[:12],
        },
    }

    try:
        response = call_gemini_json_response(
            payload=payload,
            response_model=DiscoveryRankingResponseModel,
            error_context="Gemini discovery ranking",
        )
    except (TrackingAssistantConfigError, TrackingAssistantGenerationError) as ai_err:
        # Gemini is throttled / not configured. Fall back to a deterministic
        # ranker so the Discovery UI still shows AI Picks instead of failing.
        return _deterministic_rank_fallback(normalized_programs, normalized_filters, reason=str(ai_err))

    valid_program_ids = {program["id"] for program in normalized_programs}
    ranked_programs = []
    seen_ids = set()
    for item in response.ranked_programs:
        if item.program_id not in valid_program_ids or item.program_id in seen_ids:
            continue
        seen_ids.add(item.program_id)
        ranked_programs.append(
            {
                "program_id": item.program_id,
                "match_score": int(item.match_score),
                "reason": item.reason.strip(),
                "cautions": [caution.strip()[:140] for caution in item.cautions if caution.strip()][:3],
            }
        )

    if not ranked_programs:
        return _deterministic_rank_fallback(normalized_programs, normalized_filters)

    return {
        "summary": response.summary.strip(),
        "ranked_programs": ranked_programs[:3],
    }


def _deterministic_rank_fallback(programs: list[dict], filters: dict, reason: str = "") -> dict:
    """Score candidate programs without calling Gemini. Used when the upstream
    is throttled so the demo never shows an empty AI Picks row."""
    sorted_programs = sorted(programs, key=lambda p: _score_program_for_fallback(p, filters), reverse=True)
    top = sorted_programs[:3]
    ranked = []
    for index, program in enumerate(top):
        score = max(62, min(96, 90 - index * 7))
        ranked.append(
            {
                "program_id": program["id"],
                "match_score": score,
                "reason": _fallback_reason_for(program, filters),
                "cautions": [],
            }
        )
    return {
        "summary": "Showing top filtered matches based on your filters.",
        "ranked_programs": ranked,
    }


def _score_program_for_fallback(program: dict, filters: dict) -> float:
    score = 0.0
    score += float(program.get("match_score", 0) or 0)
    if program.get("eligible"):
        score += 8
    if program.get("scholarship"):
        score += 3
    if program.get("internship"):
        score += 3
    tuition = float(program.get("tuition", 0) or 0)
    budget = float(filters.get("tuitionMax", 0) or 0)
    if budget > 0 and tuition <= budget:
        score += 5
    return score


def _fallback_reason_for(program: dict, filters: dict) -> str:
    bits = []
    if program.get("scholarship"):
        bits.append("offers scholarship")
    if program.get("internship"):
        bits.append("includes internship")
    if program.get("eligible"):
        bits.append("you're eligible now")
    base = f"{program['program']} at {program['university']}"
    if bits:
        return f"{base} — {', '.join(bits)}."
    return f"{base} matches your current filters."


def ask_discovery_summary(*, user, user_profile: dict | None, filters: dict | None, programs: list[dict] | None, question: str, history: list[dict] | None) -> dict:
    question_text = (question or "").strip()
    if not question_text:
        raise ValueError("Question is required")

    normalized_programs = _normalize_programs(programs)
    if not normalized_programs:
        raise ValueError("At least one recommended program is required")

    normalized_filters = _normalize_filters(filters)
    normalized_history = _normalize_history(history)
    server_profile = build_student_profile_snapshot(user)

    payload = {
        "goal": "Answer conversational questions about the current Discovery AI picks and explain why they surfaced.",
        "system_instructions": [
            "You are Atlas Discovery Assistant.",
            "Use only the supplied student profile, active filters, recommended programs, and recent chat history.",
            "Stay grounded in the given data and say when the data is insufficient.",
            "Explain tradeoffs clearly instead of repeating raw fields mechanically.",
            "Avoid inventing rankings, visa facts, job outcomes, or scholarship details that are not present.",
            "Be conversational, specific, and product-like.",
        ],
        "response_contract": {
            "reply": "Conversational answer that directly addresses the question.",
            "follow_up_suggestions": "2 to 4 short next questions the user could ask.",
            "program_reasons": "Optional list of program_id + focused reason explaining why each highlighted pick surfaced.",
        },
        "assistant_context": {
            "student_profile": server_profile,
            "frontend_user_profile": user_profile or {},
            "active_filters": normalized_filters,
            "recommended_programs": normalized_programs,
            "recent_history": normalized_history,
            "question": question_text,
        },
    }

    try:
        response = call_gemini_json_response(
            payload=payload,
            response_model=DiscoveryAssistantResponseModel,
            error_context="Gemini discovery assistant",
        )
    except (TrackingAssistantConfigError, TrackingAssistantGenerationError):
        return _discovery_assistant_fallback(question_text, normalized_programs)

    valid_program_ids = {program["id"] for program in normalized_programs}
    program_reasons = []
    for item in response.program_reasons:
        if item.program_id not in valid_program_ids:
            continue
        program_reasons.append(
            {
                "program_id": item.program_id,
                "reason": item.reason.strip(),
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
        "program_reasons": program_reasons[: len(normalized_programs)],
    }


def _discovery_assistant_fallback(question: str, programs: list[dict]) -> dict:
    """Used when Gemini is unavailable — answers from program fields directly."""
    top = programs[: min(3, len(programs))]
    parts = []
    for program in top:
        name = program.get("program") or "this program"
        university = program.get("university") or ""
        traits = []
        if program.get("scholarship"):
            traits.append("scholarship-eligible")
        if program.get("internship"):
            traits.append("includes internship")
        if program.get("eligible"):
            traits.append("you qualify now")
        if traits:
            parts.append(f"{name} ({university}) — {', '.join(traits)}.")
        else:
            parts.append(f"{name} ({university}) — fits your active filters.")
    body = (
        "Here's a quick read on the current picks based on your filters and program data:\n\n"
        + "\n".join(f"• {line}" for line in parts)
    )
    if question:
        body += f"\n\n(Question: '{question}'. The AI assistant is temporarily busy, so this is a deterministic summary.)"
    return {
        "reply": body,
        "follow_up_suggestions": _default_follow_ups(programs),
        "program_reasons": [],
    }
