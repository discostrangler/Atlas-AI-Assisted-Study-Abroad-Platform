from __future__ import annotations

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db.models import Count
from django.db.models.functions import Lower

from apps.accounts.models import AccountProfile, RecruiterProfile, StudentProfile, UserRole

User = get_user_model()


class Command(BaseCommand):
    help = "Audit identity consistency for auth_user + accounts_* tables."

    def handle(self, *args, **options):
        total_users = User.objects.count()
        total_accounts = AccountProfile.objects.count()
        total_students = StudentProfile.objects.count()
        total_recruiters = RecruiterProfile.objects.count()

        users_without_account = User.objects.exclude(account_profile__isnull=False).count()
        accounts_without_user = AccountProfile.objects.filter(user__isnull=True).count()
        student_without_account = StudentProfile.objects.filter(account__isnull=True).count()
        recruiter_without_account = RecruiterProfile.objects.filter(account__isnull=True).count()

        student_role_missing_profile = (
            AccountProfile.objects.filter(role=UserRole.STUDENT).exclude(student_profile__isnull=False).count()
        )
        recruiter_role_missing_profile = (
            AccountProfile.objects.filter(role=UserRole.RECRUITER).exclude(recruiter_profile__isnull=False).count()
        )

        case_insensitive_email_dupes = (
            User.objects.annotate(email_norm=Lower("email"))
            .values("email_norm")
            .annotate(c=Count("id"))
            .filter(c__gt=1)
            .count()
        )

        self.stdout.write("Identity audit summary:")
        self.stdout.write(f"  auth_user: {total_users}")
        self.stdout.write(f"  accounts_accountprofile: {total_accounts}")
        self.stdout.write(f"  accounts_studentprofile: {total_students}")
        self.stdout.write(f"  accounts_recruiterprofile: {total_recruiters}")
        self.stdout.write("")
        self.stdout.write("Consistency checks:")
        self.stdout.write(f"  users_without_account_profile: {users_without_account}")
        self.stdout.write(f"  account_profiles_without_user: {accounts_without_user}")
        self.stdout.write(f"  student_profiles_without_account: {student_without_account}")
        self.stdout.write(f"  recruiter_profiles_without_account: {recruiter_without_account}")
        self.stdout.write(f"  student_role_missing_student_profile: {student_role_missing_profile}")
        self.stdout.write(f"  recruiter_role_missing_recruiter_profile: {recruiter_role_missing_profile}")
        self.stdout.write(f"  email_duplicates_case_insensitive: {case_insensitive_email_dupes}")
