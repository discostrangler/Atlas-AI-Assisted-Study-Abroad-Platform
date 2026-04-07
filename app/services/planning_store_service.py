"""Persistence helpers for generated and customized plans."""

from __future__ import annotations

import json
from datetime import datetime, timezone

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.planning import (
    PlanningAssistantMessage,
    PlanningPlan,
    PlanningPlanItem,
)


def _json_loads(value: str | None, fallback):
    if not value:
        return fallback
    try:
        return json.loads(value)
    except Exception:
        return fallback


def _serialize_plan(plan: PlanningPlan) -> dict:
    planner_backend = _json_loads(plan.planner_backend_json, {})
    items = []
    for item in sorted(plan.items, key=lambda row: row.position):
        items.append(
            {
                "id": item.item_key or f"plan-item-{item.id}",
                "title": item.title,
                "category": item.category,
                "planned_date": item.planned_date,
                "deadline_reference": item.deadline_reference,
                "note": item.note or "",
                "rationale": item.rationale or "",
                "related_requirement_ids": _json_loads(
                    item.related_requirement_ids_json, []
                ),
                "dependency_ids": _json_loads(item.dependency_ids_json, []),
            }
        )

    assistant_messages = [
        {
            "id": message.id,
            "role": message.role,
            "text": message.message,
            "applied_changes": len(_json_loads(message.applied_changes_json, [])),
            "created_at": message.created_at.isoformat() if message.created_at else None,
        }
        for message in sorted(plan.assistant_messages, key=lambda row: row.created_at)
    ]

    return {
        "application_id": plan.application_ref,
        "application_label": plan.application_label,
        "pace": {
            "key": plan.pace_key,
            "label": planner_backend.get("pace_label", plan.pace_key.title()),
        },
        "generated_at": plan.generated_at.isoformat() if plan.generated_at else None,
        "planner_backend": {
            **planner_backend,
            "customized": plan.source == "customized",
            "persisted": True,
            "plan_id": plan.id,
        },
        "summary": plan.summary,
        "reasoning": _json_loads(plan.reasoning_json, []),
        "risk_assessment": _json_loads(plan.risk_assessment_json, []),
        "logic_summary": _json_loads(plan.logic_summary_json, []),
        "plan_items": items,
        "assistant_messages": assistant_messages,
    }


def _normalize_generated_at(value: str | None) -> datetime:
    if not value:
        return datetime.utcnow()
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone(timezone.utc).replace(tzinfo=None)
    return parsed


async def get_current_plan(
    session: AsyncSession, user_id: int, application_ref: str, pace_key: str
) -> PlanningPlan | None:
    result = await session.execute(
        select(PlanningPlan)
        .options(
            selectinload(PlanningPlan.items),
            selectinload(PlanningPlan.assistant_messages),
        )
        .where(
            PlanningPlan.user_id == user_id,
            PlanningPlan.application_ref == application_ref,
            PlanningPlan.pace_key == pace_key,
            PlanningPlan.is_current.is_(True),
        )
        .order_by(PlanningPlan.created_at.desc())
    )
    return result.scalars().first()


async def serialize_current_plan(
    session: AsyncSession, user_id: int, application_ref: str, pace_key: str
) -> dict | None:
    plan = await get_current_plan(session, user_id, application_ref, pace_key)
    if not plan:
        return None
    return _serialize_plan(plan)


async def persist_plan_revision(
    session: AsyncSession,
    *,
    user_id: int,
    plan_payload: dict,
    source: str,
    parent_plan_id: int | None = None,
) -> dict:
    application_ref = str(plan_payload["application_id"])
    pace_key = str(plan_payload["pace"]["key"])

    current = await get_current_plan(session, user_id, application_ref, pace_key)
    if current:
        await session.execute(
            update(PlanningPlan)
            .where(
                PlanningPlan.user_id == user_id,
                PlanningPlan.application_ref == application_ref,
                PlanningPlan.pace_key == pace_key,
                PlanningPlan.is_current.is_(True),
            )
            .values(is_current=False)
        )
        if parent_plan_id is None:
            parent_plan_id = current.id

    planner_backend = dict(plan_payload.get("planner_backend", {}))
    planner_backend["pace_label"] = plan_payload["pace"].get("label", pace_key.title())
    planner_backend["cache_hit"] = bool(planner_backend.get("cache_hit", False))

    plan = PlanningPlan(
        user_id=user_id,
        application_ref=application_ref,
        application_label=plan_payload.get("application_label"),
        pace_key=pace_key,
        source=source,
        is_current=True,
        summary=plan_payload.get("summary", ""),
        reasoning_json=json.dumps(plan_payload.get("reasoning", [])),
        risk_assessment_json=json.dumps(plan_payload.get("risk_assessment", [])),
        logic_summary_json=json.dumps(plan_payload.get("logic_summary", [])),
        planner_backend_json=json.dumps(planner_backend),
        generated_at=_normalize_generated_at(plan_payload.get("generated_at")),
        parent_plan_id=parent_plan_id,
    )
    session.add(plan)
    await session.flush()

    for position, item in enumerate(plan_payload.get("plan_items", []), start=1):
        session.add(
            PlanningPlanItem(
                plan_id=plan.id,
                item_key=item.get("id"),
                position=position,
                title=item.get("title", ""),
                category=item.get("category", "Planning"),
                planned_date=item.get("planned_date"),
                deadline_reference=item.get("deadline_reference"),
                note=item.get("note"),
                rationale=item.get("rationale"),
                related_requirement_ids_json=json.dumps(
                    item.get("related_requirement_ids", [])
                ),
                dependency_ids_json=json.dumps(item.get("dependency_ids", [])),
            )
        )

    await session.flush()
    persisted = await get_current_plan(session, user_id, application_ref, pace_key)
    return _serialize_plan(persisted)


async def save_plan_customization(
    session: AsyncSession,
    *,
    user_id: int,
    application_ref: str,
    pace_key: str,
    plan_items: list[dict],
) -> dict:
    current = await get_current_plan(session, user_id, application_ref, pace_key)
    if not current:
        raise KeyError("Plan not found")

    payload = _serialize_plan(current)
    payload["generated_at"] = datetime.utcnow().isoformat()
    payload["plan_items"] = plan_items
    payload["planner_backend"] = {
        **payload.get("planner_backend", {}),
        "cache_hit": False,
    }
    return await persist_plan_revision(
        session,
        user_id=user_id,
        plan_payload=payload,
        source="customized",
        parent_plan_id=current.id,
    )


async def append_assistant_messages(
    session: AsyncSession,
    *,
    user_id: int,
    application_ref: str,
    pace_key: str,
    question: str,
    reply: str,
    plan_changes: list[dict] | None = None,
) -> dict:
    current = await get_current_plan(session, user_id, application_ref, pace_key)
    if not current:
        raise KeyError("Plan not found")

    session.add(
        PlanningAssistantMessage(
            plan_id=current.id,
            role="user",
            message=question,
            applied_changes_json="[]",
        )
    )
    session.add(
        PlanningAssistantMessage(
            plan_id=current.id,
            role="assistant",
            message=reply,
            applied_changes_json=json.dumps(plan_changes or []),
        )
    )
    await session.flush()
    persisted = await get_current_plan(session, user_id, application_ref, pace_key)
    return _serialize_plan(persisted)
