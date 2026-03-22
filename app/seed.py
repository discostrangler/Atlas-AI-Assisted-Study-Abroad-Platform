"""Seed database with demo data. Run once for local dev."""
from __future__ import annotations

import asyncio

from sqlalchemy import select

from app.db import async_session_maker, init_db
from app.models.program import Program
from app.models.user import User
from app.services.application_service import create_application
from app.services.document_service import create_document, map_document_to_application


async def seed_async() -> None:
    await init_db()

    async with async_session_maker() as session:
        # Check if we already have users
        r = await session.execute(select(User))
        if r.scalars().first():
            print("Database already seeded. Skipping.")
            return

        # Create demo user
        user = User(email="demo@atlas.edu", display_name="Demo Student", role="student")
        session.add(user)
        await session.flush()

        # Create demo programs
        programs_data = [
            ("MSc Computer Science", "ETH Zurich", "Switzerland", "Computer Science", "Fall 2026"),
            ("MS Data Science", "Stanford University", "USA", "Data Science", "Fall 2026"),
            ("MSc AI", "University of Edinburgh", "UK", "Artificial Intelligence", "Fall 2026"),
        ]
        programs = []
        for name, uni, country, major, intake in programs_data:
            p = Program(name=name, university=uni, country=country, major=major, intake_term=intake)
            session.add(p)
            await session.flush()
            programs.append(p)

        # Create applications for first two programs
        app1 = await create_application(session, user.id, programs[0].id)
        app2 = await create_application(session, user.id, programs[1].id)
        app1.status = "in_progress"
        app2.status = "not_started"

        # Create demo documents (metadata only - no real files for seed)
        doc_cv = await create_document(
            session, user.id, "cv", "uploads/demo/cv_v1.pdf", "CV_2026.pdf", 1024, "Resume"
        )
        doc_sop = await create_document(
            session, user.id, "sop", "uploads/demo/sop_v1.pdf", "SOP_ETH.pdf", 2048, "Statement of Purpose"
        )

        # Map documents to first application
        await map_document_to_application(session, app1.id, doc_cv.id, user.id, "cv")
        await map_document_to_application(session, app1.id, doc_sop.id, user.id, "personal_statement")

        await session.commit()
        print("Seeded: 1 user, 3 programs, 2 applications, 2 documents, 2 doc-app mappings.")


def run_seed():
    asyncio.run(seed_async())


if __name__ == "__main__":
    run_seed()
