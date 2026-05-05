"""Django ORM service layer for tracking workflows."""
from __future__ import annotations

from datetime import timedelta
from decimal import Decimal, InvalidOperation
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from .models import (
    Application,
    ApplicationDocument,
    ApplicationStatus,
    DecisionOutcome,
    Document,
    DocumentVersion,
    Milestone,
    MilestoneStatus,
    Program,
    Shortlist,
    Task,
)

User = get_user_model()

DEFAULT_MILESTONES = {
    "Requirements": ["Gather transcripts", "Request recommendations", "Prepare CV"],
    "Preparation": ["Draft personal statement", "Tailor documents per program"],
    "Submission": ["Submit application", "Pay fees", "Send documents"],
    "Decision": ["Track decision", "Accept or decline offer"],
}
MILESTONE_DUE_DAY_OFFSETS = [14, 28, 42, 56]


def _coerce_min_gpa(value) -> Decimal:
    if value in (None, ""):
        return Decimal("0.00")
    try:
        parsed = Decimal(str(value))
    except (InvalidOperation, ValueError):
        return Decimal("0.00")
    if parsed < 0:
        return Decimal("0.00")
    if parsed > Decimal("10.00"):
        return Decimal("10.00")
    return parsed.quantize(Decimal("0.01"))


def milestone_due_date_for_order(base_dt, order: int):
    idx = order if 0 <= order < len(MILESTONE_DUE_DAY_OFFSETS) else len(MILESTONE_DUE_DAY_OFFSETS) - 1
    return base_dt + timedelta(days=MILESTONE_DUE_DAY_OFFSETS[idx])


def get_demo_user():
    user, _ = User.objects.get_or_create(
        id=settings.DEMO_USER_ID,
        defaults={
            "username": "demo",
            "email": "demo@atlas.edu",
            "first_name": "Demo",
            "last_name": "Student",
        },
    )
    return user


@transaction.atomic
def ensure_demo_data():
    user = get_demo_user()
    if Program.objects.count() == 0:
        Program.objects.bulk_create(
            [
                Program(name="MSc Computer Science", university="ETH Zurich", country="Switzerland", major="Computer Science", intake_term="Fall 2026"),
                Program(name="MS Data Science", university="Stanford University", country="USA", major="Data Science", intake_term="Fall 2026"),
                Program(name="MSc AI", university="University of Edinburgh", country="UK", major="Artificial Intelligence", intake_term="Fall 2026"),
            ]
        )

    for program in Program.objects.filter(is_active=True):
        Shortlist.objects.get_or_create(user=user, program=program)

    for program in Program.objects.filter(is_active=True).order_by("id")[:2]:
        application, created = Application.objects.get_or_create(user=user, program=program)
        if created:
            base_dt = application.created_at or timezone.now()
            for order, (name, task_names) in enumerate(DEFAULT_MILESTONES.items()):
                milestone = Milestone.objects.create(
                    application=application,
                    name=name,
                    order=order,
                    due_date=milestone_due_date_for_order(base_dt, order),
                )
                for task_order, task_name in enumerate(task_names):
                    Task.objects.create(milestone=milestone, name=task_name, order=task_order)

    if Document.objects.filter(user=user).count() == 0:
        doc_cv = create_document(user, "cv", "uploads/demo/cv_v1.pdf", "CV_2026.pdf", 1024, "Resume")
        doc_sop = create_document(user, "sop", "uploads/demo/sop_v1.pdf", "SOP_ETH.pdf", 2048, "Statement of Purpose")
        first_app = Application.objects.filter(user=user).order_by("id").first()
        if first_app:
            ApplicationDocument.objects.get_or_create(application=first_app, document=doc_cv, defaults={"requirement_type": "cv"})
            ApplicationDocument.objects.get_or_create(application=first_app, document=doc_sop, defaults={"requirement_type": "personal_statement"})
    return user


def compute_milestone_status(milestone: Milestone) -> str:
    tasks = list(milestone.tasks.all())
    if not tasks:
        return milestone.status
    completed = sum(1 for task in tasks if task.completed)
    if completed == 0:
        return MilestoneStatus.PENDING
    if completed == len(tasks):
        return MilestoneStatus.COMPLETED
    return MilestoneStatus.IN_PROGRESS


def refresh_milestone_statuses(application: Application):
    for milestone in application.milestones.all():
        new_status = compute_milestone_status(milestone)
        if milestone.status != new_status:
            milestone.status = new_status
            milestone.save(update_fields=["status", "updated_at"])


def list_applications(user):
    applications = list(
        Application.objects.filter(user=user)
        .select_related("program")
        .prefetch_related("milestones__tasks", "document_mappings")
        .order_by("-updated_at")
    )
    for application in applications:
        refresh_milestone_statuses(application)
    return applications


def get_application(user, application_id: int):
    application = (
        Application.objects.filter(user=user, id=application_id)
        .select_related("program")
        .prefetch_related("milestones__tasks", "document_mappings__document", "document_mappings__document_version")
        .first()
    )
    if application:
        refresh_milestone_statuses(application)
    return application


@transaction.atomic
def create_application(user, program_id: int):
    program = Program.objects.filter(id=program_id, is_active=True).first()
    if not program:
        raise ValueError("Program not found")
    if Application.objects.filter(user=user, program_id=program_id).exists():
        raise ValueError("Application for this program already exists")
    application = Application.objects.create(user=user, program_id=program_id)
    base_dt = application.created_at or timezone.now()
    for order, (name, task_names) in enumerate(DEFAULT_MILESTONES.items()):
        milestone = Milestone.objects.create(
            application=application,
            name=name,
            order=order,
            due_date=milestone_due_date_for_order(base_dt, order),
        )
        for task_order, task_name in enumerate(task_names):
            Task.objects.create(milestone=milestone, name=task_name, order=task_order)
    return application


def update_application_status(user, application_id: int, status: str):
    application = Application.objects.filter(user=user, id=application_id).first()
    if not application:
        return None
    application.status = status
    application.save(update_fields=["status", "updated_at"])
    return application


def set_application_recruiter_decision(
    application_id: int,
    decision: str,
    reviewer=None,
) -> Application | None:
    """Set final outcome + status; if reviewer is given, assign it in the same write."""
    if decision not in DecisionOutcome.values:
        raise ValueError(f"Invalid decision: {decision}")
    with transaction.atomic():
        application = Application.objects.filter(id=application_id).first()
        if not application:
            return None
        application.status = ApplicationStatus.DECISION
        application.decision_outcome = decision
        update_fields = ["status", "decision_outcome", "updated_at"]
        if reviewer is not None:
            application.reviewer = reviewer
            update_fields.append("reviewer")
        application.save(update_fields=update_fields)
    return application


def update_milestone_status(user, milestone_id: int, status: str):
    milestone = Milestone.objects.filter(id=milestone_id, application__user=user).first()
    if not milestone:
        return None
    milestone.status = status
    milestone.save(update_fields=["status", "updated_at"])
    if status == MilestoneStatus.COMPLETED:
        milestone.tasks.update(completed=True, completed_at=timezone.now())
    return milestone


def toggle_task(user, task_id: int):
    task = Task.objects.filter(id=task_id, milestone__application__user=user).select_related("milestone").first()
    if not task:
        return None
    task.completed = not task.completed
    task.completed_at = timezone.now() if task.completed else None
    task.save(update_fields=["completed", "completed_at"])
    milestone = task.milestone
    milestone.status = compute_milestone_status(milestone)
    milestone.save(update_fields=["status", "updated_at"])
    return task


def list_programs(include_inactive: bool = False):
    queryset = Program.objects.all()
    if not include_inactive:
        queryset = queryset.filter(is_active=True)
    return list(queryset.order_by("name"))


def list_shortlisted_programs(user):
    return list(Program.objects.filter(shortlist_items__user=user, is_active=True).order_by("name"))


def list_programs_not_in_shortlist(user):
    shortlisted_ids = Shortlist.objects.filter(user=user).values_list("program_id", flat=True)
    return list(Program.objects.filter(is_active=True).exclude(id__in=shortlisted_ids).order_by("name"))


def add_to_shortlist(user, program_id: int) -> bool:
    if not Program.objects.filter(id=program_id, is_active=True).exists():
        raise ValueError("Program not found")
    _, created = Shortlist.objects.get_or_create(user=user, program_id=program_id)
    return created


def remove_from_shortlist(user, program_id: int) -> bool:
    deleted, _ = Shortlist.objects.filter(user=user, program_id=program_id).delete()
    return bool(deleted)


def create_program(
    *,
    created_by,
    name: str,
    university: str,
    country: str = "",
    city: str = "",
    major: str = "",
    degree_level: str = "Masters",
    tuition: int = 0,
    living_cost: int = 0,
    duration: str = "",
    intake_term: str = "",
    deadline: str = "",
    ranking_band: str = "",
    scholarship: bool = False,
    internship: bool = False,
    min_gpa=0,
    english_requirement: str = "",
    eligible: bool = True,
    listing_details: dict | None = None,
):
    return Program.objects.create(
        created_by=created_by,
        name=name.strip(),
        university=university.strip(),
        country=(country or "").strip(),
        city=(city or "").strip(),
        major=(major or "").strip(),
        degree_level=(degree_level or "Masters").strip(),
        tuition=max(int(tuition or 0), 0),
        living_cost=max(int(living_cost or 0), 0),
        duration=(duration or "").strip(),
        intake_term=(intake_term or "").strip(),
        deadline=(deadline or "").strip(),
        ranking_band=(ranking_band or "").strip(),
        scholarship=bool(scholarship),
        internship=bool(internship),
        min_gpa=_coerce_min_gpa(min_gpa),
        english_requirement=(english_requirement or "").strip(),
        eligible=bool(eligible),
        is_active=True,
        listing_details=dict(listing_details) if isinstance(listing_details, dict) else {},
    )


def update_program(
    program: Program,
    *,
    name: str | None = None,
    university: str | None = None,
    country: str | None = None,
    city: str | None = None,
    major: str | None = None,
    degree_level: str | None = None,
    tuition: int | None = None,
    living_cost: int | None = None,
    duration: str | None = None,
    intake_term: str | None = None,
    deadline: str | None = None,
    ranking_band: str | None = None,
    scholarship: bool | None = None,
    internship: bool | None = None,
    min_gpa=None,
    english_requirement: str | None = None,
    eligible: bool | None = None,
    is_active: bool | None = None,
    listing_details: dict | None = None,
) -> Program:
    if name is not None:
        program.name = name.strip()
    if university is not None:
        program.university = university.strip()
    if country is not None:
        program.country = country.strip()
    if city is not None:
        program.city = city.strip()
    if major is not None:
        program.major = major.strip()
    if degree_level is not None:
        program.degree_level = degree_level.strip() or "Masters"
    if tuition is not None:
        program.tuition = max(int(tuition), 0)
    if living_cost is not None:
        program.living_cost = max(int(living_cost), 0)
    if duration is not None:
        program.duration = duration.strip()
    if intake_term is not None:
        program.intake_term = intake_term.strip()
    if deadline is not None:
        program.deadline = deadline.strip()
    if ranking_band is not None:
        program.ranking_band = ranking_band.strip()
    if scholarship is not None:
        program.scholarship = bool(scholarship)
    if internship is not None:
        program.internship = bool(internship)
    if min_gpa is not None:
        program.min_gpa = _coerce_min_gpa(min_gpa)
    if english_requirement is not None:
        program.english_requirement = english_requirement.strip()
    if eligible is not None:
        program.eligible = bool(eligible)
    if is_active is not None:
        program.is_active = bool(is_active)
    if listing_details is not None:
        program.listing_details = dict(listing_details) if isinstance(listing_details, dict) else {}
    program.save()
    return program


def deactivate_program(program: Program) -> Program:
    program.is_active = False
    program.save(update_fields=["is_active"])
    return program


def list_documents(user):
    documents = list(
        Document.objects.filter(user=user)
        .prefetch_related("versions", "application_mappings__application__program")
        .order_by("-updated_at")
    )
    for document in documents:
        for version in document.versions.all():
            version.size_kb = round(((version.file_size or 0) / 1024), 1)
            version.created_label = version.created_at.strftime("%Y-%m-%d") if version.created_at else ""
    return documents


def get_document(document_id: int, user):
    return Document.objects.filter(id=document_id, user=user).prefetch_related("versions", "application_mappings").first()


def get_document_by_type(user, doc_type: str):
    """Get existing document by user and doc_type (case-insensitive)."""
    norm = (doc_type or "").strip().lower()
    if not norm:
        return None
    return Document.objects.filter(user=user, doc_type__iexact=norm).first()


def create_document(user, doc_type: str, file_path: str, file_name: str | None = None, file_size: int | None = None, label: str | None = None):
    document = Document.objects.create(user=user, doc_type=doc_type, label=label or doc_type.upper())
    DocumentVersion.objects.create(
        document=document,
        version_number=1,
        file_path=file_path,
        file_name=file_name or "",
        file_size=file_size,
    )
    return document


def add_document_version(user, document_id: int, file_path: str, file_name: str | None = None, file_size: int | None = None, notes: str | None = None):
    document = get_document(document_id, user)
    if not document:
        return None
    latest = document.versions.first()
    next_version = latest.version_number + 1 if latest else 1
    return DocumentVersion.objects.create(
        document=document,
        version_number=next_version,
        file_path=file_path,
        file_name=file_name or "",
        file_size=file_size,
        notes=notes or "",
    )


def update_version_file_name(user, document_id: int, version_id: int, file_name: str) -> DocumentVersion | None:
    """Update file_name for a document version. Returns the version or None if not found."""
    version = (
        DocumentVersion.objects.filter(
            document_id=document_id,
            document__user=user,
            id=version_id,
        )
        .select_related("document")
        .first()
    )
    if not version:
        return None
    version.file_name = (file_name or "").strip() or version.file_name
    version.save(update_fields=["file_name"])
    return version


def delete_document_version(user, document_id: int, version_id: int) -> bool:
    """Delete a version. Returns False if not found or if it's the last version."""
    document = get_document(document_id, user)
    if not document:
        return False
    versions = list(document.versions.all())
    if len(versions) <= 1:
        return False
    target = next((v for v in versions if v.id == version_id), None)
    if not target:
        return False
    ApplicationDocument.objects.filter(document_version_id=version_id).update(document_version_id=None)
    target.delete()
    return True


def map_document_to_application(user, application_id: int, document_id: int, requirement_type: str | None = None, document_version_id: int | None = None):
    application = Application.objects.filter(id=application_id, user=user).first()
    document = Document.objects.filter(id=document_id, user=user).first()
    if not application or not document:
        return None
    document_version = None
    if document_version_id:
        document_version = DocumentVersion.objects.filter(id=document_version_id, document=document).first()
    mapping, created = ApplicationDocument.objects.get_or_create(
        application=application,
        document=document,
        defaults={"requirement_type": requirement_type or "", "document_version": document_version},
    )
    if not created and (requirement_type is not None or document_version is not None):
        if requirement_type is not None:
            mapping.requirement_type = requirement_type
        if document_version is not None:
            mapping.document_version = document_version
        mapping.save(update_fields=["requirement_type", "document_version"])
    return mapping


def unmap_document_from_application(user, mapping_id: int):
    deleted, _ = ApplicationDocument.objects.filter(id=mapping_id, application__user=user).delete()
    return bool(deleted)


def get_application_documents(user, application_id: int):
    return list(
        ApplicationDocument.objects.filter(application_id=application_id, application__user=user)
        .select_related("application__program", "document", "document_version")
        .prefetch_related("document__versions")
    )


def save_uploaded_file(file_obj, prefix: str) -> tuple[str, int]:
    upload_dir = Path(settings.UPLOAD_ROOT)
    upload_dir.mkdir(parents=True, exist_ok=True)
    target_path = upload_dir / prefix
    with target_path.open("wb") as handle:
        for chunk in file_obj.chunks():
            handle.write(chunk)
    return str(target_path), target_path.stat().st_size
