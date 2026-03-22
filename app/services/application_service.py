"""Application, milestone, and task service logic."""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.application import Application, ApplicationStatus
from app.models.milestone import Milestone, MilestoneStatus, Task
from app.models.program import Program


async def list_applications(session: AsyncSession, user_id: int) -> list[Application]:
    """List all applications for a user."""
    result = await session.execute(
        select(Application)
        .options(selectinload(Application.program), selectinload(Application.milestones))
        .where(Application.user_id == user_id)
        .order_by(Application.updated_at.desc())
    )
    return list(result.scalars().all())


async def get_application(
    session: AsyncSession, application_id: int, user_id: int
) -> Application | None:
    """Get a single application with milestones and tasks."""
    result = await session.execute(
        select(Application)
        .options(
            selectinload(Application.program),
            selectinload(Application.milestones).selectinload(Milestone.tasks),
            selectinload(Application.document_mappings),
        )
        .where(Application.id == application_id, Application.user_id == user_id)
    )
    return result.scalar_one_or_none()


async def create_application(
    session: AsyncSession, user_id: int, program_id: int
) -> Application:
    """Create an application and default milestones."""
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
            "Requirements": ["Gather transcripts", "Request recommendations", "Prepare CV"],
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
) -> Application | None:
    """Update application status."""
    result = await session.execute(
        select(Application).where(
            Application.id == application_id, Application.user_id == user_id
        )
    )
    app = result.scalar_one_or_none()
    if app:
        app.status = status
        await session.flush()
        await session.refresh(app)
    return app


async def update_milestone_status(
    session: AsyncSession,
    milestone_id: int,
    user_id: int,
    status: MilestoneStatus,
) -> Milestone | None:
    """Update milestone status. Verifies user owns the application."""
    result = await session.execute(
        select(Milestone)
        .join(Application)
        .where(Milestone.id == milestone_id, Application.user_id == user_id)
        .options(selectinload(Milestone.tasks))
    )
    m = result.scalar_one_or_none()
    if m:
        m.status = status
        await session.flush()
        await session.refresh(m)
    return m


async def toggle_task(
    session: AsyncSession, task_id: int, user_id: int
) -> Task | None:
    """Toggle task completion. Verifies user owns the application."""
    result = await session.execute(
        select(Task)
        .join(Milestone)
        .join(Application)
        .where(Task.id == task_id, Application.user_id == user_id)
    )
    t = result.scalar_one_or_none()
    if t:
        t.completed = not t.completed
        t.completed_at = datetime.utcnow() if t.completed else None
        await session.flush()
        await session.refresh(t)
    return t


async def list_programs(session: AsyncSession) -> list[Program]:
    """List programs (for demo - no shortlist filter yet)."""
    result = await session.execute(select(Program).order_by(Program.name))
    return list(result.scalars().all())
