from __future__ import annotations

import json
import os
from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from pydantic import BaseModel, Field

from apps.accounts.models import AccountProfile
from apps.tracking.models import MilestoneStatus
from apps.tracking.services import list_applications, milestone_due_date_for_order
from .data import STUDENT_PROFILE

PACE_PROFILES = {
    "accelerated": {
        "label": "Accelerated",
        "description": "Front-loads external dependencies and writing tasks to create more buffer.",
        "buffer_days": 8,
        "final_review_days": 7,
        "max_parallel_items": 4,
    },
    "balanced": {
        "label": "Balanced",
        "description": "Spreads major tasks across the timeline while protecting a final review window.",
        "buffer_days": 5,
        "final_review_days": 5,
        "max_parallel_items": 3,
    },
    "steady": {
        "label": "Steady",
        "description": "Keeps the workload lighter week to week, with fewer parallel tasks.",
        "buffer_days": 2,
        "final_review_days": 3,
        "max_parallel_items": 2,
    },
}

CATEGORY_LEAD_DAYS = {
    "Recommendation": 21,
    "Writing": 16,
    "Testing": 10,
    "Academic": 12,
    "Application": 7,
}

CATEGORY_PRIORITY = {
    "Recommendation": 5,
    "Academic": 4,
    "Testing": 4,
    "Writing": 3,
    "Application": 2,
    "Planning": 1,
    "Submission": 1,
}

PLANNING_CATEGORIES = tuple(sorted({*CATEGORY_LEAD_DAYS.keys(), "Planning", "Submission"}))
PLAN_CACHE: dict[tuple[int, str, str], dict] = {}
SAVED_PLAN_CACHE: dict[tuple[int, str, str], dict] = {}


class PlanningConfigError(RuntimeError):
    pass


class PlanningGenerationError(RuntimeError):
    pass


class AIPlanItemModel(BaseModel):
    title: str = Field(min_length=6, max_length=120)
    category: Literal["Planning", "Recommendation", "Writing", "Testing", "Academic", "Application", "Submission"]
    planned_date: str = Field(description="Planned start or completion date in ISO format YYYY-MM-DD")
    related_requirement_ids: list[str] = Field(default_factory=list)
    dependency_ids: list[str] = Field(default_factory=list)
    note: str = Field(min_length=20, max_length=500)
    rationale: str = Field(min_length=12, max_length=280)


class AIPlanResponseModel(BaseModel):
    summary: str = Field(min_length=20, max_length=240)
    reasoning: list[str] = Field(min_length=2, max_length=6)
    risk_assessment: list[str] = Field(default_factory=list, max_length=5)
    plan_items: list[AIPlanItemModel] = Field(min_length=4, max_length=16)


class AssistantPlanChangeModel(BaseModel):
    action: Literal["update", "add", "remove"]
    target_item_id: str | None = None
    title: str | None = Field(default=None, max_length=120)
    category: Literal["Planning", "Recommendation", "Writing", "Testing", "Academic", "Application", "Submission"] | None = None
    planned_date: str | None = None
    note: str | None = Field(default=None, max_length=500)
    deadline_reference: str | None = Field(default=None, max_length=180)
    rationale: str | None = Field(default=None, max_length=280)


class AssistantResponseModel(BaseModel):
    reply: str = Field(min_length=20, max_length=1200)
    plan_changes: list[AssistantPlanChangeModel] = Field(default_factory=list, max_length=8)


def _today() -> date:
    return date.today()


def _planner_model() -> str:
    return os.getenv("GEMINI_MODEL", "gemini-2.5-flash")


def _planner_ready() -> bool:
    return bool(os.getenv("GEMINI_API_KEY"))


def planner_backend_status() -> dict[str, str | bool]:
    return {
        "mode": "ai_hybrid",
        "provider": "gemini",
        "configured": _planner_ready(),
        "model": _planner_model(),
    }


def _plan_cache_key(user, application_id: str, pace: str) -> tuple[int, str, str]:
    return (user.id, application_id, pace)


def _latest_plan_from_cache(application_id: str, cache: dict[tuple[int, str, str], dict], user_id: int) -> dict | None:
    candidates = []
    for (candidate_user_id, candidate_application_id, _candidate_pace), plan in cache.items():
        if candidate_user_id == user_id and candidate_application_id == application_id:
            candidates.append(plan)
    if not candidates:
        return None
    candidates.sort(key=lambda plan: plan.get("generated_at", ""), reverse=True)
    return deepcopy(candidates[0])


def _parse_date(value: str) -> date:
    return date.fromisoformat(value)


def _format_date(value: date) -> str:
    return value.strftime("%b %d, %Y")


def _deadline_state(target_date: date) -> str:
    delta_days = (target_date - _today()).days
    if delta_days < 0:
        return "overdue"
    if delta_days <= 7:
        return "urgent"
    if delta_days <= 21:
        return "upcoming"
    return "scheduled"


def _deadline_badge(target_date: date) -> str:
    delta_days = (target_date - _today()).days
    if delta_days < 0:
        overdue_days = abs(delta_days)
        return f"Overdue by {overdue_days} day{'s' if overdue_days != 1 else ''}"
    if delta_days == 0:
        return "Due today"
    return f"Due in {delta_days} day{'s' if delta_days != 1 else ''}"


def _serialize_requirement(requirement: dict[str, str]) -> dict[str, str | int | bool]:
    deadline = _parse_date(requirement["deadline"])
    priority = CATEGORY_PRIORITY.get(requirement["category"], 1)
    return {
        **requirement,
        "deadline_display": _format_date(deadline),
        "deadline_state": _deadline_state(deadline),
        "deadline_badge": _deadline_badge(deadline),
        "days_until_deadline": (deadline - _today()).days,
        "priority_score": priority,
        "external_dependency": requirement["category"] in {"Recommendation", "Academic", "Testing"},
    }


def _build_deadline_events(application: dict) -> list[dict[str, str | int]]:
    events = [
        {
            "id": f"{application['id']}-submission",
            "title": "Submit full application",
            "category": "Submission",
            "date": application["application_deadline"],
            "source": "University deadline",
        }
    ]
    for requirement in application["requirements"]:
        events.append(
            {
                "id": f"{application['id']}-{requirement['id']}",
                "title": requirement["label"],
                "category": requirement["category"],
                "date": requirement["deadline"],
                "source": application["requirements_source"]["label"],
            }
        )

    serialized = []
    for event in events:
        event_date = _parse_date(event["date"])
        serialized.append(
            {
                **event,
                "date_display": _format_date(event_date),
                "state": _deadline_state(event_date),
                "badge": _deadline_badge(event_date),
                "days_until": (event_date - _today()).days,
            }
        )

    serialized.sort(key=lambda item: item["date"])
    return serialized


def _serialize_application(application: dict) -> dict:
    requirements = [_serialize_requirement(requirement) for requirement in application["requirements"]]
    deadline_events = _build_deadline_events(application)
    application_deadline = _parse_date(application["application_deadline"])
    outstanding_count = sum(1 for item in requirements if item["status"] != "completed")
    return {
        **application,
        "application_deadline_display": _format_date(application_deadline),
        "application_deadline_state": _deadline_state(application_deadline),
        "application_deadline_badge": _deadline_badge(application_deadline),
        "requirements": requirements,
        "deadline_events": deadline_events,
        "outstanding_requirements": outstanding_count,
        "completed_requirements": len(requirements) - outstanding_count,
        "program_label": f"{application['program']['university']} - {application['program']['program_name']}",
        "next_deadline": deadline_events[0] if deadline_events else None,
    }


def _format_status_label(status: str) -> str:
    return status.replace("_", " ").title()


def _build_student_profile(user) -> dict:
    account = (
        AccountProfile.objects.select_related("student_profile")
        .filter(user=user)
        .first()
    )
    if not account:
        return deepcopy(STUDENT_PROFILE)

    student_profile = getattr(account, "student_profile", None)
    priority_countries = []
    if student_profile and student_profile.target_country:
        priority_countries.append(student_profile.target_country)

    return {
        "name": account.full_name or STUDENT_PROFILE["name"],
        "target_term": STUDENT_PROFILE["target_term"],
        "budget_usd": STUDENT_PROFILE["budget_usd"],
        "pacing_preference": STUDENT_PROFILE["pacing_preference"],
        "career_goal": STUDENT_PROFILE["career_goal"],
        "priority_countries": priority_countries or deepcopy(STUDENT_PROFILE["priority_countries"]),
    }


def _effective_milestone_deadline(milestone, base_dt) -> date:
    if milestone.due_date:
        return milestone.due_date.date() if hasattr(milestone.due_date, "date") else milestone.due_date
    return milestone_due_date_for_order(base_dt, milestone.order).date()


def _task_category(task_name: str, milestone_name: str) -> str:
    text = f"{milestone_name} {task_name}".lower()
    if any(keyword in text for keyword in ("recommend", "reference")):
        return "Recommendation"
    if any(keyword in text for keyword in ("ielts", "toefl", "language", "test", "waiver")):
        return "Testing"
    if any(keyword in text for keyword in ("transcript", "academic", "eligibility", "gpa")):
        return "Academic"
    if any(keyword in text for keyword in ("cv", "statement", "essay", "draft", "tailor", "write")):
        return "Writing"
    if any(keyword in text for keyword in ("submit", "fee", "send", "upload", "portal", "application")):
        return "Application"
    return "Planning"


def _task_status(task, milestone) -> str:
    if task.completed or milestone.status == MilestoneStatus.COMPLETED:
        return "completed"
    if milestone.status == MilestoneStatus.IN_PROGRESS:
        return "in_progress"
    return "not_started"


def _serialize_tracked_application(application) -> dict:
    base_dt = application.created_at or datetime.now(timezone.utc)
    milestones = list(application.milestones.all().order_by("order"))
    requirements = []
    completed_milestones = 0
    completed_tasks = 0

    for milestone in milestones:
        if milestone.status == MilestoneStatus.COMPLETED:
            completed_milestones += 1
        milestone_deadline = _effective_milestone_deadline(milestone, base_dt)
        for task in milestone.tasks.all().order_by("order"):
            status = _task_status(task, milestone)
            if status == "completed":
                completed_tasks += 1
            requirements.append(
                {
                    "id": f"task-{task.id}",
                    "label": task.name,
                    "category": _task_category(task.name, milestone.name),
                    "status": status,
                    "deadline": milestone_deadline.isoformat(),
                    "notes": task.notes or f"Tracked under the {milestone.name} milestone.",
                    "source_milestone": milestone.name,
                }
            )

    total_tasks = len(requirements)
    total_milestones = len(milestones)
    completion_percent = round((completed_tasks / total_tasks) * 100) if total_tasks else 0
    deadline_dates = [_effective_milestone_deadline(milestone, base_dt) for milestone in milestones]
    application_deadline = max(deadline_dates, default=_today())
    active_milestone = next((milestone for milestone in milestones if milestone.status != MilestoneStatus.COMPLETED), None)

    return {
        "id": str(application.id),
        "status": _format_status_label(application.status),
        "status_key": application.status,
        "program": {
            "university": application.program.university,
            "program_name": application.program.name,
            "country": application.program.country,
            "city": "",
            "intake_term": application.program.intake_term or "TBD",
        },
        "requirements_source": {
            "label": "Active application tracker",
            "last_checked": _format_date(_today()),
        },
        "application_deadline": application_deadline.isoformat(),
        "decision_expected": (application_deadline + timedelta(days=21)).isoformat(),
        "requirements": requirements,
        "progress": {
            "completed_tasks": completed_tasks,
            "total_tasks": total_tasks,
            "completed_milestones": completed_milestones,
            "total_milestones": total_milestones,
            "completion_percent": completion_percent,
            "documents_mapped": application.document_mappings.count(),
            "active_milestone": active_milestone.name if active_milestone else "Completed",
        },
    }


def get_available_applications(user) -> list[dict]:
    return [_serialize_tracked_application(application) for application in list_applications(user)]


def get_application_by_id(user, application_id: str) -> dict:
    for application in get_available_applications(user):
        if application["id"] == application_id:
            return application
    raise KeyError(application_id)


def build_planning_overview(user) -> dict:
    applications = [_serialize_application(application) for application in get_available_applications(user)]
    return {
        "student_profile": _build_student_profile(user),
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "planner_backend": planner_backend_status(),
        "pace_options": [
            {"key": key, "label": config["label"], "description": config["description"]}
            for key, config in PACE_PROFILES.items()
        ],
        "applications": applications,
    }


def _task_title(requirement: dict) -> str:
    if requirement["category"] == "Recommendation":
        return f"Request and confirm {requirement['label'].lower()}"
    if requirement["category"] == "Writing":
        return f"Draft and revise {requirement['label'].lower()}"
    if requirement["category"] == "Testing":
        return f"Resolve {requirement['label'].lower()}"
    if requirement["category"] == "Academic":
        return f"Verify and upload {requirement['label'].lower()}"
    return f"Prepare {requirement['label'].lower()}"


def _task_note(requirement: dict) -> str:
    status_prefix = {
        "completed": "Already complete. Keep it ready for final submission.",
        "in_progress": "In progress. Finish the remaining work before the requirement deadline.",
        "not_started": "Not started. Begin early enough to protect the final submission window.",
    }[requirement["status"]]
    return f"{status_prefix} {requirement['notes']}"


def _build_requirement_signal(requirement: dict, pace: str) -> dict:
    pace_profile = PACE_PROFILES[pace]
    deadline = _parse_date(requirement["deadline"])
    lead_days = CATEGORY_LEAD_DAYS.get(requirement["category"], 10) + pace_profile["buffer_days"]
    recommended_start = max(_today(), deadline - timedelta(days=lead_days))
    urgency_score = max(1, 30 - (deadline - _today()).days) + CATEGORY_PRIORITY.get(requirement["category"], 1) * 4
    blocker_risk = requirement["category"] in {"Recommendation", "Academic", "Testing"} and requirement["status"] != "completed"
    return {
        "requirement_id": requirement["id"],
        "label": requirement["label"],
        "category": requirement["category"],
        "status": requirement["status"],
        "deadline": requirement["deadline"],
        "deadline_display": _format_date(deadline),
        "recommended_start": recommended_start.isoformat(),
        "recommended_start_display": _format_date(recommended_start),
        "days_until_deadline": (deadline - _today()).days,
        "urgency_score": urgency_score,
        "blocker_risk": blocker_risk,
        "external_dependency": requirement["category"] in {"Recommendation", "Academic", "Testing"},
        "dependency_reason": (
            "Depends on third-party or institutional turnaround."
            if requirement["category"] in {"Recommendation", "Academic", "Testing"}
            else "Can be advanced directly by the student."
        ),
    }


def _build_planner_context(application: dict, pace: str) -> dict:
    serialized_application = _serialize_application(application)
    pace_profile = PACE_PROFILES[pace]
    application_deadline = _parse_date(application["application_deadline"])
    requirement_signals = [
        _build_requirement_signal(requirement, pace) for requirement in application["requirements"] if requirement["status"] != "completed"
    ]
    requirement_signals.sort(key=lambda item: (-item["urgency_score"], item["deadline"]))

    return {
        "student_profile": serialized_application.get("student_profile", deepcopy(STUDENT_PROFILE)),
        "application": serialized_application,
        "application_progress": serialized_application.get("progress", {}),
        "pace": {
            "key": pace,
            "label": pace_profile["label"],
            "buffer_days": pace_profile["buffer_days"],
            "final_review_days": pace_profile["final_review_days"],
            "max_parallel_items": pace_profile["max_parallel_items"],
        },
        "derived_signals": {
            "days_until_application_deadline": (application_deadline - _today()).days,
            "overdue_requirement_count": len(
                [item for item in serialized_application["requirements"] if item["deadline_state"] == "overdue" and item["status"] != "completed"]
            ),
            "external_dependency_count": len([item for item in requirement_signals if item["external_dependency"]]),
            "completion_percent": serialized_application.get("progress", {}).get("completion_percent", 0),
            "requirement_signals": requirement_signals,
        },
        "planning_constraints": [
            "Use only the provided university deadlines and requirement information.",
            "Use active application progress to avoid duplicating already-completed work.",
            "Sequence external dependency tasks before writing polish when dates are tight.",
            "Protect a final review window before submission.",
            "Never schedule a task after the deadline of the requirement it supports.",
            "Keep the plan realistic for the selected pace and avoid impossible same-day pileups.",
        ],
    }


def _rule_based_plan_items(application: dict, pace: str) -> list[dict]:
    pace_profile = PACE_PROFILES[pace]
    application_deadline = _parse_date(application["application_deadline"])
    plan_items = [
        {
            "id": f"{application['id']}-checklist-review",
            "title": "Review the official university checklist",
            "category": "Planning",
            "planned_date": _today().isoformat(),
            "planned_date_display": _format_date(_today()),
            "state": _deadline_state(_today()),
            "deadline_reference": application["requirements_source"]["label"],
            "related_requirement_ids": [],
            "dependency_ids": [],
            "note": "Confirm that requirements, upload rules, and date assumptions still match the university source.",
            "rationale": "Baseline planning checkpoint that reduces avoidable downstream errors.",
        }
    ]

    pending_requirements = [item for item in application["requirements"] if item["status"] != "completed"]
    pending_requirements.sort(key=lambda item: item["deadline"])

    for requirement in pending_requirements:
        requirement_deadline = _parse_date(requirement["deadline"])
        lead_days = CATEGORY_LEAD_DAYS.get(requirement["category"], 10) + pace_profile["buffer_days"]
        target_start = max(_today(), requirement_deadline - timedelta(days=lead_days))
        plan_items.append(
            {
                "id": f"{application['id']}-{requirement['id']}-task",
                "title": _task_title(requirement),
                "category": requirement["category"],
                "planned_date": target_start.isoformat(),
                "planned_date_display": _format_date(target_start),
                "state": _deadline_state(target_start),
                "deadline_reference": f"Requirement due {_format_date(requirement_deadline)}",
                "related_requirement_ids": [requirement["id"]],
                "dependency_ids": [],
                "note": _task_note(requirement),
                "rationale": "Rule-based fallback anchor derived from category lead time and deadline pressure.",
            }
        )

    final_review_date = max(_today(), application_deadline - timedelta(days=pace_profile["final_review_days"]))
    plan_items.extend(
        [
            {
                "id": f"{application['id']}-final-review",
                "title": "Run final application QA",
                "category": "Submission",
                "planned_date": final_review_date.isoformat(),
                "planned_date_display": _format_date(final_review_date),
                "state": _deadline_state(final_review_date),
                "deadline_reference": f"Application deadline {_format_date(application_deadline)}",
                "related_requirement_ids": [],
                "dependency_ids": [],
                "note": "Check naming, file formats, fee payment, and portal completeness before the final submit step.",
                "rationale": "Protects a buffer before the hard submission deadline.",
            },
            {
                "id": f"{application['id']}-submit",
                "title": "Submit the full application",
                "category": "Submission",
                "planned_date": application_deadline.isoformat(),
                "planned_date_display": _format_date(application_deadline),
                "state": _deadline_state(application_deadline),
                "deadline_reference": "University submission deadline",
                "related_requirement_ids": [],
                "dependency_ids": ["final-review"],
                "note": "Use the official portal and save a confirmation copy after submission.",
                "rationale": "Hard deadline event tied directly to the university timeline.",
            },
        ]
    )

    plan_items.sort(key=lambda item: item["planned_date"])
    return plan_items


def _request_model_plan(context: dict) -> AIPlanResponseModel:
    if not _planner_ready():
        raise PlanningConfigError("GEMINI_API_KEY is not set. Configure it before generating AI plans.")

    try:
        from google import genai
    except ImportError as error:
        raise PlanningConfigError("The google-genai package is not installed. Run pip install -r requirements.txt.") from error

    client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    user_payload = {
        "goal": "Generate a personalized application plan with substantial logic behind sequencing, timing, and risk handling.",
        "planner_context": context,
        "system_instructions": [
            "You are Atlas Planning AI, a graduate admissions planning strategist.",
            "Create a realistic, high-quality plan using only the provided student profile, official requirement deadlines, and derived planning signals.",
            "Do not invent universities, requirements, or dates.",
            "Reason about dependency risk, external turnaround time, pacing, and submission protection.",
            "Return a plan that is precise, explainable, and operationally useful, not generic advice.",
        ],
        "instructions": [
            "Use the derived_signals to prioritize high-risk and externally dependent requirements first.",
            "If a requirement is overdue, schedule an immediate recovery action on today's date and explain the risk.",
            "Use ISO dates in planned_date.",
            "Each plan item must be concrete and action-oriented.",
            "Add a final QA step and a submission step.",
            "Keep reasoning concise but specific to the actual dates and requirements.",
        ],
    }

    try:
        response = client.models.generate_content(
            model=_planner_model(),
            contents=json.dumps(user_payload, indent=2),
            config={
                "temperature": 0.2,
                "response_mime_type": "application/json",
                "response_json_schema": AIPlanResponseModel.model_json_schema(),
            },
        )
    except Exception as error:
        raise PlanningGenerationError(f"Gemini planning request failed: {error}") from error

    response_text = getattr(response, "text", None)
    if not response_text:
        raise PlanningGenerationError("Gemini did not return structured plan content.")

    try:
        raw_payload = json.loads(response_text)
    except Exception as error:
        raise PlanningGenerationError(f"Gemini returned invalid JSON output: {error}") from error

    def trim_text(value: object, max_length: int, fallback: str) -> str:
        text = str(value).strip() if value is not None else fallback
        if not text:
            text = fallback
        return text[:max_length]

    normalized_items = []
    for index, item in enumerate(raw_payload.get("plan_items", []), start=1):
        category = item.get("category", "Planning")
        if category not in PLANNING_CATEGORIES:
            category = "Planning"
        normalized_items.append(
            {
                "title": trim_text(item.get("title"), 120, f"Planned action {index}"),
                "category": category,
                "planned_date": trim_text(item.get("planned_date"), 10, _today().isoformat()),
                "related_requirement_ids": [str(req_id) for req_id in item.get("related_requirement_ids", [])[:6]],
                "dependency_ids": [str(dep_id) for dep_id in item.get("dependency_ids", [])[:6]],
                "note": trim_text(item.get("note"), 500, "Complete this task in line with the application deadline."),
                "rationale": trim_text(item.get("rationale"), 280, "This item supports the overall application timeline."),
            }
        )

    normalized_payload = {
        "summary": trim_text(raw_payload.get("summary"), 240, "AI-generated application plan."),
        "reasoning": [trim_text(item, 280, "Reasoning not provided.") for item in raw_payload.get("reasoning", [])[:6]],
        "risk_assessment": [trim_text(item, 280, "Risk not provided.") for item in raw_payload.get("risk_assessment", [])[:5]],
        "plan_items": normalized_items[:16],
    }

    if len(normalized_payload["reasoning"]) < 2:
        normalized_payload["reasoning"].extend(
            [
                "The plan prioritizes deadline risk and external dependencies before polish work.",
                "Submission guardrails remain enforced even if the model under-specifies them.",
            ][: 2 - len(normalized_payload["reasoning"])]
        )

    try:
        parsed = AIPlanResponseModel.model_validate(normalized_payload)
    except Exception as error:
        raise PlanningGenerationError(f"Gemini returned invalid structured output: {error}") from error

    if not parsed:
        raise PlanningGenerationError("The model did not return a structured planning result.")
    return parsed


def _sanitize_current_plan_items(plan_items: list[dict] | None) -> list[dict]:
    sanitized = []
    for index, item in enumerate(plan_items or [], start=1):
        if not isinstance(item, dict):
            continue
        planned_date = str(item.get("planned_date") or _today().isoformat())[:10]
        try:
            _parse_date(planned_date)
        except ValueError:
            planned_date = _today().isoformat()
        category = str(item.get("category") or "Planning")
        if category not in PLANNING_CATEGORIES:
            category = "Planning"
        sanitized.append(
            {
                "id": str(item.get("id") or f"current-plan-{index}"),
                "title": str(item.get("title") or f"Planned action {index}")[:120],
                "category": category,
                "planned_date": planned_date,
                "planned_date_display": _format_date(_parse_date(planned_date)),
                "state": _deadline_state(_parse_date(planned_date)),
                "deadline_reference": str(item.get("deadline_reference") or "Current plan timeline")[:180],
                "note": str(item.get("note") or "Continue this action in line with the application timeline.")[:500],
                "rationale": str(item.get("rationale") or "Current plan item under review.")[:280],
            }
        )
    return sanitized


def _normalize_saved_plan_items(plan_items: list[dict], application: dict) -> list[dict]:
    requirement_map = {requirement["id"]: requirement for requirement in application["requirements"]}
    normalized_items = []
    application_deadline = _parse_date(application["application_deadline"])

    for index, item in enumerate(plan_items, start=1):
        planned_date = item["planned_date"]
        try:
            parsed_date = _parse_date(planned_date)
        except ValueError:
            parsed_date = _today()
        if parsed_date < _today():
            parsed_date = _today()
        if parsed_date > application_deadline:
            parsed_date = application_deadline

        normalized_item = {
            "id": item["id"],
            "title": item["title"],
            "category": item["category"] if item["category"] in PLANNING_CATEGORIES else "Planning",
            "planned_date": parsed_date.isoformat(),
            "planned_date_display": _format_date(parsed_date),
            "state": _deadline_state(parsed_date),
            "deadline_reference": item["deadline_reference"],
            "related_requirement_ids": [req_id for req_id in item.get("related_requirement_ids", []) if req_id in requirement_map],
            "dependency_ids": [dep_id for dep_id in item.get("dependency_ids", []) if isinstance(dep_id, str)],
            "note": item["note"],
            "rationale": item.get("rationale", "Saved plan item."),
        }
        normalized_items.append(normalized_item)

    normalized_items.sort(key=lambda item: (item["planned_date"], item["title"]))
    return normalized_items


def _request_plan_assistant(context: dict) -> AssistantResponseModel:
    if not _planner_ready():
        raise PlanningConfigError("GEMINI_API_KEY is not set. Configure it before using the plan assistant.")

    try:
        from google import genai
    except ImportError as error:
        raise PlanningConfigError("The google-genai package is not installed. Run pip install -r requirements.txt.") from error

    client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

    assistant_payload = {
        "goal": "Answer questions about the current application plan and return precise plan edits when the user requests changes.",
        "assistant_context": context,
        "system_instructions": [
            "You are Atlas Plan Assistant.",
            "Use only the supplied student profile, tracked application progress, generated plan, and current editable plan state.",
            "Be specific, practical, and concise.",
            "If the user asks to change the plan, return structured plan_changes that modify only the necessary plan items.",
            "Do not rewrite the whole plan unless the user asks for a broad restructure.",
            "When changing dates, keep them realistic relative to deadlines and existing plan pressure.",
        ],
        "instructions": [
            "Explain the current plan clearly when asked.",
            "If no plan changes are needed, return an empty plan_changes list.",
            "For update/remove actions, use target_item_id from the current_plan_items provided in context.",
            "For add actions, omit target_item_id and provide the new title/category/planned_date/note.",
            "Avoid inventing new university requirements or impossible deadlines.",
        ],
    }

    try:
        response = client.models.generate_content(
            model=_planner_model(),
            contents=json.dumps(assistant_payload, indent=2),
            config={
                "temperature": 0.2,
                "response_mime_type": "application/json",
                "response_json_schema": AssistantResponseModel.model_json_schema(),
            },
        )
    except Exception as error:
        raise PlanningGenerationError(f"Gemini planning assistant request failed: {error}") from error

    response_text = getattr(response, "text", None)
    if not response_text:
        raise PlanningGenerationError("Gemini did not return planning assistant content.")

    try:
        raw_payload = json.loads(response_text)
        return AssistantResponseModel.model_validate(raw_payload)
    except Exception as error:
        raise PlanningGenerationError(f"Gemini returned invalid planning assistant output: {error}") from error


def _normalize_assistant_changes(changes: list[AssistantPlanChangeModel], current_plan_items: list[dict], application: dict) -> list[dict]:
    current_item_ids = {item["id"] for item in current_plan_items}
    normalized = []
    application_deadline = _parse_date(application["application_deadline"])

    for index, change in enumerate(changes, start=1):
        if change.action in {"update", "remove"} and change.target_item_id not in current_item_ids:
            continue

        planned_date = change.planned_date
        if planned_date:
            try:
                parsed_date = _parse_date(planned_date)
            except ValueError:
                parsed_date = _today()
            if parsed_date < _today():
                parsed_date = _today()
            if parsed_date > application_deadline:
                parsed_date = application_deadline
            planned_date = parsed_date.isoformat()

        payload = {
            "action": change.action,
            "target_item_id": change.target_item_id,
        }

        if change.action == "add":
            payload.update(
                {
                    "target_item_id": f"assistant-added-{int(datetime.now(timezone.utc).timestamp())}-{index}",
                    "title": (change.title or f"Assistant action {index}")[:120],
                    "category": change.category or "Planning",
                    "planned_date": planned_date or _today().isoformat(),
                    "note": (change.note or "Added by the planning assistant.")[:500],
                    "deadline_reference": (change.deadline_reference or f"Application deadline {_format_date(application_deadline)}")[:180],
                    "rationale": (change.rationale or "Assistant-added plan refinement.")[:280],
                }
            )
        elif change.action == "update":
            payload.update(
                {
                    "title": (change.title or "")[:120] or None,
                    "category": change.category,
                    "planned_date": planned_date,
                    "note": (change.note or "")[:500] or None,
                    "deadline_reference": (change.deadline_reference or "")[:180] or None,
                    "rationale": (change.rationale or "")[:280] or None,
                }
            )

        normalized.append(payload)

    return normalized


def _normalize_dependency_ids(item: AIPlanItemModel, normalized_items: list[dict]) -> list[str]:
    existing_ids = {normalized_item["id"] for normalized_item in normalized_items}
    normalized = []
    for dependency_id in item.dependency_ids:
        if dependency_id in existing_ids:
            normalized.append(dependency_id)
    return normalized


def _resolve_deadline_reference(item: AIPlanItemModel, application: dict, requirement_map: dict[str, dict]) -> tuple[str, date]:
    deadline_candidates = []
    for requirement_id in item.related_requirement_ids:
        requirement = requirement_map.get(requirement_id)
        if requirement:
            deadline_candidates.append(_parse_date(requirement["deadline"]))

    if deadline_candidates:
        earliest_deadline = min(deadline_candidates)
        return f"Related requirement due {_format_date(earliest_deadline)}", earliest_deadline

    application_deadline = _parse_date(application["application_deadline"])
    if item.category == "Submission":
        return "University submission deadline", application_deadline
    return f"Application deadline {_format_date(application_deadline)}", application_deadline


def _normalize_model_plan(application: dict, pace: str, model_plan: AIPlanResponseModel) -> dict:
    requirement_map = {requirement["id"]: requirement for requirement in application["requirements"]}
    normalized_items = []

    for index, item in enumerate(model_plan.plan_items, start=1):
        try:
            planned_date = _parse_date(item.planned_date)
        except ValueError:
            planned_date = _today()

        deadline_reference, reference_deadline = _resolve_deadline_reference(item, application, requirement_map)
        if planned_date > reference_deadline:
            planned_date = reference_deadline
        if planned_date < _today():
            planned_date = _today()

        normalized_items.append(
            {
                "id": f"{application['id']}-ai-{index}",
                "title": item.title,
                "category": item.category,
                "planned_date": planned_date.isoformat(),
                "planned_date_display": _format_date(planned_date),
                "state": _deadline_state(planned_date),
                "deadline_reference": deadline_reference,
                "related_requirement_ids": [item_id for item_id in item.related_requirement_ids if item_id in requirement_map],
                "dependency_ids": [],
                "note": item.note,
                "rationale": item.rationale,
            }
        )

    for index, original_item in enumerate(model_plan.plan_items):
        normalized_items[index]["dependency_ids"] = _normalize_dependency_ids(original_item, normalized_items)

    fallback_items = _rule_based_plan_items(application, pace)
    covered_requirement_ids = {
        requirement_id for item in normalized_items for requirement_id in item["related_requirement_ids"]
    }

    for fallback_item in fallback_items:
        fallback_requirement_ids = set(fallback_item.get("related_requirement_ids", []))
        is_submission_guardrail = fallback_item["category"] == "Submission"
        if is_submission_guardrail or (fallback_requirement_ids and not fallback_requirement_ids.issubset(covered_requirement_ids)):
            fallback_copy = dict(fallback_item)
            fallback_copy["id"] = f"{fallback_item['id']}-guardrail"
            normalized_items.append(fallback_copy)
            covered_requirement_ids.update(fallback_requirement_ids)

    normalized_items.sort(key=lambda item: (item["planned_date"], item["title"]))

    return {
        "summary": model_plan.summary,
        "reasoning": list(model_plan.reasoning),
        "risk_assessment": list(model_plan.risk_assessment),
        "plan_items": normalized_items,
    }


def _build_plan_response(application: dict, pace: str, normalized_plan: dict, cache_hit: bool) -> dict:
    serialized_application = _serialize_application(application)
    pace_profile = PACE_PROFILES[pace]
    overdue_requirements = [
        item for item in serialized_application["requirements"] if item["deadline_state"] == "overdue" and item["status"] != "completed"
    ]

    reasoning = list(normalized_plan["reasoning"])
    if overdue_requirements:
        reasoning.insert(
            0,
            f"Detected {len(overdue_requirements)} overdue requirement{'s' if len(overdue_requirements) != 1 else ''}; the plan front-loads recovery work before lower-risk tasks.",
        )

    return {
        "application_id": application["id"],
        "application_label": serialized_application["program_label"],
        "pace": {"key": pace, **pace_profile},
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "planner_backend": {
            **planner_backend_status(),
            "cache_hit": cache_hit,
        },
        "summary": normalized_plan["summary"],
        "reasoning": reasoning,
        "risk_assessment": normalized_plan["risk_assessment"],
        "logic_summary": [
            "The backend derives urgency, lead-time, and external-dependency signals before the model is called.",
            "The model must return a structured plan, which is validated and clamped against real deadlines.",
            "Submission and QA guardrails are always enforced even if the model under-specifies them.",
        ],
        "plan_items": normalized_plan["plan_items"],
    }


def get_saved_plan(user, application_id: str, pace: str = "balanced") -> dict | None:
    cache_key = _plan_cache_key(user, application_id, pace)
    if cache_key in SAVED_PLAN_CACHE:
        return deepcopy(SAVED_PLAN_CACHE[cache_key])
    if cache_key in PLAN_CACHE:
        return deepcopy(PLAN_CACHE[cache_key])
    latest_saved = _latest_plan_from_cache(application_id, SAVED_PLAN_CACHE, user.id)
    if latest_saved:
        return latest_saved
    latest_generated = _latest_plan_from_cache(application_id, PLAN_CACHE, user.id)
    if latest_generated:
        return latest_generated
    return None


def save_customized_plan(user, application_id: str, pace: str, plan_items: list[dict]) -> dict:
    cache_key = _plan_cache_key(user, application_id, pace)
    base_plan = get_saved_plan(user, application_id, pace)
    if not base_plan:
        raise KeyError(application_id)

    application = get_application_by_id(user, application_id)
    sanitized_items = _sanitize_current_plan_items(plan_items)
    normalized_items = _normalize_saved_plan_items(sanitized_items, application)
    saved_plan = deepcopy(base_plan)
    saved_plan["generated_at"] = datetime.now(timezone.utc).isoformat()
    saved_plan["plan_items"] = normalized_items
    saved_plan["planner_backend"] = {
        **saved_plan["planner_backend"],
        "cache_hit": True,
        "customized": True,
    }
    SAVED_PLAN_CACHE[cache_key] = deepcopy(saved_plan)
    return saved_plan


def generate_personalized_plan(user, application_id: str, pace: str = "balanced", *, use_cache: bool = True, force_refresh: bool = False) -> dict:
    if pace not in PACE_PROFILES:
        raise KeyError(pace)

    cache_key = _plan_cache_key(user, application_id, pace)
    if force_refresh:
        PLAN_CACHE.pop(cache_key, None)
        SAVED_PLAN_CACHE.pop(cache_key, None)
    elif use_cache:
        saved_plan = get_saved_plan(user, application_id, pace)
        if saved_plan:
            return saved_plan

    application = get_application_by_id(user, application_id)
    application["student_profile"] = _build_student_profile(user)
    planner_context = _build_planner_context(application, pace)
    model_plan = _request_model_plan(planner_context)
    normalized_plan = _normalize_model_plan(application, pace, model_plan)
    response = _build_plan_response(application, pace, normalized_plan, cache_hit=False)
    PLAN_CACHE[cache_key] = deepcopy(response)
    return response


def export_plan_ical(user, application_id: str, pace: str = "balanced") -> str:
    plan = get_saved_plan(user, application_id, pace) or generate_personalized_plan(user, application_id, pace, use_cache=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    def escape_ical(value: str) -> str:
        return (
            value.replace("\\", "\\\\")
            .replace(";", r"\;")
            .replace(",", r"\,")
            .replace("\n", r"\n")
        )

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Atlas Abroad//Planning Export//EN",
        "CALSCALE:GREGORIAN",
        f"X-WR-CALNAME:{escape_ical(plan['application_label'])}",
    ]

    for index, item in enumerate(plan["plan_items"], start=1):
        start_date = _parse_date(item["planned_date"])
        end_date = start_date + timedelta(days=1)
        description_parts = [item["note"]]
        rationale = item.get("rationale")
        if rationale:
            description_parts.append(f"Rationale: {rationale}")

        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:{application_id}-{index}@atlas-abroad.local",
                f"DTSTAMP:{timestamp}",
                f"DTSTART;VALUE=DATE:{start_date.strftime('%Y%m%d')}",
                f"DTEND;VALUE=DATE:{end_date.strftime('%Y%m%d')}",
                f"SUMMARY:{escape_ical(item['title'])}",
                f"DESCRIPTION:{escape_ical(' '.join(description_parts))}",
                "END:VEVENT",
            ]
        )

    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"


def ask_plan_assistant(user, application_id: str, pace: str, question: str, current_plan_items: list[dict] | None = None) -> dict:
    clean_question = (question or "").strip()
    if not clean_question:
        raise ValueError("Question is required")

    application = get_application_by_id(user, application_id)
    application["student_profile"] = _build_student_profile(user)
    base_plan = generate_personalized_plan(user, application_id, pace, use_cache=True)
    sanitized_plan_items = _sanitize_current_plan_items(current_plan_items or base_plan.get("plan_items", []))

    assistant_context = {
        "student_profile": application["student_profile"],
        "application": _serialize_application(application),
        "base_plan": {
            "summary": base_plan["summary"],
            "reasoning": base_plan["reasoning"],
            "risk_assessment": base_plan["risk_assessment"],
            "logic_summary": base_plan.get("logic_summary", []),
        },
        "current_plan_items": sanitized_plan_items,
        "user_question": clean_question,
    }
    assistant_response = _request_plan_assistant(assistant_context)
    normalized_changes = _normalize_assistant_changes(assistant_response.plan_changes, sanitized_plan_items, application)

    return {
        "reply": assistant_response.reply,
        "plan_changes": normalized_changes,
    }
