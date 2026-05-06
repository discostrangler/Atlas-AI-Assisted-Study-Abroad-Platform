from __future__ import annotations

from django.conf import settings
from django.db import models


class Program(models.Model):
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_programs",
    )
    name = models.CharField(max_length=255)
    university = models.CharField(max_length=255)
    country = models.CharField(max_length=100, blank=True)
    city = models.CharField(max_length=100, blank=True)
    major = models.CharField(max_length=255, blank=True)
    degree_level = models.CharField(max_length=50, blank=True, default="Masters")
    tuition = models.PositiveIntegerField(default=0)
    living_cost = models.PositiveIntegerField(default=0)
    travel_cost = models.PositiveIntegerField(default=0, help_text="One-time travel/relocation cost estimate.")
    duration = models.CharField(max_length=64, blank=True)
    intake_term = models.CharField(max_length=50, blank=True)
    deadline = models.CharField(max_length=32, blank=True)
    ranking_band = models.CharField(max_length=64, blank=True)
    scholarship = models.BooleanField(default=False)
    internship = models.BooleanField(default=False)
    min_gpa = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    english_requirement = models.CharField(max_length=128, blank=True)
    eligible = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    # Free-form blob holding recruiter listing-editor fields that the rest of
    # the platform does not need as first-class columns (description, rubric
    # weights, documents / questions text, funding text, contact info, etc.).
    # Stored as JSON on Supabase so all editor content is persisted server-side.
    listing_details = models.JSONField(default=dict, blank=True)
    # Set when a recruiter applies an admin RequirementTemplate to this listing.
    # Used by the missing-documents check and to lazily import rubric criteria.
    applied_template = models.ForeignKey(
        "RequirementTemplate",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="applied_to_programs",
    )

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} - {self.university}"


class Shortlist(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="shortlist_items")
    program = models.ForeignKey(Program, on_delete=models.CASCADE, related_name="shortlist_items")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "program"], name="uq_shortlist_user_program"),
        ]


class ApplicationStatus(models.TextChoices):
    NOT_STARTED = "not_started", "Not started"
    IN_PROGRESS = "in_progress", "In progress"
    SUBMITTED = "submitted", "Submitted"
    UNDER_REVIEW = "under_review", "Under review"
    DECISION = "decision", "Decision"


class DecisionOutcome(models.TextChoices):
    """Final outcome set by institutional recruiter (surfaced to the applicant)."""

    ADMIT = "admit", "Admit"
    WAITLIST = "waitlist", "Waitlist"
    REJECT = "reject", "Reject"


class ApplicationRubricScore(models.Model):
    """Per-criterion score entry for a single application+reviewer pair.

    Example rows:
        (application=42, reviewer=7, key='research', weight_pct=30, score=8.5)
        (application=42, reviewer=7, key='sop',      weight_pct=20, score=7.0)

    Uniqueness: one (application, reviewer, key) tuple. Multiple reviewers may
    each hold their own scoring rows; the UI aggregates them client-side.
    Weights are stored per row so a recruiter can freely change them between
    applications (they mirror the listing's rubric tab).
    """

    application = models.ForeignKey(
        "Application",
        on_delete=models.CASCADE,
        related_name="rubric_scores",
    )
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="rubric_scores",
    )
    key = models.CharField(max_length=64)
    label = models.CharField(max_length=120, blank=True)
    weight_pct = models.PositiveSmallIntegerField(default=0)
    score = models.DecimalField(max_digits=4, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["application", "reviewer", "key"],
                name="unique_rubric_per_reviewer_key",
            )
        ]
        indexes = [models.Index(fields=["application", "reviewer"])]

    def __str__(self) -> str:
        return f"Rubric({self.application_id}, {self.key}, {self.score})"


class Application(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="applications")
    program = models.ForeignKey(Program, on_delete=models.CASCADE, related_name="applications")
    status = models.CharField(max_length=32, choices=ApplicationStatus.choices, default=ApplicationStatus.NOT_STARTED)
    decision_outcome = models.CharField(
        max_length=32,
        choices=DecisionOutcome.choices,
        null=True,
        blank=True,
    )
    notes = models.TextField(blank=True)
    # Recruiter / admin-only metadata (students do not read these in their UI).
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewing_applications",
        help_text="Recruiter or admin assigned to review this application.",
    )
    internal_notes = models.TextField(
        blank=True,
        help_text="Private notes visible only to recruiter/admin; never returned on student endpoints.",
    )
    # Submission-time snapshot the student / system writes (GPA, test scores,
    # LOR list, uploaded documents, program-question answers, class rank …).
    # Recruiter detail page renders directly from this blob instead of a mock.
    applicant_snapshot = models.JSONField(default=dict, blank=True)
    # Offer / decision-time fields populated when the recruiter issues a decision.
    # Surfaced on the multi-offer comparison page.
    scholarship_amount = models.PositiveIntegerField(default=0)
    deposit_amount = models.PositiveIntegerField(default=0)
    deposit_deadline = models.DateField(null=True, blank=True)
    decision_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "program"], name="uq_application_user_program_django"),
        ]


class MilestoneStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    IN_PROGRESS = "in_progress", "In progress"
    COMPLETED = "completed", "Completed"


class Milestone(models.Model):
    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="milestones")
    name = models.CharField(max_length=255)
    due_date = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=32, choices=MilestoneStatus.choices, default=MilestoneStatus.PENDING)
    order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["order", "id"]


class Task(models.Model):
    milestone = models.ForeignKey(Milestone, on_delete=models.CASCADE, related_name="tasks")
    name = models.CharField(max_length=255)
    completed = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["order", "id"]


class Document(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="documents")
    doc_type = models.CharField(max_length=50)
    label = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]


class DocumentVersion(models.Model):
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="versions")
    version_number = models.PositiveIntegerField()
    file_path = models.CharField(max_length=512)
    file_name = models.CharField(max_length=255, blank=True)
    file_size = models.PositiveIntegerField(null=True, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-version_number"]


class ApplicationDocument(models.Model):
    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="document_mappings")
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="application_mappings")
    document_version = models.ForeignKey(
        DocumentVersion,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="application_mappings",
    )
    requirement_type = models.CharField(max_length=100, blank=True)


class RequirementTemplate(models.Model):
    """Admin-curated bundle of document requirements, rubric criteria, and deadline patterns
    that recruiters can apply to a program listing in one step. Cloning a template creates a
    new row with the original as `parent_template`; bumping the version is just another clone
    with version+1, so admins can iterate without breaking listings already pinned to v1."""

    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    version = models.PositiveIntegerField(default=1)
    is_active = models.BooleanField(default=True)
    parent_template = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="descendants",
    )
    documents = models.JSONField(default=list, blank=True)
    rubric = models.JSONField(default=list, blank=True)
    deadlines = models.JSONField(default=list, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="requirement_templates",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name", "-version"]

    def __str__(self) -> str:
        return f"{self.name} v{self.version}"
