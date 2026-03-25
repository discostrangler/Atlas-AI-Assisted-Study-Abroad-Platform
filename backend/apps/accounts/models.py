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
