"""Seed database with richer demo data. Safe to rerun for local dev and demos."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.db import async_session_maker, init_db
from app.models.application import Application, ApplicationDocument, ApplicationStatus
from app.models.document import Document, DocumentVersion
from app.models.milestone import Milestone, MilestoneStatus, Task
from app.models.program import Program
from app.models.recruiter_profile import RecruiterProfile
from app.models.shortlist import Shortlist
from app.models.student_profile import StudentProfile
from app.models.user import User
from app.services.application_service import create_application


PROGRAMS_DATA = [
    {
        "name": "MSc Computer Science",
        "university": "ETH Zurich",
        "country": "Switzerland",
        "major": "Computer Science",
        "intake_term": "Fall 2026",
    },
    {
        "name": "MS Data Science",
        "university": "Stanford University",
        "country": "USA",
        "major": "Data Science",
        "intake_term": "Fall 2026",
    },
    {
        "name": "MSc AI",
        "university": "University of Edinburgh",
        "country": "UK",
        "major": "Artificial Intelligence",
        "intake_term": "Fall 2026",
    },
    {
        "name": "Master of Data Science",
        "university": "University of British Columbia",
        "country": "Canada",
        "major": "Data Science",
        "intake_term": "Fall 2026",
    },
    {
        "name": "MSc Computer Science",
        "university": "TU Delft",
        "country": "Netherlands",
        "major": "Computer Science",
        "intake_term": "Fall 2026",
    },
    {
        "name": "Master of Information Technology",
        "university": "University of Melbourne",
        "country": "Australia",
        "major": "Information Technology",
        "intake_term": "Spring 2027",
    },
    {
        "name": "MSc Computing (AI and ML)",
        "university": "Imperial College London",
        "country": "UK",
        "major": "Artificial Intelligence",
        "intake_term": "Fall 2026",
    },
    {
        "name": "MSc Business Analytics",
        "university": "National University of Singapore",
        "country": "Singapore",
        "major": "Business Analytics",
        "intake_term": "Fall 2026",
    },
]

APPLICATION_BLUEPRINTS = [
    {
        "program_key": ("MSc Computer Science", "ETH Zurich"),
        "status": ApplicationStatus.IN_PROGRESS,
        "notes": "Preparing final recommendation packets before the December deadline.",
        "days_until_due": [7, 28, 54, 110],
        "completed_tasks": 3,
    },
    {
        "program_key": ("MS Data Science", "Stanford University"),
        "status": ApplicationStatus.NOT_STARTED,
        "notes": "Researching tuition and visa timelines before committing to the application.",
        "days_until_due": [14, 35, 70, 130],
        "completed_tasks": 0,
    },
    {
        "program_key": ("Master of Data Science", "University of British Columbia"),
        "status": ApplicationStatus.SUBMITTED,
        "notes": "Application submitted. Waiting on the admissions office to confirm document receipt.",
        "days_until_due": [-45, -28, -10, 35],
        "completed_tasks": 8,
    },
    {
        "program_key": ("MSc AI", "University of Edinburgh"),
        "status": ApplicationStatus.DECISION,
        "notes": "Offer received with scholarship consideration pending final response.",
        "days_until_due": [-70, -55, -32, -3],
        "completed_tasks": 10,
    },
]

DOCUMENT_BLUEPRINTS = [
    {
        "doc_type": "cv",
        "label": "Resume",
        "versions": [
            {
                "file_path": "seed/demo-student/cv/atlas_resume_v1.pdf",
                "file_name": "Atlas_Resume_v1.pdf",
                "file_size": 128_000,
                "mime_type": "application/pdf",
            },
            {
                "file_path": "seed/demo-student/cv/atlas_resume_v2.pdf",
                "file_name": "Atlas_Resume_v2.pdf",
                "file_size": 136_000,
                "mime_type": "application/pdf",
                "notes": "Updated research section and project links.",
            },
        ],
    },
    {
        "doc_type": "sop",
        "label": "Statement of Purpose",
        "versions": [
            {
                "file_path": "seed/demo-student/sop/sop_general_v1.pdf",
                "file_name": "Statement_of_Purpose_v1.pdf",
                "file_size": 212_000,
                "mime_type": "application/pdf",
            },
            {
                "file_path": "seed/demo-student/sop/sop_general_v2.pdf",
                "file_name": "Statement_of_Purpose_v2.pdf",
                "file_size": 228_000,
                "mime_type": "application/pdf",
                "notes": "Tailored opening section for AI and data science programs.",
            },
        ],
    },
    {
        "doc_type": "transcript",
        "label": "Official Transcript",
        "versions": [
            {
                "file_path": "seed/demo-student/transcripts/ubc_transcript.pdf",
                "file_name": "UBC_Transcript.pdf",
                "file_size": 440_000,
                "mime_type": "application/pdf",
            }
        ],
    },
    {
        "doc_type": "recommendation",
        "label": "Recommendation Packet",
        "versions": [
            {
                "file_path": "seed/demo-student/recommendations/recommendation_packet.pdf",
                "file_name": "Recommendation_Packet.pdf",
                "file_size": 302_000,
                "mime_type": "application/pdf",
            }
        ],
    },
    {
        "doc_type": "test_score",
        "label": "IELTS Score Report",
        "versions": [
            {
                "file_path": "seed/demo-student/test-scores/ielts_score_report.pdf",
                "file_name": "IELTS_Score_Report.pdf",
                "file_size": 156_000,
                "mime_type": "application/pdf",
            }
        ],
    },
    {
        "doc_type": "portfolio",
        "label": "Project Portfolio",
        "versions": [
            {
                "file_path": "seed/demo-student/portfolio/project_portfolio.pdf",
                "file_name": "Project_Portfolio.pdf",
                "file_size": 510_000,
                "mime_type": "application/pdf",
            }
        ],
    },
]

DOCUMENT_APPLICATION_MAPPINGS = [
    (("MSc Computer Science", "ETH Zurich"), "cv", "cv"),
    (("MSc Computer Science", "ETH Zurich"), "sop", "personal_statement"),
    (("MSc Computer Science", "ETH Zurich"), "transcript", "transcript"),
    (("MS Data Science", "Stanford University"), "cv", "cv"),
    (("MS Data Science", "Stanford University"), "recommendation", "recommendation"),
    (("Master of Data Science", "University of British Columbia"), "cv", "cv"),
    (("Master of Data Science", "University of British Columbia"), "sop", "personal_statement"),
    (("Master of Data Science", "University of British Columbia"), "transcript", "transcript"),
    (("Master of Data Science", "University of British Columbia"), "test_score", "english_proficiency"),
    (("MSc AI", "University of Edinburgh"), "cv", "cv"),
    (("MSc AI", "University of Edinburgh"), "sop", "personal_statement"),
    (("MSc AI", "University of Edinburgh"), "portfolio", "portfolio"),
]


def _program_key(name: str, university: str) -> tuple[str, str]:
    return (name.strip(), university.strip())


def _storage_provider() -> str:
    return "supabase" if settings.storage_backend == "supabase" else "local"


def _storage_bucket() -> str | None:
    return settings.supabase_storage_bucket if settings.storage_backend == "supabase" else None


async def _get_or_create_user(
    session: AsyncSession,
    *,
    email: str,
    full_name: str,
    display_name: str,
    role: str,
) -> User:
    result = await session.execute(select(User).where(User.email == email.strip().lower()))
    user = result.scalar_one_or_none()
    if user is None:
        user = User(
            email=email,
            full_name=full_name,
            display_name=display_name,
            role=role,
        )
        session.add(user)
        await session.flush()
        return user

    user.full_name = full_name
    user.display_name = display_name
    user.role = role
    user.is_active = True
    await session.flush()
    return user


async def _ensure_student_profile(session: AsyncSession, user_id: int) -> None:
    result = await session.execute(
        select(StudentProfile).where(StudentProfile.user_id == user_id)
    )
    profile = result.scalar_one_or_none()
    if profile is None:
        profile = StudentProfile(user_id=user_id)
        session.add(profile)

    profile.citizenship = "canada"
    profile.current_education = "BSc Computer Science, University of British Columbia"
    profile.target_degree = "master"
    profile.target_country = "uk"
    await session.flush()


async def _ensure_recruiter_profile(session: AsyncSession, user_id: int) -> None:
    result = await session.execute(
        select(RecruiterProfile).where(RecruiterProfile.user_id == user_id)
    )
    profile = result.scalar_one_or_none()
    if profile is None:
        profile = RecruiterProfile(user_id=user_id, university_name="Atlas Global")
        session.add(profile)

    profile.university_name = "Atlas Global Graduate Admissions"
    profile.job_title = "Regional Admissions Manager"
    profile.department = "International Graduate Programs"
    profile.work_email = "admissions@atlasglobal.edu"
    await session.flush()


async def _ensure_programs(session: AsyncSession) -> dict[tuple[str, str], Program]:
    result = await session.execute(select(Program))
    programs = {
        _program_key(program.name, program.university): program
        for program in result.scalars().all()
    }

    for data in PROGRAMS_DATA:
        key = _program_key(data["name"], data["university"])
        program = programs.get(key)
        if program is None:
            program = Program(**data)
            session.add(program)
            await session.flush()
            programs[key] = program
            continue

        program.country = data["country"]
        program.major = data["major"]
        program.intake_term = data["intake_term"]

    await session.flush()
    return programs


async def _ensure_shortlist(
    session: AsyncSession, user_id: int, program_ids: list[int]
) -> None:
    result = await session.execute(
        select(Shortlist).where(Shortlist.user_id == user_id)
    )
    existing = {item.program_id for item in result.scalars().all()}
    for program_id in program_ids:
        if program_id not in existing:
            session.add(Shortlist(user_id=user_id, program_id=program_id))

    await session.flush()


async def _ensure_application(
    session: AsyncSession,
    *,
    user_id: int,
    program_id: int,
    status: ApplicationStatus,
    notes: str,
    days_until_due: list[int],
    completed_tasks: int,
) -> Application:
    result = await session.execute(
        select(Application)
        .options(selectinload(Application.milestones).selectinload(Milestone.tasks))
        .where(Application.user_id == user_id, Application.program_id == program_id)
    )
    application = result.scalar_one_or_none()
    if application is None:
        application = await create_application(session, user_id, program_id)
        result = await session.execute(
            select(Application)
            .options(selectinload(Application.milestones).selectinload(Milestone.tasks))
            .where(Application.id == application.id)
        )
        application = result.scalar_one()

    application.status = status
    application.notes = notes

    ordered_milestones = sorted(application.milestones, key=lambda item: item.order)
    for index, milestone in enumerate(ordered_milestones):
        offset = days_until_due[index] if index < len(days_until_due) else days_until_due[-1]
        milestone.due_date = datetime.utcnow() + timedelta(days=offset)

    ordered_tasks = [
        task
        for milestone in ordered_milestones
        for task in sorted(milestone.tasks, key=lambda item: item.order)
    ]
    for index, task in enumerate(ordered_tasks):
        task.completed = index < completed_tasks
        task.completed_at = (
            datetime.utcnow() - timedelta(days=max(1, len(ordered_tasks) - index))
            if task.completed
            else None
        )
        if task.completed and not task.notes:
            task.notes = "Seeded demo progress entry."

    for milestone in ordered_milestones:
        total_tasks = len(milestone.tasks)
        completed_count = sum(1 for task in milestone.tasks if task.completed)
        if total_tasks == 0 or completed_count == 0:
            milestone.status = MilestoneStatus.PENDING
        elif completed_count == total_tasks:
            milestone.status = MilestoneStatus.COMPLETED
        else:
            milestone.status = MilestoneStatus.IN_PROGRESS

    await session.flush()
    return application


async def _ensure_document(
    session: AsyncSession,
    *,
    user_id: int,
    doc_type: str,
    label: str,
    versions: list[dict[str, object]],
) -> Document:
    result = await session.execute(
        select(Document).where(
            Document.user_id == user_id,
            Document.doc_type == doc_type,
            Document.label == label,
        )
    )
    document = result.scalar_one_or_none()

    if document is None:
        document = Document(
            user_id=user_id,
            doc_type=doc_type,
            label=label,
        )
        session.add(document)
        await session.flush()

    document.label = label
    await session.flush()

    version_result = await session.execute(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == document.id)
        .order_by(DocumentVersion.version_number.asc())
    )
    existing_versions = list(version_result.scalars().all())

    if not existing_versions and versions:
        first = versions[0]
        session.add(
            DocumentVersion(
                document_id=document.id,
                version_number=1,
                storage_provider=_storage_provider(),
                storage_bucket=_storage_bucket(),
                file_path=str(first["file_path"]),
                file_name=str(first["file_name"]),
                file_size=int(first["file_size"]),
                mime_type=str(first["mime_type"]),
                notes=(
                    str(first.get("notes"))
                    if first.get("notes") is not None
                    else None
                ),
            )
        )
        await session.flush()
        version_result = await session.execute(
            select(DocumentVersion)
            .where(DocumentVersion.document_id == document.id)
            .order_by(DocumentVersion.version_number.asc())
        )
        existing_versions = list(version_result.scalars().all())

    while len(existing_versions) < len(versions):
        version = versions[len(existing_versions)]
        session.add(
            DocumentVersion(
                document_id=document.id,
                version_number=len(existing_versions) + 1,
                storage_provider=_storage_provider(),
                storage_bucket=_storage_bucket(),
                file_path=str(version["file_path"]),
                file_name=str(version["file_name"]),
                file_size=int(version["file_size"]),
                mime_type=str(version["mime_type"]),
                notes=(
                    str(version.get("notes"))
                    if version.get("notes") is not None
                    else None
                ),
            )
        )
        await session.flush()
        version_result = await session.execute(
            select(DocumentVersion)
            .where(DocumentVersion.document_id == document.id)
            .order_by(DocumentVersion.version_number.asc())
        )
        existing_versions = list(version_result.scalars().all())

    return document


async def _ensure_application_document_mapping(
    session: AsyncSession,
    *,
    application_id: int,
    document_id: int,
    requirement_type: str,
) -> None:
    result = await session.execute(
        select(ApplicationDocument).where(
            ApplicationDocument.application_id == application_id,
            ApplicationDocument.document_id == document_id,
            ApplicationDocument.requirement_type == requirement_type,
        )
    )
    if result.scalar_one_or_none() is not None:
        return

    latest_version_result = await session.execute(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == document_id)
        .order_by(DocumentVersion.version_number.desc())
    )
    latest_version = latest_version_result.scalars().first()
    session.add(
        ApplicationDocument(
            application_id=application_id,
            document_id=document_id,
            document_version_id=latest_version.id if latest_version else None,
            requirement_type=requirement_type,
        )
    )
    await session.flush()


async def seed_async() -> None:
    await init_db()

    async with async_session_maker() as session:
        demo_user = await _get_or_create_user(
            session,
            email="demo@atlas.edu",
            full_name="Aarav Mehta",
            display_name="Aarav",
            role="student",
        )
        await _ensure_student_profile(session, demo_user.id)

        recruiter_user = await _get_or_create_user(
            session,
            email="recruiter@atlas.edu",
            full_name="Elena Ruiz",
            display_name="Elena",
            role="recruiter",
        )
        await _ensure_recruiter_profile(session, recruiter_user.id)

        programs = await _ensure_programs(session)
        shortlist_program_ids = [
            programs[blueprint["program_key"]].id for blueprint in APPLICATION_BLUEPRINTS
        ] + [
            programs[("MSc Computer Science", "TU Delft")].id,
            programs[("MSc Computing (AI and ML)", "Imperial College London")].id,
            programs[("MSc Business Analytics", "National University of Singapore")].id,
        ]
        await _ensure_shortlist(session, demo_user.id, shortlist_program_ids)

        applications: dict[tuple[str, str], Application] = {}
        for blueprint in APPLICATION_BLUEPRINTS:
            program = programs[blueprint["program_key"]]
            applications[blueprint["program_key"]] = await _ensure_application(
                session,
                user_id=demo_user.id,
                program_id=program.id,
                status=blueprint["status"],
                notes=blueprint["notes"],
                days_until_due=blueprint["days_until_due"],
                completed_tasks=blueprint["completed_tasks"],
            )

        documents: dict[str, Document] = {}
        for blueprint in DOCUMENT_BLUEPRINTS:
            documents[blueprint["doc_type"]] = await _ensure_document(
                session,
                user_id=demo_user.id,
                doc_type=blueprint["doc_type"],
                label=blueprint["label"],
                versions=blueprint["versions"],
            )

        for program_key, doc_type, requirement_type in DOCUMENT_APPLICATION_MAPPINGS:
            application = applications.get(program_key)
            document = documents.get(doc_type)
            if application is None or document is None:
                continue
            await _ensure_application_document_mapping(
                session,
                application_id=application.id,
                document_id=document.id,
                requirement_type=requirement_type,
            )

        await session.commit()

        counts = {}
        for label, model in (
            ("users", User),
            ("student_profiles", StudentProfile),
            ("recruiter_profiles", RecruiterProfile),
            ("programs", Program),
            ("shortlist", Shortlist),
            ("applications", Application),
            ("documents", Document),
            ("document_versions", DocumentVersion),
            ("application_documents", ApplicationDocument),
            ("milestones", Milestone),
            ("tasks", Task),
        ):
            result = await session.execute(select(model))
            counts[label] = len(result.scalars().all())

        print(
            "Seeded demo data:",
            ", ".join(f"{label}={value}" for label, value in counts.items()),
        )


def run_seed() -> None:
    asyncio.run(seed_async())


if __name__ == "__main__":
    run_seed()
