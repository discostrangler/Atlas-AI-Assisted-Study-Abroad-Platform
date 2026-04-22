"""Seed realistic recruiter↔student interaction data for the demo.

Creates (or refreshes) a set of demo students who all apply to the SAME
program(s) owned by an existing recruiter, each with a different
`Application.status` / `decision_outcome`. This lets the recruiter UI
(Inbox, Applicant detail, Dashboard) showcase the full pipeline with one
command.

Usage:
    python manage.py seed_demo_interactions
    python manage.py seed_demo_interactions --reset
    python manage.py seed_demo_interactions --recruiter-email alice@example.com

All demo emails are namespaced under `@atlas.demo` so `--reset` can cleanly
wipe the fixture without touching real users.
"""
from __future__ import annotations

from dataclasses import dataclass

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import (
    AccountProfile,
    RecruiterProfile,
    StudentProfile,
    UserRole,
)
from apps.tracking.models import (
    Application,
    ApplicationRubricScore,
    ApplicationStatus,
    DecisionOutcome,
    Program,
)


User = get_user_model()


DEMO_EMAIL_DOMAIN = "atlas.demo"
DEMO_PASSWORD = "demopass123"  # all demo users share this password for easy testing


@dataclass(frozen=True)
class StudentSeed:
    email_local: str
    full_name: str
    citizenship: str
    current_education: str
    target_country: str
    target_degrees: tuple
    gpa: str
    toefl: int | None
    ielts: float | None
    prior_school: str


@dataclass(frozen=True)
class ApplicationSeed:
    student_email_local: str
    status: str
    decision_outcome: str | None  # only for status=decision
    completeness_pct: int
    lor_received: int
    lor_required: int
    internal_notes: str
    rubric_scores: dict  # {key: score}


STUDENTS: list[StudentSeed] = [
    StudentSeed(
        email_local="mia.chen",
        full_name="Mia Chen",
        citizenship="China",
        current_education="Bachelors",
        target_country="United States",
        target_degrees=("Masters",),
        gpa="3.92",
        toefl=112,
        ielts=None,
        prior_school="Tsinghua University",
    ),
    StudentSeed(
        email_local="rahul.verma",
        full_name="Rahul Verma",
        citizenship="India",
        current_education="Bachelors",
        target_country="United States",
        target_degrees=("Masters", "PhD"),
        gpa="3.78",
        toefl=108,
        ielts=None,
        prior_school="IIT Bombay",
    ),
    StudentSeed(
        email_local="sofia.martinez",
        full_name="Sofía Martínez",
        citizenship="Mexico",
        current_education="Bachelors",
        target_country="United States",
        target_degrees=("Masters",),
        gpa="3.65",
        toefl=None,
        ielts=7.5,
        prior_school="Tec de Monterrey",
    ),
    StudentSeed(
        email_local="leo.okafor",
        full_name="Leo Okafor",
        citizenship="Nigeria",
        current_education="Bachelors",
        target_country="United Kingdom",
        target_degrees=("Masters",),
        gpa="3.55",
        toefl=None,
        ielts=7.0,
        prior_school="University of Lagos",
    ),
    StudentSeed(
        email_local="hana.kim",
        full_name="Hana Kim",
        citizenship="South Korea",
        current_education="Bachelors",
        target_country="United States",
        target_degrees=("Masters",),
        gpa="3.84",
        toefl=110,
        ielts=None,
        prior_school="Seoul National University",
    ),
    StudentSeed(
        email_local="diego.alvarez",
        full_name="Diego Álvarez",
        citizenship="Argentina",
        current_education="Bachelors",
        target_country="United States",
        target_degrees=("Masters",),
        gpa="3.40",
        toefl=95,
        ielts=None,
        prior_school="Universidad de Buenos Aires",
    ),
    StudentSeed(
        email_local="aisha.rahman",
        full_name="Aisha Rahman",
        citizenship="Bangladesh",
        current_education="Bachelors",
        target_country="Canada",
        target_degrees=("Masters",),
        gpa="3.88",
        toefl=115,
        ielts=None,
        prior_school="BUET",
    ),
]


# Program A: full pipeline — every status represented at least once.
PROGRAM_A_APPLICATIONS: list[ApplicationSeed] = [
    ApplicationSeed(
        student_email_local="mia.chen",
        status=ApplicationStatus.DECISION,
        decision_outcome=DecisionOutcome.ADMIT,
        completeness_pct=100,
        lor_received=3,
        lor_required=3,
        internal_notes="Strong research fit (CV highlights NLP internship). Committee unanimous admit.",
        rubric_scores={"research": 9.2, "sop": 8.8, "letters": 9.0, "academics": 9.4},
    ),
    ApplicationSeed(
        student_email_local="rahul.verma",
        status=ApplicationStatus.DECISION,
        decision_outcome=DecisionOutcome.WAITLIST,
        completeness_pct=100,
        lor_received=3,
        lor_required=3,
        internal_notes="Solid systems background but SOP narrower than our usual cohort. Hold for yield.",
        rubric_scores={"research": 7.8, "sop": 7.2, "letters": 8.0, "academics": 8.5},
    ),
    ApplicationSeed(
        student_email_local="sofia.martinez",
        status=ApplicationStatus.DECISION,
        decision_outcome=DecisionOutcome.REJECT,
        completeness_pct=100,
        lor_received=2,
        lor_required=3,
        internal_notes="Missing a third LOR and quantitative prep is light for our track.",
        rubric_scores={"research": 6.0, "sop": 7.0, "letters": 6.5, "academics": 6.8},
    ),
    ApplicationSeed(
        student_email_local="leo.okafor",
        status=ApplicationStatus.UNDER_REVIEW,
        decision_outcome=None,
        completeness_pct=100,
        lor_received=3,
        lor_required=3,
        internal_notes="Assigned to reviewer panel — follow up after Thursday meeting.",
        rubric_scores={"research": 7.4, "sop": 7.6, "letters": 7.8, "academics": 7.5},
    ),
    ApplicationSeed(
        student_email_local="hana.kim",
        status=ApplicationStatus.SUBMITTED,
        decision_outcome=None,
        completeness_pct=100,
        lor_received=3,
        lor_required=3,
        internal_notes="Just arrived in queue; schedule first-read this week.",
        rubric_scores={},
    ),
    ApplicationSeed(
        student_email_local="diego.alvarez",
        status=ApplicationStatus.IN_PROGRESS,
        decision_outcome=None,
        completeness_pct=60,
        lor_received=1,
        lor_required=3,
        internal_notes="Applicant still drafting SOP; reminded about deadline.",
        rubric_scores={},
    ),
    ApplicationSeed(
        student_email_local="aisha.rahman",
        status=ApplicationStatus.NOT_STARTED,
        decision_outcome=None,
        completeness_pct=10,
        lor_received=0,
        lor_required=3,
        internal_notes="Started profile, no materials uploaded yet.",
        rubric_scores={},
    ),
]


# Program B: smaller cross-over so the inbox also shows the same students
# applying to more than one program with different outcomes.
PROGRAM_B_APPLICATIONS: list[ApplicationSeed] = [
    ApplicationSeed(
        student_email_local="mia.chen",
        status=ApplicationStatus.UNDER_REVIEW,
        decision_outcome=None,
        completeness_pct=100,
        lor_received=3,
        lor_required=3,
        internal_notes="Top candidate from Program A also applied here — cross-committee visibility OK.",
        rubric_scores={"research": 9.0, "sop": 8.6, "letters": 9.0, "academics": 9.2},
    ),
    ApplicationSeed(
        student_email_local="rahul.verma",
        status=ApplicationStatus.DECISION,
        decision_outcome=DecisionOutcome.ADMIT,
        completeness_pct=100,
        lor_received=3,
        lor_required=3,
        internal_notes="Admit for this track — stronger fit than the sibling program.",
        rubric_scores={"research": 8.2, "sop": 8.4, "letters": 8.2, "academics": 8.6},
    ),
    ApplicationSeed(
        student_email_local="hana.kim",
        status=ApplicationStatus.DECISION,
        decision_outcome=DecisionOutcome.WAITLIST,
        completeness_pct=100,
        lor_received=3,
        lor_required=3,
        internal_notes="Cap-constrained; keep on waitlist.",
        rubric_scores={"research": 7.9, "sop": 8.0, "letters": 8.1, "academics": 8.4},
    ),
    ApplicationSeed(
        student_email_local="leo.okafor",
        status=ApplicationStatus.SUBMITTED,
        decision_outcome=None,
        completeness_pct=100,
        lor_received=3,
        lor_required=3,
        internal_notes="Incoming — not yet assigned to a reviewer.",
        rubric_scores={},
    ),
]


RUBRIC_LABELS = {
    "research": ("Research potential", 30),
    "sop": ("Statement of purpose", 20),
    "letters": ("Letters of recommendation", 20),
    "academics": ("Academic record", 30),
}


class Command(BaseCommand):
    help = "Seed demo students + applications across the same program(s) with varied statuses."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Delete previously-seeded demo users and applications before re-seeding.",
        )
        parser.add_argument(
            "--recruiter-email",
            default=None,
            help=(
                "Email of an existing recruiter that should own the demo programs. "
                "Defaults to the first recruiter in the DB (or creates demo.recruiter@atlas.demo)."
            ),
        )

    def handle(self, *args, **options):
        reset = options["reset"]
        recruiter_email = (options.get("recruiter_email") or "").strip().lower() or None

        with transaction.atomic():
            if reset:
                self._reset_demo_data()

            recruiter_user = self._resolve_recruiter(recruiter_email)
            program_a = self._ensure_program(
                recruiter_user,
                name="MS in Computer Science — Demo Track A",
                major="Computer Science",
                city="Ann Arbor",
                country="United States",
                tuition=58000,
                living_cost=18000,
                deadline="2026-01-15",
            )
            program_b = self._ensure_program(
                recruiter_user,
                name="MS in Data Science — Demo Track B",
                major="Data Science",
                city="Ann Arbor",
                country="United States",
                tuition=56000,
                living_cost=18000,
                deadline="2026-02-01",
            )

            students = {s.email_local: self._ensure_student(s) for s in STUDENTS}

            created_a = [
                self._ensure_application(students[seed.student_email_local], program_a, seed, recruiter_user)
                for seed in PROGRAM_A_APPLICATIONS
            ]
            created_b = [
                self._ensure_application(students[seed.student_email_local], program_b, seed, recruiter_user)
                for seed in PROGRAM_B_APPLICATIONS
            ]

        self.stdout.write(self.style.SUCCESS(
            f"Seeded recruiter={recruiter_user.email} "
            f"programs=[{program_a.id}, {program_b.id}] "
            f"applications={len(created_a) + len(created_b)} "
            f"students={len(students)}"
        ))
        self.stdout.write(
            f"Demo login password for every seeded user: {DEMO_PASSWORD!r}"
        )

    def _resolve_recruiter(self, recruiter_email: str | None):
        if recruiter_email:
            user = User.objects.filter(email__iexact=recruiter_email).first()
            if not user:
                raise SystemExit(
                    f"No user with email {recruiter_email!r} — pass --recruiter-email of an existing recruiter."
                )
            return user

        existing = (
            AccountProfile.objects.select_related("user")
            .filter(role=UserRole.RECRUITER)
            .order_by("id")
            .first()
        )
        if existing:
            return existing.user

        return self._create_default_demo_recruiter()

    def _create_default_demo_recruiter(self):
        email = f"demo.recruiter@{DEMO_EMAIL_DOMAIN}"
        user = User.objects.create(
            username=email,
            email=email,
            first_name="Demo",
            last_name="Recruiter",
        )
        user.set_password(DEMO_PASSWORD)
        user.save(update_fields=["password"])
        account = AccountProfile.objects.create(
            user=user,
            role=UserRole.RECRUITER,
            full_name="Demo Recruiter",
        )
        RecruiterProfile.objects.create(
            account=account,
            university_name="Atlas Demo University",
            job_title="Director of Graduate Admissions",
            department="Graduate School",
            work_email=email,
        )
        self.stdout.write(self.style.WARNING(
            f"No recruiter found; created {email} (password {DEMO_PASSWORD!r})"
        ))
        return user

    def _ensure_program(self, recruiter_user, *, name, major, city, country, tuition, living_cost, deadline):
        recruiter_profile = RecruiterProfile.objects.filter(account__user=recruiter_user).first()
        university = (
            recruiter_profile.university_name
            if recruiter_profile and recruiter_profile.university_name
            else "Atlas Demo University"
        )
        listing_details = self._listing_details_for(name, major, deadline, tuition, living_cost)
        program, created = Program.objects.get_or_create(
            name=name,
            university=university,
            defaults={
                "created_by": recruiter_user,
                "country": country,
                "city": city,
                "major": major,
                "degree_level": "Masters",
                "tuition": tuition,
                "living_cost": living_cost,
                "duration": "2 years",
                "intake_term": "Fall 2026",
                "deadline": deadline,
                "ranking_band": "Top 50",
                "scholarship": True,
                "internship": True,
                "min_gpa": 3.3,
                "english_requirement": "TOEFL 100+ / IELTS 7.0+",
                "eligible": True,
                "is_active": True,
                "listing_details": listing_details,
            },
        )
        # Always point program at the recruiter so the inbox filter picks it up.
        update_fields = []
        if program.created_by_id != recruiter_user.id:
            program.created_by = recruiter_user
            update_fields.append("created_by")
        # Refresh listing_details when the existing row is empty or missing the
        # recruiter-editor keys, so a reseed upgrades old demo rows in place.
        needs_details_refresh = (
            not isinstance(program.listing_details, dict)
            or not program.listing_details
            or "programDescription" not in program.listing_details
        )
        if needs_details_refresh:
            program.listing_details = listing_details
            update_fields.append("listing_details")
        if update_fields:
            program.save(update_fields=update_fields)
        if created:
            self.stdout.write(f"created program {program.id}: {program.name}")
        else:
            self.stdout.write(f"reused program {program.id}: {program.name}")
        return program

    def _listing_details_for(self, name: str, major: str, deadline: str, tuition: int, living_cost: int) -> dict:
        """Realistic recruiter-editor payload so the demo programs open fully
        populated in `/programs/<id>` instead of presenting a blank editor."""
        return {
            "listingStatus": "live",
            "visibilityLabel": "Public",
            "programDescription": (
                f"{name} is a research-forward two-year program in {major}. Students "
                "pick a concentration in their second term and graduate with a capstone "
                "project matched to a faculty lab."
            ),
            "researchTags": "Machine Learning, Systems, NLP, HCI, Responsible AI",
            "websiteUrl": "https://example.edu/demo-track",
            "priorDegree": "Bachelor's in Computer Science, Math, or a related field",
            "acceptableMajors": "CS, EECS, Applied Math, Statistics, Physics",
            "greGeneral": "Optional (not reviewed)",
            "greSubject": "Not required",
            "toeflMin": "100",
            "ieltsMin": "7.0",
            "englishExemption": "Waived for applicants whose Bachelor's was taught fully in English.",
            "deadlinesText": (
                f"Priority deadline: {deadline}\n"
                "Final deadline: Rolling until class fills\n"
                "Decisions released 6–8 weeks after submission."
            ),
            "documentsSectionText": (
                "Required: Official transcript, Statement of purpose (1 page), CV/resume, "
                "3 letters of recommendation, English test score.\n"
                "Optional: Research writing sample, portfolio link."
            ),
            "questionsSectionText": (
                "1. Why this program? (300 words, required)\n"
                "2. Will you require financial aid? (short answer, optional)\n"
                "3. Who at our department would you like to work with, and why? (200 words, optional)"
            ),
            "rubricResearch": 30,
            "rubricSop": 20,
            "rubricAcademic": 30,
            "rubricLor": 10,
            "rubricTests": 10,
            "feeAmount": "75",
            "feeWaiver": "Fee waived for McNair scholars and applicants from low-income backgrounds (request via contact email).",
            "funding": f"Scholarships covering up to 50% of the ${tuition:,} tuition are offered on a competitive basis.",
            "stipend": f"TA/RA stipend of $30,000 / year available for top applicants; cost-of-living estimate ${living_cost:,}.",
            "contactEmail": "grad-admissions@example.edu",
            "dgsName": "Dr. Demo Chair, Director of Graduate Studies",
            "coordinatorNote": "Questions about your application? Reach out to the graduate coordinator first.",
            "keyDatesText": (
                "Sep 1 – Application opens\n"
                f"{deadline} – Priority deadline\n"
                "Mar 15 – Decisions released\n"
                "Apr 15 – Reply-by date for admits"
            ),
            "complianceIntro": (
                "All applicants are reviewed under our holistic admissions policy and "
                "protected by the university's non-discrimination statement."
            ),
        }

    def _ensure_student(self, seed: StudentSeed):
        email = f"{seed.email_local}@{DEMO_EMAIL_DOMAIN}"
        user = User.objects.filter(email__iexact=email).first()
        first_name, _, last_name = seed.full_name.partition(" ")
        if user is None:
            user = User.objects.create(
                username=email,
                email=email,
                first_name=first_name,
                last_name=last_name or "",
            )
            user.set_password(DEMO_PASSWORD)
            user.save(update_fields=["password"])

        account, _ = AccountProfile.objects.get_or_create(
            user=user,
            defaults={"role": UserRole.STUDENT, "full_name": seed.full_name},
        )
        if account.role != UserRole.STUDENT:
            account.role = UserRole.STUDENT
            account.save(update_fields=["role"])
        if account.full_name != seed.full_name:
            account.full_name = seed.full_name
            account.save(update_fields=["full_name"])

        StudentProfile.objects.update_or_create(
            account=account,
            defaults={
                "citizenship": seed.citizenship,
                "current_education": seed.current_education,
                "target_country": seed.target_country,
                "target_degrees": list(seed.target_degrees),
            },
        )
        return user

    def _build_applicant_snapshot(self, student_user, seed_student: StudentSeed, app_seed: ApplicationSeed) -> dict:
        rubric_criteria = [
            {
                "key": key,
                "label": RUBRIC_LABELS[key][0],
                "weightPct": RUBRIC_LABELS[key][1],
                "score": app_seed.rubric_scores.get(key),
            }
            for key in RUBRIC_LABELS
        ]
        documents = [
            {"id": "transcript", "label": "Official transcript", "required": True,
             "status": "uploaded" if app_seed.completeness_pct >= 60 else "missing"},
            {"id": "sop", "label": "Statement of purpose", "required": True,
             "status": "uploaded" if app_seed.completeness_pct >= 60 else "missing"},
            {"id": "cv", "label": "CV / résumé", "required": True,
             "status": "uploaded" if app_seed.completeness_pct >= 40 else "missing"},
            {"id": "english", "label": "English test score", "required": True,
             "status": "uploaded" if (seed_student.toefl or seed_student.ielts) else "missing"},
        ]
        lors = [
            {
                "id": f"lor-{i + 1}",
                "name": f"Prof. Recommender {i + 1}",
                "affiliation": seed_student.prior_school,
                "status": "received" if i < app_seed.lor_received else "pending",
                "submittedAt": "2025-11-15" if i < app_seed.lor_received else None,
            }
            for i in range(max(app_seed.lor_required, app_seed.lor_received))
        ]
        questions = [
            {
                "key": "why-program",
                "label": "Why this program?",
                "type": "Long answer",
                "required": True,
                "answer": (
                    f"I am drawn to the program because of its research depth and the opportunity to work with "
                    f"faculty on projects aligned with my background at {seed_student.prior_school}."
                ),
            },
            {
                "key": "funding",
                "label": "Will you require financial aid?",
                "type": "Short answer",
                "required": False,
                "answer": "Yes — applying for partial scholarship."
                          if seed_student.email_local in {"sofia.martinez", "diego.alvarez", "leo.okafor"}
                          else "No — self-funded.",
            },
        ]

        return {
            "country": seed_student.citizenship,
            "priorSchool": seed_student.prior_school,
            "priorDegree": f"B.S., {seed_student.prior_school}",
            "gpa": seed_student.gpa,
            "undergradGpa": seed_student.gpa,
            "residency": "intl",
            "citizenship": seed_student.citizenship,
            "toefl": seed_student.toefl,
            "ielts": seed_student.ielts,
            "completenessPct": app_seed.completeness_pct,
            "lorReceived": app_seed.lor_received,
            "lorRequired": app_seed.lor_required,
            "rubricCriteria": rubric_criteria,
            "rubricScore": self._weighted_rubric_total(app_seed.rubric_scores),
            "documents": documents,
            "lors": lors,
            "questions": questions,
            "assignedReaders": [],
        }

    def _weighted_rubric_total(self, scores: dict) -> float | None:
        if not scores:
            return None
        total = 0.0
        weight_used = 0
        for key, score in scores.items():
            weight = RUBRIC_LABELS[key][1]
            total += score * weight
            weight_used += weight
        if weight_used == 0:
            return None
        return round(total / weight_used, 2)

    def _ensure_application(self, student_user, program: Program, seed: ApplicationSeed, recruiter_user) -> Application:
        seed_student = next(s for s in STUDENTS if s.email_local == seed.student_email_local)
        snapshot = self._build_applicant_snapshot(student_user, seed_student, seed)

        app, created = Application.objects.get_or_create(
            user=student_user,
            program=program,
            defaults={
                "status": seed.status,
                "decision_outcome": seed.decision_outcome,
                "internal_notes": seed.internal_notes,
                "applicant_snapshot": snapshot,
                "reviewer": recruiter_user if seed.status in (
                    ApplicationStatus.UNDER_REVIEW,
                    ApplicationStatus.DECISION,
                ) else None,
            },
        )
        if not created:
            app.status = seed.status
            app.decision_outcome = seed.decision_outcome
            app.internal_notes = seed.internal_notes
            app.applicant_snapshot = snapshot
            app.reviewer = recruiter_user if seed.status in (
                ApplicationStatus.UNDER_REVIEW,
                ApplicationStatus.DECISION,
            ) else None
            app.save()

        ApplicationRubricScore.objects.filter(application=app, reviewer=recruiter_user).delete()
        for key, score in seed.rubric_scores.items():
            label, weight_pct = RUBRIC_LABELS[key]
            ApplicationRubricScore.objects.create(
                application=app,
                reviewer=recruiter_user,
                key=key,
                label=label,
                weight_pct=weight_pct,
                score=score,
            )
        return app

    def _reset_demo_data(self) -> None:
        demo_users = User.objects.filter(email__iendswith=f"@{DEMO_EMAIL_DOMAIN}")
        demo_student_ids = list(
            AccountProfile.objects.filter(user__in=demo_users, role=UserRole.STUDENT)
            .values_list("user_id", flat=True)
        )

        deleted_apps = Application.objects.filter(user_id__in=demo_student_ids).delete()[0]
        deleted_users = demo_users.filter(id__in=demo_student_ids).delete()[0]
        self.stdout.write(self.style.WARNING(
            f"reset: removed {deleted_apps} demo applications and {deleted_users} demo student users"
        ))
