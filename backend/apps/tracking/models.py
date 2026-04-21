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
    DECISION = "decision", "Decision"


class DecisionOutcome(models.TextChoices):
    """Final outcome set by institutional recruiter (surfaced to the applicant)."""

    ADMIT = "admit", "Admit"
    WAITLIST = "waitlist", "Waitlist"
    REJECT = "reject", "Reject"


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
