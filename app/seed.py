"""Seed database with demo data. Run once for local dev."""

from __future__ import annotations

import asyncio

from sqlalchemy import select

from app.db import async_session_maker, init_db
from app.models.program import Program
from app.models.shortlist import Shortlist
from app.models.user import User
from app.services.application_service import create_application
from app.services.document_service import create_document, map_document_to_application


async def seed_async() -> None:
    await init_db()

    async with async_session_maker() as session:
        r = await session.execute(select(User))
        existing_user = r.scalar_one_or_none()

        if existing_user:
            # Ensure shortlist is populated for existing users (e.g. after adding Shortlist model)
            r = await session.execute(select(Program))
            programs = list(r.scalars().all())
            r = await session.execute(
                select(Shortlist).where(Shortlist.user_id == existing_user.id)
            )
            existing_shortlist = {s.program_id for s in r.scalars().all()}
            for p in programs:
                if p.id not in existing_shortlist:
                    session.add(Shortlist(user_id=existing_user.id, program_id=p.id))
            await session.commit()
            print("Ensured shortlist for existing user.")
            return

        # Create demo user
        user = User(
            email="demo@atlas.edu",
            full_name="Demo Student",
            display_name="Demo Student",
            role="student",
        )
        session.add(user)
        await session.flush()

        # Create demo programs
        programs_data = [
            (
                "MSc Computer Science",
                "ETH Zurich",
                "Switzerland",
                "Computer Science",
                "Fall 2026",
            ),
            (
                "MS Data Science",
                "Stanford University",
                "USA",
                "Data Science",
                "Fall 2026",
            ),
            (
                "MSc AI",
                "University of Edinburgh",
                "UK",
                "Artificial Intelligence",
                "Fall 2026",
            ),
        ]
        programs = []
        for name, uni, country, major, intake in programs_data:
            p = Program(
                name=name,
                university=uni,
                country=country,
                major=major,
                intake_term=intake,
            )
            session.add(p)
            await session.flush()
            programs.append(p)

        # Add all programs to user's shortlist (Track Application uses shortlist)
        for p in programs:
            session.add(Shortlist(user_id=user.id, program_id=p.id))

        # Create applications for first two programs
        app1 = await create_application(session, user.id, programs[0].id)
        app2 = await create_application(session, user.id, programs[1].id)
        app1.status = "in_progress"
        app2.status = "not_started"

        # Create demo documents (metadata only - no real files for seed)
        doc_cv = await create_document(
            session,
            user.id,
            "cv",
            "uploads/demo/cv_v1.pdf",
            "CV_2026.pdf",
            1024,
            "Resume",
            "local",
            None,
            "application/pdf",
        )
        doc_sop = await create_document(
            session,
            user.id,
            "sop",
            "uploads/demo/sop_v1.pdf",
            "SOP_ETH.pdf",
            2048,
            "Statement of Purpose",
            "local",
            None,
            "application/pdf",
        )

        # Map documents to first application
        await map_document_to_application(session, app1.id, doc_cv.id, user.id, "cv")
        await map_document_to_application(
            session, app1.id, doc_sop.id, user.id, "personal_statement"
        )

        await session.commit()
        print(
            "Seeded: 1 user, 3 programs (in shortlist), 2 applications, 2 documents, 2 doc-app mappings."
        )


def run_seed():
    asyncio.run(seed_async())


if __name__ == "__main__":
    run_seed()
