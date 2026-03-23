"""Django models for Atlas Abroad Track Application."""
from django.db import models


class User(models.Model):
    """User account. Placeholder for full auth/onboarding."""

    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=255, default="")
    display_name = models.CharField(max_length=255, null=True, blank=True)
    role = models.CharField(max_length=50, default="student")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "users"

    def save(self, *args, **kwargs):
        if self.email:
            self.email = self.email.strip().lower()
        super().save(*args, **kwargs)


class Program(models.Model):
    """University program."""

    name = models.CharField(max_length=255)
    university = models.CharField(max_length=255)
    country = models.CharField(max_length=100, null=True, blank=True)
    major = models.CharField(max_length=255, null=True, blank=True)
    intake_term = models.CharField(max_length=50, null=True, blank=True)

    class Meta:
        db_table = "programs"


class Shortlist(models.Model):
    """User's shortlisted programs."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="shortlist_items")
    program = models.ForeignKey(Program, on_delete=models.CASCADE, related_name="shortlist_items")

    class Meta:
        db_table = "shortlist"
        unique_together = [("user", "program")]


class Application(models.Model):
    """Student application to a program."""

    class Status(models.TextChoices):
        NOT_STARTED = "not_started"
        IN_PROGRESS = "in_progress"
        SUBMITTED = "submitted"
        DECISION = "decision"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="applications")
    program = models.ForeignKey(Program, on_delete=models.CASCADE, related_name="applications")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NOT_STARTED)
    notes = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "applications"
        unique_together = [("user", "program")]


class Milestone(models.Model):
    """Stage in an application."""

    class Status(models.TextChoices):
        PENDING = "pending"
        IN_PROGRESS = "in_progress"
        COMPLETED = "completed"

    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="milestones")
    name = models.CharField(max_length=255)
    due_date = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    order = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "milestones"
        ordering = ["order"]


class Task(models.Model):
    """Actionable item within a milestone."""

    milestone = models.ForeignKey(Milestone, on_delete=models.CASCADE, related_name="tasks")
    name = models.CharField(max_length=255)
    completed = models.BooleanField(default=False)
    order = models.IntegerField(default=0)
    notes = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "tasks"
        ordering = ["order"]


class Document(models.Model):
    """Document container (e.g. CV, SOP). Has multiple versions."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="documents")
    doc_type = models.CharField(max_length=50)
    label = models.CharField(max_length=255, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "documents"


class DocumentVersion(models.Model):
    """A single version of a document."""

    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="versions")
    version_number = models.IntegerField()
    file_path = models.CharField(max_length=512)
    file_name = models.CharField(max_length=255, null=True, blank=True)
    file_size = models.IntegerField(null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "document_versions"


class ApplicationDocument(models.Model):
    """Maps a document to an application requirement."""

    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="document_mappings")
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="application_mappings")
    document_version = models.ForeignKey(
        DocumentVersion, on_delete=models.SET_NULL, null=True, blank=True, related_name="application_mappings"
    )
    requirement_type = models.CharField(max_length=100, null=True, blank=True)

    class Meta:
        db_table = "application_documents"
