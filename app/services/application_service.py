"""Application, milestone, and task service logic."""

from __future__ import annotations

from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import ValidationError
from app.models.application import Application, ApplicationStatus
from app.models.milestone import Milestone, MilestoneStatus, Task
from app.models.program import Program


async def list_applications(session: AsyncSession, user_id: int) -> list[Application]:
    """List all applications for a user."""
    result = await session.execute(
        select(Application)
        .options(
            selectinload(Application.program), selectinload(Application.milestones)
        )
        .where(Application.user_id == user_id)
        .order_by(Application.updated_at.desc())
    )
    return list(result.scalars().all())


async def get_application(
    session: AsyncSession, application_id: int, user_id: int
) -> Application:
    """Get a single application with milestones and tasks. Syncs milestone status from tasks."""
    result = await session.execute(select(Application).where(Application.id == application_id))
    app = result.scalar_one_or_none()
    if app is None:
        raise HTTPException(status_code=404, detail="Not found")
    if app.user_id != user_id:
        raise HTTPException(status_code=403, detail="Not found")

    # Load with options
    result = await session.execute(
        select(Application)
        .options(
            selectinload(Application.program),
            selectinload(Application.milestones).selectinload(Milestone.tasks),
            selectinload(Application.document_mappings),
        )
        .where(Application.id == application_id)
    )
    app = result.scalar_one()
    for m in app.milestones:
        new_status = _compute_milestone_status(m)
        if m.status != new_status:
            m.status = new_status
    await session.flush()
    return app


async def create_application(
    session: AsyncSession, user_id: int, program_id: int
) -> Application:
    """Create an application and default milestones. Rejects duplicate (user+program)."""
    # Check for duplicate
    existing = await session.execute(
        select(Application).where(
            Application.user_id == user_id, Application.program_id == program_id
        )
    )
    if existing.scalar_one_or_none():
        raise ValidationError("Application for this program already exists")

    app = Application(user_id=user_id, program_id=program_id)
    session.add(app)
    await session.flush()

    # Create default milestones
    defaults = [
        ("Requirements", 0),
        ("Preparation", 1),
        ("Submission", 2),
        ("Decision", 3),
    ]
    for name, order in defaults:
        m = Milestone(application_id=app.id, name=name, order=order)
        session.add(m)
        await session.flush()
        # Add placeholder tasks per milestone
        task_names = {
            "Requirements": [
                "Gather transcripts",
                "Request recommendations",
                "Prepare CV",
            ],
            "Preparation": ["Draft personal statement", "Tailor documents per program"],
            "Submission": ["Submit application", "Pay fees", "Send documents"],
            "Decision": ["Track decision", "Accept/decline offer"],
        }
        for i, tname in enumerate(task_names.get(name, [])):
            session.add(Task(milestone_id=m.id, name=tname, order=i))

    await session.refresh(app)
    return app


async def update_application_status(
    session: AsyncSession, application_id: int, user_id: int, status: ApplicationStatus
) -> Application:
    """Update application status."""
    result = await session.execute(select(Application).where(Application.id == application_id))
    app = result.scalar_one_or_none()
    if app is None:
        raise HTTPException(status_code=404, detail="Not found")
    if app.user_id != user_id:
        raise HTTPException(status_code=403, detail="Not found")

    app.status = status
    await session.flush()
    await session.refresh(app)
    return app


def _compute_milestone_status(milestone: Milestone) -> MilestoneStatus:
    """Auto-derive milestone status from task completion."""
    if not milestone.tasks:
        return milestone.status
    completed = sum(1 for t in milestone.tasks if t.completed)
    total = len(milestone.tasks)
    if completed == 0:
        return MilestoneStatus.PENDING
    if completed >= total:
        return MilestoneStatus.COMPLETED
    return MilestoneStatus.IN_PROGRESS


async def toggle_task(session: AsyncSession, task_id: int, user_id: int) -> Task:
    """Toggle task completion. Auto-updates parent milestone status."""
    result = await session.execute(select(Task).where(Task.id == task_id))
    t = result.scalar_one_or_none()
    if t is None:
        raise HTTPException(status_code=404, detail="Not found")

    # Check ownership
    app_result = await session.execute(
        select(Application).where(Application.id == t.milestone.application_id)
    )
    app = app_result.scalar_one()
    if app.user_id != user_id:
        raise HTTPException(status_code=403, detail="Not found")

    # Load with options
    result = await session.execute(
        select(Task)
        .options(selectinload(Task.milestone).selectinload(Milestone.tasks))
        .where(Task.id == task_id)
    )
    t = result.scalar_one()

    t.completed = not t.completed
    t.completed_at = datetime.utcnow() if t.completed else None
    await session.flush()
    m = t.milestone
    m.status = _compute_milestone_status(m)
    await session.flush()
    return t


async def list_programs(session: AsyncSession) -> list[Program]:
    """List all programs (e.g. for admin)."""
    result = await session.execute(select(Program).order_by(Program.name))
    return list(result.scalars().all())


async def list_shortlisted_programs(
    session: AsyncSession, user_id: int
) -> list[Program]:
    """List programs in user's shortlist."""
    from app.models.shortlist import Shortlist

    result = await session.execute(
        select(Program)
        .join(Shortlist, Shortlist.program_id == Program.id)
        .where(Shortlist.user_id == user_id)
        .order_by(Program.name)
    )
    return list(result.scalars().all())


async def list_programs_for_new_application(
    session: AsyncSession, user_id: int
) -> list[Program]:
    """List shortlisted programs that don't yet have an application."""
    from app.models.shortlist import Shortlist

    applied = await session.execute(
        select(Application.program_id).where(Application.user_id == user_id)
    )
    applied_ids = {r[0] for r in applied.all()}

    q = (
        select(Program)
        .join(Shortlist, Shortlist.program_id == Program.id)
        .where(Shortlist.user_id == user_id)
        .order_by(Program.name)
    )
    if applied_ids:
        q = q.where(Program.id.notin_(applied_ids))
    result = await session.execute(q)
    return list(result.scalars().all())


async def list_programs_not_in_shortlist(
    session: AsyncSession, user_id: int
) -> list[Program]:
    """List programs the user has not yet shortlisted."""
    from app.models.shortlist import Shortlist

    shortlisted = await session.execute(
        select(Shortlist.program_id).where(Shortlist.user_id == user_id)
    )
    ids = {r[0] for r in shortlisted.all()}
    result = await session.execute(
        select(Program).where(Program.id.notin_(ids)).order_by(Program.name)
    )
    return list(result.scalars().all())


async def add_to_shortlist(
    session: AsyncSession, user_id: int, program_id: int
) -> bool:
    """Add program to shortlist. Returns False if already in shortlist."""
    from app.models.shortlist import Shortlist

    r = await session.execute(
        select(Shortlist).where(
            Shortlist.user_id == user_id, Shortlist.program_id == program_id
        )
    )
    if r.scalar_one_or_none():
        return False
    session.add(Shortlist(user_id=user_id, program_id=program_id))
    await session.flush()
    return True


async def remove_from_shortlist(
    session: AsyncSession, user_id: int, program_id: int
) -> bool:
    """Remove program from shortlist."""
    from app.models.shortlist import Shortlist

    result = await session.execute(
        select(Shortlist).where(
            Shortlist.user_id == user_id, Shortlist.program_id == program_id
        )
    )
    s = result.scalar_one_or_none()
    if s:
        await session.delete(s)
        return True
    return False
