from __future__ import annotations

from django.conf import settings
from django.db import models


class UserRole(models.TextChoices):
    STUDENT = "student", "Student"
    RECRUITER = "recruiter", "Recruiter"
    ADMIN = "admin", "Admin"


class AccountProfile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="account_profile")
    role = models.CharField(max_length=32, choices=UserRole.choices)
    full_name = models.CharField(max_length=255)
    photo_path = models.CharField(max_length=512, blank=True)
    # Opaque per-user token signing the calendar-subscription URL. Lazily generated
    # on first request; the URL itself is the credential (same model as Google's
    # private ICS feeds). Rotate by clearing the value.
    calendar_feed_token = models.CharField(max_length=64, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


class StudentProfile(models.Model):
    account = models.OneToOneField(AccountProfile, on_delete=models.CASCADE, related_name="student_profile")
    citizenship = models.CharField(max_length=128, blank=True)
    current_education = models.CharField(max_length=255, blank=True)
    target_degrees = models.JSONField(default=list, blank=True)
    target_country = models.CharField(max_length=128, blank=True)


class RecruiterProfile(models.Model):
    account = models.OneToOneField(AccountProfile, on_delete=models.CASCADE, related_name="recruiter_profile")
    university_name = models.CharField(max_length=255)
    job_title = models.CharField(max_length=255, blank=True)
    department = models.CharField(max_length=255, blank=True)
    work_email = models.EmailField(blank=True)
    # Branding shown on public-facing pages (populated via Recruiter Settings).
    public_tagline = models.CharField(max_length=255, blank=True)
    primary_accent = models.CharField(max_length=16, blank=True, help_text="CSS colour, e.g. '#6d28d9'.")
    logo_path = models.CharField(max_length=512, blank=True, help_text="Relative path to uploaded logo asset.")


class RecruiterNotificationPref(models.Model):
    """Per-recruiter toggle bundle for event emails.

    One row per AccountProfile (created on first GET if missing). Saving the
    settings page PATCHes the existing row.
    """

    account = models.OneToOneField(
        AccountProfile,
        on_delete=models.CASCADE,
        related_name="recruiter_notification_pref",
    )
    new_submission = models.BooleanField(default=True)
    lor_received = models.BooleanField(default=True)
    deadline_soon = models.BooleanField(default=True)
    weekly_digest = models.BooleanField(default=False)
    committee_message = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)


class RecruiterTeamInviteStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    ACTIVE = "active", "Active"
    REVOKED = "revoked", "Revoked"


class RecruiterTeamInviteRole(models.TextChoices):
    ADMIN = "admin", "Admin"
    REVIEWER = "reviewer", "Reviewer"
    READONLY = "readonly", "Read-only"


class RecruiterTeamInvite(models.Model):
    """Team member record owned by a recruiter user (the inviter).

    NOTE: this stores the invite data only — no email is sent. Login / SSO is
    out of scope. `linked_user` is populated when someone with this email
    registers an Atlas account.
    """

    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="recruiter_team_invites_sent",
    )
    email = models.EmailField()
    full_name = models.CharField(max_length=255, blank=True)
    role = models.CharField(max_length=16, choices=RecruiterTeamInviteRole.choices, default=RecruiterTeamInviteRole.REVIEWER)
    status = models.CharField(max_length=16, choices=RecruiterTeamInviteStatus.choices, default=RecruiterTeamInviteStatus.PENDING)
    linked_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recruiter_team_invites_received",
    )
    last_active_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["invited_by", "email"], name="unique_invite_per_inviter_email"),
        ]


class RecruiterApiKey(models.Model):
    """Hashed API key record — plaintext is returned to the client *once* on rotate.

    `key_hash` stores sha256(token). `key_last4` is the last 4 chars of the
    token, shown next to the `atlas_live_…` preview in the UI.
    """

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="recruiter_api_keys",
    )
    key_hash = models.CharField(max_length=128)
    key_last4 = models.CharField(max_length=4)
    label = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]


class RecruiterApplicationDetail(models.Model):
    """Recruiter-managed program / application requirement details (text + optional attachment)."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="recruiter_application_details")
    title = models.CharField(max_length=255)
    program_name = models.CharField(max_length=255, blank=True)
    body = models.TextField(blank=True)
    attachment = models.FileField(upload_to="recruiter_application_details/", blank=True, null=True)
    attachment_original_name = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        return f"{self.title} ({self.user_id})"
